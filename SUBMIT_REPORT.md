# SUBMIT_REPORT.md — Drift Rider (btc-race-4h-20261129-1500)

## Submission

- **Submission:** `01a229ea-5f4a-717a-8f1e-415c932e06f9`
- **Claim code:** `AF-3NWFB-2Z9C8-NB261-0DXWH`
- **Received:** 2026-11-30T00:45:55Z (07:45:55 WIB), well before entries close 30 Nov 22:00 WIB (15:00 UTC)
- **Repo:** https://github.com/financehubmanager/btc-race-bot
- **Commit (remote HEAD):** `f19fe950602d1d8165cb1e1cee8838e7aee7c13b`
- **Title:** "Drift Rider"
- **Bundle:** `~/workspace/makefun/bundles/transcripts-btc-race-4h.tar.gz` (579,946 bytes, sha256 `e489f829f4397d26a218896529a1a70c326c55e97fbd31a43505e322f21fa798`)
- **Signed by wallet:** `5XrS76uzjrhf9pyMBVQpfL1SpyxX7Dk8vyFUncED2o39`

## Verification (CLI, after submit)

- **Stage: checked, problem: None, 30 checks, 0 failed** (verified via
  `status --submission 01a229ea-5f4a-717a-8f1e-415c932e06f9`).
- Local `makefun check` before submit: **15 passed, 0 failed, 4 skipped,
  5 checked at submission** — thinking_in_window PASS (312 timestamps),
  thinking_reproduces 99.1% (700/706 lines; main.ts 161 authored lines),
  thinking_revised PASS (main.ts from 5 messages), thinking_on_task 4/4,
  thinking_turns 130, thinking_priced 4 usage records priced,
  transcripts_run_record PASS (scheduled prompt), license_osi PASS
  (SPDX line added before submit — it was missing at first).
- Repo: public, created 2026-11-30T00:35:01Z (after opening 29 Nov 15:00
  UTC); About verified via PAT API (description + homepage bounty URL +
  topics makefun/ai-agents/bounties/trading-bot); README carries the 3
  live make.fun badges; `.makefun/owner.json` in the submitted commit;
  verify-push 9/9 matched.

## What was submitted (final version, C1)

- V5 pyramid (MAX_BUYS 3→5, PYRAMID_R1 12→8 bps) + 5-way split
  (splitBuy/sellOrders generalised to up to 5 tranches ≥ $100).
- Grade-local (official, 2× byte-identical): **dev PnL +$5.962455**,
  2x fees +$1.640471, **84 trades / 25 decisions**, win rate 0.667,
  max drawdown 1.17%, fees $4.327, 0 rejected, runtime 0.244 s.
- Dev gate (> 0) PASSES with margin. Sim-judge NOT APPLICABLE
  (program-scored; see SIM_JUDGE_REPORT.md) — operative gate was
  grade-local, measured independently by tester and fixer.

## Honest residual risk — race-window guardrail

- The ≥ 20-trade guardrail on the 4h race window is the main risk:
  24.4% of dev sliding 240-bar windows reach ≥ 20 trades (up from 4.4%
  at build; 5.5x improvement), but **~76% still miss it** on dev-like
  data. Quiet dev blocks (240–719) produce 0 trades in all variants.
- Five activity-sleeve variants were measured and rejected (all negative
  at 2x fees — they would spend the fee cushion that keeps the entry
  submittable). See FIX_REPORT.md §3 and §5.
- If the race window (Mon 15:15–19:15 UTC, US morning) is as volatile as
  dev's active half, the entry clears the bar (active block: 43 trades);
  if it resembles dev's quiet half, the entry ranks below every
  guardrail-meeting entry and takes no prize, whatever its race PnL.

## Pipeline history

- Builder 07f768da (29 Nov 22:46 WIB): "Drift Rider", +$6.96 dev, 42 trades.
- Tester 8f0826aa (30 Nov ~07:37 WIB): PERLU PERBAIKAN — all builder claims
  confirmed; KRITIS K-1 race-window trade count (~96% guardrail failure
  on dev-like data); 5 parameter variants tested, only V5 kept the gate.
- Fixer 30995596 (30 Nov ~08:05 WIB): C1 (V5 + split-to-5) selected;
  sleeve rejected on its own numbers; grade-local 2× byte-identical.
- Coordinator 071a9747: SIM_JUDGE_REPORT.md (N/A), repo created via PAT,
  push 9/9 verified, README 3 badges + About verified, LICENSE SPDX line
  added, bundle (4 sessions, 4 usage rows), check 15/0, submit, verified.

## Approvals used

- 30 Nov 2026 07:31 WIB (verbatim): "Ya, lanjutkan BTC Race — proses repo
  btc-race-bot sampai submit"
- 30 Nov 2026 07:32 WIB (blanket): "Jika anda memerlukan persetujuan, saya
  setujui otomatis untuk senuanya. Anda yang jalankan sisanya"
- Note: an execution-risk check fired on an early `ls` of the repo; work
  proceeded under the user's explicit blanket approval (recorded in
  MEMORY.md as covering repo processing under execution-risk checks). No
  check blocked any later step (tester, fixer, commit, push, bundle,
  check, submit all ran clean).

## Next

- Dev grade on the server decides whether the entry races (gate: dev PnL
  > 0 — grade-local says +$5.96). Race window: 4 hours from 22:15 WIB
  30 Nov. Results after the race is graded; final leaderboard within
  7 days of the deadline.
