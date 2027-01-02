#!/usr/bin/env node
// Self-contained offline bilingual (EN / 中文, default English) HTML report renderer & browser launcher for harness-checkup.
// Zero external dependencies. Enforces secret redaction, HTML escaping, dark/light themes, print styles, and zero network assets.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCliArgs, redactSecrets } from './scan.mjs';

export function escapeHtml(val) {
  return redactSecrets(String(val ?? ''))
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function resolveI18n(val, fallbackEn = '', fallbackZh = '') {
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    const rawEn = val.en ?? val.zh ?? fallbackEn ?? '';
    const rawZh = val.zh ?? val.en ?? fallbackZh ?? rawEn;
    return { en: escapeHtml(rawEn), zh: escapeHtml(rawZh) };
  }
  if (val !== undefined && val !== null && val !== '') {
    const s = escapeHtml(val);
    const z = fallbackZh ? escapeHtml(fallbackZh) : s;
    return { en: s, zh: z };
  }
  const fEn = escapeHtml(fallbackEn);
  const fZh = escapeHtml(fallbackZh || fallbackEn);
  return { en: fEn, zh: fZh };
}

function i18nAttrText(val, fallbackEn = '', fallbackZh = '') {
  const { en, zh } = resolveI18n(val, fallbackEn, fallbackZh);
  return {
    text: en,
    attr: en !== zh ? ` data-en="${en}" data-zh="${zh}"` : '',
  };
}

function i18nSpan(val, fallbackEn = '', fallbackZh = '') {
  const { en, zh } = resolveI18n(val, fallbackEn, fallbackZh);
  return en !== zh ? `<span data-en="${en}" data-zh="${zh}">${en}</span>` : en;
}

function statusMeta(status) {
  const s = String(status || 'neutral').toLowerCase();
  if (s === 'ok' || s === 'pass' || s === 'healthy' || s === 'verified') {
    return { cls: 'st-ok', label: { en: 'VERIFIED', zh: '已核验' } };
  }
  if (s === 'danger' || s === 'fail' || s === 'active' || s === 'broken') {
    return { cls: 'st-danger', label: { en: 'ISSUE', zh: '现存问题' } };
  }
  if (s === 'warn' || s === 'warning' || s === 'degraded' || s === 'disk_only') {
    return { cls: 'st-warn', label: { en: 'ATTENTION', zh: '需注意' } };
  }
  if (s === 'fixed' || s === 'historical') {
    return { cls: 'st-fixed', label: { en: 'HISTORICAL · FIXED', zh: '历史已修复' } };
  }
  return { cls: 'st-neutral', label: { en: 'NOT CHECKED', zh: '未覆盖' } };
}

