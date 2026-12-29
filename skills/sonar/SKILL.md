---
name: sonar
description: "Read-only pre-change underwater radar from one code target, feature idea, or pain point: checks the premise, then maps vertical co-changes/lifecycle, horizontal sibling capabilities and unification boundaries, temporal corpus/rolling-deploy constraints, and substrate ceilings. Use for /sonar, /change-impact, 声呐, 影响分析, 同类场景, 统一模块, 改这个会影响什么, 还要一起改什么, 产品链路, 霰弹式修改, 'what else needs to change with X', or 'should we unify X'."
---

# Sonar

Emit a read-only probe from one concrete clue (a feature change, a capability pain point, a symptom, or a code/table/config pointer) to map what sits underwater before you design or edit. Never edit repository files during this skill.

`sonar` operates under three strict boundaries:

- **Single-clue anchored.** Always start from one concrete target or pain point, never a repo-wide health audit. Keep causal traversal bounded to two hops unless a concrete contract, ledger, or git co-change record proves a third hop breaks.
- **Pre-commitment reality mapping.** Map real couplings, sibling implementations, proven dead ends, ceilings, and open choices. Do not write detailed interfaces, migrations, or implementation plans before the operator decides scope.
- **Empirical evidence only.** Cite clickable `file:line` anchors (plus `cochange.mjs` ratio, commit hash, ADR, or config key where relevant) in **every** section—never bare filenames. Label anything unverified as inferred. Never output generic reminders or unrelated lint nits.

## Step 0: Broadband ping, premise check, and adaptive beamforming

Start with 3 to 5 fast read-only checks before diving deep:

1. Read the repository's top-level maps if present (`ARCHITECTURE.md`, `GLOSSARY-MAP.md`, `AGENTS.md`, relevant `docs/architecture/`, ADRs, or `Later`/non-goals lists). Do not guess domain names when the repository defines them.
2. Open the target entry point and run `scripts/cochange.mjs` from this skill's directory with the repository root as working directory:

```
node <this skill's directory>/scripts/cochange.mjs <target-path> [...]
```

Adjust `--min-count 1 --min-ratio 0.2` when a file has fewer than 6 commits. Inspect both high-ratio cross-area co-changes and any flagged revert or rollback commits.

3. **Check the premise first.** Test whether the clue's assumed cause or mechanism actually holds in current code and history. If the target hits a proven dead end, a reverted experiment, or a deliberately disabled feature, flag that in the very first sentence.
4. **Beamform by clue type.** Put 70 to 80 percent of effort into the primary lenses and treat the remaining lenses as fast tripwires (expand only if a real echo appears):

| Clue type | Example | Primary lenses (deep `file:line` read) | Tripwire lenses (expand only on echo) |
| --- | --- | --- | --- |
| Feature, layout, or cross-end change | Multi-image collage layout in editor and export | L1 + L3 + L4 | L2 (check existing containers) |
| Capability pain point or suspected duplication | Search threshold and missing hybrid search | L2 + L3 + L4 | L1 (check callers of complained entry) |
| Business rule, billing, or state flow change | Quota cap, refund, or account disable rule | L1 + L3 + L4 | L2 (check peer flows sharing the ledger) |
| Specific code, table, or contract pointer | Changing a column, enum, or shared service | L1 + L3 | L2 + L4 (check ownership and boundaries) |

When the target spans 3 or more modules (or requires a repo-wide sibling capability inventory), dispatch 2 to 3 parallel read-only subagents sliced by lens (`L1`, `L2`, `L3+L4`) when your runtime supports subagents; otherwise run the slices sequentially. Prefer the current runtime's fast/lightweight read-only explore subagent or model tier for these parallel fact-gathering sweeps, and keep premise checks, architectural trade-off judgment, and final synthesis in the main model. Always verify every core `file:line` in the final report against the real source file.

## The four orthogonal lenses

### L1. Vertical impact and full lifecycle

Find what silently breaks or drifts when the target moves:

