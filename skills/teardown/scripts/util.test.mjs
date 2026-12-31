import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

test('stack.mjs runs offline by default when started through a symlink, as skill installs do', () => {
	const dir = mkdtempSync(join(tmpdir(), 'stack-link-'));
	try {
		const scripts = join(dir, 'scripts');
		symlinkSync(fileURLToPath(new URL('.', import.meta.url)), scripts);
		const repo = join(dir, 'repo');
		mkdirSync(repo);
		const r = spawnSync(process.execPath, [join(scripts, 'stack.mjs'), repo, '--json'], { encoding: 'utf8' });
		assert.equal(r.status, 0, `expected exit 0, got ${r.status}: ${r.stderr}`);
		const parsed = JSON.parse(r.stdout);
		assert.equal(parsed.lookups.offline, true);
		assert.equal(parsed.lookups.requests, 0);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
