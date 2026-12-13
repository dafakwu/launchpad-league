// Launchpad League front end. No framework, no build step.
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const usd = (v, d) => {
  if (v == null || !Number.isFinite(v)) return "–";
  const n = Math.abs(v);
  const s = n >= 1e9 ? (n / 1e9).toFixed(2) + "B" : n >= 1e6 ? (n / 1e6).toFixed(d ?? 1) + "M" : n >= 1e3 ? (n / 1e3).toFixed(d ?? 1) + "K" : n >= 1 ? n.toFixed(d ?? 2) : n.toPrecision(3);
  return (v < 0 ? "-$" : "$") + s;
};
const pct = (v, d = 1) => { if (v == null || !Number.isFinite(v)) return "–"; const s = v.toFixed(d); return (Number(s) > 0 ? "+" : Number(s) === 0 ? "" : "") + (Number(s) === 0 ? (0).toFixed(d) : s) + "%"; };
const share = (v) => (v == null ? "–" : Math.round(v * 100) + "%");
const cls = (v) => (v > 0 ? "up" : v < 0 ? "down" : "");
const MEDALS = ["#facc15", "#cbd5e1", "#d97706"];
const COLORS = {};
const DEX_NAMES = { "meteora-damm-v2": "Meteora DAMM v2", "raydium-clmm": "Raydium CLMM", raydium: "Raydium", orca: "Orca", meteora: "Meteora DLMM", "meteora-dlmm-pro": "Meteora DLMM Pro", humidifi: "HumidiFi", "pancakeswap-v3-solana": "PancakeSwap v3", "saros-dlmm": "Saros DLMM", fluxbeam: "FluxBeam" };
let report = null;
let cohortIdx = 0;

// ---------- theme + api toggle ----------
const savedTheme = localStorage.getItem("ll-theme");
if (savedTheme) document.documentElement.dataset.theme = savedTheme;
$("#themeBtn").onclick = () => {
  const t = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = t;
  localStorage.setItem("ll-theme", t);
  if (report) renderCharts();
};
$("#apiToggle").onchange = (e) => document.body.classList.toggle("show-api", e.target.checked);

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove("show"), 2200);
}

// ---------- data ----------
async function load() {
  // Prefer the live server; fall back to the committed snapshot (static hosting / offline).
  // Static hosting (GitHub Pages) has no /api/report, so only ask for it when served by server.mjs
  // on a local machine. Elsewhere go straight to the committed snapshot: no 404, no console error.
  // server.mjs marks its index.html response with "x-launchpad-server"; plain static hosts don't.
  let local = false;
  try { local = (await fetch(location.href, { method: "HEAD", cache: "no-store" })).headers.get("x-launchpad-server") === "1"; } catch {}
  const snapshot = new URL("data/report.json", new URL("./", location.href)).href;
  for (const url of local ? ["/api/report", snapshot] : [snapshot]) {
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) continue;
      const json = await res.json();
      if (json && json.meta) return json;
    } catch { /* try next */ }
  }
  return null;
}

function setStatus() {
  const el = $("#status");
  const t = new Date(report.meta.generatedAt);
  const time = t.toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZoneName: "short" });
  el.className = "status " + (report.meta.source === "live" ? "live" : "snapshot");
  el.querySelector("span").textContent = (report.meta.source === "live" ? "Live · " : "Snapshot · ") + time;
  el.title = report.meta.source === "live" ? "Built from live Coingecko API data on the server" : "Serving the last saved report (live API unavailable or warming up)";
}

function renderSources() {
  document.querySelectorAll("[data-src]").forEach((el) => {
    const key = el.dataset.src;
    const sec = report[key];
    let chips = [];
    if (key === "insights") chips = ["all sections below"];
    else if (sec?.sources) chips = sec.sources;
    el.innerHTML = chips.map((c) => '<span class="chip">' + esc(c) + "</span>").join("") + (sec?.stale ? '<span class="stale">cached</span>' : "");
  });
}

// ---------- hero ----------
function ring(score, color) {
  const r = 34, c = 2 * Math.PI * r;
  return '<svg class="ring" width="92" height="92" viewBox="0 0 92 92" aria-label="Score ' + score + ' of 100">' +
    '<circle cx="46" cy="46" r="' + r + '" fill="none" stroke="var(--line)" stroke-width="8"/>' +
    '<circle cx="46" cy="46" r="' + r + '" fill="none" stroke="' + color + '" stroke-width="8" stroke-linecap="round" stroke-dasharray="' + (c * score / 100) + " " + c + '" transform="rotate(-90 46 46)"/>' +
    '<text x="46" y="51" text-anchor="middle" font-size="22" font-weight="800" fill="var(--text)">' + score + "</text></svg>";
}

