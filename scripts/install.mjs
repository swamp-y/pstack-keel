#!/usr/bin/env node
// install.mjs: cross-harness zero-dependency installer for pstack-keel skills & playbooks.
// Safely tracks ownership (symlinks by target path; copies by per-file SHA-256 manifest) so
// unrelated skills or user-edited files are never silently overwritten or deleted.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptsDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.dirname(scriptsDir);
const srcSkillsDir = path.join(repoRoot, 'skills');
const srcPlaybooksDir = path.join(repoRoot, 'playbooks');
const MANIFEST_NAME = '.pstack-keel-manifest.json';

const args = process.argv.slice(2);
let target = 'agents';
let useCopy = false;
let dryRun = false;
let uninstall = false;
let force = false;
let homeOverride = null;

for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--target' && args[i + 1]) {
    target = args[++i];
  } else if (a === '--home' && args[i + 1]) {
    homeOverride = path.resolve(args[++i]);
  } else if (a === '--copy') {
    useCopy = true;
  } else if (a === '--dry-run') {
    dryRun = true;
  } else if (a === '--uninstall') {
    uninstall = true;
  } else if (a === '--force') {
    force = true;
  } else if (a === '-h' || a === '--help') {
    console.log(
      [
        'Usage: node scripts/install.mjs [options]',
        '',
        'Options:',
        '  --target <agents|claude|codex|antigravity|all>  Destination harness(es) (default: agents)',
        '  --copy                                          Copy files instead of symlinking (tracked by manifest)',
        '  --force                                         Overwrite or remove conflicting/modified entries',
        '  --dry-run                                       Preview exact actions and conflicts without touching disk',
        '  --uninstall                                     Remove only entries verified to belong to pstack-keel',
        '  --home <dir>                                    Override home directory (for testing)',
        '',
        'Notes:',
        '  --target all installs into ~/.agents/skills plus detected harness directories that do',
        '  not automatically read ~/.agents/skills (Claude Code, Antigravity). Codex reads',
        '  ~/.agents/skills natively, so --target all skips ~/.codex/skills to avoid duplicate loading.',
        '  Use --target codex explicitly if you only want to install into ~/.codex/skills.',
      ].join('\n')
    );
    process.exit(0);
  } else {
    console.error(`Unknown argument: ${a}`);
    process.exit(1);
  }
}

const VALID_TARGETS = new Set(['agents', 'claude', 'codex', 'antigravity', 'all']);
if (!VALID_TARGETS.has(target)) {
  console.error(`Invalid --target "${target}". Expected one of: ${[...VALID_TARGETS].join(', ')}`);
  process.exit(1);
}

const home = homeOverride || os.homedir();
const skillNames = fs
  .readdirSync(srcSkillsDir)
  .filter((name) => fs.existsSync(path.join(srcSkillsDir, name, 'SKILL.md')))
  .sort();
const playbookFiles = fs
  .readdirSync(srcPlaybooksDir)
  .filter((name) => name.endsWith('.md'))
  .sort();

const harnessSkillDirs = {
  agents: path.join(home, '.agents', 'skills'),
  claude: path.join(home, '.claude', 'skills'),
  codex: path.join(home, '.codex', 'skills'),
  antigravity: path.join(home, '.gemini', 'config', 'skills'),
};

const allModeTargets = ['agents', 'claude', 'antigravity'];
const selectedTargets =
  target === 'all'
    ? allModeTargets.filter(
        (k) => k === 'agents' || fs.existsSync(path.dirname(harnessSkillDirs[k]))
      )
    : [target];

