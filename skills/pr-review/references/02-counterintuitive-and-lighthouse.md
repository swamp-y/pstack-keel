# 02 — Counter-Intuitive Design & First-Principles Baseline

**Scope owned:** Stepping outside the author's framing to catch roundabout mechanisms, surprising defaults, means mistaken for ends, misplaced responsibilities, and accidental complexity without a corresponding guarantee. *(Skip this lens for pure mechanical renames, copy-only edits, or dependency lockfile bumps that add no logic.)*

---

## The 5-Step Independent Audit

Answer one central question: **If we had not seen the author's implementation first, what would the constraints and evidence lead a competent specialist to build?**

### Step 1: Reconstruct the Real Goal (Untangle Means from Ends)
- Separate the underlying user/system requirement (**the end**) from the mechanism the author chose (**the means**).
- Watch for overloaded domain terms (one variable or status name carrying two incompatible meanings across layers).

### Step 2: Establish an Independent Simplest Baseline
- Sketch in 2–4 lines the most direct, standard design that satisfies the same real constraints.
- Separate hard **constraints** (how the runtime, database, or protocol actually behaves) from **conventions** (established industry/repo practice) and **judgments** (contextual trade-offs). Never pass personal taste off as a hard constraint.
- **Core-vs-Auxiliary Proportionality & Runtime Surface Tax:** When a diff introduces a new language, runtime, subprocess pool, or client execution engine (e.g., WASM, embedded worker runtime, secondary binary) for an *auxiliary* product capability, explicitly weigh the ongoing CI, packaging, memory, and ops tax against a simpler single-stack or server-fallback baseline—do not treat the chosen macro stack as an unquestioned premise.

### Step 3: Trace One Real Happy Path + One Revealing Failure Path
- Follow an actual concrete input (e.g., a real order, an expired subscription, a cancelled job, an unauthorized filter) from entry point through state transitions and storage to user-visible output.
- Track four things at every hop:
  1. **Who decides?** (Is the same decision duplicated in three layers?)
  2. **Who owns the truth?** (Is a consumer re-deriving state that an owner already computes?)
  3. **Where does control change hands?** (Sync -> async, transaction -> external call, server -> client)
  4. **How is failure recovered?** (Does the user or operator get a clear signal and recovery path, or silent corruption?)

### Step 4: Try to Overturn Your Own Reading (Counterfactual & Falsification)
- **Counterfactual Removal Test:** For every detour, extra flag, fallback branch, or adapter layer in the diff, ask: *"What concrete case breaks if we delete this step?"*
  - If a real constraint breaks (e.g., lock ordering, backward compatibility during rolling deploy), the complexity is earned—leave it alone.
  - If nothing breaks—or the detour only exists to paper over a bug two functions upstream—flag the root cause, not a polish of the detour.
- Do not confuse unfamiliarity with a defect. Verify repository ADRs and upstream callers before calling an unusual structure wrong.

### Step 5: Check Principle of Least Astonishment (Surprising Behavior)
Flag designs that set traps for future readers, callers, or users:
- **Silent Caller-Bug Masking:** Helper functions that silently invent a fallback when a required argument is missing (e.g., defaulting a missing `now` timestamp, `tenantID`, or `unit` instead of requiring it or returning an error), hiding upstream bugs.
- **Misleading Signatures & Side Effects:** Read/query functions (`Get*`, `Check*`, `Format*`) that secretly mutate DB rows, global state, or caches.
- **Asymmetric Contracts:** Pairing two operations with inconsistent semantics (e.g., deduction rounds up while refund rounds down; list view filters by date window while detail view ignores date window).
- **Complexity Without Guarantee:** Adding a retry loop without idempotency, a cache without an invalidation/TTL bound, or a lock that does not cover the full read-modify-write critical section.
- **Unverified Client Execution Envelope:** Moving non-trivial compute to the browser/client (WASM, nested/classic Workers, modern JS built-ins, Canvas/font layout) without checking the target user environment envelope (older enterprise browsers, proxy MIME/header rewriting, low-RAM endpoints, and graceful server/feature-flag fallback).
