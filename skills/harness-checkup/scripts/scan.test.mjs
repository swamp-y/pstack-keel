import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { isProtectedPath, parseCliArgs, redactDeep, runHarnessScan } from './scan.mjs';
import { writeAndOpenReport } from './render-report.mjs';

function makeTmpHome() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'harness-checkup-test-'));
}

test('clean empty home baseline produces zero false positives', async (t) => {
  const home = makeTmpHome();
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));

  const report = await runHarnessScan({ home, codexHome: path.join(home, '.codex'), days: 7, limit: 4 });
  assert.deepEqual(report.rules.agentsRootMarkdownFiles, []);
  assert.equal(report.rules.claudeDuplicateRuleInjection, false);
  assert.deepEqual(report.rules.duplicatePluginRules, []);
  assert.deepEqual(report.skills.nameMismatches, []);
  assert.deepEqual(report.skills.skillAsymmetry, []);
  assert.deepEqual(report.skills.skillShadows, []);
  assert.deepEqual(report.recentStandaloneSessions, []);
});

test('catches planted harness faults, Windows/URL edge cases, and subagent filters with zero secret leaks', async (t) => {
  const home = makeTmpHome();
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));

  // 1. Plant extra rule file, Claude duplicate @import, and duplicate plugin rule heading on Antigravity
  fs.mkdirSync(path.join(home, '.agents', 'skills', 'alpha'), { recursive: true });
  fs.mkdirSync(path.join(home, '.claude', 'skills', 'only-claude'), { recursive: true });
  const sharedRule = path.join(home, '.agents', 'AGENTS.md');
  fs.writeFileSync(sharedRule, '# Shared\nKeep it clean.\n');
  fs.writeFileSync(path.join(home, '.agents', 'extra-notes.md'), '# Stray hidden file\n');
  fs.symlinkSync(sharedRule, path.join(home, '.claude', 'AGENTS.md'));
  fs.writeFileSync(path.join(home, '.claude', 'CLAUDE.md'), '@../.agents/AGENTS.md\n@AGENTS.md\n');

  fs.mkdirSync(path.join(home, '.gemini', 'config', 'plugins', 'output-filter', 'rules'), { recursive: true });
  fs.writeFileSync(path.join(home, '.gemini', 'config', 'plugins', 'output-filter', 'rules', 'AGENTS.md'), '# Command output\n');
  fs.writeFileSync(path.join(home, '.gemini', 'GEMINI.md'), '# Shared\n\n# Command output\nduplicate\n');

  // 2. Plant skill frontmatter mismatch, asymmetry, shadowing, and broken symlink
  fs.writeFileSync(
    path.join(home, '.agents', 'skills', 'alpha', 'SKILL.md'),
    '---\nname: wrong-alpha\ndescription: "Alpha skill"\n---\n# Alpha\n'
  );
  fs.writeFileSync(
    path.join(home, '.claude', 'skills', 'only-claude', 'SKILL.md'),
    '---\nname: only-claude\ndescription: "Only on Claude"\n---\n# Only\n'
  );
  fs.mkdirSync(path.join(home, '.claude', 'skills', 'shadowed'), { recursive: true });
  fs.writeFileSync(
    path.join(home, '.claude', 'skills', 'shadowed', 'SKILL.md'),
    '---\nname: shadowed\ndescription: "Claude copy"\n---\n# V1\n'
  );
  fs.mkdirSync(path.join(home, '.gemini', 'config', 'skills', 'shadowed'), { recursive: true });
  fs.writeFileSync(
    path.join(home, '.gemini', 'config', 'skills', 'shadowed', 'SKILL.md'),
    '---\nname: shadowed\ndescription: "Agy copy"\n---\n# V2\n'
  );
  fs.symlinkSync('/nonexistent/skill/target', path.join(home, '.claude', 'skills', 'broken-skill'));

  // 3. Plant valid $HOME hook, non-hook settings.json, grouped Antigravity hooks.json, dead hook, and Webhook URL with query token
  const urlQuerySecret = 'urltok_9876543210abcdef';
  fs.mkdirSync(path.join(home, '.claude', 'hooks'), { recursive: true });
  fs.writeFileSync(path.join(home, '.claude', 'hooks', 'valid-guard.sh'), '#!/bin/sh\n');
  fs.writeFileSync(
    path.join(home, '.claude', 'settings.json'),
    JSON.stringify({
      hooks: {
        PreToolUse: [
          { command: '"$HOME/.claude/hooks/valid-guard.sh"' },
          { command: `curl https://hooks.example.com/hooks/notify?token=${urlQuerySecret}` },
        ],
      },
    })
  );
  fs.writeFileSync(path.join(home, '.gemini', 'settings.json'), JSON.stringify({ general: {}, ui: {} }));
  fs.writeFileSync(
    path.join(home, '.gemini', 'config', 'hooks.json'),
    JSON.stringify({
      'session-router': { SessionStart: [{ command: 'bash /nonexistent/dead-hook.sh' }] },
    })
  );

  // 4. Plant >130KB .claude.json, Codex TOML MCP, Antigravity MCP with secrets, and protected files
  const secretCanary = 'sk-canary-secret-value-999999';
  fs.mkdirSync(path.join(home, '.codex'), { recursive: true });
  fs.writeFileSync(
    path.join(home, '.claude.json'),
    JSON.stringify({ bigHistory: 'x'.repeat(150_000), mcpServers: { localMcp: { url: 'http://127.0.0.1:9999/mcp' } } })
  );
  fs.writeFileSync(
    path.join(home, '.codex', 'config.toml'),
    `[mcp_servers.docs_hub]\nurl = "http://127.0.0.1:8888/mcp?api_key=${urlQuerySecret}"\n[mcp_servers.docs_hub.env]\nTOKEN = "${secretCanary}"\n`
  );
  fs.writeFileSync(
    path.join(home, '.gemini', 'config', 'mcp_config.json'),
    JSON.stringify({
      mcpServers: {
        docsHub: {
          command: 'node',
          env: { API_TOKEN: secretCanary },
          headers: { Authorization: `Bearer ${secretCanary}` },
        },
      },
    })
  );
  fs.writeFileSync(path.join(home, '.gemini', 'config', 'pstack-models.md'), `role: ${secretCanary}\n`);
  fs.writeFileSync(path.join(home, '.codex', 'auth.json'), JSON.stringify({ token: secretCanary }));
  fs.mkdirSync(path.join(home, '.t3', 'userdata', 'providers', 'antigravity', 'abc', 'config'), { recursive: true });
  fs.writeFileSync(
    path.join(home, '.t3', 'userdata', 'providers', 'antigravity', 'abc', 'config', 'config.json'),
    JSON.stringify({ secret: secretCanary })
  );

  // 5. Plant Claude session inside branch dir containing "token" + <synthetic> probe (must keep real session & drop <synthetic>)
  const claudeBranchDir = path.join(home, '.claude', 'projects', '-home-alice-fix-auth-token-expiry');
  fs.mkdirSync(claudeBranchDir, { recursive: true });
  fs.writeFileSync(
    path.join(claudeBranchDir, 'synthetic-stub.jsonl'),
    JSON.stringify({ type: 'assistant', message: { model: '<synthetic>', content: [] } }) + '\n'
  );
  const claudeLog = [
    JSON.stringify({ type: 'user', cwd: '/repo/demo', message: { role: 'user', content: 'Mentioning fake-mentioned/SKILL.md in text is not a read' } }),
    JSON.stringify({ type: 'system', subtype: 'compact_boundary' }),
    JSON.stringify({
      type: 'assistant',
      message: {
        model: 'claude-opus-5-5',
        content: [
          { type: 'tool_use', name: 'Read', input: { file_path: 'C:\\Users\\alice\\.agents\\skills\\real-read-skill\\SKILL.md' } },
          { type: 'tool_use', name: 'Agent', input: { prompt: 'native child' } },
          { type: 'tool_use', name: 'mcp_t3-code_delegate_task', input: { task: 'check' } },
        ],
      },
    }),
  ].join('\n') + '\n';
  fs.writeFileSync(path.join(claudeBranchDir, 'sess-1.jsonl'), claudeLog);
  fs.mkdirSync(path.join(claudeBranchDir, 'sess-1', 'subagents'), { recursive: true });
  fs.writeFileSync(path.join(claudeBranchDir, 'sess-1', 'subagents', 'agent-1.jsonl'), '{}\n');

  // 6. Plant Codex main session (with Windows path + delegate_task) AND Codex subagent rollout (must skip subagent)
  fs.mkdirSync(path.join(home, '.codex', 'sessions', '2027', '01', '02'), { recursive: true });
  const codexMain = [
    JSON.stringify({ type: 'session_meta', payload: { id: 'cx-main-1', session_id: 'cx-main-1', cwd: '/repo/demo' } }),
    JSON.stringify({ type: 'turn_context', payload: { model: 'gpt-6.3-astra', effort: 'high' } }),
    JSON.stringify({
      type: 'response_item',
      payload: {
        type: 'function_call',
        name: 'read_file',
        arguments: JSON.stringify({ path: 'C:\\Users\\alice\\.agents\\skills\\sonar\\SKILL.md' }),
      },
    }),
    JSON.stringify({
      type: 'response_item',
      payload: {
        type: 'function_call',
        name: 'delegate_task',
        arguments: JSON.stringify({ role: 'review', task: 'Review diff' }),
      },
    }),
  ].join('\n') + '\n';
  fs.writeFileSync(path.join(home, '.codex', 'sessions', '2027', '01', '02', 'rollout-main.jsonl'), codexMain);

  const codexSub = [
    JSON.stringify({ type: 'session_meta', payload: { id: 'cx-sub-1', session_id: 'cx-main-1', thread_source: 'subagent', cwd: '/repo/demo' } }),
    JSON.stringify({ type: 'turn_context', payload: { model: 'gpt-6.3-astra', effort: 'low' } }),
    JSON.stringify({ type: 'response_item', payload: { type: 'custom_tool_call', name: 'exec', input: 'ls' } }),
  ].join('\n') + '\n';
  fs.writeFileSync(path.join(home, '.codex', 'sessions', '2027', '01', '02', 'rollout-sub.jsonl'), codexSub);

  // 7. Plant Antigravity CLI main session (with eviction) AND subagent session under real .gemini/antigravity-cli/brain
  const agyMainLogs = path.join(home, '.gemini', 'antigravity-cli', 'brain', 'agy-main-1', '.system_generated', 'logs');
  fs.mkdirSync(agyMainLogs, { recursive: true });
  fs.writeFileSync(
    path.join(agyMainLogs, 'transcript.jsonl'),
    [
      JSON.stringify({ step_index: 0, type: 'SYSTEM_MESSAGE', content: 'Warning: 2 skills excluded due to budget' }),
      JSON.stringify({ step_index: 1, type: 'USER_INPUT', content: 'Check architecture' }),
      JSON.stringify({
        step_index: 2,
        type: 'PLANNER_RESPONSE',
        model: 'gemini-4-carbon-high',
        tool_calls: [{ name: 'read_file', args: { Path: '/skills/keel/SKILL.md' } }],
      }),
    ].join('\n') + '\n'
  );
  const agySubLogs = path.join(home, '.gemini', 'antigravity-cli', 'brain', 'agy-sub-1', '.system_generated', 'logs');
  fs.mkdirSync(agySubLogs, { recursive: true });
  fs.writeFileSync(
    path.join(agySubLogs, 'transcript_full.jsonl'),
    [
      JSON.stringify({ step_index: 0, type: 'SYSTEM_MESSAGE', content: '[Message] timestamp=2027-01-02T00:00:00Z sender=parent-uuid content=Do subtask' }),
      JSON.stringify({ step_index: 1, type: 'PLANNER_RESPONSE', model: 'gemini-helium', tool_calls: [] }),
    ].join('\n') + '\n'
  );

  // CLI arg parser check (--flag=value and flag boundary)
  const cli = parseCliArgs(['--days=14', '--home', '--trace-reads']);
  assert.equal(cli.get('--days', '7'), '14');
  assert.equal(cli.get('--home', '/fallback'), '/fallback');
  assert.equal(cli.has('--trace-reads'), true);

  const report = await runHarnessScan({ home, codexHome: path.join(home, '.codex'), days: 7, limit: 5, traceReads: true });
  const serialized = JSON.stringify(report);

  // Zero secret or protected-path leaks
  assert.equal(serialized.includes(secretCanary), false);
  assert.equal(serialized.includes(urlQuerySecret), false);
  for (const r of report.tracedReads) {
    assert.equal(isProtectedPath(r), false, `must never open protected path: ${r}`);
  }

  // Rules, skills, hooks, MCP assertions
  assert.ok(report.rules.agentsRootMarkdownFiles.includes('extra-notes.md'));
  assert.equal(report.rules.claudeDuplicateRuleInjection, true);
  assert.deepEqual(report.rules.duplicatePluginRules, [
    { harness: 'antigravity', plugin: 'output-filter', heading: '# Command output' },
  ]);
  assert.deepEqual(report.skills.roots.claude.brokenLinks, ['broken-skill']);
  assert.ok(report.skills.nameMismatches.some((x) => x.dir === 'alpha' && x.frontmatterName === 'wrong-alpha'));
  assert.ok(report.skills.skillAsymmetry.some((x) => x.skill === 'only-claude'));
  assert.ok(report.skills.skillShadows.some((x) => x.skill === 'shadowed'));
  assert.deepEqual(report.hooks.claude.missingTargets, []);
  assert.deepEqual(report.hooks.geminiSettings.events, []);
  assert.deepEqual(report.hooks.antigravity.events, ['SessionStart']);
  assert.ok(report.hooks.antigravity.missingTargets.some((t) => t.includes('dead-hook.sh')));
  assert.equal(report.mcp.claude.count, 1);
  assert.equal(report.mcp.codex.count, 1);
  assert.equal(report.mcp.antigravity.count, 1);

  // Session assertions (synthetic & subagents excluded; Windows paths & evictions detected)
  assert.equal(report.recentStandaloneSessions.some((s) => s.sessionId === 'synthetic-stub'), false);
  assert.equal(report.recentStandaloneSessions.some((s) => s.sessionId === 'cx-sub-1'), false);
  assert.equal(report.recentStandaloneSessions.some((s) => s.sessionId === 'agy-sub-1'), false);

  const claudeSess = report.recentStandaloneSessions.find((s) => s.sessionId === 'sess-1');
  assert.ok(claudeSess);
  assert.deepEqual(claudeSess.skillsRead, ['real-read-skill']);
  assert.equal(claudeSess.subagentCount, 2, 'must not double-count native Agent call + subagents/agent-1.jsonl');

  const quotedUrlObj = redactDeep({ msg: `"https://hooks.example.com/hooks/notify?token=${urlQuerySecret}"\nnext` });
  assert.equal(quotedUrlObj.msg.includes(urlQuerySecret), false);
  assert.doesNotThrow(() => JSON.parse(JSON.stringify(quotedUrlObj)));

  const codexSess = report.recentStandaloneSessions.find((s) => s.sessionId === 'cx-main-1');
  assert.ok(codexSess);
  assert.deepEqual(codexSess.skillsRead, ['sonar']);
  assert.equal(codexSess.subagentCount, 1);

  const agySess = report.recentStandaloneSessions.find((s) => s.sessionId === 'agy-main-1');
  assert.ok(agySess);
  assert.deepEqual(agySess.skillsRead, ['keel']);
  assert.deepEqual(agySess.evictions, ['step:0']);

  // 8. Verify bilingual (default English + EN/中文 toggle) standalone + embed HTML renderer escapes XSS & redacts secrets
  const htmlOut = path.join(home, 'out', 'harness-report.html');
  const embedOut = path.join(home, 'out', 'harness-embed.html');
  const rendered = writeAndOpenReport(
    {
      title: { en: 'Harness Checkup <script>alert(1)</script>', zh: '运行环境体检 <script>alert(2)</script>' },
      verdict: {
        en: `Token ${secretCanary} and https://x.io/hook?token=${urlQuerySecret} must vanish`,
        zh: `密钥 ${secretCanary} 必须脱敏`,
      },
      overallStatus: 'warn',
      kpis: [{ label: { en: 'Harnesses', zh: '已核宿主' }, value: '4 / 5', status: 'ok' }],
      findings: [{ state: 'active', severity: 'danger', title: { en: 'Dead hook <img onerror=1>', zh: '失效钩子' }, detail: 'Missing file', remedy: 'rm hook' }],
      sessions: [{ id: 'sess-1', harness: 'claude', models: 'opus', turnsSteps: '1 / 2', compactions: 1, reads: 'keel', note: 'ok' }],
      healthyChecks: [{ en: 'Rules synced', zh: '规则已同步' }],
    },
    { outPath: htmlOut, embedOutPath: embedOut, open: true, dryRunOpen: true }
  );
  assert.equal(rendered.ok, true);
  const htmlText = fs.readFileSync(htmlOut, 'utf8');
  assert.equal(htmlText.includes('<script>alert(1)</script>'), false);
  assert.equal(htmlText.includes('<script>alert(2)</script>'), false);
  assert.equal(htmlText.includes('<img onerror=1>'), false);
  assert.equal(htmlText.includes(secretCanary), false);
  assert.equal(htmlText.includes(urlQuerySecret), false);
  assert.match(htmlText, /<html lang="en" data-lang="en">/);
  assert.match(htmlText, /id="lang-toggle"/);
  assert.match(htmlText, /data-set-lang="en"[^>]*>EN<\/button>/);
  assert.match(htmlText, /data-set-lang="zh"[^>]*>中文<\/button>/);
  assert.match(htmlText, /data-zh="已核宿主">Harnesses</);
  assert.match(htmlText, /<!doctype html>/i);
  assert.match(htmlText, /<svg\b[^>]*viewBox=/);
  assert.match(htmlText, /prefers-color-scheme:\s*dark/);
  assert.match(htmlText, /@media\s+print/);
  assert.equal(/\d+(?:s|d|l)?vh\b/i.test(htmlText), false, 'must avoid vh units for inline preview compatibility');
  assert.equal(/--([a-z0-9-]+)\s*:\s*var\(\s*--\1\b/i.test(htmlText), false, 'must never define cyclic CSS custom properties');
});
