import type { DatabaseSync } from "node:sqlite";

type Counts = { input: number; cached: number; output: number };
function count(value: unknown) {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= 100_000_000;
}

export function tokenCounts(raw: unknown): Counts | undefined {
  if (!raw || typeof raw !== "object") return;
  const usage = raw as { input_tokens: number; output_tokens: number; input_tokens_details?: { cached_tokens?: number } };
  const input = usage.input_tokens, output = usage.output_tokens, cached = usage.input_tokens_details?.cached_tokens ?? 0;
  if (!count(input) || !count(output) || !count(cached) || cached > input) return;
  return { input, output, cached };
}

// Each model's rates must be supplied explicitly. Never infer a price from its name.
export function costMicros(model: string, counts?: Counts, config = process.env.USEBYDEV_AI_RATES_USD) {
  if (!config || !counts) return;
  try {
    const rates = JSON.parse(config);
    if (!Object.hasOwn(rates, model)) return;
    const { input, cached, output } = rates[model];
    if (![input, cached, output].every(n => typeof n === "number" && Number.isFinite(n) && n >= 0)) return;
    const estimate = Math.round((counts.input - counts.cached) * input + counts.cached * cached + counts.output * output);
    if (Number.isSafeInteger(estimate)) return estimate;
  } catch { return; }
}

const dayMs = 86_400_000;
function ensureMetrics(db: DatabaseSync) {
  db.exec("CREATE TABLE IF NOT EXISTS builder_metrics (day INTEGER PRIMARY KEY, finished INTEGER NOT NULL, " +
    "errors INTEGER NOT NULL, measured INTEGER NOT NULL, input_count INTEGER NOT NULL, output_count INTEGER NOT NULL, " +
    "priced INTEGER NOT NULL, cost_micros INTEGER NOT NULL)");
}

export function recordBuild(db: DatabaseSync, started: number, status: number, model: string, usage?: Counts) {
  const day = Math.floor(started / dayMs);
  const price = costMicros(model, usage);
  ensureMetrics(db);
  db.prepare("DELETE FROM builder_metrics WHERE day < ?").run(day - 30);
  db.prepare("INSERT INTO builder_metrics VALUES (?,1,?,?,?,?,?,?) ON CONFLICT(day) DO UPDATE SET " +
    "finished=finished+1, errors=errors+excluded.errors, measured=measured+excluded.measured, " +
    "input_count=input_count+excluded.input_count, output_count=output_count+excluded.output_count, " +
    "priced=priced+excluded.priced, cost_micros=cost_micros+excluded.cost_micros")
    .run(day, Number(status >= 400), Number(!!usage), usage?.input ?? 0, usage?.output ?? 0, Number(price !== undefined), price ?? 0);
}

export function buildMetrics(db: DatabaseSync, now = Date.now()) {
  ensureMetrics(db);
  const row = db.prepare("SELECT * FROM builder_metrics WHERE day = ?").get(Math.floor(now / dayMs));
  if (!row) return;
  const { finished, errors, measured, input_count, output_count, priced, cost_micros } = row;
  return { finished: Number(finished), errors: Number(errors), measured: Number(measured),
    tokens: Number(input_count) + Number(output_count),
    estimate: priced === finished ? Number(cost_micros) / 1_000_000 : null };
}
