---
title: Antigravity（AGY）斜杠命令完全指南：/plan、/btw、/swarm 分别在什么时候用、有什么用
description: 基于 antigravity.google 官方文档梳理 AGY 全部斜杠命令：按「动手前对齐、委派执行、不打断旁白与会话治理、沉淀定制、CLI 终端操控」五类拆解每个命令的适用时机、真实收益、命令串联与自定义技能扩展。
section: 博客
cover: covers/agy-slash-commands-guide.webp
order: -8
updated: "2026-12-20"
---

# Antigravity（AGY）斜杠命令完全指南：`/plan`、`/btw`、`/swarm` 分别在什么时候用、有什么用

2026 年 12 月 20 日 · Rraion

> 用 Google Antigravity（简称 AGY，涵盖 `agy` CLI、Antigravity App 与各 IDE 扩展）写代码时，最容易被忽略的效率分水岭就在输入框里敲下的那个 **`/`**。很多人只知道直接打字提需求，或者偶尔用过一次 `/plan`，却不清楚 `/grill-me`、`/goal`、`/btw`、`/boost`、`/swarm`、`/compact`、`/learn` 这些命令分别该在什么节点出手。这篇对照 `antigravity.google` 官方实时文档，把 AGY 斜杠命令的**使用时机、核心作用、选型边界与组合拳**一次讲透。

在 AGY 里，斜杠命令并不是简单的“提示词快捷短语”，而是一组**显式切换 Agent 执行机制的开关**：

- 同样一句“重构认证模块”，直接回车会让 Agent 立刻动手改文件；加上 `/plan` 会先强制只读调研、澄清疑问并产出可审阅方案；
- 同样是问一句“那个接口在哪定义的”，直接发会打断正在干活的代理并把问答塞进主上下文；加上 `/btw` 则会拉起一个只读旁白分叉，查完即走、零污染主线；
- 同样是改多模块代码，单代理串行做容易慢或漏测；加上 `/swarm` 就能按模块拆分给命名 Worker 并行施工，并安排独立 `@verifier` 跑测验收。

在 App 或 `agy` CLI 的输入框中键入 `/` 即可唤出模糊检索菜单；更实用的是，**你可以在一条消息开头连续串联多个斜杠命令**（用空格或换行分隔），AGY 会按你输入的顺序依次激活，从第一个非斜杠词开始作为正式任务正文，例如：

```text
/plan /grill-me 给计费系统的 Webhook 重试队列设计一套幂等方案
```

---

## 一、先看决策图与场景速查：遇到什么情况，就敲哪个命令？

不用死记几十个命令名。先把日常开发最常遇到的 5 类分叉记成一张地图：

![AGY 斜杠命令场景决策图：什么时候敲哪个命令？](fig-slash-decision-tree.svg)
*点击图片可放大查看细节*

下面这个速查器整理了 **8 种最高频真实痛点**，点一下你此刻遇到的情况，就能看到最对口的斜杠命令与可直接套用的 Prompt：

<div id="agy-cmd-picker" role="group" aria-label="AGY 斜杠命令场景速查器">
  <div class="agy-head">
    <span class="agy-kicker">场景速查器 · 点选你当前遇到的开发痛点</span>
    <span id="agy-tier" class="agy-tier">全套餐 · App / CLI / 全 IDE 扩展</span>
  </div>
  <div class="agy-tabs" role="group" aria-label="常见开发场景">
    <button type="button" aria-pressed="true">需求模糊 / 怕改坏</button>
    <button type="button" aria-pressed="false">想跑到底别中途停</button>
    <button type="button" aria-pressed="false">中途顺口查个细节</button>
    <button type="button" aria-pressed="false">极难并发 / 算法 Bug</button>
    <button type="button" aria-pressed="false">多模块并行 / 长项目</button>
    <button type="button" aria-pressed="false">页面实测 / 定时回查</button>
    <button type="button" aria-pressed="false">对话太长想瘦身</button>
    <button type="button" aria-pressed="false">刚纠完坑想持久记住</button>
  </div>
  <div class="agy-card" aria-live="polite" aria-atomic="true">
    <div class="agy-cmd-row">
      <code id="agy-cmd" class="agy-cmd">/plan  或  /plan /grill-me</code>
      <button type="button" id="agy-copy" class="agy-copy">复制示例</button>
    </div>
    <div class="agy-meta">
      <div><strong>什么时候用</strong><p id="agy-why"></p></div>
      <div><strong>起什么作用</strong><p id="agy-effect"></p></div>
    </div>
    <pre id="agy-prompt" class="agy-prompt"></pre>
  </div>