function renderHero() {
  const lp = report.launchpads;
  const el = $("#champion");
  if (!lp?.ok) { el.innerHTML = '<div class="empty">League data unavailable right now.</div>'; return; }
  const [a] = lp.rows;
  el.innerHTML =
    '<div class="eyebrow">Today\'s champion</div>' +
    '<div class="champ-top">' + ring(a.score, a.color) +
      '<div><div class="champ-name">' + esc(a.name) + '</div><span class="kind">' + esc(a.kind) + "</span></div></div>" +
    '<div class="champ-stats">' +
      '<div class="mini"><b class="num">' + share(a.volShare) + '</b><span>of real volume</span></div>' +
      '<div class="mini"><b class="num">' + share(a.buyPressure) + '</b><span>buys</span></div>' +
      '<div class="mini"><b class="num">' + share(a.healthyShare) + '</b><span>healthy pools</span></div></div>' +
    '<div class="podium">' + lp.rows.map((r, i) =>
      '<div class="podium-row"><span class="medal" style="background:' + (MEDALS[i] || "var(--line2)") + '">' + (i + 1) + "</span>" +
      "<div>" + esc(r.name) + '<div class="bar"><i style="width:' + r.score + "%;background:" + r.color + '"></i></div></div>' +
      '<b class="num">' + r.score + "</b></div>").join("") + "</div>" +
    (a.topPool ? '<div class="callout"><span class="eyebrow">Busiest real pool</span><div class="row" style="border:0;padding:4px 0 0"><a class="ext" target="_blank" rel="noopener" href="https://www.geckoterminal.com/solana/pools/' + esc(a.topPool.address) + '">' + esc(a.topPool.name) + '</a><span class="num">' + usd(a.topPool.vol24) + ' <span class="' + cls(a.topPool.change24) + '">' + pct(a.topPool.change24, 0) + "</span></span></div></div>" : "") +
    (() => { const ph = [...lp.rows].sort((x, y) => y.phantomVol - x.phantomVol)[0]; return ph && ph.phantomVol > 0 ? '<div class="callout warn"><span class="eyebrow">👻 Phantom volume filtered</span><p>' + usd(ph.phantomVol) + " of " + esc(ph.name) + "'s reported 24h volume came from pools holding under $1K of liquidity. It is excluded from every score.</p></div>" : ""; })();

  $("#insights").innerHTML = (report.insights || []).map((i) => '<li><span class="tag">' + esc(i.tag) + "</span><span>" + esc(i.text) + "</span></li>").join("") || '<li class="empty">No insights yet.</li>';
  $("#post").textContent = report.post || "";
  $("#postCount").textContent = (report.post || "").length + " / 280";
}

function renderKpis() {
  const s = report.solana, lp = report.launchpads, f = report.fresh, a = report.afterlife, n = report.network;
  const pf = a?.ok ? a.cohorts.find((c) => c.id === "pump-fun") || a.cohorts[0] : null;
  const items = [
    ["SOL", s?.ok ? usd(s.price) : "–", s?.ok ? '<small class="' + cls(s.change24h) + '">' + pct(s.change24h) + " 24h</small>" : ""],
    ["Real launchpad volume", lp?.ok ? usd(lp.totalVol) : "–", '<small class="muted">24h, pools with $1K+ liquidity</small>'],
    ["New pools per hour", f?.ok ? Math.round(f.perHour).toLocaleString() : "–", f?.ok ? '<small class="muted">' + share(f.pctOver5k) + " reach $5K liquidity</small>" : ""],
    ["Median listed Pump.fun coin", pf ? pct(pf.medianAth, 0) : "–", '<small class="muted">from all-time high</small>'],
    ["Solana TPS", n?.ok ? n.tps.toLocaleString() : "–", n?.ok ? '<small class="muted">epoch ' + n.epoch + " · " + Math.round(n.epochProgress * 100) + "% done</small>" : ""],
  ];
  $("#kpis").innerHTML = items.map(([k, v, s2]) => '<div class="kpi"><span>' + k + '</span><b class="num">' + v + "</b>" + s2 + "</div>").join("");
}

