# Illustrative Use Cases & Expected Outcomes

> [!NOTE]
> The 6 scenarios below are **illustrative workflows** showing what you ask, which skills and scripts run, and the concrete artifacts they are designed to produce. Exact findings always depend on your live repository.

---

## Case 1: Catching Hidden Blast Radius Before Refactoring (`sonar` + `lighthouse` + `teardown`)

**Scenario:** You plan to add a `paused` status to a subscription billing system and are considering introducing a new background queue for retry scheduling.

**Prompt:**
```text
/sonar We plan to add a "paused" status to subscription billing and move retry scheduling into a new worker. What else breaks or should be unified?
```

**What runs:**
1. `sonar` runs `skills/sonar/scripts/cochange.mjs` over git history to uncover files that routinely change alongside billing code (even without static imports).
2. Maps **4 orthogonal lenses**:
   - **Vertical:** API handlers -> DB queries -> UI badges -> CSV/PDF exports -> webhook payloads.
   - **Horizontal:** Sibling state machines (invoice/trial states) that shouldn't silently diverge.
   - **Temporal:** Mixed-version rolling-deploy skew (old workers reading `"paused"` rows written by new API pods).
   - **Substrate ceilings:** Retry budgets and DB lock contention.
3. Follow with `/lighthouse` to evaluate whether a dedicated queue beats a database-backed outbox on your real load and VM budget, or `/teardown` to compare mature libraries via `skills/teardown/scripts/stack.mjs --packages`.

**Expected Before vs. After Difference:**
```diff
- Without sonar + lighthouse:
-   Edit enum + API handler -> unit tests pass -> deploy breaks old workers on unknown "paused" status
-   and monthly billing exports silently omit paused subscriptions.

+ With sonar + lighthouse:
+   1. Produces a file:line impact list of downstream consumers (workers, exports, webhooks, UI) BEFORE editing.
+   2. Flags rolling-deploy version skew up front -> routes into Expand-and-Contract ordering.
+   3. Avoids unnecessary queue infrastructure when a simpler design fits your current load, with a clear upgrade threshold.
```

---

## Case 2: Stopping Code Rot in an Existing Repository (`keel` + `bases/go/` + `doc-refs.mjs`)

**Scenario:** After months of rapid AI-assisted edits, modules cross-query each other's tables, `AGENTS.md` grew into hundreds of lines of prose new sessions ignore, and review comments keep repeating.

**Prompt:**
```text
/keel Diagnose this repository and propose the highest-leverage L1-L3 guardrails.
```

**What runs:**
1. Runs existing repo lint/test commands first (no up-front questionnaire).
2. Audits live hotspot code against **6 Dimensions (`D1–D6`)** and tracked-file hygiene/portability; for Go repos, runs `bases/check-all-drift.mjs` (or `bases/go/check-go-base-drift.mjs`) as a discovery probe, verifying actual test execution rather than trusting regex hits alone.
3. Delivers a **`<= 3`-screen plain-language remediation report** with exact `file:line` evidence and copyable `L1–L3` checks (such as the 9 Go stdlib AST architecture guard templates under `bases/go/archtest/`).
4. Pairs with `curate` and `scripts/doc-refs.mjs` to trim `AGENTS.md` into a lean routing map and move irreducible soft rules into `PRODUCT.md`, `DESIGN.md`, and `REVIEW.md`.

**Expected Before vs. After Difference:**
```diff
- Before keel:
-   - Long prose rules in AGENTS.md repeatedly overlooked in fresh sessions
-   - Parallel ad-hoc HTTP clients and cross-module SQL table access
-   - Same architecture mistakes caught manually during PR review

+ After keel + bases/go + doc-refs.mjs:
+   - Lean AGENTS.md routing map + workflow-bound PRODUCT.md / DESIGN.md / REVIEW.md contracts
+   - L2 AST architecture tests fail `go test` deterministically on boundary violations
+   - Single canonical Service Chassis client enforced by linter; recurring L5 review findings promoted to L2
```

---

## Case 3: Shipping a High-Bar Core Feature End-to-End (`craft-feature` -> `review-gate` -> `pr-review` -> `ship`)

**Scenario:** Building a complex cross-end workflow (backend state machine + interactive UI with dark/light tokens and transition choreography) where fresh sessions easily miss existing UI shells.

**Prompt:**
```text
Build the interactive batch approval drawer across API and web frontend.
```