</div>

<style>
#agy-cmd-picker{margin:1.35em 0;padding:clamp(14px,2.8vw,24px);border-radius:16px;background:#0a1529;color:#edf4ff;border:1px solid #223659;line-height:1.6}
#agy-cmd-picker .agy-head{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;justify-content:space-between;margin-bottom:12px}
#agy-cmd-picker .agy-kicker{font-size:.82em;color:#9bb2d4}
#agy-cmd-picker .agy-tier{font-size:.78em;font-weight:700;padding:4px 11px;border-radius:999px;background:#132a52;color:#93c5fd;border:1px solid #295299}
#agy-cmd-picker .agy-tabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-bottom:14px}
@media(max-width:720px){#agy-cmd-picker .agy-tabs{grid-template-columns:repeat(2,minmax(0,1fr))}}
#agy-cmd-picker .agy-tabs button{background:#142340;color:#d6e6ff;border:1px solid #2a4068;border-radius:9px;font:inherit;font-size:.83em;font-weight:600;cursor:pointer;min-height:44px;padding:6px 8px;transition:background .15s,border-color .15s}
#agy-cmd-picker .agy-tabs button:hover{border-color:#6895ff}
#agy-cmd-picker .agy-tabs button[aria-pressed=true]{background:#255ef0;color:#fff;border-color:#78a2ff}
#agy-cmd-picker .agy-tabs button:focus-visible,#agy-cmd-picker .agy-copy:focus-visible{outline:2px solid #93c5fd;outline-offset:2px}
#agy-cmd-picker .agy-card{padding:14px 16px;border-radius:12px;background:#101f3a;border:1px solid #253b63}
#agy-cmd-picker .agy-cmd-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}
#agy-cmd-picker .agy-cmd{font-family:Consolas,"SFMono-Regular",Menlo,monospace;font-size:1.08em;font-weight:700;color:#7ef0be;background:#092720;border:1px solid #1d6b52;padding:5px 12px;border-radius:8px}
#agy-cmd-picker .agy-copy{background:#1b3159;color:#dceaff;border:1px solid #35548a;border-radius:8px;font:inherit;font-size:.8em;font-weight:600;padding:6px 12px;cursor:pointer;min-height:36px}
#agy-cmd-picker .agy-copy:hover{background:#234073}
#agy-cmd-picker .agy-meta{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px}
@media(max-width:640px){#agy-cmd-picker .agy-meta{grid-template-columns:1fr}}
#agy-cmd-picker .agy-meta strong{display:block;font-size:.8em;color:#93c5fd;margin-bottom:4px;letter-spacing:.02em}
#agy-cmd-picker .agy-meta p{margin:0;font-size:.9em;color:#e2eeff}
#agy-cmd-picker .agy-prompt{margin:0;padding:11px 13px;border-radius:9px;background:#060c18;border:1px solid #1d2f50;color:#fcd37d;font-family:Consolas,"SFMono-Regular",Menlo,monospace;font-size:.84em;line-height:1.55;white-space:pre-wrap;word-break:break-word}
</style>
<script src="chooser.js" defer></script>

---

## 二、动手前先对齐：`/plan` 与 `/grill-me`

在工程里，最贵的浪费不是“模型写代码慢”，而是“需求有 3 处模糊，模型自己猜了一套实现，改完 18 个文件才发现方向反了”。这一组命令就是专门用来**在动任何代码之前先对齐共识**的。

### 1. `/plan`：先只读探索、再出方案、确认后动手

- **可用端**：Antigravity App、Antigravity CLI、全部 IDE 扩展与 Antigravity IDE（全套餐可用）
- **什么时候用**：
  - 跨多文件重构、升级框架或重构公共接口；
  - 涉及数据库迁移、认证鉴权、权限边界等**高风险改动**；
  - 存在多种可行架构方案，想先审核变更清单与验证步骤再放行。
- **有什么用（4 步机制）**：
  1. **零副作用调研**：先只读代码库、查依赖和调用链，不急着改文件；
  2. **主动澄清分歧**：发现需求缺口或关键取舍时，先发结构化问题向你确认；
  3. **产出 `Implementation Plan` Artifact**：把目标、待改文件清单、核心设计片段与自动化/手工验证方案写成一份结构化计划文档（在 CLI 里随时按 `/artifact` 或 `Ctrl+R` 审阅）；
  4. **确认后按图施工**：等你批准方案（或在 App 中点选继续）后，才真正进入修改与测试阶段，完成后再补充 Walkthrough 总结。
- **实用技巧**：
  - 可以带任务直接跑：`/plan 给所有公开 API 增加基于 Redis 令牌桶的限流中间件`；
  - 也可以直接发裸 `/plan`，让它结合当前工作区和最近上下文发起探索式规划；
  - 在 `agy` CLI 中，除了显式敲 `/plan`，还可以用 `Shift+Tab` 在执行模式之间循环切换（`default` → `accept-edits` → `auto` → `plan`），或在启动时直接用 `agy --mode plan`。

### 2. `/grill-me`：苏格拉底式逐题“拷问”，把隐藏决策挖出来

- **可用端**：App、CLI、IDE 扩展（全套餐可用）
- **什么时候用**：你心里只有一个很短的想法（例如“给书签 API 加限流”），但限流维度、存储介质、触发后的 HTTP 返回码和白名单策略还没想透。
- **有什么用**：
  - 它会**每次只抛一个问题**，并把**自己最推荐的选项排在第一位**，避免一次性甩 12 个问题把你问烦；
  - **绝不问代码库里已经能查到的事**——凡是读文件就能确认的事实它会自己先查完，只把真正需要人拍板的产品与架构取舍留给你；
  - 问答结束对齐共识后，再顺畅进入后续实施。

### 黄金组合拳：`/plan /grill-me <任务>`

遇到特别重要但边界模糊的需求，直接把两个命令串在一起：

```text
/plan /grill-me 重构支付回调处理链路，确保重复通知幂等并支持死信重放
```

Agent 会先按 `/grill-me` 的节奏逐题把关键约束对齐，再把确认下来的决策写进 `/plan` 的 `Implementation Plan` 供你最终签字放行，返工率几乎能压到零。

---

## 三、把重活交出去：委派、长跑与多智能体编排

当任务超出“一问一答改几个文件”的体量，AGY 提供了一整套按**任务深度、任务广度和时间跨度**精细分层的斜杠命令。很多人最容易混淆 `/goal`、`/boost`、`/swarm`、`/teamwork` 和 `/run-workflow`，先把它们摆到一张图里看清边界：

![委派与多智能体命令对比：别把杀鸡牛刀用反](fig-multiagent-matrix.svg)
*点击图片可放大查看细节*

| 命令 | 核心定位 | 什么时候用 | 内部协作与验证机制 | 可用端 / 套餐 |
| :--- | :--- | :--- | :--- | :--- |
| **`/goal`** | 单代理长跑闭环 | 通宵迁移、全量修红灯单测等需要一路跑通、不中途汇报停顿的任务 | 只要尚未提供覆盖全部交付项的实测证据，系统会拦截提前结束并要求继续自检修复；无固定步数上限 | App / CLI / IDE 扩展 · **全套餐** |
| **`/boost`** | 深而不宽的硬骨头 | 并发竞态、偶发死锁、核心算法优化、强耦合疑难重构 | 编排器驱动多轮深度推理闭环：实现 → 挑刺代理反证击穿 → 修复 → 实跑复测 | App / CLI / IDE 扩展 · **付费套餐** |
| **`/swarm`** | 宽而可拆的并行任务 | 可干净拆分到多个独立文件、子包、测试套件或调研维度的广度任务 | 协调者把子任务分给命名 Worker 在共享消息板协作并行，并由独立 `@verifier` 审查 diff 与跑测（CLI 按 `/swarm board` 或 `Alt+S` 看实时看板） | App / CLI / Web · **全套餐** |
| **`/teamwork`** | 跨小时/跨天长项目 | 仓库级大迁移、复杂系统仿真、深度专题研究等多里程碑战役 | 前置需求采访 + 独立项目目录 + `Critic` / `Challenger` / `Auditor` 多重里程碑审计门禁 | App / CLI / IDE 扩展 · **付费套餐** |
| **`/run-workflow`** | 可编程编排脚本 | 批量扫模块、分阶段固定管线、多视角审校再聚合等“编排逻辑本身就是代码”的场景 | 编写并执行 Python 工作流脚本，通过 `agent` / `parallel` / `pipeline` / `phase` 原语精确编排与汇总 | App / CLI · **全套餐** |
| **`/browser`** | 真实浏览器实测 | 打开本地页面验渲染、表单交互、控制台报错排查与视觉截图验收 | 委派浏览器子代理在 App 内置浏览器或 CLI 的 Chrome DevTools 中真实操作与截屏验证 | App / CLI / IDE 扩展 · **全套餐** |
| **`/schedule`** | 会话内非阻塞定时 | “10 分钟后检查 staging 部署是否成功”“每周一到五 9 点汇总待审 PR” | 调用内置定时/Cron 工具注册后台唤醒任务后立即释放对话，绝不用阻塞的 `sleep` 死等；注意它属于当前会话，跨会话常驻任务应改用 App/Web 的 `/automation` 或 Sidecar | App / CLI / IDE 扩展 · **全套餐** |

**一句话选型口诀**：

- 日常小改动 → **直接对话**，别加任何重型命令；
- 单个目标怕它半路停下来问“还要继续吗” → **`/goal`**（务必写清可验证的验收标准，如“直到 `pytest` 全绿”）；
- 问题难到单轮想不透（深） → **`/boost`**；
- 工作拆得开、多路能同时干（宽） → **`/swarm`**；
- 跨越好几个小时甚至多天的系统工程 → **`/teamwork`**；
- 想把扇出、汇总、过滤写成可复用代码管线 → **`/run-workflow`**。

---

## 四、不打断主线与会话治理：`/btw`、`/compact`、`/diff`、`/fork`

长时间和 Agent 结对开发时，最影响心流的往往不是写代码本身，而是“上下文越来越胖”“想插嘴问个小事又怕打乱它”“改坏了想退回两轮前”。这组命令专门治这类痛点：

| 命令 | 什么时候用 | 有什么用（核心机制） | 可用端 |
| :--- | :--- | :--- | :--- |
| **`/btw <问题>`** | 主代理正在跑长任务，你顺口想查一个文件位置、字段名或刚才的决策 | **神级效率命令**：基于当前对话历史开一个**只读旁白分叉**。它能读文件搜代码核实答案，完全不打断主任务，且答完后**不会写回主对话历史**，不增加后续每一轮的上下文成本 | App / CLI / IDE 扩展 |
| **`/compact [新指令]`** | 刚做完一大轮代码调研或里程碑，对话变长、想腾出上下文窗口再做下一步 | 把前序对话压缩成结构化检查点，保留关键决策、路径、报错修复、Artifact 与运行中的后台任务，且不修改工作区文件。发裸 `/compact` 压完即停；发 `/compact 保留接口结论，开始写单测` 则压完立刻续跑 | App / CLI |
| **`/context`** | 感觉回答变慢或想确认是否接近自动压缩阈值 | 可视化展示当前会话的上下文窗口占用明细 | CLI |
| **`/diff`** | 想快速复核 Agent 本轮改动、工作区变更或历史提交 | 打开交互式 Diff 查看器，按轮次或提交逐项检视代码变动 | CLI |
| **`/artifact`**（`Ctrl+R`） | `/plan` 出计划、`/learn` 出提案或交付 Walkthrough 后想细看 | 打开 Artifact 审阅面板 | CLI |
| **`/fork`**（别名 `/branch`） | 做到一半想试一条高风险替代方案，又不想弄脏当前对话 | 把当前会话分叉成一条新的平行会话（支持指定跨项目） | App / CLI |
| **`/rewind`**（别名 `/undo`） | 某几轮指令带偏了方向，想回到之前的对话节点 | 将会话历史回退到早先的某一条消息；在 CLI 空输入时连按两次 `Esc` 也能快速进回溯模式 | CLI |
| **`/resume`**（`/switch`） | 隔天回来接着做昨天的任务 | 打开历史会话选择器，按时间或工作区检索并恢复旧会话 | CLI |
| **`/agents`** / **`/tasks`** | 并行跑了多个子代理或后台命令，想看实时日志和状态 | 分别打开子代理管理面板与后台任务日志面板 | CLI |

> **关于 `/btw` 的一个实用提醒**：官方文档明确提到，`/btw` 的“只读”是施加在模型上的指令约束，底层仍复用主会话的权限和沙箱设置，并非另起一层独立隔离沙箱——所以别在 `/btw` 里顺手写“帮我顺便改下这个拼写”，除非你真想让它改。

---

## 五、越用越懂你：`/learn`、自定义 `/<skill-name>` 与 CLI 操控全景

把跨端工作流命令、CLI 专属控制台命令以及本地自定义技能放到一起，就能看清 AGY 斜杠体系完整的三层设计：

![AGY 斜杠命令三层全景：跨端工作流 × CLI 操控 × 自定义扩展](fig-slash-taxonomy.svg)
*点击图片可放大查看细节*

### 1. `/learn`：把“这次踩过的坑”变成“以后永远不犯的规矩”

- **什么时候用**：你刚花了一番功夫纠正 Agent（比如“不对，这个项目必须用 `pnpm`”“别动生成目录”“部署前必须跑 `mkdocs build --strict`”），或者刚一起摸通一套复杂环境配置。
- **有什么用**：
  - 自动回溯本轮对话里的显式纠偏与排错拐点，提炼根因；
  - 自动判断应该存成 **Rule**（长期硬约束/红线）还是 **Skill**（可复用多步 SOP）；
  - 优先更新已有规则/技能而不是无脑新建重复文件；
  - **先输出提案 Artifact 等你审批**，绝不私自修改配置文件。

### 2. 把自己的 SOP 变成 `/<skill-name>` 自定义斜杠命令

不需要写插件脚手架，只要在仓库 `.agents/skills/<技能名>/SKILL.md`（或全局 `~/.gemini/config/skills/`、已安装插件）里放好一个标准 Skill，它就会**自动出现在 `/` 菜单里，直接通过 `/<技能名>` 触发**（插件技能同样直接用 `/<skill-name>`，无需加插件前缀；自定义技能无法覆盖内置系统命令或 `/plugin`）。

- 改完本地 `SKILL.md` 后，在 CLI 里敲 **`/skills reload`** 就能热重载；
- 如果某个内部辅助 Skill 只想让 Agent 按需自动发现、不想占满 `/` 补全菜单，只需在 `SKILL.md` 头部加上：

```yaml
---
name: internal-helper
description: 代码生成阶段统一格式化错误码。
disable-slash-command: true
---
```

- 在自动化脚本里使用无头模式 `agy -p "..."` 时，如果用户入参可能恰好以 `/` 开头（例如文件路径 `/etc/nginx/conf.d`），可以加上 **`--disable-slash-commands`**（或在 `settings.json` 配 `"disableSlashCommands": true`），防止无头模式误把它当成斜杠命令展开。

### 3. `agy` CLI 高频终端控制命令速查

除跨端工作流外，`agy` CLI 在终端里还内置了一套很顺手的控制命令，日常高频使用的主要有这些：

| 分类 | 命令 | 什么时候用 / 有什么用 |
| :--- | :--- | :--- |
| **模型与推理** | `/model` | 切换默认模型；更巧的是支持 **`/model <模型名> <任务>`** 单次临时切模型，跑完不改默认配置 |
| | `/effort [level]` | 按需调节当前模型的推理深度（`low` 到 `max`），简单改文案省时间，复杂架构开高档 |
| | `/thinking [on\|off]` | 控制是否在终端实时展开并保留模型的思考过程 |
| **权限与配置** | `/permissions` / `/config` | 交互式管理文件/命令/网络放行规则与 `settings.json` 配置（含沙箱、自动审批与通知） |
| | `/hooks` / `/mcp` / `/plugin` | 分别查看生命周期脚本钩子、管理 MCP 服务器、安装/启停插件市场扩展 |
| | `/migrate-agent-settings` | 从 Claude Code、Codex、Cursor、Gemini CLI 一键扫描并迁移 MCP、Skills、规则和子代理到 AGY 插件 |
| **会话与效率** | `/copy [n\|btw]` | 快速复制最近一条回复、倒数第 `n` 条回复，或刚查完的 `/btw` 旁白结果 |
| | `/clear`（`/new`） / `/rename` | 清空当前终端上下文开启新话题，或给会话重命名方便日后 `/resume` |
| | `/voice`（`/record`） | 在终端里用语音实时对话（`/voice live`）或语音转文字听写 Prompt（`/voice dictate`） |
| | `/add-dir <path>` / `/open <path>` | 动态把额外目录加入当前工作区，或用系统默认编辑器直接打开指定路径 |
| **配额与外观** | `/usage`（`/quota`） / `/credits` | 查看当前套餐模型配额与（个人账号）AI 额度余额 |
| | `/theme` / `/statusline` / `/title` | 切换配色方案、自定义底部状态栏与终端窗口标题 |
| | `/antigravity-guide` / `/changelog` | 直接查官方实时文档问答，或在终端里浏览最新 CLI 更新日志 |

> **版本避坑提示**：老文章里偶尔能看到 `/codesearch`（别名 `/cs`、`/search`），该命令在当前 Antigravity CLI 中**已经移除**；现在需要查代码直接向 Agent 提问（或配合 `/btw`）即可。另外 `/generative_ui` 与 `/mcp-app-development` 属于 **Antigravity App** 专属，`/automation` 属于 **App / Web** 专属，在纯 CLI 里不可用。

---

## 六、5 套高频实战组合拳与 4 条避坑原则

单个命令记起来简单，真正提效的是把它们按工程节奏串成习惯：

1. **高风险重构标准流**：`/plan /grill-me <需求>`（先采访再出计划）→ 审阅通过执行 → `/diff` 逐项检视改动 → `/learn` 把这次踩到的规范沉淀成项目 Rule。
2. **通宵迁移 / 全量修测试**：`/goal <带明确命令验证标准的任务>` → 跑起来后想确认某个细节就敲 `/btw <问题>`，不打断也不污染主线。
3. **多模块并行冲刺**：先用 `/plan` 切清模块归属与验收口径 → 再起 `/swarm <任务>` 并行施工，CLI 按 `Alt+S` 盯实时消息板，等 `@verifier` 验收通过后收尾。
4. **长会话丝滑换阶段**：前期调研结束、准备正式编码前，敲 `/context` 看一眼窗口占用，直接发 `/compact 保留架构结论，现在按计划实现第 1 阶段`，清掉冗余日志继续冲。
5. **发布后自动守望与验收**：用 `/schedule in 10 minutes 检查 CI 与线上接口状态` 做非阻塞回查，上线后再用 `/browser 打开目标页验证渲染与报错并截图`。

### 最后留 4 条避坑底线

- **别拿重型编排干轻活**：改一个函数、修一个文案，直接发普通消息最快；盲目上 `/boost` 或 `/teamwork` 只会平白多花几倍时间和额度。
- **`/goal` 一定要写“可证伪的完成证据”**：写“帮我优化一下代码”会让目标模式失去收口标准；改成“修复 `tests/auth` 下全部失败用例，确保 `pytest` 与 `ruff check` 全部退出码为 0”效果立竿见影。
- **善用 `/compact` 主动换挡，别等爆窗被动压缩**：阶段切换点手动压缩并指明“要保留什么”，远比塞满上下文后的被动摘要精准。
- **每次纠正完顺手补一句 `/learn`**：这也是前面几篇一直在强调的 [Harness 持续演进](../harness2-auto-harness-ops/index.md)——把一次性口头纠偏沉淀进仓库的 Rules 与 Skills，Agent 才会真的越用越趁手。

---

### 参考资料
- Antigravity 官方文档 · 斜杠命令总览：[https://antigravity.google/docs/slash-commands](https://antigravity.google/docs/slash-commands)
- Antigravity 官方文档 · `/plan` 指南：[https://antigravity.google/docs/plan](https://antigravity.google/docs/plan)
- Antigravity 官方文档 · CLI 命令与快捷键全量参考：[https://antigravity.google/docs/cli/reference](https://antigravity.google/docs/cli/reference)
- Antigravity 官方文档 · `/swarm` 与多代理选型对比：[https://antigravity.google/docs/swarm](https://antigravity.google/docs/swarm)
- Antigravity 官方文档 · 速查表：[https://antigravity.google/docs/cheatsheet](https://antigravity.google/docs/cheatsheet)
- 本站关联阅读：[Loop 与 Graph 的最小实践：不用重框架，150 行纯 Python 搭出可控 AI Agent](../loop-graph-minimal-practice/index.md) · [读懂 Harness²、auto-harness 与 Jev 决策层](../harness2-auto-harness-ops/index.md)
