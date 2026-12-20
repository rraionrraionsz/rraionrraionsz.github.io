---
title: Pi 指南 09：扩展进阶——自定义工具、TUI 组件与虚拟模型路由
description: 掌握 Pi 扩展的四大高阶能力：树状分支状态持久化、自定义与远程工具开发、pi-tui 终端组件与浮层 UI，以及自定义模型供应商与虚拟模型动态路由。
section: 博客
cover: covers/pi-09-extensions-advanced.webp
order: 9
updated: "2026-12-20"
in_collection: pi-guide
stage: 扩展开发
---

# Pi 指南 09：扩展进阶——自定义工具、TUI 组件与虚拟模型路由

2026 年 12 月 20 日 · Rraion · 《Pi 终端 AI 智能体完全指南》第 9 / 12 篇

> **本篇定位**：承接 [第 8 篇：扩展开发入门](../pi-08-extensions-core/index.md)，完整覆盖 Pi 扩展的四大进阶工程能力——分支感知的状态持久化、自定义与远程代理工具、`@earendil-works/pi-tui` 终端 UI 组件体系，以及自定义模型供应商（Custom Provider）与虚拟模型动态路由（Virtual Models）。
>
> **对应官方文档**：[Extensions（下篇）](https://docs.pi.dev/latest/extensions) · [Terminal UI](https://docs.pi.dev/latest/tui) · [Custom Providers](https://docs.pi.dev/latest/custom-provider) · [Virtual Models](https://docs.pi.dev/latest/virtual-models)
>
> **系列导航**：[上一篇：第 8 篇 扩展开发入门](../pi-08-extensions-core/index.md) · [返回第 1 篇总路线图](../pi-01-quickstart/index.md) · [下一篇：第 10 篇 自动化、SDK 与 Codemode](../pi-10-automation-sdk/index.md)

---

## 本篇导读

如果说上一篇教你学会了如何给 Pi 装上「监听雷达」和「拦截阀门」（事件钩子、上下文与基础 `ExtensionAPI`），那么这一篇要做的，就是亲手给 Pi **造器官、换外壳、接神经**：

- **造记忆（状态持久化）**：就像 Git 切分支时工作区必须跟着切换一样，当用户在 Pi 里用 `/tree` 跳转历史分支、用 `/fork` 分叉会话时，扩展的内部状态不能还傻傻地停留在废弃分支的内存里。
- **造双手（自定义工具与远程代理）**：不只是让模型多一个工具调用，还要能优雅地防止并发写文件互相覆盖、自动截断海量输出避免撑爆上下文、透明接管内置 `read`/`bash` 转发到 SSH 或容器里执行，甚至像搭乐高一样用工具编排工具。
- **造交互界面（TUI 组件系统）**：从 3 行代码的确认弹窗、带倒计时的审批框，到自定义 Vim 编辑器、带 `#issue` 联想的补全器，再到全屏交互面板和悬浮 Overlay 模态窗口，全部融入 Pi 原生主题与按键体系。
- **造大脑调度器（自定义供应商与虚拟模型路由）**：把私有企业网关、OAuth 登录、图片/分类器混合模型甚至自研流式协议无缝接入 Pi；再通过「虚拟模型」给不同难度的任务自动选型——简单提问走小模型省钱，复杂规划切大模型保质量，而用户只需选中一个 `auto` 模型即可。

学完本篇后，你将能够独立开发出工业级的 Pi 扩展与团队内部平台插件。

---

## 一、状态持久化：让扩展状态与会话树严格对齐

新手写带状态的 Pi 扩展时，最容易踩的坑就是把状态直接存在扩展闭包的内存变量里（比如 `let items: string[] = []`）。在单线聊天里它看起来一切正常，可一旦用户执行了 `/tree` 回到十轮之前重新探索，或者 `/fork` 分叉出一条新会话、`/reload` 重载扩展，内存里的变量就会和当前会话分支彻底脱节——你会在分支 B 里看到分支 A 遗留的「幽灵数据」。

Pi 给出的最佳实践非常优雅：**把状态快照写进会话树本身，并在切换或启动时从当前活跃分支重新回放重建。**

具体有两种持久化载体：

1. **工具结果的 `details` 字段（推荐给有状态工具）**：每次工具执行返回结果时，把最新状态放进 `details`。这样状态天然绑定在会话树的每一次工具调用节点上，分支跳转、分叉、重启都能精确还原到该节点的历史快照。
2. **`pi.appendEntry(customType, data)`（适合不进入模型上下文的持久数据）**：写入一条类型为 `"custom"` 的自定义条目，既能随会话树持久化，又不会占用 LLM 的上下文 Token；配合 `pi.registerEntryRenderer()` 还可以在终端聊天流里渲染成专属卡片。

重建状态时务必牢记一条铁律：**遍历 `ctx.sessionManager.getBranch()`，而不是 `getEntries()`**。因为 `getEntries()` 包含所有被放弃的历史分支，只有 `getBranch()` 才代表当前活跃路径。

同时，你需要监听两个关键事件来触发重建：

- **`session_start`**：覆盖首次启动（`startup`）、热重载（`reload`）、新建会话（`new`）、恢复会话（`resume`）以及分叉/克隆会话（`fork`）。因为当用户执行 `/fork`、`/clone`、`/new` 或 `/resume` 时，Pi 会先向旧扩展实例发出 `session_shutdown`，重新绑定新会话后再触发 `session_start`（并带上对应的 `event.reason`）。
- **`session_tree`**：覆盖同一会话内使用 `/tree` 切换活跃分支的场景（此时扩展实例不会重建，必须主动同步状态）。

下面是一份完整的分支感知状态管理模板：

```typescript
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

export default function (pi: ExtensionAPI) {
  let items: string[] = [];

  // 仅从当前活跃分支重建状态，避免读到废弃分支的历史数据
  const reconstruct = (ctx: ExtensionContext) => {
    items = [];
    for (const entry of ctx.sessionManager.getBranch()) {
      if (entry.type === "message" && entry.message.role === "toolResult") {
        if (entry.message.toolName === "my_tool") {
          items = (entry.message.details as { items?: string[] } | undefined)?.items ?? [];
        }
      }
      // 如果状态是通过 pi.appendEntry("my-state", data) 写入的，同样在 getBranch() 中恢复：
      if (entry.type === "custom" && entry.customType === "my-state") {
        const data = entry.data as { items?: string[] } | undefined;
        if (data?.items) items = [...data.items];
      }
    }
  };

  // 启动、重载、/new、/resume、/fork 与 /clone 后都会触发 session_start
  pi.on("session_start", async (_event, ctx) => reconstruct(ctx));
  // 同一会话内通过 /tree 切换分支时触发 session_tree
  pi.on("session_tree", async (_event, ctx) => reconstruct(ctx));

  pi.registerTool({
    name: "my_tool",
    label: "My Tool",
    description: "Add an item to the branch-aware list",
    parameters: Type.Object({ text: Type.String() }),
    async execute(_toolCallId, params) {
      items.push(params.text);
      return {
        content: [{ type: "text", text: `Added: ${params.text}` }],
        // 将快照拷贝存入 details，供后续分支重建使用
        details: { items: [...items] },
      };
    },
  });
}
```

> **提示**：如果你还需要在 `/fork` 或 `/clone` 发生**之前**拦截或做额外确认，可以配合 `session_before_fork` 事件（详见 [第 8 篇](../pi-08-extensions-core/index.md)）；而真正负责把内存状态对齐到新分支的逻辑，统一放在 `session_start` + `session_tree` 即可覆盖全部会话变更路径。

---

## 二、自定义工具深度指南：从并发安全到远程代理与编排

调用 `pi.registerTool()` 可以向模型注册新能力。不过，一个能放进生产环境放心跑的自定义工具，远不止写个 `execute()` 函数那么简单——你需要处理系统提示词注入、并发修改冲突、旧会话参数兼容、大输出截断、远程沙箱代理、动态按需加载和工具间编排。下面我们逐层拆解。

### 2.1 工具定义、系统提示词注入与并发写安全

#### 让系统提示词准确认识你的工具

注册工具时有两个专门面向默认系统提示词的可选字段：

- **`promptSnippet`**：简短的一行介绍，会插入默认系统提示词的 `<tools>` 段落。如果省略，该工具仍会通过 Tool Schema 发给模型，但不会出现在 `<tools>` 概览列表中。
- **`promptGuidelines`**：字符串数组，会被添加到默认系统提示词的 `<rules>` 段落中，且**仅在该工具处于激活状态时生效**（例如被 `pi.setActiveTools([...])` 启用时）。

> **避坑要点**：`promptGuidelines` 中的每条规则都会被**扁平地**追加到 `<rules>` 列表，Pi 不会自动在前面加上工具名分组。因此**切勿**写 `"Use this tool when..."`——模型根本分不清 `"this"` 指的是哪个工具！务必显式写出工具名，例如 `"Use my_tool for todo planning..."`。

#### 并发写文件保护：`withFileMutationQueue()`

在同一轮助手回复中，模型可能一次性发出多个工具调用，而 Pi **默认并行执行**它们。想象一下这个竞态事故：你的自定义工具正在改 `foo.ts`，同时模型又调用了内置 `edit` 修改 `foo.ts`。如果不加排队机制，两个工具会同时读到旧文件内容，各自算出新版本，后落盘的那一方直接把先落盘的改动覆盖掉。

解决方案是使用 `@earendil-works/pi-coding-agent` 导出的 `withFileMutationQueue()`，让自定义工具加入与内置 `edit`、`write` 共享的**按文件串行队列**：

1. **必须传入解析后的绝对路径**（用 `resolve(ctx.cwd, params.path)`），不要传用户原始相对路径。对于已存在的文件，该函数内部会通过 `realpath()` 规范化路径，确保指向同一文件的软链接别名共享同一个队列；对于尚未创建的新文件，则会回退到解析后的绝对路径。
2. **包住完整的「读-改-写」临界区**，而不只是最后的 `writeFile`。

```typescript
import { withFileMutationQueue } from "@earendil-works/pi-coding-agent";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
  const absolutePath = resolve(ctx.cwd, params.path);

  return withFileMutationQueue(absolutePath, async () => {
    await mkdir(dirname(absolutePath), { recursive: true });
    const current = await readFile(absolutePath, "utf8");
    const next = current.replace(params.oldText, params.newText);
    await writeFile(absolutePath, next, "utf8");

    return {
      content: [{ type: "text", text: `Updated ${params.path}` }],
      details: {},
    };
  });
}
```

#### 参数 Schema、兼容性转换与工具定义全貌

参数校验基于 TypeBox。定义枚举参数时，优先使用 `@earendil-works/pi-ai` 提供的 `StringEnum`——它会生成纯正的标准 JSON `enum` Schema，兼容所有主流大模型供应商。如果要先将工具定义赋给变量再传给 `pi.registerTool()`，请用 `defineTool()` 包裹以保留 TypeScript 的参数类型推导。

如果你的工具迭代升级、改变了参数结构，又希望恢复旧会话时历史记录里的旧参数依然能正常运行，千万不要把废弃字段塞回公开 `parameters` 里污染给模型看的 Schema。正确做法是定义可选的 **`prepareArguments(args)`** 钩子——它在 Schema 校验和 `execute()` **之前**运行，负责把旧入参形状归一化成新 Schema：

```typescript
import { StringEnum } from "@earendil-works/pi-ai";
import { type Static, Type } from "typebox";

const editSchema = Type.Object({
  path: Type.String(),
  mode: Type.Optional(StringEnum(["replace", "append"] as const)),
  edits: Type.Array(
    Type.Object({
      oldText: Type.String(),
      newText: Type.String(),
    }),
  ),
});
type EditInput = Static<typeof editSchema>;

pi.registerTool({
  name: "smart_edit",
  label: "Smart Edit",
  description: "Edit a single file using exact text replacement",
  promptSnippet: "Apply exact text replacements to a project file",
  promptGuidelines: [
    "Use smart_edit when applying batched exact replacements to a single file.",
  ],
  parameters: editSchema,
  prepareArguments(args) {
    // 兼容旧会话中顶层的 oldText / newText 字段，之后仍会执行严格 Schema 校验
    const input = (args ?? {}) as Partial<EditInput> & { oldText?: unknown; newText?: unknown };
    if (typeof input.oldText !== "string" || typeof input.newText !== "string") {
      return args as EditInput;
    }
    const { oldText, newText, ...rest } = input;
    return { ...rest, edits: [...(input.edits ?? []), { oldText, newText }] } as EditInput;
  },
  async execute(toolCallId, params, signal, onUpdate, ctx) {
    if (signal?.aborted) {
      return { content: [{ type: "text", text: "Cancelled" }], details: {} };
    }

    // 流式进度更新同样需要同时提供 content 和 details
    onUpdate?.({
      content: [{ type: "text", text: `Applying ${params.edits.length} edit(s)...` }],
      details: { applied: 0 },
    });

    const result = await pi.exec("git", ["status", "--short"], { signal });

    return {
      content: [{ type: "text", text: "Done" }], // 发送给 LLM 的文本/图片内容
      details: { applied: params.edits.length, status: result.stdout }, // 供渲染器与状态重建使用
      // usage: nestedModelResponse.usage,        // 可选：透传内部嵌套 LLM 调用的用量
      // terminate: true,                         // 可选：批内所有终态工具都为 true 时跳过后续 LLM 调用
    };
  },
});
```

### 2.2 返回值契约、结构化输出与提前终止

在实现 `execute()` 时，有六项关键语义必须拿捏准确：

1. **必备字段与类型一致**：每一次返回结果（包括传给 `onUpdate` 的中间态结果）都必须包含面向模型的 `content` 和面向渲染/状态的 `details`。如果不需要存储细节，显式写 `details: undefined`；同一工具的所有返回值里 `details` 的 TypeScript 类型必须保持一致。
2. **嵌套 LLM 用量记账（`usage`）**：如果你的工具内部自己调用了大模型，把合并后的 `Usage` 对象通过 `usage` 字段返回。Pi 会将其持久化到工具结果条目，并计入底部状态栏、`/session` 费用汇总以及 RPC 会话统计；`tool_result` 事件处理器也能检查或替换该字段。
3. **报错信号（`throw` vs `isError: true`）**：想向模型声明工具执行失败，只有两种方式——**直接抛出异常**，或者**返回带 `isError: true` 的结果对象**（其他普通返回值绝不会触发错误标记）。两者的区别在于：返回 `isError: true` 可以同时保留 `details` 和 `structuredContent`，方便自定义渲染器展示丰富的错误卡片，或供脚本解析结构化错误信息。
4. **结构化输出（`outputSchema` + `structuredContent`）**：当工具产出的是结构化数据时，声明 `outputSchema` 并在返回值里附上符合该 Schema 的 `structuredContent`。LLM 依然接收 `content` 文本，而像 Codemode 脚本这类程序化调用方则会直接拿到强类型的 `structuredContent`（未声明 `outputSchema` 的工具向脚本透传纯文本 `content`）。搭配 `isError: true` 即可在报错时依然向脚本传递结构化错误数据。
5. **提前终止本轮循环（`terminate: true`）**：返回 `terminate: true` 会提示 Pi 在当前工具批次完成后**跳过自动追问 LLM 的下一轮调用**。注意，只有当该批次中**每一个最终完成的工具结果**都返回了 `terminate: true` 时才会生效。典型场景是「最终结构化输出工具」（见官方示例 `structured-output.ts`），模型一旦调用完交付工具就直接结束本轮任务。
6. **串行执行模式（`executionMode: "sequential"`）**：如果工具依赖共享可变内存状态，或者需要独占终端 UI 交互（例如井字棋小游戏 `tic-tac-toe.ts`），设置 `executionMode: "sequential"`，避免它与同一轮的其他工具并发执行。

下表汇总了 `pi.registerTool()` 的其余高阶定义字段：

| 字段 | 作用 |
|---|---|
| `defaultActive` | 设为 `false` 时注册后默认不激活；可通过 `--tools`、`defaultTools` 设置或 `pi.setActiveTools()` 按需启用 |
| `exposure`、`namespace`、`annotations`、`reachesTools`、`prepareLoadout`、`directCallError` | 控制模型与其他工具如何发现、调用或编排该工具，详见下文 2.6 节 |
| `renderShell`、`renderCall`、`renderResult` | 自定义工具在 TUI 和 HTML 导出中的渲染表现，详见下文 2.5 节 |
| `constrainedSampling` | 可选的供应商侧受限采样请求，用于约束该工具的生成参数 |

### 2.3 覆盖内置工具与远程执行代理

#### 零警告覆盖内置工具

Pi 的全部内置工具（`read`、`bash`、`powershell`、`edit`、`write`、`grep`、`find`、`ls`）都可以通过**注册同名自定义工具**直接替换，不会产生任何冲突警告：

```bash
# 用扩展里的 read 替换内置 read（例如加上审计日志与访问控制）
pi -e ./tool-override.ts

# 或者完全禁用所有内置工具，仅保留扩展工具
pi --no-builtin-tools -e ./my-extension.ts
```

覆盖内置工具时请牢记三条规则：

- **渲染槽位按需继承**：执行逻辑与渲染逻辑完全解耦。如果你的同名覆盖工具省略了 `renderCall`，会自动继承内置 `renderCall`；省略了 `renderResult`，会自动继承内置 `renderResult`；两者都省略，就直接沿用整套内置 UI（语法高亮、Diff 高亮等）。你完全可以只给 `read` 包一层权限检查，一行 UI 代码都不用重写。
- **提示词元数据不继承**：`promptSnippet` 和 `promptGuidelines` 不会从内置工具自动继承。如果你想保留原有的系统提示词指导，需要显式定义它们，或者直接用 `create*ToolDefinition()` 工厂函数（例如 `createReadToolDefinition()`）生成带完整提示词片段的定义再做包装。
- **返回值与 `details` 结构必须严格一致**：Pi 的内置 UI 渲染器和会话追踪逻辑强依赖内置工具的 `details` 类型（如 `ReadToolDetails`、`BashToolDetails`、`PowerShellToolDetails`、`GrepToolDetails`、`FindToolDetails`、`LsToolDetails` 等），具体结构可参考 [Pi 源码 `packages/coding-agent/src/core/tools/`](https://github.com/earendil-works/pi/tree/main/packages/coding-agent/src/core/tools)。

#### 远程与沙箱执行代理（Pluggable Operations）

如果你想让 Pi 跑在本机，但文件读写与命令执行全部代理到 SSH 远端服务器、Docker 容器或微虚拟机（如 [第 4 篇](../pi-04-security-isolation/index.md) 介绍的 Gondolin），根本不需要从零重写工具解析、行号切片和截断逻辑。

Pi 的内置工具工厂提供了完整的可插拔底层操作接口：**`ReadOperations`、`WriteOperations`、`EditOperations`、`BashOperations`、`PowerShellOperations`、`LsOperations`、`GrepOperations`、`FindOperations`**。你可以在运行时按需切换本地与远程实现：

```typescript
import { createReadTool, type ReadOperations } from "@earendil-works/pi-coding-agent";

const localRead = createReadTool(cwd);

pi.registerTool({
  ...localRead,
  async execute(id, params, signal, onUpdate, _ctx) {
    const ssh = getSshConfig();
    if (ssh) {
      const operations: ReadOperations = {
        readFile: (path) => sshReadBuffer(ssh, path), // 必须返回 Buffer
        access: (path) => sshExec(ssh, `test -r ${path}`).then(() => {}),
      };
      return createReadTool(cwd, { operations }).execute(id, params, signal, onUpdate);
    }
    return localRead.execute(id, params, signal, onUpdate);
  },
});
```

使用远程操作接口时，有五个极具工程价值的细节需要注意：

1. **大文件流式读取（`ReadOperations.createReadStream`）**：这是可选方法，只要返回一个分块异步可迭代对象（如 Node `Readable`），`read` 工具就只在内存里保留当前展示的行，配合 `offset`/`limit` 轻松读取大文件；未提供该方法时，`read` 会通过 `readFile` 把整个文件一次性读入内存。
2. **路径拼写容错与 `ENOENT` 语义**：模型偶尔会写错特殊字符路径（比如把 macOS 截图文件名里的窄不换行空格 `U+202F` 写成普通空格，或者把 `U+00A0`、`U+3000`、组合重音符、弯引号写错）。`read`、`edit`、`ls`、`grep`、`find` 在原始路径找不到目标时会自动尝试这些常见变体（`write` 绝不尝试）。使用自定义 `operations` 时，工具靠 `exists` 返回 `false`（`ls`/`find`），或靠 `access`（`read`/`edit`）、`isDirectory`（`grep`）抛出 `code === "ENOENT"` 的错误来判断「路径不存在」；一旦遇到其他错误（包括 `ENOTDIR`），就会立即终止回退并按当前拼写报错。因此上面示例中简单的 `test -r` 对「文件不存在」和「无权限」一视同仁失败，不会触发路径变体回退；本地默认模式则使用 `lstat`，使目录和悬空软链接也能按原名命中。
3. **`GrepOperations` 的边界**：`GrepOperations` 仅覆盖目录校验，`grep` 依然会调用本机 `rg`（ripgrep）。要在远端执行搜索，需像 `gondolin/` 示例那样直接覆盖 `grep` 的 `execute()`。
4. **`user_bash` 复用本地 Shell 后端**：监听 `user_bash` 事件时，可直接调用 `createLocalBashOperations()` 或 `createLocalPowerShellOperations()`，复用 Pi 自身的本地进程启动、Shell 解析和进程树终止逻辑，不必重复造轮子。
5. **Shell 启动钩子（`spawnHook`）与会话环境变量**：`createBashTool()` 与 `createPowerShellTool()` 支持 `spawnHook`，可在命令执行前动态改写 `command`、`cwd` 和 `env`；并且默认会在 `spawnHook` **之前**注入五个当前会话环境变量——`PI_SESSION_ID`、`PI_SESSION_FILE`、`PI_PROVIDER`、`PI_MODEL`、`PI_REASONING_LEVEL`（详细语义见 [第 6 篇：环境变量](../pi-06-customization/index.md)）。只要在 `spawnHook` 里用 `{ ...env, ... }` 展开即可保留它们；若不需要注入，设置 `exposeSessionEnvironment: false` 即可关闭：

```typescript
import { createBashTool } from "@earendil-works/pi-coding-agent";

const bashTool = createBashTool(cwd, {
  spawnHook: ({ command, cwd, env }) => ({
    command: `source ~/.profile\n${command}`,
    cwd: `/mnt/sandbox${cwd}`,
    env: { ...env, CI: "1" },
  }),
  // 如需禁止向子进程暴露 PI_SESSION_ID 等会话变量：
  // exposeSessionEnvironment: false,
});
```

### 2.4 输出截断规范与多工具协同

#### 铁律：工具输出必须截断

一条失控的 `cat` 或海量日志返回，轻则劣化模型推理质量，重则直接触发上下文溢出（Context Overflow）或压缩失败。Pi 内置的默认截断红线是 **50KB（约 10k Tokens）或 2000 行，先到先截**。

`@earendil-works/pi-coding-agent` 直接导出了一整套截断工具函数，千万不要自己用 `.slice()` 蛮干：

- `truncateHead(text, options)`：保留**开头** N 行 / 字节——适合文件读取、搜索结果等「前面更重要」的场景。
- `truncateTail(text, options)`：保留**末尾** N 行 / 字节——适合构建日志、命令执行输出等「结尾报错最关键」的场景。
- `truncateLine(line, maxChars)`：单行按字符数截断，返回 `{ text, wasTruncated }`。
- `formatSize(bytes)`：格式化可读体积（如 `"50KB"`、`"1.5MB"`）。
- `DEFAULT_MAX_BYTES`（`50KB`）与 `DEFAULT_MAX_LINES`（`2000`）。

最佳实践模式：**截断输出 -> 将完整原文写入临时文件 -> 在返回文本尾部明确告知模型截断行数、体积和临时文件路径 -> 在工具 `description` 中写明截断上限**：

```typescript
import {
  truncateHead,
  formatSize,
  DEFAULT_MAX_BYTES,
  DEFAULT_MAX_LINES,
} from "@earendil-works/pi-coding-agent";

async execute(toolCallId, params, signal, onUpdate, ctx) {
  const output = await runCommand();

  const truncation = truncateHead(output, {
    maxLines: DEFAULT_MAX_LINES,
    maxBytes: DEFAULT_MAX_BYTES,
  });

  let result = truncation.content;
  if (truncation.truncated) {
    const tempFile = writeTempFile(output);
    result += `\n\n[Output truncated: ${truncation.outputLines} of ${truncation.totalLines} lines`;
    result += ` (${formatSize(truncation.outputBytes)} of ${formatSize(truncation.totalBytes)}).`;
    result += ` Full output saved to: ${tempFile}]`;
  }

  return { content: [{ type: "text", text: result }], details: { truncation } };
}
```

#### 多工具共享资源与退出清理

单个扩展可以注册一组共享底层资源（如数据库连接、常驻子进程）的工具，并在 `session_shutdown` 里统一释放资源：

```typescript
export default function (pi: ExtensionAPI) {
  let connection: DbConnection | null = null;

  pi.registerTool({ name: "db_connect", /* ... */ });
  pi.registerTool({ name: "db_query", /* ... */ });
  pi.registerTool({ name: "db_close", /* ... */ });

  pi.on("session_shutdown", async () => {
    await connection?.close();
    connection = null;
  });
}
```

### 2.5 自定义工具渲染与快捷键提示

通过 `renderCall` 和 `renderResult`，你可以完全掌控工具调用在终端 TUI 和 **HTML 导出**里的展示样式。两者都必须返回一个 `@earendil-works/pi-tui` 的 `Component` 实例（如果某个槽位有意不显示内容，返回一个空的 `Container` 即可）。

默认情况下，Pi 会用一个 `Box` 包裹工具输出，自动处理背景色和由 `outputPad` 设置控制的水平内边距。如果你希望彻底掌控边框与背景（例如大型预览框，希望工具执行完成后画面依然稳如泰山不跳动），可以设置 **`renderShell: "self"`**——此时工具需要自己应用 `context.outputPad`、背景与边框。

`renderCall(args, theme, context)` 与 `renderResult(result, options, theme, context)` 接收的 `context` 包含丰富的行级上下文：

- `args`：当前工具调用的参数对象（在 `renderResult` 里直接读 `context.args`，不要重复往 `context.state` 拷贝）。
- `state`：同一工具行内 `renderCall` 与 `renderResult` 共享的局部状态对象。
- `lastComponent`：该槽位上一次返回的组件实例——如果可以直接原地更新（如 `Text.setText()`），复用它能显著减少分配与抖动。
- `invalidate()`：请求重绘当前工具行。
- 运行状态字段：`toolCallId`、`cwd`、`executionStarted`、`argsComplete`、`isPartial`、`expanded`、`showImages`、`isError`、`durationMs`（执行完成后填充耗时毫秒数，运行中为 `undefined`）、`outputPad`。
- 快捷键格式化方法：`keyText(id)`、`keyHint(id, description)`。

```typescript
import { Text } from "@earendil-works/pi-tui";

pi.registerTool({
  name: "my_tool",
  label: "My Tool",
  description: "Manage checklist items",
  parameters: myToolSchema,
  async execute() { /* ... */ },

  renderCall(args, theme, context) {
    // 复用上一次的 Text 组件实例，减少重绘开销
    const text = (context.lastComponent as Text | undefined) ?? new Text("", 0, 0);
    let content = theme.fg("toolTitle", theme.bold("my_tool "));
    content += theme.fg("muted", args.action);
    if (args.text) content += " " + theme.fg("dim", `"${args.text}"`);
    text.setText(content);
    return text;
  },

  renderResult(result, { expanded, isPartial }, theme, context) {
    if (isPartial) {
      return new Text(theme.fg("warning", "Processing..."), 0, 0);
    }
    if (result.details?.error) {
      return new Text(theme.fg("error", `Error: ${result.details.error}`), 0, 0);
    }

    let text = theme.fg("success", "✓ Done");
    if (expanded && result.details?.items) {
      for (const item of result.details.items) {
        text += "\n  " + theme.fg("dim", item);
      }
    } else if (!expanded) {
      // 动态反映用户实际配置的快捷键（如 Ctrl+O）
      text += ` (${context.keyHint("app.tools.expand", "to expand")})`;
    }
    return new Text(text, 0, 0);
  },
});
```

#### 为什么必须用 `context.keyHint()` 而非直接导入？

这是一条非常容易忽略的坑：**在工具渲染器（`context.keyHint` / `context.keyText`）以及消息/条目渲染器（`options.keyHint` / `options.keyText`）里，务必使用上下文注入的方法，不要从 `@earendil-works/pi-coding-agent` 直接导入它们！**

原因是扩展可能从自身的 `node_modules` 解析出一份独立的 `@earendil-works/pi-coding-agent` 副本，该副本看不到主进程 Pi 的用户快捷键配置，导致所有 `app.*` ID 全部格式化成空字符串 `""`。（只有格式化字面按键的 `rawKeyHint(key, description)` 可以安全导入。）同理，自定义编辑器与 `ctx.ui.custom()` 也必须使用回调注入的 `keybindings: KeybindingsManager`，不要调用全局 `getKeybindings()` 或 `setKeybindings()`。

Pi 的快捷键 ID 分为两个命名空间（完整默认映射见 [第 2 篇：快捷键大全](../pi-02-daily-usage/index.md)）：

- **`app.*`**：Coding Agent 应用级动作，如 `app.tools.expand`、`app.editor.external`、`app.session.rename`。
- **`tui.*`**：共享 TUI 组件级动作，如 `tui.select.confirm`、`tui.select.cancel`、`tui.input.tab`。

**工具渲染最佳实践与兜底机制**：

- 默认使用 `new Text(content, 0, 0)`（水平/垂直 padding 设为 0），交给外层默认 `Box` 处理内边距；多行内容直接用 `\n`。
- 始终处理 `isPartial` 流式态与 `expanded` 展开态，默认视图保持紧凑。
- 只在默认方框确实碍事时才启用 `renderShell: "self"`。
- 若省略某个槽位渲染器，或渲染器内部抛出异常，Pi 会自动降级：`renderCall` 显示工具名称，`renderResult` 显示 `content` 原始文本，不会拖垮界面。

### 2.6 动态按需加载与 Tool Exposure 可见性体系

当你的扩展或企业平台接入了上百个工具时，如果把所有 Tool Schema 一股脑塞进首轮系统提示词，不仅白白烧掉数万 Token，还会严重分散模型的工具选择注意力。Pi 提供了**动态按需加载**与**精细化 Tool Exposure 体系**来解决这一难题。

#### 动态加载生命周期

1. 启动时用 `pi.registerTool()` 注册全部工具，但把按需搜索的工具标记为 `defaultActive: false`（它们会出现在 `pi.getAllTools()` 中，但暂不发送给模型）。
2. 保持检索入口工具（例如 `search_tools`）处于激活态。
3. 当模型调用检索工具时，在 `execute()` 里调用 `pi.setActiveTools([...])` 动态扩容激活列表（未知工具名与 `hidden` 工具会被忽略）。

在底层，Pi 会把初始提示词与工具清单保存在会话记录的首条系统消息里，之后每次工具集变化时，在下一轮请求前追加工具与提示词增量（delta）；对于不支持中途增量的供应商，Pi 会下发一份完整的会话检查点（checkpoint），这可能会让之前的 Prompt Cache 前缀失效。

如果不想自己手写检索逻辑，Pi 已经内置了 `tool_search` 工具——只需将工具注册为 `exposure: "deferred"` 即可被它自动发现并激活。下面展示手写一个轻量关键词检索加载器的完整示例：

```typescript
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

const SEARCHABLE_TOOL_NAMES = new Set(["lookup_weather", "search_issues"]);

export default function (pi: ExtensionAPI) {
  pi.registerTool({
    name: "lookup_weather",
    label: "Lookup Weather",
    defaultActive: false,
    description: "Look up the current weather for a city",
    parameters: Type.Object({ city: Type.String() }),
    async execute(_id, params) {
      return { content: [{ type: "text", text: `Weather for ${params.city}: sunny` }], details: {} };
    },
  });

  pi.registerTool({
    name: "search_issues",
    label: "Search Issues",
    defaultActive: false,
    description: "Search project issues by keyword",
    parameters: Type.Object({ query: Type.String() }),
    async execute(_id, params) {
      return { content: [{ type: "text", text: `No open issues matching ${params.query}` }], details: {} };
    },
  });

  pi.registerTool({
    name: "search_tools",
    label: "Search Tools",
    description: "Search for and enable tools relevant to a task",
    promptSnippet: "Search for additional tools when the active tools cannot perform the task",
    promptGuidelines: [
      "Use search_tools when a task requires a capability that is not currently available.",
    ],
    parameters: Type.Object({
      query: Type.String({ description: "Capability or task to search for" }),
      limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 10 })),
    }),
    async execute(_id, params) {
      const terms = params.query.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
      const matches = pi.getAllTools()
        .filter((tool) => SEARCHABLE_TOOL_NAMES.has(tool.name))
        .map((tool) => ({
          tool,
          score: terms.reduce(
            (score, term) =>
              score + (`${tool.name} ${tool.description}`.toLowerCase().includes(term) ? 1 : 0),
            0,
          ),
        }))
        .filter((m) => m.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, params.limit ?? 3)
        .map((m) => m.tool.name);

      if (matches.length === 0) {
        return {
          content: [{ type: "text", text: `No tools found for: ${params.query}` }],
          details: { matches: [], added: [] },
        };
      }

      const active = pi.getActiveTools();
      const added = matches.filter((name) => !active.includes(name));
      pi.setActiveTools([...new Set([...active, ...added])]);

      return {
        content: [{
          type: "text",
          text: added.length > 0
            ? `Loaded tools: ${added.join(", ")}`
            : `Matching tools already active: ${matches.join(", ")}`,
        }],
        details: { matches, added },
      };
    },
  });
}
```

一旦 `search_tools` 添加了匹配项，模型在**紧接着的下一次请求**中就会立即收到更新后的工具列表。

#### Tool Exposure 五级可见性模型

`exposure` 字段精细控制「模型直接可见」与「其他工具通过 `ctx.executeTool()` / Codemode 脚本可调用（Callable）」这两条通道：

| `exposure` | 注册时默认激活 | 激活时向模型声明 | 可被其他工具 / Codemode 调用 | 典型用途 |
|---|---|---|---|---|
| `direct`（默认） | 是（除非 `defaultActive: false`） | 是 | 激活时可调用 | 常规读写、查询工具 |
| `model-only` | 是（除非 `defaultActive: false`） | 是 | **永不**可调用 | 负责编排其他工具的入口或需要询问用户的交互工具 |
| `codemode` | 否 | 否（除非显式激活） | 注册即可调用，列在 `codemode` 提示段 | 批量脚本编排工具（详见 [第 10 篇](../pi-10-automation-sdk/index.md)） |
| `deferred` | 否 | 否（可由 `tool_search` 发现并激活） | 注册即可调用，`codemode` 段仅列命名空间 | 海量外部服务 / MCP 工具按需加载 |
| `hidden` | 否 | 否 | 不可达 | 撤回已注册工具（因工具不可注销，重新注册为 `hidden` 即可下线） |

此外，工具定义还配套了四组进阶元数据与编排钩子（`pi.getAllTools()` 会暴露每个工具的 `exposure`、`namespace`、`annotations` 与 `reachesTools`）：

1. **命名空间（`namespace: { name, aliases, description, instructions }`）**：把相关工具分组（如 MCP 服务器）。Codemode 提示段里会用一行展示命名空间及其 `description`；较长的使用说明放在 `instructions` 里，不直接占主提示词，供脚本通过 `api(name)`（简短时）或 `describeNamespace(name)` 按需查看；`aliases` 允许别名查找（例如用 `docs` 指代 `mcp__docs`，且连字符与下划线 `my-docs` / `my_docs` 自动等价匹配）。
   - 如果外部工具服务器仍在异步启动中，可用 `pi.registerPendingNamespace(namespace, ready)` 提前声明一个待就绪命名空间（工具名遵循 `<namespace.name>__<tool>`，通过 `pi.getPendingNamespaces()` 查询）。在 `ready` 这个 Promise 落定前，`codemode` 会将其标注为 `connecting`，脚本调用其工具会自动等待最多 1 分钟直到工具注册完毕。
2. **安全注解（`annotations`）**：沿用 MCP 工具注解语义——`readOnlyHint`、`destructiveHint`、`idempotentHint`、`openWorldHint`。未声明字段遵循保守的 MCP 默认值（默认非只读、可能具有破坏性、可能访问外部世界）。虽然注解未经系统强制验证，但权限审计扩展可以据此自动决定哪些调用需要弹窗审批：

```typescript
pi.on("tool_call", async (event, ctx) => {
  const hints = pi.getAllTools().find((tool) => tool.name === event.toolName)?.annotations;
  const needsApproval =
    hints?.destructiveHint === true ||
    (!hints?.readOnlyHint && ((hints?.destructiveHint ?? true) || (hints?.openWorldHint ?? true)));

  if (needsApproval && !(await ctx.ui.confirm("Allow tool call?", event.toolName))) {
    return { block: true, reason: `${event.toolName} was not approved` };
  }
});
```

3. **编排器钩子（`prepareLoadout` 与 `directCallError`）**：像 `codemode` 这样的顶层编排工具，激活后可通过 `prepareLoadout(loadout)` 接收当前已声明工具、可调用工具与全部注册工具信息，返回替换后的 `descriptions` 以及 `hiddenDeclarations`（让某些工具保持激活和可调用状态，但在发给模型的声明中隐藏它们；默认系统提示词也会把隐藏工具从工具表和规则中剔除，当文件读取器被隐藏时技能提示也不再指名工具，由编排工具自行呈递指引）。同时，`directCallError(name, loadout)` 可在模型误调了本轮不可直接调用的工具时，返回友好纠错文本（替代默认的 `Tool <name> not found`，比如提示模型改用脚本调用；注意对本轮刚被 `tool_search` 激活、已在 `loadout.declared` 中的工具应返回 `undefined`）。事实上，Pi 内置的 `codemode` 本身也完全基于这套公开钩子实现，你完全可以用自己的名字实现同等能力的编排器。
4. **可达性声明（`reachesTools(input)`）**：声明本次调用可能触及哪些其他工具，可返回 `"all"`（如 `tool_search`）、入参中可能命名的关键词数组，或 `[]`（表示自己会等待 pending namespace，如 `codemode`）。延迟注册工具的扩展（例如正在连接服务器的 MCP 扩展）会在 `tool_call` 中检查 `reachesTools`，在调用执行前抢先完成所需工具的注册；MCP 扩展也只在同名工具声明了 `reachesTools` 时，才会为 MCP 工具自动激活 `codemode` 或 `tool_search`。

### 2.7 工具间嵌套调用与扩展内 MCP 服务器管理

#### 在工具内部调用其他工具：`ctx.executeTool()`

工具的 `execute()` 上下文中提供了 `ctx.tools`（当前可调用工具清单）和 `ctx.executeTool(name, args, { signal, onUpdate })`。

- **永不因工具失败而 reject**：无论是工具不存在、参数校验失败、被 `tool_call` 拦截还是抛出异常，都会统一封装为 `isError: true` 的结果对象返回。
- **完整走完事件管线**：嵌套调用同样经过参数校验、`tool_call` / `tool_result` 钩子，并触发 `tool_execution_start`、`tool_execution_update`、`tool_execution_end` 事件——所有这些事件都携带 `parentToolCallId`，且其 `toolCallId` 由 Pi 编排为 `<parent id>/<n>`，不会直接写入聊天记录。
- **有界记录与用量自动汇总**：嵌套调用的结果只返回给外层调用工具（由外层工具通过 `onUpdate` 和 `details` 自行汇总呈现）。Pi 会在外层工具的结果消息上保存一份有界的 `nestedCalls` 摘要（含名称、参数、状态、耗时、错误信息，**不存返回结果**；单次参数超 8 KiB 或单条工具结果累计超 32 KiB 时省略参数，最多记录 256 次调用，若发生裁剪则标记 `complete: false`），用于上下文压缩的文件追踪清单以及 HTML 导出展示。另外，**任意深度的嵌套 `usage` 都会自动累加到外层工具的 `usage` 上**，因此外层工具只需上报自己的用量，切勿重复累加子工具用量。

#### 在扩展里动态注册 MCP 服务器

除了静态配置 `mcp.json`（详见 [第 7 篇：Pi 包管理与 MCP 服务器实战](../pi-07-packages-mcp/index.md)），扩展还可以在代码里按需挂载或卸载会话级 MCP 服务器：

```typescript
// 支持 stdio（command/args/env/cwd）或 HTTP（url/headers/oauth），以及 exposure/toolExposure/description/enabled/timeout
pi.registerMcpServer("jira", {
  url: "https://mcp.example.com/jira",
  exposure: "codemode",
});

// 关闭连接并使该服务器的工具不可达
pi.unregisterMcpServer("jira");
```

几条关键生命周期规则：

- **连接时机**：扩展加载期间注册的服务器会在 `session_start` 时与 `mcp.json` 一起连接；运行期间后注册的服务器会**立即连接**。
- **非持久化与优先级**：扩展注册不会写入磁盘，每次加载扩展时需按自身配置重新注册。如果 `mcp.json` 中存在同名服务器，`mcp.json` 优先，且 `/mcp` 会显示覆盖关系。
- **冲突处理**：同一扩展重复注册同名服务器会替换先前配置；但如果名称已被其他扩展占用、名称不合法或配置非法，则会直接抛出异常。
- **自定义 MCP 扩展协作**：默认由 Pi 内置 MCP 支持负责连接；若内置支持被替换且没有扩展接管连接，每次注册都会报扩展错误。第三方 MCP 扩展可通过在 `session_start` 调用 `pi.getMcpServers()` 并监听 `mcp_servers_change` 事件来接管这些动态注册。

### 2.8 错误处理机制与多运行模式差异

#### 错误处理矩阵

为了防止单个扩展的小 Bug 瘫痪整个智能体，Pi 按风险级别实施了差异化的容错策略：

- **普通扩展事件错误**：记录错误日志，智能体继续运行。
- **`tool_call` 钩子抛错**：采用**安全失败（fail-safe）**策略，直接拦截该工具调用，防止权限门禁失效。
- **`user_bash` 钩子抛错**：同样拦截命令，**绝不**静默降级回本地直接执行。
- **工具 `execute()` 失败**：抛出异常或返回 `isError: true`，均会作为错误结果反馈给 LLM，由模型自行决策重试或绕行，会话不会中断。

#### 多运行模式行为对照

Pi 可以在交互终端、RPC、JSON 事件流和单次打印四种模式下运行，扩展在调用 UI 接口前必须做好能力检测：

| 运行模式 | `ctx.mode` | `ctx.hasUI` | 行为说明 |
|---|---|---|---|
| 交互式终端 | `"tui"` | `true` | 完整终端 TUI 渲染，支持全部组件工厂与浮层 |
| RPC 模式（`--mode rpc`） | `"rpc"` | `true` | 对话框与通知通过 JSON 协议与宿主交互；`ctx.ui.custom()` 返回 `undefined`，组件工厂被忽略（详见 [第 12 篇：RPC 扩展 UI](../pi-12-protocols-rpc/index.md)） |
| JSON 模式（`--mode json`） | `"json"` | `false` | 仅向 stdout 输出事件流，所有 UI 方法为空操作 |
| 打印模式（`-p`） | `"print"` | `false` | 扩展正常运行，但无法向用户弹窗提示 |

**防御准则**：调用 TUI 专属能力（`ctx.ui.custom()`、组件工厂、`onTerminalInput`）前检查 **`ctx.mode === "tui"`**；调用在 TUI 和 RPC 下都可用的对话框与通知前检查 **`ctx.hasUI`**。

---

## 三、终端 UI 组件开发：`ctx.ui` 与 `@earendil-works/pi-tui`

当你的扩展不只是在后台默默跑逻辑，而是要和用户做复杂交互——比如弹出带倒计时的审批框、在输入框上方挂一个实时任务看板、实现 Vim 模式编辑器，或者弹一个全屏交互面板——就需要进入 Pi 的终端 UI 系统。

![自定义工具状态管线与 TUI 终端组件渲染架构](fig-custom-tool-tui.svg)
*点击图片可放大查看细节*

### 3.1 选择合适的 UI 接入点

Pi 有一条铁律：**永远不要在扩展里自己另起一套终端渲染器**。请按照交互复杂度，从最轻量的 `ctx.ui` 原语逐级向上选择：

| 交互需求 | 推荐接入点 |
|---|---|
| 单选、确认、单行输入、多行编辑 | `ctx.ui.select()`、`confirm()`、`input()`、`editor()` |
| 非阻塞消息提示或底部状态指示 | `ctx.ui.notify()`、`ctx.ui.setStatus()` |
| 输入框上方或下方的常驻信息块 | `ctx.ui.setWidget()` |
| 替换启动页头、底部栏或主编辑器 | `setHeader()`、`setFooter()`、`setEditorComponent()` |
| 临时全交互界面或悬浮模态窗口 | `ctx.ui.custom()`（普通模式或 `overlay: true`） |
| 自定义工具行、自定义消息或条目样式 | `renderCall`/`renderResult`、`registerMessageRenderer`、`registerEntryRenderer` |

这些接入点都会自动注入 Pi 当前的主题（`theme`）与按键管理器（`keybindings`），让你零成本融入用户的个性化环境。

### 3.2 对话框、超时倒计时与程序阻塞状态

五个开箱即用的基础交互方法覆盖了 80% 的场景：

```typescript
const choice = await ctx.ui.select("Pick one:", ["A", "B", "C"]);
const ok = await ctx.ui.confirm("Delete?", "This cannot be undone");
const name = await ctx.ui.input("Name:", "placeholder");
const text = await ctx.ui.editor("Edit:", "prefilled text");
ctx.ui.notify("Done!", "info"); // "info" | "warning" | "error"（非阻塞）
```

#### 超时自动倒计时与 `AbortSignal` 精细取消

给对话框传入 `{ timeout: 5000 }` 后，标题栏会自动呈现实时倒计时（`"Title (5s)"` -> `"Title (4s)"` -> `0` 时自动关闭）。超时后的返回值固定为：`select()` 返回 `undefined`、`confirm()` 返回 `false`、`input()` 返回 `undefined`。

如果你想精确区分「超时取消」和「用户主动按 Esc / 选 No」，请改用标准 `AbortSignal`：

```typescript
const controller = new AbortController();
const timeoutId = setTimeout(() => controller.abort(), 5000);

const confirmed = await ctx.ui.confirm(
  "Timed Confirmation",
  "This dialog will auto-cancel in 5 seconds. Confirm?",
  { signal: controller.signal },
);
clearTimeout(timeoutId);

if (confirmed) {
  // 用户确认
} else if (controller.signal.aborted) {
  // 超时自动关闭
} else {
  // 用户按 Escape 或选了 No
}
```

#### 终端程序状态上报（`blockedKind`）

在支持 [程序状态协议](../pi-05-local-platforms/index.md) 的现代终端里，对话框等待用户输入时，Pi 会把终端标签页/状态栏标记为「阻塞等待」，并用标题首行作为提示语。默认情况下 `confirm()` 上报 `"permission"`，`select()` 与 `input()` 上报 `"question"`。如果你的 `select()` 实际上是在做高危发布审批，可以显式覆写 `blockedKind`（`"permission" | "question" | "auth"`）：

```typescript
const choice = await ctx.ui.select("Deploy to production?", ["Deploy", "Deploy and tag", "Cancel"], {
  blockedKind: "permission",
});
```

### 3.3 状态栏、工作指示器、Widget、自定义页脚与输入补全

`ctx.ui` 提供了一整套非侵入式扩展槽位，让你把扩展信息精准「钉」在界面的各个区域：

```typescript
// 1. 底部状态栏文本（持续显示直到传 undefined 清除）
ctx.ui.setStatus("my-ext", "Indexing...");
ctx.ui.setStatus("my-ext", undefined);

// 2. 流式响应期间的工作提示行与动画指示器
ctx.ui.setWorkingMessage("Thinking deeply...");
ctx.ui.setWorkingMessage();        // 恢复默认文案
ctx.ui.setWorkingVisible(false);   // 隐藏整行内置工作加载行
ctx.ui.setWorkingVisible(true);    // 重新显示
ctx.ui.setWorkingIndicator({
  // 每一帧按字面渲染，如需色彩请自行用 theme.fg(...) 染色
  frames: [
    ctx.ui.theme.fg("dim", "·"),
    ctx.ui.theme.fg("muted", "•"),
    ctx.ui.theme.fg("accent", "●"),
    ctx.ui.theme.fg("muted", "•"),
  ],
  intervalMs: 120,
});
ctx.ui.setWorkingIndicator({ frames: [] }); // 隐藏指示器图标
ctx.ui.setWorkingIndicator();               // 恢复默认旋转动画

// 3. 输入框上方（默认）或下方的常驻 Widget（支持字符串数组或组件工厂）
ctx.ui.setWidget("my-widget", ["Line 1", "Line 2"]);
ctx.ui.setWidget("my-widget", ["Line 1", "Line 2"], { placement: "belowEditor" });
ctx.ui.setWidget("my-widget", (tui, theme) => new Text(theme.fg("accent", "Custom"), 0, 0));
ctx.ui.setWidget("my-widget", undefined); // 清除

// 4. 替换内置页脚（footerData 提供 Git 分支以及各扩展通过 setStatus 注册的状态）与启动页头
ctx.ui.setFooter((tui, theme, footerData) => ({
  render(width) { return [theme.fg("dim", `branch: ${footerData.getGitBranch() ?? "-"}`)]; },
  invalidate() {},
}));
ctx.ui.setFooter(undefined); // 恢复内置页脚

ctx.ui.setHeader((tui, theme) => new Text(theme.fg("accent", "my-project"), 0, 0));
ctx.ui.setHeader(undefined); // 恢复内置页头

// 5. 杂项实用控制
ctx.ui.setHiddenThinkingLabel("Reasoning..."); // 隐藏思考块时的占位标签（无参恢复）
const unsub = ctx.ui.onTerminalInput((data) => undefined); // 仅交互模式；返回 { consume: true } 吞掉按键
ctx.ui.setTitle("pi - my-project");
ctx.ui.setEditorText("Prefill text");
const draft = ctx.ui.getEditorText();
ctx.ui.pasteToEditor("pasted content"); // 走粘贴管线（含大文本自动折叠）
const wasExpanded = ctx.ui.getToolsExpanded();
ctx.ui.setToolsExpanded(true);
ctx.ui.setToolsExpanded(wasExpanded);

// 6. 主题查询与热切换（自定义主题编写见第 6 篇）
const themes = ctx.ui.getAllThemes(); // [{ name: "dark", path: "/..." | undefined }, ...]
const lightTheme = ctx.ui.getTheme("light");
const res = ctx.ui.setTheme("light"); // 也可直接传 Theme 对象
if (!res.success) ctx.ui.notify(`Failed: ${res.error}`, "error");
```

#### 叠加自定义输入补全：`ctx.ui.addAutocompleteProvider()`

想让用户在输入框敲 `#` 自动补全 GitHub Issue，或敲 `$` 自动补全团队指令？使用 `ctx.ui.addAutocompleteProvider()` 可以把自定义补全逻辑**叠套**在内置的 `/` 命令与 `@` 文件路径补全器之上：

- 检查光标前的文本；命中你的专属语法时返回候选项，否则委托给 `current.getSuggestions(...)`。
- 除非需要特殊插入行为，否则直接委托 `current.applyCompletion(...)` 和 `current.shouldTriggerFileCompletion?.(...)`。
- **注意 `trigger` 字段的精妙机制**：候选项可选的 `trigger` 声明了 `value` 开头那些仅用于唤起补全的前缀字符。确认插入时，编辑器会自动剥离 `trigger`，但在光标仍停留在已插入词元内时，传给 `getSuggestions` / `applyCompletion` / `shouldTriggerFileCompletion` 的 `lines` 中又会把它还原回去，让补全器能无缝续写（例如内置 `@` 文件补全设了 `trigger: "@"`，选中目录后正文写入 `src/`，同时能继续在目录内补全）。`applyCompletion` **只能替换光标前的 `prefix`** 并保留行内其余内容；如果你包装修改了上游候选项，务必用 `{ ...item, label }` 保留原 `trigger`，否则会把 `@` 误插进正文。

```typescript
pi.on("session_start", (_event, ctx) => {
  ctx.ui.addAutocompleteProvider((current) => ({
    triggerCharacters: ["#"],
    async getSuggestions(lines, cursorLine, cursorCol, options) {
      const beforeCursor = (lines[cursorLine] ?? "").slice(0, cursorCol);
      const match = beforeCursor.match(/(?:^|[ \t])#([^\s#]*)$/);
      if (!match) return current.getSuggestions(lines, cursorLine, cursorCol, options);

      return {
        prefix: `#${match[1] ?? ""}`,
        items: [
          { value: "#2983", label: "#2983", description: "Extension API for custom autocomplete" },
          { value: "#2753", label: "#2753", description: "Reload stale resource settings" },
        ],
      };
    },
    applyCompletion(lines, cursorLine, cursorCol, item, prefix) {
      return current.applyCompletion(lines, cursorLine, cursorCol, item, prefix);
    },
    shouldTriggerFileCompletion(lines, cursorLine, cursorCol) {
      return current.shouldTriggerFileCompletion?.(lines, cursorLine, cursorCol) ?? true;
    },
  }));
});
```

### 3.4 自定义编辑器与消息/条目渲染器

#### 替换与组合主输入编辑器（`setEditorComponent`）

想在 Pi 里写 Vim 模态编辑器或 Emacs 键位？继承 `@earendil-works/pi-coding-agent` 导出的 **`CustomEditor`**（不要直接继承底层 `Editor`），才能完整保留 Esc 中断生成、Ctrl+D 退出、模型切换等应用级快捷键：

```typescript
import { CustomEditor, type ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { matchesKey } from "@earendil-works/pi-tui";

class VimEditor extends CustomEditor {
  private mode: "normal" | "insert" = "insert";

  handleInput(data: string): void {
    if (matchesKey(data, "escape") && this.mode === "insert") {
      this.mode = "normal";
      return;
    }
    if (this.mode === "normal" && data === "i") {
      this.mode = "insert";
      return;
    }
    super.handleInput(data); // 交还给应用快捷键与文本编辑逻辑
  }
}

export default function (pi: ExtensionAPI) {
  pi.on("session_start", (_event, ctx) => {
    ctx.ui.setEditorComponent((tui, theme, keybindings) =>
      new VimEditor(tui, theme, keybindings),
    );
  });
}
```

- **工作状态位置**：自定义编辑器默认保留独立的底部工作行；如果在 `CustomEditor` 第 4 个构造参数传入 `{ embedWorkingStatus: true }`，则会启用内置编辑器边框内嵌的旋转指示器。
- **多扩展链式组合**：替换前先用 `const previous = ctx.ui.getEditorComponent()` 捕获上一个扩展的工厂函数，再以包装器形式注入；传 `ctx.ui.setEditorComponent(undefined)` 可恢复默认编辑器。

#### 消息渲染器 vs 条目渲染器

同样是在聊天流里画自定义卡片，Pi 按**是否进入 LLM 上下文**严格区分了两条通道：

1. **参与模型上下文——`registerMessageRenderer` + `sendMessage`**：

```typescript
import { Text } from "@earendil-works/pi-tui";

pi.registerMessageRenderer("my-extension", (message, options, theme) => {
  const { expanded, outputPad } = options;
  let text = theme.fg("accent", `[${message.customType}] `) + message.content;

  if (expanded && message.details) {
    text += "\n" + theme.fg("dim", JSON.stringify(message.details, null, 2));
  } else if (message.details) {
    text += ` (${options.keyHint("app.tools.expand", "to expand")})`;
  }
  return new Text(text, outputPad, 0);
});

pi.sendMessage({
  customType: "my-extension",
  content: "Status update",
  display: true,
  details: { step: 3 },
});
```

2. **仅 TUI 展示、绝不发给模型——`registerEntryRenderer` + `appendEntry`**：

```typescript
pi.registerEntryRenderer("my-card", (entry, _options, theme) => {
  return new Text(theme.fg("accent", JSON.stringify(entry.data)), 0, 0);
});

pi.appendEntry("my-card", { status: "done" });
```

### 3.5 `@earendil-works/pi-tui` 组件模型、焦点与鼠标事件

当你需要打造真正交互式的复杂界面时，就需要直接接触 `@earendil-works/pi-tui` 的底层组件模型。它的设计极度克制而清晰：

#### 组件契约与三条不可违背的铁律

每个 TUI 组件实现三个核心成员：`render(width: number): string[]`、可选的 `handleInput(data: string): void`、以及 `invalidate(): void`。编写组件时务必遵守三条铁律：

1. **只读返回数组与不可变更新**：把 `render()` 返回的数组（包括子类里的 `super.render(width)`）视为**只读**。内置的 `Container`、`Box`、`Text`、`Markdown` 在内容未变时会直接返回同一个缓存数组——原地修改它会直接污染后续帧！需要加工时必须先拷贝（`const lines = [...super.render(width)]`）；同样，当你的组件输出发生变化时，必须返回一个**新数组**，因为父容器看到同一数组引用时会跳过重读。
2. **永远按终端可见列宽测量，逐行重施样式**：绝对不要用 `str.length` 判断是否超宽——ANSI 转义序列、中文宽字符、Emoji 与组合字符都会让字符数与终端列宽完全不等。请使用 `@earendil-works/pi-tui` 导出的 `visibleWidth()`、`truncateToWidth()`、`sliceByColumn()` 和 `wrapTextWithAnsi()`，确保每一行严格不超过 `width`。此外，Pi 会在每行末尾重置样式与超链接，因此跨行样式必须在**每一行**重新施加。
3. **状态变更后先 `invalidate()` 再 `tui.requestRender()`**：TUI 引擎会自动合并短时间内的多次渲染请求并批量刷新终端。

#### 内置组件全家桶

能组合内置组件就别手撸滚动和列表！`@earendil-works/pi-tui` 开箱即用的核心组件包括：

- **内容展示**：`Text`、`Markdown`、`Image`、`TruncatedText`
- **布局编排**：`Container`、`VStack`、`HStack`、`Box`、`Spacer`
- **文本输入**：`Input`、`Editor`
- **选择与设置流**：`SelectList`、`SettingsList`（带搜索与切换）
- **滚动视口**：`ScrollView`
- **异步进度**：`Loader`、`CancellableLoader`
- **指针交互**：`MouseRegion`

#### 键盘输入、焦点传播与中文输入法（IME）定位

- 底层按键判断使用 `matchesKey()` 和 `Key`（已自动兼容主流终端协议与修饰键）；应用级可配置快捷键始终使用注入的 `KeybindingsManager`。
- **文本光标与 CJK IME 定位**：任何绘制文本光标的组件都应实现 `Focusable` 接口，在视觉光标紧前面插入 `CURSOR_MARKER`，并用 `renderFakeCursor()` 包裹光标单元格（由 TUI 决定用反色绘制假光标，或在启用硬件光标时隐藏它）。更关键的是：**包装了 `Input` 或 `Editor` 的父容器必须把自身的 `focused` 状态透传给子组件**——否则中文、日文、韩文输入法的候选词浮窗会飘到屏幕的错误位置！

#### 鼠标事件与无鼠标降级

- **全屏模式（Fullscreen）**：TUI 会将归一化后的鼠标事件路由到组件，处理器可以标记已处理、捕获拖拽序列、请求焦点或请求重绘。未处理的滚轮事件会自动滚动最近的 `ScrollView`；未处理的左键拖拽保留给聊天记录划词复制；OSC 8 终端超链接的点击优先级高于外层点击区域。
- **常规模式（Regular）**：滚动回看权归终端模拟器所有，鼠标输入交由终端接管。因此，**无论全屏鼠标体验多丝滑，每个功能都必须设计完整的纯键盘操作路径**。

### 3.6 自定义交互界面与浮层 Overlay

`ctx.ui.custom()` 会把交互区临时交给你的组件，直到组件调用 `done(value)` 才恢复原界面并返回结果（工厂函数也支持返回 `Promise<Component>`）。下面是一份麻雀虽小五脏俱全的最小交互界面，展示了宽度缓存、按键匹配、`invalidate()`、`requestRender()` 与 `done()` 的完整闭环：

```typescript
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { truncateToWidth } from "@earendil-works/pi-tui";

export default function (pi: ExtensionAPI) {
  pi.registerCommand("pick-target", {
    description: "Pick a deployment target",
    handler: async (_args, ctx) => {
      if (ctx.mode !== "tui") {
        ctx.ui.notify("pick-target requires interactive mode", "error");
        return;
      }

      const choices = ["development", "staging", "production"];
      const selected = await ctx.ui.custom<string | undefined>(
        (tui, theme, keybindings, done) => {
          let selectedIndex = 0;
          let cachedWidth: number | undefined;
          let cachedLines: string[] | undefined;

          const invalidate = () => {
            cachedWidth = undefined;
            cachedLines = undefined;
          };

          return {
            render(width: number): string[] {
              if (cachedLines && cachedWidth === width) return cachedLines;
              cachedWidth = width;
              cachedLines = [
                theme.fg("accent", "Choose a deployment target"),
                ...choices.map((c, i) => `${i === selectedIndex ? "> " : "  "}${c}`),
                theme.fg("dim", "up/down move, enter selects, escape cancels"),
              ].map((line) => truncateToWidth(line, width));
              return cachedLines;
            },
            handleInput(data: string): void {
              if (keybindings.matches(data, "tui.select.up")) {
                selectedIndex = (selectedIndex - 1 + choices.length) % choices.length;
              } else if (keybindings.matches(data, "tui.select.down")) {
                selectedIndex = (selectedIndex + 1) % choices.length;
              } else if (keybindings.matches(data, "tui.select.confirm")) {
                done(choices[selectedIndex]);
                return;
              } else if (keybindings.matches(data, "tui.select.cancel")) {
                done(undefined);
                return;
              } else {
                return;
              }
              invalidate();
              tui.requestRender();
            },
            invalidate,
          };
        },
        // 若该界面是在等待用户作答，显式声明阻塞状态，便于终端高亮提醒
        { blocked: { kind: "question", message: "Pick a deployment target" } },
      );

      if (selected) ctx.ui.notify(`Selected ${selected}`, "info");
    },
  });
}
```

> **关于 `blocked` 状态的小细节**：默认情况下 `ctx.ui.custom()` **不会**上报阻塞状态（因为它常用来挂载非阻塞加载器）。传入 `blocked: { kind, message }`（`kind` 可选 `"question"`、`"permission"`、`"auth"`）后：内联组件在可见期间上报阻塞（被更新的对话框覆盖时让位给新对话框）；而 Overlay 浮层从显示起直到调用 `done()` 期间持续上报阻塞（即使中途 `setHidden(true)` 或被其他浮层遮挡）。当多个阻塞提示同时打开时，最近显示的那个决定最终上报的 `kind` 和 `message`。

#### 悬浮模态窗口：Overlay 模式（实验特性）

传入 `{ overlay: true }` 后，组件会以悬浮层的形式直接绘制在现有聊天画面上方，无需清屏，且支持丰富的定位、尺寸与句柄控制：

```typescript
const result = await ctx.ui.custom<string | null>(
  (tui, theme, keybindings, done) => new MyOverlayComponent({ onClose: done }),
  {
    overlay: true,
    // overlayOptions 也可传入函数，在每次渲染时动态重新计算锚点与可见性
    overlayOptions: { anchor: "top-right", width: "50%", margin: 2 },
    onHandle: (handle) => {
      handle.focus(); // 获取输入焦点并置顶到视觉最前
      // handle.unfocus({ target: editorComponent }); // 保持可见同时把输入权转交给指定组件（传 null 则仅释放）
      // handle.setHidden(true);                      // 临时隐藏/显示
      // handle.isHidden(), handle.isFocused(), handle.getBounds()
    },
  },
);
```

使用 Overlay 时记住三条铁律：
1. **每次交互新建一个组件实例**，不要跨次复用同一个实例。
2. **始终调用 `done()` 结束交互并销毁组件**，切勿对 `ctx.ui.custom()` 创建的浮层调用 `handle.hide()`。
3. 处于聚焦且可见状态的浮层，在临时弹出的非浮层 UI 关闭后会自动收回输入焦点；如果你希望浮层保持可见的同时让底层编辑器继续打字，需显式调用 `handle.unfocus({ target })`。

### 3.7 主题色彩系统、代码高亮与流畅渲染守则

#### 正确使用主题令牌与具体色值

不要在组件里硬编码 ANSI 色号，始终使用注入的 `theme` 对象：

```typescript
import { Text, mixColors } from "@earendil-works/pi-tui";
import { highlightCode, getLanguageFromPath } from "@earendil-works/pi-coding-agent";

// 语义化前景色与文字修饰
theme.fg("toolTitle", "name"); // 其他常用令牌：accent / success / error / warning / muted / dim
theme.bold("粗体");
theme.italic("斜体");
theme.underline("下划线");
theme.strikethrough("删除线");

// 一次组合前景、背景与字形属性
const badge = new Text(
  theme.style("Done!", { fg: "success", bg: "toolSuccessBg", bold: true }),
  0,
  0,
);

// 跨角色取色与色彩运算：前景色令牌用于 fg，背景色令牌用于 bg；若要反过来用，从 theme.colors 取具体 Color
const inverted = theme.style("tag", { fg: theme.colors.userMessageBg });
// 根据 theme.appearance（"dark" | "light"）决定调亮还是调暗，并用 mixColors() 混色
const blended = mixColors(theme.colors.accent, theme.colors.muted, theme.appearance === "dark" ? 0.3 : 0.5);

// 语法高亮（逐行返回 ANSI 字符串数组）
const lang = getLanguageFromPath("/path/to/file.rs"); // "rust" 或 undefined
const lines = highlightCode("fn main() {}", lang);
```

几点实用注意：
- **不要把带 ANSI 颜色的成品字符串永久存进业务状态**——切换主题（`/theme`）时 Pi 会自动调用 `invalidate()` 清空渲染缓存，却无法洗掉你业务变量里存死的老 ANSI 颜色。要么在 `render()` 里实时着色，要么在 `invalidate()` 中重建缓存。
- 设为终端默认色的主题令牌会按终端原生色渲染，`theme.colors` 会汇报终端通告的色值（未通告时给合理推断）；Pi 会按终端能力自动降级为 Truecolor 或 256 色。由于主题令牌每个主题只转换一次，涉及 `mixColors()` 等具体色值计算时尽量放在渲染热路径之外预计算。
- 渲染 Markdown 时使用 `getMarkdownTheme()` 以贴合当前主题；自定义主题文件编写见 [第 6 篇](../pi-06-customization/index.md)。

#### 流畅渲染守则与排错利器

- **热路径缓存**：按 `width` 和内容缓存昂贵的布局计算与语法高亮，在 `invalidate()` 里清除。
- **默认紧凑、按需展开**：把重信息留给 `expanded` 展开态或独立交互屏；自定义工具尽量复用 `context.lastComponent`。
- **抓包调试环境变量 `PI_TUI_WRITE_LOG`**：遇到花屏、折行错位或光标漂移时，设置 `PI_TUI_WRITE_LOG=/tmp/tui.log` 即可完整记录发往终端的原始 ANSI 字节流。
- **上线前必测清单**：极窄终端宽度、宽字符/中文/Emoji、窗口实时缩放（resize）、动态切换主题、焦点切入切出、以及常规模式与全屏模式双端验证。

---

## 四、自定义模型供应商与虚拟模型路由

当你不仅想扩展工具和界面，还想改造 Pi 的「模型接入层」与「流量调度层」时，Pi 提供了两件杀手级武器：**Custom Provider（自定义供应商）** 和 **Virtual Models（虚拟模型）**。

![Custom Provider 与 Virtual Models 动态路由架构图](fig-provider-virtual-routing.svg)
*点击图片可放大查看细节*

### 4.1 Custom Provider：选择最小集成路径

> **安全提醒**：Provider 扩展直接运行在 Pi 进程内部，能够接触到凭证、完整提示词、工具定义、模型响应与用量数据。务必将其视为高信任代码，**绝不要**把 Access Token、Refresh Token、Authorization 请求头或完整请求载荷写入普通日志。

和所有扩展一样，Provider 扩展遵循统一的加载、信任、`/reload` 重载与错误处理机制。动手写代码前，先用下面这张决策表选出**最小的集成方案**——能用声明式配置解决的，就别写代码：

| 业务诉求 | 最小集成方式 |
|---|---|
| 接入兼容现有协议的新模型 | 直接写 [`models.json`](../pi-03-models-sessions/index.md) |
| 修改已有供应商的网关地址或自定义请求头 | `models.json` 或极简 Provider 扩展 |
| 从在线服务动态发现/拉取可用模型列表 | 带 `refreshModels` 的 Provider 扩展 |
| 给企业私有服务加上 `/login` 交互式登录 | 带原生或传统 OAuth 配置的 Provider 扩展 |
| 对接全新私有流式线协议 | 实现 `stream` 或 `streamSimple` 的 Provider 扩展 |

### 4.2 注册供应商、重定向网关与混合操作模型

在扩展工厂函数中调用 `pi.registerProvider()` 即可注册供应商。由于 Pi 会等待异步工厂函数（返回 `Promise`）完成后才继续启动流程，因此在工厂里注册的供应商会自动对启动期模型选择和 `pi --list-models` 可见；启动后再调用也会立即生效，调用 `pi.unregisterProvider()` 则可移除动态注册并恢复被替换的内置行为。

`pi.registerProvider()` 支持两种注册形态：

1. **完整 `Provider` 对象（来自 `@earendil-works/pi-ai`，新项目首选）**：适用于需要完全掌控原生认证、模型过滤、动态发现、刷新与流式实现的场景；用户本地的 `models.json` 覆盖项会自动叠加在已注册的原生 Provider 之上。
2. **传统 `(name, ProviderConfig)` 形态**：沿用于已有扩展的轻量配置形态。

#### 场景 A：重定向已有供应商到企业网关（保留内置目录）

只需注册要改动的 `baseUrl` 或 `headers`，就能完整保留原供应商的内置模型目录、认证逻辑、API 实现与兼容性设置。**千万不要把内置模型列表复制粘贴进扩展**——否则小巧的网关覆盖就会退化成会逐渐过期的全量目录替换！

```typescript
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

export default function (pi: ExtensionAPI) {
  pi.registerProvider("anthropic", {
    baseUrl: "https://gateway.example.com/anthropic",
    headers: {
      "X-Gateway-Key": "$GATEWAY_API_KEY",
    },
  });
}
```

#### 场景 B：注册兼容协议的独立端点

当服务端实现的是标准协议（如 `openai-completions`），但拥有独立模型目录且需要与扩展代码或运行时发现联动时（若无动态逻辑仍建议用 `models.json`）：

```typescript
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

export default function (pi: ExtensionAPI) {
  pi.registerProvider("acme", {
    name: "Acme AI",
    baseUrl: "https://api.acme.example/v1",
    apiKey: "$ACME_API_KEY",
    api: "openai-completions",
    models: [
      {
        type: "chat",
        id: "acme-chat",
        name: "Acme Chat",
        reasoning: false,
        input: ["text"],
        cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
        contextWindow: 128000,
        maxTokens: 8192,
      },
    ],
  });
}
```

#### 场景 C：混合操作模型（对话 + 图像生成 + 分类器）

在传统形态中，一旦传入 `models` 数组，就会替换该供应商在 `chat`、`image`、`classifier` 三类操作上的模型列表（未传 `models` 时三类内置模型均保留）。省略 `type` 默认视为 `"chat"`；图像模型和分类器模型必须显式声明 `type: "image"` 或 `type: "classifier"`，并在 `images` / `classifiers` 字段中按 `api` 名提供实现（若使用内置的图像或分类器 API 如 `typesafe-system-one`，则无需再写实现；若指向了其他操作类型的内置 API 会被拒绝）。模型级 `baseUrl` 优先于供应商级 `baseUrl`，且不同操作类型下的同名模型 ID（及其专属请求头）彼此独立互不冲突：

```typescript
pi.registerProvider("media-tools", {
  apiKey: "$MEDIA_TOOLS_API_KEY",
  models: [
    {
      type: "image",
      id: "image-v1",
      name: "Image V1",
      api: "media-images",
      baseUrl: "https://media.example.com/v1",
      input: ["text"],
      output: ["image"],
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    },
    {
      type: "classifier",
      id: "classifier-v1",
      name: "Classifier V1",
      api: "media-classifier",
      baseUrl: "https://media.example.com/v1",
      input: ["text"],
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
      contextWindow: 64000,
    },
  ],
  images: {
    "media-images": { generateImages: async (model, context, options) => result },
  },
  classifiers: {
    "media-classifier": { classify: async (model, context, options) => result },
  },
});
```

### 4.3 认证、OAuth 与动态模型刷新

#### 静态凭证语法与 OAuth 登录流

静态 Provider 的 `apiKey` 和 `headers` 沿用与 `models.json` 一致的解析语法：

- `$NAME` / `${NAME}`：读取环境变量。
- `!command`：执行命令并取其输出（如从密码管理器取密）。
- `$$`：输出字面 `$`；`$!`：输出字面开头的 `!`。

当需要持久化令牌、自定义解析、供应商隔离环境变量或多种登录方式时，请采用原生 Provider 认证或 OAuth 配置。配置 OAuth 后（需提供展示名称、登录流程、令牌刷新与 Access Token 解析），供应商会自动出现在 `/login` 列表中，返回的凭证由 Pi 统一存入 `~/.pi/agent/auth.json`。

OAuth 回调设计为 **UI 无关**：既可打开授权 URL、展示设备码（Device Code）、汇报进度，也可请求用户输入或选择登录方式，并且必须妥善响应取消操作和 `AbortSignal`。在设备码登录界面中，用户按 Enter（`tui.select.confirm`）默认会同时打开登录 URL 并复制设备码；Provider 可在 `onDeviceCode` 或原生 `AuthEvent` 通知里传入 `openBrowserOnConfirm: false` 或 `copyCodeOnConfirm: false` 单独禁用某一项。

#### 模型元数据、排序权重（`rank`/`label`）与动态刷新

每个模型至少需要 ID、展示名、输入模态与成本元数据；对话和分类器模型还需 `contextWindow`，对话模型需 `maxTokens` 和 `reasoning`，图像模型需声明 `output` 模态。此外还有三组高阶元数据：

1. **缓存预热寿命（`promptCache.short` / `promptCache.long`）**：填入供应商提示词缓存的尽力保活秒数后，Pi 会在空闲期间自动维持缓存热度；留空则禁用对应档位的预热。
2. **标签与全局排序权重（`label` / `rank`）**：当同一模型在目录中以多种形态重复出现（例如 llama.cpp 同时列出 `preset` 和 `hf cache`）或存在冷门辅助模型时，用 `label` 在 `/model`、`/scoped-models` 与搜索中加以区分，用 `rank`（默认 `0`，数值越大排序越靠后）降低次选条目的优先级。
   - **关键提醒**：`rank` 是**跨所有供应商共享的统一标尺**，而不是单个供应商内部的相对顺序！设了 `rank: 1` 的模型，在不带供应商前缀的搜索与模糊 `--model` 匹配里，会排在**所有其他未设 `rank` 供应商的相似匹配之后**。因此只应给「对所有人来说都是备胎」的副本或辅助模型设置正数 `rank`。
3. **兼容性开关（Compatibility Flags）**：仅在针对真实服务端验证出协议差异后再开启，不要仅凭接口文档宣称兼容就盲目勾选。

当模型列表来自在线服务时，实现 `refreshModels`（并将 `context.signal` 透传给阻塞 I/O 以支持取消）：

- **完整 `Provider`**：`refreshModels` 不返回值，内部调用 `context.publish({ update })` 安装供应商自有模型状态，随后同步的 `getModels()` 即可返回最新列表。
- **传统 `ProviderConfig.refreshModels`**：直接返回混合操作模型定义数组，由 Pi 替换当前活跃列表并按需持久化。
- **是否持久化快照**：本地实时服务（如 llama.cpp）只更新内存列表即可；远程目录可以发布持久化快照，保证离线启动时仍有可用模型清单。

### 4.4 复用内置流式 API 与自研 `streamSimple` 契约

**首要原则：只要协议匹配，优先复用 Pi AI 内置的流式 API 实现**——它们已经覆盖了 Anthropic Messages、OpenAI Chat Completions & Responses、Google Generative AI & Vertex、Azure OpenAI Responses、Mistral Conversations 以及 Bedrock Converse。你可以只定制认证、Base URL、请求头、模型过滤与发现，把最容易出 Bug 的消息转换、工具调用拼接、用量记账、中止取消和兼容处理全部委托给内置实现。

只有当服务端采用 Pi 尚未覆盖的私有线协议时，才需要参考 [`packages/ai/src/api`](https://github.com/earendil-works/pi/tree/main/packages/ai/src/api) 亲手实现 `streamSimple`。实现时必须严守三套契约：

#### 1. 正确读取 `TranscriptContext`

系统提示词和工具声明都位于标准化后的会话系统消息中，**不要**去读不存在的 `context.systemPrompt` 或 `context.tools`，而是调用辅助函数 **`getCurrentSystemPrompt(context.messages)`** 和 **`getCurrentTools(context.messages)`**。如果目标模型不支持对话中途插入系统消息，先调用 **`collapseSystemMessages(context)`** 把后续系统消息折叠回首条系统消息。

#### 2. 六步流式事件生命周期

1. 构造初始助手消息对象（含 `provider`、`model`、`timestamp`、待定 `stopReason`、空 `content` 以及全零 `usage`）。
2. 请求建立成功后，先发出**恰好一次 `start` 事件**，再发出任何内容事件（若建连阶段即失败，可直接以 `error` 终止；缺少请求凭证也可在返回流之前同步抛出异常）。
3. 流式接收过程中，**先更新助手消息对应下标的内容块，再发出暴露 `partial` 状态的事件**，确保文本、思考与工具调用事件成对平衡；到 `toolcall_end` 时，工具调用参数必须是合法解析后的对象。
4. 结算最终的 `usage`、`cost`、`content` 与 `stopReason`。
5. 发出**恰好一次终态 `done` 或 `error` 事件**并关闭流。
6. 捕获中止信号，将其转化为 `aborted` 结果。

#### 3. 必接的请求观测钩子（`SimpleStreamOptions`）

为了让扩展生态里的载荷审计、响应头检查和原始流调试对你的自定义供应商同样有效，必须完整接入以下钩子：

- 请求发出前调用 `options.onPayload`，若其返回了替换载荷则使用新载荷发送。
- 收到响应头后、读取响应体前调用 `options.onResponse`。
- 每解析出一条供应商原始事件，在归一化前 `await options.onProviderStreamEvent?.(providerEvent, model)`。
- 完整透传 `AbortSignal` 与供应商作用域环境变量。

### 4.5 故障上报、用量统计与集成测试清单

- **明确的终态原因与用量**：错误或中止消息必须填写 `errorMessage`；成功消息必须提供准确的输入、输出、缓存、总 Token 与费用字段。
- **精准归一化上下文溢出**：Pi 在识别到上下文溢出错误后会自动触发压缩并重试。如果你的供应商返回了非标准溢出报错，可在 `message_end` 里加一道**仅针对该供应商**的守卫，把该错误归一化为 `context_length_exceeded`。**切勿**把限流（429）或瞬时服务端故障改写成上下文溢出——那些错误应交给 Pi 正常的退避重试机制处理。
- **上线前 10 项必测场景**（推荐直接改造 [`packages/ai/test`](https://github.com/earendil-works/pi/tree/main/packages/ai/test) 中的内置测试套件，不要只靠手工聊两句）：
  1. 普通文本响应与空响应；
  2. 工具调用与工具结果回传；
  3. 图像输入与图像工具结果（若模型支持）；
  4. 用量与费用记账准确性；
  5. 中途取消（Abort）行为；
  6. 上下文溢出与压缩重试；
  7. 畸形或中途截断的流数据；
  8. 多字节 Unicode（中文、Emoji）跨分片边界拼接；
  9. 跨供应商会话接力（Handoff）；
  10. OAuth 令牌刷新与登录中途取消。

开发期直接用 `pi -e ./my-provider.ts` 调试；稳定后放入自动发现的扩展目录或打包成 [Pi Package](../pi-07-packages-mcp/index.md) 分发，在活跃会话修改代码后执行 `/reload` 即可生效。

---

### 4.6 Virtual Models：按任务动态路由与状态持久化

如果说 Custom Provider 解决的是「把模型接进来」，那么 **Virtual Models（虚拟模型）** 解决的就是「每次请求该派谁上场」。

你可以把它想象成一家软件公司的技术总监：用户只需要在 `/model` 里选中一个名叫 `router/auto` 的虚拟模型，背后的路由器会针对**每一次请求**动态决定派哪个物理模型和思考档位去处理——日常闲聊交给轻量小模型秒回，复杂架构重构交给旗舰推理模型深思熟虑。虚拟模型会像普通模型一样出现在 `/model`、`--model`、Scoped Models 和配置文件中，甚至可以挂在已有物理供应商名下（如 `openai-codex/auto`）。

#### 选择（Selection）与派发（Dispatch）彻底解耦

Pi 用一套非常清晰的双轨机制把「用户选了谁」和「实际谁回答的」完全分开：

```text
selected (virtual model, virtual level)  ->  dispatched (physical model, physical level)
jev/auto:low                             ->  anthropic/claude-sonnet-4-5:high
```

注意：**虚拟思考档位（`virtual level`）只是传给路由器的输入信号**，具体怎么解读完全由路由器说了算，不必与底层推理预算一一对应。

| 维度 | 选择层（Selection） | 派发层（Dispatch） |
|---|---|---|
| 持久化载体 | `model_change` 与 `thinking_level_change` 条目 | 每条助手消息上的 `provider`、`api`、`model`、`thinkingLevel` |
| 可见位置 | `ctx.model`、`ctx.thinkingLevel`、`PI_MODEL`、`PI_REASONING_LEVEL`、`/model` | 每轮回复的助手消息本身 |

这种双轨设计带来了三个绝妙的工程好处：

1. **供应商零感知与无痛回放**：发给底层供应商的永远是物理模型，助手消息记录的也是物理模型，因此跨不同物理模型回放会话与人工手动切模型完全等价。恢复旧会话时 Pi 会按最新 `model_change` 还原虚拟模型；即使该虚拟模型后来被卸载了，也会优雅回退到最后回答过的物理模型。
2. **透明的状态栏与精细账单**：交互式页脚会同时展示选择与当前路由目标（例如 `auto • high → gpt-5.6-luna • medium`），而 `/session` 会按每个实际消耗的**物理模型**分别核算费用。
3. **双层上下文窗口与智能预压缩**：上下文占用统计优先参考最近一次回复的物理模型窗口上限（哪怕那条回复发生在切换到虚拟模型之前；尚无回复时回退到虚拟模型声明的上限）。触发压缩前，Pi 不仅检查当前上限，还会**再检查一次本次路由目标物理模型的窗口上限**——如果目标小模型的窗口装不下当前对话，Pi 会**先压缩、再按路由器选定的路线发送**，绝不私自篡改路由决定。

#### 注册一个虚拟模型：`pi.registerVirtualModel()`

```typescript
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

export default function (pi: ExtensionAPI) {
  pi.registerVirtualModel({
    provider: "router",
    id: "auto",
    name: "Auto",
    thinkingLevels: ["low", "high"],
    route(request, ctx) {
      // 工具续传与失败重试尽量留在当前处理该轮的物理模型，保住 Prompt Cache 与思考签名
      const sticky = request.failed ?? request.previous;
      if (request.reason !== "user" && sticky) {
        return { model: sticky.model, thinkingLevel: sticky.thinkingLevel ?? "medium" };
      }

      const id = request.thinkingLevel === "high" ? "claude-sonnet-4-5" : "claude-haiku-4-5";
      return { model: ctx.modelRegistry.find("anthropic", id)!, thinkingLevel: "medium" };
    },
  });
}
```

关键字段与注册规则：

- `provider`：挂靠的供应商 ID。若挂在物理供应商名下，仅当该物理供应商已配凭证时可用；若使用无物理供应商占用的虚拟 ID（如 `"router"`），则始终可用。
- `id`：不可与该供应商的物理模型 ID 冲突；若后续目录刷新冒出了同 ID 的物理模型，虚拟模型会遮蔽它。
- `thinkingLevels`：供用户选择的思考档位列表，默认 `["off"]`。
- `contextWindow` / `maxTokens`：首条回复产生前展示的预估上限，不填则显示为未知。
- `input`：声明接受的输入类型，默认同时支持文本与图像（路由到的物理模型若不支持图像，会自动收到占位符）。
- **注销与 SDK 用法**：排队与 `/reload` 规则与 `pi.registerProvider()` 一致；重复注册同 `(provider, id)` 会覆盖；需用 `pi.unregisterVirtualModel(provider, id)` 移除（注意 **`pi.unregisterProvider()` 不会顺带移除虚拟模型**）。在 SDK 中无需扩展即可直接调用 `modelRuntime.registerVirtualModel(definition)`。

#### 路由回调 `route(request, ctx)` 详解

每次使用虚拟模型发起请求前，Pi 都会调用 `route(request, ctx)` 并期待返回 `{ model, thinkingLevel, state? }`。返回的 `model` 必须是通过 `ctx.modelRegistry` 查到的、且所属供应商已配置凭证的**物理模型**（禁止路由到另一个虚拟模型，否则、或抛错、或无凭证都会使本次请求直接返回错误响应）；Pi 会自动将 `thinkingLevel` 钳位（clamp）到目标物理模型支持的范围内。

`request` 参数字段一览：

| 字段 | 含义 |
|---|---|
| `model`、`thinkingLevel` | 当前选中的虚拟模型与虚拟思考档位 |
| `reason` | 本次请求的触发原因（见下表） |
| `previous` | `messages` 中最近一次成功回复的物理模型与思考档位 |
| `failed` | 仅在 `retry` 时存在：上次失败请求的物理模型、思考档位与助手 `message`（含 `stopReason` 和 `errorMessage`，该失败消息已不在 `messages` 中）；若路由函数本身失败则缺席 |
| `state` | 当前会话分支上一次返回的路由器状态 |
| `messages` | 本次请求的完整对话消息（包含系统消息） |
| `signal` | 本次请求的 `AbortSignal` |

四种 `reason` 触发原因：

| `reason` | 对应场景 |
|---|---|
| `user` | 用户发消息后的首次请求（含 steering 实时纠偏与 follow-up 追问） |
| `continuation` | Agent 循环内的其他请求（例如工具结果回传、扩展注入消息之后） |
| `retry` | 请求失败后的自动重试（包括上下文溢出压缩之后的重试） |
| `direct` | Agent 循环之外的直连请求（例如压缩摘要生成，或扩展手动调用 `ctx.modelRegistry.streamSimple()`） |

> **缓存与故障切换策略**：在 `continuation` 时返回 `previous`、在 `retry` 时返回 `failed`，可以最大程度保住供应商的 Prompt Cache 与思考签名（Thinking Signatures）。跨轮切换物理模型完全合法，但会丢失一次缓存；而在 `retry` 时，如果发现 `failed.message.errorMessage` 提示原供应商过载或上下文溢出，也可以主动改道切换到备用大窗口/高可用物理模型！

#### 维护分支感知的路由状态与调用分类器

有时你的路由决策依赖于会话文本里没有记录的隐式信息——比如当前正处于「规划阶段（plan）」还是「编码阶段（build）」，或者某个分类器对本轮难度的打分。只需在 `route()` 返回值里附带 `state`，Pi 就会自动把它存入当前会话分支并在后续请求中作为 `request.state` 交还给你：

```typescript
pi.registerVirtualModel<{ phase: "plan" | "build" }>({
  provider: "router",
  id: "phased",
  name: "Phased",
  route(request, ctx) {
    const state = request.state ?? { phase: "plan" };
    const id = state.phase === "plan" ? "claude-opus-4-5" : "claude-haiku-4-5";
    return {
      model: ctx.modelRegistry.find("anthropic", id)!,
      thinkingLevel: "medium",
      state, // 传回原引用 request.state 不会重复写入新条目
    };
  },
});
```

使用路由 `state` 必须记住四条规则：

1. **必须可 JSON 序列化**。返回 `undefined` 或直接返回 `request.state` 原引用本身，表示保持现有状态不变。
2. **仅在状态真正变化时返回新对象**：只要返回了任何其他对象（即使字段值与旧状态完全相同），Pi 都会在发出请求前将其作为新状态落盘，并且即使后续模型请求失败，该状态仍会保留。
3. **自动跟随会话树并穿越压缩**：`/tree` 切分支、`/fork` 分叉都会精确看到各自分支的状态，且上下文压缩不会抹掉它。
4. **`direct` 请求无状态**：直连请求收不到 `state`，返回的状态也会被忽略。

更进一步，路由器还可以在 `route()` 中先通过 `ctx.modelRegistry.findOfType("classifier", provider, id)` 找到分类器模型，再调用 `ctx.modelRegistry.classify()` 做实时难度评估（注意这会增加首 Token 延迟）。官方示例 [`jev-router.ts`](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/examples/extensions/jev-router.ts) 就是一个经典范本：它先用 Jev 分类器挑选强力模型完成规划并落盘第一次文件修改，随后主动切换一次到高性价比模型收尾——只付出一次 Prompt Cache 未命中的代价，就换来了质量与成本的双赢，整个阶段流转都靠路由 `state` 丝滑管理。

---

## 五、官方扩展示例速查表

Pi 仓库的 [`packages/coding-agent/examples/extensions/`](https://github.com/earendil-works/pi/tree/main/packages/coding-agent/examples/extensions) 收录了数十个经过持续验证的参考实现。开发进阶扩展前，强烈建议先按图索骥找到最接近的范本：

| 分类 | 示例文件 | 核心示范能力与关键 API |
|---|---|---|
| **自定义工具** | `todo.ts`、`structured-output.ts`、`truncated-tool.ts`、`tic-tac-toe.ts` | 分支感知 `details` 状态、`terminate: true` 提前终止、`truncateHead` 截断、`executionMode: "sequential"` |
| **工具覆盖与渲染** | `tool-override.ts`、`built-in-tool-renderer.ts`、`minimal-mode.ts`、`dynamic-tools.ts` | 同名覆盖内置工具、`create*ToolDefinition`、`renderShell`/`renderCall`/`renderResult`、运行期动态注册 |
| **命令与交互向导** | `question.ts`、`questionnaire.ts`、`handoff.ts`、`qna.ts`、`reload-runtime.ts` | `ctx.ui.custom()` 交互向导、跨供应商交接、`ctx.reload()` + `agent_settled` |
| **安全门禁与事件** | `permission-gate.ts`、`project-trust.ts`、`protected-paths.ts`、`provider-payload.ts`、`debug-provider.ts` | `tool_call` 拦截、`project_trust` 信任判定、`before_provider_request` / `after_provider_response` / `provider_stream_event` |
| **压缩与 Git 自动化** | `custom-compaction.ts`、`trigger-compact.ts`、`git-checkpoint.ts`、`git-merge-and-resolve.ts`、`auto-commit-on-exit.ts` | `session_before_compact`、`compact()`、按轮 `git stash` 检查点、退出自动提交 |
| **TUI 与编辑增强** | `working-indicator.ts`、`github-issue-autocomplete.ts`、`custom-footer.ts`、`custom-header.ts`、`modal-editor.ts`、`widget-placement.ts`、`overlay-qa-tests.ts`、`timed-confirm.ts`、`mac-system-theme.ts`、`rpc-demo.ts` | `setWorkingIndicator`、`addAutocompleteProvider`、`setFooter`/`setHeader`、`CustomEditor`、全套 Overlay 选项、定时弹窗、主题自动跟随、RPC UI 演示 |
| **远程沙箱与多智能体** | `ssh.ts`、`interactive-shell.ts`、`gondolin/`、`subagent/` | 远程 Operations 代理、`user_bash`、`spawnHook`（`bash-spawn-hook.ts`）、微虚拟机隔离、子智能体派生 |
| **综合完整方案** | `plan-mode/`、`preset.ts`、`tools.ts`、`doom-overlay/` | 计划模式全套联动、可保存预设（`appendEntry`）、`SettingsList` 开关工具、连续刷新 Overlay 渲染 |
| **供应商与路由** | `custom-provider-anthropic/`、`custom-provider-gitlab-duo/`、`jev-router.ts` | `registerProvider` 代理与 OAuth 集成、`registerVirtualModel` 分阶段智能路由 |
| **消息、元数据与通信** | `message-renderer.ts`、`entry-renderer.ts`、`event-bus.ts`、`session-name.ts`、`bookmark.ts`、`dynamic-resources/`、`with-deps/` | `registerMessageRenderer`、`registerEntryRenderer`、`pi.events` 跨扩展通信、动态资源发现、带 npm 依赖的扩展包结构 |

---

## 动手试一试

下面三个渐进式实战练习，建议在本地新建一个临时扩展文件（如 `./advanced-lab.ts`）并通过 `pi -e ./advanced-lab.ts` 亲自跑通，直观感受四大高阶能力是如何严丝合缝协作的：

### 练习 1：验证分支感知状态与自定义渲染

1. 把本文第一节的 `my_tool` 与第 2.5 节的 `renderCall` / `renderResult` 合入 `./advanced-lab.ts`。
2. 启动 `pi -e ./advanced-lab.ts`，让模型先后调用两次 `my_tool` 添加 `"Task A"` 和 `"Task B"`，按 `Ctrl+O` 观察折叠态与展开态切换（确认 `context.keyHint("app.tools.expand", ...)` 正确显示当前快捷键）。
3. 执行 `/tree` 回到只添加了 `"Task A"` 时的节点，再让模型添加 `"Task C"`——展开结果你会发现列表里是 `["Task A", "Task C"]`，分支 B 的 `"Task B"` 已被彻底隔离。

### 练习 2：写一个带倒计时审批与宽字符保护的 TUI 选择器

1. 将第 3.6 节的 `pick-target` 命令加入扩展，并在选中 `"production"` 时追加一个 5 秒倒计时的 `ctx.ui.confirm("确认发布到生产环境？", "5 秒内未确认将自动取消", { timeout: 5000 })`。
2. 运行 `/pick-target`，故意把终端窗口拉得很窄（比如 30 列），再混入中文选项与 Emoji，观察 `truncateToWidth()` 如何防止任何一行溢出折行；测试超时 5 秒自动取消与手动按 `Esc` 的不同分支。

### 练习 3：搭建你的第一个双模型智能路由器

1. 把第 4.6 节的 `router/auto` 虚拟模型代码放入扩展，把其中的两个目标模型 ID 替换为你本机已配置好凭证的一快一慢两个物理模型（用 `pi --list-models` 查看可用 ID）。
2. 启动 `pi -e ./advanced-lab.ts --model router/auto:low`，观察底部页脚显示的 `auto • low → <轻量模型>`；接着执行 `/thinking` 切到 `high` 再提问，观察页脚自动切换为旗舰物理模型；最后运行 `/session`，核对系统是否已按实际调用的物理模型分开统计费用。

---

## 小结与下一步

到这里，你已经完整掌握了 Pi 扩展开发体系的「上半身与下半身」：

- 用 **`details` / `appendEntry` + `getBranch()` + `session_start`/`session_tree`** 守住状态与会话树的一致性；
- 用 **`withFileMutationQueue`、`truncateHead`/`truncateTail`、Pluggable Operations、`exposure` 与 `ctx.executeTool`** 打造安全、可控、可远程代理、可动态编排的生产级工具；
- 用 **`ctx.ui` 原语 + `@earendil-works/pi-tui` 组件、焦点传播、Overlay 与语义主题** 做出与 Pi 原生体验浑然一体的终端交互；
- 用 **`pi.registerProvider()` 与 `pi.registerVirtualModel()`** 把任意私有模型服务与动态选型路由无缝接管进 Pi 生态。

到此为止，我们一直在「人坐在终端前与 Pi 交互」的视角下折腾。下一篇，我们将彻底跳出交互式终端——深入 **CLI 自动化脚本集成、TypeScript SDK 嵌入式调用，以及基于沙箱脚本批量编排工具的 Codemode**，把 Pi 变成你 CI/CD 流水线和自有应用程序里的核心智能体引擎！

---

[上一篇：第 8 篇 扩展开发入门](../pi-08-extensions-core/index.md) · [返回第 1 篇总路线图](../pi-01-quickstart/index.md) · [下一篇：第 10 篇 自动化、SDK 与 Codemode](../pi-10-automation-sdk/index.md)