const playbooksDest = path.join(home, '.agents', 'playbooks');
const agentsRootDest = path.join(home, '.agents');

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function hashTree(entryPath) {
  const st = fs.lstatSync(entryPath);
  if (st.isSymbolicLink()) {
    return { '.': `symlink:${fs.readlinkSync(entryPath)}` };
  }
  if (st.isFile()) {
    return { '.': `file:${sha256File(entryPath)}` };
  }
  const entries = {};
  function walk(dir, relBase) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(dir, entry.name);
      const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
      if (entry.isSymbolicLink()) {
        entries[rel] = `symlink:${fs.readlinkSync(full)}`;
      } else if (entry.isDirectory()) {
        entries[rel] = 'dir';
        walk(full, rel);
      } else if (entry.isFile()) {
        entries[rel] = `file:${sha256File(full)}`;
      } else {
        entries[rel] = `other:${fs.lstatSync(full).mode}`;
      }
    }
  }
  walk(entryPath, '');
  return entries;
}

function hashesEqual(a, b) {
  const keysA = Object.keys(a).sort();
  const keysB = Object.keys(b).sort();
  if (keysA.length !== keysB.length) return false;
  return keysA.every((k, i) => k === keysB[i] && a[k] === b[k]);
}

function loadManifest(dir) {
  const manifestPath = path.join(dir, MANIFEST_NAME);
  if (!fs.existsSync(manifestPath)) return { managedBy: 'pstack-keel', entries: {} };
  try {
    const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    if (parsed && parsed.managedBy === 'pstack-keel' && parsed.entries && typeof parsed.entries === 'object') {
      return parsed;
    }
  } catch {}
  return { managedBy: 'pstack-keel', entries: {} };
}

function saveManifest(dir, manifest) {
  const manifestPath = path.join(dir, MANIFEST_NAME);
  if (Object.keys(manifest.entries).length === 0) {
    if (fs.existsSync(manifestPath)) fs.rmSync(manifestPath, { force: true });
    return;
  }
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
}

function planInstall(src, dest, manifest, entryKey) {
  const resolvedSrc = path.resolve(src);
  let st = null;
  try {
    st = fs.lstatSync(dest);
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }

  if (!st) {
    return { action: 'install', mode: useCopy ? 'copy' : 'link', src: resolvedSrc, dest, entryKey };
  }

  if (st.isSymbolicLink()) {
    const resolvedTarget = path.resolve(path.dirname(dest), fs.readlinkSync(dest));
    if (resolvedTarget === resolvedSrc) {
      if (!useCopy) return { action: 'up-to-date', mode: 'link', src: resolvedSrc, dest, entryKey };
      return { action: 'update', mode: 'copy', src: resolvedSrc, dest, entryKey, reason: 'switch symlink to copy' };
    }
    if (force) {
      return { action: 'overwrite', mode: useCopy ? 'copy' : 'link', src: resolvedSrc, dest, entryKey, reason: `foreign symlink -> ${resolvedTarget}` };
    }
    return { action: 'conflict', dest, entryKey, reason: `existing symlink points elsewhere (${resolvedTarget}); pass --force to replace` };
  }

  const record = manifest.entries[entryKey];
  if (record && record.mode === 'copy' && record.files) {
    const currentHashes = hashTree(dest);
    const matchesRecorded = hashesEqual(currentHashes, record.files);
    if (matchesRecorded) {
      const srcHashes = hashTree(resolvedSrc);
      if (useCopy && hashesEqual(currentHashes, srcHashes)) {
        return { action: 'up-to-date', mode: 'copy', src: resolvedSrc, dest, entryKey };
      }
      return { action: 'update', mode: useCopy ? 'copy' : 'link', src: resolvedSrc, dest, entryKey };
    }
    if (force) {
      return { action: 'overwrite', mode: useCopy ? 'copy' : 'link', src: resolvedSrc, dest, entryKey, reason: 'locally modified copy' };
    }
    return { action: 'conflict', dest, entryKey, reason: 'managed copy has local modifications; pass --force to overwrite' };
  }

  if (force) {
    return { action: 'overwrite', mode: useCopy ? 'copy' : 'link', src: resolvedSrc, dest, entryKey, reason: 'existing unmanaged path' };
  }
  return { action: 'conflict', dest, entryKey, reason: 'existing path is not managed by pstack-keel; pass --force to overwrite' };
}

