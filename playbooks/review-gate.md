---
extends: opening-a-pr
when: A change is about to be committed at the end of an authorized implementation playbook, or the operator explicitly requests a diff review.
---

# Review gate

This gate runs `pr-review` as the unified multi-perspective review engine, combining repository-specific contracts routed by `AGENTS.md` or `CLAUDE.md`.

## Mode split (respect read-only boundaries)

- **Standalone review request** (the operator asks to review a diff, branch, or PR without authorizing edits): run **strictly read-only**—skip Step 1 (code-editing simplification) and Step 4 (editing fixes); run Steps 2, 3, and 5 and return findings + recommendations.
- **Authorized pre-commit gate** (end of an implementation playbook such as `Feature` or `craft-feature`): run all 5 steps below within the task's authorized edit scope.

## Changes

- **Before** "Run `/deslop` over the diff before commit" run the review gate on the diff from the merge-base with the target branch, uncommitted changes included:
  1. **Simplify first (pre-commit gate mode only).** If `ce-simplify-code` is installed, run it in `mode:pipeline` on that diff; otherwise perform a focused simplification pass removing dead code, redundant indirection, and low-value comments while preserving behavior. It edits, so it runs alone before any reviewer reads the code. Rerun the touched paths' checks after it.
  2. **Unified multi-lens review (`pr-review`).** Write the diff to a file first and brief fresh read-only reviewer lanes with only that file, the changed paths, the task's goal, routed repo rule paths, and any pre-locked reuse/acceptance manifest or reference pages (never author rationale or self-justifications). Run:
     - `pr-review` (self-contained 8-perspective superset `R1–R8`, scaled adaptively to Tier 1/2/3 by diff size and risk): covers correctness & blast radius (`R1`), counterintuitive / `lighthouse` baseline (`R2`), security & trust boundaries (`R3`), architecture, Service Chassis, conceptual layering, mechanism-vs-policy purity, Goodhart bypasses, single-owner SQL & Expand-and-Contract contracts (`R4`), simplicity & code smells (`R5`), tests, guardrails & deps (`R6`), UI/UX source critique (`R7`), and `sonar` co-change & cross-surface linkage (`R8`).
     - `impeccable` critique (optional): if `impeccable` is installed, the diff changes user-visible UI, and a live running page can be inspected, run it alongside `R7`; otherwise skip and rely on `R7` (never report UI or runtime behavior as verified from source alone—on uncommitted local diffs without live runs, verify captured runtime evidence or mark runtime checks `Unverified`).
     - Repository contract compliance (`PRODUCT.md` / `DESIGN.md` / `REVIEW.md` or existing generated checklist) & `project-review`: when the repository has an `AGENTS.md` or `CLAUDE.md`, let the independent reviewer re-select applicable contract clauses directly from the full diff via any repo path scope selector (never trusting only the author's pre-selected list), run any `project-review` skill **in addition to** routed docs, assign clauses to existing `pr-review` lenses, and grade each applicable clause `Pass | Violated | Unverified | N/A`—missing required runtime evidence stays `Unverified` (acceptance incomplete, never passed).
     - `thermos` or `interrogate`: only when the operator names them.
  3. **Evidence & falsification standard.** A diff is not the whole story: trace callers, callees, schemas, and middlewares in the repository yourself, and never report unfinished research. Falsify every candidate blocker against ADRs and upstream guarantees before reporting. Report what this diff breaks or makes worse, not pre-existing debt. A finding blocks only with concrete `file:line` evidence, consequence, and named remedy (a failing run, user-facing bug, broken documented/blocking rule, stale doc/contract, or design defect introduced/worsened by this diff). Taste or pre-existing defects never block.
  4. **Fix rounds (pre-commit gate mode only; anti-performative compliance).** Verify every reviewer, bot, or subagent comment against live code and repository call sites before editing—never blindly comply to appease a reviewer. If a comment demands extra abstraction, wrappers, or generality that `grep` shows has only one real caller (YAGNI), or challenges an explicit `shortcut:` comment whose stated ceiling still holds, refute it with concrete evidence instead of bloating the code. Fix verified blocking findings, then rerun only the lenses that reported a blocker, on the fix diff only. Two fix rounds is the ceiling: when a blocking finding survives the second, stop and report it with its evidence. Non-blocking findings go in the reply and never trigger a rerun. Any code change made after the last review gets a review of its own diff before push.
  5. **Report.** List each lens that ran and each skipped with its reason, findings marked fixed or listed, and any repeatable finding class worth promoting to an `L1–L3` mechanical check.
