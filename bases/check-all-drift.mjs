#!/usr/bin/env node
// check-all-drift.mjs: 0-token multi-repo drift dashboard for bases/<lang>/.
// Usage:
//   node bases/check-all-drift.mjs [--repo <path> ...] [--registry <path>] [--json]
// Reads optional sibling bases/repos.json (gitignored local registry:
//   { "repos": [{ "name": "...", "path": "...", "lang": "go", "modules": ["..."] }] }
// ) or inspects explicit --repo <path> directories directly.
// Exit codes:
//   0: at least one module checked and all targets clean
//   2: all targets resolved/checked cleanly and at least one module has drift
//   1: CLI/registry/config error, empty match (uncovered), missing path/module, unsupported lang, or checker error

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const basesDir = path.dirname(fileURLToPath(import.meta.url));
const defaultGoChecker = path.join(basesDir, 'go', 'check-go-base-drift.mjs');
const defaultRegistry = path.join(basesDir, 'repos.json');

const SKIP_DIRS = new Set([
  '.git',
  '.hg',
  '.svn',
  'node_modules',
  'vendor',
  'testdata',
  '.claude',
  '.worktrees',
  '.turbo',
  '.next',
  '.nuxt',
  '.cache',
  '.venv',
  '__pycache__',
]);

const MAX_DISCOVERY_DEPTH = 16;
const L2_NOTE =
  'L2-name-unmatched means static name-matching found no candidate, not proof of actual absence.';

export function isWithinDir(rootDir, targetPath) {
  const rel = path.relative(rootDir, targetPath);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}

function expandHome(rawPath) {
  if (rawPath === '~') return os.homedir();
  if (rawPath.startsWith('~/') || rawPath.startsWith(`~${path.sep}`)) {
    return path.join(os.homedir(), rawPath.slice(2));
  }
  return rawPath;
}

function resolveUserPath(rawPath, baseDir) {
  return path.resolve(baseDir, expandHome(rawPath));
}

function isRegularFile(filePath) {
  try {
    return fs.lstatSync(filePath).isFile();
  } catch {
    return false;
  }
}

export function parseArgs(argv, cwd = process.cwd()) {
  const explicitRepos = [];
  let asJson = false;
  let registryPath = null;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--json') {
      asJson = true;
      continue;
    }
    if (arg === '--repo' || arg.startsWith('--repo=')) {
      const value = arg === '--repo' ? argv[++i] : arg.slice('--repo='.length);
      if (!value || !value.trim() || value.startsWith('-')) {
        return { error: 'Flag --repo requires a non-empty path value.' };
      }
      explicitRepos.push(resolveUserPath(value.trim(), cwd));
      continue;
    }
    if (arg === '--registry' || arg.startsWith('--registry=')) {
      const value = arg === '--registry' ? argv[++i] : arg.slice('--registry='.length);
      if (!value || !value.trim() || value.startsWith('-')) {
        return { error: 'Flag --registry requires a non-empty path value.' };
      }
      registryPath = resolveUserPath(value.trim(), cwd);
      continue;
    }
    return { error: `Unknown argument: ${arg}` };
  }

  if (explicitRepos.length > 0 && registryPath !== null) {
    return { error: 'Cannot combine --repo and --registry; pass either --repo <dir> or --registry <path>.' };
  }

  return { error: null, asJson, explicitRepos, registryPath };
}

export function discoverGoModules(repoPath, maxDepth = MAX_DISCOVERY_DEPTH, errors = null) {
  let realRoot;
  try {
    const stat = fs.statSync(repoPath);
    if (!stat.isDirectory()) return [];
    realRoot = fs.realpathSync(repoPath);
  } catch (err) {
    if (errors) errors.push({ path: repoPath, message: err.message });
    return [];
  }

  const mods = [];
  const walk = (dir, depth) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (err) {
      if (errors) errors.push({ path: dir, message: err.message });
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));

    let hasGoMod = false;
    const subdirs = [];
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      if (entry.isFile() && entry.name === 'go.mod') {
        hasGoMod = true;
      } else if (entry.isDirectory() && !SKIP_DIRS.has(entry.name)) {
        subdirs.push(path.join(dir, entry.name));
      }
    }

    if (hasGoMod) mods.push(dir);
    if (depth >= maxDepth) return;
    for (const sub of subdirs) {
      walk(sub, depth + 1);
    }
  };

  walk(realRoot, 0);
  return [...new Set(mods)];
}

