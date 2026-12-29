---
name: converge
description: "Re-converge a branching conversation with zero silent drops: checks live repo/PR/task state first, accounts for every earlier task and optional suggestion (done, dropped/split out, or still open), and gives a self-contained decision list with external-impact and risk context so the user never has to scroll up. Use for /converge, 收拢, 收拢上下文, 重新整理待拍板项, 理顺思路, or 'what still stands'."
---

# Converge

When a long conversation branches across tangents, side questions, or new constraints, vague story recaps force the operator to scroll back and check what was actually finished or silently forgotten. `converge` verifies live state, accounts for every thread item without dropping a single suggestion, and hands back a self-contained decision sheet the operator can trust from this reply alone.

Work strictly **read-only** during convergence—change zero files until the operator confirms a call. Let length scale naturally with the number of real items; **never cut facts, hide risks, or drop earlier optional suggestions just to fit a screen budget**.

## Workflow

1. **Verify live reality before summarizing.** Never rely on conversation memory or compaction summaries alone. Check the actual current state of every repository (`git status`), open PR/MR, config file, and background task/thread touched in this chat. If an item you thought was pending is already merged, pushed, or still partially lingering, state that verified fact and correct any earlier stale claim.
2. **Account for the full arc with zero silent drops (plain prose + scannable bullets, zero bracket tags like `[Kept as-is]` or `[was X -> now Y]`):**
   - **Story & pivot in plain words (1 short paragraph):** State what we originally set out to do, what new facts or tangents shifted the plan, and how the direction changed.
   - **Done & verified in pocket:** Explicitly name every task and earlier small cleanup already completed and verified on disk/remote—so the operator never has to scroll back to ask *"did you ever do X?"*.
   - **Dropped or split elsewhere:** Explicitly name every earlier idea or side thread intentionally abandoned or handed off to another thread, with half a clause stating why—proving it was consciously set aside, not forgotten.
3. **Present self-contained calls (enough to decide from this reply alone):**
   Every remaining item—including earlier *"optional / worth doing"* recommendations from previous turns that have not been acted on or explicitly dismissed—must appear here, split into two clear tiers:
   - **Main calls waiting on you:** Numbered in execution order.
   - **Queued optional follow-ups (safe to skip or batch):** Earlier high-value optional items across any dimension (repo, config, governance, tooling) still open.
   For **every** numbered item in either tier, include all four decision facts in plain human language:
   1. **Recommended call first** (what to do, or *"skip/defer"* if not worth doing now).
   2. **Concrete scope** (exact repo, file, or target it touches).
   3. **External behavior & risk** (state explicitly whether it changes user-visible product behavior/features or is purely internal/read-only/config, plus its real risk).
   4. **Trade-off / cost of waiting** (what happens if skipped or if an alternative is chosen).
   Make the list directly actionable with `.` / `。` (or `"do 1, skip 2"`).
4. **Optional Handoff / Compaction Block *(OFF by default; include ONLY when explicitly asked to compact or switch threads)*:** Append `Goal & Redlines | Verified Done | Active Calls | Ruled-Out / Split Out` plus the 1-line host compaction command.

## Optional helpers

Use if installed; skip silently otherwise: `unslop`, `lighthouse` (when the whole direction looks off-track). Do **not** apply `principle-decision-briefing`'s exception-folding or 2-sentence truncation here—full accounting and self-contained decision context win.
