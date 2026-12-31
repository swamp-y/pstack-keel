---
name: principle-decision-briefing
description: "Complex decisions: verdict, trade-offs, evidence, grouped causes, caveats and open choices."
user-invocable: false
---

# Decision Briefing (High-Density Diagnosis & Choices)

Structure complex analytical reports around how an operator scans and decides, not around exploration order.

- **BLUF verdict and decision count:** Open with the bottom-line verdict, blast radius, and how many open decisions wait on the operator before showing inventories or traces.
- **Management by Exception:** Expand failing, drifting, risky, or contested items; collapse passing checks and verified-clean areas into 1–3 compact summary lines.
- **Group by decision unit:** Cluster findings by shared root cause, durable lesson, or operator choice—never by file walk order, subagent slice, or internal rubric code.
- **Consequence first with adjacent caveats:** Lead each finding with the concrete business or engineering loss, then mechanism, verified `file:line` anchor, and remedy. Keep any unverified gap that could change the verdict right beside that claim.
- **Self-contained decisions:** Give each open choice enough context, rejected alternatives, and trade-offs so the operator can decide without scrolling back, with your recommendation first.
- **Scope boundary:** Yield completely to full-accounting (`converge`), fixed-format (plain-text announcements, `curate`, pure JSON/code), and deep-teaching (`debrief`) tasks—never truncate or fold items those workflows require in full.
