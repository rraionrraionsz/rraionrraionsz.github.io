---
title: Pi 指南 11：内核解剖——JSONL 会话树、消息类型与压缩算法
description: 深入 Pi 的底层数据引擎：拆解追加式 JSONL 树状会话格式、AgentMessage 消息类型体系，以及自动压缩与分支摘要核心算法。
section: 博客
cover: covers/pi-11-session-internals.webp
order: 11
updated: "2026-12-20"
in_collection: pi-guide
stage: 内核解剖
---

# Pi 指南 11：内核解剖——JSONL 会话树、消息类型与压缩算法

2026 年 12 月 20 日 · Rraion · 《Pi 终端 AI 智能体完全指南》第 11 / 12 篇

> **本篇定位**：面向希望读懂 Pi 底层持久化机制、编写会话分析脚本、开发高级压缩/状态扩展或集成 SDK 的开发者与深度用户。
> **对应官方文档**：[Session File Format](https://docs.pi.dev/latest/session-format) · [Message Types](https://docs.pi.dev/latest/message-types) · [Compaction Reference](https://docs.pi.dev/latest/compaction)
> **系列导航**：[上一篇：自动化、SDK 与 Codemode](../pi-10-automation-sdk/index.md) · [返回总路线图（第 1 篇）](../pi-01-quickstart/index.md) · [下一篇：协议参考手册——JSON 事件流与 RPC](../pi-12-protocols-rpc/index.md)

---

## 本篇导读

在 [第 3 篇：模型、Provider 认证与树状会话管理](../pi-03-models-sessions/index.md) 里，我们已经体验过 `/tree` 原地切分支、`/compact` 瘦身上下文和 `/resume` 秒级恢复现场。但在幕后，Pi 是怎样只凭**一个纯文本文件**就撑起分支回溯、无损压缩、跨版本兼容和精确计费的？

先用两个生活化的比喻，把 Pi 内核最核心的设计哲学讲透：

1. **为什么用追加式 JSONL 存树状对话？——“银行流水账本 + Git 提交树”**
   传统聊天工具保存历史，往往像在草稿纸上写字：想回退就用橡皮擦掉，想另试一条思路就得新建一份文件。如果中途断电或崩溃，整份 JSON 文件甚至可能写坏。
   Pi 的做法完全不同：它的会话文件就像一本**只准在末尾新记一笔、绝不撕页涂改的银行流水账本**（Append-only JSONL，每行一个独立 JSON 对象）。与此同时，每一笔新流水都记着“我的上一笔编号是谁（`parentId`）”，就像 **Git 提交树**一样。这样一来，哪怕你在对话中途回到 10 轮以前另辟蹊径，也无需复制或新建文件，只需在末尾追加一行、把 `parentId` 指向那个历史节点即可原地长出新分支；流式读取、崩溃恢复和任意时刻回溯都变得轻而易举。

2. **为什么压缩上下文却绝不删除历史原文？——“账本结转摘要单 + 书签折叠”**
   大模型上下文窗口有限，聊久了一定会满。但 Pi 认为**“磁盘存什么”和“这一轮发给大模型看什么”必须是两码事**。
   当上下文快要触顶时，Pi 不会把旧记录从账本里剪掉，而是往文件末尾追加一张**阶段结转摘要单（`compaction` 条目）**，并在上面标好一张书签（`firstKeptEntryId`）：下次向大模型发起请求时，引擎只把“最新结转摘要 + 书签之后的近期流水”拼成上下文发出去；而书签之前的所有原始对话、工具输出和计费凭据依然稳稳躺在文件里。类似地，哪怕是纠正溢出错误时使用的 `context_edit`，也只是贴上一张“只对未来模型视图生效的遮蔽便签”，原始账目一字不改。因此，**历史审计、导出记录、总账核算、扩展检索以及切换回压缩前的旧分支，全都完整无损**。

**学完本篇，你将掌握：**

- Pi 会话文件的目录编码规则、安全删除方式、v1→v3 自动迁移机制，以及全部 **12 种 JSONL 条目类型**的精确字段定义。
- 活跃上下文的**三阶段重建管线**（`buildContextEntries` → `buildSessionProjection` → `buildSessionContext`），以及如何用十几行脚本自行解析会话树。
- 贯穿 SDK、事件流、RPC 与持久化层的 **`AgentMessage` 消息类型体系**（内容块、计费结构 `Usage`、4 种基础消息与 4 种 Coding-Agent 扩展角色）。
- **自动压缩与分支摘要核心算法**：触发阈值公式、切分点铁律、超长单轮拆分、溢出恢复精确时序、累积文件追踪、扩展拦截钩子以及按模型覆盖参数（`modelOverrides`）。

---

## 一、JSONL 会话文件：追加式存储与树状拓扑

Pi 将每次会话保存为一份 **JSONL（JSON Lines）** 文件：每一行都是一个独立的 JSON 对象，且必含 `type` 字段。所有对话与状态条目通过 `id` 和 `parentId` 串成一棵树，无需新建文件即可实现原地分叉。如果你希望在代码中以编程方式创建会话、持久化条目或操作树节点，可参考 [第 10 篇：自动化、SDK 与 Codemode](../pi-10-automation-sdk/index.md) 中的 `SessionManager` API。

### 1.1 存储路径、命名编码与安全删除

所有会话文件默认按工作目录分组存放在以下路径中：

```text
~/.pi/agent/sessions/--<path>--/<timestamp>_<session-id>.jsonl
```

各组成部分的生成规则如下：

- **`<path>`（目录路径编码）**：Pi 会先去掉工作目录开头的路径分隔符，再将路径中的 `/`、`\` 和 `:` 统一替换为 `-`。例如，`/Users/alice/projects/demo` 会编码成 `--Users-alice-projects-demo--`，Windows 路径 `C:\work\demo` 则变为 `--C--work-demo--`。
- **`<timestamp>`**：会话创建时间戳。
- **`<session-id>`**：默认是随机生成的 UUID；调用方也可以通过 SDK 或 CLI 参数 `--session-id` 传入自定义 ID。

**删除会话有两种方式：**

1. **手动删除文件**：直接删除 `~/.pi/agent/sessions/` 下对应的 `.jsonl` 文件即可。
2. **交互式安全删除**：在 Pi 终端内运行 `/resume` 打开会话选择器，选中目标会话后按 `Ctrl+D` 并确认。若系统安装了 `trash` 命令行工具，Pi 会优先将其移入回收站，避免误删后无法挽回。

### 1.2 版本演进（v1 → v3）与自动迁移

会话文件首行的元数据头中包含 `version` 字段，用于标识格式版本：

| 版本 | 关键变化 | 兼容策略 |
|---:|---|---|
| **Version 1** | 早期纯线性条目序列（尚无树结构） | 加载时自动迁移至最新版本 |
| **Version 2** | 引入 `id` / `parentId` 链接，正式支持原地树状分叉 | 加载时自动迁移至最新版本 |
| **Version 3** | 统一扩展体系，将旧版 `hookMessage` 角色重命名为 `custom` | 当前现行版本 |

你不需要手工转换任何历史会话——Pi 在加载旧版文件时会自动将其无痛升级到 **v3**。

### 1.3 源码模块与时间戳双轨约定

如果想对照 TypeScript 定义深入核查或直接复用类型，可查看 [pi 仓库](https://github.com/earendil-works/pi) 中的以下核心源文件（在自己项目的依赖中则位于 `node_modules/@earendil-works/pi-coding-agent/dist/` 与 `node_modules/@earendil-works/pi-ai/dist/`）：

- [`packages/coding-agent/src/core/session-manager.ts`](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/src/core/session-manager.ts)：会话条目类型定义与 `SessionManager` 实现。
- [`packages/coding-agent/src/core/messages.ts`](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/src/core/messages.ts)：Coding-Agent 扩展消息类型。
- [`packages/ai/src/types.ts`](https://github.com/earendil-works/pi/blob/main/packages/ai/src/types.ts)：面向 Provider 的基础消息与内容块类型。
- [`packages/agent/src/types.ts`](https://github.com/earendil-works/pi/blob/main/packages/agent/src/types.ts)：可扩展的 `AgentMessage` 联合类型。

> **避坑提醒——双时间戳格式**：写解析脚本时请特别区分两层 `timestamp`！
> - **外层会话条目（Session Entry）的 `timestamp`**：**ISO 8601 字符串**（例如 `"2024-12-03T14:00:01.000Z"`）。
> - **内层嵌套消息（`AgentMessage`）的 `timestamp`**：**Unix 毫秒级时间戳整数**（例如 `1733234401000`）。

### 1.4 通用基类：SessionEntryBase

除了首行的会话头（`SessionHeader`）之外，JSONL 中的每一行条目都继承自 `SessionEntryBase`：

```typescript
interface SessionEntryBase {
  type: string;
  id: string;              // 通常为 8 位十六进制短 ID；冲突或特殊场景下可能回退为完整 UUID
  parentId: string | null; // 父节点 ID（根节点为 null）
  timestamp: string;       // ISO 8601 时间戳字符串
}
```

### 1.5 全部 12 种会话条目（Entry Types）全景解析

在逐个展开 JSON 示例之前，先通过下面这张速览表建立全局地图——重点留意每种条目**是否挂在树上**、**是否送入 LLM 上下文**以及**是否计入费用统计**：

| `type` 值 | TypeScript 类型 | 在树中 | 送入 LLM 上下文 | 核心职责 |
|---|---|:---:|:---:|---|
| `session` | `SessionHeader` | 否 | 否 | 文件首行元数据（版本、ID、工作目录、父会话路径） |
| `message` | `SessionMessageEntry` | 是 | 是 | 承载系统/用户/助手/工具结果等 `AgentMessage` |
| `model_change` | `ModelChangeEntry` | 是 | 否（决定路由） | 记录中途切换的模型（含虚拟模型） |
| `thinking_level_change` | `ThinkingLevelChangeEntry` | 是 | 否（决定参数） | 记录中途切换的推理/思考深度 |
| `usage` | `UsageEntry` | 是（树视图隐藏） | 否 | 记录非助手消息的模型用量（如缓存预热），计入总账 |
| `compaction` | `CompactionEntry` | 是 | 是（转为摘要+系统快照） | 上下文压缩检查点与早期历史摘要 |
| `context_edit` | `ContextEditEntry` | 是 | 否（修改投影视图） | 追加式编辑或省略某条历史上下文条目 |
| `branch_summary` | `BranchSummaryEntry` | 是 | 是（转为分支摘要） | `/tree` 切分支时对废弃路径的摘要 |
| `custom` | `CustomEntry` | 是 | 否 | 扩展私有状态持久化（如虚拟模型路由状态） |
| `custom_message` | `CustomMessageEntry` | 是 | 是（转为 user 文本/图文） | 扩展注入的上下文消息 |
| `label` | `LabelEntry` | 是 | 否 | 用户给指定条目打的书签/标签 |
| `session_info` | `SessionInfoEntry` | 是 | 否 | 会话显示名称等元数据 |

下面逐一拆解全部 12 种条目的结构与细节。

#### 1. `SessionHeader`（`type: "session"`）

固定出现在 JSONL 文件**第一行**。它只存放文件级元数据，**不属于会话树**，因此没有 `parentId` 字段（其中的 `id` 是整个会话的 ID，而非节点 ID）：

```json
{"type":"session","version":3,"id":"uuid","timestamp":"2024-12-03T14:00:00.000Z","cwd":"/path/to/project"}
```

如果该会话是通过 `/fork`、`/clone` 或 SDK 的 `newSession({ parentSession })` 从另一份会话派生而来，头部还会多出 `parentSession` 字段指向源文件路径：

```json
{"type":"session","version":3,"id":"uuid","timestamp":"2024-12-03T14:00:00.000Z","cwd":"/path/to/project","parentSession":"/path/to/original/session.jsonl"}
```

#### 2. `SessionMessageEntry`（`type: "message"`）

对话的主体，其 `message` 字段包裹一个完整的 `AgentMessage`（具体结构见第二节）。

这里有一个非常精巧的内核设计——**系统提示词与工具列表的增量重放机制**：Pi 并没有单独设计一种“prompt 状态条目”，而是直接通过 `role: "system"` 的消息条目记录提示词与工具装载状态：

- 会话的**第一次请求**会持久化一条完整的系统消息，包含全部提示词分段（`sections`）与初始工具声明（`toolsAdded`）。
- 此后如果提示词段落或可用工具发生变化（例如动态加载了某个 Skill 或禁用了某个工具），Pi 会追加新的系统消息作为增量补丁：按段落名更新 `sections`（值为 `null` 表示删除该段落），并用 `toolsAdded` / `toolsRemoved` 列出增删的工具。
- 按顺序重放路径上的所有系统消息，就能精确还原任意时刻的提示词与工具列表！对于早期尚未引入系统消息的老会话（开头没有 leading system message），首次请求同样会在后续补发当前完整提示词，重放逻辑完全一致。

```json
{"type":"message","id":"a0b1c2d3","parentId":null,"timestamp":"2024-12-03T14:00:00.000Z","message":{"role":"system","content":"","sections":{"preamble":"You are an expert coding assistant...","tools":"<tools>\n- read: ...\n</tools>","cwd":"/project"},"toolsAdded":[{"name":"read","description":"...","parameters":{}}],"timestamp":1733234400000}}
{"type":"message","id":"d4e5f6g7","parentId":"c3d4e5f6","timestamp":"2024-12-03T14:04:00.000Z","message":{"role":"system","content":"","sections":{"skills":"<skills>...</skills>"},"toolsRemoved":[{"name":"write"}],"timestamp":1733234640000}}
```

普通对话与工具调用记录示例如下：

```json
{"type":"message","id":"a1b2c3d4","parentId":"prev1234","timestamp":"2024-12-03T14:00:01.000Z","message":{"role":"user","content":"Hello","timestamp":1733234401000}}
{"type":"message","id":"b2c3d4e5","parentId":"a1b2c3d4","timestamp":"2024-12-03T14:00:02.000Z","message":{"role":"assistant","content":[{"type":"text","text":"Hi!"}],"api":"anthropic-messages","provider":"anthropic","model":"claude-sonnet-4-5","usage":{...},"stopReason":"stop","timestamp":1733234402000}}
{"type":"message","id":"c3d4e5f6","parentId":"b2c3d4e5","timestamp":"2024-12-03T14:00:03.000Z","message":{"role":"toolResult","toolCallId":"call_123","toolName":"bash","content":[{"type":"text","text":"output"}],"isError":false,"timestamp":1733234403000}}
```

此外，每条 `assistant` 消息都会记录真正产出该回复的 `model`；较新版本的消息还会同时记下该次请求所用的 `thinkingLevel`（Pi 思考深度）。

#### 3. `ModelChangeEntry`（`type: "model_change"`）

当用户在会话中途切换模型时写入。路径上最新的一条 `model_change` 代表当前选中的模型——注意它可以是 [第 9 篇：扩展进阶](../pi-09-extensions-advanced/index.md) 中介绍的**虚拟模型（virtual model）**，而随后的 `assistant` 消息则会记录路由器最终实际调用的**物理模型**：

```json
{"type":"model_change","id":"d4e5f6g7","parentId":"c3d4e5f6","timestamp":"2024-12-03T14:05:00.000Z","provider":"openai","modelId":"gpt-4o"}
```

#### 4. `ThinkingLevelChangeEntry`（`type: "thinking_level_change"`）

当用户在会话中途调整思考/推理深度时写入：

```json
{"type":"thinking_level_change","id":"e5f6g7h8","parentId":"d4e5f6g7","timestamp":"2024-12-03T14:06:00.000Z","thinkingLevel":"high"}
```

#### 5. `UsageEntry`（`type: "usage"`）

用于记录**不属于 `assistant` 消息、也不进入 LLM 上下文**的模型用量。`kind` 是任意标识操作类型的字符串，例如缓存预热使用 `"cache_warm"`。扩展可以通过 `pi.appendUsage()`（详见 [第 8 篇：扩展开发入门](../pi-08-extensions-core/index.md)）写入这类条目：

```json
{"type":"usage","id":"f6g7h8i9","parentId":"e5f6g7h8","timestamp":"2024-12-03T14:08:00.000Z","kind":"cache_warm","provider":"anthropic","model":"claude-sonnet-4-5","usage":{"input":0,"output":0,"cacheRead":50000,"cacheWrite":0,"totalTokens":50000,"cost":{"input":0,"output":0,"cacheRead":0.015,"cacheWrite":0,"total":0.015}}}
```

`usage` 条目会被累加进会话总 token 与总费用，但 Pi 会在交互式对话树视图中隐藏它们。第三方工具或脚本在消费 JSONL 时，遇到不认识的 `kind` 值应当按正常用量累加，而不要报错拒收。

#### 6. `CompactionEntry`（`type: "compaction"`）

上下文压缩发生时追加，既保存早期对话的结构化摘要，也保存压缩边界处的完整系统提示词与工具快照：

```json
{"type":"compaction","id":"f6g7h8i9","parentId":"e5f6g7h8","timestamp":"2024-12-03T14:10:00.000Z","summary":"User discussed X, Y, Z...","firstKeptEntryId":"c3d4e5f6","tokensBefore":50000,"systemMessage":{"role":"system","content":"You are a coding assistant.","toolsAdded":[],"timestamp":1733235000000}}
```

关键字段说明：

- **`firstKeptEntryId`（必填）**：指向压缩节点之前需要保留的**第一条条目 ID**。重建上下文时，Pi 用压缩摘要替代更早的条目，并从 `firstKeptEntryId` 开始保留后续内容。如果是“一条也不留（retain-none）”的极端压缩，该字段会填入**压缩条目自身的 ID**，表示此前没有任何条目被原样保留。
- **`systemMessage`（可选）**：在压缩边界处将此前全部系统消息重放合并后的完整提示词分段与工具声明快照。重建压缩后上下文时，它会成为新的首条系统消息，保留区间内的旧系统消息会被丢弃以免重复（旧版会话的压缩条目可能不含此字段）。
- **`usage`（可选）**：生成这份摘要本身消耗的 LLM 用量，计入会话总 token 与费用。
- **`details`（可选）**：实现相关的附加数据，默认压缩存放 `{ readFiles: string[], modifiedFiles: string[] }`，自定义扩展可存入任意 JSON 可序列化结构。
- **`fromHook`（可选）**：历史遗留字段名；`true` 表示摘要由扩展提供，`false` 或 `undefined` 表示由 Pi 内置逻辑生成。

#### 7. `ContextEditEntry`（`type: "context_edit"`）

对单条早期上下文产生物做**追加式非破坏性编辑**。它只改变未来发送给模型的上下文投影；原始目标条目及其元数据在历史记录、终端 UI、导出文件和会话账单中完全保持原样：

```json
{"type":"context_edit","id":"g6h7i8j9","parentId":"f6g7h8i9","timestamp":"2024-12-03T14:11:00.000Z","targetId":"c3d4e5f6","replacement":null}
```

核心语义规则：

- **合法目标**：`user`、`assistant`、`toolResult` 或 `custom_message` 条目。
- **省略与替换**：`replacement: null` 表示从模型上下文中**完全省略**该目标；非 `null` 时则仅替换该目标消息的 `content`（若对 `assistant` 或 `toolResult` 传入字符串替换值，Pi 会将其规范化为单元素文本内容块数组，因为这两种角色在协议上要求 `content` 必须是数组）。
- **多编辑叠加**：若活跃分支上有多条 `context_edit` 指向同一个 `targetId`，**最新一条胜出**。
- **分支相对性**：编辑效果只作用于其后的分支路径；一旦用 `/tree` 回到该 `context_edit` 之前的节点，原条目的原始内容立刻恢复可见。

#### 8. `BranchSummaryEntry`（`type: "branch_summary"`）

通过 `/tree` 切换分支且选择生成摘要时创建，用来把被离开分支（从旧叶节点一直回溯到最近公共祖先）的关键工作沉淀到新分支中：

```json
{"type":"branch_summary","id":"g7h8i9j0","parentId":"a1b2c3d4","timestamp":"2024-12-03T14:15:00.000Z","fromId":"f6g7h8i9","summary":"Branch explored approach A..."}
```

- `parentId` 指向新分支接续的锚点节点；`fromId` 指向被放弃的旧叶节点 ID。
- 可选字段 `usage`、`details`（默认同样为 `{ readFiles: string[], modifiedFiles: string[] }`）与 `fromHook` 含义与 `CompactionEntry` 一致。

#### 9. `CustomEntry`（`type: "custom"`）

专供扩展持久化自身状态，**绝不参与 LLM 上下文**：

```json
{"type":"custom","id":"h8i9j0k1","parentId":"g7h8i9j0","timestamp":"2024-12-03T14:20:00.000Z","customType":"my-extension","data":{"count":42}}
```

扩展通过 `customType` 在会话重新加载时认领自己的数据；交互模式下可通过 `pi.registerEntryRenderer(customType, renderer)` 在终端界面渲染这类条目，但它们依然不会发给大模型。例如，Pi 内置的 [虚拟模型路由器](../pi-09-extensions-advanced/index.md) 就用 `customType: "pi.virtual-model-state"` 持久化 `{ provider, modelId, state }`。

#### 10. `CustomMessageEntry`（`type: "custom_message"`）

专供扩展向对话中注入**会参与 LLM 上下文**的消息：

```json
{"type":"custom_message","id":"i9j0k1l2","parentId":"h8i9j0k1","timestamp":"2024-12-03T14:25:00.000Z","customType":"my-extension","content":"Injected context...","display":true}
```

- `content`：字符串或 `(TextContent | ImageContent)[]`（与 `UserMessage` 相同）。
- `display`：`true` 时在 TUI 中以独立样式展示，`false` 时对用户隐藏（但仍发给 LLM）。
- `details`：可选的扩展元数据，仅本地留存，**不会**发给 LLM。

#### 11. `LabelEntry`（`type: "label"`）

用户打在某个历史条目上的书签/检查点标记：

```json
{"type":"label","id":"j0k1l2m3","parentId":"i9j0k1l2","timestamp":"2024-12-03T14:30:00.000Z","targetId":"a1b2c3d4","label":"checkpoint-1"}
```

将 `label` 设为 `undefined` 并追加新条目即可清除已有标签。

#### 12. `SessionInfoEntry`（`type: "session_info"`）

记录会话级元数据（如自定义显示名称），通过 `/name`、CLI 参数 `--name` / `-n` 或扩展 API `pi.setSessionName()` 写入：

```json
{"type":"session_info","id":"k1l2m3n4","parentId":"j0k1l2m3","timestamp":"2024-12-03T14:35:00.000Z","name":"Refactor auth module"}
```

设置后，`/resume` 会话列表会优先展示该名称，替代默认截断的首条消息文本。

---

### 1.6 树状结构、多根机制与活跃上下文重建算法

正常情况下，一份 JSONL 文件里的所有条目连成一棵单根树：

- 根节点的 `parentId` 为 `null`（通常就是首条非头条目）。
- 每个非根节点通过 `parentId` 指向父节点；原地分叉只需从某个早期节点派生新子节点。
- **叶节点（leaf）** 代表你当前所处的对话位置。
- **多根支持**：通过编程导航 API 调用 `resetLeaf()` 或 `branchWithSummary(null, ...)`，可以在同一份 JSONL 文件中开启全新的独立根节点（同样以 `parentId: null` 存在），形成多根森林。

```text
[user msg] ─── [assistant] ─── [user msg] ─── [assistant] ─┬─ [user msg] ← current leaf
                                                            │
                                                            └─ [branch_summary] ─── [user msg] ← alternate branch
```

![JSONL 会话文件 parentId 链式树结构与活跃上下文重建图](fig-jsonl-dag.svg)

*点击图片可放大查看细节*

每次要向大模型发请求或刷新会话状态时，Pi 都会从当前叶节点出发，严格执行**三阶段上下文重建管线**：

#### 第一阶段：`buildContextEntries()` —— 溯源选区与压缩截断

从当前 leaf 一路顺着 `parentId` 回溯到 root，生成当前活跃分支的条目列表：

1. 收集从根到当前叶节点的完整路径条目。
2. 如果路径上存在一个或多个 `CompactionEntry`，取**最新的那一个**生效：
   - 将该 `CompactionEntry` 放在最前面；
   - 按顺序加入从 `firstKeptEntryId` 开始、直到该 `CompactionEntry` 之前（不含）的**非系统消息**条目；
   - 再按顺序加入该 `CompactionEntry` 之后的全部条目。
3. 保留选定范围内的非消息条目（如标签、自定义条目等），供交互式 TUI 渲染使用。

#### 第二阶段：`buildSessionProjection()` —— 应用非破坏性编辑投影

在第一阶段产出的选定条目之上，遍历并应用每个目标在活跃分支上的最新一条 `context_edit`：

- 输出**模型可见的消息序列**以及它们对应的源条目引用。
- 被标记 `replacement: null` 的目标不再产出任何消息。
- 发生内容替换的目标保留源条目的角色与元数据，仅替换其 `content`。
- 原始 JSONL 条目对象在内存中与磁盘上都保持原封不动。

#### 第三阶段：`buildSessionContext()` —— 组装最终 LLM 请求上下文

基于第二阶段的投影结果，生成真正交给大模型 API 的请求消息列表与运行参数：

1. 从**完整路径**（包含压缩点之前）中提取当前生效的 `model` 与 `thinkingLevel` 配置。
2. 将选中的条目逐一转换为 LLM 可识别的消息序列：
   - `message` → 原样输出其存储的 `AgentMessage`
   - `compaction` → 输出完整的 `systemMessage` 检查点，紧跟一条 `compactionSummary` 消息
   - `branch_summary` → 转换为 `branchSummary` 消息
   - `custom_message` → 转换为 `CustomMessage` 消息
   - `context_edit`、`usage`、`custom` → **不产出**任何上下文消息

一句话总结这一步的精髓：**压缩摘要替掉了 `firstKeptEntryId` 之前的所有旧内容；压缩前多次增量演化的系统提示词与工具变更被折叠成一份干净的完整检查点，不再在保留区重复重放；而保留区内的非系统条目与压缩点之后的新条目，则毫无损耗地继续服务大模型。**

### 1.7 实战脚本：用 TypeScript 逐行解析 JSONL 会话

由于 JSONL 的每行都是自包含 JSON，你可以用极少的代码写出审计、检索或报表工具：

```typescript
import { readFileSync } from "fs";

const lines = readFileSync("session.jsonl", "utf8").trim().split("\n");

for (const line of lines) {
  const entry = JSON.parse(line);

  switch (entry.type) {
    case "session":
      console.log(`Session v${entry.version ?? 1}: ${entry.id}`);
      break;
    case "message":
      console.log(`[${entry.id}] ${entry.message.role}: ${JSON.stringify(entry.message.content)}`);
      break;
    case "compaction":
      console.log(`[${entry.id}] Compaction: ${entry.tokensBefore} tokens summarized`);
      break;
    case "context_edit":
      console.log(
        `[${entry.id}] ContextEdit on ${entry.targetId}: ${entry.replacement === null ? "OMIT" : "REPLACE"}`
      );
      break;
    case "branch_summary":
      console.log(`[${entry.id}] Branch from ${entry.fromId}`);
      break;
    case "usage":
      console.log(`[${entry.id}] Usage (${entry.kind}): ${entry.usage.totalTokens} tokens`);
      break;
    case "custom":
      console.log(`[${entry.id}] Custom (${entry.customType}): ${JSON.stringify(entry.data)}`);
      break;
    case "custom_message":
      console.log(`[${entry.id}] Extension message (${entry.customType}): ${entry.content}`);
      break;
    case "label":
      console.log(`[${entry.id}] Label "${entry.label}" on ${entry.targetId}`);
      break;
    case "session_info":
      console.log(`[${entry.id}] Session name: ${entry.name}`);
      break;
    case "model_change":
      console.log(`[${entry.id}] Model: ${entry.provider}/${entry.modelId}`);
      break;
    case "thinking_level_change":
      console.log(`[${entry.id}] Thinking: ${entry.thinkingLevel}`);
      break;
  }
}
```

---

## 二、消息类型体系：从内容积木到 `AgentMessage` 联合类型

不管是 JSONL 里的 `SessionMessageEntry`、SDK 内部状态、生命周期事件还是 RPC 协议响应，Pi 在全链路里传递对话消息都使用同一套 **`AgentMessage`** 数据结构。

### 2.1 三层源码边界与适用场景

为了把底层模型协议、通用智能体框架与编程助手专属特性解耦，消息类型按三层包架构定义：

1. **Provider 协议层**（[`packages/ai/src/types.ts`](https://github.com/earendil-works/pi/blob/main/packages/ai/src/types.ts)）：定义面向各家大模型厂商的 4 种基础消息与 4 种内容块。
2. **通用 Agent 层**（[`packages/agent/src/types.ts`](https://github.com/earendil-works/pi/blob/main/packages/agent/src/types.ts)）：定义可通过 TypeScript 声明合并扩展的 `AgentMessage` 联合类型。
3. **Coding-Agent 应用层**（[`packages/coding-agent/src/core/messages.ts`](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/src/core/messages.ts)）：追加 4 种面向终端编程场景的专属角色（Shell 执行、扩展消息、分支摘要、压缩摘要）。

再次提醒：以下所有消息接口中的 `timestamp` 均为 **Unix 毫秒级整数时间戳**，区别于会话条目的 ISO 8601 字符串。

### 2.2 四种内容块（Content Blocks）

多模态内容、推理过程和工具调用都以内容块数组的形式组装。

#### `TextContent`（纯文本块）

```typescript
interface TextContent {
  type: "text";
  text: string;
  textSignature?: string;
}
```

`textSignature` 存放厂商私有的消息元数据，**务必视为不透明字符串原样保留**，切勿解析或篡改。

#### `ImageContent`（图像块）

```typescript
interface ImageContent {
  type: "image";
  data: string;
  mimeType: string;
}
```

`data` 为 Base64 编码的图像原始字节，`mimeType` 标明媒体类型（如 `image/png`、`image/jpeg`）。

#### `ThinkingContent`（思考推理块）

```typescript
interface ThinkingContent {
  type: "thinking";
  thinking: string;
  thinkingSignature?: string;
  redacted?: boolean;
}
```

- `thinkingSignature` 保存厂商用于多轮推理回放的私有签名数据，同样**必须视为不透明值**。
- 当 `redacted: true` 时，表示该思考块经过厂商脱敏处理：此时 `thinking` 可能没有可读文本，但 `thinkingSignature` 中仍携带回放所需的加密载荷。

#### `ToolCall`（工具调用请求块）

```typescript
interface ToolCall {
  type: "toolCall";
  id: string;
  name: string;
  arguments: Record<string, any>;
  thoughtSignature?: string;
  namespace?: string;
}
```

- `thoughtSignature` 为厂商私有签名字段（部分推理模型在工具调用回放时校验）。
- `namespace` 用于标识 OpenAI Responses 协议下动态加载工具或带命名空间工具所属的命名空间。

### 2.3 统一用量与计费结构（`Usage`）

每条 `AssistantMessage` **一定**携带 `usage`；此外，当某个工具在执行过程中内部发起了嵌套大模型调用时，`ToolResultMessage` 也可以携带 `usage`。

```typescript
interface Usage {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  cacheWrite1h?: number;
  reasoning?: number;
  totalTokens: number;
  cost: {
    input: number;
    output: number;
    cacheRead: number;
    cacheWrite: number;
    total: number;
  };
}
```

> **计费统计的两大常见坑点**：
> 1. **`reasoning` 已经包含在 `output` 中**：如果你自己写账单统计脚本，切记**不要**把 `output + reasoning` 重复相加！
> 2. **`cacheWrite1h` 是 `cacheWrite` 的子集**：它表示所有缓存写入 token 中采用“1 小时留存期”计费的那一部分，同样不要与 `cacheWrite` 叠加。

### 2.4 基础消息类型（Base Messages）

#### 1. `SystemMessage`

```typescript
interface SystemMessage {
  role: "system";
  content: string | TextContent[];
  sections?: Record<string, string | null>;
  toolsAdded?: Tool[];
  toolsRemoved?: ToolReference[];
  timestamp: number;
}
```

如第一节所述，首条 `SystemMessage` 声明初始系统提示词与工具集，后续 `SystemMessage` 可以追加说明、按名称替换或删除（设为 `null`）提示词分段，并增删工具；按序重放即可得到任意时刻的系统状态。

#### 2. `UserMessage`

```typescript
interface UserMessage {
  role: "user";
  content: string | (TextContent | ImageContent)[];
  timestamp: number;
}
```

支持直接传纯字符串，或传入图文混排的 `(TextContent | ImageContent)[]` 数组。

#### 3. `AssistantMessage`

```typescript
interface AssistantMessage {
  role: "assistant";
  content: (TextContent | ThinkingContent | ToolCall)[];
  api: string;
  provider: string;
  model: string;
  responseModel?: string;
  responseId?: string;
  providerThinkingLevel?: string;
  thinkingLevel?: ModelThinkingLevel;
  diagnostics?: AssistantMessageDiagnostic[];
  usage: Usage;
  stopReason: "pending" | "stop" | "length" | "toolUse" | "error" | "aborted" | "deferred";
  deferred?: DeferredHandle;
  errorMessage?: string;
  rawStopReason?: string;
  endTurn?: boolean;
  timestamp: number;
}
```

重点字段解析：

- **模型与诊断溯源**：`responseModel` 记录 Provider 实际返回的具体模型版本号（有时与请求的 `model` 相同，有时会展开为具体快照版本）；`responseId`、`providerThinkingLevel`、`thinkingLevel`、`diagnostics` 与 `rawStopReason` 完整保留了厂商侧与运行时的原始诊断线索。
- **7 种 `stopReason` 终止原因**：
  - `"pending"`：仅在流式输出进行中表示尚未完成的临时状态。当 `message_end` 触发时一定会转为终态原因，**Pi 绝不会把 `"pending"` 状态的助手消息持久化写入 JSONL**。
  - `"stop"`：正常结束生成。
  - `"length"`：触及最大输出 token 上限被截断。
  - `"toolUse"`：模型发起了一个或多个工具调用，等待工具结果回传。
  - `"error"`：请求或响应出错（详情见 `errorMessage`）。
  - `"aborted"`：被用户或外部信号主动中断。
  - `"deferred"`：异步延迟响应（如批处理或长任务接口），此时消息附带 `DeferredHandle` 供后续轮询取回结果：

```typescript
interface DeferredHandle {
  provider: string;
  modelId: string;
  api: string;
  id: string;
  expiresAt?: number;
  pollAfterMs?: number;
  data?: JsonValue;
}
```

#### 4. `ToolResultMessage`

```typescript
interface ToolResultMessage<TDetails = any> {
  role: "toolResult";
  toolCallId: string;
  toolName: string;
  content: (TextContent | ImageContent)[];
  details?: TDetails;
  usage?: Usage;
  nestedCalls?: NestedToolCalls;
  isError: boolean;
  timestamp: number;
}
```

- `details`：工具专属的结构化元数据（例如文件 diff 信息、截断路径等）。
- `usage`（可选）：记录工具内部执行的嵌套模型调用消耗，会计入整场会话的总统计，但**不**算作主模型本轮调用的用量。
- `nestedCalls`（可选）：记录该工具内部调用其他子工具的有界元数据（例如在 Codemode 沙箱或复合工具中追踪子调用耗时与成败）：

```typescript
interface NestedToolCalls {
  calls: NestedToolCallRecord[];
  complete: boolean;
}

interface NestedToolCallRecord {
  id: string;
  name: string;
  arguments?: JsonObject;
  argumentsBytes?: number;
  status: "ok" | "error" | "unfinished";
  durationMs?: number;
  error?: string;
}
```

### 2.5 Coding-Agent 扩展消息类型

`packages/coding-agent` 在 4 种基础消息之外，又扩展了 4 种角色：

#### 1. `BashExecutionMessage`（`role: "bashExecution"`）

由用户在终端直接执行 Shell 命令（如 `!` 前缀）或通过 RPC [`bash` 命令](../pi-12-protocols-rpc/index.md) 产生。**注意它不是 LLM 发起的工具调用结果（`toolResult`）**：

```typescript
interface BashExecutionMessage {
  role: "bashExecution";
  command: string;
  output: string;
  exitCode: number | undefined;
  cancelled: boolean;
  truncated: boolean;
  fullOutputPath?: string;
  fullOutputError?: string; // 当输出被截断但无法保存完整输出文件时的错误说明
  excludeFromContext?: boolean;
  timestamp: number;
}
```

除非明确设置了 `excludeFromContext: true`（例如终端内使用 `!!` 执行不入上下文的命令），否则 Pi 在下次请求大模型前会自动将其转换为 `user` 角色文本送入上下文。

#### 2. `CustomMessage`（`role: "custom"`）

由扩展注入的上下文消息（对应 JSONL 中的 `custom_message` 条目）：

```typescript
interface CustomMessage<T = unknown> {
  role: "custom";
  customType: string;
  content: string | (TextContent | ImageContent)[];
  display: boolean;
  details?: T;
  timestamp: number;
}
```

发送给模型前，Pi 会将其 `content` 转换为 `user` 消息；`display` 决定终端是否展示，`details` 仅供本地逻辑或渲染使用，不会发给模型。

#### 3. `BranchSummaryMessage`（`role: "branchSummary"`）

由持久化的 `branch_summary` 条目在上下文重建阶段生成：

```typescript
interface BranchSummaryMessage {
  role: "branchSummary";
  summary: string;
  fromId: string | null;
  timestamp: number;
}
```

#### 4. `CompactionSummaryMessage`（`role: "compactionSummary"`）

由持久化的 `compaction` 条目在上下文重建阶段生成：

```typescript
interface CompactionSummaryMessage {
  role: "compactionSummary";
  summary: string;
  tokensBefore: number;
  timestamp: number;
}
```

### 2.6 `AgentMessage` 联合类型与声明合并扩展

在 Coding-Agent 中，完整的 `AgentMessage` 等价于以下 8 种角色的联合类型：

```typescript
type AgentMessage =
  | SystemMessage
  | UserMessage
  | AssistantMessage
  | ToolResultMessage
  | BashExecutionMessage
  | CustomMessage
  | BranchSummaryMessage
  | CompactionSummaryMessage;
```

而在更底层的 `@earendil-works/pi-agent` 包中，它的原始定义是：

```typescript
type AgentMessage = Message | CustomAgentMessages[keyof CustomAgentMessages];
```

上层应用可以借助 TypeScript 的 **declaration merging（声明合并）** 向 `CustomAgentMessages` 注册自定义角色。因此，如果你在编写通用工具或 SDK 消费者代码，建议始终用默认分支温和地容忍未知自定义角色，而不是遇到未识别的 `role` 就直接抛异常崩溃。

---

## 三、上下文压缩与分支摘要核心算法

理清了 JSONL 树节点和全部消息角色后，我们就可以掀开 Pi 最核心的“长记忆引擎”——**上下文压缩（Compaction）**与**分支摘要（Branch Summarization）**的引擎盖了。

相关核心源码位于 [pi 仓库](https://github.com/earendil-works/pi)：

- [`packages/coding-agent/src/core/compaction/compaction.ts`](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/src/core/compaction/compaction.ts)：自动压缩与切分点算法。
- [`packages/coding-agent/src/core/compaction/branch-summarization.ts`](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/src/core/compaction/branch-summarization.ts)：分支摘要收集与生成逻辑。
- [`packages/coding-agent/src/core/compaction/utils.ts`](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/src/core/compaction/utils.ts)：文件操作追踪、对话序列化等共用工具。
- [`packages/coding-agent/src/core/session-manager.ts`](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/src/core/session-manager.ts)：`CompactionEntry` 与 `BranchSummaryEntry` 定义。
- [`packages/coding-agent/src/core/extensions/types.ts`](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/src/core/extensions/types.ts)：扩展拦截事件类型定义。

### 3.1 两种摘要机制对比与共同原则

| 机制 | 触发方式 | 核心目标 |
|---|---|---|
| **上下文压缩（Compaction）** | 上下文 token 超阈值自动触发，或手动运行 `/compact` | 折叠早期历史消息，腾出上下文窗口空间 |
| **分支摘要（Branch Summarization）** | 通过 `/tree` 切换到另一条分支时触发 | 把被放弃分支的探索成果无损带入新分支 |

两者遵循三项共同设计原则：

1. **高度一致的结构化模板**：按目标、约束、进度、关键决策和下一步组织要点，拒绝泛泛而谈的流水账。
2. **累积式文件操作追踪**：自动从工具调用里提取读取和修改过的文件路径，并跨多次摘要累积传递。
3. **禁用 Prompt Cache 写入**：发起摘要请求时主动关闭提示词缓存写入，因为这类一次性总结请求几乎不可能再次命中缓存，关闭写入可以直接省下额外的缓存写入成本。

![上下文自动压缩（Compaction）与分支摘要（Branch Summary）处理管线](fig-compaction-pipeline.svg)

*点击图片可放大查看细节*

---

### 3.2 自动压缩：触发公式、多时机检查与五步流程

#### 触发公式

自动压缩在满足以下条件时启动：

```text
contextTokens > contextWindow - reserveTokens
```

- `reserveTokens` 默认为 **`16384`**（可在 `~/.pi/agent/settings.json` 或 `<project-dir>/.pi/settings.json` 中配置）。
- 注意：`reserveTokens` **只决定何时触发压缩**；真正发起摘要生成请求时，输出上限使用当前模型自身的输出上限，并在必要时适当缩减，以确保“输入 + 输出”总和仍能装进 `contextWindow`。

#### 四个检查与触发时机

1. **多轮智能体运行期间（轮间检查）**：每当一批工具执行完毕且结果全部追加进会话后、下一轮 `assistant` 回复开始前，Pi 会检查规范化后的投影上下文（canonical projected context）。如果越过阈值，Pi 就在 `prepareNextTurn` 阶段执行压缩，随后在 `turn_start` 之前执行既有的 catch-up steering 轮询（让用户在压缩期间发来的纠偏指令顺利入队）。注意：如果刚结束的工具批次已经令本轮运行终止，且没有排队消息要求继续回复，Pi 会**跳过**这次轮间检查，不做无谓的压缩。
2. **新用户提示词提交前**：开始响应新的用户输入前预检上下文是否已越界。
3. **终局溢出 / 长度截断恢复**：底层运行结束后，若遇到 Provider 上下文溢出错误（context-overflow）或过早的终态 `stopReason: "length"`，可触发一次“压缩并重试（compact-and-retry）”恢复。需要特别留意的是：**带有工具调用的 `length` 响应**会保留合成的失败工具结果，并交由常规工具/队列调度器继续推进，而不会强行结束运行。
4. **用户手动触发**：随时运行 `/compact [instructions]`，可选的 `instructions` 参数会注入摘要指令，让模型重点保留你关心的信息（例如 `/compact 保留数据库迁移方案和所有报错行号`）。

#### 五步执行流程与内存/磁盘视图变化

1. **寻找切分点（Find cut point）**：从最终化的会话投影末尾**反向扫描**，不断累加每条消息的 token 估算值，直到达到 `keepRecentTokens`（默认 **`20000`**）。
2. **提取待摘要消息（Extract messages）**：收集从上一次保留边界（或会话开头）一直到本次切分点之间的全部投影消息。
3. **生成结构化摘要（Generate summary）**：调用 LLM 按固定模板生成摘要；若此前已有压缩摘要，会将其作为迭代上下文一并传入，避免丢失更早期的决策。
4. **追加压缩条目（Append entry）**：往 JSONL 末尾写入一条 `CompactionEntry`，记录 `summary` 与 `firstKeptEntryId`。
5. **重建上下文（Rebuild context）**：下一轮请求立刻按 `system 快照 + summary + firstKeptEntryId 起的所有后续消息` 重新装配。

用节点时间线直观感受压缩前后发生了什么：

```text
压缩前：

  entry:  0     1     2     3      4     5     6      7      8     9
        ┌─────┬─────┬─────┬──────┬─────┬─────┬──────┬──────┬─────┬─────┐
        │ hdr │ usr │ ass │ tool │ usr │ ass │ tool │ tool │ ass │ tool│
        └─────┴─────┴─────┴──────┴─────┴─────┴──────┴──────┴─────┴─────┘
                └────────┬───────┘ └──────────────┬──────────────┘
               messagesToSummarize            kept messages
                                   ↑
                          firstKeptEntryId (entry 4)

压缩后（末尾追加 cmp，历史原文零删除）：

  entry:  0     1     2     3      4     5     6      7      8     9     10
        ┌─────┬─────┬─────┬──────┬─────┬─────┬──────┬──────┬─────┬─────┬─────┐
        │ hdr │ usr │ ass │ tool │ usr │ ass │ tool │ tool │ ass │ tool│ cmp │
        └─────┴─────┴─────┴──────┴─────┴─────┴──────┴──────┴─────┴─────┴─────┘
               └──────────┬──────┘ └──────────────────────┬───────────────────┘
                  不再发送给 LLM                        发送给 LLM
                                                          ↑
                                               从 firstKeptEntryId 开始保留

下一轮 LLM 实际看到的上下文：

  ┌────────┬─────────┬─────┬─────┬──────┬──────┬─────┬──────┐
  │ system │ summary │ usr │ ass │ tool │ tool │ ass │ tool │
  └────────┴─────────┴─────┴─────┴──────┴──────┴─────┴──────┘
       ↑         ↑      └─────────────────┬────────────────┘
    系统快照   压缩摘要            firstKeptEntryId 之后的保留消息
```

#### 多次连续压缩的边界衔接与 `tokensBefore` 重算

长会话里往往会发生第二次、第三次压缩。Pi 在这里处理得非常讲究：

- **起点对齐上一次保留边界**：重复压缩时，待摘要区间的起点是**上一次压缩的 `firstKeptEntryId`**，而不是上一次 `CompactionEntry` 自身的位置（仅当路径上找不到该保留节点时，才回退到上一次压缩条目的下一条）。这样一来，上次幸存下来、夹在 `firstKeptEntryId` 和上次 `CompactionEntry` 之间的那批消息，在本次压缩时绝不会被漏掉，而是会被妥善吸收进新摘要！
- **retain-none 压缩的特殊衔接**：当上一次压缩把自身 ID 存作 `firstKeptEntryId`（一条未留）时，下一次压缩直接从该压缩条目之后开始摘要。
- **精确重算 `tokensBefore`**：写入新的 `CompactionEntry` 之前，Pi 会基于经过 `context_edit` 过滤/替换后的最新重建投影重新计算 `tokensBefore`，确保记录的数值真实反映被替换掉的上下文体量。已被 `context_edit` 省略的原始条目虽仍留在磁盘，但不会干扰切分点选择、摘要文本、检查点或 token 估算。

---

### 3.3 切分点铁律、超长用户段拆分与不可见后缀边界规则

不是每一条消息都能充当切分点（`firstKeptEntryId`）。切错了位置，轻则上下文断层，重则直接触发大模型 API 的协议校验错误（例如孤立的 `toolResult` 找不到对应的 `toolCall`）。

#### 合法切分点与铁律

以下 4 类条目允许作为切分点：

- `user` 消息
- `assistant` 消息
- `bashExecution` 消息
- 自定义/摘要类消息（`custom_message`、`branch_summary`）

> **核心铁律**：**绝对不能在 `toolResult`（工具结果）处切分！** 工具结果必须与发起它的 `assistant` `toolCall` 成对留在一起，否则大模型接口会直接报错。

#### 超长单用户段拆分（Split User-Message Spans）

一个**用户消息段（user-message span）**指从某条用户消息开始、一直到下一条用户消息之前的所有多轮交互（包含中间连续多次工具调用与回复）。正常情况下，压缩会在用户消息段的边界干净切分。

但如果某一个需求特别复杂，AI 连续调了十几轮工具，导致**这一个用户消息段本身就超过了 `keepRecentTokens` 预算**怎么办？此时切分点会落入该段内部的某条 `assistant` 消息处，形成 **Split User-Message Span（拆分用户段）**：

```text
超预算用户消息段拆分示意：

  entry:  0     1     2      3     4      5      6     7      8
        ┌─────┬─────┬─────┬──────┬─────┬──────┬──────┬─────┬──────┐
        │ hdr │ usr │ ass │ tool │ ass │ tool │ tool │ ass │ tool │
        └─────┴─────┴─────┴──────┴─────┴──────┴──────┴─────┴──────┘
                ↑                                     ↑
         turnStartIndex = 1                  firstKeptEntryId = 7
                │                                     │
                └──── turnPrefixMessages (1-6) ───────┘
                                                      └── kept (7-8)

  isSplitTurn = true
  messagesToSummarize = []  （此前没有更早的完整用户消息段）
  turnPrefixMessages = [usr, ass, tool, ass, tool, tool]
```

遇到 `isSplitTurn = true` 时，Pi 会分别生成两份摘要再合二为一：

1. **历史摘要（History summary）**：总结此前更早的上下文（如有）。
2. **当前段前缀摘要（User-message-span prefix summary）**：专门总结当前这个超长用户段被切掉的前半截（`turnPrefixMessages`），确保模型衔接 `entry 7` 时仍清楚最初的用户目标和前几步工具的发现。

#### 上下文不可见后缀的保留边界推进规则

在溢出恢复等高级场景中，切分点准备阶段（`prepareCompaction()`）还有一条非常精妙的边界保护逻辑：

- 只有当末尾存在一段**上下文不可见后缀（context-invisible suffix）**，且这段后缀**包含被省略的失败助手尝试（omitted assistant attempt）**、同时**不包含任何未省略的上下文产生物**时，准备阶段才会将保留边界推进到该后缀中（恢复流程写入的 `context_edit` 省略满足该条件，且允许与天然不进上下文的元数据条目共存）。
- 单纯的元数据条目（如 `label`、`usage`）或新追加的 `custom_message`，**不会**推动切分点前移。
- 如果存在针对候选输入或被摘要前缀的**替换型 `context_edit`**，则会阻止边界推进——因为那条被省略的助手回答的是“编辑前”的旧输入；而对最终同样被省略的后缀条目做替换，则是安全的。

这条规则背后的工程用心在于：一方面允许超预算的恢复输入被完整纳入摘要，同时稳稳保住让废弃尝试隐身的 `context_edit` 省略记录；另一方面又杜绝了普通的记账元数据意外改变“新模型输入是否被原样保留”的判定结果。

---

### 3.4 溢出与长度截断恢复时序（Overflow & Length Recovery）

当一次运行因为上下文溢出或终态 `length` 截断而触发自动恢复时，Pi 严格遵守既有生命周期与队列顺序——不会偷偷吞掉失败的尝试，而是先让 `turn_end` 和 `agent_end` 正常观测到它，再做上下文修复与重启：

```text
persist final assistant response
→ extension/public turn_end
→ extension/public agent_end
→ append context_edit omissions for the selected attempt
→ for overflow/length: run session_before_compact and append compaction on success
→ start the retry as a fresh run
```

请留意恢复失败或被取消时的兜底语义：

- 如果恢复压缩失败或被扩展/用户取消，Pi 会**保留已经追加的 `context_edit` 省略条目**，不追加 `CompactionEntry`，也**不再安排内部自动重试**。
- 队列里已有的后续消息继续按照常规的 steering 与 follow-up 规则调度。
- `agent_before_settle` 钩子看到的是经过恢复处理并修复后的上下文投影。
- 因为一切都是追加式操作，原始逐字记录、导出文件、账单统计以及历史检索类扩展，事后依然能够完整查阅刚才那次被省略的尝试。

---

### 3.5 分支摘要（Branch Summarization）与累积文件追踪

当你在会话树中运行 `/tree` 打算跳去另一条分支时，Pi 会询问是否对即将离开的分支生成摘要，把那条路上的试错结论“打包带走”到新分支里。

#### 五步执行流程

1. **寻找最近公共祖先（Find common ancestor）**：定位旧位置与目标位置在树中共享的最深节点。
2. **收集离开路径（Collect entries）**：从旧叶节点一路向上回溯至公共祖先，收集分支上的全部条目。
3. **按预算筛选（Prepare with budget）**：在 token 预算内优先保留最新的消息。
4. **生成摘要（Generate summary）**：调用 LLM 按结构化格式产出摘要。
5. **挂载分支摘要节点（Append entry）**：在目标导航点下追加 `BranchSummaryEntry`，作为新分支的当前叶节点。

```text
导航前的树：

         ┌─ B ─ C ─ D (旧叶节点，即将离开)
    A ───┤
         └─ E ─ F (目标节点)

最近公共祖先：A
待摘要条目：B, C, D

带摘要切换之后：

         ┌─ B ─ C ─ D
    A ───┤
         └─ E ─ F ─ [summary of B,C,D] (新叶节点)
```

#### 累积文件追踪（Cumulative File Tracking）

默认压缩与默认分支摘要都会从待摘要消息的工具调用（`read`、`write`、`edit` 等）中提取文件路径，并按两类清单累积传承：

- **默认压缩**会自动承接**上一次由 Pi 原生生成的 `CompactionEntry`** 中的文件列表。
- **默认分支摘要**会自动承接被摘要区间内**由 Pi 原生生成的 `BranchSummaryEntry`** 中的文件列表。
- 因此，即便经历多次连续压缩或嵌套分支跳转，已读与已修改的文件清单也会持续累加、不会中途断链。
- 如果某条历史摘要是扩展生成的（即 `fromHook: true`），Pi **不会**自动继承它的文件列表，而是把 `details` 的数据结构与累积策略完全交由扩展自行掌控。

#### 核心条目接口与编程入口

压缩与分支摘要对应的 TypeScript 结构（定义于 `session-manager.ts`、`compaction.ts` 与 `branch-summarization.ts`）：

```typescript
interface CompactionEntry<T = unknown> {
  type: "compaction";
  id: string;
  parentId: string | null;
  timestamp: string;
  summary: string;
  firstKeptEntryId: string;
  tokensBefore: number;
  usage?: Usage;       // 生成该摘要消耗的 LLM 用量
  fromHook?: boolean;  // true 表示由扩展提供（历史遗留字段名）
  details?: T;         // 实现专属数据
}

// 默认压缩的 details 结构：
interface CompactionDetails {
  readFiles: string[];
  modifiedFiles: string[];
}

interface BranchSummaryEntry<T = unknown> {
  type: "branch_summary";
  id: string;
  parentId: string | null;
  timestamp: string;
  summary: string;
  fromId: string;      // 离开的旧节点 ID
  usage?: Usage;       // 生成该摘要消耗的 LLM 用量
  fromHook?: boolean;  // true 表示由扩展提供（历史遗留字段名）
  details?: T;         // 实现专属数据
}

// 默认分支摘要的 details 结构：
interface BranchSummaryDetails {
  readFiles: string[];
  modifiedFiles: string[];
}
```

在代码层面上，你可以直接查阅或调用以下核心函数：

- **压缩模块（`compaction.ts`）**：`prepareCompaction()`、`compact()`；若需直接以编程方式生成摘要，可使用 `generateSummary()`（仅返回摘要文本）或 `generateSummaryWithUsage()`（返回 `{ text, usage }`）。
- **分支摘要模块（`branch-summarization.ts`）**：`collectEntriesForBranchSummary()`、`prepareBranchEntries()`、`generateBranchSummary()`。

---

### 3.6 结构化摘要模板与消息序列化规范

#### 标准化摘要格式

压缩摘要与分支摘要共享同一套骨架，均包含 **Goal、Constraints & Preferences、Progress、Key Decisions、Next Steps** 五大区块，并在需要时于末尾附上文件追踪标签 `<read-files>` 与 `<modified-files>`。两者的唯一差异在于：**压缩摘要还会多出一个 `Critical Context` 区块，而分支摘要在 `Next Steps` 之后即结束**。

以下是完整的压缩摘要模板：

```markdown
## Goal
[What the user is trying to accomplish]

## Constraints & Preferences
- [Requirements mentioned by user]

## Progress
### Done
- [x] [Completed tasks]

### In Progress
- [ ] [Current work]

### Blocked
- [Issues, if any]

## Key Decisions
- **[Decision]**: [Rationale]

## Next Steps
1. [What should happen next]

## Critical Context
- [Data needed to continue]

<read-files>
path/to/file1.ts
path/to/file2.ts
</read-files>

<modified-files>
path/to/changed.ts
</modified-files>
```

#### 消息序列化（`serializeConversation()`）与两项瘦身优化

在把历史消息喂给摘要模型之前，Pi 不会原封不动地以多轮 chat messages 格式传过去——否则摘要模型很容易“入戏太深”，误以为自己要接着往下回答用户问题！

相反，Pi 会先通过 `serializeConversation()` 将对话拍平成带角色前缀的纯文本记录：

```text
[User]: What they said
[Assistant]: Response text
[Assistant tool calls]: read(path="foo.ts"); edit(path="bar.ts", ...)
[Tool result]: Output from tool
```

同时，序列化器还会执行两项至关重要的防膨胀优化：

1. **省略 Thinking 块**：各家厂商返回的 `thinking` 内容本身往往已是真实推理过程的摘要，而且重放思考通常并不构成模型的实时上下文；硬塞进摘要请求里，反而可能导致摘要请求比被压缩的原上下文还要庞大。
2. **工具输出截断至 2000 字符**：单条 `toolResult` 超过 2000 字符的部分会被替换为截断字符数提示标记。因为 `read` 整份大文件或 `bash` 长日志通常是撑爆上下文的头号元凶，截断后再送摘要能稳妥把摘要请求控制在合理 token 预算内。

---

### 3.7 用扩展接管压缩与分支导航

借助 Pi 的扩展事件钩子（系统架构与注册方式详见 [第 8 篇：扩展开发入门](../pi-08-extensions-core/index.md)），你可以完全掌控压缩流程——比如取消自动压缩、换成便宜高速的专用摘要模型、将自定义业务状态写入 `details`，或者把失败事件上报给内部遥测平台。

#### 1. `session_before_compact`：拦截或替换压缩摘要

在自动压缩或手动 `/compact` 正式调用默认摘要逻辑之前触发（类型见 `SessionBeforeCompactEvent` 与 `CompactionPreparation`）：

```typescript
pi.on("session_before_compact", async (event, ctx) => {
  const { preparation, branchEntries, customInstructions, reason, willRetry, signal } = event;

  // preparation.messagesToSummarize - 待摘要的常规消息列表
  // preparation.turnPrefixMessages  - 超长拆分用户段的前缀消息（当 isSplitTurn 为 true 时存在）
  // preparation.previousSummary     - 上一次压缩产出的摘要文本
  // preparation.fileOps             - 提取出的文件读写操作记录
  // preparation.tokensBefore        - 压缩前的上下文 token 数
  // preparation.firstKeptEntryId    - 保留区起始条目 ID
  // preparation.settings            - 应用按模型覆盖后的最终生效压缩参数

  // branchEntries - 当前活跃分支的全部条目（方便提取自定义状态）
  // reason        - 触发原因："manual" (/compact) | "threshold" (阈值) | "overflow" (溢出恢复)
  // willRetry     - 压缩完成后是否会重试被中止的轮次（溢出恢复场景）
  // signal        - AbortSignal（调用外部模型时务必透传以支持取消）

  // 选项 A：取消本次压缩
  return { cancel: true };

  // 选项 B：返回扩展自行生成的摘要
  return {
    compaction: {
      summary: "Your summary...",
      firstKeptEntryId: preparation.firstKeptEntryId,
      tokensBefore: preparation.tokensBefore,
      // usage: summaryResponse.usage, // 可选；提供后会纳入会话总用量统计
      details: { /* 自定义 JSON 可序列化数据 */ },
    },
  };
});
```

如果想把待摘要消息交给**另一款更便宜或更快的模型**生成摘要，可以直接导入 SDK 内置的 `convertToLlm` 与 `serializeConversation` 工具函数（在 [pi 仓库](https://github.com/earendil-works/pi) 的 `examples/extensions/custom-compaction.ts` 中也有完整范例）：

```typescript
import { convertToLlm, serializeConversation } from "@earendil-works/pi-coding-agent";

pi.on("session_before_compact", async (event, ctx) => {
  const { preparation } = event;

  // 先将 AgentMessage[] 转为标准 Message[]，再序列化为适合摘要的纯文本
  const conversationText = serializeConversation(
    convertToLlm(preparation.messagesToSummarize)
  );
  // 产出格式：
  // [User]: message text
  // [Assistant]: response text
  // [Assistant tool calls]: read(path="..."); bash(command="...")
  // [Tool result]: output text

  // 发送给自定义摘要模型
  const { summary, usage } = await myModel.summarize(conversationText);

  return {
    compaction: {
      summary,
      firstKeptEntryId: preparation.firstKeptEntryId,
      tokensBefore: preparation.tokensBefore,
      usage,
    },
  };
});
```

#### 2. `session_compact_failed`：捕获压缩失败或中止

无论是手动还是自动压缩，只要最终失败或被取消中止，都会触发此事件，非常适合遥测或监控扩展将每一次 `session_before_compact` 尝试与最终结果一一配对：

```typescript
pi.on("session_compact_failed", async (event, ctx) => {
  const { reason, errorMessage, aborted, willRetry, fromExtension } = event;
  // reason        - "manual" (/compact) | "threshold" | "overflow"
  // errorMessage  - 非主动中止类失败时的错误描述
  // aborted       - 若因取消或信号中止而结束，则为 true
  // willRetry     - 本次失败前原本是否计划在压缩后自动重试
  // fromExtension - 失败时是否正在使用扩展提供的压缩内容
});
```

#### 3. `session_before_tree`：拦截 `/tree` 导航或自定义分支摘要

在 `/tree` 分支跳转前**必定触发**——无论用户是否勾选生成摘要（类型见 `SessionBeforeTreeEvent` 与 `TreePreparation`）：

```typescript
pi.on("session_before_tree", async (event, ctx) => {
  const { preparation, signal } = event;

  // preparation.targetId           - 目标跳转节点 ID
  // preparation.oldLeafId          - 当前所处（即将离开）的叶节点 ID
  // preparation.commonAncestorId   - 最近公共祖先节点 ID
  // preparation.entriesToSummarize - 将被摘要的离开分支条目
  // preparation.userWantsSummary   - 用户是否选择生成分支摘要

  // 选项 A：完全取消本次分支跳转
  return { cancel: true };

  // 选项 B：仅在用户需要摘要时提供自定义分支摘要
  if (preparation.userWantsSummary) {
    return {
      summary: {
        summary: "Your summary...",
        // usage: summaryResponse.usage, // 可选；提供后会纳入会话总用量统计
        details: { /* 自定义 JSON 可序列化数据 */ },
      },
    };
  }
});
```

---

### 3.8 压缩配置参数与按模型覆盖（`modelOverrides`）

你可以在全局配置文件 `~/.pi/agent/settings.json` 或项目级配置文件 `<project-dir>/.pi/settings.json` 中调整压缩策略（完整配置体系与合并规则另见 [第 6 篇：打造专属工作流](../pi-06-customization/index.md)）：

```json
{
  "compaction": {
    "enabled": true,
    "reserveTokens": 16384,
    "keepRecentTokens": 20000
  }
}
```

| 配置项 | 默认值 | 说明 |
|---|---|---|
| `enabled` | `true` | 是否开启自动压缩（设为 `false` 后仍可随时手动执行 `/compact`） |
| `reserveTokens` | `16384` | 触发自动压缩的剩余空闲上下文 token 下限 |
| `keepRecentTokens` | `20000` | 压缩时尽量原样保留的近期上下文 token 预算 |

#### 按模型精细微调：`compaction.modelOverrides`

不同大模型的上下文窗口大小与长上下文注意力衰减点差异很大。比如面对一个 1M 上下文窗口的超大模型，你可能希望在 600K token 时就提前压缩以保持高质量与低延迟，而其他模型继续沿用默认的 16384 预留值：

```json
{
  "compaction": {
    "reserveTokens": 16384,
    "keepRecentTokens": 20000,
    "modelOverrides": {
      "some-provider/big-model": {
        "reserveTokens": 400000
      }
    }
  }
}
```

在上面的配置下，对 1M 窗口的 `some-provider/big-model`，`1,000,000 - 400,000 = 600,000`，即上下文超过 600K token 便触发压缩，同时仍保留普通的 `20000` 近期 token；其他模型不受任何影响。

使用 `modelOverrides` 时，请牢记以下 **6 条精确解析规则**：

1. **严格键名匹配**：键名必须是**精确、区分大小写**的 `provider/modelId` 字符串；如果模型 ID 本身包含斜杠（如某些路由平台的多段 ID），也必须原样保留。
2. **字段独立回退**：`reserveTokens` 与 `keepRecentTokens` 彼此独立回退，顺序为：`modelOverrides[key]` → 顶层通用 `compaction` 设置 → 内置默认值。
3. **严格合法性校验**：值必须是**非负安全整数（non-negative safe integers）**，且每个模型覆盖项必须是对象。只有**省略**的字段才会回退；如果匹配的模型覆盖项里写了非法值，读取配置时直接报错。同样，即便当前模型拥有合法的模型覆盖，顶层通用 `compaction` 中若存在非法 token 值，读取时也依然会报错（只有省略通用值才会采用内置默认）。
4. **`enabled` 仅全局生效**：自动压缩开关不支持按模型单独覆盖。
5. **统一生效边界**：解析后的最终参数会统一用于手动压缩、所有自动阈值检查、溢出恢复以及扩展可见的 `preparation.settings`。会话中途切换模型会立即作用于后续检查与压缩，但不改写通用设置；**已经启动执行中的压缩任务**继续沿用启动瞬间捕获的模型与参数。此外，这些设置**不影响分支摘要**。
6. **全局与项目合并的特殊优先级**：全局配置与项目配置在查找前会先执行**递归合并（recursive merge）**。这意味着：**全局配置里的某个按模型覆盖值，优先级会高于项目级配置里的通用回退值！** 如果项目想改变某个已在全局覆盖过的模型参数，必须在项目 `.pi/settings.json` 的 `modelOverrides` 下针对同一个 `provider/modelId` 显式覆盖。

---

## 动手试一试

纸上得来终觉浅，下面 4 个小实验只需几分钟，就能让你亲眼看到 Pi 会话树的内部运转。

### 实验 1：透视你本机的一份真实 JSONL 会话

打开终端，找一份最近的 Pi 会话文件，用 `jq`（或 Node）统计其中的条目类型分布、首行版本以及累计花费：

```bash
# 1. 找到最新修改的一份会话文件
LATEST=$(ls -t ~/.pi/agent/sessions/*/*.jsonl | head -n 1)
echo "目标会话：$LATEST"

# 2. 查看首行 SessionHeader 元数据
head -n 1 "$LATEST" | jq .

# 3. 统计各 entry.type 出现次数
jq -s 'group_by(.type) | map({type: .[0].type, count: length})' "$LATEST"

# 4. 汇总整场会话总费用（覆盖 assistant 消息、usage、compaction、branch_summary）
jq -s '
  [ .[] |
    (.message.usage.cost.total? // empty),
    (.usage.cost.total? // empty)
  ] | add // 0
' "$LATEST"
```

你会清楚看到，整份会话的总成本正是靠 `message.usage` 与 `usage` / `compaction` / `branch_summary` 条目中的 `usage` 共同汇总而成。

### 实验 2：手动触发 `/compact` 并观察前后差异

1. 在任意测试项目中启动 `pi`，与它连续进行 3～5 轮带文件读取的对话。
2. 执行带焦点指令的手动压缩：
   ```text
   /compact 请重点保留我们确认过的接口设计，并列出已修改的文件
   ```
3. 在另一个终端窗口中查看该会话 JSONL 文件的最后一行：
   ```bash
   tail -n 1 "$LATEST" | jq '{id, parentId, firstKeptEntryId, tokensBefore, details, hasSystemCheckpoint: (.systemMessage != null), summaryPreview: (.summary | .[0:300])}'
   ```
4. 核对一下 `firstKeptEntryId` 指向的条目是不是某条合法切分点（绝不是 `toolResult`），以及 `details.readFiles` / `details.modifiedFiles` 是否准确追踪到了刚才读写过的文件。

### 实验 3：验证“压缩不删原文”与 `/tree` 分支回溯

1. 在刚才压缩过的会话里输入 `/tree`，往上滚动找到 `firstKeptEntryId` **之前**的某条历史消息并按回车跳转。
2. 观察新分支的上下文——刚才被压缩折叠掉的早期原文又完完整整回来了！
3. 如果跳转时选择了生成分支摘要，再用 `tail -n 1 "$LATEST" | jq .` 检查新追加的 `branch_summary` 条目，确认它的 `parentId` 指向目标锚点，而 `fromId` 指向你刚才离开的旧叶节点。

### 实验 4：为大窗口模型配置 `compaction.modelOverrides`

在项目根目录创建 `.pi/settings.json`，针对你的主力长上下文模型加上按模型阈值覆盖（注意替换为真实的 `provider/modelId`）：

```json
{
  "compaction": {
    "enabled": true,
    "reserveTokens": 16384,
    "keepRecentTokens": 20000,
    "modelOverrides": {
      "anthropic/claude-sonnet-4-5": {
        "reserveTokens": 32768,
        "keepRecentTokens": 24000
      }
    }
  }
}
```

重启 Pi 后，可用一个极简测试扩展监听 `session_before_compact` 并打印 `event.preparation.settings`，验证按模型覆盖是否已精确生效。

---

## 小结与下一步

到这里，我们已经把 Pi 最底层的持久化与记忆内核完全拆解透彻：

- **存储层**：追加式 JSONL 文件以 `id` / `parentId` 编织出可原地分叉、支持多根、崩溃安全的会话树；12 种条目各司其职，系统提示词与工具集采用增量补丁重放，`context_edit` 实现分支相对的无损上下文修剪。
- **消息层**：8 种角色的 `AgentMessage` 联合类型与 4 种内容块统一了持久层、SDK、事件流与 RPC 协议，`Usage` 精细区分推理输出与缓存留存计费，并通过声明合并为定制宿主留出扩展空间。
- **记忆层**：自动压缩与分支摘要在“绝不删原文”的前提下，依托 `reserveTokens` / `keepRecentTokens`、切分点保护铁律、超长用户段双摘要拆分、溢出恢复精确时序、结构化模板与累积文件追踪，让长达数百轮的工程任务依然游刃有余；并通过 `session_before_compact`、`session_compact_failed`、`session_before_tree` 与 `modelOverrides` 留出完备的二次开发与调优抓手。

理解了会话与消息的数据底座后，系列最后一篇将聚焦**对外通信协议**：拆解无头模式下的 JSON 事件流格式，以及面向 IDE、前端界面与多语言客户端的 **RPC 双向控制协议**与扩展 UI 交互规范。

---

**系列导航**：[上一篇：第 10 篇 自动化、SDK 与 Codemode](../pi-10-automation-sdk/index.md) · [返回第 1 篇：总路线图与初识 Pi](../pi-01-quickstart/index.md) · [下一篇：第 12 篇 协议参考手册——JSON 事件流与 RPC 双向控制协议](../pi-12-protocols-rpc/index.md)
