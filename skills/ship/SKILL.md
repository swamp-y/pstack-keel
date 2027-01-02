---
name: ship
description: "Prepare finished changes for a PR/MR. Respect commit and push authorization."
---

# Ship

Handle the last mile from finished local edits to a clean, review-ready PR/MR. Repository-agnostic by default; overlay `CONTRIBUTING.md`, `AGENTS.md`, `CLAUDE.md`, or `.agents/rules/git-workflow.md` when present.

## Target-branch resolution order

1. Explicit operator instruction (e.g., `/ship into release/v2.5`).
2. Repository-documented workflow rules or an existing open PR/MR for the current branch.
3. Remote default branch (`git symbolic-ref refs/remotes/origin/HEAD`).
4. If multiple active release/integration branches exist without documented policy, ask rather than guess.

## Workflow (5 steps)

1. **Verify workspace & branch pairing:**
   - Run `git status --short` and `git fetch origin --prune`. If the current repo is clean and 0 commits ahead, stop and report (if other repos were edited in this session, list them and ask—never switch silently).
   - Never commit directly to protected default/release branches unless documented. Check existing PR/MR via `gh`/`glab`: if already `merged`, stop and cut a new branch instead of appending commits. Never rebase a shared branch unasked.
2. **Hygiene & affected fast checks:**
   - Inspect `git diff` for junk files, secrets, `.env` values, absolute personal paths, debug logs, or missed co-changes.
   - Run repository-defined affected fast checks (obeying documented local exemptions) and record exact commands and exit codes.
   - If the diff is high-risk (migrations, auth, billing, core pipelines, or `> ~300` lines), note a 1-line opt-in `pr-review` offer at Step 4.
3. **`airlock` handoff (when applicable):**
   - If the repo uses release sheets and the diff adds migrations, env vars, or prod config changes, offer a 1-line release-sheet log. On release/hotfix PRs/MRs, run `airlock` `--phase pre --brief` and block on red gate.
4. **Atomic commits & explicit commit/push checkpoints:**
   - If committing is not yet authorized, present the proposed atomic commit grouping, target branch, and exact check results first and **wait for explicit authorization before `git commit`**.
   - Once authorized to commit, group into clean atomic Conventional Commits (`type(scope): concise summary`).
   - Present one compact pre-push summary (`source -> target`, existing PR/MR status, commit list, exact check results, optional `pr-review` / test-branch / hotfix back-merge prompts) and **wait for explicit authorization before `git push`**.
5. **Open/update plain-language PR/MR & watch CI:**
   - Write a human-readable PR/MR body: 2–3 sentence plain-language summary of what changed and affected user/system flows, risk/migration notes, and exact verification commands/exit codes.
   - Watch triggered CI via the harness's native non-blocking watcher (never `sleep` loops); if CI fails in scope, inspect logs and fix. Never auto-merge without explicit approval.

## Optional helpers

Use if installed; skip silently otherwise: `airlock`, `pr-review`, `sonar`.
