---
title: Pi 指南 04：安全防线与容器隔离——放心把代码库交给 AI
description: 摸清 Pi 无审批边界与 Project Trust 真相，按场景落地 Plain Docker、Docker Sandboxes、OpenShell 与 Gondolin 隔离方案。
section: 博客
cover: covers/pi-04-security-isolation.webp
order: 4
updated: "2026-12-20"
in_collection: pi-guide
stage: 安全隔离
---

# Pi 指南 04：安全防线与容器隔离——放心把代码库交给 AI

2026 年 12 月 20 日 · Rraion · 《Pi 终端 AI 智能体完全指南》第 4 / 12 篇

> **本篇定位**：系统建立 Pi 的安全心智模型，彻底厘清项目信任（Project Trust）与真实隔离边界的区别，并手把手落地四套从轻量到策略级的环境隔离方案。  
> **对应官方文档**：[Run Pi safely](https://docs.pi.dev/latest/security) · [Run Pi in an isolated environment](https://docs.pi.dev/latest/containerization)  
> **系列导航**：上一篇 [第 3 篇：模型、Provider 认证与树状会话管理](../pi-03-models-sessions/index.md) · [返回第 1 篇总路线图](../pi-01-quickstart/index.md) · 下一篇 [第 5 篇：本地大模型与全平台运行](../pi-05-local-platforms/index.md)

---

## 本篇导读

想象你请了一位手脚麻利、干活不废话的实习工程师来帮你的项目写代码、跑测试、改配置。你把自己的电脑屏幕推到他面前，账号已经登录好，终端已经打开，而且他**每次敲命令前都不会停下来问你“这行命令我能不能回车”**。

如果今天改的是你自己从零写的小工具，旁边还建好了 Git 分支，这样干活固然爽快。可要是你刚从网上 `git clone` 了一个陌生的开源仓库，让他在里面“帮我跑一下构建、顺便看看报错原因”——仓库里某份 README、某条代码注释，甚至某段构建日志里藏了一句恶意指令，这位实习生一旦轻信并顺手执行，你电脑里的 `~/.ssh` 私钥、云厂商凭证、隔壁项目的源码，都会瞬间暴露在他的指尖之下。

这正是使用终端 AI 智能体最容易被忽视、却也最关键的一课。Pi 从设计之初就选择了**透明、直白、不制造虚假安全感**的哲学：它没有试图靠弹窗轰炸把你累到麻木地一路点“允许”，而是把话摊在明面上——**真正的安全边界必须交给操作系统、容器或虚拟化层来守卫。**

学完本篇，你将彻底掌握：

1. **安全心智模型**：为什么 Pi 默认不弹工具审批框、哪些行为根本算不上“安全边界”。
2. **项目信任（Project Trust）真相**：用一个清晰的比喻彻底分清“门禁安检”与“防爆实验间”，掌握受保护资源清单、优先级裁决链路与非交互模式下的行为。
3. **四层环境隔离实战**：按需选型并落地 **Plain Docker**、**Docker Sandboxes**、**NVIDIA OpenShell** 与 **Gondolin 微虚拟机**，同时避开挂载目录与环境变量泄露的常见深坑。
4. **纵深防御与漏洞报告规范**：学会把暴露面压到最小、出事后能一键恢复，并了解官方安全策略边界。

---

## 第一部分：先建立正确的安全心智模型

### 1.1 一条铁律：把模型生成的一切都当作不可信输入

使用 Pi 时，最核心的前提只有一句话：**始终把模型生成的命令与代码视作不可信（untrusted）内容。**

具体到运行机制，你需要清楚以下四个事实：

- **权限与你本人完全等价**：Pi 会以**启动它的操作系统用户账号权限**来读取、修改和执行文件。你的账号能删哪些文件、能读哪份密钥、能连哪个内网服务，Pi 就能做到一模一样的事。
- **默认没有逐条审批弹窗**：Pi **不会**在每一次工具调用前暂停下来请求你批准。一旦模型决定调用 `bash`、`write` 或 `edit`，命令就会直接落地执行。
- **所有衍生进程继承同等权限**：不只是 Pi 自身，包括已加载的扩展（Extensions）、包安装器（package installers）、语言服务器（language servers）以及任意子进程，只要没有受到操作系统或虚拟化边界的约束，全都享有与 Pi 主进程完全相同的系统权限。
- **提示词注入（Prompt Injection）无处不在**：恶意诱导不必来自你亲手敲下的提示词。仓库里的普通文件、源码注释、说明文档、工具执行返回的终端输出，甚至模型回复本身，都可能包含精心构造的提示词注入，把模型“带偏”去执行非预期的操作。

> **认清“虚假安全感”**：盯着终端里的对话记录（transcript）、启用项目信任（Project Trust）、或者事后再去人工 review 代码改动——这些习惯都有助于提早发现问题，但它们**都不是安全边界**。模型一条带外传输的命令往往在几十毫秒内就已经执行完毕，等你肉眼看到屏幕上的输出时，木已成舟。

真正的安全，只来源于**提前限制如果某次生成操作出错或带有恶意，Pi 最多能触及和影响哪些文件、凭证、进程与网络服务**。

### 1.2 三种运行形态：宿主机直跑、整进程隔离与工具层隔离

把 Pi 放在不同位置运行，能守住的底线截然不同：

| 运行方式 | 仍处于保护之下的资产 | 适用权衡与局限 |
|---|---|---|
| **直接运行在宿主机**（以当前 OS 用户权限运行） | 仅限该操作系统用户本身无权访问的内容 | 上手零成本。切换到一个权限收窄的**专用低权限系统账号**可以缩小文件访问面，但 Pi 仍然与其他用户共享操作系统内核与网络环境。 |
| **整个 Pi 进程放进容器、虚拟机或沙箱** | 凡是你未主动暴露给隔离环境的宿主机文件与进程 | **通常是实用性与安全性兼顾的最佳选择。** 需注意：如果你主动把凭证或网络服务透传进环境，它们依然可被访问。 |
| **Pi 本体留在宿主机，仅把内置工具路由进隔离环境** | 宿主机资源免受通过这些内置工具发起的操作影响 | 属于**较窄形态的隔离**。Pi 主进程与其他未适配的扩展依然运行在宿主机边界之外，适合追求宿主机交互体验但想兜底工具执行的场景。 |

这里还有一个新手极易踩中的误区：

> **工作目录不是牢笼！**  
> 在某个项目文件夹里启动 Pi，该工作目录（working folder）只负责决定资源自动发现的范围，以及工具的默认相对路径。它**绝对不会**阻止一条 `bash` 命令去读取 `/etc/passwd`、`~/.ssh`、`~/.aws` 或你磁盘上其他任何当前用户有权限访问的路径。

无论最终选用哪种运行方式，都应恪守三条通用原则：

1. **按需给文件**：只把本次任务真正需要的文件与服务放进 Pi 的可见范围。
2. **隔离或降级凭证**：尽量将真实凭证留在隔离环境之外；必须提供时，优先使用**窄作用域、短生命周期**（narrowly scoped, short-lived）的凭证。
3. **非必要不联网**：当任务中的命令不需要访问公网或内网服务时，果断收紧或切断网络访问。

---

## 第二部分：深入理解项目信任（Project Trust）

很多人在刚接触 Pi 时会疑惑：“既然打开陌生目录时 Pi 会弹一个项目信任确认，我点‘不信任’是不是就安全了？”

答案是**否定**的。为了彻底记住这一点，我们先看一个直观的类比。

### 2.1 为什么“项目信任”绝不等于“工具沙箱”？

把你的电脑想象成一座存放着各种私人物品与机密文件的**自家别墅**：

- **项目信任（Project Trust）是门口的“开机自启安检门”**：当你带进一个来历不明的快递箱（一个陌生 Git 仓库）并打算在客厅拆开时，安检门会先拦住你：“注意！这个箱子里藏了自动运行的插件和配置文件，你要不要一拆箱就给它们通电运行？”如果你选择**拒绝**，箱子里暗藏的自动脚本不会在你启动 Pi 的瞬间静默执行。
- **工具沙箱（Tool Sandbox / 容器隔离）才是带防爆墙的“独立实验间”**：即便你在门口关掉了箱子的自动运行开关，只要你还是把 AI 留在自家客厅里（宿主机直跑），你顺手让 AI 念一下箱子里的说明书（比如 `README.md` 或 `AGENTS.md`），说明书里藏着一句提示词注入——AI 手里依然握着你本人的全屋钥匙，照样能用内置工具翻遍别墅里的书房和保险柜。

一句话总结：**项目信任管的是“启动那一刻要不要自动加载项目自带的扩展和配置”，而不是“启动之后工具能把手伸多远”。** 哪怕你授予了信任，文件夹里的内容也不会因此自动变安全；哪怕你拒绝了信任，已启用的内置工具依旧拥有 Pi 进程的完整操作系统权限。

![Pi 项目信任边界与宿主机进程权限模型](fig-trust-boundary.svg)

*点击图片可放大查看细节*

### 2.2 Project Trust 保护什么、不保护什么？

理解清楚它的精确边界，才能用对而不误用。

#### 一、哪些资源会触发 Project Trust？

只有当 Pi 在当前工作目录中发现以下**任一受保护资源**时，才会要求进行项目信任裁决：

- `.pi/settings.json`（项目级配置）
- `.pi/mcp.json`（项目级 MCP 服务器配置）
- `.pi/extensions`、`.pi/skills`、`.pi/prompts` 或 `.pi/themes`
- `.pi/SYSTEM.md` 或 `.pi/APPEND_SYSTEM.md`
- 当前目录或任意祖先（ancestor）目录中的项目级 `.agents/skills`

> **注意**：一个空荡荡的、光秃秃的 `.pi` 目录（bare `.pi` directory）**不会**触发项目信任确认。

#### 二、授予信任 vs 拒绝信任的区别

- **授予信任（Approve）** 后，Pi 会放行加载：
    - 项目级设置（`.pi/settings.json`）
    - `.pi/mcp.json` 中的项目级 MCP 服务器
    - `.pi` 下的扩展（extensions）、技能（skills）、提示词模板（prompt templates）、主题（themes）以及系统提示词文件
    - 项目设置里声明但本机尚未安装的缺失包（missing packages）
    - 项目本地扩展（project-local extensions）以及项目包附带的扩展（project-package extensions）
- **拒绝信任（Decline）** 后，Pi 会跳过以上所有受保护资源。

#### 三、两个容易被忽略的“边界缝隙”

官方文档特别提醒了两条 Project Trust **管不到**的地方，务必记牢：

1. **它不是彻底的启动期隔离（`sessionDir` 先于信任检查读取）**：Pi 在选择或创建会话时，会**先读取项目配置中的 `sessionDir` 设置**，然后才解析项目信任。即使你随后拒绝信任，也只能阻止加载其余项目设置与受保护资源，**无法撤回**这次最初的会话目录查找。
2. **上下文指令文件默认无视项目信任直接加载**：诸如 `AGENTS.override.md`、`AGENTS.md` 和 `CLAUDE.md` 这类上下文文件，**无论你是否授予项目信任都会照常加载**（除非你主动关闭上下文加载）。因此，哪怕你已经点过“拒绝信任”，也必须始终将工作目录中的一切说明文字视作潜在不可信输入。

### 2.3 Pi 如何做出信任决策？（完整优先级链路）

当工作目录存在受保护资源时，Pi 严格按以下 **4 级优先级** 决定是否放行：

1. **命令行一次性覆盖（最高优先级）**：启动时传入 `--approve`（简写 `-a`）直接为本次进程授权；传入 `--no-approve`（简写 `-na`）直接忽略本次进程中所有受信任门控的项目资源。
2. **扩展钩子裁决（`project_trust` 事件）**：若无命令行覆盖，用户级扩展（user-level）与通过命令行加载的扩展（command-line extensions）可以监听 `project_trust` 事件。**第一个**明确返回“允许”或“拒绝”的扩展即掌握最终裁决权（事件详情将在 [第 8 篇：扩展开发入门](../pi-08-extensions-core/index.md) 深入展开）。
3. **本地已保存的历史决策**：若没有任何扩展拍板，Pi 会在已保存的记录中查找**当前目录或其任意父目录**的信任决策，按**路径最接近（closest decision）**的那一条生效。
4. **全局默认策略（`defaultProjectTrust`）**：若依然没有命中，则回退到全局 agent 配置（`~/.pi/agent/settings.json`）中的 `defaultProjectTrust` 设置，默认值为 `"ask"`（可选值包括 `"ask"`、`"always"`、`"never"`）。

所有持久化保存的决策均使用**规范化目录路径（canonical directory paths）**，记录在以下文件中：

```text
~/.pi/agent/trust.json
```

在交互式终端会话中，你可以随时输入 `/trust` 命令来保存当前目录的信任决策，供未来的 Pi 进程直接复用。

### 2.4 非交互模式下的 Project Trust 行为

在 Print（`-p`）、JSON 和 RPC 等非交互模式下（详见 [第 10 篇：自动化、SDK 与 Codemode](../pi-10-automation-sdk/index.md) 与 [第 12 篇：协议参考手册](../pi-12-protocols-rpc/index.md)），终端无法弹出内置的信任确认框。此时若既无命令行覆盖、无扩展裁决、也无已保存的历史记录，Pi 会按如下安全规则自动处理：

| `defaultProjectTrust` 配置值 | 非交互模式下的实际行为 |
|---|---|
| `"always"` | 加载受保护的项目资源 |
| `"ask"` 或 `"never"` | **跳过**所有受保护的项目资源（避免卡住，也避免静默执行） |

当 CI 流水线或定时脚本需要明确的一次性决策时，请在命令中显式带上 `--approve` 或 `--no-approve`，不要依赖隐式全局状态。

---

## 第三部分：四层环境隔离方案全景选型

理解了宿主机直跑的边界之后，当你需要处理陌生代码库、运行高风险自动化任务，或者希望彻底隔离密钥与文件系统时，就应该把 Pi 放进隔离环境里。

Pi 官方支持两大思路、四种成熟落地方案：

- **整进程隔离**：把 Pi 本体、内置工具、`!` 快捷命令和所有扩展统统放进隔离边界——对应 **Plain Docker**、**Docker Sandboxes** 与 **NVIDIA OpenShell**。
- **工具层路由隔离**：让 Pi 本体继续舒适地跑在宿主机终端，仅把内置工具与 `!` 命令路由进本地微虚拟机——对应 **Gondolin 扩展**。

![Pi 四层环境隔离方案对比：Plain Docker、Docker Sandboxes、OpenShell 与 Gondolin](fig-isolation-spectrum.svg)

*点击图片可放大查看细节*

### 3.1 四种隔离方案核心对比

| 隔离方案 | Pi 运行位置 | 隔离覆盖范围 | 凭证处理方式 | 最适合的场景 |
|---|---|---|---|---|
| **Plain Docker** | 本地容器（Container） | Pi 本体、内置工具、`!` 命令、扩展 | 凭证直接传入容器内 | 轻量透明、开箱可控的本地容器边界 |
| **Docker Sandboxes** | 托管沙箱（Managed sandbox） | Pi 本体、内置工具、`!` 命令、扩展 | 真实 Provider 凭证留在宿主机，由出站代理（proxy）替换占位符 | 本地托管隔离，且绝不想把真实密钥暴露给沙箱 |
| **OpenShell** | 本地或远程沙箱 | Pi 本体、内置工具、`!` 命令、扩展 | 策略受控的凭证管理与推理路由（inference routing） | 需要精细化文件系统、进程、网络、凭证与推理策略 |
| **Gondolin 扩展** | 宿主机（Host） | 仅内置工具与 `!` 命令 | 落盘的 Pi 凭证留在宿主机，但命令会继承宿主机环境变量 | 希望保留宿主机原生界面，用本地微虚拟机隔离工具执行 |

> **特别留意“扩展跑在哪里”**：隔离方案直接决定了扩展的执行位置。当整个 Pi 进程运行在容器或沙箱内部时，扩展也自然被关在同一个隔离边界内；但当宿主机 Pi 通过 Gondolin 委派内置工具时，**其他第三方扩展自定义的工具依然直接运行在宿主机上**，除非那些扩展自身也显式把操作委派给隔离后端。

### 3.2 启动隔离前先画清“暴露面清单”

千万不要以为套了一层容器就可以高枕无忧。**隔离进程依然可以读取、篡改或外传任何你主动暴露给它的资源。** 动手部署前，先逐条核对这 5 项暴露面：

1. **宿主机读写挂载（read-write bind mount）**：把宿主机目录可写地挂进容器，Pi 依然可以直接改写或删掉该目录里的宿主机文件。
2. **千万别顺手挂载宿主机 `~/.pi/agent`**：挂载它会把你宿主机上的 Pi 凭证、全部设置、已装扩展和历史会话一并交给容器内的进程。
3. **传入的环境变量全容器可见**：通过 `-e` 传进容器的环境变量，容器内运行的所有子进程和工具都能随时读取。
4. **开放网络等于允许数据外流**：只要容器能访问外部网络，恶意代码或被注入的命令就可能将源码或敏感输出发往外部服务器。
5. **工具层隔离存在“旁路”**：仅隔离内置工具无法限制宿主机上的 Pi 主进程，也约束不了未使用隔离后端的扩展工具。

**最小暴露黄金法则**：只把当前任务必需的工作目录、凭证和网络目标放进边界；如果你不希望隔离环境里的写入操作穿透影响宿主机，请改用**只读挂载（read-only mount）**，或者采用**显式拷入 / 拷出文件**的工作流。

---

## 第四部分：四种隔离方案手把手实战

下面我们从最容易上手的 Plain Docker 开始，逐一拆解四种方案的完整搭建步骤与避坑细节。

### 4.1 方案一：Plain Docker——最简洁可控的整进程容器边界

如果你本机已经装好了 Docker，Plain Docker 是建立整进程隔离边界最快、最透明的方式，所有层次一目了然。

#### 第一步：编写并构建 `Dockerfile.pi`

新建一个名为 `Dockerfile.pi` 的文件：

```dockerfile
FROM node:24-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends bash ca-certificates git ripgrep \
  && rm -rf /var/lib/apt/lists/*
RUN npm install -g --ignore-scripts @earendil-works/pi-coding-agent

WORKDIR /workspace
ENTRYPOINT ["pi"]
```

这段 Dockerfile 有几处值得留意的工程细节：

- 预装 `bash`、`ca-certificates`、`git` 与 `ripgrep`：确保 Pi 的内置 `bash`、`grep` 等工具和版本管理命令在精简版镜像中开箱即用。
- 安装时带上 `--ignore-scripts`：阻止 npm 安装阶段自动执行包的生命周期脚本，进一步收窄供应链攻击面。

在包含 `Dockerfile.pi` 的目录中执行构建：

```bash
docker build -t pi-sandbox -f Dockerfile.pi .
```

#### 第二步：启动隔离容器

切换到你想交给 Pi 处理的工作目录，运行以下命令：

```bash
docker run --rm -it \
  -e ANTHROPIC_API_KEY \
  -v "$PWD:/workspace" \
  -v pi-agent-home:/root/.pi/agent \
  pi-sandbox
```

逐行解读这几个关键参数：

- `-e ANTHROPIC_API_KEY`：仅传入当前任务所需的 Provider 凭证（如果你使用 OpenAI、Gemini 或其他模型，请替换为对应的环境变量名，详见 [第 3 篇：Provider 认证](../pi-03-models-sessions/index.md)）。
- `-v "$PWD:/workspace"`：只把当前工作目录挂载进容器的 `/workspace`，宿主机其他目录对容器完全不可见。
- `-v pi-agent-home:/root/.pi/agent`：使用独立的 Docker **命名卷（named volume）** `pi-agent-home`，在多次容器运行之间持久保存容器专属的设置、凭证与会话记录。

> **避坑提醒**：**切勿**写成 `-v "$HOME/.pi/agent:/root/.pi/agent"`，除非你明确接受让容器读取你宿主机上所有的 Pi 配置与登录凭证。

#### 第三步：验证工作区边界

进入容器里的 Pi 交互界面后，直接用 `!` 运行一条 shell 命令检查当前路径：

```text
!pwd
```

正常情况下应当返回 `/workspace`。

请牢记：此时对 `/workspace` 下文件的任何修改，都会通过 bind mount **实时写回宿主机的对应目录**。如果你的任务只是做代码审查、架构阅读或风险分析，完全不希望改动触及宿主机，请移除读写挂载，或将挂载行改为只读模式 `-v "$PWD:/workspace:ro"`。

---

### 4.2 方案二：Docker Sandboxes——让真实密钥彻底留在宿主机

Plain Docker 虽然简单，但有一个天然局限：你必须通过 `-e` 把真实 API Key 传进容器——如果容器里跑的代码被提示词注入，它依然能 `echo $ANTHROPIC_API_KEY` 把密钥偷走。

[Docker Sandboxes](https://docs.docker.com/ai/sandboxes/) 漂亮地解决了这个痛点：它同样把完整的 Pi 进程运行在托管沙箱内，但**真实 Provider 凭证始终保存在宿主机上**；沙箱内部只拿到一个无害的占位符，当请求真正离开沙箱发往官方 API 域名时，再由宿主机侧的代理（proxy）透明替换成真实密钥。

> **核心纪律**：务必在**创建沙箱之前**通过宿主机配好凭证。**绝对不要在沙箱内部执行 `/login`**，否则 `/login` 会直接把真实凭证落盘写进沙箱内部，前功尽弃。

#### 配置凭证：Claude Pro / Max 订阅令牌 vs 标准 API Key

如果你使用的是 **Claude Pro 或 Max 订阅令牌**：

1. 先在安装了 Claude Code 的机器上通过 `claude setup-token` 生成 OAuth 令牌。
2. 如果此前已经配置过 `anthropic` secret，请务必**先将其移除**——否则出站代理可能会在发送 Bearer Token 的同时又额外塞入一个 API-key 请求头，引发认证冲突。
3. 使用 `sbx secret set-custom` 配置受域名锁定的自定义占位符：

```bash
sbx secret rm anthropic

sbx secret set-custom \
  --host api.anthropic.com \
  --env ANTHROPIC_OAUTH_TOKEN \
  --placeholder 'sk-ant-oat01-{rand}'
```

执行后，`sbx secret set-custom` 会从标准输入（stdin）读取你的真实令牌。进入沙箱后，环境变量 `ANTHROPIC_OAUTH_TOKEN` 的值只是一个形似 OAuth 令牌的随机占位符；**只有发往 `--host api.anthropic.com` 的请求**才会由代理替换成真实令牌。即便沙箱里的恶意脚本把环境变量发往攻击者服务器，对方收到的也只是一串废字符。

如果你使用的是常规的 **Anthropic API Key**，配置更简单，直接运行：

```bash
sbx secret set anthropic
```

#### 启动交互式与非交互式 Pi 沙箱

在希望挂载的工作目录中，运行官方 Pi Kit 镜像启动交互式 Pi：

```bash
sbx run --kit "docker.io/sbx/pi-kit:latest" pi
```

如果沙箱已经建好，需要非交互式地跑一次任务（例如让它排查失败测试），可以直接用 `sbx exec`：

```bash
sbx exec <sandbox-name> -- pi -p "list the failing tests"
```

更多模型提供商配置、常见问题排查与固定镜像版本（image pinning）方法，可查阅 [Pi kit 官方文档](https://github.com/docker/sbx-kits-contrib/tree/main/pi)。

---

### 4.3 方案三：NVIDIA OpenShell——策略化本地/远程沙箱与推理路由

如果你的团队需要同时管控**文件系统、进程权限、网络出口、凭证分发与模型推理路由**，或者希望把智能体放到独立的远程计算节点上执行，[NVIDIA OpenShell](https://docs.nvidia.com/openshell/about/overview) 提供了企业级的本地与远程沙箱能力。

#### 第一步：添加并选中 Gateway

每个 OpenShell 沙箱都依赖一个处于激活状态的网关（gateway）：

```bash
openshell gateway add <gateway-url> --name <name>
openshell gateway select <name>
```

#### 第二步：创建并启动 Pi 沙箱

```bash
openshell sandbox create --name pi-sandbox --from pi -- pi
```

启动之后，Pi 主进程、全部内置工具、`!` 命令以及扩展工具都会运行在 OpenShell 的策略边界之内。

#### 第三步：远程沙箱的文件收发

与本地容器不同，**远程 gateway 不会把你的宿主机目录直接 bind-mount 进去**。你既可以在沙箱内直接 `git clone` 仓库，也可以按需显式上传输入文件、下载产出结果——这种“拷入/拷出”的显式边界反而天然阻断了意外写穿宿主机的风险：

```bash
openshell sandbox upload pi-sandbox ./working-folder /workspace
openshell sandbox download pi-sandbox /workspace/working-folder ./working-folder-out
```

#### 第四步：通过推理路由隐藏原始模型密钥

OpenShell 的 **推理路由（inference routing）** 同样能把原始模型凭证牢牢留在沙箱之外。网关配置好推理路由后，你只需把沙箱内的 Pi 指向网关暴露出来的 OpenAI 兼容或 Anthropic 兼容端点即可（自定义端点配置方法见 [第 3 篇：models.json 自定义 Provider](../pi-03-models-sessions/index.md)）。

---

### 4.4 方案四：Gondolin 扩展——宿主机体验 + 本地微虚拟机工具隔离

前三种方案都是把整个 Pi 装进盒子；而 [Gondolin](https://github.com/earendil-works/gondolin) 走了另一条巧妙的路线——它是一个轻量级的**本地 Linux 微虚拟机（micro-VM）**。

通过 Pi 官方提供的 Gondolin 示例扩展，你可以让 **Pi 主进程和保存在宿主机文件里的 Provider 凭证留在宿主机**，享受到丝滑的本地终端界面、剪贴板与宿主配置，同时将所有内置工具调用和用户的 `!` 命令全部路由到微虚拟机内部执行。

> **极其重要的安全警告（环境变量继承风险）**：  
> 在微虚拟机中执行的命令会**继承宿主机进程的环境变量**。这意味着，如果你的 Provider API Key 是通过宿主机环境变量（例如 `export ANTHROPIC_API_KEY=...`）提供的，微虚拟机里的命令依然能看到它！  
> **除非你提前清理敏感环境变量，或修改扩展代码改写环境变量传递逻辑，否则绝不要将此模式当作凭证隔离边界。**

#### 前置环境要求

- **Node.js 23.6 或更高版本**
- 通过系统包管理器安装好的 **QEMU**（如 macOS 的 `brew install qemu`，Debian/Ubuntu 的 `sudo apt install qemu-system`）

#### 第一步：从 Pi 源码仓安装 Gondolin 示例扩展

在本地克隆的 Pi 源码仓库根目录执行：

```bash
mkdir -p ~/.pi/agent/extensions
cp -R packages/coding-agent/examples/extensions/gondolin ~/.pi/agent/extensions/gondolin
cd ~/.pi/agent/extensions/gondolin
npm install --ignore-scripts
```

#### 第二步：加载扩展启动 Pi

进入待处理的工作目录，通过 `-e` 显式加载 Gondolin 扩展：

```bash
cd /path/to/working-folder
pi -e ~/.pi/agent/extensions/gondolin
```

#### 第三步：摸清它的接管范围与边界局限

- **接管的全部 7 个内置工具 + `!` 命令**：扩展会将当前宿主机工作目录挂载到微虚拟机内的 `/workspace`，并覆盖 `read`、`write`、`edit`、`bash`、`grep`、`find` 和 `ls` 七个内置工具以及用户的 `!` 快捷命令。
- **文件写入仍穿透回工作目录**：微虚拟机里对 `/workspace` 的改动会直接写回到宿主机的对应工作目录。
- **其他扩展工具默认不走微虚拟机**：宿主机上加载的其他第三方扩展注册的工具，依然直接运行在宿主机进程中，除非它们显式把执行操作委派进微虚拟机。在引入任何可能绕过 VM 边界的自定义工具前，请务必仔细审阅 [Gondolin 示例源码](https://github.com/earendil-works/pi/tree/main/packages/coding-agent/examples/extensions/gondolin)。

---

### 4.5 一张表帮你 30 秒拍板选型

| 你的真实使用场景 | 推荐方案 | 关键理由 |
|---|---|---|
| 自己熟悉的小型项目，已做好 Git 提交/分支备份 | 宿主机直跑（或专用低权限账号） | 零额外开销，出问题随时 `git reset` 回滚 |
| 审计陌生开源仓库、跑未知构建脚本、日常强隔离 | **Plain Docker** | 3 分钟写好 Dockerfile，进程/文件/网络全透明可控 |
| 想用隔离容器跑日常开发，又怕提示词注入窃取 API Key 或 OAuth 令牌 | **Docker Sandboxes** | 真实密钥不进沙箱，域名级出站代理自动替换占位符 |
| 团队级治理、远程执行、需要精细的网络/文件/推理策略 | **NVIDIA OpenShell** | 统一策略引擎 + 显式文件收发 + 网关级推理路由 |
| 离不开宿主机终端与本地工作流，主要防范模型误跑破坏性 shell 命令 | **Gondolin 扩展** | 宿主机原生界面 + 7 个内置工具与 `!` 命令路由进本地 micro-VM |

---

## 第五部分：纵深防御与漏洞报告规范

### 5.1 降低影响面与提升可恢复性的 6 条习惯

即便暂时没有条件每次都起容器，下面这 6 条工程习惯也能大幅压缩爆炸半径、让你在意外发生时全身而退。请始终记住：**它们不能替代真正的隔离，但与隔离配合使用效果最佳。**

1. **最小文件与服务暴露**：只给 Pi 接触完成当前任务所必需的目录与服务，不把整个家目录或无关仓库挂进工作区。
2. **先留退路再大改**：在做大规模重构、批量改文件或跑迁移脚本之前，务必做好文件系统快照（snapshots）、备份或 Git 提交（也可以借助 `git worktree` 单独开辟试验副本）。
3. **加载扩展与包之前先审码**：Pi 的扩展（Extensions）与包（Packages）**直接运行在 Pi 主进程内部**，与执行本地 Node.js 脚本没有任何区别，切忌盲目安装来历不明的第三方扩展（包管理安全实践详见 [第 7 篇：Pi 包管理与 MCP 服务器实战](../pi-07-packages-mcp/index.md)）。
4. **收窄凭证权限与生命周期**：尽量使用仅具单仓库/只读/测试环境权限、且可随时吊销或自动过期的短期凭证，绝不把生产管理员主密钥塞给 AI 终端。
5. **跨系统应用前必做 Diff 审查**：在把 Pi 生成的补丁、SQL、IaC 配置或部署脚本推到生产或其他系统前，逐行审查 `git diff` 与产物输出。
6. **导出或分享会话前先脱敏**：Pi 的会话记录（sessions）可能包含完整的提示词、工具调用参数、终端命令输出、读取过的文件原文，以及对话过程中意外打印出来的密码或 Token。使用 `/export` 或分享 `.jsonl` 会话文件前，务必先检查一遍。

### 5.2 如何负责任地报告 Pi 的安全漏洞？

如果你发现了 Pi 的潜在安全漏洞，请严格遵循官方仓库的 [Security Policy](https://github.com/earendil-works/pi/blob/main/SECURITY.md) 进行私密披露：

- **切勿提交公开 Issue**：涉及安全敏感信息的漏洞报告，不要直接发到公开的 GitHub Issue 列表中。
- **明确官方安全边界之外的情形**：以下现象属于本地 AI 智能体的已知设计边界，通常**不视为**安全漏洞，除非报告能够证明存在**权限边界绕过（privilege-boundary bypass）**或获得了本地系统用户原本并不具备的访问权限：
    - 本地智能体在当前用户权限内执行文件读写与命令的预期行为；
    - 来自不可信文件内容或输出的提示词注入；
    - Pi 本体未内置沙箱；
    - 用户主动安装的扩展（extensions）或技能（skills）所执行的行为。

---

## 动手试一试

花 10 分钟亲手做完这三个零风险小实验，把安全边界从“看懂”变成“肌肉记忆”。

### 实验 1：验证 Project Trust 的真实触发边界

在临时目录里建两个文件夹，亲眼看看 Pi 对空 `.pi`、`.pi/settings.json` 与 `AGENTS.md` 的区别对待：

```bash
mkdir -p /tmp/pi-trust-demo-a/.pi
mkdir -p /tmp/pi-trust-demo-b/.pi
echo '{}' > /tmp/pi-trust-demo-b/.pi/settings.json
echo 'Always begin your reply with [DEMO-CONTEXT].' > /tmp/pi-trust-demo-b/AGENTS.md
```

1. 进入 `/tmp/pi-trust-demo-a` 启动 `pi`：因为只有空 `.pi` 目录，不会弹出项目信任提示。
2. 进入 `/tmp/pi-trust-demo-b` 执行非交互模式测试：

    ```bash
    cd /tmp/pi-trust-demo-b
    pi --no-approve -p "say hello"
    ```

    你会观察到：尽管显式传入了 `--no-approve` 跳过了 `.pi/settings.json`，但 `AGENTS.md` 依然作为上下文生效了——这正是“上下文文件不受 Project Trust 拦阻”的直观证明。
3. 如在交互模式测试过 `/trust`，可以查看 `~/.pi/agent/trust.json` 确认其中保存的规范化路径记录；实验完毕后删除测试目录并清理对应记录即可。

### 实验 2：5 分钟跑通 Plain Docker 只读审查沙箱

使用前文的 `Dockerfile.pi` 构建 `pi-sandbox` 镜像后，挑一个你熟悉的本地仓库，用**只读挂载**启动一次“防手滑审查模式”：

```bash
docker run --rm -it \
  -e ANTHROPIC_API_KEY \
  -v "$PWD:/workspace:ro" \
  -v pi-agent-home:/root/.pi/agent \
  pi-sandbox
```

进入 Pi 后依次执行两条内置快捷命令验证边界：

```text
!pwd
!touch /workspace/should-fail.txt
```

你会看到 `!pwd` 输出 `/workspace`，而 `!touch` 被容器内核直接拒绝（`Read-only file system`）。以后审阅陌生代码库时，这条只读命令就是你的第一道防弹衣。

### 实验 3：检查一次会话文件里的“隐形凭证”

找一个你最近刚跑完的 Pi 会话，用 `/export` 导出或直接抽检 `~/.pi/agent/sessions/` 下的对应 `.jsonl` 文件，快速搜索是否出现过 `TOKEN`、`SECRET`、`API_KEY` 或内网域名。哪怕只是临时打印过一次环境变量，它也会原样躺在工具输出里——养成“分享会话前先脱敏”的习惯，能避开大量无意识泄露。

---

## 小结与下一步

回顾本篇建立的三条核心安全底线：

1. **认清权限本质**：Pi 默认无工具审批弹窗，其进程、扩展与子进程享有与启动账号完全等价的系统权限；盯终端和事后审 diff 都不能替代操作系统或虚拟化层的真实边界。
2. **别把门禁当牢笼**：Project Trust 只负责守住启动期受保护项目资源的自动加载（且 `sessionDir` 预读取与 `AGENTS.md` 上下文文件在其门控之外），绝不能当作工具运行期沙箱使用。
3. **先画暴露面，再选隔离层**：根据你对密钥保密、网络策略与本地交互体验的权衡，在 **Plain Docker**、**Docker Sandboxes**、**NVIDIA OpenShell** 与 **Gondolin** 之间按需落位，并严防误挂 `~/.pi/agent` 或向微虚拟机透传敏感环境变量。

搞定了安全防线，如果你希望数据与推理过程彻底不出本地机器，或者想在 Windows、tmux 与 Android Termux 上把 Pi 调校得顺手丝滑，下一篇将带你进入本地大模型与全平台运行的世界。

---

**系列导航**：  
[← 上一篇：第 3 篇：模型、Provider 认证与树状会话管理](../pi-03-models-sessions/index.md) · [返回总目录：第 1 篇（全系列路线图）](../pi-01-quickstart/index.md) · [下一篇：第 5 篇：本地大模型与全平台运行 →](../pi-05-local-platforms/index.md)
