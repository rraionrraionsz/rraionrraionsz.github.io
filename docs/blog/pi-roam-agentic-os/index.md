---
title: 读懂 Pi Roam：从终端 Agent 到 Agentic OS 的跨进程、持久化与隔离架构拆解
description: 深度梳理 Pi 官方新探索 Pi Roam 的全流程架构：以远程开发会话为线索，拆解 Chord 跨进程对象与双视图解耦、Facet 插件拆分、Session Worker 与 Harness 编排、Durable 幂等重放以及断线重连恢复边界，附 4 张原创中文架构图与源码阅读路线。
section: 博客
cover: covers/pi-roam-agentic-os.webp
order: -10
updated: "2026-12-22"
---

# 读懂 Pi Roam：从终端 Agent 到 Agentic OS 的跨进程、持久化与隔离架构拆解

2026 年 12 月 22 日 · Rraion

> 之前我刚把 [《Pi 终端 AI 智能体完全指南》（全 12 篇）](../pi-guide/index.md) 和 [《用 Pi 搭建全自动每日运维巡检工作流》](../pi-daily-ops-workflow/index.md) 整理上线，也在 [《读懂 Harness²、auto-harness 与 Jev 决策层》](../harness2-auto-harness-ops/index.md) 里探讨过外围 Harness 的演进。今天看到 **Chasen（[@chasen_liao](https://x.com/chasen_liao/status/2135194320194179431)）** 于 2026 年 12 月 22 日发表的 X 长文《Pi 官方做了一个 Agentic OS》，基于 `@earendil-works/*` 运行时快照 `ee5a7742` 对 Pi 官方新探索 **Pi Roam** 做了一次极其扎实的全流程源码拆解。表面看它是让 Pi 终于有了 GUI，但剥开外壳会发现它真正解决的是「多会话、跨进程、跨设备、崩溃可恢复」的 Agentic OS 底座问题。本文按技术层次系统重组这份拆解，并补绘了 4 张原创中文架构图与源码速查表，方便对照学习。

---

## 导读：从一个假设远程开发场景出发

理解一套复杂运行时最好的方式，是拿一条贯穿全链路的假设场景当探针。假设你在 Mac 上运行了一套 **Pi Roam**，项目代码位于一台通过 SSH 接入的 Linux 工作机上。你在浏览器里同时打开了两个会话：**会话 A** 负责检查代码，**会话 B** 在执行另一项独立任务。

现在你给会话 A 发了这样一条指令：

> 在远程项目目录里开一个交互式终端，跑 `npm run dev`，保持服务运行，再起三个子 Agent 分别检查入口代码、依赖配置和测试用例。

顺着这条指令，往后推演三个极其现实的工程拷问：

1. **跨设备接管**：等终端开始刷日志，你顺手关掉了电脑浏览器标签页；过了一会儿拿出手机连回同一套 Pi，点开刚才的终端，还能接着看实时输出吗？
2. **控制面重启**：如果中间连 Mac 上的 **Pi Server** 都重启了一次，只要远端 Linux 工作机上的 `pi-env` 和它托管的 `npm run dev` 还活着，终端还能重新接上、屏幕画面从哪恢复？
3. **临界点崩溃防重入**：最棘手的是——假如远端终端其实已经开好、Server 也记下了终端 ID，但 **Session Worker** 还没等到工具返回（比如还没等到启动日志里的 `ready in`）就崩溃了，恢复之后会不会再执行一次 `npm run dev`？

Pi Roam 的整套架构，正是为了干净利落地回答这三个问题。

---

## 一、四层运行时全景与两大底座

按 Pi Roam 内置的本地 Runner 来看，上面这次远程开发任务会横跨四个位置，彼此进程独立、职责边界清晰：

![Pi Roam 四层运行时全景与 Chord 双远程对象架构](fig-runtime-chord-objects.svg)
*点击图片可放大查看细节*

- **① 浏览器（桌面或手机）**：展示 Web App 与终端面板，实时查看终端列表与输出画面，不承载 Agent 循环。
- **② Pi Server（本机常驻，如 Mac 上）**：接入浏览器连接、负责身份路由、承载跨进程共享远程对象，并通过内置本地 Runner 按会话按需启动 Session Worker。
- **③ Session Worker（按会话启动）**：真正运行 Agent 循环、请求云端模型、执行工具逻辑，拿到工具结果后再决定下一步。
- **④ 远端 `pi-env`（SSH 工作机）与云端模型 Provider**：在远程工作目录里真正拉起 shell 和 `npm run dev` 开发服务的是工作机上的 `pi-env`；模型推理则在远端 Provider 完成。

回到开头的双会话场景：假设会话 A 里有 **1 个主 Agent + 3 个子 Agent**，会话 B 里有 **1 个主 Agent**，合起来一共是 **5 个 Agent、2 个 Session Worker**（A 的 4 个 Agent 全部在 Worker A 内，B 的主 Agent 在 Worker B 内），外加 1 个常驻 Pi Server 和远端 `pi-env` 托管的开发服务。

如果想在 Pi 主机上直接核对进程结构，只需运行：

```bash
pi-roam status
```

它会列出 Pi Server 的 PID 和当前活跃的 Session Worker；给会话 A 增派子 Agent 时，也能顺手观察到 Worker 进程列表并不会为每个子 Agent 新起进程。

由此可以得出处理「远程执行代码」类 Agent 请求的第一条铁律——必须把三件事拆开看：**Agent 进程跑在哪、命令在哪个环境执行、模型能看到哪些上下文**。而 Pi Roam 的 README 专门列出的两个底层库，恰好把这四层串成一个整体：

| 底层库 | 核心职责 | 解决的关键问题 |
| :--- | :--- | :--- |
| **Chord** | 跨进程通信与共享对象 | 浏览器、Pi Server 与 Session Worker 之间如何按契约寻址、远程调用与实时同步状态 |
| **Durable**（`@earendil-works/pi-durable`） | 任务持久化与崩溃恢复 | 追踪 Agent 一轮任务走到了哪一步检查点，进程重启后哪些工作能安全接着跑 |

---

## 二、Chord：跨进程对象、双视角解耦与双层权限隔离

浏览器、Pi Server 和 Session Worker 是三个独立进程。如果按传统 Web 架构手写跨进程通信，每增加一种能力（例如“Agent 开终端 → 侧栏立刻多出一行”）都要写创建接口、查询接口、增量推送、手机中途接入拉初始态，以及断线重连补漏逻辑。

**Chord** 选择把跨进程共享能力抽象成带 Schema 的**远程对象**。在 Pi Roam 的终端面板前端代码里，订阅整个会话的终端列表只需要一行：

```ts
const hold = useHeld(Terminals, { session }, PANE_READ)
```

等 `hold.kind` 变为 `ready`，界面直接读 `hold.held.data.terminals.rows` 即可——调用处甚至没有写任何请求 URL，Chord 会依据对象契约自动找到宿主。

### 1. 对象契约与双视图解耦：`Terminals` vs `TerminalTools`

翻开 `plugins/terminals/own.ts`，`Terminals` 对象的前半段声明极其克制，一口气定清了对象类型、实例选择键（`{ session }`）、承载宿主（`Server()`）以及可观察状态 Schema：

```ts
export const Terminals = terminalsPlugin.remote("terminals", {
  version: 1,
  params: { session: SessionId },
  hostAddress: () => Server(),
  admission: obj({}),
  state: {
    terminals: listOf(TerminalRow),
    screens: listOf(TerminalScreen),
  },
  // 省略方法声明（如 attach）
})
```

因为参数、状态和方法输入输出全部带 Schema，跨越进程边界时还能自动完成运行时校验。

更有意思的是往下翻同一个文件，会看到另一个对象 **`TerminalTools`**——它同样按 `session` 取实例、同样运行在 Server 上，但它的状态字段偏偏写成了一个空对象：

```ts
state: {}
```

为什么同一组终端要拆成两个远程对象？因为**人和 Agent 的消费模式完全不同**：

- **界面视角（`Terminals` · 有状态）**：浏览器侧栏必须持续知道会话里有哪些终端、当前屏幕摘要如何，所以用 `useHeld` 持有 `Terminals` 持续观察状态，并通过 `attach()` 申请实时终端连接。
- **Agent 视角（`TerminalTools` · 无状态）**：Agent 不需要订阅 UI 状态流，只需要在用到时调用 `open`、`send`、`read` 并拿到返回值，因此通过 `ctx.get` 获取引用即可。

两套远程对象的服务端实现，底层最终都会汇聚到同一个 **`TerminalHost`**（按会话与终端 ID 管理运行态）和 **`TerminalsStore`**。人和 Agent 看到的是同一组终端，却拥有各自最顺手的接口契约，互不干扰。

### 2. 异步解耦：为什么“创建成功”和“工具返回”是两个时间点

在 `plugins/terminals/tools.ts` 里，Agent 开终端的核心调用非常像本地方法：

```ts
const tools = await ctx.get(TerminalTools, { session })
const result = await tools.open({ key, location, command }, ctx)
```

第一行 `ctx.get` 拿到的是一个 `Reference` 引用，`await` 返回时对象已就绪且绑定所需状态已有初值；第二行 `tools.open(...)` 实际在 Pi Server 上执行：

1. Server 校验权限、定位目标工作机，通知远端 `pi-env` 打开终端并拿到终端标识；
2. Server 将新终端登记进 `TerminalHost` / `TerminalsStore`；
3. **关键分叉发生在这里**：

    - 订阅了 `Terminals` 的浏览器立即收到状态变更推送，侧栏立刻出现新终端；
    - 发起 `open` 的 Worker 往往还在继续等输出里出现某个启动关键字（例如 `ready in`），才会收到工具返回值。

因此，**「终端创建成功（页面已刷新列表）」与「Agent 收到工具返回值」天然是两个独立的时间点**——开头那个“终端已开但 Worker 崩了会不会重跑”的问题，就精确卡在这两步之间。

### 3. `get` / `hold` / `release` 与三层生命周期归属

针对工具和界面截然不同的等待诉求，Chord 提供了两个获取引用的 API：

- **`get`（给工具用）**：等到引用彻底就绪才返回，下一行可直接调用方法，拿不到就走失败分支。
- **`hold`（给界面用）**：立即返回句柄，便于 UI 先渲染加载态、暂时断线或无权限提示，随后持续同步服务端推送的状态副本（`useHeld` 即 Pi Roam 对 `hold` 的前端封装）。

消费端用完后调用 `release()` 释放引用和观察。当最后一份引用释放时，普通远程对象可以被回收，配置了 **`linger`** 的对象则会短暂保留一段时间，避免频繁抖动重建。

在实际使用中，最容易混淆的是**关掉网页标签页后，到底是谁决定各个对象还在不在**：

| 关掉页面以后 | 谁决定它还在不在 | 实际表现 |
| :--- | :--- | :--- |
| 页面持有的引用 | 页面与 Chord 连接的生命周期 | 关掉标签页后引用释放 |
| 会话里登记的终端 ID | Pi Server 上的 `TerminalsStore` | 记录仍保留，换设备可再次查到 |
| shell 里的开发服务（如 `npm run dev`） | 远端工作机上的 `pi-env` 和程序自身 | 即使电脑与手机页面全关，远端服务照样可能继续运行 |

### 4. 状态三分类与 `store.ts` 的克制落盘边界

Chord 将对象内部的状态与后台逻辑清晰地划分为三类：

- **`Document`**：需要持久落盘的 JSON 数据，在事务中更新并提交到 Chord 存储。
- **`Derive`**：由现有状态推导的计算值（例如当前调用者是否有权访问该会话），依赖变化时自动重算。
- **`Job`**：依附于对象运行的后台任务，发起它的方法返回后继续执行；但若涉及跨进程崩溃恢复，仍需交给持久化层（Durable）治理。

落到终端插件的 `store.ts`，落盘与不落盘划得极清：**只存每个会话有哪些终端，以及 Agent 发起操作时的调用键（`callKey`）**；屏幕标题、终端尺寸和源源不断刷新的实时输出一律不写进这份存储。这样既避免了高频日志刷爆状态库，也为后面的屏幕重建留出了明确边界。

### 5. 双层权限与会话隔离：不信任调用参数

Pi Roam 的隔离不是单点校验，而是**连接层 + 业务权限模型**双层叠加：

1. **第一层（Chord 连接侧隔离）**：假设会话 B 的 Worker 知道了会话 A 的 `session ID`，试图把 `ctx.get` 的参数篡改成 A 来给 A 的终端发命令，会直接被 `tools-object.ts` 里的 `admitOwnWorker` 挡在门外：

```ts
if (principal.kind !== "worker" || principal.session !== session)
  return constant(NOT_ITS_WORKER)
```

   原因在于 **`Principal`**（调用者身份）是由跨进程连接一侧确定的，篡改请求参数无法把 Worker B 伪装成 Worker A。而且 Chord 在区分远程对象实例时，除了对象类型和参数，还会纳入来自调用者身份的 **`principalKey`**——即便两个调用者请求同一种对象、传入相同参数，也可能绑定到完全隔离的实例上。

2. **第二层（Pi Roam `Place / Thing / tick` 模型）**：全局、项目、会话这类承载配置的容器叫 **`Place`**，放进去的机器配置、工具开关等具体条目叫 **`Thing`**；人或一组 Agent 被赋予角色，具体的 `Thing` 再声明该角色持有哪些权限（源码中称 **`tick`**）。具体到终端插件：

    - **Agent 调用**：同一会话内的主 Agent 与子 Agent 在角色系统里算同一方（工具清单可各自收窄）；过身份检查后，服务端还会核对 Agent 对目标机器是否具备 **`Work`** 权限，且开新终端时会确认会话中确实有对话在这台机器上工作。
    - **人操作终端**：区分 **`Read`**（只读观看）与 **`Use`**（交互输入）两档权限；即使客户端硬发按键包，服务端也会直接丢弃只读用户的输入。

---

## 三、插件机制（Facet / Registry）与 Worker、Harness、子 Agent 编排

追完一次 `open` 会发现，`terminals-pane.tsx`、`tools.ts`、`tools-object.ts`、`host.ts` 全都在同一个 `plugins/terminals/` 目录下，运行时却横跨浏览器、Pi Server 和 Session Worker 三个进程。Chord 用 **Facet** 和 **Registry** 优雅地解决了插件多端拆分问题。

![插件 Facet 三端拆分与会话 A 内 Harness 及主子 Agent 编排](fig-facets-worker-harness.svg)
*点击图片可放大查看细节*

### 1. `defineFacet` 三端拆分与 `pi-roam apply`

`plugins/terminals/` 把跨端共享的 `contract.ts`（工具开关与 ID）和 `own.ts`（远程对象契约）抽出来，再在 `web.tsx`、`server.ts`、`worker.ts` 三个入口分别调用 `defineFacet`：

- **浏览器 Facet（`web.tsx`）**：将终端面板挂载到会话侧栏，注册命令与工具卡片。
- **Worker Facet（`worker.ts`）**：从运行时拿到会话信息与 Harness，按会话开关把终端工具提供给 Agent。
- **Pi Server Facet（`server.ts`）**：入口非常凝练，紧挨着的 5 行调用分别装配存储、终端宿主管控、页面用对象、Agent 用对象与实时连接入口：

```ts
serveStore(host)
serveHost(host)
serveTerminals(host)
serveTerminalTools(host)
serveAttach(host)
```

各 Facet 提供的能力统一登记到 **`Registry`**，需要消费的宿主再从 Registry 按需读取。这样 Coding 应用不需要事先知道会装多少个侧栏面板，Harness 也不用硬编码导入全部工具插件。插件甚至可以按需只实现其中一两段——例如官方计数器脚手架就只写了网页和服务端 Facet，页面多出一个按钮，Agent 的工具列表完全不受影响。

改完插件代码后执行 **`pi-roam apply`**，变更会按目标宿主分发（包括正在运行中的 Worker），遇到确实需要重启底座的改动时命令会单独列出提示。至于更新终端插件时，正在跑的 `npm run dev` 为什么安然无恙？答案还是前面那条解耦原则：**长驻程序交给了远端 `pi-env` 托管**。

### 2. Worker 按需启停与 Harness 的 Code Mode 懒加载

一个项目里哪怕沉淀了几十个历史会话，Pi Roam 也不会常驻几十个空转进程。本地 Runner 只有在会话真正需要用到 Worker 时才 `fork` 进程；在当前版本里，当引用、调用、Job 和 `linger` 暂留对象全部清空且无其他工作占用时，**持续空闲 5 分钟后 Worker 会自行退出**。所以关掉浏览器标签页会不会导致 Worker 退出，取决于该会话还有没有其他在跑的工作。

Worker 启动后，由 `plugins/harness/` 负责装配对话环境：

- 模型与工作目录来自会话里的 Agent 配置；
- 指令（Prompt）、Skills、工具和 Hooks 则结合会话中生效的 `Thing` 以及各插件向 Harness 提供的能力动态装配。

在默认开启 **Code Mode** 的情况下，模型不会一上来就被塞进冗长的全量工具 JSON Schema，而是先看到命名空间（例如终端工具命名空间 `pi__terminals__tools`）与简短说明，需要具体签名时再按需查询：

```js
return await api("pi__terminals__tools")
```

假设启动脚本就绪时会打印 `ready in`，Agent 在 Code Mode 里调用交互式终端的写法非常直观：

```js
const dev = await tools.pi__terminals__tools__open({
  name: "dev",
  command: "npm run dev",
  match: "ready in"
})
return dev
```

这里有两个特别容易忽略的工程细节：

1. **`match` 只控制本次工具调用的返回时机**：一旦输出匹配到 `ready in`，`open` 就会返回；但远端开发服务本身会继续运行，后续随时还能用 `read` 读取新日志。
2. **交互式终端 ≠ 一次性 `bash`**：常规一次性命令仍应走普通 `bash`，不能把交互式终端插件的保活与重建机制套到所有 shell 命令上。

### 3. 主 Agent、子 Agent 与跨会话协作边界

回到会话 A，主 Agent 分派任务给三个子 Agent（分别检查入口代码、依赖配置、测试用例）时：

- **隔离的维度**：每个子 Agent 都拥有自己独立的 **Conversation**，可以独立指定模型、工作目录与收窄后的工具清单；主 Agent 可以给它们发消息、等回复、停止或归档。
- **共享的维度**：主 Agent 与三个子 Agent **全部归属于 Session Worker A 同一个进程**——一旦 Worker A 进程崩溃，这四段对话的执行都会同时受到影响。
- **跨会话协作**：如果会话 A 想找会话 B 的主 Agent 核对结果，不能直接跨进程穿透，必须走 **`agent-to-agent`** 插件，能否建联取决于两个会话所在的 Agent 网络、收件箱设置与权限策略。

---

## 四、Durable 持久化、幂等重放与多端故障恢复

现在终于可以正面拆解开头最棘手的问题：**远端 `npm run dev` 已经启动、Server 已登记终端 ID，但 Worker 在等到 `ready in` 之前崩溃了，恢复之后会不会重跑一遍？**

### 1. `Run` 与 `Task` 状态机检查点

`@earendil-works/pi-durable` 把一次“从收到用户输入到产出最终回答”的完整执行周期称为一个 **`Run`**，内部由多个带状态机检查点的 **`Task`** 组成：

```text
用户输入
  └─ pi.generation    模型推理，决定调用工具
       └─ pi.tool     打开终端，等待启动输出
            ↓         提交工具结果
     pi.generation    模型拿到结果，继续处理
            ↓
         最终回答
```

对话记录里能看到的消息和工具结果只是“已经发生的历史”，调度器真正依赖的是每一步落盘的检查点——据此判断哪个任务没做完、正在等谁、恢复后下一步该走哪条路径。

崩溃落点不同，处理语义完全不同：

- **崩在 `pi.generation`**：本次模型请求会被记为失败，后续按重试策略处理。
- **崩在 `pi.tool`**：最棘手，因为远端副作用（开终端、启服务、写文件）很可能已经真实发生。

### 2. `replay: "safe"` 的真正安全边界：稳定调用键 + 两段式拆分

Durable 在执行工具前会先记录调用意图。若执行中途进程崩溃，**只有显式声明了 `replay: "safe"` 的工具才会在恢复时自动重放**；未声明该标记的工具不会盲目重跑，而是向模型返回一条 `interrupted` 错误及已提交的部分输出。

打开终端插件的 `tools.ts`，会发现 `open` 确实声明了 `replay: "safe"`，并且传给 Server 的参数中带了一个关键字段 `key: callKey(api.taskId)`，其实现极其朴素：

```ts
function callKey(task: TaskId): string {
  return String(task)
}
```

同一个工具任务在恢复重放时，`api.taskId` 保持不变，因此 Server 收到的调用键 `key` 也完全一致。而在服务端 `tools-object.ts` 中，Pi Roam 把一次 `open` 拆成了**两段式操作**：先由 `host.once(session, key, ...)` 负责“只开一次终端”，等这一步完成后再调用 `readAfter` 等待并读取输出。

![Durable 崩溃重放时序与两段式幂等防重入决策](fig-durable-idempotent-replay.svg)
*点击图片可放大查看细节*

这两段式拆分在面对不同范围的故障时，会精确落入 **3 种恢复分支**：

1. **仅 Worker 崩溃，Pi Server 仍在线**：重放带着同一个 `key` 到达 Server——如果首次开终端尚未结束，重放会直接等待首次完成；如果结果已经登记，则直接复用原终端 ID 调用 `readAfter` 读输出，**绝不会再开第二个 shell 重跑 `npm run dev`**。
2. **Pi Server 中间也重启了**：`host.ts` 能识别出「存储里记录了该 `key` 已开始，但查不到完成结果且原执行 Host 已消失」的不确定状态，此时**直接拒绝自动重做**，并返回提示要求调用方用 `list` 或 `read` 先核查远端现场。
3. **模型看到报错后主动重新调用一次 `open`**：这在 Durable 眼里是一轮全新的 `pi.tool` 任务，`taskId` 已经改变，旧调用键管不住这次新调用。

所以，给工具贴上 `replay: "safe"` 绝不等于自动安全——**真正守住安全边界的是工具实现本身**：它靠什么稳定标识认出上一次调用，以及在状态不确定时是否宁可拒绝重做也不盲目重试。

### 3. 手机半路重连与 Server 重启后的屏幕重建

接着看第二个场景：关掉电脑标签页，拿出手机点开刚才的终端。

![手机半路重连 WebSocket 链路与 Server 重启屏幕重建](fig-reconnect-recovery.svg)
*点击图片可放大查看细节*

只要 Pi Server 仍在线，手机端的重连链路极其利落：

1. 手机浏览器通过 Chord 持有 `Terminals`，拉取会话里的终端列表；
2. 选中目标终端 ID 调用 `attach`，Server 校验 `Read` / `Use` 权限后返回一条**一次性连接地址**；
3. 浏览器凭一次性地址建立专门传输终端流的 **WebSocket**（`attach-socket.ts`）；
4. 新连接一建立，Server **先推送当前完整屏幕快照，随后持续推送增量输出**；若用户具备 `Use` 权限，按键沿 `手机 → Server → 工作机` 回传，若只有 `Read` 权限，服务端直接丢弃输入。

那么问题来了：前面说过 `store.ts` 并没有把实时输出落盘，如果中间 **Pi Server 重启了**，重连上去的屏幕快照是从哪变出来的？答案藏在 `plugins/terminals/host.ts` 开头：

- **Pi Server 重启后**：从 `TerminalsStore` 找出存过的终端记录，重新连上工作机 `pi-env`，**从偏移量 0 把工作机仍保留的输出重新喂给一个新的无界面终端，从而重建当前屏幕画面**。
- **运行中 SSH 短暂断开、原 Host 仍在**：连接恢复后直接**从上次收到的位置尝试续接**，无需从头回放。

需要注意这一设计的客观边界：**重建出来的是当前终端画面，不能据此认为服务启动以来的全部历史日志都被永久落盘保存了**。

### 4. 五类故障场景恢复矩阵与排障建议

把贯穿全篇的远程开发场景拆开，五种最常见的断连与崩溃结果一目了然：

| 发生了什么 | 重新连上时会怎样 |
| :--- | :--- |
| **关掉电脑上的浏览器** | 仅释放页面引用；换手机重新获取终端列表，建立自己的专用 WebSocket 连接即可继续看 |
| **Session Worker 崩溃** | 新 Worker 按检查点恢复任务；工具能否自动重放取决于 `replay: "safe"` 声明与服务端幂等实现 |
| **Pi Server 重启** | 原 Worker 会停止；新 Server 按 `TerminalsStore` 记录重连远端程序并从偏移量 0 重建无界面终端画面 |
| **SSH 工作机暂时失联** | 只要远端 `pi-env` 和托管程序仍在，网络恢复后原 Host 会尝试从上次位置续接 |
| **远程机器关机** | 原进程已经真实结束，任何持久化检查点都无法让已消亡的进程继续运行 |

> **特别提示（极易踩坑）**：**归档或移除会话会直接终止该会话下的终端程序**，这与“关掉浏览器标签页”有本质区别，切勿混淆。

在日常实战排障中，如果看到 Agent 卡在「正在启动开发服务」，最稳妥的做法是**先打开终端列表，查看原终端里是否已经刷出启动日志、目标端口是否已被占用**，确认清楚再决定要不要让它重跑——因为 Worker 当初没等到的那句 `ready in`，很可能早就已经打印在远端终端里了。

---

## 五、给 AI Agent 架构师的 5 条核心启示

剥离 Pi Roam 的具体实现细节，这套 Agentic OS 探索最值得正在做长运行 Agent 系统的工程师直接吸收的，是以下 5 条架构原则：

1. **把进程、状态和执行环境彻底拆开**：不要把浏览器连接、Agent 推理循环和长驻业务服务绑在同一条生命周期里。Pi Roam 用 Server 管共享对象、Worker 按会话启停（空闲 5 分钟退出）、远端 `pi-env` 托管真实进程，从而保证关页面或 `pi-roam apply` 热更插件时，不会顺手带停正在跑的开发服务。
2. **给人与 Agent 暴露不同的对象视角**：界面需要持续观察状态（`Terminals`），Agent 只需要按需执行工具并拿结果（`TerminalTools` 保持 `state: {}`）。两者底层共用同一个 `TerminalHost`，比硬让 UI 和工具挤在同一套接口里清晰得多。
3. **划清「必须落盘」与「按需重建」的边界**：`store.ts` 只持久化终端清单和调用键，绝不把高频实时输出塞进核心状态库；SSH 闪断从上次位置续接，Server 重启则用工作机保留的输出重建屏幕，存储克制、恢复边界清晰。
4. **权限隔离绑在连接身份上，绝不信任调用参数**：Chord 用连接一侧确定的 `Principal` 和 `principalKey` 实现天然隔离，改参数无法越权；Pi Roam 再叠加 `Place / Thing / 角色 tick` 做细粒度控制，连只读用户的输入包都在服务端直接丢弃。
5. **想标 `replay: "safe"`，先做好幂等键与两段式拆分**：用稳定的 `callKey(api.taskId)` 配合 `host.once`，把“产生副作用的创建动作”和“等待结果的读取动作”拆成两步；遇到 Server 也重启、结果无法确认的灰色地带，**宁可拒绝重做并提示查现场，也绝不盲目重跑有副作用的命令**。

---

## 六、源码阅读路线速查表

以下路径均基于原作者本机 Pi Roam 运行时快照 **`ee5a7742`** 整理，相对根目录为 `@earendil-works/`，适合按主题顺藤摸瓜精读源码：

| 阅读主题 | 推荐入口文件（相对 `@earendil-works/`） | 重点检索关键词 / 关注点 |
| :--- | :--- | :--- |
| **进程与生命周期** | `pi-roam/README.md`、`pi-roam/plugins/runner/README.md` | 本地 Runner、Worker 按需 fork 与 5 分钟空闲退出、`pi-roam status` |
| **对象、引用与权限** | `chord/README.md`、`chord/docs/design.md`、`pi-roam/docs/target-api.md` | 搜 `principalKey`、`host.hold`、`hydrated`；对照 `Place / Thing / 角色 tick` |
| **插件与会话编排** | `pi-roam/docs/writing-plugins.md`、`pi-roam/plugins/{harness,subagents,agent-to-agent}/README.md` | `defineFacet`、`Registry`、Code Mode 懒加载、跨会话通信约束 |
| **终端调用全链路** | `pi-roam/plugins/terminals/` 下 `own.ts` → `tools.ts` → `tools-object.ts` → `host.ts` | 顺一次 `open` 跟到底，重点搜 `callKey`、`once`、`readAfter`、`admitOwnWorker` |
| **恢复与断线重连** | `pi-durable/README.md`、`pi-roam/plugins/terminals/{store.ts,attach-socket.ts,host.ts}` | 对照 `Persist and Resume` 与工具重放规则、一次性 WebSocket、偏移量 0 屏幕重建 |

---

## 参考与延伸阅读

- **原文出处**：Chasen（[@chasen_liao](https://x.com/chasen_liao/status/2135194320194179431)），《Pi 官方做了一个 Agentic OS》（发表于 2026 年 12 月 22 日，基于 `@earendil-works/*` 运行时快照 `ee5a7742`）。
- **站内 Pi 与 Agent 架构系列**：

    - [《Pi 终端 AI 智能体完全指南》（全 12 篇）](../pi-guide/index.md) — 从快速上手到扩展开发、SDK、Session 内部机制与 RPC 协议的系统中文手册；
    - [《用 Pi 搭建全自动每日运维巡检工作流：从思路设计到后台上线》](../pi-daily-ops-workflow/index.md) — 将 Pi 的 `AGENTS.md`、Skills 与只读工具限制落地为生产级定时巡检工作流；
    - [《读懂 Harness²、auto-harness 与 Jev 决策层》](../harness2-auto-harness-ops/index.md) — 探讨外围 Harness 持续演进、离线回归门禁与轻量决策层分层设计。