function makeIssue(name, lang, targetPath, status, summary) {
  return { name, lang, path: targetPath, status, exitCode: 1, summary };
}

function resolveExplicitModule(repoName, realRepo, lang, modSpec) {
  if (typeof modSpec !== 'string' || !modSpec.trim()) {
    return { issue: makeIssue(repoName, lang, realRepo, 'error', 'invalid module entry: expected non-empty string') };
  }
  const trimmed = modSpec.trim();
  const resolved = path.resolve(realRepo, trimmed);
  if (!isWithinDir(realRepo, resolved)) {
    return { issue: makeIssue(repoName, lang, resolved, 'error', `module path escapes repo root: ${trimmed}`) };
  }
  if (!fs.existsSync(resolved)) {
    return { issue: makeIssue(repoName, lang, resolved, 'missing', `module path does not exist: ${trimmed}`) };
  }
  let realMod;
  try {
    realMod = fs.realpathSync(resolved);
  } catch (err) {
    return { issue: makeIssue(repoName, lang, resolved, 'error', `failed to resolve module path: ${err.message}`) };
  }
  if (!isWithinDir(realRepo, realMod)) {
    return { issue: makeIssue(repoName, lang, resolved, 'error', `module symlink escapes repo root: ${trimmed}`) };
  }
  if (!fs.statSync(realMod).isDirectory()) {
    return { issue: makeIssue(repoName, lang, realMod, 'error', `module path is not a directory: ${trimmed}`) };
  }
  if (lang !== 'go') {
    return { issue: makeIssue(repoName, lang, realMod, 'unsupported', `no checker for ${lang}`) };
  }
  if (!isRegularFile(path.join(realMod, 'go.mod'))) {
    return { issue: makeIssue(repoName, lang, realMod, 'missing', 'go.mod not found in module directory') };
  }
  return { target: { name: repoName, lang, path: realMod } };
}

function collectRepoTargets(repoSpec, targets, issues) {
  const { name, lang, resolvedPath, modules } = repoSpec;
  if (!fs.existsSync(resolvedPath)) {
    issues.push(makeIssue(name, lang, resolvedPath, 'missing', 'repo path does not exist'));
    return;
  }
  let stat;
  let realRepo;
  try {
    stat = fs.statSync(resolvedPath);
    realRepo = fs.realpathSync(resolvedPath);
  } catch (err) {
    issues.push(makeIssue(name, lang, resolvedPath, 'error', `cannot access repo path: ${err.message}`));
    return;
  }
  if (!stat.isDirectory()) {
    issues.push(makeIssue(name, lang, realRepo, 'error', 'repo path is not a directory'));
    return;
  }

  if (modules !== undefined) {
    if (!Array.isArray(modules)) {
      issues.push(makeIssue(name, lang, realRepo, 'error', 'invalid registry entry: modules must be an array'));
      return;
    }
    if (modules.length === 0) {
      issues.push(makeIssue(name, lang, realRepo, 'error', 'invalid registry entry: modules must not be empty'));
      return;
    }
    for (const modSpec of modules) {
      const res = resolveExplicitModule(name, realRepo, lang, modSpec);
      if (res.issue) issues.push(res.issue);
      else targets.push(res.target);
    }
    return;
  }

  if (lang !== 'go') {
    issues.push(makeIssue(name, lang, realRepo, 'unsupported', `no checker for ${lang}`));
    return;
  }

  const scanErrors = [];
  const discovered = discoverGoModules(realRepo, MAX_DISCOVERY_DEPTH, scanErrors);
  for (const scanErr of scanErrors) {
    issues.push(makeIssue(name, lang, scanErr.path, 'error', `cannot read directory: ${scanErr.message}`));
  }
  if (discovered.length === 0) {
    if (scanErrors.length === 0) {
      issues.push(makeIssue(name, lang, realRepo, 'uncovered', 'no Go modules discovered (empty match)'));
    }
    return;
  }
  for (const mod of discovered) {
    targets.push({ name, lang, path: mod });
  }
}

