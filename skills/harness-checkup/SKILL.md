---
name: harness-checkup
description: "Audit how agent harnesses really ran: recent sessions vs local config. Finds dropped skills, bloated or duplicate rules, dead hooks."
---

# harness-checkup

Audit whether rules, skills, hooks, and MCP servers configured across agent harnesses (Claude Code, Codex, Antigravity, Cursor, and T3 Code) actually loaded and fired in recent real sessions. Stay strictly read-only during diagnosis—never edit configs, execute arbitrary hooks, or read credentials and protected model sheets.

## Workflow

1. **Collect local config & recent session facts (read-only):**
   - Run `node <this skill's directory>/scripts/scan.mjs` (supports `--days 7 --limit 8`) to inspect active harness roots, extra/bloated/duplicate rule files, skill link parity, `auto`/`helper`/`manual` modes, hook script targets, sanitized MCP server registrations, and recent standalone CLI session summaries.
   - **Use richer session sources when present:**
     - **Inside T3 Code:** Always call `t3_thread_list` (sample top-level parent threads first so subagents of one run do not flood the sample, then inspect attached child runs) and `t3_thread_read` with `view: "activity"` on 5–8 recent substantive tasks (`obelisk` and `scan.mjs` do not index T3-managed threads). Compare your own live `<skills>`, `<user_rules>`, and `<mcp_servers>` against `scan.mjs` disk totals to catch T3-vs-CLI root divergence without touching protected provider files.
     - **With `obelisk` installed:** Query `obelisk --local --query` across the 7-day window (and targeted 30-day searches for low-frequency errors or evictions) to cross-check multi-harness tool calls, compactions, subagents, and failures.
2. **Correlate session behavior with config (prevent false positives):**
   - **Count actions, never mentions:** Count a skill as loaded only when a read tool (`Read`, `read_file`, `Skill`, or shell file read) opened its `SKILL.md`—never when prompt text merely mentioned its name. Exclude trivial Q&A or copy edits from expected auto-skill denominators.
   - **Respect host mechanics:** Do not misclassify Codex `>= 0.176` intentional description omission or on-demand/lazy MCP loading as truncation. Check `<skills>` `excluded` notices, missing expected `auto` entries, and catalog byte warnings together for real budget evictions.
   - **Attribute bad sessions from timelines:** Before blaming prompt edits for a degraded run, reconstruct its per-turn executed model/effort tier, compaction steps, verification subagent count, and the exact rule revision active when that session started.
3. **Optional clean-session live probe (ask first):**
   - Offer 1 fresh session test (1 unnamed natural-language prompt + 1 trivial negative control) only when an active harness has 0 recent sessions or after a config fix needs live confirmation.
4. **Render & auto-open the bilingual standalone HTML report (default English), then summarize:**
   - Write a compact bilingual JSON synthesis (populate prose fields as `{ "en": "...", "zh": "..." }` so the report opens in English by default with a top-right `EN / ZH` toggle: `title`, `verdict`, `overallStatus`, `kpis`, 5-stage `stages`, `hosts` matrix, `findings` tagged `active` vs `fixed` with copyable `remedy`, `sessions`, and folded `healthyChecks`) and run `node <this skill's directory>/scripts/render-report.mjs --input <json> --out <scratch-or-tmp>/harness-checkup-<YYYY-MM-DD>.html --open` (pass `--embed-out` as well when inline host preview exists).
   - `--open` launches the desktop browser automatically; when running in T3 Code or a headless session (`opened: false`), also render the embed HTML inline via `html_preview` + `html_render` (or host HTML artifact viewer) so the visual opens immediately.
   - Reply in the operator's language with a `<= 1`-screen summary (`Coverage` + `Active now` vs `Historical — fixed in current config` findings + clickable link to the `.html` report). Wait for explicit approval before changing any config file.

## Optional helpers

Use if installed; skip silently otherwise: `pstack-checkup`, `obelisk`, `principle-decision-briefing`, `principle-prove-it-works`.
