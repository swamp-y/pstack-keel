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

test('doc-refs.mjs blocks references to paths deleted or renamed since --base', () => {
  const dir = makeTempRepo();
  try {
    fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'src', 'old.js'), 'export const x = 1;\n');
    fs.writeFileSync(path.join(dir, 'README.md'), 'Implementation lives in src/old.js.\n');
    execFileSync('git', ['-C', dir, 'add', '.']);
    execFileSync('git', ['-C', dir, 'commit', '-q', '-m', 'init']);

    fs.rmSync(path.join(dir, 'src', 'old.js'));
    const blocked = runDocRefs(dir, ['--base', 'HEAD']);
    assert.equal(blocked.status, 1);
    assert.match(blocked.out, /\[BLOCK\] Points at a path this change deleted or renamed/);
    assert.match(blocked.out, /README\.md:1\s+src\/old\.js\s+deleted/);

    fs.writeFileSync(path.join(dir, 'README.md'), 'Implementation removed.\n');
    const clean = runDocRefs(dir, ['--base', 'HEAD']);
    assert.equal(clean.status, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('doc-refs.mjs ignores fenced/inline code and external URLs, and handles --all with --ignore-prefix', () => {
  const dir = makeTempRepo();
  try {
    fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'src', 'app.js'), 'export {};\n');
    fs.writeFileSync(
      path.join(dir, 'README.md'),
      [
        'External [site](https://example.com/missing.md) and [anchor](#top).',
        'Inline `[ignored](nope.md)` stays ignored.',
        '```md',
        '[fenced](also-nope.md)',
        '```',
        'Heuristic ref: src/missing.js and gen/virtual.js.',
      ].join('\n') + '\n',
    );
    execFileSync('git', ['-C', dir, 'add', '.']);
    execFileSync('git', ['-C', dir, 'commit', '-q', '-m', 'init']);

    const baseRun = runDocRefs(dir, ['--base', 'HEAD']);
    assert.equal(baseRun.status, 0);

    const allRun = runDocRefs(dir, ['--base', 'HEAD', '--all']);
    assert.equal(allRun.status, 0);
    assert.match(allRun.out, /\[WARN\]/);
    assert.match(allRun.out, /src\/missing\.js/);
    assert.match(allRun.out, /gen\/virtual\.js/);

    const filteredRun = runDocRefs(dir, ['--base', 'HEAD', '--all', '--ignore-prefix', 'gen']);
    assert.equal(filteredRun.status, 0);
    assert.match(filteredRun.out, /src\/missing\.js/);
    assert.doesNotMatch(filteredRun.out, /gen\/virtual\.js/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('doc-refs.mjs skips site-root /... and protocol-relative //... routes while blocking relative links that escape repo root', () => {
  const dir = makeTempRepo();
  try {
    const outsideFile = path.join(path.dirname(dir), `outside-${path.basename(dir)}.md`);
    fs.writeFileSync(outsideFile, '# Outside\n');
    try {
      fs.writeFileSync(
        path.join(dir, 'README.md'),
        [
          'Site-root route [Quick start](/quick-start/) and protocol-relative [cdn](//example.com/asset.js) are skipped.',
          `Escaping relative link [escape](../${path.basename(outsideFile)}) is blocked.`,
        ].join('\n') + '\n',
      );
      execFileSync('git', ['-C', dir, 'add', '.']);
      execFileSync('git', ['-C', dir, 'commit', '-q', '-m', 'init']);

      const escaped = runDocRefs(dir, ['--base', 'HEAD']);
      assert.equal(escaped.status, 1);
      assert.match(escaped.out, /\[BLOCK\] Broken relative Markdown links/);
      assert.doesNotMatch(escaped.out, /\/quick-start\//);
      assert.match(escaped.out, new RegExp(`\\.\\./${path.basename(outsideFile)}`));

      fs.writeFileSync(
        path.join(dir, 'README.md'),
        'Site-root route [Quick start](/quick-start/) and protocol-relative [cdn](//example.com/asset.js) pass.\n',
      );
      const clean = runDocRefs(dir, ['--base', 'HEAD']);
      assert.equal(clean.status, 0);
    } finally {
      fs.rmSync(outsideFile, { force: true });
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
