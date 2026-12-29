---
extends:
when: The operator names craft-feature, or requests a high-bar core module, cross-end workflow, or complex UI/interaction rework (keep small or single-module changes on bundled Feature).
---

# Craft feature

High-rigor workflow for core modules, cross-end user flows, and complex UI/interaction work. Small or contained changes stay on bundled `Feature`. Copy the steps below into the task checklist and record `skip: <reason>` for any conditional sub-step whose trigger is absent. When running outside `pstack`, execute installed skills directly and fall back to equivalent manual design/verification passes for any uninstalled helper (such as `architect`, `arena`, or `principle-*` skills).

## Steps

1. **Calibrate & map reality (read-only).**
   - Mandatory baseline: read `AGENTS.md` (routing map), run the repo's path scope selector (when present) to pull applicable clauses from peer contracts (`PRODUCT.md`, `DESIGN.md`, `REVIEW.md` or existing generated review checklist) plus routed `ARCHITECTURE.md`/ADRs, and run `sonar` on the target clue to verify premises, co-changes, sibling capabilities, and ceilings.
   - Conditional `lighthouse` (`<= 15`-line short-circuit when sound): run **only** when introducing a new architectural boundary, persistence/state pattern, or dependency choice; `skip` when extending an established in-repo pattern.
   - Conditional `teardown`: run **only** when no in-repo golden exemplar covers the interaction or capability and external libraries/exemplars could avoid custom boilerplate; `skip` otherwise.
2. **Settle decisions & lock the skeleton + reuse manifest.**
   - Silent `spark` check: surface at most 1–2 high-leverage pivots or finishing touches **only** if they reuse idle state or dissolve upstream complexity; emit nothing when the direct design is already clean.
   - If product scope, UX behavior, or trade-offs remain open, run one `discuss` round (`Q1..Qn` with recommendations) and wait for confirmation.
   - Run `architect` (or `arena` when multiple shapes genuinely compete; or sketch types/interfaces directly if neither is installed) to lock data types, state machines, and module boundaries, **plus an explicit Chassis, Golden Exemplar & Observable Acceptance Manifest**: list the exact in-repo `L1`/`L3` shell primitives, client/error/tx chassis, transition containers, golden exemplar pages (`Reuse as-is` / `Extend at seam` / `Build new` with reason), and concrete observable outcomes the independent reviewer must verify.
3. **Implement in verifiable units & prove on the live surface (`L3`).**
   - Obey the repository's documented branch and worktree rules (create an isolated worktree in the repo's standard location when allowed; stay in the active checkout when repo rules forbid unasked worktrees).
   - When subagents are available, delegate implementation per bundled `Feature` step 4 with the locked skeleton and reuse manifest so the lead keeps review separation; commit or verify in small, independently verifiable units.
   - Verify on the real runtime surface (`L3`): for UI changes, open and drive the live page in a browser across transitions, dark/light tokens, empty/error states, and layout density; for backend changes, prove the real producer-to-consumer path.
4. **Hard acceptance gate.**
   - Run the `review-gate` playbook (authorized pre-commit mode) once over the full diff from merge-base (covering simplification, `pr-review` `R1–R8`, live `impeccable` critique when installed on UI changes, and scope-selected `PRODUCT.md`/`DESIGN.md`/`REVIEW.md` contract compliance), passing selected clause IDs/sources, Step 2's Reuse & Acceptance Manifest (without author self-justifications), and live `L3` runtime evidence to verify zero unapproved drift.
   - Run the repository's affected lint, typecheck, and test gates and record exact exit codes.
5. **Deliver & prompt session retro.**
   - If the repository's rules wait for explicit user instruction before committing or opening an MR/PR, stop and report readiness. Otherwise deliver via `ship` when installed (respecting its explicit push gate and target-branch rules without re-running `review-gate`), falling back to `Opening a PR` (`review-gate` already satisfied).
   - When this session involved operator corrections, review-gate rework, or new durable rules, close with one line recommending a manual session retrospective (`/correct` or `/reflect`).

**Reply:** what changed, the Reuse Manifest & key design choices, live `L3` + `review-gate` verification evidence, open decisions, and any conditional retrospective prompt.
