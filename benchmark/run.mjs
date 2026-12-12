#!/usr/bin/env node
/**
 * Benchmark OpenAI models on the downloaded Nutrition5k dishes.
 *
 *   node benchmark/run.mjs [--models "gpt-6-luna low,..."] [--limit N]
 *                          [--max-usd 1] [--fresh]
 *
 * Successful API responses are cached in results/cache, keyed by the exact
 * request, so re-running only pays for what changed (model, params, prompt,
 * dish). --fresh ignores the cache.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { loadAiService } from './lib/appEstimator.mjs';

const { values: args } = parseArgs({
  options: {
    models: { type: 'string' },
    limit: { type: 'string' },
    'max-usd': { type: 'string', default: '1' },
    fresh: { type: 'boolean', default: false },
  },
});

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DATA = path.join(HERE, 'data');
const CACHE = path.join(HERE, 'results', 'cache');
const CONCURRENCY = 3;
const METRICS = ['weight', 'calories', 'protein', 'carbs', 'fat'];

const maxUsd = Number(args['max-usd']);
if (!(maxUsd >= 0)) throw new Error('--max-usd must be a number');

async function readApiKey() {
  const env = await readFile(path.join(HERE, '.env'), 'utf8').catch(() => '');
  const fromFile = env.match(/^\s*OPENAI_API_KEY[ \t]*=[ \t]*["']?([^"'\s#]+)/m)?.[1];
  const key = fromFile || process.env.OPENAI_API_KEY;
  if (!key) throw new Error('No API key. Put OPENAI_API_KEY=sk-... in benchmark/.env');
  return key;
}

function costOf(usage, price) {
  if (!usage) return 0;
  const cached = usage.prompt_tokens_details?.cached_tokens ?? 0;
  return (
    ((usage.prompt_tokens - cached) * price.input +
      cached * price.cachedInput +
      usage.completion_tokens * price.output) /
    1e6
  );
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** fetch with backoff on rate limits and server errors. */
async function fetchWithRetry(url, init) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(180_000) });
    const text = await res.text();
    const retryable =
      (res.status === 429 && !text.includes('insufficient_quota')) || res.status >= 500;
    if (!retryable || attempt === 4) return { status: res.status, text };
    await sleep(2000 * 2 ** attempt);
  }
}

let spent = 0;

async function estimate(apiKey, config, dish) {
  const record = { model: config.id, dish: dish.id };

  const send = async (url, init) => {
    // Prompt and photo come from the app; model settings from models.json.
    const { messages } = JSON.parse(init.body);
    const body = { model: config.model, messages, ...config.params };
    // The app labels the photo as JPEG; these files are PNG.
    for (const part of messages[0].content) {
      if (part.image_url) {
        part.image_url.url = part.image_url.url.replace('data:image/jpeg', 'data:image/png');
      }
    }
    const payload = JSON.stringify(body);
    const file = path.join(CACHE, `${createHash('sha256').update(payload).digest('hex')}.json`);

    let entry = args.fresh
      ? null
      : await readFile(file, 'utf8').then(JSON.parse, () => null);
    if (!entry) {
      if (spent >= maxUsd) {
        record.skipped = true;
        throw new Error('budget reached');
      }
      const started = Date.now();
      const { status, text } = await fetchWithRetry(url, { ...init, body: payload }).catch((e) => {
        record.error = `request failed: ${e.message}`;
        throw e;
      });
      if (status !== 200) {
        record.error = `HTTP ${status}: ${text.slice(0, 300).replaceAll(apiKey, '***')}`;
        return new Response(text, { status });
      }
      entry = { latencyMs: Date.now() - started, data: JSON.parse(text) };
      spent += costOf(entry.data.usage, config.price);
      await writeFile(file, JSON.stringify(entry));
    }

    const { data } = entry;
    record.latencyMs = entry.latencyMs;
    record.cost = costOf(data.usage, config.price);
    record.inputTokens = data.usage?.prompt_tokens;
    record.outputTokens = data.usage?.completion_tokens;
    record.reasoningTokens = data.usage?.completion_tokens_details?.reasoning_tokens ?? 0;
    record.finishReason = data.choices?.[0]?.finish_reason;
    record.response = data.choices?.[0]?.message?.content ?? '';
    return new Response(JSON.stringify(data), { status: 200 });
  };

  const app = loadAiService({ apiKey, send });
  try {
    const food = await app.processFoodImage(path.join(DATA, dish.image));
    record.predicted = { ...food, weight: food.servingSize };
    // The app recomputes calories from macros; keep the model's own number too.
    record.modelCalories = Number(app.parseNutrition(record.response).calories) || null;
    // Zero weight means the reply was cut off or unparseable.
    if (!food.servingSize) record.error = 'no weight in the reply';
  } catch (error) {
    record.error ??=
      record.response === '' ? `empty reply (${record.finishReason})` : error.message;
  }
  if (record.skipped) record.error = 'not sent: budget reached';
  record.ok = !record.error;
  return record;
}

