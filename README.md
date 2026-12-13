# Launchpad League

**The daily scoreboard for Solana's launchpads and long-tail tokens.**
Which launchpad is actually winning today, how many of its tokens survive, and does the long tail beat SOL? Launchpad League turns Coingecko API onchain and market data into a ranked league table, plain-English insights, a ready-to-post summary and a downloadable share card.

> Built for **Long Tail: a Coingecko API Hackathon on Solana**, track **Analytics, Data & Media**.
> Data by [Coingecko API](https://www.coingecko.com/en/api).

**Live demo:** https://dafakwu.github.io/launchpad-league/

![Launchpad League dashboard](docs/screenshots/dashboard-dark.png)

## The problem

Thousands of Solana tokens launch every hour across Pump.fun, LetsBonk, Raydium LaunchLab, Meteora DBC, Bags, Heaven and more. Traders, creators and researchers keep asking the same questions, and the answers are scattered across a dozen dashboards:

- Which launchpad is winning **right now**, and is that volume real, or reported by drained pools with no liquidity left?
- How many new pools are being created, and how many get real liquidity?
- Of the tokens that "made it", how many are still anywhere near their highs?
- Is the long tail outperforming SOL, or bleeding against it?

Launchpad League answers all four on one page, every day, with the endpoint behind every number one toggle away. Crypto writers can copy the generated post or download the share card and publish in seconds.

## What's on the page

| Section | What it tells you |
| --- | --- |
| **Today's champion + league table** | Nine Solana launch venues scored 0–100 on real 24h volume, healthy-pool share, buy pressure and share of brand-new pools. Formula shown on the page. |
| **Today's read** | Auto-written, number-backed insights, plus a ready-to-post summary (under 280 characters) and a 1200×675 share card PNG. |
| **Where the volume is / where tokens are born** | Volume share by venue vs. where the latest pools are created: launch activity and trading activity are often not the same place. |
| **The afterlife** | Distance from all-time high for every listed coin in the Pump.fun, BONK.fun and Solana meme categories: median drawdown, % down 90%+, 7d/30d breadth, and the coins closest to their highs. |
| **Tail vs head** | A 30-day equal-weight index of the largest Pump.fun-ecosystem coins vs SOL, indexed to 100. |
| **Fresh off the curve** | The busiest of Solana's newest pools, with risk flags (thin liquidity, one-sided flow, FDV far above liquidity, extreme churn, live mint/freeze authority, honeypot) and onchain checks. |
| **Trending on Solana** | Coingecko's trending Solana pools with the same checks. |
| **Launchpad ecosystems** | Market cap, 24h change and volume of each launchpad's Coingecko category. |

Other touches: live/snapshot status pill, dark and light mode, responsive layout down to phones, a **Show the API** toggle that labels every section with its endpoints, and Coingecko attribution in the footer and on the share card.

## How Coingecko API is used

Coingecko data drives every section. The report builder (`lib/report.mjs`) calls:

| Endpoint | Used for |
| --- | --- |
| `/onchain/networks/solana/dexes/{dex}/pools?sort=h24_volume_usd_desc` | League table: real vs phantom volume, transactions, buy pressure, liquidity, healthy-pool share, busiest pool per venue |
| `/onchain/networks/solana/new_pools` (5 pages) | New pools per hour, venue share of launches, liquidity/FDV medians, one-sided-flow share, fresh feed |
| `/onchain/networks/solana/trending_pools` | Trending on Solana |
| `/onchain/networks/solana/tokens/{address}/info` | GT score, honeypot status and holder distribution for fresh and trending tokens |
| `/coins/categories` | Launchpad ecosystem market caps (Pump.fun, BONK.fun, Solana Meme, Jupiter DTF, Token-2022…) |
| `/coins/markets?category=…&price_change_percentage=7d,30d` | Afterlife: ATH drawdowns, 7d/30d breadth, survivors; SOL price |
| `/coins/{id}/market_chart?days=30` | Tail vs head index (SOL + the 10 largest Pump.fun-ecosystem coins) |

The client (`lib/coingecko.mjs`) works with any plan:

- `COINGECKO_PLAN=pro`: Analyst/Lite/Pro keys on `pro-api.coingecko.com` with `x-cg-pro-api-key`
- `COINGECKO_PLAN=demo`: free Demo keys on `api.coingecko.com` with `x-cg-demo-api-key`
- No key: the public keyless endpoints (Coingecko's public onchain API for `/onchain` routes), slower but working

Calls run through per-host queues with spacing tuned to each plan and retry with backoff on 429/5xx, so the app degrades gracefully instead of breaking.

## How Solana is used

- **Solana onchain data** is the core of the product: every pool, launchpad and token in the league, fresh feed and trending table is a Solana onchain market.
- **Solana JSON-RPC** (`lib/solana.mjs`), called directly with no SDK:
  - `getAccountInfo` (jsonParsed) on each checked token's SPL mint account to read **mint authority and freeze authority** and the token program (SPL Token vs Token-2022). Live authorities are flagged.
  - `getRecentPerformanceSamples` and `getEpochInfo` for live network TPS and epoch progress.
  - `getTokenLargestAccounts` + `getTokenSupply` as a fallback for top-10 holder share when the RPC allows it.
- Every pool links to GeckoTerminal and every mint to Solscan.

## Architecture

```
public/            static front end (vanilla JS, hand-rolled SVG charts, canvas share card, no build step)
  data/report.json last good report: the offline / static-hosting fallback
lib/coingecko.mjs  plan-aware Coingecko client with queues, backoff and call log
lib/solana.mjs     minimal Solana JSON-RPC helper
lib/report.mjs     metrics, league scoring, insights and post generation
server.mjs         zero-dependency server: serves the app and /api/report, rebuilds every N minutes in the background
scripts/snapshot.mjs  builds a report and writes public/data/report.json + data/history/YYYY-MM-DD.json
scripts/check.mjs     sanity checks a report (sections present, numbers finite, no secrets)
```

Resilience:

1. The browser asks `/api/report` (live). If the server is unreachable it loads `data/report.json`, so a static deploy always shows data.
2. Each report section is built independently. If one fails (rate limit, outage), the last good version of that section is kept and marked "cached".
3. The API key never reaches the browser.

## Run it

Needs Node 18+. No `npm install`: there are no dependencies.

```bash
git clone https://github.com/dafakwu/launchpad-league.git && cd launchpad-league
cp .env.example .env        # optional: add COINGECKO_API_KEY and COINGECKO_PLAN
npm start                   # http://localhost:8787
```

The page loads instantly from the saved snapshot, and switches to **Live** once the first background build finishes (a few seconds with an Analyst key, about 4–5 minutes keyless).

Other commands:

```bash
npm run snapshot   # rebuild public/data/report.json from live data
npm run check      # validate the saved report
```

### Static deploy

The live demo is hosted this way from the `gh-pages` branch. `public/` is a complete static site. Deploy it to GitHub Pages, Vercel or Netlify, and refresh `public/data/report.json` with `npm run snapshot` on a schedule (for example a GitHub Action with the key stored as a secret).

## Screenshots

| Dark | Light | Mobile |
| --- | --- | --- |
| ![](docs/screenshots/dashboard-dark.png) | ![](docs/screenshots/dashboard-light.png) | ![](docs/screenshots/mobile.png) |

Full page: [docs/screenshots/full-page-dark.png](docs/screenshots/full-page-dark.png)

## Built during the hackathon

Everything in this repo was written from scratch during the Long Tail build window (December 2026). It is not based on an existing project or a Builder Kit recipe.

## Notes and limits

- League stats cover each venue's 40 busiest pools over 24h. Pools holding under $1K of liquidity are reported as **phantom volume** and excluded from scores: on launch day of this build, the top-20 PumpSwap pools by reported volume were almost all drained pools with $0–$200 of liquidity, which would otherwise make one venue look like 98% of the market.
- "Afterlife" only covers coins listed on Coingecko. That is survivorship bias in the optimistic direction: the full launch population is worse.
- Flags are heuristics, not verdicts. Nothing here is financial advice.

## Attribution

Market and onchain data: [Coingecko API](https://www.coingecko.com/en/api). Network and mint data: Solana JSON-RPC.

## License

MIT
