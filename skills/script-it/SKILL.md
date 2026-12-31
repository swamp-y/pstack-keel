---
name: script-it
disable-model-invocation: true
description: "Manual ONLY (/script-it). Turn a repeated manual procedure into an idempotent, dry-run-safe, zero-dependency script, prove it with isolated tests, and replace manual prose with one command."
---

# Script It

Convert repeated manual toil into one deterministic, self-verifying command—not another prose checklist.

1. **Fast exit (`<= 8` lines, write nothing)** when the task is genuinely one-off, every step requires human judgment (keep a short checklist), or an existing repo script already covers `>= 70%` of the flow (extend it instead of duplicating).
2. **Trace real history & partition (`Machine` vs. `Human`).** Read the actual prior run (conversation, runbook, or shell history—never reconstruct from memory) and split steps:
   - **Machine steps** (CLI/API calls, file edits, health checks): move into the script.
   - **Human/judgment stops** (browser login, console click without API, irreversible approval): pause, print the exact action/evidence, and read the decision or secret safely (never from CLI args or committed files).
   - *Confirmation gate:* Pause for approval only if the script mutates live production, deletes data, or introduces non-obvious parameters; for small reversible local scripts, build directly and show dry-run proof.
3. **Build with non-negotiable safety invariants.** Match the repository's existing scripts directory, language, and stdlib/existing deps (zero new dependencies unless justified; zero hardcoded machine paths or personal accounts):
   - **Preconditions first:** Validate inputs, tools, and clean state before mutating anything; fail with a message naming the fix.
   - **Shared `--dry-run` + idempotency:** `--dry-run` shares the exact planner as real execution and prints every planned mutation; rerunning after partial failure converges cleanly.
   - **Risk gate & read-back:** Gate destructive/live steps behind confirmation (or explicit `--yes` for unattended runs) and read back actual state after each mutation.
4. **Prove with fault injection & deduplicate docs.**
   - Run `--dry-run` and verify every planned action matches the traced procedure.
   - Add a fast isolated test covering a failed precondition (fault injection), `--dry-run`, and an idempotent rerun (never test live production while developing).
   - Replace the manual step-by-step prose in docs with the single command plus any remaining human stops (never maintain both).
5. **Reply.** Report the script path and command, `--dry-run` and isolated test proof, steps intentionally left to humans, and deduplicated docs.

**Optional helpers** (use if installed; skip silently otherwise): `unslop`.
