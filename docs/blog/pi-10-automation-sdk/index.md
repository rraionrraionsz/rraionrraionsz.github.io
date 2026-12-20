---
title: Pi 指南 10：自动化、SDK 与 Codemode——把 Pi 嵌入脚本与应用
description: 掌握 Pi 四种集成模式、完整 CLI 速查、TypeScript SDK 嵌入与 Codemode 沙箱编排，让 AI 融入脚本与应用。
section: 博客
cover: covers/pi-10-automation-sdk.webp
order: 10
updated: "2026-12-20"
in_collection: pi-guide
stage: 自动化与 SDK
---

# Pi 指南 10：自动化、SDK 与 Codemode——把 Pi 嵌入脚本与应用

2026 年 12 月 20 日 · Rraion · 《Pi 终端 AI 智能体完全指南》第 10 / 12 篇

> **本篇定位**：走出交互式终端，把 Pi 接入自动化脚本、CI/CD 流水线、外部应用程序以及进程内 TypeScript 代码；并掌握用 Codemode 让模型在沙箱内用脚本一次性编排多工具调用与非 LLM 模型。
>
> **对应官方文档**：[CLI Integration](https://docs.pi.dev/latest/cli-integration) · [Command Line](https://docs.pi.dev/latest/cli) · [SDK](https://docs.pi.dev/latest/sdk) · [Codemode](https://docs.pi.dev/latest/codemode)
>
> **系列导航**：[← 上一篇：第 9 篇 扩展进阶](../pi-09-extensions-advanced/index.md) · [总路线图：第 1 篇 初识 Pi](../pi-01-quickstart/index.md) · [下一篇：第 11 篇 内核解剖 →](../pi-11-session-internals/index.md)

## 本篇导读

如果把 Pi 比作一位能读代码、跑命令、改文件的全能工程师，前面九篇我们一直在做一件事：坐在他工位旁边面对面聊天（交互式终端 TUI），帮他换大脑（模型与 Provider）、划红线（安全与容器）、添工具（包管理与 MCP）、写工作流（扩展开发）。

但团队工程一旦规模化，就不可能事事靠人盯着屏幕敲回车。你很快会遇到五种截然不同的自动化需求：

- **递纸条拿结论**：在 Git 钩子、Shell 管道或 CI 任务里塞一段 `git diff`，只要 AI 吐出一段评审文字就结束——这就是 **Print 模式**。
- **全程录像留档**：一次任务照样跑完即退，但你需要实时记录每一步输出增量、工具调用和重试过程，用来渲染进度条或做审计日志——这就是 **JSON 事件流模式**。
- **对讲机双向指挥**：你正在写一个编辑器插件、Web 后台或 Python 调度器，想让 Pi 常驻运行，随时发新指令、切模型、查状态、响应扩展弹窗——这就是 **RPC 模式**。
- **直接请进同一个进程**：如果你的宿主程序本身就是 Node.js / Bun + TypeScript，连子进程和 JSON 编解码都能省掉，直接导入函数共享内存——这就是 **TypeScript SDK**。
- **反过来给 AI 一块脚本白板**：当智能体需要连续查几十个文件、并发调用多个 MCP 接口、过滤上千条日志、顺手调用分类模型或生图模型时，与其每做一步都回来汇报一轮白白消耗 Token，不如让模型写一段短小的 JavaScript 在沙箱里一口气跑完，只把精炼结果带回上下文——这就是 **Codemode**。

学完本篇，你将完整掌握：

1. **五种集成形态的选型边界**：交互式、Print、JSON、RPC 与 SDK 的接口机制、退出码语义、事件完结判定，以及如何 Fork 并重塑专属品牌 CLI。
2. **完整的 CLI 命令行速查手册**：涵盖调用输入、模型与思考强度、会话管理、工具白名单与 MCP 过滤、资源加载、提示词与进程开关，以及 `install`/`update`/`auth`/`mcp` 全部子命令。
3. **TypeScript SDK 实战**：从 10 行最小示例到 `AgentSession`、`SessionManager`、`AgentSessionRuntime`、`DefaultResourceLoader`、并发提示词队列，以及在 SDK 中加载 `codemode`、`tool_search` 和 MCP 扩展的完整写法。
4. **Codemode 沙箱脚本编排**：执行生命周期、13 个全局对象、四类工具返回值、`api()` 紧凑查询、跨轮次分支隔离存储、`models.classify()` / `models.generateImages()` 非 LLM 模型调用，以及内存与并发硬限制。

---

## 一、自动化与集成模式选型（CLI Integration）

默认情况下，在终端直接执行 `pi` 会启动交互式终端界面（TUI）。但只要输入或输出被管道（pipe）或文件重定向，Pi 就会自动切换为 Print 模式；你也可以通过启动参数显式选择 Print、JSON 或 RPC 模式。

非常重要的一点是：**交互式、Print、JSON 和 RPC 四种模式背后运行的是完全相同的智能体内核、会话系统、资源发现和工具集**。模式决定的仅仅是三件事——输入如何传入、输出如何暴露、以及当前任务跑完后进程是否继续存活等待后续指令。所有启动选项（工作目录、模型、工具、资源、会话持久化）都与模式正交，可自由组合。

至于 **TypeScript SDK**，它并不是一种 CLI 模式，而是直接将智能体嵌入 Node.js 或 Bun 进程内部。当你不需要语言无关性或进程隔离、希望以强类型 TypeScript 直接操纵会话时，优先选择 SDK。

![Pi 四种自动化与嵌入式集成模式选型对比图](fig-integration-modes.svg)

*点击图片可放大查看细节*

### 五种运行与集成形态速览

| 模式 / 形态 | 交互接口 | 生命周期 | 适用场景 |
|---|---|---|---|
| **Interactive（交互式）** | 终端 TUI 界面 | 持续到用户主动退出 | 开发者在终端直接与 Pi 协作 |
| **Print（打印模式）** | `stdout` 输出最终纯文本 | 单次调用后退出 | Shell 脚本、管道、命令替换、一次性 CI 任务，只需最终答复 |
| **JSON（事件流模式）** | `stdout` 输出 JSONL 事件流 | 单次调用后退出 | 外部程序需要观测某次运行的结构化进度、工具调用与用量 |
| **RPC（远程过程调用）** | `stdin`/`stdout` 双向 JSONL 命令、响应与事件 | 长驻进程直到显式关闭 | 任意语言宿主需要长连接双向控制（切模型、追问、弹窗交互等） |
| **TypeScript SDK** | Node.js / Bun 进程内直接调用 | 由宿主代码按需创建与销毁 | TypeScript 应用希望零跨进程开销地深度定制模型、存储与扩展 |

---

### 1. Print 模式：把 Pi 当成标准 Unix 过滤命令

Print 模式会执行传入的提示词，将最终的助手文本打印到 `stdout`，然后干净退出：

```bash
pi --print "Summarize the changes in this repository"
```

当你只需要最终文本——比如配合命令替换 `$(...)`、串联 Shell 管道或执行一次性批处理任务——Print 模式是最轻巧的选择。它不暴露中间思考或工具执行事件。

写自动化脚本时，务必掌握 Print 模式的**错误与退出码契约**：

- **通道分离**：诊断与错误信息统一写入 `stderr`，确保 `stdout` 干净可被下游管道消费。
- **失败退出码**：如果最终助手响应的停止原因（stop reason）是 `error` 或 `aborted`，进程返回**非零退出码**。
- **截断告警与退出码**：如果输出触及模型的最大输出 Token 限制（stop reason 为 `length`），Pi 依然会把已生成的部分文本打印到 `stdout`，同时向 `stderr` 输出一条警告，并返回**非零退出码**。脚本既能拿到残片，也不会误以为生成完整。
- **非 TTY 自动启用**：当未显式指定模式时，只要 `stdin` 或 `stdout` 不是交互终端（例如被管道或重定向），Pi 会自动进入 Print 模式，因此写成 `git diff | pi "Review this"` 同样生效，无需强行补写 `--print`。

---

### 2. JSON 模式：一次性运行的结构化事件流

JSON 模式会在 `stdout` 上先输出一条会话头（session header），随后以**换行分隔 JSON（JSONL）**的形式持续输出 agent 与 session 事件：

```bash
pi --mode json "Review this repository" > events.jsonl
```

使用 JSON 模式时，有四个工程细节最容易踩坑：

1. **它是事件流，不是“让模型输出 JSON”**：`--mode json` 规定的是 Pi 向外部汇报运行过程的外层传输格式，既不会把整次输出打包成单个 JSON 对象，也不会限制模型正文必须回复 JSON。
2. **只接受启动时提示词**：所有提示词必须在启动命令行中一次性给出；跑完后进程自动退出，不能在运行期间继续往 `stdin` 塞新命令。
3. **退出码不反映模型失败**：某条助手回复失败或中止会被记录在事件流里，但**不会单独导致非零退出码**（只有调用本身抛出异常时 Pi 才会非零退出）。因此流水线必须解析事件流来判断业务成败。
4. **增量拼装与完结信号**：
    - 流式推送的 `message_update` 事件携带的是**增量片段（delta）**，而不是越滚越长的完整消息快照。消费端应不断拼接 delta 做实时展示，等到 `message_end` 到达时，用其中的权威完整消息替换临时拼装结果。
    - 看到 `agent_end` 并不代表万事大吉——它后面仍可能紧跟自动恢复（automatic recovery）或排队任务。**`agent_settled`** 才是“本次运行的自动工作已彻底平稳结束”的最终里程碑。

此外，`stdout` 在 JSON 模式下完全保留给 JSONL 协议帧，诊断和应用日志均输出至 `stderr`。关于完整的事件帧结构与重建规则，请参阅 [第 12 篇：协议参考手册](../pi-12-protocols-rpc/index.md)。

---

### 3. RPC 模式：跨语言长驻双向控制

当你希望用 Rust、Python、Go、编辑器插件或桌面应用长期驱动 Pi 时，启用 RPC 模式：

```bash
pi --mode rpc --no-session
```

RPC 模式下，Pi 保持常驻进程，通过标准输入输出进行全双工 JSONL 通信（每条 JSON 对象严格占一行）：

- **宿主 → Pi（`stdin`）**：写入 JSON 命令对象。需要把请求和响应一一对应时，给命令附加一个 `id` 字段，Pi 会在对应的响应对象里原样带回该 `id`。
- **Pi → 宿主（`stdout`）**：写入响应对象与异步事件对象。事件描述的是会话整体活动而非某个单次请求，因此通常不含命令 `id`。

理解 RPC 控制流有三个核心要点：

1. **`prompt` 响应成功 ≠ 任务跑完**：收到 `prompt` 命令的成功响应，只说明提示词已被接收、入队或已处理。要等待这一轮推理和工具执行彻底结束，必须持续消费事件流直到收到 `agent_settled`。
2. **超越单纯发消息的全方位控制**：RPC 命令还能动态切换模型、查询会话状态、创建/切换/分叉会话、执行 shell 命令，以及响应扩展发起的 UI 请求。
3. **扩展 UI 子协议与降级**：需要用户做选择的扩展弹窗（dialogs）在 RPC 中构成一套请求-响应子协议；其他扩展状态提示属于单向通知，客户端可自行展示或忽略；仅限终端 TUI 的高级视觉能力在非交互模式下不可用或自动降级。

#### Node.js / TypeScript 优先使用官方 `RpcClient`

如果你的宿主本身运行在 Node.js 或 TypeScript 中，又因隔离需求选择子进程 RPC 而非进程内 SDK，不必手写 JSONL 拆包和 ID 映射——直接导入 `@earendil-works/pi-coding-agent` 导出的 **`RpcClient`**。它帮你拉起 Pi RPC 子进程、自动关联请求 ID、提供强类型命令方法，并将事件派发给监听器。

使用 `RpcClient` 时有两个实践要点：

- **避免极速完成导致的竞态**：`RpcClient.promptAndWait()` 会在发出提示词**之前**先注册事件监听器，防止短回复在监听器挂上之前就结束而错过事件。若你拆开调用底层方法，务必先订阅事件，再调用 `prompt()`，且只在有活跃任务运行时调用 `waitForIdle()`。
- **需要可运行的 Pi CLI 入口**：`RpcClient` 启动子进程时必须指向一个可执行的 Pi CLI 文件。例如官方仓库的 [rpc-client.ts](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/examples/rpc-client.ts) 示例指向构建产物 `dist/cli.js`（演示发送单条提示词、流式监听文本与工具活动、等待 `agent_settled` 并关闭子进程），从源码仓库直接运行前需先执行构建。

如果你使用其他语言自行实现客户端，可以先查阅 [rpc-extension-ui.ts](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/examples/rpc-extension-ui.ts) 参考交互弹窗处理，并结合 [第 12 篇：协议参考手册](../pi-12-protocols-rpc/index.md) 逐条对接线协议。

---

### 4. Fork 与品牌重塑（Fork and Rebrand Pi）

如果你打算基于 Pi 源码打造企业内部或专属品牌的命令行智能体，不必满仓库全局搜索替换字符串。在源码根目录的 `package.json` 中配置 `piConfig` 字段即可：

```json
{
  "piConfig": {
    "name": "my-agent",
    "configDir": ".my-agent"
  }
}
```

同时修改顶层 `bin` 字段来设定最终的可执行命令名。这两处改动会自动联动生效于：

- CLI 启动横幅（banner）中的名称；
- 全局与项目级配置目录路径（如 `~/.my-agent` 与 `.my-agent`）；
- 基于应用名称派生的环境变量名。

---

## 二、CLI 命令行完整速查手册（Command Line）

随时在终端运行 `pi --help`，或在任意子命令后追加 `--help`（如 `pi mcp add --help`），即可查看当前安装版本的精准参数。顶层 `--help` 还会自动列出已加载扩展注册的自定义长选项；需要注意的是，扩展只能注册长选项，**未知的短选项会被直接拒绝**。

### 命令总览语法树

```bash
pi [options] [--] [@files...] [messages...]
pi install <source> [options]
pi remove <source> [options]
pi uninstall <source> [options]
pi update [target] [options]
pi list
pi config [options]
pi auth login <provider> [--api-key] [--no-browser]
pi auth logout <provider>
pi auth <check|print-api-key|print-bearer-token> [options]
pi mcp <add|remove|list|login|logout> [options]
```

---

### 1. 调用输入与输出模式（Invocation and Output）

```bash
pi
pi --print "Summarize this repository"
git diff | pi --print "Review this change"
pi --mode json "Inspect this repository" > events.jsonl
```

当 `stdin` 和 `stdout` 都是终端时，Pi 默认打开交互式 TUI（除非显式传入 `--print`、`--mode json` 或 `--mode rpc`）；只要任一标准流被重定向且未指定 JSON/RPC 模式，就会自动切换为 Print 模式。

#### 输入传递方式

| 输入形式 | 行为说明 |
|---|---|
| `message` | 提供初始提示词文本 |
| `@path` | 将指定的文本文件或图片附带进第一条提示词（基于当前工作目录解析） |
| 管道 `stdin` | 将标准输入内容前置拼接到第一条提示词之前 |
| `--` | 终止选项解析，使后续以 `-` 开头的参数被当成普通提示词而非标志位 |

> **提示**：当前工作目录（CWD）不仅决定 `@path` 的相对路径解析，还同时决定项目级配置加载、资源发现以及会话按目录分组。

#### 模式与输出选项

`--print` 控制“是否跑完一次就退出”，`--mode` 控制“采用哪种输出接口”。特别留意：`--mode text` 在标准输入输出均为终端时**不会**强制一次性退出，仍会打开 TUI；要一次性跑完退出请用 `--print`。

| 选项 | 行为说明 |
|---|---|
| `-p`, `--print` | 运行传入提示词，将最终助手文本输出到 `stdout` 后退出 |
| `--mode text` | 选择文本输出界面；当 `stdin` 和 `stdout` 均为终端时仍打开交互式 TUI |
| `--mode json` | 运行传入提示词，将 JSONL 事件流写入 `stdout` 后退出 |
| `--mode rpc` | 从 `stdin` 读取 JSONL 命令，向 `stdout` 写入响应和事件直至关闭 |
| `--export <input> [output]` | 将指定会话文件导出为 HTML 后退出；省略 `output` 时自动推导输出文件名 |

> **注意**：RPC 模式会拒绝 `@file` 参数；JSON 和 RPC 模式的 `stdout` 严格保留给协议记录。

---

### 2. 模型与思考等级选项（Models）

```bash
pi --model sonnet:high
```

关于模型目录、思考预算与各家 Provider 认证详情，请参阅 [第 3 篇：模型、Provider 认证与树状会话管理](../pi-03-models-sessions/index.md)。

| 选项 | 详细行为 |
|---|---|
| `--provider <name>` | 将 `--model` 的查找范围限定到指定 Provider；**必须**与 `--model` 一起使用 |
| `--model <pattern>` | 按精确 ID 或模糊 ID/名称选定模型，支持 `provider/id` 格式及可选 `:<thinking>` 后缀。若多个 Provider 同时匹配，优先选择已配置凭证的 Provider，否则提示你补充 `--provider` |
| `--api-key <key>` | 仅对本次进程生效的临时 API Key 覆盖（不落盘）；必须配合 `--model` 或 `--models` 使用，且不参与同名多 Provider 的消歧 |
| `--thinking <level>` | 设置思考等级：`off`、`minimal`、`low`、`medium`、`high`、`xhigh` 或 `max`。会覆盖 `--model` 中的后缀，并按目标模型的能力上限自动钳位 |
| `--models <patterns>` | 用逗号分隔设置启动与快捷键循环切换的模型范围；支持精确 ID、模糊匹配、大小写不敏感通配符（glob）及 `:<thinking>` 后缀。若某模型由多家 Provider 提供，会全部加入并给出警告 |
| `--list-models [search]` | 列出可用模型（可传模糊关键词过滤），随后退出 |

---

### 3. 会话管理选项（Sessions）

```bash
pi --continue
```

关于会话树、恢复与分支切换的日常操作，请参阅 [第 3 篇：模型、Provider 认证与树状会话管理](../pi-03-models-sessions/index.md)。

| 选项 | 详细行为 |
|---|---|
| `-c`, `--continue` | 继续当前工作目录中最近一次会话 |
| `-r`, `--resume` | 打开交互式会话选择器，并在所选会话的原工作目录恢复；按 `Tab` 可展开其他目录的会话 |
| `--session <path\|id>` | 按文件路径或完整/部分 ID 打开会话并在其原工作目录恢复；若该 ID 仅匹配其他目录的会话，Pi 会询问是否将其分叉（fork）到当前目录 |
| `--session-id <id>` | 打开当前目录中对应 ID 的已有会话，不存在则以此 ID 新建；ID 允许包含字母、数字、`.`、`_` 和 `-` |
| `--fork <path\|id>` | 按文件路径或完整/部分 ID 选中已有会话，并将其分叉为当前目录中的新会话 |
| `--session-dir <dir>` | 覆盖会话存储与查找目录；优先级高于环境变量 `PI_CODING_AGENT_SESSION_DIR` 及 `sessionDir` 设置 |
| `--agent-dir <dir>` | 使用 `<dir>` 作为配置根目录（包含 settings、auth、models、resources 及默认会话存储），替代 `~/.pi/agent`。优先级高于 `PI_CODING_AGENT_DIR`，且会透传给 Pi 派生的子进程。**同样适用于子命令**，例如 `pi --agent-dir <dir> install <source>` |
| `--no-session` | 使用纯内存会话，退出后不写入磁盘 |
| `-n`, `--name <name>` | 设置会话的显示名称 |

**互斥与命名约束**：

- 会话 ID 必须以字母或数字开头和结尾。
- `--fork` **不能**与 `--session`、`--continue`、`--resume` 或 `--no-session` 组合使用。
- `--session-id` **不能**与 `--session`、`--continue` 或 `--resume` 组合使用；但可以与 `--fork` 联用，用于显式指定分叉后新会话的 ID。

---

### 4. 工具开关与 MCP 过滤（Tools）

```bash
pi --tools read,grep,find,ls --print "Review this project"
```

更多关于 `defaultTools` 设置的说明见 [第 6 篇：打造专属工作流](../pi-06-customization/index.md)。

| 选项 | 详细行为 |
|---|---|
| `-t`, `--tools <list>` | 以逗号分隔的允许列表替换默认工具集（覆盖内置、扩展与自定义工具），支持 `*` 通配符。除非列表中有以 `mcp__` 开头的条目，否则保留 MCP 工具。若列表**全部**由 `+name` 与 `-name` 组成，则改为在默认选择上做增量修改 |
| `-xt`, `--exclude-tools <list>` | 在所有其他工具筛选选项之后生效，按逗号分隔的名称或 `*` 通配符禁用指定工具（包含 MCP 工具） |
| `-nbt`, `--no-builtin-tools` | 禁用默认内置工具，同时保留扩展工具与自定义工具 |
| `-nt`, `--no-tools` | 启动时禁用全部工具（内置、扩展、自定义与 MCP） |

#### 默认集合与 `+name` / `-name` 增减语法

除非 `settings.json` 中的 `defaultTools` 做了修改，Pi 默认启用的工具是 `read`、`bash`、`edit` 和 `write`。

- **替换模式（纯名称）**：传入普通名称会替换整个默认列表，因此必须把你想保留的工具全部写出来（例如做只读审查时用 `--tools read,grep,find,ls`）。
- **增量模式（全 `+`/`-` 列表）**：类似 `defaultTools`，如果列表中每一项都是 `+name` 或 `-name`，则在默认集合基础上增删。例如 `pi --tools +codemode,-write` 会保留 `read`、`bash`、`edit`，额外开启 `codemode` 并关闭 `write`。
- **增量模式限制**：`+name` / `-name` 只接受精确工具名，不支持 `*` 通配符（按模式屏蔽请改用 `--exclude-tools`），且纯名称与 `+`/`-` 条目**不可混用**。运行 `/reload` 时，`defaultTools` 中新添的工具会被启用，但用 `-name` 移除的工具会保持关闭。

#### MCP 工具与 `--tools` 的交互规则

`--tools` 控制的是**直接声明给模型的工具清单**，不会销毁 MCP 工具（MCP 工具的可见层级由其 exposure 决定，详见 [第 7 篇：连接整个生态](../pi-07-packages-mcp/index.md)）：

- 运行 `pi --tools read,codemode` 时，所有 MCP 工具依然可在 Codemode 脚本内部被调用。
- 任何未被 `--tools` 命中或匹配的 MCP 工具，无论其 exposure 配置为何，都不会被直接声明给模型；只有当列表包含 `tool_search` 时，模型才能按需动态加载它们。
- 一旦 `--tools` 中**出现任意以 `mcp__` 开头的条目**，`--tools` 就会同时对 MCP 工具启用白名单过滤。例如下面命令仅保留 `radius` 服务器的工具：

```bash
pi --tools read,bash,codemode,'mcp__radius__*'
```

- MCP 资源工具（`list_mcp_resources`、`list_mcp_resource_templates`、`read_mcp_resource`）也归入 MCP 工具范畴。若想彻底屏蔽 MCP 工具，请使用 `--exclude-tools 'mcp__*'` 或 `--no-mcp`。

#### 全部内置工具与内置扩展工具一览

| 内置工具 | 职责 |
|---|---|
| `read` | 读取文本文件与受支持的图片 |
| `bash` | 执行 Shell 命令 |
| `powershell` | 在 Windows 上执行 PowerShell 命令 |
| `edit` | 对现有文件执行精确文本替换 |
| `write` | 创建或覆写文件 |
| `grep` | 搜索文件内容 |
| `find` | 按 glob 模式查找文件路径 |
| `ls` | 列出目录内容 |

此外，内置扩展还提供两个**默认关闭**的高级工具（当某台 MCP 服务器的暴露模式需要它们时，MCP 扩展会自动开启；你也可以通过 `--tools` 或 `defaultTools` 自行开启）：

| 内置扩展工具 | 职责 |
|---|---|
| `codemode` | 在 QuickJS 沙箱中执行 JavaScript 脚本来编排其他工具（例如 `Promise.allSettled` 并发调用）及非 LLM 模型，仅将脚本输出返回主模型 |
| `tool_search` | 搜索尚未直接声明给模型的工具（如 `codemode` 和 `deferred` 暴露级别的 MCP 工具），并将命中工具声明到下一次模型调用中 |

> **如何快速开启 `codemode` 与 `tool_search`**：
>
> - 永久开启：在全局 `~/.pi/agent/settings.json` 或项目 `.pi/settings.json` 中写入 `"defaultTools": ["+codemode"]` 或 `"defaultTools": ["+tool_search"]`（也可合并写为 `["+codemode", "+tool_search"]`），这会保留 `read`/`bash`/`edit`/`write` 并追加启用。
> - 单次开启：执行 `pi --tools +codemode`。
> - `tool_search` 内部采用与 Codemode 的 `searchTools()` 相同的排序算法；通过它动态加载的工具会像普通工具变更一样记录进会话历史，因此在当前分支后续轮次中持续保持声明状态。

---

### 5. 资源加载选项（Resources）

```bash
pi --extension ./review.ts
```

以下路径参数均**仅对当前进程生效**，相对路径按当前工作目录解析。常规目录约定与项目信任模型详见 [第 6 篇：打造专属工作流](../pi-06-customization/index.md) 和 [第 4 篇：安全防线与容器隔离](../pi-04-security-isolation/index.md)。

| 选项 | 详细行为 |
|---|---|
| `-e`, `--extension <path>` | 加载扩展文件、目录或内置扩展（如 `builtin:mcp`），可重复传入 |
| `-ne`, `--no-extensions` | 禁用所有自动发现、配置和内置扩展；但显式 `-e` 指定的仍会加载（例如 `pi -ne -e builtin:mcp` 仅保留内置 MCP 支持） |
| `--no-mcp` | 本次运行禁用内置 MCP 支持：不连接任何服务器，无 MCP 工具也无 `/mcp` 命令（不影响替代内置 MCP 的第三方扩展） |
| `--skill <path>` | 加载 Skill 文件或目录，可重复传入 |
| `-ns`, `--no-skills` | 禁用自动发现与配置的 Skills；显式 `--skill` 仍会加载 |
| `--prompt-template <path>` | 加载提示词模板文件或目录，可重复传入 |
| `-np`, `--no-prompt-templates` | 禁用自动发现与配置的模板；显式 `--prompt-template` 仍会加载 |
| `--theme <path>` | 加载主题文件或目录，可重复传入 |
| `--use-theme <name[/name]>` | 指定本次交互运行的初始主题 |
| `--no-themes` | 禁用自动发现与配置的主题；显式 `--theme` 仍会加载 |
| `-nc`, `--no-context-files` | 禁用 `AGENTS.md` 与 `CLAUDE.md` 上下文文件自动发现 |

---

### 6. 提示词与进程控制选项（Prompts and Process）

```bash
pi --append-system-prompt ./instructions.md
```

| 选项 | 详细行为 |
|---|---|
| `--system-prompt <text\|path>` | 用纯文本或已有文件内容**替换**默认系统提示词 |
| `--append-system-prompt <text\|path>` | 向系统提示词末尾**追加**纯文本或已有文件内容，可重复传入 |
| `--tui-mode <mode>` | 选择终端渲染模式：`fullscreen`（默认）或 `regular` |
| `--verbose` | 显示详细的交互启动信息，覆盖 `quietStartup` 设置 |
| `-a`, `--approve` | 本次进程显式信任项目本地配置与资源 |
| `-na`, `--no-approve` | 本次进程忽略受信任门控保护的项目本地配置与资源 |
| `--offline` | 禁用自动网络活动（包括模型目录刷新），等价于设置 `PI_OFFLINE=1` |
| `-h`, `--help` | 显示完整帮助（包含已加载扩展注册的选项）并退出 |
| `-v`, `--version` | 显示 Pi 版本号并退出 |

---

### 7. 包管理与更新子命令（Package Commands）

包源格式、资源过滤与项目级作用域详解见 [第 7 篇：连接整个生态](../pi-07-packages-mcp/index.md)。

#### 常用包管理命令

| 目标 | 命令 |
|---|---|
| 安装扩展包 | `pi install <source>` |
| 列出已配置的包 | `pi list` |
| 移除包及其配置条目 | `pi remove <source>`（别名 `pi uninstall <source>`） |
| 交互式配置包内哪些资源生效 | `pi config` |

在 `install`、`remove`、`uninstall` 或 `config` 上添加 `--local`（`-l`），会操作项目级配置而非全局配置。所有包管理子命令同样支持 `-a` / `--approve`（单次信任项目本地文件）、`-na` / `--no-approve`（单次忽略受信任门控的本地文件）及 `-h` / `--help`。

#### 更新 Pi 与扩展包

不带目标运行 `pi update` 时，默认更新 Pi 本体：

| 目标 | 命令 |
|---|---|
| 更新 Pi 本体 | `pi update`（别名 `pi update --self`、`pi update self`、`pi update pi`） |
| 更新全部已安装包 | `pi update --extensions` |
| 更新单个已安装包 | `pi update <source>`（别名 `pi update --extension <source>`） |
| 刷新模型目录 | `pi update --models` |
| 同时更新 Pi 本体与全部已安装包 | `pi update --all` |

- 当所选更新包含 Pi 本体时，附加 `--force` 可强制重新安装 Pi。
- **外部包管理器托管说明**：如果 Pi 是通过 Nix 等外部包管理器安装的，`pi update` 无法直接覆盖更新 Pi 本体（需使用如 `nix profile upgrade pi`），但更新扩展包和刷新模型目录依然正常工作。
- **自定义自更新命令**：对于包装脚本或外部包管理器，可以设置环境变量 `PI_SELF_UPDATE_COMMAND` 接管自更新：

```bash
export PI_SELF_UPDATE_COMMAND="mise use -g npm:{packageName}@{version}"
```

`pi update` 仅在 `pi.dev` 检测到更新版本时才会执行该命令，并自动替换 `{packageName}`、`{version}` 及 `{installSpec}`（等价于 `{packageName}@{version}`）占位符。环境变量形式会按空格拆分参数；如果命令参数本身包含空格，请改用 `~/.pi/agent/settings.json` 中的 `selfUpdateCommand` 数组配置，例如 `["nix", "profile", "upgrade", "pi"]`。

---

### 8. 凭证管理子命令（Credential Commands）

凭证子命令可以在不启动会话的前提下登录、登出或向外部脚本检查/导出凭证：

```bash
pi auth login radius
pi auth logout radius
pi auth check --provider openai --json
```

#### 登录与登出

- **`pi auth login <provider> [--api-key] [--no-browser]`**：在交互式终端中完成 Provider 登录并退出（不进入会话），行为与会话内 `/login <provider>` 一致。无账号登录流程的 Provider 会直接提示输入 API Key。登录 `radius` 时，若尚未配置使用该登录态的全局 MCP 服务器，会自动将 Radius MCP 服务器写入 `~/.pi/agent/mcp.json`。
    - `--api-key`：跳过账号登录，以无回显方式读取并保存 API Key。
    - `--no-browser`：不拉起浏览器，改用设备码（device code）等替代登录方式（非常适合 SSH 远端服务器）；有多种方式时会交互询问。不可与 `--api-key` 同时使用。
- **`pi auth logout <provider>`**：移除由 `pi auth login` 或 `/login` 保存的凭证（行为同 `/logout`）。不会修改环境变量和 `models.json`。即使原本没有存储凭证也会返回退出码 `0`，可放心幂等重试。

#### 检查与打印凭证（脚本自动化）

以下三个子命令都要求传入 `--provider <provider>` 或 `--model <model>`：

| 子命令 | 行为说明 |
|---|---|
| `pi auth check` | 输出 `ready`、`not_ready` 或 `invalid`，对应退出码分别为 `0`、`1`、`2` |
| `pi auth print-api-key` | 打印解析后的 API Key 到 `stdout` |
| `pi auth print-bearer-token` | 打印解析后的 OAuth Bearer Token 到 `stdout` |

以上三个子命令支持的选项如下：

| 选项 | 适用子命令 | 说明 |
|---|---|---|
| `--provider <provider>` | 全部 | 为指定 Provider 解析凭证 |
| `--model <model>` | 全部 | 根据模型解析凭证；可与 `--provider` 组合消歧 |
| `--json` | `auth check` | 以结构化 JSON 格式输出检查结果 |
| `--credentials` | `auth check` | 当状态为 `ready` 时一并输出解析后的凭证 |
| `--no-refresh` | `auth check` | 禁止自动刷新已过期的 OAuth 凭证（默认会自动刷新） |
| `--min-expiry <duration>` | `print-bearer-token` | 要求 Token 剩余有效期不低于指定时长，支持 `ms`、`s`、`m`、`h`（如 `30m`） |

> **安全警告**：`print-api-key`、`print-bearer-token` 以及带 `--credentials` 的 `auth check` 会直接把明文密钥写到 `stdout`。在 CI 和脚本中请直接赋给临时变量，避免落盘到构建日志。

---

### 9. MCP 管理子命令（MCP Commands）

MCP 子命令完全独立于会话运行，因此不仅人可以在终端敲，**智能体自身也能通过 `bash` 工具按需调用它们**。详细架构见 [第 7 篇：连接整个生态](../pi-07-packages-mcp/index.md)。

| 子命令 | 说明 |
|---|---|
| `pi mcp add <server> [options] -- <command> [args...]` | 在 `mcp.json` 中新增或替换 stdio 类型服务器；`--env KEY=VALUE`（可重复）与 `--cwd <dir>` 设置环境变量和工作目录，`--` 后的参数全部传给命令 |
| `pi mcp add <server> [options] --url <url>` | 新增或替换 streamable HTTP 类型服务器；支持 `--header KEY=VALUE`（可重复）、`--bearer-token-env-var <NAME>`（发送 `Authorization: Bearer ${NAME}`）、`--oauth-client-id`、`--oauth-client-secret`、`--oauth-callback-port`、`--oauth-client-name` 与 `--oauth-client-registration`（`auto`、`cimd` 或 `dcr`） |
| `pi mcp remove <server>` | 从 `mcp.json` 移除指定服务器；已保存的 OAuth 凭证会保留 |
| `pi mcp list [--json]` | 连接所有已启用服务器并输出状态、工具与错误；若存在无效配置或有启用服务器未连上，退出码为 `1` |
| `pi mcp login <server> [-l] [--timeout <seconds>]` | 登录 OAuth 服务器：打开授权页并等待浏览器回调，终端也支持手动粘贴重定向 URL。`--timeout` 限制整个登录耗时（含与授权服务器的请求，默认 `300` 秒）；`-l` 要求服务器定义在项目 `.pi/mcp.json` 中 |
| `pi mcp logout <server> [-l]` | 删除指定服务器存储的 OAuth 凭证 |

**作用域与信任规则**：

- `add` 和 `remove` 默认修改 `~/.pi/agent/mcp.json`；加上 `--local`（`-l`）改为操作当前目录的 `.pi/mcp.json`。
- `add` 还支持 `--exposure <mode>`（控制工具暴露模式）和 `--description <text>`，且写入配置后**不会立即测试连接**——请随后运行 `pi mcp list` 验证连通性。
- 项目级 `.pi/mcp.json` 仅在当前项目已受信任时才会被读取。

---

## 三、TypeScript SDK：把 Pi 直接嵌入 Node.js / Bun 应用

当你的工具、Bot、后台服务或桌面客户端本身就用 TypeScript 编写在 Node.js 或 Bun 上时，`@earendil-works/pi-coding-agent` 提供的 SDK 让你不必拉起子进程，直接以原生 TypeScript 对象操纵与 CLI 完全一致的智能体内核、会话、工具、模型与资源。

### 1. 最小可运行示例

```typescript
import { createAgentSession } from "@earendil-works/pi-coding-agent";

const { session } = await createAgentSession();

try {
  await session.prompt("What files are in the current directory?");
  console.log(session.getLastAssistantText());
} finally {
  session.dispose();
}
```

不传任何参数时，`createAgentSession()` 会自动沿用当前工作目录、已发现的扩展/Skills/上下文文件、磁盘配置文件以及已登录的模型凭证。`session.prompt()` 会在整次运行彻底完成后 resolve。

---

### 2. 会话生命周期、状态查询与资源释放

`createAgentSession()` 返回的核心对象是 `AgentSession`。它完整拥有一段对话上下文，以及该对话绑定的模型、工具、消息队列、压缩状态和扩展运行时。

你随时可以读取当前会话的实时状态：

- `session.messages`：当前会话消息列表。
- `session.model`：当前活跃模型。
- `session.thinkingLevel`：当前思考强度。
- `session.systemPrompt`：**只读属性**，返回当前生效的完整系统提示词——即便其中包含刚刚发生、尚未发出下一次模型请求的修改。
- `session.getActiveToolNames()`：当前激活的工具名称列表（任何工具变更都会在下一次模型请求之前声明给模型）。

两个生产级必守习惯：

1. **显式传递 `cwd`**：`cwd` 决定了项目资源发现、`AGENTS.md` 上下文读取、会话目录分组以及内置工具（`read`/`bash`/`edit`/`write` 等）的工作根目录。只要目标仓库不是 `process.cwd()`，请务必显式传入 `cwd`。
2. **始终在 `finally` 中调用 `session.dispose()`**：它会中止进行中的工作、使扩展上下文失效、断开与底层 agent 的连接并注销所有事件监听器，防止内存和句柄泄漏。

---

### 3. 会话存储（`SessionManager`）与多会话切换（`AgentSessionRuntime`）

#### `SessionManager`：持久化树与纯内存模式

默认情况下，SDK 创建的会话和 CLI 一样会持久化写入 JSONL 会话文件。`SessionManager` 负责管理持久化或内存中的条目树，并追踪当前活跃叶子节点（active leaf）：

- 分叉（branching）只会移动活跃叶子指针，不会删除被放弃的历史分支。
- 每次重构发往模型的上下文时，`SessionManager` 会自动沿活跃分支回溯并应用历史压缩（compaction）。

> **重要铁律**：`SessionManager` 才是最终持久化与模型上下文的**唯一权威数据源**。如果你想恢复来自数据库或外部系统的历史记录，必须把条目装载进 `SessionManager` 再构造会话；**直接给 `session.agent.state.messages` 赋值并不会替换持久化上下文**！

如果你的服务是无状态请求、单元测试或临时批处理，不希望在磁盘留下任何会话文件，直接传入纯内存管理器即可：

```typescript
import { createAgentSession, SessionManager } from "@earendil-works/pi-coding-agent";

const { session } = await createAgentSession({
  sessionManager: SessionManager.inMemory(),
});

try {
  await session.prompt("List the top-level folders in this project.");
  console.log(session.getLastAssistantText());
} finally {
  session.dispose();
}
```

关于底层 JSONL 条目格式与消息类型定义，请参阅 [第 11 篇：内核解剖](../pi-11-session-internals/index.md) 以及源码 [`session-manager.ts`](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/src/core/session-manager.ts)。

#### `AgentSessionRuntime`：在宿主内安全切换会话

单个 `AgentSession` 只代表一段对话；如果宿主需要像交互式 CLI 那样支持新建会话、切换会话、分叉或导入历史，则使用 **`AgentSessionRuntime`**。它提供四个核心操作：

- `newSession()`
- `switchSession()`
- `fork()`
- `importFromJsonl()`

每次调用上述操作，都会**替换掉当前活跃的 `AgentSession`**，并针对目标工作目录重建相关服务。这里有两个关键陷阱必须避开：

1. **模型运行时（`ModelRuntime`）的生命周期约束**：被替换的旧 `ModelRuntime` 会自动被销毁（disposed），因此传给运行时的工厂函数必须做到——要么**每次返回一个全新实例**，要么**每次都返回同一个长生命周期共享实例**，绝不能缓存并复用一个曾经被替换掉的旧实例。
2. **事件订阅必须重新绑定**：旧的事件监听挂在被替换掉的旧 `AgentSession` 实例上，切会话后必须立即对新的 `AgentSession` 重新调用 `subscribe()`（参考官方 [13-session-runtime.ts](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/examples/sdk/13-session-runtime.ts)）。

---

### 4. Prompting、流式纠偏与并发队列

调用 `session.prompt()` 时，Pi 并非简单把字符串塞给模型，而是会完整执行标准前置管线：先处理已注册的扩展斜杠命令，再展开基于文件的提示词模板，最后才让普通用户消息进入智能体循环。对于被接受的运行，`prompt()` 会一直等到整个执行（含自动错误重试）结束才 resolve。

#### 并发调用的严格防呆规则

如果会话**正在流式输出中**，再次调用 `session.prompt()` 时必须明确指定交付策略——是用来中途纠偏（steer），还是排在后面追加（followUp）。**未指定策略直接调用 `prompt()` 会立即 reject**，Pi 绝不会替你瞎猜。

特别注意：这条规则甚至适用于“调用瞬间会话看似空闲”的边界情况！如果两条 `prompt()` 在同一个事件循环 tick 内几乎同时发出，第一条在跑完 `input` 扩展钩子或凭证检查后率先启动了运行，后到达的第二条也会按同样规则入队或直接 reject。

需要精细编排队列时，直接使用专用方法：

- **`session.steer(text)`**：在当前助手轮次及其正在执行的工具调用完成后，立刻插入纠偏指令。
- **`session.followUp(text)`**：等到当前运行的全部待办工作彻底结束后，再按顺序执行追加任务。
- **返回值语义**：`steer()` 和 `followUp()` 都会返回 `"queued"`（消息已入队，包括经过扩展改写后再入队的情况）或 `"handled"`（输入已被某个扩展直接消费拦截，无需再入队）。
- **中止与等待**：`session.abort()` 会中止当前活跃操作并等待会话回到空闲；`session.waitForIdle()` 则温和地等待当前任务跑完而不中止它。

---

### 5. 订阅事件流（Subscribing to Events）

若宿主需要打字机流式输出、实时工具卡片或执行监控，务必在调用 `prompt()` **之前**先订阅事件，并在结束时取消订阅：

```typescript
import { createAgentSession, SessionManager } from "@earendil-works/pi-coding-agent";

const { session } = await createAgentSession({
  sessionManager: SessionManager.inMemory(),
});

const unsubscribe = session.subscribe((event) => {
  if (event.type === "message_update" && event.assistantMessageEvent.type === "text_delta") {
    process.stdout.write(event.assistantMessageEvent.delta);
  }
});

try {
  await session.prompt("Explain this repository");
  process.stdout.write("\n");
} finally {
  unsubscribe();
  session.dispose();
}
```

`session.subscribe()` 覆盖会话的完整事件谱系：消息增量更新、工具开始/结果、队列变更、上下文压缩、自动重试以及运行生命周期切换。与 JSON 模式同理，牢记三个里程碑的区别：

- `message_end`：包含某条消息的权威最终内容。
- `agent_end`：单次底层 agent 循环结束，但后面仍可能触发自动恢复或队列中的下一批任务。
- **`agent_settled`**：当宿主需要确切知道“Pi 不会再自动继续执行任何后续动作”时，以此事件为准。

---

### 6. 按边界全面定制会话（Configuring a Session）

在不传覆盖项时，`createAgentSession()` 会默认装配五个组件：`ModelRuntime`（封装凭证解析与模型目录注册表）、文件型 `SettingsManager`、持久化 `SessionManager`、`DefaultResourceLoader` 以及默认工具集。你可以通过配置选项逐一替换任意边界：

| 定制维度 | 核心参数 | 控制范围与说明 |
|---|---|---|
| **模型与凭证** | `modelRuntime`、`model`、`thinkingLevel`、`scopedModels` | 掌控凭证存储、Provider 认证、模型目录（含 `ModelRuntime.refresh()` / `ModelRegistry.refresh()` 刷新）与初始模型/思考等级选型 |
| **配置管理** | `settingsManager` | 传入合并后的文件型 `SettingsManager` 或纯内存配置，完全隔离用户本机 `~/.pi/agent/settings.json` |
| **会话存储** | `sessionManager` | 传入自定义持久化路径的 `SessionManager` 或 `SessionManager.inMemory()` |
| **资源加载** | `resourceLoader` | 统一接管扩展、Skills、提示词模板、主题与上下文文件（`AGENTS.md`）。希望保留标准自动发现并叠加覆盖时用 `DefaultResourceLoader`；完全由宿主接管发现与存储时实现自定义 `ResourceLoader` |
| **工具集合** | `tools`、`noTools`、`excludeTools`、`customTools` | 精准裁剪内置工具、黑名单屏蔽工具，或注入仅限该宿主使用的自定义 SDK 工具（来源自动标记为 `source: "sdk"`） |

#### 内联扩展与内置扩展加载机制（`InlineExtension`）

通过 `DefaultResourceLoader` 可以直接以代码工厂形式注册内联扩展，无需把扩展落盘成独立文件。理解其中两个关键标记，可以避免生产环境中的加载冲突：

- **命名（`name`）**：只在诊断日志和启动信息需要稳定标识时，才为内联扩展指定 `InlineExtension` 名称。
- **可替换标记（`replaceable: true`）**：当某个命名内联扩展开启 `replaceable: true` 时，如果在加载期间有其他扩展注册了同名的工具、命令或 CLI 参数，该内联扩展会**主动退让不加载**，而不是双方冲突报错。CLI 自带的 `codemode`、`tool_search` 与 `mcp` 扩展都采用这一机制。
- **内置扩展声明（`builtin: true`）**：带有 `builtin: true` 的命名条目**不是**普通内联扩展，它用于注册 `builtin:<name>` 这类内置扩展的实现代码，加载行为与配置型扩展文件一致——默认加载、显示在 `pi config` 中、可通过 `extensions` 设置中的 `-builtin:<name>` 或 `noExtensions` 禁用、通过 `additionalExtensionPaths: ["builtin:<name>"]` 显式重新加载。此外，它在**项目信任（project trust）解析完成之后**才加载，因此无法拦截处理 `project_trust` 事件。

#### 在 SDK 中启用 `codemode`、`tool_search` 与 MCP

一个极易忽略的差异：**CLI 会默认加载 `codemode`、`tool_search` 和 MCP 这三个内置扩展，但 SDK 会话默认不会加载它们！**

要在 SDK 会话中使用它们，需要完成三步：

1. 将 `createCodemodeExtension()`、`createToolSearchExtension()`、`createMcpExtension()` 添加到 `DefaultResourceLoader` 的 `extensionFactories` 中；
2. `codemode` 和 `tool_search` 注册后默认处于**未激活（inactive）**状态：你可以通过 `SettingsManager` 的 `defaultTools`（例如 `["+codemode", "+tool_search"]`，保留其余默认工具）主动开启，也可以交给 MCP 扩展按服务器暴露策略自动激活（存在 `codemode` 暴露的服务器时自动开 `codemode`，存在 `deferred` 暴露的服务器时自动开 `tool_search`）；
3. **显式调用 `await session.bindExtensions()`**：因为 MCP 扩展是在 `session_start` 事件上建立服务器连接的，不绑定扩展生命周期，MCP 服务器就不会启动连接！

```typescript
import {
  createAgentSession,
  createCodemodeExtension,
  createMcpExtension,
  createToolSearchExtension,
  DefaultResourceLoader,
  SessionManager,
  SettingsManager,
} from "@earendil-works/pi-coding-agent";

const cwd = process.cwd();
const settingsManager = SettingsManager.inMemory({
  defaultTools: ["+codemode", "+tool_search"],
});

const resourceLoader = new DefaultResourceLoader({
  cwd,
  settingsManager,
  extensionFactories: [
    createCodemodeExtension(),
    createToolSearchExtension(),
    createMcpExtension(),
  ],
});
await resourceLoader.reload();

const { session } = await createAgentSession({
  cwd,
  settingsManager,
  resourceLoader,
  sessionManager: SessionManager.inMemory(),
});

try {
  // 触发 session_start，让 MCP 扩展连接配置的服务器
  await session.bindExtensions();
  await session.prompt("使用 codemode 并行统计当前目录各子文件夹的文件数。");
  console.log(session.getLastAssistantText());
} finally {
  session.dispose();
}
```

---

### 7. 官方 14 个 SDK 示例索引（均纳入仓库 TypeScript 类型检查）

Pi 官方仓库维护了 14 份循序渐进的可运行 TypeScript 示例，覆盖从最简调用到完全接管的全部场景：

| 官方示例 | 演示主题 |
|---|---|
| [01-minimal.ts](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/examples/sdk/01-minimal.ts) | 创建、提问、流式观测并释放会话 |
| [02-custom-model.ts](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/examples/sdk/02-custom-model.ts) | 选择指定模型与思考等级 |
| [03-custom-prompt.ts](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/examples/sdk/03-custom-prompt.ts) | 替换或追加系统提示词 |
| [04-skills.ts](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/examples/sdk/04-skills.ts) | 发现、过滤与注入 Skills |
| [05-tools.ts](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/examples/sdk/05-tools.ts) | 筛选内置工具并设定其工作目录 |
| [06-extensions.ts](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/examples/sdk/06-extensions.ts) | 加载文件型扩展与内联扩展 |
| [07-context-files.ts](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/examples/sdk/07-context-files.ts) | 追加或替换项目上下文说明文件 |
| [08-prompt-templates.ts](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/examples/sdk/08-prompt-templates.ts) | 注入文件风格提示词模板 |
| [09-api-keys-and-oauth.ts](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/examples/sdk/09-api-keys-and-oauth.ts) | 配置凭证与模型目录存储 |
| [10-settings.ts](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/examples/sdk/10-settings.ts) | 提供文件型或纯内存设置 |
| [11-sessions.ts](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/examples/sdk/11-sessions.ts) | 创建、打开、继续、列举与分叉会话 |
| [12-full-control.ts](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/examples/sdk/12-full-control.ts) | 完全替代默认资源发现与状态服务 |
| [13-session-runtime.ts](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/examples/sdk/13-session-runtime.ts) | 使用 `AgentSessionRuntime` 安全切换活跃会话 |
| [14-codemode-mcp.ts](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/examples/sdk/14-codemode-mcp.ts) | 装配 `codemode`、`tool_search` 与 MCP 扩展 |

---

## 四、Codemode：沙箱脚本编排工具与非 LLM 模型

传统的智能体工具调用像“对讲机遥控拧螺丝”：模型发一条调用，工具返回几百行原始输出塞进上下文，模型再看一遍发下一条调用。如果任务需要查 20 个文件、调 10 次 MCP 接口并从中筛选 3 条异常，传统方式不仅要经历数十次大模型往返延迟，还会把大量中间垃圾数据塞满上下文窗口。

**Codemode** 的思路非常优雅：把 `codemode` 作为一个工具交给模型，允许模型直接写一段短小的 JavaScript 脚本。这段脚本在一个隔离的 **QuickJS 沙箱**里运行，可以并发调用 Pi 的其他工具（`tools.*`）以及非 LLM 模型（`models.*`），并在脚本内部用循环、正则、过滤和汇总把脏数据消化掉——**最终只有脚本主动输出的结果才会送回给主模型**。

即便你完全没有接入任何 MCP 服务器，Codemode 依然极具价值：它能并发执行多条工具调用、在进入主模型前裁剪超长命令行输出、批量调用决策模型（如 TypeSafe 的 Jev）做结构化打标，以及调用生图模型产出图片。

![Codemode 脚本编排多工具调用工作原理图](fig-codemode-sandbox.svg)

*点击图片可放大查看细节*

### 1. 脚本执行模型、首行选项与输出格式

#### 执行环境特征

- **输入格式**：`codemode` 工具的入参是**原始 JavaScript 源码**，不是 JSON，也不能套 Markdown 代码围栏。
- **异步函数体**：整段代码在 QuickJS 沙箱中作为一个 `async` 函数体执行，因此可以直接写顶层 `await` 和顶层 `return`。
- **绝对封闭的沙箱**：沙箱内**没有 Node API、没有文件系统、没有网络请求、也没有定时器（timers）**。脚本与外界交互的唯一通道，就是 Pi 注入的 `tools` 和 `models` 全局对象。

#### 首行选项注释（`@options`）

脚本可以在**第一行**通过特殊注释声明本次运行的预算与超时（放在任何其他行都会导致调用在运行前直接失败）：

```javascript
// @options: {"max_output_tokens": 2000, "timeout_ms": 60000}
```

- `max_output_tokens`（默认 `10000`）：限制返回给主模型的输出 Token 上限。若输出超长，Pi 会保留头部和尾部，并把完整文本写入临时文件、将临时文件路径附在结果中。另外还有硬性安全上限：脚本累计输出的文本与 base64 图片总字符数超过 **`16,777,216`**（16M 字符），或 `text()` / `image()` / `console` 合计调用超过 **`100,000`** 次时，脚本会直接失败——处理超大数据请改用工具写文件。
- `timeout_ms`：整段脚本的硬截止时间（**包含排队等待空闲 worker 的时间**），默认不设置。注意图像生成可能耗时数分钟，切勿给生图脚本设置过短的超时。

#### 执行结果格式与失败副作用

每次运行的结果统一以 `Script completed` 或 `Script failed` 开头，紧跟实际耗时（wall time）和输出内容：

- 文本和图片按产生顺序逐项排列，每项独立占行；若输出包含多条文本项（来自多次 `text()` 或 `return`），每条前会添加 `==> text N/M <==` 标题行。
- 所有 `console.*` 调用汇总到末尾的单个 `<console_output>` 块中，每次调用占一行。
- 脚本运行失败时，此前产生的部分输出会被保留，随后附加 `Script error:` 及具体错误信息。
- **重要提醒**：脚本里发起的工具调用都是**真实生效的**，脚本中途报错**不会**回滚此前已经执行的工具副作用！脚本结束时仍在执行中的调用会被取消，未被 `await` 的 Promise 会被直接丢弃。

---

### 2. 完整全局对象速查表（Globals）

QuickJS 沙箱为每段脚本预置了 13 个全局能力：

| 全局标识符 | 用途说明 |
|---|---|
| `tools.<name>(args)` | 调用会话中可用的任意工具（详见下节） |
| `text(value)` | 向结果追加一条文本项；字符串原样加入，其他值序列化为 JSON |
| `image(value)` | 向结果追加一张图片。接受 base64 `data:` URL、`{ image_url }` 对象，或 MCP 工具与 `models.generateImages()` 返回的 `{ type: "image", data, mimeType }` 图片块。**不支持远程 URL**；接受 PNG、JPEG、GIF、WebP 格式。每张图会同步保存为临时文件，结果会在图片前列出其临时路径 |
| `console.log(...)` | 向末尾 `<console_output>` 块追加一行（多参数用空格拼接）；`info`、`warn`、`error`、`debug` 行为相同 |
| `return value` | 顶层 `return` 会像 `text(value)` 一样把返回值加入输出 |
| `exit()` | 立即正常结束脚本 |
| `store(key, value)` / `load(key)` | 在多次 `codemode` 调用之间存取小型 JSON 状态（详见“跨脚本状态存储”） |
| `api(...args)` | 以紧凑 TypeScript 格式按需查询命名空间与工具签名（详见“工具发现”） |
| `ALL_TOOLS` | 包含所有可调用工具的 `{ name, description }` 数组（包括提示词未列出的工具） |
| `searchTools(query, { limit?, namespace? })` | 使用 BM25 算法按相关性检索可调用工具（默认 `limit` 为 `8`），resolve 为 `{ name, description }[]` |
| `describeTool(name)` | 返回指定工具的完整描述与 TypeScript 声明，不存在则返回 `undefined` |
| `describeNamespace(name)` | 返回命名空间（如某台 MCP 服务器）的 `{ name, description?, instructions?, tools }`，不存在则返回 `undefined` |
| `models` | 枚举模型目录并运行非 LLM 模型（分类决策模型与图像生成模型） |

---

### 3. 在脚本中调用工具（`tools.*`）

当前会话能调用的每一个工具，都会作为方法挂载在全局 `tools` 对象上，接收单个参数对象：

- **标识符转换**：工具名中不符合 JavaScript 标识符规范的字符会自动替换为 `_`。例如 MCP 工具 `mcp__dev-radius__search` 在脚本中写为 `tools.mcp__dev_radius__search`。
- **大小写与标点容错**：如果脚本写出的名称仅在大小写和标点符号上与**唯一一个**工具存在差异，Pi 会自动完成映射（例如 `tools.Bash` 会自动调用 `tools.bash`），从而兼容习惯其他框架命名风格的模型。

#### 四类工具的返回值结构

不同工具在脚本中 resolve 出来的结构各有针对性优化，这是 Codemode 比纯文本解析强大得多的核心原因：

1. **带 `outputSchema` 的工具（结构化返回值）**：直接返回结构化对象。最具代表性的是 **`bash`**，它 resolve 为 `{ output, truncated, full_output_path?, full_output_error?, exit_code, wall_time_seconds }`，而且**即使命令返回非零 `exit_code`，`tools.bash()` 依然正常 resolve 而非抛错**，方便脚本检查退出码。更棒的是，它的 `output` 不受主模型 2,000 行或 50 KB 截断限制——脚本内最多可读到 **1 MiB**！超过 1 MiB 时保留首尾各 512 KiB 并在中间插入省略标记，置 `truncated: true`，完整输出写入 `full_output_path`；若因临时目录空间不足等原因无法保存完整输出，则会填充 `full_output_error` 且 `output` 仅保留尾部内容。
2. **MCP 工具**：直接 resolve 为原生 `CallToolResult` 对象，包含 `isError` 与 `structuredContent`。
3. **`read` 工具**：读取文本文件时 resolve 为纯文本字符串；读取图片文件时 resolve 为图片块 `{ type: "image", data, mimeType, note }`（其中 `data` 是模型可见的 base64 图片数据，`note` 是伴随说明如缩放提示），可直接传给 `image()` 展示或传给视觉决策模型分析。
4. **其他工具（如 `edit`、`write`）**：resolve 为它们的文本输出字符串。

#### 并发与错误处理

如果某次工具调用失败、被安全规则拦截或参数校验不通过，对应 Promise 会 reject 为一个携带工具错误文本的 `Error`。因此在并发执行多项检查或读取时，推荐使用 **`Promise.allSettled()`**，这样单个失败不会拖垮整批已成功的结果：

```javascript
const targets = ["package.json", "tsconfig.json", "mkdocs.yml"];
const settled = await Promise.allSettled(
  targets.map((path) => tools.read({ path })),
);
return settled.map((item, i) => ({
  file: targets[i],
  ok: item.status === "fulfilled",
  lines: item.status === "fulfilled" ? item.value.split("\n").length : 0,
  error: item.status === "rejected" ? String(item.reason) : undefined,
}));
```

---

### 4. 工具发现、延迟连接与提示词预算（Find Tools）

当工程接入了上百个 MCP 工具时，把全部 JSON Schema 塞进系统提示词会瞬间吞噬数万 Token。Codemode 通过“轻提示 + 按需 `api()` 查询”优雅化解了这一矛盾：

#### 系统提示词中的工具呈现与配置

`codemode` 工具本身的描述保持精简不变。当它处于激活状态时，系统提示词中的 `codemode` 段落会列出脚本可调用的工具名与命名空间（例如每台 MCP 服务器占一行）：

- `deferred` 暴露级别的工具（包含默认采用 `codemode` 暴露的 MCP 工具）不会逐一展开名称，而是只列出其命名空间。
- **异步连接中的命名空间（`connecting`）**：如果某台 MCP 服务器还在建立连接、工具尚未就绪，提示词会将其标记为 `connecting`。脚本依然可以直接用任意拼写调用其工具（例如 `tools.mcp__blender__render(...)` 或 `tools.MCP.Blender.Render(...)`），调用会自动阻塞等待该服务器就绪（**最长等待 1 分钟**）。显式指定该命名空间的查询（如 `api("blender")`、`describeNamespace("blender")`）同样会自动等待；而跨命名空间搜索则会立即返回，并顺带列出哪些尚未就绪、未能参与搜索的命名空间。
- Pi 会在每轮新提示词启动时刷新 `codemode` 段落，但只在内容发生变化时才追加到对话中，最大化保留提示词缓存命中率。
- 两项核心设置（位于 `settings.json`，详见 [第 6 篇：打造专属工作流](../pi-06-customization/index.md)）：
    - `codemode.inlineBudget`（估算 Token 数，默认 `0`）：控制提示词中允许直接内联多少工具声明（`only` 模式隐藏的工具不受此限）。
    - `codemode.mode`：
        - `"on"`（默认）：已声明工具继续保持直接声明；对于返回结构化值的工具，其描述末尾会附注脚本调用方式及返回类型，而只返回纯文本的工具不再赘述。
        - `"only"`：将活跃的内置工具和扩展工具从主模型视图中隐藏，改为全部列在 `codemode` 段落中，让模型统一通过脚本调用。
    - **工具使用准则不丢失**：因为常规系统提示词规则只覆盖直接声明给模型的工具，所以 `codemode` 段落、`api()`、`describeTool()` 和 `ALL_TOOLS` 都会自动附带工具自身定义的 prompt guidelines。

#### 用 `await api(...args)` 一把查清多个接口

脚本内最顺手的接口查询方式是 `await api(...)`，它返回高度紧凑的 TypeScript 签名，一次可传多个参数：

- **传入命名空间**（支持任意拼写如 `"mcp__github"`、`"github"`、`"GitHub"`）：返回该空间所有工具的签名；若总字符超过约 `6,000` 字符，则降级为仅返回工具名列表。
- **传入工具名**（如 `"mcp__github__get_me"`、`"github.get_me"`，或短名 `"get_me"` 最多匹配 5 个同名工具）：返回完整描述与签名。
- **传入搜索对象 `{ query, namespace?, limit? }`**：返回最相关的匹配项（默认 `limit` 为 `6`，前 2 条给出完整签名，其余单行概括；若限定了较小的命名空间，直接展示整个命名空间）。
- **传入 `{ namespace }`**：查询整个命名空间。
- **传入其他任意字符串**：自动当作搜索关键词处理。

签名默认做过紧凑裁剪：描述保留首句（有更多内容时以 `…` 标注，搜索命中最多完整展示 `600` 字符），参数说明最多 `120` 字符，列表中的输出结构展开至两层深度。你可以一次查多个目标：

```javascript
return await api("github", { query: "latest release" });
```

此外，原有的 `searchTools()`、`describeTool()`、`describeNamespace()` 和 `ALL_TOOLS` 依然全部可用。

---

### 5. 跨脚本持久化状态（`store` / `load`）

如果多步工作流需要把第一段脚本查到的 ID、分页游标或中间摘要传递给后续脚本，不必强行打印进主模型上下文——使用内置键值存储：

- `store(key, value)`：以字符串键保存可序列化为 JSON 的值；传入 `undefined` 表示删除该键。
- `load(key)`：读取对应的值，不存在时返回 `undefined`。

这套存储与 Pi 的树状会话深度融合：

- **原子提交与分支隔离**：只有当脚本**执行成功**时，写入才会生效！每次有写入的成功脚本都会向当前会话追加一条 `codemode-store` 自定义条目。因此不仅恢复会话（`--continue` / `--resume`）能完整保留状态，而且**不同会话分支各自隔离**，每条分支只能看到自身祖先路径上写入的值。
- **容量限制**：单个值序列化后的 JSON 最多 **`262,144`** 字符（256 KiB），全部键值对合计最多 **`1,048,576`** 字符（1 MiB）。它只适合存放 ID、游标、摘要等小状态——**切勿把图片数据塞进 `store()`**，图片应通过 `image()` 展示（会自动落盘到临时文件）。

---

### 6. 在脚本内运行非 LLM 模型（`models`）

全局对象 `models` 让脚本直接复用当前会话的模型凭证，在沙箱内调用两类非对话模型（具体可用模型清单请参阅 [第 3 篇：模型、Provider 认证与树状会话管理](../pi-03-models-sessions/index.md)）：

- **决策分类模型（`"classifier"`）**：对结构化 JSON 状态（以及支持视觉输入的图片）一次性回答多个强类型问题（单选、打分、布尔判断）。
- **图像生成模型（`"image"`）**：基于文本提示词与参考图生成或编辑图片。
- 对话模型（`"chat"`）可以在目录中被枚举查询，但**不能**在 Codemode 脚本内运行。

#### 完整 `models` TypeScript 接口

```typescript
type ModelType = "chat" | "image" | "classifier";

/** 模型目录条目：`provider` 与 `id` 唯一标识模型，其余字段因类型而异 */
interface ModelInfo {
  type?: ModelType;
  provider: string;
  id: string;
  name: string;
  api: string;
  input: ("text" | "image")[];
  contextWindow?: number;
  [key: string]: unknown;
}

declare const models: {
  /** 列出指定类型的全部已知模型，可按 provider 过滤 */
  getModelsOfType(type: ModelType, provider?: string): Promise<ModelInfo[]>;
  /** 列出当前已有可用凭证的指定类型模型 */
  getAvailableOfType(type: ModelType, provider?: string): Promise<ModelInfo[]>;
  /** 获取单个模型目录条目，不存在返回 undefined */
  getModelOfType(type: ModelType, provider: string, id: string): Promise<ModelInfo | undefined>;
  /** 针对 context.state 回答 context.questions，结果按问题 ID 存于 result.answers */
  classify(model: ModelInfo, context: ClassifierContext): Promise<ClassifierResult>;
  /** 根据 context.input 中的文本和图片块生成图片；用 image() 展示 result.output。可能耗时数分钟 */
  generateImages(model: ModelInfo, context: ImagesContext, options?: ImagesOptions): Promise<ImagesResult>;
};
```

调用 `models` 时的四个公共准则：

1. **轻量入参**：`classify()` 和 `generateImages()` 实际只需要 `model` 里的 `provider` 和 `id`，直接传 `{ provider, id }` 同样合法。
2. **错误不抛异常**：Provider 返回错误时不会 throw，务必主动检查 `result.stopReason`（`"stop" | "error" | "aborted"`）和 `result.errorMessage`。
3. **内置 4 路并发限流与统一计费**：单段脚本同时最多运行 **4 个**模型调用，超出的调用会自动排队等待空闲槽位，所以对上百条数据直接写 `Promise.all()` 完全安全。所有调用的 Token 用量与费用都会自动汇总到 `codemode` 工具结果中，计入本次会话总花费。
4. **跨 Provider 动态发现 ID**：不同 Provider 对同一模型的命名各异（例如 `typesafe/jev-latest` 与 `openrouter/typesafe/jev-1.13`），建议优先通过 `models.getAvailableOfType(type)` 查找当前凭证真正可用的模型 ID。

#### 决策分类模型：`models.classify()`

```typescript
interface ClassifierContext {
  /** 待分类的结构化数据 */
  state: Record<string, unknown>;
  /** 与 state 一起判断的图片；仅 input 包含 "image" 的模型支持 */
  images?: { type: "image"; data: string; mimeType: string }[];
  /** 按问题 ID 索引的问题字典；单次调用可同时回答全部问题 */
  questions: Record<string, ClassifierQuestion>;
}

type ClassifierQuestion =
  /** 单选题：criteria 定义每个标签的判定标准 */
  | { type: "choice"; instructions: string; criteria: Record<string, string> }
  /** 有序评分题：criteria 从低分到高分描述每一档 */
  | { type: "score"; instructions: string; criteria: string[] }
  /** 布尔是非题 */
  | { type: "bool"; instructions: string; criteria: { true: string; false: string } };

interface ClassifierResult {
  provider: string;
  model: string;
  /** 按问题 ID 返回的答案 */
  answers: Record<string, ClassifierAnswer>;
  usage?: ModelUsage;
  /** Provider 返回的响应 ID（如 OpenRouter 的 generation ID） */
  responseId?: string;
  stopReason: "stop" | "error" | "aborted";
  errorMessage?: string;
}

type ClassifierAnswer =
  | { type: "choice"; choice: string; probabilities: Record<string, number>; confidence: number }
  /** score 为期望档位索引，范围 0 到 criteria.length - 1 */
  | { type: "score"; score: number; confidence: number }
  /** 判断为 true 的概率 */
  | { type: "bool"; probability: number };

/** 服务商上报的 Token 计数与美元成本 */
type ModelUsage = { input: number; output: number; totalTokens: number; cost: { total: number } };
```

**示例 1：批量并发给用户反馈打情绪与紧急度标签**

对多条数据逐条调用 `classify()`，脚本内部自动按 4 并发调度，最终只把精炼汇总表交回主模型：

```javascript
const jev = await models.getModelOfType("classifier", "typesafe", "jev-latest");
const results = await Promise.all(
  messages.map((message) =>
    models.classify(jev, {
      state: { message },
      questions: {
        sentiment: {
          type: "choice",
          instructions: "How does the user feel about the product?",
          criteria: {
            positive: "Satisfied or happy",
            negative: "Unhappy or frustrated",
            neutral: "Neither",
          },
        },
        urgency: {
          type: "score",
          instructions: "How urgently does this need a reply?",
          criteria: ["no reply needed", "reply this week", "reply today"],
        },
      },
    }),
  ),
);
return results.map((result, i) =>
  result.stopReason === "stop"
    ? {
        message: messages[i],
        sentiment: result.answers.sentiment.choice,
        urgency: result.answers.urgency.score,
      }
    : { message: messages[i], error: result.errorMessage },
);
```

**示例 2：多模态视觉判定（自动审查界面截图）**

对于 `input` 包含 `"image"` 的决策模型，可以直接把 `tools.read()` 读出的图片块传给 `images` 数组（纯文本决策模型收到非空 `images` 时会返回错误结果）：

```javascript
const luna = await models.getModelOfType("classifier", "openai", "gpt-6-luna");
const photo = await tools.read({ path: "screenshot.png" });
const result = await models.classify(luna, {
  state: { task: "Settings page redesign" },
  images: [photo],
  questions: {
    broken: {
      type: "bool",
      instructions: "Does the screenshot show a broken layout?",
      criteria: {
        true: "Overlapping, cut-off, or misaligned elements",
        false: "Clean layout",
      },
    },
  },
});
```

#### 图像生成模型：`models.generateImages()`

```typescript
interface ImagesContext {
  /** 文本提示词块，以及用于编辑或参考的图片块 */
  input: (TextBlock | ImageBlock)[];
}

interface ImagesOptions {
  /** 期望宽高比，例如 "1:1"、"16:9"、"4:3"、"9:16" */
  aspectRatio?: string;
  /** 期望分辨率档位："1K"、"2K" 或 "4K"；不支持 "1024x1536" 等像素写法 */
  size?: string;
}

interface ImagesResult {
  provider: string;
  model: string;
  /** 生成的图片块，以及部分模型同步返回的文本块 */
  output: (TextBlock | ImageBlock)[];
  usage?: ModelUsage;
  stopReason: "stop" | "error" | "aborted";
  errorMessage?: string;
}

type TextBlock = { type: "text"; text: string };
/** data 为 base64 编码字符串 */
type ImageBlock = { type: "image"; data: string; mimeType: string };
```

使用图像生成模型时务必牢记两条规矩：

- **选项透传与校验**：`aspectRatio` 和 `size` 会原样透传给底层 Provider，具体哪些值可用取决于目标模型（不支持的值可能返回错误结果）；如果传入未定义的其他选项键，则会直接抛出异常。
- **永远用 `image(block)` 输出图片**：**千万不要**把 `block.data` 打印给 `text()`、`console` 或 `return`！base64 字符串极其庞大，而且主模型根本无法把它当文本看懂。调用 `image(block)` 不仅能让主模型真正看到图片，还会顺便把图片保存为临时文件并在结果中附带路径，后续轮次用 `bash` 就能轻松把它拷贝或移动到项目目录。

```javascript
// @options: {"timeout_ms": 300000}
const painter = await models.getModelOfType("image", "openrouter", "google/gemini-2.5-flash-image");
const result = await models.generateImages(painter, {
  input: [{ type: "text", text: "A red fox in the snow, watercolor" }],
});
if (result.stopReason !== "stop") return result.errorMessage;
for (const block of result.output) {
  if (block.type === "image") image(block);
  else text(block.text);
}
```

---

### 7. 安全边界与运行时硬限制（Limits）

在生产环境或高并发场景下启用 Codemode，必须清楚沙箱的五条硬性边界：

1. **单 VM 256 MB 内存上限**：每个脚本的 QuickJS 虚拟机最多可使用 `256 MB` 内存，超限会抛出 `InternalError: out of memory`。务必在脚本内边遍历边过滤/聚合，不要把几十兆的原始文件或日志全部攒在数组里。
2. **Bun 运行时的中断延迟**：在 Bun 环境下，主动取消脚本或触发 `timeout_ms` 会立刻结束工具调用返回，但如果某个未轮询 QuickJS 中断处理器的内置操作正在做同步计算，其底层 worker 线程可能会继续运行直至该函数返回。
3. **全局 Worker 并发池**：同一个 Pi 进程内，跨所有会话最多同时存活 **2 个** Codemode worker（可通过环境变量 **`PI_CODEMODE_MAX_WORKERS`** 调整）。已被取消但尚未完全退出的 worker 仍会占用名额。满载时新脚本按先来后到排队；如果在 **60 秒内**（或自身 `timeout_ms` 到期之前）仍拿不到空闲 worker，脚本会直接失败而不执行。
4. **死锁即时失败**：因为沙箱里没有任何定时器，如果脚本 `await` 了一个永远不可能 settle 且当前没有待处理工具调用的 Promise，运行时会立刻检测到死锁并直接报错结束。
5. **禁止递归嵌套**：Codemode 脚本内部不能再次启动新的 `codemode` 脚本。

---

## 动手试一试

下面三个 3 分钟小实验，分别对应 CLI 管道自动化、SDK 进程内嵌入与 Codemode 沙箱编排，建议在任意测试 Git 仓库里亲手跑一遍：

### 练习 1：对比 Print 管道与 JSON 事件流

```bash
# 1) 利用非 TTY 自动进入 Print 模式，把最新一次提交喂给 Pi 做快速审查
git show --stat HEAD | pi --no-session "用 3 句话总结这次提交改动了哪些模块"

# 2) 用 JSON 模式抓取完整结构化事件流，观察增量与完结里程碑
pi --mode json --no-session "列出当前目录的一级文件并简述项目类型" > /tmp/pi-events.jsonl
grep -o '"type":"[^"]*"' /tmp/pi-events.jsonl | sort | uniq -c
```

观察最后一行统计结果：你会清晰看到大量 `message_update` 增量事件、若干 `message_end` 权威消息事件，以及标志着彻底收尾的 `agent_settled`。

### 练习 2：15 行 TypeScript 把 Pi 嵌入脚本

创建一个临时文件 `ask-pi.ts`（确保已安装 `@earendil-works/pi-coding-agent` 且已配置任意模型凭证）：

```typescript
import { createAgentSession, SessionManager } from "@earendil-works/pi-coding-agent";

const { session } = await createAgentSession({
  cwd: process.cwd(),
  sessionManager: SessionManager.inMemory(),
});

const unsubscribe = session.subscribe((event) => {
  if (event.type === "message_update" && event.assistantMessageEvent.type === "text_delta") {
    process.stdout.write(event.assistantMessageEvent.delta);
  }
});

try {
  await session.prompt("只用一句话介绍当前工作目录里最重要的配置文件。");
  process.stdout.write("\n");
} finally {
  unsubscribe();
  session.dispose();
}
```

运行该脚本，验证流式打字机输出、纯内存不落盘以及 `dispose()` 干净退出。

### 练习 3：单次开启 Codemode 体验多工具并发编排

```bash
pi --no-session --tools +codemode --print \
  "请使用 codemode 编写一段脚本，用 Promise.allSettled 并行检查当前目录中 package.json、README.md、pyproject.toml、Cargo.toml 是否存在，并只返回存在文件的名称与行数汇总表。"
```

留意这次执行只经过极少的模型往返，便在沙箱内一口气完成了多文件并发读取、容错与统计聚合。

---

## 小结与下一步

到这里，你已经打通了 Pi 从“个人终端助手”跃升为“工程级自动化引擎”的全部核心接口：

- **需要轻量脚本集成**：用 Print 模式（管好退出码与 `length` 截断）；需要观测过程用 JSON 事件流（盯紧 `message_end` 与 `agent_settled`）；需要跨语言长连接双向驱动用 RPC 模式（Node.js 优先 `RpcClient`）。
- **需要全部启动开关与子命令**：把本篇第二节的 CLI 速查表当案头手册，尤其是 `--tools` 的 `+`/`-` 增减语法、`mcp__` 白名单边界、`--agent-dir` 隔离，以及 `pi auth` / `pi mcp` 会话外脚本能力。
- **需要 TypeScript 进程内深度融合**：用 `@earendil-works/pi-coding-agent` 的 `createAgentSession()` 按需替换 `ModelRuntime`、`SettingsManager`、`SessionManager`、`DefaultResourceLoader`，并在使用 MCP 扩展时牢记 `session.bindExtensions()`。
- **需要压缩工具往返与调用分类/生图模型**：开启 Codemode，让模型在 256 MB 的 QuickJS 沙箱内写短脚本并发调度 `tools.*` 与 `models.*`，只把提炼后的结果带回主上下文。

在接下来的最后两篇“内核与协议”专题中，我们将继续掀开 Pi 的引擎盖：

- **下一篇（第 11 篇）**：深入 [内核解剖——JSONL 会话树、消息类型与压缩算法](../pi-11-session-internals/index.md)，看清 `SessionManager` 背后每一行 JSONL 的精确格式、树状分叉数据结构与自动压缩管线。
- **第 12 篇**：直达 [协议参考手册——JSON 事件流与 RPC 双向控制协议](../pi-12-protocols-rpc/index.md)，拿到可直接用来编写多语言客户端的完整线协议规范。

---

**系列导航**：[← 上一篇：第 9 篇 扩展进阶](../pi-09-extensions-advanced/index.md) · [返回第 1 篇：初识 Pi 总路线图](../pi-01-quickstart/index.md) · [下一篇：第 11 篇 内核解剖 →](../pi-11-session-internals/index.md)
