#!/usr/bin/env node
// Static verifier for self-contained offline folio HTML pages.
// Usage: node verify.mjs <page.html> [more.html ...] [--root <repoDir>]
// Exit 0: all checks pass; 1: one or more failures; 2: bad usage.
// Zero external dependencies (Node built-ins only).
import { existsSync, readFileSync, statSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';

const args = process.argv.slice(2);
const files = [];
let root = null;

for (let i = 0; i < args.length; i++) {
  if (args[i] === '--root') {
    root = args[++i];
    if (!root) {
      console.error('error: --root requires a directory path');
      process.exit(2);
    }
  } else if (args[i].startsWith('-')) {
    console.error('unknown flag: ' + args[i]);
    process.exit(2);
  } else {
    files.push(args[i]);
  }
}

if (!files.length) {
  console.error('usage: node verify.mjs <page.html> [more.html ...] [--root <repoDir>]');
  process.exit(2);
}

const lineCounts = new Map();
function countLines(filePath) {
  if (!lineCounts.has(filePath)) {
    lineCounts.set(filePath, readFileSync(filePath, 'utf8').split('\n').length);
  }
  return lineCounts.get(filePath);
}

const decode = (s) =>
  s
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

const isRemote = (u) => /^(https?:)?\/\//i.test(u);
const isInline = (u) => /^(data:|blob:|#|about:blank$|javascript:void)/i.test(u) || u === '';
const fontHint = (u) =>
  /fonts\.(googleapis|gstatic)\.com|\.(woff2?|ttf|otf)(\?|$)/i.test(u)
    ? ' (web font disallowed: use system font stack)'
    : '';

let failed = false;

for (const file of files) {
  if (!existsSync(file) || !statSync(file).isFile()) {
    console.error('FAIL ' + file + ' (file not found)');
    failed = true;
    continue;
  }

  const html = readFileSync(file, 'utf8');
  const errors = [];
  const notes = [];

  // 1. Document structure
  if (!/<!doctype\s+html>/i.test(html)) errors.push('missing <!doctype html>');
  if (!/<html\b[^>]*\slang=["'][^"']+["']/i.test(html)) errors.push('missing lang attribute on <html>');
  if (!/<meta\b[^>]*name=["']viewport["'][^>]*>/i.test(html)) errors.push('missing <meta name="viewport">');
  if (!/<title\b[^>]*>[\s\S]*?<\/title>/i.test(html)) errors.push('missing <title>');
  const h1Count = (html.match(/<h1\b/gi) || []).length;
  if (h1Count !== 1) errors.push('expected exactly one <h1>, found ' + h1Count);

  // 2. Offline single-file contract (resource tags, CSS, and scripts)
  const resourceTags =
    html.match(/<(script|link|img|iframe|video|audio|source|embed|object|track|input)\b[^>]*>/gi) || [];
  for (const tag of resourceTags) {
    const tagName = tag.match(/^<(\w+)/)[1].toLowerCase();
    for (const attr of ['src', 'href', 'data', 'poster', 'srcset']) {
      const m = tag.match(new RegExp('\\s' + attr + '\\s*=\\s*("([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i'));
      if (!m) continue;
      if (tagName === 'link' && attr === 'href' && /rel\s*=\s*["']?(canonical|author|license)/i.test(tag)) {
        continue;
      }
      const rawVal = decode(m[2] ?? m[3] ?? m[4] ?? '').trim();
      const urls = attr === 'srcset' ? rawVal.split(',').map((x) => x.trim().split(/\s+/)[0]) : [rawVal];
      for (const u of urls) {
        if (isInline(u)) continue;
        errors.push(
          (isRemote(u) ? 'external resource' : 'separate local file') +
            ` in <${tagName} ${attr}>: ${u}${fontHint(u)}`,
        );
      }
    }
  }

  const styles =
    (html.match(/<style\b[^>]*>[\s\S]*?<\/style>/gi) || []).join('\n') +
    '\n' +
    (html.match(/\sstyle\s*=\s*"[^"]*"/gi) || []).join('\n');

  for (const m of styles.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/gi)) {
    const u = m[1].trim();
    if (!isInline(u)) errors.push(`CSS url() loads ${u}${fontHint(u)}`);
  }
  if (/@font-face/i.test(styles)) {
    errors.push('@font-face disallowed: use system font stacks for instant offline rendering');
  }
  for (const m of styles.matchAll(/@import\s+(?:url\()?\s*['"]?([^'");]+)/gi)) {
    errors.push('CSS @import loads ' + m[1].trim());
  }

  const scripts = (html.match(/<script\b(?![^>]*type=["']application\/json)[^>]*>[\s\S]*?<\/script>/gi) || []).join(
    '\n',
  );
  for (const m of scripts.matchAll(/\b(fetch|XMLHttpRequest|import\s*\(|new\s+WebSocket|EventSource)\b/g)) {
    errors.push('inline script makes a network call: ' + m[1]);
  }

  // 3. Theme, print, and inline SVG hygiene
  if (!/prefers-color-scheme\s*:\s*dark/i.test(styles) && !/data-theme=["']?dark["']?/i.test(styles)) {
    errors.push('missing dark-mode styling (prefers-color-scheme: dark or [data-theme="dark"])');
  }
  if (!/@media\s+print/i.test(styles)) {
    notes.push('no @media print block found (recommended for clean PDF/print output)');
  }

  const svgOpens = html.match(/<svg\b[^>]*>/gi) || [];
  const svgCloses = html.match(/<\/svg>/gi) || [];
  if (svgOpens.length !== svgCloses.length) {
    errors.push(`unbalanced <svg> tags: ${svgOpens.length} open vs ${svgCloses.length} close`);
  }
  svgOpens.forEach((tag, idx) => {
    if (!/\bviewBox\s*=/i.test(tag)) {
      errors.push(`inline <svg> #${idx + 1} is missing viewBox`);
    }
    if (!/\brole\s*=\s*["']img["']/i.test(tag) && !/\baria-hidden\s*=\s*["']true["']/i.test(tag)) {
      errors.push(`inline <svg> #${idx + 1} needs role="img" (with aria-label) or aria-hidden="true"`);
    }
  });

  // 4. Evidence integrity (data-src)
  const refs = new Set();
  for (const m of html.matchAll(/\sdata-src="([^"]+)"/g)) refs.add(decode(m[1]).trim());
  let checked = 0;
  for (const ref of refs) {
    if (/^(https?:|cmd:|doc:|chat:)/i.test(ref)) continue;
    const m = ref.match(/^(.*?)(?::(\d+)(?:-(\d+))?)?$/);
    const relPath = m[1];
    if (isAbsolute(relPath) || /^(~|[A-Za-z]:[\\/])/.test(relPath)) {
      errors.push(`data-src uses a machine-specific path: ${ref} (use a repo-relative path)`);
      continue;
    }
    if (!root) continue;
    checked++;
    const abs = join(root, relPath);
    if (!existsSync(abs) || !statSync(abs).isFile()) {
      errors.push(`data-src does not resolve: ${ref} (file not found under ${resolve(root)})`);
      continue;
    }
    const startLine = Number(m[2] || 0);
    const endLine = Number(m[3] || m[2] || 0);
    const total = countLines(abs);
    if (startLine && endLine < startLine) {
      errors.push(`data-src has inverted line range: ${ref}`);
    } else if (endLine && endLine > total) {
      errors.push(`data-src line out of bounds: ${ref} (file has ${total} lines)`);
    }
  }
  if (!root && refs.size) {
    notes.push(`${refs.size} data-src refs not checked on disk: pass --root <repoDir> to verify`);
  }

  const sizeKiB = (Buffer.byteLength(html) / 1024).toFixed(1);
  const summary = `${sizeKiB} KiB, ${svgOpens.length} svg, ${refs.size} data-src` +
    (root ? ` (${checked} checked against ${resolve(root)})` : '');
  console.log((errors.length ? 'FAIL ' : 'ok   ') + file + `  [${summary}]`);
  for (const e of errors) console.log('  x ' + e);
  for (const n of notes) console.log('  - ' + n);
  if (errors.length) failed = true;
}

process.exit(failed ? 1 : 0);
