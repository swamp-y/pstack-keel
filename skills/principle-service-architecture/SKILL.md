---
name: principle-service-architecture
description: "Apply when designing or writing server-side or persistence-bearing code (multi-module backends, BFFs, Server Actions, DB schemas, transactions, async workers/retries, persisted/public contracts, outbound server adapters, or cross-cutting Service Chassis). Enforces single-owner Service Chassis, strict data ownership, Expand-and-Contract evolution, and fail-fast transaction/error semantics."
user-invocable: false
---

# Service & Multi-Module Architecture

Keep cross-cutting infrastructure, data ownership, and runtime failure semantics coherent across services and modules.

- **Single-owner Service Chassis:** Each cross-cutting concern—identity/tenant context, typed error taxonomy, transaction entrypoints, bootstrap-vs-runtime config separation, idempotent async jobs with generation fencing, outbound resilience/budgets/SSRF, and observability—must have exactly one authoritative chassis package. Business modules consume that chassis and never import raw underlying SDKs or invent parallel wrappers.
- **Data ownership (no integration database):** A module or service owns its private business tables exclusively. Never join, query, or mutate another owner's private tables directly. Choose one of three explicit cross-module read paths:
  1. Owner read-only port/RPC returning a DTO for point lookups and business checks.
  2. An owner-defined, explicit-column read-only view contract (`Published View`, never `SELECT *`) for real-time cross-module filtered/paginated joins.
  3. An async projection or materialized view for heavy analytics and cross-domain aggregations.
- **Expand-and-Contract for persisted and public contracts:** Same-wave deletion of legacy APIs applies only to internal in-repo callers with no persisted state. For database schemas, durable queue/event payloads, and externally consumed APIs, always split breaking changes across releases: **Expand** (add new field/table, dual-read or dual-write) → **Migrate** (backfill and shift traffic) → **Contract** (remove old structure only after rollout safety is confirmed).
- **Explicit physical units and causal keys:** Name persisted columns and wire fields with explicit units (`_cents`, `_ms`, `_bytes`) where ambiguity can cause silent corruption. Record explicit causal foreign keys at write time rather than parsing human-readable strings downstream, and handle late-arriving async events so deleted or terminated entities cannot resurrect.
- **Runtime failure and transaction semantics:** Never perform external HTTP, object-storage, or AI calls inside a database transaction (prepare inputs before, trigger after commit, or write a Transactional Outbox row). Enforce retry and consumer idempotency via unique keys or conditional state updates, classify errors once at the boundary into separated machine code / user copy / action without masking 5xx faults as 4xx, and fail fast on unknown persisted or wire enum values.
- **Optional helpers:** If `airlock` (release & Expand-and-Contract gate), `sonar` (cross-consumer impact scan), or `keel` (mechanical guardrails) are installed in the current environment, use them alongside this principle when evolving schemas or boundaries.