// ---------- league ----------
function renderLeague() {
  const lp = report.launchpads;
  if (!lp?.ok) { $("#league").innerHTML = '<tr><td class="empty">Unavailable</td></tr>'; return; }
  lp.rows.forEach((r) => (COLORS[r.id] = r.color));
  $("#formula").textContent = "Score = " + lp.formula + ". Only pools with $1K+ liquidity count." + (lp.inactive?.length ? " No meaningful activity today: " + lp.inactive.map((i) => i.name).join(", ") + "." : "");
  $("#formula2").textContent = lp.formula;
  $("#league").innerHTML =
    "<thead><tr><th>#</th><th>Venue</th><th>Score</th><th class='r'>24h volume</th><th class='r'>Vol. share</th><th class='r'>Txns</th><th class='r'>Buys</th><th class='r'>Healthy</th><th class='r' title='Volume from pools holding under $1K liquidity, excluded from the score'>Phantom vol.</th><th class='r'>New pools</th><th class='r'>Median 24h</th><th>Busiest pool</th></tr></thead><tbody>" +
    lp.rows.map((r, i) =>
      "<tr><td class='rank'>" + (i + 1) + "</td>" +
      "<td><div class='venue'><span class='dot' style='background:" + r.color + "'></span><div>" + esc(r.name) + "<small>" + esc(r.kind) + "</small></div></div></td>" +
      "<td><div class='score'><b class='num'>" + r.score + "</b><div class='bar'><i style='width:" + r.score + "%;background:" + r.color + "'></i></div></div></td>" +
      "<td class='r num'>" + usd(r.vol24) + "</td><td class='r num'>" + share(r.volShare) + "</td>" +
      "<td class='r num'>" + r.txns.toLocaleString() + "</td><td class='r num'>" + share(r.buyPressure) + "</td>" +
      "<td class='r num'>" + share(r.healthyShare) + "</td><td class='r num" + (r.phantomShare > 0.5 ? " down" : "") + "'>" + (r.phantomVol ? usd(r.phantomVol) : "–") + "</td><td class='r num'>" + share(r.freshShare) + "</td>" +
      "<td class='r num " + cls(r.medianChange) + "'>" + pct(r.medianChange) + "</td>" +
      "<td>" + (r.topPool ? "<a class='ext' target='_blank' rel='noopener' href='https://www.geckoterminal.com/solana/pools/" + esc(r.topPool.address) + "'>" + esc(r.topPool.name) + "</a> <span class='muted num'>" + usd(r.topPool.vol24) + "</span>" : "–") + "</td></tr>").join("") +
    "</tbody>";

  const rows = [...lp.rows].sort((a, b) => b.vol24 - a.vol24);
  $("#volShare").innerHTML =
    "<div class='stack'>" + rows.map((r) => "<i title='" + esc(r.name) + " " + share(r.volShare) + "' style='flex:" + Math.max(r.volShare, 0.004) + ";background:" + r.color + "'></i>").join("") + "</div>" +
    "<div class='hbars'>" + rows.map((r) => "<div class='hbar'><span class='venue'><span class='dot' style='background:" + r.color + "'></span>" + esc(r.name) + "</span><div class='bar'><i style='width:" + (r.volShare / rows[0].volShare) * 100 + "%;background:" + r.color + "'></i></div><em class='num'>" + share(r.volShare) + "</em></div>").join("") + "</div>";
}

function renderFresh() {
  const f = report.fresh;
  if (!f?.ok) { $("#freshDex").innerHTML = '<div class="empty">Unavailable</div>'; return; }
  $("#freshSub").textContent = "The last " + f.sampleSize + " Solana pools (" + Math.round(f.spanMinutes) + " min) by venue";
  const max = f.byDex[0]?.share || 1;
  $("#freshDex").innerHTML = "<div class='hbars'>" + f.byDex.slice(0, 9).map((d) =>
    "<div class='hbar'><span class='venue'><span class='dot' style='background:" + (COLORS[d.id] || "var(--dim)") + "'></span>" + esc(DEX_NAMES[d.id] || d.name) + "</span><div class='bar'><i style='width:" + (d.share / max) * 100 + "%;background:" + (COLORS[d.id] || "var(--dim)") + "'></i></div><em class='num'>" + share(d.share) + "</em></div>").join("") + "</div>" +
    "<p class='muted' style='font-size:13px;margin:14px 0 0'>Median new pool: " + usd(f.medianLiq) + " liquidity, " + usd(f.medianFdv) + " FDV. " + share(f.pctOneSided) + " of pools with trades have only buys or only sells so far.</p>";
  $("#freshFeed").innerHTML = poolTable(f.feed, true);
  $("#trending").innerHTML = report.trending?.ok ? poolTable(report.trending.pools, false) : "<tr><td class='empty'>Unavailable</td></tr>";
}