function planUninstall(src, dest, manifest, entryKey) {
  const resolvedSrc = path.resolve(src);
  let st = null;
  try {
    st = fs.lstatSync(dest);
  } catch (err) {
    if (err.code === 'ENOENT') {
      if (manifest.entries[entryKey]) return { action: 'prune-manifest', dest, entryKey };
      return { action: 'absent', dest, entryKey };
    }
    throw err;
  }

  if (st.isSymbolicLink()) {
    const resolvedTarget = path.resolve(path.dirname(dest), fs.readlinkSync(dest));
    if (resolvedTarget === resolvedSrc) {
      return { action: 'remove', mode: 'link', dest, entryKey };
    }
    return { action: 'skip', dest, entryKey, reason: `symlink points elsewhere (${resolvedTarget})` };
  }

  const record = manifest.entries[entryKey];
  if (record && record.mode === 'copy' && record.files) {
    const currentHashes = hashTree(dest);
    if (hashesEqual(currentHashes, record.files) || force) {
      return { action: 'remove', mode: 'copy', dest, entryKey };
    }
    return { action: 'conflict', dest, entryKey, reason: 'managed copy was modified locally; pass --force to remove' };
  }

  return { action: 'skip', dest, entryKey, reason: 'not managed by pstack-keel (left untouched)' };
}

const stats = {
  installed: 0,
  updated: 0,
  overwritten: 0,
  upToDate: 0,
  removed: 0,
  skipped: 0,
  conflicts: 0,
};

function processGroup(destDir, items) {
  const manifest = loadManifest(destDir);
  let manifestDirty = false;

  for (const { src, name } of items) {
    const dest = path.join(destDir, name);
    const step = uninstall
      ? planUninstall(src, dest, manifest, name)
      : planInstall(src, dest, manifest, name);

    if (step.action === 'absent') continue;
    if (step.action === 'up-to-date') {
      stats.upToDate++;
      if (dryRun) console.log(`[dry-run] ok       ${dest} (up-to-date)`);
      continue;
    }
    if (step.action === 'skip') {
      stats.skipped++;
      console.warn(`[skip]     ${dest}: ${step.reason}`);
      continue;
    }
    if (step.action === 'conflict') {
      stats.conflicts++;
      console.warn(`[conflict] ${dest}: ${step.reason}`);
      continue;
    }

    if (dryRun) {
      console.log(`[dry-run] ${step.action.padEnd(9)} ${dest}${step.mode ? ` (${step.mode})` : ''}${step.reason ? ` — ${step.reason}` : ''}`);
      if (step.action === 'install') stats.installed++;
      else if (step.action === 'update') stats.updated++;
      else if (step.action === 'overwrite') stats.overwritten++;
      else if (step.action === 'remove') stats.removed++;
      continue;
    }

    if (step.action === 'prune-manifest') {
      delete manifest.entries[name];
      manifestDirty = true;
      continue;
    }

    if (step.action === 'remove') {
      fs.rmSync(dest, { recursive: true, force: true });
      if (manifest.entries[name]) {
        delete manifest.entries[name];
        manifestDirty = true;
      }
      stats.removed++;
      continue;
    }

    // install / update / overwrite
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    if (fs.existsSync(dest) || (() => { try { fs.lstatSync(dest); return true; } catch { return false; } })()) {
      fs.rmSync(dest, { recursive: true, force: true });
    }
    if (step.mode === 'copy') {
      fs.cpSync(step.src, dest, { recursive: true });
      manifest.entries[name] = { mode: 'copy', source: step.src, files: hashTree(dest) };
      manifestDirty = true;
    } else {
      fs.symlinkSync(step.src, dest);
      if (manifest.entries[name]) {
        delete manifest.entries[name];
        manifestDirty = true;
      }
    }

    if (step.action === 'install') stats.installed++;
    else if (step.action === 'update') stats.updated++;
    else if (step.action === 'overwrite') stats.overwritten++;
  }

  if (!dryRun && manifestDirty) {
    saveManifest(destDir, manifest);
  }
}

