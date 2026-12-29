---
name: doc-maintain
description: "Keep repository docs accurate, lean, and free of dead links or stale prose: runs scripts/doc-refs.mjs first to surface real broken paths and touched mentions, short-circuits if clean, and executes Delete -> Update -> Add strictly for what code cannot say. Use for /doc-maintain, 'update the docs', 'clean up the docs', after a change lands, or when a playbook step says to write back docs."
---

# Doc maintain

Stale docs actively mislead future agents and contributors. Run deterministic reference checks first (`delete > update > add`), verify every doc claim against live code and git history, and never invent standalone tutorial prose for facts already visible in code or manifests.

## 1. Run Reference Probe First

From the repository root, run the zero-dependency probe before reading docs by hand:

```sh
node <this skill's directory>/scripts/doc-refs.mjs [--base <ref>] [--all]
```

- Use default `--base` after a code change (**Change mode**); pass `--base HEAD --all` for a full audit (**Sweep mode**).
- Also check whether any CI or architecture test parses `.md` files before proposing deletions.

## 2. Short-Circuit When Clean

If `doc-refs.mjs` exits `0` with no stale mentions, no landed temporary plans (`docs/plans/*`), and no contract drift from the current change, reply in **`<= 8` lines** confirming docs are in sync and stop.

## 3. Triage & Execute (`Delete -> Update -> Add`)

- **Delete:** Landed temporary plans (`docs/plans/*`), superseded routine logs, links to untracked scratch dirs, and duplicate explanatory prose that drifts from code.
- **Update:** Broken relative links, renamed/deleted file references, outdated runbook commands, stale rows in machine-parsed registers, and `AGENTS.md` routing pointers (`<= 100` lines map).
- **Add (last resort):** Only for durable knowledge code and linters cannot express—irreversible negative-constraint ADRs (10–40 lines), executable alert/DR runbooks, public adopter guides (on open-source repos, with zero private business leaks), or irreducible peer contracts (`PRODUCT.md` `<= 80L`, `DESIGN.md` `<= 120L`, `REVIEW.md` `<= 60L` / `<= 20` active items in a 7-column `ID | Scope | Trigger | Contract | Evidence | Why review | Exit` table—or reuse an existing generated review checklist).

**Confirmation boundary:** In **Change mode**, apply direct fixes to affected docs and report; in **Sweep mode** or **Write mode**, show a compact `Path | Action | Reason & Evidence` preview and wait for operator approval before deleting or rewriting. Never touch another session's uncommitted files.

## 4. Verify

Re-run `scripts/doc-refs.mjs` (must exit `0` in Change mode) and confirm zero broken relative links or doc-test regressions.

## Optional helpers

Use if installed; skip silently otherwise: `discuss`, `why`, `how`, `technical-writing`, `unslop`, `principle-decision-briefing`.
