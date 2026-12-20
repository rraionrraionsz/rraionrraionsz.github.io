---
title: Pi 指南 12：协议参考手册——JSON 事件流与 RPC 双向控制协议
description: 面向 IDE、自定义前端与跨语言宿主的权威协议参考：系统吃透 JSONL 事件流、33 个 RPC 双向控制命令与 Extension UI 宿主回调协议。
section: 博客
cover: covers/pi-12-protocols-rpc.webp
order: 12
updated: "2026-12-20"
in_collection: pi-guide
stage: 协议手册
---

# Pi 指南 12：协议参考手册——JSON 事件流与 RPC 双向控制协议

2026 年 12 月 20 日 · Rraion · 《Pi 终端 AI 智能体完全指南》第 12 / 12 篇

> **本篇定位**：全系列收官之作 & 跨语言集成权威协议参考手册
>
> **对应官方文档**：[JSON Event Stream](https://docs.pi.dev/latest/json) · [RPC Mode](https://docs.pi.dev/latest/rpc) · [RPC Commands](https://docs.pi.dev/latest/rpc-commands) · [RPC Extension UI](https://docs.pi.dev/latest/rpc-extension-ui)
>
> **系列导航**：[← 上一篇：内核解剖——JSONL 会话树、消息类型与压缩算法](../pi-11-session-internals/index.md) · [返回第 1 篇总路线图](../pi-01-quickstart/index.md) · **本篇为全系列终章**

---

## 本篇导读

如果把 Pi 比作一架能够自主执行编程任务的无人驾驶飞机，那么你在前面十一篇里已经见识过它的机舱仪表盘、安全围栏、改装挂架和黑匣子结构。现在，到了最后一步——**把这架飞机的控制权接入你自己的系统**：也许是一个 IDE 插件、一个桌面/Web 客户端、一套 Go/Python/Rust 编排引擎，或者一条自动化流水线。

这时候，你会用到 Pi 暴露给外部进程的两套标准协议，用航空类比来理解最直观：

- **JSON 事件流模式（`pi --mode json`）**，就像飞机的**单向实时遥测广播**：你给它下达一次起飞任务，它便沿着 `stdout` 逐条广播每一个阶段、每一片流式文本、每一次工具调用与重试细节，任务一结束就自动退出。它天生适合一次性脚本、CI/CD 审计采集和结构化日志分析。
- **RPC 双向控制模式（`pi --mode rpc`）**，则是**地面塔台与机舱之间的全双工加密无线电**：Pi 作为常驻子进程启动，随时听候你在 `stdin` 下发的指令——发问（`prompt`）、半途改航线（`steer`）、排队追问（`follow_up`）、切换引擎（`set_model`）、抽查油耗（`get_session_stats`）、查阅航迹树（`get_tree`）。
- **Extension UI 宿主回调子协议**，则是无线电里专门留出的一条**驾驶舱远程弹窗信道**：当某个扩展在运行中途需要人工拍板（比如“是否放行一条高危命令？”）时，Pi 会把弹窗请求通过 `stdout` 推给宿主客户端；宿主可以用原生 GUI、网页弹窗或 Slack 按钮向用户征询意见，再把结果写回 `stdin`。

在[第 10 篇：自动化、SDK 与 Codemode](../pi-10-automation-sdk/index.md)里，我们介绍了如何用 TypeScript SDK 在进程内直接驱动 Pi。那么什么时候用 SDK，什么时候用 JSON 或 RPC 协议？一张表帮你迅速决策：

| 集成接口 | 进程边界 | 控制模型 | 最佳适用场景 |
|---|---|---|---|
| **TypeScript SDK** | 进程内（In-process） | 直接调用 TypeScript 方法并订阅内存事件 | Node.js / Bun 宿主应用，需要最完整的编程控制力 |
| **JSON 事件流（`--mode json`）** | 一次性子进程 | 命令行传入提示词，`stdout` 单向输出 JSONL | CI 流水线、批处理脚本、用 `jq` 采集结构化执行过程 |
| **RPC 模式（`--mode rpc`）** | 常驻子进程 | `stdin` 发命令、`stdout` 收响应与事件、双向代理 UI | Python / Go / Rust / Java 等跨语言集成、IDE 插件、自定义前端、进程隔离沙箱 |

> **TypeScript 开发者小贴士**：如果你虽然需要子进程隔离（走 RPC），但宿主本身仍是 TypeScript/Node.js，不必从零手写协议解析——优先使用官方导出的 [`RpcClient`](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/src/modes/rpc/rpc-client.ts)，它已经封装好了子进程启停、请求 ID 关联、强类型命令方法与事件订阅分发。

**学完本篇，你将彻底掌握：**

1. **严格 JSONL 分帧与背压规范**：为什么在 Node.js 里绝不能用 `readline` 解析 Pi 输出，以及如何写出不踩坑的流式解析器。
2. **JSON 事件流全套事件语义**：从 Session Header、流式消息增量重建、工具执行、压缩与重试，到 `agent_end` 与 `agent_settled` 的关键区别。
3. **RPC 双向协议核心机制**：命令/响应关联、并发异步处理、运行生命周期、错误处理与零数据丢失的优雅关闭。
4. **全部 11 大类 · 33 个 RPC 命令与 `Model` 对象参考**：每一个 `type`、请求参数、响应结构和边界语义一网打尽。
5. **RPC Extension UI 宿主回调协议**：9 种由 Pi 发起的 UI 请求、3 种宿主回传格式、降级限制清单与完整可运行的宿主代理代码。

---

## 第一部分：底层通信基石——严格 JSONL 帧格式与进程 I/O

无论你使用 `--mode json` 还是 `--mode rpc`，底层都共享同一套**严格 JSONL（JSON Lines）帧规范**。动手写任何客户端之前，请先把以下分帧与 I/O 铁律刻在脑子里——90% 的自研客户端诡异 Bug 都源自这里。

### 1. 严格 LF 分帧：警惕 `readline` 误切 Unicode 分隔符

Pi 在管道中传输的每一条协议记录都是**一个完整的单行 JSON 对象，末尾以 LF（`\n`，字节 `0x0A`）结束**。客户端解析时必须遵循：

- **只按 LF（`\n`）切分记录**；
- 如果 LF 紧邻前面有一个回车符 CR（`\r`，字节 `0x0D`），将其剥离（以此兼容 Windows 风格的 CRLF 输入）；
- **严禁把 Unicode 行分隔符（`U+2028`）和段落分隔符（`U+2029`）当作记录边界！**

为什么特别强调这一点？因为在标准 JSON 规范中，`U+2028` 和 `U+2029` 是**完全合法的字符串内部字符**（大模型生成代码注释、富文本或读取外部文件时经常带出这两个字符）。然而，**Node.js 内置的 `readline` 模块**以及某些语言的“通用按行读取器”会把 `U+2028` / `U+2029` 也识别为换行符！一旦模型输出里夹带了这两个字符，`readline` 就会把一条完整的 JSON 记录腰斩成两截，直接触发 `SyntaxError: Unterminated string in JSON`。

正确的做法是直接读取原始字节流（或 UTF-8 流解码器），**只查找字节 `0x0A`（`\n`）来切分帧**。在 Python 中，使用二进制模式（`subprocess.PIPE` 且不设 `text=True`）调用 `stdout.readline()` 天生只认 `b"\n"`，天然免疫此坑；而在 Node.js / TypeScript 中，建议手写一个极简的字节级分帧器：

```typescript
import { Readable } from "node:stream";

/**
 * 严格按 LF (0x0A) 切分 JSONL 流，免疫 U+2028 / U+2029 误切陷阱。
 */
export function attachStrictJsonlReader(
  stream: Readable,
  onRecord: (record: unknown) => void,
  onParseError?: (rawLine: string, err: unknown) => void,
): void {
  let pending = Buffer.alloc(0);

  stream.on("data", (chunk: Buffer) => {
    pending = pending.length === 0 ? chunk : Buffer.concat([pending, chunk]);

    let nlIndex: number;
    while ((nlIndex = pending.indexOf(0x0a)) !== -1) {
      let lineBuf = pending.subarray(0, nlIndex);
      pending = pending.subarray(nlIndex + 1);

      // 剥离可选的前导 CR (0x0D) 以兼容 CRLF
      if (lineBuf.length > 0 && lineBuf[lineBuf.length - 1] === 0x0d) {
        lineBuf = lineBuf.subarray(0, lineBuf.length - 1);
      }

      if (lineBuf.length === 0) continue;
      const raw = lineBuf.toString("utf8");
      try {
        onRecord(JSON.parse(raw));
      } catch (err) {
        onParseError?.(raw, err);
      }
    }
  });
}
```

### 2. 管道隔离与背压（Backpressure）铁律

- **`stdout` 仅限协议记录，`stderr` 仅限诊断日志**：Pi 严格保证所有 JSONL 协议帧走 `stdout`，所有警告、诊断和应用日志走 `stderr`。客户端**绝不可**把 `stderr` 当协议解析，但也应单独收集或透传 `stderr` 以便排障。
- **持续消费 `stdout`，避免死锁**：操作系统管道缓冲区大小有限（通常只有 64 KB）。Pi 会尊重 `stdout` 背压——如果宿主客户端停止读取 `stdout`（例如同步阻塞在某个慢操作上），管道写满后 Pi 进程就会被卡住，甚至造成双向死锁。
- **写入 `stdin` 同样要尊重背压**：在 RPC 模式下连续写入大报文（比如带 Base64 图片的 `prompt`）时，如果底层写缓冲区返回满信号（如 Node.js `stdin.write()` 返回 `false`），应等待 `drain` 事件后再继续写入。

---

## 第二部分：JSON 事件流协议（`--mode json`）

JSON 模式用于“一次调用、结构化输出全过程进度”：

```bash
pi --mode json "Review this repository"
```

启动后，Pi 会先向 `stdout` 写入一条**会话头（Session Header）**，随后持续输出各类**会话事件（Session Events）**，待命令行传入的提示词全部执行完毕后自动退出。

> **JSON 模式与 RPC 模式共享事件模型**：本节所列的全部会话事件结构，在 RPC 模式中完全通用，是两者的**权威统一参考**。消息体内部的 `UserMessage`、`AssistantMessage`、`ToolResultMessage` 等结构定义详见[第 11 篇：内核解剖——消息类型](../pi-11-session-internals/index.md)。

### 1. 会话头记录（Session Header）

在 `--mode json` 下，输出流的第一条记录固定是当前的会话头（完整定义见[第 11 篇：SessionHeader](../pi-11-session-internals/index.md)）：

```json
{"type":"session","version":3,"id":"uuid","timestamp":"2024-12-03T14:00:00.000Z","cwd":"/path"}
```

注意：**RPC 模式不会输出这条 `session` 记录**，因为 RPC 是长生命周期、支持随时新建/切换会话的双向协议。在 RPC 模式下，请通过 `get_state` 命令查询当前的 `sessionId` 与 `sessionFile`。

### 2. 单次运行的完整事件时序

为了让你建立全局视野，下面这张图直观展示了从一次 `agent_start` 到最终 `agent_settled` 的完整嵌套生命周期：

![JSON 事件流单次 Agent 运行完整事件时序图](fig-json-event-sequence.svg)
*点击图片可放大查看细节*

一次最基础的问答（不包含工具调用）产生的完整 JSONL 记录序列如下：

```json
{"type":"agent_start"}
{"type":"turn_start"}
{"type":"message_start","message":{"role":"user","content":"Review this repository","timestamp":1733234401000}}
{"type":"message_end","message":{"role":"user","content":"Review this repository","timestamp":1733234401000}}
{"type":"message_start","message":{"role":"assistant","content":[],"stopReason":"pending","...":"..."}}
{"type":"message_update","usage":{"...":"..."},"assistantMessageEvent":{"type":"text_delta","contentIndex":0,"delta":"Hello"}}
{"type":"message_end","message":{"role":"assistant","...":"..."}}
{"type":"turn_end","message":{"role":"assistant","...":"..."},"toolResults":[]}
{"type":"agent_end","messages":[{"...":"..."}],"willRetry":false}
{"type":"agent_settled","aborted":false}
```

这里有一个极其关键、新手最容易踩坑的概念区分：**`agent_end` 与 `agent_settled` 到底有什么区别？**

- **`agent_end`** 只代表**一轮底层 Agent 循环**结束了。紧接着 Pi 仍可能自动触发：瞬态错误重试（auto retry）、上下文溢出恢复（overflow recovery）、压缩后重试（compaction retry），或者继续消化队列里积压的 `steering` 纠偏消息与 `followUp` 追问消息。
- **`agent_settled`** 才是真正意义上的**“彻底空闲 / 尘埃落定”**信号——它向宿主承诺：Pi 针对这次会话级运行已经没有任何自动后续动作了。如果这次运行是被主动中止的，字段 `aborted` 会是 `true`。

> **实践准则**：在客户端判断“AI 是不是彻底忙完了、可以把输入框解锁给用户”时，请务必等待 **`agent_settled`**，而不要过早以 `agent_end` 作为终点！

### 3. Agent 与 Turn 生命周期事件

| 事件 `type` | 携带字段 | 语义说明 |
|---|---|---|
| `agent_start` | 无 | 一轮底层 Agent 运行开始。 |
| `agent_end` | `messages`, `willRetry` | 该轮底层运行结束；`messages` 包含本轮新生成的消息数组；`willRetry` 表示是否即将自动重试。 |
| `agent_settled` | `aborted` | 会话级运行彻底收尾，Pi 不会再自动继续重试、压缩恢复或处理排队消息。若因中止而结束，`aborted` 为 `true`。 |
| `turn_start` | 无 | 一个助手回合（Turn）开始。 |
| `turn_end` | `message`, `toolResults` | 一个助手回合及其触发的全部工具调用均执行完毕。 |

在 Pi 的语义里，一个 **Turn（回合）** = **一次助手回复 + 该次回复发起的所有工具调用及对应的工具结果**。如果模型连续调用了 3 轮工具才给出最终答复，那么一次 `agent_start` 到 `agent_end` 之间就会包含 4 组 `turn_start` / `turn_end`。

### 4. Message 消息事件与流式重建机制

| 事件 `type` | 携带字段 | 语义说明 |
|---|---|---|
| `message_start` | `message` | 一条消息（用户消息、助手消息或工具结果消息）开始。 |
| `message_update` | `usage`, `assistantMessageEvent` | 助手消息产出一条内容块增量更新。 |
| `message_end` | `message` | 一条消息彻底完成。这是**权威最终版本**。 |

#### 为什么要“增量传输”？客户端如何正确重建流式消息？

如果你在进程内用 TypeScript SDK 订阅 `message_update`，SDK 事件里会附带完整的累积 `message` 和每个块的 `partial` 快照——在内存里只是指针引用，几乎零开销。但如果直接把这种累积快照序列化发到管道（JSON / RPC 模式），一段 10,000 字的回复就会导致传输流量呈平方级爆炸（$O(N^2)$）！

因此，**JSON 与 RPC 线上传输的 `message_update` 是纯增量（Delta-only）格式**：它剥离了顶层的累积 `message` 字段以及每个 `assistantMessageEvent.partial` 快照，让整个流的大小严格保持线性（$O(N)$）。

一条典型的 `message_update` 记录长这样：

```json
{
  "type": "message_update",
  "usage": {
    "input": 100,
    "output": 1,
    "cacheRead": 0,
    "cacheWrite": 0,
    "totalTokens": 101,
    "cost": {
      "input": 0,
      "output": 0,
      "cacheRead": 0,
      "cacheWrite": 0,
      "total": 0
    }
  },
  "assistantMessageEvent": {
    "type": "text_delta",
    "contentIndex": 0,
    "delta": "Hello "
  }
}
```

其中顶层 `usage` 是 Provider 报告的**当前助手回复最新累计用量**。需要注意的是，如果某个模型 Provider 在流式生成期间不上报 Token 用量，`usage` 里的数字在结束前可能一直保持为 `0`，直到最终完成才更新。

嵌套对象 `assistantMessageEvent` 共有 **12 种**合法事件类型：

| `assistantMessageEvent.type` | 除 `type` 外的字段 | 含义 |
|---|---|---|
| `start` | 无 | Provider 流开始；线上传输时其累积 `partial` 字段已被移除。 |
| `text_start` | `contentIndex` | 索引为 `contentIndex` 的文本块开始。 |
| `text_delta` | `contentIndex`, `delta` | 向该文本块追加一段增量文本。 |
| `text_end` | `contentIndex`, `content` | 该文本块结束，`content` 为该块的权威最终文本。 |
| `thinking_start` | `contentIndex` | 索引为 `contentIndex` 的思考（推理）块开始。 |
| `thinking_delta` | `contentIndex`, `delta` | 向该思考块追加一段增量思考文本。 |
| `thinking_end` | `contentIndex`, `content` | 该思考块结束，`content` 为该块的权威最终内容。 |
| `toolcall_start` | `contentIndex`, `id`, `toolName` | 工具调用块开始，提前给出调用 `id` 和工具名 `toolName`。 |
| `toolcall_delta` | `contentIndex`, `delta` | 追加序列化后的工具参数（通常是 JSON 片段字符串）。 |
| `toolcall_end` | `contentIndex`, `toolCall` | 工具调用块结束，`toolCall` 为解析完成的完整 `ToolCall` 对象。 |
| `done` | `reason`, `message` | Provider 流正常完成。 |
| `error` | `reason`, `error` | Provider 流因错误或中止而结束。 |

> **关于 `start` / `done` / `error` 的细节说明**：在正常 Agent 主循环运行中，Pi 会把 Provider 层的 `start`、`done`、`error` 直接翻译成顶层的 `message_start` 和 `message_end` 会话事件，而不会通过 `message_update` 透传它们。之所以仍保留在表和类型定义里，是因为导出的 `JsonAgentSessionEvent` 转换函数允许外部调用方构造并转换对应的会话事件。

**客户端流式渲染的“三步黄金法则”**：

1. **按 `contentIndex` 分桶拼接**：用数组或 Map 按 `contentIndex` 追踪每个内容块，把 `text_delta` / `thinking_delta` / `toolcall_delta` 实时拼接用于前端打字机渲染。
2. **块级落地覆盖**：收到 `text_end`、`thinking_end` 或 `toolcall_end` 时，用其中给出的权威字段（`content` / `toolCall`）覆盖你本地拼出来的临时缓冲。
3. **消息级权威替换**：当 `message_end` 到达时，直接用 `message_end.message` 整体替换掉本地重建的半成品消息对象。

### 5. Tool 工具执行事件

当助手消息产出工具调用后，Pi 会逐一执行工具并广播以下三类事件：

| 事件 `type` | 携带字段 | 语义说明 |
|---|---|---|
| `tool_execution_start` | `toolCallId`, `toolName`, `args` | 工具开始执行。 |
| `tool_execution_update` | `toolCallId`, `toolName`, `args`, `partialResult` | 工具上报了阶段性局部结果（例如长命令的实时输出）。 |
| `tool_execution_end` | `toolCallId`, `toolName`, `result`, `isError`, `durationMs` | 工具执行结束。`durationMs` 是使用单调时钟测量的工具 `execute()` 耗时（毫秒）；如果工具实际未能执行（如被钩子拦截），该字段缺省。 |

请始终使用 **`toolCallId`** 将同一工具调用的 `start` → `update` → `end` 关联起来（多个工具可能并发或交叉执行）。注意 `partialResult` 是工具上报的最新局部结果，它究竟是“全量覆盖上一次更新”还是“增量追加”，取决于具体工具自身的结果契约。

完整示例：

```json
{"type":"tool_execution_start","toolCallId":"call_abc123","toolName":"bash","args":{"command":"ls -la"}}
{"type":"tool_execution_update","toolCallId":"call_abc123","toolName":"bash","args":{"command":"ls -la"},"partialResult":{"content":[{"type":"text","text":"partial output"}],"details":{}}}
{"type":"tool_execution_end","toolCallId":"call_abc123","toolName":"bash","result":{"content":[{"type":"text","text":"complete output"}],"details":{}},"isError":false,"durationMs":42}
```

### 6. 队列与状态变更事件

当待处理消息队列、扩展自定义条目、会话名称或思考深度发生变化时，Pi 会实时推送状态事件：

| 事件 `type` | 携带字段 | 语义说明 |
|---|---|---|
| `queue_update` | `steering`, `followUp` | 待处理的纠偏（steering）或追问（follow-up）队列发生变化。**两个字段均携带当前的完整队列快照**。 |
| `entry_appended` | `entry` | 某个扩展通过 `pi.appendEntry()` 向会话追加了一条自定义条目。`entry` 遵循持久化[会话条目格式](../pi-11-session-internals/index.md)。 |
| `session_info_changed` | `name` | 会话显示名称发生变化。如果 `name` 字段缺省，表示名称已被清空。 |
| `thinking_level_changed` | `level` | 当前生效的思考深度级别发生变化。 |

### 7. 上下文压缩事件（Compaction）

当手动或自动触发上下文压缩时（算法原理详见[第 11 篇：上下文压缩与分支摘要](../pi-11-session-internals/index.md)），Pi 会发出成对的开始与结束事件：

- **`compaction_start`**：告知本次压缩的触发原因 `reason`，取值为 `"manual"`（手动）、`"threshold"`（达到阈值自动触发）或 `"overflow"`（上下文溢出触发）：

```json
{"type":"compaction_start","reason":"threshold"}
```

- **`compaction_end`**：压缩结束时的完整结果（成功场景如下）：

```json
{
  "type": "compaction_end",
  "reason": "threshold",
  "result": {
    "summary": "Summary of conversation...",
    "firstKeptEntryId": "abc123",
    "tokensBefore": 150000,
    "estimatedTokensAfter": 32000,
    "usage": {"...": "..."},
    "details": {}
  },
  "aborted": false,
  "willRetry": false
}
```

`compaction_end` 的三种结束状态判定规则非常清晰：

1. **压缩成功**：`result` 字段存在，`aborted` 为 `false`。若本次是因上下文溢出触发并成功恢复，Pi 会在重试原提示词前将 `willRetry` 设为 `true`。
2. **压缩被中止**：`result` 字段缺省，`aborted` 为 `true`。
3. **压缩失败**：`result` 字段缺省，`aborted` 为 `false`，且包含 `errorMessage` 字符串说明失败原因。

### 8. 重试事件（Retry）

Pi 将“助手回合重试”和“摘要生成重试（压缩/分支摘要）”区分为了两组独立事件：

**（1）助手回合自动重试（transient error，如 429 限流、529 过载、5xx）**：

```json
{"type":"auto_retry_start","attempt":1,"maxAttempts":3,"delayMs":2000,"errorMessage":"529 overloaded"}
{"type":"auto_retry_end","success":true,"attempt":2}
```

如果所有重试次数耗尽仍最终失败，`auto_retry_end` 的 `success` 为 `false`，并额外携带 `finalError` 字符串描述最终错误。

**（2）压缩与分支摘要重试**：

```json
{"type":"summarization_retry_scheduled","attempt":1,"maxAttempts":3,"delayMs":2000,"errorMessage":"terminated"}
{"type":"summarization_retry_attempt_start","source":"compaction","reason":"threshold"}
{"type":"summarization_retry_finished"}
```

其中 `summarization_retry_attempt_start` 的字段约定如下：
- 压缩重试时：`source` 为 `"compaction"`，`reason` 为 `"manual"`、`"threshold"` 或 `"overflow"`；
- 分支摘要重试时：`source` 为 `"branchSummary"`，`reason` 字段**缺省**。

### 9. RPC 模式专属事件

以下两类事件只会在 `--mode rpc` 下出现，不会出现在一次性 `--mode json` 中：

- **`bash_execution_update`**：当你通过 RPC 直接发送 `bash` 命令时，命令每产出一块输出就会推送一条此事件。它的可选字段 `id` 与发起该 `bash` 命令时传入的 `id` 一致。**重要优势**：即使最终的 `bash` 命令响应因输出过大而被截断，这些流式事件依然会完整推送**全部原始输出**：

```json
{"type":"bash_execution_update","id":"req-1","delta":"total 48\n"}
```

- **`extension_error`**：当某个扩展的事件处理函数抛出未捕获异常时广播，方便宿主界面展示诊断告警：

```json
{"type":"extension_error","extensionPath":"/path/to/extension.ts","event":"tool_call","error":"Error message"}
```

> **边界提示**：后文第五部分讲解的 `extension_ui_request` / `extension_ui_response` 属于独立的 RPC 扩展 UI 子协议，并不归属 `AgentSessionEvent` 联合类型。

### 10. TypeScript 协议类型与命令行解析实战

在进程内 SDK 中使用的是 `AgentSessionEvent`；而 JSON 与 RPC 线上流只对 `message_update` 做增量变换。`@earendil-works/pi-coding-agent` 直接导出了对应的精确 TypeScript 类型 `JsonAgentSessionEvent`（源码见 [`json-event.ts`](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/src/modes/json-event.ts)）：

```typescript
type WithoutPartial<T> = T extends { partial: unknown } ? Omit<T, "partial"> : T;

type JsonAssistantMessageEvent<T> = T extends { type: "toolcall_start"; partial: unknown }
  ? WithoutPartial<T> & { id: string; toolName: string }
  : WithoutPartial<T>;

type JsonAgentSessionEvent =
  | Exclude<AgentSessionEvent, { type: "message_update" }>
  | {
      type: "message_update";
      usage: Usage;
      assistantMessageEvent: JsonAssistantMessageEvent<AssistantMessageEvent>;
    };
```

在命令行日常排查或脚本采集时，最轻量的用法是直接把 `--mode json` 的输出喂给 `jq`（记得将 `stderr` 重定向到 `/dev/null` 以免诊断信息混入）：

```bash
# 只提取所有已完成消息（用户、助手与工具结果）
pi --mode json "List files" 2>/dev/null | jq -c 'select(.type == "message_end")'
```

---

## 第三部分：RPC 双向控制协议（`--mode rpc`）

当你需要构建一个长期在线的宿主程序——比如 VS Code / Neovim 插件、Electron 桌面端、Web 聊天工作台或 Python 多智能体调度器——就需要启用 **RPC 模式**。

### 1. 启动 RPC 模式

```bash
pi --mode rpc --no-session
```

启动时，所有常规 CLI 参数依然有效（完整参数说明见[第 10 篇：CLI 与集成](../pi-10-automation-sdk/index.md)，以本机安装的 `pi --help` 为准），常用的启动组合包括：

- `--provider` / `--model`：指定初始模型提供方与模型 ID；
- `--name`（或 `-n`）：为当前会话预设初始显示名称；
- `--no-session`：不持久化会话文件（适合无状态调用或单次沙箱）；
- `--session-dir`：指定会话 JSONL 文件的保存目录。

> **注意**：RPC 模式会**拒绝**命令行位置参数中的 `@file` 提示词写法。请统一在进程启动后通过 `stdin` 发送 `prompt` 命令提交提示词。

### 2. 协议记录体系与双向交互全景

RPC 协议基于 `stdin` 和 `stdout` 建立全双工通信，包含**三大核心记录家族**（命令 `command`、响应 `response`、会话事件 `event`），再加上负责宿主代理弹窗的**第四类双向子协议（Extension UI）**：

![RPC 双向控制协议与 Extension UI 宿主回调交互全景图](fig-rpc-bidirectional.svg)
*点击图片可放大查看细节*

| 传输方向 | 记录类别 | 核心职责 |
|---|---|---|
| `stdin`（宿主 → Pi） | **Command（命令）** | 请求 Pi 发送提示词、查询状态、切换模型/思考深度、执行 Bash 或管理会话树 |
| `stdout`（Pi → 宿主） | **`response`（响应）** | 汇报某一条命令是否执行成功，并返回结构化 `data` 或 `error` |
| `stdout`（Pi → 宿主） | **Session Event（会话事件）** | 异步推送运行、流式文本、工具执行、队列、压缩、重试等实时活动（与第二部分完全一致） |
| 双向（Pi ↔ 宿主） | **Extension UI（扩展 UI 子协议）** | 在 Pi 与宿主界面之间转发扩展的对话框交互与状态栏/通知更新（详见第五部分） |

### 3. 请求与响应的 ID 关联机制

每一条发送到 `stdin` 的命令都可以携带一个可选的字符串字段 `id`，Pi 返回的对应 `response` 会原样回传该 `id`：

```json
{"id":"req-1","type":"get_state"}
{"id":"req-1","type":"response","command":"get_state","success":true,"data":{"...":"..."}}
```

请牢记三条关联原则：

1. **按 `id` 关联，切勿假设先发先回**：只要同时可能有超过一条命令在途（in-flight），就务必为每条命令分配全局唯一的 `id`。Pi 内部对命令的处理是异步的，响应顺序不一定与发送顺序一致。
2. **会话事件通常没有命令 ID——只有一个例外**：会话事件描述的是整体会话活动，通常不带 `id`；**`bash_execution_update` 是唯一例外**——如果发起 `bash` 命令时提供了 `id`，它流式吐出的每一条 `bash_execution_update` 都会带上同一个 `id`。
3. **`extension_ui_response` 走独立关联**：它必须回传对应 `extension_ui_request` 带来的 `id`，并且**不会**触发 Pi 返回一条普通命令 `response`。

### 4. 运行生命周期与竞态防坑指南

向 RPC 子进程发送 `prompt` 后，务必分清**“命令受理”**与**“推理完成”**这两个阶段：

```json
{"id":"req-2","type":"prompt","message":"Review this repository"}
{"id":"req-2","type":"response","command":"prompt","success":true,"data":{"disposition":"started"}}
```

1. **收到 `response` 只代表已受理**：`success: true` 仅仅说明提示词已经被接受、排入队列或由扩展命令接管，并不代表模型已经输出完毕。
2. **必须检查 `data.disposition`**：
   - `"started"`：已启动一轮新运行，继续消费后续事件直至 `agent_settled`；
   - `"queued"`：当前正在运行，该提示词已按 `streamingBehavior` 排入队列；
   - `"handled"`：被某个扩展命令或输入拦截器直接消费了——**没有为此提示词启动新的 Agent 运行，因此绝对不要傻等 `agent_settled`**，否则客户端会永久挂起！
3. **先订阅事件，再发送 `prompt`**：为了避免极快完成的请求在监听器注册前就发完了事件，务必在发 `prompt` **之前**就挂载事件监听器。若使用 TypeScript `RpcClient`：
   - 推荐直接调用 `RpcClient.promptAndWait()`（内部已处理好订阅顺序）；
   - 如果拆开调用，请先注册事件监听器，再调 `prompt()`，并且**仅在运行确实处于活跃状态时**才调用 `waitForIdle()`。

### 5. 错误处理模型

RPC 协议对不同层级的错误做了严格分层：

- **命令级失败**：返回一条 `success: false` 且携带 `error` 描述的 `response`：

```json
{"id":"req-3","type":"response","command":"set_model","success":false,"error":"Model not found: invalid/model"}
```

- **JSON 语法解析失败**：如果写入 `stdin` 的一行不是合法 JSON，Pi 无法提取 `id`，会返回一条不带 `id`、且 `command` 固定为 `"parse"` 的错误响应：

```json
{"type":"response","command":"parse","success":false,"error":"Failed to parse command: Unexpected token..."}
```

- **受理后的运行时失败**：一旦 `prompt` 返回了 `success: true`，之后发生的 Provider 接口报错、网络中断或人为中止，都会通过正常的**消息和事件流**上报（例如带错误信息的 `message_end`、`auto_retry_*` 或 `agent_settled`），**绝不会**针对同一个 `id` 再发第二条 `response`。
- **宿主自身必须兜底的异常**：子进程启动失败（例如找不到 `pi` 可执行文件）、进程意外退出（监控退出码）、`stderr` 错误日志采集、用户主动取消以及宿主侧超时截止时间（deadline）。

### 6. 优雅关闭（Graceful Shutdown）

想要干干净净地关闭 RPC 子进程、避免损坏正在刷盘的会话 JSONL 文件，请遵循官方关闭协议：

1. **首选方式——关闭子进程的 `stdin`（发送 EOF）**：收到 `stdin` EOF 后，Pi 会进入有序停机流程，清理当前运行时并等待正在进行的收尾工作完成后正常退出。宿主应给予合理的宽限时间等待 `wait()` 返回，再考虑强杀。
2. **信号方式——`SIGTERM` 与 `SIGHUP`**：同样会触发有序停机。**非常贴心的幂等设计**：一旦停机流程已经启动（无论是 `stdin` EOF 还是信号触发），后续再收到 `stdin` EOF 或**单次**信号都不会粗暴打断停机；只有收到**第二次信号**才会立刻强制退出。因此，**同时关闭 `stdin` 并发送一次 `SIGTERM` 是完全安全的**！
3. **扩展主动请求的关停（`ctx.shutdown()`）**：
   - 如果此时会话空闲且没有正在处理的命令，Pi 立即退出；
   - 否则，Pi 会等到当前命令执行完毕（若是 `prompt`，则等到该次运行彻底 settle）或活跃运行发出 `agent_settled` 后再优雅退出；
   - 边界情况：如果扩展触发了一次压缩，且在压缩进行中调用了 `ctx.shutdown()`，Pi 会等待下一次命令或下一次运行结束后再关停。

### 7. 最小化可运行 RPC 客户端（Python）

下面这段官方最小示例只有不到 30 行，却完美遵守了二进制 LF 分帧（不设 `text=True`，直接操作 `bytes`，彻底免疫 `U+2028` / `U+2029`）、流式文本打印、`agent_settled` 终止判定和 `stdin.close()` 优雅退出：

```python
import json
import subprocess

process = subprocess.Popen(
    ["pi", "--mode", "rpc", "--no-session"],
    stdin=subprocess.PIPE,
    stdout=subprocess.PIPE,
)

assert process.stdin is not None
assert process.stdout is not None

command = {"id": "prompt-1", "type": "prompt", "message": "Hello"}
process.stdin.write(json.dumps(command).encode("utf-8") + b"\n")
process.stdin.flush()

while line := process.stdout.readline():
    record = json.loads(line)
    if record.get("type") == "message_update":
        update = record["assistantMessageEvent"]
        if update["type"] == "text_delta":
            print(update["delta"], end="", flush=True)
    elif record.get("type") == "agent_settled":
        print()
        break

process.stdin.close()
process.wait()
```

对于需要长期维护的 TypeScript 项目，请参考官方仓库中的类型定义 [`rpc-types.ts`](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/src/modes/rpc/rpc-types.ts)、封装客户端 [`RpcClient`](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/src/modes/rpc/rpc-client.ts)，以及仓库内置的示例文件 `examples/rpc-client.ts`（注意该示例指向已构建产物 `dist/cli.js`，需先完成 CLI 构建）。

---

## 第四部分：RPC 命令完全参考手册（全部 11 大类 · 33 个命令）

这是整套协议的核心字典。每一条命令都以单行 JSON 发送到 `stdin`（均可附带可选字段 `"id": "<string>"`），每一条成功或失败的结果都会在 `stdout` 返回对应 `"type": "response"` 记录。

先用一张总览表建立全局地图：

| 类别 | 包含命令（共 33 个） | 核心用途 |
|---|---|---|
| **1. Prompting（提问与控制）** | `prompt`, `steer`, `follow_up`, `abort`, `clear_queue`, `new_session` | 发问、图文输入、实时纠偏、队列清空、中止与开新会话 |
| **2. State（状态与消息）** | `get_state`, `get_messages` | 读取会话运行状态、活跃上下文消息数组 |
| **3. Model（模型管理）** | `set_model`, `cycle_model`, `get_available_models` | 指定/轮换模型、枚举所有已配置模型 |
| **4. Thinking（思考深度）** | `set_thinking_level`, `cycle_thinking_level`, `get_available_thinking_levels` | 设置/轮换/查询当前模型支持的思考档位 |
| **5. Queue modes（队列策略）** | `set_steering_mode`, `set_follow_up_mode` | 配置纠偏与追问消息是逐条投递还是批量投递 |
| **6. Compaction（上下文压缩）** | `compact`, `set_auto_compaction` | 手动压缩上下文、开关自动压缩 |
| **7. Retry（重试控制）** | `set_auto_retry`, `abort_retry` | 开关瞬态错误自动重试、中止正在倒计时的重试 |
| **8. Bash（Shell 执行）** | `bash`, `abort_bash` | 直接执行 Shell 命令并控制其是否注入下一次 LLM 上下文 |
| **9. Session（会话与树管理）** | `get_session_stats`, `export_html`, `switch_session`, `fork`, `clone`, `get_fork_messages`, `get_entries`, `get_tree`, `get_last_assistant_text`, `set_session_name` | 统计费用与窗口占用、导出 HTML、切换/分叉/克隆、增量游标拉取条目、读取整棵会话树、重命名 |
| **10. Discoverable commands** | `get_commands` | 查询所有可通过 `/name` 触发的扩展命令、模板与 Skill |
| **11. Model 对象结构** | `Model` 共享数据结构 | 模型查询与切换接口统一返回的完整元数据与单价格式 |

下面按 11 个大类逐条展开完整规范。

---

### 4.1 提问、插队与运行控制（Prompting）

#### `prompt`

向 Agent 发送一条用户提示词。命令受理、入队或由扩展消费后立即返回 `response`，实际推理过程通过后续事件流异步推送。

基础请求：

```json
{"id": "req-1", "type": "prompt", "message": "Hello, world!"}
```

携带图片（可选字段 `images`，每项采用 `ImageContent` 格式）：

```json
{
  "type": "prompt",
  "message": "What's in this image?",
  "images": [
    {
      "type": "image",
      "data": "base64-encoded-data",
      "mimeType": "image/png"
    }
  ]
}
```

**正在流式运行时发送（`streamingBehavior` 必填）**：如果 Agent 当前正在运行，**必须**提供 `streamingBehavior` 字段指明排队策略，否则命令直接返回 `success: false` 错误：

```json
{"type": "prompt", "message": "New instruction", "streamingBehavior": "steer"}
```

- `"steer"`：运行中插队纠偏。消息将在**当前助手回合执行完工具调用后、下一次调用 LLM 之前**送达。
- `"followUp"`：排队追问。等待当前 Agent 彻底停下来（无更多工具调用和纠偏消息）之后再送达。

**特殊规则**：
- **扩展命令（Extension commands）**：如果 `message` 是一个扩展注册的斜杠命令（如 `/mycommand`），**即使当前正在流式运行也会立即执行**，由扩展自行决定是否通过 `pi.sendMessage()` 与模型交互。
- **输入自动展开**：Skill 命令（`/skill:name`）与提示词模板（`/template`）会在发送或入队前自动展开。

响应格式：

```json
{"id": "req-1", "type": "response", "command": "prompt", "success": true, "data": {"disposition": "started"}}
```

- `data.disposition` 的三种取值：
  - `"handled"`：被某个扩展命令或输入处理器直接消费；
  - `"queued"`：在运行中被 Pi 排入队列；
  - `"started"`：被 Pi 受理并启动了一轮新运行。
  （注意：`disposition` 只描述本次提交的提示词本身，不涵盖扩展额外自行发起的异步工作，也不担保运行最终一定成功。）
- `success: true` 仅代表受理/入队/处理成功；`success: false` 代表受理前即被拒绝。受理之后的运行错误走事件流，不会再针对同一个 `id` 发第二条 `response`。

#### `steer`

在 Agent 运行期间向纠偏队列压入一条消息，会在当前助手回合工具执行完毕后、下一次 LLM 请求前注入。支持自动展开 Skill 命令和提示词模板，但**不允许**传入扩展命令（扩展命令请走 `prompt`）。支持可选的 `images` 字段（与 `prompt` 相同的 `ImageContent` 格式）。

```json
{"type": "steer", "message": "Stop and do this instead"}
```

带图片：

```json
{"type": "steer", "message": "Look at this instead", "images": [{"type": "image", "data": "base64-encoded-data", "mimeType": "image/png"}]}
```

响应：

```json
{"type": "response", "command": "steer", "success": true, "data": {"disposition": "queued"}}
```

`data.disposition` 为 `"handled"`（被输入处理器消费）或 `"queued"`（已入队，含被处理器改写后入队；不保证后续不会被清空或消费）。投递模式受下文 `set_steering_mode` 控制。

#### `follow_up`

向追问队列压入一条消息，直到 Agent 完成当前工作（不再有工具调用或纠偏消息）后才会触发。同样支持自动展开 Skill 与模板、支持可选 `images`，且**不允许**传入扩展命令。

```json
{"type": "follow_up", "message": "After you're done, also do this"}
```

带图片：

```json
{"type": "follow_up", "message": "Also check this image", "images": [{"type": "image", "data": "base64-encoded-data", "mimeType": "image/png"}]}
```

响应：

```json
{"type": "response", "command": "follow_up", "success": true, "data": {"disposition": "queued"}}
```

`data.disposition` 同 `steer`（`"handled"` 或 `"queued"`）。投递模式受下文 `set_follow_up_mode` 控制。

#### `abort`

中止当前正在执行的操作，并**等待会话彻底进入空闲状态后**才返回响应。

```json
{"type": "abort"}
```

响应：

```json
{"type": "response", "command": "abort", "success": true}
```

#### `clear_queue`

清空当前所有排队中的 `steering` 和 `followUp` 消息，并将它们的原文列表返回给客户端。

```json
{"type": "clear_queue"}
```

响应：

```json
{
  "type": "response",
  "command": "clear_queue",
  "success": true,
  "data": {
    "steering": ["Change direction"],
    "followUp": ["Summarize when finished"]
  }
}
```

> **交互体验关键技巧（复刻终端 Esc 行为）**：如果会话队列里还留着消息，单独调用 `abort` 只会打断当前这一轮，Pi 接着仍会把队列里的消息继续跑完！如果你想在自研前端里复刻终端按 `Esc` “一键打断并把还没发出去的话退回输入框”的丝滑体验，请务必**先发 `clear_queue`，再发 `abort`**，然后把 `clear_queue` 返回的文本回填到前端输入框中。

#### `new_session`

开启一个全新的空白会话。该操作可能被扩展的 `session_before_switch` 钩子拦截取消。

```json
{"type": "new_session"}
```

支持传入可选的 `parentSession` 字段用于记录父会话溯源路径：

```json
{"type": "new_session", "parentSession": "/path/to/parent-session.jsonl"}
```

响应（未被拦截 / 被扩展取消）：

```json
{"type": "response", "command": "new_session", "success": true, "data": {"cancelled": false}}
```

```json
{"type": "response", "command": "new_session", "success": true, "data": {"cancelled": true}}
```

---

### 4.2 会话状态与消息查询（State）

#### `get_state`

一次性获取当前会话的完整运行状态快照（共 12 个核心字段）：

```json
{"type": "get_state"}
```

响应：

```json
{
  "type": "response",
  "command": "get_state",
  "success": true,
  "data": {
    "model": {"...": "..."},
    "thinkingLevel": "medium",
    "isStreaming": false,
    "isCompacting": false,
    "steeringMode": "all",
    "followUpMode": "one-at-a-time",
    "sessionFile": "/path/to/session.jsonl",
    "sessionId": "abc123",
    "sessionName": "my-feature-work",
    "autoCompactionEnabled": true,
    "messageCount": 5,
    "pendingMessageCount": 0
  }
}
```

字段补充说明：
- `model`：完整的 `Model` 对象（结构见 4.11 节）；若当前尚未选中任何模型，则该字段缺省。
- `sessionName`：通过 `set_session_name`（或启动参数 `--name`）设置的显示名称；未设置时该字段缺省。

#### `get_messages`

获取当前活跃对话上下文中的所有消息列表：

```json
{"type": "get_messages"}
```

响应：

```json
{
  "type": "response",
  "command": "get_messages",
  "success": true,
  "data": {"messages": ["..."]}
}
```

`messages` 数组元素均为标准的 `AgentMessage` 对象（详见[第 11 篇：消息类型系统](../pi-11-session-internals/index.md)）。

---

### 4.3 模型切换与列表（Model）

#### `set_model`

按 `provider` 和 `modelId` 精确切换到指定模型。

```json
{"type": "set_model", "provider": "anthropic", "modelId": "claude-sonnet-4-20250514"}
```

响应的 `data` 即切换后的完整 `Model` 对象（见 4.11 节）：

```json
{
  "type": "response",
  "command": "set_model",
  "success": true,
  "data": {"id": "claude-sonnet-4-20250514", "...": "..."}
}
```

#### `cycle_model`

按顺序轮换到下一个可用模型。如果当前只配置了一个可用模型，响应中 `data` 为 `null`。

```json
{"type": "cycle_model"}
```

响应：

```json
{
  "type": "response",
  "command": "cycle_model",
  "success": true,
  "data": {
    "model": {"...": "..."},
    "thinkingLevel": "medium",
    "isScoped": false
  }
}
```

其中 `model` 为完整的 `Model` 对象，`thinkingLevel` 为切换后自动适配的思考档位，`isScoped` 表示是否在受限作用域（scoped models）内轮换。

#### `get_available_models`

列出当前环境中所有已配置且可用的模型定义：

```json
{"type": "get_available_models"}
```

响应（`models` 为完整 `Model` 对象数组）：

```json
{
  "type": "response",
  "command": "get_available_models",
  "success": true,
  "data": {
    "models": [{"...": "..."}]
  }
}
```

---

### 4.4 思考深度控制（Thinking）

#### `set_thinking_level`

为支持推理（reasoning）的模型设置思考深度档位：

```json
{"type": "set_thinking_level", "level": "high"}
```

全部合法档位：`"off"`、`"minimal"`、`"low"`、`"medium"`、`"high"`、`"xhigh"`、`"max"`。

> **档位可见性说明**：`"xhigh"` 与 `"max"` 仅在当前所选模型实际支持时才暴露；部分前沿模型（包括 GPT-5.6）会同时支持并暴露这两个高档位。

响应：

```json
{"type": "response", "command": "set_thinking_level", "success": true}
```

#### `cycle_thinking_level`

在当前模型支持的思考档位之间循环切换。若当前模型不支持思考推理，返回 `data: null`。

```json
{"type": "cycle_thinking_level"}
```

响应：

```json
{
  "type": "response",
  "command": "cycle_thinking_level",
  "success": true,
  "data": {"level": "high"}
}
```

#### `get_available_thinking_levels`

查询当前模型支持的所有思考档位列表。对于不支持推理的模型，返回 `["off"]`。

```json
{"type": "get_available_thinking_levels"}
```

响应：

```json
{
  "type": "response",
  "command": "get_available_thinking_levels",
  "success": true,
  "data": {
    "levels": ["off", "minimal", "low", "medium", "high"]
  }
}
```

---

### 4.5 队列投递策略（Queue modes）

#### `set_steering_mode`

控制通过 `steer`（或带 `"streamingBehavior": "steer"` 的 `prompt`）排入的纠偏消息如何被消费：

```json
{"type": "set_steering_mode", "mode": "one-at-a-time"}
```

可选 `mode`：
- `"all"`：在当前助手回合工具执行完毕后，**一次性**把队列里积压的全部纠偏消息一起送给模型；
- `"one-at-a-time"`（**默认**）：每完成一个助手回合，只从队列头部取出**一条**纠偏消息送达。

响应：

```json
{"type": "response", "command": "set_steering_mode", "success": true}
```

#### `set_follow_up_mode`

控制通过 `follow_up`（或带 `"streamingBehavior": "followUp"` 的 `prompt`）排入的追问消息如何被消费：

```json
{"type": "set_follow_up_mode", "mode": "one-at-a-time"}
```

可选 `mode`：
- `"all"`：等 Agent 彻底完成当前工作后，**一次性**投递队列中全部追问消息；
- `"one-at-a-time"`（**默认**）：每当 Agent 完成一轮任务停下来，只取出**一条**追问消息继续执行。

响应：

```json
{"type": "response", "command": "set_follow_up_mode", "success": true}
```

---

### 4.6 上下文压缩控制（Compaction）

#### `compact`

手动触发对话上下文压缩，降低上下文 Token 占用。支持可选字段 `customInstructions` 指导摘要侧重点。

```json
{"type": "compact"}
```

带自定义摘要指令：

```json
{"type": "compact", "customInstructions": "Focus on code changes"}
```

响应：

```json
{
  "type": "response",
  "command": "compact",
  "success": true,
  "data": {
    "summary": "Summary of conversation...",
    "firstKeptEntryId": "abc123",
    "tokensBefore": 150000,
    "estimatedTokensAfter": 32000,
    "usage": {
      "input": 32000,
      "output": 1200,
      "cacheRead": 0,
      "cacheWrite": 0,
      "totalTokens": 33200,
      "cost": {
        "input": 0.01,
        "output": 0.02,
        "cacheRead": 0,
        "cacheWrite": 0,
        "total": 0.03
      }
    },
    "details": {}
  }
}
```

字段语义提示：
- `estimatedTokensAfter` 是压缩完成后对重建上下文做的**启发式估算值**，并非 Provider 返回的精确计费 Token 数；
- `usage` 记录生成摘要所消耗的 LLM 调用用量；若会话接入了自定义压缩扩展处理器，该字段可能被省略。

#### `set_auto_compaction`

开启或关闭上下文临近上限时的自动压缩开关：

```json
{"type": "set_auto_compaction", "enabled": true}
```

响应：

```json
{"type": "response", "command": "set_auto_compaction", "success": true}
```

---

### 4.7 自动重试控制（Retry）

#### `set_auto_retry`

开启或关闭遇到瞬态错误（如过载 529、限流 429、5xx 服务端异常）时的自动指数退避重试：

```json
{"type": "set_auto_retry", "enabled": true}
```

响应：

```json
{"type": "response", "command": "set_auto_retry", "success": true}
```

#### `abort_retry`

立即取消正在倒计时等待中的重试，并停止继续重试：

```json
{"type": "abort_retry"}
```

响应：

```json
{"type": "response", "command": "abort_retry", "success": true}
```

---

### 4.8 Shell 命令执行（Bash）

#### `bash`

直接执行一条 Shell 命令，并（默认）将其输出纳入后续对话上下文。命令运行期间，输出会实时通过 `bash_execution_update` 事件流式推送；命令结束后再返回汇总的 `response`。

```json
{"id": "req-1", "type": "bash", "command": "ls -la"}
```

可选参数：
- `excludeFromContext`（布尔值）：设为 `true` 时，命令执行记录仍会保存在会话中，但**不会**在下一次发 `prompt` 时注入给大模型上下文（非常适合宿主界面做只看不喂给 AI 的快捷诊断命令）。
- 建议始终传入 `id`，以便把异步推送的 `bash_execution_update` 事件精准关联回本次命令。

未截断时的响应：

```json
{
  "id": "req-1",
  "type": "response",
  "command": "bash",
  "success": true,
  "data": {
    "output": "total 48\ndrwxr-xr-x ...",
    "exitCode": 0,
    "cancelled": false,
    "truncated": false
  }
}
```

如果输出过长触发截断，`truncated` 为 `true`，同时附带保存完整输出的临时文件路径 `fullOutputPath`；若因临时目录空间已满等原因未能落盘，则改为返回 `fullOutputError` 说明失败原因：

```json
{
  "type": "response",
  "command": "bash",
  "success": true,
  "data": {
    "output": "truncated output...",
    "exitCode": 0,
    "cancelled": false,
    "truncated": true,
    "fullOutputPath": "/tmp/pi-bash-abc123.log"
  }
}
```

**机制揭秘：`bash` 结果是如何送达大模型的？**

1. 发送 `bash` 命令后会立即在本地执行并返回 `BashResult`，同时 Pi 会在内部创建一条 `BashExecutionMessage` 写入 Agent 消息状态。
2. 当你发送**下一次 `prompt`** 时，Pi 在组装请求发给模型前会对上下文消息做转换：只要该命令未设置 `excludeFromContext: true`，这条 `BashExecutionMessage` 就会自动转换为如下格式的 `UserMessage`：

````markdown
Ran `ls -la`
```
total 48
drwxr-xr-x ...
```
````

这意味着两点重要特性：
- 包含在上下文里的 Bash 输出是在**下一次 `prompt`** 时才传给模型，而不是执行完立刻触发 LLM 推理；
- 你可以在一次 `prompt` 之前连续执行多条 `bash` 命令，所有未设 `excludeFromContext: true` 的输出都会一并汇入下次提问的上下文。

#### `abort_bash`

中止当前正在运行的 `bash` 命令：

```json
{"type": "abort_bash"}
```

响应：

```json
{"type": "response", "command": "abort_bash", "success": true}
```

---

### 4.9 会话统计、导出与树状管理（Session）

这一组包含 10 个强大命令，覆盖了用量统计、HTML 导出、多会话切换、树状分叉与增量游标同步。

#### `get_session_stats`

获取累计 Token 消耗、费用统计以及当前上下文窗口占用情况：

```json
{"type": "get_session_stats"}
```

响应：

```json
{
  "type": "response",
  "command": "get_session_stats",
  "success": true,
  "data": {
    "sessionFile": "/path/to/session.jsonl",
    "sessionId": "abc123",
    "userMessages": 5,
    "assistantMessages": 5,
    "toolCalls": 12,
    "toolResults": 12,
    "totalMessages": 22,
    "tokens": {
      "input": 50000,
      "output": 10000,
      "cacheRead": 40000,
      "cacheWrite": 5000,
      "total": 105000
    },
    "cost": 0.45,
    "contextUsage": {
      "tokens": 60000,
      "contextWindow": 200000,
      "percent": 30
    }
  }
}
```

口径与边界说明：
- `tokens` 与 `cost` 统计涵盖整个会话中的**助手消息、工具自身上报的用量，以及压缩/分支摘要生成的全部开销**；
- `contextUsage` 给出的是 Pi 用于自动压缩判定和状态栏显示的当前上下文窗口估算值；
- 若尚未选择模型或没有上下文窗口信息，`contextUsage` 字段缺省；
- **刚完成一次压缩之后**，`contextUsage.tokens` 和 `contextUsage.percent` 会暂时变为 `null`，直到压缩后产生一条新的助手回复带来真实用量数据后才会恢复数值。

#### `export_html`

将当前会话导出为独立可浏览的 HTML 文件：

```json
{"type": "export_html"}
```

指定自定义导出路径：

```json
{"type": "export_html", "outputPath": "/tmp/session.html"}
```

响应：

```json
{
  "type": "response",
  "command": "export_html",
  "success": true,
  "data": {"path": "/tmp/session.html"}
}
```

#### `switch_session`

加载并切换到另一个已有的会话 JSONL 文件。可能被扩展的 `session_before_switch` 处理器取消。

```json
{"type": "switch_session", "sessionPath": "/path/to/session.jsonl"}
```

响应（成功切换 / 被扩展取消）：

```json
{"type": "response", "command": "switch_session", "success": true, "data": {"cancelled": false}}
```

```json
{"type": "response", "command": "switch_session", "success": true, "data": {"cancelled": true}}
```

#### `fork`

从当前活跃分支上的某条历史用户消息处创建新分叉（Fork）。可能被扩展的 `session_before_fork` 处理器取消。成功后会返回被分叉那条用户消息的原始文本（方便前端回填到输入框继续修改重发）。

```json
{"type": "fork", "entryId": "abc123"}
```

响应（成功 / 被扩展取消）：

```json
{
  "type": "response",
  "command": "fork",
  "success": true,
  "data": {"text": "The original prompt text...", "cancelled": false}
}
```

```json
{
  "type": "response",
  "command": "fork",
  "success": true,
  "data": {"cancelled": true}
}
```

#### `clone`

在当前叶子节点位置，将整条活跃分支原样复制到一个全新的会话中。同样可能被扩展的 `session_before_fork` 处理器取消。

```json
{"type": "clone"}
```

响应（成功 / 被扩展取消）：

```json
{"type": "response", "command": "clone", "success": true, "data": {"cancelled": false}}
```

```json
{"type": "response", "command": "clone", "success": true, "data": {"cancelled": true}}
```

#### `get_fork_messages`

获取当前会话中所有可用于执行 `fork` 的用户消息列表（返回其 `entryId` 与文本预览）：

```json
{"type": "get_fork_messages"}
```

响应：

```json
{
  "type": "response",
  "command": "get_fork_messages",
  "success": true,
  "data": {
    "messages": [
      {"entryId": "abc123", "text": "First prompt..."},
      {"entryId": "def456", "text": "Second prompt..."}
    ]
  }
}
```

#### `get_entries`

按追加顺序返回会话中的全部条目（不含首行 `SessionHeader`）。由于 Pi 的会话本质是一棵只追加、条目 ID 永久稳定的树（详见[第 11 篇：JSONL 会话树](../pi-11-session-internals/index.md)），条目 `id` 天然可以充当**持久化增量游标**：传入上次读到的最后一条 ID 作为 `since`，即可只拉取严格在其之后的新增条目——即使客户端重启重连也同样有效！

> **与 `get_messages` 的本质区别**：`get_messages` 只返回压缩后当前活跃分支送给模型的消息；而 `get_entries` 返回底层全量日志，**包含压缩前的历史记录以及被放弃的其他分支**。

全量获取或增量游标获取：

```json
{"type": "get_entries"}
```

```json
{"type": "get_entries", "since": "abc123"}
```

响应：

```json
{
  "type": "response",
  "command": "get_entries",
  "success": true,
  "data": {
    "entries": [
      {
        "type": "message",
        "id": "def456",
        "parentId": "abc123",
        "timestamp": "...",
        "message": {"role": "user", "...": "..."}
      }
    ],
    "leafId": "def456"
  }
}
```

- `leafId` 为当前活跃叶子节点的条目 ID（空会话时为 `null`），客户端一次往返就能立刻发现活跃分支是否发生了跳转；
- 如果传入的 `since` 在当前会话中找不到任何匹配条目，响应将返回 `success: false`。

#### `get_tree`

以嵌套树形结构返回整个会话。每个树节点的结构为 `{ entry, children, label?, labelTimestamp? }`。

```json
{"type": "get_tree"}
```

响应：

```json
{
  "type": "response",
  "command": "get_tree",
  "success": true,
  "data": {
    "tree": [
      {
        "entry": {"type": "message", "id": "abc123", "parentId": null, "...": "..."},
        "children": [
          {"entry": {"type": "message", "id": "def456", "parentId": "abc123", "...": "..."}, "children": []}
        ]
      }
    ],
    "leafId": "def456"
  }
}
```

> **为什么 `tree` 是一个数组而不是单个根节点？** 因为会话导航 API 允许在同一个会话文件里创建多个根节点，且如果出现父链断裂的孤立条目（orphaned entries），它们也会作为独立根节点出现在该数组中。

#### `get_last_assistant_text`

提取最后一条包含正文文本的助手回复内容。如果最后几条助手消息来自被中止/失败的回合，或者只发起了工具调用而没有任何文本块，Pi 会自动向前跳过它们。

```json
{"type": "get_last_assistant_text"}
```

响应：

```json
{
  "type": "response",
  "command": "get_last_assistant_text",
  "success": true,
  "data": {"text": "The assistant's response..."}
}
```

若会话中尚不存在任何包含文本的助手消息，则 `text` 为 `null`。

#### `set_session_name`

为当前会话设置一个便于识别的显示名称（会出现在会话列表中）：

```json
{"type": "set_session_name", "name": "my-feature-work"}
```

响应：

```json
{"type": "response", "command": "set_session_name", "success": true}
```

设置后的名称可通过 `get_state` 的 `sessionName` 字段读出（同时会触发 `session_info_changed` 事件）。如果希望启动 RPC 进程时就带上初始名称，直接传 `--name <name>` 或 `-n <name>` 即可。

---

### 4.10 可发现命令列表（Discoverable commands）

#### `get_commands`

列出当前会话里所有可用的斜杠命令（包含扩展命令、提示词模板与 Skills），方便 IDE 或自定义前端渲染 `/` 自动补全菜单。要执行其中任意一条命令，只需给名称加上 `/` 前缀并通过 `prompt` 发送即可。

```json
{"type": "get_commands"}
```

响应：

```json
{
  "type": "response",
  "command": "get_commands",
  "success": true,
  "data": {
    "commands": [
      {
        "name": "fix-tests",
        "description": "Fix failing tests",
        "source": "prompt",
        "sourceInfo": {
          "path": "/home/user/myproject/.pi/agent/prompts/fix-tests.md",
          "source": "local",
          "scope": "project",
          "origin": "top-level"
        }
      }
    ]
  }
}
```

每条命令对象的完整字段说明：

- `name`：命令名（调用时拼成 `/<name>`）；
- `description`：人类可读的简短描述（对扩展命令可选）；
- `source`：命令来源类别：
  - `"extension"`：扩展通过 `pi.registerCommand()` 注册；
  - `"prompt"`：来自提示词模板 `.md` 文件；
  - `"skill"`：来自 Skill 目录（此时 `name` 自带 `skill:` 前缀，例如 `skill:code-review`）；
- `sourceInfo`：注册该命令的资源溯源元数据：
  - `path`：资源文件的绝对路径；
  - `source`：Pi 发现它的方式，如 `"local"`、`"auto"` 或 `"cli"`；
  - `scope`：生效作用域，`"user"`、`"project"` 或 `"temporary"`；
  - `origin`：`"top-level"`（直接加载的资源）或 `"package"`（通过 Pi 包引入的资源）；
  - `baseDir`：当来源为包资源时，给出所属包的根目录路径。

> **重要提醒**：交互式终端的内置 TUI 命令（如 `/settings`、`/hotkeys` 等）**不会**出现在 `get_commands` 列表中——它们只在 TUI 交互模式下生效，即使强行通过 RPC `prompt` 发送也不会执行。

---

### 4.11 共享数据结构：`Model` 对象

`get_state`、`set_model`、`cycle_model`、`get_available_models` 等命令返回的模型定义统一采用如下 `Model` 对象结构（对应 `@earendil-works/pi-ai` 导出的 `Model` TypeScript 类型，自定义模型配置方法详见[第 3 篇：模型、Provider 认证与树状会话管理](../pi-03-models-sessions/index.md)）：

```json
{
  "id": "claude-sonnet-4-20250514",
  "name": "Claude Sonnet 4",
  "api": "anthropic-messages",
  "provider": "anthropic",
  "baseUrl": "https://api.anthropic.com",
  "reasoning": true,
  "input": ["text", "image"],
  "contextWindow": 200000,
  "maxTokens": 16384,
  "cost": {
    "input": 3.0,
    "output": 15.0,
    "cacheRead": 0.3,
    "cacheWrite": 3.75
  }
}
```

| 字段 | 类型 | 含义 |
|---|---|---|
| `id` | `string` | 提供方侧的模型唯一标识（配合 `provider` 用于 `set_model`） |
| `name` | `string` | 界面展示用的模型名称 |
| `api` | `string` | 底层调用协议类型（如 `anthropic-messages`、`openai-responses` 等） |
| `provider` | `string` | 模型提供方标识 |
| `baseUrl` | `string` | API 端点基础地址 |
| `reasoning` | `boolean` | 是否支持思考/推理能力 |
| `input` | `string[]` | 支持的输入模态列表（如 `["text", "image"]`） |
| `contextWindow` | `number` | 上下文窗口总容量（Tokens） |
| `maxTokens` | `number` | 单次最大输出上限（Tokens） |
| `cost` | `object` | 单价对象（`input`、`output`、`cacheRead`、`cacheWrite`），**单位统一为：美元 / 每百万 Token（USD per 1M tokens）** |

---

## 第五部分：RPC 扩展 UI 宿主回调协议（Extension UI）

在[第 8 篇：扩展开发入门](../pi-08-extensions-core/index.md)和[第 9 篇：扩展进阶](../pi-09-extensions-advanced/index.md)中，我们看到扩展可以调用 `ctx.ui.*` 弹出确认框、让用户选择列表项、修改状态栏或发通知。但在 RPC 模式下，Pi 自己并没有接管终端屏幕——屏幕握在宿主程序手里！

为了让同一份扩展既能在终端 TUI 里跑、也能无缝服务于 IDE 和自定义前端，Pi 在 RPC 通道里设计了一套优雅的 **Extension UI 宿主回调子协议**。

### 1. 两大类扩展 UI 方法

所有通过协议透传给宿主的 `ctx.ui` 调用分为两类：

1. **阻塞式对话框方法（Dialog methods，4 个）**：`select`、`confirm`、`input`、`editor`
   - Pi 通过 `stdout` 发出一帧 `extension_ui_request`，随后**挂起等待**，直到宿主在 `stdin` 回传一条带相同 `id` 的 `extension_ui_response`；
   - **服务端自动超时机制**：如果请求里带有 `timeout` 字段（单位：毫秒），**Pi 自身会在超时到期时自动以默认值结束等待**（`select`/`input`/`editor` 得 `undefined`，`confirm` 得 `false`）。宿主客户端不需要自己维护超时定时器！
2. **即发即忘方法（Fire-and-forget methods，5 个）**：`notify`、`setStatus`、`setWidget`、`setTitle`、`set_editor_text`
   - Pi 通过 `stdout` 发出 `extension_ui_request`，**不等待任何响应**。宿主可以把它渲染到通知栏、底栏或标题栏，也可以直接忽略。

### 2. RPC 模式下的能力降级与限制清单

由于 RPC 模式没有直接操作终端屏幕的能力，部分强依赖 TUI 渲染器的 `ExtensionUIContext` 方法会被降级或成为空操作（no-op）：

| `ExtensionUIContext` 方法 | RPC 模式下的实际行为 |
|---|---|
| `custom()` | 返回 `undefined` |
| `onTerminalInput()` | 返回一个空操作（no-op）的取消订阅函数 |
| `setWorkingMessage()`、`setWorkingVisible()`、`setWorkingIndicator()`、`setHiddenThinkingLabel()`、`setFooter()`、`setHeader()`、`addAutocompleteProvider()`、`setEditorComponent()`、`setToolsExpanded()` | 全部为空操作（no-op） |
| `getEditorText()` / `getEditorComponent()` | 分别返回 `""` / `undefined` |
| `getToolsExpanded()` | 返回 `false` |
| `pasteToEditor()` | 直接委托给 `setEditorText()`（发送 `set_editor_text`），不做终端粘贴转义处理 |
| `getAllThemes()` / `getTheme()` | 分别返回 `[]` / `undefined` |
| `setTheme()` | 返回 `{ success: false, error: "Theme switching not supported in RPC mode" }` |

> **扩展作者必看的模式守卫坑**：在 RPC 模式下，**`ctx.mode` 是 `"rpc"`，但 `ctx.hasUI` 依然是 `true`**！因为那 4 个对话框和 5 个通知/状态方法通过子协议都是真实可用的。因此，如果你的扩展里使用了 `custom()` 这类必须依赖真实终端的能力，**切勿只判断 `if (ctx.hasUI)`，而应该明确判断 `if (ctx.mode === "tui")`**！

### 3. Pi 发出的全部 9 种 `extension_ui_request` 报文

所有请求均包含 `"type": "extension_ui_request"`、唯一标识 `"id"` 和方法名 `"method"`。

#### （1）`select`（阻塞式：单选列表）

提示用户从候选列表中选择一项。支持可选 `timeout`（毫秒）：

```json
{
  "type": "extension_ui_request",
  "id": "uuid-1",
  "method": "select",
  "title": "Allow dangerous command?",
  "options": ["Allow", "Block"],
  "timeout": 10000
}
```

期望宿主回传：带 `value`（选中的选项字符串）或 `cancelled: true`。

#### （2）`confirm`（阻塞式：是/否确认框）

提示用户做二次确认。支持可选 `timeout`（毫秒）：

```json
{
  "type": "extension_ui_request",
  "id": "uuid-2",
  "method": "confirm",
  "title": "Clear session?",
  "message": "All messages will be lost.",
  "timeout": 5000
}
```

期望宿主回传：带 `confirmed: true` / `false`，或 `cancelled: true`。

#### （3）`input`（阻塞式：单行文本输入）

提示用户输入自由文本，`placeholder` 可选：

```json
{
  "type": "extension_ui_request",
  "id": "uuid-3",
  "method": "input",
  "title": "Enter a value",
  "placeholder": "type something..."
}
```

期望宿主回传：带 `value`（输入的文本）或 `cancelled: true`。

#### （4）`editor`（阻塞式：多行文本编辑器）

请求宿主打开多行编辑器，`prefill` 为可选预填内容：

```json
{
  "type": "extension_ui_request",
  "id": "uuid-4",
  "method": "editor",
  "title": "Edit some text",
  "prefill": "Line 1\nLine 2\nLine 3"
}
```

期望宿主回传：带 `value`（编辑后的文本）或 `cancelled: true`。

#### （5）`notify`（单向：弹出通知）

展示一条提示通知，无需回传响应。`notifyType` 可选 `"info"`、`"warning"` 或 `"error"`，省略时默认为 `"info"`：

```json
{
  "type": "extension_ui_request",
  "id": "uuid-5",
  "method": "notify",
  "message": "Command blocked by user",
  "notifyType": "warning"
}
```

#### （6）`setStatus`（单向：状态栏项）

在底栏/状态栏中设置或清除指定 `statusKey` 的状态文本，无需响应。将 `statusText` 设为 `undefined`（或直接省略该字段）即表示清除该键：

```json
{
  "type": "extension_ui_request",
  "id": "uuid-6",
  "method": "setStatus",
  "statusKey": "my-ext",
  "statusText": "Turn 3 running..."
}
```

#### （7）`setWidget`（单向：多行挂件面板）

在输入框上方或下方设置/清除一段多行文本挂件，无需响应：

```json
{
  "type": "extension_ui_request",
  "id": "uuid-7",
  "method": "setWidget",
  "widgetKey": "my-ext",
  "widgetLines": ["--- My Widget ---", "Line 1", "Line 2"],
  "widgetPlacement": "aboveEditor"
}
```

- 省略 `widgetLines`（或设为 `undefined`）即清除该挂件；
- `widgetPlacement` 为 `"aboveEditor"`（默认）或 `"belowEditor"`；
- **RPC 限制**：仅支持字符串数组 `string[]`，扩展传入的 TUI 组件工厂函数在 RPC 模式下会被自动忽略。

#### （8）`setTitle`（单向：窗口/标签页标题）

设置宿主窗口或标签页标题，无需响应：

```json
{
  "type": "extension_ui_request",
  "id": "uuid-8",
  "method": "setTitle",
  "title": "pi - my project"
}
```

#### （9）`set_editor_text`（单向：回填输入框文本）

向宿主输入框填入预填文本，无需响应：

```json
{
  "type": "extension_ui_request",
  "id": "uuid-9",
  "method": "set_editor_text",
  "text": "prefilled text for the user"
}
```

> **命名细节避坑**：请特别留意，9 个方法名里前 8 个都是小驼峰或单词（`setStatus`、`setWidget`、`setTitle`），唯独第 9 个是下划线命名 **`set_editor_text`**！写 `switch` 分发分支时千万别凭惯性写成 `setEditorText`。

### 4. 宿主回传的 3 种 `extension_ui_response` 报文

**仅针对 4 个阻塞式对话框方法**（`select`、`confirm`、`input`、`editor`）需要向 `stdin` 回传响应，且 `id` 必须与收到的请求严格匹配：

**（1）值响应（用于 `select`、`input`、`editor`）**：

```json
{"type": "extension_ui_response", "id": "uuid-1", "value": "Allow"}
```

**（2）确认响应（用于 `confirm`）**：

```json
{"type": "extension_ui_response", "id": "uuid-2", "confirmed": true}
```

**（3）取消响应（适用于任意对话框）**：关闭弹窗；扩展侧将收到 `undefined`（针对 `select`/`input`/`editor`）或 `false`（针对 `confirm`）：

```json
{"type": "extension_ui_response", "id": "uuid-3", "cancelled": true}
```

### 5. 完整的宿主 UI 代理交互示例（Python）

下面这段代码演示了一个麻雀虽小、五脏俱全的 RPC 宿主分发器：既能实时打印模型流式输出，又能无缝接管扩展发来的对话框和状态栏更新。官方仓库里也提供了 TypeScript 版参考客户端 `examples/rpc-extension-ui.ts` 与配套演示扩展 `examples/extensions/rpc-demo.ts`，完整联合类型定义见 [`rpc-types.ts`](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/src/modes/rpc/rpc-types.ts)。

```python
import json
import subprocess
import sys


def send_json(proc: subprocess.Popen, payload: dict) -> None:
    assert proc.stdin is not None
    proc.stdin.write(json.dumps(payload).encode("utf-8") + b"\n")
    proc.stdin.flush()


def handle_extension_ui(proc: subprocess.Popen, req: dict) -> None:
    req_id = req["id"]
    method = req["method"]

    # ---- 阻塞式对话框（必须回传 extension_ui_response）----
    if method == "select":
        options = req.get("options", [])
        print(f"\n[扩展选择] {req.get('title', '')}: {options}", file=sys.stderr)
        choice = options[0] if options else None
        if choice is not None:
            send_json(proc, {"type": "extension_ui_response", "id": req_id, "value": choice})
        else:
            send_json(proc, {"type": "extension_ui_response", "id": req_id, "cancelled": True})

    elif method == "confirm":
        print(f"\n[扩展确认] {req.get('title', '')} - {req.get('message', '')}", file=sys.stderr)
        # 示例：默认放行；真实宿主中这里应弹出原生 GUI / Web 确认框
        send_json(proc, {"type": "extension_ui_response", "id": req_id, "confirmed": True})

    elif method == "input":
        print(f"\n[扩展输入] {req.get('title', '')}", file=sys.stderr)
        send_json(proc, {"type": "extension_ui_response", "id": req_id, "value": "default-input"})

    elif method == "editor":
        prefill = req.get("prefill", "")
        send_json(proc, {"type": "extension_ui_response", "id": req_id, "value": prefill})

    # ---- 即发即忘通知与状态更新（无需回传响应）----
    elif method == "notify":
        level = req.get("notifyType", "info").upper()
        print(f"\n[{level}] {req.get('message', '')}", file=sys.stderr)

    elif method == "setStatus":
        print(f"\n[状态栏 {req.get('statusKey')}] {req.get('statusText', '(已清除)')}", file=sys.stderr)

    elif method == "setWidget":
        lines = req.get("widgetLines")
        placement = req.get("widgetPlacement", "aboveEditor")
        print(f"\n[挂件 {req.get('widgetKey')} @ {placement}] {lines}", file=sys.stderr)

    elif method == "setTitle":
        print(f"\n[窗口标题] {req.get('title', '')}", file=sys.stderr)

    elif method == "set_editor_text":
        print(f"\n[预填输入框] {req.get('text', '')}", file=sys.stderr)


proc = subprocess.Popen(
    ["pi", "--mode", "rpc", "--no-session"],
    stdin=subprocess.PIPE,
    stdout=subprocess.PIPE,
)
assert proc.stdout is not None

send_json(proc, {"id": "p-1", "type": "prompt", "message": "Summarize this project in 3 bullet points."})

while raw := proc.stdout.readline():
    rec = json.loads(raw)
    rtype = rec.get("type")

    if rtype == "extension_ui_request":
        handle_extension_ui(proc, rec)
    elif rtype == "message_update":
        ev = rec["assistantMessageEvent"]
        if ev["type"] == "text_delta":
            print(ev["delta"], end="", flush=True)
    elif rtype == "extension_error":
        print(f"\n[扩展异常] {rec.get('extensionPath')}: {rec.get('error')}", file=sys.stderr)
    elif rtype == "agent_settled":
        print()
        break

assert proc.stdin is not None
proc.stdin.close()
proc.wait()
```

---

## 动手试一试

读完协议规范，最扎实的巩固方式是亲手在终端跑通三条渐进式小实验（全程只需 3 分钟）：

### 实验 1：透视一次完整 JSON 事件流的时序骨架

用一条 `jq` 管道过滤掉繁杂的正文，只看事件类型流转，亲眼验证 `session` → `agent_start` → `turn_start` → `message_*` → `tool_execution_*` → `agent_end` → `agent_settled` 的完整秩序：

```bash
pi --mode json --no-session "列出当前目录最顶层的 3 个文件" 2>/dev/null \
  | jq -c '{type, sub: .assistantMessageEvent.type, tool: .toolName, settledAborted: .aborted}'
```

观察末尾两行：你会清晰看到先出现 `agent_end`，随后才出现 `agent_settled`。

### 实验 2：手工通过管道向 RPC 子进程发命令并查费用

不用写脚本，直接用多行 heredoc 往 `pi --mode rpc --no-session` 的 `stdin` 灌入三条命令，体验异步查询与 `stdin` EOF 优雅退出：

```bash
pi --mode rpc --no-session 2>/dev/null <<'EOF' | jq -c 'select(.type == "response")'
{"id": "1", "type": "get_state"}
{"id": "2", "type": "get_available_thinking_levels"}
{"id": "3", "type": "get_commands"}
EOF
```

你可以立刻看到每条响应都准确回传了你指定的 `"id"`，且 EOF 到达后进程立刻优雅退出。

### 实验 3：验证 `bash` 命令输出与流式事件关联

在上面的 heredoc 里换上一条带 `id` 的 `bash` 命令，同时观察 `bash_execution_update` 与最终 `response`：

```bash
pi --mode rpc --no-session 2>/dev/null <<'EOF' | jq -c '.'
{"id": "sh-1", "type": "bash", "command": "uname -a && date", "excludeFromContext": true}
{"id": "stat-1", "type": "get_session_stats"}
EOF
```

留意 `bash_execution_update` 里的 `"id": "sh-1"` ——这正是整套协议里唯一会携带命令 ID 的会话事件！

---

## 小结与全系列 12 篇收官总结

### 本篇速记卡片

- **底层分帧**：严格按 LF（`0x0A`）切分，剥离可选 `\r`，**避开 Node.js `readline`** 防止 `U+2028`/`U+2029` 撕裂 JSON；持续读 `stdout` 防背压死锁，诊断日志全在 `stderr`。
- **事件流语义**：`message_update` 为纯增量格式，客户端按 `contentIndex` 拼接、`*_end` 块级校准、`message_end` 整条替换；判断运行彻底空闲请认准 **`agent_settled`**，而非 `agent_end`。
- **RPC 控盘核心**：33 个命令覆盖提问、状态、模型、思考、队列、压缩、重试、Bash、树状会话与命令发现；多命令并发永远按 `id` 关联；`prompt` 响应先看 `disposition`；关闭子进程首选 `stdin` EOF（可安全配合一次 `SIGTERM`）。
- **Extension UI 代理**：4 个阻塞对话框（`select`/`confirm`/`input`/`editor`，服务端自带超时结算）+ 5 个即发即忘更新（留意 `set_editor_text` 下划线命名）；扩展里判断真终端务必用 `ctx.mode === "tui"`。

---

### 写在终章：回顾你的 12 篇 Pi 完整进阶之旅

恭喜你读到这里！从第 1 篇在终端里敲下第一条 `pi` 命令，到第 12 篇把底层 JSONL 协议帧、33 条 RPC 指令与宿主回调机制全部装进工具箱，我们一起走完了官方全部 43 篇文档所凝结的完整工程体系。

回头望去，这 12 篇文章其实正好构成了工程师掌控 AI 智能体的**四重境界**：

| 进阶阶段 | 系列篇章 | 你解锁的核心能力 |
|---|---|---|
| **第一重：上手与掌控** | [第 1 篇：初识 Pi](../pi-01-quickstart/index.md) · [第 2 篇：终端日常实战](../pi-02-daily-usage/index.md) · [第 3 篇：模型、认证与树状会话](../pi-03-models-sessions/index.md) | 5 分钟跑通智能体循环，用实时纠偏、快捷键、多 Provider 与树状分支把 AI 变成顺手的终端搭档 |
| **第二重：安全与算力自由** | [第 4 篇：安全防线与容器隔离](../pi-04-security-isolation/index.md) · [第 5 篇：本地大模型与全平台运行](../pi-05-local-platforms/index.md) | 建立清晰的信任边界与容器沙箱，并把本地 llama.cpp / RTX 算力与跨平台终端环境调教到丝滑 |
| **第三重：定制与无限扩展** | [第 6 篇：配置、模板、Skills 与主题](../pi-06-customization/index.md) · [第 7 篇：包管理与 MCP 生态](../pi-07-packages-mcp/index.md) · [第 8 篇：扩展开发入门](../pi-08-extensions-core/index.md) · [第 9 篇：自定义工具、TUI 与虚拟路由](../pi-09-extensions-advanced/index.md) | 把团队规范沉淀为可复用的 Skills 与包，用 MCP 接入外部世界，甚至亲手改造工具、界面与模型路由 |
| **第四重：集成、内核与协议闭环** | [第 10 篇：自动化、SDK 与 Codemode](../pi-10-automation-sdk/index.md) · [第 11 篇：内核解剖——会话树与压缩算法](../pi-11-session-internals/index.md) · **第 12 篇：JSON 事件流与 RPC 协议（本篇）** | 彻底看透底层存储与压缩算法，并借助 SDK、JSON 与 RPC 协议，把 Pi 自由嵌入任何脚本、IDE 或自研产品中 |

好的工具从不把用户锁在黑盒里。Pi 最迷人的地方，就在于它把简洁留给了第一次打开终端的新手，又把每一层——从提示词模板、扩展钩子、JSONL 会话树到开放透明的 RPC 协议——毫无保留地交给了愿意深挖的开发者。

愿这份《Pi 终端 AI 智能体完全指南》成为你手边常翻常新的案头手册。现在，关上文档，去打造真正属于你的那套 AI 工程工作流吧！

---

**全系列导航**：
- [← 上一篇：Pi 指南 11：内核解剖——JSONL 会话树、消息类型与压缩算法](../pi-11-session-internals/index.md)
- [↑ 返回第 1 篇：Pi 指南 01：初识 Pi 与全系列 12 篇总路线图](../pi-01-quickstart/index.md)
