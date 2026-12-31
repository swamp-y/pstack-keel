---
name: pr-review
description: "PR/MR review: correctness, security, UI, tests, architecture, simplicity, co-change and user impact."
---

# pr-review

Conduct a read-only, multi-perspective review of a PR, MR, or branch diff. Catch bugs, security flaws, counter-intuitive designs, and architectural drift before merge—and promote repeatable defect classes into `L1–L3` mechanical guards.

All eight rubrics live under [`references/`](references/) (load only active volumes progressively—never preload all eight):

| Volume | File | Active When |
| --- | --- | --- |
| **R1** | [`references/01-correctness-and-blast-radius.md`](references/01-correctness-and-blast-radius.md) | Always |
| **R2** | [`references/02-counterintuitive-and-lighthouse.md`](references/02-counterintuitive-and-lighthouse.md) | Logic, workflow, state, or fallback changes *(skip mechanical renames/copy/lockfiles)* |
| **R3** | [`references/03-security-and-trust-boundaries.md`](references/03-security-and-trust-boundaries.md) | Routes, authn/authz, tenants, uploads, outbound HTTP/AI, secrets, billing, or DB tx |
| **R4** | [`references/04-architecture-chassis-and-contracts.md`](references/04-architecture-chassis-and-contracts.md) | Code, SQL, schema, API, or config changes |
| **R5** | [`references/05-simplicity-code-health-and-smells.md`](references/05-simplicity-code-health-and-smells.md) | Human-authored source code |
| **R6** | [`references/06-tests-guardrails-ops-and-deps.md`](references/06-tests-guardrails-ops-and-deps.md) | Always (tests, guardrails/ratchets, deps, ops, docs) |
| **R7** | [`references/07-ui-ux-and-accessibility-critique.md`](references/07-ui-ux-and-accessibility-critique.md) | User-facing frontend, UI components, styles, or user copy |
| **R8** | [`references/08-cochange-and-product-linkage.md`](references/08-cochange-and-product-linkage.md) | Business rules, enums, schemas/contracts, layouts, or cross-app flows |

## Non-Negotiable Review Discipline

1. **Fresh-Eyes Anti-Anchoring:** Audit the code first; defer reading existing PR/MR human or bot comments until synthesis.
2. **End-to-End Cross-File Tracing:** Open callers, callees, schemas, middlewares, and consumers—never assume *"handled upstream"* when code is readable.
3. **Proportionality & Diff Boundary:** In default **Standard** mode, only defects introduced or worsened by this diff can block merge (pre-existing debt goes to Bucket 2). Respect repo governance (`.agents/skills/{design-principles,project-goals}`, `AGENTS.md`, `DESIGN.md`, ADRs) and leave green-CI formatting to CI. In **Deep** mode (`deep`/`release`/`architecture`), add pre-mortem top-3 failure modes, One-Way Door callouts, and an isolated read-only reproduction probe when a clean local runtime exists.
4. **Execution Safety & Falsification (`No Code Slice, No Finding`):** Never mutate the working tree. Attempt to falsify every candidate Blocker against live types, ADRs, and upstream guards; label claims `executed` vs `statically traced`. Zero findings is valid—never invent filler nits.

## Workflow

1. **Acquire diff & repo context:** Write the full diff to a scratch file (avoid terminal truncation). For remote PRs/MRs (`gh`/`glab`), verify the PR/MR is open first. Inspect changed files, repo map, and any project Decide skills (`.agents/skills/{design-principles,project-goals}`) or `DESIGN.md` / review checklist.
2. **Adaptive parallel dispatch:**
   - **Tier 1 (Inline):** Standard mode, `< 40` lines, docs/copy/trivial tweak touching no SQL, authz, billing, concurrency, shared chassis, or UI.
   - **Tier 2 (2 parallel subagents):** Standard mode, `< 150` lines, single module, no SQL/authz/billing/async/chassis -> **A:** `R1+R2(+R3)`, **B:** `R4+R5+R6(+R7/R8)`.
   - **Tier 3 (4–7 parallel subagents):** Deep mode, `>= 150` lines, multi-module, or high-risk seams -> split orthogonally across active volumes (`R1+R2`, `R3`, `R4`, `R5`, `R6`, `R7`, `R8`), keeping high-judgment volumes (`R1–R4`) on the primary model tier and synthesis in the main model. Fall back sequentially if subagents are unavailable.
3. **Synthesize & falsify:** Cluster duplicates under their deepest root cause, falsify every Blocker against live code, then reconcile existing PR/MR comments without repeating already-resolved points.
4. **Deliver plain-language report (omit internal `R1–R8` codes in outward titles):**
   - **Verdict & Direction:** `Approve` | `Approve after fixing blockers` | `Request redesign`, `Code Health Net Direction` (`Improved`/`Neutral`/`Degraded`), 2–3 sentence intent & verified blast radius, plus active scope/residual gaps.
   - **Bucket 1 — Blocking Findings** *(or `None`)*: `[Category] file:line — Title` + concrete trigger/consequence + named structural remedy.
   - **Bucket 2 — Non-Blocking Improvements & Drift** *(Top 5 max; omit padding)*.
   - **Bucket 3 — Mechanical Guardrail Promotions (`L5 -> L1`)** *(omit if none)*: repeatable defect class + `L1/L2/L3` guard + planted-violation proof.
   - For remote PRs/MRs, draft `file:line` comments (`Critical`/`Required`/`Optional`/`FYI`) and post only after explicit approval.

## Optional helpers

Use if installed; skip silently otherwise: `sonar` (co-change scan for `R8`), `lighthouse` (baseline reset for `R2`), `principle-decision-briefing`, `unslop`.
