#!/usr/bin/env node
// verify-go-templates.mjs: compiles and runs all 8 Go L2 AST architecture templates in an isolated
// temporary Go module, asserting:
//   1. All templates compile cleanly with Go stdlib only;
//   2. Zero tests silently `t.Skip` (proving non-empty configuration activation);
//   3. Every `DetectsPlantedViolation` self-test executes and PASSES.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const baseDir = path.dirname(fileURLToPath(import.meta.url));
const archSrcDir = path.join(baseDir, 'archtest');

const tmpMod = fs.mkdtempSync(path.join(os.tmpdir(), 'pstack-keel-go-archtest-'));
try {
  fs.writeFileSync(path.join(tmpMod, 'go.mod'), 'module example.com/sample\n\ngo 1.22\n', 'utf8');

  // Minimal clean host module layout matching default template expectations
  fs.mkdirSync(path.join(tmpMod, 'internal', 'orders'), { recursive: true });
  fs.writeFileSync(
    path.join(tmpMod, 'internal', 'orders', 'orders.go'),
    'package orders\n\nfunc QueryOrders() string { return "SELECT id FROM orders LIMIT 20" }\n',
    'utf8'
  );
  fs.mkdirSync(path.join(tmpMod, 'internal', 'shared'), { recursive: true });
  fs.writeFileSync(
    path.join(tmpMod, 'internal', 'shared', 'shared.go'),
    'package shared\n\nfunc Ready() bool { return true }\n',
    'utf8'
  );

  const archDestDir = path.join(tmpMod, 'internal', 'archtest');
  fs.mkdirSync(archDestDir, { recursive: true });

  const templates = fs
    .readdirSync(archSrcDir)
    .filter((f) => f.endsWith('.go.tmpl'))
    .sort();

  if (templates.length === 0) {
    throw new Error(`No .go.tmpl files found in ${archSrcDir}`);
  }

  for (const tmpl of templates) {
    let content = fs.readFileSync(path.join(archSrcDir, tmpl), 'utf8');
    // Configure module path & table ownership so zero tests skip
    if (tmpl === 'module_boundary_test.go.tmpl') {
      content = content.replace(
        /modulePrefix\s*=\s*"[^"]*"/,
        'modulePrefix  = "example.com/sample/internal/"'
      );
      content = content.replace(
        /var registeredTopLevelDirs = map\[string\]bool\{[\s\S]*?\n\}/,
        `var registeredTopLevelDirs = map[string]bool{\n\t"archtest": true,\n\t"orders":   true,\n\t"shared":   true,\n}`
      );
    }
    if (tmpl === 'table_ownership_test.go.tmpl') {
      content = content.replace(
        /var tableOwners = map\[string\]string\{[\s\S]*?\n\}/,
        `var tableOwners = map[string]string{\n\t"orders": "orders",\n}`
      );
    }
    fs.writeFileSync(path.join(archDestDir, tmpl.replace(/\.tmpl$/, '')), content, 'utf8');
  }

  const out = execFileSync('go', ['test', '-v', '-count=1', './internal/archtest/...'], {
    cwd: tmpMod,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  if (/--- SKIP:/.test(out)) {
    throw new Error(`One or more Go architecture tests skipped unexpectedly:\n${out}`);
  }

  const passedTests = [...out.matchAll(/--- PASS:\s+(\S+)/g)].map((m) => m[1]);
  const plantedPassed = passedTests.filter((name) => /DetectsPlanted/.test(name));
  if (plantedPassed.length < templates.length) {
    throw new Error(
      `Expected at least ${templates.length} planted-violation tests to pass, got ${plantedPassed.length}: ${plantedPassed.join(', ')}`
    );
  }

  console.log(
    `Go L2 template self-verification PASSED (${templates.length} templates compiled, ${passedTests.length} tests passed, ${plantedPassed.length} planted-violation proofs passed, 0 skipped).`
  );
} finally {
  fs.rmSync(tmpMod, { recursive: true, force: true });
}