1. **Exhaustive consumer sweep, unowned copies & Variant Analysis.** Grep every consumer and mutator of the target symbol, node/enum literal, or persisted JSON/column key across all apps and packages—never stop at one representative file per layer. Flag hand-synced copies (literal type whitelists in drag/search/clone/measure, mirrored counters across SQL and frontend memory, duplicated parsers/lowering helpers across packages). When the clue is a bug or fragile pattern (the *seed*), run **Variant Analysis**: extract the abstract root cause, match the seed site, and generalize the pattern one rung at a time across sibling modules so every homologous bug is fixed in one wave.
2. **Historical co-change.** Open shared commits surfaced by `cochange.mjs` to confirm why cross-area files moved together.
3. **Cross-medium rendering and export parity.** For visual, rich-text, or document changes, trace the full chain from UI/editor through stored JSON and template transforms to every output medium (DOCX, PDF, print, email, pagination/page-fit). Check widths, aspect ratios, cropping, cell spans, child ownership under spans (row-level vs. cell-level captions), template border/padding collisions or post-render XML/CSS passes, page breaks, and missing-asset fallbacks on both sides.
4. **Interactive mutations, secondary write surfaces, and background scanners.** Walk entry triggers, in-place item mutations (deleting, replacing, pasting, or dragging one child inside a container; custom undo/history steps), secondary write surfaces (workbenches, admin overrides, batch actions), and reverse paths (cancel, refund, disable, retry). Also check off-chain background sweeps that scan persisted data without importing the feature (asset reference ledgers and object-storage GC, project copy/cloning, download pre-checks, AI partial-edit tools, stats aggregation).

### L2. Horizontal sibling capabilities and convergence

Discover every other place doing the same kind of job and decide what should unify versus stay separate:

1. **Capability inventory.** Scan frontend apps, shared packages, and backend modules for all sibling scenarios performing the same business capability (for example, every search/retrieval path across public gallery, personal gallery, knowledge base, reference library, and RAG). Record each scenario's module, substrate, current mechanism, and limits.
2. **Wrong-abstraction guard (two tests).** Whenever 2 or more sibling scenarios appear, test both before recommending unification:
   - **Same substrate?** Do they run on the same storage/protocol foundation (for example, local database vector+FTS vs. an external HTTP API with missing fields)? Never merge business layers across incompatible physical substrates.
   - **Same reason to change?** When Scenario A's domain rules change, should Scenario B change too? If not, keep business policy separate.
3. **Pick one convergence verdict (with S/M/L migration cost):**
   - **Unify into one owner module:** same substrate and same domain invariants.
   - **Extract thin leaf primitive, keep domain policy separate:** shared mechanics (such as hybrid ranking or a standard adapter contract) go into a shared/pkg leaf while each domain keeps its own rules, thresholds, or fallbacks; isolate quirky external APIs behind an Anti-Corruption Layer.
   - **Keep deliberately separate:** heterogeneous substrates or superficial naming overlap where unifying costs more than local duplication.
4. When converging existing fragmented implementations, name an incremental migration order (first pilot, next adopters, leave alone) instead of a big-bang rewrite.

### L3. Temporal depth: prior art, persisted corpus, and in-flight state

Look along the time axis that `HEAD` code alone hides:

1. **Prior decisions, proven dead ends & `shortcut:` debt triggers.** Check ADRs, architecture docs, `Later`/non-goals tables, and revert commits touching the area—and run `git grep -nE '(#|//|/[*]) ?shortcut:'` across touched modules to see whether this change breaches the ceiling/upgrade trigger of an earlier deliberate shortcut (or exposes a `no-trigger` shortcut silently rotting on the path). Flag any previously tested and rejected approach.
2. **Persisted production corpus and dormant data.** Check whether old schema versions, legacy JSON shapes, dormant/disabled fields, or content-addressed caches sitting in production storage will break or unexpectedly wake up under the change.
3. **In-flight jobs and rolling-deploy skew.** Check long-running job checkpoints, undo/rollback snapshots, frozen task contracts, and mixed-version deploy windows (new API talking to old Worker or old DB rows).

### L4. Substrate ceilings, out-of-code truth, and production amplification

Check hard limits outside the application code:

