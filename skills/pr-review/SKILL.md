---
name: pr-review
description: "Self-contained, language-agnostic multi-perspective PR/MR code review across 8 volumes (correctness/blast radius, counter-intuitive baseline, OWASP trust boundaries, module/SQL/Service Chassis/contracts, Code Health/simplicity, tests/guardrails/ops, UI/UX, and co-change completeness) with falsification and L5->L1 guard promotion. Use for pr-review, MR/PR review, code review, deep diff audit, or CI merge review."
---

# pr-review

Conduct a read-only, high-signal, multi-perspective review of a pull request, merge request, or branch diff. Catch functional bugs, security flaws, counter-intuitive designs, **Software Aging**, and **Architectural Erosion / Drift** before merge—and harvest repeatable findings into **L1–L3 Architectural Fitness Functions**.

`pr-review` is **100% self-contained, language-agnostic, and harness-neutral**: all eight domain rubrics live under [`references/`](references/), requiring zero external review plugins so the folder runs identically on any developer machine, shared engineering-baseline repository, or automated CI job.

## Reference Volumes (`references/`)

| Volume | File | When Active |
| --- | --- | --- |
| **R1** | [`references/01-correctness-and-blast-radius.md`](references/01-correctness-and-blast-radius.md) | Always |
| **R2** | [`references/02-counterintuitive-and-lighthouse.md`](references/02-counterintuitive-and-lighthouse.md) | Whenever logic, workflow, calculation, state, or fallback behavior changes *(skip for pure mechanical renames, copy-only, or lockfile-only diffs)* |
| **R3** | [`references/03-security-and-trust-boundaries.md`](references/03-security-and-trust-boundaries.md) | Whenever routes, authn/authz, tenant/row filters, external inputs, uploads, outbound HTTP/AI calls, secrets, billing, or DB transactions are touched *(otherwise R1 covers basic safety)* |
| **R4** | [`references/04-architecture-chassis-and-contracts.md`](references/04-architecture-chassis-and-contracts.md) | Always for code, SQL, schema, API, or config changes |
| **R5** | [`references/05-simplicity-code-health-and-smells.md`](references/05-simplicity-code-health-and-smells.md) | Always for human-authored source code |
| **R6** | [`references/06-tests-guardrails-ops-and-deps.md`](references/06-tests-guardrails-ops-and-deps.md) | Always (tests, meta-guardrails/ratchets, dependencies, ops/runbooks, docs) |
| **R7** | [`references/07-ui-ux-and-accessibility-critique.md`](references/07-ui-ux-and-accessibility-critique.md) | **Only** when user-facing frontend, UI components, templates, styles, or user copy change |
| **R8** | [`references/08-cochange-and-product-linkage.md`](references/08-cochange-and-product-linkage.md) | Whenever business rules, enums/constants, schemas/contracts, visual/export layouts, cross-app types, or user-visible features change *(skip for pure mechanical renames, lockfile bumps, or isolated internal test-only edits)* |

## Modes

Select the mode from the operator's request (default: **Standard**):

- **Standard (Merge Review — default):** Strictly enforce the diff boundary for **Blocking Findings**—only defects introduced or worsened by this change can block merge. Pre-existing debt noticed in touched files goes to **Bucket 2 (Non-Blocking Improvements & Architectural Drift)** without holding the PR hostage.
- **Deep (`deep`, `release`, `architecture`, or when requested on cross-module core-path / pre-release MRs):** Run full parallel volume fan-out, then step back across the touched modules to add:
  1. **Pre-mortem & Counterfactual Trace:** Assume this change causes a production outage or severe maintenance bottleneck in 3 months; identify the top 3 failure modes and verify what breaks if suspicious detours are removed.
  2. **Explicit State Machine & Code Judo (`Delete > Simplify > Optimize > Automate`):** Surface implicit boolean/nullable state machines worth making explicit (Before/After transitions) and restructurings that delete whole categories of complexity while keeping external behavior 100% unchanged.
  3. **One-Way Door & Second-Order Effects:** Separate irreversible choices (schema DDL, persisted units/enums, public APIs, rolling-deploy wire formats) from reversible ones, flagging Divergent Change and Shotgun Surgery risks.
  4. **Empirical Adversarial Probe (when a matching clean local runtime exists):** Execute a minimal read-only probe or isolated reproduction command to *prove* high-risk edge cases rather than speculating.

## Non-Negotiable Review Discipline

Every reviewer—main thread or subagent—must follow five rules:

