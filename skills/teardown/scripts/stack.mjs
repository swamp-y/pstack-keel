#!/usr/bin/env node
// The stack inventory. Lists a repository's direct dependencies and runtimes by
// domain (domains.mjs), and for each one looks up public data: the latest version and how far behind the repository is,
// the last release, maintainers, the OpenSSF Scorecard, known vulnerabilities (OSV), runtime end of life
// (endoflife.date), and how many files import it and whether one directory wraps it (the cost of leaving it).
// A lookup that fails or has no data gives the string "unknown". The script never guesses a value.
//
//   node stack.mjs [root] [--json] [--out <file>]    the inventory (offline by default; pass --online to query public registries)
//                  [--online]                       enable public registry lookups (deps.dev, OSV, endoflife.date, npm, crates.io)
//                  [--offline]                      explicit offline mode (default)
//                  [--exclude <p1,p2>]              comma-separated package/module prefixes or npm scopes to never send remotely
//                  [--packages npm:x,go:mod,pypi:x,cargo:x,maven:g:a]   also look up candidate packages (implies --online unless --offline)
//                  [--previous <inventory.json>]    list what changed since an earlier inventory
//                  [--concurrency 8]
// Exit 0: done. Exit 2: every remote lookup failed, so the remote values are all "unknown" and the run is not a
// result. Data sources: deps.dev (versions, deprecation, licenses, source repository, Scorecard), api.osv.dev,
// endoflife.date, registry.npmjs.org and crates.io (maintainers). Node built-ins only.
import { writeFileSync, readFileSync } from 'node:fs';
import process from 'node:process';
import { basename } from 'node:path';
import { ECOSYSTEMS, isTest } from './ecosystems.mjs';
import { DOMAIN_TITLES, domainOf } from './domains.mjs';
import { isMain, isVendored, parseArgs, readJson, readText, repoFiles } from './util.mjs';

export const U = 'unknown';
// Manifests under test, example and vendored folders describe fixtures, not the project's dependencies.
const NO_DEPS = /(?:^|\/)(?:node_modules|testdata|fixtures?|examples?|tests?|e2e|__tests__|\.venv|venv|target)\//;
const norm = (s) => String(s).replace(/^[\^~=v>< ]+/, '').trim();

// ---------- versions ----------
export function parseVersion(v) {
  const m = norm(v).match(/^(\d+)(?:\.(\d+))?(?:\.(\d+))?/);
  return m ? [Number(m[1]), Number(m[2] || 0), Number(m[3] || 0)] : null;
}
export function behind(current, latest) {
  const a = parseVersion(current), b = parseVersion(latest);
  if (!a || !b) return U;
  if (b[0] > a[0]) return 'major';
  if (b[0] < a[0]) return 'none';
  if (b[1] > a[1]) return 'minor';
  if (b[1] === a[1] && b[2] > a[2]) return 'patch';
  // Same release numbers, different strings: a Go pseudo-version at an older commit, or a prerelease.
  if (b[1] === a[1] && b[2] === a[2] && norm(current) !== norm(latest) && norm(current) < norm(latest)) return 'patch';
  return 'none';
}
const cmpVersion = (x, y) => { const a = parseVersion(x) || [0, 0, 0], b = parseVersion(y) || [0, 0, 0]; return a[0] - b[0] || a[1] - b[1] || a[2] - b[2]; };

