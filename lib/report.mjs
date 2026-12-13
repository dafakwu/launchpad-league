/**
 * Builds the Launchpad League report: every number on the page comes from here,
 * and every section records which Coingecko / Solana endpoints it used.
 */
export const LAUNCHPADS = [
  { id: "pump-fun", name: "Pump.fun", kind: "Bonding curve", color: "#4ade80" },
  { id: "pumpswap", name: "PumpSwap", kind: "Graduation AMM", color: "#22c55e" },
  { id: "letsbonk-fun", name: "LetsBonk.fun", kind: "Bonding curve", color: "#fb923c" },
  { id: "raydium-launchlab", name: "Raydium LaunchLab", kind: "Bonding curve", color: "#a78bfa" },
  { id: "meteora-dbc", name: "Meteora DBC", kind: "Bonding curve", color: "#f472b6" },
  { id: "bags-fm", name: "Bags", kind: "Launchpad", color: "#facc15" },
  { id: "heaven", name: "Heaven", kind: "Launchpad", color: "#38bdf8" },
  { id: "boop-fun", name: "Boop.fun", kind: "Bonding curve", color: "#f87171" },
  { id: "moonit", name: "Moonit", kind: "Bonding curve", color: "#94a3b8" },
];

export const ECOSYSTEM_CATEGORIES = [
  "solana-meme-coins", "pump-fun", "letsbonk-fun-ecosystem", "bags-fm-ecosystem",
  "believe-app-ecosystem", "jupiter-dtf", "moonshot-ecosystem", "token-2022",
];

export const COHORTS = [
  { id: "pump-fun", name: "Pump.fun ecosystem" },
  { id: "letsbonk-fun-ecosystem", name: "BONK.fun ecosystem" },
  { id: "solana-meme-coins", name: "All Solana memes" },
];

const STABLE = /usd|eur|stable/i;
const num = (v) => (v === null || v === undefined || v === "" ? 0 : Number(v));
const median = (arr) => {
  const a = arr.filter((x) => Number.isFinite(x)).sort((x, y) => x - y);
  if (!a.length) return null;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
};
const clamp01 = (x) => Math.max(0, Math.min(1, x));
export const fmtUsd = (v) => {
  const n = Math.abs(v);
  const s = n >= 1e9 ? (n / 1e9).toFixed(2) + "B" : n >= 1e6 ? (n / 1e6).toFixed(1) + "M" : n >= 1e3 ? (n / 1e3).toFixed(1) + "K" : n.toFixed(n < 1 ? 4 : 0);
  return (v < 0 ? "-$" : "$") + s;
};
const pct = (v, d = 0) => (v > 0 ? "+" : "") + v.toFixed(d) + "%";

/** Normalise a GeckoTerminal-style pool object. */
export function mapPool(p) {
  const a = p.attributes;
  const tx = a.transactions?.h24 || {};
  const mint = p.relationships?.base_token?.data?.id?.replace(/^solana_/, "") || null;
  return {
    address: a.address,
    name: a.name,
    symbol: (a.name || "").split(" / ")[0],
    dex: p.relationships?.dex?.data?.id || "unknown",
    mint,
    createdAt: a.pool_created_at,
    priceUsd: num(a.base_token_price_usd),
    fdv: num(a.fdv_usd),
    liquidity: num(a.reserve_in_usd),
    vol24: num(a.volume_usd?.h24),
    vol1h: num(a.volume_usd?.h1),
    change24: num(a.price_change_percentage?.h24),
    change1h: num(a.price_change_percentage?.h1),
    buys: num(tx.buys),
    sells: num(tx.sells),
    buyers: num(tx.buyers),
    sellers: num(tx.sellers),
  };
}

