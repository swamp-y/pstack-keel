import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  collectTestGoFiles,
  loadCanonicalLinters,
  parseGolangciConfig,
  scanGoModuleDrift,
  scanUnguardedGoListInText,
} from './check-go-base-drift.mjs';
import {
  MAX_TEMPLATE_LINES,
  checkTemplateLineCeilings,
  isMainModule,
} from './verify-go-templates.mjs';

test('canonical golangci.base.yml declares 23 high-signal linters', () => {
  const canonical = loadCanonicalLinters();
  assert.equal(canonical.length, 23);
  for (const mustHave of ['bodyclose', 'contextcheck', 'errorlint', 'nilerr', 'noctx', 'nolintlint', 'sqlclosecheck']) {
    assert.ok(canonical.includes(mustHave), `missing ${mustHave}`);
  }
});

test('parseGolangciConfig handles default: standard vs default: none', () => {
  const standardCfg = parseGolangciConfig(`
version: '2'
linters:
  default: standard
  enable:
    - bodyclose
  disable:
    - unused
`);
  assert.ok(standardCfg.effectiveLinters.includes('errcheck'));
  assert.ok(standardCfg.effectiveLinters.includes('bodyclose'));
  assert.ok(!standardCfg.effectiveLinters.includes('unused'));

  const noneCfg = parseGolangciConfig(`
version: "2"
linters:
  default: none
  enable:
    - bodyclose
`);
  assert.deepEqual(noneCfg.effectiveLinters, ['bodyclose']);
});

