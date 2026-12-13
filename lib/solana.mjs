/** Tiny Solana JSON-RPC helper (no dependencies). */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function createSolana(url = "https://api.mainnet-beta.solana.com") {
  let id = 0;
  let chain = Promise.resolve();
  const calls = [];
  async function rpc(method, params = []) {
    const run = chain.then(async () => {
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const res = await fetch(url, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }),
            signal: AbortSignal.timeout(15000),
          });
          if (res.status === 429) { await sleep(2500 * (attempt + 1)); continue; }
          const json = await res.json();
          if (json.error) throw new Error(json.error.message);
          calls.push({ endpoint: "solana:" + method, at: new Date().toISOString() });
          return json.result;
        } catch (err) {
          if (attempt === 2) throw err;
          await sleep(1500);
        }
      }
      throw new Error("rate limited: " + method);
    });
    chain = run.then(() => sleep(350), () => sleep(350));
    return run;
  }

  return {
    calls,
    rpc,
    async networkPulse() {
      const [samples, epoch] = await Promise.all([
        rpc("getRecentPerformanceSamples", [10]),
        rpc("getEpochInfo"),
      ]);
      const tx = samples.reduce((s, x) => s + x.numTransactions, 0);
      const nonVote = samples.reduce((s, x) => s + (x.numNonVoteTransactions ?? 0), 0);
      const secs = samples.reduce((s, x) => s + x.samplePeriodSecs, 0);
      return {
        tps: Math.round(tx / secs),
        userTps: Math.round(nonVote / secs),
        slot: epoch.absoluteSlot,
        epoch: epoch.epoch,
        epochProgress: epoch.slotIndex / epoch.slotsInEpoch,
      };
    },
    /** Mint safety straight from the SPL mint account: authorities and supply. Cheap and always allowed. */
    async mintInfo(mint) {
      const acc = await rpc("getAccountInfo", [mint, { encoding: "jsonParsed" }]);
      const info = acc?.value?.data?.parsed?.info;
      if (!info) return null;
      return {
        program: acc.value.owner === "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb" ? "Token-2022" : "SPL Token",
        mintAuthority: info.mintAuthority || null,
        freezeAuthority: info.freezeAuthority || null,
        supply: Number(info.supply) / 10 ** info.decimals,
      };
    },
    /** Share of supply held by the 10 largest token accounts (includes pool vaults).
     *  getTokenLargestAccounts is often blocked on the public RPC, so callers treat it as optional. */
    async holderConcentration(mint) {
      const [largest, supply] = await Promise.all([
        rpc("getTokenLargestAccounts", [mint]),
        rpc("getTokenSupply", [mint]),
      ]);
      const total = Number(supply.value.uiAmount);
      if (!total) return null;
      const top = largest.value.slice(0, 10).reduce((s, a) => s + Number(a.uiAmount || 0), 0);
      return { top10Share: top / total, largestShare: Number(largest.value[0]?.uiAmount || 0) / total };
    },
  };
}
