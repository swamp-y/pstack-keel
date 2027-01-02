# Go Mechanical Rule Pack (`bases/go`)

Lightweight, framework-agnostic Go mechanical guardrail pack enforcing `L2` static linters and `L2` stdlib AST architecture fitness functions (`D1-BOUND`..`D4-GUARD`). Kept outside `skills/` so it adds zero startup context tokens.

## Contents

| File | Rule IDs | Purpose |
| --- | --- | --- |
| `golangci.base.yml` | `D2-ERR`, `D2-TX`, `D2-OUT`, `D2-OBS`, `D4-GUARD` | Canonical `golangci-lint` v2 config: 23 high-signal linters, mandatory `nolintlint` explanations, 3 `revive` rules, and fill-in-the-blank `depguard`/`forbidigo` chassis boundaries |
| `Makefile.go-gate.mk` | `D4-GUARD` | Drop-in `Makefile` targets for worktree-isolated `GOLANGCI_LINT_CACHE`, zero-ratchet full lint (`golangci-lint run ./...`), legacy incremental ratchet (`--new-from-rev`), architecture tests, and fail-closed `go list` package filtering |
| `archtest/module_boundary_test.go.tmpl` | `D1-BOUND` | Stdlib `go/parser` guard: auto-derives the real module import prefix via `reflect.TypeFor`, checks registered top-level `internal/*` dirs, root-only cross-module imports, and acyclic module dependency graph (+ planted-violation self-test; real cross-module import probe verified by `verify-go-templates.mjs`) |
| `archtest/table_ownership_test.go.tmpl` | `D1-DATA` | Stdlib `go/ast` + `.sql` scanner: single-owner table read/write boundary across SQL files and Go string literals (+ planted-violation test) |
| `archtest/query_limit_test.go.tmpl` | `D1-DATA`, `D4-GUARD` | Stdlib `go/ast` guard: requires multi-row `.Query` / `.QueryContext` / `.Select` / `.SelectContext` SQL `SELECT` statements to carry an explicit `LIMIT` or `FETCH FIRST/NEXT` bound (+ planted-violation test) |
| `archtest/http_domain_dto_test.go.tmpl` | `D1-LAYER`, `D3-CONTRACT`, `D5-SEC` | Stdlib `go/ast` guard: bans HTTP transport DTOs (wire-tagged fields, `Body` fields, and anonymous embedded structs, across direct/pointer/slice/map/generic/aliased types) from exposing internal `domain.*` structs directly (+ planted-violation test) |
| `archtest/tx_leak_boundary_test.go.tmpl` | `D1-DATA`, `D2-TX` | Stdlib `go/ast` guard: bans domain packages from exporting raw `Tx` / DB handles or transaction callbacks across module seams (+ planted-violation test) |
| `archtest/bare_goroutine_test.go.tmpl` | `D2-ASYNC` | Stdlib `go/ast` (`*ast.GoStmt` + 1-arg `.Go(...)`/`.TryGo(...)`) guard: bans bare `go` statements and unrecovered `sync.WaitGroup.Go` / `errgroup.Group.Go` / `TryGo` launches outside the single panic-safe concurrency chassis package (+ planted-violation test) |
| `archtest/http_client_owner_test.go.tmpl` | `D2-OUT` | Stdlib `go/ast` guard: bans all direct `http.Client` construction/value forms (`&http.Client{}`, `new(http.Client)`, `var c http.Client`, struct value fields) plus `http.DefaultClient` and package-level `http.Get`/`Post`/`PostForm`/`Head` outside the outbound HTTP/SSRF chassis (+ planted-violation test) |
| `archtest/dto_unexported_embed_test.go.tmpl` | `D3-CONTRACT` | Stdlib `go/ast` guards: (1) bans anonymous unexported embedded structs inside wire-tagged JSON/OpenAPI DTOs so reflection schema generators never drop fields; (2) bans commas/whitespace on `header:`/`path:`/`query:` tags (except `query:"<name>,explode"`) so routers never treat `,omitempty` as a literal wire name (+ planted-violation tests) |
| `archtest/stream_write_deadline_test.go.tmpl` | `D4-GUARD` | Stdlib `go/ast` sequential control-flow guard: catches HTTP streaming functions that arm a non-zero `.SetWriteDeadline(...)` and call `.Flush()` without unconditionally resetting `.SetWriteDeadline(time.Time{})` before non-error early returns/branches, entering blocking `for`/`range`/`select` loops, or ending loop iterations (`defer` direct/IIFE resets excuse non-loop scopes on function return only; companion planted-violation fixtures in `archtest/stream_write_deadline_fixtures_test.go.tmpl`; all templates enforce a `<= 900`-line ceiling via `verify-go-templates.mjs`) |
| `check-go-base-drift.mjs` | `D1`–`D4` | Zero-dependency discovery probe comparing Go module directories against the 23 canonical linters, 9 `L2` AST templates (10 guard checks), and fail-closed `Makefile`/CI `go list` usage (note: regex discovery confirms candidate test presence, not runtime configuration or execution—verify `go test ./internal/archtest/...` with non-empty ownership maps) |

## Usage

1. **Check an existing Go module for mechanical drift:**
   ```bash
   node <path-to-bases>/go/check-go-base-drift.mjs /path/to/go-module
   ```
   *(Exits `0` when all 23 canonical linters, 10 `L2` AST guard candidates, and fail-closed `Makefile`/CI `go list` checks pass; exits `2` when gaps are detected. Always follow up by running `go test -v ./internal/archtest/...` to confirm no guard silently `t.Skip`s on empty config maps.)*
2. **Adopt in a greenfield Go module (zero-ratchet):**
   Copy `golangci.base.yml` to `.golangci.yml` (replace `<MODULE_PATH>` in `depguard`), copy all `archtest/*.go.tmpl` files (9 guard templates + companion fixtures) into `internal/archtest/` (renaming `.go.tmpl` -> `.go` and filling the `TODO` module constants), and wire `Makefile.go-gate.mk` into `Makefile` and PR CI.
3. **Adopt in a live legacy Go module:**
   Run `golangci-lint run ./...` after adding missing linters from `golangci.base.yml`. Fix small deterministic batches directly; if legacy hits in a specific linter are too large for one PR, temporarily scope an `exclusions.rules` path list or `--new-from-rev` incremental gate with a shrink-only ratchet, never silently dropping the linter.
