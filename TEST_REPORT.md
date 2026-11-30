# TEST_REPORT.md — Drift Rider (btc-race-4h-20261129-1500)

Independent tester verification of `~/workspace/makefun/btc-race-bot/` at commit
`da0dddbea1c8bb38897516fff1fab05f0253ff3c` (git status clean, 5 files:
`main.ts`, `vendor/makefun-bars.ts`, `LICENSE`, `README.md`, `BUILD_REPORT.md`).
Tested 30 Nov 2026 ~07:35–07:55 WIB with the kit's own harness
(`~/workspace/makefun/btc-race-kit/`, `node cli/makefun.mjs grade-local
--kit . --bot <repo> --driver process`). Local Node v24.22.1 (server runs
v26.13.1 — same caveat as the builder's report).

## Verdict: PERLU PERBAIKAN

The entry **passes the dev gate and is clean on every compliance check**,
but it carries one KRITIS defect that very likely zeroes its prize: on
dev-like data it almost never reaches the race window's 20-trade guardrail
(measured below: only **4%** of contiguous 240-bar windows in dev reach
20 trades). Five parameter variants were measured in `/tmp` copies (repo
untouched) to find a fix that raises trade frequency without breaking the
dev gate — **none solves it**: the only variant that keeps dev PnL > 0
(V5) lifts the rate only from 4% to 5%; every variant that raises
frequency materially loses money on dev and fails the gate. The fixer
therefore needs a structural change, not a parameter tweak (see §6), or
the parent must consciously accept the risk and submit as-is — the entry
is otherwise submittable.

## 1. Official grade-local — reproduced independently (2 runs)

| Metric | Run 1 | Run 2 (--save) | Builder claim | Match |
|---|---|---|---|---|
| Net PnL dev | **+6.959265 USDC** | +6.959265 | +6.959265 | yes, exact |
| Return | 0.006959265 | 0.006959265 | — | — |
| Trades (filled orders) | 42 | 42 | 42 | yes |
| Decisions (replies w/ orders) | 21 | 21 | 21 | yes |
| Win rate | 0.50 (3/6 round trips) | 0.50 | 0.50 | yes |
| Max drawdown | 0.008841797 (0.88%) | 0.008841797 | 0.88% | yes |
| Exposure | 0.206356572 | 0.206356572 | 0.206 | yes |
| Sharpe (per bar) | 0.015226811 | 0.015226811 | 0.0152 | yes |
| Fees | 3.843559 USDC | 3.843559 | 3.843559 | yes |
| Net PnL at 2x fees | +3.117651 USDC | +3.117651 | +3.117651 | yes |
| Rejected orders | 0 | 0 | 0 | yes |
| Guardrails | met (trades ok, symbols ok, drawdown ok) | met | met | yes |
| L1 regrade | reproduced byte for byte | reproduced byte for byte | reproduced | yes |
| `action_log_sha256` | `11de885e…525fd0` | `11de885e…525fd0` | `11de885e…525fd0` | **yes, exact** |
| `result_sha256` | `99d51e80…53a8e` | `99d51e80…53a8e` | `2a1c0c40…3ccb1b8` | **NO — see KECIL-1** |
| Dev gate (PnL > 0) | PASS | PASS | PASS | yes |

Both of my runs agree with each other on every number including
`result_sha256`; only the builder's claimed `result_sha256` differs (the
action log — the determinism-critical artifact — matches exactly, so this
is an environment/record artifact, not bot behaviour; see KECIL-1).

## 2. Determinism

- Two independent `grade-local` runs: identical `action_log_sha256`
  (`11de885ef617d4fadaf53fe6b2c6126e7132db865369dbb8d71347e170525fd0`) and
  identical `result_sha256` across runs.
- Each grade internally runs the bot twice (L1 regrade): "reproduced byte
  for byte" in both runs.