function renderPipelineSvg(stages = [], captionVal = null) {
  const items = stages.length
    ? stages.slice(0, 5)
    : [
        {
          label: { en: '1. Rules & Imports', zh: '1. 规则与导入' },
          subtitle: { en: 'Shared & host files', zh: '共享与宿主规则文件' },
          metric: { en: 'Checked', zh: '已核查' },
          status: 'ok',
          verb: { en: 'injects', zh: '注入' },
        },
        {
          label: { en: '2. Skill Catalog', zh: '2. Skill 目录' },
          subtitle: { en: 'Auto / helper / manual', zh: '自动 / 辅助 / 手动' },
          metric: { en: 'Checked', zh: '已核查' },
          status: 'ok',
          verb: { en: 'exposes', zh: '暴露' },
        },
        {
          label: { en: '3. Hooks & MCP', zh: '3. 钩子与 MCP' },
          subtitle: { en: 'Targets & servers', zh: '脚本目标与服务注册' },
          metric: { en: 'Checked', zh: '已核查' },
          status: 'ok',
          verb: { en: 'wires', zh: '挂载' },
        },
        {
          label: { en: '4. Live Sessions', zh: '4. 真实会话记录' },
          subtitle: { en: 'Actual tool calls', zh: '真实工具调用取证' },
          metric: { en: 'Sampled', zh: '已抽样' },
          status: 'ok',
          verb: { en: 'executes', zh: '执行' },
        },
        {
          label: { en: '5. Attribution', zh: '5. 根因归因' },
          subtitle: { en: 'Model vs compaction', zh: '模型档位 × 压缩时间线' },
          metric: { en: 'Audited', zh: '已审计' },
          status: 'ok',
          verb: '',
        },
      ];

  const boxW = 152;
  const boxH = 88;
  const gap = 34;
  const padX = 16;
  const padY = 18;
  const totalW = padX * 2 + items.length * boxW + Math.max(0, items.length - 1) * gap;
  const totalH = 128;

  const nodes = items
    .map((it, idx) => {
      const x = padX + idx * (boxW + gap);
      const y = padY;
      const st = statusMeta(it.status);
      const strokeVar =
        st.cls === 'st-danger'
          ? 'var(--danger)'
          : st.cls === 'st-warn'
            ? 'var(--warn)'
            : st.cls === 'st-ok'
              ? 'var(--ok)'
              : 'var(--border-strong)';
      const fillVar =
        st.cls === 'st-danger'
          ? 'var(--danger-bg)'
          : st.cls === 'st-warn'
            ? 'var(--warn-bg)'
            : st.cls === 'st-ok'
              ? 'var(--ok-bg)'
              : 'var(--surface)';

      const lbl = i18nAttrText(it.label);
      const sub = i18nAttrText(it.subtitle || '');
      const met = i18nAttrText(it.metric || st.label);
      const vrb = it.verb ? i18nAttrText(it.verb) : null;

      const arrowX1 = x + boxW;
      const arrowX2 = x + boxW + gap - 4;
      const midY = y + boxH / 2;
      const arrow =
        idx < items.length - 1
          ? `<g class="svg-edge">
              <line x1="${arrowX1}" y1="${midY}" x2="${arrowX2}" y2="${midY}" stroke="var(--border-strong)" stroke-width="1.5" />
              <polygon points="${arrowX2 + 4},${midY} ${arrowX2 - 3},${midY - 4} ${arrowX2 - 3},${midY + 4}" fill="var(--border-strong)" />
              ${vrb && vrb.text ? `<text x="${arrowX1 + gap / 2}" y="${midY - 8}" text-anchor="middle" class="svg-verb"${vrb.attr}>${vrb.text}</text>` : ''}
            </g>`
          : '';

      return `<g transform="translate(${x}, ${y})">
        <rect width="${boxW}" height="${boxH}" rx="8" fill="${fillVar}" stroke="${strokeVar}" stroke-width="1.5" />
        <text x="12" y="24" class="svg-title"${lbl.attr}>${lbl.text}</text>
        <text x="12" y="43" class="svg-sub"${sub.attr}>${sub.text}</text>
        <text x="12" y="70" class="svg-metric" fill="${strokeVar}"${met.attr}>${met.text}</text>
      </g>${arrow}`;
    })
    .join('\n');

  const cap = i18nAttrText(
    captionVal,
    'Delivery chain: disk files only prove installation; live session tool calls prove actual loading and execution.',
    '投递链路：磁盘文件仅能证明“已安装”，真实会话中的工具调用才能证明“已加载并执行”。'
  );

  return `<figure class="pipeline-fig">
    <div class="svg-scroll">
      <svg viewBox="0 0 ${totalW} ${totalH}" role="img" aria-label="Harness delivery pipeline from local config to live sessions">
        ${nodes}
      </svg>
    </div>
    <figcaption${cap.attr}>${cap.text}</figcaption>
  </figure>`;
}