1. **Anti-Anchoring (Fresh-Eyes First):** Do **not** read existing PR/MR human comments or review-bot threads before finishing your own code audit. Reconstruct what the diff actually does and its blast radius from the code first, then compare against the PR title/description.
2. **Cross-File End-to-End Tracing (No Unfinished Research):** A diff is never the whole story. Open and trace callers, callees, table/schema definitions, migrations, shared middlewares, and client consumers in the repository. Never write *"if handled upstream / in the backend, this is fine"* when the codebase is accessible—check it yourself.
3. **Intended Reflexion Model & Proportionality Calibration:** Read the repository's governance entry docs (`AGENTS.md`, `CLAUDE.md`, `CODING_STANDARDS.md`, `ARCHITECTURE.md`, touched ADRs, and glossaries) first. Respect documented repo exemptions, leave formatting/lint rules already enforced by green CI to CI, and **calibrate structural demands proportionally**—never demand enterprise DDD wrapper ceremony for trivial 1:1 local glue, while holding an uncompromising line on module/SQL boundaries, money/units, authz/tenants, Service Chassis reuse, and external trust seams.
4. **Checkout & Execution Safety Gate:** Never edit or mutate the local working tree during a review. Run local report-only analyzers, tests, or live-page previews **only** when `git status --short` is clean and `git rev-parse HEAD` matches the reviewed PR head (or inside an isolated disposable worktree). Always label verification claims accurately (`executed` vs. `statically traced`).
5. **Falsification & Hard Evidence Gate (`No Code Slice, No Finding`):** Before marking any issue **Blocking**, try to falsify it against ADRs, type guarantees, and upstream middlewares. Every finding must cite verified `file:line` evidence, a concrete trigger scenario and consequence, and a named structural remedy. Zero findings is a valid outcome—never invent filler nits.

## Workflow

### Step 1: Acquire the Diff & Calibrate Context

1. Obtain the complete diff against the target base branch and write it directly to a scratch file so terminal output condensation never truncates hunks. If reviewing a remote PR/MR via CLI (`glab mr view <N>` / `glab mr diff <N>` on GitLab, `gh pr view <N>` / `gh pr diff <N>` on GitHub), check its state first: if closed or merged, tell the operator and ask before proceeding. Record its title and description, and defer reading existing PR/MR comments until Step 3.
2. Inspect the full changed file list (including untracked, deleted, and renamed paths), read the repo map (`AGENTS.md` / `CLAUDE.md`) and routed architecture/ADR files, and independently select applicable clauses from the repo's 3 peer contracts (`PRODUCT.md`, `DESIGN.md`, `REVIEW.md` or existing generated review checklist) via any repo scope selector—including backend diffs that alter client states, error copy, or loading semantics.

### Step 2: Dispatch Perspective Reviewers (3-Tier Adaptive Parallelism)

Select the active volumes (`R1`–`R8`) from the table above and route selected 3-contract clauses directly into existing owners (`PRODUCT.md` -> `R1`/`R8`, `DESIGN.md` -> `R7`, `REVIEW.md` architecture -> `R4` & phase/gate policies -> `R6`—never spawning 3 redundant contract agents or R9–R11). Pass each subagent the **full content (or file paths)** of its assigned volume(s) and contract clauses, the diff scratch-file path, the changed file list, the stated PR goal, and routed standard/reference paths—**without** passing your own preliminary conclusions. Match subagent model tier to cognitive demand without hardcoding harness names: keep deep-reasoning perspectives (`R1`, `R2`, `R3`, `R4`) on the high-judgment / primary model tier, while preferring the current runtime's fast/lightweight read-only explore tier for structured scan perspectives (`R5`, `R6`, `R8`) when supported, and keep final falsification and synthesis in the main model.

- **Tier 1 — Single-Pass Inline Review** (Standard mode, `< 40` changed lines, docs/config/copy-only or trivial single-function tweak touching no SQL, schema, authz, billing, concurrency, shared chassis, or UI): Run active volumes inline in one structured pass without subagent overhead.
- **Tier 2 — Compact 2-Agent Parallel Fan-out** (Standard mode, `< 150` changed lines, single module, touching no SQL/migrations, authz, billing, async state machines, or shared chassis):
  - **Reviewer A:** `R1` + `R2` (+ `R3` if inputs/routes touched)
  - **Reviewer B:** `R4` + `R5` + `R6` (+ `R8` if business rules/contracts/features changed; + `R7` if UI touched)
- **Tier 3 — Full Orthogonal Parallel Fan-out (4–7 Subagents)** (Deep mode, `>= 150` changed lines, multi-module diffs, or any diff touching SQL/migrations, authz, billing, concurrency/async lifecycles, or shared chassis):
  - **Agent 1 (`R1` + `R2`):** Correctness, Resilience, Blast Radius & First-Principles Counter-Intuitive Baseline
  - **Agent 2 (`R3`, when active):** Security, Authz, Parse-Don't-Validate & Trust Boundaries
  - **Agent 3 (`R4`):** Architecture, Connascence, ACL, SQL/Persistence Boundaries, Service Chassis & Data Contracts
  - **Agent 4 (`R5`):** Code Health, Code Judo, Cognitive Complexity, AI-Clone Defense & Simplicity
  - **Agent 5 (`R6`):** Test Integrity, xUnit Smells, Meta-Guardrail Ratchets, Dependencies & Ops Resilience
  - **Agent 6 (`R8`, when active):** Co-Change Completeness, Non-SSOT Siblings, Cross-Medium Export Parity & Linked Product Flows
  - **Agent 7 (`R7`, when UI files changed):** UI/UX, Cognitive Load (`<= 4`), Persona Walkthrough & Accessibility

