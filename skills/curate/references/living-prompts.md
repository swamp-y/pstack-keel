# Living Prompt Templates (Personal Vault Guardrails)

Load this reference when creating, updating, or auditing reusable prompts in a personal knowledge vault (for example tactical situational prompts or scenario prompt playbooks).

Prompts rot when domain rules and ad-hoc patches accumulate inside them. A healthy living prompt gets **shorter and sharper** as underlying concept and methodology notes deepen, because one precise domain term replaces 200 words of vague instructions.

## 1. Three-Part Anatomy (Compile Pointers, Never Copy Rules)

Every living prompt encodes only three elements:

1. **Raw starting material:** Which primary source to read first (source files, git history, logs, metrics, ADRs)—never ask the model to judge from summaries.
2. **Terminology & framework pointers:** Invoke exact canonical terms and analytical lenses by name instead of restating textbook definitions or duplicating repo `AGENTS.md` rules.
3. **External falsification / acceptance criteria:** State what objective evidence (command exit code, counterexample, planted failure, cross-layer diff) proves the answer right.

## 2. Five Anti-Bloat Invariants

1. **Strict line budgets (replace-in-place, never append):**
   - Tactical one-liner / situational prompts: **max 12 lines**.
   - Multi-step scenario templates: **max 35 lines**.
   - Never append `extra / notes / v2` blocks to the tail. Upgrading a prompt means replacing loose sentences with sharper terms or deleting weaker clauses to stay under budget.
2. **Explicit backlink provenance:**
   - Directly beside each prompt block, record one provenance line citing source notes via wikilinks and one failure-mode line naming the concrete model bias or blind spot it prevents.
3. **Deterministic backlink-triggered evolution:**
   - Never ask an agent to blindly scan every prompt in a vault. When an underlying concept or methodology note is updated or corrected, run `vault-map.mjs backlinks "<note>"` to find every prompt citing it and propose targeted prompt refreshes in the same plan.
4. **Ablation gate (no counterexample, no line):**
   - Before adding any sentence to a prompt, name the concrete mistake the model makes if that sentence is deleted. Cut generic adjectives and ungrounded reminders.
5. **Graduation rule (incubator, not graveyard):**
   - A living prompt is an incubator for skills and mechanical guards. Once a prompt is reused `>= 3` times stably—or its fixed steps outgrow 35 lines—propose graduating it:
     - General repeatable workflow -> a global skill `<global-skills-dir>/<skill>/SKILL.md`
     - Single-repo mechanical check -> repository `L1`–`L3` lint / AST test / CI check
   - Replace the graduated prompt body with a one-line link to its canonical skill or script so only one source of truth remains.
