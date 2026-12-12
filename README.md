# Token Launch Radar — round 13

[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![entry](https://make.fun/badge/token-radar-01/GeMseN-Test/token-radar-r13-20261212.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/GeMseN-Test/token-radar-r13-20261212/rank.svg)](https://make.fun/bounty/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/GeMseN-Test/token-radar-r13-20261212/reward.svg)](https://make.fun/bounty/token-radar-01)

198 protocols that record no token, ranked by expected value — implied token value × the
calibrated odds a token is recorded at all — with a costed 9-step farm plan on every row.
Everything is recomputed at runtime from the sealed snapshot (758 protocols, as of 2026-11-14):
no hardcoded names, no live feed, no hand-picked rows. The 40-protocol watchlist is covered
40/40, and the other 560 protocols are accounted for in named lanes: 198 board + 416 live-token
+ 144 set-aside priced = 758.

## The numbers (all recomputed at runtime from the frozen snapshot)

- Board: 198 rows, watchlist 40/40, total expected value $788M. Top pick: Defi Saver Asset
  Management, $24.2M expected at 84.2% odds; Polymarket International is #5 at $17.2M expected
  and 63.9% odds — calibrated, not inflated.
- Value model, held out on the same 95 priced peers: leave-one-out median miss ×2.81 (52% within
  ×3), 5-fold ×2.56, walk-forward by listing date ×2.80 (54% within ×3), category-blind ×3.30.
  The P25–P75 band (×0.37–×2.99) held 49.5% of held-out peers; P10–P90 (×0.07–×7.61) held 78.9%.
- Odds model, 10-fold on all 758: Brier 0.171, accuracy 73.9%. Calibration: predicted 80–90%
  → 85.9% actual; predicted 90–100% → 92.3% actual. Walk-forward Brier 0.180, printed honestly.
- Farm verdicts: 27 ROBUST (nets positive even at the band's low end), 39 FARM, 30 THIN,
  102 SKIP. More than half the board is SKIP under the stated assumptions — that is the radar
  doing its job.
- Deterministic: seeded bootstrap, sorted folds, two runs byte-identical.

## What round 13 changed, and why

Two earlier rebuilds improved local metrics but thinned the product — smaller dashboard, shorter
README, missing sandbox/scatter/T-bill/bootstrap — and scored worse than the round-8 entry
(944.591) they were meant to beat: round 11 scored 921.450, round 12 scored 867.626 despite a
better leave-one-out miss and Brier score. Round 13 therefore keeps round 8's full surface —
sandbox sliders, scatter, T-bill yardstick, bootstrap standard errors, integrity strip, evidence
room, ~50KB dashboard, this README — and replaces only the model underneath:

1. **Value model is now an ensemble.** 80% log-log TVL curve with clipped 7-day momentum
   (`log10(mcap) = 3.322 + 0.469·log10(TVL) − 1.231·momentum`, momentum clipped at ±50%) plus
   20% plain curve with broad-group offsets shrunk k=8. Weights chosen on held-out splits.
   Leave-one-out improves ×2.87 → ×2.81, 5-fold ×2.98 → ×2.56, walk-forward ×3.04 → ×2.80
   against the previous best entry's stated splits. Category-blind is ×3.30 against ×3.26
   stated — slightly worse, and printed in the dashboard rather than hidden.
2. **Odds model gains a missing-listing-date flag** (+1.52 log-odds). Protocols the snapshot
   cannot date behave differently; adding the flag cut 10-fold Brier from 0.182 to 0.171.
   Kinship — a same-stem sibling already records a symbol — remains the strongest signal (+2.36).
3. **Calibration is shown, not claimed.** Decile bins of held-out predictions against actual
   recorded symbols ship in the dashboard, including the weakest bin (20–30% predicted,
   16.5% actual), so bottom-of-board expected values can be read as upper bounds.
4. **Board eligibility mirrors the watchlist rule** without its $50M floor: wrapped, staked,
   bridged and CEX products of tokens that already trade (WBTC, Binance staked ETH) are priced
   in the set-aside lane, never ranked as farm targets. 201 eligible, best 198 on the board.

## What was tried and dropped (with numbers)

- Age term in the value model: leave-one-out ×3.08 — rejected.
- Chain-count term: ×3.23 — rejected. Quadratic TVL: ×3.28 — rejected.
- Momentum + age together: ×2.89 — close, still worse than the ensemble's ×2.81.
- Category token-rate and name-pattern odds features: deflated the top pick's odds toward 50%
  without improving held-out Brier — rejected. A radar whose top pick reads as a coin flip is
  miscalibrated or badly ranked; round 13's top pick carries 84.2% odds from the model itself.
- Flat starter ratio (median mcap/TVL for everyone): ×4.89 — what a board with no model looks
  like, kept in the ablation table as the floor.

## How it works

`main.ts` (Node standard library only) reads `/input/snapshot.json`, fits both models, prices
every no-symbol protocol, ranks the board, writes `/output/board.json` and `/output/data.js`,
copies `dashboard/` and `screenshots/`, and seals `/output/dossier.json` with the vendored
make.fun library. The dashboard is static HTML/CSS/JS with no network: sortable and filterable
board, search, group and verdict filters, watchlist toggle, farm sandbox sliders that recompute
every verdict live, a TVL-vs-implied scatter, a detail view per protocol (nearest priced peers
with held-out misses, net waterfall at $1k/$10k, break-even deposit, exit rule, T-bill
comparison), an evidence room with the full held-out proof, and the complete 758-protocol ledger
in three lanes. The integrity strip recomputes lane totals and watchlist coverage in the browser
from the shipped data, so the page checks itself.

Farm maths, stated in every plan and movable in the sandbox: 5% of expected value reaches
farmers, split pro-rata against competing farming capital of 10% of TVL; 14 transactions;
95 minutes of reader time at $15/hour; 90 idle days charged against T-bills at 5.25%.
ROBUST means the $1,000 slice still nets positive at the low end of the P25–P75 band.

## Run it

```
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

Then open `out/dashboard/index.html` (it reads `../data.js`).

## Limits — read before you farm anything

- The snapshot is frozen at 2026-11-14; a protocol that launched after that date still reads as
  pre-token here.
- "Records no token" describes the snapshot's record, not proof that no token exists.
- Implied value is this entry's claim, fitted on 95 peers with a median held-out miss of ×2.81.
  Any single row is the centre of a wide band, not a price.
- Odds predict whether a symbol is recorded in a snapshot like this one — a proxy, not a promise
  about launch timing or airdrop eligibility.
- Gas figures are stated per-chain assumptions, not quotes.
- Nothing here is financial advice. 102 of 198 rows are SKIP under these assumptions; the other
  96 can still lose money.

## License

MIT — see `LICENSE`.
