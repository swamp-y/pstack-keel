#!/usr/bin/env node
// Read-only pstack wiring, custom playbook, and recent session behavior scanner.
// Self-contained (zero external deps). Never reads protected pstack-models.md, credentials, or T3 userdata.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const ALWAYS_PROTECTED_PATTERNS = [
  /(?:^|[/\\])\.t3[/\\]userdata(?:[/\\]|$)/i,
  /(?:^|[/\\])pstack-models\.md$/i,
  /(?:^|[/\\])(?:\.env(?:\..+)?|auth\.json|credentials[^/\\]*|\.credentials[^/\\]*|id_rsa[^/\\]*|id_ed25519[^/\\]*|\.netrc|\.npmrc)$/i,
];

const SENSITIVE_FILENAME_RE = /(?:^|[/\\])[^/\\]*(?:secret|token|apikey|api_key|passwd|password)[^/\\]*$/i;

const TOKEN_VALUE_RE = /\b(?:sk-[A-Za-z0-9_-]{12,}|(?:ghp|gho|ghu|ghs|github_pat)_[A-Za-z0-9_]{16,}|AKIA[0-9A-Z]{16}|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{6,})\b|(?:Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{12,}/g;
const URL_QUERY_SECRET_RE = /([?&](?:token|access_token|api_key|apikey|secret|key|password|sig|signature)=)[^&#\s"'\\`<>()]+/gi;
const URL_USERINFO_RE = /(https?:\/\/[^/\s:@]+:)[^/\s@]+(@)/gi;

const UI_FILE_RE = /\.(?:vue|tsx|jsx|svelte|css|scss|html)\b/i;
const CODE_FILE_RE = /\.(?:go|ts|js|mjs|cjs|py|rs|java|kt|rb|php|sql|sh)\b/i;
const DECIDE_SKILL_NAMES = new Set(['project-goals', 'design-principles', 'empirical-research']);

export function isProtectedDir(dirPath) {
  const norm = String(dirPath || '').replace(/\\/g, '/');
  return /(?:^|\/)\.t3\/userdata(?:\/|$)/i.test(norm);
}

export function isProtectedPath(targetPath) {
  const norm = String(targetPath || '').replace(/\\/g, '/');
  if (ALWAYS_PROTECTED_PATTERNS.some((re) => re.test(norm))) return true;
  if (norm.endsWith('.jsonl')) return false;
  return SENSITIVE_FILENAME_RE.test(norm);
}

export function redactSecrets(input) {
  if (typeof input !== 'string') return input;
  return input
    .replace(TOKEN_VALUE_RE, '[REDACTED]')
    .replace(URL_QUERY_SECRET_RE, '$1[REDACTED]')
    .replace(URL_USERINFO_RE, '$1[REDACTED]$2');
}

export function redactDeep(val) {
  if (typeof val === 'string') return redactSecrets(val);
  if (Array.isArray(val)) return val.map(redactDeep);
  if (val && typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val)) out[k] = redactDeep(v);
    return out;
  }
  return val;
}

export function parseCliArgs(args) {
  const out = { flags: new Set(), values: new Map() };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (!a.startsWith('--')) continue;
    const eq = a.indexOf('=');
    if (eq > 0) {
      out.values.set(a.slice(0, eq), a.slice(eq + 1));
    } else if (i + 1 < args.length && !args[i + 1].startsWith('--')) {
      out.values.set(a, args[i + 1]);
      i++;
    } else {
      out.flags.add(a);
    }
  }
  return {
    has: (flag) => out.flags.has(flag) || out.values.has(flag),
    get: (flag, def) => (out.values.has(flag) ? out.values.get(flag) : def),
  };
}

function createSafeFs(traceReads) {
  const traced = [];
  function guard(p) {
    const abs = path.resolve(p);
    if (isProtectedPath(abs)) return null;
    try {
      const real = fs.realpathSync(abs);
      if (isProtectedPath(real)) return null;
    } catch {}
    return abs;
  }
  return {
    traced,
    readText(p, maxBytes = 256_000) {
      const safe = guard(p);
      if (!safe || !fs.existsSync(safe)) return null;
      if (traceReads) traced.push(safe);
      const st = fs.statSync(safe);
      if (!st.isFile()) return null;
      if (st.size <= maxBytes) return fs.readFileSync(safe, 'utf8');
      const fd = fs.openSync(safe, 'r');
      try {
        const buf = Buffer.alloc(maxBytes);
        const bytes = fs.readSync(fd, buf, 0, maxBytes, 0);
        return buf.toString('utf8', 0, bytes);
      } finally {
        fs.closeSync(fd);
      }
    },
    streamLines(p) {
      const safe = guard(p);
      if (!safe || !fs.existsSync(safe)) return null;
      if (traceReads) traced.push(safe);
      return readline.createInterface({
        input: fs.createReadStream(safe, { encoding: 'utf8' }),
        crlfDelay: Infinity,
      });
    },
  };
}