function age(iso) {
  const m = (Date.parse(report.meta.generatedAt) - Date.parse(iso)) / 60000;
  return m < 60 ? Math.max(1, Math.round(m)) + "m" : m < 1440 ? Math.round(m / 60) + "h" : Math.round(m / 1440) + "d";
}

function checks(p) {
  const out = [];
  if (p.mintInfo) {
    const revoked = !p.mintInfo.mintAuthority && !p.mintInfo.freezeAuthority;
    out.push("<span class='pill " + (revoked ? "ok" : "warn") + "' title='Read from the SPL mint account via Solana RPC (" + esc(p.mintInfo.program) + ")'>" + (revoked ? "authorities revoked" : "authority live") + "</span>");
  }
  if (p.gtScore != null) out.push("<span class='pill' title='GeckoTerminal trust score from Coingecko onchain token info'>GT " + Math.round(p.gtScore) + "</span>");
  if (p.holders) out.push("<span class='pill' title='Top-10 holder share'>top-10 " + share(p.holders.top10Share) + "</span>");
  return out.join("") || "<span class='muted'>–</span>";
}

function poolTable(pools, fresh) {
  const venue = (id) => report.launchpads?.rows?.find((r) => r.id === id)?.name || DEX_NAMES[id] || id;
  return "<thead><tr><th>Pool</th><th>Venue</th><th class='r'>Age</th><th class='r'>Liquidity</th><th class='r'>24h vol</th><th class='r'>" + (fresh ? "Since launch" : "24h") + "</th><th class='r'>Buys / sells</th><th>Onchain checks</th><th>Flags</th></tr></thead><tbody>" +
    pools.map((p) => "<tr><td><a class='ext' target='_blank' rel='noopener' href='https://www.geckoterminal.com/solana/pools/" + esc(p.address) + "'>" + esc(p.name) + "</a>" +
      (p.mint ? " <a class='ext muted' style='font-size:12px' target='_blank' rel='noopener' href='https://solscan.io/token/" + esc(p.mint) + "' title='View mint on Solscan'>mint ↗</a>" : "") + "</td>" +
      "<td><span class='venue'><span class='dot' style='background:" + (COLORS[p.dex] || "var(--dim)") + "'></span>" + esc(venue(p.dex)) + "</span></td>" +
      "<td class='r num'>" + age(p.createdAt) + "</td><td class='r num'>" + usd(p.liquidity) + "</td><td class='r num'>" + usd(p.vol24) + "</td>" +
      "<td class='r num " + cls(p.change24) + "'>" + pct(p.change24, 0) + "</td>" +
      "<td class='r num'>" + p.buys.toLocaleString() + " / " + p.sells.toLocaleString() + "</td>" +
      "<td>" + checks(p) + "</td>" +
      "<td>" + ((p.flags || []).filter((f) => !/authority/.test(f)).length ? p.flags.filter((f) => !/authority/.test(f)).map((f) => "<span class='pill warn'>" + esc(f) + "</span>").join("") : "<span class='pill ok'>no flags</span>") + "</td></tr>").join("") + "</tbody>";
}

