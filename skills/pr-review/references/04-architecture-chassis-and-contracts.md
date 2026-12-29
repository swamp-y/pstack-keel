# 04 — Architecture, Service Chassis & Cross-Layer Contracts

**Scope owned:** Module decomposition, dependency direction, **Anti-Corruption Layers (ACL)**, **Connascence**, single-owner SQL table & persistence boundaries, **Service Chassis** (8 cross-cutting concerns), **SSOT**, data contracts (explicit units, causal foreign keys, rolling-deploy skew), and evolutionary database migrations.

**Proportionality Calibration:** Apply structural demands proportionally. Do **not** demand DDD wrapper types, interfaces, or extra layers for simple 1:1 internal glue within a single module. Enforce strict boundaries where code crosses module seams, touches money/units/authz/tenants/external vendors, or repeats in 3+ places.

---

## 1. Module Boundaries, Stability & Anti-Corruption Layers

1. **Ousterhout Decomposition (Merge vs. Split vs. Third Option):**
   - **Shared-Information Criterion:** Boundaries belong around *knowledge ownership*, never around execution order.
   - **Merge Signals (Shallow Split Smell):** Two modules/methods share knowledge of the same format/rule, always change together (**Change Coupling**), or force the reader to flip back and forth (**Conjoined Methods** / pure pass-through wrappers).
   - **Split Signals:** Distinct knowledge domains, different rates of change, or general-purpose mechanisms polluted with feature-specific branches.
   - **The Third Option:** When merging creates a dual-identity god module and splitting creates conjoined twins, extract the underlying namable domain concept (reject `CommonUtils` / `SharedHelpers` grab-bags).
2. **Stable Dependencies Principle (SDP) & Dependency Graph (`Reflexion`):**
   - Dependencies must point toward *greater stability* (higher fan-in, lower volatility). Flag shared/platform/core packages importing volatile business-feature packages, circular module dependencies, or subpackages importing their own module's root package. Use Dependency Inversion (port interface defined by the stable caller) when core must notify volatile adapters.
3. **DDD Anti-Corruption Layer (ACL) for External Vendors & Legacy Systems:**
   - Flag third-party vendor SDK structs, raw LLM/payment/OCR response DTOs, or foreign vendor error/status codes leaking past the integration adapter into core domain services, domain entities, or database columns. Translate foreign models once at the perimeter ACL into the system's own ubiquitous language.
4. **Connascence Across Module Seams (Page-Jones / Weirich):**
   - The farther apart two components live, the weaker their connascence must be. Across module or service boundaries, flag strong implicit coupling and downgrade it to `Name` or `Type`:
     - **Connascence of Meaning:** Magic status strings/ints or implicit units shared by convention across packages.
     - **Connascence of Algorithm:** Two modules or client+server independently hand-coding the same derivation, hash, or business filter.
     - **Connascence of Execution Order:** Requiring callers to remember *"always call `InitX()` / `ValidateY()` before `RunZ()`"* instead of enforcing it in one constructor or type transition.
5. **Conceptual Layering, Mechanism-vs-Policy & Goodhart Bypasses:**
   - **Anemic Domain vs. God Service:** Flag diffs that dump pure validation, regexes, or state transitions as raw primitives into a growing procedural `service/` while leaving `domain/` empty.
   - **Mechanism-vs-Policy Leakage:** Flag shared kernels, runtime wiring, or infrastructure packages hardcoding concrete business service names or importing business protocols instead of exposing declarative capability hooks.
   - **Goodhart Workarounds Around Import Bans:** Flag pseudo-protocol structs (e.g., `HTTPStatus`, `RawBody`, raw SQL builders) recreated inside `service/` to evade `net/http` or DB-driver bans, or new glue directories placed outside architecture-test matchers.

---

## 2. Single-Owner Table & Persistence Boundaries (Even Inside One Module)

1. **SQL Table Ownership (`SELECT` AND Writes):**
   - Compilers check `import` statements, **not** table names inside SQL strings. Inspect every raw SQL, query builder, and migration in the diff: do all tables in `SELECT ... FROM / JOIN` as well as `INSERT / UPDATE / DELETE` belong to the current module?
   - Cross-module reads must route through: (a) the owner's narrow DTO read port (default for domain/write modules and small page-scoped enrichments), (b) an **owner-published read-only SQL View** or designated read-query module allowlist (preferred when a reporting/ranking endpoint must filter, sort, and paginate across large tables—the DB optimizer inlines the view for single-SQL performance while the owner retains SSOT for business predicates and units; **never** allow bespoke authz SQL even in reporting modules), or (c) an async read-model / pre-aggregated summary table *(required at multi-million-row scale, but never use async projections for strong-consistency billing, quota, or audit reconciliation)*. **Never fix a cross-module SQL read by pulling all candidate entities across the database into application memory just to sort and slice one page.**