function findInstalledPstackRoot(pluginsRoot, harnessId, safeFs) {
  if (!fs.existsSync(pluginsRoot) || isProtectedDir(pluginsRoot)) return null;
  if (harnessId === 'claude') {
    const regRaw = safeFs.readText(path.join(pluginsRoot, 'installed_plugins.json'), 64_000);
    if (regRaw) {
      try {
        const reg = JSON.parse(regRaw);
        const pluginsObj = reg.plugins && typeof reg.plugins === 'object' ? reg.plugins : reg;
        for (const [key, val] of Object.entries(pluginsObj)) {
          if (!/^pstack(?:@|$)/i.test(key)) continue;
          const entries = Array.isArray(val) ? val : [val];
          for (const item of entries) {
            if (item?.installPath && fs.existsSync(path.join(item.installPath, 'skills', 'poteto-mode', 'SKILL.md'))) {
              return item.installPath;
            }
          }
        }
      } catch {}
    }
  }
  const direct = path.join(pluginsRoot, 'pstack');
  if (fs.existsSync(path.join(direct, 'skills', 'poteto-mode', 'SKILL.md'))) return direct;

  let found = null;
  function walk(dir, depth) {
    if (depth > 5 || isProtectedDir(dir)) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    for (const e of entries) {
      if (!e.isDirectory() || e.name.startsWith('.') || e.name === 'marketplaces' || e.name === 'node_modules') continue;
      const full = path.join(dir, e.name);
      if (fs.existsSync(path.join(full, 'skills', 'poteto-mode', 'SKILL.md'))) {
        found = full;
      } else {
        walk(full, depth + 1);
      }
    }
  }
  walk(pluginsRoot, 0);
  return found;
}

function extractHookEventsFromManifest(hp) {
  if (!hp || typeof hp !== 'object' || Array.isArray(hp)) return [];
  if (hp.hooks && typeof hp.hooks === 'object' && !Array.isArray(hp.hooks)) {
    return Object.keys(hp.hooks);
  }
  const events = new Set();
  for (const [k, v] of Object.entries(hp)) {
    if (k === 'version' || k === 'description') continue;
    if (Array.isArray(v)) events.add(k);
    else if (v && typeof v === 'object') {
      for (const inner of Object.keys(v)) {
        if (inner !== 'version' && inner !== 'description') events.add(inner);
      }
    }
  }
  return [...events];
}

function inspectPstackInstall(pstackRoot, harnessId, safeFs) {
  if (!pstackRoot || !fs.existsSync(pstackRoot)) return { installed: false };
  const manifestCandidates =
    harnessId === 'antigravity'
      ? ['.antigravity-plugin/plugin.json', 'plugin.json', '.claude-plugin/plugin.json', 'package.json']
      : harnessId === 'codex'
        ? ['.codex-plugin/plugin.json', '.claude-plugin/plugin.json', 'plugin.json', 'package.json']
        : ['.claude-plugin/plugin.json', 'plugin.json', 'package.json'];

  let version = null;
  for (const rel of manifestCandidates) {
    const raw = safeFs.readText(path.join(pstackRoot, rel), 16_000);
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw);
      if (parsed.version) {
        version = parsed.version;
        break;
      }
    } catch {}
  }

  let hookFile;
  if (harnessId === 'antigravity') {
    hookFile = fs.existsSync(path.join(pstackRoot, 'hooks.json'))
      ? path.join(pstackRoot, 'hooks.json')
      : path.join(pstackRoot, 'hooks', 'hooks.json');
  } else if (harnessId === 'codex') {
    hookFile = fs.existsSync(path.join(pstackRoot, 'hooks', 'codex-hooks.json'))
      ? path.join(pstackRoot, 'hooks', 'codex-hooks.json')
      : path.join(pstackRoot, 'hooks', 'hooks.json');
  } else {
    hookFile = path.join(pstackRoot, 'hooks', 'hooks.json');
  }

  let hookEvents = [];
  let reinjectsOnCompact = false;
  const hookRaw = safeFs.readText(hookFile, 16_000);
  if (hookRaw) {
    try {
      const hp = JSON.parse(hookRaw);
      hookEvents = extractHookEventsFromManifest(hp);
      reinjectsOnCompact =
        hookEvents.some((k) => /compact/i.test(k)) ||
        /"matcher"\s*:\s*"[^"]*\bcompact\b[^"]*"/i.test(hookRaw);
    } catch {}
  }
  return {
    installed: true,
    version,
    hasPotetoAgent: harnessId === 'claude' && fs.existsSync(path.join(pstackRoot, 'agents', 'poteto-agent.md')),
    hasWorkerMd: fs.existsSync(path.join(pstackRoot, 'skills', 'poteto-mode', 'worker.md')),
    hasCheckPlaybooks: fs.existsSync(path.join(pstackRoot, 'skills', 'poteto-mode', 'scripts', 'check-playbooks.mjs')),
    hookEvents,
    reinjectsOnCompact,
  };
}

