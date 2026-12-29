# 08 — Co-Change Completeness & Linked Product-Flow Audit

**Scope owned:** Hunting **what is missing from the diff** when an author changes one local spot without full business or codebase context: forgotten historical co-change siblings, unowned duplicate rules (non-SSOT copies left on old semantics), cross-medium rendering/export drift, and disconnected product, admin, or reverse flows. *(Distinct from `01` and `02`: `01` checks whether touched callers break at runtime, `02` checks whether the chosen mechanism is roundabout or surprising, `08` checks whether paired places and linked flows outside the diff were left behind.)*

*(Skip this lens for pure mechanical renames, dependency lockfile bumps, formatting sweeps, or isolated internal test-only edits.)*

---

## 1. Historical Co-Change Omission (Logical Coupling)

When git history is available on a clean or matching checkout, check which files historically move alongside the files modified in this PR:

1. **Mine Co-Change Siblings:** If `sonar` is installed in the current environment, run its `scripts/cochange.mjs` on the PR's changed files (and apply its underwater consumer, dormant-data, and substrate checks for high-risk diffs); otherwise inspect recent non-merge commits touching the modified files while skipping bulk formatting/refactor commits (`> 30` files touched).
2. **Audit High-Ratio Missing Twins:** For any cross-module or cross-app file that changed alongside a touched file in at least 25% of recent commits (minimum 2 shared commits) and is **absent** from this diff, open that sibling file and inspect the shared commits.
3. **Confirm Real Omission:** Report only when the missing sibling actually encodes a paired rule, contract, type, registration, or label that this diff invalidated. Do not report coincidental co-edits.

---

## 2. Shadow-Copy & Implicit Rule Omission (Non-SSOT Beyond Grep)

Codebase decay creates parallel rules with no `import` between them. Whenever the diff changes a business rule, status/enum literal, quota or limit, unit conversion, formula, validation rule, permission check, or user-facing label, search explicitly outside the diff for:

1. **Meaning Copies:** Identical string literals, enum values, status codes, route names, or display naming conventions repeated across backend modules, SQL tables, web frontend, admin console, workers, or glossaries.
2. **Algorithm Copies:** Mirrored calculations, rounding/unit conversions, eligibility checks, or validators written in two places (e.g., frontend pre-check vs. backend enforcement, API vs. background worker).
3. **Value Copies:** Hardcoded defaults, initial states, config fallbacks, or shared contract fixtures that must stay equal across files.

If the diff updates one copy and leaves a sibling copy on the old behavior, flag it as a **Blocking** omission citing both the changed `file:line` and the untouched sibling `file:line`.

---

## 3. Cross-Medium Rendering & Export Parity

Whenever the diff alters visual layout, rich document structure, styling, or formatted output, trace the full pipeline from UI/editor through stored JSON/schema and template transforms to every downstream output medium (DOCX, PDF, print, email, CSV/Excel export, notification template, analytics dashboard):

1. **Geometry & Media:** Check whether widths, aspect ratios, image cropping tiers, cell spans (`colspan`/`rowspan`), and borders stay consistent between screen and export.
2. **Pagination & Structural Transforms:** Check whether template switching, document normalizers, or page-break rules silently flatten, crop, or split the new layout.
3. **Missing-Asset & Empty-State Fallbacks:** Check whether missing images, empty slots, or disabled features degrade cleanly across both screen and export (e.g., deleting a missing-image row without tearing a vertical cell merge).

---

## 4. Linked Product, Admin & Reverse-Flow Completeness

Read the repository's Context Map, architecture docs, and domain glossaries, then check whether the PR modified only the happy path while leaving paired product links broken:

1. **User Screen vs. Admin & Ops:** If a user-facing feature, rule, or name changed, check admin config pages, operator views, manual grant/repair actions, pricing copy, and stats summaries.
2. **Forward Path vs. Reverse Path:** If a create, charge, enable, publish, or bind path changed, check its paired cancel, refund, disable, undo, retry, delete, and cleanup paths.
3. **Cross-Cutting Feature Interactions:** Check interaction with peer system states present in the repository: free-tier limits and quotas, upgrades/rollovers, account bans or disabled states, preview/demo/feature-flag modes, pre-download or pre-submit checks, and async cancellation/recovery.
4. **Terminal Exposures:** Check notification templates, exported files, runbooks, and domain glossaries that state the old rule as fact.

---

## 5. Blocking vs. Non-Blocking Calibration

Keep this volume high-signal and never hijack PR scope with wish-list features:

- **Blocking (`Bucket 1`):** An untouched sibling copy, export/render path, admin action, or reverse flow demonstrably produces a bug, silent rule divergence, broken export, or false contract/doc. Cite both the diff `file:line` and the untouched `file:line`, plus the concrete user/system consequence.
- **Verify with Author / Non-Blocking (`Bucket 2`):** A linked product flow or secondary screen where leaving it unchanged might be an intentional phased rollout rather than an oversight. State the concrete drift clearly in 2–3 sentences so the author can confirm `change now` vs. `intentionally deferred`.
- **Mechanical Promotion (`Bucket 3`):** Whenever two files must change in lockstep because of missing SSOT, propose either collapsing them to one source of truth (`L1`) or adding a shared contract fixture / fitness test (`L3`) so future PRs fail fast instead of relying on reviewer memory.
