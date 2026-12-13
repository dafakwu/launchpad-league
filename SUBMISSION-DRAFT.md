# Superteam Earn submission: Launchpad League (Analytics, Data & Media track)

Track page: https://superteam.fun/earn/listing/long-tail-analytics-data-and-media-with-coingecko-data
Deadline: Dec 15, 23:59 UTC = Wed Dec 16, 12:59 AM WAT

---

**Live app / demo link**
https://dafakwu.github.io/launchpad-league/

**Public GitHub repository**
https://github.com/dafakwu/launchpad-league

**Demo video (up to 3 minutes, YouTube / Loom / X)**
[DEMO VIDEO LINK: to be added once @Motion Library Skill finishes it]

**Project name and one-line pitch**
Launchpad League: the daily scoreboard for Solana's launchpads. It ranks Pump.fun, PumpSwap, LetsBonk, Raydium LaunchLab, Meteora DBC and Bags on real volume, pool health, buy pressure and new launches, filters out "phantom" volume from drained pools, and turns the result into a share-ready post and card.

**What role does Coingecko API play in your project?**
Coingecko API is the whole data layer. The onchain endpoints /onchain/networks/solana/dexes/{dex}/pools, /new_pools, /trending_pools and /tokens/{address}/info power the league table, the phantom-volume filter, the fresh-launch feed and GT score / holder checks. The core endpoints /coins/categories, /coins/markets (by category) and /coins/{id}/market_chart power the launchpad ecosystem market caps, the "afterlife" study of how far listed Pump.fun and BONK.fun coins sit below their all-time highs, and a 30-day index of the long tail vs SOL. Every section shows the endpoint behind it with a "Show the API" toggle, and "Data by Coingecko API" appears in the footer and on the share card. The client works with Pro, Demo or no key, with request spacing, backoff on rate limits, and a cached snapshot fallback so the page never breaks.

**How does your project use Solana?**
Everything it measures is Solana onchain markets: Solana launchpad and DEX pools, and the tokens launched on them. It also calls Solana JSON-RPC directly: getAccountInfo on each checked token's SPL mint account to read mint and freeze authority (and whether it is Token-2022 or SPL Token), getRecentPerformanceSamples and getEpochInfo for live network transactions per second and epoch progress, and getTokenLargestAccounts as a fallback for top-10 holder concentration. Pools link to GeckoTerminal and mints link to Solscan.

**Team members' X handles**
@Dafakwu

**Any feedback on building with Coingecko API? (optional)**
The onchain pools-by-DEX endpoint sorted by 24h volume returned many pools with near-zero liquidity but huge reported volume (about $383M on PumpSwap on Dec 13). A minimum-liquidity filter parameter on pool list endpoints would help builders avoid misleading rankings.
