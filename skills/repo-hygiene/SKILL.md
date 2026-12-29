---
name: repo-hygiene
description: "Audit what belongs in git and strip out junk, secrets, agent scratch folders, and machine/harness lock-in: runs read-only git checks first, short-circuits cleanly if healthy, and outputs prioritized file:line cleanup and L2 guards. Use for /repo-hygiene, 'clean up this repo', 'what should be committed', 'check for files that should not be tracked', 'make this repo portable', or repository hygiene audits."
---

# Repo hygiene

Every tracked file is read by the next contributor and every future agent session. Run read-only evidence checks first—never lecture before scanning, never claim a check passed when it did not run, and never delete or untrack files without operator approval.

## 1. Run Fast Read-Only Sweep First

From the repository root, run these read-only checks to gather ground truth (check exit codes instead of masking failures with `|| true`):

```sh
git ls-files | cut -d/ -f1 | sort | uniq -c
git ls-files -ci --exclude-standard
git status --short --untracked-files=all
git ls-files -z | xargs -0 -r du -k -- | sort -n | tail -20
git grep -nE '/Users/|/home/[a-zA-Z0-9._-]+|C:\\Users'          # exit 1 = no matches; exit > 1 = tool error
git grep -nE '(ghp|gho|github_pat)_[A-Za-z0-9_]{20,}|BEGIN (RSA|EC|OPENSSH) PRIVATE KEY'
git log --all --diff-filter=A --name-only --format= -- '*.env' '*.pem' '*.key' 'id_rsa*'
```

If a dedicated secret scanner (such as `gitleaks` or `trufflehog`) is installed, run it on current files and git history; otherwise explicitly mark full-history credential scanning **`Not checked`**—never equate a filename check with a full secret audit.

## 2. Short-Circuit When Clean

If zero tracked junk, zero ignored-but-tracked files, zero agent scratch dirs, zero machine-bound paths, and zero credential hits appear, reply in **`<= 10` lines** with explicit 3-part scope honesty:
- **Tracked hygiene:** Passed
- **Current-content credential scan:** Passed (regex / scanner used) or Not checked
- **Full-history secret scan:** Passed (scanner used) or **Not checked** (filename spot-check only)

## 3. Triage Across 3 Orthogonal Buckets

Verify every grep hit in context (distinguish real leaks from test fixtures or regex examples) and group real findings by risk:

1. **Secrets & Sensitive Leaks (Highest Risk):** Committed `.env` values, keys, tokens, or private business names on public repos. Note plainly that deleting a committed secret does **not** erase git history—rotate credentials first, then ask before rewriting history.
2. **Tracked Junk & Agent Working State:** Build artifacts, caches, logs, landed temporary plans, and agent session/memory/worktree dot-folders. Split dot-folders accurately: keep only shared config, ignore working state in `.gitignore`.
3. **Single-Machine & Single-Harness Lock-In:** Absolute home paths, personal accounts, local tool installs without version pins, or shared logic trapped inside one harness's hook/folder instead of a tool-neutral script or `AGENTS.md`.

## 4. Cleanup & Optional `L2` Guard

Present a compact table (`Path | Bucket | Evidence | Recommended Action`) plus the 3-part verification scope footer, and wait for approval before modifying git tracking or deleting files. For any leak class likely to recur (such as new dot-folders or home paths), offer a repository-native `L2` check proven against a planted violation (`git add -f` so global ignores never hide a broken guard).

## Optional helpers

Use if installed; skip silently otherwise: `doc-maintain`, `correct`, `principle-decision-briefing`, `unslop`.