export function poolFlags(p) {
  const flags = [];
  if (p.liquidity < 5000) flags.push("thin liquidity");
  if (p.buys + p.sells > 10 && (p.sells === 0 || p.buys === 0)) flags.push("one-sided flow");
  if (p.liquidity > 0 && p.fdv / p.liquidity > 25) flags.push("FDV ≫ liquidity");
  if (p.liquidity > 0 && p.vol24 / p.liquidity > 30) flags.push("churn > 30× pool");
  if (p.mintInfo?.mintAuthority) flags.push("mint authority live");
  if (p.mintInfo?.freezeAuthority) flags.push("freeze authority live");
  if (p.honeypot === "yes") flags.push("honeypot");
  if (p.holders && p.holders.top10Share > 0.5) flags.push("top-10 hold " + Math.round(p.holders.top10Share * 100) + "%");
  return flags;
}

async function section(name, sources, fn, log) {
  try {
    const data = await fn();
    return { ok: true, sources, ...data };
  } catch (err) {
    log(`section ${name} failed: ${err.message}`);
    return { ok: false, sources, error: err.message };
  }
}

export async function buildReport({ cg, sol, log = console.log, prev = null }) {
  const t0 = Date.now();
  const report = { meta: { version: 1, mode: cg.mode, generatedAt: null } };

  // Kick off the two independent queues (core REST + onchain) in parallel.
  const coreJobs = (async () => {
    report.solana = await section("solana", ["/coins/markets?ids=solana"], async () => {
      const [s] = await cg.get("/coins/markets", { vs_currency: "usd", ids: "solana", price_change_percentage: "24h,7d,30d" });
      return { price: s.current_price, change24h: s.price_change_percentage_24h_in_currency, change7d: s.price_change_percentage_7d_in_currency, change30d: s.price_change_percentage_30d_in_currency, marketCap: s.market_cap, image: s.image };
    }, log);

    report.ecosystems = await section("ecosystems", ["/coins/categories"], async () => {
      const cats = await cg.get("/coins/categories", { order: "market_cap_desc" });
      const byId = new Map(cats.map((c) => [c.id, c]));
      const items = ECOSYSTEM_CATEGORIES.map((id) => byId.get(id)).filter((c) => c && c.market_cap)
        .map((c) => ({ id: c.id, name: c.name, marketCap: c.market_cap, change24h: c.market_cap_change_24h, volume24h: c.volume_24h, top3: c.top_3_coins || [] }));
      return { items };
    }, log);

    report.afterlife = await section("afterlife", ["/coins/markets?category=…"], async () => {
      const cohorts = [];
      for (const c of COHORTS) {
        const coins = (await cg.get("/coins/markets", { vs_currency: "usd", category: c.id, order: "market_cap_desc", per_page: 250, page: 1, price_change_percentage: "7d,30d" }))
          .filter((x) => x.market_cap > 0 && x.ath > 0 && !STABLE.test(x.symbol));
        const ath = coins.map((x) => x.ath_change_percentage);
        const buckets = [
          { label: "0–25%", min: -25, max: 0.01 }, { label: "25–50%", min: -50, max: -25 },
          { label: "50–75%", min: -75, max: -50 }, { label: "75–90%", min: -90, max: -75 },
          { label: "90–99%", min: -99, max: -90 }, { label: "99%+", min: -101, max: -99 },
        ].map((b) => ({ label: b.label, count: ath.filter((v) => v <= b.max && v > b.min).length }));
        const g7 = coins.filter((x) => x.price_change_percentage_7d_in_currency != null);
        const g30 = coins.filter((x) => x.price_change_percentage_30d_in_currency != null);
        cohorts.push({
          id: c.id, name: c.name, count: coins.length,
          medianAth: median(ath),
          pctDown90: coins.length ? ath.filter((v) => v <= -90).length / coins.length : 0,
          pctNearAth: coins.length ? ath.filter((v) => v > -25).length / coins.length : 0,
          pctGreen7d: g7.length ? g7.filter((x) => x.price_change_percentage_7d_in_currency > 0).length / g7.length : 0,
          pctGreen30d: g30.length ? g30.filter((x) => x.price_change_percentage_30d_in_currency > 0).length / g30.length : 0,
          median7d: median(g7.map((x) => x.price_change_percentage_7d_in_currency)),
          median30d: median(g30.map((x) => x.price_change_percentage_30d_in_currency)),
          buckets,
          survivors: coins.filter((x) => x.market_cap > 1e6).sort((a, b) => b.ath_change_percentage - a.ath_change_percentage).slice(0, 5)
            .map((x) => ({ id: x.id, symbol: x.symbol.toUpperCase(), name: x.name, image: x.image, athChange: x.ath_change_percentage, marketCap: x.market_cap })),
          leaders: coins.slice(0, 12).map((x) => ({ id: x.id, symbol: x.symbol.toUpperCase(), name: x.name, image: x.image, marketCap: x.market_cap, change7d: x.price_change_percentage_7d_in_currency })),
        });
      }
      return { cohorts };
    }, log);

    report.tailIndex = await section("tailIndex", ["/coins/{id}/market_chart"], async () => {
      const cohort = report.afterlife.ok ? report.afterlife.cohorts.find((c) => c.id === "pump-fun") : null;
      if (!cohort) throw new Error("no cohort");
      const members = cohort.leaders.slice(0, 10);
      const fetchSeries = async (id) => (await cg.get(`/coins/${id}/market_chart`, { vs_currency: "usd", days: 30, interval: "daily" })).prices;
      const solSeries = await fetchSeries("solana");
      const norm = (s) => s.map(([t, v]) => [t, (v / s[0][1]) * 100]);
      const solN = norm(solSeries);
      const memberSeries = [];
      for (const m of members) {
        try {
          const s = await fetchSeries(m.id);
          if (s.length >= solSeries.length - 1) memberSeries.push({ ...m, series: norm(s), ret: (s.at(-1)[1] / s[0][1] - 1) * 100 });
        } catch (err) { log("tail member " + m.id + " skipped: " + err.message); }
      }
      if (!memberSeries.length) throw new Error("no member series");
      const len = Math.min(solN.length, ...memberSeries.map((m) => m.series.length));
      const tail = Array.from({ length: len }, (_, i) => [solN[i][0], memberSeries.reduce((s, m) => s + m.series[i][1], 0) / memberSeries.length]);
      return {
        days: 30,
        sol: solN.slice(0, len),
        tail,
        solReturn: solN[len - 1][1] - 100,
        tailReturn: tail[len - 1][1] - 100,
        members: memberSeries.map(({ series, ...m }) => m).sort((a, b) => b.ret - a.ret),
      };
    }, log);
  })();

  const onchainJobs = (async () => {
    report.launchpads = await section("launchpads", ["/onchain/networks/solana/dexes/{dex}/pools"], async () => {
      const rows = [];
      const inactive = [];
      for (const lp of LAUNCHPADS) {
        try {
          const all = [];
          for (let page = 1; page <= 2; page++) {
            const res = await cg.onchain(`/networks/solana/dexes/${lp.id}/pools`, { sort: "h24_volume_usd_desc", page });
            all.push(...(res.data || []).map(mapPool));
            if ((res.data || []).length < 20) break;
          }
          // "Phantom" pools report volume but hold under $1K of liquidity: drained, rugged or wash-traded.
          const pools = all.filter((p) => p.liquidity >= 1000);
          const phantom = all.filter((p) => p.liquidity < 1000);
          const vol24 = pools.reduce((s, p) => s + p.vol24, 0);
          const phantomVol = phantom.reduce((s, p) => s + p.vol24, 0);
          if (vol24 < 1000) { inactive.push({ id: lp.id, name: lp.name, scanned: all.length, phantomVol }); continue; }
          const buys = pools.reduce((s, p) => s + p.buys, 0);
          const sells = pools.reduce((s, p) => s + p.sells, 0);
          const healthy = pools.filter((p) => p.liquidity >= 10000 && p.change24 > -50 && p.buys > 0 && p.sells > 0);
          rows.push({
            ...lp,
            scanned: all.length,
            pools: pools.length,
            vol24, phantomVol,
            phantomShare: vol24 + phantomVol ? phantomVol / (vol24 + phantomVol) : 0,
            liquidity: pools.reduce((s, p) => s + p.liquidity, 0),
            txns: buys + sells, buys, sells,
            buyPressure: buys + sells ? buys / (buys + sells) : 0,
            medianLiq: median(pools.map((p) => p.liquidity)),
            medianChange: median(pools.map((p) => p.change24)),
            healthyShare: pools.length ? healthy.length / pools.length : 0,
            topPool: pools[0] ? { name: pools[0].name, address: pools[0].address, vol24: pools[0].vol24, change24: pools[0].change24 } : null,
          });
        } catch (err) { log("launchpad " + lp.id + " skipped: " + err.message); }
      }
      if (!rows.length) throw new Error("no launchpad data");
      return { rows, inactive };
    }, log);

    report.fresh = await section("fresh", ["/onchain/networks/solana/new_pools"], async () => {
      const pools = [];
      for (let page = 1; page <= 5; page++) {
        const res = await cg.onchain("/networks/solana/new_pools", { page });
        for (const p of (res.data || []).map(mapPool)) if (!pools.some((x) => x.address === p.address)) pools.push(p);
      }
      const times = pools.map((p) => Date.parse(p.createdAt)).filter(Number.isFinite);
      const spanMinutes = Math.max(1, (Math.max(...times) - Math.min(...times)) / 60000);
      const counts = new Map();
      for (const p of pools) counts.set(p.dex, (counts.get(p.dex) || 0) + 1);
      const byDex = [...counts].map(([id, count]) => ({ id, name: LAUNCHPADS.find((l) => l.id === id)?.name || id, count, share: count / pools.length })).sort((a, b) => b.count - a.count);
      const withFlow = pools.filter((p) => p.buys + p.sells > 0);
      return {
        sampleSize: pools.length,
        spanMinutes,
        perHour: (pools.length / spanMinutes) * 60,
        byDex,
        pctOver5k: pools.length ? pools.filter((p) => p.liquidity >= 5000).length / pools.length : 0,
        medianLiq: median(pools.map((p) => p.liquidity)),
        medianFdv: median(pools.map((p) => p.fdv)),
        pctOneSided: withFlow.length ? withFlow.filter((p) => p.sells === 0 || p.buys === 0).length / withFlow.length : 0,
        feed: pools.sort((a, b) => b.vol24 - a.vol24).slice(0, 12),
      };
    }, log);

    report.trending = await section("trending", ["/onchain/networks/solana/trending_pools"], async () => {
      const res = await cg.onchain("/networks/solana/trending_pools", { page: 1 });
      return { pools: (res.data || []).map(mapPool).slice(0, 10) };
    }, log);
  })();

  await Promise.all([coreJobs, onchainJobs]);

  // Solana RPC: network pulse, then a token check on the busiest fresh and trending pools:
  // mint/freeze authority from the SPL mint account (Solana RPC) + Coingecko onchain token info.
  report.network = await section("network", ["solana:getRecentPerformanceSamples", "solana:getEpochInfo"], async () => sol.networkPulse(), log);
  let holdersAvailable = true;
  const checked = new Map();
  for (const list of [report.fresh?.feed, report.trending?.pools]) {
    if (!list) continue;
    for (const p of list.slice(0, 8)) {
      if (!p.mint) continue;
      if (checked.has(p.mint)) { Object.assign(p, checked.get(p.mint)); continue; }
      const extra = {};
      try { extra.mintInfo = await sol.mintInfo(p.mint); } catch (err) { log("mint " + p.mint + ": " + err.message); }
      try {
        const info = (await cg.onchain(`/networks/solana/tokens/${p.mint}/info`)).data.attributes;
        extra.gtScore = info.gt_score ?? null;
        extra.honeypot = info.is_honeypot ?? null;
        const top10 = info.holders?.distribution_percentage?.top_10;
        if (top10 != null) extra.holders = { top10Share: Number(top10) / 100, count: info.holders.count, source: "coingecko" };
      } catch (err) { log("token info " + p.mint + ": " + err.message); }
      if (!extra.holders && holdersAvailable) {
        try { const h = await sol.holderConcentration(p.mint); if (h) extra.holders = { ...h, source: "solana-rpc" }; }
        catch { holdersAvailable = false; log("getTokenLargestAccounts unavailable on this RPC, skipping holder reads"); }
      }
      checked.set(p.mint, extra);
      Object.assign(p, extra);
    }
  }
  if (report.fresh) report.fresh.sources = [...report.fresh.sources, "/onchain/networks/solana/tokens/{address}/info", "solana:getAccountInfo"];
  if (report.trending) report.trending.sources = [...report.trending.sources, "/onchain/networks/solana/tokens/{address}/info", "solana:getAccountInfo"];
  for (const list of [report.fresh?.feed, report.trending?.pools]) if (list) for (const p of list) p.flags = poolFlags(p);

  scoreLeague(report);
  report.insights = buildInsights(report, prev);
  report.post = buildPost(report);
  report.meta.generatedAt = new Date().toISOString();
  report.meta.durationMs = Date.now() - t0;
  report.meta.calls = [...cg.calls, ...sol.calls].length;
  report.meta.endpoints = [...new Set([...cg.calls, ...sol.calls].map((c) => c.endpoint.replace(/\/coins\/(?!markets|categories)[^/]+\/market_chart/, "/coins/{id}/market_chart").replace(/dexes\/[^/]+\/pools/, "dexes/{dex}/pools").replace(/tokens\/[^/]+\/info/, "tokens/{address}/info")))];
  return report;
}

