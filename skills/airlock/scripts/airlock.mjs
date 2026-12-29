#!/usr/bin/env node
// airlock.mjs: zero-dependency release gate & deterministic 3-step brief generator.
// Scans ONLY release sheets (never static ops SOPs). Supports both:
//   - Single-file layout: docs/releases/vX.Y.Z.md or docs/runbooks/releases/vX.Y.Z.md
//   - Legacy dir layout:  docs/runbooks/releases/vX.Y.Z/release.md
//
// Usage:
//   node airlock.mjs --root <repo> --version <vX.Y.Z> [--env test|prod] [--phase pre|post]
//                    [--hotfix] [--diff-base <ref>] [--brief] [--releases-dir <relPath>]
// Exit codes: 0 = pass, 1 = gate failure, 2 = bad usage.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
let rootDir = process.cwd();
let targetVersion = '';
let env = 'prod';
let phase = 'pre';
let isHotfix = false;
let diffBase = '';
let diffBaseProvided = false;
let brief = false;
let releasesDirArg = '';

for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--root') rootDir = path.resolve(args[++i] || '');
  else if (a === '--version') targetVersion = args[++i] || '';
  else if (a === '--env') env = (args[++i] || '').toLowerCase();
  else if (a === '--phase') phase = (args[++i] || '').toLowerCase();
  else if (a === '--hotfix') isHotfix = true;
  else if (a === '--diff-base') {
    diffBaseProvided = true;
    const next = args[i + 1];
    if (next === undefined || next.startsWith('--')) {
      diffBase = '';
    } else {
      diffBase = next;
      i++;
    }
  }
  else if (a === '--brief') brief = true;
  else if (a === '--releases-dir') releasesDirArg = args[++i] || '';
  else if (a === '-h' || a === '--help') {
    console.error(
      'Usage: node airlock.mjs --root <repo> --version <vX.Y.Z> [--env test|prod] [--phase pre|post] [--hotfix] [--diff-base <ref>] [--brief] [--releases-dir <relPath>]'
    );
    process.exit(0);
  } else {
    console.error(`Unknown argument: ${a}`);
    process.exit(2);
  }
}

if (!targetVersion) {
  console.error('Missing required --version <vX.Y.Z>');
  process.exit(2);
}
if (!['test', 'prod'].includes(env) || !['pre', 'post'].includes(phase)) {
  console.error('Invalid --env (test|prod) or --phase (pre|post)');
  process.exit(2);
}
if (diffBaseProvided && !diffBase.trim()) {
  console.error('Invalid --diff-base: expected a non-empty git ref');
  process.exit(2);
}

function parseSemver(v) {
  const m = String(v).trim().match(/^v?(\d+)\.(\d+)\.(\d+)(?:\.(\d+))?/);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4] || 0)];
}

function cmpSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return String(a).localeCompare(String(b));
  for (let i = 0; i < 4; i++) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  return 0;
}

function normalizeVersion(v) {
  return v.startsWith('v') ? v : `v${v}`;
}

targetVersion = normalizeVersion(targetVersion);

function findReleasesDir(root) {
  if (releasesDirArg) return path.resolve(root, releasesDirArg);
  const candidates = [
    path.join(root, 'docs', 'releases'),
    path.join(root, 'docs', 'runbooks', 'releases'),
    path.join(root, 'docs', 'src', 'contributing', 'releases'),
  ];
  const populated = [];
  for (const c of candidates) {
    if (!fs.existsSync(c) || !fs.statSync(c).isDirectory()) continue;
    const found = discoverSheets(c);
    if (found.some((s) => cmpSemver(s.version, targetVersion) === 0)) return c;
    if (found.length > 0) populated.push({ dir: c, count: found.length });
  }
  if (populated.length > 0) {
    populated.sort((a, b) => b.count - a.count);
    return populated[0].dir;
  }
  for (const c of candidates) {
    if (fs.existsSync(c) && fs.statSync(c).isDirectory()) return c;
  }
  return candidates[0];
}

