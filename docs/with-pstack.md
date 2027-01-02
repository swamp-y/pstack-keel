# Using `pstack-keel` With (or Without) `pstack`

`pstack-keel` is built as a **companion extension layer** for [pstack](https://github.com/cursor/plugins/tree/main/pstack) and [pstack-claude](https://github.com/michael-denyer/pstack-claude). Because it redistributes **zero upstream `pstack` plugin files**, upstream updates do not cause file-level merge conflicts—though playbook extension anchors should still be verified with `check-playbooks.mjs` whenever upstream playbooks change.

---

## Inner Loop (`pstack`) vs. Outer Loop (`pstack-keel`)

```mermaid
flowchart TB
    subgraph Outer["pstack-keel — Pre-Change, Governance, Review & Release"]
        direction LR
        P1["Pre-Change Radar<br/>sonar · lighthouse · teardown · spark · discuss-first"]
        P2["Repo Governance<br/>keel · curate · doc-refs · bases/go"]
        P3["Multi-Lens Review & Release<br/>pr-review R1-R8 · review-gate · airlock · ship"]
    end
    subgraph Inner["pstack / pstack-claude — Inner-Loop Coding Discipline"]
        direction LR
        I1["poteto-mode · architect · arena · tdd · interrogate · correct · reflect · unslop"]
    end
    P1 --> Inner
    Inner --> P3
    P2 -. "L1-L3 Guardrails + 3 Contracts" .-> Inner
    P3 -. "Promote recurring L5 -> L1-L3" .-> P2
    style Outer fill:#0f172a,color:#e2e8f0,stroke:#38bdf8,stroke-width:2px
    style Inner fill:#1e1b4b,color:#e0e7ff,stroke:#818cf8,stroke-width:2px
```

| Responsibility | Handled By `pstack` / `pstack-claude` | Handled By `pstack-keel` |
| --- | --- | --- |
| Core coding loop & prototyping | `poteto-mode`, `feature` (routine features), `architect`, `arena`, `tdd`, `deslop`, `unslop` | Standalone `craft-feature` playbook for core modules, cross-app flows, and complex interaction redesigns |
| Pre-change impact & decision calibration | `blast-radius` (post-edit check) | `sonar`, `lighthouse`, `teardown`, `spark`, `discuss-first` (pre-edit) |
| Repository architecture health & docs | `correct`, `no-prose` | `keel`, `curate`, `scripts/doc-refs.mjs`, `bases/check-all-drift.mjs` + `bases/go/` |
| Pre-commit & PR/MR review | `interrogate`, `thermos`, `opening-a-pr` | `review-gate` (extends `opening-a-pr`) + self-contained `pr-review` (`R1–R8`) |
| Safe releases & delivery | `babysit`, `make-pr-easy-to-review` | `airlock` (Expand-and-Contract) + `ship` |
| Runtime harness & `pstack` execution health | `setup-pstack` (model override setup) | `harness-checkup` (config vs session loading) + `pstack-checkup` (5-link execution discipline & bilingual HTML reports) |

### Disambiguating Neighboring Skills (When Both Are Installed)

| Pair | When to Use `pstack-keel` | When to Use Native `pstack` |
| --- | --- | --- |
| `converge` vs. `ketchup` | Restoring original goals, latest constraints, and real blockers after a detour (read-only; concise by default, full inventory on request) | Catching up on what changed since your last message |
| `debrief` vs. `teach` | Extracting transferable, standard-grounded systems knowledge from a problem | Explaining how/why the current code or change works |
| `discuss-first` vs. `interrogate` | Settling open product/design choices collaboratively before locking a multi-phase plan | Adversarially stress-testing an already-proposed design or diff |
| `script-it` vs. `automate-me` | Turning repeated manual CLI/ops steps into a deterministic tested script | Capturing personal working preferences into a `-mode` skill |
| `folio` vs. prose replies | Producing a standalone offline visual HTML report/explainer | Everyday text/table/Mermaid chat answers |
| `principle-stratified-architecture` vs. `principle-service-architecture` | Concept layering, rich domain vs. thin CRUD, mechanism-vs-policy purity | Backend Service Chassis, DB table ownership, tx/async failure semantics (may co-activate on backend boundaries) |
| `principle-ratchet-and-repay` vs. `principle-fix-root-causes` | Bounding legacy debt cleanup & shrink-only ratchets on touched hotspots | Tracing a bug symptom back to its root cause |

---

## Mode 1: Paired with `pstack-claude` (Recommended)

1. Install [`michael-denyer/pstack-claude`](https://github.com/michael-denyer/pstack-claude) (`npx open-pstack` or per-harness install—see [Getting Started](./getting-started.md)).
2. Install `pstack-keel`:
   ```bash
   node scripts/install.mjs --target all
   ```
3. **How the two layers compose:**
   - **Skills:** `pstack-keel` skills list `Optional helpers` pointing to `pstack` skills (`unslop`, `technical-writing`, `correct`, `reflect`, `architect`, `arena`, `tdd`) when present.
   - **Playbooks:** `pstack`'s `poteto-mode` discovers user playbooks in `~/.agents/playbooks/`:
     - `craft-feature.md` is a standalone high-bar feature playbook (`extends:` empty), keeping routine features on `pstack`'s bundled `feature`.
     - `review-gate.md` extends bundled `opening-a-pr`.
     - `discuss-first.md` extends bundled `multi-phase-plan`.
4. After upgrading `pstack-claude`, verify playbook anchors still match upstream wording:
   ```bash
   node <path-to-pstack>/skills/poteto-mode/scripts/check-playbooks.mjs
   ```

---

## Mode 2: Standalone (Without `pstack`)

Core skills work independently across Agent Skills-compatible harnesses, subject to each capability's normal environment prerequisites:

- **`pr-review`** carries all 8 domain rubrics (`skills/pr-review/references/01..08`) inline.
- **`review-gate.md`** and **`craft-feature.md`** work with built-in fallbacks when `impeccable`, `architect`, or helper subagents are not installed.
- **Helper script prerequisites:** `skills/sonar/scripts/cochange.mjs`, `scripts/doc-refs.mjs`, and `skills/airlock/scripts/airlock.mjs --diff-base` require `git`; `skills/teardown/scripts/stack.mjs --online` requires network access to public registries; `bases/go/` requires Go and `golangci-lint`; `skills/folio/scripts/verify.mjs` requires only Node.js 20+.

---

**Next:** [Getting Started](./getting-started.md) · [Skills Handbook](./skills-guide.md) · [Use Cases](./use-cases.md)
