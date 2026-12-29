---
name: script-it
description: "Turn any manual procedure done more than once into an idempotent, dry-run-safe, zero-dependency script, prove it against tests, and replace the manual checklist with one command. Use for /script-it, 'script this', 'turn these steps into a script', '把这个抽成脚本', '做成脚本', or when repeating manual steps."
---

# Script it

Any manual procedure repeated twice will eventually skip a step, mistype a flag, or fail to roll back. Convert repeated manual toil into one deterministic, self-verifying command—not another prose checklist.

## 0. Fast Exit (Do Not Over-Script)

Short-circuit in `<= 8` lines without writing a file when:
- The task is genuinely one-off and will not recur.
- Every step requires human judgment (keep a short checklist instead).
- An existing repo script already covers `>= 70%` of the flow (extend it instead of adding a duplicate).

## 1. Trace Real Steps & Partition (`Machine` vs. `Human`)

Read the actual prior run (conversation, runbook, or shell history—never reconstruct from memory) and split steps into two buckets:
- **Machine steps** (CLI/API calls, file edits, health checks): move into the script.
- **Human/judgment stops** (browser login, console click without API, irreversible approval): make the script pause, print the exact action/evidence, and read the decision or secret safely (never from CLI args or committed files).

*Confirmation gate:* Pause for approval **only** if the script mutates live production systems, deletes data, or introduces non-obvious parameters; for small reversible local scripts, build directly and show the dry-run proof.

## 2. Build With Non-Negotiable Safety Invariants

Match the repository's existing scripts folder, language, and stdlib/existing deps (zero new dependencies unless justified; zero hardcoded machine paths or personal accounts):
- **Preconditions first:** Validate inputs, tools, and clean state before mutating anything; fail with a message naming the fix.
- **`--dry-run` + idempotency:** `--dry-run` shares the exact planner as real execution and prints every planned mutation; rerunning after partial failure converges cleanly.
- **Explicit risk gate & read-back:** Gate destructive/live steps behind confirmation (or explicit `--yes` for unattended runs) and read back actual state after each mutation.

## 3. Prove & Delete the Old Manual Prose

1. Run `--dry-run` and verify every planned action matches the traced procedure.
2. Add a fast isolated test covering a failed precondition, a dry-run, and an idempotent rerun (never test live prod systems while developing).
3. Replace the manual step-by-step text in docs with the single command + any remaining human stops (never maintain both).

**Reply:** Script path & command, `--dry-run` + test proof, any steps intentionally left to humans, and docs updated.

## Optional helpers

Use if installed; skip silently otherwise: `doc-maintain`, `repo-hygiene`, `unslop`.
