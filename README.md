<div align="center">

# ⚓ pstack-keel

**Help AI coding agents map hidden impact before editing, challenge shaky decisions with verified evidence, and catch missed changes before shipping.**

[![Skills](https://img.shields.io/badge/Skills-19_Portable-0ea5e9?style=flat-square)](./docs/skills-guide.md)
[![Playbooks](https://img.shields.io/badge/Playbooks-3_Workflows-14b8a6?style=flat-square)](./docs/skills-guide.md#3-all-3-playbooks-agentsplaybooks)
[![Node](https://img.shields.io/badge/Node-%3E%3D20-339933?style=flat-square)](./docs/getting-started.md)
[![License: MIT](https://img.shields.io/badge/License-MIT-eab308?style=flat-square)](./LICENSE)
[![中文文档](https://img.shields.io/badge/文档-简体中文-ef4444?style=flat-square)](./README.zh-CN.md)

[Getting Started](./docs/getting-started.md) · [Skills Handbook](./docs/skills-guide.md) · [Use Cases](./docs/use-cases.md) · [Using with pstack](./docs/with-pstack.md) · [Governance Model](./docs/governance.md) · [Credits](./ACKNOWLEDGMENTS.md) · [Security](./SECURITY.md)

</div>

19 composable engineering skills, 3 workflow playbooks, a portable [`engineering.md`](./engineering.md) decision table, [`scripts/doc-refs.mjs`](./scripts/doc-refs.mjs), and an optional Go L2 guardrail reference pack (`bases/go/` with 9 AST guard templates + multi-module `bases/check-all-drift.mjs`) covering pre-change impact analysis, architecture calibration, multi-perspective code review, repository governance, and safe releases. Core skills work standalone across Agent Skills harnesses and compose cleanly with [`pstack`](https://github.com/cursor/plugins/tree/main/pstack) / [`pstack-claude`](https://github.com/michael-denyer/pstack-claude).

---

## Start With Two Standout Skills

| [`sonar` · Pre-Change Impact Analysis](./skills/sonar/SKILL.md) | [`lighthouse` · Technical Decision Calibration](./skills/lighthouse/SKILL.md) |
| --- | --- |
| **"I'm only editing one status enum—what else breaks?"** | **"Do we actually need a message queue right now?"** |
| Combines git co-change history (`cochange.mjs`) and source tracing to find downstream consumers, parallel copies, dormant data, background workers, and rolling-deploy version skew. | Strips leading assumptions, verifies primary docs and mainstream options, and weighs trade-offs across your real load, stage, runtime limits, ops budget, and existing architecture. |
| **Output:** A `file:line` impact map showing what must change together before you edit a line of code. | **Output:** A calibrated pick, explicit trade-offs, and the concrete threshold that justifies upgrading later. |

---

## Six More Capabilities — From Research to Release

| Skill | What Problem It Solves |
| --- | --- |
| **[`teardown`](./skills/teardown/SKILL.md)** | Before hand-rolling a feature, evaluates mature open-source libraries and reads real exemplar source code across orthogonal angles—delivering a license-checked adoption matrix. |
| **[`spark`](./skills/spark/SKILL.md)** | Searches idle state, upstream contracts, and timing inversions for simpler moves that dissolve downstream complexity—and stays silent when the straightforward plan already wins. |
| **[`keel`](./skills/keel/SKILL.md)** | Audits live hotspot code against 6 engineering dimensions, runs tracked-file hygiene & portability checks, and converts recurring review failures into repository-native `L1–L3` checks (plus optional [`bases/go/`](./bases/go/README.md) linters & 9 AST guard templates). |
| **[`pr-review`](./skills/pr-review/SKILL.md)** | Scales adaptively across 8 independent review perspectives (correctness, baseline design, security, architecture, simplicity, tests, UI/UX, co-changes) with falsification and contract coverage grading. |
| **[`airlock`](./skills/airlock/SKILL.md)** | Guards version release sheets (`airlock.mjs`), enforces Rolling-by-default vs. explicit Downtime declarations, tracks Expand-and-Contract debt across versions, and checks migration diffs. |
| **[`transplant`](./skills/transplant/SKILL.md)** | Extracts a structure-free behavior dossier (`KEEP`/`ADAPT`/`DROP`) from a legacy repo, then re-implements natively in a fresh context on the target repo's chassis without carrying over rot. |

Browse all 19 skills (8 auto/passive engineering judgment & workflow entries + 11 explicit manual skills) & 3 playbooks in **[Skills Handbook](./docs/skills-guide.md)** (includes `curate`, `converge`, `ship`, `script-it`, `debrief`, `folio`, and 5 passive principles).

---

## How It Fits Together

```mermaid
flowchart LR
    A["1. Pre-Change Radar<br/>sonar · lighthouse<br/>teardown · spark · discuss-first"] --> B["2. Inner Loop (pstack)<br/>poteto-mode · feature-guidance<br/>architect · tdd · arena"]
    B --> C["3. Multi-Lens Review<br/>review-gate -> pr-review R1-R8<br/>+ 3-Contract Compliance"]
    C --> D["4. Safe Delivery<br/>airlock · ship"]
    E["Repo Keel & Guardrails<br/>keel · curate · doc-refs · bases/go"] -. "L1-L3 Mechanical Checks" .-> B
    C -. "Promote recurring L5 -> L1-L3" .-> E
    style A fill:#1e3a5f,color:#fff,stroke:#38bdf8
    style B fill:#312e81,color:#fff,stroke:#818cf8
    style C fill:#7c2d12,color:#fff,stroke:#fb923c
    style D fill:#14532d,color:#fff,stroke:#4ade80
    style E fill:#0f172a,color:#e2e8f0,stroke:#2dd4bf,stroke-dasharray: 4 3
```

---

## Illustrative End-to-End Walkthrough

*Suppose you are adding a `paused` state to a subscription billing system:*

| Stage | Skill | Expected Deliverable |
| --- | --- | --- |
| Before editing | `sonar` | Maps affected workers, billing exports, webhooks, UI state badges, and rolling-deploy skew |
| Design call | `lighthouse` | Evaluates whether existing state fields suffice vs. introducing a dedicated state machine or queue |
| Prior art | `teardown` | Compares how mature billing libraries and OSS systems model pause, resume, and retry boundaries |
| Simplification | `spark` | Checks whether reusing an existing schedule timestamp removes a separate background sweep |
| Before merge | `pr-review` | Catches unsynchronized consumers, missing compatibility tests, and unverified runtime claims |
| Before deploy | `airlock` | Verifies release-sheet pre-deploy checks, Expand-and-Contract ordering, and post-deploy ops |

See **6 full walkthroughs** in **[docs/use-cases.md](./docs/use-cases.md)**.

---

## Quick Start

> [!TIP]
> **Recommended pairing:** Install [`michael-denyer/pstack-claude`](https://github.com/michael-denyer/pstack-claude) (`npx open-pstack`) for inner-loop workflows (`poteto-mode`, `architect`, `tdd`, `correct`), then install `pstack-keel`. Core skills also work standalone without `pstack`.

Requires **Node.js 20+** (zero third-party npm packages; specific helper scripts also use `git`, opt-in `--online` registry queries, or Go tools—see [Getting Started](./docs/getting-started.md)).

**Try one skill in 5 seconds (no clone needed):**

```bash
# Install a single skill globally via Vercel's Skills CLI (skills only; playbooks require the full installer below)
npx skills add -g swamp-y/pstack-keel --skill sonar
npx skills add -g swamp-y/pstack-keel --skill lighthouse
```

**Or install the full pack (all 19 skills + 3 playbooks + `engineering.md` + `doc-refs.mjs` + ownership-safe uninstall):**

```bash
git clone https://github.com/swamp-y/pstack-keel.git
cd pstack-keel

# Preview links and detect any name conflicts before touching disk
node scripts/install.mjs --target all --dry-run

# Install all 19 skills, 3 playbooks, engineering.md & doc-refs.mjs (skips foreign entries with the same name)
node scripts/install.mjs --target all
```

Run the built-in hygiene, link, unit, and installer-ownership test suite anytime:

```bash
node scripts/verify.mjs
```

---

## Documentation Map

| Guide | Purpose |
| --- | --- |
| **[Getting Started](./docs/getting-started.md)** | `pstack-claude` setup, per-harness install flags, `--copy` / `--force` / `--uninstall`, and optional companion skills |
| **[Skills Handbook](./docs/skills-guide.md)** | *"I want to X -> run Y"* routing table, trigger modes, script CLI examples, and all 3 playbooks |
| **[Use Cases](./docs/use-cases.md)** | 6 illustrative workflows with prompts, diagrams, and expected outcomes |
| **[Using with `pstack`](./docs/with-pstack.md)** | Inner-loop vs. outer-loop architecture, playbook anchor alignment, and standalone boundaries |
| **[Governance Model](./docs/governance.md)** | Project-default 6 Dimensions × 5 Defense Layers + 3-Contract Triad (`PRODUCT.md` / `DESIGN.md` / `REVIEW.md`) |

---

## License, Privacy & Credits

- **License:** MIT ([LICENSE](./LICENSE)). Independent community project—not affiliated with Cursor, Lauren Tan (`poteto`), or Michael Denyer; redistributes zero upstream `pstack` plugin code.
- **Privacy:** Zero project telemetry and no author backend. Repository dependency scans (`stack.mjs`) are **offline by default** (`--online` opts into public registry lookups). Full details in [SECURITY.md](./SECURITY.md).
- **Credits:** Transparent per-project attribution and recommended companion skills live in [ACKNOWLEDGMENTS.md](./ACKNOWLEDGMENTS.md).