function loadRegistryRepos(registryPath) {
  if (!fs.existsSync(registryPath)) {
    return {
      error: `No --repo supplied and no bases/repos.json found (${registryPath}). Pass --repo <dir> or create bases/repos.json.`,
    };
  }
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
  } catch (err) {
    return { error: `Invalid registry JSON (${registryPath}): ${err.message}` };
  }
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.repos)) {
    return { error: `Invalid registry schema (${registryPath}): expected { "repos": [...] }.` };
  }
  if (parsed.repos.length === 0) {
    return { error: `Registry has no repos (${registryPath}).` };
  }
  return { error: null, repos: parsed.repos, registryDir: path.dirname(path.resolve(registryPath)) };
}

function previewList(items, limit) {
  if (items.length <= limit) return items.join(',');
  return `${items.slice(0, limit).join(',')},+${items.length - limit} more`;
}

export function formatGoCheckerSummary(rawStdout, rawStderr = '') {
  const stdout = (rawStdout || '').trim();
  if (stdout) {
    try {
      const parsed = JSON.parse(stdout);
      const item = Array.isArray(parsed?.results) ? parsed.results[0] : null;
      if (item && typeof item === 'object') {
        const parts = [];
        if (typeof item.canonicalCount === 'number' && Array.isArray(item.missingLinters)) {
          const covered = item.canonicalCount - item.missingLinters.length;
          parts.push(`linters=${covered}/${item.canonicalCount}`);
          if (item.missingLinters.length > 0) {
            parts.push(`missing-linters(${item.missingLinters.length})=[${previewList(item.missingLinters, 6)}]`);
          }
        }
        if (Array.isArray(item.settingGaps) && item.settingGaps.length > 0) {
          parts.push(`settings-gaps=[${previewList(item.settingGaps, 4)}]`);
        }
        if (Array.isArray(item.scriptGaps) && item.scriptGaps.length > 0) {
          parts.push(`script-gaps(${item.scriptGaps.length})=[${previewList(item.scriptGaps, 3)}]`);
        }
        const unmatchedL2 =
          item.unmatchedGuards ?? item.unmatchedGuardCandidates ?? item.missingGuards ?? [];
        const totalGuards = item.guards && typeof item.guards === 'object' ? Object.keys(item.guards).length : 0;
        if (Array.isArray(unmatchedL2) && unmatchedL2.length > 0) {
          const denom = totalGuards || unmatchedL2.length;
          parts.push(`L2-name-unmatched(${unmatchedL2.length}/${denom})=[${previewList(unmatchedL2, 4)}]`);
        } else if (totalGuards > 0) {
          parts.push(`L2-name-matched=${totalGuards}/${totalGuards}`);
        }
        for (const [id, paths] of Object.entries(item.guardCandidates ?? {})) {
          if (Array.isArray(paths) && paths.length) parts.push(`partial ${id}=[${paths.join(', ')}]`);
        }
        if (parts.length > 0) return parts.join(' | ');
      }
    } catch {
      // Fall through to plain-text formatting.
    }
  }
  const combined = `${rawStdout || ''}\n${rawStderr || ''}`
    .replace(/\bL2-ast-missing=/g, 'L2-name-unmatched=')
    .trim();
  const lines = combined.split(/\r?\n/).filter(Boolean);
  return lines.slice(-3).join(' | ').slice(0, 320) || 'no output';
}

