#!/usr/bin/env node
// check-go-base-drift.mjs: zero-dependency static discovery probe comparing one or more
// Go module directories against the canonical Go rule pack (golangci.base.yml + 9 L2 AST guard templates / 10 checks + fail-closed Makefile/CI go-list probe).
// Exits 0 when all canonical linters, L2 AST guard candidates, and script guards pass (always run `go test -v ./internal/archtest/...`
// to confirm non-skipped execution), 2 when gaps are detected, 1 on usage error.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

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

function isGoModuleBoundary(dir) {
  try {
    return fs.statSync(path.join(dir, 'go.mod')).isFile();
  } catch {
    return false;
  }
}

export function collectTestGoFiles(rootDir) {
  const absRoot = path.resolve(rootDir);
  const out = [];

  function walk(dir) {
    if (!fs.existsSync(dir)) return;
    const entries = fs
      .readdirSync(dir, { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (
        entry.name === '.git' ||
        entry.name === 'vendor' ||
        entry.name === 'node_modules' ||
        entry.name === 'testdata'
      ) {
        continue;
      }
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        // Respect nested Go module boundaries: `go test ./...` never crosses a child go.mod.
        if (isGoModuleBoundary(full)) {
          continue;
        }
        walk(full);
      } else if (entry.isFile() && entry.name.endsWith('_test.go')) {
        out.push(full);
      }
    }
  }

  walk(absRoot);
  return out;
}

const GO_STATIC_ANALYZER_RE = /\b(?:ast\.Inspect|parser\.ParseFile|packages\.Load|TypesInfo)\b/;

const PARTIAL_BOUNDED_SQL_SIGNAL_RE =
  /(?:\bhasTopLevelLimit\b|\bhasLimit\b|\blimitClause\b|\browBound|\bLIMIT\b[^\n]{0,60}(?:lacks|missing|without|required|unbounded)|(?:lacks|missing|without|unbounded)[^\n]{0,60}\bLIMIT\b|\bFETCH\s+(?:FIRST|NEXT)\b)/i;
const GO_SQL_QUERY_METHOD_RE = /(?:"Query"|"QueryContext"|"Select"|"SelectContext")/;
const SQL_FILE_WALK_RE =
  /(?:filepath\.WalkDir|filepath\.Walk|fs\.WalkDir)[\s\S]*\.sql|\.sql[\s\S]*(?:filepath\.WalkDir|filepath\.Walk|fs\.WalkDir)/;
const SQL_MULTI_ROW_TARGET_RE = /(?::many\b|"many"|\bSELECT\b)/;

const HTTP_CLIENT_TYPE_CHECK_RE =
  /(?:Pkg\(\)\.Path\(\)\s*==\s*"net\/http"[^\n]*Name\(\)\s*==\s*"Client"|Sel\.Name\s*(?:==|!=)\s*"Client"|\bnet\/http\.Client\b)/;
const HTTP_GLOBAL_CLIENT_BAN_RE =
  /(?:"net\/http\.DefaultClient"|"net\/http\.(?:Get|Post|PostForm|Head)"|\bDefaultClient\b[^\n]{0,120}\b(?:Get|Post|PostForm|Head)\b)/;

function isPartialBoundedSQLGuard(raw) {
  if (!PARTIAL_BOUNDED_SQL_SIGNAL_RE.test(raw)) return false;
  const scansGoSQLCalls = GO_STATIC_ANALYZER_RE.test(raw) && GO_SQL_QUERY_METHOD_RE.test(raw);
  const scansSQLFiles = SQL_FILE_WALK_RE.test(raw) && SQL_MULTI_ROW_TARGET_RE.test(raw);
  return scansGoSQLCalls || scansSQLFiles;
}

function isPartialHTTPClientGuard(raw) {
  if (!GO_STATIC_ANALYZER_RE.test(raw) || !/"net\/http"/.test(raw)) return false;
  return HTTP_CLIENT_TYPE_CHECK_RE.test(raw) || HTTP_GLOBAL_CLIENT_BAN_RE.test(raw);
}

const PARTIAL_GUARD_DETECTORS = {
  'D1-DATA(bounded-sql-query)': isPartialBoundedSQLGuard,
  'D2-OUT(http-client-owner)': isPartialHTTPClientGuard,
};

