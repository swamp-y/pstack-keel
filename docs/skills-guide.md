# Skills & Playbooks Handbook

> [!TIP]
> **How skills activate across harnesses:** Skills in this pack use four distinct activation paths rather than one magic background mechanism:
> 1. **Direct invocation** (`/sonar`, `/lighthouse`, `/keel`, `/pr-review`, `/ship`, `/doc-maintain`, `/repo-hygiene`, `/script-it`, etc.) — 17 user-invocable skills.
> 2. **Description-based model routing** (e.g. `airlock` activates on release/deploy intent; the 4 `principle-*` skills set `user-invocable: false` to stay out of slash menus and load when a harness matches their description—note that automatic activation depends on the harness and is not guaranteed across every client).
> 3. **Explicit playbook orchestration** (`craft-feature`, `review-gate`, `discuss-first` call named skills in sequence).
> 4. **Manual CLI execution** of deterministic helper scripts under `skills/*/scripts/`.

---

## 1. Quick Decision Router ("I Want to X -> Run Y")

| What You Are Trying to Do | Use This | Expected Deliverable |
| --- | --- | --- |
| Map blast radius & sibling code **before** editing | `/sonar` | Premise check + vertical consumers, horizontal siblings, rolling-deploy skew, substrate ceilings |
| Check if an architecture choice fits your real constraints | `/lighthouse` | Verified mainstream options calibrated against 5 operating constraints + upgrade threshold |
| Research mature libraries & exemplar OSS source before building | `/teardown` | Mature library verification (`stack.mjs`) + cross-section teardown + license-checked adoption matrix |
| Find a sharper UX touch or upstream simplification pivot | `/spark` | 1–2 recombinant or upstream moves + fastest falsification check (or stays quiet when direct plan wins) |
| Settle open product/design trade-offs before coding | `/discuss` | Breadth-first `Q1..Qn` (`<= 4` per round) grounded in live source, each with a recommendation |
| Build a high-bar core module or complex UI end-to-end | `craft-feature` | 5-stage workflow: 3-contract read -> reuse manifest -> live `L3` proof -> `review-gate` -> `ship` |
| Audit a repository & install `L1–L3` mechanical checks | `/keel` | `<= 3`-screen plain-language remediation report (`file:line`) + copyable lint/AST/runtime tests |
| Review a PR/MR or local diff deeply (read-only) | `/pr-review` | Self-contained 8-perspective (`R1–R8`) review with falsification + 3-contract 4-state coverage |
| Prepare, execute, or verify a test/prod release or hotfix | `airlock` (mention release/deploy) | Rolling-by-default Expand-and-Contract gate (`airlock.mjs`) + post-deploy checklist |
| Turn local edits into clean commits, PR/MR & CI watch | `/ship` | Atomic commits, repo-rule target branch check, explicit push gate, plain-language PR/MR, CI watch |
| Port a legacy feature cleanly into a new codebase | `/transplant` | Fresh-context Clean-Room port (`KEEP`/`ADAPT`/`DROP` dossier -> native chassis rebuild) |
| Re-converge a long, branching conversation | `/converge` | Live-verified accounting of earlier tasks (Done / Dropped / Open) + self-contained decision list |
| Turn a complex explanation into an offline HTML page | `/folio` | Self-contained offline HTML report with SVG visuals, editorial layout & static `verify.mjs` check |
| Audit dependencies & runtimes for staleness or CVEs | `/stack` | Offline inventory by default; opt-in `--online` registry check + fully offline HTML radar (`radar.mjs`) |
| Keep repo docs synced & free of dead links or bloat | `/doc-maintain` | Runs `doc-refs.mjs` first, short-circuits if clean, executes `Delete -> Update -> Add` |
| Clean junk, secrets & machine-specific paths out of git | `/repo-hygiene` | Read-only git sweep first, short-circuits if clean, outputs `file:line` cleanup + `L2` guards |
| Learn a concept or postmortem systematically | `/debrief` | First-principles downward mechanism + upward system context + lateral neighbors |
| Turn a repeated manual checklist into a deterministic script | `/script-it` | Idempotent, `--dry-run`-safe CLI script with test replacing manual prose steps |

---

## 2. All 21 Skills & Bundled Helper Scripts

### A. Pre-Change Radar, Design & Research (8 User-Invocable Skills)

