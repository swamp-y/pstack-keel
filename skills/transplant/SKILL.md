---
name: transplant
description: "Clean-room cross-repository feature porting and debt-repayment orchestrator: extracts a structure-free behavior dossier from a donor repo (KEEP/ADAPT/DROP triage), enforces a context-isolated Clean-Room Firewall, re-implements natively on the host Service Chassis, and verifies parity with zero ratchet growth. Use for /transplant, 净室迁移, 跨仓迁移, 还债迁移, 重构迁移, 'port feature X from repo A to repo B', or 're-implement legacy module cleanly on the new base'."
---

# Transplant (Clean-Room Porting & Debt Repayment)

Copying code from a legacy repository into a clean base imports legacy rot through **copy-gravity**: bad flags, leaky structs, N+1 queries, wrong tenancy assumptions, and parallel copies survive even when you warn the agent not to copy them.

Transplant breaks copy-gravity structurally with a **Two-Room Clean-Room Pipeline**. It is completely repository-agnostic: it hardcodes zero project rules and dynamically reads the host repository's own `AGENTS.md`, standards, gates, and golden reference module at runtime.

## Hard invariants

1. **Fresh-context isolation (Clean-Room Firewall):** The Room 1 worker reads `<source-repo>` read-only and outputs a behavior-only dossier. The Room 2 designer/implementer runs in a **fresh session or isolated subagent context** and is **forbidden from reading `<source-repo>` source files**—its only inputs are the approved Clean-Room Dossier and `<target-repo>` (enforced by fresh-context workflow discipline and read restrictions, not OS-level sandboxing).
2. **Chesterton's Fence triage (no blind copy, no blind drop):** Every non-obvious legacy branch, retry, threshold, or guard is traced to git history and sorted into `[KEEP]`, `[ADAPT]`, or `[DROP]`. Real incident fixes are never lost; legacy rot is explicitly banned via a negative-acceptance list.
3. **Host chassis first, zero ratchet growth:** Every cross-cutting concern binds to `<target-repo>`'s native Service Chassis and Golden Path before writing logic. All shrink-only legacy debt lists in `<target-repo>` must show **zero added lines**.

## Workflow

### Room 1: Donor Extraction (read-only in `<source-repo>`)

Dispatch a read-only probe against `<source-repo>` (prefer the current runtime's fast/lightweight read-only explore tier for wide file/co-change sweeps, keeping Chesterton's Fence triage and synthesis on the primary model):

1. Run `sonar` (if installed, else equivalent co-change, lifecycle, sibling, and git history archaeology) on the source feature/module.
2. Fill [templates/clean-room-dossier.md](templates/clean-room-dossier.md) into `<target-repo>`'s working plan folder (e.g. `docs/plans/YYYY-MM-DD-transplant-<feature>.md`; delete once landed per host repo rules). **Never include donor internal struct layouts, helper signatures, or copy-pasted implementation code.** Include:
   - **Observable capabilities & full lifecycle state machine:** actors, entry triggers, happy/error/timeout/cancel/reconnect states, external outputs.
   - **Chesterton's Fence ledger (`[KEEP]` / `[ADAPT]` / `[DROP]`):**
     - `[KEEP]`: true domain invariants, external format physics, verified incident defenses.
     - `[ADAPT]`: valid intent that must re-map onto `<target-repo>`'s native tenancy, billing, async, or storage substrate.
     - `[DROP]`: legacy rot (shadow copies, swallowed errors, boundary leaks, obsolete compat branches) tracked for zero-carryover verification.
   - **Off-chain & cross-flow couplings:** background GC/sweeps, cloning, exports, admin configs, prompt whitelists, reverse/refund flows.
   - **Golden behavioral cases:** concrete `input -> observable output / state / error` test cases (or corpus samples for parsers/calculators).
   - **Data & migration boundary:** clean empty start vs. backfill, table ownership, rolling/Expand-and-Contract safety.
   - **Open product/scope forks:** legacy UX flaws worth fixing during the port.