// ---------- afterlife ----------
function renderAfterlife() {
  const a = report.afterlife;
  if (!a?.ok) { $("#histogram").innerHTML = '<div class="empty">Unavailable</div>'; return; }
  $("#cohortTabs").innerHTML = a.cohorts.map((c, i) => "<button class='tab' role='tab' aria-selected='" + (i === cohortIdx) + "' data-i='" + i + "'>" + esc(c.name) + "</button>").join("");
  $("#cohortTabs").querySelectorAll(".tab").forEach((b) => (b.onclick = () => { cohortIdx = Number(b.dataset.i); renderAfterlife(); }));
  const c = a.cohorts[cohortIdx];
  const W = 640, H = 270, pad = { l: 36, r: 10, t: 18, b: 40 };
  const max = Math.max(...c.buckets.map((b) => b.count), 1);
  const bw = (W - pad.l - pad.r) / c.buckets.length;
  const grad = ["#14f195", "#84cc16", "#facc15", "#fb923c", "#f87171", "#b91c1c"];
  let svg = "<svg viewBox='0 0 " + W + " " + H + "' role='img' aria-label='Drawdown from all-time high histogram'>";
  for (let g = 0; g <= 4; g++) {
    const y = pad.t + (H - pad.t - pad.b) * (1 - g / 4);
    svg += "<line class='grid' x1='" + pad.l + "' x2='" + (W - pad.r) + "' y1='" + y + "' y2='" + y + "'/><text x='" + (pad.l - 8) + "' y='" + (y + 4) + "' text-anchor='end'>" + Math.round((max * g) / 4) + "</text>";
  }
  c.buckets.forEach((b, i) => {
    const h = ((H - pad.t - pad.b) * b.count) / max;
    const x = pad.l + i * bw + 8, y = H - pad.b - h;
    svg += "<rect x='" + x + "' y='" + y + "' width='" + (bw - 16) + "' height='" + Math.max(h, 1) + "' rx='6' fill='" + grad[i] + "'><title>" + b.count + " coins " + b.label + " below ATH</title></rect>";
    svg += "<text x='" + (x + (bw - 16) / 2) + "' y='" + (y - 6) + "' text-anchor='middle' style='fill:var(--text);font-weight:700'>" + b.count + "</text>";
    svg += "<text x='" + (x + (bw - 16) / 2) + "' y='" + (H - pad.b + 18) + "' text-anchor='middle'>" + b.label + "</text>";
  });
  svg += "<text x='" + (W / 2) + "' y='" + (H - 4) + "' text-anchor='middle'>Below all-time high</text></svg>";
  $("#histogram").innerHTML = svg;
  $("#cohortStats").innerHTML =
    "<div class='mini'><b class='num down'>" + pct(c.medianAth, 0) + "</b><span>median from ATH (" + c.count + " coins)</span></div>" +
    "<div class='mini'><b class='num'>" + share(c.pctDown90) + "</b><span>down 90% or more</span></div>" +
    "<div class='mini'><b class='num " + cls(c.median7d) + "'>" + pct(c.median7d) + "</b><span>median 7d · " + share(c.pctGreen7d) + " green</span></div>" +
    "<div class='mini'><b class='num " + cls(c.median30d) + "'>" + pct(c.median30d) + "</b><span>median 30d · " + share(c.pctGreen30d) + " green</span></div>" +
    "<div class='survivors'><h3>Closest to their highs (over $1M market cap)</h3>" +
    c.survivors.map((s) => "<div class='row'><a class='coin ext' style='border:0' target='_blank' rel='noopener' href='https://www.coingecko.com/en/coins/" + esc(s.id) + "'><img src='" + esc(s.image) + "' alt='' loading='lazy'/><span>" + esc(s.symbol) + (s.name.toUpperCase() !== s.symbol ? " <span class='muted'>" + esc(s.name) + "</span>" : "") + "</span></a><span class='num'><span class='" + cls(s.athChange) + "'>" + pct(s.athChange, 0) + "</span> <span class='muted'>· " + usd(s.marketCap) + "</span></span></div>").join("") + "</div>";
}

