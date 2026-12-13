[![token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![token-radar-01 rank](https://make.fun/badge/token-radar-01/jonjet155/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01)
[![token-radar-01 reward](https://make.fun/badge/token-radar-01/jonjet155/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01)

# Token Radar — Huber size curve on 75 clean comps, token odds from 518 peers, every protocol accounted for, carry-hurdled farm plans

A program that reads a sealed DefiLlama snapshot of 758 protocols, fits a
launch-value curve on the traded tokens that resemble a launch, ranks the
198 pre-token protocols by implied launch value, and prices a costed farm
plan for every row. All 758 protocols are accounted for on the cover:
198 ranked (40 watchlist, 20 off-list above the floor, 138 early below
it), 416 live-token, 144 set aside (bridge, liquid staking, exchange,
versioned/wrapped) and never ranked as pre-token.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

Node 22, standard library only. It writes `board.json`, `data.js`,
`dashboard/` (3 files), `screenshots/` (3 images) and `dossier.json` into
the output directory.

## The model (radar-9)

- Value: Huber IRLS of log market cap on log TVL alone, fitted on the 75
  clean comps (non-product priced tokens, cap at least $1M, cap/TVL in
  0.02–20×, of 94 priced comps). Category, curvature, 7-day growth,
  chain count and age were each added and dropped: none lowers both the
  leave-one-out and the expanding walk-forward median miss. A slug-length
  placebo is printed with its scores. The if-it-launches value is capped
  at the clean comps' 80th-percentile cap ($48.4M).
- Token odds: a logistic model on 518 peers that could rank or already
  record a token. Kept on two held-out tests (10-fold and
  older-to-newer): years without a token, log10 TVL, 7-day growth, a
  namesake sibling, a sibling that already records a token, and the
  category's shrunken token share. Yield-family, chain count and a
  slug-length placebo were tested and dropped.
- Implied value = capped curve value × token odds. Rank ranges come from
  200 seeded bootstrap refits of both models. The printed P25–P75 and
  P10–P90 bands are the leave-one-out miss quantiles, with measured
  coverage beside them. The dashboard refits the curve in the browser
  and re-derives every implied value from the printed formula.
- Farm verdicts charge the T-bill carry first: FARM clears $50 an hour
  after carry at a $10,000 position over 12 weeks at a 7% drop share,
  MARGINAL covers its fees, SKIP does not. The drop is shared pro-rata
  with TVL; fees are a 0.3% swap plus one gas payment per transaction.
  Each row carries a specific 10-step plan with costs, times, a
  sensitivity grid, a break-even drop share and a TVL exit floor.

Held-out results on this snapshot: value median miss LOO ×2.83 /
walk-forward ×1.65 (mean ×2.39; flat baseline ×3.18 / ×2.74); token-odds
Brier 0.142 (10-fold) / 0.151 (walk-forward), AUC 0.871 / 0.829, base
rate 59% of 518 peers; range coverage walk-forward 62% in P25–P75 and
83% in P10–P90 (stated 50 / 80); verdicts FARM 12 / MARGINAL 112 /
SKIP 74 across 198 rows; watchlist 40/40 ranked; total implied value
about $1.02B.

## Verification

- The board gate runs inside `main.ts`: all 40 watchlist slugs present,
  ranks 1–198 in order, implied value never rises, every row carries 10
  farm steps of 20–600 characters.
- Two runs to fresh directories are byte-identical (deterministic,
  including the seeded bootstrap).
- Sizes stay inside the caps: dashboard source under 65,536 bytes, each
  screenshot under 512 KiB, the dossier under 1.5 MiB.