const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
/** Value below which a fraction p of xs falls, interpolating between neighbours. */
const quantile = (xs, p) => {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const at = (s.length - 1) * p;
  const low = Math.floor(at);
  return s[low] + (s[Math.ceil(at)] - s[low]) * (at - low);
};
const num = (x, digits = 0) => (Number.isFinite(x) ? x.toFixed(digits) : '-');
const density = ({ calories, weight }) => calories / weight;

function table(headers, rows) {
  const line = (cells) => `| ${cells.join(' | ')} |`;
  return [line(headers), line(headers.map(() => '---')), ...rows.map(line)].join('\n');
}

/**
 * Error = mean absolute error, and that as a % of the mean true value (the
 * Nutrition5k paper's measure). Only dishes every working model answered are
 * scored, so all models are compared on the same food.
 */
function summarize(configs, dishes, records) {
  const okFor = (id) => new Set(records.filter((r) => r.model === id && r.ok).map((r) => r.dish));
  const working = configs.map((c) => okFor(c.id)).filter((s) => s.size);
  const common = dishes.filter((d) => working.length && working.every((s) => s.has(d.id)));
  const truth = new Map(common.map((d) => [d.id, d]));

  const accuracy = [];
  const corrected = [];
  const spread = [];
  const costs = [];
  for (const { id } of configs) {
    const all = records.filter((r) => r.model === id);
    const answered = all.filter((r) => r.cost !== undefined);
    const scored = all.filter((r) => r.ok && truth.has(r.dish));
    const error = (key, value) => {
      const usable = scored.filter((r) => Number.isFinite(value(r)));
      const mae = mean(usable.map((r) => Math.abs(value(r) - truth.get(r.dish)[key])));
      const scale = mean(usable.map((r) => truth.get(r.dish)[key]));
      return Number.isFinite(mae) ? `${num(mae, 1)} (${num((100 * mae) / scale)}%)` : '-';
    };
    const bias =
      mean(scored.map((r) => r.predicted.calories - truth.get(r.dish).calories)) /
      mean(scored.map((r) => truth.get(r.dish).calories));

    accuracy.push([
      id,
      ...METRICS.map((m) => error(m, (r) => r.predicted[m])),
      error('calories', (r) => r.modelCalories ?? NaN),
      Number.isFinite(bias) ? `${bias > 0 ? '+' : ''}${num(100 * bias)}%` : '-',
    ]);

    // What a user with a scale gets: the app keeps the model's per-gram values
    // and rescales them to the weight entered.
    const rescaled = (m) => (r) =>
      (r.predicted[m] / r.predicted.weight) * truth.get(r.dish).weight;
    const densityErrors = scored.map((r) => {
      const actual = density(truth.get(r.dish));
      const off = Math.abs(density(r.predicted) - actual);
      return { off, actual, relative: off / actual };
    });
    const densityMae = mean(densityErrors.map((e) => e.off));
    corrected.push([
      id,
      Number.isFinite(densityMae)
        ? `${num(densityMae, 2)} (${num((100 * densityMae) / mean(densityErrors.map((e) => e.actual)))}%)`
        : '-',
      `${densityErrors.filter((e) => e.relative <= 0.2).length}/${scored.length}`,
      ...['calories', 'protein', 'carbs', 'fat'].map((m) => error(m, rescaled(m))),
    ]);

    const relative = densityErrors.map((e) => e.relative);
    spread.push([
      id,
      ...[0.25, 0.5, 0.75, 0.9, 1].map((p) => `${num(100 * quantile(relative, p))}%`),
      `${relative.filter((e) => e > 0.5).length}/${scored.length}`,
    ]);

    const cost = mean(answered.map((r) => r.cost));
    costs.push([
      id,
      `${all.filter((r) => r.ok).length}/${all.length}`,
      `$${num(cost, 5)}`,
      `$${num(cost * 1000, 2)}`,
      num(mean(answered.map((r) => r.inputTokens))),
      num(mean(answered.map((r) => r.outputTokens))),
      num(mean(answered.map((r) => r.reasoningTokens))),
      `${num(quantile(answered.map((r) => r.latencyMs), 0.5) / 1000, 1)}s`,
    ]);
  }

  return [
    `## Accuracy on ${common.length} of ${dishes.length} dishes (mean absolute error; lower is better)`,
    '',
    table(
      ['Model', 'Weight g', 'Calories (app)', 'Protein g', 'Carbs g', 'Fat g', "Calories (model's own)", 'Calorie bias'],
      accuracy
    ),
    '',
    '## Calorie density, and accuracy once the user enters the true weight',
    '',
    table(
      ['Model', 'kcal/g error', 'kcal/g within 20%', 'Calories', 'Protein g', 'Carbs g', 'Fat g'],
      corrected
    ),
    '',
    '## Consistency: how the kcal/g error spreads across dishes',
    '',
    table(
      ['Model', '25% of dishes under', 'Median', '75% under', '90% under', 'Worst', 'Off by over 50%'],
      spread
    ),
    '',
    '## Cost and speed per food request',
    '',
    table(
      ['Model', 'Answered', 'Cost', 'Cost per 1,000', 'Input tok', 'Output tok', 'of which reasoning', 'Median time'],
      costs
    ),
  ].join('\n');
}

