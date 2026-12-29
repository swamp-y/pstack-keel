---
name: principle-ratchet-and-repay
description: "Apply when touching legacy, non-standard, or anti-pattern code during feature or fix work. Prevent new rot with a shrink-only ratchet, repay small local debt only inside active hotspots you already touch, separate preparatory refactoring commits from behavior changes, and escalate wide debt instead of bloating a PR."
user-invocable: false
---

# Ratchet and Repay (Bounded Debt Reduction)

Make code quality move in one direction: stop new rot unconditionally, and pay down old debt opportunistically inside the hot paths you already touch—without turning small tasks into sprawling rewrites.

- **Zero new rot (lifecycle-scoped ratchet):** All new and modified code follows the target standard. Never copy a nearby legacy hack, shadow copy, or module-boundary violation to "match existing style." On greenfield or pre-launch repositories, default to **zero-ratchet** (fix violations to zero instead of creating baseline exemption files). Reserve shrink-only baselines strictly for live legacy repositories, remove cleaned files in the same wave, and make the baseline check fail on stale or already-zeroed entries.
- **Hotspot-only bounded cleanup:** Fix non-standard, counter-intuitive, or duplicated logic only in the files or seam directly on your current task's path. Leave cold, rarely changed legacy modules alone—refactoring untouched cold code adds regression risk with no compound payoff.
- **Separate preparatory refactoring from behavior:** When an old design blocks a clean change, clean the seam first in its own atomic commit (`refactor(...)`), then land the feature or fix (`feat(...)`/`fix(...)`) on top. Never bury unrelated cleanup inside a bugfix diff.
- **Refactor toward conceptual depth, not mechanical splitting:** Repaying debt means clarifying concepts and deepening modules—moving pure invariants into zero-I/O domain types, isolating transport/storage behind explicit adapters, and keeping shared mechanism packages free of business policy. Never "fix" an oversized file or import lint by chopping it into shallow pass-through wrappers or re-declaring pseudo-protocol structs inside business services.
- **Cap blast radius; escalate wide debt:** If cleaning a legacy pitfall crosses module boundaries, touches more than a few unrelated files, or alters shared primitives/contracts, do not silently expand the PR—keep the current change clean, name the debt explicitly, and propose a dedicated follow-up or a mechanical guard (`keel` / lint / test) to ratchet it down.
- **Optional helpers:** Pair with `principle-stratified-architecture`, `principle-service-architecture`, or `codebase-design` when installed in the current environment to verify that a refactor improves conceptual layering rather than moving complexity around.
