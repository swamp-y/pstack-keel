#!/usr/bin/env node
// verify.mjs: open-source hygiene, leak scan, frontmatter/link/script check, installer tests, and unit tests.
// Contains ONLY generic portability & secret hygiene rules (never hardcoded private names).
// Optional extra forbidden terms for local maintainer checks may be supplied via env:
//   PSTACK_KEEL_FORBIDDEN_WORDS_FILE=/path/to/newline-separated-words.txt
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptsDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.dirname(scriptsDir);
const skillsDir = path.join(repoRoot, 'skills');
const playbooksDir = path.join(repoRoot, 'playbooks');
const basesDir = path.join(repoRoot, 'bases');

const MAX_DESCRIPTION_CHARS = 500;
const failures = [];

const genericHomeAndSecretPatterns = [
  { label: 'absolute Linux home path', re: /\/home\/[a-zA-Z0-9._-]+/ },
  { label: 'absolute macOS home path', re: /\/Users\/[a-zA-Z0-9._-]+/ },
  { label: 'hardcoded secret token prefix', re: /\b(?:ghp|gho|ghu|ghs|github_pat)_[A-Za-z0-9_]{20,}\b/ },
];

const contentOnlyPatterns = [
  { label: 'personal dotfiles path', re: /~\/\.agents|~\/\.claude|~\/\.gemini/ },
  { label: 'personal my-* skill reference', re: /\bmy-(?:curate|retro|routine|save-chat|broadcast|goals|watch|dream|evolve)\b/i },
];

const extraForbiddenPatterns = [];
if (process.env.PSTACK_KEEL_FORBIDDEN_WORDS_FILE && fs.existsSync(process.env.PSTACK_KEEL_FORBIDDEN_WORDS_FILE)) {
  const words = fs
    .readFileSync(process.env.PSTACK_KEEL_FORBIDDEN_WORDS_FILE, 'utf8')
    .split(/\r?\n/)
    .map((w) => w.trim())
    .filter((w) => w && !w.startsWith('#'));
  if (words.length > 0) {
    const escaped = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    extraForbiddenPatterns.push({
      label: 'local forbidden term',
      re: new RegExp(`\\b(?:${escaped.join('|')})\\b`, 'i'),
    });
  }
}

function walkFiles(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else out.push(full);
  }
  return out;
}

function parseFrontmatterStrict(raw, relPath) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) {
    failures.push(`${relPath}: missing YAML frontmatter block`);
    return { fields: {}, body: raw };
  }
  const fm = match[1];
  const fields = {};
  const lines = fm.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const kv = line.match(/^([a-zA-Z0-9_-]+):\s*(.*)$/);
    if (!kv) {
      failures.push(`${relPath}:${i + 2}: invalid frontmatter line "${line}"`);
      continue;
    }
    const [, key, rawVal] = kv;
    if (Object.prototype.hasOwnProperty.call(fields, key)) {
      failures.push(`${relPath}:${i + 2}: duplicate frontmatter key "${key}"`);
    }
    let val = rawVal.trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    fields[key] = val;
  }
  return { fields, body: raw.slice(match[0].length) };
}

// 1. Validate all skills (strict frontmatter, name == dir, pure-English body).
const skillNames = fs
  .readdirSync(skillsDir)
  .filter((n) => fs.existsSync(path.join(skillsDir, n, 'SKILL.md')))
  .sort();

if (skillNames.length === 0) failures.push('No skills found under skills/');

