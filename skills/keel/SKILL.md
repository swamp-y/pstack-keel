---
name: keel
description: "Repository architecture diagnostic and native guardrail installer: runs existing repo checks first, audits live hotspot code against the operator's Governance Standard Card (or built-in 6-dimension checklist), and delivers a <=3-screen plain-language remediation report with file:line evidence and copyable L1-L3 tests. Use for keel, /keel, 架构体检, 代码体检, 工程治理体检, 'diagnose this repository', or drift rechecks."
---

# keel

Diagnose architectural erosion in real source code and install repository-native `L1–L3` guards (`types > linters/AST > live behavioral & contract tests`). Never pause up front to ask for archetype codes or model-routing confirmation—start read-only diagnosis immediately.

## Standards Source (Two-Tier)

Load the operator's **Engineering Governance Standard Card** (and matching language rule pack) if configured in workspace or global instructions, using its stable rule IDs (`D1-BOUND`..`D6-OPS`). When running standalone without one, use this built-in 6-dimension checklist:
- **`D1` Boundaries & Layering:** Acyclic module dependencies & bounded file size (`D1-BOUND`); full top-level directory registration; single-owner tables and domain rule/message interpretations without cross-module `Tx`/handle leaks (`D1-DATA`); pure `domain/` for complex invariants vs. thin `service + store` for simple CRUD, business-free shared packages, and zero pseudo-protocol structs dodging import bans (`D1-LAYER`).
- **`D2` Service Chassis (Single Owner per Concern):** Default-deny auth/tenant scope (`D2-AUTH`); 3-way separated error identity/copy/action without 4xx masking 5xx, string matching, or silent swallowing (`D2-ERR`); unified DB tx runner with timeouts and zero external I/O inside tx (`D2-TX`); fail-closed startup config (`D2-CFG`); idempotent async terminal convergence & panic-safe concurrency (`D2-ASYNC`); timeout/SSRF/bulkhead-bounded outbound clients translating third-party codes at an ACL (`D2-OUT`); redacted context-propagated observability without global-singleton no-ops (`D2-OBS`); shared client/UI primitives & tokens without duplicate error copy (`D2-UI`).
- **`D3` Cross-Layer Contracts:** Single key/value source of truth across DB/backend/client enums, **zero silent fallback for unknown enum values**, unified timezone & explicit unit suffixes (`_cents`/`_ms`), and `Expand-and-Contract` schema/API evolution (`D3-CONTRACT`).
- **`D4` Guardrail & Verification Health:** Active PR CI running the exact local gates across all submodules (fail-closed on tool error), planted-violation proof for custom checks, real producer-to-consumer `L3` runtime/integration verification (no fake-aligned mocks), justified lint suppressions, zero-ratchet on new/pre-launch repos, shrink-only ratchets on live legacy repos (`D4-GUARD`).
- **`D5` Security & Supply Chain:** Boundary `Parse, Don't Validate`, zero hardcoded secrets, pinned lockfiles (`D5-SEC`).
- **`D6` Ops, Lean Engineering Docs & GC:** Graceful shutdown, fast rollback, periodic dead-code/flag GC, and zero internal prose bloat—keep only concise AI maps (`AGENTS.md` `<=100L`), workflow-bound peer contracts (`PRODUCT.md`/`DESIGN.md`/`REVIEW.md` or generated checklists, auditing that a tested scope selector and review gate actively consume them rather than letting them rot as prose), machine-parsed registers, non-obvious negative-constraint ADRs, alert/DR runbooks, OSS license attributions, and (on public open-source repos only) external adopter `README`/quickstart/how-to guides with zero private business leaks (`D6-OPS`).

## Workflow

1. **Run Deterministic Checks First (Read-Only):** Inspect `AGENTS.md` (including any `keel last run:` marker), recent git fix-up/co-change hotspots, CI trigger configs, existing lint/architecture test suites (plus any configured language rule-pack drift script—treat drift regex matches as **discovery clues**, then verify applicability, equivalent in-repo architecture tests across submodules, and actual run evidence before flagging a gap; classify pure AST checks as `L2` and reserve `L3` for live runtime/behavioral verification), `L3` runtime behavioral verification coverage, and redundant human-only `.md` prose. Change zero files during diagnosis.
2. **Audit Live Hotspot Code:** Inspect 2–3 high-churn business modules, shared chassis wiring, and 1–2 end-to-end domain concepts (DB -> backend -> client). On large repos, dispatch parallel read-only explore subagents on the runtime's fast tier while keeping synthesis in the main model. Focus LLM judgment on what scripts miss: anemic domains / procedural bloat, chassis bypasses, silent enum fallbacks, and cross-layer semantic/unit drift. **Every code finding requires verified `file:line` evidence.**
3. **Deliver a `<= 3`-Screen Plain-Language Report:**
   - **Verdict & Prioritized Findings:** 1–2 sentence health verdict, then top root-cause findings (`[Rule ID] path/to/file:line — Plain-language loss`, verified snippet, and concrete copyable `L1–L3` test/lint/code remedy).
   - **Exception Summary & Next Step:** Collapse passing checks into 1–2 lines; list concrete remediation choices with recommendations first, plus a compact footer (`checked scope`, `read-only` status, `not checked` gaps). Zero internal taxonomy codes.
4. **Install & Prove Guards (Only After Operator Approval):** Build the low-friction Golden Path before adding bans. Prove every new `L2/L3` check fails on a planted violation, update concise `Rule -> Test` pointers in `AGENTS.md`, and record `keel last run: <scope> <full-commit-sha> <YYYY-MM-DD>`.

## Optional helpers

Use if installed; skip silently otherwise: `principle-decision-briefing`, `principle-stratified-architecture`, `principle-service-architecture`, `principle-ratchet-and-repay`, `correct`, `repo-hygiene`, `doc-maintain`, `unslop`.
