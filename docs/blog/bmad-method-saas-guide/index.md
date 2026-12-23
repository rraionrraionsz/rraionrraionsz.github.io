---
title: 读懂 BMad Method（v7）：AI 敏捷工程框架全景解析与 SaaS 全流程构建实战
description: 基于 docs.bmad-method.org 最新 v7.2.1 官方文档体系，系统拆解 BMad Method 的核心哲学、6+1 专家 Agent、Ticket Tree 工单树、项目上下文理论、自主开发循环与 Founder 商业模块，结合 SaaS 从 0→1 绿地冷启动到 1→N 存量演进的完整剧本讲透它如何真正落地起作用。
section: 博客
cover: covers/bmad-method-saas-guide.webp
order: -11
updated: "2026-12-23"
---

# 读懂 BMad Method（v7）：AI 敏捷工程框架全景解析与 SaaS 全流程构建实战

2026 年 12 月 23 日 · Rraion

> 最近在站内陆续梳理了 [《Loop 与 Graph 的最小实践》](../loop-graph-minimal-practice/index.md)、[《读懂 Harness²、auto-harness 与 Jev 决策层》](../harness2-auto-harness-ops/index.md)、[《读懂 Pi Roam：从终端 Agent 到 Agentic OS》](../pi-roam-agentic-os/index.md)，以及 [Codex](../codex-slash-commands-guide/index.md) 和 [Antigravity（AGY）](../agy-slash-commands-guide/index.md) 的斜杠命令体系。顺着「AI 编码工具之上如何搭建工程化 Harness」这条主线，今天系统拆解开源社区超过 5.7 万星的 **BMad Method**——本文严格对照官方最新 **v7.2.1** 文档站点（[docs.bmad-method.org](https://docs.bmad-method.org/)）与开源仓库（[bmad-code-org/BMAD-METHOD](https://github.com/bmad-code-org/BMAD-METHOD)），前半讲透它的 v7 架构、6+1 专家团队、Ticket Tree 工单树与上下文理论，后半结合一个**从 0→1 到 1→N 演进的 B2B SaaS 示例场景**，讲清楚它在全流程每个环节到底怎样真正起作用。

---

## 导读：为什么做 SaaS 时，我们需要从 Vibe Coding 走向 BMad Method？

用 Claude Code、Codex、Cursor 或 Antigravity 写一个小页面、一段脚本，十几分钟就能跑起来。但只要你动手做一个真正面向付费用户的 **SaaS 产品**——涉及到多租户数据隔离、登录认证与 RBAC 权限、套餐限额与 Stripe 订阅 Webhook 幂等、数据库零停机迁移、以及持续数月的存量演进——单纯靠聊天框里的 Vibe Coding 很快就会撞上四堵墙：

- **隐含假设悄然漂移**：第一轮对话拍板的租户隔离规则，到了第五轮新开聊天窗口时 AI 早就不记得了，顺手写出一套互相打架的查询逻辑。
- **上下文失忆与注意力稀释**：要么毫无书面规格，每次重头口述；要么堆出几千行包罗万象的架构说明，把有限的上下文窗口塞满，结果最关键的红线反而被模型忽略。
- **规格与代码彻底脱节**：PRD、设计稿和任务看板各自躺在不同的文档里，代码改了三轮，没人知道哪份文档还算数。
- **仪式感两极分化**：小改动套重流程让人窒息，大改动直接裸写又导致返工不断。

**BMad Method**（Breakthrough Method for Agile AI-Driven Development）本质上并不是又一个替代 IDE 的新编辑器，而是**铺在 Claude Code / Codex / Cursor / Antigravity 等 AI 编码工具之上的一层「角色化规格与流程 Harness」**。通过一组标准化的开放 Agent Skills，它把软件工程里的「想清楚 → 写下来 → 拆工单 → 编码验证 → 独立审查 → 复盘沉淀」串成一套可按规模伸缩的协作体系。

在展开具体命令前，先记住官方文档（`Why BMad Works This Way`）最反直觉、也最值钱的 **4 条核心原则**：

1. **人类拍板、AI 引导（Facilitation Engine）**：BMad 坚持“Think it through, then build it. You make the calls”。借助共享的引导引擎（`bmad-facilitate`），每位专家 Agent 在对话中按需推荐深层能力，既不把几十个单用途命令一股脑塞爆上下文窗口，也不替你擅自做产品或架构拍板。
2. **工单即唯一真相（The Ticket Is the Spec）**：当规格文档和工程工单分开维护，两者迟早分道扬镳。在 BMad 里，Initiative、Epic、Story 工单本身就是当前层级的单一事实来源；下游所有构建、审查和复盘技能都只以工单为准，只有产品负责人 Sofia 会在更新工单时回读上游简报、PRD 或会议纪要。
3. **随处切入、按需适度（Start Anywhere, Right-Sized）**：BMad 定义的四个活动——**Clarify（厘清意图）**、**Plan（拆解规划）**、**Build and verify（构建验证）**、**Learn and adjust（复盘调优）**——绝不是死板的瀑布流水线。低风险小改动直接跳过所有文档走 `bmad-build`，已有代码库无需先补写历史 PRD，半途需求变更直接切入 Learn and adjust。
4. **一个 Story 对应一个完整端到端能力（One Story, One Capability）**：传统敏捷把一个功能横切成“建表工单 + API 工单 + 前端表单工单”，那是为了协调多名人类开发者不改冲突文件；对 AI 编码代理而言，横向碎片只会隐藏完整业务意图、让审阅者面对一堆无法验证的半成品 Diff。在 BMad 中，一张 Story 就是一个用户肉眼可见、能一次端到端验收的完整能力，内部实现步骤收进该 Story 自己的构建计划文件里。

---

## 一、BMad Method v7 全景拆解：安装、技能体系与 6+1 专家团队

BMad v7 对早期 v4/v6 的架构做了彻底重构：全面拥抱开放的 **Agent Skills** 规范（每个技能是一个包含 `SKILL.md` 的文件夹），引入统一总管 **`bmad`** 与本地覆写机制 `_bmad/custom/`，并把软件交付、创业商业、测试架构、自主循环与自定义工具拆成可按需组合的模块化生态。

![BMad Method v7.2.1 全景架构与模块化生态](fig-bmad-v7-architecture.svg)
*点击图片可放大查看细节*

### 1. 安装方式、前置依赖与多工具目录映射

安装 BMad v7 只需三项通用前置依赖：**Node.js 22+（含 npm）**、**`uv`**（用于运行 `_bmad/scripts/` 下的配置与工单树 Python 辅助脚本）以及 **Git**。官方提供了三条安装通道：

- **官方交互/无头安装器（推荐）**：自动拉齐 `core-tools` 与所选模块依赖，并内置对旧版 v6 项目的安全迁移护栏。

```bash
# 交互式挑选模块与目标 AI 编码工具
npx bmad-method

# 无头模式（适合脚本与团队统一初始化）
npx bmad-method install -m method,founder -t claude-code,codex -y
```

- **Skills CLI 整包安装**：按模块直接安装全套技能（`--skill '*'` 表示选中该模块下全部技能）。

```bash
# 1. 必装：Core Tools（含 bmad 总管、引导引擎、审查、定制等）
npx skills add bmad-code-org/BMAD-METHOD/skills/core-tools --skill '*'

# 2. 软件交付核心：BMad Method（6 位专家 Agent 与构建/审查/复盘工作流）
npx skills add bmad-code-org/BMAD-METHOD/skills/method --skill '*'
```

- **原生 Plugin Marketplace（免 Node.js，均须先装 `bmad-core-tools`，再按需加装 `bmad-method` 等扩展插件）**：

    - **Claude Code**：在会话中先执行 `/plugin marketplace add bmad-code-org/bmad-plugins`，再依次 `/plugin install bmad-core-tools@bmad` 与 `/plugin install bmad-method@bmad`（终端亦可用 `claude plugin install`）；
    - **OpenAI Codex**：先在终端运行 `codex plugin marketplace add bmad-code-org/bmad-plugins` 注册插件市场，再在 Codex CLI 运行 `/plugins`（或打开 Codex App 插件浏览器）安装 `bmad-core-tools` 与 `bmad-method` 等扩展插件，**安装后需新开一个会话生效**；
    - **Antigravity（AGY）**：先克隆插件仓库 `git clone --depth 1 https://github.com/bmad-code-org/bmad-plugins.git`，再执行 `agy plugin install ./bmad-plugins/plugins/bmad` 安装自包含 bundle（含 `core-tools` + `method` + `toolsmith`），或分别安装 `plugins/` 下的单模块目录；
    - **GitHub Copilot CLI / Qwen Code / Cursor**：同样提供对应原生插件市场或目录加载方式（先装 `bmad-core-tools`，再装 `bmad-method` 等可选模块）。

不同 AI 编码工具对应的项目级技能目录如下：

| AI 编码工具 | 技能安装目录 | 常见调用方式 |
| :--- | :--- | :--- |
| **Claude Code** | `.claude/skills/` | `/bmad` 或插件前缀 `/bmad-core-tools:bmad` |
| **Codex / Cursor / Windsurf / Auggie / Amp** | `.agents/skills/` | `$bmad`、`/bmad` 或自然语言直呼 |
| **Antigravity（AGY）** | `.agent/skills/` | `/bmad` 或自然语言对话触发 |
| **Cline / IBM Bob / AdaL** | `.cline/skills/` · `.bob/skills/` · `.adal/skills/` | 按对应工具技能语法或自然语言调用 |

安装完成后，在项目根目录打开你的 AI 编码工具，运行初始化命令确认默认设置（如单仓 `monorepo` / 多仓 `polyrepo`、输出目录 `_bmad-output/` 与设计系统路径）：

```text
/bmad setup
```

随后随时可用 `/bmad status` 核验已安装模块版本、更新提示与运行健康度。

### 2. 核心总管 `bmad`（Chief of Staff）：不用背命令表

v7 中最省心的设计，是把 **The BMad Agent（`bmad`）** 定位为常驻聊天框里的「首席幕僚长（Chief of Staff）」。它随 `core-tools` 默认安装，每次对话都会直接读取你当前仓库里真正安装的模块、模板和活跃工单，而不是背通用文档：

- **不知道下一步该干嘛**：直接问 `/bmad What's next?` 或用大白话说「我有个现成 Web 应用想安全接入 Stripe 计费，先跑哪个技能？」——它会给出最小可行路线。
- **管理安装与模块生命周期**：负责首次 `bmad setup`、健康检查 `bmad status`、旧版 `bmad migrate method`、增删模块，并在删除前预览受影响路径、保留 `_bmad/custom/` 定制。
- **切换活跃工作容器**：当仓库里有多个 Initiative 或独立 Epic 时，用 `/bmad switch active initiative to ...` 切换当前工作目录，确保后续所有 Agent 落盘到正确文件夹。
- **无锁定协同外部技能**：如果你同时在用其他社区技能（例如 `grill-me` 或团队自己的 MCP 工具），`bmad` 也会把它们纳入整体路线建议里一起编排。

### 3. 6 位软件交付专家 Agent 速查表

BMad Method（`method` 模块）内置 6 位性格与职责分明的专家 Agent。你可以直接输入技能 ID 加载角色，再用自然语言对话，完全不需要死记菜单代码：

| 专家角色 | Skill ID | 核心职责 | 典型结构化产物 |
| :--- | :--- | :--- | :--- |
| **Mary**（商业分析师） | `bmad-agent-analyst` | 探索模糊想法、深挖市场/竞品或既有代码库（`bmad-deep-recon`）、写商业论证与 PRFAQ、初始化项目上下文 | Product Brief、PRFAQ、调研报告、`AGENTS.md` |
| **John**（产品经理） | `bmad-agent-pm` | 按需把控产品范围：从轻量原型计划到完整 Initiative/Epic PRD、SRS 规格与发布计划 | `prd-*/prd-*.md`、原型验证计划、Launch Plan |
| **Sofia**（产品负责人） | `bmad-agent-po` | 维护 Ticket Tree：将想法/PRD 拆解为有序 Epic 与原子化 EARS Story、追踪就绪工单、处理中途变更、同步外部看板 | `initiative-*.md`、`epic-*.md`、`tickets.toml`、`story-*.md` |
| **Sally**（UX 设计师） | `bmad-agent-ux-designer` | 定义用户动机、品牌系统、视觉方向、交互流与异常态、支持 Figma/Stitch 双向协同与现有 UI 审计 | `BRAND.md`、`DESIGN.md`、`EXPERIENCE.md`、HTML 交互原型 |
| **Winston**（系统架构师） | `bmad-agent-architect` | 拍板共享技术选型、多租户与鉴权边界、Build-vs-Buy 权衡、数据迁移与安全评审、AI 代理就绪度评估 | `arch-spine-*/`、API/Webhook 契约、ADR、事后复盘 |
| **Amelia**（研发工程师） | `bmad-agent-dev` | 交互式开发（`bmad-build`）、无人值守构建（`bmad-build-auto`）、独立代码审查、代码走查、E2E 测试与史诗复盘 | 源码与测试、本地 Commit、`story-*-plan.md`、`epic-*-retrospective.md` |

### 4. Core Tools 通用利器与可选扩展模块生态

除 6 位核心专家外，`core-tools` 提供了 4 个在任何阶段都能随时召唤的「跨阶段放大器」：

- **`bmad-advanced-elicitation`（深度多视角质询）**：防止你直接接受大模型的第一个平庸草稿。它会并行启动三个独立批判视角（针对弱点的最强视角 + 意料之外的通配视角 + 开放重审视角），支持指定 `pre-mortem`（事前验尸）、`first principles`（第一性原理）、`red team`（红队攻击）、`inversion`（逆向思维）等方法，输出带编号的修订清单供你逐条采纳。
- **`bmad-review`（通用多视角审查）**：可审代码 Diff 也可审文档/规格，内置五大独立透镜——**Adversarial**（找漏掉的边界与故障路径）、**Edge case**（空值/并发/竞态/时区）、**Verification gap**（代码变了但测试兜不住）、**Structure**（文档精简重组）与 **Prose**（文字清晰度润色）。
- **`bmad-party-mode`（多 Agent 圆桌辩论）**：把你已安装的 PM、架构师、UX、研发拉进同一个聊天室里带人设互相交锋，提前把范围、体验和技术债的张力摆上桌面；还内置了 **Code Review Crew**（安全/对抗/边界/工匠/务实 5 视角）与 **Anti-Consensus Club**（打破伪共识 4 视角），支持 `session`（默认单模型多角色快节奏对话）、`subagent`（各自独立查代码）与 `agent-team`（Claude Code 专属持久团队）三种模式。
- **`bmad-customize`（升级无损的本地定制）**：用自然语言就能修改任何技能或 Agent 的团队规则、文档模板、评审深度或外部发布目标，改动统一落盘在 `_bmad/custom/`（团队共享 `.toml` 可提交 Git，个人偏好 `.user.toml` 进 `.gitignore`），升级 BMad 永不覆盖。

在此之上，按业务需要可随时加装官方扩展模块：

| 官方扩展模块 | 核心角色 / 工具 | 覆盖场景 | 安装命令 |
| :--- | :--- | :--- | :--- |
| **Founder** | **Nadia**（`bmad-founder-agent-advisor`） | 创业需求证伪、脚本化财务建模、客户访谈证据、融资与 5 投资人 Pitch Room | `npx skills add bmad-code-org/BMAD-METHOD/skills/founder --skill '*'` |
| **Test Architect（TEA）** | **Murat**（`bmad-tea-*`） | 风险驱动测试策略、可复用 Fixture 自动化、ATDD 红绿模式、需求可追溯与发布质量门禁 | `npx skills add bmad-code-org/bmad-method-test-architecture-enterprise --skill '*'` |
| **BMad Loop** | `bmad-loop` CLI & TUI | 确定性外部编排器，自动按序驱动 Epic 下全部就绪 Story 的无人值守构建、审查与提交 | `uv tool install "bmad-loop[tui] @ git+https://github.com/bmad-code-org/bmad-loop.git"` |
| **Toolsmith** | **Smithy**（`bmad-toolsmith`）+ `bmad-eval` | 通过对话或历史会话日志提炼自定义技能/Agent/组织模块，并用 `bmad-eval` 评测触发率与基线增益 | `npx skills add bmad-code-org/BMAD-METHOD/skills/toolsmith --skill '*'` |
| **Creative** | **Clio**（`bmad-creative-agent-director`） | 基于原声语料库（`voice-bible.md`）与套话黑名单的演讲、长文、演示稿与非代码创意突破 | `npx skills add bmad-code-org/BMAD-METHOD/skills/creative --skill '*'` |
| **Game Dev Studio（GDS）** | GDS（当前 v6.12，v7 即将推出） | Unity / Unreal / Godot / 自定义引擎的游戏设计文档与叙事规划 | 见官方 GDS 文档 |

---

## 二、BMad 的三大工程支柱：三路线、Ticket Tree 三级容器海拔与项目上下文理论

### 1. 三条尺度路线：仪式感严格匹配变更爆炸半径

BMad 官方文档用三个渐进实战示范了「规模分级」（`Walk Through Three Routes`），避免“杀鸡用牛刀”或“裸奔盖大楼”：

| 路线 | 适用规模 | 典型流程 | 官方教程示例耗时 |
| :--- | :--- | :--- | :--- |
| **Quick build** | 单一自包含改动或小工具（单次会话规模参考约 500 行新增或修改代码，不计测试） | 直奔 `bmad-build`（≤ 100 行且 ≤ 5 个简单文件自动走 One-shot 免停顿；更大则走 Full 先审计划） | ~15 分钟 |
| **Product Owner route** | 规则清晰、含数个关联功能的轻量应用/中型特性 | 跳过 PRD/UX/共享架构，直接找 Sofia 建单 Epic 拆几个 Story → 逐个构建 | ~1 小时 |
| **Full route** | 多模块、多角色对齐或核心商业产品（典型 SaaS） | Brief → PRD → UX → 切 Epics → 共享架构 → Epic 1 细化 Story → 构建首轮 Epic → 复盘 | ~2 小时（全流程示例） |

> **极小改动红线**：改个错别字、调一行样式或重命名文案，官方明确建议**根本不用开 BMad 技能**，直接让编码工具改即可。

### 2. Ticket Tree 三级容器海拔、叶工单与 Just-in-Time Epic Inception

当项目跨出单次对话的边界，所有规划文档、工单和构建记录都收纳在项目内的 **`_bmad-output/`**（多仓项目可放在共享父目录或通过 `git config bmad.workspace` 指向统一规划仓），按范围大小划分为 **3 个容器海拔**（Altitude 0 `program-*` / Altitude 1 `initiative-*` / Altitude 2 `epic-*`）与底层的 **叶工单**（`story` / `bug` / `spike`）：

![Ticket Tree 三级容器海拔、叶工单与端到端垂直 Story 原则](fig-ticket-tree-altitudes.svg)
*点击图片可放大查看细节*

```text
_bmad-output/
├── program-<slug>/                    # Altitude 0（可选）：多 Initiative 组合容器
│   ├── program-<slug>.md
│   └── tickets/
│       ├── tickets.toml               # [[initiative]] 按序排列
│       └── initiative-<slug>/         # 嵌套子 Initiative（位于 program-*/tickets/ 下）
├── initiative-<slug>/                 # Altitude 1（亦可作为独立顶层产品级大项）
│   ├── initiative-<slug>.md           # CAP-N 能力、INV-N 全局不变量、OKR-N
│   ├── prd-<slug>/                    # John 产出的 PRD
│   ├── ux-system-<slug>/              # Sally 产出的 DESIGN.md / EXPERIENCE.md
│   ├── arch-spine-<slug>/             # Winston 产出的共享架构与 ADR
│   └── tickets/
│       ├── tickets.toml               # [[epic]] 按构建顺序排列
│       └── epic-<slug>/               # Altitude 2（亦支持独立顶层单 Epic）
│           ├── epic-<slug>.md
│           ├── .memlog.md             # 跨会话记忆日志
│           ├── epic-<slug>-retrospective.md
│           └── tickets/
│               ├── tickets.toml       # [[entry]] Story/Bug/Spike 列表
│               ├── story-<slug>.md    # Refined Story 叶工单（原子化 EARS 验收规格）
│               └── story-<slug>-plan.md  # 本地构建计划与实时状态
└── backlog/                           # 独立叶工单（不依附 Epic 的 Bug / Spike）
```

这套结构里最精妙的机制叫 **Just-in-Time Epic Inception（准时史诗启动）**：

- 当 Sofia 把 Initiative 切成多个 Epic 时，所有后续 Epic 最初都**刻意保持轻薄（`refined: false`）**，只锁定边界和大致顺序，绝不在第一天就把未来三个月的细枝末节全写死。
- 只有当你真正准备开工某一个 Epic 时，Sofia 才对它执行 Epic Inception：补全细化需求，检查是否需要针对该 Epic 补充局部 PRD、UX 交互态或技术设计，再切出带原子化 **EARS 规格**（`WHEN / IF ... shall`）与验证矩阵的 `story-*.md`。
- 如此一来，既守住了全局架构一致性，又彻底规避了传统瀑布文档“刚写完就过时烂尾”的宿命。

### 3. 精简项目上下文理论：为什么臃肿的 `AGENTS.md` 反而害了你？

很多团队用 AI 写代码时，喜欢先生成一份几百行的代码库导览文档塞进 `AGENTS.md`。BMad 在 `The Theory of Project Context` 里给出了非常犀利的工程判断：**AI 读实时源码比读二手文字总结准确得多；冗长的目录树、技术栈介绍和框架默认约定不仅每轮对话白烧 Token，还会稀释模型注意力，把真正要命的约束埋没在背景噪音里。**

因此，`bmad-project-context` 把上下文严格拆成两种生命周期截然不同的载体：

- **执行上下文（`AGENTS.md`，常驻每轮编码）**：只写「删掉这一行就会改变 Agent 行为」的硬核事实——例如配置文件里看不出的真实启动脚本、冻结禁改目录、偏离框架默认值的特殊约定、历史踩坑铁证，以及「禁止 X，改用 Y」的明确禁令；一旦某条格式规范已经进 linter/CI，立刻删掉对应的文字规则。如果证据只支撑 10 行，10 行就是最佳长度。
- **规划上下文（`_bmad-output/`，按需读取）**：产品背景、被否决方案的理由、领域术语与长期路线图，留在 Initiative / Epic 里，规划和审阅时再读，绝不污染每次日常编码的上下文。

---

## 三、核心实战：BMad 在构建 SaaS 全生命周期中如何真正起作用？

空谈框架容易停在概念层。下面我们假设要打造一款典型的 B2B 订阅制 SaaS（例如面向中小团队的工单/工时协作与自动化平台），沿着**从点子验证、0→1 绿地冷启动、批量编码加速，到 1→N 存量接入 Stripe 订阅计费与持续复盘**五个阶段，看看 BMad v7 在每一步是如何把真实工程风险一个个拆掉的。

![BMad 在 SaaS 全生命周期中的 5 阶段实战剧本](fig-saas-lifecycle-playbook.svg)
*点击图片可放大查看细节*

### 阶段 1｜商业验证与定位：先用数据和反方质询证伪，避免造出没人付费的 SaaS

很多技术背景创始人做 SaaS 的头号失败原因不是写不出代码，而是“一拍脑袋写完三个月，上线发现根本算不过来账或没人愿意掏钱”。BMad 的 **Founder 模块（Nadia / `bmad-founder-agent-advisor`）** 正是用来堵住这个源头漏洞的（甚至无需先建代码库，在普通笔记目录里就能启动）：

- **单一商业真相库（`company/`）**：Nadia 把公司现状、客户访谈证据、核心异议和财务数据收拢在 `company.md`、`insights.md`、`objections.md` 与 `numbers/` 下，确保你的商业计划、定价策略、投资人更新永远引用同一套日期可查的真实数字。
- **脚本化精确财务建模（杜绝大模型口算漂移）**：大模型用自然语言估 Runway 或股权稀释极易算错。Nadia 全部通过内置脚本计算并落盘——涵盖公司与个人资金跑道（Runway 与是否 **Default-Alive** 判断）、**SaaS 单位经济模型**（LTV / CAC 与回本周期 Payback）、SAFE/定价轮股权表（`company/numbers/cap-table.json`）以及按月现金流模型（`YYYY-MM-DD-model.csv`）。
- **访谈证据合成与 Pitch Room 实战压测**：把原始客户访谈逐字稿丢给 Nadia，她只统计“客户今天已经在为什么付钱”的硬证据而非客套夸奖；想检验商业闭环漏洞，可直接开启 **The Pitch Room**（基于 `bmad-party-mode`），面对 5 位风格迥异的投资人角色（只看毛利与回本的 Dana、盯执行瓶颈的 Rafael、看壁垒的 Lena、拷问决心的 Grace、专抓流失率与集中度隐患的 Theo）进行高压质询，最尖锐的问题会自动沉淀进 `company/objections.md`。
- **切入产品立项与事前验尸**：商业命题立住后，切回主仓库交给 **Mary（`bmad-agent-analyst`）** 做竞品调研、撰写 Product Brief 或 Amazon 风格的 PRFAQ，并立刻跑一次 **`bmad-advanced-elicitation`（指定 `pre-mortem` 事前验尸视角）**，逼自己提前回答：“假设半年后这个 SaaS 失败了，最可能死在哪三个致命盲区？”

### 阶段 2｜0→1 绿地 SaaS 蓝图冻结：一次性理清多租户、鉴权与计费耦合

SaaS 架构最怕“边写边改底座”——前期没想清楚租户隔离和权限模型，后期加团队协作和按席位计费几乎等于重写半套后端。BMad 在这一步用「4 位专家串联 + 圆桌辩论」把共享边界一次定清：

1. **John（PM）收敛 Initiative PRD**：明确 MVP 到底服务哪类角色、核心价值闭环是什么，以及**同样重要的「明确不做什么」**（比如首版不做 SSO SAML、不做自定义域名、不做多币种结算），把未拍板的风险标成带负责人和日期的待决项。
2. **Sally（UX）锁定设计系统与关键状态**：不是只画静态“正常态”草图，而是产出 **`DESIGN.md`**（色彩对比度、字体、间距与组件 Token）和 **`EXPERIENCE.md`**（注册引导、多租户工作台切换、配额超限升级提示，以及最容易被 AI 漏掉的加载态、空态、权限不足态与报错态），并生成可点击的 HTML 交互原型供确认。
3. **Winston（Architect）拍板共享架构底座（`arch-spine-*`）**：Winston 的原则是“只锁死不统一就会互相碰撞的共享决策，日常实现留给开发会话”。针对 SaaS，他重点帮你权衡并落盘 **ADR（架构决策记录）**：

    - 多租户隔离选 Postgres Row-Level Security（RLS）还是应用层强制 `tenant_id` 中间件？
    - 认证会话、RBAC 角色权限与 API Token 如何分层？
    - 计费 Webhook 幂等键、异步队列重试与数据迁移回滚策略怎么定？
    - 如果产品内置了 AI 功能，还会提前划定模型成本上限、延迟预算与安全护栏。

4. **遇分歧拉 `bmad-party-mode` 圆桌辩论**：比如拿不定主意「MVP 该做单体还是微服务」「计费自研还是接 Stripe」，开一场 Party Mode 让 Winston、John、Amelia 在同一对话里互相挑刺，几分钟就能把隐含权衡摊开。
5. **Sofia（PO）按端到端能力切出有序 Epic，并只细化 Epic 1**：她先吸收（`adopt`）Sally 的 UX 和 Winston 的共享架构，把整个 SaaS 拆成 4 个清晰的垂直能力 Epic——例如：

    - **Epic 1**：账号认证、多租户空间与成员 RBAC 底座；
    - **Epic 2**：核心业务工作流闭环；
    - **Epic 3**：订阅计费、Webhook 同步与套餐限额门禁；
    - **Epic 4**：运营监控、审计日志与自助排障后台。

   接着**仅对 Epic 1 执行 Epic Inception**，写出带 `E01-REQ-xx`、`INV-N` 不变量和 I/O 验证矩阵的原子化 `story-*.md`，而 Epic 2–4 保持轻薄等待后续按需展开。

### 阶段 3｜从骨架定型到自主加速：交互式定范式 + 无人值守跑量产

这是 BMad 在研发提效上最见真章的分水岭——**绝不是一股脑全自动，也不是每行代码都手把手盯盘**，而是清晰的「两段式节奏」：

- **开篇定范式（交互式 `bmad-build`）**：每个新 Epic 的第一张基石 Story（如 `1.1 租户注册、空间隔离与基础权限验证`），坚持在新会话里用交互式 `/bmad-build 1.1`。你在 Checkpoint 1 审阅它写的实现计划，顺手敲定项目代码目录风格、错误码规范、测试写法和 UI 交互手感——因为后续所有 Story 都会直接参照仓库里已有的代码范式。
- **常规量产加速（`bmad-build-auto` + `bmad-loop`）**：一旦仓库范式落稳、剩余 Story 都已由 Sofia 补齐无歧义的 EARS 验收标准，就可以把整批就绪 Story 交给 Amelia 驱动 **`bmad-build-auto`**，或者使用确定性外部编排器 **`bmad-loop`**（CLI/TUI）按序推进。

这套自主循环之所以敢用于严肃 SaaS 工程，全靠下面一整套**刚性安全护栏**（详见官方 `Autonomous Loop Contract`）：

![bmad-build-auto 与 bmad-loop 自主开发循环工程护栏闭环](fig-autonomous-loop-guardrails.svg)
*点击图片可放大查看细节*

- **不自己发明任务，关卡由外层编排执行**：单次 `bmad-build-auto` 只处理明确传入的一份目标——除工单树 Ticket（如 `ticket 2.3`）外，还可接收已有计划文件、意图文件或自由描述，绝不自行挑选下一张工单；**跳过标记为人工步骤的条目，以及执行 `plan_checkpoint`（规划后暂停待审）与 `done_checkpoint`（构建后暂停）两道关卡，均由 Amelia 或外层编排器（如 `bmad-loop`）负责**，`bmad-build-auto` 自身会忽略这两个字段（人工单跑时若想在规划后停顿，可在提示里显式附加 `Halt after planning.`）。
- **硬前置门禁**：编码工具**必须支持阻塞式（blocking）Subagent 调用**，否则 `bmad-build-auto` 立刻停机标 `blocked`（`no subagents`）；当项目处于 Git 版本控制（非 `NO_VCS`）时，开写前还会强制校验干净工作区、当前分支匹配所属 Epic 且仓库元数据可写。
- **独立 Subagent 审查与遗留项记录**：写完代码与单元测试后，会通过阻塞式 Subagent 独立审查 diff——**默认 `quick` 审查深度下运行单名独立审查子代理，仅在 `thorough` 深度时才默认启用四视角并行审查**（Blind Hunter、Edge Case Hunter、Verification Gap Reviewer、Intent Alignment Auditor）；本次引入的问题当场修补重测，若因规划缺陷触发 `bad_plan` 回退且循环超过 **5 轮**仍未收敛则停机 `blocked`；审查顺手发现的历史遗留问题会追加到计划文件头部的 **`deferred` 字段**（而非 `deferred-work.md`），避免污染当前 Diff。
- **仅本地提交，并严格区分 `bmad-build-auto` 与 `bmad-loop` 的结单行为**：在 Git 仓库（非 `NO_VCS`）中通过后，仅在当前 Epic 分支创建规范的**本地 Git Commit**，**永不自动 `git push`**；`bmad-build-auto` 单次常规成功始终停在 **`built`**、从不自行标 `done`（若因意图缺口或检查失败停机为 `blocked`，需人工查看 `blocked_reason`，停机时不保证工作区绝对干净，可能需人工检查清理）。**但使用外层编排器 `bmad-loop` 时需特别注意**：在 v7 票树模式下，`bmad-loop` 默认 `mark_done = "auto"`，会在验证与审查通过后自动将工单标为 `done`；若希望强制人工终审后再结单，需在 `[tickets]` 下配置 `mark_done = "never"`。对于支付、权限等高风险 SaaS Story，仍建议追加独立 `bmad-code-review`（`thorough`）或搭配 `bmad-qa-generate-e2e-tests` / **TEA 模块（Murat）** 的 `bmad-tea-automate`、`bmad-tea-trace` 补齐 API/E2E 回归与发布门禁，确认无误后再由 Sofia 执行 `mark story 1.2 done`。

### 阶段 4｜1→N 存量 SaaS 迭代演进：安全接入高风险特性（如上线 Stripe 订阅计费）

对于已经在线上跑着真实客户的存量 SaaS（Brownfield），最怕 AI 不了解老代码的历史包袱，一改就把老接口或数据表弄崩。BMad 针对存量代码库有一套极克制的演进打法（`Start in an Existing Codebase`）：

1. **先补精简 `AGENTS.md`，绝不补写历史大部头**：先跑一次 `bmad-project-context`（必要时请 Winston 做一次 `agent-readiness` 评估，揪出拖慢 AI 编码的测试慢点或隐蔽冲突），在 `AGENTS.md` 里只记最硬的约束——例如“老版 `/api/v1/billing/*` 不可破坏兼容”“禁止直改历史 `legacy_invoices` 表”“跑集成测试前须启动本地队列容器”。
2. **基于真实源码做增量规划**：假设你要为存量 SaaS 接入 Stripe 订阅计费与套餐配额限制，无需推翻重来：

    - 简单修复或小增强，直接开新会话跑 `bmad-build`（它会先静默扫描现有仓库，主动沿用已有代码模式）；
    - 跨模块的高风险大特性，单独立一个新 Epic：让 John 读完现网代码再补 Epic PRD，Sally 只画新增的定价/账单页与超额拦截状态，Winston 紧贴现网表结构设计 Webhook 幂等表、计费状态机与零停机灰度迁移方案，最后由 Sofia 切出有序 Story。

3. **用 `bmad-customize` 固化团队工程纪律与外部看板同步**：团队可以直接对 `bmad` 说：*“定制 build 技能：凡涉及修改接口必须校验 API 向后兼容，并默认开启 thorough 深度审查”*，规则自动落盘至 `_bmad/custom/` 随 Git 共享给全体成员；如果团队日常用 Jira、Linear、GitHub Issues 或 Notion 协作，还能让 Sofia 执行 `/bmad-agent-po set up the ticket store`，把本地工单树镜像发布到外部看板，同时继续保留仓库内 Markdown 作为编码代理的唯一准确工作源。

### 阶段 5｜每轮 Epic 复盘与组织资产沉淀：让 AI 工程体系越跑越稳

每个 Story 虽然都经过了独立代码审查，但**跨 Story 的隐性退化**（例如三个 Story 各自写了一套相似的鉴权辅助函数、模块悄悄膨胀、整体行为偏离初始 OKR）只有站在整个 Epic 的高度才看得见。

每当一个 Epic 下的所有 Story 达到 `built` / `done` / `dropped` 后，在让 Sofia 关闭 Epic 前，跑一次 **`/bmad-retrospective <epic>`**：

- 它基于客观证据（Epic 规格、所有 Story 与计划、完整合并 Git Diff、以及 `tickets.py trace` 对 `REQ` / `INV` / `OKR` 的逐条核对）做全量端到端检查，凡缺少文件/行号/提交证据的空泛评价直接剔除。
- 给出明确的验收裁决（`accepted` / `accepted-with-open-items` / `rejected`），并提议值得记录的正式 ADR 与后续跟进项（不会擅自改代码或自动建单，一切仍由你拍板）。
- 更长远地，把每轮 SaaS 上线踩过的真实坑点沉淀回 `.memlog.md`、刷新精简版 `AGENTS.md`；当团队沉淀出一套可重复的 SaaS 专属流程（比如“发布前安全与多租户合规核验”或“按合并 PR 自动生成客户更新日志”），甚至可以直接找 **Toolsmith 模块的 Smithy（`bmad-toolsmith`）** 从历史会话日志里把它们封装成团队私有模块，并用 **`bmad-eval`** 量化验证这套技能是否真的稳定跑赢裸模型。

---

## 四、真实 SaaS 团队落地速查：不同场景怎么选路线？

不必每次都从头跑完全套流程。下表总结了 SaaS 研发中最常见的 6 类场景，照着选最轻的安全入口即可：

| SaaS 典型场景 | 推荐起始入口 | 参与角色 / 核心技能 | 关键产物 | 人类拍板与介入点 |
| :--- | :--- | :--- | :--- | :--- |
| **1. 验证新点子与算账** | `/bmad-founder-agent-advisor` | Nadia（Founder）+ Mary（Analyst）+ `bmad-advanced-elicitation` | `company/` 真相库、财务脚本模型、访谈证据、PRFAQ | 确认定价假设、通过/放弃阈值（Kill Criteria） |
| **2. 独立开发者极速试水 MVP** | `/bmad` → Quick / PO route | Sofia（单 Epic）+ Amelia（`bmad-build`） | 轻量 `epic-*.md`、数张 Story、可运行 MVP | 确认核心规则、验收每张 Story 标 `done` |
| **3. 粗原型转正式多租户 SaaS** | `Turn a Prototype into a Product` | Sofia + Sally + Winston + Amelia | 经验笔记、正式 `DESIGN.md` / `arch-spine-*`、受测生产代码 | 决定丢弃或保留原型代码、审核共享安全边界 |
| **4. 存量 SaaS 加 Stripe 计费** | `bmad-project-context` → 独立 Epic | Mary/Winston（读现网）+ Sofia + Amelia + TEA | 精简 `AGENTS.md`、计费 Epic、迁移与 Webhook 幂等方案、E2E | 审阅迁移回滚方案、对高风险 Story 跑 `thorough` 审查 |
| **5. 紧急修复线上生产 Bug** | 新会话直接 `/bmad-build` | Amelia（`bmad-build` + 必要时 `bmad-code-review`） | 根因修复、回归测试、干净本地提交 | 复核 Diff 与复现验证后人工 Push / 发布 |
| **6. 多人团队批量推进成熟 Epic** | 确认范式后启自主循环 | Sofia（审 Story）+ `bmad-build-auto` / `bmad-loop` + 外部看板 | 批量本地提交、`built` 计划报告（含 `deferred` 遗留记录）、史诗复盘 | 按需将 `bmad-loop` 配为 `mark_done = "never"` 保留人工终审、处理 `blocked` 阻断与合并 PR |

---

## 五、客观评估：BMad Method 的边界、成本与避坑建议

任何工程框架都有适用边界，落地 BMad v7 时以下五条实话务必先看清：

1. **宿主能力与上下文纪律是硬门槛**：BMad 的多视角审查与 `bmad-build-auto` 强依赖宿主工具的 **Skills** 与 **阻塞式 Subagent** 能力（无阻塞式 Subagent 时无人值守模式会直接 `blocked`）；同时，一定要听从它的提示——**在规划转构建、Story 切换等关键节点主动开新聊天窗口（Fresh Chat）或做上下文压缩**，让 Agent 从落盘的工单文件冷启动，而不是拖着几万 Token 的旧对话硬撑。
2. **警惕“过度仪式化”的惯性**：看到 6 位专家齐全很容易手痒，连改一个列表排序都要走完 Brief → PRD → UX → 架构。记住 BMad 自己的准则：**能 1 句话改完的小事别开 BMad，能单次 `bmad-build` 解决的别立 Initiative**。
3. **Token 与等待时间成本要按风险分层**：`thorough` 深度审查并行跑 4 个独立透镜、`bmad-party-mode --mode subagent` 消耗约 3 倍 Token，适合核心鉴权、计费和合并 PR 前；日常快速迭代保持默认 `quick` 审查（单名独立审查子代理）即可，把高算力留给高爆炸半径模块。
4. **“无人值守循环”绝不等于“无人验收”，且需区分 `build-auto` 与 `bmad-loop` 结单策略**：`bmad-build-auto` 单次常规成功始终停在 `built`、从不自行标 `done` 也绝不自动 `git push`；但外层编排器 `bmad-loop` 在 v7 票树模式下默认 `mark_done = "auto"`，验证审查通过后会自动结单。若你的 SaaS 团队要求所有工单必须人工终审后再标 `done`，务必在 `[tickets]` 下配置 `mark_done = "never"`；同时留意 `blocked` 停机不保证工作区绝对干净，恢复前须先核查并清理现场。
5. **商业真相库 `company/` 的隐私隔离红线**：如果同时安装了 Founder 模块，Nadia 维护的 `company/` 包含资金跑道、股权表（`cap-table.json`）、投资人名单与客户原始访谈。**若软件仓库是开源或多人可见仓库，务必将 `company/` 放在独立的私有目录，或严格配置 `.gitignore`，切勿误提交到公开仓库。**

---

## 六、5 分钟快速上手清单与延伸阅读

### 场景 A：从零启动一个新 SaaS 项目

```bash
# 1. 初始化项目仓库并安装 BMad Core Tools + Method（可选加装 founder / tea）
mkdir my-saas && cd my-saas && git init && git commit --allow-empty -m "chore: init"
npx bmad-method install -m method,founder -t claude-code,codex -y
```

接着在你的 AI 编码工具中打开该项目，按自然语言推进即可：

```text
/bmad setup
/bmad 我准备做一个面向中小团队的 SaaS，先想验证需求与算清定价和资金跑道，下一步该怎么走？
```

### 场景 B：在已有存量 SaaS 仓库中安全落地

```bash
# 1. 在现有代码库中安装核心交付模块
npx bmad-method install -m method -t claude-code,codex -y
```

在 AI 编码工具中初始化并提炼精简护栏，再直接切入真实需求：

```text
/bmad setup
/bmad-project-context
/bmad 这是一个已上线的存量 SaaS，我们打算安全接入 Stripe 订阅计费与套餐限额，建议走哪条路线？
```

---

### 参考资料与站内延伸阅读

- **官方文档与源码（本文事实基准 · v7.2.1）**：

    - [BMad Method 官方文档站（docs.bmad-method.org）](https://docs.bmad-method.org/)
    - [BMad Method GitHub 仓库（bmad-code-org/BMAD-METHOD）](https://github.com/bmad-code-org/BMAD-METHOD)

- **站内 AI Agent 工程与编码工具系列**：

    - [《读懂 Harness²、auto-harness 与 Jev 决策层》](../harness2-auto-harness-ops/index.md) — 从外围 Harness、回归门禁与轻量决策层看 AI 工程化演进；
    - [《读懂 Pi Roam：从终端 Agent 到 Agentic OS》](../pi-roam-agentic-os/index.md) — 拆解跨进程对象、持久化与隔离的 Agent 运行时底座；
    - [《Loop 与 Graph 的最小实践：150 行纯 Python 搭出可控 AI Agent》](../loop-graph-minimal-practice/index.md) — 理解确定性循环编排与状态图的底层直觉；
    - [《Codex 斜杠命令完全指南》](../codex-slash-commands-guide/index.md) · [《Antigravity（AGY）斜杠命令完全指南》](../agy-slash-commands-guide/index.md) — BMad 技能落地所依托的主流 AI 编码工具速查。
