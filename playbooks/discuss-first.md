---
extends: multi-phase-plan
when: Writing a multi-phase plan where scope, behavior, or design choices are still open.
---

# Discuss first

The operator wants to settle decisions together before design and code. pstack otherwise proceeds without asking on reversible work. This playbook runs the `discuss` skill once, where scope and design are still open. Implementation details stay autonomous.

Record the confirmed decision list in the plan file. Do not create another tracked file for it without asking.

Skip the discussion when the operator says to skip it, or when the bundled playbook already skips the work, as in multi-phase-plan step 1.

## Changes

- **After** "Settle open questions by prototype before you write" run the `discuss` skill, using the prototype results as evidence. For decisions in the "Ask" bucket, this replaces step 2's "Ask the operator only about a product or preference call that no run can settle."