export function scoreLeague(report) {
  const lp = report.launchpads;
  if (!lp?.ok) return;
  const totalVol = lp.rows.reduce((s, r) => s + r.vol24, 0) || 1;
  const fresh = report.fresh?.ok ? report.fresh.byDex : [];
  const maxLogVol = Math.max(...lp.rows.map((r) => Math.log10(1 + r.vol24)));
  const freshShareOf = (id) => fresh.find((f) => f.id === id)?.share || 0;
  const maxFresh = Math.max(0.0001, ...lp.rows.map((r) => freshShareOf(r.id)));
  for (const r of lp.rows) {
    r.volShare = r.vol24 / totalVol;
    r.freshShare = freshShareOf(r.id);
    r.score = Math.round(
      40 * (Math.log10(1 + r.vol24) / maxLogVol) +
      20 * r.healthyShare +
      20 * clamp01((r.buyPressure - 0.4) / 0.2) +
      20 * (r.freshShare / maxFresh)
    );
  }
  lp.rows.sort((a, b) => b.score - a.score);
  lp.totalVol = totalVol;
  lp.formula = "40 × real 24h volume (log scale, vs leader) + 20 × healthy-pool share + 20 × buy pressure (40%→60% mapped 0→1) + 20 × share of brand-new pools (vs leader)";
}

