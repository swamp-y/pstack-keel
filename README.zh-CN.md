<div align="center">

# ⚓ pstack-keel

**让 AI 编程助手在动手前查清影响，在做决定时验证依据，在交付前发现遗漏。**

[![通用技能](https://img.shields.io/badge/通用技能-19_个_Skill-0ea5e9?style=flat-square)](./docs/skills-guide.md)
[![工作流](https://img.shields.io/badge/工作流-3_个_Playbook-14b8a6?style=flat-square)](./docs/skills-guide.md#3-all-3-playbooks-agentsplaybooks)
[![Node](https://img.shields.io/badge/Node-%3E%3D20-339933?style=flat-square)](./docs/getting-started.md)
[![开源协议](https://img.shields.io/badge/开源协议-MIT-eab308?style=flat-square)](./LICENSE)
[![English README](https://img.shields.io/badge/Docs-English-3b82f6?style=flat-square)](./README.md)

[完整安装指南](./docs/getting-started.md) · [技能使用手册](./docs/skills-guide.md) · [使用案例](./docs/use-cases.md) · [与 pstack 协同](./docs/with-pstack.md) · [工程治理模型](./docs/governance.md) · [开源致谢](./ACKNOWLEDGMENTS.md) · [安全声明](./SECURITY.md)

</div>

19 个可组合的工程技能、3 个工作流 Playbook、可移植的 [`engineering.md`](./engineering.md) 决策路由表、[`scripts/doc-refs.mjs`](./scripts/doc-refs.mjs) 文档引用检查脚本，以及可选的 Go L2 护栏范本（`bases/go/` 含 9 个 AST 守卫模板 + 多模块 `bases/check-all-drift.mjs`），覆盖改动影响分析、技术决策校准、多视角代码审查、仓库治理与跨版本发布。核心技能可独立用于支持 Agent Skills 的客户端，也可直接组合接入 [`pstack`](https://github.com/cursor/plugins/tree/main/pstack) / [`pstack-claude`](https://github.com/michael-denyer/pstack-claude) 工作流。

---

## 最值得先试的两个技能

| [`sonar` · 改动影响分析](./skills/sonar/SKILL.md) | [`lighthouse` · 技术决策校准](./skills/lighthouse/SKILL.md) |
| --- | --- |
| **“我只改一个状态枚举，还会影响哪里？”** | **“我们现在真的需要引入消息队列吗？”** |
| 结合 Git 共变历史（`cochange.mjs`）和源码追踪，找出下游调用方、相似并行实现、历史存量数据、后台任务与滚动发布混跑风险。 | 剥离预设前提，核对一手资料与主流方案，按真实负载、项目阶段、运行资源、维护成本和现有架构做权衡。 |
| **产出：** 带 `file:line` 证据的必改影响清单，动手写代码前把隐患摊平。 | **产出：** 适配当前约束的推荐方案、明确代价，以及什么条件下值得升级切换。 |

---

## 从调研到交付的 6 项代表能力

| 技能 | 它帮你解决什么问题 |
| --- | --- |
| **[`teardown`](./skills/teardown/SKILL.md)** | 写代码前先调研成熟开源库与优秀项目源码，按正交切面横评，给出核对过许可证的采用与借鉴清单。 |
| **[`spark`](./skills/spark/SKILL.md)** | 在现有数据、状态和上游契约中找更简单的破局解法，有时调一处上游就能省掉整个下游模块；直接方案已经够好时主动保持安静。 |
| **[`keel`](./skills/keel/SKILL.md)** | 从真实热点代码诊断 6 个维度的架构侵蚀并执行仓库卫生/可移植性巡检，把反复出现的问题沉淀为仓内 `L1–L3` 可执行检查（附可选 [`bases/go/`](./bases/go/README.md) 规则包与 9 个 AST 守卫模板）。 |
| **[`pr-review`](./skills/pr-review/SKILL.md)** | 按改动风险自适应调度 8 种独立审查视角（正确性、架构基线、安全、模块边界、简洁度、测试、UI/UX、关联漏改），附反证核查与契约验收。 |
| **[`airlock`](./skills/airlock/SKILL.md)** | 通过 `airlock.mjs` 守护版本发布单，默认滚动发布 / 显式解锁停机、追踪跨版本 Expand-and-Contract 清理债并核查迁移变更。 |
| **[`transplant`](./skills/transplant/SKILL.md)** | 从旧项目提取不含旧结构的行为档案（`KEEP`/`ADAPT`/`DROP`），再在新上下文按目标项目底座原生重写，避免把旧债一起抄过来。 |

查看全部 19 个技能（8 个自动/后台工程判断与工作流入口 + 11 个显式手动技能）与 3 个 Playbook：前往 **[技能使用手册](./docs/skills-guide.md)**（另含 `curate`、`converge`、`ship`、`script-it`、`debrief`、`folio` 及 5 个后台原则）。

---

## 工作流全景

```mermaid
flowchart LR
    A["1. 改前勘察与校准<br/>sonar · lighthouse<br/>teardown · spark · discuss-first"] --> B["2. 内环编码 (pstack)<br/>poteto-mode · feature-guidance<br/>architect · tdd · arena"]
    B --> C["3. 多视角审查与三契约验收<br/>review-gate -> pr-review R1-R8<br/>PRODUCT / DESIGN / REVIEW"]
    C --> D["4. 受控发布与交付<br/>airlock · ship"]
    E["仓库龙骨与机械护栏<br/>keel · curate · doc-refs · bases/go"] -. "L1-L3 机械防线" .-> B
    C -. "高频审查缺陷升格为 L1-L3" .-> E
    style A fill:#1e3a5f,color:#fff,stroke:#38bdf8
    style B fill:#312e81,color:#fff,stroke:#818cf8
    style C fill:#7c2d12,color:#fff,stroke:#fb923c
    style D fill:#14532d,color:#fff,stroke:#4ade80
    style E fill:#0f172a,color:#e2e8f0,stroke:#2dd4bf,stroke-dasharray: 4 3
```

---

## 一个贯穿案例（示意工作流）

*假设需求是：**给订阅计费系统增加一个 `paused`（暂停）状态**：*

| 阶段 | 技能 | 你实际获得的结果 |
| --- | --- | --- |
| 改动前 | `sonar` | 找出旧版 Worker、账单导出、Webhook、历史订单和前端状态映射等隐性关联 |
| 做决定 | `lighthouse` | 评估现有状态模型是否足以表达暂停，还是确实需要引入独立状态机或队列 |
| 调研先例 | `teardown` | 对比成熟计费库与开源系统如何处理暂停、恢复、账期冻结和重试边界 |
| 优化方案 | `spark` | 检查能否复用已有调度时间戳，省掉一套额外的定时扫描任务 |
| 提交前 | `pr-review` | 发现未同步的下游消费方、缺失的兼容性测试与未实测的运行时假设 |
| 发布前 | `airlock` | 校验发布单前置检查、Expand-and-Contract 滚动顺序及上线后核对清单 |

查看全部 **6 个完整示例**：前往 **[使用案例 (`docs/use-cases.md`)](./docs/use-cases.md)**。

---

## 快速安装

> [!TIP]
> **推荐组合**：先装社区跨端移植版 [`michael-denyer/pstack-claude`](https://github.com/michael-denyer/pstack-claude)（`npx open-pstack`）获得内环写码流程，再安装 `pstack-keel`。核心技能也可不装 `pstack` 独立使用。

需要 **Node.js 20+**（零第三方 npm 依赖；部分辅助脚本视场景需要 `git`、手动 `--online` 联网或 Go 工具链，详见 [完整安装指南](./docs/getting-started.md)）：

**5 秒单装试玩（无需克隆整仓）：**

```bash
# 通过 Skills CLI 全局单装任意一个技能（仅安装 Skill；如需 3 个 Playbook 请使用下方完整安装）
npx skills add -g swamp-y/pstack-keel --skill sonar
npx skills add -g swamp-y/pstack-keel --skill lighthouse
```

**或完整安装全部 19 个技能 + 3 个 Playbook + `engineering.md` + `doc-refs.mjs`（带同名冲突保护与干净卸载）：**

```bash
git clone https://github.com/swamp-y/pstack-keel.git
cd pstack-keel

# 预览将要创建的链接与同名冲突（不修改磁盘）
node scripts/install.mjs --target all --dry-run

# 安装全部 19 个技能、3 个 Playbook、engineering.md 与 doc-refs.mjs（默认跳过已有陌生同名项，不静默覆盖）
node scripts/install.mjs --target all
```

运行仓库内置的规范、链接、单测与安装器归属安全测试：

```bash
node scripts/verify.mjs
```

---

## 文档导航

| 文档 | 内容说明 |
| --- | --- |
| **[完整安装指南 (`docs/getting-started.md`)](./docs/getting-started.md)** | `pstack-claude` 分端装法、复制安装 / 冲突处理 / 卸载、可选生态技能与验证步骤 |
| **[技能使用手册 (`docs/skills-guide.md`)](./docs/skills-guide.md)** | 「我想干 X -> 跑哪个命令」速查表、触发机制区分、脚本完整示例与 3 个 Playbook 说明 |
| **[使用案例 (`docs/use-cases.md`)](./docs/use-cases.md)** | 6 个端到端示意案例，展示真实提示词、链路与预期产出 |
| **[与 `pstack` 协同 (`docs/with-pstack.md`)](./docs/with-pstack.md)** | 内环 vs 外环职责分工、Playbook 扩展锚点校验与独立运行边界 |
| **[工程治理模型 (`docs/governance.md`)](./docs/governance.md)** | 本项目采用的 6 维 × 5 层防线与 `PRODUCT.md` / `DESIGN.md` / `REVIEW.md` 三契约闭环 |

---

## 许可、隐私与致谢

- **开源协议**：MIT（[LICENSE](./LICENSE)）。独立社区项目，与 Cursor、Lauren Tan（`poteto`）或 Michael Denyer 无官方关联，不打包或再分发上游 `pstack` 插件代码。
- **隐私边界**：项目本身零遥测、无作者后端服务器；仓库依赖扫描脚本（`stack.mjs`）**默认离线**（需显式 `--online` 才查询公共注册表）。详见 [SECURITY.md](./SECURITY.md)。
- **开源致谢**：完整逐仓出处、参考标准与推荐独立安装的互补技能清单见 [ACKNOWLEDGMENTS.md](./ACKNOWLEDGMENTS.md)。
