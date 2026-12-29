import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DOC_REFS = path.join(__dirname, 'doc-refs.mjs');

function runDocRefs(cwd, args = []) {
  try {
    const out = execFileSync(process.execPath, [DOC_REFS, ...args], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { status: 0, out };
  } catch (err) {
    return { status: err.status ?? 1, out: `${err.stdout || ''}${err.stderr || ''}` };
  }
}

function makeTempRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'doc-refs-test-'));
  execFileSync('git', ['init', '-q', dir]);
  execFileSync('git', ['-C', dir, 'config', 'user.email', 'test@example.com']);
  execFileSync('git', ['-C', dir, 'config', 'user.name', 'Test']);
  return dir;
}

test('doc-refs.mjs fails on same-directory and nested broken Markdown links, passes when fixed', () => {
  const dir = makeTempRepo();
  try {
    fs.mkdirSync(path.join(dir, 'skills', 'demo'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'README.md'), 'See [missing](missing.md) and [ok](skills/demo/SKILL.md).\n');
    fs.writeFileSync(path.join(dir, 'skills', 'demo', 'SKILL.md'), 'Broken [ref](./nope.md).\n');
    execFileSync('git', ['-C', dir, 'add', '.']);
    execFileSync('git', ['-C', dir, 'commit', '-q', '-m', 'init']);

    const bad = runDocRefs(dir, ['--base', 'HEAD']);
    assert.equal(bad.status, 1);
    assert.match(bad.out, /README\.md:1\s+missing\.md/);
    assert.match(bad.out, /skills\/demo\/SKILL\.md:1\s+\.\/nope\.md/);

    fs.writeFileSync(path.join(dir, 'README.md'), 'See [ok](skills/demo/SKILL.md).\n');
    fs.writeFileSync(path.join(dir, 'skills', 'demo', 'SKILL.md'), 'Valid [root](../../README.md).\n');
    const good = runDocRefs(dir, ['--base', 'HEAD']);
    assert.equal(good.status, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
