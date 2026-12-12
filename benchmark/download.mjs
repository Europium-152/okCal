#!/usr/bin/env node
/**
 * Download a random subset of Nutrition5k: overhead RGB photos + ground truth.
 * https://github.com/google-research-datasets/Nutrition5k (CC BY 4.0)
 *
 * The bucket is public, so this uses plain HTTPS (no gsutil needed).
 * Sampling is seeded: raising --count keeps the dishes you already have.
 * Records whose calories contradict their macros are skipped.
 *
 *   node benchmark/download.mjs [--count 10] [--seed 42]
 */
import { Buffer } from 'node:buffer';
import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const { values: args } = parseArgs({
  options: {
    count: { type: 'string', default: '10' },
    seed: { type: 'string', default: '42' },
  },
});

const BASE = 'https://storage.googleapis.com/nutrition5k_dataset/nutrition5k_dataset';
const DATA = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data');

const exists = (p) => access(p).then(() => true, () => false);

async function get(remote) {
  const res = await fetch(`${BASE}/${remote}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GET ${remote} failed: ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

async function getCached(remote) {
  const local = path.join(DATA, remote);
  if (await exists(local)) return readFile(local);
  const body = await get(remote);
  if (body) {
    await mkdir(path.dirname(local), { recursive: true });
    await writeFile(local, body);
  }
  return body;
}

/** Row: id, calories, mass, fat, carb, protein, then 7 columns per ingredient. */
function parseMetadata(csv) {
  const dishes = new Map();
  for (const line of csv.split(/\r?\n/)) {
    const cols = line.split(',');
    if (!cols[0]?.startsWith('dish_')) continue;
    const [calories, weight, fat, carbs, protein] = cols.slice(1, 6).map(Number);
    const ingredients = [];
    for (let i = 6; i + 6 < cols.length; i += 7) {
      ingredients.push({ name: cols[i + 1], grams: Number(cols[i + 2]) });
    }
    dishes.set(cols[0], { calories, weight, protein, carbs, fat, ingredients });
  }
  return dishes;
}

/** Small seeded PRNG (mulberry32) so the sample is reproducible. */
function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(items, random) {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Some records are broken: their calories and macros contradict each other. */
function isConsistent({ calories, protein, carbs, fat }) {
  return Math.abs(4 * protein + 4 * carbs + 9 * fat - calories) <= 0.25 * calories;
}

const count = Number(args.count);
const seed = Number(args.seed);
if (!Number.isInteger(count) || count < 1 || !Number.isInteger(seed)) {
  throw new Error('--count must be a positive integer and --seed an integer');
}

const metadata = new Map();
for (const file of ['dish_metadata_cafe1.csv', 'dish_metadata_cafe2.csv']) {
  const body = await getCached(`metadata/${file}`);
  if (!body) throw new Error(`Missing metadata file ${file}`);
  for (const [id, dish] of parseMetadata(body.toString())) metadata.set(id, dish);
}

// The official overhead-camera test split.
const split = await getCached('dish_ids/splits/depth_test_ids.txt');
if (!split) throw new Error('Missing test split file');
const candidates = split
  .toString()
  .split(/\s+/)
  .filter((id) => {
    const d = metadata.get(id);
    return d && d.weight > 0 && d.calories > 0;
  })
  .sort();

const selected = [];
for (const id of shuffle(candidates, rng(seed))) {
  if (selected.length === count) break;
  if (!isConsistent(metadata.get(id))) {
    console.log(`Skipping ${id}: its calories and macros disagree by over 25%`);
    continue;
  }
  // Not every dish in the split has an overhead photo.
  const image = `imagery/realsense_overhead/${id}/rgb.png`;
  if (!(await getCached(image))) continue;
  selected.push({ id, image, ...metadata.get(id) });
  console.log(`${selected.length}/${count} ${id}`);
}

await writeFile(path.join(DATA, 'dishes.json'), JSON.stringify(selected, null, 2));
console.log(`Saved ${selected.length} dishes to ${path.join(DATA, 'dishes.json')}`);
