# Skills & Playbooks Handbook

> [!TIP]
> **How skills activate across harnesses:** The 21 portable skills in this pack use three distinct activation paths rather than one magic background mechanism:
> 1. **Intent-discovered & user-invocable skills (16 skills):** `sonar`, `lighthouse`, `teardown`, `spark`, `keel`, `pr-review`, `airlock`, `curate`, `ship`, `transplant`, `converge`, `script-it`, `debrief`, `folio`, `harness-checkup`, `pstack-checkup` — discoverable automatically by model intent and directly invocable by name or slash command (side-effectful skills like `ship`, `airlock`, and `script-it` still enforce explicit authorization boundaries).
> 2. **Passive engineering principles (`user-invocable: false`, 5 skills):** `principle-*` — kept out of slash menus and loaded by harnesses from context or directly by `craft-feature` (automatic activation depends on the harness).
> 3. **Playbook orchestration (`craft-feature`, `review-gate`, `discuss-first`) & deterministic CLI scripts:** standalone high-bar feature delivery (`craft-feature`), `pstack` playbook extensions (`review-gate`, `discuss-first`), and runnable helper scripts under `scripts/` and `skills/*/scripts/`.

---

## 1. Quick Decision Router ("I Want to X -> Run Y")

| What You Are Trying to Do | Use This | Expected Deliverable |
| --- | --- | --- |
| Map blast radius & sibling code **before** editing | `/sonar` | Premise check + vertical consumers, horizontal siblings, rolling-deploy skew, substrate ceilings |
| Check if an architecture choice fits your real constraints | `/lighthouse` | Verified mainstream options calibrated against 5 operating constraints + upgrade threshold |
| Research mature libraries & exemplar OSS source (or audit deps) | `/teardown` | Mature library verification (`skills/teardown/scripts/stack.mjs` + `radar.mjs`) + cross-section teardown + license-checked adoption matrix |
| Find a sharper UX touch or upstream simplification pivot | `/spark` | 1–2 recombinant or upstream moves + fastest falsification check (or stays quiet when direct plan wins) |
| Settle open product/design trade-offs before a multi-phase plan | `discuss-first` | Breadth-first `Q1..Qn` (`<= 4` per round) grounded in live source, each with a recommendation |
| Design & ship a core feature, cross-app flow, or complex UI end-to-end | `craft-feature` | Opens `principle-mental-model-first`, `sonar`, `lighthouse`, `spark` + repo contracts up front, locks reuse & acceptance, proves runtime behavior, and runs `review-gate` |
| Audit a repository, tracked-file hygiene & install `L1–L3` checks | `/keel` | `<= 3`-screen plain-language remediation report (`file:line`), tracked-file hygiene/secret sweep, and copyable lint/AST/runtime tests |
| Review a PR/MR or local diff deeply (read-only) | `/pr-review` | Self-contained 8-perspective (`R1–R8`) review with falsification + 3-contract 4-state coverage |
| Prepare, execute, or verify a test/prod release or hotfix | `airlock` (mention release/deploy) | Rolling-by-default Expand-and-Contract gate (`airlock.mjs`) + post-deploy checklist |
| Turn local edits into clean commits, PR/MR & CI watch | `/ship` | Atomic commits, repo-rule target branch check, explicit push gate, plain-language PR/MR, CI watch |
| Port a legacy feature cleanly into a new codebase | `/transplant` | Fresh-context Clean-Room port (`KEEP`/`ADAPT`/`DROP` dossier -> native chassis rebuild) |
| Re-converge a long, branching conversation | `/converge` | Live-verified recap of goals, latest constraints, and open blockers (read-only; scales to complexity) |
| Turn a complex explanation into an offline HTML page | `/folio` | Self-contained offline HTML report with SVG visuals, editorial layout & static `verify.mjs` check |
| Organize or maintain docs, wikis, or notes & check broken links | `curate` + `scripts/doc-refs.mjs` | Reader-first doc/wiki curation plus deterministic broken-link & stale-reference scanning (`doc-refs.mjs`) |
| Learn a concept or postmortem systematically | `/debrief` | First-principles downward mechanism + upward system context + lateral neighbors |
| Turn a repeated manual checklist into a deterministic script | `/script-it` | Idempotent, `--dry-run`-safe CLI script with test replacing manual prose steps |
| Audit whether harnesses really loaded your skills, rules, hooks & MCP | `/harness-checkup` | Correlates recent real sessions against local config & opens a bilingual (`EN / ZH`) offline HTML report |
| Audit whether `pstack` routing, playbooks & `worker.md` actually ran | `/pstack-checkup` | Traces 5 runtime links across recent sessions & opens a bilingual (`EN / ZH`) offline HTML report |

