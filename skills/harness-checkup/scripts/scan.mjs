#!/usr/bin/env node
// Read-only harness configuration & recent standalone session fact scanner.
// Zero external dependencies. Never reads credentials, protected model sheets, or T3 userdata.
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
    } catch {
      // broken symlink or missing target handled by caller
    }
    return abs;
  }
  return {
    traced,
    readText(p, maxBytes = 512_000) {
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

function lstatSafe(p) {
  try {
    return fs.lstatSync(p);
  } catch {
    return null;
  }
}

function parseFrontmatterHead(raw) {
  if (!raw) return {};
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!m) return {};
  const out = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!kv) continue;
    let val = kv[2].trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    out[kv[1]] = val;
  }
  return out;
}

function whichOnPath(cmd) {
  if (!cmd || typeof cmd !== 'string') return false;
  const clean = cmd.trim().split(/\s+/)[0];
  if (!clean) return false;
  if (path.isAbsolute(clean)) return fs.existsSync(clean);
  const dirs = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
  const exts = process.platform === 'win32' ? ['', '.exe', '.cmd', '.bat'] : [''];
  for (const d of dirs) {
    for (const ext of exts) {
      if (fs.existsSync(path.join(d, clean + ext))) return true;
    }
  }
  return false;
}

function scanSkillDir(dir, safeFs) {
  const result = { exists: fs.existsSync(dir), total: 0, auto: 0, helper: 0, manual: 0, brokenLinks: [], catalogBytesEst: 0, skills: new Map() };
  if (!result.exists) return result;
  for (const entry of fs.readdirSync(dir).sort()) {
    if (entry.startsWith('.')) continue;
    const full = path.join(dir, entry);
    const st = lstatSafe(full);
    if (!st) continue;
    if (st.isSymbolicLink() && !fs.existsSync(full)) {
      result.brokenLinks.push(entry);
      continue;
    }
    const skillMd = path.join(full, 'SKILL.md');
    if (!fs.existsSync(skillMd)) continue;
    const raw = safeFs.readText(skillMd, 64_000);
    if (raw == null) continue;
    const fm = parseFrontmatterHead(raw);
    const openaiYaml = safeFs.readText(path.join(full, 'agents', 'openai.yaml'), 4096) || '';
    const isManual = fm['disable-model-invocation'] === 'true' || /allow_implicit_invocation:\s*false/.test(openaiYaml);
    const isHelper = !isManual && fm['user-invocable'] === 'false';
    const mode = isManual ? 'manual' : isHelper ? 'helper' : 'auto';
    result.total++;
    result[mode]++;
    const desc = fm.description || '';
    if (mode !== 'manual') {
      result.catalogBytesEst += Buffer.byteLength(`- ${entry} (${skillMd}): ${desc}\n`, 'utf8');
    }
    let realSkillMd = skillMd;
    try {
      realSkillMd = fs.realpathSync(skillMd);
    } catch {}
    result.skills.set(entry, { mode, nameField: fm.name || entry, descBytes: Buffer.byteLength(desc, 'utf8'), realSkillMd });
  }
  return result;
}

function extractHookCommands(obj, found = []) {
  if (!obj || typeof obj !== 'object') return found;
  if (Array.isArray(obj)) {
    for (const item of obj) extractHookCommands(item, found);
    return found;
  }
  if (typeof obj.command === 'string') found.push(obj.command);
  for (const [k, v] of Object.entries(obj)) {
    if (k === 'env' || k === 'headers') continue;
    if (typeof v === 'object') extractHookCommands(v, found);
  }
  return found;
}

function extractHookEvents(parsed, isDedicatedHooksFile) {
  if (parsed?.hooks && typeof parsed.hooks === 'object' && !Array.isArray(parsed.hooks)) {
    return Object.keys(parsed.hooks);
  }
  if (!isDedicatedHooksFile || !parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return [];
  }
  const events = new Set();
  for (const [k, v] of Object.entries(parsed)) {
    if (k === 'version' || k === 'description') continue;
    if (Array.isArray(v)) {
      events.add(k);
    } else if (v && typeof v === 'object') {
      for (const innerKey of Object.keys(v)) {
        if (innerKey !== 'version' && innerKey !== 'description') events.add(innerKey);
      }
    }
  }
  return [...events];
}