function pruneRetired(destDir, items) {
  const manifest = loadManifest(destDir);
  let manifestDirty = false;

  for (const { src, name } of items) {
    const dest = path.join(destDir, name);
    const step = planUninstall(src, dest, manifest, name);

    if (step.action === 'absent' || step.action === 'skip') continue;
    if (step.action === 'conflict') {
      stats.conflicts++;
      console.warn(`[conflict] ${dest}: ${step.reason}`);
      continue;
    }

    if (dryRun) {
      if (step.action === 'remove') {
        console.log(`[dry-run] remove    ${dest} (${step.mode}) — retired from pstack-keel`);
        stats.removed++;
      }
      continue;
    }

    if (step.action === 'prune-manifest') {
      delete manifest.entries[name];
      manifestDirty = true;
      continue;
    }

    if (step.action === 'remove') {
      fs.rmSync(dest, { recursive: true, force: true });
      if (manifest.entries[name]) {
        delete manifest.entries[name];
        manifestDirty = true;
      }
      stats.removed++;
    }
  }

  if (!dryRun && manifestDirty) {
    saveManifest(destDir, manifest);
  }
}

const skillItems = skillNames.map((name) => ({ name, src: path.join(srcSkillsDir, name) }));
const playbookItems = playbookFiles.map((name) => ({ name, src: path.join(srcPlaybooksDir, name) }));
const docRefsItem = fs.existsSync(path.join(scriptsDir, 'doc-refs.mjs'))
  ? [{ name: 'doc-refs.mjs', src: path.join(scriptsDir, 'doc-refs.mjs') }]
  : [];
const retiredAgentsItems = [{ name: 'engineering.md', src: path.join(repoRoot, 'engineering.md') }];
const retiredPlaybookItems = [
  { name: 'feature-guidance.md', src: path.join(srcPlaybooksDir, 'feature-guidance.md') },
];

for (const t of selectedTargets) {
  processGroup(harnessSkillDirs[t], skillItems);
  processGroup(path.join(path.dirname(harnessSkillDirs[t]), 'scripts'), docRefsItem);
}
processGroup(playbooksDest, playbookItems);
pruneRetired(agentsRootDest, retiredAgentsItems);
pruneRetired(playbooksDest, retiredPlaybookItems);

const prefix = dryRun ? '[dry-run] ' : '';
const notes = [];
if (target === 'all' && !uninstall) {
  notes.push('Codex reads ~/.agents/skills natively; skipped ~/.codex/skills to avoid duplicate loading');
} else if (
  !uninstall &&
  target !== 'agents' &&
  skillItems.some(({ name }) => !fs.existsSync(path.join(harnessSkillDirs.agents, name, 'SKILL.md')))
) {
  notes.push('craft-feature.md links sibling ../skills/* under ~/.agents/skills; run --target all or --target agents to populate it');
}
const noteSuffix = notes.length > 0 ? ` (${notes.join('; ')})` : '';
const prunedSuffix = !uninstall && stats.removed > 0 ? `, pruned=${stats.removed}` : '';

if (uninstall) {
  console.log(
    `${prefix}Uninstall summary: removed=${stats.removed}, skipped=${stats.skipped}, conflicts=${stats.conflicts} (targets: ${selectedTargets.join(', ')}; playbooks: ${playbooksDest}).`
  );
} else {
  console.log(
    `${prefix}Install summary: installed=${stats.installed}, updated=${stats.updated}, overwritten=${stats.overwritten}, up-to-date=${stats.upToDate}${prunedSuffix}, conflicts=${stats.conflicts} (targets: ${selectedTargets.join(', ')}; playbooks: ${playbooksDest}).${noteSuffix}`
  );
}