// ---------- tail index ----------
function renderTail() {
  const t = report.tailIndex;
  if (!t?.ok) { $("#tailChart").innerHTML = '<div class="empty">Unavailable</div>'; return; }
  $("#tailSub").textContent = "Equal-weight basket of the " + t.members.length + " largest Pump.fun-ecosystem coins vs SOL, " + t.days + " days, indexed to 100";
  const W = 760, H = 300, pad = { l: 40, r: 64, t: 16, b: 28 };
  const all = [...t.sol, ...t.tail].map((p) => p[1]);
  const lo = Math.floor(Math.min(...all) / 10) * 10, hi = Math.ceil(Math.max(...all) / 10) * 10;
  const t0 = t.sol[0][0], t1 = t.sol.at(-1)[0];
  const X = (ts) => pad.l + ((ts - t0) / (t1 - t0 || 1)) * (W - pad.l - pad.r);
  const Y = (v) => pad.t + (1 - (v - lo) / (hi - lo || 1)) * (H - pad.t - pad.b);
  const path = (s) => s.map((p, i) => (i ? "L" : "M") + X(p[0]).toFixed(1) + " " + Y(p[1]).toFixed(1)).join(" ");
  const green = getComputedStyle(document.documentElement).getPropertyValue("--green").trim();
  let svg = "<div class='legend'><span><i style='background:#9945ff'></i>SOL " + pct(t.solReturn) + "</span><span><i style='background:" + green + "'></i>Long-tail basket " + pct(t.tailReturn) + "</span></div>";
  svg += "<svg viewBox='0 0 " + W + " " + H + "' role='img' aria-label='Tail index versus SOL'>";
  const steps = 5;
  for (let g = 0; g <= steps; g++) {
    const v = lo + ((hi - lo) * g) / steps, y = Y(v);
    svg += "<line class='grid' x1='" + pad.l + "' x2='" + (W - pad.r) + "' y1='" + y + "' y2='" + y + "'/><text x='" + (pad.l - 8) + "' y='" + (y + 4) + "' text-anchor='end'>" + Math.round(v) + "</text>";
  }
  if (lo < 100 && hi > 100) svg += "<line x1='" + pad.l + "' x2='" + (W - pad.r) + "' y1='" + Y(100) + "' y2='" + Y(100) + "' stroke='var(--dim)' stroke-dasharray='4 4'/>";
  [0, Math.floor(t.sol.length / 2), t.sol.length - 1].forEach((i) => {
    const d = new Date(t.sol[i][0]);
    svg += "<text x='" + X(t.sol[i][0]) + "' y='" + (H - 6) + "' text-anchor='" + (i === 0 ? "start" : i === t.sol.length - 1 ? "end" : "middle") + "'>" + d.toLocaleDateString([], { month: "short", day: "numeric" }) + "</text>";
  });
  const area = path(t.tail) + " L" + X(t.tail.at(-1)[0]) + " " + (H - pad.b) + " L" + X(t.tail[0][0]) + " " + (H - pad.b) + " Z";
  svg += "<defs><linearGradient id='ta' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='" + green + "' stop-opacity='.25'/><stop offset='1' stop-color='" + green + "' stop-opacity='0'/></linearGradient></defs>";
  svg += "<path d='" + area + "' fill='url(#ta)'/>";
  svg += "<path d='" + path(t.sol) + "' fill='none' stroke='#9945ff' stroke-width='2.5' stroke-linejoin='round'/>";
  svg += "<path d='" + path(t.tail) + "' fill='none' stroke='" + green + "' stroke-width='2.5' stroke-linejoin='round'/>";
  const lastS = t.sol.at(-1), lastT = t.tail.at(-1);
  svg += "<text x='" + (X(lastS[0]) + 6) + "' y='" + (Y(lastS[1]) + 4) + "' style='fill:#9945ff;font-weight:700'>" + Math.round(lastS[1]) + "</text>";
  svg += "<text x='" + (X(lastT[0]) + 6) + "' y='" + (Y(lastT[1]) + 4) + "' style='fill:" + green + ";font-weight:700'>" + Math.round(lastT[1]) + "</text>";
  svg += "</svg>";
  $("#tailChart").innerHTML = svg;
  $("#members").innerHTML = t.members.map((m) => "<li class='row'><a class='coin ext' style='border:0' target='_blank' rel='noopener' href='https://www.coingecko.com/en/coins/" + esc(m.id) + "'><img src='" + esc(m.image) + "' alt='' loading='lazy'/><span>" + esc(m.symbol) + "</span></a><span class='num " + cls(m.ret) + "'>" + pct(m.ret) + "</span></li>").join("");
}

function renderEcosystems() {
  const e = report.ecosystems;
  if (!e?.ok) { $("#ecosystems").innerHTML = '<div class="empty">Unavailable</div>'; return; }
  $("#ecosystems").innerHTML = e.items.map((c) => "<div class='eco'><span class='muted' style='font-size:13px'>" + esc(c.name) + "</span><b class='num'>" + usd(c.marketCap) + "</b><span class='num " + cls(c.change24h) + "' style='font-size:13px'>" + pct(c.change24h) + " 24h</span> <span class='muted num' style='font-size:13px'>· vol " + usd(c.volume24h) + "</span><div class='logos'>" + (c.top3 || []).map((u) => "<img src='" + esc(u) + "' alt='' loading='lazy'/>").join("") + "</div></div>").join("");
}

function renderMeta() {
  $("#metaLine").textContent = "Report built in " + Math.round(report.meta.durationMs / 1000) + "s from " + report.meta.calls + " API calls (Coingecko mode: " + report.meta.mode + "). Endpoints: " + (report.meta.endpoints || []).join(", ");
}