function inspectHookFile(filePath, homeDir, safeFs) {
  const st = lstatSafe(filePath);
  if (!st) return { exists: false };
  if (st.isSymbolicLink() && !fs.existsSync(filePath)) {
    return { exists: false, brokenSymlink: true, target: redactSecrets(fs.readlinkSync(filePath)) };
  }
  const raw = safeFs.readText(filePath, 64_000);
  if (!raw) return { exists: true, parseError: 'unreadable or protected' };
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    return { exists: true, parseError: err.message };
  }
  const isDedicatedHooksFile = /hooks\.json$/i.test(filePath);
  if (!isDedicatedHooksFile && (!parsed.hooks || typeof parsed.hooks !== 'object')) {
    return { exists: true, isSymlink: st.isSymbolicLink(), commandCount: 0, events: [], missingTargets: [] };
  }
  const sourceObj = parsed.hooks ? parsed.hooks : parsed;
  const commands = extractHookCommands(sourceObj);
  const events = extractHookEvents(parsed, isDedicatedHooksFile);
  const pluginRootGuess = path.basename(path.dirname(filePath)) === 'hooks' ? path.dirname(path.dirname(filePath)) : null;
  const missingTargets = [];

  for (const cmd of commands) {
    const expanded = cmd.replace(/\$\{HOME\}|\$HOME/g, homeDir);
    const tokens = expanded.split(/\s+/).map((t) => t.replace(/^["']|["']$/g, '')).filter(Boolean);
    for (const tok of tokens) {
      if (tok.startsWith('-') || /^https?:\/\//i.test(tok)) continue;
      if (/\$\{?CLAUDE_PLUGIN_ROOT\}?/.test(tok)) {
        if (!pluginRootGuess) continue;
        const resolvedPluginPath = tok.replace(/\$\{CLAUDE_PLUGIN_ROOT\}|\$CLAUDE_PLUGIN_ROOT/g, pluginRootGuess);
        if (!fs.existsSync(resolvedPluginPath)) missingTargets.push(redactSecrets(tok));
        continue;
      }
      if (/\$\{?[A-Za-z_][A-Za-z0-9_]*\}?/.test(tok)) continue;
      if (/\.(?:sh|mjs|js|py|ps1)$/.test(tok) || tok.includes('/hooks/')) {
        const candidate = tok.startsWith('~/')
          ? path.join(homeDir, tok.slice(2))
          : path.isAbsolute(tok)
            ? tok
            : path.resolve(path.dirname(filePath), tok);
        if (!fs.existsSync(candidate)) missingTargets.push(redactSecrets(tok));
      }
    }
  }
  return {
    exists: true,
    isSymlink: st.isSymbolicLink(),
    commandCount: commands.length,
    events,
    missingTargets,
  };
}

function inspectMcpJson(filePath, safeFs) {
  const raw = safeFs.readText(filePath, 4_000_000);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    const serversObj = parsed.mcpServers && typeof parsed.mcpServers === 'object' ? parsed.mcpServers : null;
    if (!serversObj) return null;
    const servers = Object.entries(serversObj).map(([name, cfg]) => {
      const cmd = typeof cfg?.command === 'string' ? cfg.command : null;
      const kind = cmd ? 'stdio' : cfg?.url || cfg?.httpUrl || cfg?.serverUrl ? 'http' : 'other';
      return { name, kind, commandFound: cmd ? whichOnPath(cmd) : null };
    });
    return { count: servers.length, servers };
  } catch (err) {
    return { parseError: err.message };
  }
}

function inspectCodexTomlMcp(filePath, safeFs) {
  const raw = safeFs.readText(filePath, 256_000);
  if (!raw) return null;
  const servers = [];
  let cur = null;
  for (const line of raw.split(/\r?\n/)) {
    const sec = line.match(/^\s*\[mcp_servers\.([A-Za-z0-9_.-]+)\]\s*$/);
    if (sec) {
      if (!sec[1].includes('.')) {
        cur = { name: sec[1], kind: 'unknown', commandFound: null };
        servers.push(cur);
      } else {
        cur = null;
      }
      continue;
    }
    if (/^\s*\[/.test(line)) {
      cur = null;
      continue;
    }
    if (!cur) continue;
    const cmdM = line.match(/^\s*command\s*=\s*["']([^"']+)["']/);
    if (cmdM) {
      cur.kind = 'stdio';
      cur.commandFound = whichOnPath(cmdM[1]);
    } else if (/^\s*url\s*=/.test(line)) {
      cur.kind = 'http';
    }
  }
  return { count: servers.length, servers };
}

export function extractSkillNameFromPath(str) {
  if (!str || typeof str !== 'string') return [];
  const norm = str.replace(/\\+/g, '/');
  const out = [];
  const re = /(?:^|[/"'`\s])([A-Za-z0-9_.-]+)\/SKILL\.md\b/g;
  let m;
  while ((m = re.exec(norm)) !== null) {
    if (m[1] && m[1] !== 'skills') out.push(m[1]);
  }
  return out;
}

function extractShellReadSkills(cmdStr) {
  if (!cmdStr || typeof cmdStr !== 'string') return [];
  const norm = cmdStr.replace(/\\+/g, '/');
  if (!/\b(?:cat|sed|head|tail|nl|bat|less|read_file|readFileSync|Get-Content)\b/i.test(norm)) return [];
  return extractSkillNameFromPath(norm);
}

function unpackToolArgText(raw) {
  if (!raw) return '';
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed);
        return Object.values(parsed).filter((v) => typeof v === 'string').join('\n');
      } catch {}
    }
    return raw;
  }
  if (typeof raw === 'object') {
    return Object.values(raw).filter((v) => typeof v === 'string').join('\n');
  }
  return String(raw);
}

async function summarizeClaudeSession(filePath, subagentCount, safeFs) {
  const rl = safeFs.streamLines(filePath);
  if (!rl) return null;
  const models = new Set();
  const skillsRead = new Set();
  const compactions = [];
  const evictions = [];
  let turns = 0;
  let steps = 0;
  let toolErrors = 0;
  let nativeDispatches = 0;
  let delegatedDispatches = 0;
  let cwd = null;
  let lineNo = 0;

  for await (const line of rl) {
    lineNo++;
    if (!line || line.length > 600_000) continue;
    if (
      !line.includes('"assistant"') &&
      !line.includes('"user"') &&
      !line.includes('"system"') &&
      !line.includes('"summary"') &&
      !line.includes('excluded')
    ) {
      continue;
    }
    let o;
    try {
      o = JSON.parse(line);
    } catch {
      continue;
    }
    if (!cwd && typeof o.cwd === 'string') cwd = o.cwd;
    if (o.type === 'system' && (o.subtype === 'compact_boundary' || /compact/i.test(o.subtype || ''))) {
      compactions.push(lineNo);
    } else if (o.type === 'summary') {
      compactions.push(lineNo);
    }
    if (o.type === 'user' && !o.isSidechain) turns++;
    if (o.type === 'assistant') {
      steps++;
      if (o.message?.model) models.add(o.message.model);
      const content = o.message?.content;
      if (Array.isArray(content)) {
        for (const c of content) {
          if (c?.type !== 'tool_use') continue;
          const tName = c.name || '';
          const inp = c.input || {};
          if (tName === 'Agent' || tName === 'Task') {
            nativeDispatches++;
          } else if (tName.endsWith('delegate_task')) {
            delegatedDispatches++;
          }
          if (tName === 'Skill' && typeof inp.skill === 'string') {
            skillsRead.add(inp.skill.replace(/^.*:/, ''));
          } else if (tName === 'Read' || tName === 'read_file' || tName === 'view_file') {
            for (const s of extractSkillNameFromPath(inp.file_path || inp.Path || '')) skillsRead.add(s);
          } else if (tName === 'Bash' || tName === 'run_command') {
            for (const s of extractShellReadSkills(inp.command || inp.CommandLine || '')) skillsRead.add(s);
          }
        }
      }
    }
    if (o.type === 'user' && Array.isArray(o.message?.content)) {
      for (const c of o.message.content) {
        if (c?.type === 'tool_result' && c.is_error) toolErrors++;
      }
    }
    if (o.type !== 'assistant' && line.includes('excluded') && /skills?.*excluded|excluded.*skills?/i.test(line)) {
      evictions.push(`line:${lineNo}`);
    }
  }
  return {
    harness: 'claude',
    sessionId: path.basename(filePath, '.jsonl'),
    updatedAt: new Date(fs.statSync(filePath).mtimeMs).toISOString(),
    project: cwd ? path.basename(cwd) : path.basename(path.dirname(filePath)),
    models: [...models],
    turns,
    steps,
    compactions,
    evictions: evictions.slice(0, 5),
    skillsRead: [...skillsRead],
    toolErrors,
    subagentCount: Math.max(subagentCount, nativeDispatches) + delegatedDispatches,
  };
}

async function summarizeCodexSession(filePath, safeFs) {
  const rl = safeFs.streamLines(filePath);
  if (!rl) return null;
  const models = new Set();
  const skillsRead = new Set();
  const compactions = [];
  let turns = 0;
  let steps = 0;
  let toolErrors = 0;
  let subagentCount = 0;
  let isSubagent = false;
  let sessionId = path.basename(filePath, '.jsonl');
  let cwd = null;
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
      sessionId = o.payload?.id || o.payload?.session_id || sessionId;
      cwd = o.payload?.cwd || cwd;
      if (o.payload?.thread_source === 'subagent' || o.payload?.source?.subagent) {
        isSubagent = true;
      }
    } else if (o.type === 'turn_context') {
      turns++;
      const m = o.payload?.model;
      const eff = o.payload?.effort;
      if (m) models.add(eff ? `${m}@${eff}` : m);
      if (!cwd && o.payload?.cwd) cwd = o.payload.cwd;
    } else if (o.type === 'event_msg' && /compact/i.test(o.payload?.type || '')) {
      compactions.push(lineNo);
    } else if (o.type === 'response_item') {
      const p = o.payload || {};
      if (p.type === 'custom_tool_call' || p.type === 'function_call') {
        steps++;
        const tName = p.name || '';
        const argText = unpackToolArgText(p.input ?? p.arguments ?? '');
        if (tName === 'spawn_agent' || tName.endsWith('delegate_task')) subagentCount++;
        if (tName === 'read_file' || tName === 'Read') {
          for (const s of extractSkillNameFromPath(argText)) skillsRead.add(s);
        } else {
          for (const s of extractShellReadSkills(argText)) skillsRead.add(s);
        }
      } else if ((p.type === 'custom_tool_call_output' || p.type === 'function_call_output') && p.status === 'failed') {
        toolErrors++;
      } else if (p.type === 'message' && typeof p.content === 'string' && /CONTEXT_SUMMARY|<compacted/i.test(p.content)) {
        compactions.push(lineNo);
      }
    }
  }
  return {
    harness: 'codex',
    sessionId,
    isSubagent,
    updatedAt: new Date(fs.statSync(filePath).mtimeMs).toISOString(),
    project: cwd ? path.basename(cwd) : null,
    models: [...models],
    turns,
    steps,
    compactions,
    evictions: [],
    skillsRead: [...skillsRead],
    toolErrors,
    subagentCount,
  };
}