// ---------- manifests and lockfiles ----------
const unq = (s) => s.trim().replace(/^['"]|['"]$/g, '');
function pnpmLock(text) {
  const out = new Map();
  let inImp = false, imp = null, name = null;
  for (const line of text.split('\n')) {
    if (/^importers:/.test(line)) { inImp = true; continue; }
    if (inImp && /^\S/.test(line)) inImp = false;
    if (!inImp) continue;
    let m;
    if ((m = line.match(/^ {2}(\S.*):\s*$/))) { imp = unq(m[1]); out.set(imp, new Map()); name = null; }
    else if ((m = line.match(/^ {6}(\S.*):\s*$/))) name = unq(m[1]);
    else if ((m = line.match(/^ {8}version: (.+)$/)) && imp && name) out.get(imp).set(name, unq(m[1]).split('(')[0]);
  }
  return out;
}
function yarnLock(text) {
  const out = new Map();
  let names = [];
  for (const line of text.split('\n')) {
    if (/^\S.*:\s*$/.test(line) && !line.startsWith('#')) names = line.replace(/:\s*$/, '').split(',').map((s) => unq(s).replace(/^(@?[^@]+)@.*$/, '$1'));
    const m = line.match(/^ {2}version:? "?([^"\s]+)"?/);
    if (m) for (const n of names) if (!out.has(n)) out.set(n, m[1]);
  }
  return out;
}
const tomlPackages = (text) => { const out = new Map(); for (const b of (text || '').split(/^\[\[package\]\]/m).slice(1)) { const n = b.match(/^name\s*=\s*"([^"]+)"/m)?.[1], v = b.match(/^version\s*=\s*"([^"]+)"/m)?.[1]; if (n && v) { const k = pyName(n); if (!out.has(k) || cmpVersion(v, out.get(k)) > 0) out.set(k, v); } } return out; };
const pyName = (n) => n.toLowerCase().replace(/[-_.]+/g, '-');
const tomlSection = (text, header) => { const i = text.search(new RegExp('^\\[' + header.replace(/[.[\]]/g, '\\$&') + '\\]\\s*$', 'm')); if (i < 0) return ''; const rest = text.slice(i).split('\n').slice(1).join('\n'); const end = rest.search(/^\[/m); return end < 0 ? rest : rest.slice(0, end); };
const tomlArray = (text, key) => { const m = text.match(new RegExp('^' + key + '\\s*=\\s*\\[([\\s\\S]*?)\\]', 'm')); return m ? [...m[1].matchAll(/["']([^"']+)["']/g)].map((x) => x[1]) : []; };

function add(list, eco, name, declared, file, kind) {
  const key = eco + ':' + name;
  let d = list.get(key);
  if (!d) list.set(key, (d = { key, ecosystem: eco, name, declared: [], manifests: [], kinds: [] }));
  if (declared && !d.declared.includes(declared)) d.declared.push(declared);
  if (!d.manifests.includes(file)) d.manifests.push(file);
  if (!d.kinds.includes(kind)) d.kinds.push(kind);
}

export function readDependencies(root, files = repoFiles(root)) {
  const list = new Map();
  const current = new Map();
  const setCur = (key, v, from) => { if (v && !current.has(key)) current.set(key, [v, from]); };
  const live = (re) => files.filter((f) => re.test(f) && !NO_DEPS.test(f) && !isVendored(f));
  const dirOf = (f) => (f.includes('/') ? f.slice(0, f.lastIndexOf('/')) : '.');

  // JavaScript and TypeScript
  const pkgFiles = live(ECOSYSTEMS.js.markers);
  const own = new Set(pkgFiles.map((f) => readJson(root, f)?.name).filter(Boolean));
  const pnpm = files.includes('pnpm-lock.yaml') ? pnpmLock(readText(root, 'pnpm-lock.yaml', 64 * 1024 * 1024) || '') : null;
  const npmLock = readJson(root, 'package-lock.json');
  const yarn = files.includes('yarn.lock') ? yarnLock(readText(root, 'yarn.lock', 64 * 1024 * 1024) || '') : null;
  for (const f of pkgFiles) {
    const pkg = readJson(root, f) || {};
    const dir = dirOf(f);
    for (const [field, kind] of [['dependencies', 'runtime'], ['devDependencies', 'dev'], ['optionalDependencies', 'runtime'], ['peerDependencies', 'peer']]) {
      for (const [name, spec] of Object.entries(pkg[field] || {})) {
        if (own.has(name) || /^(?:workspace|link|file|portal|git\+|github):/.test(String(spec))) continue;
        add(list, 'js', name, String(spec), f, kind);
        const locked = pnpm?.get(dir)?.get(name) || npmLock?.packages?.[(dir === '.' ? '' : dir + '/') + 'node_modules/' + name]?.version || npmLock?.packages?.['node_modules/' + name]?.version || yarn?.get(name);
        if (locked && /^\d/.test(locked)) setCur('js:' + name, locked, 'lockfile');
        else if (!/^catalog:/.test(spec) && parseVersion(spec)) {
          const isRange = /^[\^~><=*xX]|\s|\|\|/.test(String(spec).trim());
          setCur('js:' + name, norm(spec).split(/\s/)[0], isRange ? 'manifest-range' : 'manifest');
        }
      }
    }
  }

  // Go
  for (const f of live(ECOSYSTEMS.go.markers)) {
    const text = readText(root, f) || '';
    const self = text.match(/^module\s+(\S+)/m)?.[1];
    const local = new Set([...text.matchAll(/^\s*(?:replace\s+)?(\S+)(?:\s+\S+)?\s+=>\s+\.{1,2}\//gm)].map((m) => m[1]));
    const reqs = [...text.matchAll(/^require[ \t]+([^\s(]+)[ \t]+(\S+)(.*)$/gm), ...[...text.matchAll(/^require\s*\(([\s\S]*?)^\)/gm)].flatMap((b) => [...b[1].matchAll(/^\s*(\S+)\s+(\S+)(.*)$/gm)])];
    for (const [, mod, ver, rest] of reqs) {
      if (/\/\/\s*indirect/.test(rest) || local.has(mod) || (self && mod.startsWith(self))) continue;
      add(list, 'go', mod, ver, f, 'runtime');
      setCur('go:' + mod, ver, 'go.mod');
    }
  }

  // Python
  const pyLock = new Map();
  for (const lock of live(/(?:^|\/)(?:uv|poetry|pdm)\.lock$/)) for (const [k, v] of tomlPackages(readText(root, lock, 64 * 1024 * 1024))) if (!pyLock.has(k)) pyLock.set(k, v);
  const pyReq = (req, f, kind) => {
    const m = req.trim().match(/^([A-Za-z0-9][A-Za-z0-9._-]*)\s*(?:\[[^\]]*\])?\s*([^;#]*)/);
    if (!m || /^(?:python|pip|setuptools|wheel)$/i.test(m[1])) return;
    const name = pyName(m[1]);
    add(list, 'python', name, m[2].trim(), f, kind);
    const pin = m[2].match(/==\s*([\w.]+)/)?.[1];
    if (pyLock.has(name)) setCur('python:' + name, pyLock.get(name), 'lockfile');
    else if (pin) setCur('python:' + name, pin, 'manifest');
  };
  const ownPy = new Set();
  for (const f of live(/(?:^|\/)pyproject\.toml$/)) { const n = (readText(root, f) || '').match(/^\[project\][\s\S]*?^name\s*=\s*"([^"]+)"/m)?.[1]; if (n) ownPy.add(pyName(n)); }
  for (const f of live(/(?:^|\/)pyproject\.toml$/)) {
    const text = readText(root, f) || '';
    for (const r of tomlArray(tomlSection(text, 'project'), 'dependencies')) if (!ownPy.has(pyName(r.split(/[\s<>=!~;[]/)[0]))) pyReq(r, f, 'runtime');
    for (const sec of ['project.optional-dependencies', 'dependency-groups']) for (const m of tomlSection(text, sec).matchAll(/^[\w-]+\s*=\s*\[([\s\S]*?)\]/gm)) for (const x of m[1].matchAll(/["']([^"']+)["']/g)) if (!ownPy.has(pyName(x[1].split(/[\s<>=!~;[]/)[0]))) pyReq(x[1], f, 'dev');
    for (const [sec, kind] of [['tool.poetry.dependencies', 'runtime'], ['tool.poetry.group.dev.dependencies', 'dev']]) for (const m of tomlSection(text, sec).matchAll(/^([\w.-]+)\s*=\s*(.+)$/gm)) { const v = m[2].match(/^"([^"]*)"/)?.[1] ?? m[2].match(/version\s*=\s*"([^"]*)"/)?.[1] ?? ''; pyReq(m[1] + ' ' + v, f, kind); }
  }
  for (const f of live(/(?:^|\/)requirements[\w.-]*\.txt$/)) for (const line of (readText(root, f) || '').split('\n')) if (/^\s*[A-Za-z0-9]/.test(line)) pyReq(line, f, /dev|test|doc|lint/.test(f) ? 'dev' : 'runtime');

  // Rust
  const cargoLock = new Map();
  for (const lock of live(/(?:^|\/)Cargo\.lock$/)) for (const b of (readText(root, lock, 64 * 1024 * 1024) || '').split(/^\[\[package\]\]/m).slice(1)) { const n = b.match(/^name\s*=\s*"([^"]+)"/m)?.[1], v = b.match(/^version\s*=\s*"([^"]+)"/m)?.[1]; if (n && v && (!cargoLock.has(n) || cmpVersion(v, cargoLock.get(n)) > 0)) cargoLock.set(n, v); }
  const cargoFiles = live(ECOSYSTEMS.rust.markers);
  const ownCrates = new Set(cargoFiles.map((f) => tomlSection(readText(root, f) || '', 'package').match(/^name\s*=\s*"([^"]+)"/m)?.[1]).filter(Boolean));
  for (const f of cargoFiles) {
    const text = readText(root, f) || '';
    for (const sec of text.matchAll(/^\[((?:target\.[^\]]+\.)?(?:workspace\.)?(dev-|build-)?dependencies)(?:\.([\w-]+))?\]\s*$/gm)) {
      const kind = sec[2] === 'dev-' ? 'dev' : 'runtime';
      const body = tomlSection(text, sec[0].slice(1, -1).trim());
      const entries = sec[3] ? [[sec[3], '{' + body.replace(/\n/g, ',') + '}']] : [...body.matchAll(/^([\w-]+)(?:\.workspace)?\s*=\s*(.+)$/gm)].map((m) => [m[1], m[2]]);
      for (const [name, val] of entries) {
        const real = val.match(/package\s*=\s*"([^"]+)"/)?.[1] || name;
        if (ownCrates.has(real) || (/path\s*=/.test(val) && !/version\s*=/.test(val))) continue;
        const ver = val.match(/^"([^"]+)"/)?.[1] || val.match(/version\s*=\s*"([^"]+)"/)?.[1] || '';
        add(list, 'rust', real, ver, f, kind);
        if (cargoLock.has(real)) setCur('rust:' + real, cargoLock.get(real), 'lockfile');
        else if (parseVersion(ver)) setCur('rust:' + real, norm(ver), 'manifest');
      }
    }
  }

  // Java and Kotlin
  for (const f of live(/(?:^|\/)pom\.xml$/)) {
    const text = readText(root, f) || '';
    const props = Object.fromEntries([...(text.match(/<properties>([\s\S]*?)<\/properties>/)?.[1] || '').matchAll(/<([\w.-]+)>([^<]*)<\/\1>/g)].map((m) => [m[1], m[2].trim()]));
    const selfGroup = text.replace(/<parent>[\s\S]*?<\/parent>/, '').match(/<groupId>([^<]+)<\/groupId>/)?.[1];
    props['project.version'] = text.replace(/<parent>[\s\S]*?<\/parent>/, '').match(/<version>([^<]+)<\/version>/)?.[1];
    for (const m of text.matchAll(/<dependency>([\s\S]*?)<\/dependency>/g)) {
      const tag = (t) => m[1].match(new RegExp('<' + t + '>([^<]+)</' + t + '>'))?.[1]?.trim();
      const g = tag('groupId'), a = tag('artifactId');
      if (!g || !a || g === selfGroup) continue;
      const v = (tag('version') || '').replace(/\$\{([^}]+)\}/g, (_, k) => props[k] || '');
      add(list, 'jvm', g + ':' + a, v, f, tag('scope') === 'test' ? 'dev' : 'runtime');
      if (parseVersion(v)) setCur('jvm:' + g + ':' + a, v, 'manifest');
    }
  }
  const catalog = files.find((f) => /(?:^|\/)gradle\/libs\.versions\.toml$/.test(f));
  if (catalog) {
    const text = readText(root, catalog) || '';
    const vers = Object.fromEntries([...tomlSection(text, 'versions').matchAll(/^([\w.-]+)\s*=\s*"([^"]+)"/gm)].map((m) => [m[1], m[2]]));
    for (const m of tomlSection(text, 'libraries').matchAll(/^[\w.-]+\s*=\s*(.+)$/gm)) {
      const s = m[1];
      const ga = s.match(/module\s*=\s*"([^"]+)"/)?.[1] || (s.match(/group\s*=\s*"([^"]+)"/) && s.match(/group\s*=\s*"([^"]+)"/)[1] + ':' + s.match(/name\s*=\s*"([^"]+)"/)?.[1]) || s.match(/^"([^:"]+:[^:"]+):[^"]+"/)?.[1];
      if (!ga) continue;
      const v = s.match(/version\.ref\s*=\s*"([^"]+)"/) ? vers[s.match(/version\.ref\s*=\s*"([^"]+)"/)[1]] : s.match(/version\s*=\s*"([^"]+)"/)?.[1] || s.match(/^"[^:"]+:[^:"]+:([^"]+)"/)?.[1];
      add(list, 'jvm', ga, v || '', catalog, 'runtime');
      if (v && parseVersion(v)) setCur('jvm:' + ga, v, 'manifest');
    }
  }
  for (const f of live(/(?:^|\/)build\.gradle(?:\.kts)?$/)) for (const m of (readText(root, f) || '').matchAll(/(\w+)\s*\(?\s*["']([\w.-]+):([\w.-]+):([\w.+-]+)["']/g)) {
    add(list, 'jvm', m[2] + ':' + m[3], m[4], f, /test/i.test(m[1]) ? 'dev' : 'runtime');
    if (parseVersion(m[4])) setCur('jvm:' + m[2] + ':' + m[3], m[4], 'manifest');
  }

  return [...list.values()].map((d) => {
    const [v, from] = current.get(d.key) || [U, null];
    return { ...d, current: v, currentFrom: from, domain: domainOf(d.name), kind: d.kinds.includes('runtime') ? 'runtime' : d.kinds[0] };
  }).sort((a, b) => a.key.localeCompare(b.key));
}

// ---------- runtimes and services ----------
const IMAGE_PRODUCTS = { postgres: 'postgresql', 'pgvector/pgvector': 'postgresql', redis: 'redis', mysql: 'mysql', mariadb: 'mariadb', mongo: 'mongodb', nginx: 'nginx', node: 'nodejs', golang: 'go', python: 'python', 'eclipse-temurin': 'eclipse-temurin', rabbitmq: 'rabbitmq', elasticsearch: 'elasticsearch', alpine: 'alpine', debian: 'debian', ubuntu: 'ubuntu', memcached: 'memcached', 'bitnami/redis': 'redis', 'bitnami/postgresql': 'postgresql', 'valkey/valkey': 'valkey', 'minio/minio': null };
export function readRuntimes(root, files = repoFiles(root)) {
  const out = [];
  const seen = new Set();
  const put = (product, version, source) => { const v = norm(version || '').match(/^\d+(?:\.\d+)*/)?.[0]; if (!product || !v) return; const k = product + '@' + v; if (seen.has(k)) return; seen.add(k); out.push({ product, version: v, source }); };
  const first = (f) => (readText(root, f) || '').trim().split('\n')[0];
  for (const f of ['.node-version', '.nvmrc']) if (files.includes(f)) put('nodejs', first(f), f);
  if (files.includes('.python-version')) put('python', first('.python-version'), '.python-version');
  if (files.includes('.java-version')) put('eclipse-temurin', first('.java-version'), '.java-version');
  for (const f of ['mise.toml', '.mise.toml', '.tool-versions']) if (files.includes(f)) for (const m of (readText(root, f) || '').matchAll(/^\s*(node|nodejs|go|golang|python|java|rust)\s*[=\s]\s*"?([\w.-]+)"?/gm)) put({ node: 'nodejs', golang: 'go', java: 'eclipse-temurin' }[m[1]] || m[1], m[2].replace(/^\D+-?/, ''), f);
  for (const f of files.filter((f) => /(?:^|\/)go\.mod$/.test(f) && !NO_DEPS.test(f) && !isVendored(f))) { const t = readText(root, f) || ''; put('go', t.match(/^toolchain\s+go([\d.]+)/m)?.[1] || t.match(/^go\s+([\d.]+)/m)?.[1], f); }
  for (const f of files.filter((f) => /(?:^|\/)rust-toolchain(?:\.toml)?$/.test(f))) put('rust', (readText(root, f) || '').match(/channel\s*=\s*"([\d.]+)"/)?.[1] || first(f), f);
  for (const f of files.filter((f) => /(?:^|\/)(?:[\w.-]*\.)?Dockerfile(?:\.[\w-]+)?$|(?:^|\/)(?:docker-)?compose[\w.-]*\.ya?ml$/.test(f) && !NO_DEPS.test(f))) {
    for (const m of (readText(root, f) || '').matchAll(/(?:^\s*FROM\s+(?:--platform=\S+\s+)?|^\s*image:\s*["']?)(?:[\w.-]+\.[\w.-]+(?::\d+)?\/)?([\w./-]+):([\w.-]+)/gim)) {
      const name = m[1].replace(/^library\//, '');
      const product = IMAGE_PRODUCTS[name];
      if (product) put(product, m[2].replace(/^pg/, ''), f);
    }
  }
  return out;
}

// ---------- usage: how many files import each dependency ----------
const PY_IMPORT = { pyyaml: 'yaml', beautifulsoup4: 'bs4', pillow: 'PIL', 'python-dateutil': 'dateutil', 'scikit-learn': 'sklearn', 'opencv-python': 'cv2', 'python-dotenv': 'dotenv', pyjwt: 'jwt', protobuf: 'google', 'typing-extensions': 'typing_extensions', 'python-multipart': 'multipart', 'email-validator': 'email_validator', psycopg2: 'psycopg2', 'psycopg2-binary': 'psycopg2', 'psycopg-binary': 'psycopg' };
export function measureUsage(root, deps, files = repoFiles(root)) {
  const src = files.filter((f) => !isVendored(f) && !/(?:^|\/)node_modules\//.test(f) && !isTest(f));
  const importers = new Map(deps.map((d) => [d.key, new Set()]));
  const byEco = (eco) => deps.filter((d) => d.ecosystem === eco);
  const js = new Set(byEco('js').map((d) => d.name));
  const go = byEco('go').map((d) => d.name).sort((a, b) => b.length - a.length);
  const py = new Map(byEco('python').map((d) => [PY_IMPORT[d.name] || d.name.replace(/-/g, '_'), d.key]));
  const rs = new Map(byEco('rust').map((d) => [d.name.replace(/-/g, '_'), d.key]));
  const jvm = byEco('jvm').map((d) => [d.name.split(':')[0], d.key]);
  for (const f of src) {
    const ext = f.slice(f.lastIndexOf('.'));
    if (!/^\.(?:[cm]?[jt]sx?|vue|svelte|go|py|rs|java|kt)$/.test(ext)) continue;
    const text = readText(root, f) || '';
    if (/^\.(?:[cm]?[jt]sx?|vue|svelte)$/.test(ext)) {
      for (const m of text.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|^\s*import\s+)['"]([^'"./][^'"]*)['"]/gm)) {
        const p = m[1].startsWith('@') ? m[1].split('/').slice(0, 2).join('/') : m[1].split('/')[0];
        if (js.has(p)) importers.get('js:' + p).add(f);
      }
    } else if (ext === '.go') {
      const block = [...text.matchAll(/^import\s*\(([\s\S]*?)^\)/gm)].map((m) => m[1]).join('\n') + '\n' + [...text.matchAll(/^import\s+(?:\w+\s+)?"[^"]+"/gm)].map((m) => m[0]).join('\n');
      for (const m of block.matchAll(/"([^"]+)"/g)) { const mod = go.find((g) => m[1] === g || m[1].startsWith(g + '/')); if (mod) importers.get('go:' + mod).add(f); }
    } else if (ext === '.py') {
      for (const m of text.matchAll(/^\s*(?:from|import)\s+([A-Za-z_][\w]*)/gm)) if (py.has(m[1])) importers.get(py.get(m[1])).add(f);
    } else if (ext === '.rs') {
      for (const [id, key] of rs) if (new RegExp('\\b' + id + '::|\\buse\\s+' + id + '\\b|extern\\s+crate\\s+' + id + '\\b').test(text)) importers.get(key).add(f);
    } else {
      for (const [g, key] of jvm) if (text.includes('import ' + g + '.') || text.includes('import static ' + g + '.')) importers.get(key).add(f);
    }
  }
  for (const d of deps) {
    const set = [...importers.get(d.key)];
    const dirs = new Set(set.map((f) => (f.includes('/') ? f.slice(0, f.lastIndexOf('/')) : '.')));
    // A Python or Java import name can differ from the package name, so zero matches there is not a measurement.
    if (!set.length && (d.ecosystem === 'python' || d.ecosystem === 'jvm')) { d.usage = { files: U, dirs: U, wrapped: U, exitCost: U }; continue; }
    const wrapped = set.length > 0 && dirs.size === 1;
    d.usage = { files: set.length, dirs: dirs.size, wrapped, exitCost: !set.length ? 'none' : wrapped || set.length <= 3 ? 'low' : set.length <= 20 ? 'medium' : 'high', sample: set.slice(0, 3) };
  }
  return deps;
}

// ---------- remote lookups ----------
export function client(fetchImpl, { concurrency = 8, timeoutMs = 15000, retries = 2 } = {}) {
  let active = 0;
  const queue = [], cache = new Map();
  const stats = { requests: 0, failed: 0, notFound: 0 };
  const pump = () => { while (active < concurrency && queue.length) { const [fn, res] = queue.shift(); active++; fn().then(res, () => res({ ok: false, status: 0 })).finally(() => { active--; pump(); }); } };
  const get = (url, init = {}) => {
    const key = url + (init.body || '');
    if (!cache.has(key)) cache.set(key, new Promise((res) => { queue.push([async () => {
      stats.requests++;
      for (let i = 0; i <= retries; i++) {
        try {
          const r = await fetchImpl(url, { ...init, signal: AbortSignal.timeout(timeoutMs), headers: { 'user-agent': 'stack-inventory', accept: 'application/json', ...(init.headers || {}) } });
          if (r.status === 404) { stats.notFound++; return { ok: false, status: 404 }; }
          if (r.ok) return { ok: true, data: await r.json() };
          if (r.status < 500 && r.status !== 429) break;
        } catch {}
        if (i < retries) await new Promise((s) => setTimeout(s, 400 * (i + 1)));
      }
      stats.failed++;
      return { ok: false, status: 0 };
    }, res]); pump(); }));
    return cache.get(key);
  };
  return { get, stats };
}

const enc = encodeURIComponent;
const DEPS = 'https://api.deps.dev/v3';
const pick = (r, fn) => (r?.ok ? fn(r.data) ?? U : U);

async function lookupDep(http, d, today) {
  const sys = ECOSYSTEMS[d.ecosystem].registry.depsDev;
  const pkgUrl = DEPS + '/systems/' + sys + '/packages/' + enc(d.name);
  const pkg = await http.get(pkgUrl);
  const versions = pkg.ok ? pkg.data.versions || [] : [];
  // Releases only: a prerelease or a Go pseudo-version (a commit, "v1.6.1-0.2024...") is not a release. A module
  // that never tagged one has only pseudo-versions, and those stand in.
  const tagged = versions.filter((v) => !/-/.test(norm(v.versionKey.version)));
  const stable = tagged.length ? tagged : versions;
  d.latest = pkg.ok ? (versions.find((v) => v.isDefault)?.versionKey.version || stable.map((v) => v.versionKey.version).sort(cmpVersion).pop() || U) : U;
  d.lastRelease = pkg.ok ? (stable.map((v) => v.publishedAt).filter(Boolean).sort().pop()?.slice(0, 10) || U) : U;
  d.behind = d.current === U || d.latest === U ? U : behind(d.current, d.latest);
  const ref = d.current !== U && versions.some((v) => v.versionKey.version === d.current) ? d.current : d.latest;
  const ver = ref === U ? null : await http.get(pkgUrl + '/versions/' + enc(ref));
  d.deprecated = ver ? pick(ver, (x) => Boolean(x.isDeprecated)) : U;
  d.licenses = ver ? pick(ver, (x) => (x.licenses || []).join(', ') || null) : U;
  // A Go module path on GitHub names its repository, so it stands in when deps.dev links none.
  const repo = (ver?.ok ? (ver.data.relatedProjects || []).find((p) => p.relationType === 'SOURCE_REPO')?.projectKey?.id : null) || (d.ecosystem === 'go' ? d.name.match(/^github\.com\/[^/]+\/[^/]+/)?.[0] : null);
  d.repo = repo || U;
  const proj = repo ? await http.get(DEPS + '/projects/' + enc(repo)) : null;
  d.scorecard = proj ? pick(proj, (x) => x.scorecard?.overallScore ?? null) : U;
  d.maintained = proj ? pick(proj, (x) => x.scorecard?.checks?.find((c) => c.name === 'Maintained')?.score ?? null) : U;
  d.stars = proj ? pick(proj, (x) => x.starsCount ?? null) : U;
  if (d.ecosystem === 'js') d.maintainers = pick(await http.get('https://registry.npmjs.org/' + d.name.replace('/', '%2F') + '/latest'), (x) => (Array.isArray(x.maintainers) ? x.maintainers.length : null));
  else if (d.ecosystem === 'rust') d.maintainers = pick(await http.get('https://crates.io/api/v1/crates/' + enc(d.name) + '/owners'), (x) => (Array.isArray(x.users) ? x.users.length : null));
  else d.maintainers = U;
  // A Go module's next major version is a different module path, so "latest" never shows it.
  if (d.ecosystem === 'go') {
    const m = d.name.match(/^(.*)\/v(\d+)$/);
    const next = m ? m[1] + '/v' + (Number(m[2]) + 1) : d.name + '/v2';
    const n = !/^gopkg\.in\//.test(d.name) ? await http.get(DEPS + '/systems/GO/packages/' + enc(next)) : null;
    d.newerMajor = n?.ok ? next + '@' + (n.data.versions.find((v) => v.isDefault)?.versionKey.version || n.data.versions.map((v) => v.versionKey.version).sort(cmpVersion).pop()) : n && n.status === 404 ? null : n ? U : null;
  }
  d.flags = flags(d, today);
}

export function flags(d, today) {
  const out = [];
  if (Array.isArray(d.advisories) && d.advisories.length) out.push('vulnerable');
  if (d.deprecated === true) out.push('deprecated');
  if (d.behind === 'major' || (d.newerMajor && d.newerMajor !== U)) out.push('major-behind');
  if (d.lastRelease !== U && d.lastRelease && (Date.parse(today) - Date.parse(d.lastRelease)) / 864e5 > 730) out.push('stale');
  if (typeof d.scorecard === 'number' && d.scorecard < 4) out.push('low-scorecard');
  return out;
}

async function osv(http, deps, versionOf = (d) => d.current) {
  const withVer = deps.filter((d) => versionOf(d) !== U);
  for (const d of deps) d.advisories = U;
  for (let i = 0; i < withVer.length; i += 500) {
    const chunk = withVer.slice(i, i + 500);
    const r = await http.get('https://api.osv.dev/v1/querybatch', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        queries: chunk.map((d) => {
          const ver = versionOf(d);
          return { package: { name: d.name, ecosystem: ECOSYSTEMS[d.ecosystem].registry.osv }, version: d.ecosystem === 'go' ? ver : norm(ver) };
        }),
      }),
    });
    if (r.ok) chunk.forEach((d, j) => { d.advisories = (r.data.results?.[j]?.vulns || []).map((v) => v.id); });
  }
}

async function lookupRuntime(http, rt, today) {
  const r = await http.get('https://endoflife.date/api/' + rt.product + '.json');
  if (!r.ok || !Array.isArray(r.data)) { Object.assign(rt, { cycle: U, eol: U, latestInCycle: U, newestCycle: U, status: U }); return; }
  const v = rt.version;
  // An exact or prefix match ("1.25.3" is in cycle "1.25"); else a tag that names only the major ("redis:7") runs the
  // newest cycle of that major, which endoflife.date lists first.
  const cycle = r.data.filter((c) => v === String(c.cycle) || v.startsWith(c.cycle + '.')).sort((a, b) => String(b.cycle).length - String(a.cycle).length)[0] || r.data.find((c) => String(c.cycle).startsWith(v + '.'));
  rt.newestCycle = String(r.data[0]?.cycle ?? U);
  if (!cycle) { Object.assign(rt, { cycle: U, eol: U, latestInCycle: U, status: U }); return; }
  rt.cycle = String(cycle.cycle);
  rt.eol = cycle.eol;
  rt.latestInCycle = cycle.latest ?? U;
  const eolDate = typeof cycle.eol === 'string' ? Date.parse(cycle.eol) : null;
  const now = Date.parse(today);
  rt.status = cycle.eol === true || (eolDate && eolDate < now) ? 'end-of-life' : eolDate && eolDate - now < 180 * 864e5 ? 'ends-within-6-months' : 'supported';
}

const PREFIX = { npm: 'js', go: 'go', pypi: 'python', cargo: 'rust', maven: 'jvm' };
export function parsePackages(spec) {
  return String(spec).split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
    const i = s.indexOf(':');
    const eco = PREFIX[s.slice(0, i).toLowerCase()];
    if (!eco) throw new Error('unknown package prefix in "' + s + '"; use npm:, go:, pypi:, cargo: or maven:');
    const name = eco === 'python' ? pyName(s.slice(i + 1)) : s.slice(i + 1);
    return { key: eco + ':' + name, ecosystem: eco, name, current: U, domain: domainOf(name), candidate: true };
  });
}

export function compare(prev, next) {
  const changes = [];
  const old = new Map((prev.dependencies || []).map((d) => [d.key, d]));
  const now = new Map((next.dependencies || []).map((d) => [d.key, d]));
  for (const [k, d] of now) {
    const o = old.get(k);
    if (!o) { changes.push({ kind: 'added', key: k }); continue; }
    const newAdv = Array.isArray(d.advisories) ? d.advisories.filter((a) => !(Array.isArray(o.advisories) && o.advisories.includes(a))) : [];
    if (newAdv.length) changes.push({ kind: 'new-advisories', key: k, detail: newAdv.join(', ') });
    if (d.deprecated === true && o.deprecated !== true) changes.push({ kind: 'deprecated', key: k });
    if (d.behind === 'major' && o.behind !== 'major') changes.push({ kind: 'major-behind', key: k, detail: d.current + ' -> ' + d.latest });
  }
  for (const k of old.keys()) if (!now.has(k)) changes.push({ kind: 'removed', key: k });
  const oldRt = new Map((prev.runtimes || []).map((r) => [r.product + '@' + r.version, r]));
  for (const r of next.runtimes || []) if (r.status === 'end-of-life' || r.status === 'ends-within-6-months') { const o = oldRt.get(r.product + '@' + r.version); if (!o || o.status !== r.status) changes.push({ kind: 'runtime-' + r.status, key: r.product + '@' + r.version, detail: 'eol ' + r.eol }); }
  return changes;
}

export function isPrivateDep(d, excludePrefixes = []) {
  const name = String(d.name || '');
  if (excludePrefixes.some((p) => p && (name === p || name.startsWith(p)))) return true;
  if (d.ecosystem === 'go') {
    const host = name.split('/')[0] || '';
    if (!host.includes('.')) return true;
    if (/(?:^|\.)(?:local|localhost|internal|corp|lan|home|arpa)$/i.test(host)) return true;
    if (/^(?:10\.|127\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(host)) return true;
  }
  return false;
}

export async function inventory(root, opts = {}) {
  const today = opts.today || new Date().toISOString().slice(0, 10);
  const packagesOnly = Boolean(opts.packagesOnly);
  const files = packagesOnly ? [] : repoFiles(root);
  const deps = packagesOnly ? [] : measureUsage(root, readDependencies(root, files), files);
  const runtimes = packagesOnly ? [] : readRuntimes(root, files);
  const candidates = opts.packages ? parsePackages(opts.packages) : [];
  const excludePrefixes = String(opts.exclude || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  // Offline by default for repository scans; require --online (or explicit test fetch / packagesOnly) to send network requests.
  const isOffline = Boolean(opts.offline) || (!opts.online && !opts.fetch && !packagesOnly);
  const fetchImpl = isOffline ? () => Promise.reject(new Error('offline')) : opts.fetch || globalThis.fetch;
  const http = client(fetchImpl, { concurrency: Number(opts.concurrency || 8), retries: isOffline ? 0 : opts.retries ?? 2, timeoutMs: opts.timeoutMs || 15000 });

  const publicDeps = [];
  const publicCandidates = [];
  const markSkippedPrivate = (d) =>
    Object.assign(d, {
      skippedPrivate: true,
      latest: U,
      lastRelease: U,
      behind: U,
      deprecated: U,
      licenses: U,
      repo: U,
      scorecard: U,
      maintained: U,
      stars: U,
      maintainers: U,
      advisories: U,
      flags: [],
    });

  for (const d of deps) {
    if (isPrivateDep(d, excludePrefixes)) markSkippedPrivate(d);
    else publicDeps.push(d);
  }
  for (const c of candidates) {
    if (isPrivateDep(c, excludePrefixes)) markSkippedPrivate(c);
    else publicCandidates.push(c);
  }

  if (isOffline) {
    for (const d of [...publicDeps, ...publicCandidates]) {
      Object.assign(d, {
        latest: U,
        lastRelease: U,
        behind: U,
        deprecated: U,
        licenses: U,
        repo: U,
        scorecard: U,
        maintained: U,
        stars: U,
        maintainers: U,
        advisories: U,
        flags: [],
      });
    }
    for (const rt of runtimes) {
      Object.assign(rt, { cycle: U, eol: U, latestInCycle: U, newestCycle: U, status: U });
    }
  } else {
    if (publicDeps.length) await osv(http, publicDeps);
    await Promise.all([...publicDeps, ...publicCandidates].map((d) => lookupDep(http, d, today)));
    if (publicCandidates.length) {
      await osv(http, publicCandidates, (c) => c.latest);
      for (const c of publicCandidates) c.flags = flags(c, today);
    }
    await Promise.all(runtimes.map((rt) => lookupRuntime(http, rt, today)));
  }

  const unknownLatest = deps.filter((d) => d.latest === U).length;
  const skippedPrivateCount = (deps.length - publicDeps.length) + (candidates.length - publicCandidates.length);
  return {
    generated: today, root: packagesOnly ? 'packages-only' : basename(root), ecosystems: [...new Set([...deps, ...candidates].map((d) => d.ecosystem))],
    sources: isOffline ? [] : ['deps.dev', 'api.osv.dev', 'endoflife.date', 'registry.npmjs.org', 'crates.io'],
    lookups: { ...http.stats, offline: isOffline, skippedPrivate: skippedPrivateCount },
    summary: { dependencies: deps.length, runtimes: runtimes.length, unknownLatest, vulnerable: deps.filter((d) => d.flags.includes('vulnerable')).length, majorBehind: deps.filter((d) => d.flags.includes('major-behind')).length, deprecated: deps.filter((d) => d.deprecated === true).length },
    domains: DOMAIN_TITLES,
    runtimes, dependencies: deps, candidates,
  };
}

function text(inv, changes) {
  const lines = ['stack inventory of ' + inv.root + ' on ' + inv.generated + ': ' + inv.summary.dependencies + ' direct dependencies, ' + inv.summary.runtimes + ' runtimes; ' + inv.lookups.requests + ' lookups, ' + inv.lookups.failed + ' failed, ' + inv.lookups.notFound + ' not found'];
  for (const r of inv.runtimes) lines.push('  runtime ' + r.product + ' ' + r.version + ' (' + r.source + '): ' + r.status + (r.eol !== U ? ', eol ' + r.eol : '') + ', newest cycle ' + r.newestCycle);
  const by = {};
  for (const d of inv.dependencies) (by[d.domain] ||= []).push(d);
  for (const [dom, list] of Object.entries(by).sort()) {
    lines.push('== ' + (inv.domains[dom] || dom) + ' (' + list.length + ')');
    for (const d of list) lines.push('  ' + d.key + ' ' + d.current + ' -> ' + d.latest + ' [' + d.behind + ']' + (d.newerMajor && d.newerMajor !== U ? ' newer module ' + d.newerMajor : '') + ' last ' + d.lastRelease + ' score ' + d.scorecard + ' maint ' + d.maintainers + ' vulns ' + (Array.isArray(d.advisories) ? d.advisories.length : U) + ' files ' + d.usage.files + (d.usage.wrapped === true ? ' wrapped' : '') + (d.flags.length ? '  ' + d.flags.join(' ') : ''));
  }
  for (const c of inv.candidates) {
    lines.push(
      '  candidate ' + c.key +
      ' latest ' + c.latest +
      (c.newerMajor && c.newerMajor !== U ? ' newer module ' + c.newerMajor : '') +
      ' last ' + c.lastRelease +
      ' score ' + c.scorecard +
      ' maint ' + c.maintainers +
      ' vulns ' + (Array.isArray(c.advisories) ? c.advisories.length : U) +
      (c.deprecated === true ? ' deprecated' : '') +
      (c.licenses && c.licenses !== U ? ' license ' + c.licenses : '') +
      (c.flags?.length ? '  ' + c.flags.join(' ') : '')
    );
  }
  if (changes) { lines.push('== changes since the previous inventory (' + changes.length + ')'); for (const c of changes) lines.push('  ' + c.kind + ' ' + c.key + (c.detail ? ': ' + c.detail : '')); }
  return lines.join('\n');
}

export function isPackagesOnlyCli(opts) {
  return Boolean(opts.packages) && (!opts.rest || opts.rest.length === 0) && !opts.previous && !opts.out;
}

if (isMain(import.meta.url)) {
  const o = parseArgs();
  const inv = await inventory(o.root, { ...o, packagesOnly: isPackagesOnlyCli(o) });
  if (o.previous) inv.changes = compare(JSON.parse(readFileSync(o.previous, 'utf8')), inv);
  if (o.out) writeFileSync(o.out, JSON.stringify(inv, null, 2) + '\n');
  if (o.json) process.stdout.write(JSON.stringify(inv, null, 2) + '\n');
  else console.log(text(inv, inv.changes));
  const all = inv.lookups.requests > 0 && inv.lookups.failed === inv.lookups.requests;
  if (all) console.error('every remote lookup failed (network unavailable or blocked): remote values are "unknown", so this run is not a result');
  else if (inv.lookups.failed) console.error(inv.lookups.failed + ' of ' + inv.lookups.requests + ' lookups failed after retries; those values are "unknown"');
  process.exitCode = all ? 2 : 0;
}
