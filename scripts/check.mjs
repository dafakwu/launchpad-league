/** Validates public/data/report.json: sections present, numbers finite, no secrets. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "../lib/env.mjs";

const raw = readFileSync(join(ROOT, "public/data/report.json"), "utf8");
const r = JSON.parse(raw);
const problems = [];
for (const k of ["solana", "ecosystems", "afterlife", "tailIndex", "launchpads", "fresh", "trending", "network"]) {
  if (!r[k]) problems.push(`missing section ${k}`);
  else if (!r[k].ok) problems.push(`section ${k} failed: ${r[k].error}`);
}
if (/x-cg-(pro|demo)-api-key|CG-[A-Za-z0-9]{20,}/.test(raw)) problems.push("possible API key in report");
for (const row of r.launchpads?.rows || []) {
  if (!Number.isFinite(row.score) || row.score < 0 || row.score > 100) problems.push(`bad score for ${row.id}`);
}
if ((r.post || "").length > 280) problems.push("post longer than 280 characters");
console.log(problems.length ? "Problems:\n- " + problems.join("\n- ") : `Report OK: ${r.launchpads.rows.length} venues, ${r.fresh.sampleSize} fresh pools, ${r.afterlife.cohorts.length} cohorts, generated ${r.meta.generatedAt}`);
process.exit(problems.length ? 1 : 0);
