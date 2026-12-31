---
name: sonar
disable-model-invocation: true
description: "Manual ONLY (/sonar). Read-only pre-change impact & unification radar: checks premise, maps vertical co-changes/lifecycle, horizontal sibling capabilities, rolling-deploy constraints, and chassis ceilings."
---

# Sonar

Emit a read-only probe from one concrete clue (a feature change, pain point, symptom, or code/table/config pointer) to expose what sits underwater before designing or editing. Change zero repository files.

- **Single-clue anchored:** Start from one target, not a repo-wide audit; keep traversal within two hops unless a contract, ledger, or git co-change proves a third hop breaks.
- **Pre-commitment reality mapping:** Surface real couplings, sibling capabilities, dead ends, ceilings, and open forks; do not write implementation plans before scope is settled.
- **Empirical evidence only:** Cite verified `file:line` anchors (plus `cochange.mjs` ratios, commits, or config keys); label unverified points as `inferred`; skip generic nits.

## Step 0: Premise check & co-change ping

1. Read top-level repo maps (`AGENTS.md`, `ARCHITECTURE.md`, relevant ADRs, non-goals) so domain terminology matches the repo.
2. Run `node <this skill's directory>/scripts/cochange.mjs <target-path> [...]` from the repo root (use `--min-count 1 --min-ratio 0.2` when a file has `< 6` commits) to uncover cross-area co-changes and prior reverts.
3. **Challenge the premise first:** If the assumed cause contradicts code or history, or hits a reverted/disabled dead end, state that in sentence one.
4. For clues spanning 3+ modules or a repo-wide sibling scan, dispatch 2–3 parallel read-only explore subagents sliced by lens while keeping premise judgment and synthesis in the main model.

## Four orthogonal lenses

1. **Vertical impact & Variant Analysis:** Grep every consumer, mutator, enum/JSON key, secondary write surface (admin, batch, undo, retry, background GC/scanners), and cross-medium render/export path. When the clue is a bug or fragile pattern, generalize the root cause across sibling modules so every homologous bug is caught in one wave.
2. **Horizontal sibling capabilities & convergence:** Inventory every sibling flow doing the same business job (module, substrate, limits). Guard against wrong abstractions with two tests—**same physical substrate?** and **same reason to change?**—then pick one verdict with `S/M/L` cost: **Unify into one owner**, **Extract thin leaf primitive (keep policy separate)**, or **Keep deliberately separate** (plus incremental rollout order if unifying).
3. **Temporal depth:** Check ADRs, revert commits, `git grep -nE '(#|//|/[*]) ?shortcut:'` debt triggers, dormant persisted data/caches that could unexpectedly wake up, and rolling-deploy version skew (new API/UI vs old Worker/DB rows).
4. **Physical & runtime ceilings:** Check external API/format limits, DB-backed prompts/configs/quotas, lock ordering, concurrency memory caps, and cost amplification loops.

## Output (1-minute plain-language decision sheet)

Keep internal lens numbers out of headings; gloss canonical terms briefly on first use; omit empty middle panels:

1. **Verdict & premise check:** 2–3 short sentences—premise mismatch first (if any), whether a local change suffices, hidden blast radius, and decision count.
2. **Underwater map:** Small diagram (`<= 7` boxes) for vertical chains, or a compact inventory table (`Scenario | Module | Mechanism & limits | Verdict`) for sibling scans.
3. **Must move together:** Numbered bullets ordered by silent data loss/corruption first, citing every affected `file:line`.
4. **Consolidation verdict / Hard ceilings & legacy constraints:** Only when real siblings or non-obvious constraints surfaced.
5. **Decisions waiting on you:** Numbered forks with recommendation first, trade-off, and cost of skipping.
6. **Swept clear & next step:** 1–2 lines naming verified-clean areas vs unchecked gaps, plus one concrete next step (`architect`, `lighthouse`, or `blast-radius` if installed).

## Optional helpers

Use if installed; skip silently otherwise: `principle-decision-briefing`, `unslop`, `architect`, `lighthouse`, `blast-radius`.
