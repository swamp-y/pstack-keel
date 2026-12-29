# 05 — Code Health, Simplicity & Smell Elimination

**Scope owned:** Google **Code Health** net direction, **Code Judo** structural simplification, **Cognitive Complexity**, **CodeScene** biomarkers, **AI-era clone/churn** prevention, five-axis code simplification (reuse, quality, efficiency, co-change structure, comment hygiene), and analyzer-backed code smells.

**Balance Rule:** Prioritize clear, explicit, maintainable code over clever compactness—fewer lines is never the goal if it obscures domain concepts. Never simplify away a trust-boundary validation, security check, data-loss guard, or accessibility affordance.

---

## 1. Code Health, Code Judo & Structural Ambition

1. **Google Code Health Net Verdict:** Ask whether this diff makes the codebase demonstrably easier or harder to change next month. Do not rubber-stamp *"it works"* changes that leave surrounding code more tangled.
2. **Code Judo (`Delete > Simplify > Optimize > Automate`):**
   - Count the distinct concepts, flags, and mutable variables a reader must hold in working memory.
   - Look for a structural reframing that makes **whole branches, modes, helper layers, or special cases disappear** while preserving 100% external behavior. Reject "refactors" that merely move code across files without reducing conceptual load.
3. **Spaghetti Condition Growth & File Sprawl:**
   - Flag ad-hoc `if/else` branches or special-case booleans bolted onto unrelated workflows—push them into a dedicated policy, state transition, or owning module.
   - Watch total file size alongside diff size: if a PR pushes a file past ~1000 lines (or bloats a god service/component), require extracting a focused module *before* piling more onto it.
4. **Avoidable Sequential Orchestration & Non-Atomic State:** Flag independent async/I/O operations serialized without reason, and multi-step state mutations that leave objects half-updated on failure.

---

## 2. Cognitive Complexity, CodeScene Biomarkers & Domain State

1. **Cognitive Complexity & Bumpy Road (SonarSource / CodeScene):**
   - Penalize **deep nesting** (3+ levels of `for`/`if`/`try`/`switch`), **breaks in linear reading flow**, and **unparenthesized/unnamed mixed boolean chains (`a && b || c && !d`)**.
   - Flag **Bumpy Road** functions (multiple consecutive spikes of nested conditional blocks in one function) and **Brain Methods** (high LOC + high branching + central state mutation)—flatten with guard clauses (early returns) or extract self-contained operations.
2. **Make Illegal States Unrepresentable & Primitive Obsession:**
   - Flag "bag-of-booleans" or multi-nullable fields (`isLoading`, `isError`, `result`, `retryMode`) whose combinations permit impossible states; replace with discriminated unions / explicit state enums + exhaustive switch checks.
   - Flag **Stringly-Typed / Primitive Obsession** signatures (e.g., `fn(string, string, string, bool, bool)`) where constants, enums, options structs, or branded IDs already exist or prevent argument transposition.
   - Question gratuitous `any` / `unknown` / type casts / optional props that paper over required invariants.

---

## 3. AI-Clone Defense & The 5 Simplification Rubrics

1. **Minimal-Change Decision Ladder & AI-Clone Defense (GitClear Anti-Rot Check):**
   - For newly added code, wrappers, or dependencies, test the 6-rung ladder top-down: *needed at all (YAGNI)? -> already in this repo? -> stdlib / native platform feature (house component wins over raw widget)? -> already-installed dependency? -> clear one-liner? -> minimum working code*.
   - AI coding assistants frequently generate near-duplicate helpers or parallel files instead of reusing an existing utility two folders away. Search the repository for behavior-equivalent helpers, composables, or standard-library primitives and name the exact symbol to reuse.
   - **Equivalence Guard:** Recommend a stdlib/helper swap **only** when behavior-equivalent for all inputs in play (preserve sort stability, locale, error semantics, null/empty serialization, and ordering).
