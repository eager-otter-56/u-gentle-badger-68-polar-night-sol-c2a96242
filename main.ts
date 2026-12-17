// Polar Night: patient cross-sectional momentum for a 3-day hourly window.
// Wait for an 18h trend read, hold the top-3 positive-momentum assets at the
// 25% weight cap each (75% max exposure), rebalance every 12h. When nothing
// has positive 18h momentum, hold only a 5%-each defensive probe in the
// three least-weak assets instead of full exposure. Sells settle one bar
// before rotation buys (sell proceeds do not fund same-reply buys).
import { runBars, type OrderInput } from './vendor/makefun-bars.ts';

const LOOKBACK = 18;
const REBALANCE = 8;
const TOP_K = 3;
const FULL_W = 0.25;
const DEFENSIVE_W = 0.05;
const SLIP_BPS = 500;
const MIN_DIFF_FRAC = 0.01; // ignore rebalances worth <1% of equity (fees)

const closes = new Map<string, number[]>();
let lastDecision = -1e9;
let pending: Map<string, number> | null = null;
let stopped = false;
const initialEquity = { v: 0n };

function targetWeights(state: any): Map<string, number> {
  const scored: { symbol: string; score: number }[] = [];
  for (const { symbol } of state.hello.symbols) {
    const h = closes.get(symbol) ?? [];
    if (h.length > LOOKBACK && h[h.length - 1 - LOOKBACK] > 0) {
      scored.push({ symbol, score: h[h.length - 1] / h[h.length - 1 - LOOKBACK] - 1 });
    }
  }
  scored.sort((a, b) => b.score - a.score || (a.symbol < b.symbol ? -1 : 1));
  const top = scored.slice(0, TOP_K);
  const positive = top.filter((x) => x.score > 0);
  const out = new Map<string, number>();
  if (positive.length > 0) for (const x of positive) out.set(x.symbol, FULL_W);
  else for (const x of top) out.set(x.symbol, DEFENSIVE_W);
  return out;
}

function ordersToward(state: any, target: Map<string, number>): OrderInput[] {
  const equity = Number(state.equity);
  const sells: OrderInput[] = [];
  for (const [symbol, p] of state.positions) {
    const cur = Number(state.value(symbol, p.qty));
    const want = (target.get(symbol) ?? 0) * equity;
    if (cur - want > MIN_DIFF_FRAC * equity && cur > 0) {
      const frac = Math.min(1, (cur - want) / cur);
      const qty = frac >= 0.999 ? p.qty : (p.qty * BigInt(Math.floor(frac * 1e6))) / 1000000n;
      if (qty > 0n) sells.push({ side: 'sell', symbol, qty, max_slippage_bps: SLIP_BPS });
    }
  }
  if (sells.length > 0) { pending = target; return sells; }
  const buys: OrderInput[] = [];
  let cash = state.cash as bigint;
  const minNotional = BigInt(state.hello.fees.min_notional_quote_units);
  for (const [symbol, w] of target) {
    const cur = Number(state.value(symbol, state.positions.get(symbol)?.qty ?? 0n));
    const diff = BigInt(Math.max(0, Math.floor(w * equity - cur)));
    if (diff <= BigInt(Math.floor(MIN_DIFF_FRAC * equity))) continue;
    let spend = diff < cash ? diff : cash;
    const room = state.weightRoom(symbol) as bigint;
    if (spend > room) spend = room;
    if (spend < minNotional) continue;
    buys.push({ side: 'buy', symbol, notional_quote_units: spend, max_slippage_bps: SLIP_BPS });
    cash -= spend;
  }
  return buys;
}

await runBars({
  onHello(state) { initialEquity.v = state.equity; },
  onBatch(state, batch) {
    for (const { symbol, price_scale } of state.hello.symbols) {
      const c = state.close(symbol);
      const h = closes.get(symbol) ?? [];
      h.push(c === null ? (h[h.length - 1] ?? 0) : Number(c) / 10 ** price_scale);
      closes.set(symbol, h);
    }
    if (state.warmingUp) return [];
    if (pending !== null) { const t = pending; pending = null; return ordersToward(state, t); }
    // Hard risk stop: down 12% from starting equity -> flatten and stay out.
    if (!stopped && initialEquity.v > 0n && state.equity * 100n < initialEquity.v * 88n) stopped = true;
    if (stopped) return ordersToward(state, new Map());
    const ready = [...closes.values()].some((h) => h.length > LOOKBACK);
    if (!ready || batch.seq - lastDecision < REBALANCE) return [];
    lastDecision = batch.seq;
    return ordersToward(state, targetWeights(state));
  },
});