function parseAndValidateGoCheckerResult(rawStdout, expectedTargetPath, expectedCode) {
  const stdout = (rawStdout || '').trim();
  if (!stdout) {
    return { error: `invalid go checker output: empty stdout (exit ${expectedCode})` };
  }
  let parsed;
  try {
    parsed = JSON.parse(stdout);
  } catch (err) {
    return { error: `invalid go checker JSON: ${err.message}` };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { error: 'invalid go checker JSON: expected object' };
  }
  if (typeof parsed.hasDrift !== 'boolean') {
    return { error: 'invalid go checker JSON: missing boolean hasDrift' };
  }
  if (!Array.isArray(parsed.results) || parsed.results.length !== 1) {
    return { error: 'invalid go checker JSON: expected results array with 1 entry' };
  }
  const item = parsed.results[0];
  if (!item || typeof item !== 'object' || Array.isArray(item)) {
    return { error: 'invalid go checker JSON: invalid result item' };
  }
  if (typeof item.targetDir !== 'string' || !item.targetDir.trim()) {
    return { error: 'invalid go checker JSON: missing targetDir' };
  }
  if (item.status !== 'ok' && item.status !== 'drift') {
    return { error: `invalid go checker JSON: unexpected status ${JSON.stringify(item.status)}` };
  }
  if (typeof item.canonicalCount !== 'number' || !Array.isArray(item.missingLinters)) {
    return { error: 'invalid go checker JSON: missing canonicalCount or missingLinters' };
  }

  let actualTarget = path.resolve(item.targetDir);
  try {
    actualTarget = fs.realpathSync(actualTarget);
  } catch {
    // Keep resolved path for comparison.
  }
  if (actualTarget !== expectedTargetPath) {
    return {
      error: `go checker target mismatch: expected ${expectedTargetPath}, got ${item.targetDir}`,
    };
  }

  const expectDrift = expectedCode === 2;
  const expectedStatus = expectDrift ? 'drift' : 'ok';
  if (parsed.hasDrift !== expectDrift || item.status !== expectedStatus) {
    return {
      error: `go checker status mismatch: exit=${expectedCode}, hasDrift=${parsed.hasDrift}, status=${item.status}`,
    };
  }

  return { error: null, item };
}

function runGoTarget(target, goCheckerPath) {
  let checkerStat;
  try {
    checkerStat = fs.statSync(goCheckerPath);
  } catch {
    return makeIssue(target.name, target.lang, target.path, 'error', `go checker not found: ${goCheckerPath}`);
  }
  if (!checkerStat.isFile()) {
    return makeIssue(target.name, target.lang, target.path, 'error', `go checker is not a regular file: ${goCheckerPath}`);
  }
  try {
    const out = execFileSync(process.execPath, [goCheckerPath, target.path, '--json'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 60_000,
    });
    const validated = parseAndValidateGoCheckerResult(out, target.path, 0);
    if (validated.error) {
      return makeIssue(target.name, target.lang, target.path, 'error', validated.error);
    }
    return {
      ...target,
      status: 'clean',
      exitCode: 0,
      summary: formatGoCheckerSummary(out) || 'clean',
    };
  } catch (err) {
    if (err.signal) {
      return makeIssue(target.name, target.lang, target.path, 'error', `checker killed by signal ${err.signal}`);
    }
    const code = typeof err.status === 'number' ? err.status : 1;
    if (code === 2) {
      const validated = parseAndValidateGoCheckerResult(err.stdout, target.path, 2);
      if (validated.error) {
        return makeIssue(target.name, target.lang, target.path, 'error', validated.error);
      }
      return {
        ...target,
        status: 'drift',
        exitCode: 2,
        summary: formatGoCheckerSummary(err.stdout, err.stderr),
      };
    }
    return makeIssue(
      target.name,
      target.lang,
      target.path,
      'error',
      formatGoCheckerSummary(err.stdout, err.stderr || err.message)
    );
  }
}

function buildReport(results, configError = null) {
  const counts = { clean: 0, drift: 0, missing: 0, unsupported: 0, uncovered: 0, error: 0 };
  for (const r of results) {
    if (Object.prototype.hasOwnProperty.call(counts, r.status)) {
      counts[r.status]++;
    } else {
      counts.error++;
    }
  }
  const checked = counts.clean + counts.drift;
  const hasDrift = counts.drift > 0;
  const hasError =
    Boolean(configError) ||
    checked === 0 ||
    counts.missing > 0 ||
    counts.unsupported > 0 ||
    counts.uncovered > 0 ||
    counts.error > 0;
  const exitCode = hasError ? 1 : hasDrift ? 2 : 0;

  return {
    exitCode,
    checked,
    clean: counts.clean,
    drift: counts.drift,
    missing: counts.missing,
    unsupported: counts.unsupported,
    uncovered: counts.uncovered,
    errors: counts.error,
    total: results.length,
    hasDrift,
    hasError,
    configError,
    l2Note: L2_NOTE,
    results,
  };
}

