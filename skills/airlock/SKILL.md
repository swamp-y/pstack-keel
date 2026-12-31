---
name: airlock
description: "Release co-pilot & Expand-and-Contract gate: deploy test/prod, release cut, hotfix, post-release checks (发布生产/发版本/上线/发测试/hotfix/release)."
---

# Airlock

Interlock production releases safely: **Expand** must land and run live on production before **Contract** can open, and switching from **Rolling** (default) to **Downtime** requires an explicit declaration in the version's release sheet (`docs/releases/vX.Y.Z.md` or legacy `docs/runbooks/releases/vX.Y.Z/release.md`). Static ops SOPs stay untouched.

## 0. Three-tier intent routing

1. **Action intent** (preparing, executing, or closing a `test` / `prod` / `hotfix` deploy): run Steps 1–3 below.
2. **Write-time capture** (editing SQL migrations, required env vars, cutover manifests, or runtime configs during normal coding): do **not** print a checklist; append **one short line** offering to log the delta in the active release sheet.
3. **Q&A or incident debugging:** stay silent.

## 1. Runtime release co-pilot

Keep output progressive by environment—never clutter a `test` deploy with production Tag, Release, or team changelog reminders.

1. **Run the deterministic brief (`scripts/airlock.mjs`):**
   ```sh
   node <this skill's directory>/scripts/airlock.mjs \
     --root <repo root> --version <vX.Y.Z> --env <test|prod> --phase <pre|post> [--hotfix] [--diff-base <ref>] --brief
   ```
   Respect any existing repo gate alongside `airlock.mjs`. Confirm mode first: default **`🟢 Rolling`**; treat as **`🛑 Downtime`** only when declared in the release sheet (or inherited from an absorbed un-deployed `staged` version).
2. **Enforce pre-deploy & state invariants (`--phase pre`):**
   - Lifecycle: `pending -> staged -> deployed -> closed | rolled-back | superseded`.
   - Never stage a `🛑 Downtime` release early on a shared release base; never merge destructive Contract migrations targeting `vCurrent` until `vCurrent` is live (`deployed`/`closed`) on prod.
   - On `--hotfix` with a `staged` version present, raise **`🛑 STAGED COLLISION`** and isolate the hotfix branch; downgrade Contract debt to warning so P0 mitigation is never blocked.
   - If `vNext` ships while `vCurrent` is `staged`, carry the union of modes/ops and mark `vCurrent` `superseded` once live.
3. **Deliver the compact 4-emoji checklist (`--phase post`, omitting inapplicable items):**
   - `🟢 Rolling` / `🛑 Downtime` — confirmed mode (plus any absorbed `staged` version).
   - `🧱 Pre-Deploy & Contract Gate` — blockers, migrations, and due Contract items (`pre`).
   - `🔧 Post-Deploy Ops & Verify` — config updates, scripts, data backfills, and live health checks.
   - `🏁 Closure` *(prod only, after live verify)* — transition `deployed -> closed` once ops, `vX.Y.Z` Tag, Release notes, changelog, and next-version Contract items have recorded evidence (`=> <evidence>`); on hotfix add `🔀 Back-merge` to sync back into active release branches.

## 2. Optional project init

Copy [templates/release-sheet.md](templates/release-sheet.md) to `docs/releases/vX.Y.Z.md` and wire `airlock.mjs --env prod --phase pre` into release CI.

## Optional helpers

Use if installed; skip silently otherwise: `ship`, `sonar`.
