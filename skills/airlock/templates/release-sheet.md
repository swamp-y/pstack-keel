# vX.Y.Z Release

- **Type:** `release` <!-- release | hotfix -->
- **Mode:** `rolling` <!-- default: rolling (Rolling + Expand-and-Contract). Change to `downtime (<reason>)` only when maintenance downtime is required. -->

## Env Status

| Env | Status | Updated | Owner | Evidence |
| --- | --- | --- | --- | --- |
| test | pending | | | |
| prod | pending | | | |

<!-- Allowed prod statuses: pending | staged | deployed | closed | rolled-back | superseded (by vNext) -->

## Delta Scope

| Item | Migration (expand / contract) | Config / One-off Script |
| --- | --- | --- |
| | None | None |

## Pre-Deploy & Contract Debt

- None

## Post-Deploy Ops & Verify

- None

## Closure (Prod Only)

- [ ] Post-deploy ops and business verification passed =>
- [ ] Git Tag `vX.Y.Z` and Release published =>
- [ ] Team changelog updated =>
<!-- If Type is `hotfix`, keep and complete the line below before closing: -->
<!-- - [ ] Hotfix back-merged into active `release/*` => -->

## Next-Version Contract

<!-- Record cleanup items that MUST wait until this version is live on prod. Tag timing as [pre-migrate] or [post-deploy]. -->
- None
