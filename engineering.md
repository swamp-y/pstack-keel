# Engineering decisions

After tracing the affected behavior, read only matching guidance. Use the repository's entry points and installed SKILL.md files. If discovery fails, open the matching file under installed skills or the repo's `.agents/skills` directly. Report material gaps. Respect the task's write scope throughout.

- For ambiguous requests, resolve intent from the original problem and existing behavior. Ask only about unresolved choices that change the outcome.
- New capability or product boundary: read PRODUCT.md where present and use project-goals for priorities, design-principles for trade-offs, empirical-research for uncertain choices. Test the riskiest claim first. Escalate changes to approved product direction.
- Substantial documentation: use curate for the actual reader and publishing surface. Never publish or change external content without authorization.
- UI and navigation: read DESIGN.md and principle-mental-model-first. Trace entry to completion. For changing content, reuse the existing transition and loading primitives. Check focus, preserved state, slow refresh, reduced motion and tenant changes in the running surface.
- New module, split or ownership change: read principle-stratified-architecture and module-boundaries. For new domain semantics use domain-modeling, for public interfaces use codebase-design. Compare one caller and a failure case. Follow repo conventions, never generate glossaries or ADRs just because a reference suggests them.
- Service contracts or retries: apply principle-service-architecture. For PostgreSQL changes read supabase-postgres-best-practices and relevant references against actual plans, locks, indexes and tenant isolation. For Eino changes, inspect the pinned go.mod package in $GOMODCACHE or go doc directly, test with -race, and prove checkpoint resume cannot repeat a committed external effect.
- On Go project setup, migration or a recurring Go guard failure, when a Go Base rule pack is available, run `node <path-to-bases>/check-all-drift.mjs --repo <root> --json` on the authorized repository. Inspect candidate checks before adopting a guard. Drift alone never authorizes installation or exceptions.
- Debt or baseline decisions: use principle-ratchet-and-repay. Confirm lifecycle before allowing any legacy exception. For complex recommendations use principle-decision-briefing.
- Before review, simplify only the changed code when it removes a demonstrated duplication or accidental abstraction. Preserve useful regression tests and re-run the relevant checks.
- Before delivery, re-evaluate scope from the changed behavior, including siblings and consumers. Run the smallest counterexample and a successful path. Report what actually ran, any missing evidence and the effect on users. Keep mechanical edits and scratch evaluations lightweight.

## Recovery

On correction, reproduce the failure, look for an existing safeguard and distinguish missing knowledge, missed discovery, a bypass and a weak test. Fix the earliest effective owner in scope and replay a nearby case without the original wording. Never treat a rules edit alone as proof.

At handoff, check whether a correction, repeated workaround or failed verification occurred. If none, stay silent. Otherwise use the relevant pstack correct or reflect method within scope. Keep product specifics local. For a transferable failure, check an independent repo read-only if authorized. Promote a mechanical check only when domain-neutral, independent of repo names, low-noise with a failing fixture, and reproduced in two repos or a critical crash, leak or authorization fault. Never publish or change shared policy implicitly. For an out-of-scope fix, name the owning artifact, evidence and smallest replay. Keep personal retrospective and cleanup tools opt-in.