2. **Code Quality Checks (12 Signals):**
   - Redundant state that could be derived; parameter sprawl; copy-paste with slight variation; leaky abstractions; unnecessary UI wrapper elements with zero layout/semantic role; inconsistent iteration-bound naming; **pre-release compatibility shims** or legacy internal APIs whose callers can all be migrated and deleted in this same PR; **mixed responsibilities** (one file holding two unrelated jobs serving different callers with little shared state).
3. **Structure Co-Change Check (`Should These Change Together?`):**
   - **Hidden Link:** Pieces that *must* change together (copied literals, implicit call-order conventions) with nothing in types/imports connecting them.
   - **Needless Link:** Unrelated concerns coupled so a change in A forces edits in B (e.g., a shared function taking a flag only one caller understands).
   - **Surplus:** Indirection with zero independent reason to exist (one-caller pass-through wrappers, unused extension hooks). **Split by job, never by line count**—flag helpers extracted solely to make a function look shorter without creating a coherent reusable unit.
   - **Special Cases:** One-off `if value == "X"`, sleeps, or retries pointing to a requirement the underlying model failed to represent.
4. **Efficiency, Scale Calibration & Resource Waste:**
   - **Calibrate to Expected Load:** Judge scale and performance against the repository's real operating load (internal script vs. multi-user concurrent production service) and state the assumed load; flag real bottlenecks, not premature micro-optimizations.
   - **N+1 & Unbounded In-Memory Pagination:** Loop-driven N+1 queries/RPCs; **in-memory full-scan sort/pagination** (loading all candidate rows/entities across the DB into application memory just to filter, sort, and slice `LIMIT 20`, which scales `O(total_rows)` in memory/network and risks OOM); pulling unbounded ID sets into memory only to `unnest`/filter them back in SQL; **pre-aggregation 1:N join fan-out** (joining two 1:N detail tables before `GROUP BY`, multiplying `SUM`/`COUNT` results by the Cartesian product).
   - **Hot-Path & Resource Waste:** Hot-path blocking allocations/reads; recurring no-op polling/reducer updates breaking reference equality; **TOCTOU existence pre-checks** (operate atomically and handle the error instead of check-then-act); leaked listeners/timers/streams.
5. **Comment Hygiene (Delete by Default):**
   - Comments survive **only** if they are: (a) license headers, (b) compiler/linter/tool directives, (c) public API contract docs, (d) external vendor/protocol/OS quirks still live on the path, (e) issue/ADR links explaining a constraint code cannot express, (f) structured `shortcut: <limit>, <when to upgrade>` markers documenting an intentional bounded trade-off, or (g) explicitly mandated by repo standards.
   - Words like `IMPORTANT` or `do not remove` are claims to verify, not immunity.
   - **Explicit `shortcut:` Ledger Rule:** An intentional `shortcut: <ceiling>, <when to upgrade>` marker whose stated ceiling still holds under expected load is an accepted bounded trade-off—do **not** flag it as a defect. Flag `shortcut:` markers that omit an upgrade trigger (`no-trigger` silent rot) or whose stated ceiling this diff breaches.
   - Delete comments that narrate *what* the code does, changelog history, or commented-out code. If a comment explains a surprise in our own code, **reshape/rename the code to remove the surprise, then delete the comment**. If it states an unguarded invariant, **encode it as a type or test assertion, then delete the comment**.

---

## 4. Static Smell Verification (Optional Clean-Checkout Analyzer Pass)

When a local checkout is verified clean and on the exact reviewed PR head (`git rev-parse HEAD` matches), you may run already-installed analyzers in **report-only** mode (`go vet` / `golangci-lint`, `tsc --noEmit` / `knip`, `ruff`, `cargo clippy`) across active build tags. Always verify every analyzer hit in source (filter interface-signature params, reflection/build-tag paths, and intentional config overrides) and rank survivors:
1. **Likely bug** (tautology/contradiction, ignored error/result, overwritten unread value, unreachable branch)
2. **Possibly missed use** (computed/passed value never read—forgotten logic vs. dead code)
3. **Untidy / Dead code** (verified unused exports, helpers, imports, files)
