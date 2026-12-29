---
name: ship
description: "Deliver finished work cleanly from local edits to an evidence-backed PR/MR: read repo git rules, verify the exact target branch, run read-only hygiene and affected fast checks, organize atomic commits, push only with explicit authorization, open a plain-language PR/MR highlighting user-facing changes, and watch triggered CI without blocking. Use for /ship, 提 MR, 提 PR, 准备交付, or shipping finished work."
---

# Ship

Ship handles the last mile between finished implementation and a clean, review-ready PR/MR. It is **repository-agnostic by default** and overlays the current repository's own workflow rules (`CONTRIBUTING.md`, `AGENTS.md`, `CLAUDE.md`, `.agents/rules/git-workflow.md`) when present.

## Target-branch resolution order (no hardcoded team policy)

Determine the target branch and merge strategy in strict priority order:

1. **Explicit operator instruction** (e.g., `/ship into release/v2.5`).
2. **Repository-documented workflow rules** (`CONTRIBUTING.md`, `AGENTS.md`, `.agents/rules/git-workflow.md`, branch protections, or existing open PR/MR for the current branch).
3. **Remote default branch** (`git symbolic-ref refs/remotes/origin/HEAD`, typically `main` or `master`).
4. **Ambiguity guard:** If multiple active release or integration branches exist and repository docs do not specify which one to target, **ask the operator** rather than guessing.

> *Optional release-branch pattern:* If a repository's own workflow docs explicitly specify targeting the highest active `release/v*` branch, maintaining a separate `test` integration branch, or disabling Squash on release MRs, follow those documented repo rules strictly (including prompting on `test` sync or hotfix back-merges). Never impose those rules on repositories that do not declare them.

## Workflow (6 steps)

### 1. Load repo rules & verify the target branch

1. Read available repo workflow docs (skipping any that do not exist): `AGENTS.md`, `CLAUDE.md`, `CONTRIBUTING.md`, `.agents/rules/git-workflow.md`.
2. Inspect `git status`, current branch, and remote branches (`git fetch origin --prune`).
   - **Clean-cwd / multi-repo guard:** If the current working directory has no uncommitted changes and is 0 commits ahead of its upstream/target branch, stop before running checks or creating PRs/MRs. Report that the current repository is clean; if this session edited other repositories, list them with their dirty/ahead status and ask which repository to ship—never switch repositories silently.
3. **Verify `source -> target` branch pairing:**
   - Never commit directly to protected default/release branches unless the repo explicitly allows it.
   - Detect the forge CLI (`gh` for GitHub, `glab` for GitLab). Check whether the current branch already has a PR/MR. **If the existing PR/MR is already `merged`, stop immediately and ask to cut a new branch**—never append commits to a merged PR/MR.
   - Sync safely with the target branch if behind (never `rebase` a shared branch without explicit approval).

### 2. Workspace hygiene & read-only diff check

Inspect `git status --short` and `git diff`:
- Catch untracked junk, secrets, `.env` values, machine-specific absolute paths, agent scratch directories, or leftover debug logs.
- Check for obvious broken contracts or un-staged co-changes; if found, pause and report rather than silently refactoring business logic.
- **High-risk diff signal (opt-in, never forced):** Note if the diff touches high-risk areas (migrations, auth/permissions, billing, core pipelines, cross-module boundaries, or > ~300 changed lines). Surface a one-line opt-in prompt for `pr-review` at Step 5 instead of blocking small tweaks.

### 3. Affected fast checks (obey repo exemptions)

Run only the affected-scope checks defined by the repository (lint, typecheck, affected unit tests, or migration checks when migrations changed).
- Obey documented repo exemptions (for example, skipping slow full-repo or E2E suites locally when CI owns them).
- Record exact commands and real exit codes. Never claim a check passed without running it.

### 4. Handoff with `airlock` (when applicable)

- If the repository uses version release sheets and the diff adds SQL migrations, required env vars, maintenance cutovers, or manual prod config changes, offer to log a 1-line delta in the active version's release sheet.
- On release or hotfix PRs/MRs when `airlock` is installed and release sheets exist, run `airlock` pre-deploy check (`--phase pre --brief`) before pushing, block on red gate, and embed the summary in the PR/MR description.

### 5. Atomic commits & explicit push checkpoint

1. Split unrelated work into clean atomic commits using the repo's commit convention (default `type(scope): concise summary`).
2. Present one compact pre-push summary and **wait for explicit authorization before running `git push`**:
   - Route: `<source> -> <target>` (plus how `<target>` was resolved)
   - Existing PR/MR status (`none` / `opened #N`)
   - Commit list & affected check results (exact exit codes)
   - If Step 2 flagged a high-risk diff and `pr-review` is installed: add one short opt-in line asking whether to run `pr-review` first (default: skip and proceed).
   - If the repo's documented workflow includes a separate integration/test branch or hotfix back-merge policy, surface that choice explicitly here.

### 6. Open/update plain-language PR/MR & watch CI

1. Create or update the PR/MR with a human-readable description:
   - **Open with plain language:** 2–3 sentences explaining *what changed* and *which user/system flows are affected*.
   - **Impact & ops:** Risk scope, migrations (`expand`/`contract`), or config/script changes.
   - **Verification evidence:** Exact commands/exit codes run (attach or remind screenshots for UI changes).
2. **Reviewers:** Assign or `@mention` reviewers per the repository's rules when requested.
3. **Watch triggered CI (harness-agnostic):**
   - If the push or PR/MR triggers CI, monitor it via whatever non-blocking watcher or notification capability the current harness provides—**never run a shell `sleep` polling loop**.
   - If CI fails on an in-scope issue, inspect the logs, propose or apply a focused fix, and re-verify.
   - If the harness has no async watcher, report the pipeline URL clearly and stop cleanly.
   - **Never auto-merge a PR/MR** without explicit authorization.

## Optional helpers

Use these if installed in the current environment; skip silently otherwise.

- `airlock`: release-sheet verification, Rolling vs Downtime checks, and Expand-and-Contract gating.
- `pr-review`: deep multi-perspective pre-push self-review for large or high-risk diffs.
- `sonar`: pre-change impact check if Step 2 reveals unexpected sibling copies.