---

## 2. All 21 Skills & Bundled Helper Scripts

### A. Intent-Discovered Engineering & Workflow Skills (16 Skills)

All 16 skills can be discovered automatically from natural-language intent or invoked directly by slash/name:

| Skill | Bundled Scripts & Prerequisites | Notes |
| --- | --- | --- |
| **`sonar`** | `skills/sonar/scripts/cochange.mjs` (requires `git`) | Read-only. Mines git co-change pairs (`-z` safe for spaces/CJK) + 4 orthogonal impact lenses |
| **`lighthouse`** | — | Read-only. Challenges leading premises; short-circuits in `<= 15` lines if your design is already sound |
| **`teardown`** | `skills/teardown/scripts/stack.mjs`, `radar.mjs`, `ecosystems.mjs`, `domains.mjs` (Node 20+; `--online` for registry queries) | Read-only. Evaluates mature libraries (offline inventory by default; `--online` for registries) + 2–3 exemplar OSS codebases across orthogonal angles |
| **`spark`** | — | Read-only. Searches idle state, upstream dissolution & timing inversions; stays quiet if nothing beats the plain plan |
| **`keel`** | Optional `bases/check-all-drift.mjs` & `bases/go/check-go-base-drift.mjs` | Runs existing checks first, audits live hotspots against `D1–D6` + tracked-file hygiene & portability, proposes `L1–L3` guards |
| **`pr-review`** | `skills/pr-review/references/01..08` (8 rubrics) | Strictly read-only. Adaptive Tier 1/2/3 review with falsification & `L5 -> L1` guard promotion |
| **`airlock`** | `skills/airlock/scripts/airlock.mjs` (requires `git` for `--diff-base`) | Fails closed on missing/empty sheets, unchecked pre-deploy items, or failed git diff |
| **`curate`** | `skills/curate/scripts/vault-map.mjs` + `scripts/doc-refs.mjs` | Reader-first doc/wiki/note curation; verifies links and stale references deterministically |
| **`ship`** | Uses `git`, `gh` or `glab` | Resolves target branch from operator -> repo docs -> default branch; respects commit & push authorization |
| **`transplant`** | `skills/transplant/templates/` | Orchestrator. Uses fresh-context workflow discipline so Room 2 re-implements natively from behavior dossier only |
| **`converge`** | — | Read-only. Restores the user's train of thought after detours, verifies completion claims against evidence, and separates requests from side questions |
| **`script-it`** | — | Converts repeated manual steps into an idempotent, `--dry-run`-safe tested script (only creates scripts when automation is in scope) |
| **`debrief`** | — | Systematic beginner-friendly deep dive grounded in verified primary standards |
| **`folio`** | `skills/folio/scripts/verify.mjs` | Generates one offline self-contained HTML explainer (`verify.mjs` performs static checks; inspect visually in a browser for layout/a11y) |
| **`harness-checkup`** | `skills/harness-checkup/scripts/scan.mjs`, `render-report.mjs` | Read-only. Audits active harness config vs recent sessions (actual read tool calls, evictions, duplicate rules, dead hooks) & auto-opens a bilingual (`EN / ZH`, default English) HTML report |
| **`pstack-checkup`** | `skills/pstack-checkup/scripts/scan.mjs`, `render-report.mjs` | Read-only. Audits `pstack` hook survival across compactions, `poteto-mode` & repo-skill reads, playbook stop boundaries, `worker.md` subagent handoffs, and proxy-vs-live verification |