function toCsv(dishes, records) {
  const truth = new Map(dishes.map((d) => [d.id, d]));
  const quote = (v) => `"${String(v ?? '').replaceAll('"', '""')}"`;
  const header = [
    'dish',
    'model',
    ...METRICS.flatMap((m) => [`true_${m}`, `pred_${m}`]),
    'true_kcal_per_g',
    'pred_kcal_per_g',
    'model_calories',
    'cost_usd',
    'latency_ms',
    'predicted_name',
    'error',
  ];
  const rows = records.map((r) => [
    r.dish,
    r.model,
    ...METRICS.flatMap((m) => [truth.get(r.dish)[m].toFixed(1), r.predicted?.[m]]),
    density(truth.get(r.dish)).toFixed(3),
    r.predicted?.weight ? density(r.predicted).toFixed(3) : '',
    r.modelCalories,
    r.cost?.toFixed(6),
    r.latencyMs,
    r.predicted?.name,
    r.error,
  ]);
  return [header, ...rows].map((row) => row.map(quote).join(',')).join('\n');
}

async function main() {
  const apiKey = await readApiKey();
  let dishes = await readFile(path.join(DATA, 'dishes.json'), 'utf8').then(JSON.parse, () => {
    throw new Error('No dataset yet. Run: node benchmark/download.mjs');
  });
  if (args.limit) dishes = dishes.slice(0, Number(args.limit));

  let { models: configs } = JSON.parse(await readFile(path.join(HERE, 'models.json'), 'utf8'));
  if (args.models) {
    const wanted = args.models.split(',').map((s) => s.trim());
    const unknown = wanted.filter((w) => !configs.some((c) => c.id === w || c.model === w));
    if (unknown.length) throw new Error(`Not in models.json: ${unknown.join(', ')}`);
    configs = configs.filter((c) => wanted.includes(c.id) || wanted.includes(c.model));
  }

  // Free call: check the key and drop models it cannot use before spending.
  const res = await fetch('https://api.openai.com/v1/models', {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  if (res.status === 401) throw new Error('OpenAI rejected the API key');
  if (res.ok) {
    const available = new Set((await res.json()).data.map((m) => m.id));
    for (const c of configs.filter((c) => !available.has(c.model))) {
      console.warn(`Skipping ${c.id}: this key has no access to ${c.model}`);
    }
    configs = configs.filter((c) => available.has(c.model));
  } else {
    console.warn(`Could not list models (HTTP ${res.status}); trying them all`);
  }

  await mkdir(CACHE, { recursive: true });
  const jobs = dishes.flatMap((dish) => configs.map((config) => ({ config, dish })));
  console.log(
    `${configs.length} models x ${dishes.length} dishes = ${jobs.length} requests, budget $${maxUsd}`
  );

  const records = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (next < jobs.length) {
        const index = next++;
        const { config, dish } = jobs[index];
        const record = await estimate(apiKey, config, dish);
        records[index] = record;
        const status = record.ok ? `$${record.cost.toFixed(5)}` : record.error;
        console.log(`[${index + 1}/${jobs.length}] ${config.id} ${dish.id}: ${status}`);
      }
    })
  );

  const out = path.join(HERE, 'results', new Date().toISOString().replace(/[:.]/g, '-'));
  await mkdir(out, { recursive: true });
  const summary = summarize(configs, dishes, records);
  await writeFile(path.join(out, 'summary.md'), summary + '\n');
  await writeFile(path.join(out, 'per_dish.csv'), toCsv(dishes, records) + '\n');
  await writeFile(path.join(out, 'records.json'), JSON.stringify(records, null, 2));

  console.log(`\n${summary}\n`);
  const skipped = records.filter((r) => r.skipped).length;
  if (skipped) console.log(`Budget reached: ${skipped} requests not sent. Raise --max-usd.`);
  console.log(`New spend this run: $${spent.toFixed(4)}`);
  console.log(`Details in ${out}`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
