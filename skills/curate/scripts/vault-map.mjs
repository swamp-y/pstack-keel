#!/usr/bin/env node
// vault-map.mjs: read-only map of an Obsidian vault for placement decisions.
// Usage: node vault-map.mjs [--vault <dir>] <command>
//   tree [subdir] [--all]  folders and notes, with title, updated date, size, inbound link count (collapses sessions/sources unless --all)
//   topic <t1,t2,...>      notes whose title, path or body mention the terms, ranked by hits
//   backlinks <note>       notes that link to <note> (basename or vault-relative path, no .md)
//   check [subdir]         broken wikilinks, notes no other note links to, ambiguous names (scoped to subdir if given)
//   audit [subdir]         lines carrying unverified/inferred/open claim markers (scoped to subdir if given)
// The vault is --vault, else $OBSIDIAN_VAULT, else the current directory.
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, relative, basename, extname, sep } from 'node:path';

const args = process.argv.slice(2);
let vault = process.env.OBSIDIAN_VAULT || process.cwd();
const vi = args.indexOf('--vault');
if (vi >= 0) { vault = args[vi + 1]; args.splice(vi, 2); }
const showAll = args.includes('--all');
if (showAll) args.splice(args.indexOf('--all'), 1);
const [cmd, arg] = args;
if (!existsSync(join(vault, '.obsidian'))) {
  console.error('not a vault (no .obsidian folder): ' + vault);
  process.exit(2);
}
const SKIP = new Set(['.obsidian', '.trash', '.git', 'node_modules']);
const ASSET = /\.(png|jpe?g|gif|webp|svg|pdf|mp4|mov|webm|canvas|base|excalidraw|c?m?js|json)$/i;
const RAW_SLOT = /(^|\/)(sessions|sources|goals)\//i;
const EXEMPT_ORPHAN = /(^|\/)(archive|_?归档|Clippings|templates?|sessions|sources|goals|02-目标引擎)\//i;