1. **Physical and external ceilings.** Check third-party API limits (missing response fields, auth signing, rate limits) and target format constraints (for example, OOXML tables lacking CSS Grid, index limits, browser limits).
2. **Out-of-code runtime truth.** Check database-backed prompts and allowed variable whitelists, pricing/quota policy tables, runtime system configs, and cross-package or cross-repo contracts.
3. **Scale, lock order, and economic feedback loops.** Check high-concurrency memory/connection limits, fixed DB transaction lock ordering, idempotency, and cross-module cost cascades (for example, stricter retrieval filtering raising zero-hit rates and triggering paid AI fallback calls).

## Reply

Think with the lenses above, then write the reply in plain human language:

- **No internal lens codes; gloss canonical terms on first use.** Never put internal lens codes (`L1`–`L4`) in headings, labels, or prose. Canonical engineering terms (such as `Anti-Corruption Layer` or `Strangler Fig`) are welcome when paired with a plain half-line gloss on first use.
- **Terse prose, complete call-site anchors.** One thought per sentence. Lead each bullet with what breaks, drifts, or conflicts, and **never omit distinct must-change files for brevity**: when one coupling spans preprocessor, adapter, renderer, SQL, and UI state, cite every affected `file:line` at the end of that bullet.
- **Conditional panels only.** Render a middle section only when real findings surfaced; fold lenses with no hits into the short cleared lines at the end.

Use this adaptive shape so the operator can read and decide in under a minute:

1. **Verdict and premise check.** Two to three short sentences. If the clue's premise conflicts with code or history, state that in sentence one. Then state whether a local change is enough, how many hidden spots or sibling modules are involved, and how many decisions wait on the operator.
2. **Underwater map.** Pick the shape that fits the clue:
   - Vertical change: one small diagram (at most 7 boxes, short plain labels) showing the end-to-end chain.
   - Horizontal capability or consolidation: one compact inventory table (`Scenario | Module | Current mechanism & limits | Recommendation [Unify / Share primitive / Keep separate]`), marking verified vs. inferred.
3. **Must move together.** *(Omit if empty.)* Numbered short bullets covering **every in-repo code, SQL, style, post-processor, or contract site** that silently breaks, mis-renders, mis-counts, or drifts if untouched—ordered by data loss or silent corruption first, with all affected `file:line` anchors at the end.
4. **Consolidation verdict.** *(Render only when 2+ sibling scenarios appeared.)* State plainly what should unify, what should stay separate and why, and the incremental order with S/M/L cost.
5. **History, legacy data, and hard ceilings.** *(Render only when real constraints appeared.)* Design-shaping forces outside normal co-edits: ADRs and mechanical lints (such as custom lint or import-ban rules), reverted or deliberately disabled prior attempts (with commit/reason), dormant persisted nodes that could unexpectedly wake up, rolling-deploy version skew (new API/UI vs. old Worker), external format/API physics (such as OOXML vs. CSS), DB config or prompt whitelists, and cost/concurrency loops.
6. **Decisions waiting on you.** *(Omit if none.)* Numbered bullets covering both architectural scope forks and high-impact UX/migration edge cases exposed by the scan (such as partial-delete behavior inside a container, template style inheritance, or shielding legacy dormant data when re-opening a disabled feature)—two to three short sentences each: the fork, your recommendation, and what breaks or costs more if skipped, so the operator can decide from the reply alone.
7. **Swept clear and next step.** One to three compact lines naming areas verified unaffected (distinguishing checked vs. not checked). End with one line naming the concrete next step (such as revising a charter boundary, designing interfaces with `architect` if installed, reframing a contested direction with `lighthouse` if installed, proving a runtime assumption with `blast-radius` if installed or a minimal test after coding, or rendering an oversized map with `folio` if installed; never name an uninstalled skill).

## Optional helpers

Use these if installed in the current environment; skip silently otherwise.

- `principle-decision-briefing` / `unslop`: keep the underwater report within a 1-minute scan budget, folding cleared lenses and leading every bullet with concrete loss.
- `architect` / `lighthouse` / `blast-radius` / `folio`: natural follow-up owners once the operator settles scope.
