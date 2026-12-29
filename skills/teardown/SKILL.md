---
name: teardown
description: "Multi-angle prior-art research, mature library evaluation, and exemplar codebase teardown for a feature, module, or workflow: derives orthogonal viewpoints (product craft, adopt-vs-build boundaries, API ergonomics, file/type idioms, mechanism-policy seams, failure edges), verifies mature open-source libraries and real source code, and delivers a cross-section comparison plus a tiered adoption matrix. Use for /teardown, 标杆拆解, 开源调研, 有没有现成轮子, 看看高手怎么写, or prior-art teardown."
---

# Teardown

How do high-craft products and exemplar open-source codebases solve, encapsulate, and polish this module—and which parts already have mature open-source libraries we should adopt instead of hand-rolling?

Work strictly **read-only**—change zero workspace files. Ground every claim in real source files, package registries, and official library docs opened in this session; never rely on README marketing, blog summaries, or unverified memory.

1. **Derive orthogonal facets first (Morphological Box & Viewpoints).** If a local workspace exists, inspect how it currently implements or borders the target module (tech stack, existing dependencies, shared Service Chassis, friction). Before searching externally, decompose even a bare topic into **5 orthogonal facets**:
   - **Adopt vs. build (anti-reinvention boundary):** which sub-problems are solved commodity primitives (mature community libraries, headless components, standard protocols) vs. thin project-specific policy.
   - **Product & UX craft:** perceived speed, state continuity (URL/scroll/drafts/reconnect), micro-interactions, recovery UX.
   - **API ergonomics & caller DX:** call-site brevity, compile-time type inference, making misuse unrepresentable.
   - **Mechanism vs. policy & file/type idioms:** headless seams decoupling generic engine from business rules (auth, tenancy, UI), folder boundaries, metadata co-location, explicit wiring vs. codegen.
   - **Failure & lifecycle edges:** async races, cancellation, backpressure, permission revocations, version/schema drift.
2. **Check mature wheels & mine source-verified exemplars in a stranger's vocabulary.** Translate the user's words into concrete code symbols, type signatures, protocol terms, and config keys real authors write:
   - **Existing wheel scan:** Search for battle-tested, lightweight libraries or headless components that eliminate custom boilerplate (prefer `grep`, `exa`, and `context7` MCPs when available; fall back silently to built-in web/CLI search if absent). When candidate packages surface and the sibling `stack` skill is installed (`../stack/scripts/stack.mjs`), run `node <stack-dir>/scripts/stack.mjs --packages <eco>:<pkg>[,...]` to verify release freshness, maintainers, OpenSSF Scorecard, and OSV vulnerabilities—never recommend stale or unverified packages from memory.
   - **Exemplar codebase scan:** Prefer installed MCPs (`grep` across public repos, `deepwiki` for repo maps, `context7` for live docs) and fall back cleanly to `gh`/`glab` CLI or web fetch for raw files when any MCP is unavailable or unreachable (fan out parallel read-only explore subagents when dissecting 3+ repos). Pick **2–3 high-craft exemplars** (**1 mainstream reference + at least 1 non-obvious high-taste outlier**), skip tutorial toys, and read their real implementation files.
3. **Compare by facet cross-section, never per-repo book reports.** Contrast how mature libraries, exemplar repos, and local code (if present) handle each facet side-by-side. For every standout wheel or pattern, show:
   - **Observable payoff** (saved custom code, UX polish, or caller ergonomics) + **exact package health or file/code idiom** (`owner/repo` path and concise signature or snippet).
   - **Underlying design principle** (glossing canonical terms briefly on first use) + **what it trades away** (dependency/bundle tax, indirection, chassis mismatch).
4. **Deliver a context-calibrated Adoption & Pattern Matrix (license-checked).** Filter findings against the active stack, maintenance budget, and upstream license compatibility:
   - **Adopt mature library (don't hand-roll):** vetted, actively maintained libraries/components whose license fits the project and cleanly replaces custom plumbing.
   - **Adopt idiom directly (zero-dependency):** clean file layouts, type patterns, or UX touches re-implemented cleanly in existing code (crediting upstream inspiration where appropriate).
   - **Adapt the principle natively:** architectural seams worth re-implementing on the active chassis without heavy dependencies.
   - **Admire, skip for now:** clever mechanisms or heavy packages whose complexity only pays off past a named scale threshold.

## Optional helpers

Use if installed; skip silently otherwise: `stack` (`stack.mjs --packages` for live package health), `principle-decision-briefing`, `lighthouse` (to referee fit), `debrief`, `unslop`.
