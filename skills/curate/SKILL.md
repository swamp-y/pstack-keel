---
name: curate
description: "Organize or restructure Obsidian notes, public docs or team wikis for their readers. Verify links and results."
---

# Curate (Adaptive Multi-Surface Information Architecture)

Never force one rigid template across different audiences. Match structure strictly to **(Reader Identity x Reading Moment x Decay Rate)** before proposing any file layout or edit.

## 1. Classify Target Surface First (Zero Front-Loaded Interrogation)

| Surface Profile | Primary Reader & Moment | Mandatory IA Structure | Hard Anti-Patterns |
| --- | --- | --- | --- |
| **A. Public Product / OSS Docs** (e.g. Starlight/VitePress site, README) | External adopter evaluating, integrating, or deploying | **Diataxis 4 quadrants**: Quickstart (Tutorial) -> Core Concepts (Explanation) -> Task How-To Guides -> Reference & Deployment | Never leak internal contributor recipes (`add-table`/`add-service`), internal DB/package registers, or private ops runbooks onto public nav |
| **B. Team Wiki / DingTalk Docs** (e.g. company `dws doc` / wiki) | Teammate or on-call engineer acting fast or aligning decisions | **Role & action topology**: 30s Decision/Impact card -> Step-by-step SOP/Runbook (verify + rollback + owner) -> System/API contract -> Dated changelog/postmortem. Diagrams MUST use native ` ```mermaid ` (DingTalk converts to visual cards) | Never write academic essays for on-call SOPs, omit owner/rollback, or draw ASCII flowcharts |
| **C. Personal Concept Vault** (e.g. Markdown/Obsidian vault) | Operator learning, spot-reading, and governing cross-project standards | Read the vault's own `AGENTS.md` first for local folders, conventions, and sync rules. Enforce **One-Fact-One-Home**, public foundation vs project-exception separation, and `verified` vs `inferred` evidence labels (use bundled `scripts/vault-map.mjs` on local Markdown vaults, and load [references/living-prompts.md](references/living-prompts.md) when curating reusable prompt templates) | Never duplicate tables across notes, treat raw chat logs as curated concepts, or bake private vault paths into generic skills |

## 2. Universal IA Invariants (All Surfaces)

1. **Cognitive-speed separation:** Never mix a 30-second quick-reference card, a 15-minute conceptual deep dive, and a chronological activity log on the same page; split pages when reading speeds collide.
2. **Corrections before additions:** Fix proven-false or stale claims at their authoritative owning page before adding new sections.
3. **One fact, one home:** Put each canonical definition or contract in one owning page; link everywhere else instead of copy-pasting.
4. **Squeeze-point restructuring (anti-nagging):** For small routine edits to a healthy page, stay on the fast in-place path. Propose structural splits/merges only when the target is visibly overloaded (mixed reading speeds, scattered duplicate concepts, dead islands, or Conway's Law leakage) and the clarity gain outweighs link-update cost.

## 3. Preview-Before-Write & Post-Write Verification

1. **Inspect live inventory first:** Read the existing tree (`node <this skill's directory>/scripts/vault-map.mjs tree/topic/backlinks` for Markdown vaults, `dws` for DingTalk, sidebar config for doc sites) and open candidate owning pages in full.
2. **Preview with action-tagged `diff` tree:** Show exact scope using `+ [ADD]`, `[EDIT]`, `[MOVE] A -> B`, `[MERGE] A -> B`, `- [DELETE]` (plus 1-line rationale and any stale correction) and wait for approval before writing unless pre-authorized. Never touch unrelated uncommitted edits.
3. **Write & verify before finishing:** Apply edits cleanly, update inbound links/indexes in the same batch, run surface verification (`node <this skill's directory>/scripts/vault-map.mjs check` for 0 new broken links/orphans on vaults; `node <this skill's directory>/../../scripts/doc-refs.mjs` plus configured `docs-build`/link checks on repo/doc sites; read-back check on DingTalk), and follow the target repo/vault's sync rules.