### Operator Confirmation Gate (Hard Stop)

Present the Clean-Room Dossier summary—highlighting `[KEEP]` / `[ADAPT]` / `[DROP]` calls and open product forks (using `discuss` if installed)—and wait for explicit confirmation before entering Room 2.

### Room 2: Host Native Re-Implementation (fresh context in `<target-repo>`)

Start a **fresh subagent or isolated implementation pass** that reads **zero files from `<source-repo>`**:

1. **Calibrate to `<target-repo>`:** Read `<target-repo>`'s `AGENTS.md`, routed standards, `.agents/skills/*`, mechanical gate table, and **one clean golden reference module** already passing all gates.
2. **Fill the 8-Dimension Host Chassis Binding Matrix** (from [templates/clean-room-dossier.md](templates/clean-room-dossier.md), aligned with the 8 canonical Service Chassis concerns) before sketching code:
   - Identity, authz & tenancy scope
   - Error classification, user-facing copy & action separation
   - Data access, single-owner tables, transactions & migration safety
   - Startup-validated configuration & feature flags (fail-closed)
   - Async jobs, idempotency, timeouts, cancellation & terminal convergence
   - Outbound HTTP/AI/storage adapters, timeouts, bulkheads & perimeter ACL
   - Context-propagated observability, redaction & panic-safe concurrency
   - Shared UI primitives, design tokens, API/SSE clients & formatters
3. **Native design & implementation (type-skeleton first):** Sketch native domain types, state machines, and small consumer-side interfaces (1–3 methods) first (`architect`, `codebase-design`, `domain-modeling`, or `arena` if installed) and confirm conceptual layering before writing bodies: push pure invariants into zero-I/O domain types instead of anemic `service/` scripts, keep transport/storage details out of business orchestration, keep shared runtime/wiring free of business policy, and use Expand-and-Contract for any persisted or public contract. Implement strictly on `<target-repo>`'s Golden Path without recreating any `[DROP]` pattern.
4. **Objective verification (prove live behavioral parity + zero rot):**
   - Write real producer-to-consumer behavioral/integration tests covering every `[KEEP]` and `[ADAPT]` golden case (plus a corpus diff script for parsers/calculators), enforcing zero silent fallback for unknown enum values.
   - Run `<target-repo>`'s affected lint, typecheck, unit, boundary, and AST contract checks; confirm exit code `0`.
   - Confirm **zero new entries** in any shrink-only debt/legacy baseline list and **zero unjustified lint suppressions**.
   - Verify every `[DROP]` item from the dossier is absent from the target diff.
5. **Review, ratchet & deliver:**
   - Run `pr-review` (if installed) against the diff and the Clean-Room Dossier.
   - If review reveals a recurring rot class that `<target-repo>`'s gates did not catch automatically, add a mechanical guard (`keel` / `correct` if installed) so the next transplanted module gets even cleaner for free.
   - Deliver via `ship` (if installed) and delete the temporary dossier plan file per host repo rules.

## Optional helpers

Use these if installed in the current environment; skip silently otherwise.

- `sonar`: Room 1 underwater impact, co-change, and history archaeology on `<source-repo>`.
- `discuss`: settle `[KEEP]`/`[ADAPT]`/`[DROP]` and product forks before Room 2.
- `architect` / `arena` / `codebase-design` / `domain-modeling`: native interface, domain-boundary, and deep-module sketching in Room 2.
- `principle-stratified-architecture` / `principle-service-architecture` / `principle-ratchet-and-repay`: conceptual-layering, Service Chassis, Expand-and-Contract, and bounded-refactoring discipline during Room 2 implementation.
- `pr-review` / `keel` / `ship`: independent review, mechanical guard promotion, and clean MR delivery.
- `principle-decision-briefing` / `unslop`: present the Room 1 Clean-Room Dossier approval gate concisely around `[KEEP]`/`[ADAPT]`/`[DROP]` forks.