test('scanGoModuleDrift detects missing linters and missing L2 AST guard candidates, then passes when present', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'go-base-drift-'));
  try {
    fs.writeFileSync(
      path.join(tmp, '.golangci.yml'),
      `version: "2"\nlinters:\n  default: standard\n  enable:\n    - depguard\n`,
      'utf8'
    );
    const canonical = loadCanonicalLinters();
    const before = scanGoModuleDrift(tmp, canonical);
    assert.equal(before.status, 'drift');
    assert.ok(before.missingLinters.includes('bodyclose'));
    assert.equal(before.missingGuards.length, 10);

    // Copy canonical config + 9 templates (10 L2 AST guard checks) renamed to _test.go
    const baseDir = path.dirname(new URL(import.meta.url).pathname);
    fs.copyFileSync(path.join(baseDir, 'golangci.base.yml'), path.join(tmp, '.golangci.yml'));
    const archDir = path.join(tmp, 'internal', 'archtest');
    fs.mkdirSync(archDir, { recursive: true });
    for (const tmpl of fs.readdirSync(path.join(baseDir, 'archtest'))) {
      if (!tmpl.endsWith('.go.tmpl')) continue;
      fs.copyFileSync(
        path.join(baseDir, 'archtest', tmpl),
        path.join(archDir, tmpl.replace(/\.tmpl$/, ''))
      );
    }
    const after = scanGoModuleDrift(tmp, canonical);
    assert.equal(after.status, 'ok');
    assert.deepEqual(after.missingLinters, []);
    assert.deepEqual(after.settingGaps, []);
    assert.deepEqual(after.scriptGaps, []);
    assert.deepEqual(after.missingGuards, []);

    // Planted unguarded $(go list ...) in Makefile and CI workflow must trigger drift
    fs.writeFileSync(
      path.join(tmp, 'Makefile'),
      'gate:\n\tgo test -short $$(go list ./... | grep -v /archtest)\n\tgo test \\\n\t\t-race `go list ./...`\n',
      'utf8'
    );
    const wfDir = path.join(tmp, '.github', 'workflows');
    fs.mkdirSync(wfDir, { recursive: true });
    fs.writeFileSync(
      path.join(wfDir, 'ci.yml'),
      'jobs:\n  test:\n    steps:\n      - run: go test -race $(go list ./... | grep -v /archtest)\n',
      'utf8'
    );
    const withBrokenScripts = scanGoModuleDrift(tmp, canonical);
    assert.equal(withBrokenScripts.status, 'drift');
    assert.equal(withBrokenScripts.scriptGaps.length, 3);

    // Fail-closed capture passes cleanly
    fs.writeFileSync(
      path.join(tmp, 'Makefile'),
      'gate:\n\tall_pkgs=$$(go list ./...) && pkgs=$$(printf "%s\\n" "$$all_pkgs" | grep -v /archtest || true) && test -n "$$pkgs" && go test -short $$pkgs\n',
      'utf8'
    );
    fs.writeFileSync(
      path.join(wfDir, 'ci.yml'),
      'jobs:\n  test:\n    steps:\n      - run: |\n          all_pkgs=$(go list ./...)\n          pkgs=$(printf "%s\\n" "$all_pkgs" | grep -v /archtest || true)\n          test -n "$pkgs"\n          go test -race $pkgs\n',
      'utf8'
    );
    const withSafeScripts = scanGoModuleDrift(tmp, canonical);
    assert.equal(withSafeScripts.status, 'ok');
    assert.deepEqual(withSafeScripts.scriptGaps, []);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('scanUnguardedGoListInText ignores comments and catches subshell/backtick substitutions', () => {
  const hits = scanUnguardedGoListInText(
    'Makefile',
    '# go test $(go list ./...)\ntest:\n\tgo test $(go list ./...)\n'
  );
  assert.equal(hits.length, 1);
  assert.match(hits[0], /Makefile:3/);
});

test('all archtest templates stay within MAX_TEMPLATE_LINES (900) and planted 901-line template fails', () => {
  assert.equal(MAX_TEMPLATE_LINES, 900);
  const baseDir = path.dirname(fileURLToPath(import.meta.url));
  assert.deepEqual(checkTemplateLineCeilings(path.join(baseDir, 'archtest')), []);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'go-template-ceiling-'));
  try {
    fs.writeFileSync(path.join(tmp, 'at_limit_test.go.tmpl'), '// ok\n'.repeat(900), 'utf8');
    assert.deepEqual(checkTemplateLineCeilings(tmp), []);

    fs.writeFileSync(path.join(tmp, 'oversized_test.go.tmpl'), '// too long\n'.repeat(901), 'utf8');
    const violations = checkTemplateLineCeilings(tmp);
    assert.equal(violations.length, 1);
    assert.equal(violations[0].file, 'oversized_test.go.tmpl');
    assert.equal(violations[0].lines, 901);
    assert.equal(violations[0].maxLines, 900);

    // Verify CLI main-module guard resolves symlinks instead of silently no-oping
    const targetScript = path.join(baseDir, 'verify-go-templates.mjs');
    const linkScript = path.join(tmp, 'verify-go-templates-link.mjs');
    fs.symlinkSync(targetScript, linkScript);
    assert.equal(isMainModule(linkScript, pathToFileURL(targetScript).href), true);
    assert.equal(isMainModule(path.join(tmp, 'other.mjs'), pathToFileURL(targetScript).href), false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

function copyCanonicalBase(targetDir) {
  const baseDir = path.dirname(fileURLToPath(import.meta.url));
  fs.mkdirSync(targetDir, { recursive: true });
  fs.copyFileSync(path.join(baseDir, 'golangci.base.yml'), path.join(targetDir, '.golangci.yml'));
  const archDir = path.join(targetDir, 'internal', 'archtest');
  fs.mkdirSync(archDir, { recursive: true });
  for (const tmpl of fs.readdirSync(path.join(baseDir, 'archtest'))) {
    if (!tmpl.endsWith('.go.tmpl')) continue;
    fs.copyFileSync(
      path.join(baseDir, 'archtest', tmpl),
      path.join(archDir, tmpl.replace(/\.tmpl$/, ''))
    );
  }
}

test('scanGoModuleDrift respects nested go.mod boundaries and prevents cross-module guard claims', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'go-nested-mod-'));
  const baseDir = path.dirname(fileURLToPath(import.meta.url));
  const canonical = loadCanonicalLinters();

  try {
    // Case 1: Outer module has no guards, nested module has all 10 canonical guards.
    // Outer must NOT swallow nested/go.mod tests or claim its guards.
    const outer = path.join(tmp, 'outer');
    const nested = path.join(outer, 'kernel');
    fs.mkdirSync(outer, { recursive: true });
    fs.writeFileSync(path.join(outer, 'go.mod'), 'module example.com/outer\n\ngo 1.24\n', 'utf8');
    fs.copyFileSync(path.join(baseDir, 'golangci.base.yml'), path.join(outer, '.golangci.yml'));

    copyCanonicalBase(nested);
    fs.writeFileSync(path.join(nested, 'go.mod'), 'module example.com/outer/kernel\n\ngo 1.24\n', 'utf8');

    const outerFiles = collectTestGoFiles(outer);
    assert.deepEqual(outerFiles, []);

    const outerReport = scanGoModuleDrift(outer, canonical);
    assert.equal(outerReport.status, 'drift');
    assert.equal(outerReport.missingGuards.length, 10);
    assert.deepEqual(outerReport.guardCandidates, {});

    const nestedReport = scanGoModuleDrift(nested, canonical);
    assert.equal(nestedReport.status, 'ok');
    assert.deepEqual(nestedReport.missingGuards, []);

    // Case 2: Outer has all 10 canonical guards, nested module has none.
    // Nested must NOT inherit outer guards.
    const parentWithGuards = path.join(tmp, 'parent-with-guards');
    const emptyChild = path.join(parentWithGuards, 'submod');
    copyCanonicalBase(parentWithGuards);
    fs.writeFileSync(path.join(parentWithGuards, 'go.mod'), 'module example.com/parent\n\ngo 1.24\n', 'utf8');
    fs.mkdirSync(emptyChild, { recursive: true });
    fs.writeFileSync(path.join(emptyChild, 'go.mod'), 'module example.com/parent/submod\n\ngo 1.24\n', 'utf8');
    fs.copyFileSync(path.join(baseDir, 'golangci.base.yml'), path.join(emptyChild, '.golangci.yml'));

    assert.equal(scanGoModuleDrift(parentWithGuards, canonical).status, 'ok');
    const emptyChildReport = scanGoModuleDrift(emptyChild, canonical);
    assert.equal(emptyChildReport.status, 'drift');
    assert.equal(emptyChildReport.missingGuards.length, 10);

    // Case 3: Deeply nested go.mod (tools/submod/go.mod) with partial SQL/HTTP guards
    // must not leak into outer guardCandidates either.
    const deepChild = path.join(outer, 'tools', 'submod');
    fs.mkdirSync(path.join(deepChild, 'test'), { recursive: true });
    fs.writeFileSync(path.join(deepChild, 'go.mod'), 'module example.com/outer/tools/submod\n\ngo 1.24\n', 'utf8');
    fs.writeFileSync(
      path.join(deepChild, 'test', 'partial_test.go'),
      `package test
import ("go/ast"; "go/parser"; "testing")
func TestPartial(t *testing.T) {
	_, _ = parser.ParseFile(nil, "", nil, 0)
	ast.Inspect(nil, func(n ast.Node) bool { _ = "Query"; _ = "lacks LIMIT"; _ = "net/http"; _ = "net/http.DefaultClient"; return true })
}
`,
      'utf8'
    );
    const outerAfterDeep = scanGoModuleDrift(outer, canonical);
    assert.deepEqual(outerAfterDeep.guardCandidates, {});
    assert.equal(outerAfterDeep.missingGuards.length, 10);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('partial SQL and http.Client guard variants emit guardCandidates but stay drift (exit 2) and reject false positives', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'go-partial-guards-'));
  const baseDir = path.dirname(fileURLToPath(import.meta.url));
  const canonical = loadCanonicalLinters();

  try {
    // Start with all canonical guards EXCEPT bounded-sql-query and http-client-owner
    copyCanonicalBase(tmp);
    fs.writeFileSync(path.join(tmp, 'go.mod'), 'module example.com/app\n\ngo 1.24\n', 'utf8');
    fs.rmSync(path.join(tmp, 'internal', 'archtest', 'query_limit_test.go'));
    fs.rmSync(path.join(tmp, 'internal', 'archtest', 'http_client_owner_test.go'));

    const archDir = path.join(tmp, 'test', 'arch');
    fs.mkdirSync(archDir, { recursive: true });

    // Partial SQL guard variant 1: Go AST .Query checker (missing LIMIT ALL / QueryContext / Select coverage)
    fs.writeFileSync(
      path.join(archDir, 'store_queries_test.go'),
      `package arch
import ("go/ast"; "go/parser"; "testing")
func TestStoreGoSQLSchemaOwnershipAndBounds(t *testing.T) {
	_, _ = parser.ParseFile(nil, "", nil, 0)
	ast.Inspect(nil, func(n ast.Node) bool {
		if "Query" != "" && !hasTopLevelLimit(nil) {
			t.Error(".Query lacks LIMIT")
		}
		return true
	})
}
func hasTopLevelLimit(_ any) bool { return false }
`,
      'utf8'
    );

    // Partial SQL guard variant 2: sqlc :many .sql file walker
    fs.writeFileSync(
      path.join(archDir, 'queries_test.go'),
      `package arch
import ("io/fs"; "path/filepath"; "testing")
func TestQuerySchemasUnboundedMany(t *testing.T) {
	_ = filepath.WalkDir(".", func(p string, d fs.DirEntry, err error) error {
		if filepath.Ext(p) != ".sql" { return nil }
		_ = ":many"
		if !hasTopLevelLimit(nil) { t.Error(":many query lacks LIMIT") }
		return nil
	})
}
`,
      'utf8'
    );

    // Partial HTTP client guard variant: go/types + CompositeLit only (misses new(http.Client), var c http.Client, PostForm)
    fs.writeFileSync(
      path.join(archDir, 'symbols_test.go'),
      `package arch
import ("go/ast"; "testing")
var serviceHTTPBanned = map[string]bool{"net/http.Get": true, "net/http.DefaultClient": true}
func TestBannedSymbols(t *testing.T) {
	ast.Inspect(nil, func(n ast.Node) bool {
		if _, ok := n.(*ast.CompositeLit); ok {
			_ = "net/http"
			_ = "net/http.Client"
		}
		return true
	})
}
`,
      'utf8'
    );

    // False-positive counterexamples that MUST NOT appear in guardCandidates:
    // 1. Table ownership test with "LIMIT 1" in fixture SQL (not a bounded-query guard)
    fs.writeFileSync(
      path.join(archDir, 'table_fixture_only_test.go'),
      `package arch
import ("io/fs"; "path/filepath"; "testing")
func TestOwnershipFixtures(t *testing.T) {
	_ = filepath.WalkDir(".", func(p string, d fs.DirEntry, err error) error {
		if filepath.Ext(p) != ".sql" { return nil }
		_ = "-- name: ReadPlan :one\\nSELECT id FROM plans LIMIT 1;"
		return nil
	})
}
`,
      'utf8'
    );
    // 2. Single-file pagination contract test (not a repo-wide bounded-query guard)
    fs.writeFileSync(
      path.join(archDir, 'agent_pagination_contract_test.go'),
      `package arch
import ("os"; "strings"; "testing")
func TestPaginationContract(t *testing.T) {
	b, _ := os.ReadFile("queries/agent.sql")
	if !strings.Contains(string(b), "LIMIT sqlc.arg(row_limit)::bigint") { t.Fatal("missing") }
}
`,
      'utf8'
    );
    // 3. Go AST SELECT * guard (checks star, not LIMIT)
    fs.writeFileSync(
      path.join(archDir, 'select_star_test.go'),
      `package arch
import ("go/ast"; "go/parser"; "testing")
func TestNoSelectStar(t *testing.T) {
	_, _ = parser.ParseFile(nil, "", nil, 0)
	ast.Inspect(nil, func(n ast.Node) bool { _ = "Query"; _ = "SELECT *"; return true })
}
`,
      'utf8'
    );
    // 4. Ordinary HTTP unit test constructing &http.Client{} (no static AST analyzer)
    fs.writeFileSync(
      path.join(archDir, 'handler_unit_test.go'),
      `package arch
import ("net/http"; "testing")
func TestHandler(t *testing.T) { _ = &http.Client{}; _ = http.DefaultClient }
`,
      'utf8'
    );
    // 5. Unrelated AST test mentioning net/http in fixtures (RemoteAddr guardrail)
    fs.writeFileSync(
      path.join(archDir, 'http_input_guardrail_test.go'),
      `package arch
import ("go/ast"; "go/parser"; "testing")
func TestRemoteAddr(t *testing.T) {
	_, _ = parser.ParseFile(nil, "", nil, 0)
	ast.Inspect(nil, func(n ast.Node) bool { _ = "net/http"; _ = "RemoteAddr"; return true })
}
`,
      'utf8'
    );

    const report = scanGoModuleDrift(tmp, canonical);
    assert.equal(report.status, 'drift');
    assert.equal(report.guards['D1-DATA(bounded-sql-query)'], null);
    assert.equal(report.guards['D2-OUT(http-client-owner)'], null);
    assert.deepEqual(report.missingGuards, ['D1-DATA(bounded-sql-query)', 'D2-OUT(http-client-owner)']);
    assert.deepEqual(report.guardCandidates, {
      'D1-DATA(bounded-sql-query)': ['test/arch/queries_test.go', 'test/arch/store_queries_test.go'],
      'D2-OUT(http-client-owner)': ['test/arch/symbols_test.go'],
    });

    // Verify real CLI exit code 2 and backward-compatible JSON keys
    const cli = spawnSync(
      process.execPath,
      [path.join(baseDir, 'check-go-base-drift.mjs'), tmp, '--json'],
      { encoding: 'utf8' }
    );
    assert.equal(cli.status, 2);
    const parsed = JSON.parse(cli.stdout);
    assert.equal(parsed.hasDrift, true);
    assert.equal(parsed.results.length, 1);
    const item = parsed.results[0];
    for (const legacyKey of [
      'targetDir',
      'configFile',
      'enabledCount',
      'canonicalCount',
      'missingLinters',
      'settingGaps',
      'scriptGaps',
      'guards',
      'missingGuards',
      'status',
    ]) {
      assert.ok(Object.hasOwn(item, legacyKey), `missing legacy JSON key: ${legacyKey}`);
    }
    assert.equal(item.status, 'drift');
    assert.deepEqual(item.guardCandidates, report.guardCandidates);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('check-go-base-drift.mjs CLI executes properly when invoked through a symlinked path with spaces', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'go-symlink-cli-'));
  const baseDir = path.dirname(fileURLToPath(import.meta.url));
  try {
    const linkDir = path.join(tmp, 'dir with spaces');
    fs.symlinkSync(baseDir, linkDir);
    const repoDir = path.join(tmp, 'bare-repo');
    fs.mkdirSync(repoDir, { recursive: true });
    fs.writeFileSync(path.join(repoDir, 'go.mod'), 'module example.com/bare\n\ngo 1.24\n', 'utf8');

    const cli = spawnSync(
      process.execPath,
      [path.join(linkDir, 'check-go-base-drift.mjs'), repoDir, '--json'],
      { encoding: 'utf8' }
    );
    assert.equal(cli.status, 2);
    const parsed = JSON.parse(cli.stdout);
    assert.equal(parsed.hasDrift, true);
    assert.equal(parsed.results.length, 1);
    assert.equal(parsed.results[0].status, 'drift');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
