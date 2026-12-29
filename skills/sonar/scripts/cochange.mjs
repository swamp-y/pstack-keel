#!/usr/bin/env node
// cochange.mjs: mine git history for files that frequently change alongside target path(s).
// Zero dependencies. Works in any git repository.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

function usage() {
  console.error(
    'Usage: node cochange.mjs [--limit N] [--max-files M] [--min-count K] [--min-ratio R] [--include-deleted] [--json] <target-path> [...]'
  );
  process.exit(2);
}

const args = process.argv.slice(2);
let limit = 200;
let maxFiles = 30;
let minCount = 2;
let minRatio = 0.15;
let includeDeleted = false;
let jsonOut = false;
const rawTargets = [];

for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === '-h' || arg === '--help') {
    usage();
  } else if (arg === '--limit') {
    limit = Number.parseInt(args[++i], 10);
  } else if (arg === '--max-files') {
    maxFiles = Number.parseInt(args[++i], 10);
  } else if (arg === '--min-count') {
    minCount = Number.parseInt(args[++i], 10);
  } else if (arg === '--min-ratio') {
    minRatio = Number.parseFloat(args[++i]);
  } else if (arg === '--include-deleted') {
    includeDeleted = true;
  } else if (arg === '--json') {
    jsonOut = true;
  } else if (arg === '--target') {
    rawTargets.push(args[++i]);
  } else if (arg.startsWith('-')) {
    console.error(`Unknown option: ${arg}`);
    usage();
  } else {
    rawTargets.push(arg);
  }
}

if (
  rawTargets.length === 0 ||
  !Number.isFinite(limit) ||
  limit <= 0 ||
  !Number.isFinite(maxFiles) ||
  maxFiles <= 0 ||
  !Number.isFinite(minCount) ||
  minCount <= 0 ||
  !Number.isFinite(minRatio) ||
  minRatio < 0
) {
  usage();
}