export function buildInsights(r, prev) {
  const out = [];
  if (r.launchpads?.ok) {
    const [a, b] = r.launchpads.rows;
    let t = `${a.name} tops the league at ${a.score}/100, with ${Math.round(a.volShare * 100)}% of real launchpad volume (${fmtUsd(a.vol24)} across ${a.pools} pools with $1K+ liquidity).`;
    const p = prev?.launchpads?.rows?.find((x) => x.id === a.id);
    if (p?.volShare) t += ` Share was ${Math.round(p.volShare * 100)}% in the previous report.`;
    out.push({ tag: "League", text: t });
    if (b) out.push({ tag: "Runner-up", text: `${b.name} is second at ${b.score}/100. ${Math.round(b.healthyShare * 100)}% of its top pools are healthy (≥$10K liquidity, not down 50%+, two-sided flow) vs ${Math.round(a.healthyShare * 100)}% for ${a.name}.` });
    const bp = [...r.launchpads.rows].sort((x, y) => y.buyPressure - x.buyPressure)[0];
    const ph = [...r.launchpads.rows].sort((x, y) => y.phantomVol - x.phantomVol)[0];
    if (ph && ph.phantomVol > 0) out.push({ tag: "Phantom volume", text: `${fmtUsd(ph.phantomVol)} of ${ph.name}'s reported 24h volume (${Math.round(ph.phantomShare * 100)}% of its busiest pools) came from pools holding under $1K of liquidity. The league counts only real pools.` });
    out.push({ tag: "Flow", text: `Strongest buy pressure: ${bp.name}, where ${Math.round(bp.buyPressure * 100)}% of 24h trades in its top pools were buys.` });
  }
  if (r.fresh?.ok) {
    const f = r.fresh;
    const top = f.byDex[0];
    out.push({ tag: "Fresh", text: `Solana is minting about ${Math.round(f.perHour).toLocaleString('en-US')} new pools an hour. Of the last ${f.sampleSize}, ${Math.round(top.share * 100)}% launched on ${top.name}, and only ${Math.round(f.pctOver5k * 100)}% hold $5K+ liquidity.` });
  }
  if (r.afterlife?.ok) {
    const c = r.afterlife.cohorts.find((x) => x.id === "pump-fun") || r.afterlife.cohorts[0];
    out.push({ tag: "Afterlife", text: `Even among the ${c.count} ${c.name} tokens big enough to be listed on Coingecko, the median sits ${Math.abs(Math.round(c.medianAth))}% below its all-time high, and ${Math.round(c.pctDown90 * 100)}% are down 90% or more.` });
  }
  if (r.tailIndex?.ok) {
    const t = r.tailIndex;
    const beat = t.tailReturn > t.solReturn;
    out.push({ tag: "Tail vs SOL", text: `Over 30 days an equal-weight basket of the ${t.members.length} largest Pump.fun-ecosystem coins returned ${pct(t.tailReturn, 1)} vs ${pct(t.solReturn, 1)} for SOL, so the long tail ${beat ? 'beat' : 'lagged'} the head by ${Math.abs(t.tailReturn - t.solReturn).toFixed(1)} points.` });
  }
  if (r.network?.ok) out.push({ tag: "Network", text: `Solana is processing ${r.network.tps.toLocaleString('en-US')} transactions a second in epoch ${r.network.epoch}, ${Math.round(r.network.epochProgress * 100)}% through.` });
  return out;
}

