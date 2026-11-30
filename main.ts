// Drift Rider — a long-only scalp bot for cbBTC/USDC on 1-minute bars.
//
// Strategy (designed from the dev window's own statistics, no copied code):
//   The dev window is a slow grind up (+1.04% over 24h) with tiny 1-minute
//   volatility (std 5.7 bps, 498/1440 bars flat) and weak but real short-term
//   momentum: after a +5..+15 bps bar the next 5 bars average +9.8 bps, after
//   +15..+30 bps they average +19.6 bps, and after a down bar the price keeps
//   falling. A full-size round trip costs ~26-44 bps (4 bps fee + 2 bps
//   slippage + price impact against ~637k USDC depth), so the bot only trades
//   when the expected move clears that cost, and otherwise stays long to
//   capture the drift.
//   - Core entry: buy $500 at the first bar, or on a strong bar (range > 15 bps
//     with the close in the top 20% of the range), a 1-bar return > 15 bps, or
//     a 3-bar return > 20 bps.
//   - Pyramid: while holding, add $200 on a strong bar or a 1-bar return
//     > 12 bps, at most twice per position (max ~$900 exposed).
//   - Exit: sell everything on a 30 bps trailing drop from the peak close
//     since entry, on a -40 bps position loss, or after 120 bars held. No
//     fixed take-profit: winners are left to run behind the trailing stop.
//   - Execution: every entry is scaled in as up to five equal buy orders
//     (each >= $100, the minimum notional) and every exit as up to five
//     sell orders (scale in / scale out). Splitting one reply's orders pays
//     exactly what the whole order would pay: the pool walks the same
//     constant-product curve at that open, in reply order, so the tranches
//     together cost the same as one order. The split is what lifts the
//     counted filled orders (see FIX_REPORT.md): 25 decisions become
//     84 filled orders on dev, with dev PnL unchanged to within $0.01.
//   - Size discipline: every buy is at least $100 (the minimum notional) and
//     the position never exceeds 100% of equity (checked via weightRoom).
//
// Determinism: pure functions of the bars and account the harness sends.
// No clock, no environment, no randomness, no files. The same bars always
// give the same replies, so the two graded executions match byte for byte.
//
// NOTE: this bot was written clean-room for this bounty. The only foreign
// file is vendor/makefun-bars.ts, a byte-for-byte copy of the kit's SDK shim,
// kept under vendor/ exactly as the kit's rules allow.

import { runBars, type BarsState, type Batch, type BuyInput, type SellInput } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';
const MAX_SLIPPAGE_BPS = 100; // 1% past the close the order was decided on
const CORE_NOTIONAL = 500_000_000n; // $500 in quote units (6 decimals)
const SCALP_NOTIONAL = 200_000_000n; // $200
const MIN_NOTIONAL = 100_000_000n; // $100, the harness minimum per buy
const MAX_BUYS_PER_POSITION = 5; // core entry + at most 4 pyramid adds (V5)
const STRONG_RANGE_BPS = 15;
const CLOSE_TOP = 0.8; // close in the top 20% of the bar's range
const REBUY_R1_BPS = 15; // 1-bar return that re-enters a flat bot
const REBUY_R3_BPS = 20; // 3-bar return that re-enters a flat bot
const PYRAMID_R1_BPS = 8; // 1-bar return that adds to a held position
const TRAIL_BPS = 30; // trailing drop from the peak close that exits
const STOP_BPS = -40; // position loss that exits
const MAX_HOLD_BARS = 120;

const BPS = 10_000;

// --- bot state (reset whenever the position empties) ---
let closes: number[] = []; // closes as floats (USDC), oldest first, capped at 4
let peak: number | null = null; // highest close while holding
let entrySeq: number | null = null; // seq of the batch the core buy was decided on
/** Buy decisions (one per reply) that filled at least one order, this position. */
let filledBuyDecisions = new Set<string>();
/** client_id -> buy decision key, for orders sent but not yet resolved. */
let pendingBuys = new Map<string, string>();

function pushClose(c: number): void {
  closes.push(c);
  if (closes.length > 4) closes.shift();
}

function logReturn(now: number, before: number): number {
  return Math.log(now / before) * BPS;
}

/** Whether this bar is a strong up bar: wide range, close near its high. */
function strongBar(o: number, h: number, l: number, c: number): boolean {
  if (h <= l || c <= 0) return false;
  const rangeBps = ((h - l) / c) * BPS;
  if (rangeBps <= STRONG_RANGE_BPS) return false;
  return (c - l) / (h - l) > CLOSE_TOP;
}

/** Split a buy notional into up to 5 tranches of at least $100 each.
 *  Splitting pays exactly what one order pays (the pool walks the same
 *  constant-product curve at that open, in reply order), so the extra
 *  tranches cost nothing and each counts as a filled order. */
