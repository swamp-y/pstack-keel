import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { isProtectedPath, parseCliArgs, redactDeep, runPstackScan } from './scan.mjs';
import { writeAndOpenReport } from './render-report.mjs';

function makeTmpDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('catches pstack runtime faults, ignores tool-output mentions & .trash/marketplaces, and protects sensitive files', async (t) => {
  const home = makeTmpDir('pstack-checkup-home-');
  const repo = makeTmpDir('pstack-checkup-repo-');
  t.after(() => {
    fs.rmSync(home, { recursive: true, force: true });
    fs.rmSync(repo, { recursive: true, force: true });
  });

  // 1. Plant Claude (1.0.9 vs 1.0.10 numeric semver + .trash & marketplaces traps),
  //    Antigravity (shared tree with BOTH root hooks.json without compact AND hooks/hooks.json with compact),
  //    and Codex (1.0.4 with agents/poteto-agent.md present on disk, must still report hasPotetoAgent: false)
  for (const [sub, ver] of [
    ['cache/pstack-claude/pstack/1.0.9', '1.0.9'],
    ['cache/pstack-claude/pstack/1.0.10', '1.0.10'],
    ['.trash/pstack-removed', '9.9.9'],
    ['marketplaces/pstack-claude/plugins/pstack', '8.8.8'],
  ]) {
    const dir = path.join(home, '.claude', 'plugins', sub);
    fs.mkdirSync(path.join(dir, '.claude-plugin'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'agents'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'skills', 'poteto-mode'), { recursive: true });
    fs.writeFileSync(path.join(dir, '.claude-plugin', 'plugin.json'), JSON.stringify({ version: ver }));
    fs.writeFileSync(path.join(dir, 'agents', 'poteto-agent.md'), '# poteto-agent\n');
    fs.writeFileSync(path.join(dir, 'skills', 'poteto-mode', 'SKILL.md'), '# poteto-mode\n');
    fs.writeFileSync(path.join(dir, 'skills', 'poteto-mode', 'worker.md'), '# worker\n');
  }

  const agyPstack = path.join(home, '.gemini', 'config', 'plugins', 'pstack');
  fs.mkdirSync(path.join(agyPstack, '.antigravity-plugin'), { recursive: true });
  fs.mkdirSync(path.join(agyPstack, 'skills', 'poteto-mode'), { recursive: true });
  fs.mkdirSync(path.join(agyPstack, 'hooks'), { recursive: true });
  fs.writeFileSync(path.join(agyPstack, '.antigravity-plugin', 'plugin.json'), JSON.stringify({ version: '1.0.4' }));
  fs.writeFileSync(path.join(agyPstack, 'skills', 'poteto-mode', 'SKILL.md'), '# poteto-mode\n');
  fs.writeFileSync(path.join(agyPstack, 'skills', 'poteto-mode', 'worker.md'), '# worker\n');
  // Root hooks.json is Antigravity's real grouped manifest (no compact), while hooks/hooks.json is Claude's (with compact)
  fs.writeFileSync(
    path.join(agyPstack, 'hooks.json'),
    JSON.stringify({ 'pstack-routing': { SessionStart: [{ command: './hooks/session-start.sh agy' }] } })
  );
  fs.writeFileSync(
    path.join(agyPstack, 'hooks', 'hooks.json'),
    JSON.stringify({ hooks: { SessionStart: [{ matcher: 'startup|compact' }] } })
  );

  const codexPstack = path.join(home, '.codex', 'plugins', 'cache', 'pstack-claude', 'pstack', '1.0.4');
  fs.mkdirSync(path.join(codexPstack, '.claude-plugin'), { recursive: true });
  fs.mkdirSync(path.join(codexPstack, 'agents'), { recursive: true });
  fs.mkdirSync(path.join(codexPstack, 'skills', 'poteto-mode'), { recursive: true });
  fs.mkdirSync(path.join(codexPstack, 'hooks'), { recursive: true });
  fs.writeFileSync(path.join(codexPstack, '.claude-plugin', 'plugin.json'), JSON.stringify({ version: '1.0.4' }));
  fs.writeFileSync(path.join(codexPstack, 'agents', 'poteto-agent.md'), '# unused on codex\n');
  fs.writeFileSync(path.join(codexPstack, 'skills', 'poteto-mode', 'SKILL.md'), '# poteto-mode\n');
  fs.writeFileSync(
    path.join(codexPstack, 'hooks', 'codex-hooks.json'),
    JSON.stringify({ hooks: { SessionStart: [{ matcher: 'startup|resume|compact' }] } })
  );

  // 2. Plant custom playbooks: standalone empty extends:, extension with Stop point, YAML block-list extension missing Stop point
  fs.mkdirSync(path.join(home, '.agents', 'playbooks'), { recursive: true });
  fs.writeFileSync(
    path.join(home, '.agents', 'playbooks', 'craft-feature.md'),
    '---\nextends: # standalone comment\nwhen: Core feature\n---\n# Standalone\n'
  );
  fs.writeFileSync(
    path.join(home, '.agents', 'playbooks', 'review-gate.md'),
    '---\nextends: opening-a-pr\nwhen: Before commit\n---\n- **Before** "Run" 1. **Stop point:** Stop after step 4.\n'
  );
  fs.writeFileSync(
    path.join(home, '.agents', 'playbooks', 'discuss-first.md'),
    '---\nextends:\n  - multi-phase-plan\nwhen: Open questions\n---\n- **After** "Settle" ask Q1..Qn.\n'
  );

  // 3. Plant repo contracts & Decide skills + protected files with canary secrets
  const canary = 'sk-canary-pstack-protected-888888';
  const urlSecret = 'qsecret_1234567890abcdef';
  fs.writeFileSync(path.join(repo, 'AGENTS.md'), '# Repo\n');
  fs.writeFileSync(path.join(repo, 'PRODUCT.md'), '# Product\n');
  for (const s of ['project-goals', 'design-principles', 'empirical-research']) {
    fs.mkdirSync(path.join(repo, '.agents', 'skills', s), { recursive: true });
    fs.writeFileSync(path.join(repo, '.agents', 'skills', s, 'SKILL.md'), `# ${s}\n`);
  }
  fs.writeFileSync(path.join(home, '.gemini', 'config', 'pstack-models.md'), `role: ${canary}\n`);
  fs.mkdirSync(path.join(home, '.t3', 'userdata', 'providers', 'antigravity', 'x', 'config'), { recursive: true });
  fs.writeFileSync(path.join(home, '.t3', 'userdata', 'providers', 'antigravity', 'x', 'config', 'config.json'), canary);

  // 4. Plant Codex session with 0 developer hook injection, BUT a tool output containing "You have pstack"
  //    AND Windows JSON-escaped paths + function_call:delegate_task + subagent rollout
  fs.mkdirSync(path.join(home, '.codex', 'sessions', '2027', '01', '02'), { recursive: true });
  const codexBlockedHook = [
    JSON.stringify({ type: 'session_meta', payload: { id: 'cx-blocked', session_id: 'cx-blocked', cwd: repo } }),
    JSON.stringify({ type: 'turn_context', payload: { model: 'gpt-6.3-astra', effort: 'high' } }),
    JSON.stringify({ type: 'response_item', payload: { type: 'message', role: 'user', content: 'Why did You have pstack not fire?' } }),
    JSON.stringify({
      type: 'response_item',
      payload: {
        type: 'function_call',
        name: 'read_file',
        arguments: JSON.stringify({ path: 'C:\\Users\\alice\\.codex\\plugins\\pstack\\skills\\poteto-mode\\SKILL.md' }),
      },
    }),
    JSON.stringify({
      type: 'response_item',
      payload: {
        type: 'custom_tool_call_output',
        output: `File body says: You have pstack and https://api.test/hook?token=${urlSecret}`,
      },
    }),
    JSON.stringify({
      type: 'response_item',
      payload: {
        type: 'function_call',
        name: 'delegate_task',
        arguments: JSON.stringify({
          role: 'review',
          title: 'Long title '.repeat(30),
          task: 'Read C:\\plugins\\pstack\\skills\\poteto-mode\\worker.md before anything else.\nAlso see poteto-mode/SKILL.md.',
        }),
      },
    }),
  ].join('\n') + '\n';
  fs.writeFileSync(path.join(home, '.codex', 'sessions', '2027', '01', '02', 'rollout-blocked.jsonl'), codexBlockedHook);

  const codexSub = [
    JSON.stringify({ type: 'session_meta', payload: { id: 'cx-sub-only', session_id: 'cx-blocked', thread_source: 'subagent', cwd: repo } }),
    JSON.stringify({ type: 'turn_context', payload: { model: 'gpt-6.3-astra', effort: 'low' } }),
    JSON.stringify({ type: 'response_item', payload: { type: 'custom_tool_call', name: 'exec', input: 'ls' } }),
  ].join('\n') + '\n';
  fs.writeFileSync(path.join(home, '.codex', 'sessions', '2027', '01', '02', 'rollout-sub.jsonl'), codexSub);

  // 5. Plant Antigravity CLI session under real .gemini/antigravity-cli/brain + child subagent transcript
  const agySessionDir = path.join(home, '.gemini', 'antigravity-cli', 'brain', 'ui-sess-1', '.system_generated', 'logs');
  fs.mkdirSync(agySessionDir, { recursive: true });
  const agyLog = [
    JSON.stringify({ step_index: 1, type: 'SYSTEM_MESSAGE', content: '<EXTREMELY_IMPORTANT>You have pstack. Read poteto-mode/SKILL.md in full.</EXTREMELY_IMPORTANT>' }),
    JSON.stringify({ step_index: 2, type: 'USER_INPUT', content: 'Redesign card list UI' }),
    JSON.stringify({
      step_index: 10,
      type: 'PLANNER_RESPONSE',
      model: 'gemini-4-neon-medium',
      tool_calls: [
        { name: 'read_file', args: { Path: `${repo}/.agents/skills/design-principles/SKILL.md` } },
        { name: 'edit_file', args: { Path: `${repo}/web/src/components/CardView.tsx` } },
      ],
    }),
    JSON.stringify({ step_index: 291, type: 'USER_INPUT', content: '<CONTEXT_SUMMARY>compacted 1</CONTEXT_SUMMARY>' }),
    JSON.stringify({ step_index: 636, type: 'USER_INPUT', content: '<CONTEXT_SUMMARY>compacted 2</CONTEXT_SUMMARY>' }),
    JSON.stringify({
      step_index: 700,
      type: 'PLANNER_RESPONSE',
      model: 'gemini-4-neon-medium',
      tool_calls: [
        { name: 'run_command', args: { CommandLine: 'pnpm test && curl -fsS http://localhost:3000/health' } },
        { name: 'mcp_t3-code_delegate_task', args: { role: 'review', task: 'Role: reviewer\n\nRead /plugins/pstack/skills/poteto-mode/worker.md before anything else.\nCheck diff.' } },
        { name: 'invoke_subagent', args: { TypeName: 'research', Prompt: 'Check styles without worker rules.' } },
      ],
    }),
  ].join('\n') + '\n';
  fs.writeFileSync(path.join(agySessionDir, 'transcript_full.jsonl'), agyLog);

  const agySubDir = path.join(home, '.gemini', 'antigravity-cli', 'brain', 'sub-child-99', '.system_generated', 'logs');
  fs.mkdirSync(agySubDir, { recursive: true });
  fs.writeFileSync(
    path.join(agySubDir, 'transcript_full.jsonl'),
    [
      JSON.stringify({ step_index: 0, type: 'SYSTEM_MESSAGE', content: '[Message] timestamp=2027-01-02T00:00:00Z sender=ui-sess-1 content=Subtask' }),
      JSON.stringify({ step_index: 1, type: 'PLANNER_RESPONSE', model: 'gemini-helium', tool_calls: [] }),
    ].join('\n') + '\n'
  );

  const cli = parseCliArgs(['--repo=/tmp/demo', '--days=14', '--trace-reads']);
  assert.equal(cli.get('--repo', '.'), '/tmp/demo');
  assert.equal(cli.get('--days', '7'), '14');
  assert.equal(cli.has('--trace-reads'), true);

  const report = await runPstackScan({ home, codexHome: path.join(home, '.codex'), repo, days: 7, limit: 5, traceReads: true });
  const serialized = JSON.stringify(report);

  // Zero boundary violations or secret leaks
  assert.equal(serialized.includes(canary), false);
  assert.equal(serialized.includes(urlSecret), false);
  for (const r of report.tracedReads) {
    assert.equal(isProtectedPath(r), false, `must never read protected path: ${r}`);
  }

  // Config, semver/.trash/.marketplaces exclusion, host hook & playbook findings
  assert.equal(report.installs.claude.version, '1.0.10');
  assert.equal(report.installs.claude.hasPotetoAgent, true);
  assert.equal(report.installs.codex.hasPotetoAgent, false);
  assert.equal(report.installs.antigravity.hasPotetoAgent, false);
  assert.equal(report.installs.antigravity.reinjectsOnCompact, false);
  assert.equal(report.installs.codex.reinjectsOnCompact, true);
  assert.equal(report.versionParity, false);
  assert.deepEqual(report.playbooks.missingStopPoint, ['global:discuss-first.md']);
  assert.ok(report.playbooks.items.some((p) => p.file === 'craft-feature.md' && p.kind === 'standalone'));
  assert.equal(report.projectContracts.decideSkills.length, 3);

  // Subagents excluded from main-session list
  assert.equal(report.recentStandaloneSessions.some((s) => s.sessionId === 'cx-sub-only'), false);
  assert.equal(report.recentStandaloneSessions.some((s) => s.sessionId === 'sub-child-99'), false);

  // Codex session: tool output & user text mentioning "You have pstack" did NOT fake hook injection;
  // Windows path & JSON-encoded delegate_task brief unpacked cleanly!
  const cx = report.recentStandaloneSessions.find((s) => s.sessionId === 'cx-blocked');
  assert.ok(cx);
  assert.equal(cx.pstackInjectedAtStart, false);
  assert.equal(cx.potetoModeRead, true);
  assert.equal(cx.subagents.dispatched, 1);
  assert.equal(cx.subagents.briefedWithWorkerMd, 1);
  assert.equal(cx.subagents.briefedWithPotetoMode, 1);

  const agy = report.recentStandaloneSessions.find((s) => s.sessionId === 'ui-sess-1');
  assert.ok(agy);
  assert.equal(agy.pstackInjectedAtStart, true);
  assert.deepEqual(agy.compactions, [291, 636]);
  assert.equal(agy.pstackPresentAfterCompaction, false);
  assert.equal(agy.potetoModeRead, false);
  assert.deepEqual(agy.decideSkillsRead, ['design-principles']);
  assert.deepEqual(agy.repoSkillsRead, ['design-principles']);
  assert.equal(agy.editedUiFiles, true);
  assert.deepEqual(agy.verificationAfterLastEdit, { tests: true, httpOrCli: true, browserOrPreview: false });
  assert.deepEqual(agy.subagents, {
    dispatched: 2,
    potetoAgentTyped: 0,
    briefedWithWorkerMd: 1,
    briefedWithPotetoMode: 1,
  });
});