export function runDriftCheck({
  argv = [],
  cwd = process.cwd(),
  defaultRegistryPath = defaultRegistry,
  goCheckerPath = defaultGoChecker,
} = {}) {
  const parsed = parseArgs(argv, cwd);
  if (parsed.error) {
    return { asJson: argv.includes('--json'), report: buildReport([], parsed.error) };
  }

  const rawTargets = [];
  const rawIssues = [];

  if (parsed.explicitRepos.length > 0) {
    const seenInputPaths = new Set();
    for (const resolvedPath of parsed.explicitRepos) {
      if (seenInputPaths.has(resolvedPath)) continue;
      seenInputPaths.add(resolvedPath);
      collectRepoTargets(
        { name: path.basename(resolvedPath), lang: 'go', resolvedPath, modules: undefined },
        rawTargets,
        rawIssues
      );
    }
  } else {
    const regPath = parsed.registryPath || defaultRegistryPath;
    const loaded = loadRegistryRepos(regPath);
    if (loaded.error) {
      return { asJson: parsed.asJson, report: buildReport([], loaded.error) };
    }
    for (const entry of loaded.repos) {
      if (!entry || typeof entry !== 'object' || typeof entry.path !== 'string' || !entry.path.trim()) {
        rawIssues.push(makeIssue('(invalid)', 'unknown', regPath, 'error', 'invalid registry entry: missing path'));
        continue;
      }
      const lang = entry.lang === undefined ? 'go' : entry.lang;
      if (typeof lang !== 'string' || !lang.trim()) {
        rawIssues.push(makeIssue(entry.name || path.basename(entry.path), 'unknown', entry.path, 'error', 'invalid registry entry: invalid lang'));
        continue;
      }
      const resolvedPath = resolveUserPath(entry.path.trim(), loaded.registryDir);
      const name = typeof entry.name === 'string' && entry.name.trim() ? entry.name.trim() : path.basename(resolvedPath);
      collectRepoTargets(
        { name, lang: lang.trim(), resolvedPath, modules: entry.modules },
        rawTargets,
        rawIssues
      );
    }
  }

  const dedupedTargets = [];
  const seenTargets = new Set();
  for (const t of rawTargets) {
    const key = `${t.lang}\0${t.path}`;
    if (seenTargets.has(key)) continue;
    seenTargets.add(key);
    dedupedTargets.push(t);
  }

  const results = [];
  const seenIssues = new Set();
  for (const issue of rawIssues) {
    const key = `${issue.status}\0${issue.lang}\0${issue.path}\0${issue.summary}`;
    if (seenIssues.has(key)) continue;
    seenIssues.add(key);
    results.push(issue);
  }

  for (const target of dedupedTargets) {
    if (target.lang !== 'go') {
      results.push(makeIssue(target.name, target.lang, target.path, 'unsupported', `no checker for ${target.lang}`));
      continue;
    }
    results.push(runGoTarget(target, goCheckerPath));
  }

  return { asJson: parsed.asJson, report: buildReport(results, null) };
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
  const { asJson, report } = runDriftCheck({ argv: process.argv.slice(2) });
  if (asJson) {
    console.log(JSON.stringify(report, null, 2));
  } else if (report.configError) {
    console.error(`Error: ${report.configError}`);
  } else {
    console.log('| Repo | Lang | Module | Status | Summary |');
    console.log('|---|---|---|---|---|');
    for (const r of report.results) {
      console.log(`| ${r.name} | ${r.lang} | ${r.path} | **${r.status}** | ${r.summary.replace(/\|/g, '/')} |`);
    }
    console.log(
      `\nSummary: checked=${report.checked} (clean=${report.clean}, drift=${report.drift}), ` +
        `missing=${report.missing}, unsupported=${report.unsupported}, uncovered=${report.uncovered}, errors=${report.errors}`
    );
    if (report.results.some((r) => r.summary.includes('L2-name-unmatched'))) {
      console.log(`Note: ${report.l2Note}`);
    }
  }
  process.exit(report.exitCode);
}