for (const name of skillNames) {
  if (name.startsWith('my-')) {
    failures.push(`Personal skill must not be published in open-source repo: skills/${name}`);
  }
  const skillDir = path.join(skillsDir, name);
  const skillFile = path.join(skillDir, 'SKILL.md');
  const relSkill = path.relative(repoRoot, skillFile);
  const raw = fs.readFileSync(skillFile, 'utf8');
  const { fields, body } = parseFrontmatterStrict(raw, relSkill);

  if (fields.name !== name) {
    failures.push(`${relSkill}: frontmatter name "${fields.name || ''}" does not match directory "${name}"`);
  }
  const description = (fields.description || '').trim();
  if (!description) {
    failures.push(`${relSkill}: missing frontmatter description`);
  } else if (description.length > MAX_DESCRIPTION_CHARS) {
    failures.push(`${relSkill}: description too long (${description.length} > ${MAX_DESCRIPTION_CHARS})`);
  }
  const userInvocableFalse = fields['user-invocable'] === 'false';
  if (userInvocableFalse && /(?:^|[\s"'`(])(\/[a-z][a-z0-9-]*)/i.test(description)) {
    failures.push(`${relSkill}: user-invocable: false skill advertises a slash trigger`);
  }

  // English body check on skill Markdown bodies (multilingual triggers allowed in YAML description).
  const mdFiles = [skillFile, ...walkFiles(path.join(skillDir, 'references')).filter((f) => f.endsWith('.md'))];
  for (const md of mdFiles) {
    const content = fs.readFileSync(md, 'utf8');
    const mdBody = md === skillFile ? body : content;
    const cjk = mdBody.match(/[\u4e00-\u9fff]+/g);
    if (cjk) {
      failures.push(`${path.relative(repoRoot, md)} contains CJK text in English body: ${[...new Set(cjk)].join(', ')}`);
    }
  }
}

// Validate playbooks frontmatter too.
for (const pb of fs.readdirSync(playbooksDir).filter((f) => f.endsWith('.md')).sort()) {
  const pbPath = path.join(playbooksDir, pb);
  const { fields } = parseFrontmatterStrict(fs.readFileSync(pbPath, 'utf8'), path.relative(repoRoot, pbPath));
  if (!fields.when) failures.push(`playbooks/${pb}: missing "when" frontmatter field`);
}

// 2. Full-repo leak scan (all tracked/non-ignored files, including scripts/, docs/, README*, .github/).
const allRepoFiles = walkFiles(repoRoot);
for (const file of allRepoFiles) {
  const rel = path.relative(repoRoot, file).replace(/\\/g, '/');
  if (/\.(?:png|jpe?g|webp|gif|ico|pdf|zip)$/i.test(rel)) continue;
  const inPortableContent =
    rel === 'engineering.md' ||
    rel.startsWith('skills/') ||
    rel.startsWith('playbooks/') ||
    rel.startsWith('bases/');
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  lines.forEach((line, idx) => {
    // Allow explicit regex pattern definitions only in verify.mjs and keel's detection command examples.
    if (
      (rel === 'skills/keel/SKILL.md' && line.includes('git grep') && line.includes('/Users/|/home/')) ||
      (rel === 'scripts/verify.mjs' && line.includes('re:'))
    ) {
      return;
    }
    const activePatterns = inPortableContent
      ? [...genericHomeAndSecretPatterns, ...contentOnlyPatterns, ...extraForbiddenPatterns]
      : [...genericHomeAndSecretPatterns, ...extraForbiddenPatterns];
    for (const { label, re } of activePatterns) {
      if (re.test(line)) {
        failures.push(`${rel}:${idx + 1} matched ${label}: ${line.trim().slice(0, 80)}`);
      }
    }
  });
}

// 3. Relative Markdown link check + explicit script path verification across all docs, skills & playbooks.
const docFiles = [
  ...['README.md', 'README.zh-CN.md', 'SECURITY.md', 'ACKNOWLEDGMENTS.md', 'engineering.md']
    .map((f) => path.join(repoRoot, f))
    .filter((f) => fs.existsSync(f)),
  ...walkFiles(path.join(repoRoot, 'docs')).filter((f) => f.endsWith('.md')),
  ...walkFiles(skillsDir).filter((f) => f.endsWith('.md')),
  ...walkFiles(playbooksDir).filter((f) => f.endsWith('.md')),
  ...walkFiles(basesDir).filter((f) => f.endsWith('.md')),
];
const linkRe = /\[[^\]]+\]\(([^)#\s]+)(?:#[^)\s]*)?\)/g;
const explicitRepoScriptRe = /(?<![<>\w.-]\/)\b((?:skills\/[a-z0-9-]+\/scripts|scripts|bases\/[a-z0-9-]+)\/[a-zA-Z0-9._-]+\.(?:mjs|sh|mk))\b/g;
const allSkillScriptNames = new Set(
  walkFiles(skillsDir)
    .filter((f) => /\/scripts\/[^/]+\.(?:mjs|sh|mk)$/.test(f))
    .map((f) => `scripts/${path.basename(f)}`)
);

for (const file of docFiles) {
  const rel = path.relative(repoRoot, file).replace(/\\/g, '/');
  const rawContent = fs.readFileSync(file, 'utf8');
  const stripped = rawContent
    .replace(/```[\s\S]*?```/g, '')
    .replace(/``[^`\n]*(?:`[^`\n]*)*``/g, '')
    .replace(/`[^`\n]+`/g, '');
  for (const m of stripped.matchAll(linkRe)) {
    const href = m[1];
    if (/^(https?:|mailto:|#|<)/.test(href) || href.includes('<')) continue;
    const resolved = path.resolve(path.dirname(file), href);
    if (!fs.existsSync(resolved)) {
      failures.push(`${rel} has broken relative link: ${href}`);
    }
  }
  for (const m of rawContent.matchAll(explicitRepoScriptRe)) {
    const scriptRel = m[1];
    const existsAtRoot = fs.existsSync(path.join(repoRoot, scriptRel));
    const existsInSkillDir = rel.startsWith('skills/') && fs.existsSync(path.join(path.dirname(file), scriptRel));
    const existsInAnySkill = scriptRel.startsWith('scripts/') && allSkillScriptNames.has(scriptRel);
    if (!existsAtRoot && !existsInSkillDir && !existsInAnySkill) {
      failures.push(`${rel} references missing repo script: ${scriptRel}`);
    }
  }
}

if (failures.length > 0) {
  console.error('Verification failed:\n  - ' + failures.join('\n  - '));
  process.exit(1);
}

// 4. Run all bundled *.test.mjs unit tests.
const testFiles = walkFiles(repoRoot).filter((f) => f.endsWith('.test.mjs')).sort();
if (testFiles.length > 0) {
  execFileSync(process.execPath, ['--test', ...testFiles], { stdio: 'inherit', cwd: repoRoot });
}

// 5. Installer & uninstaller ownership/conflict smoke tests in isolated temp home.
const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'pstack-keel-test-'));
const foreignDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pstack-keel-foreign-'));
try {
  fs.mkdirSync(path.join(tmpHome, '.claude'), { recursive: true });
  fs.mkdirSync(path.join(tmpHome, '.codex'), { recursive: true });
  fs.mkdirSync(path.join(tmpHome, '.gemini', 'config'), { recursive: true });

  // Plant a foreign symlink named "ship", a foreign real directory named "teardown", and a foreign engineering.md
  const foreignShipSrc = path.join(foreignDir, 'my-other-ship');
  fs.mkdirSync(foreignShipSrc, { recursive: true });
  fs.writeFileSync(path.join(foreignShipSrc, 'SKILL.md'), 'foreign ship\n');
  fs.mkdirSync(path.join(tmpHome, '.agents', 'skills'), { recursive: true });
  fs.symlinkSync(foreignShipSrc, path.join(tmpHome, '.agents', 'skills', 'ship'));
  fs.mkdirSync(path.join(tmpHome, '.agents', 'skills', 'teardown'), { recursive: true });
  fs.writeFileSync(path.join(tmpHome, '.agents', 'skills', 'teardown', 'SKILL.md'), 'custom local teardown\n');
  fs.writeFileSync(path.join(tmpHome, '.agents', 'engineering.md'), 'custom local engineering\n');

  // Dry-run must report conflicts without mutating disk
  const dryOut = execFileSync(
    process.execPath,
    [path.join(scriptsDir, 'install.mjs'), '--target', 'all', '--dry-run', '--home', tmpHome],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
  );
  if (!/conflicts=3/.test(dryOut)) {
    throw new Error(`Dry-run failed to detect planted conflicts: ${dryOut}`);
  }

  // Real --target all install must preserve foreign ship symlink, foreign teardown directory, and foreign engineering.md
  execFileSync(process.execPath, [path.join(scriptsDir, 'install.mjs'), '--target', 'all', '--home', tmpHome], {
    stdio: 'pipe',
  });
  if (fs.readFileSync(path.join(tmpHome, '.agents', 'skills', 'ship', 'SKILL.md'), 'utf8') !== 'foreign ship\n') {
    throw new Error('Installer overwrote a foreign symlink without --force');
  }
  if (fs.readFileSync(path.join(tmpHome, '.agents', 'skills', 'teardown', 'SKILL.md'), 'utf8') !== 'custom local teardown\n') {
    throw new Error('Installer overwrote a foreign real directory without --force');
  }
  if (fs.readFileSync(path.join(tmpHome, '.agents', 'engineering.md'), 'utf8') !== 'custom local engineering\n') {
    throw new Error('Installer overwrote a foreign engineering.md without --force');
  }
  for (const checkPath of [
    path.join(tmpHome, '.agents', 'skills', 'keel', 'SKILL.md'),
    path.join(tmpHome, '.claude', 'skills', 'pr-review', 'SKILL.md'),
    path.join(tmpHome, '.gemini', 'config', 'skills', 'lighthouse', 'SKILL.md'),
    path.join(tmpHome, '.agents', 'playbooks', 'feature-guidance.md'),
    path.join(tmpHome, '.agents', 'scripts', 'doc-refs.mjs'),
    path.join(tmpHome, '.claude', 'scripts', 'doc-refs.mjs'),
    path.join(tmpHome, '.gemini', 'config', 'scripts', 'doc-refs.mjs'),
  ]) {
    if (!fs.existsSync(checkPath)) {
      throw new Error(`Installer smoke test missing expected path: ${checkPath}`);
    }
  }
  if (fs.existsSync(path.join(tmpHome, '.codex', 'skills', 'sonar'))) {
    throw new Error('Installer --target all must not duplicate links into ~/.codex/skills');
  }

  // Explicit --target codex --copy must write manifest, protect modified file AND user-added symlink on uninstall
  execFileSync(process.execPath, [path.join(scriptsDir, 'install.mjs'), '--target', 'codex', '--copy', '--home', tmpHome], {
    stdio: 'pipe',
  });
  const codexSonar = path.join(tmpHome, '.codex', 'skills', 'sonar', 'SKILL.md');
  const codexCurateDir = path.join(tmpHome, '.codex', 'skills', 'curate');
  if (!fs.existsSync(codexSonar)) {
    throw new Error('Explicit --target codex --copy failed to install sonar');
  }
  if (!fs.existsSync(path.join(tmpHome, '.codex', 'scripts', 'doc-refs.mjs'))) {
    throw new Error('Explicit --target codex --copy failed to install sibling scripts/doc-refs.mjs');
  }
  fs.appendFileSync(codexSonar, '\n<!-- user edit -->\n');
  fs.symlinkSync(foreignShipSrc, path.join(codexCurateDir, 'custom-user-link'));

  const uninstallDryOut = execFileSync(
    process.execPath,
    [path.join(scriptsDir, 'install.mjs'), '--target', 'codex', '--uninstall', '--dry-run', '--home', tmpHome],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
  );
  if (!/conflicts=2/.test(uninstallDryOut)) {
    throw new Error(`Dry-run uninstall failed to detect modified file + added user symlink: ${uninstallDryOut}`);
  }
  execFileSync(
    process.execPath,
    [path.join(scriptsDir, 'install.mjs'), '--target', 'codex', '--uninstall', '--home', tmpHome],
    { stdio: 'pipe' }
  );
  if (!fs.existsSync(codexSonar)) {
    throw new Error('Uninstaller deleted a user-modified copied skill without --force');
  }
  if (!fs.lstatSync(path.join(codexCurateDir, 'custom-user-link')).isSymbolicLink()) {
    throw new Error('Uninstaller deleted a user-added symlink inside a copied skill without --force');
  }
  if (fs.existsSync(path.join(tmpHome, '.codex', 'skills', 'keel'))) {
    throw new Error('Uninstaller failed to remove unmodified managed copy');
  }
  if (fs.existsSync(path.join(tmpHome, '.codex', 'scripts', 'doc-refs.mjs'))) {
    throw new Error('Uninstaller failed to remove unmodified codex scripts/doc-refs.mjs copy');
  }

  // Uninstall --target all must remove pstack-keel links while keeping foreign ship, teardown, and engineering.md intact
  execFileSync(
    process.execPath,
    [path.join(scriptsDir, 'install.mjs'), '--target', 'all', '--uninstall', '--home', tmpHome],
    { stdio: 'pipe' }
  );
  if (fs.existsSync(path.join(tmpHome, '.agents', 'skills', 'keel'))) {
    throw new Error('Uninstaller left keel skill behind');
  }
  if (fs.existsSync(path.join(tmpHome, '.agents', 'scripts', 'doc-refs.mjs'))) {
    throw new Error('Uninstaller left doc-refs.mjs behind');
  }
  if (fs.existsSync(path.join(tmpHome, '.claude', 'scripts', 'doc-refs.mjs'))) {
    throw new Error('Uninstaller left claude scripts/doc-refs.mjs behind');
  }
  if (fs.existsSync(path.join(tmpHome, '.gemini', 'config', 'scripts', 'doc-refs.mjs'))) {
    throw new Error('Uninstaller left antigravity scripts/doc-refs.mjs behind');
  }
  if (!fs.existsSync(path.join(tmpHome, '.agents', 'skills', 'ship', 'SKILL.md'))) {
    throw new Error('Uninstaller deleted foreign ship symlink');
  }
  if (!fs.existsSync(path.join(tmpHome, '.agents', 'skills', 'teardown', 'SKILL.md'))) {
    throw new Error('Uninstaller deleted foreign teardown directory');
  }
  if (!fs.existsSync(path.join(tmpHome, '.agents', 'engineering.md'))) {
    throw new Error('Uninstaller deleted foreign engineering.md');
  }

  // Clean single-harness --target claude install must install playbooks' ../engineering.md & claude's ../../scripts/doc-refs.mjs
  fs.rmSync(path.join(tmpHome, '.agents', 'engineering.md'), { force: true });
  execFileSync(process.execPath, [path.join(scriptsDir, 'install.mjs'), '--target', 'claude', '--home', tmpHome], {
    stdio: 'pipe',
  });
  if (!fs.existsSync(path.join(tmpHome, '.agents', 'engineering.md'))) {
    throw new Error('Single-harness --target claude install failed to install ../engineering.md alongside playbooks');
  }
  if (!fs.existsSync(path.join(tmpHome, '.claude', 'scripts', 'doc-refs.mjs'))) {
    throw new Error('Single-harness --target claude install failed to install ../../scripts/doc-refs.mjs');
  }
  execFileSync(
    process.execPath,
    [path.join(scriptsDir, 'install.mjs'), '--target', 'claude', '--uninstall', '--home', tmpHome],
    { stdio: 'pipe' }
  );
  if (fs.existsSync(path.join(tmpHome, '.agents', 'engineering.md'))) {
    throw new Error('Clean --target claude uninstall left engineering.md behind');
  }
  if (fs.existsSync(path.join(tmpHome, '.claude', 'scripts', 'doc-refs.mjs'))) {
    throw new Error('Clean --target claude uninstall left claude scripts/doc-refs.mjs behind');
  }
} finally {
  fs.rmSync(tmpHome, { recursive: true, force: true });
  fs.rmSync(foreignDir, { recursive: true, force: true });
}

console.log(
  `pstack-keel verify PASSED (${skillNames.length} skills, ${testFiles.length} test suites; no findings for configured hygiene, link, or installer-ownership checks).`
);