function gitRun(cmdArgs) {
  try {
    const stdout = execFileSync('git', ['-C', rootDir, ...cmdArgs], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
    return { ok: true, stdout, stderr: '' };
  } catch (err) {
    return {
      ok: false,
      stdout: String(err.stdout || '').trim(),
      stderr: String(err.stderr || err.message || 'git failed').trim(),
    };
  }
}

function hasGitTag(version) {
  const res = gitRun(['tag', '-l', version]);
  if (!res.ok) return false;
  return res.stdout.split(/\r?\n/).some((line) => line.trim() === version);
}

function mapStatus(raw) {
  const s = raw.trim().toLowerCase();
  if (!s || s === 'pending' || s.includes('未执行') || s.includes('未开始')) return 'pending';
  if (s === 'staged' || s.includes('待激活') || s.includes('已就绪')) return 'staged';
  if (s === 'deployed' || s.includes('已部署') || s.includes('进行中')) return 'deployed';
  if (s === 'closed' || s === 'done' || s.includes('已完成')) return 'closed';
  if (s.includes('rolled-back') || s.includes('rolled back') || s.includes('已回滚')) return 'rolled-back';
  if (s.includes('superseded') || s.includes('已吸收') || s.includes('被吸收')) return 'superseded';
  if (s.includes('不适用') || s === 'n/a') return 'n/a';
  return 'unknown';
}

function extractSection(text, headingPatterns) {
  const lines = text.split(/\r?\n/);
  let inSection = false;
  const out = [];
  for (const line of lines) {
    const h = line.match(/^##\s+(.+)$/);
    if (h) {
      if (inSection) break;
      const title = h[1].trim();
      if (headingPatterns.some((re) => re.test(title))) {
        inSection = true;
      }
      continue;
    }
    if (inSection) out.push(line);
  }
  return out.join('\n');
}

function parseChecklist(sectionText) {
  const items = [];
  for (const rawLine of sectionText.split(/\r?\n/)) {
    const m = rawLine.match(/^\s*[-*+]\s+\[([ xX])\]\s+(.+)$/);
    if (!m) continue;
    const checked = m[1].toLowerCase() === 'x';
    const body = m[2].trim();
    const evMatch = body.match(/=>\s*(.*)$/);
    const evidence = evMatch ? evMatch[1].trim() : '';
    const deferMatch = body.match(/<!--\s*defer:\s*([^\s]+)(?:\s+([^>]*?))?\s*-->/i);
    const rawDefer = deferMatch ? deferMatch[1].trim() : '';
    const validDefer = rawDefer ? Boolean(parseSemver(rawDefer)) : false;
    items.push({
      checked,
      isCheckbox: true,
      body,
      evidence,
      deferredTo: validDefer ? normalizeVersion(rawDefer) : '',
      invalidDefer: Boolean(rawDefer && !validDefer),
      rawDefer,
    });
  }
  return items;
}

function parseManualOps(sectionText) {
  const items = [];
  for (const rawLine of sectionText.split(/\r?\n/)) {
    const cb = rawLine.match(/^\s*[-*+]\s+\[([ xX])\]\s+(.+)$/);
    if (cb) {
      const checked = cb[1].toLowerCase() === 'x';
      const body = cb[2].trim();
      const evMatch = body.match(/=>\s*(.*)$/);
      const deferMatch = body.match(/<!--\s*defer:\s*([^\s]+)(?:\s+([^>]*?))?\s*-->/i);
      const rawDefer = deferMatch ? deferMatch[1].trim() : '';
      const validDefer = rawDefer ? Boolean(parseSemver(rawDefer)) : false;
      items.push({
        checked,
        isCheckbox: true,
        body,
        evidence: evMatch ? evMatch[1].trim() : '',
        deferredTo: validDefer ? normalizeVersion(rawDefer) : '',
        invalidDefer: Boolean(rawDefer && !validDefer),
        rawDefer,
      });
      continue;
    }
    const plain = rawLine.match(/^(?:[-*+]|\d+\.)\s+(.+)$/);
    if (!plain) continue;
    const body = plain[1].trim();
    if (!body || /^(?:无|none|n\/a|没有本版特有的步骤)$/i.test(body)) continue;
    items.push({
      checked: false,
      isCheckbox: false,
      body,
      evidence: '',
      deferredTo: '',
    });
  }
  return items;
}

function parseSheet(version, filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const typeMatch = raw.match(/\*\*Type:\*\*\s*`?([a-z-]+)`?/i) || raw.match(/类型[：:]\s*`?([a-z-]+)`?/i);
  const sheetType = typeMatch ? typeMatch[1].toLowerCase() : 'release';

  const modeMatch =
    raw.match(/\*\*Mode:\*\*\s*`?([^\n`]+)`?/i) ||
    raw.match(/发布方式[：:]\s*`?([^\n`]+)`?/i);
  const modeRaw = modeMatch ? modeMatch[1].replace(/<!--[\s\S]*?-->/g, '').trim() : 'rolling';
  const mode = /downtime|maintenance|停机|停服/i.test(modeRaw) ? 'downtime' : 'rolling';

  const envStatus = {
    test: { status: 'pending', evidence: '', present: false },
    prod: { status: 'pending', evidence: '', present: false },
  };
  const statusSec = extractSection(raw, [/^Env Status/i, /^执行状态/, /^上线状态/]);
  const hasStatusSection = statusSec.trim().length > 0;
  for (const line of statusSec.split(/\r?\n/)) {
    if (!line.trim().startsWith('|')) continue;
    const cols = line
      .split('|')
      .slice(1, -1)
      .map((c) => c.trim());
    if (cols.length < 2 || /^-+$/.test(cols[0])) continue;
    const envName = cols[0].toLowerCase();
    const status = mapStatus(cols[1]);
    const evidence = cols[4] || '';
    if (envName === 'test' || cols[0].includes('测试')) envStatus.test = { status, evidence, present: true };
    if (envName === 'prod' || envName === 'production' || cols[0].includes('生产')) {
      envStatus.prod = { status, evidence, present: true };
    }
  }

  // Never treat a Git tag alone as proof of completed production deployment; record it as advisory signal only.
  const tagged = hasGitTag(version);
  const effectiveProdStatus = envStatus.prod.status;

  const preItems = parseChecklist(extractSection(raw, [/^Pre-Deploy/i, /^前置/]));
  const postItems = parseManualOps(
    extractSection(raw, [/^Post-Deploy/i, /^后置/, /^本版步骤/, /^随本版执行/, /^上线后步骤/])
  );
  const closureItems = parseChecklist(extractSection(raw, [/^Closure/i, /^收口/]));
  const contractItems = parseChecklist(
    extractSection(raw, [/^Next-Version Contract/i, /^下版\s*Contract/i, /^待复查/, /^后续事项/])
  );

  return {
    version,
    filePath,
    relPath: path.relative(rootDir, filePath),
    sheetType,
    mode,
    modeRaw,
    hasStatusSection,
    envStatus,
    effectiveProdStatus,
    tagged,
    preItems,
    postItems,
    closureItems,
    contractItems,
    raw,
  };
}

function discoverSheets(releasesDir) {
  const sheets = [];
  if (!fs.existsSync(releasesDir)) return sheets;
  for (const entry of fs.readdirSync(releasesDir, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith('.md')) {
      const v = entry.name.replace(/\.md$/, '');
      if (parseSemver(v)) sheets.push(parseSheet(normalizeVersion(v), path.join(releasesDir, entry.name)));
    } else if (entry.isDirectory() && parseSemver(entry.name)) {
      const v = normalizeVersion(entry.name);
      const subDir = path.join(releasesDir, entry.name);
      const mainFile = fs.existsSync(path.join(subDir, 'release.md'))
        ? path.join(subDir, 'release.md')
        : fs.existsSync(path.join(subDir, 'index.md'))
          ? path.join(subDir, 'index.md')
          : '';
      if (mainFile) sheets.push(parseSheet(v, mainFile));
    }
  }
  sheets.sort((a, b) => cmpSemver(a.version, b.version));
  return sheets;
}

const releasesDir = findReleasesDir(rootDir);
const sheets = discoverSheets(releasesDir);
const current = sheets.find((s) => cmpSemver(s.version, targetVersion) === 0);
const priorSheets = sheets.filter((s) => cmpSemver(s.version, targetVersion) < 0);

const errors = [];
const warnings = [];
const dueContracts = [];

if (!current) {
  errors.push(`Missing release sheet for ${targetVersion} under ${path.relative(rootDir, releasesDir) || releasesDir}`);
}

const effectiveHotfix = isHotfix || current?.sheetType === 'hotfix';

// 1. Validate sheet structure, required env status row, pre-deploy checklist, and closure completeness
if (current) {
  if (!current.raw.trim() || !current.hasStatusSection || !current.envStatus[env].present) {
    errors.push(
      `${current.relPath}: missing or malformed Env Status table (must include a "${env}" row before passing gate)`
    );
  }

  for (const eName of ['test', 'prod']) {
    const row = current.envStatus[eName];
    if (!row.present) continue;
    if (row.status === 'unknown') {
      errors.push(`${current.relPath}: unrecognized ${eName} status value; fix the status table`);
    }
    if ((row.status === 'deployed' || row.status === 'closed') && !row.evidence) {
      errors.push(`${current.relPath}: ${eName} status is "${row.status}" without required Evidence`);
    }
  }

  if (current.tagged && (current.envStatus.prod.status === 'pending' || current.envStatus.prod.status === 'staged')) {
    warnings.push(
      `${current.relPath}: Git tag ${current.version} exists while prod status is "${current.envStatus.prod.status}" — confirm manually whether production deployment actually finished and update the sheet.`
    );
  }

  for (const invalidItem of [...current.preItems, ...current.postItems, ...current.contractItems].filter((i) => i.invalidDefer)) {
    errors.push(
      `${current.relPath}: invalid defer target "${invalidItem.rawDefer}" (must be a semver like vX.Y.Z): ${invalidItem.body}`
    );
  }

  if (phase === 'pre') {
    const uncheckedPre = current.preItems.filter(
      (i) => i.isCheckbox && !i.checked && !i.invalidDefer && !(i.deferredTo && cmpSemver(targetVersion, i.deferredTo) < 0)
    );
    if (uncheckedPre.length > 0) {
      errors.push(
        `${current.relPath}: ${uncheckedPre.length} Pre-Deploy checklist item(s) remain unchecked: ${uncheckedPre
          .map((i) => i.body)
          .join('; ')}`
      );
    }
  }

  if (current.envStatus.prod.status === 'closed') {
    const unchecked = [
      ...current.preItems.filter((i) => i.isCheckbox && !i.checked),
      ...current.postItems.filter((i) => i.isCheckbox && !i.checked),
      ...current.closureItems.filter((i) => i.isCheckbox && !i.checked),
    ];
    if (unchecked.length > 0) {
      errors.push(
        `${current.relPath}: prod cannot be "closed" while ${unchecked.length} pre/post/closure item(s) remain unchecked`
      );
    }
    const missingEv = current.closureItems.filter((i) => i.checked && !i.evidence);
    if (missingEv.length > 0) {
      errors.push(`${current.relPath}: checked Closure item(s) must include "=> <evidence>"`);
    }
  }
}

// 2. Staged collisions & Union-of-Staged
const stagedPriors = priorSheets.filter((s) => s.effectiveProdStatus === 'staged');
const unclosedDeployedPriors = priorSheets.filter((s) => s.effectiveProdStatus === 'deployed');

for (const prior of priorSheets) {
  if (prior.tagged && (prior.envStatus.prod.status === 'pending' || prior.envStatus.prod.status === 'staged')) {
    warnings.push(
      `${prior.relPath}: Git tag ${prior.version} exists while prod status is "${prior.envStatus.prod.status}"; update sheet if deployed.`
    );
  }
}

if (stagedPriors.length > 0) {
  const names = stagedPriors.map((s) => `${s.version}(${s.mode})`).join(', ');
  if (effectiveHotfix) {
    errors.push(
      `STAGED COLLISION: un-deployed staged release(s) exist in release history: ${names}. Shipping a hotfix from the release base may carry them into production; confirm or isolate the hotfix branch first.`
    );
  } else if (env === 'prod') {
    warnings.push(
      `Absorbing staged prior release(s) into ${targetVersion}: ${names}. Union of deployment modes and post-deploy ops applies; mark them "superseded (by ${targetVersion})" after prod deploy.`
    );
  }
}

if (env === 'prod' && phase === 'pre' && unclosedDeployedPriors.length > 0 && !effectiveHotfix) {
  const names = unclosedDeployedPriors.map((s) => s.version).join(', ');
  errors.push(`Previous production release(s) still deployed but not closed: ${names}. Complete Closure (Tag/Release/changelog) first.`);
}

// Effective deployment mode = union(current, stagedPriors)
let effectiveMode = current?.mode || 'rolling';
if (env === 'prod' && stagedPriors.some((s) => s.mode === 'downtime')) {
  effectiveMode = 'downtime';
}

// 3. Cross-version Contract debt interlock
for (const prior of priorSheets) {
  const liveOnProd = prior.effectiveProdStatus === 'closed' || prior.effectiveProdStatus === 'deployed';
  if (!liveOnProd) continue;

  const laterLiveNormals = priorSheets.filter(
    (s) =>
      cmpSemver(s.version, prior.version) > 0 &&
      s.sheetType !== 'hotfix' &&
      (s.effectiveProdStatus === 'closed' || s.effectiveProdStatus === 'deployed')
  );

  for (const item of prior.contractItems) {
    if (item.checked) continue;
    if (item.invalidDefer) {
      errors.push(`${prior.relPath}: invalid defer target "${item.rawDefer}" (must be a semver like vX.Y.Z): ${item.body}`);
      continue;
    }
    if (item.deferredTo && cmpSemver(targetVersion, item.deferredTo) < 0) continue;
    if (/^@\S+/.test(item.body)) continue;

    const explicitDate = item.body.match(/^(\d{4}-\d{2}-\d{2})\b/);
    if (explicitDate) {
      const today = new Date().toISOString().slice(0, 10);
      if (explicitDate[1] > today) continue;
      if (explicitDate[1] === today) {
        dueContracts.push({ from: prior.version, text: item.body, overdue: false });
      } else if (effectiveHotfix) {
        warnings.push(`Overdue date item from ${prior.version} (waived on hotfix): ${item.body}`);
      } else {
        errors.push(`Overdue date item from ${prior.version} (due ${explicitDate[1]}): ${item.body}`);
      }
      continue;
    }

    const explicitVer = item.body.match(/^(v\d+\.\d+\.\d+)\b/);
    if (explicitVer) {
      const dueVer = normalizeVersion(explicitVer[1]);
      const cmp = cmpSemver(targetVersion, dueVer);
      if (cmp < 0) continue;
      if (cmp === 0) {
        dueContracts.push({ from: prior.version, text: item.body, overdue: false });
      } else if (effectiveHotfix) {
        warnings.push(`Overdue Contract from ${prior.version} (waived on hotfix): ${item.body}`);
      } else {
        errors.push(`Overdue Contract from ${prior.version} (was due ${dueVer}): ${item.body}`);
      }
      continue;
    }

    if (laterLiveNormals.length === 0) {
      dueContracts.push({ from: prior.version, text: item.body, overdue: false });
    } else if (effectiveHotfix) {
      warnings.push(`Overdue Contract from ${prior.version} (waived on hotfix): ${item.body}`);
    } else {
      errors.push(`Overdue Contract from ${prior.version} (missed earlier release ${laterLiveNormals[0].version}): ${item.body}`);
    }
  }
}

// 4. Optional git diff consistency check (--diff-base) — fail closed when git diff fails!
if (diffBase && current) {
  const diffRes = gitRun(['diff', '--name-only', `${diffBase}...HEAD`]);
  if (!diffRes.ok) {
    errors.push(
      `Failed to compute git diff against --diff-base "${diffBase}" (check ref name or fetch full history): ${diffRes.stderr}`
    );
  } else {
    const changedFiles = diffRes.stdout.split(/\r?\n/).filter(Boolean);
    if (changedFiles.some((f) => /maintenance[-_]cutovers?\.manifest$/i.test(f)) && effectiveMode !== 'downtime') {
      errors.push(`Diff modifies a downtime cutover manifest, but ${current.relPath} mode is still "${effectiveMode}" (must declare downtime)`);
    }
    const sqlFiles = changedFiles.filter((f) => f.endsWith('.sql') && !f.endsWith('.down.sql'));
    for (const sqlRel of sqlFiles) {
      const abs = path.join(rootDir, sqlRel);
      if (!fs.existsSync(abs)) continue;
      const sqlText = fs.readFileSync(abs, 'utf8');
      if (/--\s*(?:rollout|migration)\s*:\s*contract/i.test(sqlText)) {
        if (stagedPriors.length > 0) {
          errors.push(`Diff adds contract migration ${sqlRel} while staged release(s) are not yet live on prod`);
        }
        const basenameSql = path.basename(sqlRel);
        const explicitlyListed = current.raw.includes(sqlRel) || current.raw.includes(basenameSql);
        if (effectiveMode !== 'downtime' && !explicitlyListed) {
          errors.push(
            `Diff adds contract migration ${sqlRel} under rolling mode, but ${current.relPath} does not explicitly list "${basenameSql}" in its allowlist`
          );
        }
      } else {
        const strippedSql = sqlText.replace(/--[^\r\n]*/g, '');
        const destructiveMatch = strippedSql.match(
          /\b(?:DROP\s+(?:TABLE|COLUMN)|ALTER\s+TABLE[\s\S]{0,120}?ALTER\s+COLUMN[\s\S]{0,80}?TYPE|DELETE\s+FROM)\b/i
        );
        if (destructiveMatch && effectiveMode !== 'downtime') {
          warnings.push(
            `Diff SQL ${sqlRel} contains heuristic risk "${destructiveMatch[0].replace(/\s+/g, ' ')}" without an explicit contract marker; verify rolling-window safety manually (warning only; not an automatic block).`
          );
        }
      }
    }
  }
}

// Output
const inheritedDowntime = stagedPriors.filter((s) => s.mode === 'downtime').map((s) => s.version);
const modeBanner =
  effectiveMode === 'downtime'
    ? `🛑 Downtime (${current?.mode === 'downtime' ? current.modeRaw : `inherited from staged: ${inheritedDowntime.join(', ')}`})`
    : '🟢 Rolling (default Rolling + Expand-and-Contract)';

if (brief) {
  console.log(`=== Airlock ${targetVersion} [${env}/${phase}${effectiveHotfix ? '/hotfix' : ''}] ===`);
  console.log(`Mode: ${modeBanner}`);
  if (current) console.log(`Sheet: ${current.relPath} (prod=${current.effectiveProdStatus}, test=${current.envStatus.test.status})`);
  console.log('');

  if (phase === 'pre' || errors.length > 0 || warnings.length > 0 || dueContracts.length > 0) {
    console.log('🧱 Pre-Deploy & Contract Gate');
    if (errors.length === 0 && warnings.length === 0 && dueContracts.length === 0) {
      console.log('  - All pre-deploy and Contract checks clear.');
    }
    for (const e of errors) console.log(`  - [BLOCK] ${e}`);
    for (const w of warnings) console.log(`  - [WARN]  ${w}`);
    for (const d of dueContracts) console.log(`  - [DUE from ${d.from}] ${d.text}`);
    console.log('');
  }

  if (phase === 'post') {
    const ops = [
      ...(current?.postItems || []).map((i) => ({ from: targetVersion, ...i })),
      ...(env === 'prod' ? stagedPriors.flatMap((s) => s.postItems.map((i) => ({ from: s.version, ...i }))) : []),
    ];
    console.log('🔧 Post-Deploy Ops & Verify');
    if (ops.length === 0) {
      console.log('  - No extra manual ops recorded; confirm service health & core flows.');
    } else {
      for (const o of ops) console.log(`  - [${o.checked ? 'x' : ' '}] (${o.from}) ${o.body}`);
    }
    console.log('');

    if (env === 'prod') {
      console.log('🏁 Closure (Prod Only)');
      if (current?.closureItems.length) {
        for (const c of current.closureItems) console.log(`  - [${c.checked ? 'x' : ' '}] ${c.body}`);
      } else {
        console.log(`  - [ ] Post-deploy verification passed -> Tag ${targetVersion} -> Release notes -> Team changelog`);
      }
      console.log('  - [ ] Record any Expand work from this release under "## Next-Version Contract"');
      if (effectiveHotfix) {
        console.log('  - 🔀 Back-merge: sync the hotfix back into any active release/integration branches used by this repo');
      }
      console.log('');
    }
  }
} else {
  console.log(
    `${errors.length ? 'FAIL' : 'ok  '} airlock ${targetVersion} [${env}/${phase}] (${modeBanner}; ${dueContracts.length} due, ${warnings.length} warn, ${errors.length} block)`
  );
  for (const e of errors) console.log(`  x ${e}`);
  for (const w of warnings) console.log(`  ! ${w}`);
  for (const d of dueContracts) console.log(`  - due (${d.from}): ${d.text}`);
}

process.exit(errors.length > 0 ? 1 : 0);