| Skill | Bundled Scripts & Prerequisites | Notes |
| --- | --- | --- |
| **`sonar`** | `skills/sonar/scripts/cochange.mjs` (requires `git`) | Read-only. Mines git co-change pairs (`-z` safe for spaces/CJK) + 4 orthogonal impact lenses |
| **`lighthouse`** | — | Read-only. Challenges leading premises; short-circuits in `<= 15` lines if your design is already sound |
| **`teardown`** | Calls `skills/stack/scripts/stack.mjs --packages` when installed | Read-only. Evaluates mature libraries + 2–3 exemplar OSS codebases across 5 orthogonal angles |
| **`spark`** | — | Read-only. Searches idle state, upstream dissolution & timing inversions; stays quiet if nothing beats the plain plan |
| **`stack`** | `skills/stack/scripts/stack.mjs`, `radar.mjs` (Node 20+; `--online` for registry queries) | **Offline by default** (`--online` opts into public registries; `--exclude` skips private scopes/modules) |
| **`discuss`** | — | Read-only. Reads source first, then settles open product/design decisions round by round (`Q1..Qn`) |
| **`converge`** | — | Read-only. Checks live git/PR/task state and accounts for every earlier item with zero silent drops |
| **`transplant`** | `skills/transplant/templates/` | Orchestrator. Uses fresh-context workflow discipline so Room 2 re-implements natively from behavior dossier only |

### B. Governance, Review & Delivery (7 User-Invocable Skills)

| Skill | Invocation | Bundled Scripts & Prerequisites | Notes |
| --- | --- | --- | --- |
| **`keel`** | User-invocable (`/keel`) | Optional `bases/go/check-go-base-drift.mjs` | Runs existing checks first, audits live hotspots against `D1–D6`, proposes `L1–L3` guards |
| **`pr-review`** | User-invocable (`/pr-review`) | `skills/pr-review/references/01..08` (8 rubrics) | Strictly read-only. Adaptive Tier 1/2/3 review with falsification & `L5 -> L1` guard promotion |
| **`repo-hygiene`** | User-invocable (`/repo-hygiene`) | Uses standard `git` commands | Runs read-only git sweep first, short-circuits if clean, triages secrets/junk/lock-in |
| **`doc-maintain`** | User-invocable (`/doc-maintain`) | `skills/doc-maintain/scripts/doc-refs.mjs` (requires `git`) | Runs `doc-refs.mjs` first, short-circuits if clean, executes `Delete -> Update -> Add` |
| **`airlock`** | Intent-routed (deploy/release/hotfix) | `skills/airlock/scripts/airlock.mjs` (requires `git` for `--diff-base`) | Fails closed on missing/empty sheets, unchecked pre-deploy items, or failed git diff |
| **`ship`** | User-invocable (`/ship`) | Uses `git`, `gh` or `glab` | Resolves target branch from operator -> repo docs -> default branch; never forces team-specific branch policies |
| **`script-it`** | User-invocable (`/script-it`) | — | Converts repeated manual steps into an idempotent, `--dry-run`-safe tested script |

### C. Communication & Teaching (2 User-Invocable Skills)

| Skill | Bundled Scripts | Notes |
| --- | --- | --- |
| **`debrief`** | — | Systematic beginner-friendly deep dive grounded in verified primary standards |
| **`folio`** | `skills/folio/scripts/verify.mjs` | Generates one offline self-contained HTML explainer (`verify.mjs` performs static checks; inspect visually in a browser for layout/a11y) |

### D. Passive Principles (`user-invocable: false`, 4 Skills)

Loaded by harnesses based on task context rather than slash invocation:

| Principle | Scope | Core Guidance |
| --- | --- | --- |
| **`principle-decision-briefing`** | Diagnoses, reviews, multi-option recs | BLUF verdict, Management by Exception, adjacent caveats, self-contained decisions (yields to fixed-format outputs) |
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

# 3. Inventory dependencies offline (default), or opt into public registry checks (--online)
node skills/stack/scripts/stack.mjs /path/to/repo --json
node skills/stack/scripts/stack.mjs /path/to/repo --online --exclude @mycorp/,git.corp.internal/ --out inventory.json
node skills/stack/scripts/radar.mjs inventory.json --out radar.html

# 4. Scan docs for stale or broken path references (doc-maintain)
node skills/doc-maintain/scripts/doc-refs.mjs --all
```

---

## 3. All 4 Playbooks (`~/.agents/playbooks/`)

| Playbook | Type | Role |
| --- | --- | --- |
| **[`craft-feature.md`](../playbooks/craft-feature.md)** | Standalone | High-rigor 5-stage workflow for core modules, cross-end flows, or complex UI (keeps small changes on bundled `Feature`) |
| **[`review-gate.md`](../playbooks/review-gate.md)** | Extends `opening-a-pr` | Splits strictly into **read-only standalone review** vs. **authorized pre-commit gate** (`ce-simplify-code` optional -> `pr-review` `R1–R8` + 3-contract compliance + `impeccable` optional) |
| **[`discuss-first.md`](../playbooks/discuss-first.md)** | Extends `multi-phase-plan` | Adds a structured `/discuss` decision gate before locking in a multi-phase plan |
| **[`migrate.md`](../playbooks/migrate.md)** | `pstack`-oriented | Inventories existing harness rules/plugins and flags conflicts with `pstack` (runs environment inventory only if `pstack` is not installed) |

---

**Next:** [Illustrative Use Cases ->](./use-cases.md) · [Governance Model ->](./governance.md)