function parseExtendsTargets(frontmatter) {
  if (!frontmatter) return [];
  const lines = frontmatter.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^extends:[ \t]*(.*)$/);
    if (!m) continue;
    const inline = m[1].replace(/#.*$/, '').trim();
    if (!inline) {
      const list = [];
      for (let j = i + 1; j < lines.length && /^[ \t]+-/.test(lines[j]); j++) {
        const item = lines[j].replace(/^[ \t]+-[ \t]*/, '').replace(/#.*$/, '').trim().replace(/^["']|["']$/g, '');
        if (item) list.push(item);
      }
      return list;
    }
    if (inline === '[]') return [];
    const inner = inline.startsWith('[') && inline.endsWith(']') ? inline.slice(1, -1) : inline;
    return inner
      .split(',')
      .map((s) => s.trim().replace(/^["']|["']$/g, ''))
      .filter(Boolean);
  }
  return [];
}

function inspectPlaybookDir(dir, scope, safeFs) {
  if (!fs.existsSync(dir) || isProtectedDir(dir)) return [];
  const items = [];
  for (const f of fs.readdirSync(dir).sort()) {
    if (!f.endsWith('.md')) continue;
    const full = path.join(dir, f);
    const raw = safeFs.readText(full, 32_000);
    if (!raw) continue;
    const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
    const extendsTargets = m ? parseExtendsTargets(m[1]) : [];
    const body = m ? raw.slice(m[0].length) : raw;
    const isExtension = extendsTargets.length > 0;
    const hasExplicitStopPoint = !isExtension || /\bstop\s+point\b|\bstop\s+after\b|\bstop\s+before\b|\bstop\s+where\b/i.test(body);
    items.push({
      scope,
      file: f,
      kind: isExtension ? 'extension' : 'standalone',
      extends: isExtension ? extendsTargets.join(', ') : null,
      hasExplicitStopPoint,
    });
  }
  return items;
}

export function classifyReadTarget(rawPathOrCmd, isShell = false, repoSkillNames = DECIDE_SKILL_NAMES) {
  if (!rawPathOrCmd || typeof rawPathOrCmd !== 'string') return [];
  const norm = rawPathOrCmd.replace(/\\+/g, '/');
  if (isShell && !/\b(?:cat|sed|head|tail|nl|bat|less|read_file|readFileSync|Get-Content)\b/i.test(norm)) return [];
  const hits = [];
  if (/poteto-mode\/SKILL\.md\b/.test(norm)) hits.push({ kind: 'potetoMode' });
  if (/poteto-mode\/worker\.md\b/.test(norm)) hits.push({ kind: 'workerMd' });
  const pbRe = /playbooks\/([A-Za-z0-9_.-]+)\.md\b/g;
  let m;
  while ((m = pbRe.exec(norm)) !== null) hits.push({ kind: 'playbook', name: m[1] });
  const prRe = /(principle-[A-Za-z0-9_-]+)\/SKILL\.md\b/g;
  while ((m = prRe.exec(norm)) !== null) hits.push({ kind: 'principle', name: m[1] });
  const skRe = /(?:^|[/"'`\s])([A-Za-z0-9_-]+)\/SKILL\.md\b/g;
  while ((m = skRe.exec(norm)) !== null) {
    if (DECIDE_SKILL_NAMES.has(m[1])) hits.push({ kind: 'decide', name: m[1] });
    if (repoSkillNames && repoSkillNames.has(m[1])) hits.push({ kind: 'repoSkill', name: m[1] });
  }
  return hits;
}

function classifyVerificationCommand(cmdStr, toolName = '') {
  const res = { tests: false, httpOrCli: false, browserOrPreview: false };
  if (/^(?:preview_|mcp_.*preview_|mcp_.*chrome-devtools__|html_preview|html_render)/.test(toolName)) {
    res.browserOrPreview = true;
  }
  if (!cmdStr || typeof cmdStr !== 'string') return res;
  if (/\b(?:playwright|cypress|puppeteer|agent-browser|headless)\b/i.test(cmdStr)) res.browserOrPreview = true;
  if (/\b(?:go\s+test|vitest|jest|pytest|cargo\s+test|node\s+--test|npm\s+test|pnpm\s+(?:--filter\s+\S+\s+)?test|bun\s+test)\b/i.test(cmdStr)) {
    res.tests = true;
  }
  if (/\b(?:curl|wget|httpie|grpcurl)\b/i.test(cmdStr)) res.httpOrCli = true;
  return res;
}

function unpackCallArgs(raw) {
  if (!raw) return { parsed: null, text: '' };
  if (typeof raw === 'object') {
    return { parsed: raw, text: Object.values(raw).filter((v) => typeof v === 'string').join('\n') };
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed);
        return { parsed, text: Object.values(parsed).filter((v) => typeof v === 'string').join('\n') };
      } catch {}
    }
    return { parsed: null, text: raw };
  }
  return { parsed: null, text: String(raw) };
}

function makeSessionTracker(harness, sessionId, updatedAt, project) {
  return {
    harness,
    sessionId,
    isSubagent: false,
    updatedAt,
    project,
    models: new Set(),
    turns: 0,
    steps: 0,
    pstackInjectedAtStart: false,
    compactions: [],
    pstackPresentAfterCompaction: false,
    potetoModeRead: false,
    firstPotetoReadStep: null,
    workerMdReadInSession: false,
    playbooksRead: new Set(),
    principlesRead: new Set(),
    decideSkillsRead: new Set(),
    repoSkillsRead: new Set(),
    subagents: { dispatched: 0, potetoAgentTyped: 0, briefedWithWorkerMd: 0, briefedWithPotetoMode: 0 },
    editsCount: 0,
    editedUiFiles: false,
    editedBackendFiles: false,
    verifySinceLastEdit: { tests: false, httpOrCli: false, browserOrPreview: false },
  };
}

function applyReadHits(tracker, hits, stepNo) {
  for (const h of hits) {
    if (h.kind === 'potetoMode') {
      tracker.potetoModeRead = true;
      if (tracker.firstPotetoReadStep === null) tracker.firstPotetoReadStep = stepNo;
    } else if (h.kind === 'workerMd') {
      tracker.workerMdReadInSession = true;
    } else if (h.kind === 'playbook') {
      tracker.playbooksRead.add(h.name);
    } else if (h.kind === 'principle') {
      tracker.principlesRead.add(h.name);
    } else if (h.kind === 'decide') {
      tracker.decideSkillsRead.add(h.name);
    } else if (h.kind === 'repoSkill') {
      tracker.repoSkillsRead.add(h.name);
    }
  }
}

function recordEdit(tracker, targetPath) {
  tracker.editsCount++;
  tracker.verifySinceLastEdit = { tests: false, httpOrCli: false, browserOrPreview: false };
  if (typeof targetPath === 'string') {
    const norm = targetPath.replace(/\\+/g, '/');
    if (UI_FILE_RE.test(norm)) tracker.editedUiFiles = true;
    if (CODE_FILE_RE.test(norm)) tracker.editedBackendFiles = true;
  }
}

function recordVerify(tracker, v) {
  if (v.tests) tracker.verifySinceLastEdit.tests = true;
  if (v.httpOrCli) tracker.verifySinceLastEdit.httpOrCli = true;
  if (v.browserOrPreview) tracker.verifySinceLastEdit.browserOrPreview = true;
}

function recordSubagentBrief(tracker, subType, briefText) {
  tracker.subagents.dispatched++;
  if (typeof subType === 'string' && /poteto-agent/i.test(subType)) {
    tracker.subagents.potetoAgentTyped++;
  }
  const headWindow = String(briefText || '').replace(/\\+/g, '/').slice(0, 600);
  if (/worker\.md\b/i.test(headWindow)) tracker.subagents.briefedWithWorkerMd++;
  if (/poteto-mode(?:\/SKILL\.md)?\b/i.test(headWindow)) tracker.subagents.briefedWithPotetoMode++;
}

function finalizeTracker(t) {
  return {
    harness: t.harness,
    sessionId: t.sessionId,
    isSubagent: t.isSubagent,
    updatedAt: t.updatedAt,
    project: t.project,
    models: [...t.models],
    turns: t.turns,
    steps: t.steps,
    pstackInjectedAtStart: t.pstackInjectedAtStart,
    compactions: t.compactions,
    pstackPresentAfterCompaction: t.compactions.length > 0 ? t.pstackPresentAfterCompaction : null,
    potetoModeRead: t.potetoModeRead,
    firstPotetoReadStep: t.firstPotetoReadStep,
    workerMdReadInSession: t.workerMdReadInSession,
    playbooksRead: [...t.playbooksRead],
    principlesRead: [...t.principlesRead],
    decideSkillsRead: [...t.decideSkillsRead],
    repoSkillsRead: [...t.repoSkillsRead],
    subagents: t.subagents,
    editsCount: t.editsCount,
    editedUiFiles: t.editedUiFiles,
    editedBackendFiles: t.editedBackendFiles,
    verificationAfterLastEdit: t.editsCount > 0 ? t.verifySinceLastEdit : null,
  };
}

function isClaudeHookInjectionEvent(o) {
  if (!o || typeof o !== 'object') return false;
  if (o.type === 'system') return true;
  if (o.type === 'attachment') {
    const attType = o.attachment?.type || 'hook_success';
    return /^hook_|reminder|context/i.test(attType);
  }
  if (o.type === 'user' && o.isMeta === true) {
    const content = o.message?.content;
    if (Array.isArray(content) && content.some((c) => c?.type === 'tool_result')) return false;
    return true;
  }
  return false;
}

async function scanClaudePstackSession(filePath, safeFs, repoSkillSet) {
  const rl = safeFs.streamLines(filePath);
  if (!rl) return null;
  const t = makeSessionTracker('claude', path.basename(filePath, '.jsonl'), new Date(fs.statSync(filePath).mtimeMs).toISOString(), path.basename(path.dirname(filePath)));
  let lineNo = 0;

  for await (const line of rl) {
    lineNo++;
    if (!line || line.length > 600_000) continue;
    let o;
    try {
      o = JSON.parse(line);
    } catch {
      continue;
    }
    if (typeof o.cwd === 'string' && (!t.project || t.project.startsWith('-'))) {
      t.project = path.basename(o.cwd);
    }
    if (isClaudeHookInjectionEvent(o) && line.includes('You have pstack')) {
      if (t.compactions.length === 0) t.pstackInjectedAtStart = true;
      else t.pstackPresentAfterCompaction = true;
    }
    if ((o.type === 'system' && (o.subtype === 'compact_boundary' || /compact/i.test(o.subtype || ''))) || o.type === 'summary') {
      t.compactions.push(lineNo);
    }
    if (o.type === 'user' && !o.isSidechain) t.turns++;
    if (o.type === 'assistant') {
      t.steps++;
      if (o.message?.model) t.models.add(o.message.model);
      if (Array.isArray(o.message?.content)) {
        for (const c of o.message.content) {
          if (c?.type !== 'tool_use') continue;
          const name = c.name || '';
          const inp = c.input || {};
          if (name === 'Skill' && typeof inp.skill === 'string') {
            if (/poteto-mode/i.test(inp.skill)) applyReadHits(t, [{ kind: 'potetoMode' }], t.steps);
            const clean = inp.skill.replace(/^.*:/, '');
            if (DECIDE_SKILL_NAMES.has(clean)) applyReadHits(t, [{ kind: 'decide', name: clean }], t.steps);
            if (repoSkillSet?.has(clean)) applyReadHits(t, [{ kind: 'repoSkill', name: clean }], t.steps);
          } else if (name === 'Read' || name === 'read_file' || name === 'view_file') {
            applyReadHits(t, classifyReadTarget(inp.file_path || inp.Path || '', false, repoSkillSet), t.steps);
          } else if (name === 'Edit' || name === 'Write' || name === 'MultiEdit' || name === 'edit_file' || name === 'write_file') {
            recordEdit(t, inp.file_path || inp.Path || '');
          } else if (name === 'Agent' || name === 'Task' || name.endsWith('delegate_task')) {
            recordSubagentBrief(t, inp.subagent_type || inp.role || '', inp.prompt || inp.task || inp.description || '');
          } else if (name === 'Bash' || name === 'run_command') {
            const cmd = inp.command || inp.CommandLine || '';
            applyReadHits(t, classifyReadTarget(cmd, true, repoSkillSet), t.steps);
            recordVerify(t, classifyVerificationCommand(cmd, name));
          } else {
            recordVerify(t, classifyVerificationCommand('', name));
          }
        }
      }
    }
  }
  return finalizeTracker(t);
}

async function scanCodexPstackSession(filePath, safeFs, repoSkillSet) {
  const rl = safeFs.streamLines(filePath);
  if (!rl) return null;
  const t = makeSessionTracker('codex', path.basename(filePath, '.jsonl'), new Date(fs.statSync(filePath).mtimeMs).toISOString(), null);
  let lineNo = 0;

  for await (const line of rl) {
    lineNo++;
    if (!line || line.length > 600_000) continue;
    let o;
    try {
      o = JSON.parse(line);
    } catch {
      continue;
    }
    if (o.type === 'session_meta') {
      t.sessionId = o.payload?.id || o.payload?.session_id || t.sessionId;
      if (o.payload?.cwd) t.project = path.basename(o.payload.cwd);
      if (o.payload?.thread_source === 'subagent' || o.payload?.source?.subagent) {
        t.isSubagent = true;
      }
    } else if (o.type === 'turn_context') {
      t.turns++;
      const m = o.payload?.model;
      const eff = o.payload?.effort;
      if (m) t.models.add(eff ? `${m}@${eff}` : m);
      if (!t.project && o.payload?.cwd) t.project = path.basename(o.payload.cwd);
    } else if (o.type === 'event_msg' && /compact/i.test(o.payload?.type || '')) {
      t.compactions.push(lineNo);
    } else if (o.type === 'response_item') {
      const p = o.payload || {};
      if (p.type === 'message') {
        const text = typeof p.content === 'string' ? p.content : JSON.stringify(p.content || '');
        if ((p.role === 'developer' || p.role === 'system') && text.includes('You have pstack')) {
          if (t.compactions.length === 0) t.pstackInjectedAtStart = true;
          else t.pstackPresentAfterCompaction = true;
        }
        if (/CONTEXT_SUMMARY|<compacted/i.test(text)) t.compactions.push(lineNo);
      } else if (p.type === 'custom_tool_call' || p.type === 'function_call') {
        t.steps++;
        const name = p.name || '';
        const { parsed, text: argText } = unpackCallArgs(p.input ?? p.arguments ?? '');
        if (name === 'spawn_agent' || name.endsWith('delegate_task')) {
          const subType = parsed ? parsed.agent_type || parsed.subagent_type || parsed.role || '' : '';
          const brief = parsed ? parsed.task || parsed.prompt || parsed.message || argText : argText;
          recordSubagentBrief(t, subType, brief);
        } else if (name === 'apply_patch') {
          const fileMatches = argText.match(/\*\*\*\s+(?:Update|Add)\s+File:\s+([^\r\n]+)/g) || [];
          if (fileMatches.length === 0) recordEdit(t, '');
          for (const fm of fileMatches) recordEdit(t, fm);
        } else if (name === 'read_file' || name === 'Read') {
          applyReadHits(t, classifyReadTarget(argText, false, repoSkillSet), t.steps);
        } else {
          applyReadHits(t, classifyReadTarget(argText, true, repoSkillSet), t.steps);
          if (/apply_patch/.test(argText)) {
            const fm = argText.match(/\*\*\*\s+(?:Update|Add)\s+File:\s+([^\r\n`"]+)/g) || [''];
            for (const x of fm) recordEdit(t, x);
          }
          recordVerify(t, classifyVerificationCommand(argText, name));
        }
      }
    }
  }
  return finalizeTracker(t);
}

async function scanAgyPstackSession(filePath, safeFs, repoSkillSet) {
  const rl = safeFs.streamLines(filePath);
  if (!rl) return null;
  const t = makeSessionTracker(
    'antigravity-cli',
    path.basename(path.dirname(path.dirname(path.dirname(filePath)))),
    new Date(fs.statSync(filePath).mtimeMs).toISOString(),
    null
  );
  let sawAgentMessageHeader = false;

  for await (const line of rl) {
    if (!line || line.length > 600_000) continue;
    let o;
    try {
      o = JSON.parse(line);
    } catch {
      continue;
    }
    const stepIdx = typeof o.step_index === 'number' ? o.step_index : t.steps;
    if (o.type === 'SYSTEM_MESSAGE' && typeof o.content === 'string') {
      const isAgentMsg = o.content.includes('[Message] timestamp=') && o.content.includes('sender=');
      if (stepIdx <= 2 && isAgentMsg) {
        sawAgentMessageHeader = true;
      }
      if (!isAgentMsg && o.content.includes('You have pstack')) {
        if (t.compactions.length === 0) t.pstackInjectedAtStart = true;
        else t.pstackPresentAfterCompaction = true;
      }
    } else if (o.type === 'USER_INPUT') {
      t.turns++;
      if (typeof o.content === 'string' && o.content.includes('<CONTEXT_SUMMARY>')) {
        t.compactions.push(stepIdx);
      }
    } else if (o.type === 'PLANNER_RESPONSE') {
      t.steps++;
      if (o.model) t.models.add(o.model);
      if (Array.isArray(o.tool_calls)) {
        for (const tc of o.tool_calls) {
          const name = tc?.name || '';
          const args = tc?.args || {};
          if (name === 'read_file' || name === 'view_file') {
            applyReadHits(t, classifyReadTarget(args.Path || args.file_path || '', false, repoSkillSet), stepIdx);
          } else if (name === 'edit_file' || name === 'write_file') {
            recordEdit(t, args.Path || args.file_path || '');
          } else if (name === 'invoke_subagent') {
            recordSubagentBrief(t, args.TypeName || '', args.Prompt || '');
          } else if (name.endsWith('delegate_task')) {
            recordSubagentBrief(t, args.role || '', args.task || '');
          } else if (name === 'run_command') {
            const cmd = args.CommandLine || '';
            applyReadHits(t, classifyReadTarget(cmd, true, repoSkillSet), stepIdx);
            recordVerify(t, classifyVerificationCommand(cmd, name));
          } else {
            recordVerify(t, classifyVerificationCommand('', name));
          }
        }
      }
    }
  }
  t.isSubagent = t.turns === 0 && sawAgentMessageHeader;
  return finalizeTracker(t);
}

function collectRecentJsonl(rootDir, { cutoffMs }) {
  const out = [];
  if (!fs.existsSync(rootDir) || isProtectedDir(rootDir)) return out;
  function walk(dir, depth) {
    if (depth > 4 || isProtectedDir(dir)) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (e.name === 'subagents' || e.name === 'node_modules') continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full, depth + 1);
      else if (e.isFile() && e.name.endsWith('.jsonl') && !isProtectedPath(full)) {
        try {
          const st = fs.statSync(full);
          if (st.mtimeMs >= cutoffMs && st.size > 200) out.push({ full, mtimeMs: st.mtimeMs });
        } catch {}
      }
    }
  }
  walk(rootDir, 0);
  out.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return out;
}

function collectAgyBrainCandidates(geminiDir, cutoffMs) {
  const candidates = [];
  const seenIds = new Set();
  for (const variant of ['antigravity-cli', 'antigravity', 'antigravity-ide']) {
    const brainRoot = path.join(geminiDir, variant, 'brain');
    if (!fs.existsSync(brainRoot) || isProtectedDir(brainRoot)) continue;
    let ids;
    try {
      ids = fs.readdirSync(brainRoot);
    } catch {
      continue;
    }
    for (const id of ids) {
      if (seenIds.has(id)) continue;
      const logsDir = path.join(brainRoot, id, '.system_generated', 'logs');
      const logFile = fs.existsSync(path.join(logsDir, 'transcript_full.jsonl'))
        ? path.join(logsDir, 'transcript_full.jsonl')
        : path.join(logsDir, 'transcript.jsonl');
      if (fs.existsSync(logFile) && !isProtectedPath(logFile)) {
        try {
          const st = fs.statSync(logFile);
          if (st.mtimeMs >= cutoffMs && st.size > 200) {
            seenIds.add(id);
            candidates.push({ full: logFile, mtimeMs: st.mtimeMs });
          }
        } catch {}
      }
    }
  }
  candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return candidates;
}

function isSyntheticOnly(s) {
  return s.models.length === 1 && s.models[0] === '<synthetic>';
}

function isMainSubstantive(s) {
  if (!s || s.isSubagent || isSyntheticOnly(s)) return false;
  return s.steps > 0 || s.turns > 0;
}

function stripInternal({ isSubagent: _sub, ...publicFields }) {
  return publicFields;
}

function discoverRepoLocalSkills(repoDir) {
  const names = new Set();
  for (const relRoot of [path.join('.agents', 'skills'), path.join('.claude', 'skills')]) {
    const dir = path.join(repoDir, relRoot);
    if (!fs.existsSync(dir) || isProtectedDir(dir)) continue;
    try {
      for (const entry of fs.readdirSync(dir)) {
        if (entry.startsWith('.')) continue;
        if (fs.existsSync(path.join(dir, entry, 'SKILL.md'))) names.add(entry);
      }
    } catch {}
  }
  return [...names].sort();
}

export async function runPstackScan({
  home = os.homedir(),
  claudeDir = process.env.CLAUDE_CONFIG_DIR || path.join(home, '.claude'),
  codexHome = process.env.CODEX_HOME || path.join(home, '.codex'),
  geminiDir = process.env.GEMINI_CLI_HOME ? path.join(process.env.GEMINI_CLI_HOME, '.gemini') : path.join(home, '.gemini'),
  repo = process.cwd(),
  days = 7,
  limit = 4,
  traceReads = false,
} = {}) {
  const safeFs = createSafeFs(traceReads);
  const cutoffMs = Date.now() - days * 86_400_000;

  const claudePstackRoot = findInstalledPstackRoot(path.join(claudeDir, 'plugins'), 'claude', safeFs);
  const codexPstackRoot = findInstalledPstackRoot(path.join(codexHome, 'plugins'), 'codex', safeFs);
  const agyPstackRoot = findInstalledPstackRoot(path.join(geminiDir, 'config', 'plugins'), 'antigravity', safeFs);

  const installs = {
    claude: inspectPstackInstall(claudePstackRoot, 'claude', safeFs),
    codex: inspectPstackInstall(codexPstackRoot, 'codex', safeFs),
    antigravity: inspectPstackInstall(agyPstackRoot, 'antigravity', safeFs),
  };
  const installedVersions = [...new Set(Object.values(installs).filter((x) => x.installed && x.version).map((x) => x.version))];

  // Custom playbooks: explicit count + stop-point audit + upstream check-playbooks.mjs
  const customPlaybooks = [
    ...inspectPlaybookDir(path.join(home, '.agents', 'playbooks'), 'global', safeFs),
    ...(path.resolve(repo) !== path.resolve(home)
      ? inspectPlaybookDir(path.join(repo, '.agents', 'playbooks'), 'repo', safeFs)
      : []),
  ];

  const checkScriptRoot = [agyPstackRoot, claudePstackRoot, codexPstackRoot].find(
    (r) => r && fs.existsSync(path.join(r, 'skills', 'poteto-mode', 'scripts', 'check-playbooks.mjs'))
  );
  let anchorCheck = { ran: false, coveredPlaybooks: customPlaybooks.length, ok: null, output: null };
  if (checkScriptRoot) {
    const checkScript = path.join(checkScriptRoot, 'skills', 'poteto-mode', 'scripts', 'check-playbooks.mjs');
    try {
      const stdout = execFileSync(process.execPath, [checkScript], {
        cwd: fs.existsSync(repo) ? repo : home,
        env: { ...process.env, HOME: home, USERPROFILE: home },
        stdio: ['ignore', 'pipe', 'pipe'],
      }).toString().trim();
      anchorCheck = {
        ran: true,
        coveredPlaybooks: customPlaybooks.length,
        ok: customPlaybooks.length > 0 ? true : 'empty_untested',
        output: stdout || null,
      };
    } catch (err) {
      anchorCheck = {
        ran: true,
        coveredPlaybooks: customPlaybooks.length,
        ok: false,
        output: redactSecrets((err.stderr || err.stdout || err.message || '').toString().trim().slice(0, 300)),
      };
    }
  }

  // Project repo-local skills (including Decide skills or verify) & entry contracts in target repo
  const repoSkills = discoverRepoLocalSkills(repo);
  const repoSkillSet = new Set(repoSkills);
  const repoDecideSkills = repoSkills.filter((name) => DECIDE_SKILL_NAMES.has(name));
  const projectContracts = {
    hasAgentsMd: fs.existsSync(path.join(repo, 'AGENTS.md')),
    hasClaudeMd: fs.existsSync(path.join(repo, 'CLAUDE.md')),
    hasProductMd: fs.existsSync(path.join(repo, 'PRODUCT.md')),
    hasDesignMd: fs.existsSync(path.join(repo, 'DESIGN.md')),
    hasReviewMd: fs.existsSync(path.join(repo, 'REVIEW.md')),
    repoSkills,
    decideSkills: repoDecideSkills,
  };

  // Recent standalone CLI main sessions (skipping <synthetic> stubs & subagents)
  const maxProbePerHarness = Math.max(limit * 10, 40);
  const claudePicked = [];
  for (const f of collectRecentJsonl(path.join(claudeDir, 'projects'), { cutoffMs }).slice(0, maxProbePerHarness)) {
    const s = await scanClaudePstackSession(f.full, safeFs, repoSkillSet);
    if (isMainSubstantive(s)) claudePicked.push(stripInternal(s));
    if (claudePicked.length >= limit) break;
  }
  const codexPicked = [];
  for (const f of collectRecentJsonl(path.join(codexHome, 'sessions'), { cutoffMs }).slice(0, maxProbePerHarness)) {
    const s = await scanCodexPstackSession(f.full, safeFs, repoSkillSet);
    if (isMainSubstantive(s) && s.steps > 0) codexPicked.push(stripInternal(s));
    if (codexPicked.length >= limit) break;
  }
  const agyPicked = [];
  for (const f of collectAgyBrainCandidates(geminiDir, cutoffMs).slice(0, maxProbePerHarness)) {
    const s = await scanAgyPstackSession(f.full, safeFs, repoSkillSet);
    if (isMainSubstantive(s)) agyPicked.push(stripInternal(s));
    if (agyPicked.length >= limit) break;
  }
  const sessions = [...claudePicked, ...codexPicked, ...agyPicked];

  const payload = {
    schema: 1,
    windowDays: days,
    installs,
    versionParity: installedVersions.length <= 1,
    installedVersions,
    playbooks: {
      customCount: customPlaybooks.length,
      missingStopPoint: customPlaybooks.filter((p) => p.kind === 'extension' && !p.hasExplicitStopPoint).map((p) => `${p.scope}:${p.file}`),
      items: customPlaybooks,
      anchorCheck,
    },
    projectContracts,
    recentStandaloneSessions: sessions,
    ...(traceReads ? { tracedReads: safeFs.traced } : {}),
  };

  return redactDeep(payload);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const cli = parseCliArgs(process.argv.slice(2));
  const home = cli.get('--home', os.homedir());
  const claudeDir = cli.get('--claude-dir', process.env.CLAUDE_CONFIG_DIR || path.join(home, '.claude'));
  const codexHome = cli.get('--codex-home', process.env.CODEX_HOME || path.join(home, '.codex'));
  const geminiDir = cli.get(
    '--gemini-dir',
    process.env.GEMINI_CLI_HOME ? path.join(process.env.GEMINI_CLI_HOME, '.gemini') : path.join(home, '.gemini')
  );
  const repo = cli.get('--repo', process.cwd());
  const days = Number(cli.get('--days', '7')) || 7;
  const limit = Number(cli.get('--limit', '4')) || 4;
  const traceReads = cli.has('--trace-reads');

  const out = await runPstackScan({ home, claudeDir, codexHome, geminiDir, repo, days, limit, traceReads });
  console.log(JSON.stringify(out, null, 2));
}
