// File and argument helpers for stack.mjs and radar.mjs. Node built-ins only.
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readdirSync, readFileSync, statSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

export function parseArgs(argv = process.argv.slice(2)) {
  const opts = { root: process.cwd(), json: false, rest: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') opts.json = true;
    else if (a.startsWith('--')) {
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) opts[a.slice(2)] = true;
      else { opts[a.slice(2)] = next; i++; }
    } else opts.rest.push(a);
  }
  if (opts.rest[0]) opts.root = resolve(opts.rest[0]);
  return opts;
}

const git = (root, ...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 512 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
const isGitRepo = (root) => { try { return git(root, 'rev-parse', '--show-toplevel').trim() === resolve(root) || existsSync(join(root, '.git')); } catch { return false; } };

const SKIP_WALK = new Set(['.git', 'node_modules']);
const fileCache = new Map();
// Tracked files when root is a git repository; otherwise every file under root.
export function repoFiles(root) {
  if (fileCache.has(root)) return fileCache.get(root);
  let out;
  if (isGitRepo(root)) out = git(root, 'ls-files', '-z').split('\0').filter(Boolean).filter((f) => { try { lstatSync(join(root, f)); return true; } catch { return false; } });
  else {
    out = [];
    const walk = (dir, rel) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        if (SKIP_WALK.has(e.name)) continue;
        const r = rel ? rel + '/' + e.name : e.name;
        if (e.isDirectory()) walk(join(dir, e.name), r);
        else if (e.isFile() || e.isSymbolicLink()) out.push(r);
      }
    };
    walk(root, '');
  }
  fileCache.set(root, out);
  return out;
}

const textCache = new Map();
// Text content, or null for binary or oversized files.
export function readText(root, rel, max = 2 * 1024 * 1024) {
  const p = join(root, rel);
  if (textCache.has(p)) return textCache.get(p);
  let out = null;
  try {
    if (statSync(p).size <= max) {
      const buf = readFileSync(p);
      if (!buf.subarray(0, 8000).includes(0)) out = buf.toString('utf8');
    }
  } catch { out = null; }
  textCache.set(p, out);
  return out;
}

export function readJson(root, rel) {
  const t = readText(root, rel);
  if (!t) return null;
  try { return JSON.parse(stripJsonc(t)); } catch { return null; }
}

// JSONC: drop comments outside strings and trailing commas.
function stripJsonc(text) {
  let out = '', i = 0, str = false;
  while (i < text.length) {
    const c = text[i];
    if (str) { out += c; if (c === '\\') { out += text[i + 1] ?? ''; i += 2; continue; } if (c === '"') str = false; i++; continue; }
    if (c === '"') { str = true; out += c; i++; continue; }
    if (c === '/' && text[i + 1] === '/') { while (i < text.length && text[i] !== '\n') i++; continue; }
    if (c === '/' && text[i + 1] === '*') { i = text.indexOf('*/', i + 2); i = i < 0 ? text.length : i + 2; continue; }
    out += c; i++;
  }
  return out.replace(/,(\s*[}\]])/g, '$1');
}

export const isVendored = (f) => /(?:^|\/)(?:vendor|third_party|dist|build|generated|gen|node_modules|\.next|\.nuxt|coverage)\//.test(f) || /(?:\.d\.ts|\.min\.js|\.pb\.go|_gen\.go|\.gen\.go|\.sql\.go|_generated\.\w+)$/.test(f);

// True when the module is the script node was started with.
// Compare real paths: a skill install starts the script through a symlink.
export const isMain = (metaUrl) => Boolean(process.argv[1]) && realpathSync(fileURLToPath(metaUrl)) === realpathSync(resolve(process.argv[1]));
