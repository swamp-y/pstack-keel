# Governance Model: 6 Dimensions × 5 Defense Layers + 3-Contract Triad

> [!IMPORTANT]
> **Project Default Architecture:** The 6 dimensions, 5 defense layers, line-count caps (`AGENTS.md <= 100L`, `REVIEW.md <= 60L / <= 20` items), and 3-contract triad below are **this project's chosen governance defaults**—inspired by Ousterhout, Google Engineering Practices, Fowler, and OWASP, and designed to be adapted or overridden by any repository's own standards.

**Core Principle:** Fix the environment so mistakes become structurally harder before adding prose reminders. Prose is Layer 4–5 (the fallback), not the first line of defense.

---

## 1. Five Defense Layers (`L1` -> `L5`, Highest Leverage First)

```mermaid
flowchart TD
    L1["L1 · Structural Defaults<br/>Architecture, opaque types, shared Service Chassis & UI shells"]
    L2["L2 · Mechanical Static Gates<br/>Compilers, linters, AST/contract tests (low false-positive, planted-violation tested)"]
    L3["L3 · Live Runtime Proof<br/>Real browser, API & producer-to-consumer behavioral verification"]
    L4["L4 · Lean Repo Map + Peer Contracts<br/>AGENTS.md <= 100L + PRODUCT.md / DESIGN.md / REVIEW.md"]
    L5["L5 · Evidence-Backed Review<br/>pr-review R1-R8 + 4-state contract compliance"]
    L1 --> L2 --> L3 --> L4 --> L5
    L5 -. "Promote recurring findings back up" .-> L1
    style L1 fill:#14532d,color:#fff,stroke:#4ade80
    style L2 fill:#065f46,color:#fff,stroke:#34d399
    style L3 fill:#1e3a5f,color:#fff,stroke:#38bdf8
    style L4 fill:#312e81,color:#fff,stroke:#818cf8
    style L5 fill:#7c2d12,color:#fff,stroke:#fb923c
```

| Layer | Mechanism | Role |
| --- | --- | --- |
| **L1** | Architecture defaults, opaque types, shared chassis & UI shells | Make the right path the easiest default path |
| **L2** | Compilers, linters, AST/static contract tests (`bases/go/archtest/`) | Deterministic, repeatable static checks proven against planted violations |
| **L3** | Real runtime & behavioral verification | Prove user-visible flows, UI transitions, and end-to-end producer-to-consumer paths |
| **L4** | Lean repo map (`AGENTS.md <= 100L`) + workflow-bound contracts | Route fresh sessions to applicable non-mechanical constraints |
| **L5** | Independent evidence-backed review (`pr-review` / `review-gate`) | Enforce semantic, visual, and phase-policy constraints machines cannot reliably lint—and promote recurring classes back to `L1–L3` |

---

## 2. Six Governance Dimensions (`D1`–`D6`, Default `keel` Checklist)

| ID | Dimension | What `keel` Checks in Live Hotspots |
| --- | --- | --- |
| **`D1`** | **Boundaries & Layering** | Acyclic modules, single-owner DB tables, pure domain logic vs. thin CRUD, business-free shared packages |
| **`D2`** | **Service Chassis** | Single owner per cross-cutting concern (auth, errors, tx, config, async, outbound HTTP, observability, UI primitives) |
| **`D3`** | **Cross-Layer Contracts** | Single source of truth for enums/units/timezones, zero silent enum fallback, Expand-and-Contract evolution |
| **`D4`** | **Guardrail & Verification Health** | Identical local & CI gates, planted-violation proof, shrink-only legacy ratchets (or pre-launch zero-ratchet) |
| **`D5`** | **Security & Supply Chain** | Parse-don't-validate at trust boundaries, zero committed secrets, pinned lockfiles, dependency freshness (`teardown/scripts/stack.mjs`) |
| **`D6`** | **Ops & Lean Engineering Docs** | Graceful shutdown, fast rollback, and concise, maintained repository documentation (`curate` + `scripts/doc-refs.mjs`) |

---

## 3. Closing the Loop on Irreducible Soft Rules (The 3-Contract Triad)

Not every constraint can be linted (e.g., *"use our motion transition language on drawer states"* or *"no legacy ratchets during pre-launch"*). Dumping every rule into `AGENTS.md` bloats context until agents overlook it.

As our default pattern, keep `AGENTS.md` a **lean routing map (`<= 100` lines)** and place irreducible soft rules in three peer, non-duplicating contracts wired into both pre-work and review:

```mermaid
flowchart LR
    MAP["AGENTS.md <= 100L<br/>Lean Routing Map"] --> P["PRODUCT.md <= 80L<br/>Product invariants"]
    MAP --> D["DESIGN.md <= 120L<br/>Visual & motion system"]
    MAP --> R["REVIEW.md <= 60L / <= 20 items<br/>Irreducible engineering policies"]
    P --> G1["pr-review R1 / R8"]
    D --> G2["pr-review R7 + live UI check"]
    R --> G3["pr-review R4 / R6"]
    G1 & G2 & G3 --> V["4-State Verdict:<br/>Pass | Violated | Unverified | N/A"]
    style MAP fill:#1e293b,color:#fff,stroke:#94a3b8
    style P fill:#1e3a5f,color:#fff,stroke:#38bdf8
    style D fill:#4c1d95,color:#fff,stroke:#a78bfa
    style R fill:#7c2d12,color:#fff,stroke:#fb923c
    style V fill:#14532d,color:#fff,stroke:#4ade80
```

- **`PRODUCT.md` (`<= 80` lines):** User-observable product invariants and business promises (verified by `pr-review` `R1`/`R8`).
- **`DESIGN.md` (`<= 120` lines):** Visual language, motion/interaction semantics, and design-system boundaries (verified by `pr-review` `R7` + live UI checks).
- **`REVIEW.md` (`<= 60` lines / `<= 20` active items, or reuse an existing generated review checklist):** Irreducible engineering judgments and phase-scoped policies in a 7-column `ID | Scope | Trigger | Contract | Evidence | Why review | Exit` table (verified by `pr-review` `R4`/`R6`).

At review time, an independent reviewer re-selects applicable clauses directly from the full diff (never trusting only the author's checklist) and grades each clause **`Pass | Violated | Unverified | N/A`**. Missing required runtime evidence stays **`Unverified`**—acceptance incomplete, never passed.

---

**Back to:** [Getting Started](./getting-started.md) · [Skills Handbook](./skills-guide.md) · [Use Cases](./use-cases.md)
