---
name: pstack-checkup
description: "Audit whether pstack really ran in recent sessions: routing delivered and kept, poteto-mode read, workers briefed, real verification."
---

# pstack-checkup

Audit whether `pstack` actually governed recent development sessions instead of idling on disk. Stay strictly read-only during diagnosis—never edit files, run mutating hooks, or open protected `pstack-models.md` sheets and credentials.

## Workflow

1. **Collect `pstack` wiring & recent session facts (read-only):**
   - Run `node <this skill's directory>/scripts/scan.mjs --repo <cwd>` (supports `--days 7 --limit 8`) to inspect cross-harness `pstack` versions, `SessionStart`/`compact` hook registration, `poteto-agent` vs `worker.md` availability, custom playbook anchors/coverage/stop boundaries, project Decide skills, and standalone CLI session behavior.
   - **Use richer session sources when present:**
     - **Inside T3 Code:** Always call `t3_thread_list` (sample top-level parent tasks first, then inspect attached subagent/delegated threads) and `t3_thread_read` (`view: "activity"`) across recent coding, UI, and review runs (`obelisk` and `scan.mjs` do not index T3-managed threads).
     - **With `obelisk` installed:** Query `obelisk --local --query` over recent sessions and subagents (`tool_calls` reading `poteto-mode/SKILL.md`, `worker.md`, `playbooks/*.md`, `principle-*/SKILL.md`, project Decide skills, compactions, and post-edit verification runs).
2. **Audit the 5 `pstack` runtime links (strict denominators):**
   - **Hook delivery & compaction survival:** Verify `SessionStart` actually injected `You have pstack` (`0` injections while installed flags a blocked or untrusted `modified` hook). After context compaction, check whether routing re-injected (e.g. Codex `compact` hook) or vanished on one-shot hosts without re-reading `poteto-mode`.
   - **Routing & repo-local skill reads:** Count **actual read tool calls** on `poteto-mode/SKILL.md` and repo-local skills (`.agents/skills/*` or `.claude/skills/*`, such as Decide skills `project-goals`, `design-principles`, `empirical-research` or `verify`), never prompt mentions. Measure read rates only on non-trivial multi-file, UI, or design tasks (trivial Q&A and copy fixes legitimately skip them), and check cross-directory delegations for repo-root `AGENTS.md` / `CLAUDE.md` entry reads.
   - **Playbook anchors & stop boundaries:** Pair upstream `check-playbooks.mjs` results with actual playbook counts (`0` files is `Not covered`, never green). Flag `extends:` playbooks lacking an explicit `Stop point` and review-only sessions that slipped into `/deslop` or `git commit`.
   - **Two-layer subagent discipline:** Track (a) parent kickoff (`pstack:poteto-agent` on Claude, or `worker.md` + `poteto-mode` passed near the top of the brief, allowing host role wrappers above line 1) and (b) whether the child actually read `worker.md`.
   - **Real vs proxy verification (`prove-it-works`):** Flag tasks that edited UI/interaction code and claimed completion using only unit tests or HTTP 200 without live browser/preview/driver verification, or skipped required independent review.
3. **Check model routing safely:** Never read protected `pstack-models.md` files via scripts; infer routing health only from session-start `ignored` role notices and actual `executedModel` / subagent models in session logs.
4. **Render & auto-open the bilingual standalone HTML report (default English), then summarize:**
   - Write a compact bilingual JSON synthesis (populate prose fields as `{ "en": "...", "zh": "..." }` so the report opens in English by default with a top-right `EN / ZH` toggle: `title`, `verdict`, `overallStatus`, `kpis`, 5-link `stages`, `playbooks` matrix, `findings` tagged `active` vs `fixed` with copyable `remedy`, `sessions`, and folded `healthyChecks`) and run `node <this skill's directory>/scripts/render-report.mjs --input <json> --out <scratch-or-tmp>/pstack-checkup-<YYYY-MM-DD>.html --open` (pass `--embed-out` as well when inline host preview exists).
   - `--open` launches the desktop browser automatically; when running in T3 Code or a headless session (`opened: false`), also render the embed HTML inline via `html_preview` + `html_render` (or host HTML artifact viewer) so the visual opens immediately.
   - Reply in the operator's language with a `<= 1`-screen summary (`Coverage` + `Active now` vs `Historical — fixed in current config` findings + clickable link to the `.html` report). Pause for explicit approval before editing any config or playbook.

## Optional helpers

Use if installed; skip silently otherwise: `harness-checkup`, `obelisk`, `setup-pstack`, `principle-decision-briefing`, `principle-prove-it-works`.