function renderCharts() { renderAfterlife(); renderTail(); }

// ---------- share card ----------
function drawCard() {
  const c = document.createElement("canvas");
  c.width = 1200; c.height = 675;
  const x = c.getContext("2d");
  const g = x.createLinearGradient(0, 0, 1200, 675);
  g.addColorStop(0, "#0b0716"); g.addColorStop(1, "#04130d");
  x.fillStyle = g; x.fillRect(0, 0, 1200, 675);
  const bar = x.createLinearGradient(0, 0, 1200, 0);
  bar.addColorStop(0, "#9945ff"); bar.addColorStop(1, "#14f195");
  x.fillStyle = bar; x.fillRect(0, 0, 1200, 8);
  x.fillStyle = "#8b97a8"; x.font = "600 26px system-ui, sans-serif";
  x.fillText("LAUNCHPAD LEAGUE · " + new Date(report.meta.generatedAt).toLocaleDateString([], { month: "long", day: "numeric", year: "numeric" }).toUpperCase(), 64, 80);
  const lp = report.launchpads?.ok ? report.launchpads.rows : [];
  if (lp[0]) {
    x.fillStyle = "#facc15"; x.font = "700 28px system-ui, sans-serif"; x.fillText("TODAY'S CHAMPION", 64, 150);
    x.fillStyle = "#ffffff"; x.font = "800 92px system-ui, sans-serif"; x.fillText(lp[0].name, 64, 240);
    x.fillStyle = "#14f195"; x.font = "700 40px system-ui, sans-serif"; x.fillText(lp[0].score + "/100 · " + share(lp[0].volShare) + " of real launchpad volume", 64, 300);
  }
  lp.slice(0, 5).forEach((r, i) => {
    const y = 370 + i * 44;
    x.fillStyle = "#8b97a8"; x.font = "600 26px system-ui, sans-serif"; x.fillText(i + 1 + ".", 64, y);
    x.fillStyle = "#e8edf5"; x.fillText(r.name, 104, y);
    x.fillStyle = "#1e2736"; x.fillRect(400, y - 18, 300, 14);
    x.fillStyle = r.color; x.fillRect(400, y - 18, 3 * r.score, 14);
    x.fillStyle = "#e8edf5"; x.fillText(String(r.score), 720, y);
  });
  const stats = [];
  if (report.fresh?.ok) stats.push([Math.round(report.fresh.perHour).toLocaleString(), "new pools / hour"]);
  const pf = report.afterlife?.ok ? report.afterlife.cohorts.find((c2) => c2.id === "pump-fun") : null;
  if (pf) stats.push([pct(pf.medianAth, 0), "median listed Pump.fun coin vs ATH"]);
  if (report.tailIndex?.ok) stats.push([pct(report.tailIndex.tailReturn, 0) + " vs " + pct(report.tailIndex.solReturn, 0), "long tail vs SOL, 30d"]);
  stats.forEach(([v, l], i) => {
    const y = 370 + i * 80;
    x.fillStyle = "#ffffff"; x.font = "800 40px system-ui, sans-serif"; x.fillText(v, 800, y);
    x.fillStyle = "#8b97a8"; x.font = "500 20px system-ui, sans-serif"; x.fillText(l, 800, y + 28);
  });
  x.fillStyle = "#8b97a8"; x.font = "600 22px system-ui, sans-serif";
  x.fillText("Data by Coingecko API · Solana onchain data", 64, 630);
  return c;
}

$("#copyPost").onclick = async () => {
  try { await navigator.clipboard.writeText(report?.post || ""); toast("Post copied"); }
  catch { toast("Copy failed, select the text instead"); }
};
$("#downloadCard").onclick = () => {
  if (!report) return;
  const a = document.createElement("a");
  a.download = "launchpad-league-" + report.meta.generatedAt.slice(0, 10) + ".png";
  a.href = drawCard().toDataURL("image/png");
  a.click();
  toast("Share card downloaded");
};

// ---------- boot ----------
async function boot() {
  const next = await load();
  if (!next) { $("#status span").textContent = "No data"; return; }
  report = next;
  setStatus(); renderHero(); renderKpis(); renderLeague(); renderFresh(); renderCharts(); renderEcosystems(); renderMeta(); renderSources();
}
boot();
setInterval(boot, 5 * 60 * 1000);
