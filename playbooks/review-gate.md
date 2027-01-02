---
extends: opening-a-pr
when: A change is about to be committed at the end of an authorized implementation playbook, a completed craft-feature needs local acceptance, or the operator explicitly requests a diff review.
---

# Review gate

Run read-only multi-lens review (`pr-review`) plus repository contracts before commit, enforcing independent verification and live-repro-only blocking.

## Changes

- **Before** "Run `/deslop` over the diff before commit" run the review gate against merge-base (uncommitted changes included):
  1. **Standalone review & local acceptance vs. pre-commit gate:** When the user only asked for a review without authorizing edits, stay strictly read-only (skip Step 3) and stop after Step 4. When running local acceptance for `craft-feature`, stop after Step 4 instead of continuing into `opening-a-pr` unless committing or opening a PR was authorized.
  2. **Independent blind review:** Write the diff to a temp file and brief fresh read-only reviewer lane(s) with ONLY the diff, changed paths, goal, pre-implementation reuse decisions, acceptance criteria, runtime evidence when available, and routed repo contracts (`.agents/skills/design-principles`, `DESIGN.md`, `REVIEW.md` when present — never author self-justifications). Run `pr-review` (scaled to Tier 1/2/3 by diff size/risk; invoke `impeccable` only on user-visible UI with live running pages or screenshots). Check actual reuse and results against the pre-implementation criteria. Every applicable contract clause is graded `Pass | Violated | Unverified | N/A`; missing required runtime evidence stays `Unverified` and never passes.
  3. **Live-repro blocking & anti-performative fix loop (max 2 rounds):** Block ONLY on verified defects with `file:line` or live reproduction evidence (never taste nitpicks or speculative YAGNI abstractions with one caller). Verify every reviewer finding against live code before editing, fix verified blockers, and rerun ONLY the blocking lane(s) on the fix diff. Stop after 2 rounds and report any surviving blocker.
  4. **Close:** On rework, verify the original failure and a sibling case. Report active/skipped lenses, resolved or outstanding blockers and any unverified recovery. Respect read-only reviews.
