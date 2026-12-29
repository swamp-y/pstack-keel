# 06 — Test Integrity, Meta-Guardrails, Dependencies & Ops Resilience

**Scope owned:** Test effectiveness & **xUnit test smells**, **Meta-Guardrail** integrity (T2 ratchets & suppressions), **Dependency & Supply-Chain** discipline (`D5`), and **Operational Resilience & Living Docs** (`D6`).

---

## 1. Test Value, xUnit Smells & Fixture Integrity

A test earns its place only when it **fails if observable behavior breaks** and **keeps passing when internal implementation changes**.

1. **Five High-Risk Test Defects (`Test-Value` + `xUnit` Taxonomy):**
   - **Vacuously True / Fake-Aligned Tests:** Expected value computed by code under test, mock returning asserted output, hardcoded mock strings detached from real producer->consumer runtime paths (`L3`), empty-slice assertion loops, or failing at an earlier guard.
   - **Condition-Inversion Mental (or Isolated) Probe:** For every core branch added in the diff, ask: *"If I invert this `if` condition or swap `&&` for `||`, which test in this PR turns red?"* (Never mutate a dirty or mismatched working tree; run an actual mutation check only in an isolated disposable worktree.) If nothing turns red, report the exact missing behavioral test case.
   - **Implementation-Coupled (`Fragile Test`):** Asserting private helper calls, mock call counts, or internal SQL text instead of boundary outputs/state.
   - **`Mystery Guest` & `Assertion Roulette`:** Tests relying on opaque external DB/file state invisible in the test setup, or packing dozens of unexplained assertions into one `Eager Test` so failures cannot be diagnosed.
   - **`Test-Only Seams` & Duplicate Layer Coverage:** Production exports, flags, or hooks added solely for tests (report the test and production seam together), or asserting the exact same pure formatting rule across unit, stub, and integration layers three times.
2. **Cross-Module Raw-`INSERT` Fixture Bypass:**
   - Flag integration tests that populate another module's tables via raw `INSERT INTO <other_table>` instead of calling the owning module's constructor/service—when the owner changes valid status enums or invariants, raw-`INSERT` fixtures stay falsely green.
3. **CI Execution Parity & Never-Delete Red Lines:**
   - Verify new test files, build tags (`//go:build integration`), or workspace packages are actually picked up by CI pipelines.
   - **Never recommend deleting** a failing test (treat as a defect), the sole test guarding a public API/migration/security/release contract, or a regression test without naming the stronger surviving test that covers the exact same failure mode. Require bug-fix regression tests to reference the defect/issue ID where repo standards mandate it.

---

## 2. Meta-Guardrail Escape (`Guarding the Guards` — `D4`)

Treat modifications to CI configs, linters, `CODEOWNERS`, architecture/contract tests, golden files, and baseline allowlists as **highest-scrutiny hunks**:

1. **Shrink-Only Baseline Ratchets (T2):** New code must fix its own violations. Flag any unapproved addition to an architecture, boundary, file-length, or lint baseline/allowlist, or weakening an assertion/threshold to make CI green.
2. **Suppression Hygiene:** Flag bare `@ts-ignore` and any suppression comment (`//nolint`, `eslint-disable`, `@ts-expect-error`, `# noqa`, `#[allow(...)]`) that lacks a specific technical reason or uses a blanket file-wide disable.

---

## 3. Dependency & Supply-Chain Discipline (`D5`)

1. **Adding a New Dependency (5 Questions):**
   - Does the standard library or an already-installed repo dependency solve this?
   - What is the bundle/binary size, maintenance health, license compatibility, and vulnerability posture?
   - Ban unpinned floating versions (`latest`, `*`) or unvetted pre-release tags in production manifests.
2. **Upgrading Dependencies:**
   - Flag bulk *"bump all deps"* PRs that mix unrelated major/minor upgrades without isolation.
   - Check behavioral breaking changes against upstream changelogs (do not trust semver blindly), verify lockfile diffs for unexpected transitive bloat or registry tampering, and ensure thin test coverage around the upgraded library is called out.

---

## 4. Operational Resilience, Deploy Safety & Living Docs (`D6`)

1. **Rollback & Config/Secret Runbook Readiness:**
   - If the diff introduces required environment variables, new secrets, runtime traffic/admission blocks, or irreversible data migrations, verify safe startup fail-fast validation **and** check whether an operator deployment/rollback **Runbook** update is required.
2. **Graceful Shutdown, Health Probes & Resource Budgets:**
   - Check that new background workers, consumers, pools, or servers hook into graceful shutdown (`SIGTERM` drain) and respect connection-pool/memory budgets without starving API processes.
3. **Zero-Prose Doc Hygiene & Commit Clarity:**
   - Flag stale OpenAPI/ADR/runbook/register contracts, and flag new internal human-only explanatory `.md` prose outside the repo's allowed routing/register/negative-ADR/runbook slots (or private leaks on OSS repos).
   - Check PR/commit description standalone clarity (explains *why* and blast radius, not vague `"fix bug"` / `"update code"`).
