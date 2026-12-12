# AI model benchmark

Compares OpenAI models on food photos from
[Nutrition5k](https://github.com/google-research-datasets/Nutrition5k) (CC BY 4.0),
using the app's own prompt and parsing (`services/aiService.ts` is loaded directly).
Model settings come from `models.json`, not from the app.

## Use

1. Put your key in `benchmark/.env`: `OPENAI_API_KEY=sk-...`
2. `node benchmark/download.mjs --count 10`
3. `node benchmark/run.mjs`

Needs Node 20+ and the project's `node_modules` (for `typescript`).
`benchmark/.env`, `data/` and `results/` are gitignored.

| Option | Meaning |
| --- | --- |
| `--models "a,b"` | Only these entries of `models.json` (by `id` or model name) |
| `--limit N` | Only the first N dishes |
| `--max-usd X` | Stop sending once this run has spent X (default 1) |
| `--fresh` | Ignore cached responses and pay again |

Each run writes `summary.md`, `per_dish.csv` and `records.json` (full replies) to
`results/<timestamp>/`. Edit `models.json` to add models or change reasoning effort,
and check its prices against OpenAI's pricing page, since costs are computed from them.

## Reading the results

- **Calories (app)** is what users see: the app recomputes calories from the macros
  (4/4/9). **Calories (model's own)** is the number the model wrote.
- **kcal/g** matters because a user with a scale can correct the weight, and the
  app rescales calories and macros with it. The second table shows the error
  left after entering the true weight, and on how many dishes kcal/g was within
  20% of the truth.
- **Consistency** shows the spread of the per-dish kcal/g error (quartiles, 90th
  percentile, worst). A model can have a good median and still blunder badly.
- 10 dishes is enough to spot a bad model, not to rank close ones. Use 50 or more
  before choosing between similar results.
- The photos are top-down cafeteria plates at 640x480, so real phone photos
  (angles, packaging, drinks, higher resolution) may score differently.
- Ground truth weight is for the food only, not the plate.
- `download.mjs` skips dishes whose labelled calories differ by over 25% from
  4 x protein + 4 x carbs + 9 x fat, since those labels are wrong somewhere.
