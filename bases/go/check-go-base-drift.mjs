#!/usr/bin/env node
// check-go-base-drift.mjs: zero-dependency static discovery probe comparing one or more
// Go module directories against the canonical Go rule pack (golangci.base.yml + 8 L2 AST guard templates).
// Exits 0 when all canonical linters and L2 AST guard candidates are discovered (always run `go test -v ./internal/archtest/...`
// to confirm non-skipped execution), 2 when gaps are detected, 1 on usage error.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const baseDir = path.dirname(fileURLToPath(import.meta.url));
const baseConfigPath = path.join(baseDir, 'golangci.base.yml');

const GOLANGCI_STANDARD_DEFAULT = ['errcheck', 'govet', 'ineffassign', 'staticcheck', 'unused'];

export function parseGolangciConfig(rawYaml) {
  const lines = rawYaml.split(/\r?\n/);
  let inLinters = false;
  let lintersIndent = -1;
  let activeList = null; // 'enable' | 'disable' | null
  let listIndent = -1;
  let defaultMode = 'standard';
  const enabled = new Set();
  const disabled = new Set();

  for (const rawLine of lines) {
    const stripped = rawLine.replace(/#.*$/, '');
    if (!stripped.trim()) continue;
    const indent = stripped.match(/^(\s*)/)[1].length;
    const trimmed = stripped.trim();

    if (!inLinters) {
      if (trimmed === 'linters:') {
        inLinters = true;
        lintersIndent = indent;
      }
      continue;
    }

    if (indent <= lintersIndent && trimmed !== 'linters:') {
      inLinters = false;
      activeList = null;
      continue;
    }

    const defaultMatch = trimmed.match(/^default:\s*['"]?([a-zA-Z-]+)['"]?\s*$/);
    if (defaultMatch && indent === lintersIndent + 2) {
      defaultMode = defaultMatch[1].toLowerCase();
      activeList = null;
      continue;
    }

    if ((trimmed === 'enable:' || trimmed === 'disable:') && indent === lintersIndent + 2) {
      activeList = trimmed.slice(0, -1);
      listIndent = indent;
      continue;
    }

    if (activeList && indent <= listIndent) {
      activeList = null;
    }

    if (activeList) {
      const itemMatch = trimmed.match(/^-\s*['"]?([a-zA-Z0-9_-]+)['"]?\s*$/);
      if (itemMatch) {
        if (activeList === 'enable') enabled.add(itemMatch[1]);
        else disabled.add(itemMatch[1]);
      }
    }
  }

  const effective = new Set();
  if (defaultMode === 'standard') {
    for (const l of GOLANGCI_STANDARD_DEFAULT) effective.add(l);
  }
  for (const l of enabled) effective.add(l);
  for (const l of disabled) effective.delete(l);

  const hasNolintExplanation = /require-explanation:\s*true/.test(rawYaml);
  const hasNolintSpecific = /require-specific:\s*true/.test(rawYaml);
  const hasReviveContextArg = /name:\s*['"]?context-as-argument['"]?/.test(rawYaml);

  return {
    defaultMode,
    effectiveLinters: [...effective].sort(),
    hasNolintExplanation,
    hasNolintSpecific,
    hasReviveContextArg,
  };
}

function collectTestGoFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'vendor' || entry.name === 'node_modules' || entry.name === 'testdata') {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectTestGoFiles(full, out);
    } else if (entry.isFile() && entry.name.endsWith('_test.go')) {
      out.push(full);
    }
  }
  return out;
}

export function scanGoModuleDrift(targetDir, canonicalLinters) {
  const absDir = path.resolve(targetDir);
  const configCandidates = ['.golangci.yml', '.golangci.yaml'].map((n) => path.join(absDir, n));
  const configPath = configCandidates.find((p) => fs.existsSync(p)) || null;

  let lintInfo = null;
  let missingLinters = [...canonicalLinters];
  const settingGaps = [];

  if (!configPath) {
    settingGaps.push('missing .golangci.yml');
  } else {
    lintInfo = parseGolangciConfig(fs.readFileSync(configPath, 'utf8'));
    const effectiveSet = new Set(lintInfo.effectiveLinters);
    missingLinters = canonicalLinters.filter((l) => !effectiveSet.has(l));
    if (!lintInfo.hasNolintExplanation || !lintInfo.hasNolintSpecific) {
      settingGaps.push('nolintlint(require-explanation+require-specific)');
    }
    if (!lintInfo.hasReviveContextArg) {
      settingGaps.push('revive(context-as-argument)');
    }
  }

  const testFiles = collectTestGoFiles(absDir);
  const guards = {
    'D1-BOUND(module-boundary)': null,
    'D1-DATA(table-ownership)': null,
    'D1-DATA(bounded-sql-query)': null,
    'D2-TX(tx-handle-leak)': null,
    'D2-ASYNC(bare-goroutine)': null,
    'D2-OUT(http-client-owner)': null,
    'D3-CONTRACT(dto-unexported-embed)': null,
    'D4-GUARD(stream-write-deadline)': null,
  };

  for (const file of testFiles) {
    const rel = path.relative(absDir, file).replace(/\\/g, '/');
    const raw = fs.readFileSync(file, 'utf8');

    if (
      !guards['D1-BOUND(module-boundary)'] &&
      (/module_boundary|boundary_test|arch_test/.test(rel) &&
        /ImportsOnly|checkImports|TestArchitecture|TestModulesOnlyImport|TestModuleBoundaries/.test(raw))
    ) {
      guards['D1-BOUND(module-boundary)'] = rel;
    }

    if (
      !guards['D1-DATA(table-ownership)'] &&
      (/table_ownership|registers_test|queries_test|boundary_test/.test(rel) &&
        /tableOwners|table_ownership|TestTableRegister|TestQuerySchemas|TestSQLTargets|TestSingleOwnerTableBoundaries/.test(raw))
    ) {
      guards['D1-DATA(table-ownership)'] = rel;
    }

    if (
      !guards['D1-DATA(bounded-sql-query)'] &&
      /parseUnboundedMultiRowQueryLines|TestMultiRowSQLQueriesAreBounded|TestStoreQueriesBoundedAndSchemaScoped/.test(raw)
    ) {
      guards['D1-DATA(bounded-sql-query)'] = rel;
    }

    if (
      !guards['D2-TX(tx-handle-leak)'] &&
      /tx_signature|orm_boundary|tx_leak|TestExportedRootSignaturesDoNotExposeTx|TestDomainPackagesDoNotExportNewGormDBLeaks|TestDomainExportsDoNotLeakTxHandles|TestIdentityTransactionOwnership/.test(
        raw
      )
    ) {
      guards['D2-TX(tx-handle-leak)'] = rel;
    }

    if (!guards['D2-ASYNC(bare-goroutine)'] && /\*ast\.GoStmt/.test(raw)) {
      guards['D2-ASYNC(bare-goroutine)'] = rel;
    }

    if (
      !guards['D2-OUT(http-client-owner)'] &&
      /isHTTPClientValueType|parseHTTPClientConstructionLines|TestHTTPClientConstructionOnlyInChassis/.test(raw)
    ) {
      guards['D2-OUT(http-client-owner)'] = rel;
    }

    if (
      !guards['D3-CONTRACT(dto-unexported-embed)'] &&
      /parseUnexportedWireDTOEmbedLines|TestWireDTOsDoNotEmbedUnexportedStructs|TestOpenAPIDTONoUnexportedEmbeddedStructs/.test(raw)
    ) {
      guards['D3-CONTRACT(dto-unexported-embed)'] = rel;
    }

    if (
      !guards['D4-GUARD(stream-write-deadline)'] &&
      /parseUnresetStreamWriteDeadlineLines|TestStreamWriteDeadlineResetAfterFlush/.test(raw)
    ) {
      guards['D4-GUARD(stream-write-deadline)'] = rel;
    }
  }

  const missingGuards = Object.entries(guards)
    .filter(([, file]) => !file)
    .map(([id]) => id);

  const status = missingLinters.length === 0 && settingGaps.length === 0 && missingGuards.length === 0 ? 'ok' : 'drift';

  return {
    targetDir: absDir,
    configFile: configPath ? path.basename(configPath) : null,
    enabledCount: lintInfo ? lintInfo.effectiveLinters.length : 0,
    canonicalCount: canonicalLinters.length,
    missingLinters,
    settingGaps,
    guards,
    missingGuards,
    status,
  };
}

export function loadCanonicalLinters(configFile = baseConfigPath) {
  const parsed = parseGolangciConfig(fs.readFileSync(configFile, 'utf8'));
  return parsed.effectiveLinters;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const json = args.includes('--json');
  const targets = args.filter((a) => a !== '--json' && a !== '--target');
  if (targets.length === 0) {
    console.error('Usage: check-go-base-drift.mjs <go-module-dir> [<go-module-dir>...] [--json]');
    process.exit(1);
  }

  const canonical = loadCanonicalLinters();
  const results = targets.map((dir) => scanGoModuleDrift(dir, canonical));
  const hasDrift = results.some((r) => r.status !== 'ok');

  if (json) {
    console.log(JSON.stringify({ canonicalLinters: canonical, hasDrift, results }, null, 2));
  } else {
    for (const r of results) {
      const badge = r.status === 'ok' ? 'OK' : 'DRIFT';
      const covered = r.canonicalCount - r.missingLinters.length;
      const totalGuards = Object.keys(r.guards).length;
      console.log(
        `[${badge}] ${r.targetDir} | linters=${covered}/${r.canonicalCount}${
          r.missingLinters.length ? ` missing=[${r.missingLinters.join(',')}]` : ''
        }${r.settingGaps.length ? ` settings-missing=[${r.settingGaps.join(',')}]` : ''}${
          r.missingGuards.length ? ` L2-ast-missing=[${r.missingGuards.join(',')}]` : ` L2-ast-candidates=${totalGuards}/${totalGuards}`
        }`
      );
    }
  }
  process.exit(hasDrift ? 2 : 0);
}
