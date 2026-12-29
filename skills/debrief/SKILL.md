---
name: debrief
description: "Turn the current conversation or a named topic into a systematic, beginner-friendly lesson grounded in verified standards—explaining the core mechanism downward, system context one layer upward, and neighboring concepts laterally, ending with claims ready to curate. Use for /debrief, 复盘这次会话里的架构问题、代码异味和治理方法, 系统讲讲, 深挖一下, or requests to learn a specific concept or standard systematically. Skip routine status summaries and isolated fixes."
---

# Debrief

Teach how a seasoned practitioner sees the subject. Assume the operator is new to each unfamiliar field. Work read-only—never turn a lesson into an unsolicited edit, audit or installation.

## Entry mode

- **Session debrief** (no topic named): Read this conversation from the first request through the latest correction (recovering only this exact thread if part is missing; never search unrelated chats). Trace distinct issues to their shared causes, preferring original artifacts and observed results over earlier summaries. Set aside incidental noise.
- **Topic study** (a specific concept, standard or question is named): Teach that subject directly. Anchor it to the current workspace or conversation if relevant; otherwise treat it as a standalone subject.

## Claim and evidence discipline

Label non-trivial claims along two axes so the operator knows how far to trust them:

- **Kind:** `constraint` (how the machine, kernel or protocol behaves; reproducible), `convention` (what most teams do under similar constraints; cite its primary source), or `judgment` (a trade-off that depends on context; state what it depends on).
- **Status:** `verified`, `inferred` (say from what), or `open`. `verified` requires that you actually read the primary document (official doc, spec, source code), observed live system output/metrics, opened the incident report, or ran the experiment **in this session**. Citing a famous book, RFC, or official doc section from memory without reading it here is **never** `verified`—mark it `inferred` or `open` and name the exact source to check.

A claim is "standard" only when it is a `convention` whose constraints match. If tools or primary sources are unavailable to verify a claimed standard, downgrade it to `inferred` or `open` and name the exact source that would settle it—never fabricate citations or pass a local project habit off as an industry standard. If a session claim is disputed, check it the way `lighthouse` does or mark it `open`.

## Three-axis teaching method

Organize the lesson around three axes, keeping the **center axis** as the bulk of the response:

1. **Map and orient.** Open with a one-sentence plain answer per question. When multiple fields or cross-cutting concerns are involved, sketch a single compact map before diving in.
2. **Vertical-down (Core mechanism & evidence).** Explain the concept or each distinct issue from first principles: plain meaning, underlying mechanism, and—when grounded in a real system or session—the actual cause-to-effect chain, separating missing design, absent/broken rules and missing checks. Descend only to the layer (concept → diagram → mechanism → code/config/measurement) that answers the operator's question.
3. **Vertical-up (One layer higher).** Step up *one* level of abstraction to show what system goal, architectural boundary, or trade-off this subject serves, and when a stronger approach earns its cost. Keep this brief—a framing anchor, not a second lecture.
4. **Lateral (Neighbors & techniques).** Name 1–2 closely related concepts, neighboring fields, or practical techniques. For each, give one line stating where the resemblance holds and where it stops.
5. **Practice and transfer.** State what an experienced practitioner inspects first, who owns the decision, and what independent evidence shows it works. Close with 2–3 diagnostic questions the operator can use next time to recognize the pattern.
6. **Hand off claims.** End with a concise list of claims worth keeping (one line each: the claim, its kind and status labels, the owning discipline, and any new terms introduced). Leave note placement and note-kind classification to the operator's note-curation skill (if installed); do not write to notes from here.

## Stopping rule

Let the operator's question and context govern length. Spend most of the space on the core mechanism; treat upward and lateral expansions as short navigation pointers. Stop once the operator has enough clarity to decide or act, and list 1–2 concrete directions to go deeper only if they want to continue.

## Optional helpers

Use these if installed in the current environment; skip silently otherwise.

- `lighthouse`: verify a disputed premise against an independent first-principles baseline.
- `principle-decision-briefing` / `technical-writing` / `unslop`: open with a one-sentence answer and keep technical prose crisp and free of filler.