2. **Persistence Boundary Encapsulation:**
   - **Ban Cross-Module Repository Instantiation:** Flag `otherMod.NewRepo(r.db)` or `otherMod.NewService(tx)` inside another module (bypasses the owner's service-layer invariants and locks constructor signatures).
   - **Ban Leaked ORM / DB Handles:** Flag exported cross-module APIs that accept or return `*gorm.DB`, `func(*gorm.DB) error` callbacks, raw `*sql.Tx`, or generated `sqlc` persistence structs. Keep persistence models separate from external transport DTOs.

---

## 3. Service Chassis (8 Cross-Cutting Concerns) & SSOT

Check every cross-cutting concern touched by the diff. **Flag any bespoke parallel implementation** that bypasses the repository's canonical Service Chassis:

1. **Identity & Authz:** Canonical auth middleware, tenant context injection, and central action/resource authorizer.
2. **Error Classification & Mapping:** 3-way separated error code identity, display copy, and UI action + single boundary mapper. **Ban 4xx masking 5xx faults, branching on `strings.Contains(err.Error(), ...)`**, and returning HTTP status codes from domain services.
3. **Data Access & Transaction Runner:** Single canonical transaction entry point propagating via `ctx` (not ad-hoc per-repo `BeginTx` / `WithTx`), with **zero external HTTP, object-storage, or AI calls inside DB transactions**.
4. **Configuration & Feature Flags:** Startup-validated typed config; **ban scattered `os.Getenv` / `process.env` inside business logic**.
5. **Async Jobs, Idempotency & Lifecycle:** Canonical job dispatcher, lease renewal, timeout & terminal-state convergence.
6. **External Dependencies, AI Gateway & Bulkheads:** Canonical HTTP/RPC/AI client wrappers enforcing timeouts, bounded retries, circuit-breaking/bulkheads, and **AI token/cost metering & prompt-budget caps** (ban raw `http.Get`, unbounded full-document prompt concatenation, or hardcoded model slugs in business handlers).
7. **Observability, Context & Panic Safety:** Context-propagated structured logger/trace IDs; panic-safe goroutine helper (`safego` — ban naked `go func()` outside composition roots); **ban high-cardinality metric labels** (never put `user_id`, `tenant_id`, raw URLs, or error text into Prometheus/OTel metric labels) and **ban log-and-rethrow storms** (log an error once at the handling boundary).
8. **Client / UI Shared Primitives:** Canonical HTTP client, unified error-toast normalization, shared date/money formatters, and design-system base components (ban raw `fetch` or duplicate local formatters).

**Rule Duplication (Broken SSOT):** Flag SQL `CASE WHEN` text mappings, active-order filters, or status-derivation rules copied from another module instead of calling the owner.

---

## 4. Cross-Layer Data Contracts & Evolutionary Database Design

1. **Explicit Unit Contract:** Every column, DTO field, config key, and variable representing money, duration, capacity, or rate must carry an explicit unit in its name, type, or authoritative glossary (`_cents`, `_yuan`, `_ms`, `_seconds`, `_bytes`, `_bps`). Trace DB -> backend -> client to catch `100x`/`1000x` unit mismatches.
2. **Causal Foreign Keys (Audit & Billing Lineage):** Any causal link between authorization/quota/payment and execution/consumption must be persisted as an explicit foreign key **at the moment the event occurs**. Flag post-hoc string splitting (`split_part`, regex parsing of `business_id`) or timestamp-window pairing as a blocking data-model defect.
3. **Consumer-Driven Contracts, Hyrum's Law & Rolling-Deploy Skew:**
   - Verify enum keys/values, error codes, nullability, and OpenAPI/IDL -> client types stay synchronized; **ban silent fallback coercing unknown/corrupt enum values into valid defaults**.
   - **Zero-Downtime Skew:** During rolling deploys or queue draining, old code and new DB/Redis/queue payloads coexist. Flag column drops/renames, incompatible JSON/cache/task-payload key renames, or newly required fields deployed in a single step without **Expand-and-Contract** dual-read tolerance.
4. **Online Migration Safety:** Append-only forward-rolling migrations; `CREATE INDEX CONCURRENTLY` outside transactions on large tables; explicit non-zero `lock_timeout` and `statement_timeout` before locking DDL; documented remediation/rollback plan for destructive contract steps; unified soft-delete representation.