```mermaid
flowchart LR
    A["1. Check Goal & Challenge<br/>craft-feature: mental-model + sonar + lighthouse + spark"] --> B["2. Agree Reuse & Acceptance<br/>architect + service/stratified principles"]
    B --> C["3. Build & Prove L3<br/>Small units + live UI/backend check + blind user pass"]
    C --> D["4. review-gate<br/>pr-review R1-R8 + Reuse/Contracts (max 2 rounds)"]
    D --> E["5. ship<br/>Atomic commits + explicit push gate + PR"]
    style A fill:#1e3a5f,color:#fff,stroke:#3b82f6
    style B fill:#312e81,color:#fff,stroke:#818cf8
    style C fill:#065f46,color:#fff,stroke:#34d399
    style D fill:#7c2d12,color:#fff,stroke:#fb923c
    style E fill:#14532d,color:#fff,stroke:#4ade80
```

**Expected Outcome:**
- **Stage 1–2 (`craft-feature`)** opens `principle-mental-model-first`, `sonar`, `lighthouse`, and `spark` alongside repo contracts and project judgment skills (when present) up front, challenges the approach (pulling in `teardown` if prior art or a dependency is in question), and locks reuse targets and observable success/failure/adjacent-case checks before writing code.
- **Stage 4 (`review-gate` in authorized local/pre-commit mode + `pr-review`)** briefs fresh read-only reviewers with ONLY the diff, changed paths, goal, pre-implementation reuse decisions, acceptance criteria, runtime evidence, and routed repo contracts (`DESIGN.md`, `REVIEW.md`), grading every applicable clause `Pass | Violated | Unverified | N/A`. Missing live browser proof stays **`Unverified`** (never passed from source reading alone).
- **Stage 5 (`ship`)** resolves the target branch from repo rules (or default branch), organizes atomic commits, asks explicit permission before `git push`, opens a plain-language PR/MR, and watches CI.

---

## Case 4: Zero-Downtime Rolling Releases (`airlock`)

**Scenario:** Preparing production release `v2.5.0` that includes database migrations and post-deploy verification steps.

**Command / Prompt:**
```bash
node skills/airlock/scripts/airlock.mjs \
  --root /path/to/repo \
  --version v2.5.0 \
  --env prod \
  --phase pre \
  --diff-base v2.4.0 \
  --brief
```

**What `airlock.mjs` enforces (verified in unit tests):**
- **Fails closed (`exit 1`)** on missing or empty release sheets, missing target env status rows, unchecked `Pre-Deploy` items, overdue cross-version Contract debt, undeclared contract-marked migrations (`-- migration: contract`), undeclared downtime cutover manifests, or invalid `--diff-base` git refs.
- **Warns for manual review (`exit 0` with `[WARN]`)** on unmarked heuristic destructive SQL patterns (e.g. `DROP COLUMN`, `DELETE FROM`) or when a Git tag exists while the release sheet still shows `pending`/`staged`.
- Outputs an environment-scoped post-deploy ops and closure checklist in `--phase post`.

---

## Case 5: Clean-Room Cross-Repo Feature Port (`transplant`)

**Scenario:** Repo A has a working billing exporter tangled with legacy singletons. You want the exact business behavior natively on Repo B's clean Service Chassis without importing legacy rot.

**Prompt:**
```text
/transplant Port invoice PDF export from ../legacy-app into this repo cleanly.
```

**Expected Before vs. After Difference:**
```diff
- Naive copy-paste port:
-   Copies legacy helpers and global state -> breaks module layering and drags old bugs into the new repo.

+ Clean-room transplant:
+   Room 1 (Donor): Extracts a structure-free Behavior Dossier ([KEEP] / [ADAPT] / [DROP] rules & edge cases).
+   Firewall: Room 2 runs in a fresh session/subagent context reading ONLY the Behavior Dossier + Host Chassis Matrix.
+   Room 2 (Host): Re-implements natively on host types/chassis and verifies behavioral parity with 0 ratchet growth.
```

---

## Case 6: Re-Converging Long Threads & Offline Visual Explainers (`converge` + `folio`)

- **Long-thread convergence (`/converge`):** Stays read-only, restores the original goal and latest constraints after detours, verifies completion claims against live evidence, and defaults to one short paragraph plus one line per real blocker (omitting full inventories or unaccepted suggestions unless requested).
- **Offline visual explainers (`/folio`):** Turns a dense architecture comparison or postmortem into one self-contained offline HTML page with editorial hierarchy, SVG visuals, and static `skills/folio/scripts/verify.mjs` checks.

---

**Back to:** [Getting Started](./getting-started.md) · [Skills Handbook](./skills-guide.md) · [README](../README.md)
