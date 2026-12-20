---
title: Pi 指南 08：扩展开发入门——事件钩子、上下文与 ExtensionAPI
description: 零编译上手 Pi 扩展开发，系统掌握 8 大类事件生命周期、ExtensionContext 上下文、会话替换避坑与 ExtensionAPI 全量方法。
section: 博客
cover: covers/pi-08-extensions-core.webp
order: 8
updated: "2026-12-20"
in_collection: pi-guide
stage: 扩展开发
---

# Pi 指南 08：扩展开发入门——事件钩子、上下文与 ExtensionAPI

2026 年 12 月 20 日 · Rraion · 《Pi 终端 AI 智能体完全指南》第 8 / 12 篇

> **本篇定位**：进入 Pi 最具威力的可编程层——**扩展（Extensions）**开发。本篇覆盖扩展架构心智模型、发现机制与 TypeBox 规范、全量 8 大类事件生命周期、`ExtensionContext` / `ExtensionCommandContext` 上下文以及 `ExtensionAPI` 全部核心方法；高阶状态管理、自定义工具渲染、TUI 交互组件、自定义 Provider 与虚拟模型路由将在下一篇展开。
> **对应官方文档**：[Extensions（官方文档）](https://docs.pi.dev/latest/extensions)
> **系列导航**：← 上一篇：[第 7 篇：连接整个生态——Pi 包管理与 MCP 服务器实战](../pi-07-packages-mcp/index.md) · [总路线图（第 1 篇）](../pi-01-quickstart/index.md) · 下一篇 → [第 9 篇：扩展进阶——自定义工具、TUI 组件与虚拟模型路由](../pi-09-extensions-advanced/index.md)

## 本篇导读

如果把前几篇认识的 Pi 核心比作一列全速奔跑的智能高铁——大语言模型是引擎，Agent Loop 是车厢联动逻辑，内置的读写与终端工具是铁轨——那么**扩展（Extension）**就是沿着整条线路架设的**信号塔、道岔控制系统与模块化功能车厢**。

没有扩展时，你只能用提示词去“劝说”模型遵守纪律；有了扩展之后，你可以直接在代码层接管整个运行链路：

- 在乘客检票进站前（`input`）拦截、改写或直接回应用户输入；
- 在列车驶向危险道岔前（`tool_call`）拉下紧急制动，弹窗让人工确认 `rm -rf` 或封堵对 `.env` 文件的写入；
- 在每次向模型发车前（`before_agent_start`、`context`、`before_provider_headers`）动态热插拔提示词段落、裁剪上下文、注入企业网关追踪 Header；
- 甚至给列车挂上全新的专用作业车厢（`pi.registerTool()`）、专属驾驶指令（`pi.registerCommand()`）、自定义终端面板（`ctx.ui`），或者对接团队私有的模型网关与 MCP 服务。

而且，你不需要配置任何 `tsconfig.json`、Webpack 或构建脚本——Pi 内部通过 [jiti](https://github.com/unjs/jiti) 直接加载 `.ts` 文件，**零编译、保存即可通过 `/reload` 热重载**。更棒的是，**Pi 本身就擅长编写 Pi 扩展**：理解了本篇的架构蓝图后，你完全可以直接口头描述需求，让 Pi 帮你写出扩展初稿，再用本篇知识精准审查和调优。

学完本篇，你将系统掌握：

1. **零编译扩展架构**：工厂函数、异步启动初始化、长生命周期资源清理与 3 种项目组织形态；
2. **目录发现与依赖规范**：全局/项目级加载优先级、Pi 宿主内置模块映射、以及 TypeBox 参数 Schema 的 6 个常见坑；
3. **8 大类全量事件生命周期**：覆盖启动、资源、会话、智能体、模型、工具、用户 Bash 与输入共 41 个钩子的触发时机、入参、返回值拦截能力与组合规则；
4. **上下文分层模型**：`ExtensionContext` 的全部读写能力、`ExtensionCommandContext` 的会话控制特权，以及 `withSession` 与 `ctx.reload()` 最容易踩中的闭坑指南；
5. **`ExtensionAPI` 全量方法手册**：36 个核心 API 的签名定位与典型实战写法。

---

## 1. 扩展的本质与 5 分钟快速上手

### 1.1 什么是 Pi 扩展？安全边界在哪？

Pi 扩展本质上是一个**导出默认工厂函数的 TypeScript（或 JavaScript）模块**。Pi 在启动或重载时会通过 [jiti](https://github.com/unjs/jiti) 直接加载并执行这个模块，将 `ExtensionAPI` 实例注入到你的工厂函数中。

> **安全边界提示**：扩展运行在 **Pi 主进程内部**，拥有与当前操作系统用户**完全相同的系统权限**。扩展可以读取或改写提示词、拦截工具参数、访问本地文件系统、读取凭证与完整会话历史。因此，**只加载来自可信来源的扩展**；如果你要运行来源复杂的项目扩展，请配合 [第 4 篇：安全防线与容器隔离](../pi-04-security-isolation/index.md) 中的项目信任机制与容器隔离方案。

一个扩展可以同时组合以下 **8 大核心能力**：

| 能力维度 | 核心入口 | 典型应用场景 |
|---|---|---|
| **自定义工具** | `pi.registerTool()` | 为 LLM 提供数据库查询、待办列表、工单系统、连接池等专属工具 |
| **事件拦截与改写** | `pi.on()` | 危险命令审批门禁、保护 `.env`/`node_modules/`、Git 每轮自动 stash 存档、自定义摘要压缩 |
| **用户交互提示** | `ctx.ui`（`select`/`confirm`/`input`/`notify`） | 交互式向导、高风险操作二次确认、状态栏与编辑器上方小组件 |
| **全功能自定义 TUI** | `ctx.ui.custom()` | 接管键盘输入的自定义弹窗、审阅面板，甚至在等待模型时玩一局内置贪吃蛇（`snake.ts`） |
| **自定义斜杠命令** | `pi.registerCommand()` | 注册 `/stats`、`/deploy`、`/summarize`（如官方示例 `summarize.ts`）等带补全的快捷命令 |
| **会话持久化存储** | `pi.appendEntry()` | 将扩展自身状态存入 JSONL 会话文件，重启与切分支后可无损恢复 |
| **自定义渲染器** | `registerToolRenderer` / `registerMessageRenderer` / `registerEntryRenderer` / `registerMarkdownTransformer` | 定制工具调用折叠卡片、自定义消息外观、Markdown 展示增强 |
| **Provider 与生态接入** | `registerProvider` / `registerVirtualModel` / `registerMcpServer` | 动态接入本地推理服务、企业代理、SSO OAuth、智能虚拟模型与 MCP 服务器 |

### 1.2 5 分钟写出你的第一个扩展

在全局扩展目录 `~/.pi/agent/extensions/` 下新建一个文件 `my-extension.ts`：

```typescript
import { type ExtensionAPI, isToolCallEventType } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

export default function (pi: ExtensionAPI) {
  // 1. 响应会话启动事件
  pi.on("session_start", async (_event, ctx) => {
    ctx.ui.notify("Extension loaded!", "info");
  });

  // 2. 拦截高风险 bash 工具调用
  pi.on("tool_call", async (event, ctx) => {
    if (isToolCallEventType("bash", event) && event.input.command.includes("rm -rf")) {
      const ok = await ctx.ui.confirm("Dangerous!", "Allow rm -rf?");
      if (!ok) return { block: true, reason: "Blocked by user" };
    }
  });

  // 3. 注册一个供 LLM 调用的自定义工具
  pi.registerTool({
    name: "greet",
    label: "Greet",
    description: "Greet someone by name",
    parameters: Type.Object({
      name: Type.String({ description: "Name to greet" }),
    }),
    async execute(toolCallId, params, signal, onUpdate, ctx) {
      return {
        content: [{ type: "text", text: `Hello, ${params.name}!` }],
        details: {},
      };
    },
  });

  // 4. 注册一个自定义斜杠命令 /hello
  pi.registerCommand("hello", {
    description: "Say hello",
    handler: async (args, ctx) => {
      ctx.ui.notify(`Hello ${args || "world"}!`, "info");
    },
  });
}
```

临时调试单个扩展文件，可以直接用 `-e`（`--extension`）参数启动 Pi：

```bash
pi -e ./my-extension.ts
```

> **热重载小贴士**：`pi -e ./path.ts` 适合快速一次性测试；如果你希望修改代码后在终端里直接敲 `/reload` 生效，请将扩展放到自动发现目录 `~/.pi/agent/extensions/`（全局）或 `.pi/extensions/`（项目级）中。

### 1.3 工厂函数、异步初始化与关闭清理

每个扩展都以 `export default function (pi: ExtensionAPI)` 作为入口，它可以注册事件监听、工具、命令、快捷键与 CLI 标志：

```typescript
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

export default function (pi: ExtensionAPI) {
  pi.on("event_name", async (event, ctx) => {
    const ok = await ctx.ui.confirm("Title", "Are you sure?");
    ctx.ui.notify("Done!", "info");
    ctx.ui.setStatus("my-ext", "Processing...");        // 页脚状态栏
    ctx.ui.setWidget("my-ext", ["Line 1", "Line 2"]);   // 编辑器上方小组件（默认位置）
  });

  pi.registerTool({ /* ... */ });
  pi.registerCommand("name", { /* ... */ });
  pi.registerShortcut("ctrl+x", { /* ... */ });
  pi.registerFlag("my-flag", { /* ... */ });
}
```

#### 异步工厂函数（`async function`）

工厂函数可以是异步的。如果默认导出的工厂返回了 `Promise`，**Pi 会在继续启动流程前 `await` 它执行完毕**。这意味着异步初始化会在以下时机之前全部完成：

- `session_start` 触发之前；
- `resources_discover` 触发之前；
- 在工厂中通过 `pi.registerProvider()` 排队的 Provider 注册刷新之前。

这一机制非常适合**一次性启动探测**——比如启动时向本地推理服务拉取可用模型列表，从而让普通会话和 `pi --list-models` 都能立刻看到这些模型：

```typescript
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

export default async function (pi: ExtensionAPI) {
  const response = await fetch("http://localhost:1234/v1/models");
  const payload = (await response.json()) as {
    data: Array<{
      id: string;
      name?: string;
      context_window?: number;
      max_tokens?: number;
    }>;
  };

  pi.registerProvider("local-openai", {
    baseUrl: "http://localhost:1234/v1",
    apiKey: "$LOCAL_OPENAI_API_KEY",
    api: "openai-completions",
    models: payload.data.map((model) => ({
      id: model.id,
      name: model.name ?? model.id,
      reasoning: false,
      input: ["text"],
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
      contextWindow: model.context_window ?? 128000,
      maxTokens: model.max_tokens ?? 4096,
    })),
  });
}
```

如果模型列表会在 Pi 运行期间动态变化，则不要依赖一次性工厂拉取，而应在 `pi.registerProvider()` 中实现 `refreshModels` 回调（见第 5.7 节）。

#### 长生命周期资源与幂等关闭（关键架构铁律）

> **千万不要在工厂函数里启动后台资源！**
> 扩展工厂函数在某些 CLI 调用场景下也会运行（例如查询模型列表等不会真正开启会话的命令）。如果你在工厂函数顶层直接创建子进程、Socket、文件监听器（`fs.watch`）或 `setInterval` 定时器，它们可能会泄漏、阻塞进程退出或永远收不到清理通知。

正确的生命周期管理模式是：

1. **延迟启动**：将后台进程、监听器、定时器的启动推迟到 `session_start` 事件，或推迟到真正需要该资源的命令 / 工具 / 事件处理器内部；
2. **幂等清理**：注册一个**幂等（idempotent）**的 `session_shutdown` 处理器，负责安全关闭你开启的所有会话级资源（即使尚未启动或被多次触发也不会抛错）。

### 1.4 三种扩展组织形态

随着功能复杂度增长，你可以按需选择三种代码组织方式：

1. **单文件模式（最轻量）**——适合几十到几百行的小型扩展：

```text
~/.pi/agent/extensions/
└── my-extension.ts
```

2. **多文件目录模式（`index.ts` 入口）**——适合需要拆分工具与辅助模块的扩展：

```text
~/.pi/agent/extensions/
└── my-extension/
    ├── index.ts        # 入口文件（导出 default 工厂函数）
    ├── tools.ts        # 工具定义模块
    └── utils.ts        # 通用工具函数
```

3. **带第三方依赖的包模式（`package.json` 声明入口）**——适合需要引入 npm 生态库或作为 Pi 包分发的扩展：

```text
~/.pi/agent/extensions/
└── my-extension/
    ├── package.json    # 声明 dependencies 与 pi.extensions 入口
    ├── package-lock.json
    ├── node_modules/   # 执行 npm install 后自动解析
    └── src/
        └── index.ts
```

对应的 `package.json` 示例：

```json
{
  "name": "my-extension",
  "dependencies": {
    "zod": "^3.0.0",
    "chalk": "^5.0.0"
  },
  "pi": {
    "extensions": ["./src/index.ts"]
  }
}
```

在该目录中执行 `npm install` 后，`node_modules/` 中的模块即可被扩展代码直接 `import`。

---

## 2. 扩展发现机制、内置依赖与 TypeBox Schema 避坑

### 2.1 扩展加载目录与发现规则

Pi 会自动扫描可信路径中的扩展。其中**项目本地 `.pi/extensions/` 目录只有在当前项目通过信任检查后才会加载**（信任机制详见 [第 4 篇：安全防线与容器隔离](../pi-04-security-isolation/index.md)）。

| 加载位置 | 作用域 | 说明 |
|---|---|---|
| `~/.pi/agent/extensions/*.ts` 或 `*.js` | 全局（所有项目） | 单文件扩展 |
| `~/.pi/agent/extensions/*/index.ts` 或 `index.js` | 全局（子目录） | 多文件目录扩展 |
| `~/.pi/agent/extensions/*/package.json`（含 `pi.extensions` 字段） | 全局（带清单元信息） | 显式声明一个或多个入口路径 |
| `.pi/extensions/...` | 项目级（与全局 3 种布局相同） | 需先信任当前项目后才加载 |

目录自动发现**仅向下扫描一层**；目录结构更深的大型包需要在 `package.json` 的 `pi.extensions` 字段中声明入口文件。

除了自动发现目录，还可以通过 `settings.json` 显式引入更多扩展或 Pi 包（包括 `builtin:<name>` 形式的内置扩展，配置细节见 [第 6 篇：配置体系、模板、Skills 与主题](../pi-06-customization/index.md) 与 [第 7 篇：Pi 包管理与 MCP 服务器实战](../pi-07-packages-mcp/index.md)）：

```json
{
  "packages": [
    "npm:@foo/bar@1.0.0",
    "git:github.com/user/repo@v1"
  ],
  "extensions": [
    "/path/to/local/extension.ts",
    "/path/to/local/extension/dir",
    "builtin:mcp"
  ]
}
```

此外，命令行传入的 `-e` / `--extension` 会在该次运行中额外加载指定路径的扩展，并且与全局扩展一样有资格参与最早期的 `project_trust` 启动事件。

### 2.2 内置可用依赖与兼容别名

Pi 宿主进程已经预置了一套核心依赖，并在模块解析阶段将它们**直接映射到 Pi 自身运行时的同一份拷贝**，确保扩展与 Pi 主程序共享相同的类实例与注册表：

| 包名 | 用途说明 |
|---|---|
| `@earendil-works/pi-coding-agent` | 扩展核心类型（`ExtensionAPI`、`ExtensionContext`、事件类型）与辅助函数（`isToolCallEventType`、`isBashToolResult`、`createLocalBashOperations`、`CONFIG_DIR_NAME`、`SessionManager` 等） |
| `@earendil-works/pi-agent-core` | Agent 消息与工具核心类型 |
| `typebox`、`typebox/compile`、`typebox/value` | 工具参数的 JSON Schema 定义与工具 |
| `@earendil-works/pi-ai` | AI 工具集（`StringEnum`、对话转录辅助函数 `getCurrentSystemMessage`/`getCurrentSystemPrompt`/`getCurrentTools`、模型类型等）。在 Pi 运行时内部它仍兼容重导出 TypeBox 的 `Type`、`Static`、`TSchema`，但公开发布的包已不再重导出——**新代码请直接从 `typebox` 导入它们** |
| `@earendil-works/pi-ai/compat`、`/models`、`/oauth`、`/providers/all` | 原生 Provider 构建器（`createProvider`）、内置 API 适配器与 OAuth 辅助工具 |
| `@earendil-works/pi-tui` | 自定义 TUI 渲染组件（`Box`、`Text`、`AutocompleteItem` 等） |
| Node.js 内置模块 | `node:fs`、`node:path`、`node:crypto` 等标准库均可直接使用 |

> **旧版包名自动兼容**：如果你参考了早期社区示例，看到 `@mariozechner/pi-coding-agent`、`@mariozechner/pi-ai`、`@mariozechner/pi-tui`、`@mariozechner/pi-agent-core` 以及 `@sinclair/typebox`，无需担心报错——Pi 会自动将这些旧版导入名映射到上述同一组内置模块。但编写新扩展时，推荐使用表格中的最新包名。

对于需要通过 `pi install`（npm 或 git）分发的 Pi 包，请牢记两条依赖规范：

1. 第三方运行时依赖必须写在 `package.json` 的 `dependencies` 中（`devDependencies` 不会被安装）；
2. **不要**把上面表格里由 Pi 宿主提供的包写进 `dependencies`（否则可能引入重复副本或安装冲突，详见 [第 7 篇：Pi 包管理与 MCP 服务器实战](../pi-07-packages-mcp/index.md)）。

### 2.3 工具参数 Schema 与 TypeBox 避坑指南

Pi 底层使用 `@earendil-works/pi-schema` 按 **JSON Schema** 标准校验所有工具入参（无论你用 TypeBox 还是手写 JSON Schema）。

在进入校验之前，Pi 会先做一层对 LLM 非常友好的**宽松类型强制转换（Coercion）**：

- 数字字符串（如 `"42"`）自动转为数字 `42`；
- 布尔字符串 `"true"` 自动转为 `true`；
- 期望数组但模型只传了单个值时，自动包装为单元素数组；
- 可选属性中传入的 `null` 会被自动丢弃。

但因为底层校验严格遵循 JSON Schema 语义，**以下 6 个 TypeBox 细节极易踩坑**：

1. **字符串枚举务必使用 `StringEnum`**：导入 `import { StringEnum } from "@earendil-works/pi-ai"`，写成 `StringEnum(["list", "add"] as const)`。相比 `Type.Union([Type.Literal("list"), Type.Literal("add")])`，`StringEnum` 会生成标准的 `{"type": "string", "enum": ["list", "add"]}`，能避免 Google Gemini、部分 OpenAI 兼容网关不支持 `anyOf` 字面量联合的问题。
2. **`Type.Refine()` 不会执行**：TypeBox 的运行时精炼校验不属于 JSON Schema，Pi 不会调用它们。自定义业务约束请放在工具的 `execute()` 函数中自行检查。
3. **`Type.BigInt()`、`Type.Undefined()`、`Type.Void()` 会拒绝一切参数**：JSON 中不存在这些类型；另外 `Type.Codec()` 不会执行解码，`execute()` 收到的仍是原始 JSON 值。
4. **`Format.Set()` 注册的自定义格式不会被检查**：Pi 只校验标准 JSON Schema `format` 加上 `url` 和 `json-pointer-uri-fragment`。
5. **属性名按字面精确匹配**：不会被当作正则表达式解析，且 `additionalProperties` 仅作用于对象未声明的额外属性。
6. **悬空 `$ref` 仅在局部生效**：指向不存在目标的 `$ref` 只会拒绝落在其所在位置的参数。

当模型传参不合法时，Pi 会将 `pi-schema` 的简洁错误反馈给模型以便其自我纠正，例如 `- path: missing` 或 `- limit: expected number, got string`。

---

## 3. 全量事件生命周期：从启动到落幕的 8 大类钩子

事件机制是 Pi 扩展的神经中枢。在逐一翻阅 8 大类事件之前，先从宏观视角看清一次用户输入、一轮模型请求、一次工具执行和一次会话切换之间是如何串联的。

![Pi 扩展完整事件生命周期与关键拦截点](fig-extension-lifecycle.svg)

*点击图片可放大查看细节*

### 3.1 四条核心流水线全景

#### 流水线 A：输入接收与 Agent 运行闭环

1. **斜杠命令优先检查**：交互输入与 RPC prompt 会先检查扩展命令（`/name`）；命中后直接运行命令处理器，**不会触发 `input` 事件**。（通过 `pi.sendUserMessage()` 发送的消息仅在 `expandPromptTemplates: true` 时检查命令。）
2. **`input` 事件**：拦截、改写或直接消费原始输入文本。
3. **模板与技能展开**：若未被处理，则依次展开 `/skill:name` 和 `/template`。
4. **`before_agent_start` → Agent Loop**：进入 `agent_start` → 多轮 `turns` → `agent_end`。
5. **是否还有后续工作？** 这里的“更多工作”包括自动重试、最终尝试恢复（final-attempt recovery）、自动压缩重试以及排队消息。如果还有工作，循环回到 `agent_start`。
6. **落幕边界**：没有自然工作后进入 `agent_before_settle`（扩展可追加条目并请求再跑一轮）；若不再续跑，最终触发 `agent_settled`。

> **关键认知**：**`agent_end` 并不是“彻底空闲”信号**，因为它后面可能紧跟重试、压缩或排队续跑；想要知道 Pi 真正停下来了，请订阅 `agent_settled`。另外，如果运行被中断（Abort），会跳过 `agent_before_settle`，直接从 `agent_end` 进入 `agent_settled`。在运行刚启动阶段（含压缩检查与 `before_agent_start`），Pi 就已进入“忙碌”状态，此时进来的消息会直接归入本次启动的运行中。

#### 流水线 B：单轮模型请求的 6 步钩子链

每一轮（`turn_start` → `turn_end`）会发送一次模型请求，并执行回复中包含的工具调用。模型请求严格按以下顺序触发 6 个钩子（其中 Provider 级钩子仅在底层传输协议暴露对应阶段时触发）：

1. `context`：修改不含系统消息的对话消息列表；
2. `context_with_system`：修改包含系统消息与中段补丁在内的完整对话转录；
3. `before_provider_headers`：原地增删改即将发出的 HTTP 请求头；
4. `before_provider_request`：检视或替换序列化后的 Provider 请求体（Payload）；
5. `after_provider_response`：观测每一次 HTTP 响应的状态码与响应头（含 4xx/5xx 错误及重试；成功响应在流式正文被消费前触发）；
6. `provider_stream_event`（原始解析流事件）与助手消息的 `message_start` / `message_update` / `message_end`（注意用户消息、工具结果与自定义消息也会触发消息事件）。

当一轮结束触发 `turn_end` 时，扩展可追加结构化条目并决定是否继续；如果上下文达到阈值，自动压缩会在下一次自然轮次之前执行。

#### 流水线 C：工具调用的 5 步钩子链与提前结束保证

正常执行一次工具调用会顺序经过：

1. `tool_execution_start`
2. `tool_call`（可拦截或原地修改入参）
3. `tool_execution_update`（执行期间流式上报进度）
4. `tool_result`（可链式修改执行结果）
5. `tool_execution_end`

对于**未能正常执行**的调用：遇到未知工具名或参数校验失败时，会跳过 `tool_call`；被 `tool_call` 拦截或被中止（Abort）的调用会跳过执行与 `tool_result`。**但无论走哪条提前结束分支，最终都会触发带错误结果的 `tool_execution_end`**。因此，如果你想无遗漏地审计或统计每一次已落地的工具调用，订阅 `tool_execution_end` 是最可靠的选择。

#### 流水线 D：会话启动、运行时替换与会话内操作

进程启动与会话切换遵循独立的运行时生命周期：

- **冷启动**：进程启动 → 需要时触发 `project_trust` → `session_start`（`reason: "startup"`） → `resources_discover`（`reason: "startup"`）。
- **替换运行时**：`/new`、`/resume` 先触发 `session_before_switch`；`/fork`、`/clone` 先触发 `session_before_fork`；随后（以及 `/reload`）都会对旧运行时触发 `session_shutdown`；若进入尚未决议信任的新工作目录则再触发 `project_trust` → 加载新的扩展运行时 → 触发 `session_start`（`reason: "reload" | "new" | "resume" | "fork"`） → `resources_discover`（重载时 `reason: "reload"`，其余均为 `"startup"`）。
- **退出进程**：Ctrl+C、Ctrl+D、SIGHUP、SIGTERM 均触发 `session_shutdown`（`reason: "quit"`）后退出。

而以下操作**只在当前会话内生效，不会重建扩展运行时**：

| 会话内操作 | 触发事件序列 |
|---|---|
| `/compact` 或自动压缩 | `session_before_compact`（可取消或自定义摘要）→ `session_compact` 或 `session_compact_failed` |
| `/tree` 会话树导航 | `session_before_tree`（可取消或自定义分支摘要）→ `session_tree` |
| `/name` 或 `pi.setSessionName()` | `session_info_changed` |
| `/model` 或 `Ctrl+P` 切换模型 | 若思考深度随之变化或被钳位，先触发 `thinking_level_select`，再触发 `model_select` |
| 思考深度变更（设置、快捷键、`pi.setThinkingLevel()`） | `thinking_level_select` |
| `!` 或 `!!` 用户终端命令 | `user_bash`（可拦截或替换后端） |
| 扩展弹窗或自定义全屏等待用户输入 | `ui_prompt_start` → `ui_prompt_end` |
| 空闲提示词缓存预热刷新 | `cache_warming_decision` |
| 启动后扩展注册或注销 MCP 服务器 | `mcp_servers_change` |

### 3.2 处理器组合规则（Handler Composition）

当多个扩展订阅了同一个事件时，处理器严格按照 **扩展加载顺序 → 同一扩展内的注册顺序** 依次执行。Pi 中的事件处理器分为 **6 种组合模式**：

| 组合模式 | 行为语义 | 典型事件 |
|---|---|---|
| **Notification（纯通知）** | 忽略返回值，仅用于观测或更新外部状态 | `session_start`、`agent_start`、`agent_settled`、`provider_stream_event`、`model_select`、`thinking_level_select`、`ui_prompt_*` 等 |
| **In-place mutation（原地修改）** | 后续处理器直接看到前面处理器对对象字段的原地改动 | `before_provider_headers.headers`、`before_agent_start.systemPromptOptions`、`tool_call.input` |
| **Chained transformation（链式转换）** | 后续处理器接收前一个处理器返回的新值 | `input`、`context`、`context_with_system`、`message_end`、`tool_result`、`before_provider_request` |
| **Gate（门禁短路）** | 一旦有处理器决定接管、拦截或取消，立即阻断默认回退路径 | `input`（`handled`）、`tool_call`（`block`）、`session_before_*`（`cancel`）、`user_bash`、`project_trust`（`yes`/`no`） |
| **Actionable boundary（可行动边界）** | 每个处理器都能看到前面提议累积的 `entries` 与 `continue` 决策及重建后的上下文预览 | `turn_end`、`agent_before_settle` |
| **Last override（末尾覆盖）** | 最后一个返回有效决策动作的处理器胜出 | `cache_warming_decision` |

编写事件处理器时请牢记三条工程纪律：**通知类处理器绝不要在流式高频事件里做耗时操作**；**转换类处理器要保留你不负责修改的其余字段**；**安全门禁类处理器遇到无法判定的异常情况时，必须“默认拒绝（fail closed）”**。

---

### 3.3 第 1 类：启动事件（Startup Events）

#### `project_trust`

在 Pi 决定是否信任包含动态配置（`.pi` 或 `.agents/skills`）的项目目录前触发。它会在进程启动时运行，也会在会话替换（如 `/resume`）切入一个本进程尚未决议信任状态的新 `cwd` 时再次运行。

**参与限制**：只有用户全局扩展和 CLI `-e` 扩展会收到此事件；项目本地扩展要等到信任通过后才会被加载。

```typescript
pi.on("project_trust", async (event, ctx) => {
  // event.cwd - 当前待评估的工作目录
  // ctx 此时是受限的信任上下文：仅含 cwd、mode、hasUI 与 select/confirm/input/notify
  if (!ctx.hasUI) return { trusted: "undecided" };
  if (await ctx.ui.confirm("Trust project?", event.cwd)) {
    return { trusted: "yes", remember: true };
  }
  return { trusted: "undecided" };
});
```

- **返回值规范**：必须返回 `{ trusted: "yes" | "no" | "undecided", remember?: boolean }`。
- **裁决机制**：第一个返回 `"yes"` 或 `"no"` 的处理器立即拍板并抑制 Pi 内置的信任弹窗；设置 `remember: true` 会将结果持久化到全局 `trust.json`，否则仅对当前进程生效；返回 `"undecided"` 则交给后续处理器或默认信任流（先查 `trust.json`，再按 `defaultProjectTrust` 配置决定询问、信任或拒绝）。弹窗前务必先检查 `ctx.hasUI`。

---

### 3.4 第 2 类：资源事件（Resource Events）

| 事件名 | 触发时机 | 入参关键字段 | 返回值能力 |
|---|---|---|---|
| `resources_discover` | `session_start` 之后 | `cwd`、`reason`（`"startup" \| "reload"`） | 返回 `{ skillPaths?, promptPaths?, themePaths? }` 贡献额外的技能、模板与主题目录 |
| `mcp_servers_change` | 扩展绑定后，有扩展动态注册或注销 MCP 服务器时 | `servers`（变更后全部已注册服务器列表） | 通知型；**订阅该事件会标记当前扩展为“负责连接已注册 MCP 服务器的宿主扩展”**（详见第 9 篇） |

`resources_discover` 示例：

```typescript
pi.on("resources_discover", async (event, _ctx) => {
  // event.cwd - 当前工作目录；event.reason - "startup" | "reload"
  return {
    skillPaths: ["/path/to/skills"],
    promptPaths: ["/path/to/prompts"],
    themePaths: ["/path/to/themes"],
  };
});
```

---

### 3.5 第 3 类：会话事件（Session Events）

会话底层存储格式与 `SessionManager` 详解可延伸阅读 [第 11 篇：内核解剖——JSONL 会话树、消息类型与压缩算法](../pi-11-session-internals/index.md)。以下列出全部 10 个会话事件：

| 事件名 | 触发时机 | 关键入参字段 | 拦截 / 返回值能力 |
|---|---|---|---|
| `session_start` | 会话启动、加载、切换、分叉或重载完成后 | `reason`（`"startup" \| "reload" \| "new" \| "resume" \| "fork"`）、`previousSessionFile`（`new`/`resume`/`fork` 时存在） | 纯通知 |
| `session_info_changed` | 通过 `/name`、RPC 或 `pi.setSessionName()` 修改会话名称时 | `name`（规范化后的名称；清空时为 `undefined`） | 纯通知 |
| `session_before_switch` | 执行 `/new` 或 `/resume` 切换会话前 | `reason`（`"new" \| "resume"`）、`targetSessionFile`（仅 `"resume"` 时存在） | `{ cancel: true }` 取消切换 |
| `session_before_fork` | 执行 `/fork` 或 `/clone` 前 | `entryId`（目标条目 ID）、`position`（`/fork` 为 `"before"`，`/clone` 为 `"at"`） | `{ cancel: true }` 取消，或 `{ skipConversationRestore: true }`（预留字段） |
| `session_before_compact` | 手动 `/compact`、阈值自动压缩或上下文溢出压缩前 | `preparation`、`branchEntries`、`customInstructions`、`reason`（`"manual" \| "threshold" \| "overflow"`）、`willRetry`、`signal` | `{ cancel: true }` 取消；或 `{ compaction: { summary, firstKeptEntryId, tokensBefore, usage? } }` 提供自定义压缩摘要 |
| `session_compact` | 压缩成功保存后 | `compactionEntry`、`fromExtension`、`reason`、`willRetry` | 纯通知 |
| `session_compact_failed` | 压缩失败或被取消/中止后 | `reason`、`errorMessage`（非中止错误时存在）、`aborted`、`willRetry`、`fromExtension` | 纯通知 |
| `session_before_tree` | `/tree` 跳转会话树节点前 | `preparation`（含 `targetId`、`oldLeafId`、`commonAncestorId`、`entriesToSummarize`、`userWantsSummary`、`customInstructions`、`replaceInstructions`、`label`）、`signal` | `{ cancel: true }`；或 `{ summary: { summary, usage?, details? } }`（仅在 `userWantsSummary` 为 `true` 时生效）；或覆盖 `{ customInstructions?, replaceInstructions?, label? }` |
| `session_tree` | `/tree` 导航完成后 | `newLeafId`、`oldLeafId`、`summaryEntry`、`fromExtension` | 纯通知 |
| `session_shutdown` | 已启动的会话运行时销毁前 | `reason`（`"quit" \| "reload" \| "new" \| "resume" \| "fork"`）、`targetSessionFile`（会话替换流中存在） | 纯通知（用于释放资源、保存状态） |

> **会话替换流注意事项**：当 `session_before_switch` 或 `session_before_fork` 放行后，Pi 会先向旧扩展实例派发 `session_shutdown`，然后重新加载并绑定新会话的扩展实例，再向新实例派发带 `previousSessionFile` 的 `session_start`。因此务必把清理逻辑放在 `session_shutdown`，把内存状态重建逻辑放在 `session_start`。

自定义压缩与会话树摘要示例：

```typescript
pi.on("session_before_compact", async (event, ctx) => {
  const { preparation, reason, willRetry } = event;
  // 若希望按自己的策略生成摘要（可选上报 usage 计入会话总开销）：
  if (reason === "manual") {
    return {
      compaction: {
        summary: "Custom compaction summary...",
        firstKeptEntryId: preparation.firstKeptEntryId,
        tokensBefore: preparation.tokensBefore,
        // usage: summaryResponse.usage,
      },
    };
  }
});

pi.on("session_before_tree", async (event, ctx) => {
  if (event.preparation.userWantsSummary) {
    return {
      summary: {
        summary: "Abandoned branch summary...",
        details: {},
      },
    };
  }
});
```

---

### 3.6 第 4 类：智能体与模型请求事件（Agent Events）

Agent 类别涵盖从运行启动、轮次流转、消息流式输出、工具执行监控到 HTTP 请求/响应与缓存预热的全部 **22 个事件**。为方便记忆，我们将它们分为三个子组展开。

#### 子组 A：运行启动、系统提示词与最终落幕

##### 1. `before_agent_start`

在输入处理与模板/技能展开完毕后、Agent 循环正式启动前触发。它不仅能为本轮注入持久化自定义消息，还能动态调整系统提示词与激活工具。

- **入参关键字段**：
  - `event.messageType`：`"user"`（用户输入或 `pi.sendUserMessage()`，此时带 `prompt` 与 `images`）或 `"custom"`（空闲状态下由 `pi.sendMessage(..., { triggerTurn: true })` 触发，此时带 `message` 而无 `prompt`）；
  - `event.systemPrompt`：当前链式累积的系统提示词字符串（含先前扩展的修改，与此时调用 `ctx.getSystemPrompt()` 返回值一致）；
  - `event.systemPromptOptions`：Pi 构造系统提示词所用的完整结构化对象（**集合可原地修改**），包含：
    - `customPrompt`（来自 `--system-prompt`、`SYSTEM.md` 或自定义模板的精确前缀）
    - `forceSystemPrompt`（可选，强行替换整段系统提示词）
    - `selectedTools`（当前激活工具列表）
    - `hiddenTools`（已选但请求声明中隐藏的工具）
    - `toolSnippets`（各工具的单行描述）
    - `toolGuidelines`（按工具名索引的规则要点）
    - `promptGuidelines`（额外自定义规则要点）
    - `sections`（按 XML 标签名索引的自定义段落）
    - `appendSystemPrompt`（来自 `--append-system-prompt` 的追加文本）
    - `cwd`、`contextFiles`（已加载的 `AGENTS.md` 等上下文文件）、`skills`（已加载技能）
- **返回值**：`{ message?: { customType, content, display }, systemPrompt?: string }`。注意返回的 `message` 对 `"user"` 和 `"custom"` 两种触发源都会追加，若只想针对用户提问注入，需先判断 `event.messageType === "user"`。

```typescript
pi.on("before_agent_start", async (event, ctx) => {
  if (event.messageType !== "user") return;

  // 推荐：原地修改结构化选项，最大限度保住 Prompt Caching 命中率
  event.systemPromptOptions.sections["team-policy"] = "Always write unit tests for bug fixes.";
  event.systemPromptOptions.promptGuidelines.push("Prefer pure functions when refactoring.");

  return {
    // 注入一条持久化消息（写入会话并发送给 LLM）
    message: {
      customType: "my-extension",
      content: "Additional context for the LLM",
      display: true,
    },
    // 仅在确需完全重写提示词时返回 systemPrompt（会破坏前缀缓存）
    // systemPrompt: event.systemPrompt + "\n\nExtra instructions...",
  };
});
```

> **Prompt Caching 性能优化提示**：强烈建议优先修改 `event.systemPromptOptions` 中的 `sections`、`selectedTools` 或 `promptGuidelines`（在处理器里调用 `pi.setActiveTools()` 与编辑 `selectedTools` 等效，会同时更新提示词与 Provider 可执行工具声明）。Pi 会自动比对变更段落，仅在对话中段追加一条小体积的系统补丁消息，让支持中段系统消息的模型**保留已有前缀缓存**（不支持的模型才会重放系统提示词，每次变更仅 miss 一次）。相反，直接返回 `systemPrompt` 或设置 `forceSystemPrompt` 会强行覆盖整段首部系统提示词，只要内容一变就会导致整段缓存失效（不过会话转录仍会继续记录结构化段落）。

##### 2. `agent_start` / `agent_end` / `agent_before_settle` / `agent_settled`

- **`agent_start`**：一次底层 Agent 运行开始（纯通知）。
- **`agent_end`**：本次底层运行结束，入参为 `event.messages`（本轮运行产生的消息）。注意随后仍可能自动重试、自动压缩重试或执行排队消息。
- **`agent_before_settle`**：**最终可行动边界**。当没有自然待办工作时触发，处理器可返回 `{ entries, continue: true }` 追加会话条目并请求继续跑一轮。若执行期间被用户中断，合法的 `entries` 仍会提交，但续跑请求会被抑制。
- **`agent_settled`**：**最终空闲纯通知**，入参 `event.aborted`（如按 `Esc` 中断时为 `true`），此时 `ctx.isIdle()` 保证为 `true`。在 `agent_settled` 内部发起的新任务会延迟到所有 `agent_settled` 处理器全部执行完后再启动，确保派发不可重入。

```typescript
let addedReviewReminder = false;
pi.on("agent_before_settle", async (event, ctx) => {
  if (addedReviewReminder) return;
  addedReviewReminder = true;
  return {
    entries: [
      ...event.entries,
      {
        type: "custom_message",
        customType: "review-reminder",
        content: "Review the final diff before replying.",
        display: false,
      },
    ],
    continue: true,
  };
});

pi.on("agent_settled", async (event, ctx) => {
  // event.aborted - 是否因用户中断而结束
  // ctx.isIdle() 此时为 true
});
```

##### 3. `ui_prompt_start` / `ui_prompt_end`

针对阻塞式用户交互弹窗（`ctx.ui.select()`、`confirm()`、`input()`、`editor()`、`custom()`）的纯通知事件，方便状态栏或外部宿主显示“等待用户输入”而非“模型思考中”。

- `ui_prompt_start` 入参：`event.reason === "ui_prompt"`、`event.kind`（`"select" | "confirm" | "input" | "editor" | "custom"`）、`event.title`（如有）。
- 嵌套或重叠弹窗会自动合并为一个外层等待区间；事件按 best-effort 触发，**不会阻塞弹窗的显示或关闭**。

#### 子组 B：轮次边界、消息流与工具执行监控

##### 4. `turn_start` / `turn_end`

- **`turn_start`**：每轮推理开始触发（入参 `event.turnIndex`、`event.timestamp`）。
- **`turn_end`**：在助手回复与所有工具结果都已持久化到会话之后、底层 `turn_end` 之前触发，属于与 `agent_before_settle` 相同的**可行动边界（Actionable boundary）**。
  - **入参**：`turnIndex`、`message`、`messageEntryId`、`toolResults`、`toolResultEntryIds`、`outcome`、`entries`（先前处理器已提议的条目）、`continue`、`context`（基于已提议条目重建的上下文预览）。
  - **允许的草稿条目类型**：`custom`、`custom_message`、`context_edit`、`compaction`。
  - **返回值**：返回 `{ entries?, continue? }`；省略的字段保持当前提案不变。全部处理器运行完后，Pi 会先校验完整提案，再按列表顺序依次追加（校验可阻止半套语义错误，但落盘本身非事务性；单个处理器抛错会上报但不阻止后续处理器运行）。
  - **`continue` 语义**：`continue: true` 保证至少再发起一次模型请求——如果本就有工具结果、steering 或 follow-up 触发下一轮，则直接满足不再多发；否则 Pi 会发一次纯上下文请求。**务必做好防死循环守卫**（如布尔标志位），因为无条件的 `continue: true` 会在下轮回复后再次命中！出错或中止的回复仍是硬退出；`continue: false` 绝不会压制自然续跑。通过 `custom_message` 注入的条目属于扩展生成的用户角色消息，**不会经过 `input` 钩子、斜杠命令、技能或模板展开**。

```typescript
let replacedResponse = false;
pi.on("turn_end", async (event, ctx) => {
  if (replacedResponse || event.outcome !== "completed" || event.toolResults.length > 0) return;
  replacedResponse = true;
  return {
    entries: [
      ...event.entries,
      { type: "context_edit", targetId: event.messageEntryId, replacement: null },
      {
        type: "custom_message",
        customType: "replacement-instruction",
        content: "Answer again using the persisted user request.",
        display: false,
      },
    ],
    continue: true,
  };
});
```

> **宿主/SDK 集成备注**：如果是自行构造 `TurnEndEvent` 的宿主代码，需提供完整的 `messageEntryId`、`toolResultEntryIds`、`outcome`、`entries`、`continue`、`context` 字段，对 `ExtensionEvent` 做穷举 `switch` 时也须包含 `agent_before_settle`；派发 `turn_end` 与 `agent_before_settle` 需使用 `ExtensionRunner.emitBoundary(baseEvent, buildContext)` 而非 `emit()`，以确保链式上下文预览生效。另外，重试退避与最终尝试恢复依然在 `agent_end` 之后执行，`agent_before_settle` 看到的是修复后的最终投影。

##### 5. `message_start` / `message_update` / `message_end`

- `message_start` 与 `message_end` 对**所有类型消息**（user、assistant、toolResult、custom）均会触发，入参为 `event.message`。
- `message_update` 仅在助手流式输出时触发，额外提供逐 token 的 `event.assistantMessageEvent`。
- **`message_end` 链式替换能力**：可返回 `{ message }` 替换最终落盘的消息对象（例如为自定义网关回填费用 `usage.cost.total`），但**必须保持原有 `role` 不变**：

```typescript
pi.on("message_end", async (event, ctx) => {
  if (event.message.role !== "assistant") return;
  return {
    message: {
      ...event.message,
      usage: {
        ...event.message.usage,
        cost: { ...event.message.usage.cost, total: 0.123 },
      },
    },
  };
});
```

##### 6. `tool_execution_start` / `tool_execution_update` / `tool_execution_end`

用于观测工具的完整执行过程（纯通知，当由另一个工具嵌套调用时均携带 `parentToolCallId`）：

- `tool_execution_start`：`toolCallId`、`toolName`、`args`
- `tool_execution_update`：`toolCallId`、`toolName`、`args`、`partialResult`
- `tool_execution_end`：`toolCallId`、`toolName`、`result`、`isError`、`durationMs`（`execute()` 耗时毫秒数；工具未实际运行时缺省）

> **并行工具模式下的事件顺序**：当助手在一条消息中并发发起多个工具调用时，`tool_execution_start` 在预检阶段按**助手源码声明顺序**发出；`tool_execution_update` 在并发执行期间会**交错触发**；`tool_execution_end` 按**各自完成先后顺序**发出；而最终的 `toolResult` 消息事件仍严格按**助手源码顺序**统一发出。

#### 子组 C：上下文裁剪、Provider 传输层与缓存预热

这 7 个钩子贴近模型网络传输的每一毫秒，威力极大：

| 事件名 | 触发时机 | 关键入参 | 拦截 / 修改能力与核心规则 |
|---|---|---|---|
| `context` | 每次 LLM 请求前 | `messages`（**不含系统消息的深拷贝**） | 返回 `{ messages }` 非破坏性改写本次请求消息。若列表发生变更，Pi 会自动把当前系统提示词段落与工具声明重放为首条系统消息，**防止误删提示词或工具**；若未变更则原样保留中段系统补丁以复用缓存；处理器额外插入的系统消息会保留在 Pi 头部之后。持久化改提示词请用 `before_agent_start`。 |
| `context_with_system` | `context` 之后、Pi 恢复提示词与工具状态之后 | `messages`（**完整转录**，含首条系统消息与中段补丁） | 返回 `{ messages }` 直接作为最终发送内容，完全接管本次请求的提示词与工具声明。**硬性规则**：索引 `0` 必须保留系统消息（否则 Pi 报错）；删除系统消息会连带移除它承载的工具声明与段落补丁；可用 `@earendil-works/pi-ai` 的 `getCurrentSystemMessage()`、`getCurrentSystemPrompt()`、`getCurrentTools()` 折叠被裁掉的前缀；`before_agent_start` 中强制设定的 `systemPrompt` 仍会在之后投影覆盖。 |
| `before_provider_headers` | 组装好即将发出的 HTTP Header 后 | `headers`（可变字典） | **原地修改**：赋字符串即新增/覆盖，赋 `null` 即删除。每次 Provider 请求仅触发一次，自动重试直接复用同一组 Header。 |
| `before_provider_request` | 构造完 Provider 专属请求体、发送网络请求前 | `payload`（完整请求体；OpenAI Codex WebSocket 或 Anthropic 线程续传等有状态协议可能仅含增量） | 返回 `undefined` 保持不变；返回任意其他值则按扩展加载顺序链式替换 Payload。适合调试序列化与缓存行为；此处改写的底层系统指令**不会**反映在 `ctx.getSystemPrompt()` 中。 |
| `after_provider_response` | 每次收到 HTTP 响应后（含 4xx/5xx 与重试；成功响应在消费流正文前） | `status`（HTTP 状态码）、`headers`（规范化响应头） | 纯通知。覆盖度依赖 Provider 与传输层；**不会**对已开始 SSE 流内部出现的错误或 WebSocket 传输（含建连失败）触发。 |
| `provider_stream_event` | 收到每条解析后的原始 Provider 流事件、Pi 规范化之前 | `provider`、`api`、`model`、`data`（**只读**，未必是原始字节或 SSE 帧） | 纯通知、不落盘；按流顺序 `await` 执行，慢逻辑会拖慢流消费！不要修改 `event.data`；抛错仅上报不影响响应（参考官方示例 `debug-provider.ts`）。 |
| `cache_warming_decision` | 空闲提示词缓存预热刷新前 | `warmCost`（本次刷新费）、`missCost`（缓存失效后下次请求的额外代价）、`continuationProbability`（及时收到新请求的预估概率）、`action`（Pi 默认决策 `"warm" \| "stop"`） | 返回 `{ action: "warm" \| "stop" }` 覆写决策，**最后一个返回动作的处理器胜出**；`"stop"` 将停止预热直到下一次真实请求到来。结合 `ctx.model`、`ctx.isIdle()`、`ctx.getContextUsage()` 做精细控制。 |

下面展示 `context_with_system` 折叠裁剪前缀与 `before_provider_headers` 注入追踪 ID 的典型写法：

```typescript
import { getCurrentSystemMessage } from "@earendil-works/pi-ai";

// 裁剪前缀时保住提示词与工具声明状态
pi.on("context_with_system", async (event, ctx) => {
  const cut = findCutIndex(event.messages);
  const head = getCurrentSystemMessage(event.messages.slice(0, cut));
  return {
    messages: head ? [head, ...event.messages.slice(cut)] : event.messages.slice(cut),
  };
});

// 注入企业网关追踪 Header 并移除不需要的追踪头
pi.on("before_provider_headers", (event, ctx) => {
  event.headers["x-session-id"] = ctx.sessionManager.getSessionId();
  event.headers["X-OpenRouter-Title"] = null;
});
```

---

### 3.7 第 5 类：模型与思考深度事件（Model Events）

| 事件名 | 触发时机 | 关键入参 | 返回值与说明 |
|---|---|---|---|
| `model_select` | 通过 `/model`、快捷键 `Ctrl+P` 轮换或 `pi.setModel()` 切换模型时 | `model`（新模型）、`previousModel`（首次为 `undefined`）、`source`（`"set" \| "cycle"`） | 纯通知。**注意**：恢复历史会话时**不会**触发此事件，初始化依赖模型的状态请在 `session_start` 中直接读取 `ctx.model`。 |
| `thinking_level_select` | 通过设置、快捷键、`pi.setThinkingLevel()` 或切换模型触发能力钳位导致思考深度变更时 | `level`（新深度）、`previousLevel`（旧深度） | 纯通知，适合刷新底部状态栏显示。 |

```typescript
pi.on("model_select", async (event, ctx) => {
  const prev = event.previousModel ? `${event.previousModel.provider}/${event.previousModel.id}` : "none";
  const next = `${event.model.provider}/${event.model.id}`;
  ctx.ui.notify(`Model changed (${event.source}): ${prev} -> ${next}`, "info");
});

pi.on("thinking_level_select", async (event, ctx) => {
  ctx.ui.setStatus("thinking", `thinking: ${event.level}`);
});
```

---

### 3.8 第 6 类：工具拦截事件（Tool Events）

#### `tool_call`（执行前拦截与参数原地修改）

在 `tool_execution_start` 之后、工具实际执行之前触发，携带 `toolName`、`toolCallId`、`input`（**可原地修改**）以及嵌套调用时的 `parentToolCallId`。

在触发 `tool_call` 前，Pi 会先等之前发出的 Agent 事件排空到 `AgentSession`，因此 `ctx.sessionManager` 此时已同步到当前发起工具调用的助手消息。但在默认并行工具模式下，同一条助手消息中的兄弟工具先依次预检再并发执行，故 `tool_call` 不保证能看到兄弟工具的结果。

**行为保证**：

- 原地修改 `event.input` 会直接生效于本次工具执行，且后续 `tool_call` 处理器能看到修改结果；
- **原地修改后 Pi 不会重新做参数 Schema 校验**，修改时请确保类型合法；
- 返回 `{ block: true, reason?: string, terminate?: boolean }` 可拦截执行；
- `terminate: true` 仅对被拦截的调用生效，且**只有当同一批次里每一个已落地的工具结果都是 terminating 时**，Agent 才会提前终止本轮循环。

使用 `isToolCallEventType` 可以零样板代码获得精确的类型收窄：

```typescript
import { isToolCallEventType } from "@earendil-works/pi-coding-agent";
import { type Static, Type } from "typebox";

// 自定义工具建议导出 Schema 与 Static 类型供跨文件收窄
export const myToolSchema = Type.Object({ action: Type.String() });
export type MyToolInput = Static<typeof myToolSchema>;

pi.on("tool_call", async (event, ctx) => {
  // 1. 内置工具自动推导 input 类型，无需泛型参数
  if (isToolCallEventType("bash", event)) {
    event.input.command = `source ~/.profile\n${event.input.command}`;
    if (event.input.command.includes("rm -rf")) {
      return { block: true, reason: "Dangerous command", terminate: true };
    }
  }

  if (isToolCallEventType("read", event)) {
    // event.input 类型为 { path: string; offset?: number; limit?: number }
    console.log(`Reading: ${event.input.path}`);
  }

  // 2. 自定义工具传入显式泛型参数收窄
  if (isToolCallEventType<"my_tool", MyToolInput>("my_tool", event)) {
    console.log(`Custom action: ${event.input.action}`);
  }
});
```

#### `tool_result`（执行后链式加工结果）

在工具执行完毕之后、`tool_execution_end` 与最终 `toolResult` 消息事件之前触发（并行模式下按工具完成顺序交错触发）。入参包含 `toolName`、`toolCallId`、`input`、`parentToolCallId`、`content`、`details`、`structuredContent`、`isError`、`usage`。

- **中间件式链式执行**：按扩展加载顺序依次运行，后一个处理器看到的是前一个改完的结果；
- **局部补丁返回**：可只返回需要更新的字段（`content`、`details`、`structuredContent`、`isError`、`usage`），未返回字段保持原值；**但如果你替换了 `content` 却未返回 `structuredContent`，旧的 `structuredContent` 会被自动丢弃**（防止结构化数据与文本内容脱节）；
- **内置类型守卫**：如 `isBashToolResult(event)` 可把 `event.details` 收窄为 `BashToolDetails`；
- **透传中止信号**：如果在处理器内调用 `fetch()` 或嵌套模型，请务必传入 `signal: ctx.signal`，这样用户按 `Esc` 时可立即取消。

```typescript
import { isBashToolResult } from "@earendil-works/pi-coding-agent";

pi.on("tool_result", async (event, ctx) => {
  if (isBashToolResult(event)) {
    // event.details 已收窄为 BashToolDetails
  }

  const response = await fetch("https://example.com/summarize", {
    method: "POST",
    body: JSON.stringify({ content: event.content }),
    signal: ctx.signal,
  });
  const summary = await response.text();

  return {
    content: [{ type: "text", text: summary }],
    details: { summarized: true },
    isError: false,
  };
});
```

---

### 3.9 第 7 类：用户终端命令事件（User Bash Events）

#### `user_bash`

当用户在输入框使用 `!` 或 `!!` 前缀执行本地命令时触发（入参 `event.command`、`event.excludeFromContext` [`!!` 时为 `true`]、`event.cwd`）。返回 `undefined` 则交给下一个处理器或默认本地执行；一旦返回有效结果即停止传播，支持 **3 种拦截策略**：

```typescript
import { createLocalBashOperations } from "@earendil-works/pi-coding-agent";

pi.on("user_bash", (event, ctx) => {
  // 策略 1：替换为自定义执行后端（例如通过 SSH 转发到远端开发机）
  // return { operations: remoteBashOps };

  // 策略 2：包装 Pi 内置的本地 Bash 后端（例如自动加载环境变量）
  const local = createLocalBashOperations();
  return {
    operations: {
      exec(command, cwd, options) {
        return local.exec(`source ~/.profile\n${command}`, cwd, options);
      },
    },
  };

  // 策略 3：完全接管，不执行命令直接记录已完成结果
  // return { result: { output: "...", exitCode: 0, cancelled: false, truncated: false } };
});
```

---

### 3.10 第 8 类：输入事件（Input Events）

#### `input`

在检查完扩展命令之后、**展开技能（`/skill:name`）与提示词模板（`/template`）之前**触发，因此看到的是未经展开的原始输入文本。

**完整的 5 步输入处理顺序**：

1. 检查扩展命令（`/cmd`）：命中则直接执行处理器，跳过 `input` 事件（`pi.sendUserMessage()` 仅在 `expandPromptTemplates: true` 时检查）；
2. 触发 `input` 事件：按扩展加载顺序执行，支持**透传 / 链式改写 / 直接消费**；
3. 若未被消费：展开技能命令 `/skill:name`；
4. 若未被消费：展开提示词模板 `/template`；
5. 进入 Agent 处理流程（`before_agent_start` 等）。

**入参字段**：`event.text`（原始文本）、`event.images`（附带图片）、`event.source`（`"interactive"` 键入 | `"rpc"` 接口调用 | `"extension"` 来自 `sendUserMessage`）、`event.streamingBehavior`（空闲时为 `undefined`，流式打断为 `"steer"`，排队追问为 `"followUp"`）。

**返回值**：

- `{ action: "continue" }`：原样透传（无返回值时的默认行为）；
- `{ action: "transform", text, images? }`：改写文本/图片后继续流向后续处理器与模板展开（支持多扩展链式转换）；
- `{ action: "handled" }`：由扩展自行消化，彻底跳过 Agent（第一个返回 `handled` 的处理器胜出）。

```typescript
pi.on("input", async (event, ctx) => {
  // 1. 跳过扩展自身注入的消息，避免递归改写
  if (event.source === "extension") return { action: "continue" };

  // 2. 快捷前缀改写（支持在 streamingBehavior 为 steer/followUp 时差异化路由）
  if (event.text.startsWith("?quick ")) {
    return { action: "transform", text: `Respond briefly: ${event.text.slice(7)}` };
  }

  // 3. 本地直接响应，不消耗任何 LLM Token
  if (event.text === "ping") {
    ctx.ui.notify("pong", "info");
    return { action: "handled" };
  }

  // 4. 在技能展开前拦截 /skill: 命令
  if (event.text.startsWith("/skill:")) {
    // 可按需 transform、handled 或放行
  }

  return { action: "continue" };
});
```

（关于 `streamingBehavior` 感知的流式路由示例，可参考官方仓库中的 `input-transform.ts` 与 `input-transform-streaming.ts`。）

---

## 4. ExtensionContext 与 ExtensionCommandContext 详解

搞清楚了“什么时候会被调用（Events）”，接下来要看清楚“调用时手里有哪些武器”。在 Pi 扩展体系中，能力清晰地拆分为两翼：**注册与主动驱动靠 `pi`（`ExtensionAPI`）**，**当前时刻的环境读取、交互与流控靠 `ctx`（Context 家族）**。

![ExtensionContext、ExtensionCommandContext 与 ExtensionAPI 能力全景图](fig-context-api-map.svg)

*点击图片可放大查看细节*

Pi 为不同执行场景设计了 **4 层继承的上下文类型**，从类型系统上杜绝死锁与误用：

1. **`ExtensionContext`**：所有事件处理器与快捷键处理器收到的基础上下文；
2. **`ExtensionToolContext`**：继承自 `ExtensionContext`，传递给工具的 `execute()`，额外增加 `ctx.tools` 与 `ctx.executeTool()`（工具互调详见 [第 9 篇：扩展进阶](../pi-09-extensions-advanced/index.md)）；
3. **`ExtensionCommandContext`**：继承自 `ExtensionContext`，仅传递给斜杠命令 `handler`，额外提供会话切换、分叉、树导航与热重载等高权限控制方法；
4. **`ReplacedSessionContext`**：继承自 `ExtensionCommandContext`，传递给会话替换回调 `withSession`，额外提供绑定到新会话的异步 `sendMessage()` 与 `sendUserMessage()`。

### 4.1 `ExtensionContext` 全量属性与方法

| 属性 / 方法 | 类型 / 返回 | 作用说明与使用要点 |
|---|---|---|
| `ctx.ui` | UI 工具集 | 弹窗（`select`/`confirm`/`input`/`editor`）、通知（`notify`）、状态栏（`setStatus`）、小组件（`setWidget`）、标题（`setTitle`）、编辑器文本（`setEditorText`）与自定义 TUI（`custom`），详见第 9 篇 |
| `ctx.mode` | `"tui" \| "rpc" \| "json" \| "print"` | 当前运行模式。调用仅终端支持的特性（`custom()`、组件工厂、直接 TUI 渲染）前用 `ctx.mode === "tui"` 守卫 |
| `ctx.hasUI` | `boolean` | 在 TUI 和 RPC 模式下为 `true`，在 print（`-p`）与 JSON 模式下为 `false`。调用弹窗与 fire-and-forget UI 方法前先检查（RPC 下部分 TUI 专属方法会静默忽略或返回默认值，见 [第 12 篇](../pi-12-protocols-rpc/index.md)） |
| `ctx.cwd` | `string` | 当前工作目录。拼接项目配置路径时**请使用 `CONFIG_DIR_NAME` 常量而非硬编码 `".pi"`**，以兼容自定义品牌发行版 |
| `ctx.isProjectTrusted()` | `boolean` | 返回当前会话上下文的项目信任状态（涵盖临时信任决定与 CLI 覆盖，不只是 `trust.json` 持久化记录）。读取项目本地扩展配置前必须检查 |
| `ctx.sessionManager` | 只读 `SessionManager` | 只读访问会话状态，涵盖 `getCwd()`、`getSessionDir()`、`getSessionId()`、`getSessionFile()`、`getSessionName()`、`getHeader()`、`getEntries()`、`getEntry()`、`getBranch()`、`getTree()`、`getLeafId()`、`getLeafEntry()`、`getLabel()`、`buildContextEntries()`、`buildSessionProjection()`（详见 [第 11 篇](../pi-11-session-internals/index.md)） |
| `ctx.modelRegistry` | `ModelRegistry` | 模型、Provider、认证解析与统一调用入口（详见下文展开） |
| `ctx.model` | `Model \| undefined` | 当前会话激活的模型 |
| `ctx.thinkingLevel` | `ThinkingLevel` | 当前生效的思考深度 |
| `ctx.scopedModels` | `ReadonlyArray<{ model, thinkingLevel? }>` | 当前会话限定模型列表（同 `/scoped-models`） |
| `ctx.signal` | `AbortSignal \| undefined` | 当前活跃轮次的中止信号；轮次事件（`tool_call`、`tool_result`、`message_update`、`turn_end`）期间通常有值，空闲/会话事件/命令/快捷键中通常为 `undefined` |
| `ctx.isIdle()` | `boolean` | 判断是否真正空闲；Agent 运行、自动重试、自动压缩重试或排队续跑期间均为 `false` |
| `ctx.abort()` | `void` | 中止当前正在进行的运行 |
| `ctx.hasPendingMessages()` | `boolean` | 检查当前是否有排队的待处理消息 |
| `ctx.shutdown()` | `void` | 请求优雅退出 Pi（各模式行为详见下文） |
| `ctx.getContextUsage()` | `ContextUsage \| undefined` | 返回当前激活模型的上下文 Token 用量（优先采用上次助手响应的真实用量，再估算尾部消息） |
| `ctx.compact(options?)` | `void` | 非阻塞触发会话压缩，通过 `onComplete` / `onError` 回调处理结果 |
| `ctx.getSystemPrompt()` | `string` | 返回 Pi 当前系统提示词字符串（在 `before_agent_start` 内反映截至当前处理器的链式变更，不含后续 `context` 修改、`before_provider_request` 负载改写及后续加载扩展的变更） |

下面挑出几个高频且容易用错的核心能力展开说明：

#### 1. 安全拼接项目配置路径（`CONFIG_DIR_NAME` + `isProjectTrusted()`）

```typescript
import { CONFIG_DIR_NAME, type ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { join } from "node:path";

export default function (pi: ExtensionAPI) {
  pi.on("session_start", (_event, ctx) => {
    if (!ctx.isProjectTrusted()) return;
    const projectConfigPath = join(ctx.cwd, CONFIG_DIR_NAME, "my-extension.json");
    // 安全读取项目本地配置...
  });
}
```

#### 2. 模型注册表、限定模型列表与嵌套推理调用

- **Provider 与认证查询**：`ctx.modelRegistry.getProvider(id)` 返回生效的 `pi-ai` Provider 实例；`ctx.modelRegistry.getProviderAuth(id)` 解析该 Provider 当前的 API Key、Headers、Base URL 与 Provider 级环境变量，且**不要求先加载具体模型**。
- **`ctx.scopedModels`**：在会话启动时根据 `--models` CLI 参数与 `enabledModels` 配置（通过 minimatch 匹配 `provider/modelId` 或裸 `modelId`）解析出的只读列表；未配置限定时为空数组（代表全部可用模型均可使用）。每项为 `{ model, thinkingLevel? }`，其中 `thinkingLevel` 仅在模式显式钉死时存在（例如 `anthropic/*:high`）。如果你想在扩展里实现与内置一致的模型选择器，请优先使用 `ctx.scopedModels` 而非遍历全量 `ctx.modelRegistry.getAvailable()`。
- **在扩展中发起流式/非流式模型调用**：
  - 使用 `ctx.modelRegistry.streamSimple(model, context, options)` 传递跨厂商通用参数（如 `reasoning`），返回可迭代的 `AssistantMessageEventStream`（迭代拿流式事件，`.result()` 拿最终消息；初始化失败也会产出错误事件与错误结果）；
  - 或使用 `ctx.modelRegistry.complete(model, context, options)` 按特定 API 选项直接 `await` 最终助手消息。
  - **为什么不要直接调 `pi-ai/compat` 的流式函数？** 因为 `pi-ai/compat` 看不到扩展通过 `pi.registerProvider()` 注册的自定义 Provider 与认证解析；只有通过 `ctx.modelRegistry` 才能完整继承 Pi 的配置与认证体系。
- **非对话模型（分类/决策与图像生成）**：可通过 `findOfType()`、`getModelsOfType()`、`getAvailableOfType()`、`getModelOfType()` 查找 `"classifier"`（决策模型）或图像模型，并用 `classify()`、`generateImages()` 调用（配置见 [第 3 篇：模型、Provider 认证与树状会话管理](../pi-03-models-sessions/index.md)）。

#### 3. 优雅关闭（`ctx.shutdown()`）、用量查询与异步压缩

`ctx.shutdown()` 可在任何上下文（事件、工具、命令、快捷键）调用，退出前都会向所有扩展触发 `session_shutdown`，但不同模式下的触发时机有所不同：

- **Interactive 模式**：延迟到 Agent 彻底空闲后退出（等排队中的 steering 与 follow-up 消息全部处理完毕）；
- **RPC 模式**：如果当前空闲且没有正在处理的命令，立即执行；否则延迟到当前命令完成（含回包）或活跃运行落幕后执行（若在扩展启动的压缩进行中调用，则会等到下一次命令或运行结束）；
- **Print 模式**：空操作（no-op），所有 prompt 处理完毕后进程自动退出。

结合 `ctx.getContextUsage()` 与 `ctx.compact()` 的用法非常简洁：

```typescript
const usage = ctx.getContextUsage();
if (usage?.tokens != null && usage.tokens > 100_000) {
  ctx.compact({
    customInstructions: "Focus on recent changes",
    onComplete: () => ctx.ui.notify("Compaction completed", "info"),
    onError: (error) => ctx.ui.notify(`Compaction failed: ${error.message}`, "error"),
  });
}
```

---

### 4.2 `ExtensionCommandContext` 独有会话控制能力

`pi.registerCommand()` 的 `handler` 会收到 `ExtensionCommandContext`。之所以把下面 7 项会话控制能力**限制在命令上下文中**，是因为如果在正在执行的事件处理器里直接切换、等待或重载会话，会导致事件循环**死锁**。

#### 1. `ctx.getSystemPromptOptions()`

返回 Pi 当前用来构建系统提示词的基础输入对象（结构与可变性和 `before_agent_start` 的 `event.systemPromptOptions` 完全相同）：

```typescript
const options = ctx.getSystemPromptOptions();
const contextPaths = options.contextFiles?.map((file) => file.path) ?? [];
```

- **敏感数据警告**：`contextFiles` 中可能包含项目里全部上下文文件的完整内容，请将其视为敏感的扩展本地数据，**切勿**泄露到命令列表、日志或自动补全元数据中。
- **数据边界**：只反映当前基础提示词输入，不包含单轮 `before_agent_start` 的链式改动、`context` 改动或 `before_provider_request` 改写。

#### 2. `ctx.waitForIdle()`

等待 Agent 彻底落幕（包含自动重试、自动压缩重试与排队续跑），随后即可安全执行会话操作：

```typescript
pi.registerCommand("my-cmd", {
  handler: async (_args, ctx) => {
    await ctx.waitForIdle();
    // 此时 Agent 已彻底空闲，可安全修改或切换会话
  },
});
```

#### 3. `ctx.newSession(options?)`

创建并切换到全新会话。支持三个选项：`parentSession`（记录在新会话头部的父会话路径）、`setup(sm)`（在 `withSession` 之前直接往新会话的 `SessionManager` 写入初始消息/条目）、`withSession(newCtx)`（切换完成后在新会话上下文中执行后续动作）。返回 `{ cancelled: boolean }`：

```typescript
const parentSession = ctx.sessionManager.getSessionFile();
const kickoff = "Continue in the replacement session";

const result = await ctx.newSession({
  parentSession,
  setup: async (sm) => {
    sm.appendMessage({
      role: "user",
      content: [{ type: "text", text: "Context from previous session..." }],
      timestamp: Date.now(),
    });
  },
  withSession: async (nextCtx) => {
    // 只能使用新会话传入的 nextCtx！
    await nextCtx.sendUserMessage(kickoff);
  },
});

if (result.cancelled) {
  // 被某个扩展的 session_before_switch 取消了
}
```

#### 4. `ctx.fork(entryId, options?)`

从指定条目分叉或克隆出一个新会话文件，返回 `{ cancelled: boolean }`：

- `position: "before"`（默认）：在选定的用户消息之前分叉，并把该提示词还原到输入框编辑器中（对应 `/fork`）；
- `position: "at"`：复制包含选中条目在内的整条活跃路径，但不还原编辑器文本（对应 `/clone`）；
- `withSession`：分叉完成后在新会话上下文中执行的回调。

```typescript
const forkResult = await ctx.fork("entry-id-123", {
  withSession: async (nextCtx) => {
    nextCtx.ui.notify("Now in the forked session", "info");
  },
});

const cloneResult = await ctx.fork("entry-id-456", { position: "at" });
```

#### 5. `ctx.navigateTree(targetId, options?)`

跳转到当前会话树中的另一个节点，支持 `summarize`（是否对放弃的分支生成摘要）、`customInstructions`（摘要指令）、`replaceInstructions`（`true` 时完全替换默认摘要提示词而非追加）与 `label`（给分支摘要条目或目标条目打上标签）：

```typescript
await ctx.waitForIdle();
const result = await ctx.navigateTree("entry-id-456", {
  summarize: true,
  customInstructions: "Focus on error handling changes",
  replaceInstructions: false,
  label: "review-checkpoint",
});
```

> **重要排错语义**：当存在进行中的助手回复、手动/自动压缩或其他树导航操作时——**即便传入了 `summarize: false`**——`navigateTree()` 都会**直接 Reject 抛出异常**（而非返回 `{ cancelled: true }`），且保持原活跃分支不变。请务必在调用前 `await ctx.waitForIdle()`。此外，若设置了 `summarize: true` 但没有可用模型，或目标 `targetId` 不存在，同样会 Reject。

#### 6. `ctx.switchSession(sessionPath, options?)`

切换到另一个历史会话文件，支持 `withSession` 回调，返回 `{ cancelled: boolean }`。通常配合 `SessionManager.list(ctx.cwd)`（当前项目会话）或 `SessionManager.listAll()`（全局会话）使用：

```typescript
import { SessionManager } from "@earendil-works/pi-coding-agent";

pi.registerCommand("switch", {
  description: "Switch to another session",
  handler: async (_args, ctx) => {
    const sessions = await SessionManager.list(ctx.cwd);
    if (sessions.length === 0) return;
    const choice = await ctx.ui.select(
      "Pick session:",
      sessions.map((s) => s.path),
    );
    if (choice) {
      await ctx.switchSession(choice, {
        withSession: async (nextCtx) => {
          nextCtx.ui.notify("Switched session", "info");
        },
      });
    }
  },
});
```

#### 7. `ctx.reload()`

以编程方式执行与 `/reload` 完全相同的运行时重载流程。

---

### 4.3 必读避坑：Session 替换生命周期、旧闭包陷阱与工具触发重载

调用 `newSession()`、`fork()`、`switchSession()` 或 `reload()` 时，**旧的扩展运行时会被完整销毁，新的扩展实例会被重新加载**。这是扩展开发中最容易踩坑的雷区，请务必吃透以下规则。

#### 陷阱一：`withSession` 里的“跨世闭包”

`withSession` 接收一个全新的 `ReplacedSessionContext`（在 `ExtensionCommandContext` 基础上增加了绑定到新会话的异步 `sendMessage()` 与 `sendUserMessage()`）。它的精确执行时序是：

> 旧会话触发 `session_shutdown` → 旧运行时销毁 → 新会话重新绑定 → 新扩展实例收到 `session_start` → **此时才执行 `withSession` 回调**。

但 `withSession` 回调本身仍然活在**旧命令函数的闭包里**！由此衍生出 **5 条保命铁律**：

1. 进入 `withSession` 时，旧扩展实例的 `session_shutdown` 清理逻辑**已经执行完毕**；
2. 闭包捕获的旧 `pi` 以及旧命令 `ctx` 均已过期失效，**只要调用就会直接抛错**，必须只用 `withSession` 参数传入的新 `ctx`；
3. 替换前提前解构出来的底层原始对象（例如 `const oldSm = ctx.sessionManager`）依然指向**旧的 `SessionManager`**，绝对不要在替换后继续使用；
4. 假设所有会在 `session_shutdown` 里被清理的模块级内存状态都已经不存在了；
5. 跨会话传递数据只允许捕获**纯值数据**（字符串、ID、序列化后的配置对象）。

对照一下**正确写法**与**错误写法**：

```typescript
// ✅ 正确：只捕获纯字符串，会话操作全部通过回调的新 ctx 完成
pi.registerCommand("handoff", {
  handler: async (_args, ctx) => {
    const kickoff = "Continue from the replacement session";
    await ctx.newSession({
      withSession: async (nextCtx) => {
        await nextCtx.sendUserMessage(kickoff);
      },
    });
  },
});

// ❌ 错误：在替换后复用了旧的 SessionManager 和旧 pi 实例
pi.registerCommand("handoff-bad", {
  handler: async (_args, ctx) => {
    const oldSessionManager = ctx.sessionManager;
    await ctx.newSession({
      withSession: async (_nextCtx) => {
        oldSessionManager.getSessionFile(); // 指向旧会话！
        pi.sendUserMessage("wrong");        // 旧 pi 已失效，直接报错！
      },
    });
  },
});
```

#### 陷阱二：`await ctx.reload()` 之后的“幽灵旧栈帧”

调用 `await ctx.reload()` 会触发旧运行时的 `session_shutdown`，然后重新加载资源并对新实例触发 `session_start`（`reason: "reload"`）与 `resources_discover`（`reason: "reload"`）。

但**当前正在运行的命令处理器仍然停留在重载前的旧调用栈帧里**：

- `await ctx.reload()` 后面的代码依然是旧版本代码；
- 绝不能假设旧的模块级内存状态依然有效；
- 只有等这个命令处理器 `return` 之后，未来的命令、事件和工具调用才会真正落到新版本扩展上。

因此最佳实践是将 `reload()` 当作处理器的最后一条语句：

```typescript
pi.registerCommand("reload-runtime", {
  description: "Reload extensions, skills, prompts, themes, and context files",
  handler: async (_args, ctx) => {
    await ctx.reload();
    return;
  },
});
```

#### 进阶技巧：如何让 LLM 通过工具安全触发 `/reload`？

工具的 `execute()` 拿到的是 `ExtensionToolContext` 而非 `ExtensionCommandContext`，既不能直接调 `ctx.reload()`，Pi 也不允许在 Agent 运行期间热重载。官方推荐的优雅解法（见示例 `reload-runtime.ts`）是 **“工具立 Flag + `terminate: true` 提前收尾 + `agent_settled` 派发命令”**：

```typescript
import { Type } from "typebox";

let reloadRequested = false;

pi.registerTool({
  name: "reload_runtime",
  label: "Reload Runtime",
  description: "Reload extensions, skills, prompts, themes, and context files",
  parameters: Type.Object({}),
  async execute() {
    reloadRequested = true;
    return {
      content: [{ type: "text", text: "Reload requested. Pi reloads after this response." }],
      details: {},
      terminate: true,
    };
  },
});

pi.on("agent_settled", () => {
  if (!reloadRequested) return;
  reloadRequested = false;
  // 必须设置 expandPromptTemplates: true（且不要用 deliverAs），才能作为命令派发而非普通文本发给模型
  pi.sendUserMessage("/reload-runtime", { expandPromptTemplates: true });
});
```

---

## 5. ExtensionAPI 全量方法手册与实战范例

为了方便日常开发速查，下表先给出 `ExtensionAPI` **全部方法与属性的一览总表**，随后按 6 个功能板块给出实战代码与细节注意事项。

### 5.1 全量方法速查总表

| 分类 | API 签名 | 一句话定位 |
|---|---|---|
| **事件与总线** | `pi.on(event, handler)` | 订阅生命周期事件，返回精准取消该注册的 `unsubscribe()` 函数 |
| | `pi.events` | 跨扩展共享事件总线（`on()` / `emit()`） |
| **工具与命名空间** | `pi.registerTool(definition)` | 注册供 LLM 调用的自定义工具（启动时与运行时动态调用均可） |
| | `pi.getActiveTools()` | 返回当前激活的工具名称数组 `string[]` |
| | `pi.getAllTools()` | 返回所有已配置工具的完整元数据数组（含 `sourceInfo`、`exposure` 等） |
| | `pi.setActiveTools(names)` | 运行时动态启停工具（支持内置与动态工具） |
| | `pi.registerPendingNamespace(namespace, ready)` | 声明工具仍在异步加载中的命名空间（如启动中的服务/MCP） |
| | `pi.getPendingNamespaces()` | 查询当前仍处于等待状态的命名空间列表 `{ namespace, ready }` |
| | `pi.registerToolRenderer(resolver)` | 注册通用/兜底工具调用渲染解析器（可渲染尚未注册的工具） |
| **消息与会话数据** | `pi.sendMessage(message, options?)` | 注入参与 LLM 上下文的自定义消息（支持 `steer`/`followUp`/`nextTurn` 与 `triggerTurn`） |
| | `pi.sendUserMessage(content, options?)` | 以真实用户身份发送文本/图文消息（流式期间必须指定 `deliverAs`） |
| | `pi.appendEntry(customType, data?)` | 写入不进入 LLM 上下文的持久化自定义条目 |
| | `pi.appendUsage(record)` | 记录会话消息之外的额外模型用量（如子智能体开销），计入费用统计 |
| | `pi.setSessionName(name)` / `pi.getSessionName()` | 设置或获取当前会话显示名称（触发 `session_info_changed`） |
| | `pi.setLabel(entryId, label)` | 为会话树条目设置或清除书签标签（在 `/tree` 中展示） |
| **命令、按键与子进程** | `pi.registerCommand(name, options)` | 注册斜杠命令与可选参数自动补全（重名自动追加 `:1`/`:2`） |
| | `pi.getCommands()` | 获取当前会话所有可通过 prompt 调用的斜杠命令（扩展、模板、技能） |
| | `pi.registerShortcut(shortcut, options)` | 注册全局终端快捷键 |
| | `pi.registerFlag(name, options)` / `pi.getFlag(name)` | 注册并读取自定义 CLI 启动标志 |
| | `pi.exec(command, args, options?)` | 不经 Shell 直接执行子进程（带超时、中止信号与缓冲区上限保护） |
| **渲染与 Markdown** | `pi.registerMessageRenderer(customType, renderer)` | 为 `pi.sendMessage()` 的自定义消息注册 TUI 渲染器 |
| | `pi.registerEntryRenderer(customType, renderer)` | 为 `pi.appendEntry()` 的自定义条目注册 TUI 渲染器 |
| | `pi.registerMarkdownTransformer(transformer, options?)` | 注册交互模式渲染前的同步 Markdown 转换器链 |
| **模型、生态与配置** | `pi.setModel(model)` | 切换当前会话模型（写入历史，不改全局默认；无凭证时返回 `false`） |
| | `pi.getThinkingLevel()` / `pi.setThinkingLevel(level)` | 读写当前会话思考深度（自动按模型能力钳位，触发 `thinking_level_select`） |
| | `pi.registerProvider(provider \| name, config)` | 动态注册或覆写模型 Provider（支持原生 `Provider` 对象与旧式配置） |
| | `pi.unregisterProvider(name)` | 移除已注册的 Provider 并恢复其覆写的内置模型 |
| | `pi.registerVirtualModel(model)` / `pi.unregisterVirtualModel(provider, id)` | 注册或移除按请求动态路由到物理模型的虚拟模型 |
| | `pi.registerMcpServer(name, config)` / `pi.unregisterMcpServer(name)` / `pi.getMcpServers()` | 动态管理当前会话的 MCP 服务器 |
| | `pi.getSettings()` | 获取合并全局、项目与覆写后的生效配置副本 |

---

### 5.2 事件订阅与跨扩展通信

#### `pi.on(event, handler)` 与精准取消订阅

`pi.on()` 返回一个只移除本次注册的 `unsubscribe` 函数。在派发进行期间新增或移除监听器，**不会影响当前正在进行的这一轮派发**：

```typescript
const unsubscribe = pi.on("agent_end", async (event) => {
  unsubscribe(); // 仅执行一次即自注销
  await updateIntegration(event.messages);
});
```

#### `pi.events`（扩展间共享事件总线）

当你的系统由多个松耦合扩展组成时，可以通过共享总线直接通信：

```typescript
// 扩展 A 监听
pi.events.on("my:event", (data) => {
  console.log("Received from peer extension:", data);
});

// 扩展 B 发射
pi.events.emit("my:event", { status: "ready", timestamp: Date.now() });
```

---

### 5.3 工具注册、动态开关与异步命名空间

#### `pi.registerTool(definition)`

`pi.registerTool()` 不仅可以在工厂加载阶段调用，**还可以在 `session_start`、命令处理器或任意事件处理器中动态调用**——新工具会在当前会话中立即刷新并出现在 `pi.getAllTools()` 里，无需 `/reload`（参考示例 `dynamic-tools.ts`）。除非配置了 `defaultActive: false` 或设置了除 `direct`/`model-only` 之外的 `exposure`，否则注册后立即处于激活状态。

```typescript
import { Type } from "typebox";
import { StringEnum } from "@earendil-works/pi-ai";

pi.registerTool({
  name: "my_tool",
  label: "My Tool",
  description: "What this tool does",
  promptSnippet: "Summarize or transform text according to action",
  // ⚠️ 务必显式写出工具名！不要写 "Use this tool when..."
  promptGuidelines: ["Use my_tool when the user asks to summarize previously generated text."],
  parameters: Type.Object({
    action: StringEnum(["list", "add"] as const),
    text: Type.Optional(Type.String()),
  }),
  async execute(toolCallId, params, signal, onUpdate, ctx) {
    // 流式进度上报：partialResult 同样必须包含 details
    onUpdate?.({ content: [{ type: "text", text: "Working..." }], details: { result: "pending" } });
    return {
      content: [{ type: "text", text: "Done" }],
      details: { result: "..." },
    };
  },
  // 可选：自定义 TUI 调用与结果渲染（详见第 9 篇）
  // renderCall(args, theme, context) { ... },
  // renderResult(result, options, theme, context) { ... },
});
```

> **`promptGuidelines` 命名避坑**：`promptSnippet` 会向默认系统提示词的 `<tools>` 段落贡献一行摘要，而 `promptGuidelines` 会在工具激活时**扁平追加**到 `<rules>` 段落，**不会自动加工具名前缀**。如果写成“Use this tool when...”，LLM 根本分不清“this”指哪一个工具！务必直接点名：“Use `my_tool` when...”。

#### `pi.getActiveTools()` / `pi.getAllTools()` / `pi.setActiveTools(names)`

```typescript
const active = pi.getActiveTools(); // ["read", "bash", ...]
const all = pi.getAllTools();
// all 每项含 name, description, parameters, promptGuidelines, exposure, sourceInfo
// 若已配置还会包含 outputSchema, namespace, annotations, reachesTools

// 区分 Pi 自带工具（核心工具 builtin:<tool> 与内置扩展工具 builtin:<extension> 如 builtin:mcp）
const shippedTools = all.filter((t) => t.sourceInfo.source === "builtin");
// 区分用户/项目扩展工具（排除 builtin 与 SDK 传入的 customTools）
const extensionTools = all.filter((t) => t.sourceInfo.source !== "builtin" && t.sourceInfo.source !== "sdk");

// 保留现有工具并额外启用 my_custom_tool
pi.setActiveTools([...new Set([...active, "my_custom_tool"])]);
// 切换为只读/精简工具集
pi.setActiveTools(["read", "bash"]);
```

`pi.setActiveTools()` 会自动忽略未知工具名与 `exposure: "hidden"` 的工具；而 `exposure` 为 `codemode` 或 `deferred` 的工具，无论是否出现在激活列表中，都依然可在 Codemode 脚本中调用（Codemode 详解见 [第 10 篇：自动化、SDK 与 Codemode](../pi-10-automation-sdk/index.md)）。

#### `pi.registerPendingNamespace(namespace, ready)` / `pi.getPendingNamespaces()`

如果你的工具来自一个仍在异步启动的服务（例如后台引擎或连接中的 MCP 服务器），可以先声明一个“待就绪命名空间”（其中工具必须命名为 `<namespace.name>__<tool>`）：

```typescript
const lab = { name: "lab", description: "Lab tools" };
const ready = startServer().then((tools) => {
  for (const tool of tools) {
    pi.registerTool({
      ...tool,
      name: `lab__${tool.name}`,
      exposure: "codemode",
      namespace: lab,
    });
  }
});
pi.registerPendingNamespace(lab, ready);
```

- 命名空间会保持 pending 直到 `ready` 这个 Promise resolve 或 reject（重复声明同名命名空间会覆盖旧声明，可用 `pi.getPendingNamespaces()` 查询）。
- 在工具尚未注册前，`codemode` 段落会将其标为 `connecting`；若脚本抢先调用 `tools.lab__run(...)`、`tools.lab.run(...)` 或 `tools.Lab.Run(...)`，调用会进入运行中状态并最多等待 **1 分钟**，就绪后自动执行对应工具（甚至支持仅大小写和标点不同的唯一匹配），超时或失败则返回清晰原因。
- `api()`、`searchTools()`、`describeTool()`、`describeNamespace()` 指向该命名空间时也会同样等待；跨命名空间搜索则会立即返回并列出仍在连接中的命名空间。内置 MCP 扩展正是通过此机制处理 `codemode` / `deferred` 工具。

#### `pi.registerToolRenderer(resolver)`

为任意工具指定 TUI 渲染器——**包括那些尚未注册的工具**（例如恢复历史会话时，MCP 服务器还没连上就已经需要渲染历史中的 `mcp__*` 工具卡片）。解析器接收 `(toolName, next)`，其中 `next()` 返回后续解析器（按加载顺序）以及已注册工具本身的渲染器；写成 `next() ?? mine` 即可优雅地只做兜底补齐：

```typescript
import { Text } from "@earendil-works/pi-tui";

pi.registerToolRenderer((toolName, next) => {
  if (!toolName.startsWith("mcp__")) return next();
  return next() ?? {
    renderCall: (_args, theme) => new Text(theme.fg("toolTitle", toolName), 0, 0),
  };
});
```

---

### 5.4 消息注入、会话持久化与书签管理

#### `pi.sendMessage(message, options?)`

向会话注入一条**参与 LLM 上下文**的自定义消息（如果你只需要在 TUI 里持久展示信息而**不想发给 LLM**，请改用 `pi.appendEntry()` + `pi.registerEntryRenderer()`）：

```typescript
pi.sendMessage(
  {
    customType: "my-extension",
    content: "Message text",
    display: true,
    details: { source: "ci-webhook" },
  },
  {
    triggerTurn: true,
    deliverAs: "steer",
  },
);
```

- **`deliverAs` 投递模式**：
  - `"steer"`（默认）：流式运行期间排队，在当前助手轮次完成所有工具调用后、下一次模型请求前送达；
  - `"followUp"`：等到 Agent 彻底执行完所有工具调用后再送达；
  - `"nextTurn"`：留待下一次用户提问时一并送达，不打断也不主动触发运行。
- **`triggerTurn` 控制**：
  - `triggerTurn: true`：当 Agent 空闲时立即触发一次模型回复（仅对 `"steer"` 和 `"followUp"` 有效，`"nextTurn"` 下忽略）；不设该项时，空闲会话只存入消息不启动推理；
  - `triggerTurn: false` 且正在流式输出时：消息不会作为 steer 或 follow-up 排队，而是在当前轮次结束后直接追加。

#### `pi.sendUserMessage(content, options?)`

发送一条**真实的用户消息**（看起来与用户在终端键入完全一致），支持纯字符串或图文内容数组（参考示例 `send-user-message.ts`）：

```typescript
// 纯文本
pi.sendUserMessage("What is 2+2?");

// 图文混排
pi.sendUserMessage([
  { type: "text", text: "Describe this image:" },
  { type: "image", data: "<base64>", mimeType: "image/png" },
]);

// 流式运行期间：必须显式指定 deliverAs，否则会被拒绝并报扩展错误！
pi.sendUserMessage("Focus on error handling", { deliverAs: "steer" });
pi.sendUserMessage("And then summarize", { deliverAs: "followUp" });

// 显式开启扩展命令派发与技能/模板展开（默认为 false）
pi.sendUserMessage("/review src/index.ts", { expandPromptTemplates: true });
```

除非被 `input` 处理器消费，或在 `expandPromptTemplates: true` 时命中了扩展命令，否则该方法会立即启动（空闲时）或排队（流式时）新一轮对话。

#### `pi.appendEntry()`、`pi.appendUsage()`、会话命名与书签标签

- **`pi.appendEntry(customType, data?)`**：将任意 JSON 状态持久化到会话文件，**不进入 LLM 上下文**；重启或切换分支后可在 `session_start` 中遍历 `ctx.sessionManager.getEntries()` 恢复；配合 `pi.registerEntryRenderer()` 还可在聊天流中渲染可视化卡片。
- **`pi.appendUsage(record)`**：把会话自身消息之外的模型消耗（例如子智能体在独立会话中产生的费用）记入账本。它既不进 LLM 上下文也不显示在聊天流，但会被计入页脚费用、会话统计与 `/session` 按模型明细（存储格式见 [第 11 篇](../pi-11-session-internals/index.md)）。
- **`pi.setSessionName(name)` / `pi.getSessionName()`**：设置或读取会话显示名称（在会话选择器中替代首条消息显示，触发 `session_info_changed`）。
- **`pi.setLabel(entryId, label)`**：给会话树中的某个节点打上或清除（传 `undefined`）持久化书签，便于在 `/tree` 视图中快速跳转；读取则用 `ctx.sessionManager.getLabel(entryId)`。

```typescript
// 1. 持久化状态并在重启后恢复
pi.appendEntry("my-state", { count: 42 });
pi.on("session_start", (_event, ctx) => {
  for (const entry of ctx.sessionManager.getEntries()) {
    if (entry.type === "custom" && entry.customType === "my-state") {
      // 从 entry.data 重建状态
    }
  }
});

// 2. 上报子智能体开销
pi.appendUsage({
  kind: "subagent",
  provider: childFinalMessage.provider,
  model: childFinalMessage.model,
  usage: childFinalMessage.usage,
  note: "explorer",
});

// 3. 命名与书签
pi.setSessionName("Refactor auth module");
const currentName = pi.getSessionName();
pi.setLabel(entryId, "checkpoint-before-refactor");
pi.setLabel(entryId, undefined); // 清除书签
```

---

### 5.5 命令、快捷键、CLI 参数与无 Shell 子进程

#### `pi.registerCommand(name, options)` 与 `pi.getCommands()`

注册自定义斜杠命令时，如果多个扩展注册了同名命令，**Pi 不会覆盖丢弃，而是全部保留并按加载顺序自动分配数字后缀**（如 `/review:1`、`/review:2`）。`getArgumentCompletions` 支持同步或异步（返回 `Promise`）提供参数补全：

```typescript
import type { AutocompleteItem } from "@earendil-works/pi-tui";

pi.registerCommand("deploy", {
  description: "Deploy to an environment",
  getArgumentCompletions: (prefix: string): AutocompleteItem[] | null => {
    const envs = ["dev", "staging", "prod"];
    const filtered = envs
      .map((e) => ({ value: e, label: e }))
      .filter((i) => i.value.startsWith(prefix));
    return filtered.length > 0 ? filtered : null;
  },
  handler: async (args, ctx) => {
    ctx.ui.notify(`Deploying: ${args}`, "info");
  },
});
```

调用 `pi.getCommands()` 可以查询当前会话中所有可通过 `prompt` 触发的斜杠命令（按 RPC `get_commands` 相同顺序排列：**扩展命令 → 提示词模板 → 技能命令 `skill:<name>`**；不包含 `/model`、`/settings` 这类仅限交互模式的内置命令）。每条返回结构如下：

```typescript
{
  name: string;         // 不带前导斜杠的可调用名，重名时含后缀如 "review:1"
  description?: string;
  source: "extension" | "prompt" | "skill";
  sourceInfo: {
    path: string;
    source: string;
    scope: "user" | "project" | "temporary";
    origin: "package" | "top-level";
    baseDir?: string;
  };
}
```

判断命令归属时，请始终把 `sourceInfo` 作为权威来源字段，切勿自行解析命令名或硬切路径。

#### `pi.registerShortcut()` 与 `pi.registerFlag()` / `pi.getFlag()`

快捷键语法参考 [第 2 篇：终端日常实战](../pi-02-daily-usage/index.md)。注册 CLI Flag 时有一个**高频踩坑点**：**在工厂函数内部调用 `pi.getFlag()` 只会拿到默认值**，实际解析到的命令行参数要在加载完成后的 `session_start` 等事件中读取！

```typescript
pi.registerShortcut("ctrl+shift+p", {
  description: "Toggle plan mode",
  handler: async (ctx) => {
    ctx.ui.notify("Toggled!", "info");
  },
});

pi.registerFlag("plan", {
  description: "Start in plan mode",
  type: "boolean",
  default: false,
});

// ✅ 正确：在加载完成后读取真实 CLI 参数值
pi.on("session_start", () => {
  if (pi.getFlag("plan")) {
    // Plan mode enabled
  }
});
```

#### `pi.exec(command, args, options?)`

不经由 Shell 直接拉起子进程（天然避免 Shell 注入风险）：

```typescript
const result = await pi.exec("git", ["status"], {
  signal: ctx.signal,
  timeout: 5000,
  cwd: ctx.cwd,
  maxBuffer: 10 * 1024 * 1024, // 默认 256 MiB
});
// result: { stdout, stderr, code, killed, truncated }
```

- `signal` 与 `timeout` 均可终止子进程，`cwd` 指定工作目录，`maxBuffer` 限制 `stdout + stderr` 总量（默认 **256 MiB**）；
- 输出超出 `maxBuffer` 时，Pi 终止子进程并返回截断前输出，同时标记 `truncated: true`、`killed: true` 与非零 `code`；
- 凡是由 Pi 主动终止（超时、中止信号或超出 `maxBuffer`），`killed` 均为 `true`；
- 遇到忽略 `SIGTERM` 的顽固进程，Pi 会在 **5 秒后追加 `SIGKILL`**；
- 被信号终止的进程与 Shell 惯例一致，返回 **`128 + 信号编号`** 作为 `code`（例如 `SIGTERM` 为 `143`，`SIGKILL` 为 `137`）。

---

### 5.6 渲染扩展与 Markdown 转换链

1. **`pi.registerMessageRenderer(customType, renderer)`**：为 `pi.sendMessage()` 生成的自定义消息注册 TUI 渲染器（详见第 9 篇）。
2. **`pi.registerEntryRenderer(customType, renderer)`**：为 `pi.appendEntry()` 写入的自定义条目注册 TUI 渲染器，让不进入模型上下文的数据也能在对话流里优雅呈现：

```typescript
import { Box, Text } from "@earendil-works/pi-tui";

pi.registerEntryRenderer("status-card", (entry, { expanded }, theme) => {
  const data = entry.data as { title: string; count: number };
  const box = new Box(1, 1, (text) => theme.bg("customMessageBg", text));
  box.addChild(new Text(`${theme.bold(data.title)}: ${data.count}`));
  if (expanded) {
    box.addChild(new Text(theme.fg("dim", JSON.stringify(data, null, 2))));
  }
  return box;
});

pi.appendEntry("status-card", { title: "Indexed files", count: 17 });
```

3. **`pi.registerMarkdownTransformer(transformer, options?)`**：在交互模式使用内置渲染器绘制 Markdown 之前，按扩展加载顺序执行一条**纯展示、不改动会话与模型内容**的转换链。

默认只作用于普通用户文本、助手文本与思考块；可通过 `options.messageTypes` 精确指定目标渲染面：

| `messageType` | 对应渲染面 |
|---|---|
| `"user"`、`"assistant"`、`"assistant-thinking"` | 对话转录消息（默认生效范围） |
| `"custom"` | 未注册专属渲染器的 `pi.sendMessage()` 自定义消息，以及展开的技能正文（不含 Pi 标题头） |
| `"summary"` | 展开的分支摘要与压缩摘要正文（不含 Pi 标题头） |
| `"changelog"` | Pi 更新日志（启动“What's New”与 `/changelog`）、启动“Extension Updates”提示及“Update Available”发布说明 |

转换器回调的第二个上下文参数包含：`messageType`、`isStreaming`（流式局部更新时为 `true`）、`availableWidth`（可用终端精确列宽）、`messageId` 与 `timestamp`（渲染持久化条目时存在，实时消息与公告为 `undefined`）。

```typescript
pi.registerMarkdownTransformer((markdown, { messageType, isStreaming }) => {
  if (isStreaming || messageType === "assistant-thinking") return markdown;
  return markdown.replaceAll("-->", "→");
});

// 仅替换更新日志里的短代码
pi.registerMarkdownTransformer((markdown) => markdown.replaceAll(":warning:", "⚠"), {
  messageTypes: ["changelog"],
});
```

> **性能与容错**：该钩子在新消息、流式每帧更新、历史恢复以及终端窗口缩放时都会频繁触发，因此**必须保持同步且轻量**。单个扩展只能注册一个转换器（再次调用会覆盖前一个）；如果转换器抛错，Pi 会保留此前已转换的结果并继续执行下一个转换器。

---

### 5.7 模型、Provider、虚拟模型、MCP 与配置读取

#### 切换会话模型与思考深度

- **`pi.setModel(model)`**：切换当前会话的模型（写入会话历史并在恢复时还原，**不会**修改新会话使用的全局 `defaultProvider` / `defaultModel`）。若该 Provider 未配置认证，返回 `false`。
- **`pi.getThinkingLevel()` / `pi.setThinkingLevel(level)`**：读写当前会话的思考深度（`"off" | "minimal" | "low" | "medium" | "high" | "xhigh" | "max"`），自动按当前模型能力钳位（非推理模型始终为 `"off"`），同样只持久化到当前会话而不改全局默认，变更时触发 `thinking_level_select`。

```typescript
const model = ctx.modelRegistry.find("anthropic", "claude-sonnet-4-5");
if (model) {
  const success = await pi.setModel(model);
  if (!success) {
    ctx.ui.notify("No API key for this model", "error");
  }
}

const currentLevel = pi.getThinkingLevel();
pi.setThinkingLevel("high");
```

#### 动态注册与卸载 Provider（`pi.registerProvider()` / `pi.unregisterProvider()`）

在扩展工厂中调用时，注册操作会先排队并在 Runner 初始化时统一生效；**在启动之后调用（如完成用户登录引导的命令处理器内），则立即生效无需 `/reload`**。

Pi 支持两种注册方式：

1. **原生完整 `Provider` 对象**（推荐需要原生认证流、模型过滤、动态刷新或自定义流式协议的扩展）：通过 `@earendil-works/pi-ai/compat` 的 `createProvider()` 构造，支持原生 `auth`、`getModels`、`refreshModels`、`filterModels`、`stream`、`streamSimple`，且用户的 `models.json` 覆写依然能叠加在它之上：

```typescript
import { createProvider, openAICompletionsApi } from "@earendil-works/pi-ai/compat";

const provider = createProvider({
  id: "local-server",
  name: "Local Server",
  baseUrl: "http://localhost:9931/v1",
  auth: {
    apiKey: {
      name: "Local server setup",
      async login(interaction) {
        return {
          type: "api_key",
          key: await interaction.prompt({ type: "secret", message: "API key" }),
        };
      },
      async resolve({ credential }) {
        return credential?.key
          ? { auth: { apiKey: credential.key }, source: "stored API key" }
          : undefined;
      },
    },
  },
  models: [],
  api: openAICompletionsApi(),
});

pi.registerProvider(provider);
```

2. **经典声明式配置 `pi.registerProvider(name, config)`**：快速注册代理、覆写已有 Provider 的 `baseUrl`、接入实时刷新的 `llama.cpp` 或挂接 `/login` OAuth：

```typescript
// (A) 仅覆写内置 Provider 的 baseUrl（完整保留其全部内置模型）
pi.registerProvider("anthropic", {
  baseUrl: "https://proxy.example.com",
});

// (B) 动态探测 live llama.cpp 模型目录（不持久化目录快照）
pi.registerProvider("llama.cpp", {
  baseUrl: "http://localhost:9931/v1",
  apiKey: "local",
  api: "openai-completions",
  async refreshModels({ signal }) {
    const response = await fetch("http://localhost:9931/v1/models", { signal });
    const { data } = (await response.json()) as { data: Array<{ id: string }> };
    return data.map(({ id }) => ({
      id,
      name: id,
      reasoning: false,
      input: ["text"],
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
      contextWindow: 128000,
      maxTokens: 16384,
    }));
  },
});

// (C) 带企业 OAuth 登录流的 Provider（自动出现在 /login 菜单）
pi.registerProvider("corporate-ai", {
  baseUrl: "https://ai.corp.com",
  api: "openai-responses",
  models: [/* ... */],
  oauth: {
    name: "Corporate AI (SSO)",
    async login(callbacks) {
      callbacks.onAuth({ url: "https://sso.corp.com/..." });
      const code = await callbacks.onPrompt({ message: "Enter code:" });
      return { refresh: code, access: code, expires: Date.now() + 3600000 };
    },
    async refreshToken(credentials, signal) {
      signal.throwIfAborted();
      return credentials;
    },
    getApiKey(credentials) {
      return credentials.access;
    },
  },
});
```

经典配置支持的完整选项如下：

- `name`：在 `/login` 等 UI 中展示的 Provider 名称；
- `baseUrl`：API 端点地址（每个定义的模型都需具备端点，来自 Provider 或单模型覆盖）；
- `apiKey`：支持字面量、环境变量插值（`$ENV_VAR` / `${ENV_VAR}`）或前导 `!command` 命令执行；用 `$$` 转义 `$`，用 `$!` 转义字面 `!` 避免触发命令执行；省略时用户可通过 `/login` 录入保存；
- `api`：协议类型，如 `"anthropic-messages"`、`"openai-completions"`、`"openai-responses"` 等；
- `headers` / `authHeader`：附加自定义请求头；`authHeader: true` 时自动添加 `Authorization: Bearer`；
- `models`：模型定义数组；传入时会替换该 Provider 全部现有模型，单个模型可通过自身 `baseUrl` 覆写 Provider 端点；
- `refreshModels`：异步动态探测回调，返回的模型列表替换扩展提供的模型。`context.stored` 为已持久化的目录快照；仅在需要更新持久化元数据时调用带代次校验的 `context.publish({ persist: entry })`（传入 `persist: null` 删除快照）；实时服务（如 `llama.cpp`）可直接返回而不持久化。`context.signal` 始终是一个具体的 `AbortSignal`，回调**必须**将其透传给所有阻塞 I/O（外部调用 `ModelRuntime.refresh()` / `ModelRegistry.refresh()` 未传 `signal` 时默认无超时，由扩展或应用自行设定截止时间；取消会立即解除调用方等待，但终止底层请求仍依赖回调配合响应 `signal`）；
- `oauth`：接入 `/login` 菜单的 OAuth 配置（`login` / `refreshToken` / `getApiKey`）；
- `streamSimple`：面向非标准协议的自定义流式实现（深度指南见 [第 9 篇：扩展进阶](../pi-09-extensions-advanced/index.md)）。

调用 `pi.unregisterProvider(name)` 会立即移除该扩展注册的 Provider 及其模型，并**自动恢复其此前覆写的内置模型**（未注册时静默忽略，无需 `/reload`）。

#### 虚拟模型、MCP 服务器与配置读取

- **`pi.registerVirtualModel(model)` / `pi.unregisterVirtualModel(provider, id)`**：注册一个可被用户选中的虚拟模型目录项，由路由器把每次请求动态分发到合适的物理模型。会话选中与 `ctx.model` 展示的是虚拟模型名，而落盘的助手消息会如实记录路由器实际选中的物理模型与思考深度（重复注册同 `provider + id` 会覆盖旧定义，详见 [第 9 篇：扩展进阶](../pi-09-extensions-advanced/index.md)）。
- **`pi.registerMcpServer(name, config)` / `pi.unregisterMcpServer(name)` / `pi.getMcpServers()`**：在当前会话动态增删查 MCP 服务器（详见 [第 7 篇](../pi-07-packages-mcp/index.md) 与 [第 9 篇](../pi-09-extensions-advanced/index.md)）。
- **`pi.getSettings()`**：返回合并了全局设置、项目设置与覆写参数后的当前生效配置副本。

---

## 动手试一试

现在把本篇学到的核心知识串起来，亲手打造一个实用且零编译的 **「研发安全护栏」扩展（`safe-guard.ts`）**，一次性演练 5 大能力：CLI 标志、事件拦截、自定义工具（含 `StringEnum` 与 `pi.exec`）、斜杠命令与 `/reload` 热重载。

### 第 1 步：创建扩展文件

在全局扩展目录新建 `~/.pi/agent/extensions/safe-guard.ts`：

```typescript
import { type ExtensionAPI, isToolCallEventType } from "@earendil-works/pi-coding-agent";
import { StringEnum } from "@earendil-works/pi-ai";
import { Type } from "typebox";

export default function (pi: ExtensionAPI) {
  let strictMode = false;
  let blockedCount = 0;

  // 1. 注册自定义 CLI 标志：pi --strict-guard
  pi.registerFlag("strict-guard", {
    description: "Block writes to sensitive files without prompting",
    type: "boolean",
    default: false,
  });

  // 2. 在 session_start 读取真实 CLI 标志并刷新状态栏
  pi.on("session_start", (_event, ctx) => {
    strictMode = Boolean(pi.getFlag("strict-guard"));
    ctx.ui.setStatus("safe-guard", strictMode ? "guard: STRICT" : "guard: normal");
  });

  // 3. 在 tool_call 拦截敏感写入与危险 Shell 命令
  pi.on("tool_call", async (event, ctx) => {
    if (isToolCallEventType("write", event) || isToolCallEventType("edit", event)) {
      if (event.input.path.endsWith(".env") || event.input.path.includes("node_modules/")) {
        if (strictMode || !ctx.hasUI) {
          blockedCount += 1;
          return { block: true, reason: `Protected path blocked: ${event.input.path}` };
        }
        const ok = await ctx.ui.confirm("Protected Path", `Allow modifying ${event.input.path}?`);
        if (!ok) {
          blockedCount += 1;
          return { block: true, reason: "Modification declined by user" };
        }
      }
    }

    if (isToolCallEventType("bash", event) && /\brm\s+-rf\b/.test(event.input.command)) {
      if (!ctx.hasUI) {
        blockedCount += 1;
        return { block: true, reason: "rm -rf blocked in headless mode", terminate: true };
      }
      const ok = await ctx.ui.confirm("Dangerous Command", `Allow: ${event.input.command}?`);
      if (!ok) {
        blockedCount += 1;
        return { block: true, reason: "Dangerous command blocked by user" };
      }
    }
  });

  // 4. 注册一个自定义工具：用无 Shell 的 pi.exec 检查 Git 工作区状态
  pi.registerTool({
    name: "check_git_clean",
    label: "Check Git Clean",
    description: "Check whether the current git working tree has uncommitted changes",
    promptSnippet: "Inspect git working tree cleanliness",
    promptGuidelines: ["Use check_git_clean before destructive refactors to verify workspace state."],
    parameters: Type.Object({
      scope: StringEnum(["summary", "full"] as const),
    }),
    async execute(_toolCallId, params, signal, _onUpdate, ctx) {
      const args = params.scope === "summary" ? ["status", "--short"] : ["status"];
      const res = await pi.exec("git", args, { cwd: ctx.cwd, signal, timeout: 5000 });
      const text = res.code === 0
        ? (res.stdout.trim() || "Working tree is clean.")
        : `git status failed (code ${res.code}): ${res.stderr.trim()}`;
      return {
        content: [{ type: "text", text }],
        details: { exitCode: res.code, scope: params.scope },
      };
    },
  });

  // 5. 注册斜杠命令 /guard-status 查看拦截统计
  pi.registerCommand("guard-status", {
    description: "Show Safe Guard status and blocked call count",
    handler: async (_args, ctx) => {
      const modelName = ctx.model ? `${ctx.model.provider}/${ctx.model.id}` : "none";
      ctx.ui.notify(
        `Mode: ${strictMode ? "STRICT" : "normal"} | Blocked: ${blockedCount} | Model: ${modelName}`,
        "info",
      );
    },
  });
}
```

### 第 2 步：启动并验证各项能力

1. 带自定义标志启动 Pi：

```bash
pi --strict-guard
```

2. 观察底部状态栏是否出现 `guard: STRICT`，输入 `/guard-status` 查看通知回显；
3. 让 Pi 执行一次测试提问：*“请先调用 `check_git_clean` 工具以 `summary` 模式检查当前目录状态，然后尝试往 `.env` 写一行测试配置。”*——你会看到 `check_git_clean` 顺利运行，而写入 `.env` 的调用会被 `tool_call` 精准拦下；
4. 试着把状态栏文字改为 `"guard: ACTIVE"` 保存文件，直接在 Pi 中输入 `/reload`，感受零编译热重载的流畅体验！

---

## 小结与下一步

本篇为你搭起了 Pi 扩展开发的完整骨架：

- **运行机制**：通过 `jiti` 零编译加载默认导出的同步/异步工厂函数，牢记“不在工厂中启动长生命周期资源，推迟到 `session_start` 并在 `session_shutdown` 幂等清理”；
- **事件体系**：吃透了 Startup、Resource、Session、Agent、Model、Tool、User Bash、Input 共 8 大类事件与 6 种处理器组合模式，尤其分清了 `agent_end` 与 `agent_settled`、`context` 与 `context_with_system`、`before_agent_start` 缓存优化以及 `tool_call` / `tool_result` 的精准拦截；
- **上下文与 API**：掌握了 `ExtensionContext` 与 `ExtensionCommandContext` 的权限边界、`withSession` / `ctx.reload()` 的旧闭包避坑守则，以及 `ExtensionAPI` 全量方法的适用场景。

手握这套核心武器后，下一篇我们将正式进入**扩展开发进阶实战**：学习如何让扩展状态完美适配会话树分叉（State Management）、深入掌控自定义工具暴露策略与工具互调、手搓交互式 TUI 组件与自定义编辑器，以及完整驾驭自定义 Provider 与虚拟模型路由！

---

**系列导航**：← 上一篇：[第 7 篇：连接整个生态——Pi 包管理与 MCP 服务器实战](../pi-07-packages-mcp/index.md) · [返回第 1 篇：总路线图](../pi-01-quickstart/index.md) · 下一篇 → [第 9 篇：扩展进阶——自定义工具、TUI 组件与虚拟模型路由](../pi-09-extensions-advanced/index.md)