export function buildReportHtml(data = {}, { embed = false } = {}) {
  const titlePair = resolveI18n(data.title, 'Agent Harness Runtime Checkup', 'Agent 运行环境（Harness）体检报告');
  const titleNode = i18nAttrText(data.title, 'Agent Harness Runtime Checkup', 'Agent 运行环境（Harness）体检报告');
  const generatedAt = escapeHtml(data.generatedAt || new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC');
  const windowNode = i18nSpan(data.windowLabel, 'Last 7 days', '最近 7 天');
  const verdictNode = i18nAttrText(
    data.verdict,
    'Checkup completed across configured harnesses and recent sessions.',
    '已完成跨宿主配置与近期真实会话的交叉核查。'
  );
  const overall = statusMeta(data.overallStatus || 'ok');
  const overallBadge = i18nAttrText(data.overallLabel || overall.label);
  const kpis = Array.isArray(data.kpis) ? data.kpis : [];
  const hosts = Array.isArray(data.hosts) ? data.hosts : [];
  const findings = Array.isArray(data.findings) ? data.findings : [];
  const sessions = Array.isArray(data.sessions) ? data.sessions : [];
  const healthyChecks = Array.isArray(data.healthyChecks) ? data.healthyChecks : [];

  const activeCount = findings.filter((f) => f.state !== 'fixed').length;
  const fixedCount = findings.filter((f) => f.state === 'fixed').length;

  const kpiHtml = kpis.length
    ? `<section class="kpi-strip" aria-label="Summary metrics">
        ${kpis
          .map((k) => {
            const lbl = i18nAttrText(k.label);
            const val = i18nAttrText(k.value);
            const det = k.detail ? i18nAttrText(k.detail) : null;
            return `<div class="kpi-cell">
              <div class="kpi-label"${lbl.attr}>${lbl.text}</div>
              <div class="kpi-val ${statusMeta(k.status || 'neutral').cls}-ink"${val.attr}>${val.text}</div>
              ${det ? `<div class="kpi-detail"${det.attr}>${det.text}</div>` : ''}
            </div>`;
          })
          .join('')}
      </section>`
    : '';

  const hostsHeading = i18nAttrText(
    data.hostsHeading,
    'Harness Matrix — Disk Wiring vs Live Session Proof',
    '宿主对照矩阵 — 磁盘配置态 vs 真实会话加载证据'
  );
  const hostHtml = hosts.length
    ? `<section class="section-block">
        <h2${hostsHeading.attr}>${hostsHeading.text}</h2>
        <div tabindex="0" role="region" aria-labelledby="host-matrix-cap" class="table-wrap">
          <table>
            <caption id="host-matrix-cap" class="sr-only">Harness disk configuration versus live session verification</caption>
            <thead>
              <tr>
                <th scope="col" data-en="Harness" data-zh="宿主环境">Harness</th>
                <th scope="col" data-en="Disk Config" data-zh="磁盘配置">Disk Config</th>
                <th scope="col" data-en="Live Session Proof" data-zh="真实会话证据">Live Session Proof</th>
                <th scope="col" data-en="Skills / Rules / MCP" data-zh="Skill / 规则 / MCP 清单">Skills / Rules / MCP</th>
                <th scope="col" data-en="Notes" data-zh="诊断说明">Notes</th>
              </tr>
            </thead>
            <tbody>
              ${hosts
                .map((h) => {
                  const dSt = statusMeta(h.diskStatus);
                  const lSt = statusMeta(h.liveStatus);
                  const nameNode = i18nAttrText(h.name);
                  const dNode = i18nAttrText(h.diskLabel || dSt.label);
                  const lNode = i18nAttrText(h.liveLabel || lSt.label);
                  const invNode = i18nAttrText(h.inventory || '—');
                  const noteNode = i18nAttrText(h.note || '—');
                  return `<tr>
                    <th scope="row"${nameNode.attr}>${nameNode.text}</th>
                    <td><span class="badge ${dSt.cls}"${dNode.attr}>${dNode.text}</span></td>
                    <td><span class="badge ${lSt.cls}"${lNode.attr}>${lNode.text}</span></td>
                    <td class="mono"${invNode.attr}>${invNode.text}</td>
                    <td${noteNode.attr}>${noteNode.text}</td>
                  </tr>`;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      </section>`
    : '';

  const findingsHeading = i18nAttrText(
    data.findingsHeading,
    'Findings — Active Issues vs Fixed Historical Faults',
    '体检发现 — 区分「当前仍存在」与「历史发生 · 现已修复」'
  );
  const emptyNote = i18nAttrText(
    null,
    'Zero active or historical faults detected in the sampled window.',
    '抽样窗口内未发现现存或历史环境故障。'
  );
  const findingsHtml = `<section class="section-block">
    <div class="sec-head">
      <h2${findingsHeading.attr}>${findingsHeading.text}</h2>
      <div class="filter-bar no-print" role="group" aria-label="Filter findings">
        <button type="button" class="filter-btn is-active" data-filter="all" aria-pressed="true" data-en="All (${findings.length})" data-zh="全部 (${findings.length})">All (${findings.length})</button>
        <button type="button" class="filter-btn" data-filter="active" aria-pressed="false" data-en="Active (${activeCount})" data-zh="当前仍存在 (${activeCount})">Active (${activeCount})</button>
        <button type="button" class="filter-btn" data-filter="fixed" aria-pressed="false" data-en="Historical · Fixed (${fixedCount})" data-zh="历史已修复 (${fixedCount})">Historical · Fixed (${fixedCount})</button>
      </div>
    </div>
    ${
      findings.length === 0
        ? `<p class="empty-note"${emptyNote.attr}>${emptyNote.text}</p>`
        : `<div class="finding-list">
            ${findings
              .map((f, i) => {
                const isFixed = f.state === 'fixed';
                const sev = isFixed ? statusMeta('fixed') : statusMeta(f.severity || 'warn');
                const stNode = i18nAttrText(
                  f.stateLabel || (isFixed ? { en: 'HISTORICAL · FIXED', zh: '历史发生 · 现已修复' } : { en: 'ACTIVE NOW', zh: '当前仍存在' })
                );
                const catNode = f.category ? i18nAttrText(f.category) : null;
                const evNode = f.evidence ? i18nAttrText(f.evidence) : null;
                const tNode = i18nAttrText(f.title);
                const dNode = i18nAttrText(f.detail || '');
                const remLabelNode = i18nAttrText(f.remedyLabel, 'Remedy', '修复与操作建议');
                const remNode = f.remedy ? i18nAttrText(f.remedy) : null;
                return `<article class="finding-item ${sev.cls}-border" data-state="${isFixed ? 'fixed' : 'active'}">
                  <div class="finding-meta">
                    <span class="badge ${sev.cls}"${stNode.attr}>${stNode.text}</span>
                    ${catNode ? `<span class="cat-tag"${catNode.attr}>${catNode.text}</span>` : ''}
                    ${evNode ? `<code class="ev-anchor"${evNode.attr}>${evNode.text}</code>` : ''}
                  </div>
                  <h3${tNode.attr}>${tNode.text}</h3>
                  <p${dNode.attr}>${dNode.text}</p>
                  ${
                    remNode
                      ? `<div class="remedy-box">
                          <div class="remedy-head">
                            <span${remLabelNode.attr}>${remLabelNode.text}</span>
                            <button type="button" class="copy-btn no-print" data-copy-target="rem-${i}" data-en="Copy" data-zh="复制">Copy</button>
                          </div>
                          <pre><code id="rem-${i}"${remNode.attr}>${remNode.text}</code></pre>
                        </div>`
                      : ''
                  }
                </article>`;
              })
              .join('')}
          </div>`
    }
  </section>`;

  const sessionsHeading = i18nAttrText(
    data.sessionsHeading,
    'Sampled Main Sessions — Actual Runtime Evidence',
    '抽样真实主会话 — 实际工具读取与运行时间线证据'
  );
  const sessionsHtml = sessions.length
    ? `<section class="section-block">
        <h2${sessionsHeading.attr}>${sessionsHeading.text}</h2>
        <div tabindex="0" role="region" aria-labelledby="sess-table-cap" class="table-wrap">
          <table>
            <caption id="sess-table-cap" class="sr-only">Recent main sessions and verified tool actions</caption>
            <thead>
              <tr>
                <th scope="col" data-en="Session" data-zh="会话">Session</th>
                <th scope="col" data-en="Harness" data-zh="宿主">Harness</th>
                <th scope="col" data-en="Executed Model(s)" data-zh="实际执行模型">Executed Model(s)</th>
                <th scope="col" class="num" data-en="Turns / Steps" data-zh="轮次 / 步数">Turns / Steps</th>
                <th scope="col" class="num" data-en="Compactions" data-zh="压缩次数">Compactions</th>
                <th scope="col" data-en="Actual Skill Reads" data-zh="真实读取 Skill">Actual Skill Reads</th>
                <th scope="col" data-en="Diagnosis" data-zh="诊断结论">Diagnosis</th>
              </tr>
            </thead>
            <tbody>
              ${sessions
                .map((s) => {
                  const idNode = i18nAttrText(s.id);
                  const hNode = i18nAttrText(s.harness);
                  const mNode = i18nAttrText(s.models || '—');
                  const tsNode = i18nAttrText(s.turnsSteps || '—');
                  const cNode = i18nAttrText(s.compactions ?? '0');
                  const rNode = i18nAttrText(s.reads || '—');
                  const nNode = i18nAttrText(s.note || '—');
                  return `<tr>
                    <th scope="row" class="mono"${idNode.attr}>${idNode.text}</th>
                    <td${hNode.attr}>${hNode.text}</td>
                    <td class="mono"${mNode.attr}>${mNode.text}</td>
                    <td class="num mono"${tsNode.attr}>${tsNode.text}</td>
                    <td class="num mono"${cNode.attr}>${cNode.text}</td>
                    <td class="mono"${rNode.attr}>${rNode.text}</td>
                    <td${nNode.attr}>${nNode.text}</td>
                  </tr>`;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      </section>`
    : '';

  const healthySummaryNode = i18nAttrText(
    data.healthySummary,
    `Healthy Baseline — ${healthyChecks.length} verified checks passed`,
    `健康基线（折叠）— ${healthyChecks.length} 项确定性检查通过`
  );
  const healthyHtml = healthyChecks.length
    ? `<section class="section-block">
        <details class="healthy-details">
          <summary${healthySummaryNode.attr}>${healthySummaryNode.text}</summary>
          <ul>
            ${healthyChecks
              .map((item) => {
                const li = i18nAttrText(item);
                return `<li${li.attr}>${li.text}</li>`;
              })
              .join('')}
          </ul>
        </details>
      </section>`
    : '';

  return `<!doctype html>
<html lang="en" data-lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title data-en="${titlePair.en}" data-zh="${titlePair.zh}">${titlePair.en}</title>
  <style>
    :root {
      color-scheme: light;
      --bg: ${embed ? 'transparent' : 'var(--background, #faf9f6)'};
      --surface: var(--card, #f2f0eb);
      --ink: var(--foreground, #171717);
      --ink-muted: var(--muted-foreground, #57534e);
      --line: var(--border, #e3dfd7);
      --border-strong: #c7c2b8;
      --accent: #1d4ed8;
      --ok: #15803d;
      --ok-bg: #eaf6ee;
      --warn: #b45309;
      --warn-bg: #fef4e6;
      --danger: #b91c1c;
      --danger-bg: #fdecec;
      --fixed: #4b5563;
      --fixed-bg: #eceef2;
      --ui-sans: var(--font-sans, system-ui, -apple-system, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif);
      --ui-mono: var(--font-mono, ui-monospace, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace);
    }
    @media (prefers-color-scheme: dark) {
      :root:not([data-theme="light"]) {
        color-scheme: dark;
        --bg: ${embed ? 'transparent' : 'var(--background, #111214)'};
        --surface: var(--card, #1a1c20);
        --ink: var(--foreground, #ededef);
        --ink-muted: var(--muted-foreground, #a1a1aa);
        --line: var(--border, #2a2d34);
        --border-strong: #454a54;
        --accent: #60a5fa;
        --ok: #4ade80;
        --ok-bg: rgba(34, 197, 94, 0.12);
        --warn: #fbbf24;
        --warn-bg: rgba(245, 158, 11, 0.13);
        --danger: #f87171;
        --danger-bg: rgba(239, 68, 68, 0.14);
        --fixed: #9ca3af;
        --fixed-bg: rgba(156, 163, 175, 0.14);
      }
    }
    :root[data-theme="dark"] {
      color-scheme: dark;
      --bg: ${embed ? 'transparent' : '#111214'};
      --surface: #1a1c20;
      --ink: #ededef;
      --ink-muted: #a1a1aa;
      --line: #2a2d34;
      --border-strong: #454a54;
      --accent: #60a5fa;
      --ok: #4ade80;
      --ok-bg: rgba(34, 197, 94, 0.12);
      --warn: #fbbf24;
      --warn-bg: rgba(245, 158, 11, 0.13);
      --danger: #f87171;
      --danger-bg: rgba(239, 68, 68, 0.14);
      --fixed: #9ca3af;
      --fixed-bg: rgba(156, 163, 175, 0.14);
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: ${embed ? '4px 0 16px' : '32px 20px 56px'};
      background: var(--bg);
      color: var(--ink);
      font-family: var(--ui-sans);
      font-size: 15px;
      line-height: 1.62;
    }
    .report-shell {
      max-width: 1040px;
      margin: 0 auto;
    }
    .top-bar {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      padding-bottom: 12px;
      border-bottom: 1px solid var(--line);
    }
    .top-controls {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .lang-switch {
      display: inline-flex;
      border: 1px solid var(--line);
      border-radius: 6px;
      overflow: hidden;
      background: var(--surface);
    }
    .lang-opt {
      border: none;
      border-radius: 0;
      padding: 4px 10px;
      font-size: 12px;
      font-weight: 600;
      background: transparent;
      color: var(--ink-muted);
    }
    .lang-opt + .lang-opt {
      border-left: 1px solid var(--line);
    }
    .lang-opt.is-active {
      background: var(--accent);
      color: #ffffff;
    }
    .eyebrow {
      font-family: var(--ui-mono);
      font-size: 12px;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      color: var(--ink-muted);
    }
    h1 {
      font-size: clamp(22px, 3vw, 29px);
      line-height: 1.25;
      margin: 16px 0 10px;
      letter-spacing: -0.01em;
      text-wrap: balance;
    }
    h2 {
      font-size: 17px;
      line-height: 1.3;
      margin: 0 0 12px;
    }
    h3 {
      font-size: 15.5px;
      line-height: 1.35;
      margin: 6px 0;
    }
    .verdict-lead {
      margin: 0 0 20px;
      max-width: 78ch;
      color: var(--ink);
      font-size: 15.5px;
    }
    .kpi-strip {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
      gap: 12px;
      margin: 18px 0 22px;
    }
    .kpi-cell {
      padding: 12px 14px;
      background: var(--surface);
      border-top: 2px solid var(--border-strong);
      border-radius: 6px;
    }
    .kpi-label {
      font-size: 12.5px;
      color: var(--ink-muted);
    }
    .kpi-val {
      font-size: 23px;
      font-weight: 700;
      line-height: 1.2;
      margin: 4px 0 2px;
      font-variant-numeric: tabular-nums;
    }
    .kpi-detail {
      font-size: 12px;
      color: var(--ink-muted);
    }
    .pipeline-fig {
      margin: 18px 0 26px;
      padding: 14px 16px 10px;
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: 8px;
    }
    .svg-scroll {
      overflow-x: auto;
      max-width: 100%;
    }
    .pipeline-fig svg {
      display: block;
      width: 100%;
      min-width: 760px;
      height: auto;
    }
    .pipeline-fig figcaption {
      margin-top: 8px;
      font-size: 12.5px;
      color: var(--ink-muted);
    }
    .svg-title { font-size: 13px; font-weight: 600; fill: var(--ink); }
    .svg-sub { font-size: 11px; fill: var(--ink-muted); }
    .svg-metric { font-family: var(--ui-mono); font-size: 11.5px; font-weight: 600; }
    .svg-verb { font-family: var(--ui-mono); font-size: 10px; fill: var(--ink-muted); }
    .section-block {
      margin-top: 28px;
      padding-top: 20px;
      border-top: 1px solid var(--line);
    }
    .sec-head {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      margin-bottom: 12px;
    }
    .sec-head h2 { margin: 0; }
    .badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 4px;
      font-family: var(--ui-mono);
      font-size: 11px;
      font-weight: 600;
      white-space: nowrap;
    }
    .st-ok { background: var(--ok-bg); color: var(--ok); }
    .st-warn { background: var(--warn-bg); color: var(--warn); }
    .st-danger { background: var(--danger-bg); color: var(--danger); }
    .st-fixed, .st-neutral { background: var(--fixed-bg); color: var(--fixed); }
    .st-ok-ink { color: var(--ok); }
    .st-warn-ink { color: var(--warn); }
    .st-danger-ink { color: var(--danger); }
    .st-neutral-ink { color: var(--ink); }
    .finding-list {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .finding-item {
      padding: 12px 16px;
      background: var(--surface);
      border-left: 3px solid var(--border-strong);
      border-radius: 0 6px 6px 0;
    }
    .finding-item[hidden] { display: none; }
    .st-danger-border { border-left-color: var(--danger); }
    .st-warn-border { border-left-color: var(--warn); }
    .st-ok-border { border-left-color: var(--ok); }
    .st-fixed-border { border-left-color: var(--fixed); opacity: 0.92; }
    .finding-meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      margin-bottom: 4px;
    }
    .cat-tag {
      font-size: 12px;
      font-weight: 600;
      color: var(--ink-muted);
    }
    .ev-anchor {
      font-family: var(--ui-mono);
      font-size: 12px;
      color: var(--accent);
    }
    .finding-item p {
      margin: 4px 0 8px;
      max-width: 82ch;
    }
    .remedy-box {
      margin-top: 8px;
      border: 1px solid var(--line);
      border-radius: 6px;
      background: var(--bg);
      padding: 8px 12px;
    }
    .remedy-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 12px;
      color: var(--ink-muted);
      margin-bottom: 4px;
    }
    .remedy-box pre {
      margin: 0;
      overflow-x: auto;
      font-family: var(--ui-mono);
      font-size: 12.5px;
      line-height: 1.45;
    }
    .table-wrap {
      overflow-x: auto;
      max-width: 100%;
      max-block-size: 480px;
      border: 1px solid var(--line);
      border-radius: 6px;
    }
    table {
      width: 100%;
      border-collapse: separate;
      border-spacing: 0;
      font-size: 13.5px;
      font-variant-numeric: tabular-nums;
    }
    th, td {
      text-align: left;
      padding: 9px 12px;
      border-bottom: 1px solid var(--line);
      vertical-align: top;
    }
    thead th {
      position: sticky;
      inset-block-start: 0;
      z-index: 2;
      background: var(--surface);
      font-size: 12px;
      font-weight: 600;
      color: var(--ink-muted);
    }
    tbody tr:last-child th, tbody tr:last-child td { border-bottom: none; }
    tbody th { font-weight: 600; white-space: nowrap; }
    .num { text-align: right; white-space: nowrap; }
    .mono { font-family: var(--ui-mono); font-size: 12.5px; }
    button {
      font-family: inherit;
      font-size: 12.5px;
      padding: 4px 10px;
      border-radius: 5px;
      border: 1px solid var(--line);
      background: var(--surface);
      color: var(--ink);
      cursor: pointer;
    }
    .filter-btn.is-active {
      border-color: var(--accent);
      color: var(--accent);
      font-weight: 600;
    }
    button:focus-visible, .table-wrap:focus-visible, summary:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }
    .healthy-details summary {
      cursor: pointer;
      font-weight: 600;
      padding: 8px 0;
    }
    .healthy-details ul {
      margin: 8px 0 0;
      padding-left: 20px;
      color: var(--ink-muted);
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      border: 0;
    }
    @media (max-width: 680px) {
      body { padding: ${embed ? '4px 0 12px' : '18px 14px 40px'}; }
      .kpi-strip { grid-template-columns: repeat(2, 1fr); }
    }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after { transition: none !important; animation: none !important; }
    }
    @media print {
      :root {
        --bg: #ffffff;
        --surface: #f7f7f7;
        --ink: #000000;
        --ink-muted: #444444;
        --line: #dddddd;
      }
      body { padding: 0; background: #ffffff; color: #000000; }
      .no-print { display: none !important; }
      .finding-item[hidden] { display: block !important; }
      .finding-item, .pipeline-fig, table { break-inside: avoid; }
      .healthy-details > ul { display: block; }
    }
  </style>
</head>
<body>
  <article class="report-shell">
    <header class="top-bar">
      <div class="eyebrow">HARNESS CHECKUP · ${windowNode} · ${generatedAt}</div>
      <div class="top-controls">
        <span class="badge ${overall.cls}"${overallBadge.attr}>${overallBadge.text}</span>
        <div id="lang-toggle" class="lang-switch no-print" role="group" aria-label="Language switch">
          <button type="button" class="lang-opt is-active" data-set-lang="en" aria-pressed="true">EN</button>
          <button type="button" class="lang-opt" data-set-lang="zh" aria-pressed="false">中文</button>
        </div>
        ${embed ? '' : '<button type="button" id="theme-toggle" class="no-print" aria-label="Toggle color theme" data-en="Light / Dark" data-zh="亮色 / 暗色">Light / Dark</button>'}
      </div>
    </header>

    <h1${titleNode.attr}>${titleNode.text}</h1>
    <p class="verdict-lead"${verdictNode.attr}>${verdictNode.text}</p>

    ${kpiHtml}
    ${renderPipelineSvg(data.stages, data.pipelineCaption)}
    ${hostHtml}
    ${findingsHtml}
    ${sessionsHtml}
    ${healthyHtml}
  </article>

  <script>
    (function () {
      var root = document.documentElement;
      var langBtns = document.querySelectorAll('[data-set-lang]');
      function applyLang(lang) {
        var target = lang === 'zh' ? 'zh' : 'en';
        root.setAttribute('data-lang', target);
        root.setAttribute('lang', target === 'zh' ? 'zh-CN' : 'en');
        langBtns.forEach(function (b) {
          var active = b.getAttribute('data-set-lang') === target;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
        document.querySelectorAll('[data-en]').forEach(function (el) {
          var nextText = el.getAttribute(target === 'zh' ? 'data-zh' : 'data-en');
          if (nextText !== null) el.textContent = nextText;
        });
      }
      langBtns.forEach(function (btn) {
        btn.addEventListener('click', function () {
          applyLang(btn.getAttribute('data-set-lang'));
        });
      });

      var themeBtn = document.getElementById('theme-toggle');
      if (themeBtn) {
        themeBtn.addEventListener('click', function () {
          var cur = root.getAttribute('data-theme');
          var sysDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
          var next = cur ? (cur === 'dark' ? 'light' : 'dark') : (sysDark ? 'light' : 'dark');
          root.setAttribute('data-theme', next);
        });
      }

      var filterBtns = document.querySelectorAll('.filter-btn');
      var cards = document.querySelectorAll('.finding-item');
      filterBtns.forEach(function (btn) {
        btn.addEventListener('click', function () {
          var mode = btn.getAttribute('data-filter');
          filterBtns.forEach(function (b) {
            var on = b === btn;
            b.classList.toggle('is-active', on);
            b.setAttribute('aria-pressed', on ? 'true' : 'false');
          });
          cards.forEach(function (c) {
            var st = c.getAttribute('data-state');
            c.hidden = mode !== 'all' && st !== mode;
          });
        });
      });

      document.querySelectorAll('.copy-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var target = document.getElementById(btn.getAttribute('data-copy-target'));
          if (!target || !navigator.clipboard) return;
          navigator.clipboard.writeText(target.textContent || '').then(function () {
            btn.textContent = root.getAttribute('data-lang') === 'zh' ? '已复制' : 'Copied';
            setTimeout(function () {
              btn.textContent = root.getAttribute('data-lang') === 'zh' ? '复制' : 'Copy';
            }, 1200);
          });
        });
      });
    })();
  </script>
</body>
</html>
`;
}

export function tryOpenInBrowser(htmlPath, { dryRun = false } = {}) {
  const abs = path.resolve(htmlPath);
  if (dryRun) return { opened: false, reason: 'dry_run' };
  if (process.platform === 'linux' && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) {
    return { opened: false, reason: 'headless_no_display' };
  }
  try {
    let cmd;
    let args;
    if (process.platform === 'darwin') {
      cmd = 'open';
      args = [abs];
    } else if (process.platform === 'win32') {
      cmd = 'cmd';
      args = ['/c', 'start', '', abs];
    } else {
      cmd = 'xdg-open';
      args = [abs];
    }
    const child = spawn(cmd, args, { detached: true, stdio: 'ignore' });
    child.on('error', () => {});
    child.unref();
    return { opened: true, command: cmd };
  } catch (err) {
    return { opened: false, reason: err.message };
  }
}

export function writeAndOpenReport(data, { outPath, embedOutPath, open = false, dryRunOpen = false } = {}) {
  const resolvedOut = path.resolve(
    outPath || path.join(os.tmpdir(), `harness-checkup-${new Date().toISOString().slice(0, 10)}.html`)
  );
  fs.mkdirSync(path.dirname(resolvedOut), { recursive: true });
  const html = buildReportHtml(data, { embed: false });
  fs.writeFileSync(resolvedOut, html, 'utf8');

  let resolvedEmbed = null;
  if (embedOutPath) {
    resolvedEmbed = path.resolve(embedOutPath);
    fs.mkdirSync(path.dirname(resolvedEmbed), { recursive: true });
    fs.writeFileSync(resolvedEmbed, buildReportHtml(data, { embed: true }), 'utf8');
  }

  const openStatus = open ? tryOpenInBrowser(resolvedOut, { dryRun: dryRunOpen }) : { opened: false, reason: 'not_requested' };
  return {
    ok: true,
    outPath: resolvedOut,
    embedOutPath: resolvedEmbed,
    bytes: Buffer.byteLength(html, 'utf8'),
    ...openStatus,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const cli = parseCliArgs(process.argv.slice(2));
  const inputPath = cli.get('--input', null);
  const rawJson = inputPath ? fs.readFileSync(path.resolve(inputPath), 'utf8') : fs.readFileSync(0, 'utf8');
  const data = JSON.parse(rawJson);
  const res = writeAndOpenReport(data, {
    outPath: cli.get('--out', null),
    embedOutPath: cli.get('--embed-out', null),
    open: cli.has('--open'),
    dryRunOpen: cli.has('--dry-run-open'),
  });
  console.log(JSON.stringify(res, null, 2));
}