export function buildPost(r) {
  const lines = ["Solana launchpad league, today:"];
  if (r.launchpads?.ok) {
    const [a, b] = r.launchpads.rows;
    lines.push(`🥇 ${a.name}: ${a.score}/100, ${Math.round(a.volShare * 100)}% of volume`);
    if (b) lines.push(`🥈 ${b.name}: ${b.score}/100`);
    const ph = [...r.launchpads.rows].sort((x, y) => y.phantomVol - x.phantomVol)[0];
    if (ph?.phantomVol > 1e6) lines.push(`👻 ${fmtUsd(ph.phantomVol)} of ${ph.name} volume came from pools with <$1K liquidity`);
  }
  if (r.fresh?.ok) lines.push(`🧪 ~${Math.round(r.fresh.perHour).toLocaleString('en-US')} new pools/hr, ${Math.round(r.fresh.pctOver5k * 100)}% with $5K+ liquidity`);
  if (r.afterlife?.ok) {
    const c = r.afterlife.cohorts.find((x) => x.id === "pump-fun") || r.afterlife.cohorts[0];
    lines.push(`🪦 Median listed Pump.fun coin: ${Math.round(c.medianAth)}% from ATH`);
  }
  if (r.tailIndex?.ok) lines.push(`📉 Tail ${pct(r.tailIndex.tailReturn)} vs SOL ${pct(r.tailIndex.solReturn)} (30d)`);
  lines.push("", "Data by @coingecko API");
  let text = lines.join("\n");
  while (text.length > 280 && lines.length > 3) { lines.splice(lines.length - 3, 1); text = lines.join("\n"); }
  return text;
}