- Code inspection: no `Date`/clock, no `process.env`, no `Math.random`,
  no network, no file reads (grep over `main.ts` + vendor shim; the only
  match is a comment in the kit's shim). State is pure functions of bars
  + account. `filledBuyDecisions` is a `Set` but only `.size` is read, so
  iteration order cannot leak into replies.

## 3. Runtime

- Bot-only replay of the real 1,440 dev bars (hello + batches piped to
  `node main.ts`, incl. Node startup and TS type-stripping): **0.244 s
  wall** for the whole window. The race budget is 1,800 s of think time;
  the grader wall budget is far above this. Runtime risk: none — roughly
  3 orders of magnitude of headroom even on the grader's 1 CPU.
- Full `grade-local` wall was 6.3–12.8 s, dominated by kit/dataset
  verification (29 files + 43,129 samples re-derived), not the bot.

## 4. RISIKO UTAMA — trade count per 240-bar race window (measured)

Counted filled orders per aligned 240-bar block of dev (42 total):

| Block (bars) | 0–239 | 240–479 | 480–719 | 720–959 | 960–1199 | 1200–1439 |
|---|---|---|---|---|---|---|
| Orders | 8 | 0 | 0 | 4 | 6 | **24** |

- Mean 7.0 / block, median 5, max 24. Only **1 of 6** blocks meets the
  ≥20 guardrail. Builder's "most active block 24, quiet blocks 0–8"
  confirmed exactly.
- Stronger estimate — **all 1,201 contiguous 240-bar sliding windows** in
  dev: mean 5.0 orders, median 4, max 24; only **53/1,201 (4%)** reach
  ≥20 trades. On dev-like data the bot fails the guardrail ~96% of the
  time and then ranks below every entry that meets it, taking no prize
  regardless of PnL.
- Decision seqs: 0, 47, 107, 120, 861, 884, 960, 1046, 1055, 1200, 1201,
  1203, 1279, 1300, 1308, 1338, 1354, 1371, 1387, 1412, 1429 — activity
  is regime-concentrated (13 of 24 hours flat, 0 PnL; see §5). The race
  window is Mon 15:15–19:15 UTC (US morning), plausibly more volatile
  than this weekend dev window, but that is unverifiable in advance and
  no evidence in the kit supports assuming a 3–4x activity jump.
- Note the 2-tranche execution: the 42 counted trades are 21 decisions
  split in two. The guardrail counts filled orders, so the split does
  count — but it is a multiplier on a small base (21 decisions), not a
  fix for the underlying inactivity.

## 5. PnL concentration (small-sample edge)

Per-1h-block PnL (USDC): `[+0.58, +0.62, −1.52, 0, 0, 0, 0, 0, 0, 0, 0, 0,
0, 0, −0.14, −1.19, −1.70, −1.60, 0, 0, +4.50, −3.79, +10.55, +0.65]`.
13 of 24 hours are exactly 0 (bot in cash). The +$6.96 total is dominated
by a single hour (+$10.55, block 22) — the edge rests on ~6 round trips
and one rally hour. At 2x fees it is still +$3.12, so the dev gate has
some margin, but the race-window sign is genuinely uncertain.

## 6. Fixer experiments (measured in /tmp copies — repo NOT modified)

Five parameter-only variants, each graded with the official harness:

| Variant | Change | Trades | Net PnL dev | ≥20 in sliding windows | Dev gate |
|---|---|---|---|---|---|
| Baseline (as-is) | — | 42 | **+6.96** | 4% (53/1201) | PASS |
| V1 | entry looser (R1 15→10, R3 20→15, strong 15→12, pyr 12→10), trail 30→40, hold 120→240 | 58 | −2.96 | 12% | **FAIL** |
| V2 | V1 + MAX_BUYS 3→5 | 59 | −3.74 | 12% | **FAIL** |
| V3 | aggressive (R1 8, R3 12, trail 25, hold 60) | 122 | −31.68 | 33% | **FAIL** |
| V4 | faster exits only (trail 30→25, hold 120→45) | 64 | −6.24 | 8% | **FAIL** |
| V5 | more pyramiding only (MAX_BUYS 3→5, PYR_R1 12→8) | 48 | **+5.97** (2x fees +1.65, DD 1.17%, win 0.67) | 5% (63/1201) | PASS |

Conclusions for the fixer:
- **Loosening entries or quickening exits destroys the dev PnL** — every
  tested variant that raises frequency materially goes negative. This
  corroborates the builder's finding that frequent trading loses $10–$23
  on this window; the trade-off is structural, not a tuning oversight.
- **V5 is the only measured PnL-preserving tweak** (+6 trades, PnL +$5.97,
  still >0): `MAX_BUYS_PER_POSITION 3→5`, `PYRAMID_R1_BPS 12→8`. It is
  safe to take but barely moves the guardrail odds (4% → 5%) — take it
  only as a free small gain, not as the fix.
- **Untested hypothesis for the fixer (needs its own grade):** a separate
  small-size "activity sleeve" — e.g. $100 minimum-size round trips on
  tiny signals with tight exits, sized so its bounded expected loss
  (~$0.05–0.10/trade at $100, scaling V3's ~$0.26/trade at ~$500 size)
  costs ~$1–2 for 20 trades while the core strategy keeps ~+$6. The
  arithmetic fits inside the dev margin, but it is NOT verified — the
  fixer must grade it and confirm dev PnL stays > 0 with margin, and
  that the sleeve cannot spiral (hard cap on sleeve trades/loss).
- If no structural fix keeps dev PnL > 0 with margin, the honest options
  are: (a) submit as-is accepting a ~96% (dev-like) chance of missing the
  guardrail and taking no prize, or (b) do not submit. Do not chase
  frequency by loosening the core — that fails the dev gate and the entry
  does not race at all.

## 7. Protocol / compliance checks

- Vendor shim byte-identical to kit SDK: sha256
  `9677370b0ab7e759c486a929afc95a11fb0fb32c7ec37053d3ebabd426aec5c8` for
  both `vendor/makefun-bars.ts` and `sdk/makefun-bars.ts`. (Authorship-exempt
  as a byte-for-byte copy under `vendor/`.)
- No network, clock, env, random, or files outside the repo (grep +
  behaviour). Stdlib only (`node:readline` via the shim).
- Max 2 orders per reply (cap 16; protocol violation above 64) — never
  approached. All client_ids `b<seq>a/b`, `s<seq>a/b`: unique per batch,
  never start with `_`. Every buy ≥ $100 (min $250/tranche); sells split
  only when each half ≥ $100 at latest close, else a single whole-position
  sell. `weightRoom` caps every buy at 100% of equity.
- 0 rejected orders across both grades. No order on the last batch
  (last decision seq 1429 < 1439), so no `after_end` risk; final
  position flattened by the harness at the last close.
- `.makefun/owner.json` deliberately absent (parent fills the wallet) —
  noted, not a defect at this stage.

## 8. Code review — edge cases (main.ts, read fully)

- **Warmup bars:** if a race hello ever carried `warmup_bars`, the
  seq-0 buy would be rejected (warmup) and the bot re-enters on the next
  signal — no crash. `entrySeq`/`peak` set at decision time are reset
  when the position is seen empty. Acceptable. (Kit sends no warmup in dev.)
- **Missing bar (CBBTC absent from a batch):** returns `[]` without
  pushing a close, so `r1`/`r3` then span the gap. Harmless; dev has no
  gaps (1,440/1,440 bars present).
- **Fill resolution:** `pendingBuys` maps client_id → decision key; a
  rejected buy deletes its pending entry; two tranches of one decision
  count once via the `Set`. Correct.
- **Exit precedence:** exits checked before pyramids; whole position sold
  on trail/stop/max-hold. `heldBars` counts from the core-buy decision
  seq (fill is 1 bar later) — off-by-one is immaterial.
- **Sell split:** `qty >= 2n` guard plus value check; odd-qty remainder
  goes to the second tranche. Correct.
- **`strongBar`:** guards `h <= l` and `c <= 0` before dividing. Correct.
- **No defect found in the order/position logic.** No KRITIS/SEDANG code
  bug; the defects below are about the strategy's race-window profile,
  not correctness.

## 9. Defect list

### KRITIS
- **K-1 — Race-window trade count: ~96% chance of missing the 20-trade
  guardrail on dev-like data.** Evidence: §4 (1/6 aligned blocks, 53/1,201
  sliding windows ≥ 20; mean 5.0 trades/window vs 20 required). Impact:
  entry ranks below every guardrail-meeting entry and takes no prize even
  with positive race PnL. Fixer direction: §6 — structural change (e.g.
  bounded activity sleeve, graded) or accept the risk; parameter tweaks
  measured here do not fix it without breaking the dev gate.

### SEDANG
- **S-1 — PnL rests on a small sample / one hour.** +$10.55 of the +$6.96
  total comes from a single hour (block 22); 13/24 hours flat; 6 round
  trips, win rate 0.50. Race-window PnL sign is uncertain; drawdown is
  far under the 25% cap (0.88%), so the downside is bounded, but do not
  expect the dev number to repeat.
- **S-2 — 2-tranche execution inflates the counted trade number.**
  Disclosed by the builder and legal (filled orders count), but the
  guardrail's intent is trading frequency: 21 decisions is the real
  activity level. If the organisers ever judged intent rather than count,
  this would be the exposure. No action required; keep the disclosure in
  README/BUILD_REPORT (it is there).

### KECIL
- **C-1 — `result_sha256` does not reproduce the builder's claim.**
  Mine (2 runs): `99d51e80…53a8e`; builder claimed `2a1c0c40…3ccb1b8`.
  `action_log_sha256` matches exactly and both L1 regrades are
  byte-identical, so bot behaviour is proven identical; the result hash
  evidently includes environment/record data. No action; do not claim the
  builder's hash in submission materials.
- **C-2 — `entrySeq`/`peak` are set at decision time, not fill time.**
  On a rejected core buy they are transiently set, then reset when the
  empty position is observed. No observable effect found. No action.

## 10. What the parent still needs to do (not this report's verdict)

- Transcripts/bundle + `makefun check` + GitHub repo + submit are the
  parent's steps; this test covered the code and the grade only. The
  grade output notes `eligible: ranked yes, prize no` with reasons
  `no_transcripts, coverage_below_gate, cost_unpriced` — expected without
  a bundle; not a defect of the bot.
