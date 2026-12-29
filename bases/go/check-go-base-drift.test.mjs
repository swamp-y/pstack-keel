import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  loadCanonicalLinters,
  parseGolangciConfig,
  scanGoModuleDrift,
} from './check-go-base-drift.mjs';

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
    assert.equal(before.missingGuards.length, 8);

    // Copy canonical config + 8 templates renamed to _test.go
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
    assert.deepEqual(after.missingGuards, []);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
