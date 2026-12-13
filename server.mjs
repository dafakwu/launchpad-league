/**
 * Zero-dependency server: serves the dashboard and /api/report.
 * The API key stays on the server. Reports rebuild in the background every REFRESH_MINUTES;
 * until the first live build finishes (or if it fails) the committed snapshot is served.
 */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { join, normalize, extname } from "node:path";
import { loadEnv, ROOT } from "./lib/env.mjs";
import { createClient } from "./lib/coingecko.mjs";
import { createSolana } from "./lib/solana.mjs";
import { buildReport } from "./lib/report.mjs";

loadEnv();
const PORT = Number(process.env.PORT || 8787);
const REFRESH = Number(process.env.REFRESH_MINUTES || 10) * 60000;
const PUBLIC = join(ROOT, "public");
const SNAPSHOT = join(PUBLIC, "data/report.json");
const log = (m) => console.log(new Date().toISOString().slice(11, 19), m);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon" };

let current = existsSync(SNAPSHOT) ? JSON.parse(readFileSync(SNAPSHOT, "utf8")) : null;
if (current) current.meta.source = "snapshot";
let building = false;

async function refresh() {
  if (building || process.env.LIVE === "0") return;
  building = true;
  try {
    const cg = createClient({ apiKey: process.env.COINGECKO_API_KEY || "", plan: process.env.COINGECKO_PLAN || "demo", log });
    const sol = createSolana(process.env.SOLANA_RPC_URL || undefined);
    log(`live rebuild (Coingecko mode: ${cg.mode})`);
    const next = await buildReport({ cg, sol, log, prev: current });
    for (const [k, v] of Object.entries(next)) if (v && v.ok === false && current?.[k]?.ok) next[k] = { ...current[k], stale: true };
    next.meta.source = "live";
    current = next;
    log(`live report ready in ${Math.round(next.meta.durationMs / 1000)}s`);
  } catch (err) {
    log("live rebuild failed, keeping previous report: " + err.message);
  } finally {
    building = false;
  }
}

createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/api/report") {
    if (!current) { res.writeHead(503, { "content-type": "application/json" }); return res.end('{"error":"warming up"}'); }
    res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store", "x-report-building": String(building) });
    return res.end(JSON.stringify(current));
  }
  const path = normalize(join(PUBLIC, url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname)));
  if (!path.startsWith(PUBLIC)) { res.writeHead(403); return res.end(); }
  try {
    const body = await readFile(path);
    res.writeHead(200, { "content-type": TYPES[extname(path)] || "application/octet-stream", "x-launchpad-server": "1" });
    res.end(body);
  } catch {
    res.writeHead(404, { "content-type": "text/plain" });
    res.end("Not found");
  }
}).listen(PORT, () => {
  log(`Launchpad League on http://localhost:${PORT}`);
  refresh();
  setInterval(refresh, REFRESH);
});
