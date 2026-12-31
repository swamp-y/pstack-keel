#!/usr/bin/env node
// Renders the technology radar as one self-contained HTML file from a stack
// inventory (stack.mjs --out) and the agent's assessment. The page works offline; fonts fall back to system faces.
//   node radar.mjs <inventory.json> [--assessment <assessment.json>] --out <radar.html>
// The assessment is JSON the agent writes after reading the inventory and searching for alternatives:
//   { "project": "name", "questions": ["a decision for the operator", ...],
//     "assign": { "js:foo": "logging" },                     // a domain for a package the table left in "other"
//     "domains": { "<domain id>": {
//         "verdict": "one sentence",
//         "rings": { "js:dayjs": "adopt" },                  // adopt | trial | assess | hold
//         "notes": { "js:dayjs": "why" },
//         "candidates": [ { "for": "js:dayjs", "name": "npm:date-fns", "kind": "replace", "ring": "assess",
//                           "gains": "", "migrationCost": "", "risk": "", "measured": "", "evidence": ["https://..."] } ] } } }
// At most three candidates per domain. "upgrade" means a newer version of the same library, "replace" another library.
// A candidate's data comes from the inventory's candidates (stack.mjs --packages). Exit 1 on an invalid assessment.
import { readFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { isMain, parseArgs } from './util.mjs';

export const RINGS = ['adopt', 'trial', 'assess', 'hold'];
const PREFIX = { npm: 'js', go: 'go', pypi: 'python', cargo: 'rust', maven: 'jvm' };
const U = 'unknown';

export function validate(a) {
  const errors = [];
  for (const [dom, d] of Object.entries(a.domains || {})) {
    for (const [k, r] of Object.entries(d.rings || {})) if (!RINGS.includes(r)) errors.push(dom + ': ring "' + r + '" for ' + k + ' is not one of ' + RINGS.join(', '));
    const c = d.candidates || [];
    if (c.length > 3) errors.push(dom + ': ' + c.length + ' candidates; keep the best three');
    for (const x of c) {
      if (!['upgrade', 'replace'].includes(x.kind)) errors.push(dom + ': candidate ' + x.name + ' needs kind "upgrade" or "replace"');
      if (!RINGS.includes(x.ring)) errors.push(dom + ': candidate ' + x.name + ' needs a ring');
      if (!PREFIX[String(x.name).split(':')[0]]) errors.push(dom + ': candidate ' + x.name + ' needs a prefix npm:, go:, pypi:, cargo: or maven:');
      for (const f of ['gains', 'migrationCost', 'risk']) if (!x[f]) errors.push(dom + ': candidate ' + x.name + ' has no ' + f);
    }
  }
  return errors;
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const val = (v) => (v === U || v === undefined || v === null ? '<span class="unk">unknown</span>' : esc(v));
const candKey = (name) => { const i = name.indexOf(':'); return PREFIX[name.slice(0, i)] + ':' + name.slice(i + 1); };
const link = (u) => (/^https?:\/\//.test(u) ? '<a href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(u.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60)) + '</a>' : esc(u));

export function render(inv, a = {}) {
  const assign = a.assign || {};
  const domains = a.domains || {};
  const ringOf = (d) => domains[d.domain]?.rings?.[d.key] || 'unassessed';
  const deps = inv.dependencies.map((d) => ({ ...d, domain: assign[d.key] || d.domain }));
  const byDomain = {};
  for (const d of deps) (byDomain[d.domain] ||= []).push(d);
  const cand = new Map((inv.candidates || []).map((c) => [c.key, c]));
  const counts = Object.fromEntries([...RINGS, 'unassessed'].map((r) => [r, deps.filter((d) => ringOf(d) === r).length]));
  const order = Object.keys(byDomain).sort((x, y) => Number(Boolean(domains[y])) - Number(Boolean(domains[x])) || (inv.domains[x] || x).localeCompare(inv.domains[y] || y));
  const eol = inv.runtimes.filter((r) => r.status === 'end-of-life' || r.status === 'ends-within-6-months').length;

  const board = RINGS.map((r) => {
    const items = [];
    for (const [dom, d] of Object.entries(domains)) {
      for (const [k, ring] of Object.entries(d.rings || {})) if (ring === r) items.push('<li><span class="mono">' + esc(k.replace(/^\w+:/, '')) + '</span><span class="dom">' + esc(inv.domains[dom] || dom) + '</span></li>');
      for (const c of d.candidates || []) if (c.ring === r) items.push('<li class="is-cand"><span class="mono">' + esc(c.name.replace(/^\w+:/, '')) + (c.kind === 'upgrade' && cand.get(candKey(c.name))?.latest && cand.get(candKey(c.name)).latest !== U ? ' ' + esc(cand.get(candKey(c.name)).latest) : '') + '</span><span class="chip chip-' + esc(c.kind) + '">' + esc(c.kind) + '</span><span class="dom">' + esc(inv.domains[dom] || dom) + '</span></li>');
    }
    return '<section class="col ring-' + r + '"><h3>' + r + ' <span class="n">' + items.length + '</span></h3><ul>' + (items.join('') || '<li class="empty">nothing placed here</li>') + '</ul></section>';
  }).join('');

  const rt = inv.runtimes.map((r) => '<tr><td class="mono">' + esc(r.product) + '</td><td class="mono num">' + esc(r.version) + '</td><td class="mono">' + val(r.cycle) + '</td><td><span class="st st-' + esc(r.status) + '">' + val(r.status) + '</span></td><td class="mono num">' + val(r.eol) + '</td><td class="mono num">' + val(r.newestCycle) + '</td><td class="src">' + esc(r.source) + '</td></tr>').join('');

  const sections = order.map((dom) => {
    const d = domains[dom] || {};
    const cards = (d.candidates || []).map((c) => {
      const x = cand.get(candKey(c.name)) || {};
      return '<article class="cand"><header><span class="mono strong">' + esc(c.name) + '</span><span class="chip chip-' + esc(c.kind) + '">' + esc(c.kind) + '</span><span class="ringtag ring-' + esc(c.ring) + '">' + esc(c.ring) + '</span>' + (c.for ? '<span class="for">for ' + esc(c.for) + '</span>' : '') + '</header>' +
        '<dl><dt>Gains</dt><dd>' + esc(c.gains) + '</dd><dt>Migration cost</dt><dd>' + esc(c.migrationCost) + '</dd><dt>Risk</dt><dd>' + esc(c.risk) + '</dd>' + (c.measured ? '<dt>Measured</dt><dd>' + esc(c.measured) + '</dd>' : '') + '</dl>' +
        '<p class="facts mono">latest ' + val(x.latest) + ' · released ' + val(x.lastRelease) + ' · scorecard ' + val(x.scorecard) + ' · maintainers ' + val(x.maintainers) + ' · stars ' + val(x.stars) + '</p>' +
        ((c.evidence || []).length ? '<p class="ev">' + c.evidence.map(link).join(' · ') + '</p>' : '') + '</article>';
    }).join('');
    const rows = byDomain[dom].map((x) => {
      const ring = ringOf(x);
      const adv = Array.isArray(x.advisories) ? x.advisories : null;
      const note = d.notes?.[x.key];
      return '<tr data-ring="' + ring + '" data-flags="' + esc((x.flags || []).join(' ')) + '" data-name="' + esc(x.key) + '"><td><span class="ringtag ring-' + ring + '">' + ring + '</span></td>' +
        '<td class="mono strong lib">' + esc(x.name) + '<div class="sub">' + esc(x.ecosystem) + ' · ' + esc(x.kind) + (note ? ' · ' + esc(note) : '') + '</div></td>' +
        '<td class="mono ver">' + val(x.current) + '</td><td class="mono ver">' + val(x.latest) + (x.newerMajor && x.newerMajor !== U ? '<div class="sub">module ' + esc(x.newerMajor) + '</div>' : '') + '</td>' +
        '<td><span class="bh bh-' + esc(x.behind) + '">' + val(x.behind) + '</span></td><td class="mono num">' + val(x.lastRelease) + '</td>' +
        '<td class="mono num">' + val(x.scorecard) + '</td><td class="mono num">' + val(x.maintainers) + '</td>' +
        '<td class="mono num">' + (adv ? (adv.length ? '<span class="bad" title="' + esc(adv.join(' ')) + '">' + adv.length + '</span>' : '0') : val(U)) + '</td>' +
        '<td class="mono num">' + val(x.usage?.files) + (x.usage?.wrapped === true ? '<div class="sub">wrapped</div>' : '') + '</td><td>' + val(x.usage?.exitCost) + '</td>' +
        '<td>' + (x.flags || []).map((f) => '<span class="flag flag-' + f + '">' + f + '</span>').join(' ') + '</td></tr>';
    }).join('');
    return '<section class="domain" id="d-' + esc(dom) + '"><header class="dh"><h2>' + esc(inv.domains[dom] || dom) + '</h2><span class="count">' + byDomain[dom].length + '</span>' + (d.verdict ? '<p class="verdict">' + esc(d.verdict) + '</p>' : '') + '</header>' +
      (cards ? '<div class="cands">' + cards + '</div>' : '') +
      '<div class="tw"><table><thead><tr><th>Ring</th><th>Library</th><th>Current</th><th>Latest</th><th>Behind</th><th>Last release</th><th>Scorecard</th><th>Maint.</th><th>Vulns</th><th>Files</th><th>Exit cost</th><th>Signals</th></tr></thead><tbody>' + rows + '</tbody></table></div></section>';
  }).join('');

  const changes = (inv.changes || []).length ? '<section class="panel"><h2>Since the previous radar</h2><ul class="plain">' + inv.changes.map((c) => '<li><span class="chip">' + esc(c.kind) + '</span> <span class="mono">' + esc(c.key) + '</span> ' + esc(c.detail || '') + '</li>').join('') + '</ul></section>' : '';
  const questions = (a.questions || []).length ? '<section class="panel ask"><h2>Decisions for the operator</h2><ol>' + a.questions.map((q) => '<li>' + esc(q) + '</li>').join('') + '</ol></section>' : '';
  const title = (a.project || inv.root) + ' stack radar';

  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>' + esc(title) + '</title><meta name="claude:viewport-fit-sides" content="cover"><style>' + CSS + '</style></head><body><main>' +
  '<header class="top"><p class="eyebrow">Technology radar · generated ' + esc(inv.generated) + '</p><h1>' + esc(title) + '</h1>' +
  '<p class="lede">Every direct dependency and runtime, by domain, with public data from ' + esc(inv.sources.join(', ')) + '. <span class="unk">unknown</span> means the lookup failed or the source has no data; nothing is estimated. ' + inv.lookups.requests + ' lookups, ' + inv.lookups.failed + ' failed, ' + inv.lookups.notFound + ' not found.</p>' +
  '<div class="stats">' + [...RINGS, 'unassessed'].map((r) => '<div class="stat ring-' + r + '"><b>' + counts[r] + '</b><span>' + r + '</span></div>').join('') +
  '<div class="stat warnish"><b>' + inv.summary.vulnerable + '</b><span>with known vulnerabilities</span></div><div class="stat warnish"><b>' + inv.summary.majorBehind + '</b><span>a major version behind</span></div><div class="stat warnish"><b>' + eol + '</b><span>runtimes at or near end of life</span></div></div></header>' +
  questions + changes +
  '<section class="panel"><h2>Placed on the radar</h2><p class="hint">Adopt: the default for new code. Trial: use on one real path and measure. Assess: read and prototype, not in production. Hold: no new use; plan the exit.</p><div class="board">' + board + '</div></section>' +
  '<section class="panel"><h2>Runtimes and services</h2><div class="tw"><table><thead><tr><th>Product</th><th>Version</th><th>Cycle</th><th>Status</th><th>End of life</th><th>Newest cycle</th><th>Declared in</th></tr></thead><tbody>' + rt + '</tbody></table></div></section>' +
  '<nav class="filters" aria-label="Filter libraries"><label for="q">Find</label><input id="q" type="search" placeholder="name or ecosystem"><span class="sep"></span>' + [...RINGS, 'unassessed'].map((r) => '<label class="tog"><input type="checkbox" id="r-' + r + '" data-ring="' + r + '" checked> ' + r + '</label>').join('') + '<label class="tog"><input type="checkbox" id="flagged"> only with signals</label></nav>' +
  sections + '<footer class="foot">Regenerate with <code>stack.mjs</code> and <code>radar.mjs</code> from the stack skill. Version updates belong to Renovate or Dependabot; a replacement is an architecture decision with an ADR.</footer></main><script>' + JS + '</script></body></html>\n';
}

const CSS = `
/* Layout: a single reading column of panels; tables scroll inside their own frame. */
:root{--bg:#f6f7f4;--panel:#ffffff;--fg:#1d2420;--muted:#5d6862;--line:#dde2dc;--accent:#2f6b4f;--adopt:#2f7d4f;--trial:#2c6bb0;--assess:#a86a12;--hold:#b0413e;--none:#8a928d;--bad:#b0413e;--font-display:"Space Grotesk",ui-sans-serif,system-ui,sans-serif;--font-body:Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;--font-mono:"JetBrains Mono",ui-monospace,SFMono-Regular,Menlo,monospace;color-scheme:light}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--bg:#121614;--panel:#1a201d;--fg:#e4e9e5;--muted:#9aa59f;--line:#2b3430;--accent:#7cc39c;--adopt:#6cc08b;--trial:#7aaee6;--assess:#e0a957;--hold:#ec8a86;--none:#8e9893;--bad:#ec8a86;color-scheme:dark}}
:root[data-theme="dark"]{--bg:#121614;--panel:#1a201d;--fg:#e4e9e5;--muted:#9aa59f;--line:#2b3430;--accent:#7cc39c;--adopt:#6cc08b;--trial:#7aaee6;--assess:#e0a957;--hold:#ec8a86;--none:#8e9893;--bad:#ec8a86;color-scheme:dark}
*{box-sizing:border-box}:root{padding:env(safe-area-inset-top,0px) 0 env(safe-area-inset-bottom,0px)}[hidden]{display:none!important}
body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.5 var(--font-body)}
main{max-width:1240px;margin:0 auto;padding-block:32px 48px;padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px));display:grid;gap:20px}
h1,h2,h3{font-family:var(--font-display);text-wrap:balance;margin:0}h1{font-size:2rem;font-weight:700}h2{font-size:1.25rem;font-weight:700}h3{font-size:.8rem;text-transform:uppercase;letter-spacing:.08em}
.eyebrow{margin:0;color:var(--muted);font-size:.75rem;text-transform:uppercase;letter-spacing:.1em}.lede{max-width:72ch;color:var(--muted);margin:.5rem 0 0}
.top{display:grid;gap:6px}.stats{display:flex;flex-wrap:wrap;gap:10px;margin-top:12px}
.stat{min-width:0;flex:1 1 120px;background:var(--panel);border:1px solid var(--line);border-top:3px solid var(--none);border-radius:6px;padding:10px 12px;display:grid}
.stat b{font:600 1.5rem/1.1 var(--font-mono);font-variant-numeric:tabular-nums}.stat span{color:var(--muted);font-size:.8rem}
.stat.ring-adopt{border-top-color:var(--adopt)}.stat.ring-trial{border-top-color:var(--trial)}.stat.ring-assess{border-top-color:var(--assess)}.stat.ring-hold{border-top-color:var(--hold)}.stat.warnish{border-top-color:var(--bad)}
.panel,.domain{background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:16px;display:grid;gap:12px;min-width:0}
.ask{border-left:4px solid var(--assess)}.ask ol{margin:0;padding-left:1.25rem;display:grid;gap:4px}.hint{margin:0;color:var(--muted);max-width:80ch}
.board{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}@media (max-width:860px){.board{grid-template-columns:repeat(2,minmax(0,1fr))}}@media (max-width:480px){.board{grid-template-columns:1fr}}
.col{border-top:3px solid var(--none);padding-top:8px;min-width:0}.col ul{list-style:none;margin:8px 0 0;padding:0;display:grid;gap:6px}.col li{display:flex;flex-wrap:wrap;gap:4px 8px;align-items:baseline}.col .dom{color:var(--muted);font-size:.75rem}.col .n{color:var(--muted);font-family:var(--font-mono)}.col .empty{color:var(--muted)}
.col.ring-adopt{border-top-color:var(--adopt)}.col.ring-trial{border-top-color:var(--trial)}.col.ring-assess{border-top-color:var(--assess)}.col.ring-hold{border-top-color:var(--hold)}
.mono{font-family:var(--font-mono);font-size:.82rem;overflow-wrap:anywhere}.strong{font-weight:600}.num{font-variant-numeric:tabular-nums;white-space:nowrap}
.ringtag{display:inline-block;font:600 .7rem/1 var(--font-body);text-transform:uppercase;letter-spacing:.06em;padding:4px 6px;border-radius:4px;color:var(--panel);background:var(--none)}
.ringtag.ring-adopt{background:var(--adopt)}.ringtag.ring-trial{background:var(--trial)}.ringtag.ring-assess{background:var(--assess)}.ringtag.ring-hold{background:var(--hold)}
.chip{display:inline-block;font-size:.7rem;padding:2px 6px;border-radius:999px;border:1px solid var(--line);color:var(--muted)}.chip-replace{border-color:var(--hold);color:var(--hold)}.chip-upgrade{border-color:var(--trial);color:var(--trial)}
.dh{display:flex;flex-wrap:wrap;align-items:baseline;gap:8px}.dh .count{color:var(--muted);font-family:var(--font-mono)}.verdict{flex-basis:100%;margin:0;max-width:90ch}
.cands{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:12px}
.cand{border:1px solid var(--line);border-radius:6px;padding:12px;display:grid;gap:8px;min-width:0;align-content:start}.cand header{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.cand .for{color:var(--muted);font-size:.75rem}
.cand dl{margin:0;display:grid;grid-template-columns:auto 1fr;gap:4px 10px}.cand dt{color:var(--muted);font-size:.75rem;text-transform:uppercase;letter-spacing:.05em;padding-top:2px}.cand dd{margin:0;min-width:0}
.facts,.ev{margin:0;color:var(--muted);font-size:.78rem;overflow-wrap:anywhere}a{color:var(--accent)}a:focus-visible,input:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.tw{overflow-x:auto;min-width:0}table{border-collapse:collapse;width:100%;font-size:.85rem}th,td{text-align:left;padding:6px 8px;border-bottom:1px solid var(--line);vertical-align:top}th{font-size:.72rem;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);white-space:nowrap}
td.lib{min-width:16rem;overflow-wrap:anywhere}td.ver{max-width:18ch;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}.sub{color:var(--muted);font-size:.74rem;font-family:var(--font-body)}.src{color:var(--muted);font-size:.78rem;overflow-wrap:anywhere}.unk{color:var(--muted);font-style:italic}
.bad{color:var(--bad);font-weight:600}.bh-major{color:var(--hold);font-weight:600}.bh-minor{color:var(--assess)}.bh-patch{color:var(--muted)}
.st-end-of-life{color:var(--hold);font-weight:600}.st-ends-within-6-months{color:var(--assess);font-weight:600}.st-supported{color:var(--adopt)}
.flag{display:inline-block;font-size:.7rem;padding:1px 6px;border-radius:4px;border:1px solid var(--line);color:var(--muted);margin:1px 0}.flag-vulnerable,.flag-deprecated{border-color:var(--bad);color:var(--bad)}.flag-major-behind{border-color:var(--assess);color:var(--assess)}
body::before{content:"";position:fixed;inset:0 0 auto;height:env(safe-area-inset-top,0px);z-index:10;background:var(--bg)}
.filters{position:sticky;top:env(safe-area-inset-top,0px);z-index:5;background:var(--bg);display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;padding:10px 0;border-bottom:1px solid var(--line)}
.filters input[type=search]{font:inherit;padding:6px 8px;border:1px solid var(--line);border-radius:6px;background:var(--panel);color:var(--fg);min-width:0;width:min(260px,100%)}.tog{display:inline-flex;gap:4px;align-items:center;color:var(--muted)}.sep{flex:0 0 1px;height:18px;background:var(--line)}
.plain{margin:0;padding-left:1rem;display:grid;gap:4px}.foot{color:var(--muted);font-size:.8rem}
`;
const JS = `
(function(){var q=document.getElementById('q'),flag=document.getElementById('flagged'),boxes=[].slice.call(document.querySelectorAll('input[data-ring]'));
function apply(){var s=q.value.trim().toLowerCase(),on={};boxes.forEach(function(b){on[b.dataset.ring]=b.checked});
document.querySelectorAll('section.domain').forEach(function(sec){var shown=0;sec.querySelectorAll('tbody tr').forEach(function(tr){var ok=on[tr.dataset.ring]&&(!s||tr.dataset.name.toLowerCase().indexOf(s)>=0)&&(!flag.checked||tr.dataset.flags);tr.hidden=!ok;if(ok)shown++});sec.hidden=!shown&&!sec.querySelector('.cand')})}
[q,flag].concat(boxes).forEach(function(el){el.addEventListener('input',apply)});})();
`;

if (isMain(import.meta.url)) {
  const o = parseArgs();
  const invPath = o.rest[0];
  if (!invPath || !o.out) { console.error('usage: node radar.mjs <inventory.json> [--assessment <file>] --out <radar.html>'); process.exit(2); }
  const inv = JSON.parse(readFileSync(invPath, 'utf8'));
  const a = o.assessment ? JSON.parse(readFileSync(o.assessment, 'utf8')) : {};
  const errors = validate(a);
  if (errors.length) { console.error('invalid assessment:\n  ' + errors.join('\n  ')); process.exit(1); }
  writeFileSync(o.out, render(inv, a));
  console.log('wrote ' + o.out);
}
