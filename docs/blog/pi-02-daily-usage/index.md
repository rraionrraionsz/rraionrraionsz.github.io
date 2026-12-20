---
title: Pi 指南 02：终端日常实战——高效提问、实时纠偏与快捷键大全
description: 掌握 Pi 终端日常高频操作：@ 文件引用、图片粘贴、Steering 实时转向与 Follow-up 排队、! 命令直通、全量斜杠命令与 keybindings.json 快捷键定制。
section: 博客
cover: covers/pi-02-daily-usage.webp
order: 2
updated: "2026-12-20"
in_collection: pi-guide
stage: 入门实战
---

# Pi 指南 02：终端日常实战——高效提问、实时纠偏与快捷键大全

2026 年 12 月 20 日 · Rraion · 《Pi 终端 AI 智能体完全指南》第 2 / 12 篇

> **本篇定位**：零障碍驾驭 Pi 交互式终端，吃透日常开发 90% 的高频交互语法、全量 26 条内置斜杠命令与 90 项可定制快捷键。  
> **对应官方文档**：[Use Pi in the terminal](https://docs.pi.dev/latest/usage) · [Slash commands](https://docs.pi.dev/latest/slash-commands) · [Keybindings Reference](https://docs.pi.dev/latest/keybindings)  
> **系列导航**：[上一篇：第 1 篇 初识 Pi](../pi-01-quickstart/index.md) · [总路线图](../pi-01-quickstart/index.md) · [下一篇：第 3 篇 模型、Provider 认证与树状会话](../pi-03-models-sessions/index.md)

## 本篇导读

如果说第 1 篇是帮你拿到驾照、把车发动起来，那么这一篇就是真正坐进驾驶舱，熟悉方向盘、换挡杆、仪表盘和每一颗常用按键。

在终端里和 Pi 结对编程，很像身旁坐着一位手速极快的资深同事：你可以抬手指向某个源码文件（`@` 搜索引用）、把报错截图直接甩到他屏幕上（粘贴图片）、看他快改偏了立刻喊一嗓子纠偏（`Enter` 实时转向），或者把下一件待办先贴到白板上等他手头忙完再接力（`Alt+Enter` 排队追问），甚至顺手敲一行 `!git status` 把现场状态摆在两人面前。

学完本篇，你将系统掌握：

- **读懂终端界面**：清楚启动页眉、对话记录、编辑器边框与底部状态栏各自传递什么信号；
- **高效多模态输入**：熟练运用多行编辑、外部编辑器、`@` 路径检索、`Tab` 补全与图片粘贴；
- **运行中实时掌控**：分清 **Steering 实时转向** 与 **Follow-up 排队追问**，做到“边跑边改、中断不丢字”；
- **Shell 直通与会话流转**：用好 `!` / `!!` 区分“让 AI 看”与“只给自己看”，以及导出、分享与 `/debug` 排错；
- **全量命令与键位参考**：随时检索全部 26 条内置斜杠命令，并通过 `keybindings.json` 按自己的肌肉记忆定制 90 项内置动作。

---

## 一、看懂 Pi 交互界面：从启动目录到四个核心区域

日常使用 Pi，最基本也最关键的习惯是：**先 `cd` 进入目标项目目录，再运行 `pi`**。

工作目录不只是当前路径那么简单——Pi 会以这个目录为锚点，自动发现项目内的文件、指令文档（如项目规范）与本地配置，并按目录维度对自动保存的历史会话进行分组归档。如果你还没有完成安装或选好默认模型，可以先回到 [第 1 篇：初识 Pi](../pi-01-quickstart/index.md) 完成初始化。

当你首次在某个陌生项目目录中运行 `pi` 时，Pi 可能会先询问**是否信任该工作目录**，确认后才会加载其中的项目级资源（如项目配置、模板或扩展）。关于项目信任边界的完整机制，我们会在 [第 4 篇：安全防线与容器隔离](../pi-04-security-isolation/index.md) 中深入拆解。

进入交互模式后，整个终端屏幕由上到下清晰划分为四个协同区域：

![Pi 终端交互界面解剖与高频输入语法](fig-terminal-anatomy.svg)

*点击图片可放大查看细节*

1. **启动页眉（Startup Header）**：位于对话最顶部，列出本次会话自动发现并加载的项目指令文件与各类资源，一眼确认“AI 此刻脑子里装着哪些规则”。
2. **对话记录区（Transcript）**：完整呈现你的每一次提问、Pi 的文字回复、每一次工具调用（读文件、改代码、跑命令）及其执行结果与报错。Pi 在工作过程中会实时打印工具调用详情，你可以随时按 **`Ctrl+O`** 展开或折叠冗长的工具输出，按 **`Ctrl+T`** 显示或隐藏模型的思考过程（Thinking Blocks）。
3. **输入编辑器（Editor）**：你撰写提示词、斜杠命令和 `!` Shell 命令的主阵地。留意一个贴心的视觉细节——**编辑器的边框会直接反映当前的思考等级（Thinking Level）**，不用低头翻设置，看一眼边框就能感知模型此刻是“轻快直答”还是“深度推演”。
4. **底部状态栏（Footer）**：就像汽车仪表盘，动态展示当前工作目录、会话状态、正在使用的模型、上下文窗口占比，以及本轮会话累计消耗的 Token 用量与费用。

> **安全提醒：Pi 不会在每次工具调用前逐一弹窗确认**  
> 默认交互模式下，Pi 会自主串联读取、修改与执行命令的工具调用。请养成实时审阅所执行命令与文件改动的习惯；如果面对不受信任的代码仓库，或打算让 Pi 无人值守地运行长任务，务必配合沙箱或容器隔离环境使用，详见 [第 4 篇：安全防线与容器隔离](../pi-04-security-isolation/index.md)。

---

## 二、高效输入与多模态喂料：写得快、指得准

和 AI 协作时，把背景材料喂得越精准，返工就越少。Pi 的终端编辑器专门针对代码工程场景做了顺手打磨：

### 1. 发送、多行编辑与唤起外部编辑器

- **发送请求**：输入内容后直接按 **`Enter`** 发送。
- **插入换行**：想在终端里整理一份条理分明的多行需求，按 **`Shift+Enter`**（或 **`Ctrl+J`**）即可换行，不会误触发送。
- **超长提示词交给外部编辑器**：如果要写大段架构说明、需求文档或复杂重构清单，按 **`Ctrl+G`** 可以立刻把当前输入内容交给你熟悉的外部编辑器，保存退出后内容会自动回到 Pi 输入框。Pi 查找外部编辑器的优先级为：配置项 `externalEditor` → 环境变量 `$VISUAL` → `$EDITOR` → Windows 默认记事本（Notepad），其余平台默认 `nano`。

### 2. 精准引用文件：`@` 模糊检索与 `Tab` 补全

在终端里手敲一长串嵌套路径既慢又容易拼错，Pi 提供了两种极快的路径输入方式：

- **输入 `@` 打开模糊文件搜索**：键入 `@` 会立刻呼出项目文件检索面板。这里有一个非常值得记住的设计细节：**`@` 只负责唤起搜索器本身**——当你选中某个文件或目录后，Pi 插入输入框的是**纯路径文本**（不会残留 `@` 符号）；如果你选中的是一个文件夹，搜索面板会自动钻入该目录内部，方便你继续定位深层子文件。
- **按 `Tab` 补全路径**：已经手敲了路径前缀时，直接按 **`Tab`** 即可自动补全，同时 `Tab` 也是命令与上下文项的通用补全键。

### 3. 直接粘贴或拖拽图片（与文件）

遇到前端样式错位、终端报错截图或架构草图时，无需用文字费劲描述：

- **剪贴板粘贴**：直接把截图按 **`Ctrl+V`**（在 Windows 与 WSL 环境下同时支持 **`Alt+V`** 和 **`Ctrl+V`**）粘贴进输入框。在 macOS 上，该操作还支持直接粘贴剪贴板中的文件、图片或文本。
- **拖拽进终端**：在兼容的终端仿真器中，也可以直接从系统文件管理器把图片拖拽进 Pi 窗口。

> **跨终端快捷键小贴士**  
> 不同终端对 `Shift+Enter`、鼠标滚轮、内联图片和剪贴板粘贴的支持程度各有差异。如果你在 macOS Terminal、WezTerm、Ghostty 或 Windows Terminal 下遇到某些按键无响应，可按 [第 5 篇：本地大模型与全平台运行](../pi-05-local-platforms/index.md) 中的终端配置清单一次性配齐。

---

## 三、运行中实时纠偏：Steering 转向与 Follow-up 排队

传统聊天式 AI 最令人抓狂的体验之一，就是看着它思路越跑越偏，却只能干等它把几百行废话吐完，或者一刀切掉重头再来。

Pi 把**运行中插话**拆成了两种截然不同但高度互补的机制。打个生活里的比方：想象 Pi 是一位正在炒菜的主厨。

- 如果你突然发现他正要往锅里撒香菜，而你不吃香菜，你当场喊一句“别放香菜，改放葱花”——他把手头切菜的动作收尾，下一秒就顺着你的要求改了做法，这就是 **Steering（实时转向）**。
- 如果这道主菜正在顺利收汁，你想提前把“吃完再做一份水果沙拉”的点菜单挂到出菜架上，不打断他炒菜、等主菜装盘后再接手下一道，这就是 **Follow-up（排队追问）**。

![运行中纠偏：Steering 实时转向与 Follow-up 排队机制对比](fig-queue-steering.svg)

*点击图片可放大查看细节*

在 Pi 正在思考或执行工具期间，你随时可以继续敲字，并用下面四个动作精确控制节奏：

| 你想做什么 | macOS / Linux 操作 | Windows / WSL 默认操作 | 实际生效时机与行为 |
|---|---|---|---|
| **调整当前任务方向（Steering 实时转向）** | 输入内容后按 `Enter` | 输入内容后按 `Enter` | 等待当前这一轮回复及其工具调用结束后，立即作为下一轮推理的引导消息注入 |
| **在当前任务后追加后续工作（Follow-up 排队）** | 输入内容后按 `Alt+Enter` | 输入内容后按 `Ctrl+Q` | 先加入待办队列，等到 Pi 彻底完成当前整个任务后自动接力执行 |
| **把已排队的消息退回编辑器修改** | 按 `Alt+Up` | 按 `Alt+Q` | 将队列中尚未发出的消息撤回输入框，方便增删或改写 |
| **立刻中止当前任务** | 按 `Escape` | 按 `Escape` | 立即打断当前生成与执行，同时**自动把排队消息退回编辑器**，不会丢字 |

> **为什么 Windows / WSL 下 Follow-up 的默认键不同？**  
> Windows Terminal 默认把 `Alt+Enter` 保留为切换全屏的快捷键，直接抢走了按键事件。因此 Pi 在 Windows 与 WSL 环境下贴心地把 Follow-up 队列默认改到了 `Ctrl+Q`，把退回队列改到了 `Alt+Q`。如果你想在 Windows Terminal 里恢复 `Alt+Enter`，只需在终端配置里转发该按键，并在 `keybindings.json` 中重新绑定 `app.message.followUp`，详细步骤见 [第 5 篇：本地大模型与全平台运行](../pi-05-local-platforms/index.md)。

---

## 四、日常高频微操：切模型、管会话、直通 Shell 与分享排错

除了发提示词和实时纠偏，每天在终端里反复用得上的还有五类高频微操。

### 1. 随时切换模型、思考等级与偏好

在输入框键入 `/` 即可打开模糊搜索命令菜单，日常使用频率最高的模型与配置入口只有四个：

- **`/model`**（快捷键 **`Ctrl+L`**）：打开模型选择器，随时在轻量快模型与强推理模型之间切换。
- **`/thinking`**（快捷键 **`Shift+Tab`**）：设置或循环切换当前模型支持的思考深度，简单改字关低省钱省时间，啃复杂 Bug 拉高深度推理。
- **`/login`** 与 **`/logout`**：交互式添加或移除各模型服务商（Provider）的认证凭据。
- **`/settings`**：打开交互式设置面板，随手调整常用偏好。

此外，你安装的提示词模板（Prompt Templates）、技能（Skills）和扩展（Extensions）都会往同一个 `/` 菜单里注册新命令。关于模型体系与配置层级的深入玩法，请参考 [第 3 篇：模型、Provider 认证与树状会话](../pi-03-models-sessions/index.md) 与 [第 6 篇：打造专属工作流](../pi-06-customization/index.md)。

### 2. 无缝续写、重命名与重开会话

除非你主动关闭了会话持久化，否则 Pi 会自动保存每一次对话记录：

- **`/new`**：清空上下文，开启一段全新会话。
- **`/resume`**：打开会话选择器，切回另一段历史会话。
- **`/name [name]`**：给当前会话起一个一眼能认出的名字（不带参数时显示当前名称）。
- **`/session`**：查看当前会话的落盘文件路径、会话 ID、消息条数、Token 消耗与累计费用。

当你想在不破坏当前进度的前提下尝试另一条技术路线时，可以用 **`/tree`**、**`/fork`** 或 **`/clone`** 进行分支探索；对话太长导致上下文告急时，用 **`/compact`** 压缩历史记录（完整工作流详见 [第 3 篇：模型、Provider 认证与树状会话](../pi-03-models-sessions/index.md)）。

哪怕已经退出了 Pi，只要回到同一个项目目录，在终端里执行下面这行命令，就能瞬间续接最近一次会话：

```bash
pi --continue
```

### 3. 终端命令直通车：`!` 与 `!!` 的黄金区分

写代码时经常想顺手看一眼 `git status`、跑个单测或查一下端口占用，完全没必要切出 Pi 或另开终端分屏。Pi 支持用感叹号前缀直接运行本地 Shell 命令，而且非常讲究“上下文卫生”：

- **单感叹号 `!`（结果喂给 AI）**：执行命令，并把输出结果纳入当前对话记录，模型在下一轮回答时能够直接看到它。

```text
!git status
```

- **双感叹号 `!!`（仅给自己看）**：同样在终端里执行命令并把输出展示给你，但**不会把输出发送给模型**。查大段日志、翻目录清单或随手检查环境时用 `!!`，既不浪费 Token，也不会污染 AI 的注意力。

```text
!!git log -n 10 --oneline
```

### 4. 复制、导出与安全分享结果

完成一段精彩排障或方案设计后，你可以用三种方式带走成果：

- **一键复制回复**：按 **`Ctrl+X`** 或运行 **`/copy`**，直接复制最后一条助手回复到系统剪贴板。
- **导出本地归档**：运行 **`/export [path]`**，将整段会话导出为便于浏览器阅读的 **HTML** 文件，或保留完整结构的 **JSONL** 文件。
- **在线分享链接**：运行 **`/share`**，上传当前会话并返回一个可在线浏览的链接。默认上传策略如下：
  - 如果你已通过 **Radius** 完成身份认证，上传产物默认对你的 Radius 组织成员可见；
  - 否则，Pi 会通过 GitHub CLI（`gh`）创建一个**私有（Private）GitHub Gist** 并给出查看链接；
  - 你也可以在配置文件中通过 `sessionShareDestination` 设置项（可选 `"auto"`、`"gist"`、`"radius"`）强制锁定分享目标，详见 [第 6 篇：打造专属工作流](../pi-06-customization/index.md)。

> **导出与分享前的隐私自查**  
> 在运行 `/export` 或 `/share` 之前，请务必先回顾整段会话内容。会话记录中可能包含你输入过的提示词、工具参数、命令输出、本地源码片段，以及排错过程中无意打印出来的密钥或凭据。

### 5. 终端模式切换与 `/debug` 诊断信息收集

- **两种 TUI 显示模式**：
  - **`fullscreen`（全屏模式，默认）**：编辑器和底部状态栏牢牢固定在窗口下方，对话记录在上方独立滚动，观感清爽，还内置全屏搜索与按提问跳转；
  - **`regular`（常规模式）**：直接使用终端自带的原生滚屏缓冲区，适合习惯用终端原生回滚与选中复制的用户。
  - 你随时可以在 **`/settings`** 里切换，或在启动命令行通过 `--tui-mode <mode>`（`fullscreen` 或 `regular`）临时指定。
- **查看当前生效快捷键**：随时运行 **`/hotkeys`**，直接打印当前会话里主编辑器和应用层实际生效的全部键位，排查键位覆盖或平台差异时格外好用。
- **收集诊断日志（`/debug`）**：当遇到终端渲染异常、布局错乱或会话状态诡异时，运行 **`/debug`**。Pi 会把当前已渲染的终端画面行以及完整的会话消息一并写入代理目录（Agent Directory，默认 `~/.pi/agent`）下的 `pi-debug.log` 文件中。**注意**：在把 `pi-debug.log` 发给他人或提 Issue 前，同样请先审阅脱敏——里面可能包含提示词、模型回复、工具输出、文件内容与原始终端数据。

---

## 五、内置斜杠命令完全速查表

在 Pi 编辑器里键入 **`/`** 即可模糊检索当前会话可用的全部命令。下表完整收录了当前版本 Pi 的全部 **26 条内置斜杠命令**，按使用场景分为四大类，方便随时查阅。

### 1. 模型与设置

| 命令 | 说明 |
|---|---|
| `/settings` | 打开交互式设置面板 |
| `/model [provider/model]` | 打开模型选择器，或直接切换到指定模型 |
| `/thinking [level]` | 打开思考等级选择器，或直接设置思考等级 |
| `/scoped-models` | 配置交互式快捷轮换（`Ctrl+P` / `Shift+Ctrl+P`）所使用的模型范围与顺序 |
| `/login [provider]` | 为指定或交互选择的 Provider 添加认证凭据 |
| `/logout` | 移除已保存的 Provider 认证凭据 |
| `/llama` | 管理已配置的 `llama.cpp` 路由服务器上的本地模型（详见 [第 5 篇](../pi-05-local-platforms/index.md)） |

### 2. 会话与上下文

| 命令 | 说明 |
|---|---|
| `/new` | 开启一段全新的空白会话 |
| `/resume` | 打开历史会话选择器并恢复指定会话 |
| `/name [name]` | 设置当前会话的显示名称；省略参数时显示当前名称 |
| `/session` | 查看当前会话文件路径、ID、消息数、Token 用量与累计费用 |
| `/tree` | 打开会话树导航器，在历史分支节点间自由穿梭 |
| `/fork` | 从某一条历史用户消息处分叉出一条新会话 |
| `/clone` | 在当前位置完整复制出一份独立会话副本 |
| `/compact [instructions]` | 压缩当前上下文历史，可附带自定义压缩指令（如保留特定文件或结论） |
| `/import <path>` | 导入一个 JSONL 会话文件，并保留其原始会话 ID 与工作目录 |

### 3. 导出、分享与反馈

| 命令 | 说明 |
|---|---|
| `/copy` | 复制最后一条助手回复到剪贴板 |
| `/export [path]` | 将当前会话导出为 HTML 或 JSONL 文件 |
| `/share` | 上传当前会话并返回在线浏览链接 |
| `/bug [description]` | 为 Pi 开发者准备一份私有 Bug 报告 |

> **提示**：导出或分享前务必复查会话历史，确认其中未夹带敏感源码、命令输出或明文密钥。

### 4. 运行时与项目治理

| 命令 | 说明 |
|---|---|
| `/trust` | 将当前项目的信任决策持久化保存，供后续 Pi 进程直接复用 |
| `/mcp` | 管理 MCP 服务器：登录认证、重连、启用或禁用，以及调整工具暴露方式（详见 [第 7 篇](../pi-07-packages-mcp/index.md)） |
| `/reload` | 热重载快捷键（`keybindings.json`）、扩展、Skills、提示词模板、主题与上下文文件 |
| `/hotkeys` | 显示当前会话中生效的键盘快捷键清单 |
| `/changelog` | 查看 Pi 的版本更新日志 |
| `/quit` | 退出 Pi |

### 5. 由外部资源动态扩展的命令

除了上面 26 条内置命令外，你加载的各类资源还会往 `/` 菜单里自动“长出”新命令，因此**在 Pi 中敲 `/` 弹出的实时菜单，才是当前会话最准确的命令权威清单**：

- **扩展（Extensions）**：可以注册带有自定义参数与自动补全逻辑的专属斜杠命令（详见 [第 8 篇：扩展开发入门](../pi-08-extensions-core/index.md)）；
- **提示词模板（Prompt Templates）**：每个已发现的模板都会以自身模板名作为斜杠命令直接调用（详见 [第 6 篇：打造专属工作流](../pi-06-customization/index.md)）；
- **技能（Skills）**：当启用了技能命令后，每个 Skill 会以 `/skill:name` 的形式出现在命令菜单中（详见 [第 6 篇：打造专属工作流](../pi-06-customization/index.md)）。

每当你新增或修改了命令类资源文件，只需在当前会话中执行一次 **`/reload`** 即可立刻生效，无需退出重启。

---

## 六、快捷键定制完全手册（`keybindings.json`）

Pi 把终端 UI 与应用层的所有交互能力都抽象成了带命名空间的**具名动作（Action）**，例如 `app.session.new`、`tui.altScreen.pageUp`。你不仅可以改写默认键位，还能给那些“默认未绑定快捷键”的高频动作（比如一键打开 `/tree`、一键新建会话、半页滚动对话）绑上最顺手的组合键。

### 1. 配置文件路径与生效规则

在你的代理目录（`<agent-dir>`，默认是 `~/.pi/agent`，完整路径规则见 [第 6 篇](../pi-06-customization/index.md)）中创建或编辑：

```text
~/.pi/agent/keybindings.json
```

每个 Action 既可以映射到**单个键位字符串**，也可以映射到**一组键位数组**。强烈建议在首行加上 `$schema` 字段，这样在 VS Code 等编辑器里就能直接获得全部 Action 名称与语法的自动补全：

```json
{
  "$schema": "https://pi.dev/schemas/keybindings.schema.json",
  "app.session.new": "ctrl+shift+n",
  "app.session.tree": ["ctrl+shift+t", "alt+shift+t"]
}
```

三条核心规则要记牢：

1. **覆盖而非追加**：只要在 `keybindings.json` 中为某个 Action 配置了值，它就会**完全替换**该 Action 的默认键位。
2. **空数组即禁用**：把某个 Action 设为 `[]`，就能彻底关闭它的快捷键响应，避免和其他工具撞车。例如禁用全屏模式下的 `PageUp` 滚动：

```json
{
  "tui.altScreen.pageUp": []
}
```

3. **热重载即刻生效**：保存 `keybindings.json` 后，回到正在运行的 Pi 输入 **`/reload`**，新键位马上生效，再用 **`/hotkeys`** 一眼确认。

### 2. 按键语法规范

键位统一写成 **`modifier+key`** 形式，修饰键可以自由组合，全部使用小写写法：

- **修饰键（Modifiers）**：`ctrl`、`shift`、`alt`、`super`
- **字母键（Letters）**：`a` 到 `z`
- **数字键（Digits）**：`0` 到 `9`
- **特殊键（Special）**：`escape`、`esc`、`enter`、`return`、`tab`、`space`、`backspace`、`delete`、`insert`、`clear`、`home`、`end`、`pageUp`、`pageDown`、`up`、`down`、`left`、`right`
- **功能键（Function）**：`f1` 到 `f12`
- **符号键（Symbols）**：`` ` ``、`-`、`=`、`[`、`]`、`\`、`;`、`'`、`,`、`.`、`/`、`!`、`@`、`#`、`$`、`%`、`^`、`&`、`*`、`(`、`)`、`_`、`+`、`|`、`~`、`{`、`}`、`:`、`<`、`>`、`?`

合法组合示例：`ctrl+shift+x`、`alt+ctrl+x`、`ctrl+shift+alt+x`、`super+k`、`ctrl+super+k`、`ctrl+1`。

> **关于 `super` 键（macOS Command / Windows Win 键）的兼容性提示**  
> `super` 组合键要求终端能够单独上报该修饰键状态（通常依赖 **Kitty 键盘协议**）。如果所用终端不支持该协议，绑定到 `super` 的快捷键可能无法触发。

---

### 3. 全量内置 Action 快捷键对照表（90 项全收录）

下面按官方文档的 10 个功能模块，完整列出所有可绑定的 Action ID、各平台默认按键与中文语义。你可以先记住最常用的 10 来个，其余当作随手可查的字典。

#### 3.1 终端 UI：光标移动与历史浏览

Pi 的编辑器兼容经典 Readline / Emacs 风格移动键（`ctrl+a` / `ctrl+e` / `ctrl+b` / `ctrl+f`），老终端用户可以零成本上手：

| Action ID | 默认按键 | 功能说明 |
|---|---|---|
| `tui.editor.cursorUp` | `up` | 光标上移；位于首行时向上翻阅更早的历史提示词 |
| `tui.editor.cursorDown` | `down` | 光标下移；位于末行时向下翻阅更新的历史提示词 |
| `tui.editor.historyPrevious` | 无 | 无论光标在何处，直接切换到上一条历史提示词 |
| `tui.editor.historyNext` | 无 | 无论光标在何处，直接切换到下一条历史提示词 |
| `tui.editor.cursorLeft` | `left`、`ctrl+b` | 光标左移一个字符 |
| `tui.editor.cursorRight` | `right`、`ctrl+f` | 光标右移一个字符 |
| `tui.editor.cursorWordLeft` | `alt+left`、`ctrl+left`、`alt+b` | 光标向左移动一个词 |
| `tui.editor.cursorWordRight` | `alt+right`、`ctrl+right`、`alt+f` | 光标向右移动一个词 |
| `tui.editor.cursorLineStart` | `home`、`ctrl+a` | 移动到当前行首 |
| `tui.editor.cursorLineEnd` | `end`、`ctrl+e` | 移动到当前行尾 |
| `tui.editor.jumpForward` | `ctrl+]` | 向前跳转到指定字符 |
| `tui.editor.jumpBackward` | `ctrl+alt+]` | 向后跳转到指定字符 |
| `tui.editor.pageUp` | `pageUp`、`ctrl+pageUp` | 编辑器向上翻页 |
| `tui.editor.pageDown` | `pageDown`、`ctrl+pageDown` | 编辑器向下翻页 |

> **优先级说明**：专用历史浏览动作（`tui.editor.historyPrevious` 与 `tui.editor.historyNext`）不受当前多行光标位置限制，直接切换历史记录，并且**优先于**绑定了相同按键的应用级动作。

#### 3.2 终端 UI：文本编辑

同样内建了删词、删到行首/行尾以及 Kill Ring 粘贴轮换（`yank` / `yankPop`）能力：

| Action ID | 默认按键 | 功能说明 |
|---|---|---|
| `tui.editor.deleteCharBackward` | `backspace`、`shift+backspace` | 向后删除一个字符（退格） |
| `tui.editor.deleteCharForward` | `delete`、`shift+delete`、`ctrl+d` | 向前删除光标处字符 |
| `tui.editor.deleteWordBackward` | `ctrl+w`、`alt+backspace` | 向后删除一个词 |
| `tui.editor.deleteWordForward` | `alt+d`、`alt+delete` | 向前删除一个词 |
| `tui.editor.deleteToLineStart` | `ctrl+u` | 删除光标到行首的内容 |
| `tui.editor.deleteToLineEnd` | `ctrl+k` | 删除光标到行尾的内容 |
| `tui.editor.yank` | `ctrl+y` | 粘贴最近一次被删除（kill）的文本 |
| `tui.editor.yankPop` | `alt+y` | 在 `yank` 之后循环切换更早删除的文本片段 |
| `tui.editor.undo` | `ctrl+-`（Windows 为 `ctrl+z`；WSL 为 `alt+z`） | 撤销上一次编辑操作 |

#### 3.3 终端 UI：输入与列表选择

| Action ID | 默认按键 | 功能说明 |
|---|---|---|
| `tui.input.newLine` | `shift+enter`、`ctrl+j` | 插入换行符 |
| `tui.input.submit` | `enter` | 提交当前输入内容 |
| `tui.input.tab` | `tab` | Tab 补全或触发自动补全 |
| `tui.input.copy` | `ctrl+c` | 复制当前选区内容 |
| `tui.select.up` | `up` | 列表中向上移动选项 |
| `tui.select.down` | `down` | 列表中向下移动选项 |
| `tui.select.pageUp` | `pageUp` | 列表中向上翻页 |
| `tui.select.pageDown` | `pageDown` | 列表中向下翻页 |
| `tui.select.confirm` | `enter` | 确认当前选中项 |
| `tui.select.cancel` | `escape`、`ctrl+c` | 取消当前选择 |

#### 3.4 终端 UI：全屏模式对话滚动与搜索

在默认的全屏模式（`fullscreen`）下，这组动作专门负责操控对话记录区，并且**优先于**绑定了相同按键的编辑器动作。不过当焦点正处于某个浮层或可滚动列表（如自动补全弹窗、`/settings` 面板、模型选择器）时，翻页与跳转动作会自动交还给当前列表（此时 `tui.select.pageUp` / `tui.select.pageDown` 负责移动列表选项），而**对话记录搜索动作依然随时可用**。

| Action ID | 默认按键 | 功能说明 |
|---|---|---|
| `tui.altScreen.pageUp` | `pageUp` | 对话记录向上翻一整页 |
| `tui.altScreen.pageDown` | `pageDown` | 对话记录向下翻一整页 |
| `tui.altScreen.halfPageUp` | 无 | 对话记录向上滚动半页 |
| `tui.altScreen.halfPageDown` | 无 | 对话记录向下滚动半页 |
| `tui.altScreen.lineUp` | 无 | 对话记录向上滚动一行 |
| `tui.altScreen.lineDown` | 无 | 对话记录向下滚动一行 |
| `tui.altScreen.previousPrompt` | `ctrl+shift+up`、`ctrl+up`（Windows 与 WSL 仅 `ctrl+up`） | 跳转到上一条标记消息（如上一轮提问） |
| `tui.altScreen.nextPrompt` | `ctrl+shift+down`、`ctrl+down`（Windows 与 WSL 仅 `ctrl+down`） | 跳转到下一条标记消息 |
| `tui.altScreen.search` | `ctrl+shift+f`（Windows 与 WSL 为 `ctrl+f`） | 在已渲染的对话记录中全文搜索 |
| `tui.altScreen.searchNext` | `enter`、`ctrl+g` | 搜索时跳转到下一个匹配项 |
| `tui.altScreen.searchPrevious` | `shift+enter`、`ctrl+shift+g` | 搜索时跳转到上一个匹配项 |
| `tui.altScreen.searchClose` | `escape` | 关闭对话记录搜索栏 |
| `tui.altScreen.top` | `ctrl+home` | 一键滚回对话记录最顶部 |
| `tui.altScreen.bottom` | `ctrl+end` | 一键滚回对话记录最底部，并恢复自动跟随新输出 |

#### 3.5 应用级控制

| Action ID | 默认按键 | 功能说明 |
|---|---|---|
| `app.interrupt` | `escape` | 取消或中止当前运行中的任务 |
| `app.clear` | `ctrl+c` | 第一次按清空输入框，连续第二次按退出 Pi |
| `app.exit` | `ctrl+d` | 当输入框为空时直接退出 Pi |
| `app.suspend` | `ctrl+z`（原生 Windows 默认无） | 将 Pi 挂起转入后台运行（随后可用 `fg` 切回） |
| `app.editor.external` | `ctrl+g` | 在外部编辑器中打开当前提示词（依次查找 `externalEditor`、`$VISUAL`、`$EDITOR`、Windows 默认 Notepad、其他平台默认 `nano`） |
| `app.clipboard.pasteImage` | `ctrl+v`（Windows 与 WSL 为 `alt+v`、`ctrl+v`） | 粘贴剪贴板中的图片或文本；在 macOS 上同时支持粘贴文件 |

> **原生 Windows 挂起行为说明**  
> 原生 Windows 终端不支持 Unix 作业控制（Job Control），因此 `app.suspend` 在原生 Windows 上默认不绑定按键；就算手动给它配置了快捷键，触发时 Pi 也只会显示一条状态提示而不会真正挂起进程。WSL 环境则完整保留标准的 `ctrl+z` 挂起与 `fg` 恢复体验。

#### 3.6 会话管理

前半部分（`new`、`tree`、`fork`、`resume`）默认未分配快捷键，非常适合按个人习惯在 `keybindings.json` 中补齐；后半部分则是在 `/resume` 会话选择器中操作会话列表的内置快捷键：

| Action ID | 默认按键 | 功能说明 |
|---|---|---|
| `app.session.new` | 无 | 开启新会话（等同 `/new`） |
| `app.session.tree` | 无 | 打开会话树导航器（等同 `/tree`） |
| `app.session.fork` | 无 | 分叉当前会话（等同 `/fork`） |
| `app.session.resume` | 无 | 打开历史会话恢复选择器（等同 `/resume`） |
| `app.session.togglePath` | `ctrl+p` | 在会话列表中切换是否显示路径 |
| `app.session.toggleSort` | `ctrl+s` | 切换会话列表的排序方式 |
| `app.session.toggleNamedFilter` | `ctrl+n` | 切换“仅显示已命名会话”筛选器 |
| `app.session.rename` | `ctrl+r` | 重命名当前选中的会话 |
| `app.session.delete` | `ctrl+d` | 删除当前选中的会话 |
| `app.session.deleteNoninvasive` | `ctrl+backspace` | 仅当搜索框为空时删除选中会话（防误删） |

#### 3.7 模型与思考等级

| Action ID | 默认按键 | 功能说明 |
|---|---|---|
| `app.model.select` | `ctrl+l` | 打开模型选择器 |
| `app.model.cycleForward` | `ctrl+p` | 向前轮换到下一个可用模型 |
| `app.model.cycleBackward` | `shift+ctrl+p`（Windows 与 WSL 为 `alt+p`） | 向后轮换到上一个可用模型 |
| `app.models.save` | `ctrl+s` | 将选中的默认模型或轮换模型范围配置保存到设置中 |
| `app.thinking.cycle` | `shift+tab` | 循环切换思考等级 |
| `app.thinking.save` | `ctrl+s` | 将当前思考等级保存到设置中 |
| `app.thinking.toggle` | `ctrl+t` | 折叠或展开思考过程代码块 |

#### 3.8 显示控制与消息队列

| Action ID | 默认按键 | 功能说明 |
|---|---|---|
| `app.tools.expand` | `ctrl+o` | 折叠或展开工具调用输出详情 |
| `app.message.copy` | `ctrl+x` | 智能复制：在 `/tree` 中复制当前选中消息；在全屏模式下且 `fullscreenCopyOnSelect` 为 `false` 时复制当前选中文本；其余情况复制最后一条助手回复；在 OAuth 登录界面直接复制登录 URL |
| `app.message.followUp` | `alt+enter`（Windows 与 WSL 为 `ctrl+q`） | 将当前输入加入 Follow-up 追问队列 |
| `app.message.dequeue` | `alt+up`（Windows 与 WSL 为 `alt+q`） | 将排队中的消息退回编辑器 |

#### 3.9 会话树导航（`/tree` 视图内）

当你使用 `/tree` 查看分支历史时，这 11 个快捷键可以让你像在代码大纲里一样快速折叠、打标签和按角色过滤节点：

| Action ID | 默认按键 | 功能说明 |
|---|---|---|
| `app.tree.foldOrUp` | `ctrl+left`、`alt+left` | 折叠当前分支片段，或跳转到上一段分支起点 |
| `app.tree.unfoldOrDown` | `ctrl+right`、`alt+right` | 展开当前分支片段，或跳转到下一段分支起点 / 分支末尾 |
| `app.tree.editLabel` | `shift+l` | 编辑当前选中树节点的标签 |
| `app.tree.toggleLabelTimestamp` | `shift+t` | 切换是否在树节点标签旁显示时间戳 |
| `app.tree.filter.default` | `ctrl+d` | 将树视图筛选恢复为默认视图 |
| `app.tree.filter.noTools` | `ctrl+t` | 切换隐藏工具调用结果的筛选视图 |
| `app.tree.filter.userOnly` | `ctrl+u` | 切换仅显示用户消息的筛选视图 |
| `app.tree.filter.labeledOnly` | `ctrl+l` | 切换仅显示已打标签节点的筛选视图 |
| `app.tree.filter.all` | `ctrl+a` | 切换显示全部条目的筛选视图 |
| `app.tree.filter.cycleForward` | `ctrl+o` | 向前循环切换树筛选模式 |
| `app.tree.filter.cycleBackward` | `shift+ctrl+o` | 向后循环切换树筛选模式 |

#### 3.10 轮换模型选择器（`/scoped-models` 视图内）

在通过 `/scoped-models` 打开的轮换模型选择器中，可以使用以下 5 个快捷键批量勾选和排定轮换顺序：

| Action ID | 默认按键 | 功能说明 |
|---|---|---|
| `app.models.enableAll` | `ctrl+a` | 启用全部模型（或启用当前搜索命中的全部模型） |
| `app.models.clearAll` | `ctrl+x` | 清空全部已选模型（或清空当前搜索命中的模型） |
| `app.models.toggleProvider` | `ctrl+p` | 批量切换当前所属 Provider 下的全部模型 |
| `app.models.reorderUp` | `alt+up` | 将选中模型在轮换顺序中上移一位 |
| `app.models.reorderDown` | `alt+down` | 将选中模型在轮换顺序中下移一位 |

### 4. 一份开箱即用的实用定制配置参考

如果你希望在全屏模式下获得顺手的半页滚动，并给 `/new`、`/tree`、`/resume` 加上顺手快捷键，可以直接把下面这份配置写进 `~/.pi/agent/keybindings.json`，然后执行 `/reload`：

```json
{
  "$schema": "https://pi.dev/schemas/keybindings.schema.json",
  "app.session.new": "ctrl+shift+n",
  "app.session.tree": ["ctrl+shift+t", "alt+shift+t"],
  "app.session.resume": "ctrl+shift+r",
  "tui.altScreen.halfPageUp": "alt+u",
  "tui.altScreen.halfPageDown": "alt+d"
}
```

---

## 动手试一试

花 3 分钟在任意一个本地代码仓库里跑完下面四步，你会立刻把本篇的核心操作变成肌肉记忆：

1. **体验 `@` 引用与 `!` / `!!` 区分**：
   - 在项目目录启动 `pi`，先敲 `!!git log -n 5 --oneline` 自己瞄一眼提交历史（不占用模型上下文）；
   - 再敲 `!git status` 把当前工作区状态放进对话，接着输入 `请结合 @` 选中一个核心源码文件，按 `Shift+Enter` 换行补充一句 `只做只读代码审阅，不要修改文件`，按 `Enter` 发送。
2. **实测 Steering 与 Follow-up 队列**：
   - 趁 Pi 正在读文件和生成分析报告时，在输入框打一句“重点关注错误处理路径”并按 `Enter`（Steering 实时转向）；
   - 再打一句“最后按优先级列一张 3 行改进清单”并按 `Alt+Enter`（Windows / WSL 按 `Ctrl+Q`，Follow-up 排队）；
   - 试试按 `Alt+Up`（Windows / WSL 按 `Alt+Q`）把排队消息撤回编辑器，确认无误后再放回，或者按 `Escape` 观察它如何安全中止并保住你的草稿。
3. **定制一条自己的快捷键并热重载**：
   - 先运行 `/hotkeys` 看看当前默认键位；
   - 新建 `~/.pi/agent/keybindings.json`，为 `app.session.tree` 绑定 `"ctrl+shift+t"`，保存后在 Pi 中执行 `/reload`；
   - 按一下 `Ctrl+Shift+T`，验证是否直接弹出 `/tree` 会话树。
4. **演练会话命名、复制与断点续接**：
   - 运行 `/name daily-practice` 给当前会话命名，用 `/session` 查看 Token 与费用统计，按 `Ctrl+X` 复制最新回复；
   - 运行 `/quit` 退出 Pi，再在同目录执行 `pi --continue`，感受秒回现场的畅快。

---

## 小结与下一步

到这里，你已经完整拿下了 Pi 终端的日常驾驶技能：

- **看得懂**：启动页眉、对话记录区、`Ctrl+O` / `Ctrl+T` 折叠切换、代表思考等级的编辑器边框与底部用量仪表盘；
- **喂得准**：`Shift+Enter` 换行、`Ctrl+G` 外部编辑器、`@` 纯路径模糊检索、`Tab` 补全与图片粘贴；
- **控得住**：运行中用 `Enter` 实时纠偏（Steering）、`Alt+Enter` / `Ctrl+Q` 排队追问（Follow-up）、`Alt+Up` / `Alt+Q` 撤回编辑、`Escape` 中断不丢字；
- **走得快**：`!` 与 `!!` 直通本地 Shell、26 条内置斜杠命令一键直达、`keybindings.json` + `/reload` 打造完全贴合个人习惯的 90 项键位映射。

下一篇，我们将把镜头拉近到 Pi 最具特色的两大核心引擎——**多模型与 Provider 认证体系**，以及让你像操作 Git 分支一样探索不同解法的**树状会话管理**。

---

[← 上一篇：第 1 篇 初识 Pi](../pi-01-quickstart/index.md) · [返回第 1 篇总路线图](../pi-01-quickstart/index.md) · [下一篇：第 3 篇 模型、Provider 认证与树状会话 →](../pi-03-models-sessions/index.md)
