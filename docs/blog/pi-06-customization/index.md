---
title: Pi 指南 06：打造专属工作流——配置体系、模板、Skills 与主题
description: 系统掌握 Pi 全局与项目配置、上下文指令、斜杠模板、Agent Skills、终端主题，以及全量 settings.json 与环境变量。
section: 博客
cover: covers/pi-06-customization.webp
order: 6
updated: "2026-12-20"
in_collection: pi-guide
stage: 个性定制
---

# Pi 指南 06：打造专属工作流——配置体系、模板、Skills 与主题

2026 年 12 月 20 日 · Rraion · 《Pi 终端 AI 智能体完全指南》第 6 / 12 篇

> **本篇定位**：深入定制 Pi 的配置目录、上下文规则、提示词模板、Agent Skills 技能包、终端主题与全量参数/环境变量参考。  
> **对应官方英文文档**：[Configuration](https://docs.pi.dev/latest/configuration) · [Prompt Templates](https://docs.pi.dev/latest/prompt-templates) · [Skills](https://docs.pi.dev/latest/skills) · [Themes](https://docs.pi.dev/latest/themes) · [Settings](https://docs.pi.dev/latest/settings) · [Environment Variables](https://docs.pi.dev/latest/environment-variables)  
> **系列导航**：[← 上一篇：本地大模型与全平台运行](../pi-05-local-platforms/index.md) · [返回第 1 篇总路线图](../pi-01-quickstart/index.md) · [下一篇：Pi 包管理与 MCP 服务器实战 →](../pi-07-packages-mcp/index.md)

---

## 本篇导读

想象你新招了一位能力出众的资深工程师坐在你工位旁。他聪明、手速快，但刚入职时，你总不能每天早上都重新叮嘱一遍：“咱们组写 TypeScript 要用严格模式”“提交前按这五条清单做 Code Review”“碰到 PDF 报表请先看那份解析手册”“我喜欢护眼深色界面”。

真正高效的协作，是把这些重复约定沉淀成**分层制度**与**可复用资产**。Pi 的定制体系正是按照由轻到重的四个层次设计的：

1. **配置体系与上下文指令**：就像“个人工位习惯（全局 `~/.pi/agent`）+ 项目规范（`.pi/`）+ 目录便利贴（`AGENTS.md` / `CLAUDE.md`）”，让 Pi 一启动就懂你的习惯和当前仓库的规矩。
2. **Prompt Templates（提示词模板）**：把经常反复敲的长提示词封装成带参数的 `/命令`，像终端里的快捷宏一样随叫随用。
3. **Agent Skills（专业技能包）**：遵循开放的 Agent Skills 规范，用“目录卡片 + 按需翻书”的**渐进式披露**机制，把复杂 SOP、参考文档和辅助脚本交给 Pi，既专业又不浪费上下文 Token。
4. **Themes、Settings 与环境变量**：从自适应终端配色的 OKHSL/OKLCH 主题，到控制模型、工具、压缩、网络重试与终端协议的完整参数表，让你精确掌控 Pi 的每一处行为。

学完本篇后，你将能够：

- 理清 `~/.pi/agent`、项目 `.pi/` 与多级 `AGENTS.md` 的发现路径、合并逻辑与安全信任边界；
- 写出带参数占位符、默认值和引号转义的自定义斜杠模板；
- 构建符合可移植规范的 Agent Skills 技能包，并用 `/skill:<name>` 或自动路由触发；
- 配置自动跟随明暗模式的终端主题，甚至编写支持热重载的自定义配色 JSON；
- 拥有一份覆盖 `settings.json` 全部分类与所有环境变量的中文速查手册。

---

## 一、配置体系与上下文发现：全局与项目的分层规则

在深入各类配置文件前，先记住 Pi 配置架构的**两条核心原则**：

- **两层配置分离**：个人通用偏好放在**全局 Agent 目录**（默认 `~/.pi/agent`）；与特定代码仓库绑定的配置放在项目根目录的 `.pi/` 下。
- **项目信任门槛**：为了防止克隆陌生仓库时自动执行恶意扩展、MCP 或指令，`.pi/` 下的项目配置只有在你授予[项目信任（Project Trust）](../pi-04-security-isolation/index.md)之后才会加载。**唯一的例外是 `sessionDir`**——Pi 必须在判定项目信任前先读取它，才能定位该项目的会话文件。

在交互模式中，常用选项可以直接通过 `/settings` 界面调整；其余配置既可以让 Pi 帮你修改，也可以手动编辑对应文件。**手动修改配置、快捷键、指令或资源文件后，在当前会话运行 `/reload` 即可生效。**

![Pi 配置目录结构与分层优先级覆盖瀑布图](fig-config-hierarchy.svg)
*点击图片可放大查看细节*

### 1.1 全局 Agent 目录（`<agent-dir>`）

下文用 `<agent-dir>` 指代全局 Agent 目录，默认为 `~/.pi/agent`。你可以通过环境变量 `PI_CODING_AGENT_DIR`、CLI 参数 `--agent-dir` 或 [SDK 的 `agentDir` 选项](../pi-10-automation-sdk/index.md)更改其位置。

| 路径 | 职责说明 |
|---|---|
| `<agent-dir>/settings.json` | 用户级全局设置，包含交互偏好、默认模型、资源路径与 Pi 包声明 |
| `<agent-dir>/keybindings.json` | 自定义终端 UI 与应用级[快捷键绑定](../pi-02-daily-usage/index.md) |
| `<agent-dir>/mcp.json` | 在所有项目中均可用的全局 [MCP 服务器配置](../pi-07-packages-mcp/index.md) |
| `<agent-dir>/models.json` | 自定义兼容端点、模型列表与[模型参数覆盖](../pi-03-models-sessions/index.md) |
| `<agent-dir>/auth.json` | 已保存的 API Key 与 OAuth 登录凭据 |
| `<agent-dir>/AGENTS.override.md`、`AGENTS.md`、`AGENTS.MD`、`CLAUDE.md` 或 `CLAUDE.MD` | 跨所有工作目录生效的全局用户指令文件 |
| `<agent-dir>/SYSTEM.md` | **完全替换** Pi 的默认系统提示词（System Prompt） |
| `<agent-dir>/APPEND_SYSTEM.md` | 向 Pi 的默认系统提示词**追加**额外指令 |
| `<agent-dir>/extensions/` | 用户级[扩展插件](../pi-08-extensions-core/index.md)目录 |
| `<agent-dir>/skills/` | 用户级技能包及配套脚本/参考文件目录 |
| `<agent-dir>/prompts/` | 用户级提示词模板目录（自动暴露为 `/` 斜杠命令） |
| `<agent-dir>/themes/` | 用户级主题配色 JSON 文件目录 |

### 1.2 项目级 `.pi` 目录

当你在某个代码仓库中工作，并已授予该项目信任时，Pi 会加载当前工作目录下 `.pi/` 中的配置：

| 路径 | 职责说明 |
|---|---|
| `.pi/settings.json` | 项目级设置、项目资源路径与项目 Pi 包声明 |
| `.pi/mcp.json` | 项目专属 [MCP 服务器配置](../pi-07-packages-mcp/index.md) |
| `.pi/SYSTEM.md` | 为当前项目**替换**系统提示词 |
| `.pi/APPEND_SYSTEM.md` | 为当前项目向系统提示词**追加**专属指令 |
| `.pi/extensions/` | 项目级扩展插件 |
| `.pi/skills/` | 项目级技能包与配套文件 |
| `.pi/prompts/` | 项目级提示词模板（暴露为斜杠命令） |
| `.pi/themes/` | 项目级主题文件 |

> **关键覆盖规则**：
>
> 1. **`SYSTEM.md` 与 `APPEND_SYSTEM.md` 同名覆盖、绝不合并**：当已受信任的项目中存在 `.pi/SYSTEM.md` 时，它会直接取代 `<agent-dir>/SYSTEM.md`，两者不会拼接；`.pi/APPEND_SYSTEM.md` 与 `<agent-dir>/APPEND_SYSTEM.md` 同理。
> 2. **`settings.json` 键值覆盖、资源列表合并**：普通标量配置项由项目覆盖全局；资源数组（`packages`、`extensions`、`skills`、`prompts`、`themes`）则会合并加载；而涉及安全与全局策略的少数项（如 `defaultProjectTrust`、`httpProxy`、`cacheWarming`、`selfUpdateCommand`）**只能在全局 `<agent-dir>/settings.json` 中设置**，项目配置无法越权篡改。

### 1.3 上下文指令文件（Context Files）的发现与叠加

除了 `.pi/` 目录，日常开发中更常用的是放在代码目录里的上下文指令文件（`AGENTS.md`、`AGENTS.MD`、`CLAUDE.md`、`CLAUDE.MD` 以及 `AGENTS.override.md`）。它们的设计逻辑就像贴在各个目录门口的“工作须知”：

- **独立于 `.pi/` 配置**：上下文文件并不归属项目 `.pi/` 体系，**发现和加载它们不需要授予项目信任**。
- **自顶向下逐级累加**：Pi 会同时扫描三个来源——全局 `<agent-dir>`、当前工作目录以及当前工作目录的所有**父级目录**。只要 Pi 运行在某个目录或其任意子目录下，该目录的上下文文件都会生效。
- **`AGENTS.override.md` 仅限同目录覆盖**：在某个目录中放入 `AGENTS.override.md` 时，它只会替换**同一目录**下的 `AGENTS.md` 或 `CLAUDE.md`，**不会**屏蔽全局 `<agent-dir>` 或其他层级目录里的上下文文件。

这种设计非常贴合 Monorepo 场景：你可以在 `~/.pi/agent/AGENTS.md` 写个人回复风格（例如“始终用中文解释改动原因”），在仓库根目录的 `AGENTS.md` 写全局技术栈与构建命令，再在 `packages/frontend/AGENTS.md` 补充前端组件规范——进入前端子目录启动 Pi 时，三层上下文自动汇合。

---

## 二、Prompt Templates：把常用提示词变成专属斜杠命令

在日常使用中，你肯定有一些反复发送的固定提示词——比如审查 Git 暂存区变更、按固定格式写 Commit Message、或者给函数补充边界单元测试。**Prompt Templates（提示词模板）**可以把任意 Markdown 文件变成可带参数、支持自动补全的 `/` 斜杠命令。

> **什么时候该用 Prompt Template？**  
> 当你只想复用一段结构化文本提示，**不需要**附带额外脚本/长篇手册（那是 Skills 的舞台），也**不需要**编写可执行代码挂钩事件（那是 [Extensions 扩展](../pi-08-extensions-core/index.md) 的舞台）时，Prompt Template 是最轻量、零心智负担的选择。

### 2.1 创建一个提示词模板

在 `~/.pi/agent/prompts/review.md` 中创建如下文件：

```markdown
---
description: Review staged git changes
argument-hint: "[focus]"
---
Review the staged changes. Focus on ${1:-correctness, security, and error handling}.
```

这个不到十行的文件包含三个核心约定：

1. **文件名即命令名**：`review.md` 会自动注册为 `/review` 命令。
2. **`description` 决定补全提示**：在终端输入 `/` 触发自动补全时，右侧显示的说明文字来自 `description`；如果省略该字段，Pi 会自动抓取正文中的**第一行非空文本**作为描述。
3. **`argument-hint` 提示参数格式（可选）**：按照惯例，用 `<尖括号>` 表示必填参数（例如 `<file>`），用 `[方括号]` 表示可选参数（例如 `[focus]`）。

在活跃会话中新增或编辑模板后，执行 `/reload` 即可立即在命令补全中看到它。

### 2.2 调用模板与参数占位符语法

在 Pi 编辑器中直接输入模板命令即可触发：

```text
/review
/review concurrency
```

**展开时机与扩展交互**：Pi 会在消息真正发给模型之前完成模板展开。需要注意的是，如果你安装了监听 `input` 事件的扩展插件，扩展会先收到**尚未展开的原始用户输入**；而如果存在与模板同名的扩展注册命令，则优先由该扩展命令处理（详见[第 8 篇：扩展开发入门](../pi-08-extensions-core/index.md)）。

模板正文支持以下全部 6 类类 Shell 参数占位符：

| 占位符语法 | 展开结果说明 |
|---|---|
| `$1`、`$2`、… | 按位置提取单个参数（从 1 开始计数） |
| `$@` 或 `$ARGUMENTS` | 将所有传入参数用空格拼接为一个字符串 |
| `${1:-default}` | 若传入了第 1 个参数则取 `$1`，否则回退为 `default` |
| `${@:-default}` | 若传入了任意参数则取全部参数，否则回退为 `default` |
| `${@:N}` | 从第 `N` 个位置开始提取后续所有参数 |
| `${@:N:L}` | 从第 `N` 个位置开始，连续提取 `L` 个参数 |

### 2.3 类 Shell 的引号与转义解析规则

为了让你既能传含空格的参数，又不会在自然语言里频繁踩引号的坑，Pi 的参数解析采用了一套精心克制的“类 Shell”规则：

- **成对引号包裹含空格参数**：输入 `/review "API compatibility"` 时，`API compatibility` 会作为**单个参数 `$1`** 传入。
- **只在参数开头开启引号模式**：引号只有出现在某个参数的**起始位置**时才会被视为定界符；像 `doesn't` 这样夹在单词中间的撇号会被原样保留为普通文本。
- **未闭合的引号按纯文本保留**：如果你不小心少打了闭合引号，Pi 不会报错中断，而是直接保留原字符。
- **反斜杠仅转义同名引号**：在引号包裹的参数内部，只有位于**相同引号字符前**的反斜杠才会执行转义——例如 `/review "the \"fast\" path"` 会展开为 `the "fast" path`；而其他所有反斜杠（例如正则或 Windows 路径中的反斜杠）都会**按原样保留**。

### 2.4 模板的加载位置与发现边界

Pi 可以从四个来源加载提示词模板：

1. **个人目录**：`<agent-dir>/prompts/`
2. **项目目录**：`.pi/prompts/`（需授予[项目信任](../pi-04-security-isolation/index.md)后才生效）
3. **显式配置路径**：在 `settings.json` 的 `prompts` 数组中指定文件或目录
4. **Pi 包分发**：通过 [Pi 包（Packages）](../pi-07-packages-mcp/index.md) 随团队工具包一起安装

> **注意常规目录的扫描深度**：`<agent-dir>/prompts/` 和 `.pi/prompts/` 这两个默认约定目录**仅加载第一层直接子级 `.md` 文件**，不会递归扫描子文件夹。如果你希望按子目录分类存放模板，可以在 `settings.json` 的 `prompts` 字段或 Pi 包清单（manifest）中通过显式路径与 glob 模式声明嵌套 Markdown 文件。
>
> **安全提醒**：受信任项目的模板会直接注册成编辑器命令，在信任陌生代码仓库前，请先审查 `.pi/prompts/` 中的模板正文内容。

---

## 三、Agent Skills：渐进式披露的专业技能包

随着工作流变复杂，一个纯文本提示模板很快会力不从心：比如你想教 Pi 按照公司规范提取 PDF 表格、验证输出格式、再调用现成的转换脚本。如果把几千字的文档和脚本文档全都塞进 `AGENTS.md` 或系统提示词里，每次哪怕只问一句“帮我改个变量名”，模型也要白白吞下几千个无关 Token，既费钱又分散注意力。

**Agent Skills** 正是为解决“专业知识很重，但不是每次都要用”而生的机制。Pi 完整实现了开放的 [Agent Skills 规范](https://agentskills.io/specification)，并且采取宽容策略——大多数不合规的非致命字段只会输出警告，而不会阻断 Pi 启动。

![Agent Skills 渐进式披露加载生命周期图](fig-skills-disclosure.svg)
*点击图片可放大查看细节*

### 3.1 创建一个技能包（目录结构与 `SKILL.md`）

标准的技能包是一个以 `SKILL.md` 为核心的目录，可以按需附带可执行脚本、参考文档与模板资产：

```text
pdf-tools/
├── SKILL.md
├── scripts/
│   └── extract.sh
├── references/
│   └── formats.md
└── assets/
    └── template.json
```

打开 `SKILL.md`，文件顶部是 YAML Frontmatter，下方是给模型阅读的直接操作指令：

```markdown
---
name: pdf-tools
description: Extract text and tables from PDF files. Use when reading, converting, or inspecting PDFs.
---

# PDF tools

Read `references/formats.md` before converting a document. Run scripts relative to this skill directory.
```

写好一个 Skill 有两个成败关键：

1. **把 `description` 写得像精准的路由规则**：模型是否主动启用该技能，完全取决于它启动时看到的 `description`。请务必同时写清楚**“这个技能能做什么”**和**“在什么场景下应该使用它”**。切忌写“Helps with PDFs”这类空泛描述，模型很难据此做出准确路由判断。
2. **使用相对路径引用配套资源**：在 `SKILL.md` 中引用 `references/formats.md` 或 `scripts/extract.sh` 时，一律使用**相对于该技能目录的相对路径**。Pi 会在系统提示词里把技能目录路径告知模型，模型会自动拼出准确位置。

### 3.2 渐进式披露（Progressive Disclosure）加载原理

Skills 之所以能兼顾“高专业度”与“低上下文开销”，靠的是三步渐进式加载：

1. **启动扫描（仅注入目录卡）**：Pi 启动时扫描所有已配置的技能目录，**只把每个技能的 `name`、`description` 和文件路径**写入系统提示词，**绝不加载**完整指令正文。
2. **按需读取（任务命中才展开）**：当你提出相关需求时，模型根据描述判断命中技能，再主动用读文件工具打开 `SKILL.md`，按里面的步骤阅读参考文档或运行脚本。
3. **显式强制触发（`/skill:<name>`）**：模型有时可能漏判而没有自动加载某个技能。这时你可以直接用 `/skill:<name>` 命令强制注入它的完整指令，跟在命令后面的参数会自动作为用户请求追加到指令末尾：

```text
/skill:pdf-tools extract report.pdf
```

此外，还有两个精细控制开关：

- **禁止模型自动调用**：在 Frontmatter 中设置 `disable-model-invocation: true`，该技能就会从模型的自动路由目录中隐藏，只能由你手动通过 `/skill:<name>` 触发（非常适合高风险操作或发布流程）。
- **控制斜杠命令补全可见性**：`settings.json` 中的 `enableSkillCommands`（默认 `true`）控制是否把技能注册进交互式命令补全列表；但即使设为 `false`，你**手动完整输入** `/skill:<name>` 依然可以正常触发。

### 3.3 技能的发现路径与向上查找规则

和 Prompt Templates 不同，技能目录支持**递归发现**所有包含 `SKILL.md` 的子目录。Pi 支持以下多套标准路径：

- **Pi 专属路径**：用户级 `<agent-dir>/skills/` 与项目级 `.pi/skills/`（后者需授予项目信任）。
- **跨工具通用的 Agent Skills 标准路径**：用户级 `~/.agents/skills/` 与项目级 `.agents/skills/`。其中，项目级 `.agents/skills/` 会从**当前工作目录一路向父级目录回溯发现，直到遇到代码仓库根目录（如 `.git` 所在层）为止**。
- **扩展来源**：通过 `settings.json` 的 `skills` 字段指定额外路径，或通过 [Pi 包](../pi-07-packages-mcp/index.md) 引入。

> **格式建议与安全提醒**：  
> 虽然 Pi 兼容某些独立的单文件 `.md` 技能，但**包含 `SKILL.md` 的独立目录才是跨智能体可移植的标准形态**，强烈建议优先采用目录形态。  
> 由于项目技能可以指导模型执行脚本或修改文件，在授予陌生仓库项目信任之前，请务必审查其 `.pi/skills/` 与 `.agents/skills/` 目录下的指令及附带脚本。

### 3.4 编写可移植的 Frontmatter 规范

Agent Skills 规范共定义了以下 7 个 Frontmatter 字段：

| 字段名 | 用途说明 |
|---|---|
| `name` | 技能的命令标识与显示名称 |
| `description` | 展示给模型用于任务路由的核心说明 |
| `license` | 开源协议名称或随包附带的许可证文件路径 |
| `compatibility` | 运行环境前置要求说明（如依赖工具或系统版本） |
| `metadata` | 附加的自定义键值对元数据 |
| `allowed-tools` | 实验性的预批准工具列表（Pi 会解析该字段，但**目前会忽略**它） |
| `disable-model-invocation` | 设为 `true` 时隐藏该技能，禁止模型自动选用，仅允许显式 `/skill:<name>` 调用 |

为保证你写的技能不仅能在 Pi 中运行，也能无缝迁移到其他兼容 Agent Skills 的工具中，请遵守以下校验与命名约束：

- **命名格式**：`name` 仅允许包含**小写字母、数字和连字符（`-`）**，不得以连字符开头或结尾，不得出现连续连字符（如 `--`），长度上限 **64 个字符**。
- **描述长度**：`description` 最长 **1024 个字符**。
- **目录名一致性**：Pi 既不强制要求也不警告 `name` 与父目录名不一致；但其他 Agent Skills 实现可能会严格校验两者一致，因此保持目录名与 `name` 同名是最稳妥的可移植做法。
- **容错与冲突规则**：语法损坏的 `SKILL.md` 以及缺少 `description` 的技能会被跳过不加载；如果多个位置出现同名技能，Pi 会**保留最先发现的那个**，并输出一条名称冲突警告。

### 3.5 验证调试与分享分发

写完一个技能后，在可发现该技能的目录启动 Pi，查看启动诊断信息并测试 `/skill:<name>` 是否能正常展开；在活跃会话里修改技能文件后，直接执行 `/reload` 即可热刷新。

如果你想把一组技能分享给团队或社区，最佳方式是打包成一个 [Pi 包](../pi-07-packages-mcp/index.md) 通过 npm 或 Git 分发：把具体操作与环境配置步骤写在技能内部，同时在包清单中声明所需的运行时依赖。

想看更多实战范例，可以参考两个官方推荐的精选技能仓库：

- [Anthropic 官方技能集（anthropics/skills）](https://github.com/anthropics/skills)
- [Pi 社区技能集（badlogic/pi-skills）](https://github.com/badlogic/pi-skills)

---

## 四、Themes 主题系统：从终端自适应到自定义色彩空间

每天要在终端里盯着代码和对话看上好几个小时，一套刺眼或对比度不足的配色足以毁掉一整天的专注力。Pi 的主题系统同时控制**交互式终端界面**与 **HTML 会话导出**的视觉风格，内置 `system`、`dark` 和 `light` 三套主题，并支持自动跟随明暗切换和高度精细的自定义 JSON 配色。

### 4.1 默认 `system` 主题：自动融入你的终端

许多终端工具喜欢强行自带一套独立色板，结果和用户的终端背景格格不入。Pi 的默认主题 `system` 反其道而行之——它直接读取你当前终端的配色方案并实时计算最优可读性：

- **探测终端色板**：查询终端的默认前景色、背景色以及 16 个标准 ANSI 颜色。
- **按色相语义映射**：Pi 的每个语义颜色从对应的 ANSI 颜色中提取色相（例如错误提示取自红、超链接取自蓝）。
- **保证对比度底线**：动态调整每个颜色的明度，确保文字与背景之间达到最低对比度要求；其中**正文文本在主背景和所有面板上至少保持 4.5:1 的 WCAG 对比度**。
- **实时跟随切换**：当你的终端在浅色与深色模式间切换时，Pi 会重新查询颜色并即时重建主题。

不同终端对颜色查询协议的支持程度不同，`system` 主题会按终端回报能力优雅降级：

| 终端返回的信息 | Pi 的渲染策略 |
|---|---|
| 同时返回背景色与 ANSI 色板 | 直接采用终端色板的色相，并针对真实背景色校准明度 |
| 仅返回背景色 | 使用 Pi 内置色相，并针对真实背景色校准明度 |
| 未返回任何颜色信息 | 退回到 ANSI 颜色索引与终端默认色，由终端自行渲染；次要文本呈暗淡（faint）样式，面板不绘制背景填充色 |

**超时与慢速 SSH 兜底**：Pi 在启动时向终端发起颜色查询，本地终端通常在几毫秒内响应；为了不拖慢启动速度，Pi 在渲染启动页眉前**最多等待 100 ms**。若超时未收到回复，先以 ANSI 方案启动；即便查询回复在稍后才姗姗来迟（例如高延迟 SSH 连接），Pi 仍会在收到后自动应用真实配色。

> **注意**：`system` 是保留主题名，如果你编写了一个 `"name": "system"` 的自定义主题文件，Pi 会直接忽略它。

### 4.2 切换主题与明暗自动模式

在交互界面输入 `/settings` 并选择 **Theme**，即可一键切换单主题或配置明暗自动跟随。选择结果会写入 `settings.json` 的 `theme` 字段：

```json
{
  "theme": "dark"
}
```

如果未配置 `theme`，默认使用 `system`。要开启**明暗自动切换**，用斜杠 `/` 拼接两个主题名，**浅色主题在前，深色主题在后**：

```json
{
  "theme": "light/dark"
}
```

Pi 按以下四级顺序判断当前终端是浅色还是深色（同时用于 `light/dark` 切换与 `system` 主题外观判定）：

1. 终端回报的实际背景色与前景色；
2. 终端发送的浅色/深色外观变化通知；
3. 环境变量 `COLORFGBG`；
4. 以上均不可得时，默认回退为**深色（dark）**。

当自动模式激活且终端上报外观变化时，Pi 会无缝切换主题。也因为 `/` 被保留给明暗配对语法，**任何主题名称中都不允许包含 `/`**。

如果只想在**单次启动**时临时试用某个主题而不修改 `settings.json`，可以使用 CLI 参数 `--use-theme`（详见[第 10 篇：自动化、SDK 与 Codemode](../pi-10-automation-sdk/index.md)）：

```bash
pi --use-theme light
pi --use-theme light/dark
```

### 4.3 创建自定义主题与热重载机制

制作自定义主题最省力的起点，是复制一份 [Pi 内置主题源文件](https://github.com/earendil-works/pi/tree/main/packages/coding-agent/src/modes/interactive/theme)（内置主题采用 OKHSL 色彩模型与共享变量，微调色相、饱和度或明度非常直观），或参照官方 [Theme JSON Schema](https://pi.dev/schemas/theme.schema.json) 从头编写：

1. 将文件保存至 `<agent-dir>/themes/my-theme.json`（默认即 `~/.pi/agent/themes/my-theme.json`）；
2. 将 JSON 中的 `"name"` 字段设为 `"my-theme"`；
3. 修改 `vars` 调色变量与 `colors` 角色映射；
4. 在 `/settings` 中选中 `my-theme`。

> **热重载触发条件**：务必让**文件名与主题 `name` 保持一致**。Pi 只会对当前激活的、位于 `<agent-dir>/themes/<name>.json` 的用户主题启用实时热重载（保存即见效）；来自项目目录、包或其他路径的主题在修改后需要运行 `/reload` 生效。

### 4.4 主题 JSON 结构与 6 种颜色写法

主题文件采用**严格 Schema 校验**：只接受下表列出的顶层属性与官方定义颜色 Token。任何自定义复用颜色都应放进 `vars`；在 `colors`、`export` 下添加未知键名或塞入额外的顶层元数据都会导致主题被拒绝加载（启动和 `/reload` 时会报错提示）。

| 顶层属性 | 是否必填 | 职责说明 |
|---|---|---|
| `$schema` | 否 | 指定 `https://pi.dev/schemas/theme.schema.json`，开启编辑器自动补全与实时校验 |
| `name` | **是** | 主题唯一标识，用于选择器与 `settings.json`；不能包含 `/`，不能为 `system` |
| `appearance` | 否 | `"dark"` 或 `"light"`，声明主题面向的底色类型；省略时由 Pi 根据配色自动推断 |
| `vars` | 否 | 定义可复用的颜色变量，支持变量间链式引用 |
| `colors` | **是** | 为终端 UI 各个语义角色分配颜色（必填与可选角色以 Schema 为准） |
| `export` | 否 | 覆盖 HTML 会话导出时的页面与面板背景色 |

在 `vars`、`colors` 和 `export` 中，每个颜色值支持 **6 种表示法**：

| 写法类型 | 示例 | 语义与特性 |
|---|---|---|
| RGB 十六进制 | `"#0af"` 或 `"#00aaff"` | 3 位或 6 位 sRGB 色值 |
| OKLCH | `"oklch(62% 0.1 200)"` | 感知均匀的亮度、色度与色相；超出 sRGB 色域时自动做色域映射 |
| OKHSL | `"okhsl(250 60% 55%)"` | 色相、饱和度与明度；饱和度相对于该色相与明度下 sRGB 最大色域计算，保证任意值均在色域内且等饱和度观感一致 |
| 256 色索引 | `39` | 标准 ANSI 调色板索引（`0` 到 `255` 的整数） |
| 变量引用 | `"primary"` | 引用 `vars` 中定义的变量名；支持多层链式解析，但缺失变量或循环引用会导致主题校验失败 |
| 终端默认色 | `""` | 直接使用终端自身的前景色或背景色；当需要具体色值时（如 HTML 导出或扩展颜色运算），采用终端上报的默认色，或根据 `appearance` 以黑/白估算 |

**渲染与导出兼容细节**：终端支持真彩色（Truecolor）时 Pi 直接输出精确色值，256 色终端下自动近似映射；执行 HTML 导出时，因为原生 CSS 不支持 OKHSL，Pi 会自动把 OKHSL 换算为十六进制色值。如果发现终端里实际显示的颜色与配置值有出入，请按[第 5 篇：终端配置指南](../pi-05-local-platforms/index.md)检查终端的真彩色探测与对比度设置。

### 4.5 全量颜色 Token 分类与可选回退表

Pi 的颜色 Token 按**界面语义角色**而非具体组件划分，你可以借助下面 9 大分组快速定位想改的元素（完整精确键名以 [Theme Schema](https://pi.dev/schemas/theme.schema.json) 和内置主题为准）：

| 界面区域分组 | 包含的颜色 Token 模式 |
|---|---|
| 通用界面（General interface） | `accent`、`border*`、`text`、`muted`、`dim`、`success`、`error`、`warning` |
| 选区与全屏模式（Selection & fullscreen） | `selectedBg`、`searchMatch*`、`scrollbar*` |
| 消息区（Messages） | `userMessage*`、`customMessage*`、`thinkingText` |
| 工具执行卡片（Tool execution） | `toolPendingBg`、`toolSuccessBg`、`toolErrorBg`、`toolTitle`、`toolOutput` |
| Markdown 渲染（Markdown） | `md*` |
| 文件差异对比（Tool diffs） | `toolDiff*` |
| 代码语法高亮（Syntax highlighting） | `syntax*` |
| 编辑器模式指示（Editor modes） | `thinking*`、`bashMode` |
| HTML 导出背景（HTML export） | `export.pageBg`、`export.cardBg`、`export.infoBg` |

其中有 **5 个颜色 Token 是可选的**，省略时会自动回退继承指定 Token：

| 可选颜色 Token | 省略时的回退目标 |
|---|---|
| `scrollbarTrack` | `muted` |
| `scrollbarThumb` | `text` |
| `searchMatchBg` | `selectedBg` |
| `searchMatchText` | `text` |
| `thinkingMax` | `thinkingXhigh` |

同样，如果省略了整个 `export` 字段，Pi 会自动基于 `userMessageBg` 推导出 HTML 导出的页面与卡片背景色。

### 4.6 项目级主题与包分发

你可以将团队定制的主题放入项目 `.pi/themes/` 目录（需授予项目信任后加载），或通过 `settings.json` 中的 `themes` 数组指定路径，亦或打入 [Pi 包](../pi-07-packages-mcp/index.md) 随包分发。**所有已加载主题的名称必须全局唯一**，若出现重名，Pi 会将其上报为资源冲突（resource collision）。

---

## 五、`settings.json` 全量配置参考手册

这一章汇总了 Pi 全部 9 大类配置项的类型、默认值与作用。建议在 `<agent-dir>/settings.json` 和 `.pi/settings.json` 的首行加上 Schema 声明，让 VS Code 等编辑器自动提供字段提示和拼写校验：

```json
{
  "$schema": "https://pi.dev/schemas/settings.schema.json"
}
```

再次提醒**合并与作用域规则**：项目 `.pi/settings.json` 会覆盖全局 `<agent-dir>/settings.json` 中的同名项；资源路径数组（`packages`、`extensions`、`skills`、`prompts`、`themes`）会合并生效；标有 **仅限全局 Agent 目录** 的配置项在项目配置中不生效。

### 5.1 模型与思考（Model & Thinking）

关于模型切换、思考深度与缓存生命周期的实战用法，可配合阅读[第 3 篇：模型、Provider 认证与树状会话管理](../pi-03-models-sessions/index.md)。

| 配置项 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `defaultProvider` | `string` | 自动选择 | 启动时默认使用的 AI Provider |
| `defaultModel` | `string` | 自动选择 | 启动时默认使用的模型 ID |
| `defaultThinkingLevel` | `"off"` \| `"minimal"` \| `"low"` \| `"medium"` \| `"high"` \| `"xhigh"` \| `"max"` | `"medium"` | 启动时的默认思考深度级别 |
| `modelThinkingLevels` | `object` | 无 | 按精确 `provider/modelId` 键名分别为特定模型指定启动思考级别 |
| `thinkingBudgets` | `object` | 内置预算 | 自定义 `minimal`、`low`、`medium` 和 `high` 四个思考级别的 Token 预算 |
| `enabledModels` | `string[]` | 全部可用模型 | 用于启动选型与快捷循环切换的模型匹配模式，格式与 `--models` 相同 |
| `hideThinkingBlock` | `boolean` | `false` | 是否在终端对话记录中隐藏思考过程（Thinking）代码块 |
| `notices.cacheMisses` | `boolean` | `false` | 当一次响应因切换模型或空闲超时而重新计费大量 Prompt 缓存时，显示提示通知 |
| `notices.cacheWarming` | `boolean` | `false` | 显示 Prompt 缓存预热（Cache Warming）请求的费用通知 |
| `notices.compactionCosts` | `boolean` | `false` | 显示上下文压缩与分支摘要所产生的费用通知 |
| `notices.reasoningDrops` | `boolean` | `false` | 当 Provider 丢弃请求中的推理项时显示通知（如前缀不匹配导致 OpenAI 丢弃 reasoning items，或恢复过程中 Anthropic 丢弃 thinking blocks） |
| `cacheWarming` | `"off"` \| `"streaming"` \| `"idle"` | `"idle"` | **仅限全局 Agent 目录**。在运行期间为符合条件的 Provider 保持 Prompt 缓存温热；设为 `"idle"` 时在两次交互间隙最多额外保活 30 分钟，`"streaming"` 则仅在活跃运行期间保活 |

> **关于 `cacheWarming` 的成本保护机制**：缓存预热只会在**模型声明了缓存有效期**，且 Pi 估算**可避免至少 $0.05 的缓存未命中损失**时才会触发。保活刷新消耗的用量会计入会话总费用，但**不会进入模型上下文**。运行 `/session` 可查看下一次保活决策；扩展插件还可以通过 `cache_warming_decision` 钩子覆盖该决策（见[第 8 篇](../pi-08-extensions-core/index.md)）。

### 5.2 交互行为（Interaction）

关于实时纠偏（Steering）与后续队列（Follow-up）的区别，详见[第 2 篇：终端日常实战](../pi-02-daily-usage/index.md)。

| 配置项 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `steeringMode` | `"all"` \| `"one-at-a-time"` | `"one-at-a-time"` | 排队中的 Steering 纠偏消息是逐条投递还是合并一次性投递 |
| `followUpMode` | `"all"` \| `"one-at-a-time"` | `"one-at-a-time"` | 排队中的 Follow-up 后续消息是逐条投递还是合并一次性投递 |
| `externalEditor` | `string` | `$VISUAL` → `$EDITOR` → 平台默认 | 按下外部编辑器快捷键时启动的编辑器命令 |
| `doubleEscapeAction` | `"tree"` \| `"fork"` \| `"none"` | `"tree"` | 编辑器为空时连续按两次 `Esc` 触发的动作：打开会话树、分叉或无动作 |
| `treeFilterMode` | `"default"` \| `"no-tools"` \| `"user-only"` \| `"labeled-only"` \| `"all"` | `"default"` | 打开 `/tree` 会话树视图时的初始过滤模式 |
| `defaultProjectTrust` | `"ask"` \| `"always"` \| `"never"` | `"ask"` | **仅限全局 Agent 目录**。遇到未记录信任状态的项目时的默认回退策略 |

### 5.3 工具集与 Codemode（Tools）

| 配置项 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `defaultTools` | `string[]` | `["read", "bash", "edit", "write"]` | 启动时启用的工具列表。纯名称会替换默认列表；`+name` 增量添加，`-name` 增量移除；空数组 `[]` 会禁用全部内置工具，但不影响扩展或 SDK 注入的工具 |
| `codemode.mode` | `"on"` \| `"only"` | `"on"` | 激活 `codemode` 工具时的暴露方式。`"on"`：在已声明工具描述末尾追加脚本调用说明，且 `codemode` 提示段仅列出未声明的工具；`"only"`：隐藏活跃的内置与扩展工具本身，将其声明统一放进 `codemode` 提示段，强制模型通过 `codemode` 脚本调用它们 |
| `codemode.inlineBudget` | `number` | `0` | 允许 `codemode` 提示段用于内联工具声明的估算 Token 预算（按字符数 / 4 估算）。超出预算的工具仅列出名称或命名空间，由脚本运行时通过 `api()` 查询详细接口 |

**`defaultTools` 的增删与叠加细节非常重要**，建议重点掌握以下 5 条规则：

1. **可选工具清单**：内置工具包括 `read`、`bash`、`powershell`、`edit`、`write`、`grep`、`find`、`ls`。此外，`defaultTools` 还可以写上默认以“未激活”状态注册的内置扩展工具（如 `codemode`、`tool_search`）以及其他未激活的扩展工具名。
2. **增量修改 vs 整体替换**：当列表中**仅包含 `+name` 和 `-name`** 时，Pi 会在继承的默认列表基础上增减，而不会覆盖原列表。例如，保留默认 4 件套并额外开启 `codemode`：
   ```json
   {
     "defaultTools": ["+codemode"]
   }
   ```
   又比如把 `bash` 换成 `powershell` 并启用 `grep`：
   ```json
   {
     "defaultTools": ["-bash", "+powershell", "+grep"]
   }
   ```
3. **项目层与同列表顺序**：项目级配置叠加在用户级配置之上——如果项目列表只含 `+name`/`-name`，则在用户选集上增量调整；只要项目列表里出现任意不带符号的纯名称，就会直接替换用户选集。在同一个数组内部，所有纯名称先构成初始集合，随后 `+name` 和 `-name` 按声明顺序依次生效。
4. **`/reload` 的保守策略**：运行 `/reload` 时，Pi 只会启用你在 `defaultTools` 中**新增加**的工具，**不会**自动关掉你从配置里移除的工具，也不会重新打开你在当前会话中手动关掉的未变更工具。
5. **CLI 参数优先级**：命令行工具选项对当次运行拥有最高覆盖权。带纯名称的 `--tools`、`--no-tools` 和 `--no-builtin-tools` 会覆盖 `defaultTools`（即使执行 `/reload` 依然维持覆盖）。如果 `--tools` 中只有 `+name`/`-name`（例如 `pi --tools +codemode`），则会在解析后的 `defaultTools` 上叠加，并在 `/reload` 后继续作用于重载后的配置（因此用 `-name` 移除的工具不会在重载后复活）。详见[第 10 篇：CLI 与 Codemode](../pi-10-automation-sdk/index.md)。

### 5.4 会话、压缩与分支摘要（Sessions & Context）

关于压缩触发时机与摘要算法原理，可进一步阅读[第 11 篇：JSONL 会话树与压缩算法](../pi-11-session-internals/index.md)。

#### 常规会话设置

| 配置项 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `sessionDir` | `string` | 默认 Agent 会话目录 | 会话存储目录；相对路径基于当前工作目录解析。环境变量 `PI_CODING_AGENT_SESSION_DIR` 与 CLI 参数 `--session-dir` 优先级更高。**该项在判定项目信任前即被读取** |
| `sessionShareDestination` | `"auto"` \| `"gist"` \| `"radius"` | `"auto"` | `/share` 分享目标：`auto` 在已登录 Radius 时优先用 Radius，否则创建 GitHub Gist；`gist` 始终用 Gist；`radius` 强制要求 Radius 认证，永不回退到 Gist |

#### 自动压缩（Compaction）

| 配置项 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `compaction.enabled` | `boolean` | `true` | 是否开启自动上下文压缩 |
| `compaction.reserveTokens` | `number` | `16384` | 剩余可用上下文 Token 低于该阈值时触发自动压缩 |
| `compaction.keepRecentTokens` | `number` | `20000` | 压缩时原样保留、不参与摘要折叠的最近对话 Token 数 |
| `compaction.modelOverrides` | `object` | 无 | 按精确 `provider/modelId` 键名配置单模型专属压缩 Token 参数 |

> **单模型覆盖解析规则**：所有压缩 Token 参数必须是非负安全整数。每个字段独立按“匹配模型覆盖 → 普通 `compaction` 配置 → 内置默认值”三级顺序解析；在执行模型键匹配之前，项目与用户的 `modelOverrides` 对象会先合并。

#### 分支摘要（Branch Summaries）

| 配置项 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `branchSummary.reserveTokens` | `number` | `16384` | 为会话分支历史生成摘要时预留的 Token 空间 |
| `branchSummary.skipPrompt` | `boolean` | `false` | 切换分支时跳过“是否生成分支摘要”的确认提示，默认不生成摘要 |

### 5.5 终端与界面显示（Terminal & Display）

涉及各终端模拟器（iTerm2、Kitty、Ghostty、Windows Terminal、tmux 等）的底层兼容调优，参见[第 5 篇：终端配置](../pi-05-local-platforms/index.md)。

| 配置项 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `theme` | `string` | `"system"` | 内置主题、自定义主题名，或 `"light/dark"` 自动切换配对 |
| `quietStartup` | `boolean` \| `"header"` | `false` | `true` 隐藏启动页眉与已加载资源列表；`"header"` 保留页眉（版本号与按键提示），仅隐藏模型范围行与已加载资源列表 |
| `tuiMode` | `"regular"` \| `"fullscreen"` | `"fullscreen"` | 交互式终端 UI 渲染模式 |
| `fullscreenExitOutput` | `"transcript"` \| `"resume-hint"` | `"transcript"` | 退出全屏模式时在主屏幕打印完整对话记录，还是仅打印恢复会话提示 |
| `fullscreenScrollbar` | `"auto"` \| `"always"` \| `"hidden"` | `"auto"` | 全屏模式下对话记录滚动条的显示策略 |
| `fullscreenCopyOnSelect` | `boolean` | `true` | 全屏模式下鼠标选中文本后是否自动复制到剪贴板 |
| `fullscreenWheelScrollLines` | `"auto"` \| `number` | `"auto"` | 全屏模式下每次鼠标滚轮事件滚动的行数（范围 `1`–`100`）。`"auto"` 在本地 macOS 终端每次滚 1 行（系统自带滚轮/触控板加速）；在其他平台及 SSH 下会随快速滚动动态加速至最多 6 行。按住 `Alt` 滚动距离为 5 倍 |
| `editorPaddingX` | `number` | `0` | 输入框左右水平内边距（`0`–`3` 个字符单元） |
| `outputPad` | `0` \| `1` | `1` | 消息、工具输出、`!` 命令输出与摘要块的水平外边距留白 |
| `autocompleteMaxVisible` | `number` | `5` | 自动补全下拉列表同时显示的最大条目数（`3`–`20`） |
| `showHardwareCursor` | `boolean` | `false` | 使用终端原生硬件光标而非 Pi 自绘光标（即使关闭，Pi 仍会为中文等输入法正确定位光标） |
| `terminal.showImages` | `boolean` | `true` | 当终端支持时是否内联显示图片 |
| `terminal.imageWidthCells` | `number` | `60` | 内联图片的首选宽度（以终端字符列数计） |
| `terminal.clearOnShrink` | `boolean` | `false` | 当渲染内容高度收缩时清空残留空行；未设置此项时，`PI_CLEAR_ON_SHRINK=1` 会启用该行为 |
| `terminal.showTerminalProgress` | `boolean` | `false` | 是否通过 OSC 9;4 协议在终端标签页/标题栏展示执行进度条 |
| `terminal.hyperlinks` | `boolean` \| `"auto"` | `"auto"` | 覆盖终端 OSC 8 可点击超链接能力探测 |
| `terminal.images` | `"kitty"` \| `"iterm2"` \| `"auto"` \| `false` | `"auto"` | 覆盖内联图片协议探测（设为 `false` 强制禁用） |
| `terminal.trueColor` | `boolean` \| `"auto"` | `"auto"` | 覆盖终端 24 位真彩色能力探测 |
| `images.autoResize` | `boolean` | `true` | 发送给模型前自动将图片等比缩放至不超过 `2000 × 2000` 像素 |
| `images.blockImages` | `boolean` | `false` | 禁止向模型发送任何图片数据 |
| `markdown.codeBlockIndent` | `string` | `"  "` | 渲染 Markdown 代码块时每行前添加的缩进前缀 |
| `markdown.mermaid` | `"off"` \| `"final"` \| `"streaming"` | `"streaming"` | Mermaid 图表的终端渲染时机（关闭、仅最终渲染、或流式实时渲染） |
| `markdown.showLinkUrls` | `boolean` | `false` | 在链接文字后显式打印完整目标 URL，即使当前终端已支持点击跳转 |

### 5.6 网络传输与重试策略（Network & Retries）

| 配置项 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `transport` | `"auto"` \| `"sse"` \| `"websocket"` \| `"websocket-cached"` | `"auto"` | 当 AI Provider 支持多种传输通道时的首选协议 |
| `httpProxy` | `string` | 无 | **仅限全局 Agent 目录**。为 Pi 托管的 HTTP 客户端统一注入 `HTTP_PROXY` 和 `HTTPS_PROXY` 代理地址 |
| `httpIdleTimeoutMs` | `number` \| `"disabled"` | `300000` | HTTP 响应头与响应体空闲超时时间（毫秒）；设为 `0` 或 `"disabled"` 关闭超时 |
| `websocketConnectTimeoutMs` | `number` \| `"disabled"` | `15000` | WebSocket 建连超时时间（毫秒）；设为 `0` 或 `"disabled"` 关闭超时 |
| `retry.enabled` | `boolean` | `true` | 是否针对临时性网络/服务故障启用 Agent 级自动重试 |
| `retry.maxRetries` | `number` | `3` | Agent 级最大自动重试次数 |
| `retry.baseDelayMs` | `number` | `2000` | 指数退避重试的初始延迟（毫秒） |
| `retry.maxAgentDelayMs` | `number` | `60000` | Agent 级单次重试等待时间上限（毫秒） |
| `retry.provider.timeoutMs` | `number` | 同 `httpIdleTimeoutMs` | Provider 单次请求超时时间（毫秒） |
| `retry.provider.maxRetries` | `number` | `0` | Provider 底层 SDK 级重试次数 |
| `retry.provider.maxRetryDelayMs` | `number` | `60000` | 接受服务端响应头要求重试的最大等待上限（毫秒）；设为 `0` 取消上限 |

> **最佳实践提示**：除非你确有明确的底层重试需求，否则请保持 `retry.provider.maxRetries` 为 `0`。如果开启了底层 Provider 重试，SDK 会自己反复重试而拖慢 Pi 接管配额耗尽（quota）与限流错误（usage-limit）的时机。

### 5.7 Shell 与包管理器（Shell）

配合 [第 5 篇：Shell 别名配置](../pi-05-local-platforms/index.md) 与 [第 7 篇：Pi 包管理](../pi-07-packages-mcp/index.md) 使用：

| 配置项 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `shellPath` | `string` | 平台默认 Shell | 自定义 Shell 可执行文件路径，支持以 `~` 开头 |
| `shellCommandPrefix` | `string` | 无 | 自动拼接在每条 Shell 工具命令之前的前缀（如加载环境脚本） |
| `npmCommand` | `string[]` | `["npm"]` | 用于查询和安装 npm Pi 包的包管理器命令及参数（例如改为 `pnpm` 或 `bun`） |
| `selfUpdateCommand` | `string[]` | 无 | **仅限全局 Agent 目录**。执行 `pi update` 时用来更新 Pi 自身的自定义命令数组，支持 `{packageName}`、`{version}` 和 `{installSpec}` 占位符。若设置了环境变量 `PI_SELF_UPDATE_COMMAND`，环境变量优先级更高（见[第 10 篇](../pi-10-automation-sdk/index.md)） |

### 5.8 资源加载与内置扩展开关（Resources）

在用户级 `settings.json` 中填写的相对资源路径，会基于 `<agent-dir>` 解析；在项目级 `.pi/settings.json` 中填写的相对路径，则基于 `.pi/` 目录解析。绝对路径与 `~` 均受支持。

| 配置项 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `packages` | `array` | `[]` | npm、Git 或本地 [Pi 包](../pi-07-packages-mcp/index.md) 列表 |
| `extensions` | `string[]` | `[]` | 扩展插件文件、目录或内置扩展开关 |
| `skills` | `string[]` | `[]` | 技能包文件或目录列表 |
| `prompts` | `string[]` | `[]` | 提示词模板文件或目录列表 |
| `themes` | `string[]` | `[]` | 主题文件或目录列表 |
| `enableSkillCommands` | `boolean` | `true` | 是否在交互式命令补全中注册 `/skill:<name>` 命令 |

**资源过滤语法与内置扩展控制**：

- **精确筛选与排除**：上述资源数组均支持三种前缀运算符——`!pattern` 按 glob 排除、`+path` 精确包含、`-path` 精确排除。用户级与项目级声明的资源会合并加载。
- **4 个内置扩展的按需开关**：Pi 内置了 `builtin:mcp`、`builtin:llama.cpp`、`builtin:codemode` 和 `builtin:tool-search` 四个官方扩展，默认全部加载。你可以在 `extensions` 数组中使用 `-builtin:mcp` 禁用某一个；在项目配置中写入 `+builtin:<name>` 或 `-builtin:<name>` 可以覆盖用户级开关。执行 `pi config` 时，它们会列在 **Built-in** 分组下。CLI 参数 `--no-extensions` 会一并禁用所有内置扩展，而 `-e builtin:<name>` 则可用于显式单独加载某一个。

### 5.9 更新与告警（Updates & Warnings）

| 配置项 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `collapseChangelog` | `boolean` | `false` | 更新完成后显示精简版更新日志；同时也会将各扩展包的更新日志折叠为每包一行 |
| `enableAnalytics` | `boolean` | `false` | 选择加入匿名分析数据共享（目前仅用于实验性的首次运行引导） |
| `warnings.anthropicExtraUsage` | `boolean` | `true` | 当 Anthropic 订阅认证可能触发额外付费超额用量（extra usage）时发出警告 |

---

## 六、环境变量完全参考：进程标记、Shell 会话注入与运行参数

Pi 对环境变量的使用清晰地分为三个方向：

1. **进程身份标记**：向下游子进程表明“我是由 Pi 启动的”。
2. **Shell 工具会话环境**：让模型执行的 `bash` / `powershell` 脚本实时感知当前会话、模型与思考深度。
3. **Pi 进程配置变量**：从外部控制 Pi 自身目录、离线模式、终端协议与并发上限。

> **关于 Provider API Key 环境变量**：如 `ANTHROPIC_API_KEY`、`OPENAI_API_KEY` 等模型供应商认证变量，已汇总在[第 3 篇：Provider 认证指南](../pi-03-models-sessions/index.md)，此处不重复列出。

### 6.1 进程身份标记（Process Marker）

通过 CLI 和 [RPC 模式](../pi-12-protocols-rpc/index.md) 启动 Pi 时，入口会自动设置两个进程标记环境变量：

| 环境变量 | 固定值 | 作用说明 |
|---|---|---|
| `AI_AGENT` | `pi` | 通用智能体标识，便于第三方工具链识别当前进程由 Pi 启动 |
| `PI_CODING_AGENT` | `true` | Pi 专属标识，供子进程精确检测自己是否运行在 Pi 环境内 |

所有子进程都会继承这两个标记。它们不属于特定会话；另外，当你通过 [TypeScript SDK](../pi-10-automation-sdk/index.md) 将 Pi 嵌入自己的应用进程时，这两个变量**不会**被自动设置。

### 6.2 Shell 工具会话环境注入（Shell Tool Session Environment）

每当模型调用内置的 `bash` 或 `powershell` 工具执行命令时，Pi 会自动注入以下 5 个反映当前实时状态的环境变量：

| 环境变量 | 说明 |
|---|---|
| `PI_SESSION_ID` | 当前会话的唯一 ID |
| `PI_SESSION_FILE` | 当前会话 JSONL 文件的绝对路径；若是临时（ephemeral）无持久化会话则未设置 |
| `PI_PROVIDER` | 当前选中的 Pi 模型 Provider |
| `PI_MODEL` | 当前选中的 Pi 模型 ID |
| `PI_REASONING_LEVEL` | 当前实际生效的思考/推理深度：`off`、`minimal`、`low`、`medium`、`high`、`xhigh` 或 `max` |

关于这组变量，有三个极易忽略的实用细节：

1. **按命令动态求值**：变量值在**每次执行命令启动时实时解析**。因此你在会话中途切换模型或调整推理深度后，无需重启 Pi，下一条 Shell 命令就会立刻拿到新值。注意 `PI_PROVIDER` 和 `PI_MODEL` 始终代表 Pi 中选中的目标模型，而非上游路由服务在内部转发到的底层模型。
2. **排查模型与会话状态的最佳方式**：当脚本或提示词需要确认当前运行的是哪个模型时，应直接读取这些变量，而不要让模型靠猜系统提示词作答：
   ```bash
   printf '%s/%s\n' "$PI_PROVIDER" "$PI_MODEL"
   printf 'reasoning=%s session=%s\n' "$PI_REASONING_LEVEL" "$PI_SESSION_ID"
   ```
   在持久化会话中，甚至可以直接读取当前会话的 JSONL 末尾记录：
   ```bash
   if [ -n "$PI_SESSION_FILE" ]; then
     tail -n 1 "$PI_SESSION_FILE"
   fi
   ```
3. **只注入给 LLM 工具，不注入用户快捷键**：这 5 个变量仅注入到模型可调用的 `bash` 和 `powershell` 工具中，**不会**注入到你在交互输入框里手动敲的 `!` 或 `!!` 命令（参见[第 2 篇](../pi-02-daily-usage/index.md)）。

#### 自定义 Shell 工具中的会话环境控制

如果你在编写扩展或使用 SDK，通过 `createBashTool()` 或 `createPowerShellTool()` 创建自定义 Shell 工具，它们在注册到 Pi 时**默认就会暴露上述会话环境变量**。并且注入发生在 `spawnHook` 之前，所以你在钩子的 `ctx.env` 中可以直接读取或追加其他变量：

```typescript
const bashTool = createBashTool(cwd, {
  spawnHook: (ctx) => ({
    ...ctx,
    env: { ...ctx.env, CI: "1" },
  }),
});
```

如果你希望某个自定义工具不暴露会话元信息，可以独立于 `spawnHook` 将 `exposeSessionEnvironment` 设为 `false`：

```typescript
const powershellTool = createPowerShellTool(cwd, {
  exposeSessionEnvironment: false,
  spawnHook: (ctx) => ctx,
});
```

禁用后，Pi 还会主动清除从父进程继承而来的这几个同名变量，防止嵌套启动 Pi 子进程时泄露过期的父会话元数据。

### 6.3 Pi 进程配置环境变量（Pi Process Configuration）

下表列出 Pi 进程自身读取的全部配置环境变量：

| 环境变量 | 作用与取值说明 |
|---|---|
| `PI_CODING_AGENT_DIR` | 覆盖全局 Agent 配置目录（默认 `~/.pi/agent`）；CLI 参数 `--agent-dir` 优先级更高 |
| `PI_CODING_AGENT_SESSION_DIR` | 覆盖会话存储目录；CLI 参数 `--session-dir` 优先级更高 |
| `PI_PACKAGE_DIR` | 覆盖 Pi 包存储目录，适合 Nix / Guix 等不可变 store 路径环境 |
| `PI_OFFLINE` | 禁止启动时自动向 `pi.dev` 发起网络请求，同时关闭**最新版本检查**与**模型目录刷新** |
| `PI_SKIP_VERSION_CHECK` | 仅关闭交互式启动时向 `pi.dev` 发起的最新版本检查（**不会**阻止模型目录刷新） |
| `PI_SELF_UPDATE_COMMAND` | 自定义 `pi update` 执行的自更新命令（按空白字符拆分），支持 `{packageName}`、`{version}`、`{installSpec}` 占位符；优先级高于 `selfUpdateCommand` 设置 |
| `PI_CODEMODE_MAX_WORKERS` | 同一进程内跨所有会话同时存活的 Codemode Worker 数量上限，默认 `2`。每个 Worker 脚本最多可用 `256 MB` 内存。当单进程并发跑多个会话（如进程内子智能体）时可适当调高；超额脚本会排队等待空闲 Worker（见[第 10 篇](../pi-10-automation-sdk/index.md)） |
| `PI_CACHE_RETENTION` | 设为 `long` 以在支持的 Provider 上启用更长周期的 Prompt 缓存保留 |
| `PI_SHARE_VIEWER_URL` | 覆盖 `/share` 生成分享链接时使用的查看器基础 URL |
| `PI_RADIUS_GATEWAY` | 覆盖 `/bug` 上报问题时使用的 Radius 网关源地址（origin） |
| `PI_CLEAR_ON_SHRINK` | 设为 `1` 在渲染内容高度缩小时清空空白行；`settings.json` 中的 `terminal.clearOnShrink` 优先级更高 |
| `PI_HARDWARE_CURSOR` | 设为 `1` 启用终端原生硬件光标（参见[第 5 篇](../pi-05-local-platforms/index.md)） |
| `PI_CLIPBOARD_OSC52` | 设为 `1` 时，在写入本地剪贴板之后额外通过 OSC 52 序列向终端同步复制内容（与 SSH 下行为一致）。适用于没有 SSH 环境变量但跨机器连接 Pi 的场景，例如远程附加终端复用器或远程 IDE 守护进程 |
| `PI_HYPERLINKS` | 覆盖 OSC 8 超链接能力探测，可选 `1`、`0` 或 `auto` |
| `PI_PROGRAM_STATUS` | 覆盖 OSC 7501 程序状态上报探测：`1` 始终上报、`0` 永不上报，未设置时仅在终端确认支持后上报（参见[第 5 篇](../pi-05-local-platforms/index.md)） |
| `OSC7577_TOKEN` | **由支持 OSC 7577 程序恢复的终端自动设置，切勿手动设置**。Pi 读取它并回报会话恢复方式，同时会从其启动的**每一个子进程环境中移除该变量**（参见[第 5 篇](../pi-05-local-platforms/index.md)） |
| `PI_IMAGE_PROTOCOL` | 覆盖内联图片协议探测，可选 `kitty`、`iterm2`、`none` 或 `auto` |
| `PI_TRUE_COLOR` | 覆盖终端真彩色探测，可选 `1`、`0` 或 `auto` |
| `PI_TUI_ESC_TIMEOUT` | 收到单个 `ESC` 键后等待判定为独立 Escape 的毫秒数；SSH 环境下默认 `100`，本地默认 `10`。如果 `Alt+键` 组合经常被误判为 `Esc`，请调大此值 |
| `VISUAL`、`EDITOR` | 当 `settings.json` 未设置 `externalEditor` 时的外部编辑器回退环境变量 |
| `HTTP_PROXY`、`HTTPS_PROXY` | 配置 Pi 出站 HTTP/HTTPS 请求使用的代理服务器 |

---

## 动手试一试

下面用 4 个循序渐进的小实验，把本篇的四大定制能力全部串联跑通：

### 实验 1：搭建个人配置与目录上下文

1. 编辑 `~/.pi/agent/settings.json`，开启 Schema 校验、明暗自动主题，并在默认工具集外增量启用 `grep`：
   ```json
   {
     "$schema": "https://pi.dev/schemas/settings.schema.json",
     "theme": "light/dark",
     "defaultTools": ["+grep"],
     "notices": {
       "cacheMisses": true,
       "compactionCosts": true
     }
   }
   ```
2. 在你的某个实验仓库根目录创建一个 `AGENTS.md`，写下一条可验证规则（例如：“所有回复末尾附带一行当前修改涉及的文件清单”），启动 `pi` 观察它无需额外配置即刻生效。

### 实验 2：编写一个带默认值的 `/commit-msg` 模板

创建 `~/.pi/agent/prompts/commit-msg.md`：

```markdown
---
description: 根据暂存区改动生成规范 Commit 信息
argument-hint: "[scope] [extra-notes]"
---
检查 git staged 改动，按 Conventional Commits 格式输出中文提交信息。
限定模块范围：${1:-auto-detect}。
额外背景说明：${@:2}
```

在 Pi 会话中执行 `/reload`，输入 `/commit` 观察自动补全，然后尝试运行：

```text
/commit-msg auth "修复 OAuth token 刷新竞态条件"
```

### 实验 3：制作一个最小可运行的 Agent Skill

在 `~/.pi/agent/skills/changelog-writer/` 目录下创建 `SKILL.md` 和 `references/style.md`：

```markdown
---
name: changelog-writer
description: Draft release changelog entries from git history. Use when preparing releases, tagging versions, or summarizing commits for users.
---

# Changelog Writer

Read `references/style.md` before drafting. Group changes under Added, Changed, and Fixed.
```

运行 `/reload` 后，先用自然语言问“帮我整理最近 5 次提交的发布日志”，观察 Pi 是否自动读取该 `SKILL.md`；再试试手动强制调用：

```text
/skill:changelog-writer v1.2.0
```

### 实验 4：体验主题热重载与 Shell 会话环境变量

1. 创建 `~/.pi/agent/themes/ocean-lab.json`（复制内置 `dark` 主题并将 `"name"` 改为 `"ocean-lab"`），在 `/settings` 中切换为 `ocean-lab`。
2. 保持 Pi 打开，修改 `ocean-lab.json` 中 `accent` 的 OKHSL 色相值并保存，观察终端界面瞬间热刷新。
3. 最后在 Pi 中让模型执行一条 `bash` 命令打印 `$PI_PROVIDER`、`$PI_MODEL` 和 `$PI_REASONING_LEVEL`，然后用快捷键切换思考深度，再次执行命令确认环境变量实时更新。

---

## 小结与下一步

至此，你已经掌握了 Pi 个人与团队级定制的完整工具箱：

- **配置体系**用 `<agent-dir>`、`.pi/`（受项目信任保护）与多级 `AGENTS.md` 把全局习惯与仓库规范井然有序地分层；
- **Prompt Templates** 以零门槛把高频提示变成带参数的 `/` 斜杠命令；
- **Agent Skills** 通过“启动仅注册名片、按需读正文”的渐进式披露机制，让你放心挂载丰富的领域知识与辅助脚本；
- **Themes、`settings.json` 与环境变量**则让你把视觉舒适度、缓存成本、工具集、超时重试和终端兼容调校到严丝合缝。

当你打磨出一套趁手的模板、技能包和主题后，自然会产生下一个问题：**怎么一键分享给同事，甚至把 GitHub、数据库、Jira 等外部服务也直接接进 Pi？**

下一篇，我们将进入 Pi 的生态连接层——全面实战 **Pi 包管理（Packages）** 与 **MCP（Model Context Protocol）服务器**！

---

[← 上一篇：本地大模型与全平台运行](../pi-05-local-platforms/index.md) · [返回第 1 篇总路线图](../pi-01-quickstart/index.md) · [下一篇：连接整个生态——Pi 包管理与 MCP 服务器实战 →](../pi-07-packages-mcp/index.md)