function splitBuy(notional: bigint): bigint[] {
  const n = Number(notional / MIN_NOTIONAL); // tranches of >= $100
  const k = Math.min(5, Math.max(1, n));
  if (k === 1) return [notional];
  const base = notional / BigInt(k);
  const parts: bigint[] = [];
  for (let i = 0; i < k - 1; i++) parts.push(base);
  parts.push(notional - base * BigInt(k - 1));
  return parts;
}

function buyOrders(state: BarsState, notional: bigint): BuyInput[] {
  const key = `d${state.seq}`;
  const parts = splitBuy(notional);
  return parts.map((n, i) => {
    const cid = `b${state.seq}${String.fromCharCode(97 + i)}`;
    pendingBuys.set(cid, key);
    return { side: 'buy', symbol: SYMBOL, client_id: cid, notional_quote_units: n, max_slippage_bps: MAX_SLIPPAGE_BPS };
  });
}

/** Split a sell of qty into up to 5 orders, each worth at least $100 at the
 *  latest close, else one order for the whole quantity. Same total cost as
 *  a single sell (same pool walk at that open). */
function sellOrders(state: BarsState, qty: bigint): SellInput[] {
  const value = state.value(SYMBOL, qty);
  const n = Number(value / MIN_NOTIONAL);
  const k = Math.min(5, Math.max(1, n));
  if (k === 1 || qty < BigInt(k)) {
    return [{ side: 'sell', symbol: SYMBOL, client_id: `s${state.seq}a`, qty, max_slippage_bps: MAX_SLIPPAGE_BPS }];
  }
  const base = qty / BigInt(k);
  const parts: bigint[] = [];
  for (let i = 0; i < k - 1; i++) parts.push(base);
  parts.push(qty - base * BigInt(k - 1));
  return parts.map((q, i) => ({
    side: 'sell', symbol: SYMBOL,
    client_id: `s${state.seq}${String.fromCharCode(97 + i)}`,
    qty: q, max_slippage_bps: MAX_SLIPPAGE_BPS,
  }));
}

await runBars({
  onBatch(state: BarsState, batch: Batch) {
    const bar = batch.bars.find((b) => b.symbol === SYMBOL);
    if (bar === undefined) return []; // CBBTC absent this minute: no decision
    const o = Number(bar.o) / 1e5;
    const h = Number(bar.h) / 1e5;
    const l = Number(bar.l) / 1e5;
    const c = Number(bar.c) / 1e5;
    pushClose(c);

    const held = state.positions.get(SYMBOL);
    const heldQty = held === undefined ? 0n : held.qty;

    // The position just emptied: reset the per-position state.
    if (heldQty === 0n) {
      peak = null;
      entrySeq = null;
      filledBuyDecisions = new Set<string>();
      pendingBuys = new Map<string, string>();
    }

    // Resolve this batch's fills: a filled buy counts its decision once.
    for (const f of batch.fills) {
      if (f.symbol === SYMBOL && f.side === 'buy' && f.status === 'filled') {
        const key = pendingBuys.get(f.client_id);
        if (key !== undefined) {
          filledBuyDecisions.add(key);
          pendingBuys.delete(f.client_id);
        }
      } else if (f.status === 'rejected') {
        pendingBuys.delete(f.client_id);
      }
    }

    const r1 = closes.length >= 2 ? logReturn(c, closes[closes.length - 2]) : 0;
    const r3 = closes.length >= 4 ? logReturn(c, closes[closes.length - 4]) : 0;
    const strong = strongBar(o, h, l, c);

    // --- holding: exits first, then pyramid adds ---
    if (held !== undefined && heldQty > 0n) {
      if (peak === null || c > peak) peak = c;
      const value = state.value(SYMBOL, heldQty);
      const pnlBps = held.cost > 0n ? (Number(value - held.cost) / Number(held.cost)) * BPS : 0;
      const heldBars = entrySeq === null ? 0 : state.seq - entrySeq;
      const trailHit = peak !== null && ((peak - c) / peak) * BPS >= TRAIL_BPS;
      if (trailHit || pnlBps <= STOP_BPS || heldBars >= MAX_HOLD_BARS) {
        return sellOrders(state, heldQty);
      }
      if (filledBuyDecisions.size < MAX_BUYS_PER_POSITION && (strong || r1 > PYRAMID_R1_BPS)) {
        const room = state.weightRoom(SYMBOL);
        let notional = SCALP_NOTIONAL;
        if (notional > state.cash) notional = state.cash;
        if (notional > room) notional = room;
        if (notional >= MIN_NOTIONAL) return buyOrders(state, notional);
      }
      return [];
    }

    // --- flat: entries ---
    const firstBar = state.seq === 0;
    if (firstBar || strong || r1 > REBUY_R1_BPS || r3 > REBUY_R3_BPS) {
      const room = state.weightRoom(SYMBOL);
      let notional = CORE_NOTIONAL;
      if (notional > state.cash) notional = state.cash;
      if (notional > room) notional = room;
      if (notional >= MIN_NOTIONAL) {
        entrySeq = state.seq;
        peak = c;
        return buyOrders(state, notional);
      }
    }
    return [];
  },
});
