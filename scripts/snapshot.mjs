/**
 * Builds a full report and writes it to public/data/report.json (served by the static site
 * and used as the offline fallback) plus a dated copy in data/history/.
 *   node scripts/snapshot.mjs
 */
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { loadEnv, ROOT } from "../lib/env.mjs";
import { createClient } from "../lib/coingecko.mjs";
import { createSolana } from "../lib/solana.mjs";
import { buildReport } from "../lib/report.mjs";

loadEnv();
const out = join(ROOT, "public/data/report.json");
const prev = existsSync(out) ? JSON.parse(readFileSync(out, "utf8")) : null;
const log = (m) => console.log(new Date().toISOString().slice(11, 19), m);
const cg = createClient({ apiKey: process.env.COINGECKO_API_KEY || "", plan: process.env.COINGECKO_PLAN || "demo", log });
const sol = createSolana(process.env.SOLANA_RPC_URL || undefined);
log(`building report (Coingecko mode: ${cg.mode})`);
const report = await buildReport({ cg, sol, log, prev });
// Keep the last good version of any section that failed this time.
for (const [k, v] of Object.entries(report)) if (v && v.ok === false && prev?.[k]?.ok) report[k] = { ...prev[k], stale: true };
report.meta.source = "snapshot";
mkdirSync(join(ROOT, "public/data"), { recursive: true });
mkdirSync(join(ROOT, "data/history"), { recursive: true });
writeFileSync(out, JSON.stringify(report));
writeFileSync(join(ROOT, "data/history", report.meta.generatedAt.slice(0, 10) + ".json"), JSON.stringify(report));
const failed = Object.entries(report).filter(([, v]) => v && v.ok === false).map(([k]) => k);
log(`done in ${Math.round(report.meta.durationMs / 1000)}s, ${report.meta.calls} calls${failed.length ? ", failed: " + failed.join(",") : ""}`);