### B. Passive Principles (`user-invocable: false`, 5 Skills)

Loaded by harnesses based on task context (or linked by `craft-feature`) rather than slash invocation:

| Principle | Scope | Core Guidance |
| --- | --- | --- |
| **`principle-decision-briefing`** | Diagnoses, reviews, multi-option recs | BLUF verdict, Management by Exception, adjacent caveats, self-contained decisions (yields to fixed-format outputs) |
| **`principle-mental-model-first`** | Product features, pages, flows, CLIs, APIs, docs | Derives shape from the user's job rather than internal structure, honors familiar defaults, closes every state loop, pushes back when framing leaks internals |
| **`principle-stratified-architecture`** | Module/layer design & shared wiring | Conceptual layering, anti-anemic domain models, mechanism-vs-policy separation, anti-Goodhart checks |
| **`principle-service-architecture`** | Multi-module backend services & persistence | Single-owner Service Chassis, strict data ownership, Expand-and-Contract, fail-fast errors (skip on simple scripts/libraries) |
| **`principle-ratchet-and-repay`** | Touching legacy code during feature/fix work | Shrink-only ratchets, bounded local cleanup within authorized task scope, split preparatory refactors |

### Runnable Helper Script Examples

```bash
# 1. Mine git co-change history for a target file (sonar)
node skills/sonar/scripts/cochange.mjs path/to/file.go

# 2. Run release pre-deploy & contract gate (airlock)
node skills/airlock/scripts/airlock.mjs \
  --root /path/to/repo \
  --version v2.5.0 \
  --env prod \
  --phase pre \
  --diff-base v2.4.0 \
  --brief

# 3. Inventory dependencies offline (default), or opt into public registry checks (--online) (teardown)
node skills/teardown/scripts/stack.mjs /path/to/repo --json
node skills/teardown/scripts/stack.mjs /path/to/repo --online --exclude @mycorp/,git.corp.internal/ --out inventory.json
node skills/teardown/scripts/radar.mjs inventory.json --out radar.html

# 4. Scan docs for stale or broken path references
node scripts/doc-refs.mjs --all

# 5. Check Go guardrail drift across one or multiple Go modules
node bases/check-all-drift.mjs --repo /path/to/repo --json
```

---

## 3. All 3 Playbooks (`~/.agents/playbooks/`)

| Playbook | Type | Role |
| --- | --- | --- |
| **[`craft-feature.md`](../playbooks/craft-feature.md)** | Standalone (`extends:` empty) | Full end-to-end design and acceptance workflow for core features, cross-app flows, and complex interaction redesigns (routine features stay on `pstack`'s native `feature`). Opens `principle-mental-model-first`, `sonar`, `lighthouse`, and `spark` up front, aligns reuse & acceptance before coding, verifies live behavior, and runs `review-gate` before delivery |
| **[`review-gate.md`](../playbooks/review-gate.md)** | Extends `opening-a-pr` | Splits strictly into **read-only standalone review** vs. **authorized pre-commit / local acceptance gate** (`pr-review` `R1–R8` + pre-implementation reuse/acceptance criteria + routed repo contracts + `impeccable` optional + live-repro-only blocking, max 2 rounds) |
| **[`discuss-first.md`](../playbooks/discuss-first.md)** | Extends `multi-phase-plan` | Settles open product/architecture/scope decisions in breadth-first rounds (`Q1..Qn`, `<= 4` per round, each with a recommendation, with an explicit `Stop point` while open questions remain) before locking in a multi-phase plan |

---

**Next:** [Illustrative Use Cases ->](./use-cases.md) · [Governance Model ->](./governance.md)