const UNGUARDED_GO_LIST_RE = /\bgo\s+test\b[^\n]*(?:\$\$?\(\s*go\s+list\b|`\s*go\s+list\b)/;

export function scanUnguardedGoListInText(relPath, rawText) {
  const hits = [];
  const lines = rawText.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const startLine = i + 1;
    let combined = lines[i];
    while (combined.replace(/[ \t]+$/, '').endsWith('\\') && i + 1 < lines.length) {
      combined = `${combined.replace(/[ \t]+$/, '').slice(0, -1)} ${lines[i + 1].trim()}`;
      i++;
    }
    const trimmed = combined.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    if (UNGUARDED_GO_LIST_RE.test(trimmed)) {
      hits.push(`${relPath}:${startLine} unguarded $(go list ...) in go test`);
    }
  }
  return hits;
}

function collectBuildAndCIFiles(absDir) {
  const roots = [absDir];
  const parent = path.dirname(absDir);
  if (
    parent !== absDir &&
    (fs.existsSync(path.join(parent, '.git')) ||
      fs.existsSync(path.join(parent, '.github')) ||
      fs.existsSync(path.join(parent, 'Makefile')))
  ) {
    roots.push(parent);
  }
  const seen = new Set();
  const files = [];
  for (const root of roots) {
    const mk = path.join(root, 'Makefile');
    if (fs.existsSync(mk) && fs.statSync(mk).isFile() && !seen.has(mk)) {
      seen.add(mk);
      files.push({ abs: mk, rel: path.relative(absDir, mk).replace(/\\/g, '/') });
    }
    const wfDir = path.join(root, '.github', 'workflows');
    if (fs.existsSync(wfDir) && fs.statSync(wfDir).isDirectory()) {
      for (const entry of fs.readdirSync(wfDir, { withFileTypes: true })) {
        if (!entry.isFile() || !/\.ya?ml$/.test(entry.name)) continue;
        const full = path.join(wfDir, entry.name);
        if (!seen.has(full)) {
          seen.add(full);
          files.push({ abs: full, rel: path.relative(absDir, full).replace(/\\/g, '/') });
        }
      }
    }
  }
  return files;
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
    'D1-LAYER(http-domain-dto)': null,
    'D2-TX(tx-handle-leak)': null,
    'D2-ASYNC(bare-goroutine)': null,
    'D2-OUT(http-client-owner)': null,
    'D3-CONTRACT(dto-unexported-embed)': null,
    'D3-CONTRACT(wire-tag-options)': null,
    'D4-GUARD(stream-write-deadline)': null,
  };

  const partialCandidateSets = Object.fromEntries(
    Object.keys(PARTIAL_GUARD_DETECTORS).map((id) => [id, new Set()])
  );

  for (const file of testFiles) {
    const rel = path.relative(absDir, file).replace(/\\/g, '/');
    const raw = fs.readFileSync(file, 'utf8');

    for (const [guardId, detector] of Object.entries(PARTIAL_GUARD_DETECTORS)) {
      if (detector(raw)) {
        partialCandidateSets[guardId].add(rel);
      }
    }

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
      !guards['D1-LAYER(http-domain-dto)'] &&
      /parseHTTPDomainDTOLines|TestHTTPDTOsDoNotExposeDomainStructs|TestServiceHTTPDTOsDoNotExposeDomainStructs/.test(raw)
    ) {
      guards['D1-LAYER(http-domain-dto)'] = rel;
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
      /parseUnexportedWireDTOEmbedLines|TestWireDTOsDoNotEmbedUnexportedStructs|TestOpenAPIDTONoUnexportedEmbeddedStructs|TestHumaDTOsHaveNoUnexportedEmbeddedStructs/.test(raw)
    ) {
      guards['D3-CONTRACT(dto-unexported-embed)'] = rel;
    }

    if (
      !guards['D3-CONTRACT(wire-tag-options)'] &&
      /parseWireHeaderPathQueryTagLines|TestWireHeaderPathQueryTagsHaveNoOptions/.test(raw)
    ) {
      guards['D3-CONTRACT(wire-tag-options)'] = rel;
    }

    if (
      !guards['D4-GUARD(stream-write-deadline)'] &&
      /parseUnresetStreamWriteDeadlineLines|TestStreamWriteDeadlineResetAfterFlush/.test(raw)
    ) {
      guards['D4-GUARD(stream-write-deadline)'] = rel;
    }
  }

  const scriptGaps = [];
  for (const bf of collectBuildAndCIFiles(absDir)) {
    scriptGaps.push(...scanUnguardedGoListInText(bf.rel, fs.readFileSync(bf.abs, 'utf8')));
  }

  const guardCandidates = {};
  for (const [guardId, files] of Object.entries(partialCandidateSets)) {
    if (!guards[guardId] && files.size > 0) {
      guardCandidates[guardId] = [...files].sort();
    }
  }

  const missingGuards = Object.entries(guards)
    .filter(([, file]) => !file)
    .map(([id]) => id);

  const status =
    missingLinters.length === 0 && settingGaps.length === 0 && missingGuards.length === 0 && scriptGaps.length === 0
      ? 'ok'
      : 'drift';

  return {
    targetDir: absDir,
    configFile: configPath ? path.basename(configPath) : null,
    enabledCount: lintInfo ? lintInfo.effectiveLinters.length : 0,
    canonicalCount: canonicalLinters.length,
    missingLinters,
    settingGaps,
    scriptGaps,
    guards,
    guardCandidates,
    missingGuards,
    status,
  };
}

export function loadCanonicalLinters(configFile = baseConfigPath) {
  const parsed = parseGolangciConfig(fs.readFileSync(configFile, 'utf8'));
  return parsed.effectiveLinters;
}

export function isMainModule(argv1 = process.argv[1], metaUrl = import.meta.url) {
  if (!argv1) return false;
  try {
    return pathToFileURL(fs.realpathSync(argv1)).href === metaUrl;
  } catch {
    return pathToFileURL(path.resolve(argv1)).href === metaUrl;
  }
}

if (isMainModule()) {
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
      const candidateSummary = Object.entries(r.guardCandidates || {})
        .map(([id, files]) => `${id}:${files.join(',')}`)
        .join('; ');
      console.log(
        `[${badge}] ${r.targetDir} | linters=${covered}/${r.canonicalCount}${
          r.missingLinters.length ? ` missing=[${r.missingLinters.join(',')}]` : ''
        }${r.settingGaps.length ? ` settings-missing=[${r.settingGaps.join(',')}]` : ''}${
          r.scriptGaps.length ? ` script-gaps=[${r.scriptGaps.join('; ')}]` : ''
        }${
          r.missingGuards.length ? ` L2-ast-missing=[${r.missingGuards.join(',')}]` : ` L2-ast-candidates=${totalGuards}/${totalGuards}`
        }${candidateSummary ? ` L2-ast-partial-candidates=[${candidateSummary}]` : ''}`
      );
    }
  }
  process.exit(hasDrift ? 2 : 0);
}
