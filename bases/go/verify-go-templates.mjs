#!/usr/bin/env node
// verify-go-templates.mjs: compiles and runs all 9 Go L2 AST architecture templates in an isolated
// temporary Go module, asserting:
//   1. Every archtest/*.go.tmpl template stays <= MAX_TEMPLATE_LINES (900 lines);
//   2. All templates compile cleanly with Go stdlib only;
//   3. Zero tests silently `t.Skip` (proving non-empty configuration activation);
//   4. Every guard template's `DetectsPlantedViolation` self-test executes and PASSES.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const MAX_TEMPLATE_LINES = 900;

function countLines(raw) {
  if (!raw) return 0;
  const trimmed = raw.endsWith('\n') ? raw.slice(0, -1) : raw;
  return trimmed.split(/\r?\n/).length;
}

export function checkTemplateLineCeilings(archDir, maxLines = MAX_TEMPLATE_LINES) {
  const files = fs
    .readdirSync(archDir)
    .filter((f) => f.endsWith('.go.tmpl'))
    .sort();
  const violations = [];
  for (const file of files) {
    const raw = fs.readFileSync(path.join(archDir, file), 'utf8');
    const lines = countLines(raw);
    if (lines > maxLines) {
      violations.push({ file, lines, maxLines });
    }
  }
  return violations;
}

export function isMainModule(argv1 = process.argv[1], moduleUrl = import.meta.url) {
  if (!argv1) return false;
  try {
    return fs.realpathSync(argv1) === fs.realpathSync(fileURLToPath(moduleUrl));
  } catch {
    return false;
  }
}

const baseDir = path.dirname(fileURLToPath(import.meta.url));
const archSrcDir = path.join(baseDir, 'archtest');

if (isMainModule()) {
  const ceilingViolations = checkTemplateLineCeilings(archSrcDir);
  if (ceilingViolations.length > 0) {
    const detail = ceilingViolations
      .map((v) => `${v.file}: ${v.lines} lines (max ${v.maxLines})`)
      .join('\n- ');
    throw new Error(`Go archtest template line ceiling exceeded:\n- ${detail}`);
  }

  const tmpMod = fs.mkdtempSync(path.join(os.tmpdir(), 'pstack-keel-go-archtest-'));
  try {
    fs.writeFileSync(path.join(tmpMod, 'go.mod'), 'module example.com/sample\n\ngo 1.22\n', 'utf8');

    // Minimal clean host module layout matching default template expectations
    fs.mkdirSync(path.join(tmpMod, 'internal', 'orders', 'http'), { recursive: true });
    fs.writeFileSync(
      path.join(tmpMod, 'internal', 'orders', 'orders.go'),
      'package orders\n\nfunc QueryOrders() string { return "SELECT id FROM orders LIMIT 20" }\n',
      'utf8'
    );
    fs.writeFileSync(
      path.join(tmpMod, 'internal', 'orders', 'http', 'dto.go'),
      'package ordershttp\n\ntype OrderDTO struct {\n\tID string `json:"id"`\n}\n',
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

    const guardTemplates = templates.filter((f) => !f.endsWith('_fixtures_test.go.tmpl'));
    const declaredPlantedByGuard = new Map(guardTemplates.map((g) => [g, []]));

    for (const tmpl of templates) {
      let content = fs.readFileSync(path.join(archSrcDir, tmpl), 'utf8');
      const guardKey = tmpl.endsWith('_fixtures_test.go.tmpl')
        ? tmpl.replace(/_fixtures_test\.go\.tmpl$/, '_test.go.tmpl')
        : tmpl;
      if (!declaredPlantedByGuard.has(guardKey)) {
        throw new Error(`Orphan companion fixture template without matching guard: ${tmpl}`);
      }
      for (const m of content.matchAll(/^func\s+(Test\w*DetectsPlanted\w*)\s*\(/gm)) {
        declaredPlantedByGuard.get(guardKey).push(m[1]);
      }
      // Configure table ownership so zero tests skip (module_boundary_test derives its own module path via reflect)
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

    const passedSet = new Set([...out.matchAll(/--- PASS:\s+(\S+)/g)].map((m) => m[1]));
    const passedTests = [...passedSet];
    const expectedPlanted = [];
    for (const [guard, names] of declaredPlantedByGuard) {
      if (names.length === 0) {
        throw new Error(`Guard template ${guard} declares no Test*DetectsPlanted* self-test`);
      }
      for (const name of names) {
        expectedPlanted.push(name);
        if (!passedSet.has(name)) {
          throw new Error(`Declared planted-violation test ${name} (${guard}) did not PASS:\n${out}`);
        }
      }
    }

    // A synthetic edge list cannot prove that the installed scanner sees actual imports.
    fs.mkdirSync(path.join(tmpMod, 'internal/billing/store'), { recursive: true });
    fs.writeFileSync(path.join(tmpMod, 'internal/billing/store/store.go'), 'package store\n');
    fs.writeFileSync(path.join(tmpMod, 'internal/orders/bad.go'),
      'package orders\nimport _ "example.com/sample/internal/billing/store"\n');
    const probe = spawnSync('go', ['test', '-count=1', '-run', '^TestModuleBoundariesAndCycles$', './internal/archtest'], {
      cwd: tmpMod, encoding: 'utf8',
    });
    if (probe.status !== 1 || !probe.stdout.includes('internal/orders/bad.go -> internal/billing/store')) {
      throw new Error(`Installed guard missed a private import: ${probe.stdout} ${probe.stderr}`);
    }

    console.log(
      `Go L2 template self-verification PASSED (${templates.length} template files, ${guardTemplates.length} guard templates, max <= ${MAX_TEMPLATE_LINES} lines, ${passedTests.length} tests passed, ${expectedPlanted.length} planted-violation proofs passed, private import blocked, 0 skipped).`
    );
  } finally {
    fs.rmSync(tmpMod, { recursive: true, force: true });
  }
}