If the runtime exposes no subagent tool, state that explicitly and execute the active volumes sequentially with clear volume headers.

### Step 3: Synthesize, Falsify & Reconcile Discussions

1. Cluster overlapping findings from multiple volumes under their single deepest root cause (**Orthogonal Defect Classification**), ordering by leverage: correctness and security first, then architectural/chassis/contract erosion, then high-leverage simplifications.
2. Run the **Falsification Check** on every candidate Blocker against live repository code. Downgrade items hinging on unobservable external facts to `Verify with author`.
3. If reviewing an open remote PR/MR and findings exist, read existing PR/MR human and bot comments now. Incorporate valid missed points (crediting the thread/bot) and note already-acknowledged items without duplicating noise.

### Step 4: Deliver the Structured Review Report

Respond in the operator's preferred language using plain consequence-first prose (keep internal volume/pipeline codes like `R1–R8` or `DPP` out of outward titles; canonical engineering terms are welcome when glossed briefly on first use) and this exact structure:

1. **Merge Verdict & Code Health Direction**
   - **Verdict:** `Approve` | `Approve after fixing blockers` | `Request redesign` — one-sentence justification.
   - **Code Health Net Direction:** `Improved` | `Neutral` | `Degraded` — one sentence stating whether this diff makes future changes easier or harder (Google Code Health standard).
   - **Intent & Blast Radius:** 2–3 sentences stating what the code actually changes, whether it matches the stated goal, the key safety invariant verified (with `executed` vs. `statically traced` label), and affected callers/tables/flows.
   - **Volumes Executed, Contract Coverage & Residual Gaps:** Compact line naming active volumes (`R1`–`R8`), fan-out tier, mode (`Standard` vs. `Deep`), 3-contract clause tally (`Pass / Violated / Unverified / N/A`—missing required runtime evidence stays `Unverified` and keeps acceptance incomplete, never passed), plus any skipped scope or residual risk.
2. **Bucket 1 — Blocking Findings (`Material Blockers`)** *(write `None` if zero)*
   - Strictly defects introduced or worsened by this diff backed by concrete failure evidence, a broken documented/blocking rule, a falsified contract/doc, or an architectural/design defect with demonstrable loss.
   - Format per item: **`[Category]` `path/to/file:line` — Title**
     - **Evidence & Consequence:** Exact code/SQL trace and what breaks in production, rolling deploy, or future evolution.
     - **Named Remedy:** Concrete structural fix (e.g., *Route through Owner Read Port*, *Adopt Canonical Service Chassis `<pkg>`*, *Parse at Boundary into Typed Domain Value*, *Encode Explicit Unit `_cents`/`_yuan`*, *Persist Causal Foreign Key at Event Time*, *Replace Boolean Bag with Discriminated State*, *Synchronize Missing Sibling Copy / Align Export Medium*, *Apply Code Judo to Delete Indirection*).
3. **Bucket 2 — Non-Blocking Improvements & Architectural Drift** *(cap at Top 5, ranked by `impact × evidence / effort`; omit padding)*
   - High-value simplifications, pre-existing **Architectural Drift** exposed in touched modules, and (in **Deep** mode) Pre-mortem risks, One-Way Door callouts, and **Code Judo** restructurings.
4. **Bucket 3 — Mechanical Guardrail Promotion Candidates (`L5 -> L1`)** *(omit if no repeatable pattern appeared)*
   - For every repeatable defect class caught by review eye, propose the highest justified control layer so review never has to catch it twice:
     - `L1 Architectural Elimination / Opaque Types / ACL` > `L2 Static Lint / AST / SQL Ownership Gate` > `L3 Automated Fitness Function / Contract Test` — specifying what the guard checks and what planted violation proves it fails.

When reviewing an open remote PR/MR, append ready-to-post review comments anchored to `file:line` in the diff (labeled `Critical` / `Required` / `Optional` / `FYI`), **stop**, and post comments via `glab`/`gh` only after the operator approves them (and only the ones approved).

## Optional helpers

Use these if installed in the current environment; skip silently and run the built-in `references/` rubrics directly otherwise.

- `sonar`: enhance `R8` (`references/08-cochange-and-product-linkage.md`) by running `sonar`'s `scripts/cochange.mjs` against the PR's changed files and applying its 4-lens underwater scan (vertical consumers, sibling copies, dormant data/rolling-deploy skew, substrate/config ceilings) to catch missing co-changes that would cause production incidents—always grading findings through `pr-review`'s Bucket 1 (Blocking) vs. Bucket 2 (Non-Blocking) calibration.
- `lighthouse`: enhance `R2` (`references/02-counterintuitive-and-lighthouse.md`) when a PR introduces a suspiciously roundabout or counter-intuitive design that warrants an independent baseline reset.
- `principle-decision-briefing` / `unslop`: keep review reports conclusion-first, consequence-led, and free of filler or unverified nits.