const notes = [];      // {rel, name, body, title, updated, size}
const assets = new Set();
const unreadable = [];
(function walk(dir) {
  let entries;
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch (e) { unreadable.push(relative(vault, dir) + ' (' + e.code + ')'); return; }
  for (const d of entries) {
    if (SKIP.has(d.name)) continue;
    const p = join(dir, d.name);
    if (d.isDirectory()) { walk(p); continue; }
    const rel = relative(vault, p).split(sep).join('/');
    if (extname(d.name) === '.md') {
      let body = '';
      try { body = readFileSync(p, 'utf8'); } catch (e) { unreadable.push(rel + ' (' + e.code + ')'); continue; }
      const fm = body.startsWith('---') ? body.slice(3, body.indexOf('\n---', 3)) : '';
      const title = (fm.match(/^title:\s*(.+)$/m) || body.match(/^#\s+(.+)$/m) || [])[1] || '';
      const updated = (fm.match(/^updated:\s*(\S+)/m) || fm.match(/^date:\s*(\S+)/m) || [])[1] || '';
      notes.push({ rel, name: basename(d.name, '.md'), body, title: title.trim(), updated, size: statSync(p).size, lines: body.split(/\r?\n/).length });
    } else if (ASSET.test(d.name)) {
      assets.add(d.name); assets.add(rel);
    }
  }
})(vault);

const byName = new Map(); const byPath = new Map();
for (const n of notes) {
  byPath.set(n.rel.replace(/\.md$/, ''), n);
  if (!byName.has(n.name)) byName.set(n.name, []);
  byName.get(n.name).push(n);
}
const resolve = (target) => {
  const t = target.replace(/\.md$/, '');
  if (byPath.has(t)) return byPath.get(t);
  const hit = byName.get(t.split('/').pop());
  return hit ? hit[0] : null;
};
const LINK = /!?\[\[([^\]|#^]+)(?:[#^][^\]|]*)?(?:\|[^\]]*)?\]\]/g;
const outLinks = new Map(); const inbound = new Map(); const broken = [];
for (const n of notes) {
  const text = n.body.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
  const targets = new Set();
  for (const m of text.matchAll(LINK)) {
    const raw = m[1].replace(/\\$/, '').trim();
    if (!raw) continue;
    const t = resolve(raw);
    if (t) { targets.add(t.rel); if (t.rel !== n.rel) inbound.set(t.rel, (inbound.get(t.rel) || 0) + 1); }
    else if (!assets.has(raw) && !assets.has(raw.split('/').pop())) broken.push(n.rel + ' -> [[' + raw + ']]');
  }
  outLinks.set(n.rel, targets);
}

// ASCII terms match whole words, case-insensitive (NAT does not match NATIVE); other terms match as substrings.
const termRe = (t) => {
  const esc = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return /^[\x20-\x7e]+$/.test(t) ? new RegExp('(?<![A-Za-z0-9])' + esc + '(?![A-Za-z0-9])', 'gi') : new RegExp(esc, 'g');
};
const line = (n) => '  ' + n.rel + (n.title && n.title !== n.name ? '  | ' + n.title : '') + '  | ' + (n.updated || '-') + '  | ' + Math.round(n.size / 1024) + 'K/' + n.lines + 'L  | in:' + (inbound.get(n.rel) || 0);

if (cmd === 'tree') {
  const scope = (arg || '').replace(/\/$/, '');
  const list = notes.filter(n => !scope || n.rel.startsWith(scope + '/')).sort((a, b) => a.rel.localeCompare(b.rel));
  const dirCounts = new Map();
  for (const n of list) {
    if (!showAll && RAW_SLOT.test(n.rel)) continue;
    const d = n.rel.includes('/') ? n.rel.slice(0, n.rel.lastIndexOf('/')) : '.';
    dirCounts.set(d, (dirCounts.get(d) || 0) + 1);
  }
  let dir = null;
  const collapsed = new Map();
  for (const n of list) {
    if (!showAll && RAW_SLOT.test(n.rel)) {
      const m = n.rel.match(/^(.*?(?:^|\/)(?:sessions|sources))\//i);
      const slotDir = m ? m[1] : (n.rel.includes('/') ? n.rel.slice(0, n.rel.lastIndexOf('/')) : '.');
      collapsed.set(slotDir, (collapsed.get(slotDir) || 0) + 1);
      continue;
    }
    const d = n.rel.includes('/') ? n.rel.slice(0, n.rel.lastIndexOf('/')) : '.';
    if (d !== dir) { console.log(d + '/ (' + (dirCounts.get(d) || 0) + ')'); dir = d; }
    console.log(line(n));
  }
  if (collapsed.size) {
    console.log('\ncollapsed raw slots (pass --all to expand):');
    for (const [sd, cnt] of [...collapsed].sort((a, b) => a[0].localeCompare(b[0]))) {
      console.log(`  ${sd}/ (${cnt} notes)`);
    }
  }
  console.log('\n' + list.length + ' notes');
} else if (cmd === 'topic') {
  const terms = (arg || '').split(',').map(s => s.trim()).filter(Boolean);
  if (!terms.length) { console.error('topic needs terms: topic NAT,Tailscale'); process.exit(2); }
  const rows = [];
  for (const n of notes) {
    const hay = n.rel + '\n' + n.body;
    const per = terms.map(t => (hay.match(termRe(t)) || []).length);
    const total = per.reduce((a, b) => a + b, 0);
    if (total) rows.push([total, n, per]);
  }
  rows.sort((a, b) => b[0] - a[0]);
  for (const [total, n, per] of rows.slice(0, 40)) console.log(line(n) + '  | hits ' + terms.map((t, i) => t + ':' + per[i]).join(' '));
  console.log('\n' + rows.length + ' notes mention at least one term');
} else if (cmd === 'backlinks') {
  const t = resolve(arg || '');
  if (!t) { console.error('no note named ' + arg); process.exit(2); }
  for (const [from, targets] of outLinks) if (from !== t.rel && targets.has(t.rel)) console.log('  ' + from);
  const dup = byName.get(t.name) || [];
  if (dup.length > 1) console.log('\nwarning: ' + dup.length + ' notes share the name "' + t.name + '": ' + dup.map(d => d.rel).join(', '));
} else if (cmd === 'check') {
  const scope = (arg || '').replace(/\/$/, '');
  const inScope = (rel) => !scope || rel.startsWith(scope + '/');
  const brokenHere = broken.filter(b => inScope(b));
  console.log('broken links (' + brokenHere.length + '):');
  for (const b of brokenHere) console.log('  ' + b);
  const orphans = notes.filter(n => inScope(n.rel) && !(inbound.get(n.rel) > 0) && !EXEMPT_ORPHAN.test(n.rel));
  console.log('\nnotes with no inbound link (' + orphans.length + '):');
  for (const n of orphans) console.log('  ' + n.rel);
  const dupNames = [...byName].filter(([, v]) => {
    const active = v.filter(x => !EXEMPT_ORPHAN.test(x.rel));
    return active.length > 1 && active.some(x => inScope(x.rel));
  });
  if (dupNames.length) { console.log('\nnames used by more than one note (links to them are ambiguous):'); for (const [k, v] of dupNames) console.log('  ' + k + ': ' + v.map(x => x.rel).join(', ')); }
  process.exitCode = brokenHere.length ? 1 : 0;
} else if (cmd === 'audit') {
  const scope = (arg || '').replace(/\/$/, '');
  const inScope = (rel) => !scope || rel.startsWith(scope + '/');
  const MARKER = /\[(open|inferred)\]|(?<![A-Za-z0-9])unverified(?![A-Za-z0-9])|未核实|待核实/i;
  let totalHits = 0;
  let totalNotes = 0;
  for (const n of notes.filter(n => inScope(n.rel) && !EXEMPT_ORPHAN.test(n.rel)).sort((a, b) => a.rel.localeCompare(b.rel))) {
    const hits = [];
    let inFence = false;
    const lines = n.body.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      if (/^\s*```/.test(lines[i])) { inFence = !inFence; continue; }
      if (inFence) continue;
      if (MARKER.test(lines[i])) {
        const snippet = lines[i].trim().replace(/\s+/g, ' ');
        hits.push(`  L${i + 1}: ${snippet.length > 120 ? snippet.slice(0, 120) + '…' : snippet}`);
      }
    }
    if (hits.length) {
      totalNotes++;
      totalHits += hits.length;
      console.log(`${n.rel} (${hits.length})`);
      for (const h of hits) console.log(h);
    }
  }
  console.log(`\n${totalHits} unverified/open markers across ${totalNotes} notes`);
} else {
  console.error('commands: tree [subdir] | topic <terms> | backlinks <note> | check [subdir] | audit [subdir]');
  process.exit(2);
}
if (unreadable.length) console.error('\nunreadable (skipped): ' + unreadable.join(', '));
