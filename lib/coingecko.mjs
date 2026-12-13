/**
 * Coingecko API client with three modes:
 *   pro     -> https://pro-api.coingecko.com/api/v3   (x-cg-pro-api-key)   Analyst / Lite / Pro keys
 *   demo    -> https://api.coingecko.com/api/v3       (x-cg-demo-api-key)  free Demo keys
 *   public  -> https://api.coingecko.com/api/v3 keyless, and Coingecko's public onchain
 *              (GeckoTerminal) API for /onchain routes.
 * Every call goes through a per-host queue with spacing and 429 backoff, and is recorded
 * so the UI can show exactly which endpoint powers each number.
 */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function createClient({ apiKey = "", plan = "demo", log = () => {} } = {}) {
  const key = apiKey.trim();
  const mode = key ? (plan === "pro" ? "pro" : "demo") : "public";
  const base = mode === "pro" ? "https://pro-api.coingecko.com/api/v3" : "https://api.coingecko.com/api/v3";
  const headers = { accept: "application/json", "user-agent": "launchpad-league/1.0" };
  if (mode === "pro") headers["x-cg-pro-api-key"] = key;
  if (mode === "demo") headers["x-cg-demo-api-key"] = key;
  // spacing per queue in ms (pro: 500 rpm, demo: 30 rpm, public: ~5-15 rpm)
  const spacing = { pro: 150, demo: 2100, public: 6500 }[mode];
  const onchainSpacing = mode === "public" ? 2200 : spacing;
  const queues = { core: Promise.resolve(), onchain: Promise.resolve() };
  const calls = [];

  function enqueue(name, gap, fn) {
    const run = queues[name].then(fn, fn);
    queues[name] = run.then(() => sleep(gap), () => sleep(gap));
    return run;
  }

  async function request(url, label) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const t0 = Date.now();
      let res;
      try {
        res = await fetch(url, { headers, signal: AbortSignal.timeout(25000) });
      } catch (err) {
        log(`network error ${label}: ${err.message}`);
        await sleep(2000 * (attempt + 1));
        continue;
      }
      if (res.status === 429 || res.status >= 500) {
        const wait = Number(res.headers.get("retry-after")) * 1000 || 15000 * (attempt + 1);
        log(`${res.status} on ${label}, retrying in ${Math.round(wait / 1000)}s`);
        await sleep(wait);
        continue;
      }
      if (!res.ok) throw new Error(`${res.status} ${label}`);
      const json = await res.json();
      calls.push({ endpoint: label, ms: Date.now() - t0, at: new Date().toISOString() });
      return json;
    }
    throw new Error(`gave up on ${label}`);
  }

  const qs = (params) => {
    const s = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null)).toString();
    return s ? `?${s}` : "";
  };

  return {
    mode,
    calls,
    /** Core REST API, e.g. get('/coins/markets', {...}) */
    get(path, params = {}) {
      return enqueue("core", spacing, () => request(base + path + qs(params), path));
    },
    /** Onchain DEX API, e.g. onchain('/networks/solana/new_pools') */
    onchain(path, params = {}) {
      const url = mode === "public"
        ? "https://api.geckoterminal.com/api/v2" + path + qs(params)
        : base + "/onchain" + path + qs(params);
      return enqueue("onchain", onchainSpacing, () => request(url, "/onchain" + path));
    },
  };
}