async function summarizeAgySession(filePath, safeFs) {
  const rl = safeFs.streamLines(filePath);
  if (!rl) return null;
  const models = new Set();
  const skillsRead = new Set();
  const compactions = [];
  const evictions = [];
  let turns = 0;
  let steps = 0;
  let toolErrors = 0;
  let subagentCount = 0;
  let sawAgentMessageHeader = false;

  for await (const line of rl) {
    if (!line || line.length > 600_000) continue;
    let o;
    try {
      o = JSON.parse(line);
    } catch {
      continue;
    }
    const stepIdx = typeof o.step_index === 'number' ? o.step_index : steps;
    if (o.type === 'USER_INPUT') {
      turns++;
      if (typeof o.content === 'string' && o.content.includes('<CONTEXT_SUMMARY>')) {
        compactions.push(stepIdx);
      }
    } else if (o.type === 'SYSTEM_MESSAGE' && typeof o.content === 'string') {
      if (stepIdx <= 2 && o.content.includes('[Message] timestamp=') && o.content.includes('sender=')) {
        sawAgentMessageHeader = true;
      }
      if (/excluded.*skill|skill.*excluded/i.test(o.content)) {
        evictions.push(`step:${stepIdx}`);
      }
    } else if (o.type === 'PLANNER_RESPONSE') {
      steps++;
      if (o.model) models.add(o.model);
      if (Array.isArray(o.tool_calls)) {
        for (const tc of o.tool_calls) {
          const name = tc?.name || '';
          const args = tc?.args || {};
          if (name === 'invoke_subagent' || name.endsWith('delegate_task')) subagentCount++;
          if (name === 'read_file' || name === 'view_file') {
            for (const s of extractSkillNameFromPath(args.Path || args.file_path || '')) skillsRead.add(s);
          } else if (name === 'run_command') {
            for (const s of extractShellReadSkills(args.CommandLine || '')) skillsRead.add(s);
          }
        }
      }
    } else if (typeof o.exit_code === 'number' && o.exit_code !== 0) {
      toolErrors++;
    }
  }
  return {
    harness: 'antigravity-cli',
    sessionId: path.basename(path.dirname(path.dirname(path.dirname(filePath)))),
    isSubagent: turns === 0 && sawAgentMessageHeader,
    updatedAt: new Date(fs.statSync(filePath).mtimeMs).toISOString(),
    project: null,
    models: [...models],
    turns,
    steps,
    compactions,
    evictions: evictions.slice(0, 5),
    skillsRead: [...skillsRead],
    toolErrors,
    subagentCount,
  };
}