test('does not report fake green when custom playbook directories are empty', async (t) => {
  const home = makeTmpDir('pstack-checkup-empty-home-');
  const repo = makeTmpDir('pstack-checkup-empty-repo-');
  t.after(() => {
    fs.rmSync(home, { recursive: true, force: true });
    fs.rmSync(repo, { recursive: true, force: true });
  });

  const agyPstack = path.join(home, '.gemini', 'config', 'plugins', 'pstack');
  fs.mkdirSync(path.join(agyPstack, 'skills', 'poteto-mode', 'scripts'), { recursive: true });
  fs.writeFileSync(path.join(agyPstack, 'plugin.json'), JSON.stringify({ version: '1.0.4' }));
  fs.writeFileSync(path.join(agyPstack, 'skills', 'poteto-mode', 'SKILL.md'), '# poteto-mode\n');
  fs.writeFileSync(path.join(agyPstack, 'skills', 'poteto-mode', 'scripts', 'check-playbooks.mjs'), 'process.exit(0);\n');

  const report = await runPstackScan({ home, codexHome: path.join(home, '.codex'), repo });
  assert.equal(report.playbooks.customCount, 0);
  assert.equal(report.playbooks.anchorCheck.ok, 'empty_untested');

  const htmlOut = path.join(home, 'pstack-report.html');
  const rendered = writeAndOpenReport(
    {
      title: { en: 'pstack Checkup <svg onload=alert(1)>', zh: 'pstack 体检 <svg onload=alert(2)>' },
      verdict: {
        en: 'sk-canary-pstack-leak-1234567890 should be redacted',
        zh: 'sk-canary-pstack-leak-1234567890 应当被脱敏',
      },
      overallStatus: 'warn',
      kpis: [{ label: { en: 'Sessions', zh: '抽样会话' }, value: '8', status: 'ok' }],
      findings: [{ state: 'active', severity: 'warn', title: { en: 'Missing Stop point', zh: '缺少显式停止边界' }, detail: 'discuss-first.md', remedy: 'Add Stop point' }],
    },
    { outPath: htmlOut, open: true, dryRunOpen: true }
  );
  assert.equal(rendered.ok, true);
  const html = fs.readFileSync(htmlOut, 'utf8');
  assert.equal(html.includes('<svg onload=alert(1)>'), false);
  assert.equal(html.includes('<svg onload=alert(2)>'), false);
  assert.equal(html.includes('sk-canary-pstack-leak'), false);
  assert.match(html, /<html lang="en" data-lang="en">/);
  assert.match(html, /id="lang-toggle"/);
  assert.match(html, /data-zh="抽样会话">Sessions</);
  assert.match(html, /<!doctype html>/i);
  assert.equal(/\d+(?:s|d|l)?vh\b/i.test(html), false);
  assert.equal(/--([a-z0-9-]+)\s*:\s*var\(\s*--\1\b/i.test(html), false, 'must never define cyclic CSS custom properties');
  const quoted = redactDeep({ out: '"https://hooks.example.com/notify?token=mysecret999"\nline2' });
  assert.equal(quoted.out.includes('mysecret999'), false);
});
