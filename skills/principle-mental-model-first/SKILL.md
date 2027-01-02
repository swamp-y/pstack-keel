---
name: principle-mental-model-first
user-invocable: false
description: "Deciding what a feature, page, flow, CLI, API or doc should be, or why it feels unintuitive: start from the user's job, not internal structure."
---

# Mental Model First

People arrive with a job to finish and an idea of how it should work. They judge the result by how well it fits both, and never see the structure behind it.

- **Start from the job.** Before layout or wording, state who arrives, what they want to finish and what tells them it worked. If nobody can say, question whether the thing should exist.
- **Derive the shape, never inherit it.** Storage, services, team boundaries and the current design explain how the system works, not how the job works. Derive concepts, grouping and order from the job, then map them to the internals. When one job is scattered, or people must supply what the system already knows, fix the flow before the wording.
- **Use what people already know.** Follow the convention established for the same job elsewhere, checked at its source. Borrow the reason, not the look. Deviate only for a gain you can show.
- **Spend attention where it matters.** Give the common path sound defaults and few decisions. Keep rare controls reachable and out of the way.
- **Make state and next step visible.** People can always tell what is in effect and why, what they can do next, and how to undo or recover, including when things are empty, slow, failed or denied.
- **Preserve continuity.** Changes keep people's place, input, focus and usable content. Content they may no longer access disappears at once.
- **Treat a complaint as a sample.** Name the assumption that produced it, find where else that assumption was made, and correct it at the source. Report the wider set even when only one case is in scope.
- **Prove it with the job.** Give someone who does not know the implementation only the goal. Where they stop, guess or backtrack, treat it as a likely design flaw and investigate. Passing tests and visual polish do not substitute for this.
