import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  discoverGoModules,
  formatGoCheckerSummary,
  isWithinDir,
  parseArgs,
  runDriftCheck,
} from './check-all-drift.mjs';

const basesDir = path.dirname(fileURLToPath(import.meta.url));
const cliPath = path.join(basesDir, 'check-all-drift.mjs');
const goBaseDir = path.join(basesDir, 'go');

function withTempDir(prefix, fn) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  try {
    return fn(tmp);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function writeGoMod(dir, modName = 'example.com/test') {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'go.mod'), `module ${modName}\n\ngo 1.24\n`, 'utf8');
}

function populateCleanGoModule(dir) {
  writeGoMod(dir, 'example.com/clean');
  fs.copyFileSync(path.join(goBaseDir, 'golangci.base.yml'), path.join(dir, '.golangci.yml'));
  const archDir = path.join(dir, 'internal', 'archtest');
  fs.mkdirSync(archDir, { recursive: true });
  for (const tmpl of fs.readdirSync(path.join(goBaseDir, 'archtest'))) {
    if (!tmpl.endsWith('.go.tmpl')) continue;
    fs.copyFileSync(
      path.join(goBaseDir, 'archtest', tmpl),
      path.join(archDir, tmpl.replace(/\.tmpl$/, ''))
    );
  }
}