function collectRecentFiles(rootDir, { cutoffMs }) {
  const candidates = [];
  if (!fs.existsSync(rootDir) || isProtectedDir(rootDir)) return candidates;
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
      if (e.isDirectory()) {
        walk(full, depth + 1);
      } else if (e.isFile() && e.name.endsWith('.jsonl') && !isProtectedPath(full)) {
        try {
          const st = fs.statSync(full);
          if (st.mtimeMs >= cutoffMs && st.size > 200) {
            const subDir = path.join(path.dirname(full), path.basename(full, '.jsonl'), 'subagents');
            let subCount = 0;
            if (fs.existsSync(subDir)) {
              try {
                subCount = fs.readdirSync(subDir).filter((x) => x.endsWith('.jsonl')).length;
              } catch {}
            }
            candidates.push({ full, mtimeMs: st.mtimeMs, size: st.size, subCount });
          }
        } catch {}
      }
    }
  }
  walk(rootDir, 0);
  candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return candidates;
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

function hasDuplicateClaudeRuleImports(claudeMdRaw, claudeDir, homeDir) {
  if (!claudeMdRaw) return false;
  const resolvedTargets = [];
  const importRe = /(?:^|\s)@([^\s#;]+)/gm;
  let m;
  while ((m = importRe.exec(claudeMdRaw)) !== null) {
    const rawTarget = m[1].trim().replace(/^["']|["']$/g, '');
    if (!rawTarget || !/\.md$/i.test(rawTarget)) continue;
    const candidate = rawTarget.startsWith('~/')
      ? path.join(homeDir, rawTarget.slice(2))
      : path.isAbsolute(rawTarget)
        ? rawTarget
        : path.resolve(claudeDir, rawTarget);
    if (!fs.existsSync(candidate)) continue;
    try {
      resolvedTargets.push({ rawTarget, real: fs.realpathSync(candidate) });
    } catch {}
  }
  const uniqueReals = new Set(resolvedTargets.map((x) => x.real));
  if (uniqueReals.size < resolvedTargets.length) return true;

  const claudeAgentsPath = path.join(claudeDir, 'AGENTS.md');
  if (fs.existsSync(claudeAgentsPath)) {
    try {
      const agentsReal = fs.realpathSync(claudeAgentsPath);
      const nonSelfImports = resolvedTargets.filter(
        (x) => path.resolve(claudeDir, x.rawTarget) !== path.resolve(claudeAgentsPath)
      );
      if (nonSelfImports.some((x) => x.real === agentsReal)) return true;
    } catch {}
  }
  return false;
}

function findDuplicatePluginRules(pluginsDir, hostGlobalMdRaw, harnessName, safeFs) {
  const duplicates = [];
  if (!hostGlobalMdRaw || !fs.existsSync(pluginsDir) || isProtectedDir(pluginsDir)) return duplicates;
  const globalHeadings = new Set(
    (hostGlobalMdRaw.match(/^#\s+[^\r\n]+/gm) || []).map((h) => h.trim())
  );
  if (globalHeadings.size === 0) return duplicates;

  let plugins;
  try {
    plugins = fs.readdirSync(pluginsDir, { withFileTypes: true });
  } catch {
    return duplicates;
  }
  for (const p of plugins) {
    if (!p.isDirectory() || p.name.startsWith('.')) continue;
    const rulesDir = path.join(pluginsDir, p.name, 'rules');
    if (!fs.existsSync(rulesDir) || isProtectedDir(rulesDir)) continue;
    let files;
    try {
      files = fs.readdirSync(rulesDir).filter((f) => f.endsWith('.md'));
    } catch {
      continue;
    }
    for (const f of files) {
      const raw = safeFs.readText(path.join(rulesDir, f), 32_000) || '';
      for (const heading of (raw.match(/^#\s+[^\r\n]+/gm) || []).map((h) => h.trim())) {
        if (heading.length >= 6 && globalHeadings.has(heading)) {
          duplicates.push({ harness: harnessName, plugin: p.name, heading });
        }
      }
    }
  }
  return duplicates;
}

export async function runHarnessScan({
  home = os.homedir(),
  claudeDir = process.env.CLAUDE_CONFIG_DIR || path.join(home, '.claude'),
  codexHome = process.env.CODEX_HOME || path.join(home, '.codex'),
  geminiDir = process.env.GEMINI_CLI_HOME ? path.join(process.env.GEMINI_CLI_HOME, '.gemini') : path.join(home, '.gemini'),
  cursorDir = path.join(home, '.cursor'),
  agentsDir = path.join(home, '.agents'),
  days = 7,
  limit = 4,
  traceReads = false,
} = {}) {
  const safeFs = createSafeFs(traceReads);
  const cutoffMs = Date.now() - days * 86_400_000;

  // 1. Rules & extra .md discovery (generic across shared/host/plugin rule files)
  const agentsRootMds = fs.existsSync(agentsDir)
    ? fs.readdirSync(agentsDir).filter((f) => f.endsWith('.md')).sort()
    : [];
  const primarySharedRule =
    safeFs.readText(path.join(agentsDir, 'AGENTS.md')) ||
    safeFs.readText(path.join(agentsDir, 'AGENTS.shared.md')) ||
    '';
  const claudeMdRaw = (safeFs.readText(path.join(claudeDir, 'CLAUDE.md')) || '').replace(/<!--[\s\S]*?-->/g, '');
  const claudeDuplicateRuleInjection = hasDuplicateClaudeRuleImports(claudeMdRaw, claudeDir, home);
  const geminiMdRaw = safeFs.readText(path.join(geminiDir, 'GEMINI.md')) || '';
  const duplicatePluginRules = [
    ...findDuplicatePluginRules(path.join(geminiDir, 'config', 'plugins'), geminiMdRaw, 'antigravity', safeFs),
    ...findDuplicatePluginRules(path.join(claudeDir, 'plugins'), claudeMdRaw, 'claude', safeFs),
  ];

  // 2. Skill directories & cross-harness parity/shadowing
  const skillRoots = {
    shared: scanSkillDir(path.join(agentsDir, 'skills'), safeFs),
    claude: scanSkillDir(path.join(claudeDir, 'skills'), safeFs),
    codex: scanSkillDir(path.join(codexHome, 'skills'), safeFs),
    antigravity: scanSkillDir(path.join(geminiDir, 'config', 'skills'), safeFs),
    cursor: scanSkillDir(path.join(cursorDir, 'skills'), safeFs),
    legacyGemini: scanSkillDir(path.join(geminiDir, 'skills'), safeFs),
  };

  const activeSkillRoots = ['claude', 'codex', 'antigravity', 'cursor'].filter((k) => skillRoots[k].total > 0);
  const allSkillNames = new Set();
  for (const k of activeSkillRoots) {
    for (const name of skillRoots[k].skills.keys()) allSkillNames.add(name);
  }
  const skillAsymmetry = [];
  const skillShadows = [];
  const nameMismatches = [];
  for (const [rootName, info] of Object.entries(skillRoots)) {
    for (const [dirName, meta] of info.skills.entries()) {
      if (meta.nameField !== dirName) {
        nameMismatches.push({ root: rootName, dir: dirName, frontmatterName: meta.nameField });
      }
    }
  }
  if (activeSkillRoots.length >= 2) {
    for (const name of [...allSkillNames].sort()) {
      const presentIn = activeSkillRoots.filter((k) => skillRoots[k].skills.has(name));
      if (presentIn.length < activeSkillRoots.length) {
        skillAsymmetry.push({ skill: name, presentIn, missingIn: activeSkillRoots.filter((k) => !presentIn.includes(k)) });
      } else {
        const reals = new Set(presentIn.map((k) => skillRoots[k].skills.get(name).realSkillMd));
        if (reals.size > 1) {
          skillShadows.push({ skill: name, roots: presentIn });
        }
      }
    }
  }

  // 3. Hooks & MCP (metadata only, zero secret reads)
  const hooks = {
    claude: inspectHookFile(path.join(claudeDir, 'settings.json'), home, safeFs),
    codex: inspectHookFile(path.join(codexHome, 'hooks.json'), home, safeFs),
    geminiSettings: inspectHookFile(path.join(geminiDir, 'settings.json'), home, safeFs),
    antigravity: inspectHookFile(path.join(geminiDir, 'config', 'hooks.json'), home, safeFs),
    cursor: inspectHookFile(path.join(cursorDir, 'hooks.json'), home, safeFs),
  };

  const mcp = {
    claude: inspectMcpJson(path.join(home, '.claude.json'), safeFs) || inspectMcpJson(path.join(claudeDir, 'mcp.json'), safeFs),
    codex: inspectCodexTomlMcp(path.join(codexHome, 'config.toml'), safeFs),
    antigravity: inspectMcpJson(path.join(geminiDir, 'config', 'mcp_config.json'), safeFs),
    cursor: inspectMcpJson(path.join(cursorDir, 'mcp.json'), safeFs),
  };

  // 4. Recent standalone CLI main sessions (skipping <synthetic> stubs & child subagent logs)
  const maxProbePerHarness = Math.max(limit * 10, 40);
  const claudePicked = [];
  for (const f of collectRecentFiles(path.join(claudeDir, 'projects'), { cutoffMs }).slice(0, maxProbePerHarness)) {
    const s = await summarizeClaudeSession(f.full, f.subCount, safeFs);
    if (isMainSubstantive(s)) claudePicked.push(stripInternal(s));
    if (claudePicked.length >= limit) break;
  }
  const codexPicked = [];
  for (const f of collectRecentFiles(path.join(codexHome, 'sessions'), { cutoffMs }).slice(0, maxProbePerHarness)) {
    const s = await summarizeCodexSession(f.full, safeFs);
    if (isMainSubstantive(s) && s.steps > 0) codexPicked.push(stripInternal(s));
    if (codexPicked.length >= limit) break;
  }
  const agyPicked = [];
  for (const f of collectAgyBrainCandidates(geminiDir, cutoffMs).slice(0, maxProbePerHarness)) {
    const s = await summarizeAgySession(f.full, safeFs);
    if (isMainSubstantive(s)) agyPicked.push(stripInternal(s));
    if (agyPicked.length >= limit) break;
  }
  const sessions = [...claudePicked, ...codexPicked, ...agyPicked];

  const summarizeRoot = ({ skills: _map, ...rest }) => rest;
  const payload = {
    schema: 1,
    windowDays: days,
    sessionSources: {
      obeliskAvailable: whichOnPath('obelisk'),
      t3DirectoryPresent: fs.existsSync(path.join(home, '.t3')),
      note: 'Inside T3 Code, always inspect T3 threads via t3_thread_list + t3_thread_read(view:"activity") and compare live <skills>/<mcp_servers> directly.',
    },
    rules: {
      agentsRootMarkdownFiles: agentsRootMds,
      sharedBytes: Buffer.byteLength(primarySharedRule, 'utf8'),
      claudeBytes: Buffer.byteLength(claudeMdRaw, 'utf8'),
      codexBytes: Buffer.byteLength(safeFs.readText(path.join(codexHome, 'AGENTS.md')) || '', 'utf8'),
      geminiBytes: Buffer.byteLength(geminiMdRaw, 'utf8'),
      claudeDuplicateRuleInjection,
      duplicatePluginRules,
    },
    skills: {
      roots: Object.fromEntries(Object.entries(skillRoots).map(([k, v]) => [k, summarizeRoot(v)])),
      nameMismatches,
      skillAsymmetry,
      skillShadows,
    },
    hooks,
    mcp,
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
  const cursorDir = cli.get('--cursor-dir', path.join(home, '.cursor'));
  const agentsDir = cli.get('--agents-dir', path.join(home, '.agents'));
  const days = Number(cli.get('--days', '7')) || 7;
  const limit = Number(cli.get('--limit', '4')) || 4;
  const traceReads = cli.has('--trace-reads');

  const out = await runHarnessScan({ home, claudeDir, codexHome, geminiDir, cursorDir, agentsDir, days, limit, traceReads });
  console.log(JSON.stringify(out, null, 2));
}
