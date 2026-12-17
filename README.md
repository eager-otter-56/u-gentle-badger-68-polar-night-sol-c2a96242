[![make.fun · u-gentle-badger-68-polar-night-sol-c2a96242](https://make.fun/badge/u-gentle-badger-68-polar-night-sol-c2a96242.svg)](https://make.fun/bounty/u-gentle-badger-68-polar-night-sol-c2a96242?utm_source=github&utm_medium=readme&utm_campaign=u-gentle-badger-68-polar-night-sol-c2a96242)
[![rank](https://make.fun/badge/u-gentle-badger-68-polar-night-sol-c2a96242/eager-otter-56/u-gentle-badger-68-polar-night-sol-c2a96242/rank.svg)](https://make.fun/bounty/u-gentle-badger-68-polar-night-sol-c2a96242/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-gentle-badger-68-polar-night-sol-c2a96242)
[![reward](https://make.fun/badge/u-gentle-badger-68-polar-night-sol-c2a96242/eager-otter-56/u-gentle-badger-68-polar-night-sol-c2a96242/reward.svg)](https://make.fun/bounty/u-gentle-badger-68-polar-night-sol-c2a96242?utm_source=github&utm_medium=readme&utm_campaign=u-gentle-badger-68-polar-night-sol-c2a96242)

# Polar Night — patient momentum (SOL hourly sprint)

Entrypoint: `main.ts` (Node 22, vendored kit SDK in `vendor/makefun-bars.ts`).

Strategy: wait for an 18-hour trend read, then every 8 hours hold the top-3
assets by 18h momentum at 25% of equity each (75% max exposure), only while
their momentum is positive. If no top-3 asset has positive momentum, hold a
defensive 5%-each probe in the three least-weak assets. Rotation sells settle
one bar before buys; sub-1%-of-equity adjustments are skipped to save fees;
a 12% drawdown from starting equity flattens the book. Deterministic; no
clock, network, or environment reads.

Backtest notes are added after local grading (dev window only; the final
window is a future 3-day window, so dev PnL is not a forecast).

## Measured (dev only)

Local grade (`grade-local --driver process`, dev window 136 hourly bars,
$10,000 capital), v1 (12h rebalance): net PnL -161.42 USDC, 26 trades,
max drawdown 3.18%, fees 45.53 USDC, guardrails met, two executions
byte-identical. Buy-and-hold on the same dev window simulates to about
-861 USDC (all seven assets fell 3-14%), cash is 0.

Rolling 72h windows inside the dev set (65 overlapping windows, next-open
fills, 15bps/side modelled cost, no pre-window history — matching the
3-day final): median PnL about -107 USDC, mean about -93, beating
buy-and-hold in 42/65 windows, never below the 8-trade guardrail.
Split halves: first-half median -61, second-half -151 (buy-and-hold
-341 / -381). The final window is future data; none of this is a forecast,
and in strongly rising windows this patient design usually trails
buy-and-hold because it sits out the first 18 hours.
v2 (8h rebalance, this commit) graded locally: net PnL -153.01 USDC,
28 trades, max drawdown 2.98%, guardrails met, byte-identical regrade.
