---
name: airlock
description: "Release execution co-pilot and cross-version Expand-and-Contract gate. Auto-triggers whenever the user mentions deploying to test or production, cutting a release, running a hotfix, or post-release verification (发布生产, 发版本, 上线, 发测试, hotfix, release). Reads the version's release sheet, enforces Rolling-by-default vs explicit Downtime declaration, guards staged/superseded/Contract-debt invariants, and proactively delivers an emoji-coded post-deploy checklist."
---

# Airlock

Airlock keeps production releases safe without turning static ops docs into bureaucracy. Like a spacecraft airlock, it interlocks two doors: **Expand** must land and run live on production before **Contract** can open, and switching from **Rolling** to **Downtime** requires an explicit unlock in the version's release sheet.

Airlock governs **only version release sheets** (e.g. `docs/releases/vX.Y.Z.md` or legacy `docs/runbooks/releases/vX.Y.Z/release.md`). Static ops SOPs stay free-form and untouched.

## 0. Three-tier intent routing (prevent false triggers)

Mentioning "release", "prod", or "hotfix" does not always mean deploying right now. Route by intent:

1. **Action intent** (preparing, executing, or closing a `test` / `prod` / `hotfix` deploy): run the full 3-step co-pilot loop below.
2. **Write-time capture** (editing SQL migrations, required env vars, maintenance cutover manifests, or admin runtime configs during ordinary coding): do **not** print a checklist; append **one short line** at the end of your reply offering to log the delta into the active version's release sheet.
3. **Q&A or debugging** (asking how deploy works or diagnosing an old incident): stay silent.

## 1. Runtime release co-pilot (3 proactive steps)

Run these steps whenever Action intent triggers. Keep output progressive by environment: **never clutter a `test` deploy with production Tag, Release, or team changelog reminders.**

### Step 1: Read the release sheet & run the deterministic brief

Run the zero-dependency script from this skill's directory to inspect the target version, staged collisions, and due Contract debt:

```sh
node <this skill's directory>/scripts/airlock.mjs \
  --root <repo root> \
  --version <vX.Y.Z> \
  --env <test|prod> \
  --phase <pre|post> \
  [--hotfix] \
  [--diff-base <ref>] \
  --brief
```

If the repository also has a legacy project gate (such as `check-runbooks.mjs`), respect it alongside `airlock.mjs`.

Verify the **Deployment Mode** first:
- **Default is `🟢 Rolling` (Rolling Deployment + Expand-and-Contract).**
- Treat a release as **`🛑 Downtime`** ONLY when explicitly declared in the release sheet (or inherited from an un-deployed `staged` version absorbed into this release).

### Step 2: Enforce pre-deploy & state-machine invariants (`--phase pre`)

Check and surface every blocker before deploying:

- **6-state production lifecycle:** `pending` -> `staged` (merged to the release base and awaiting production deploy) -> `deployed` (live on prod, closure pending) -> `closed` | `rolled-back` | `superseded`.
- **Staged pre-cut safety:** When a repository stages `vCurrent` before deploying to prod (for example, merging to `main` and cutting `release/vNext` while awaiting production rollout):
  1. Never stage a `🛑 Downtime` release early on the shared release base.
  2. Never merge destructive Contract migrations targeting `vCurrent` into the next release until `vCurrent` is actually `deployed`/`closed` on `prod`.
  3. On `--hotfix`, if any prior version is `staged`, raise **`🛑 STAGED COLLISION`**: shipping a hotfix from the shared release base may pull the un-deployed `staged` version into production. Confirm or isolate the hotfix branch before proceeding.
  4. If `vNext` deploys to `prod` while `vCurrent` is still `staged`, `airlock.mjs` takes the **union** of their deployment modes and manual ops so nothing is dropped; after `vNext` goes live, mark `vCurrent` as `superseded (by vNext)`.
- **Contract debt interlock:** `Next-Version Contract` items (`[pre-migrate]` / `[post-deploy]`) activate **only after** the originating version is `closed` (or `deployed`, never `pending`/`staged`/`rolled-back`). On `--hotfix`, Contract debt downgrades to a warning so P0 mitigation is never blocked.
- **Diff consistency (`--diff-base`):** Fails closed if `git diff` cannot resolve the ref; blocks contract-marked migrations or downtime cutover manifest edits that lack an explicit release-sheet allowlist/declaration; emits a heuristic warning (for manual rolling-window verification) on unmarked destructive SQL.

### Step 3: Proactively deliver the emoji post-deploy checklist (`--phase post`)

Present a compact, scannable checklist using **only these 4 semantic emoji anchors** (omit sections that do not apply to the current environment):

- `🟢 Rolling` / `🛑 Downtime` — confirmed mode (plus any absorbed `staged` version).
- `🧱 Pre-Deploy & Contract Gate` — blockers, migrations, and due Contract items (shown in `pre`).
- `🔧 Post-Deploy Ops & Verify` — production config updates, one-off scripts, data migrations, and business verification items listed in the release sheet (plus reminder to verify health before closure).
- `🏁 Closure` (prod only; after verification passes):
  - Mark `prod` as `deployed` immediately after containers come up; only transition to `closed` once all post-deploy ops, `vX.Y.Z` Git Tag, Release notes, team changelog, and next-version Contract entries are checked off with evidence (`=> <evidence>`).
  - `🔀 Back-merge` (Hotfix only): remind to immediately sync the hotfix back into any active release or integration branches used by this repository so the next release never overwrites the hotfix.

## 2. Lightweight project init (optional)

When initializing a new repository (or migrating off a heavy legacy runbook setup):

1. Create `docs/releases/` (or keep the repository's existing `docs/runbooks/releases/`).
2. Copy [templates/release-sheet.md](templates/release-sheet.md) when starting a new version `vX.Y.Z` (`docs/releases/vX.Y.Z.md`). Keep static ops SOPs outside the gate.
3. Wire `node <path>/airlock.mjs --root . --version <vX.Y.Z> --env prod --phase pre` into the release procedure or CI.

## Optional helpers

Use these if installed in the current environment; skip silently otherwise.

- `ship`: pre-MR branch verification, affected checks, atomic commits, and MR creation (calls `airlock` automatically on release/hotfix MRs).
- `sonar`: pre-change impact map when an Expand/Contract migration touches multiple sibling consumers.
