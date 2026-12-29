import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const AIRLOCK = path.join(__dirname, 'airlock.mjs');

function runAirlock(args) {
  try {
    const out = execFileSync(process.execPath, [AIRLOCK, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { status: 0, out };
  } catch (err) {
    return { status: err.status ?? 1, out: `${err.stdout || ''}${err.stderr || ''}` };
  }
}

function makeTempRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'airlock-test-'));
  execFileSync('git', ['init', '-q', dir]);
  execFileSync('git', ['-C', dir, 'config', 'user.email', 'test@example.com']);
  execFileSync('git', ['-C', dir, 'config', 'user.name', 'Test']);
  return dir;
}

test('parses Chinese status, numbered post-deploy ops, and legacy contract items', () => {
  const dir = makeTempRepo();
  try {
    const r105 = path.join(dir, 'docs', 'src', 'contributing', 'releases', '1.0.5');
    const r106 = path.join(dir, 'docs', 'src', 'contributing', 'releases', '1.0.6');
    fs.mkdirSync(r105, { recursive: true });
    fs.mkdirSync(r106, { recursive: true });

    fs.writeFileSync(
      path.join(r105, 'index.md'),
      `# 1.0.5 上线手册\n\n## 上线状态\n\n| 环境 | 状态 | 日期 | 执行人 | 依据 |\n| --- | --- | --- | --- | --- |\n| 测试环境 | 已完成 | 2026-12-18 | op | ok |\n| 生产 | 已完成 | 2026-12-18 | op | ok |\n\n## 后续事项\n\n- [ ] v1.0.6 生产：删除回填临时表\n- [ ] @维护窗口 生产：低峰执行 VACUUM FULL\n`
    );
    fs.writeFileSync(
      path.join(r106, 'index.md'),
      `# 1.0.6 上线手册\n\n## 上线状态\n\n| 环境 | 状态 | 日期 | 执行人 | 依据 |\n| --- | --- | --- | --- | --- |\n| 测试环境 | 未开始 | | | |\n| 生产 | 未开始 | | | |\n\n## 本版步骤\n\n1. 后端上线后更新配置。\n2. 低峰期压缩存量文档。\n`
    );

    const pre = runAirlock(['--root', dir, '--version', 'v1.0.6', '--env', 'prod', '--phase', 'pre', '--brief']);
    assert.equal(pre.status, 0);
    assert.match(pre.out, /\(prod=pending, test=pending\)/);
    assert.match(pre.out, /\[DUE from v1\.0\.5\] v1\.0\.6 生产：删除回填临时表/);
    assert.doesNotMatch(pre.out, /@维护窗口/);

    const post = runAirlock(['--root', dir, '--version', 'v1.0.6', '--env', 'prod', '--phase', 'post', '--brief']);
    assert.equal(post.status, 0);
    assert.match(post.out, /后端上线后更新配置/);
    assert.match(post.out, /低峰期压缩存量文档/);
    assert.doesNotMatch(post.out, /No extra manual ops recorded/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('fails closed on empty sheet, unchecked pre-deploy items, and invalid --diff-base', () => {
  const dir = makeTempRepo();
  try {
    const rDir = path.join(dir, 'docs', 'releases');
    fs.mkdirSync(rDir, { recursive: true });

    // 1. Blank release sheet must block
    fs.writeFileSync(path.join(rDir, 'v1.0.0.md'), '');
    const blankRes = runAirlock(['--root', dir, '--version', 'v1.0.0', '--env', 'prod', '--phase', 'pre']);
    assert.equal(blankRes.status, 1);
    assert.match(blankRes.out, /missing or malformed Env Status table/);

    // 2. Unchecked Pre-Deploy checklist item must block
    fs.writeFileSync(
      path.join(rDir, 'v1.0.1.md'),
      `# v1.0.1\n\n## Env Status\n\n| Env | Status | Date | Owner | Evidence |\n| --- | --- | --- | --- | --- |\n| test | closed | 2026-12-18 | op | ok |\n| prod | pending | | | |\n\n## Pre-Deploy\n\n- [ ] Run schema dry-run\n`
    );
    const uncheckedRes = runAirlock(['--root', dir, '--version', 'v1.0.1', '--env', 'prod', '--phase', 'pre']);
    assert.equal(uncheckedRes.status, 1);
    assert.match(uncheckedRes.out, /Pre-Deploy checklist item\(s\) remain unchecked/);

    // 3. Invalid --diff-base must block instead of silently passing as empty diff
    fs.writeFileSync(
      path.join(rDir, 'v1.0.2.md'),
      `# v1.0.2\n\n## Env Status\n\n| Env | Status | Date | Owner | Evidence |\n| --- | --- | --- | --- | --- |\n| test | pending | | | |\n| prod | pending | | | |\n`
    );
    execFileSync('git', ['-C', dir, 'add', '.']);
    execFileSync('git', ['-C', dir, 'commit', '-q', '-m', 'init']);
    const badBaseRes = runAirlock([
      '--root',
      dir,
      '--version',
      'v1.0.2',
      '--env',
      'prod',
      '--phase',
      'pre',
      '--diff-base',
      'nonexistent-ref-xyz',
    ]);
    assert.equal(badBaseRes.status, 1);
    assert.match(badBaseRes.out, /Failed to compute git diff against --diff-base/);

    // 4. Explicit empty or missing --diff-base value must fail (exit 2), never bypass diff checks
    const emptyBaseRes = runAirlock(['--root', dir, '--version', 'v1.0.2', '--env', 'prod', '--phase', 'pre', '--diff-base', '']);
    assert.equal(emptyBaseRes.status, 2);
    const bareBaseRes = runAirlock(['--root', dir, '--version', 'v1.0.2', '--env', 'prod', '--phase', 'pre', '--diff-base']);
    assert.equal(bareBaseRes.status, 2);

    // 5. Plus-prefixed Markdown checklist item (+ [ ]) and invalid defer target must block
    fs.writeFileSync(
      path.join(rDir, 'v1.0.3.md'),
      `# v1.0.3\n\n## Env Status\n\n| Env | Status | Date | Owner | Evidence |\n| --- | --- | --- | --- | --- |\n| test | closed | 2026-12-18 | op | ok |\n| prod | pending | | | |\n\n## Pre-Deploy\n\n+ [ ] Run backup check\n- [ ] Verify index <!-- defer: garbage -->\n`
    );
    const edgeChecklistRes = runAirlock(['--root', dir, '--version', 'v1.0.3', '--env', 'prod', '--phase', 'pre']);
    assert.equal(edgeChecklistRes.status, 1);
    assert.match(edgeChecklistRes.out, /invalid defer target "garbage"/);
    assert.match(edgeChecklistRes.out, /Run backup check/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('does not automatically mark prod closed merely because a Git tag exists', () => {
  const dir = makeTempRepo();
  try {
    const rDir = path.join(dir, 'docs', 'releases');
    fs.mkdirSync(rDir, { recursive: true });
    fs.writeFileSync(
      path.join(rDir, 'v2.0.0.md'),
      `# v2.0.0\n\n## Env Status\n\n| Env | Status | Date | Owner | Evidence |\n| --- | --- | --- | --- | --- |\n| test | closed | 2026-12-18 | op | ok |\n| prod | staged | | | |\n`
    );
    execFileSync('git', ['-C', dir, 'add', '.']);
    execFileSync('git', ['-C', dir, 'commit', '-q', '-m', 'v2']);
    execFileSync('git', ['-C', dir, 'tag', 'v2.0.0']);

    const res = runAirlock(['--root', dir, '--version', 'v2.0.0', '--env', 'prod', '--phase', 'pre', '--brief']);
    assert.equal(res.status, 0);
    assert.match(res.out, /\(prod=staged, test=closed\)/);
    assert.match(res.out, /Git tag v2\.0\.0 exists while prod status is "staged"/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('warns without blocking on unmarked destructive SQL in rolling diff', () => {
  const dir = makeTempRepo();
  try {
    const rDir = path.join(dir, 'docs', 'releases');
    fs.mkdirSync(rDir, { recursive: true });
    fs.writeFileSync(
      path.join(rDir, 'v1.0.6.md'),
      `# v1.0.6\n\n## Env Status\n\n| Env | Status | Date | Owner | Evidence |\n| --- | --- | --- | --- | --- |\n| test | pending | | | |\n| prod | pending | | | |\n`
    );
    execFileSync('git', ['-C', dir, 'add', '.']);
    execFileSync('git', ['-C', dir, 'commit', '-q', '-m', 'base']);
    const baseSha = execFileSync('git', ['-C', dir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();

    const migDir = path.join(dir, 'migrations');
    fs.mkdirSync(migDir, { recursive: true });
    fs.writeFileSync(path.join(migDir, '000741_remove_old_perm.up.sql'), 'DELETE FROM permission_resources WHERE id = 1;\n');
    fs.writeFileSync(path.join(migDir, '000741_remove_old_perm.down.sql'), 'DROP TABLE should_be_ignored;\n');
    execFileSync('git', ['-C', dir, 'add', '.']);
    execFileSync('git', ['-C', dir, 'commit', '-q', '-m', 'add migration']);

    const res = runAirlock([
      '--root',
      dir,
      '--version',
      'v1.0.6',
      '--env',
      'prod',
      '--phase',
      'pre',
      '--diff-base',
      baseSha,
      '--brief',
    ]);
    assert.equal(res.status, 0);
    assert.match(res.out, /\[WARN\]\s+Diff SQL migrations\/000741_remove_old_perm\.up\.sql contains heuristic risk "DELETE FROM"/);
    assert.doesNotMatch(res.out, /000741_remove_old_perm\.down\.sql/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
