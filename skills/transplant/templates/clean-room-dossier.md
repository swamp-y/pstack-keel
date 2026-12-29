# Clean-Room Transplant Dossier: <feature-name>

- **Donor repo & ref:** `<source-repo>` @ `<commit>`
- **Host repo & base:** `<target-repo>` @ `<branch>`
- **Rule:** Room 2 implementers read ONLY this dossier and `<target-repo>`—never `<source-repo>` code.

---

## Part 1: Donor Behavior & Invariants (Filled in Room 1)

### 1. Observable Capabilities & Lifecycle State Machine

- **Actors & entry triggers:**
- **States & transitions** (happy path, failure, timeout, cancel, disconnect/resume):
- **External outputs & side effects:**

### 2. Chesterton's Fence Triage (`[KEEP]` / `[ADAPT]` / `[DROP]`)

| Tag | Behavior / Legacy Mechanism | Donor Origin (`file:line` / commit) | Decision & Rationale |
| --- | --- | --- | --- |
| `[KEEP]` | | | Real invariant / incident defense |
| `[ADAPT]` | | | Valid intent -> map to host chassis |
| `[DROP]` | | | Legacy rot -> must NOT appear in host diff |

### 3. Off-Chain & Cross-Flow Couplings

- Background sweeps / GC / reference ledgers:
- Export / cloning / stats / admin config / prompt whitelists:

### 4. Golden Behavioral Cases (Public-Interface Acceptance)

| Case ID | Input / Precondition | Expected Observable Output / State / Error |
| --- | --- | --- |
| `G1` | | |

### 5. Data & Migration Boundary

- Empty-start vs. data backfill, table ownership, rolling / Expand-and-Contract notes:

### 6. Open Product / Scope Forks (Operator Decisions)

1. *(Fork + recommendation + trade-off)*

---

## Part 2: 8-Dimension Host Chassis Binding (Filled in Room 2 Before Coding)

- **Golden reference module in `<target-repo>`:** `<path>`

| Chassis Dimension | Host Primitive / Owner / Rule Bound |
| --- | --- |
| 1. Identity, authz & tenancy scope | |
| 2. Error identity, copy & action separation | |
| 3. Data access, table ownership, tx & migrations | |
| 4. Startup-validated config & flags (fail-closed) | |
| 5. Async jobs, idempotency & terminal convergence | |
| 6. Outbound HTTP/AI/storage, bulkheads & ACL | |
| 7. Observability, context propagation & panic safety | |
| 8. Shared UI primitives, tokens & API/SSE clients | |

## Part 3: Verification & Negative Acceptance

- [ ] Room 2 read count on `<source-repo>` = `0`
- [ ] Every `[KEEP]` and `[ADAPT]` golden case covered by behavioral tests
- [ ] Every `[DROP]` item confirmed absent from host diff
- [ ] Host lint, typecheck, boundary, and AST contract checks exit `0`
- [ ] Zero lines added to shrink-only legacy/ratchet baselines
