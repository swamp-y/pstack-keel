import test from 'node:test';
import assert from 'node:assert/strict';
import { inventory, isPackagesOnlyCli, isPrivateDep } from './stack.mjs';
import { parseArgs } from './util.mjs';

test('isPrivateDep excludes internal Go hosts and explicitly configured private prefixes', () => {
  assert.equal(isPrivateDep({ ecosystem: 'go', name: 'git.corp.internal/team/pkg' }), true);
  assert.equal(isPrivateDep({ ecosystem: 'go', name: '10.0.1.5/org/mod' }), true);
  assert.equal(isPrivateDep({ ecosystem: 'go', name: 'github.com/gin-gonic/gin' }), false);
  assert.equal(isPrivateDep({ ecosystem: 'js', name: '@acme/ui' }, ['@acme/']), true);
  assert.equal(isPrivateDep({ ecosystem: 'js', name: 'zod' }, ['@acme/']), false);
});

test('explicit --packages candidates also obey --exclude and private Go host filtering with zero fetch calls', async () => {
  const attemptedUrls = [];
  const mockFetch = async (url) => {
    attemptedUrls.push(String(url));
    return { ok: true, status: 200, json: async () => ({}) };
  };

  const inv = await inventory('/nonexistent/host/repo', {
    packages: 'npm:@corp/demo,go:repo.internal/demo',
    exclude: '@corp/',
    packagesOnly: true,
    online: true,
    today: '2026-12-28',
    fetch: mockFetch,
    retries: 0,
  });

  assert.deepEqual(attemptedUrls, []);
  assert.equal(inv.lookups.requests, 0);
  assert.equal(inv.lookups.skippedPrivate, 2);
  assert.equal(inv.candidates.length, 2);
  assert.ok(inv.candidates.every((c) => c.skippedPrivate === true && c.latest === 'unknown'));
});

test('isPackagesOnlyCli enables fast path only when no positional repo or inventory flags are given', () => {
  assert.equal(isPackagesOnlyCli(parseArgs(['--packages', 'npm:zod'])), true);
  assert.equal(isPackagesOnlyCli(parseArgs(['--packages', 'npm:zod', '--json'])), true);
  assert.equal(isPackagesOnlyCli(parseArgs(['.', '--packages', 'npm:zod'])), false);
  assert.equal(isPackagesOnlyCli(parseArgs(['--packages', 'npm:zod', '--out', 'inv.json'])), false);
  assert.equal(isPackagesOnlyCli(parseArgs(['--packages', 'npm:zod', '--previous', 'old.json'])), false);
});

test('packagesOnly skips host repo scan and queries OSV advisories + flags for candidate latest versions', async () => {
  const osvRequests = [];
  const mockFetch = async (url, init = {}) => {
    const s = String(url);
    if (s.includes('/systems/NPM/packages/tiny-pkg/versions/1.2.3')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          isDeprecated: false,
          licenses: ['MIT'],
          relatedProjects: [{ relationType: 'SOURCE_REPO', projectKey: { id: 'github.com/org/tiny-pkg' } }],
        }),
      };
    }
    if (s.includes('/systems/NPM/packages/tiny-pkg')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          versions: [{ versionKey: { version: '1.2.3' }, isDefault: true, publishedAt: '2022-01-01T00:00:00Z' }],
        }),
      };
    }
    if (s.includes('/projects/github.com%2Forg%2Ftiny-pkg')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          scorecard: { overallScore: 3.5, checks: [{ name: 'Maintained', score: 0 }] },
          starsCount: 100,
        }),
      };
    }
    if (s.includes('registry.npmjs.org/tiny-pkg/latest')) {
      return { ok: true, status: 200, json: async () => ({ maintainers: [{ name: 'a' }] }) };
    }
    if (s === 'https://api.osv.dev/v1/querybatch') {
      const body = JSON.parse(init.body);
      osvRequests.push(body);
      return {
        ok: true,
        status: 200,
        json: async () => ({ results: [{ vulns: [{ id: 'GHSA-xxxx-yyyy-zzzz' }] }] }),
      };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };

  const inv = await inventory('/nonexistent/host/repo', {
    packages: 'npm:tiny-pkg',
    packagesOnly: true,
    today: '2026-12-28',
    fetch: mockFetch,
    retries: 0,
  });

  assert.equal(inv.root, 'packages-only');
  assert.equal(inv.dependencies.length, 0);
  assert.equal(inv.runtimes.length, 0);
  assert.equal(inv.candidates.length, 1);

  const c = inv.candidates[0];
  assert.equal(c.latest, '1.2.3');
  assert.deepEqual(c.advisories, ['GHSA-xxxx-yyyy-zzzz']);
  assert.deepEqual(osvRequests[0].queries, [{ package: { name: 'tiny-pkg', ecosystem: 'npm' }, version: '1.2.3' }]);
  assert.ok(c.flags.includes('vulnerable'));
  assert.ok(c.flags.includes('stale'));
  assert.ok(c.flags.includes('low-scorecard'));
});
