# SIM_JUDGE_REPORT.md — Drift Rider (btc-race-4h-20261129-1500)

## Verdict: NOT APPLICABLE (program-scored bounty)

Sim-judge does NOT apply to this bounty, for two reasons (same precedent as
Rubik's Cube Solver, 29 Nov 2026):

1. **Program-scored, not AI-judged.** This bounty is scored by the official
   harness on the race window (net PnL, guardrails), not by the
   z-ai/glm-5.3-flash judge. There is no pairwise screenshot/dossier duel
   to simulate — the sim-judge tool models the AI judge only.
2. **No prior submitted version.** There is no earlier submitted entry of
   ours to duel a new version against.

## Operative gate (used instead)

The pre-submit gate actually applied was the official `grade-local`
(dev window), measured independently by tester and fixer:

| Metric | Builder | Tester (re-grade) | Fixer (final, 2x) |
|---|---|---|---|
| Net PnL dev | +$6.959 | +$6.959 | **+$5.962** |
| PnL @ 2x fees | +$3.118 | +$3.118 | **+$1.640** |
| Trades / decisions | 42 / 21 | 42 / 21 | **84 / 25** |
| Max drawdown | 0.88% | 0.88% | **1.17%** |
| Rejected | 0 | 0 | **0** |
| Determinism | byte-identical | byte-identical | **byte-identical** |
| Guardrails (dev) | met | met | **met** |
| Sliding 240-bar windows ≥ 20 trades | 4.4% | 4.4% | **24.4%** |

Dev gate (> 0 net PnL) PASSES with margin in all three measurements.
Final version submitted: V5 pyramid + 5-way split (C1), see FIX_REPORT.md.

## Honest residual risk

The guardrail risk is improved materially (4.4% → 24.4% of dev sliding
windows reach ≥ 20 trades) but NOT fixed: ~76% of dev-like windows still
miss the ≥ 20-trade bar. Five sleeve variants were measured and rejected
(they spend the whole fee cushion). This is disclosed in FIX_REPORT.md
§5, README.md, and the submission report. No further frequency chasing
was attempted: every measured path to more decisions either fails the
dev gate or spends the fee cushion that keeps the entry submittable.
