---
title: Pi 指南 07：连接整个生态——Pi 包管理与 MCP 服务器实战
description: 掌握 Pi Packages 的安装打包、依赖隔离与细粒度过滤，并打通 MCP 协议的传输、OAuth 认证、工具暴露分级与安全治理。
section: 博客
cover: covers/pi-07-packages-mcp.webp
order: 7
updated: "2026-12-20"
in_collection: pi-guide
stage: 生态扩展
---

# Pi 指南 07：连接整个生态——Pi 包管理与 MCP 服务器实战

2026 年 12 月 20 日 · Rraion · 《Pi 终端 AI 智能体完全指南》第 7 / 12 篇

> **本篇定位**：进阶定制与生态连接篇，打通社区能力复用（Pi Packages）与外部系统互联（MCP Servers）两大生态支柱。  
> **对应官方文档**：[Pi Packages](https://docs.pi.dev/latest/packages) · [MCP Servers](https://docs.pi.dev/latest/mcp)  
> **系列导航**：[上一篇：打造专属工作流](../pi-06-customization/index.md) · [返回第 1 篇总路线图](../pi-01-quickstart/index.md) · [下一篇：扩展开发入门](../pi-08-extensions-core/index.md)

## 本篇导读

在[第 6 篇](../pi-06-customization/index.md)里，你已经学会了给 Pi 制作各种「私人装备」——提示词模板、Skills、主题和个性化配置。但如果把 Pi 比作一座终端里的工匠工作台，零散堆在抽屉里的工具很快会遇到两个瓶颈：

1. **怎么把一套趁手的工具整箱分享给团队或带到新电脑？** 这就是 **Pi Packages** 解决的问题。它就像标准化工具箱，把扩展（Extensions）、技能（Skills）、提示词模板（Prompt Templates）和主题（Themes）打成一整包，通过 npm、Git 或本地目录分发，还能锁定版本、按需拆件，避免依赖打架。
2. **怎么让工作台接上外部世界的数据和服务？** 这就是 **MCP（Model Context Protocol）服务器** 的舞台。它就像一套通用外设接口，不管是本地文件系统、数据库，还是远端的 GitHub、Sentry、Figma 或公司内部文档库，只要实现了 MCP 协议，就能即插即用把工具（Tools）和资源（Resources）喂给模型，同时靠分级暴露和权限钩子把上下文开销与安全风险牢牢关进笼子里。

学完这一篇，你将掌握：

- 用 `pi install`、`pi update --extensions`、`pi -e` 与 `pi config` 高效管理、临时试用和细粒度裁剪 Pi 包；
- 独立编写、声明依赖并发布自己的 Pi Package（含官方广场上架与更新日志展示）；
- 配置本地 `stdio` 与远程 `streamable HTTP` 两类 MCP 服务器，并从 Claude Desktop、Cursor、VS Code、Codex、OpenCode 平滑迁移；
- 吃透远程 OAuth 认证（CIMD / DCR / 自定义客户端 / 跨机 SSH 登录）与 Pi Provider 凭据复用；
- 运用 `codemode`、`deferred`、`direct`、`hidden` 四级工具暴露策略保护 Prompt Cache，并读懂 MCP Resources、权限注解与扩展/SDK 集成边界。

---

## 一、Pi Packages：安装、更新与临时试用

当一套定制能力需要跨机器复用、通过 npm 或 Git 共享给团队，或者包含多个彼此配合的资源（比如「一个扩展 + 两份 Skill + 一套模板」）时，就应该把它做成 **Pi Package**。

本质上，一个 Pi Package 就是一个普通的目录或 npm 包。它既可以按约定目录零配置被发现，也可以在 `package.json` 的 `pi` 字段里显式声明资源清单，并且自带独立的运行时依赖。

### 1.1 常用安装与管理命令

Pi 原生支持从 npm、Git 仓库或本地目录安装工具包：

```bash
# 从 npm 安装（可精确锁定版本）
pi install npm:@example/pi-tools@1.0.0

# 从 Git 仓库安装（可锁定 tag、分支或 commit）
pi install git:github.com/example/pi-tools@v1

# 直接关联本地目录
pi install ./local-package
```

日常管理只需要三条核心命令（完整包管理 CLI 参数参见[第 10 篇：自动化、SDK 与 Codemode](../pi-10-automation-sdk/index.md)）：

- `pi list`：列出当前生效的全部已配置包。
- `pi remove <source>`：从配置中移除指定包。
- `pi update --extensions`：重新同步并对齐（reconcile）已配置包的安装状态。

> **启动容错机制**：如果某个已配置的包在启动 Pi 时安装失败（例如断网导致无法访问 npm registry），Pi **不会直接崩溃**——它会给出警告、跳过该包的资源并继续运行，同时在下一次启动或会话内执行 `/reload` 时自动重试。与之相对，显式运行 `pi install` 和 `pi update --extensions` 遇到失败则会直接报错并以非零状态码退出，方便脚本捕获错误。

### 1.2 个人级安装、项目级安装与信任防线

默认情况下，`pi install` 会把包记录写入你的**个人全局配置** `~/.pi/agent/settings.json`。如果想让整个代码仓库的协作者共享同一套包，加上 `--local`（或 `-l`）即可写入**项目级配置** `.pi/settings.json`：

```bash
pi install --local npm:@example/project-kit@2.1.0
```

这里有一条极其重要的安全红线：**项目级 `.pi/settings.json` 中的包声明，只有在你明确授予该项目信任（Project Trust）之后才会被读取、安装和加载**（详见[第 4 篇：安全防线与容器隔离](../pi-04-security-isolation/index.md)）。

原因很直白：Pi 包里既可以包含直接执行本机代码的扩展，也可以包含引导模型运行外部命令的 Skill。安装第三方包前务必先审阅源码，授予未知仓库项目信任前也务必先检查其 `.pi/settings.json` 声明了哪些包。

### 1.3 单次临时试用：`pi -e` 与缓存刷新策略

拿到一个新包还没决定要不要装进配置？可以用 `--extension`（简写 `-e`）仅在本次启动中临时试用，不改动任何 `settings.json`：

```bash
pi -e npm:@example/pi-tools
```

Pi 会把 `-e` 加载的包缓存在 `~/.pi/agent/tmp/extensions/` 目录下，并在每次启动与 `/reload` 时按以下规则智能校验更新：

- **npm 包**：只要 registry 发布了符合版本规范的更新版本，就会自动重新安装；但如果你锁定了精确版本号（如 `@1.2.3`），Pi 不会联网检查。
- **Git 包**：自动执行 `fetch` 并重置到远程分支或指定 ref；但如果 ref 是一个已经检出的 commit hash，则跳过 `fetch`。
- **离线兜底**：如果联网检查失败或开启了离线模式，Pi 会直接加载本地缓存副本，保证离线环境依然可用。

---

## 二、来源选择、作用域去重与资源细粒度筛选

在实际工程里，你可能同时用着公司私有 Git 仓库、开源 npm 包和正在本地调试的目录，还想只取某个大包里的一两个模板。Pi 为此设计了一套清晰的**来源解析、身份去重与资源过滤模型**。

![Pi Packages 来源分发、作用域与资源过滤模型](fig-package-ecosystem.svg)

*点击图片可放大查看细节*

### 2.1 四种包来源与版本锁定规则

| 来源类型 | 配置示例 | 加载与更新行为 |
|---|---|---|
| **npm** | `npm:@example/pi-tools@1.0.0` | 安装到 Pi 管理的 npm 目录中 |
| **git** | `git:github.com/example/pi-tools@v1` | 克隆仓库并同步对齐到选定 ref |
| **URL** | `https://github.com/example/pi-tools` | 自动按 `git` 来源处理 |
| **本地路径** | `./pi-tools` | 直接从解析后的磁盘路径加载，**不做文件拷贝** |

使用这四种来源时，记住两条关键规律：

1. **显式版本号/引用即锁定**：带版本号的 npm 规范、Git tag 和 Git commit 都会被锁定（pinned）。运行 `pi update --extensions` 只会校准检出状态，不会私自帮你升级或移动已经锁死的 ref。
2. **本地路径的解析基准**：相对路径是相对于**包含该声明的 `settings.json` 文件所在目录**解析的。如果指向单个文件，则加载该文件作为一个扩展；如果指向目录，则按标准包发现规则扫描内部资源。

### 2.2 细粒度筛选包内特定资源

装了一个功能齐全的大礼包，但只想要其中的代码审查提示词和部分扩展，不想要旧扩展和 Skills？在 `settings.json` 的 `packages` 数组里改用**对象写法**即可精确挑菜：

```json
{
  "packages": [
    {
      "source": "npm:@example/pi-tools",
      "extensions": ["extensions/*.ts", "!extensions/legacy.ts"],
      "skills": [],
      "prompts": ["prompts/review.md"]
    }
  ]
}
```

对于 `extensions`、`skills`、`prompts`、`themes` 四类资源字段，过滤规则完全统一：

- **省略该字段**：按包声明原样加载全部该类资源。
- **设为 `[]`**：完全禁用该类资源。
- **`!pattern`**：用 glob 模式排除匹配文件（如 `!extensions/legacy.ts`）。
- **`+path`**：精确包含某一条包允许的资源路径。
- **`-path`**：精确排除某一条资源路径。

> **安全边界**：过滤配置只能**收窄**包自身 `pi` 清单所声明的范围，绝不会把包原本没有暴露出来的内部文件强行暴露出来。

嫌手写 JSON 麻烦？直接在终端运行交互式面板 `pi config`：

- 可以可视化地启用或禁用所有已发现的包资源，以及 Pi 的内置扩展（built-in extensions）；
- 默认打开个人级配置，按 `Tab` 键可即时切换到项目级作用域，或直接运行 `pi config --local` 进入项目覆盖模式。

### 2.3 全局与项目 Scope 覆盖及身份去重

当同一个包同时出现在个人配置（`~/.pi/agent/settings.json`）和项目配置（`.pi/settings.json`）里时，Pi 如何避免重复加载？

首先是**身份唯一性（Identity）判定规则**：

- **npm 包**：按**包名（package name）**判定同一性（忽略版本差异）；
- **Git 包**：按**去掉 ref 后的仓库 URL** 判定同一性；
- **本地包**：按**解析后的绝对路径**判定同一性。

只要两个声明指向同一个包身份，Pi 绝不会加载两份。在此基础上，项目级条目与个人级条目的合并有两种模式：

- **默认替换模式**：项目级条目**完整替换**个人级条目。
- **增量过滤模式（`autoload: false`）**：在项目级条目里加上 `"autoload": false` 后，项目配置不再整条取代个人配置，而是作为一层**过滤增量（filtering delta）**叠加在个人包之上——非常适合「个人已装好全局工具包，但在某个项目里临时屏蔽其中一两个扩展」的场景。

---

## 三、制作并发布你的第一个 Pi Package

如果你已经参照[第 6 篇](../pi-06-customization/index.md)写好了 Skills、Prompt Templates、Themes，或准备参照[第 8 篇](../pi-08-extensions-core/index.md)与[第 9 篇](../pi-09-extensions-advanced/index.md)编写自定义扩展，把它们打包发布只需几分钟。

### 3.1 约定目录结构 vs 显式 `pi` 清单

最简单的做法是遵循**约定目录**，甚至不需要在 `package.json` 里写任何额外字段：

```text
my-pi-package/
├── package.json
├── extensions/   # 自动发现 .ts / .js 扩展
├── skills/       # 自动发现 Skill 子目录
├── prompts/      # 自动发现 .md 提示词模板
└── themes/       # 自动发现 .json 主题
```

当目录布局更自定义，或需要用通配符精准挑出要发布的文件时，在 `package.json` 中添加 `pi` 清单字段：

```json
{
  "name": "my-pi-package",
  "version": "1.2.0",
  "keywords": ["pi-package"],
  "pi": {
    "extensions": ["./src/extension.ts"],
    "skills": ["./resources/skills"],
    "prompts": ["./resources/prompts/*.md"],
    "themes": ["./resources/themes/*.json"],
    "image": "./assets/preview.png",
    "video": "./assets/demo.mp4"
  }
}
```

几个容易忽略的细节：

- 清单中的所有路径均**相对于包根目录**，数组支持 glob 通配符与排除规则。
- 如果某个资源目录以点号开头（dot-prefixed，如 `.hidden-skills`）或是符号链接（symlinked），glob 遍历可能扫不到，此时应直接把该目录根路径显式写进数组。
- 在 `keywords` 中加入 `"pi-package"` 后，发布到 npm 的包就有资格被收录进官方 [Pi package gallery](https://pi.dev/packages)；可选字段 `pi.image` 和 `pi.video` 则用于在包广场展示卡片预览图和演示视频。

### 3.2 给用户展示包更新日志（Changelog）

当用户更新了你的包，在下一次**全新启动** Pi 时，Pi 可以像展示自身更新日志一样，在「Extension Updates」区块里展示比上次记录版本更新的变更内容（首次安装或首次见到该包时只静默记录版本号，不刷屏）。

要让更新日志正常生效，需了解以下机制：

1. **生效门槛**：只有**至少加载了一个 extension** 的包才会展示更新日志；纯 Skills、纯模板或纯主题包不会触发。
2. **文件位置与开关**：默认读取包根目录的 `CHANGELOG.md`。你可以通过 `pi.changelogPath` 自定义路径，或设为 `""` 彻底关闭：

    ```json
    {
      "name": "my-pi-package",
      "version": "1.2.0",
      "pi": {
        "changelogPath": "./docs/CHANGELOG.md"
      }
    }
    ```

3. **标题格式与版本比对**：版本标题格式需与 Pi 官方 changelog 一致，例如 `## [1.2.0]` 或 `## 1.2.0 - 2026-01-01`。Pi 依据 `package.json` 中的 `version` 字段比对新旧条目，因此 **Git 来源的包也必须递增 `version` 字段**才会触发更新提示。
4. **折叠与查看限制**：用户在设置中开启 `collapseChangelog` 后，每个包的更新会折叠成单行（如 `Updated my-pi-package to v1.2.0.`）。另外请注意，会话内的 `/changelog` 命令只显示 Pi 本体日志，**不会**显示包的更新日志，完整历史需查阅包内文件或源码仓库。

### 3.3 声明依赖的铁律：切勿把宿主包写进 `dependencies`

如果你的扩展代码导入了第三方 npm 库（比如解析库、HTTP 客户端），直接写进 `package.json` 的 `dependencies` 即可——通过 npm 或 Git 安装包时，Pi 会自动把它们装齐。

但下面这 **5 个由 Pi 宿主直接提供给扩展和技能的核心包**，绝对是特例：

- `@earendil-works/pi-ai`
- `@earendil-works/pi-agent-core`
- `@earendil-works/pi-coding-agent`
- `@earendil-works/pi-tui`
- `typebox`

请严格遵守以下依赖规范：

```json
{
  "peerDependencies": {
    "@earendil-works/pi-ai": "*",
    "@earendil-works/pi-agent-core": "*",
    "@earendil-works/pi-coding-agent": "*",
    "@earendil-works/pi-tui": "*",
    "typebox": "*"
  }
}
```

- **必须放进 `peerDependencies` 且版本范围写 `"*"`**，同时**不要把它们打包（bundle）**进扩展产物。Pi 对托管的 npm 包以及用 npm、pnpm、Bun 安装的 Git 包会自动抑制 peer 依赖自动安装。
- **严禁放进 `dependencies`**：一旦在包的 `node_modules` 里落盘了实体副本，编译后的 ESM 模块加载可能会绕过 Pi 的扩展模块映射，导致内存中出现两份重复的类定义、重复的注册表和多余初始化。Pi 检测到这种错误清单时会直接报出扩展警告。
- **本地包自负其责**：本地路径包不会被 Pi 执行安装或修改，其依赖树由作者自行维护。
- **包间依赖与模块根隔离**：如果你的包依赖另一个 Pi 包，必须将其打进发布的 tarball 并通过对应 `node_modules` 资源路径引用。此外，每个已安装包都在**独立的模块根（separate module roots）**下加载，切勿假设两个包会共享同一个依赖单例，也不要依赖另一个包未显式声明的库。

---

## 四、MCP 快速接入与核心配置全解

聊完了打包分发内部定制的 Pi Packages，现在把目光转向外部世界。**MCP（[Model Context Protocol](https://modelcontextprotocol.io)）** 是连接 AI 智能体与外部工具和数据源的开放标准。Pi 原生支持通过 **stdio（本地子进程）** 和 **streamable HTTP（远程服务）** 接入任意 MCP 服务器，把它们提供的工具和资源无缝交给模型调用。

在深入配置细节之前，先通过一张全景图建立对 Pi MCP 架构的整体认知：

![Pi 接入 MCP 服务器：传输模式、OAuth 认证与工具暴露治理全景](fig-mcp-architecture.svg)

*点击图片可放大查看细节*

### 4.1 三行命令跑通第一个 MCP 服务器

接入一个本地 `stdio` 服务器（以官方文件系统服务器为例）：

```bash
pi mcp add filesystem -- npx -y @modelcontextprotocol/server-filesystem .
pi mcp list
pi
```

接入一个远程 `streamable HTTP` 服务器（通过环境变量注入 Bearer Token）：

```bash
pi mcp add docs --url https://example.com/mcp --bearer-token-env-var DOCS_TOKEN
pi mcp list
```

和 `pi install` 一样，`pi mcp add` 默认写入用户级配置；加上 `--local` 或 `-l` 则写入项目级配置：

```bash
pi mcp add -l tools --env API_KEY='${TOOLS_KEY}' -- uvx tools-mcp
```

在交互式会话中，随时输入 `/mcp` 可以查看连接状态、触发 OAuth 登录、重连、调整工具暴露模式或启停服务器。如果在另一个终端里增删改了配置文件，回到会话敲一下 `/reload` 即可热生效。

### 4.2 配置文件位置与「局部覆盖」巧技

Pi 从两个位置读取 MCP 服务器定义：

- **用户级**：`~/.pi/agent/mcp.json`（始终读取；**个人服务器及含凭据的服务器应放在这里**）。
- **项目级**：`.pi/mcp.json`（仅在授予[项目信任](../pi-04-security-isolation/index.md)后读取；仅放置项目必需的服务器）。

同名服务器的合并规则非常人性化：

1. **完整定义覆盖**：如果项目级 `.pi/mcp.json` 定义了同名服务器且包含 `command`、`url` 或 `type`，它会完整替换用户级同名条目。
2. **轻量局部覆写（Override）**：如果项目级条目**省略了 `command`、`url` 和 `type`**，它就只覆写该用户级服务器的 `enabled`、`exposure` 和 `toolExposure`，而完整保留用户级的 `env`、`headers`、`auth` 等敏感配置！

例如，想只在当前仓库里临时关闭全局配置的 `internal-tools`，项目级 `.pi/mcp.json` 只需寥寥几行，完全不用拷贝 Token：

```json
{
  "mcpServers": {
    "internal-tools": { "enabled": false }
  }
}
```

### 4.3 `mcp.json` 完整字段与编辑器护栏

Pi 的 `mcp.json` 结构与主流 MCP 客户端保持一致。**强烈建议在顶部加上 `$schema` 字段**：Pi 加载配置时会宽容地保留未知字段，如果不小心拼错键名（比如把 `timeout` 写成 `timeOut`），行为可能静默变化；加上 Schema 后编辑器能立即标红纠错并提供补全。

```json
{
  "$schema": "https://pi.dev/schemas/mcp.schema.json",
  "mcpServers": {
    "filesystem": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-filesystem", "."],
      "cwd": ".",
      "env": {
        "LOG_LEVEL": "info"
      }
    },
    "docs": {
      "url": "https://example.com/mcp",
      "headers": {
        "Authorization": "Bearer ${DOCS_TOKEN}"
      },
      "description": "Search and read the product documentation",
      "timeout": 60
    }
  }
}
```

各传输模式与通用配置字段一览：

| 归属 | 字段名 | 作用与注意事项 |
|---|---|---|
| **Stdio 专属** | `command`、`args` | `command` 必须是**单个可执行文件名**，`args` 为参数数组，不可写成整段 shell 命令字符串；开头的 `~/` 自动展开为用户家目录 |
| **Stdio 专属** | `env`、`cwd` | 相对 `cwd` 相对于当前会话目录解析；`cwd` 开头的 `~/` 同样展开为家目录 |
| **HTTP 专属** | `url`、`headers` | 走 streamable HTTP；**不支持旧版 SSE 传输** |
| **HTTP 专属** | `oauth`、`auth` | 分别用于 OAuth 认证与复用 Pi Provider Token（见第六节） |
| **通用字段** | `type` | 可选；有 `command` 自动选 `stdio`，有 `url` 自动选 streamable HTTP；显式指定时只能是 `stdio`、`http` 或 `streamable-http`（`sse` 会直接被拒绝） |
| **通用字段** | `timeout` | 单次请求超时时间（秒），默认 `60`；服务端发出的进度通知（progress notifications）会重置超时计时 |
| **通用字段** | `protocol` | 设为 `"2026-07-28"` 强制只用无状态修订版，默认为 `"auto"` |
| **通用字段** | `enabled` | 设为 `false` 保留配置条目但启动时不连接 |
| **通用字段** | `exposure`、`toolExposure` | 控制服务器及单个工具如何暴露给模型（见第七节） |
| **通用字段** | `description` | 一句话概括服务器能力；用于系统提示词列表、`tool_search` 搜索排序与 codemode `describeNamespace()`；留空时连上后自动取服务器 instructions 的首行 |

### 4.4 配置细节与动态取值规则

踩坑前先记牢这几条校验规则（完整 CLI 增删选项参见[第 10 篇](../pi-10-automation-sdk/index.md)）：

- **命名清洗与冲突防撞**：服务器名只允许字母、数字、`_` 和 `-`。其下工具会统一注册为 `mcp__<server>__<tool>`，工具名里除字母、数字和 `_` 以外的字符全部替换为 `_`；如果同一服务器内多个工具清洗后重名，冲突工具全部自动追加哈希后缀。此外，**仅 `-` 与 `_` 不同的两个服务器名被视为同一个服务器**——同一配置里第二个会被拒绝，且 `mcp.json` 中的条目会覆盖扩展注册的同名服务器。
- **拒绝 `sse` 时的常见解法**：很多旧文档里写的是 `/sse` 端点，但服务端往往同时提供了 streamable HTTP，把路径从 `/sse` 换成 `/mcp` 通常就能直接连通。
- **环境变量与命令求值**：`env` 和 `headers` 的值既支持 `${GITHUB_TOKEN}` 形式的环境变量展开，也支持 `!command` 动态执行命令取结果——注意 **`!command` 必须占满整个值字符串**，例如：

    ```json
    {
      "headers": {
        "Authorization": "!echo Bearer $(gh auth token)"
      }
    }
    ```

- **单条出错不连坐**：某个非法服务器配置会被报错并跳过，不会阻断其他正常服务器建立连接。

### 4.5 从其他客户端一键迁移配置

如果你已经在其他 AI 工具里配好了一堆 MCP 服务器，直接按下面这张表转换到 `mcp.json` 的 `mcpServers` 下，再跑一遍 `pi mcp list` 验证即可：

| 原客户端 | 迁移转换步骤 |
|---|---|
| **Claude Desktop / Claude Code / Cursor** | 直接把原有的 `mcpServers` 条目原样复制过来 |
| **VS Code** | 将顶层 `servers` 对象里的条目迁入 `mcpServers`，并把 `${input:...}` 交互占位符替换为 `${NAME}` 环境变量 |
| **Codex** | 把 TOML 配置里的 `[mcp_servers.<name>]`（`command`、`args`、`env`、`url` 等）转为 JSON 对象 |
| **OpenCode** | `"type": "local"` 改为 stdio 条目：将 `command` 数组拆成 `command` + `args`，把 `environment` 改名为 `env`，把 `{env:NAME}` 改为 `${NAME}`；`"type": "remote"` 改为 URL 条目 |

---

## 五、连接生命周期、诊断排错与协议版本协商

配好 `mcp.json` 之后，理解 Pi 在后台如何拉起连接、何时等待、何时重试、以及如何与不同版本的 MCP 服务端握手，能帮你省下大量排错时间。

### 5.1 交互管理与命令行诊断

- **交互式面板 `/mcp`**：列出所有已配置服务器及其连接状态、工具数量、暴露模式和配置来源，且**需要关注的服务器（出错、待登录等）自动排在最前面**。选中任意服务器可查看工具明细与完整报错（含失败 stdio 服务器的 `stderr` 尾部输出）、重连、登录/登出、调整暴露模式或启用/禁用。
    - 变更暴露模式或启停状态时，Pi 会精准写回定义该服务器的配置文件，绝不破坏其他无关内容。
    - 在可信项目中，对用户级服务器点击 **Enable in this project** 或 **Disable in this project**，会自动往 `.pi/mcp.json` 写入局部覆盖条目，后续对该服务器的改动都会保存到这个项目覆盖中。禁用后的服务器仍会保留在列表里方便随时重新开启。
- **非交互 / 快捷命令**：在非 TUI 模式下运行 `/mcp` 会直接打印服务器状态；也可以在会话里直接敲 `/mcp login <server>`、`/mcp logout <server>` 或 `/mcp reconnect <server>`。
- **无会话 Shell 命令**：`pi mcp add`、`pi mcp remove`、`pi mcp list`、`pi mcp login`、`pi mcp logout` 都可以在不启动 Pi 会话的情况下直接运行（注意：**Shell 命令不会加载扩展**）。
- **一键健康检查与日志**：
    - `pi mcp list` 会尝试连接每个已启用的服务器并打印状态、工具和错误；只要存在非法条目或任意启用服务器未能连上，退出状态码即为 `1`（很适合放进 CI 或环境体检脚本）。
    - 启动阶段的配置错误、连接失败和待登录提醒只报告一次，避免刷屏。
    - 服务端发出的日志通知会持续追加到 `~/.pi/agent/mcp.log`，格式为 `<time> [<server>] <level> <logger>: <message>`；文件超过 **5 MB** 时自动轮转为 `mcp.log.1`。

### 5.2 后台并发连接、等待超时与进程清理

为了不拖慢终端启动速度，Pi 采用**后台并发建连 + 按需等待**策略：

1. **首轮提示词只等 `direct`**：会话启动时所有启用服务器在后台并发连接。发第一条消息时，Pi **最多等待 10 秒**，且只等包含 `direct` 工具的服务器（因为这些工具必须放进首轮模型请求的工具声明里）；其他服务器一律不阻塞首轮发问。
2. **脚本与搜索按需等待**：当包含 `codemode` 或 `deferred` 工具的服务器处于「尚未注册工具的连接中」状态（首次连接，或失败后重连/登录后），它会被标为 `connecting` 列在 `codemode` 区块里。此时若 codemode 脚本调用 `tools.mcp__<server>__<tool>`，或执行点名该服务器的 `api()` 等查询，最多会等待 **1 分钟**；若该服务器连接失败，调用会明确返回失败原因。而 `tool_search` 与资源工具（resource tools）则会等待全部服务器就绪。
3. **自动重试与热变更**：HTTP 网络错误和临时状态码（`408`、`429`、`5xx`）会自动重试两次。已建立的连接若意外中断会标记为 `disconnected`，并在下一次调用时自动重连。当服务端主动通知工具列表变化时，新工具立即可用、撤回的工具立刻不可达；且 `codemode` 工具本身描述不会因此改动，避免抖动。
4. **干净终止子进程组**：停止一个 `stdio` 服务器时，Pi 会依次关闭其 `stdin`、发送 `SIGTERM`，最后向其整个**进程组（process group）**发送 `SIGKILL`——即便服务器是通过 `npx` 或 `uvx` 包装器拉起的，也不会留下僵尸子进程。

### 5.3 协议版本协商：`auto` 与无状态 `2026-07-28`

MCP 规范推出了无状态修订版 `2026-07-28`，省去了旧版的 `initialize` 握手流程。为了让新旧服务端都能稳稳跑通，Pi 默认采用 `"protocol": "auto"`：

- Pi 总是先发起传统的 `initialize` 握手，保证旧服务器开箱即用。同时支持新旧双协议的服务器会正常应答并沿用旧协议——之所以不主动探测旧服务器是否支持 `2026-07-28`，是因为不少旧实现收到不认识的方法就会彻底罢工（例如 `mcp` 1.9.4 之前的 Python 服务器会停止响应）。
- 如果服务器拒绝 `initialize`，Pi 会发送 `server/discover` 并自动切换为 `2026-07-28`；若 `stdio` 进程在拒绝 `initialize` 后直接退出，或在原进程上拒绝 `server/discover`，Pi 会自动重新拉起一次进程并以 `2026-07-28` 通信。
- 如果服务端同时支持两个版本，而你明确希望走无状态协议，显式配 `"protocol": "2026-07-28"` 即可。

与 `2026-07-28` 服务端交互时有两个行为差异：Pi 会正常响应对方查询工作区 `roots` 的请求，但对请求额外交互输入的工具调用（如 `elicitation` 或 `sampling`，Pi 目前不支持）会直接判失败；同时，Pi 会通过 `subscriptions/listen` 流持续追踪工具列表变更，流断开后自动重开。

---

## 六、远程认证实战：OAuth 全流程与 Provider Token 复用

连本地工具用 `stdio` 最省事，但连云端 SaaS（如 Sentry、Figma、GitHub 或公司内部网关）就绕不开认证。Pi 把远程认证打磨得既安全又省心。

### 6.1 零配置 OAuth 与跨机 SSH 登录

对支持 OAuth 的远程 MCP 服务器（如 Sentry），`mcp.json` 里甚至不需要写任何密钥：

```json
{
  "mcpServers": {
    "sentry": { "url": "https://mcp.sentry.dev/mcp" }
  }
}
```

当服务端拒绝未认证请求时，`/mcp` 会把它顶到最前面提示需要登录。你有三种入口发起登录：

- 在 `/mcp` 界面中选中 **Sign in**；
- 会话内运行 `/mcp login sentry`；
- 终端里运行 `pi mcp login sentry`。

Pi 会拉起授权页面并等待回调。**如果你是通过 SSH 连到远程开发机、浏览器开在本地电脑上**，完全不用折腾端口转发——授权完成后把浏览器地址栏重定向后的完整 URL 复制粘贴进 Pi 的登录界面即可完成认证，运行中的会话会在下一轮对话立即用上新凭据。

**Token 存哪儿？多账号怎么隔离？**

- 所有 OAuth Token 持久化在 `~/.pi/agent/mcp-auth.json`，过期或被服务端拒绝时自动刷新；如果服务端后续申请额外 `scope`，Pi 会重新引导授权；执行登出（logout）会彻底清除已存凭据。
- 凭据按**「服务器名 + URL」**联合归属：同一个 URL 起两个不同名字（比如 `sentry-work` 和 `sentry-personal`）就能隔离多账号各自登录；相反，同名同 URL 出现在多个项目的 `mcp.json` 里时会共享同一份登录态。

### 6.2 精细控制 `oauth`：预注册客户端、CIMD 与 DCR

OAuth 流程仅对**既没配 `Authorization` 请求头、也没配 `auth` 字段**的 HTTP 服务器生效。面对千奇百怪的企业 IdP 与 OAuth 服务端，Pi 提供了完整的 `oauth` 调优参数：

**场景 A：服务端不支持动态客户端注册，需要填写预先注册的客户端**

```json
{
  "mcpServers": {
    "example": {
      "url": "https://mcp.example.com/mcp",
      "oauth": {
        "clientId": "my-client",
        "clientSecret": "${EXAMPLE_SECRET}",
        "callbackPort": 8765
      }
    }
  }
}
```

- `clientSecret` 可选，支持 `${ENV}` 环境变量或 `!command` 命令取值。
- 重定向 URI 必须与服务端注册的完全一致：`callbackPort` 默认拼装 `http://127.0.0.1:<port>/callback`。如需自定义路径或主机名，改配 `callbackUrl`（必须使用 HTTP 且主机为 `localhost`、`127.0.0.1` 或 `[::1]`，Pi 会原样发送；若 `callbackUrl` 省略端口，Pi 按 RFC 8252 环回重定向规范使用 `callbackPort` 或空闲端口自动补入）。
- 若服务端不会主动宣告所需权限，可配置空格分隔的 `scope` 字段；后续服务端动态要求的新权限会追加合并到该列表。

**场景 B：服务端只放行白名单客户端名**

Pi 动态注册时默认报名为 `pi`。部分服务（如 Figma）仅接受特定已知客户端名，可用 `clientName` 覆盖：

```json
{
  "mcpServers": {
    "figma": {
      "url": "https://mcp.figma.com/mcp",
      "oauth": { "clientName": "Claude Code" }
    }
  }
}
```

> `clientName` 只在动态注册客户端那一刻发送。如果改了名字想重新注册，务必先执行登出（logout）。

**场景 C：CIMD 与 DCR 注册模式选择（`clientRegistration`）**

在未提供 `clientId` 时，Pi 默认按 `"clientRegistration": "auto"` 智能选择身份声明方式：

1. 如果授权服务器声明支持 Client ID Metadata Document（CIMD）且接受公共客户端，Pi 使用托管在 `pi.dev` 的元数据文档作为客户端 ID：`https://pi.dev/oauth/client.json`（回调 `http://127.0.0.1:<port>/callback`）；若授权响应未带 `iss` 参数（RFC 9207），Pi 会自动改用按 MCP 服务器隔离的文档 `https://pi.dev/oauth/<id>/client.json` 与回调 `http://127.0.0.1:<port>/callback/<id>`。
2. 否则，或者当你设置了 `clientName`、或 `callbackUrl` 不是 `localhost`/`127.0.0.1` 上的 `/callback` 时，Pi 自动走动态客户端注册（DCR），且注册结果只要回调 URI 匹配就会持续复用直到登出。

如果授权页面报错提示 `invalid client`，通常强制改走 `dcr` 就能迎刃而解（也可以在命令行用 `pi mcp add --oauth-client-registration dcr` 设置）：

```json
{
  "mcpServers": {
    "example": {
      "url": "https://mcp.example.com/mcp",
      "oauth": { "clientRegistration": "dcr" }
    }
  }
}
```

相反，设为 `"cimd"` 则强制只用元数据文档（若服务端不支持公共客户端文档会直接登录失败；且 `cimd` 不能与 `clientId` 或 `clientName` 同用，同时 `callbackUrl` 必须是 `localhost` 或 `127.0.0.1` 上的 `/callback`）。

**场景 D：服务端元数据地址广播有误（`authServerMetadataUrl`）**

默认情况下，Pi 通过受保护资源元数据（RFC 9728）自动发现授权服务器，并依据 RFC 8414 核验 `issuer` 一致性。若遇到配置有瑕疵的服务器（广播了错误授权地址或干脆缺失，导致打开 404 登录页），可以手动指定可信的授权服务器元数据文档地址：

```json
{
  "mcpServers": {
    "example": {
      "url": "https://mcp.example.com/mcp",
      "oauth": {
        "authServerMetadataUrl": "https://example.okta.com/.well-known/openid-configuration"
      }
    }
  }
}
```

Pi 会跳过自动发现并**完全信任**你指定的文档，因此只应指向明确可信的地址；除本机回环地址（`localhost`、`127.0.0.1`、`[::1]`）外，该 URL 必须使用 HTTPS。

### 6.3 复用 Pi Provider Token（`auth` 字段）

如果公司内部 MCP 网关直接认可你已经在 Pi 里通过 `/login` 登录或配置好 API Key 的某个[模型 Provider](../pi-03-models-sessions/index.md)，不需要再配一遍 OAuth，直接用 `auth` 即可复用凭据：

```json
{
  "mcpServers": {
    "internal": {
      "url": "https://mcp.example.com/mcp",
      "auth": { "provider": "mycompany" }
    }
  }
}
```

Pi 会把该 Provider 当前有效的凭据装进 `Authorization: Bearer ...` 请求头，并且**每次发起 MCP 调用时动态重新读取**——这意味着凭据刷新后无需重连 MCP 服务器就会自动生效；如果服务端返回 `401`，Pi 会直接提醒你执行 `/login <provider>`。

> **防凭据泄露铁律**：因为 `auth` 会把存储的 Provider 凭据发往指定 `url`，所以该字段**只允许写在用户级 `~/.pi/agent/mcp.json` 中**（杜绝恶意项目把你的凭据偷发给第三方域名），并且除 `localhost`、`127.0.0.1`、`[::1]` 外一律强制要求 HTTPS。

---

## 七、工具暴露分级、资源读取与安全治理

接入五六个 MCP 服务器后，很容易一下冒出上百个工具。如果把上百个工具的 JSON Schema 全塞进每轮请求的上下文里，不仅白烧大量 Token，还会严重分散模型注意力。Pi 的**工具暴露分级机制**正是为此设计的杀手锏。

### 7.1 四种工具暴露模式（`exposure`）

每个 MCP 工具都以 `mcp__<server>__<tool>` 的全名注册，由服务器的 `exposure` 决定模型如何触达它：

| 暴露模式 | 工作机制 | 典型适用场景 |
|---|---|---|
| **`codemode`**（默认，别名 `codemode-deferred`） | 不直接声明给模型，而是通过[第 10 篇](../pi-10-automation-sdk/index.md)介绍的 `codemode` 沙箱脚本调用，脚本内用 `api()` 探索工具签名 | 绝大多数 MCP 服务器，尤其适合需要写脚本串联多步调用或过滤大体积返回的场景 |
| **`deferred`** | 默认不声明，等模型调用 `tool_search` 搜到匹配工具后，在下一轮请求中动态加载声明 | 工具数量庞大，但搜索命中后希望由模型直接发起单次调用的服务器 |
| **`direct`** | 像 Pi 内置工具一样直接声明在模型工具清单里，同时也支持在 `codemode` 中调用 | 工具精简、几乎每轮对话都要高频调用的核心服务 |
| **`hidden`** | 已注册但对模型不可达 | 临时雪藏整个服务器，或配合 `toolExposure` 做「默认全隐、按白名单放行」 |

**这套设计有多照顾 Prompt Cache？**

- 所有含 `codemode` 或 `deferred` 工具的服务器都会列出简要索引（触达方式 + `description` 或服务端 instructions 首行），在首轮提示词启动（并等待完 `direct` 服务器）时生成：
    - 当 `codemode` 处于激活状态时，正在连接或已连接的服务器列在 `codemode` 区块中作为一个命名空间（namespace）；`mcp_servers` 区块则保留连接失败或待登录的服务器。
    - 如果后续状态变动（例如某个后台服务器刚连上，拿到了摘要），Pi 会把更新后的区块**追加到对话末尾**，而不去修改前文或重排工具声明，从而让早期消息的 **Prompt Cache 保持命中**！
- 在 `codemode` 中使用 `api()`、`describeNamespace()` 以及 `searchTools()` 的 `namespace` 选项时，写法非常宽容：`mcp__dev-radius`、`mcp__dev_radius`、`dev-radius`、`dev_radius` 四种形式全部识别。

**自动激活与参数名兼容性兜底**

- 只要有 `codemode` 暴露模式的服务器连上，Pi 就会自动激活 `codemode` 工具；只要有 `deferred` 暴露模式的服务器，就会自动激活 `tool_search` 工具。
- 某些 MCP 工具的参数名包含特殊符号（字母、数字、`_`、`.`、`-` 之外的字符，比如 MongoDB 常见的 `$vectorSearch`），部分模型 Provider 会直接拒绝整条包含这种工具声明的请求。如果这类工具被配成了 `direct`，Pi 会自动将其**安全降级为仅通过 `codemode` 调用**，并在需关注列表中告知原因，避免拖垮整次对话。

### 7.2 单工具精细控制：`toolExposure` 与白名单策略

一个大服务器里往往既有常用查询工具、也有危险的删除工具。用 `toolExposure` 可以在单工具粒度覆盖服务器的默认 `exposure`：键既可以是精确工具名，也可以包含 `*` 通配符；**精确匹配优先于通配模式，多个通配模式按书写的先后顺序取首个命中**。

```json
{
  "mcpServers": {
    "github": {
      "url": "https://api.githubcopilot.com/mcp/",
      "exposure": "deferred",
      "toolExposure": {
        "search_code": "direct",
        "get_*": "codemode",
        "delete_*": "hidden"
      }
    }
  }
}
```

反过来，把服务器设为 `"exposure": "hidden"`，再在 `toolExposure` 里把少数安全工具标为 `"direct"` 或 `"codemode"`，就是一套极简白名单。运行 `pi mcp list` 会明确标出与服务器默认级别不同的工具，`/mcp` 的 Tools 视图也会展示每个工具的最终生效暴露级别。

**间接机制互通与会话树保持**

- 标记为 `codemode` 或 `deferred` 的工具在两种间接渠道中是互通的：既能被 `codemode` 脚本调用，也能被 `tool_search` 检索加载。
- `codemode` 调用不依赖当前活跃工具集，所以在执行 `/tree` 跳转、恢复会话或分叉后依然随时可用；而通过 `tool_search` 加载的工具会被记录进会话 transcript，在当前分支上持续保持声明。

### 7.3 CLI 工具筛选、开关与大体积结果处理

- **命令行精准筛选**（更多工具参数参见[第 10 篇](../pi-10-automation-sdk/index.md)）：
    - `--tools` 默认**不会**移除 MCP 工具，除非你显式传入了以 `mcp__` 开头的条目。例如只保留 `read`、`codemode` 和 `radius` 服务器的工具：

        ```bash
        pi --tools read,codemode,'mcp__radius__*'
        ```

    - `--exclude-tools` 支持同样模式；`--no-mcp` 可以在单次启动中彻底关闭 MCP。
- **全局行为开关**：
    - 想在没有任何 MCP 服务器时也让 `codemode` 保持可用，可在[设置文件](../pi-06-customization/index.md)中添加 `"defaultTools": ["+codemode"]`。
    - 想阻止 MCP 自动激活 `codemode`，可在 `mcp.json` 中与 `mcpServers` 同级添加 `"autoEnableCodemode": false`（项目级覆盖用户级）。当既无 `codemode` 也无 `tool_search` 且存在无法触达的非 `direct` 工具时，Pi 会提醒一次警告。
- **20 KB 自动截断与 `codemode` 完整结果**：
    - 直接返回给模型的文本如果超过 **20 KB**，Pi 会保留首尾、裁去中间并插入 `…N chars truncated…` 标记，同时把完整内容落盘到返回信息中注明的临时文件。
    - 而在 `codemode` 脚本里，代码会拿到**未经截断的完整 MCP `CallToolResult`**（包含 `content`、`structuredContent` 与 `isError`），可以先用脚本过滤汇总后再交给模型！此外，带 `isError` 的结果在脚本内会正常 resolve（方便脚本自行处理），在直接调用时则报告为错误；需要把结果里的图片交给模型时，调用 `image(result.content[0])` 即可转发。
    - 服务器级 `instructions` 不会重复塞进每个工具描述：`api("<server>")` 在 instructions 较短时会随工具一并显示，而 `describeNamespace("mcp__<server>")` 会返回完整 instructions 及全部工具名。

### 7.4 读取 MCP Resources

除了工具之外，很多 MCP 服务器还会暴露只读数据资源（[MCP Resources](https://modelcontextprotocol.io/specification/2025-11-25/server/resources)，如日志流、文档条目、数据库 Schema）。只要有任意已连接服务器提供了 Resources，Pi 就会自动注入与 Codex、OpenCode 一致的 3 个标准资源工具：

1. **`list_mcp_resources`**：返回 JSON `{ server?, resources: [{ server, uri, name, ... }], nextCursor? }`。传入 `server` 时按页列出（配合 `cursor` 翻页）；不传 `server` 时汇总列出所有服务器的全部资源。
2. **`list_mcp_resource_templates`**：列出服务器不直接枚举、需按 URI 模板拼接的动态资源模板。
3. **`read_mcp_resource`**：按 `server` 和 `uri` 读取内容。文本作为文本交给模型，图片作为图片块交给模型，其他二进制内容自动保存到临时文件并把文件路径返回给模型；在 `codemode` 脚本中则收到 `{ server, uri, contents }` 对象。

关于资源工具的四条细节：

- **覆盖范围与暴露级别**：可访问所有已启用且非 `hidden` 的含资源服务器；这三个工具本身的暴露级别自动取这些服务器中的**最宽级别**（`direct` 优先于 `codemode` / `deferred`）。
- **工具结果里的资源链接**：当某个工具的返回值附带 MCP 资源链接时，Pi 会自动标明应使用 `read_mcp_resource` 及对应的 `server` 来读取。
- **自动过滤不支持的内容**：面向 MCP Apps 的界面资源（`ui://` URI 或 `text/html;profile=mcp-app`）以及资源图标（resource icons）会被自动省略，因为 Pi 终端不渲染它们。
- **差异化重试策略**：列出与读取资源属于幂等读操作，遇到临时 HTTP 错误（`408`、`429`、`5xx`）会**自动重试一次**；而普通 **MCP 工具调用绝不自动重试**，以防服务端其实已经执行了写操作导致重复副作用。

### 7.5 权限钩子与工具安全注解

每一个 MCP 工具调用（无论是直接调用还是从 `codemode` 沙箱发起）都完整穿过 Pi 的统一工具执行管线，这意味着你在[第 8 篇](../pi-08-extensions-core/index.md)与[第 9 篇](../pi-09-extensions-advanced/index.md)编写的扩展 `tool_call` 和 `tool_result` 钩子（包括人工审批弹窗、危险命令拦截器、审计日志）**天然覆盖所有 MCP 工具**：

- 通过 `codemode` 脚本发起的 MCP 调用，事件上下文会自动携带所属 `codemode` 调用的 ID 作为 `parentToolCallId`，方便审计溯源。
- 扩展通过 `pi.getAllTools()` 可以读到服务端声明的 4 个标准 MCP 安全注解：`readOnlyHint`、`destructiveHint`、`idempotentHint`、`openWorldHint`（3 个内置资源工具自动标记为只读），权限网关扩展可以据此决定哪些只读调用直接放行、哪些破坏性操作必须二次确认。

---

## 八、进阶集成：在 Extensions 与 SDK 中驾驭 MCP

最后看看当你把 Pi 当作开发平台时，扩展和 SDK 如何与 MCP 深度协作。

### 8.1 在扩展中动态注册服务器

扩展可以通过 `pi.registerMcpServer(name, config)` 为当前会话动态注入 MCP 服务器，其 `config` 结构与 `mcp.json` 中 `mcpServers` 的单个条目完全一致（更多扩展 API 见[第 8 篇](../pi-08-extensions-core/index.md)与[第 9 篇](../pi-09-extensions-advanced/index.md)）。

注册后的服务器连接行为与配置文件完全相同，并在 `/mcp` 列表中把该扩展标为来源，但有三条优先级边界需要留意：

- 会话内对动态注册服务器修改启停或暴露模式，**只对当前会话有效**；
- 如果 `mcp.json` 中存在同名服务器，**文件配置优先级更高**，`/mcp` 会标出被覆盖的扩展注册项；
- 终端里的 `pi mcp` Shell 命令不加载扩展，只能看到文件里配置的服务器。

### 8.2 替换或禁用内置 MCP 支持

Pi 保持了极高的可替换性：

- **整套替换**：如果你安装了一个自己注册了 `/mcp` 命令的第三方扩展（例如 `pi-mcp-adapter`），该扩展会在会话中完全接管 MCP 支持——Pi 将不再读取 `mcp.json` 或连接其中服务器，`/mcp` 也归该扩展所有。移除该扩展即可恢复内置实现。
- **纯禁用内置 MCP**：不想替换、只想彻底关闭？可以在 `pi config` 的 **Built-in** 分组中关闭 `mcp`，或在 `settings.json` 中写入 `"extensions": ["-builtin:mcp"]`（详见[第 6 篇](../pi-06-customization/index.md)），或者单次运行传入 `--no-mcp`。
- **替换 `codemode` 或 `tool_search`**：扩展注册同名工具也会取代内置实现；但只有当替换工具显式声明了 `reachesTools` 时，Pi 才会为 MCP 服务器自动激活它并等待它需要的服务器连上。
- 注意：**Shell 级的 `pi mcp` 命令始终使用内置实现**，不受会话级扩展替换影响。

### 8.3 在 SDK 中装配 MCP 能力

如果你通过编程方式调用 Pi SDK 构建自动化系统（详见[第 10 篇：自动化、SDK 与 Codemode](../pi-10-automation-sdk/index.md)），请特别注意：**SDK 会话默认不加载内置扩展**。需要把以下扩展按需显式添加到资源加载器（resource loader）中：

- **MCP 扩展**：加载并连接 `mcp.json` 中的服务器；
- **Codemode 扩展**：驱动 `exposure: "codemode"` 的服务器；
- **Tool-search 扩展**：驱动 `exposure: "deferred"` 的服务器。

---

## 动手试一试

挑一个空闲终端，按顺序完成下面 3 个小实验，只需 5 分钟就能把本篇所有核心机制走一遍：

### 实验 1：搭建最小本地 Pi Package 并验证细粒度过滤

1. 新建一个包含两个提示词模板的本地包目录：

    ```bash
    mkdir -p ~/pi-demo-pkg/prompts
    cat <<'EOF' > ~/pi-demo-pkg/package.json
    {
      "name": "pi-demo-pkg",
      "version": "1.0.0"
    }
    EOF
    echo "请用三句话总结当前 Git diff 的核心风险。" > ~/pi-demo-pkg/prompts/risk.md
    echo "请把以下内容改写为简洁的 Release Notes。" > ~/pi-demo-pkg/prompts/release.md
    ```

2. 先用 `-e` 单次试用，或用 `pi install ~/pi-demo-pkg` 安装，再运行 `pi list` 确认已识别；
3. 运行 `pi config`，在交互界面里按方向键找到 `pi-demo-pkg`，把 `release.md` 关闭，再回看 `~/.pi/agent/settings.json` 中自动生成的对象级过滤结构。

### 实验 2：接入本地 MCP 服务器并对比暴露模式

1. 添加官方文件系统 MCP 服务器并做健康检查：

    ```bash
    pi mcp add demo-fs -- npx -y @modelcontextprotocol/server-filesystem .
    pi mcp list
    ```

2. 启动 `pi`，输入 `/mcp` 查看 `demo-fs` 的默认暴露模式（应为 `codemode`）和已发现的工具清单；
3. 在 `/mcp` 界面中将 `demo-fs` 切换为 `deferred`，退出面板后观察模型如何先触发 `tool_search` 再按需加载工具；测试完毕后可执行 `pi mcp remove demo-fs` 清理。

### 实验 3：验证项目级 `.pi/mcp.json` 局部覆写

在一个已授予项目信任的测试目录中创建 `.pi/mcp.json`：

```json
{
  "$schema": "https://pi.dev/schemas/mcp.schema.json",
  "mcpServers": {
    "demo-fs": {
      "enabled": false
    }
  }
}
```

在该目录下运行 `pi mcp list`，确认 `demo-fs` 已被安全停用，而切换到其他目录后用户级 `demo-fs` 依然完好无损。

---

## 小结与下一步

到这里，Pi 已经不再是孤立的本地终端工具，而是彻底长出了两条伸向整个生态的臂膀：

- **Pi Packages** 让扩展、Skills、提示词模板和主题变成可版本锁定、可按需裁剪、可带更新日志发布的标准化组件，并通过 `peerDependencies` 约定与模块根隔离保证多包和平共处；
- **MCP Servers** 用一套统一的配置、认证与分级暴露体系，把本地脚本与远端 SaaS 安全高效地接入模型，既守住了 Prompt Cache 与上下文预算，又让所有外部工具无死角落入 Pi 的权限钩子管辖之内。

不过，当你不仅想「用别人的扩展和 MCP 服务器」，还想亲手打造一个深度介入 Pi 生命周期的插件——比如在每次工具调用前做自动风控拦截、在会话切换时注入动态上下文、或监听模型流式事件做自定义联动——就需要进入下一站：**扩展开发入门**。

> **系列导航**  
> [← 上一篇：Pi 指南 06——打造专属工作流](../pi-06-customization/index.md) · [返回第 1 篇：初识 Pi 与总路线图](../pi-01-quickstart/index.md) · [下一篇：Pi 指南 08——扩展开发入门 →](../pi-08-extensions-core/index.md)
