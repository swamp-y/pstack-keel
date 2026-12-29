# 01 — Correctness, Runtime Resilience & Blast Radius

**Scope owned:** Functional correctness, domain invariants, edge/time/lifecycle boundaries, concurrency & async convergence, hidden downstream blast radius, feature-gate/DevEx regressions, and PR change hygiene. *(Leave pure UX critique to `07`, OWASP exploitability to `03`, and cross-module architecture/chassis to `04`.)*

---

## 1. Intent Alignment & Change Hygiene

1. **Intent vs. Actual Behavior:** Reconstruct what the code actually changes before trusting the PR title. Verify the implementation fulfills the full requirement—neither solving only half the problem nor sneaking in unrelated behavioral changes.
2. **PR Sizing & Refactor Isolation:** Flag diffs that mix large structural refactoring with new behavioral changes in one unreviewable changeset, or changes past ~1000 changed lines that could be cleanly stacked or split (exempt mechanical deletions and generated code).
3. **Orphan & Dead-Code Cleanup:** When a change replaces a helper, route, flag, or component, check whether old callers, exports, constants, or types were left behind as dead weight.
4. **Verification Story:** Check what the author actually proved. Passing compilation is not proof of behavior.

---

## 2. Core Invariants, Boundaries & Data Lifecycle

1. **Domain Invariants & Partial Updates:** Can any code path leave domain state half-applied (e.g., updating step 1 without step 2 outside a transaction, or allowing an illegal transition such as paying a cancelled order)?
2. **Edge & Boundary Matrix:**
   - Empty slices/maps, `nil`/`null`, zero/negative numbers, single-element vs. max-limit batches, UTF-8 multi-byte truncation.
   - **Pagination & Ordering:** Missing upper page-size bounds, unstable sort keys (e.g., sorting by `created_at` alone without a tie-breaker `id`, causing duplicate or skipped rows across pages), or cursor token blowup/tampering.
   - **Time, Timezone & DST:** Ban reliance on machine-local `time.Local` or naive 24-hour addition across business natural-day / Daylight Saving Time boundaries; require explicit UTC storage and canonical business-timezone half-open intervals `[start, end)`.
3. **Soft-Delete, Cancellation & Late-Event Resurrection:**
   - Do queries, unique constraints, quota counters, and background cron sweeps account for soft-deleted (`deleted_at`) or archived parent records?
   - Can an in-flight async worker or late webhook arrive *after* a user cancels or deletes a resource and resurrect dead state or overwrite newer edits?
   - When deleting records backed by external blobs (OSS/S3/files), are objects cleaned up or scheduled for GC without breaking active references?
4. **Omission Defects & Silent-Failure Hunter (5 Checks):** Look for what is *missing* (missing abort cleanup, recovery path, or audit emission) and hunt silent failure masking—(a) empty or overly broad `catch`/`recover`, (b) log-and-continue when domain state is corrupt, (c) returning `null`/zero defaults on error to hide upstream failure, (d) optional chaining (`?.`) silently skipping a mandatory mutation, and (e) unannounced degraded fallbacks (always name the exact failure class being hidden).

---

## 3. Concurrency, Idempotency & Terminal-State Convergence

1. **Shared State & Lock Discipline:** Check for data races on in-memory maps/structs, inconsistent DB row-lock ordering (deadlock risk), holding DB transactions/locks across external HTTP/storage/AI I/O, and unbounded goroutine/promise fan-out (require bounded concurrency such as `errgroup.SetLimit`).
2. **True Idempotency:** Retries, double-clicks, and at-least-once queue redeliveries must not double-charge, double-insert, or corrupt state. *"Check if exists, then insert"* without a unique constraint or atomic conditional state update (`WHERE status = ...`) is a race condition (TOCTOU), not idempotency.
3. **Async Terminal-State Convergence:** Trace every exit path of long-running jobs, streams (SSE/WebSocket), and multi-stage workflows—normal completion, business error, panic, timeout, context cancellation, and worker restart. Verify the task **always converges to a terminal state** (`succeeded`, `failed`, `cancelled`) and releases quotas/leases rather than sticking forever in `running` or `pending`.
4. **Context & Resource Teardown:** Verify `context` deadlines and cancellation signals propagate end-to-end (including stopping downstream LLM/HTTP streams when a client disconnects), and verify files, DB rows/cursors, timers, and subscriptions close on every error return.

---

## 4. Blast Radius: Look Where Grep Stops

Do not stop at listing direct callers. Trace breakage that symbol search misses:

1. **Find the One Safety Fact:** When a change looks risky, identify the single invariant its safety rests on (e.g., *"all existing callers already normalize empty strings to nil"*). Verify that fact in code at `file:line`; if it fails on even one caller, you found a real bug.
2. **Three Hops Beyond Symbols:**
   - Wire formats, JSON field renames/nullability, DB column semantics, or Redis/queue payload shapes read by another service, an older rolling-deploy pod, or client code.
   - Lifecycle timing: framework mount/unmount order, microtask ordering, reactivity loss, or transaction commit vs. cache invalidation race.
3. **Feature-Gate Leaks & DevEx Regressions:**
   - Ensure gated/internal features cannot leak via bulk list endpoints, search, exports, notifications, or admin summaries.
   - Flag **DevEx breakage**: adding undocumented required env vars, changing local ports/scripts, or breaking fresh local setup/migrations.
   - **Intended Breakage Filter:** If the explicit, well-constrained goal of the PR is to remove a deprecated feature or flag, do not waste the author's time flagging the removal itself—only flag unmigrated callers or unintended collateral damage.
4. **Seed-to-Codebase Variant Analysis:** Whenever you confirm a real bug, silent-failure trap, or boundary leak in the diff (the *seed*), do not stop at that single line—extract its abstract root-cause pattern, verify it matches the seed, and grep sibling handlers/modules for homologous variants (reporting in-diff variants as Blockers and pre-existing sibling variants under Bucket 2/3).