function git(gitArgs, cwd = process.cwd()) {
  return execFileSync('git', gitArgs, {
    cwd,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

let repoRoot;
try {
  repoRoot = git(['rev-parse', '--show-toplevel']).trim();
} catch (err) {
  console.error('Not inside a git repository.');
  process.exit(1);
}

const targets = rawTargets.map((t) => {
  const abs = path.resolve(process.cwd(), t);
  const rel = path.relative(repoRoot, abs).split(path.sep).join('/');
  return rel.replace(/\/+$/, '');
});

function isTargetPath(filePath) {
  return targets.some((t) => filePath === t || filePath.startsWith(`${t}/`));
}

function areaOf(filePath) {
  const parts = filePath.split('/');
  if (parts.length >= 4 && (parts[0] === 'apps' || parts[0] === 'packages')) {
    if (parts[2] === 'internal' || parts[2] === 'cmd' || parts[2] === 'pkg' || parts[2] === 'src') {
      return parts.slice(0, 4).join('/');
    }
    return parts.slice(0, 3).join('/');
  }
  if (parts.length >= 2) {
    return `${parts[0]}/${parts[1]}`;
  }
  return parts[0] || '';
}

const targetAreas = new Set(targets.map(areaOf));

// Collect commit hashes touching any target. Use --follow when given a single existing file.
const singleFileFollow =
  targets.length === 1 &&
  fs.existsSync(path.join(repoRoot, targets[0])) &&
  fs.statSync(path.join(repoRoot, targets[0])).isFile();

const logArgs = [
  'log',
  '--no-merges',
  `--max-count=${limit}`,
  '--format=%H',
  ...(singleFileFollow ? ['--follow'] : []),
  '--',
  ...targets,
];

let commitHashes;
try {
  commitHashes = git(logArgs, repoRoot)
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
} catch (err) {
  console.error(`Failed to read git log for targets: ${targets.join(', ')}`);
  console.error(err.stderr || err.message);
  process.exit(1);
}

if (commitHashes.length === 0) {
  const emptyResult = {
    targets,
    commitsFound: 0,
    commitsAnalyzed: 0,
    bulkCommitsSkipped: 0,
    deletedFilesSkipped: 0,
    cochanges: [],
  };
  if (jsonOut) {
    console.log(JSON.stringify(emptyResult, null, 2));
  } else {
    console.log(`Targets: ${targets.join(', ')}`);
    console.log('No non-merge commits found for the given target(s).');
  }
  process.exit(0);
}

// Fetch changed file lists for all collected commits in one git call using -z (safe for spaces, CJK, and renames).
const showOut = execFileSync(
  'git',
  ['-c', 'core.quotepath=false', 'log', '--no-walk=unsorted', '--name-only', '-z', '--format=@@COMMIT@@%H%x09%cs%x09%s', '--stdin'],
  {
    cwd: repoRoot,
    input: `${commitHashes.join('\n')}\n`,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['pipe', 'pipe', 'pipe'],
  }
);

const commits = [];
let current = null;
for (const rawToken of showOut.split('\0')) {
  const token = rawToken.replace(/^\n+/, '').replace(/\n+$/, '');
  if (!token) continue;
  if (token.startsWith('@@COMMIT@@')) {
    const [hash, date, ...subjectParts] = token.slice('@@COMMIT@@'.length).split('\t');
    current = { hash, date, subject: subjectParts.join('\t'), files: [] };
    commits.push(current);
  } else if (current) {
    // Handle boundary where a commit header immediately follows a file token separated by newline
    const idx = token.indexOf('\n@@COMMIT@@');
    if (idx >= 0) {
      const filePart = token.slice(0, idx).trim();
      if (filePart) current.files.push(filePart);
      const header = token.slice(idx + 1 + '@@COMMIT@@'.length);
      const [hash, date, ...subjectParts] = header.split('\t');
      current = { hash, date, subject: subjectParts.join('\t'), files: [] };
      commits.push(current);
    } else {
      current.files.push(token);
    }
  }
}

let bulkCommitsSkipped = 0;
let commitsAnalyzed = 0;
const counts = new Map();
const sampleCommits = new Map();
const revertCommits = [];
const revertPattern = /\b(revert|rollback)\b|回退|撤回/i;

for (const commit of commits) {
  if (revertPattern.test(commit.subject) && revertCommits.length < 10) {
    revertCommits.push({
      hash: commit.hash.slice(0, 8),
      date: commit.date,
      subject: commit.subject,
    });
  }
  if (commit.files.length > maxFiles) {
    bulkCommitsSkipped++;
    continue;
  }
  commitsAnalyzed++;
  const uniqueFiles = new Set(commit.files);
  for (const file of uniqueFiles) {
    if (isTargetPath(file)) continue;
    counts.set(file, (counts.get(file) || 0) + 1);
    const samples = sampleCommits.get(file) || [];
    if (samples.length < 3) {
      samples.push({ hash: commit.hash.slice(0, 8), date: commit.date, subject: commit.subject });
      sampleCommits.set(file, samples);
    }
  }
}

let deletedFilesSkipped = 0;
const cochanges = [];

for (const [file, count] of counts.entries()) {
  if (!includeDeleted && !fs.existsSync(path.join(repoRoot, file))) {
    deletedFilesSkipped++;
    continue;
  }
  const ratio = commitsAnalyzed > 0 ? count / commitsAnalyzed : 0;
  if (count < minCount || ratio < minRatio) continue;
  const crossArea = !targetAreas.has(areaOf(file));
  cochanges.push({
    file,
    count,
    commitsAnalyzed,
    ratio: Number(ratio.toFixed(3)),
    crossArea,
    samples: sampleCommits.get(file) || [],
  });
}

cochanges.sort((a, b) => {
  if (b.ratio !== a.ratio) return b.ratio - a.ratio;
  if (b.count !== a.count) return b.count - a.count;
  return a.file.localeCompare(b.file);
});

const result = {
  targets,
  commitsFound: commits.length,
  commitsAnalyzed,
  bulkCommitsSkipped,
  maxFilesThreshold: maxFiles,
  deletedFilesSkipped,
  minCount,
  minRatio,
  revertCommits,
  cochanges,
};

if (jsonOut) {
  console.log(JSON.stringify(result, null, 2));
  process.exit(0);
}

console.log(`Targets: ${targets.join(', ')}`);
console.log(
  `Commits: ${commits.length} found, ${commitsAnalyzed} analyzed, ${bulkCommitsSkipped} bulk skipped (> ${maxFiles} files)`
);
if (deletedFilesSkipped > 0) {
  console.log(`Filtered out ${deletedFilesSkipped} deleted files (use --include-deleted to show).`);
}
if (revertCommits.length > 0) {
  console.log('');
  console.log('Recent revert/rollback commits on target(s):');
  for (const r of revertCommits) {
    console.log(`  - ${r.hash} (${r.date}) ${r.subject}`);
  }
}
console.log('');

if (cochanges.length === 0) {
  console.log(`No co-changing files met thresholds (minCount=${minCount}, minRatio=${minRatio}).`);
  process.exit(0);
}

console.log('| Ratio | Count | Cross-area | File | Recent shared commits |');
console.log('| --- | --- | --- | --- | --- |');
for (const item of cochanges.slice(0, 40)) {
  const pct = `${Math.round(item.ratio * 100)}%`;
  const countStr = `${item.count}/${item.commitsAnalyzed}`;
  const crossStr = item.crossArea ? 'yes' : 'no';
  const sampleStr = item.samples
    .map((s) => `${s.hash} (${s.date}) ${s.subject.replace(/\|/g, '\\|').slice(0, 50)}`)
    .join('; ');
  console.log(`| ${pct} | ${countStr} | ${crossStr} | \`${item.file}\` | ${sampleStr} |`);
}

if (cochanges.length > 40) {
  console.log(`\n... ${cochanges.length - 40} more files omitted. Use --json for the full list.`);
}
