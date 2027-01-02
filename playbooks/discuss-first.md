---
extends: multi-phase-plan
when: Writing a multi-phase plan where scope, behavior, or design choices remain open.
---

# Discuss first

Settle open product, architecture, or scope decisions with the operator before committing to a multi-phase plan, while keeping reversible implementation details autonomous.

## Changes

- **After** "Settle open questions by prototype before you write" read the relevant source and prototype evidence, then settle remaining "Ask" decisions in breadth-first rounds (`Q1..Qn`, at most 4 questions per round, each carrying a concrete recommendation first). **Stop point:** When open "Ask" questions remain, stop after presenting `Q1..Qn` and wait for the operator's ruling before finalizing downstream plan steps. Skip when the operator says to proceed directly. Record confirmed rulings inside the plan file without creating extra tracked files.