function runCli(args, cwd = basesDir) {
  try {
    const stdout = execFileSync(process.execPath, [cliPath, ...args], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { status: 0, stdout, stderr: '' };
  } catch (err) {
    return {
      status: typeof err.status === 'number' ? err.status : 1,
      stdout: err.stdout || '',
      stderr: err.stderr || '',
    };
  }
}

test('fail-closed: missing, malformed, or empty registry without --repo exits 1 (never 0)', () => {
  withTempDir('drift-reg-', (tmp) => {
    const missingReg = path.join(tmp, 'repos.json');
    const rMissing = runDriftCheck({ argv: ['--json'], defaultRegistryPath: missingReg });
    assert.equal(rMissing.report.exitCode, 1);
    assert.equal(rMissing.report.checked, 0);
    assert.equal(rMissing.report.hasError, true);
    assert.match(rMissing.report.configError, /No --repo supplied/);

    const badJsonReg = path.join(tmp, 'bad.json');
    fs.writeFileSync(badJsonReg, '{not valid json', 'utf8');
    const rBad = runDriftCheck({ argv: ['--registry', badJsonReg, '--json'] });
    assert.equal(rBad.report.exitCode, 1);
    assert.equal(rBad.report.hasError, true);
    assert.match(rBad.report.configError, /Invalid registry JSON/);

    const emptyReg = path.join(tmp, 'empty.json');
    fs.writeFileSync(emptyReg, JSON.stringify({ repos: [] }), 'utf8');
    const rEmpty = runDriftCheck({ argv: ['--registry', emptyReg, '--json'] });
    assert.equal(rEmpty.report.exitCode, 1);
    assert.equal(rEmpty.report.hasError, true);
    assert.match(rEmpty.report.configError, /no repos/i);

    // Real CLI subprocess check
    const cliRes = runCli(['--registry', missingReg, '--json']);
    assert.equal(cliRes.status, 1);
    const parsed = JSON.parse(cliRes.stdout);
    assert.equal(parsed.exitCode, 1);
    assert.equal(parsed.checked, 0);
    assert.equal(parsed.hasError, true);
  });
});

test('fail-closed: invalid CLI flags fail with exit 1', () => {
  assert.ok(parseArgs(['--unknown']).error);
  assert.ok(parseArgs(['--repo']).error);
  assert.ok(parseArgs(['--repo', '--json']).error);
  assert.ok(parseArgs(['--registry']).error);

  const res = runDriftCheck({ argv: ['--repo', '--json'] });
  assert.equal(res.report.exitCode, 1);
  assert.equal(res.report.hasError, true);
});

test('fail-closed: empty-match repo (no go.mod) reports uncovered and exits 1', () => {
  withTempDir('drift-empty-', (tmp) => {
    fs.mkdirSync(path.join(tmp, 'docs'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'README.md'), '# empty\n', 'utf8');

    const { report } = runDriftCheck({ argv: ['--repo', tmp, '--json'] });
    assert.equal(report.exitCode, 1);
    assert.equal(report.checked, 0);
    assert.equal(report.uncovered, 1);
    assert.equal(report.hasError, true);
    assert.equal(report.results[0].status, 'uncovered');
  });
});

test('discoverGoModules finds nested modules (server/kernel, tools) and skips ignored dirs & symlinks', () => {
  withTempDir('drift-discover-', (tmp) => {
    const repo = path.join(tmp, 'repo');
    const outside = path.join(tmp, 'outside-repo');
    writeGoMod(path.join(repo, 'server'), 'example.com/server');
    writeGoMod(path.join(repo, 'server', 'kernel'), 'example.com/server/kernel');
    writeGoMod(path.join(repo, 'tools'), 'example.com/tools');
    writeGoMod(path.join(repo, 'tools', 'kube'), 'example.com/tools/kube');

    // Directories that MUST be skipped
    for (const skipped of ['.git', 'node_modules', 'vendor', 'testdata', '.claude/worktrees/feat', '.worktrees/wt']) {
      writeGoMod(path.join(repo, skipped, 'ignored'), 'example.com/ignored');
    }

    // Symlinked directory pointing outside repo MUST be skipped
    writeGoMod(outside, 'example.com/outside');
    fs.symlinkSync(outside, path.join(repo, 'linked-outside'));

    // Symlinked go.mod file MUST be skipped
    const linkModDir = path.join(repo, 'symlink-gomod');
    fs.mkdirSync(linkModDir, { recursive: true });
    fs.symlinkSync(path.join(outside, 'go.mod'), path.join(linkModDir, 'go.mod'));

    const found = discoverGoModules(repo);
    const rels = found.map((p) => path.relative(fs.realpathSync(repo), p)).sort();
    assert.deepEqual(rels, ['server', 'server/kernel', 'tools', 'tools/kube']);
  });
});

test('supports repeated --repo, multi-repo deduplication, and relative --repo against cwd', () => {
  withTempDir('drift-dedup-', (tmp) => {
    const repoA = path.join(tmp, 'repo-a');
    const repoB = path.join(tmp, 'repo-b');
    populateCleanGoModule(path.join(repoA, 'server'));
    populateCleanGoModule(path.join(repoB, 'tools'));

    const symlinkA = path.join(tmp, 'repo-a-link');
    fs.symlinkSync(repoA, symlinkA);

    const { report } = runDriftCheck({
      argv: [
        '--repo', 'repo-a',
        '--repo', path.join(tmp, 'repo-a') + path.sep,
        '--repo', symlinkA,
        '--repo', path.join(repoA, 'server'),
        '--repo=repo-b',
        '--json',
      ],
      cwd: tmp,
    });

    assert.equal(report.exitCode, 0);
    assert.equal(report.checked, 2);
    assert.equal(report.clean, 2);
    assert.equal(report.total, 2);
    assert.equal(report.hasDrift, false);
    assert.equal(report.hasError, false);
  });
});

test('repos.json resolves relative paths from registry dir, supports explicit modules, and blocks repo escape', () => {
  withTempDir('drift-reg-paths-', (tmp) => {
    const regDir = path.join(tmp, 'config');
    const repo = path.join(tmp, 'workspace', 'svc');
    const outside = path.join(tmp, 'workspace', 'outside');
    fs.mkdirSync(regDir, { recursive: true });
    populateCleanGoModule(path.join(repo, 'server'));
    populateCleanGoModule(outside);

    // Symlink inside repo escaping to outside
    fs.symlinkSync(outside, path.join(repo, 'escape-link'));

    // Valid relative registry entry (invoked from a completely different cwd)
    const validReg = path.join(regDir, 'repos.json');
    fs.writeFileSync(
      validReg,
      JSON.stringify({
        repos: [{ name: 'svc', path: '../workspace/svc', lang: 'go', modules: ['server'] }],
      }),
      'utf8'
    );
    const validRes = runDriftCheck({ argv: ['--registry', validReg], cwd: os.tmpdir() });
    assert.equal(validRes.report.exitCode, 0);
    assert.equal(validRes.report.checked, 1);
    assert.equal(validRes.report.clean, 1);

    // Escape attempts: .. traversal, absolute outside path, and symlink escape
    const escapeReg = path.join(regDir, 'escape.json');
    fs.writeFileSync(
      escapeReg,
      JSON.stringify({
        repos: [
          {
            name: 'svc',
            path: '../workspace/svc',
            lang: 'go',
            modules: ['../outside', outside, 'escape-link', 'nonexistent'],
          },
        ],
      }),
      'utf8'
    );
    const escRes = runDriftCheck({ argv: ['--registry', escapeReg], cwd: os.tmpdir() });
    assert.equal(escRes.report.exitCode, 1);
    assert.equal(escRes.report.checked, 0);
    assert.equal(escRes.report.errors, 3);
    assert.equal(escRes.report.missing, 1);
    assert.equal(escRes.report.hasError, true);

    // isWithinDir edge cases (sibling prefix & ..foo inside root)
    assert.equal(isWithinDir('/a/repo', '/a/repo'), true);
    assert.equal(isWithinDir('/a/repo', '/a/repo/sub'), true);
    assert.equal(isWithinDir('/a/repo', '/a/repo/..hidden'), true);
    assert.equal(isWithinDir('/a/repo', '/a/repo2'), false);
    assert.equal(isWithinDir('/a/repo', '/a/outside'), false);
  });
});

test('fail-closed: unknown language, missing module go.mod, and subprocess errors exit 1', () => {
  withTempDir('drift-errors-', (tmp) => {
    const repo = path.join(tmp, 'repo');
    fs.mkdirSync(path.join(repo, 'no-gomod'), { recursive: true });
    writeGoMod(path.join(repo, 'mod-a'));

    // Unknown language + missing go.mod
    const regPath = path.join(tmp, 'repos.json');
    fs.writeFileSync(
      regPath,
      JSON.stringify({
        repos: [
          { name: 'rust-svc', path: repo, lang: 'rust' },
          { name: 'bad-go', path: repo, lang: 'go', modules: ['no-gomod'] },
        ],
      }),
      'utf8'
    );
    const r1 = runDriftCheck({ argv: ['--registry', regPath] });
    assert.equal(r1.report.exitCode, 1);
    assert.equal(r1.report.checked, 0);
    assert.equal(r1.report.unsupported, 1);
    assert.equal(r1.report.missing, 1);
    assert.equal(r1.report.hasError, true);

    // Subprocess crash (exit 1)
    const crashChecker = path.join(tmp, 'crash-checker.mjs');
    fs.writeFileSync(crashChecker, 'console.error("boom"); process.exit(1);\n', 'utf8');
    const rCrash = runDriftCheck({ argv: ['--repo', repo], goCheckerPath: crashChecker });
    assert.equal(rCrash.report.exitCode, 1);
    assert.equal(rCrash.report.checked, 0);
    assert.equal(rCrash.report.errors, 1);
    assert.equal(rCrash.report.results[0].status, 'error');
    assert.match(rCrash.report.results[0].summary, /boom/);

    // Subprocess killed by signal
    const sigChecker = path.join(tmp, 'sig-checker.mjs');
    fs.writeFileSync(sigChecker, 'process.kill(process.pid, "SIGTERM");\n', 'utf8');
    const rSig = runDriftCheck({ argv: ['--repo', repo], goCheckerPath: sigChecker });
    assert.equal(rSig.report.exitCode, 1);
    assert.equal(rSig.report.checked, 0);
    assert.equal(rSig.report.errors, 1);
    assert.match(rSig.report.results[0].summary, /SIGTERM/);

    // Missing checker binary/script
    const rNoChecker = runDriftCheck({
      argv: ['--repo', repo],
      goCheckerPath: path.join(tmp, 'does-not-exist.mjs'),
    });
    assert.equal(rNoChecker.report.exitCode, 1);
    assert.equal(rNoChecker.report.errors, 1);
  });
});

test('drift exits 2, formats L2 as name-unmatched (not actual missing), and mixed drift+missing exits 1', () => {
  withTempDir('drift-status-', (tmp) => {
    const cleanRepo = path.join(tmp, 'clean-repo');
    const driftRepo = path.join(tmp, 'drift-repo');
    populateCleanGoModule(cleanRepo);
    writeGoMod(driftRepo, 'example.com/drift');
    fs.writeFileSync(
      path.join(driftRepo, '.golangci.yml'),
      'version: "2"\nlinters:\n  default: standard\n',
      'utf8'
    );

    // Pure drift -> exit 2
    const driftCli = runCli(['--repo', driftRepo, '--json']);
    assert.equal(driftCli.status, 2);
    const driftJson = JSON.parse(driftCli.stdout);
    assert.equal(driftJson.exitCode, 2);
    assert.equal(driftJson.checked, 1);
    assert.equal(driftJson.drift, 1);
    assert.equal(driftJson.hasDrift, true);
    assert.equal(driftJson.hasError, false);
    assert.match(driftJson.results[0].summary, /L2-name-unmatched\(\d+\/\d+\)=\[/);
    assert.doesNotMatch(driftJson.results[0].summary, /L2-ast-missing=/);

    // Plain-text fallback also rewrites L2-ast-missing=
    const fallback = formatGoCheckerSummary('[DRIFT] /x | linters=5/23 L2-ast-missing=[D1-BOUND(module-boundary)]');
    assert.match(fallback, /L2-name-unmatched=\[/);
    assert.doesNotMatch(fallback, /L2-ast-missing=/);

    // Mixed clean + drift + missing -> exit 1 (error takes precedence over drift)
    const missingRepo = path.join(tmp, 'does-not-exist');
    const mixedCli = runCli(['--repo', cleanRepo, '--repo', driftRepo, '--repo', missingRepo, '--json']);
    assert.equal(mixedCli.status, 1);
    const mixedJson = JSON.parse(mixedCli.stdout);
    assert.equal(mixedJson.checked, 2);
    assert.equal(mixedJson.clean, 1);
    assert.equal(mixedJson.drift, 1);
    assert.equal(mixedJson.missing, 1);
    assert.equal(mixedJson.hasDrift, true);
    assert.equal(mixedJson.hasError, true);
  });
});

test('fail-closed: unreadable subdirectory (EACCES) during scan records error and exits 1', (t) => {
  if (typeof process.getuid === 'function' && process.getuid() === 0) {
    t.skip('chmod 000 does not trigger EACCES for root');
    return;
  }
  withTempDir('drift-eacces-', (tmp) => {
    const repo = path.join(tmp, 'repo');
    const locked = path.join(repo, 'locked');
    populateCleanGoModule(path.join(repo, 'mod'));
    fs.mkdirSync(locked, { recursive: true });
    fs.chmodSync(locked, 0o000);
    try {
      const { report } = runDriftCheck({ argv: ['--repo', repo, '--json'] });
      assert.equal(report.exitCode, 1);
      assert.equal(report.hasError, true);
      assert.equal(report.errors, 1);
      assert.equal(report.clean, 1);
      const errItem = report.results.find((r) => r.status === 'error');
      assert.ok(errItem);
      assert.equal(errItem.path, fs.realpathSync(locked));
      assert.equal(errItem.exitCode, 1);
      assert.match(errItem.summary, /cannot read directory/i);
    } finally {
      fs.chmodSync(locked, 0o700);
    }
  });
});

test('fail-closed: duplicate repo path validates modules before deduping final targets', () => {
  withTempDir('drift-dup-invalid-', (tmp) => {
    const repo = path.join(tmp, 'repo');
    populateCleanGoModule(path.join(repo, 'server'));
    const regPath = path.join(tmp, 'repos.json');
    fs.writeFileSync(
      regPath,
      JSON.stringify({
        repos: [
          { name: 'ok', path: repo, lang: 'go' },
          { name: 'bad', path: repo, lang: 'go', modules: 'bad' },
        ],
      }),
      'utf8'
    );

    const { report } = runDriftCheck({ argv: ['--registry', regPath, '--json'] });
    assert.equal(report.exitCode, 1);
    assert.equal(report.hasError, true);
    assert.equal(report.errors, 1);
    assert.equal(report.clean, 1);
    const errItem = report.results.find((r) => r.status === 'error');
    assert.ok(errItem);
    assert.equal(errItem.exitCode, 1);
    assert.match(errItem.summary, /modules must be an array/);
  });
});

test('fail-closed: goCheckerPath=/dev/null, empty output, target mismatch, and status/exit mismatch exit 1', () => {
  withTempDir('drift-bad-checker-', (tmp) => {
    const repo = path.join(tmp, 'repo');
    populateCleanGoModule(repo);

    // /dev/null -> never clean
    const rDevNull = runDriftCheck({ argv: ['--repo', repo], goCheckerPath: '/dev/null' });
    assert.equal(rDevNull.report.exitCode, 1);
    assert.equal(rDevNull.report.clean, 0);
    assert.equal(rDevNull.report.errors, 1);
    assert.equal(rDevNull.report.results[0].status, 'error');
    assert.equal(rDevNull.report.results[0].exitCode, 1);

    // Empty regular file exiting 0 -> error, exit 1
    const emptyChecker = path.join(tmp, 'empty-checker.mjs');
    fs.writeFileSync(emptyChecker, '', 'utf8');
    const rEmpty = runDriftCheck({ argv: ['--repo', repo], goCheckerPath: emptyChecker });
    assert.equal(rEmpty.report.exitCode, 1);
    assert.equal(rEmpty.report.clean, 0);
    assert.equal(rEmpty.report.errors, 1);
    assert.match(rEmpty.report.results[0].summary, /empty stdout/);

    // Target mismatch on exit 0 -> error, exit 1
    const wrongTargetChecker = path.join(tmp, 'wrong-target.mjs');
    fs.writeFileSync(
      wrongTargetChecker,
      `console.log(JSON.stringify({ hasDrift: false, results: [{ targetDir: "/other/dir", status: "ok", canonicalCount: 1, missingLinters: [] }] }));\n`,
      'utf8'
    );
    const rWrongTarget = runDriftCheck({ argv: ['--repo', repo], goCheckerPath: wrongTargetChecker });
    assert.equal(rWrongTarget.report.exitCode, 1);
    assert.equal(rWrongTarget.report.clean, 0);
    assert.equal(rWrongTarget.report.errors, 1);
    assert.match(rWrongTarget.report.results[0].summary, /target mismatch/);

    // Status/exit mismatch (exit 0 but hasDrift:true / status:'drift') -> error, exit 1
    const mismatch0Checker = path.join(tmp, 'mismatch-0.mjs');
    fs.writeFileSync(
      mismatch0Checker,
      `console.log(JSON.stringify({ hasDrift: true, results: [{ targetDir: process.argv[2], status: "drift", canonicalCount: 1, missingLinters: ["a"] }] }));\n`,
      'utf8'
    );
    const rMismatch0 = runDriftCheck({ argv: ['--repo', repo], goCheckerPath: mismatch0Checker });
    assert.equal(rMismatch0.report.exitCode, 1);
    assert.equal(rMismatch0.report.clean, 0);
    assert.equal(rMismatch0.report.errors, 1);
    assert.match(rMismatch0.report.results[0].summary, /status mismatch/);

    // Status/exit mismatch (exit 2 with empty/non-JSON output) -> error, exit 1 (not drift)
    const badExit2Checker = path.join(tmp, 'bad-exit2.mjs');
    fs.writeFileSync(badExit2Checker, 'console.error("bad flag"); process.exit(2);\n', 'utf8');
    const rBadExit2 = runDriftCheck({ argv: ['--repo', repo], goCheckerPath: badExit2Checker });
    assert.equal(rBadExit2.report.exitCode, 1);
    assert.equal(rBadExit2.report.drift, 0);
    assert.equal(rBadExit2.report.errors, 1);
    assert.equal(rBadExit2.report.results[0].status, 'error');
    assert.equal(rBadExit2.report.results[0].exitCode, 1);
  });
});

test('fail-closed: --repo + --registry conflict, empty modules array, and symlinked Go checker path', () => {
  withTempDir('drift-carbon-', (tmp) => {
    const repo = path.join(tmp, 'repo');
    fs.mkdirSync(repo, { recursive: true });
    fs.writeFileSync(path.join(repo, 'go.mod'), 'module example.com/r\n\ngo 1.24\n', 'utf8');

    // 1) Combining --registry and --repo fails closed with exit 1
    const rConflict = runDriftCheck({
      argv: ['--registry', path.join(tmp, 'does-not-exist.json'), '--repo', repo],
    });
    assert.equal(rConflict.report.exitCode, 1);
    assert.equal(rConflict.report.hasError, true);
    assert.match(rConflict.report.configError, /Cannot combine --repo and --registry/);

    // 2) Explicit empty modules: [] fails closed with exit 1 instead of falling back to auto-discovery
    const regEmptyMods = path.join(tmp, 'empty-mods.json');
    fs.writeFileSync(regEmptyMods, JSON.stringify({ repos: [{ name: 'r', path: repo, modules: [] }] }), 'utf8');
    const rEmptyMods = runDriftCheck({ argv: ['--registry', regEmptyMods] });
    assert.equal(rEmptyMods.report.exitCode, 1);
    assert.equal(rEmptyMods.report.clean, 0);
    assert.equal(rEmptyMods.report.errors, 1);
    assert.match(rEmptyMods.report.results[0].summary, /modules must not be empty/);

    // 3) Symlinked Go checker path with spaces executes real Go checker and reports drift (exit 2), never clean
    const realGoDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'go');
    const symlinkGoDir = path.join(tmp, 'linked go checker');
    fs.symlinkSync(realGoDir, symlinkGoDir);
    const rSymlinkChecker = runDriftCheck({
      argv: ['--repo', repo],
      goCheckerPath: path.join(symlinkGoDir, 'check-go-base-drift.mjs'),
    });
    assert.equal(rSymlinkChecker.report.exitCode, 2);
    assert.equal(rSymlinkChecker.report.clean, 0);
    assert.equal(rSymlinkChecker.report.drift, 1);
    assert.equal(rSymlinkChecker.report.errors, 0);
  });
});
