---
title: Pi 指南 05：本地大模型与全平台运行——llama.cpp、RTX 与跨端调优
description: 把开源大模型装进本机，打通 llama.cpp 路由器与 NVIDIA RTX 配方，并一站式调顺终端按键、Shell 别名、tmux、Windows 与 Android Termux。
section: 博客
cover: covers/pi-05-local-platforms.webp
order: 5
updated: "2026-12-20"
in_collection: pi-guide
stage: 本地全平台
---

# Pi 指南 05：本地大模型与全平台运行——llama.cpp、RTX 与跨端调优

2026 年 12 月 20 日 · Rraion · 《Pi 终端 AI 智能体完全指南》第 5 / 12 篇

> **本篇定位**：本地推理与跨端环境实战篇——带你摆脱对云端 API 的单一依赖，并把 Pi 在主流终端、tmux、Windows 与 Android 手机上的手感调校到丝滑。
> **对应英文官方文档**：[llama-cpp](https://docs.pi.dev/latest/llama-cpp) · [nvidia-rtx-llama-cpp](https://docs.pi.dev/latest/nvidia-rtx-llama-cpp) · [terminal-setup](https://docs.pi.dev/latest/terminal-setup) · [shell-aliases](https://docs.pi.dev/latest/shell-aliases) · [tmux](https://docs.pi.dev/latest/tmux) · [windows](https://docs.pi.dev/latest/windows) · [termux](https://docs.pi.dev/latest/termux)
> **系列导航**：上一篇 [第 4 篇：安全防线与容器隔离](../pi-04-security-isolation/index.md) · [返回第 1 篇：系列总路线图](../pi-01-quickstart/index.md) · 下一篇 [第 6 篇：打造专属工作流](../pi-06-customization/index.md)

## 本篇导读

前 4 篇里，我们已经给 Pi 接上了云端模型、理顺了会话树，也搭好了安全边界和容器防线——相当于给一台性能车装齐了导航与防滚架。但真正把 Pi 用进日常开发，你很快会遇到两类现实挑战：

1. **想把算力留在本地**：出差断网、处理敏感内网代码，或者手里正好有一张闲置的 NVIDIA RTX 显卡，不想每次问答都走云端计费，希望能一键切换本地 GGUF 模型、按需装卸显存，甚至跑起官方调优的投机解码配方。
2. **跨端运行水土不服**：换成 Ghostty、WezTerm、VS Code 终端或套上一层 `tmux` 后，`Shift+Enter` 突然不再换行而是直接提交；在 Pi 里敲 `!ll` 提示找不到命令；在 Windows 上纠结该选 Git Bash、PowerShell 还是 WSL；或者想在 Android 手机的 Termux 里随手改两行代码。

本篇将分成**上半场（本地大模型引擎）**与**下半场（全平台座舱调优）**。学完之后，你将掌握：

- 用 `llama.cpp` 路由模式搭建本地多模型调度中心，并在 Pi 内完成下载、装卸、思考等级映射与分类模型调用；
- 将 NVIDIA RTX 官方单模型性能配方无痛转换为 `llama.cpp` 路由器 Preset 预设文件；
- 摸清终端扩展按键协议（Kitty / CSI-u / modifyOtherKeys）的原理，搞定 10 余款主流终端、能力覆盖、强杀急救以及 OSC 7501/7577 协议；
- 正确配置 `shellPath` 与 `shellCommandPrefix`，在非交互式 Shell 中稳定使用 Bash 别名；
- 让 Pi 在 `tmux`、原生 Windows（Git Bash / PowerShell）、WSL 以及 Android Termux 中全部顺手运行。

---

## 1. 用 llama.cpp 路由模式跑本地大模型

很多同学第一次在本地跑大模型时，用的是“单模型服务”：启动进程时写死一个 `.gguf` 文件，想换个模型就得 `Ctrl+C` 杀进程、改参数再重启。这就像一家**只开一个灶台的私厨**，换道菜就得先关店。

Pi 原生支持 [llama.cpp](https://llama.app) 的**路由器模式（Router Mode）**。它更像一座**带智能调度台的共享厨房**：只启动一个常驻路由服务，自动扫描你硬盘里的多个 GGUF 模型，按你的需要动态把模型请进显存、用完休眠或卸载，还能直接从 Hugging Face 拉取新模型。

![Pi 接入本地 llama.cpp 路由器与 NVIDIA RTX 推理架构图](fig-llamacpp-router.svg)

*点击图片可放大查看细节*

### 1.1 安装 llama.cpp

根据操作系统选择最省心的安装方式：

- **macOS 与 Windows**：直接安装 [Llama app](https://llama.app)，它是一个常驻系统托盘的极简桌面端，装好后会自动拉起本地路由服务。
- **Linux（或只需要命令行工具）**：执行官方一键安装脚本：

```bash
curl -LsSf https://llama.app/install.sh | sh
```

安装完成后验证版本：

```bash
llama --version
```

如需通过包管理器安装或自行从源码编译，可参考 [llama.cpp 官方安装指南](https://llama.app/docs/installation)。

### 1.2 启动路由模式

如果你安装的是桌面版 Llama app，`llama serve` 默认已经在后台跑起来了。打开浏览器访问 [http://localhost:9931/v1/models](http://localhost:9931/v1/models) 即可确认模型列表是否就绪。

如果需要手动启动，**关键原则只有一条**：运行 `llama serve` 时**不要**传 `--model`、`-m` 或 `-hf`。一旦在启动参数里指定了具体模型，服务端就会退化成单模型模式，而不是路由器模式。更多路由器配置可查阅 [llama.cpp 路由模式文档](https://llama.app/docs/serve#serving-multiple-models-router-mode)。

路由器提供两种加载策略：

- **自动按需加载（默认）**：直接运行 `llama serve`，在 Pi 中选中某个未加载模型时，路由器会自动把它拉进内存/显存。
- **手动加载**：启动时加上 `--no-models-autoload`，之后必须在 Pi 中用 `/llama` 手动加载后，再通过 `/model` 切换使用。

默认启动方式非常简洁：

```bash
llama serve
```

大多数情况下默认参数已经足够合理；如果你需要进一步压榨硬件或自定义目录，可以参考下面几个常用进阶参数：

| 启动参数 | 作用与注意事项 |
|---|---|
| `-ngl all` | 将所有模型层卸载到 GPU；省略时由 llama.cpp 自动决定 GPU 卸载层数。 |
| `-c 32768` | 设置上下文窗口大小（单位：token）。设为 `-c 0` 表示使用模型完整上下文长度，但会大幅增加显存/内存占用；注意上下文容量由所有并行服务槽位（parallel slots）共享。 |
| `--models-dir ~/models` | 指定自定义本地目录，让路由器扫描该目录下的本地 GGUF 文件。 |
| `--models-max 0` | 控制内存中同时允许驻留的模型数量上限。 |
| `--models-preset <file>` | 加载 `.ini` 预设文件，为不同模型分别指定精细参数（详见第 2 节）。 |
| `--api-key <secret>` | 为本地服务启用访问密钥鉴权。 |
| `--host 127.0.0.1` | 绑定仅限本机访问的地址，避免将本地推理端口暴露到局域网。 |

默认情况下，路由器会直接扫描标准的 Hugging Face 本地缓存目录，并且**开箱支持多模态模型（含 `mmproj` 视觉投影文件）与多分片 GGUF 模型**：

```text
~/.cache/huggingface/hub/
├── models--google--gemma-4-E2B-it-qat-q4_0-gguf/
│   └── snapshots/<rev>/
│       ├── gemma-4-E2B_q4_0-it.gguf
│       └── gemma-4-E2B-it-mmproj.gguf
└── models--ggml-org--Inkling-2-Mini-GGUF/
    └── snapshots/<rev>/Inkling-2-Mini-IQ4_NL.gguf
```

### 1.3 在 Pi 中连接 llama.cpp（以及与 `models.json` 的分工）

路由器启动后，在 Pi 里只需要一条命令即可完成接入：

```text
/login llama.cpp
```

按提示输入路由器地址（默认 `http://127.0.0.1:9931`）以及可选的 API Key。随后运行 `/model` 为当前会话挑选模型即可——如果你开启了 `--no-models-autoload`，记得先用 `/llama` 加载模型。

如果不想走交互式 `/login`，也可以直接通过环境变量注入配置：

```bash
export LLAMA_BASE_URL=http://127.0.0.1:9931
export LLAMA_API_KEY=optional-secret
pi
```

> **安全提醒**：如果给服务端配了 `LLAMA_API_KEY`，启动 `llama serve` 时别忘了传入匹配的 `--api-key`；除非确有跨机访问需求，否则请始终保持 `--host 127.0.0.1`。

**关于 `models.json` 的分工与进阶覆盖**

Pi 通过内置扩展 `builtin:llama.cpp` 动态向路由器查询模型目录、上下文与思考能力，因此日常接入 `llama.cpp` 路由器时**无需**在 `~/.pi/agent/models.json` 中逐个登记模型。只有在两类进阶场景下才需要编辑 `~/.pi/agent/models.json`：

1. 想为路由器发现的某个 `llama.cpp` 模型覆盖默认参数（例如 `contextWindow`、`maxTokens`、`samplingParams` 或 `compat`）；
2. 想对接单模型 `llama-server`、Ollama、vLLM 等不走路由器协议的本地 OpenAI 兼容端点。

下面示例展示了在 `~/.pi/agent/models.json` 中覆盖 `llama.cpp` 指定模型参数的写法（完整字段规范见 [第 3 篇：模型、Provider 认证与树状会话管理](../pi-03-models-sessions/index.md)）：

```json
{
  "$schema": "https://pi.dev/schemas/models.schema.json",
  "providers": {
    "llama.cpp": {
      "modelOverrides": {
        "qwen3.8-27b": {
          "contextWindow": 65536,
          "samplingParams": {
            "temperature": 0.6
          }
        }
      }
    }
  }
}
```

### 1.4 用 `/llama` 管理本地模型

在 Pi 中输入 `/llama`，你会看到路由器的实时模型控制台：

```text
/llama
```

在这个面板里你可以完成全部日常运维：

- 选中**未加载**的模型：立即将其加载进内存/显存；
- 选中**已加载**的模型：立即将其卸载，释放显存；
- 选择 **Download model…**：直接搜索 Hugging Face 仓库并选择对应量化版本；你也可以直接输入精确格式 `owner/repository[:quant]` 下载；
- 在加载或下载过程中随时按 `Escape`，确认后即可取消操作。

#### Hugging Face 鉴权与受限仓库（Gated Repo）

搜索 Hugging Face 仓库时，Pi 会按以下优先级自动寻找访问令牌：

1. 环境变量 `HF_TOKEN`
2. `$HF_TOKEN_PATH` 指向的文件
3. `$HF_HOME/token`
4. `$XDG_CACHE_HOME/huggingface/token`
5. `~/.cache/huggingface/token`

未登录状态下同样可以搜索，只是会受到较低的速率限制。遇到需要申请许可的受限仓库（gated repository）时，Pi 会在下载前弹出提示并附上访问申请链接。

> **关键细节**：真正执行下载动作的是 **`llama.cpp` 服务端进程**，而非 Pi 自身。因此如果目标仓库需要权限，**启动 `llama serve` 的那个环境里也必须配置好 `HF_TOKEN`**。

#### 显存保护与共享状态礼仪

路由器可能同时服务于 Pi 和其他客户端，因此 `/llama` 始终忠实反映路由器的实时状态，并恪守两条底线：

- **绝不静默卸载**：当已有其他模型驻留内存时，加载新模型前 Pi 会明确询问你“先卸载其他模型”还是“保持同时加载”；
- **绝不删除磁盘文件**：卸载只释放内存/显存，不会删掉你的 GGUF 文件。

在 `/model` 列表中，**已加载**和**休眠中（sleeping）**的模型都会出现，选中休眠模型会自动唤醒；如果路由器开启了自动按需加载，**未加载**模型也会出现在列表里，选中即加载。

#### 模型来源标签、排序规则与去重技巧

`/model` 和 `/llama` 都会给每个模型贴上来源标签，帮你一眼分辨它来自哪里：

- `preset`：来自 `--models-preset` 预设文件；
- `models-dir`：来自 `--models-dir` 自定义本地目录；
- `hf cache`：来自 Hugging Face 本地缓存。

这里有个常见现象：当你在预设文件里用 `hf-repo` 或 `hf-repo-draft` 加载模型时，路由器会把缓存里对应的下载文件再列一次。为了避免你误选缓存副本（误选会跳过预设里的精细参数；而草稿模型本身只用来给主模型做投机解码加速），Pi 会专门把它们标成 `same repo as <preset>` 和 `draft for <preset>` 并排到列表末尾。

两个列表的整体分组排序规则如下（同组内按模型 ID 排序，搜索时在相似匹配项之间也保持此顺序）：

1. 已加载的模型（最前）
2. `preset` 预设模型与 `--models-dir` 本地目录模型
3. 其他 Hugging Face 缓存下载
4. 预设对应的缓存重复项（`same repo as <preset>`）
5. 草稿模型（`draft for <preset>`，最后）

如果你嫌这些重复缓存条目碍眼，可以在预设文件的全局区段 `[*]` 里加上一行：

```ini
[*]
dedup-cache-models = true
```

这样路由器就会自动隐藏已被预设引用的缓存条目。

此外，如果中途路由器断开连接，`/llama` 会显示 **Retry** 和 **Close** 两个选项。点击 **Retry** 会重新建立连接并刷新当前模型状态，且**不会**盲目重放刚才中断的操作，避免意外重复加载或下载。

### 1.5 思考等级（Thinking Levels）自动识别

本地模型的“深度思考”开关五花八门，Pi 通过向路由器的 `/props` 接口读取每个模型的聊天模板（Chat Template），自动适配 `/thinking` 菜单：

- **支持多档推理强度**：自 [ggml-org/llama.cpp#31271](https://github.com/ggml-org/llama.cpp/pull/31271) 起，llama.cpp 会在 `chat_template_caps.reasoning_effort_levels` 中上报模板支持的思考档位。此时 `/thinking` 会原汁原味地列出这些档位——例如 Qwen3.8 会提供 `low`、`medium` 和 `xhigh`。当你选定某个档位时，Pi 会在 `chat_template_kwargs` 中同时发送 `reasoning_effort` 与 `enable_thinking: true`（因此即便服务端或预设里写了 `reasoning = off`，切换档位也能正常开启思考）。选择 `off` 时，Pi 会发送 `enable_thinking: false`，如果模板把 `none` 单独渲染为一个档位，还会附带 `reasoning_effort: "none"`。
- **仅支持开关或服务端版本较旧**：若模板只识别 `enable_thinking`，或旧版 llama.cpp 尚未上报档位列表，`/thinking` 会精简为 `off` 和 `medium` 两档，分别对应关闭与开启思考。

**状态缓存机制**也值得留意：

- 已加载和休眠中的模型都会上报模板信息，而且**查询模板不会唤醒休眠中的模型**；
- 卸载后的模型会保留上次运行时 Pi 记录下来的思考档位；
- 如果某个模型自 Pi 连上路由器后从未运行过，在它首次加载并刷新目录之前，暂不会显示思考档位。

### 1.6 分类与决策模型（Classification）

除了写代码、聊对话，Pi 还支持把结构化的 JSON 状态交给**决策模型（Decision Models）**做三类强类型判断：`choice`（多选一）、`bool`（是非判断）和 `score`（打分分级）——类似于 TypeSafe 的 Jev 系列模型。在 Pi 里，模型自身可以在 `codemode` 脚本中调用它们（见 [第 10 篇：自动化、SDK 与 Codemode](../pi-10-automation-sdk/index.md)），扩展开发者则可以通过 `ctx.modelRegistry.classify()` 调用（见 [第 3 篇：模型、Provider 认证与树状会话管理](../pi-03-models-sessions/index.md)）。

Pi 会通过两种方式把 llama.cpp 路由器里的模型注册为 `classifier` 类型：

1. **原生决策模型**：如 Hugging Face 上的 [Julia-1、Laya、Kev、lev 和 OpenJev](https://huggingface.co/collections/ggml-org/decision-models-6abf80cca3c83f127060a769)。它们直接走 llama.cpp 的 `/v1/systemone` 原生端点，以 `typesafe-system-one` API 注册在 `classifier` 类别下，**不会**出现在 `/model` 对话列表里。从 llama.cpp 0.6.0 起，路由器能直接从 GGUF 元数据读取包含 `decisions` 的 `architecture.output_modalities`，无需加载模型即可识别未加载和休眠中的决策模型（老版本则无法识别，会被误列为普通对话模型）。
2. **对话模型兼任分类器**：路由器中的普通聊天模型，也会以相同 ID、搭配 `llama-cpp-classify` API 注册到 `classifier` 类型下，通过提取“下一个 Token 的概率分布”来完成分类。

#### 对话模型当分类器的底层原理与 4 个实战细节

使用 `llama-cpp-classify` 时，模型并**不会**自由生成一段自然语言，而是把每个问题包装成特定结构的提示词：

```text
[状态 JSON] + [本次请求的全部问题] + [再放一遍状态 JSON] + [当前问题及单 Token 标签选项]
```

选项全部映射为**单个 Token 标签**：`choice` 用字母（最多支持 62 个选项），`bool` 用 `Yes` / `No`，`score` 用数字（最多支持 10 个分档）。之所以把状态 JSON 放两遍，是因为让小模型在“已经看清问题”的前提下再读一遍状态，在 JevBench 评测中能显著提高准确率。Pi 会直接读取下一个 Token 位置上各标签的概率并归一化：`choice` 返回每个选项的概率以及置信度 `(n * peak - 1) / (n - 1)`，`score` 返回期望分值。

实战中请记住这 4 点调优与安全经验：

- **概率校准**：原始标签概率通常过于“自信”（接近 0 或 1）。单次请求支持传入 `temperature` 参数，归一化前会先用它除标签 logits——大于 `1` 的值会平滑概率分布，且**不会改变最终胜出的答案**。
- **Prompt Cache 与双倍上下文**：同一请求中的多个问题按顺序逐个评估。由于最后一个问题之前的前缀完全一致，服务端的 Prompt Cache 只需计算一次；但状态出现了两遍，因此至少需要预留**状态体积 2 倍**的上下文窗口。
- **警惕数据里的提示词注入**：尽管系统提示明确要求把状态当纯数据评判，但小参数模型仍有可能误执行夹杂在状态字段里的恶意指令。
- **混合架构模型的缓存回退**：像 Qwen3.5 这样的混合架构模型，没有上下文检查点（context checkpoints）就无法局部回退已缓存的提示词。如果你发现每个问题都在从头重算整个状态，启动路由器时加上：

```bash
llama serve --ctx-checkpoints 32 --checkpoint-min-step 0
```

### 1.7 排错与关闭内置 llama.cpp 扩展

遇到连不上或列表为空，先用两条最简单的接口检查路由器健康状态：

```bash
curl http://127.0.0.1:9931/health
curl http://127.0.0.1:9931/models
```

常见故障对照如下：

| 现象 | 排查与解决方式 |
|---|---|
| `/llama` 里看不到任何模型 | 检查 `--models-dir` 路径或 Hugging Face 本地缓存目录结构是否正确并重启路由器；核对服务地址（默认 `http://127.0.0.1:9931`）及可选 API Key 是否一致。 |
| 开了 `--no-models-autoload` 后 `/model` 里找不到模型 | 先运行 `/llama` 手动加载该模型，加载完成后它就会出现在 `/model` 中。 |
| 模型加载失败或显存/内存爆满 | 调小 `-c` 上下文长度，或先卸载其他占着显存的模型。 |
| 服务端未处于路由模式 | 检查启动命令，去掉 `--model`、`-m` 和 `-hf` 参数后重启。 |

如果你完全不用本地模型，想从 Pi 里彻底移除 `llama.cpp` 提供方和 `/llama` 命令，可以运行 `pi config` 在 **Built-in** 分组里关闭 `llama.cpp`，或者直接在 `settings.json` 中配置（详见 [第 6 篇：打造专属工作流](../pi-06-customization/index.md)）：

```json
{
  "extensions": ["-builtin:llama.cpp"]
}
```

---

## 2. NVIDIA RTX 专属加速：把官方配方转换成 Router Preset

如果你用的是 NVIDIA RTX 显卡，NVIDIA 官方维护了一份宝藏清单——[NVIDIA Local AI Inference Recipes](https://nvidia.github.io/local-ai-inference-recipes/index.html)，针对特定 RTX 型号和热门开源模型给出了精细压榨过吞吐与延迟的参数组合（包括批处理大小、GPU 卸载、投机解码等）。

不过，官方配方给出的都是单模型 `llama-server` 启动命令；而 Pi 对接的是支持多模型管理的 `llama.cpp` 路由器（`llama serve` 接收与 `llama-server` 相同的参数）。好消息是，把任意一条官方配方**翻译成一个路由器 Preset `.ini` 文件**，只需要不到 2 分钟。下面的步骤以 Windows PowerShell 为例，Linux/macOS 同理适用。

### 2.1 开始前的 4 项检查

1. 打开 [NVIDIA 配方目录](https://nvidia.github.io/local-ai-inference-recipes/index.html)，按自己的显卡、操作系统和目标模型筛选，推理后端选择 **llama.cpp**。仔细核对前置依赖与显存/内存要求，并复制配方给出的启动命令。
2. 严格按照配方里的安装指引部署 `llama.cpp`——某些配方高度依赖特定编译特性（例如 CUDA 后端或新的投机解码算法）。
3. 运行 `llama serve --help`，确认输出中包含 `--models-preset` 参数。如果当前构建没有 `llama` 可执行文件或缺少该参数，说明版本过旧无法加载路由预设，请换用满足配方要求的更新构建。
4. 参考 [第 1 篇：初识 Pi](../pi-01-quickstart/index.md) 安装好 Pi（原生 Windows 用户请一并留意下文第 6 节的环境配置）。

### 2.2 配方命令转 Preset 的 6 条转换规则

一个 `.ini` 预设文件可以包含一个或多个模型配置，每个 `[区段名]` 都会直接成为 Pi 里显示的模型 ID。你可以把它放在 `llama.cpp` 安装目录，或启动路由器时传入完整路径。

逐行转换规则非常机械清晰：

1. **去掉前缀短横线**：`--ctx-size 65536` 改写为 `ctx-size = 65536`。
2. **无值开关写成 `true`**：`--jinja` 改写为 `jinja = true`。
3. **去掉多余引号和换行符**：删除值两侧的命令行引号，以及 PowerShell 续行反引号（`` ` ``）。
4. **剔除 `--host` 与 `--port`**：这两个网络监听参数留在启动路由器的命令行里，不要写进模型预设。
5. **加上 `load-on-startup = true`**：让路由器一启动就自动把配方模型预热进显存。
6. **把短模型文件参数换成完整的预设键名**：

| 配方命令短参数 | Preset 预设键名 |
|---|---|
| `-hf` | `hf-repo` |
| `-hff` | `hf-file` |
| `-hfrd` | `hf-repo-draft` |
| `--spec-draft-model` | `spec-draft-model` |

### 2.3 完整转换实战：Qwen3.8-27B + DFlash2 投机解码

假设你从 NVIDIA 配方库里拿到了这样一条 PowerShell 单模型命令：

```powershell
llama-server.exe -hf "unsloth/Qwen3.8-27B-GGUF" `
  -hff "Qwen3.8-27B-UD-Q4_K_M.gguf" `
  -hfrd "z-lab/Qwen3.8-27B-DFlash2-GGUF" `
  --spec-draft-model "Qwen3.8-27B-DFlash2-Q4_K_M.gguf" `
  --no-mmproj `
  --host 127.0.0.1 `
  --port 9931 `
  --batch-size 4096 `
  --ubatch-size 1024 `
  --ctx-size 65536 `
  --parallel 1 `
  -ngl 999 `
  --jinja `
  --chat-template-kwargs '{"preserve_thinking":true}' `
  --spec-type draft-dflash `
  --spec-draft-n-max 7 `
  --spec-draft-backend-sampling
```

套用上面的 6 条规则，保存为 `qwen3.8-27b.ini`：

```ini
version = 1

[qwen3.8-27b]
load-on-startup = true
hf-repo = unsloth/Qwen3.8-27B-GGUF
hf-file = Qwen3.8-27B-UD-Q4_K_M.gguf
hf-repo-draft = z-lab/Qwen3.8-27B-DFlash2-GGUF
spec-draft-model = Qwen3.8-27B-DFlash2-Q4_K_M.gguf
no-mmproj = true
batch-size = 4096
ubatch-size = 1024
ctx-size = 65536
parallel = 1
ngl = 999
jinja = true
chat-template-kwargs = {"preserve_thinking":true}
spec-type = draft-dflash
spec-draft-n-max = 7
spec-draft-backend-sampling = true
```

### 2.4 启动路由器并在 Pi 中选用

在 `llama.cpp` 目录下打开 PowerShell，启动路由器：

```powershell
.\llama.exe serve --models-preset qwen3.8-27b.ini --host 127.0.0.1
```

如果该配方对应的模型需要 Hugging Face 授权，启动前先在**同一个 PowerShell 窗口**里设置 `$env:HF_TOKEN`。首次启动时，路由器会自动拉取主模型和草稿模型文件。

接着验证服务与模型是否就绪。注意一个经典的 Windows PowerShell 坑：**不要直接敲 `curl`**（PowerShell 默认把 `curl` 映射成了 `Invoke-WebRequest`），请显式调用 **`curl.exe`**：

```powershell
curl.exe http://127.0.0.1:9931/health
curl.exe http://127.0.0.1:9931/models
```

当 `/models` 返回结果里出现 `qwen3.8-27b` 且状态显示为 `loaded` 时，就可以在 Pi 中按第 1.3 节连接到 `http://127.0.0.1:9931`，执行 `/model` 并选择 `qwen3.8-27b` 了。

> **显存独占提醒**：NVIDIA 配方里的 `ctx-size` 与 `batch-size` 都是按**该模型独占整张显卡**计算的。如果 `/llama` 里还驻留着其他已加载模型，务必先将它们卸载，再切到配方模型。

---

## 3. 终端配置总览：打通扩展按键、渲染能力与异常恢复

搞定了本地大模型，下半场我们把注意力转回你每天面对的“操作座舱”——终端模拟器。

为什么终端里经常出现“按 `Shift+Enter` 本想换行，结果直接把半句话发给了 AI”的尴尬？打个比方，传统终端协议像一台**老式电报机**：它只认识 `Enter` 这一种电码，不管你按着 `Shift` 还是 `Alt`，传给 Pi 的都是同一个字符。现代终端则升级了**扩展键盘协议**（如 Kitty 键盘协议 / CSI-u），能够精确汇报修饰键组合；但终端代理、复用器（tmux/screen）和 IDE 内置终端常常会中途截胡或改写这些按键事件。

![Pi 全平台运行与终端按键协议适配总览](fig-platform-matrix.svg)

*点击图片可放大查看细节*

排查快捷键问题时，可以随时在 Pi 里输入 `/hotkeys` 查看当前生效的键位绑定；自定义快捷键方法详见 [第 2 篇：终端日常实战](../pi-02-daily-usage/index.md)。

### 3.1 终端异常症状速查表

遇到任何别扭的手感，先按现象定位到对应的修复小节：

| 异常现象 | 优先排查入口 |
|---|---|
| `Shift+Enter` 直接提交而不是插入换行 | 下文 3.3 节对应终端；若在 tmux 内，跳到第 5 节 |
| `Alt+Enter` 无法将追问加入队列（follow-up） | 下文 3.3 节中的 WezTerm、Alacritty 或 Windows Terminal |
| 全屏模式下触控板滚动慢如蜗牛 | 下文 3.3 节中的 iTerm2 |
| 链接能点击，但鼠标悬停不显示下划线与预览 | 下文 3.3 节中的 Ghostty |
| 内联图片或真彩色未被正确识别 | 下文 3.4 节“覆盖终端能力探测” |
| 中文/CJK 输入法候选框飘在错误位置 | 下文 3.3 节中的 WezTerm（WSL）或 IntelliJ IDEA |
| 只有进入 `tmux` 后组合键才失灵 | 第 5 节“在 tmux 中顺畅运行 Pi” |
| 退出 Pi 后，动鼠标或敲键盘会在命令行刷出 `[<35;12;5M` 或 `[;;;129:3u` 乱码 | 下文 3.5 节“Pi 被强杀后的终端急救” |

### 3.2 主流终端兼容性与配置要点总表

| 终端 | 默认扩展按键支持 | 典型需调整项 | 推荐程度 / 备注 |
|---|---|---|---|
| **Kitty** | 原生支持 Kitty 协议 | 无需额外配置 | 开箱即用 |
| **iTerm2** | 常规模式开箱即用 | 全屏触控板慢速滚动需关掉 `Trackpad scrolls fast?` | macOS 主力推荐 |
| **Apple Terminal** | 本地有 macOS 修饰键回退 | SSH 远程运行无法检测本地修饰键状态 | 本机可用，SSH 建议换现代终端 |
| **Ghostty** | 原生支持 | 可补 `Alt+Backspace`；**务必删掉旧 Claude Code 的 `shift+enter=text:\n`** | 开箱体验极佳 |
| **WezTerm** | 支持 xterm 扩展键 / 可开 Kitty 协议 | macOS 需释放 `Option+Enter` 全屏快捷键；WSL 输入法开硬件光标 | Windows 建议用 nightly 版 |
| **Alacritty** | 支持 `Shift+Enter` | macOS 需映射 `Option+Enter`；Windows 需配合新版 `conpty.dll`/`OpenConsole.exe` | 轻量高效 |
| **VS Code 内置终端** | 1.109.5+ 默认启用 Kitty 协议 | 旧版本在 `keybindings.json` 补 `shift+enter` 序列 | 新版开箱即用 |
| **Zed 内置终端** | 需手动补序列 | 在 `keymap.json` 为 `Terminal` 上下文添加 3 条映射 | 配置后即正常 |
| **Windows Terminal** | 原生有本地 Shift 回退；默认 `Ctrl+Q` 追问 | WSL / SSH 下建议显式转发 `shift+enter`；可用 `Alt+Enter` 替代 `Ctrl+Q` | Windows 首推 |
| **xfce4-terminal / Terminator** | 无法可靠区分带修饰键的 Enter | 建议换用现代终端 | 不适合重度快捷键用户 |
| **IntelliJ IDEA 内置终端** | 无法可靠区分 `Shift+Enter` 与 `Enter` | 用 `Ctrl+J` 换行或切外部终端；输入法飘移设 `PI_HARDWARE_CURSOR=1` | 仅建议临时使用 |

### 3.3 各主流终端详细配置手册

#### Kitty

Kitty 原生完整支持所需的 Kitty 键盘协议，**无需任何额外配置**即可直接使用。

#### iTerm2

常规终端模式下开箱即用。

**修复全屏模式下滚动过慢**：在全屏模式中，Pi 接管了整个视口，iTerm2 会把触控板滑动转换成鼠标滚轮事件而非原生历史滚动，导致快速滑动时每次只挪动约一行。调整方法：

1. 打开 **iTerm2 > Settings > Advanced**；
2. 搜索 **Trackpad scrolls fast?**；
3. 将其设为 **No**。

注意这是 iTerm2 全局设置，也会影响原生触控板滚动速度；底层原因可追踪 [iTerm2 issue 9619](https://gitlab.com/gnachman/iterm2/-/work_items/9619)。

#### Apple Terminal（macOS 自带终端）

Pi 会在条件允许时启用增强按键上报；如果 Terminal.app 对 `Shift+Enter` 仍然只发送普通 Return 或 `ESC` + Return，Pi 会启用**本地 macOS 修饰键回退机制**，检测到本机正按着 Shift 就将其判定为 `Shift+Enter`（未按 Shift 的 `ESC` + Return 仍保留为 `Alt+Enter`）。

> **局限性**：该回退仅在 Pi 与 Terminal.app 运行在**同一台 Mac** 上时生效；当你通过 SSH 登录远程主机运行 Pi 时，远程进程无法窥探本机键盘的修饰键状态。

#### Ghostty

Ghostty 配置文件位于 macOS 的 `~/Library/Application Support/com.mitchellh.ghostty/config` 或 Linux 的 `~/.config/ghostty/config`。

- **修复 `Alt+Backspace`**：如果删词快捷键不生效，添加：

```text
keybind = alt+backspace=text:\x1b\x7f
```

- **清理旧版 Claude Code 遗留配置**：如果你以前为旧版 Claude Code 写过下面这行，**请删掉它**：

```text
keybind = shift+enter=text:\n
```

因为它发送的是原始换行符（LF），Pi 无法区分它与 `Ctrl+J`。虽然 Pi 默认把 `Ctrl+J` 也绑定成了换行，让你误以为“还能用”，但它实际上截断了真正的 `Shift+Enter` 事件，连带拖累 Pi 和 tmux 的按键识别。

- **全屏模式下点击超链接**：全屏时链接依然可以点击，但由于 Pi 捕获了鼠标输入，Ghostty 不会显示平时的悬停下划线和 URL 预览。此时按住 `Shift+Command`（macOS）或 `Shift+Ctrl`（Linux）即可呼出 Ghostty 原生链接交互。

#### WezTerm

WezTerm 默认通过 xterm 扩展键上报 `Shift+Enter`。如果你想显式开启 Kitty 键盘协议，在 `~/.wezterm.lua` 中写入：

```lua
local wezterm = require 'wezterm'
local config = wezterm.config_builder()
config.enable_kitty_keyboard = true
return config
```

- **在 macOS 上转发 `Alt+Enter`**：WezTerm 在 macOS 默认把 `Option+Enter` 占去切换全屏了。想把它交还给 Pi 用于追问队列（follow-up），可在 `config.keys` 中添加转发条目。完整的最小可用配置如下：

```lua
local wezterm = require 'wezterm'
local config = wezterm.config_builder()
config.keys = {
  {
    key = 'Enter',
    mods = 'ALT',
    action = wezterm.action.SendString('\x1b[13;3u'),
  },
}
return config
```

- **修复 WSL 下的 CJK 输入法候选框定位**：如果在 WSL 里打中文时候选框不跟着 Pi 的光标走，开启硬件光标即可：

```bash
export PI_HARDWARE_CURSOR=1
pi
```

或者在 Pi 的 `settings.json` 中将 `showHardwareCursor` 设为 `true`。

#### Alacritty

Alacritty 默认能正常上报 `Shift+Enter`。在 macOS 上，`Option+Enter` 可能会被当成普通 `Enter` 发出，把下面几行加到 `~/.config/alacritty/alacritty.toml` 后重启 Alacritty 即可：

```toml
[[keyboard.bindings]]
key = "Enter"
mods = "Alt"
chars = "\u001b[13;3u"
```

#### VS Code 集成终端

**VS Code 1.109.5 及更新版本**已经默认在集成终端里启用了 Kitty 键盘协议，无需配置。

如果仍在使用旧版本，打开用户级 `keybindings.json` 并添加 `Shift+Enter` 转发规则：

```json
{
  "key": "shift+enter",
  "command": "workbench.action.terminal.sendSequence",
  "args": { "text": "\u001b[13;2u" },
  "when": "terminalFocus"
}
```

常见系统下 `keybindings.json` 路径：

- macOS：`~/Library/Application Support/Code/User/keybindings.json`
- Linux：`~/.config/Code/User/keybindings.json`
- Windows：`%APPDATA%\Code\User\keybindings.json`

#### Zed 集成终端

在 Zed 的 `keymap.json` 中为 `Terminal` 上下文添加三条键位转发：

```json
{
  "context": "Terminal",
  "bindings": {
    "shift-enter": ["terminal::SendText", "\u001b[13;2u"],
    "ctrl--": ["terminal::SendText", "\u001b[45;5u"],
    "ctrl-alt-]": ["terminal::SendText", "\u001b[93;7u"]
  }
}
```

#### Windows Terminal

Windows Terminal 默认采用 Pi 的 Windows 与 WSL 快捷键方案（完整键位表见 [第 2 篇：终端日常实战](../pi-02-daily-usage/index.md)）。

- **显式转发 `Shift+Enter`**：原生 Windows 运行 Pi 时，Pi 会检测本机 Shift 键状态来补救；但这个回退在 **WSL 或 SSH 下无效**。如果 `Shift+Enter` 仍然会提交，按 `Ctrl+Shift+,`（或 **Settings > Open JSON file**）打开 Windows Terminal 的 `settings.json`，在 `actions` 数组里加入：

```json
{
  "command": { "action": "sendInput", "input": "\u001b[13;2u" },
  "keys": "shift+enter"
}
```

**完全关闭并重新打开** Windows Terminal，然后进 Pi 验证 `Shift+Enter` 是否正常换行。

- **改用 `Alt+Enter` 触发追问队列**：由于 Windows Terminal 默认把 `Alt+Enter` 绑定给了全屏切换，Pi 在 Windows 与 WSL 下默认改用 `Ctrl+Q` 来排队追问。如果你习惯统一用 `Alt+Enter`，先在 Windows Terminal 里配置转发 `Alt+Enter`，再到 Pi 的 `keybindings.json` 中把 `app.message.followUp` 绑定为 `alt+enter`（详见 [第 2 篇](../pi-02-daily-usage/index.md)）。

#### xfce4-terminal、Terminator 与 IntelliJ IDEA 集成终端

- **xfce4-terminal 与 Terminator**：无法可靠区分带修饰键的 Enter 与普通 `Enter`，`Ctrl+Enter`、`Shift+Enter` 等自定义组合键可能失效。若依赖这些快捷键，建议改用 Kitty、Ghostty、WezTerm、iTerm2、Windows Terminal 或兼容的 Alacritty 版本。
- **IntelliJ IDEA 集成终端**：同样无法可靠区分 `Shift+Enter` 与普通 `Enter`，可直接用 `Ctrl+J` 换行，或在外部现代终端中运行 Pi。如遇输入法候选框不跟随光标，同样可通过开启硬件光标修复：

```bash
export PI_HARDWARE_CURSOR=1
pi
```

### 3.4 手动覆盖终端能力探测

Pi 启动时会自动探测终端是否支持 OSC 8 超链接、内联图片协议以及真彩色（Truecolor）。当你的会话穿过代理、SSH 跳板机或终端复用器时，自动探测可能会失准，此时可以通过环境变量或 `settings.json` 手动覆盖：

| 终端能力 | 环境变量 | `settings.json` 配置项 |
|---|---|---|
| OSC 8 超链接 | `PI_HYPERLINKS=1\|0\|auto` | `terminal.hyperlinks`: `true\|false\|"auto"` |
| 内联图片协议 | `PI_IMAGE_PROTOCOL=kitty\|iterm2\|none\|auto` | `terminal.images`: `"kitty"\|"iterm2"\|false\|"auto"` |
| 真彩色（24-bit） | `PI_TRUE_COLOR=1\|0\|auto` | `terminal.trueColor`: `true\|false\|"auto"` |

覆盖规则与注意事项：

- **优先级**：`settings.json` 配置高于环境变量；未设置或设为 `auto` 时保留自动探测。完整定义见 [第 6 篇：打造专属工作流](../pi-06-customization/index.md)。
- **GNU screen 真彩色特例**：GNU screen（4.7 及以上）只有在 `~/.screenrc` 中显式写了 `truecolor on` 时才会透传真彩色，因此当 `TERM` 以 `screen` 开头时 Pi 默认退回 256 色。如果你已开启该选项，设置 `PI_TRUE_COLOR=1` 即可。
- **切勿强开不支持的能力**：只强制开启**整条终端链路**（本地终端 → 复用器 → 远程终端）都确认支持的特性，否则无法识别的转义序列会导致界面花屏。

### 3.5 Pi 被强杀后的终端急救指南

Pi 运行期间会向终端开启键盘扩展上报、鼠标跟踪和括号粘贴模式（全屏模式下还会切入备用屏幕缓冲区），正常退出时会自动复原。但假如 Pi 遭遇了**非正常强杀**（如 `kill -9`、任务管理器强退、内存溢出 OOM），终端还停留在上报模式里，你一动鼠标或敲键盘，Shell 提示符里就会蹦出 `[<35;12;5M` 或 `[;;;129:3u` 之类的乱码。

> **先治本**：务必排查究竟是谁杀掉了 Pi——留意终端里是否出现 `JavaScript heap out of memory`，或检查是否有外部脚本、IDE 强行终止了进程，并欢迎将线索反馈到 [Pi GitHub Issues](https://github.com/earendil-works/pi/issues)。

**再治标**：仅仅重新打开再退出一次 Pi 并**不足以**彻底重置，请在受损的那个终端窗格里直接执行对应重置指令：

- **bash 或 zsh**：

```bash
printf '\e[<16u\e[=0;1u\e[>4;0m\e[?2004;1000;1002;1003;1004;1006l\e[?7;25h'
```

- **PowerShell**：

```powershell
$e = [char]27; [Console]::Write("$e[<16u$e[=0;1u$e[>4;0m$e[?2004;1000;1002;1003;1004;1006l$e[?7;25h")
```

如果执行后界面上还卡着 Pi 退出前的最后一屏画面（说明困在备用屏幕里了），**仅在这种情况下**再补跑一条退出备用屏幕的指令（正常屏幕下不要乱跑，否则会扰乱 Shell 的行编辑器）：

- bash / zsh：`printf '\e[?1049l'`
- PowerShell：`[Console]::Write("$([char]27)[?1049l")`

**终极偷懒招**：要是那个窗格已经乱码到连命令都敲不进去，直接另开一个标签页启动 Pi，对它说：*“Reset my other terminal tab with the reset sequence from Pi's terminal-setup docs.”*，等它修好后，回到原标签页按一下 `Ctrl+C` 清空输入行即可满血复活。

### 3.6 进阶协议：状态上报（OSC 7501）与会话恢复（OSC 7577）

如果你使用支持现代智能体协议的终端（例如 Rex）或集中式 Agent 仪表盘，Pi 还内置了两条贴心的 OSC 协议：

#### 程序状态协议（Program Status Protocol, OSC 7501）

遵循 [OSC 7501 规范](https://www.superlogical.com/rex/docs/build/program-status)，Pi 会把当前运行状态实时告诉终端，方便标签页图标或状态栏一眼展示“正在干活 / 等你审批 / 已完工 / 报错”：

| 状态值 | 触发时机与上报消息内容 |
|---|---|
| `working` | 智能体正在执行一轮推理/工具调用，或正在进行上下文压缩；消息为会话名。 |
| `blocked` | 正在等待你处理扩展弹窗或登录流程；消息为弹窗标题。 |
| `done` | 一轮执行顺利完成；消息为会话名。 |
| `error` | 执行因不可重试的错误而终止；消息为错误首行。 |
| `idle` | Pi 刚启动，或你主动取消了当前运行。 |

状态报文**绝不包含**你的提示词或模型输出。默认只有终端响应了协议探测后 Pi 才会发送（`tmux` 和 `screen` 不会透传该协议）。你也可以用 `PI_PROGRAM_STATUS=1` 强制跳过探测直接上报，或用 `PI_PROGRAM_STATUS=0` 彻底关闭。

#### 程序恢复协议（Program Resume Protocol, OSC 7577）

遵循 [OSC 7577 规范](https://www.superlogical.com/rex/docs/build/program-resume)，当终端重启时，它可以自动把你之前的 Pi 会话原样拉回来。支持该协议的终端会在环境里注入 `OSC7577_TOKEN`，Pi 仅在检测到此令牌时才启用上报。

Pi 上报的恢复命令包含重启会话所需的完整信息（因为终端重启时不会携带 Pi 原本的进程环境）：会话 ID（若是会话目录外的独立文件，则记文件路径）、非默认情况下的 `--agent-dir` 和 `--session-dir`，以及你启动 Pi 时键入的限制与资源参数（工具集、扩展、Skills、提示词模板、主题、上下文文件、系统提示词、项目信任、`--models` 等），例如 `pi --session <id> -t read,grep`。终端会在会话原本的工作目录里执行该命令；模型、思考等级和会话名由于已保存在会话自身里，因此不会重复拼进命令（你正常退出 Pi 时终端打印的恢复命令也一致，只是去掉了重复参数）。

恢复命令的生命周期管理也很严谨：

- **写入/更新**：启动、恢复、分叉会话时，以及新建会话发出第一条消息后更新；
- **自动清除**：新建会话尚未发消息时、你主动退出时（`Ctrl+D`、连按两次 `Ctrl+C`、`/quit`），以及带启动参数运行 Pi 却切换到别的目录打开会话时（防止相对路径参数指错位置）会自动清除；
- **保留待恢复**：当终端关闭或重启导致 Pi 终止时，命令会被保留，供终端下次自动拉起。

> **安全隔离**：Pi 启动时会立刻把 `OSC7577_TOKEN` 从自身环境变量中移除，防止子 Shell、外部编辑器或扩展子进程越权篡改或伪造恢复命令。

终端只会自动恢复**信任规则放行**的命令。在 Rex 中，由于 Node 会覆写 Rex 检查 `flags` 表所依赖的命令行，目前需要按你实际使用的参数组合及输入顺序逐条声明信任规则。以下为 Rex 的 `init.lua` 示例：

```lua
-- One rule per command: the words after `pi`, as Pi reports them.
local function trust_pi(name, ...)
	rex.set("resume.trust.pi_" .. name, { command = { "pi", ... } })
end

local id = rex.match.uuid
trust_pi("plain", "--session", id)
trust_pi("readonly", "--session", id, "-t", "read,grep,find,ls")
trust_pi("readonly_noext", "--session", id, "-t", "read,grep,find,ls", "--no-extensions")
-- A separate profile set with PI_CODING_AGENT_DIR and PI_CODING_AGENT_SESSION_DIR: absolute paths, before --session
trust_pi("work", "--agent-dir", "/home/you/.pi/work/agent", "--session-dir", "/home/you/.pi/work/agent/sessions", "--session", id)
```

如果某次启动 Pi 时用了规则列表之外的参数组合，终端重启后只会退回成一个普通 Shell，而不会冒险去掉安全参数直接拉起 Pi。

---

## 4. Shell 与命令定制：指定 Bash 路径、前置钩子与启用别名

不少用户疑惑：“明明我在终端里敲 `ll` 和 `gs` 好好的，怎么到了 Pi 里执行 `!ll` 就报错 `command not found`？”

原因很简单：**Pi 每次执行 Bash 命令，都会新拉起一个独立的非交互式（non-interactive）Shell 进程**（默认通过 `bash -c` 调用）。而非交互式 Bash 出于安全和性能考量，默认**不展开别名**，通常也**不会加载**你交互终端里的 `~/.bashrc` 或 `~/.zshrc`。

### 4.1 先分清不同命令分别由哪个 Shell 执行

| 命令来源 | 实际执行的 Shell |
|---|---|
| 模型调用内置 `bash` 工具 | Pi 自动解析出的 Bash 可执行文件 |
| 你在编辑器里输入 `!command` 或 `!!command` | 同一个解析出的 Bash 可执行文件 |
| 模型调用可选的 `powershell` 工具（仅原生 Windows） | PowerShell 7（`pwsh.exe`）或 Windows PowerShell |
| 扩展自行提供或替换了某个 Shell 工具 | 由该扩展内部实现决定 |

不同平台下，Pi 默认寻找 Bash 的顺序略有差别：

- **Unix（macOS / Linux / WSL）**：优先 `/bin/bash` → 其次 `PATH` 中的 `bash` → 都没有则退回到 `sh`。
- **原生 Windows**：优先 `shellPath` 配置 → 其次 Program Files 下的 Git Bash → 其次 `PATH` 中 `git.exe` 所属的 Git Bash → 最后 `PATH` 中的 `bash.exe`（完整 5 步顺序见第 6.2 节）。

### 4.2 指定 Bash 可执行文件（`shellPath`）

如果想让 Pi 固定使用某一个版本的 Bash（例如 macOS 用 Homebrew 装的新版 Bash，或 Windows 上的 Cygwin Bash），在 `~/.pi/agent/settings.json` 里设置 `shellPath`：

```json
{
  "shellPath": "~/.local/bin/bash"
}
```

Windows 下请使用正斜杠，或者按 JSON 规范把反斜杠双写转义：

```json
{
  "shellPath": "C:\\cygwin64\\bin\\bash.exe"
}
```

保存后在 Pi 里运行 `/reload` 即可生效。

### 4.3 在每条 Bash 命令前自动执行初始化（`shellCommandPrefix`）

通过 `shellCommandPrefix`，你可以给**内置 `bash` 工具**以及用户输入的 **`!` / `!!` 命令**统一加上一段前置命令：

```json
{
  "shellCommandPrefix": "export CI=1"
}
```

Pi 会用换行符把这段前缀和待执行的命令拼在一起运行。切记：**每执行一条命令，前置钩子都会重跑一遍**，所以一定要保持轻量、快速，绝不能包含需要人工交互输入的命令。

### 4.4 正确开启 Bash 别名

最干净的做法，是专门建一个纯 Bash 语法的文件来放 Pi 需要的别名，而不是把臃肿的交互式 Shell 配置文件一股脑塞进去。

第一步，创建 `~/.bash_aliases`：

```bash
alias ll='ls -la'
alias gs='git status --short'
```

第二步，在 `~/.pi/agent/settings.json` 中开启别名展开并加载该文件：

```json
{
  "shellCommandPrefix": "shopt -s expand_aliases\nsource ~/.bash_aliases"
}
```

第三步，回到 Pi 执行 `/reload`，然后直接验证：

```text
!ll
```

正常情况下它会输出与 `ls -la` 完全一致的目录清单。

> **避坑提醒**：别名文件**必须使用兼容 Bash 的语法**。千万不要把 `~/.zshrc` 直接 `source` 进 Bash——zsh 特有的选项、函数和 Oh My Zsh 插件在 Bash 里极易报语法错或拖慢每次工具调用。

### 4.5 Shell 配置常见排错

- **前缀对 `!` 生效，但对某个扩展工具不生效**：`shellCommandPrefix` 只作用于 Pi 内置的 Bash 执行链。若某个扩展替换了 `bash` 工具或自己实现了 Shell 操作，它的初始化逻辑由该扩展自行控制，请查阅对应扩展文档。
- **提示 `shopt: not found`**：说明 Pi 退回到了 `sh`，或者你的 `shellPath` 指向了一个非 Bash 的 Shell。先安装 Bash 或把 `shellPath` 指向真正的 Bash 可执行文件，再使用 `shopt` 这类 Bash 专属内建命令。
- **执行任意命令都卡死不动**：检查 `shellCommandPrefix` 中是否不小心引入了等待 stdin 输入或弹窗确认的交互式语句，将其移除。

完整的 Shell 设置项定义可查阅 [第 6 篇：打造专属工作流](../pi-06-customization/index.md)。

---

## 5. 在 tmux 中顺畅运行 Pi

很多开发者离不开 `tmux` 的分屏与断线重连能力。Pi 可以很好地运行在 `tmux` 内部，但默认配置下，`tmux` 会把 `Shift+Enter`、`Ctrl+Enter` 和普通 `Enter` 揉成同一个按键。想要恢复手感，只需按版本打开**扩展按键转发**。

### 5.1 先查你的 tmux 版本

```bash
tmux -V
```

- **tmux 3.5 及以上**：采用推荐的 CSI-u 配置（5.2 节）；
- **tmux 3.2 至 3.4**：采用旧版 `modifyOtherKeys` 配置（5.3 节）；
- **早于 3.2**：建议升级 tmux，或在 tmux 外部运行 Pi，不要指望修改组合键生效。

### 5.2 tmux 3.5 及以上（推荐 CSI-u）

在 `~/.tmux.conf` 中添加两行：

```text
set -g extended-keys on
set -g extended-keys-format csi-u
```

当底层终端没有直接透出 Kitty 键盘协议时，Pi 会主动请求扩展按键上报；而在穿透 `tmux` 转发修饰键这件事上，`csi-u` 是最稳妥的格式。

### 5.3 tmux 3.2 至 3.4

这三个版本支持扩展按键，但还没有 `extended-keys-format csi-u` 选项，因此**只需写入一行**：

```text
set -g extended-keys on
```

Pi 同样兼容这些版本默认使用的 xterm `modifyOtherKeys` 格式。

### 5.4 重启 tmux 服务端并验证

上述配置作用于整个 **tmux 服务端**，仅仅 `source-file` 往往不够保险——最稳妥的方式是关闭全部会话，重启一个新的 tmux 服务。

> **注意先保存工作**：下面命令会终止当前 tmux 服务端管理的所有会话！

```bash
tmux kill-server
tmux
```

在新会话里启动 Pi，逐一核对三项基础手感：

1. `Shift+Enter` 在输入框里插入换行；
2. `Enter` 提交提示词；
3. `Alt+Enter` 在 macOS / Linux 下排队追问（Windows 与 WSL 默认用 `Ctrl+Q`）。

如果按键仍然退化成普通 `Enter`，请先退到 tmux 外面确认你的**外层终端本身**已经配好了扩展按键（回看第 3 节）。

### 5.5 已知问题：tmux 3.6 启动乱码

| 问题现象 | 影响版本 | 解决方案 |
|---|---|---|
| 启动 Pi 时输入框里莫名出现类似 `c0c/0c0c/0c0c` 的文本（详见 [tmux#4749](https://github.com/tmux/tmux/issues/4749)） | `tmux 3.6` | **升级 tmux**。更换 Pi 主题无法解决此问题。 |

---

## 6. Windows 全攻略：原生 Git Bash、PowerShell 工具还是 WSL？

在 Windows 上运行 Pi，一共有三条清晰路线：**原生 Windows + Git Bash**、**原生 Windows + PowerShell 工具**，以及 **WSL（Windows Subsystem for Linux）**。安装与账号登录步骤与主线一致（见 [第 1 篇：初识 Pi](../pi-01-quickstart/index.md)），这里聚焦如何选环境、选终端和避开 Windows 控制台底层的暗坑。

### 6.1 三种运行环境怎么选？

| 运行环境 | 命令执行底座 | 最适合的使用场景 |
|---|---|---|
| **原生 Windows + Git Bash** | 内置 `bash` 工具和 `!` 命令均使用 Git Bash | 你的代码仓库、SDK 和日常开发工具主要装在 Windows 本机 |
| **原生 Windows + `powershell` 工具** | 模型调用走 PowerShell；`!` 命令仍保留给 Bash | 任务强依赖 PowerShell 模块或 Windows 原生管理命令 |
| **WSL** | 全部走所选 WSL 发行版里的 Linux Bash 与工具链 | 你的项目文件和编译工具原本就全在 Linux / WSL 里 |

### 6.2 原生 Windows 使用 Git Bash

对大多数原生 Windows 用户，安装 [Git for Windows](https://git-scm.com/download/win) 就够用了。

Pi 在原生 Windows 上查找 Bash 的严格顺序如下：

1. `~/.pi/agent/settings.json` 中的 `shellPath`
2. `%ProgramFiles%\Git\bin\bash.exe`
3. `%ProgramFiles(x86)%\Git\bin\bash.exe`
4. `PATH` 中 `git.exe` 所属 Git for Windows 安装目录自带的 Git Bash，无论装在哪个盘（需 Git 2.47 及以上）
5. `PATH` 中任意名为 `bash.exe` 的程序（包括 Cygwin、MSYS2 或旧版 WSL Bash）

启动 Pi 后输入下面这句验证 Shell 是否通畅：

```text
!printf 'Bash is working\n'
```

如果 Pi 找不到任何 Bash，它会把排查过的所有路径列出来提示你。届时安装 Git for Windows、把 Bash 加入 `PATH`，或在 `settings.json` 里通过 `shellPath` 手动指定路径即可（JSON 里每个反斜杠必须写成 `\\`，例如 `"shellPath": "C:\\cygwin64\\bin\\bash.exe"`）。

### 6.3 让模型改用 PowerShell 工具

如果你的工作流更贴近 Windows 运维或 .NET/PowerShell 生态，可以让模型直接调用可选的 `powershell` 工具。该工具优先使用 PowerShell 7（`pwsh.exe`），找不到时再回退到 Windows PowerShell，启动参数固定为：

```text
-NoProfile -NonInteractive -ExecutionPolicy Bypass
```

（若公司域策略由管理员强制锁死了执行策略，管理员策略仍具有更高优先级。）

PowerShell 的 4 步自动探测顺序：

1. `PATH` 中的 `pwsh.exe`
2. `%ProgramFiles%\PowerShell\7\pwsh.exe`
3. `PATH` 中的 `powershell.exe`
4. `%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe`

在 `~/.pi/agent/settings.json` 里用 `powershell` 替换面向模型的 `bash` 工具：

```json
{
  "defaultTools": ["read", "powershell", "edit", "write"]
}
```

如果你此前已经配置了其他默认工具、只想做增量替换，也可以直接写：

```json
{
  "defaultTools": ["-bash", "+powershell"]
}
```

重启 Pi 后，让它试跑一条无害的 PowerShell 命令即可验证。请记住两个边界：

- 你自己在输入框敲的 **`!` 和 `!!` 命令仍然走 Bash**，不受 `defaultTools` 影响；
- `powershell` 工具**仅在 Pi 以原生 Windows 进程运行时可用**，在 WSL 中不可用。

更多工具组合写法详见 [第 6 篇：打造专属工作流](../pi-06-customization/index.md)。

### 6.4 WSL 专项提示

在 WSL 中运行 Pi 时，有两个底层行为需要心里有数：

- **盘符挂载根路径限制**：Windows 侧的 WSL 路径转换以及 WSL 内额外的 Git 分支轮询，只识别默认的 `/mnt/<drive>` 格式，**不识别**自定义挂载根目录。
- **旧版 WSL `bash.exe` 启动器**：如果你从原生 Windows 侧经由旧版 WSL `bash.exe` 调用命令，Pi 会改用标准输入（stdin）投递脚本，从而规避老启动器的命令行引号转义 Bug。

### 6.5 Windows 终端选型与 conhost 已知雷区

在 Windows 上，终端程序运行 Pi 时都要经过一层控制台宿主（**conhost**）。有些现代终端自带了最新版 conhost，而另一些则依赖 Windows 系统内置的老旧 conhost——偏偏老旧 conhost 存在几处尚未回迁到系统的已知缺陷。

因此我们强烈推荐 **[Windows Terminal](https://aka.ms/terminal)**：它始终随包附带最新 conhost，也是 Pi 测试最充分的 Windows 终端（别忘了按第 3.3 节给它配好 `Shift+Enter` 转发）。

以下是截至 **2026 年 10 月** 的 Windows 终端兼容性实测清单：

| 终端 | 所用 Conhost | 兼容状态 |
|---|---|---|
| [Windows Terminal](https://aka.ms/terminal) | 内置打包，最新版本 | **强烈推荐** |
| [VS Code](https://code.visualstudio.com)、[Tabby](https://tabby.sh)、[WezTerm](https://wezterm.org) nightly | 内置打包，最新版本 | 正常可用 |
| [Alacritty](https://alacritty.org) | 系统内置（除非把 Windows Terminal 目录下的 `conpty.dll` 和 `OpenConsole.exe` 复制到 `alacritty.exe` 同级目录） | 仅补齐这两个文件后正常 |
| WezTerm `20240203` 及更早版本 | 内置打包，旧版本 | 存在已知问题 |
| 经典控制台（脱离 WT 直接开的 `cmd.exe` / PowerShell）、mintty（Git Bash 窗口）、ConEmu、Cmder、[Hyper](https://hyper.is)、Windows OpenSSH | 系统内置旧版 | 存在已知问题 |

下面 4 个坑都源自旧版 conhost（微软已在开源代码里修复，但尚未公布何时推送到 Windows 系统自带版本）：

| 已知问题现象 | 受影响环境 | 缓解与规避方案 |
|---|---|---|
| 从全屏模式切回常规模式，或在全屏下按 `Ctrl+G` 打开外部编辑器时会话直接崩溃（[#9186](https://github.com/earendil-works/pi/issues/9186)、[microsoft/terminal#17515](https://github.com/microsoft/terminal/issues/17515)） | 系统内置旧版 conhost | 换用自带新版 conhost 的终端，或启动 Pi 时加上 `--tui-mode regular` |
| 输入框里出现类似 `;0;rgb:0000/0000/0000` 的乱码，且收到响铃符（BEL）会意外拉起外部编辑器（[#10256](https://github.com/earendil-works/pi/issues/10256)） | 套在另一层终端后的系统内置 conhost（如 mintty、Windows OpenSSH） | 换用自带新版 conhost 的终端 |
| 输入框里莫名出现 `79`、`55` 之类的数字碎片（[#10717](https://github.com/earendil-works/pi/issues/10717)） | WezTerm `20240203` | 升级到 WezTerm nightly |
| 常规模式下，每敲一个按键输入框就另起一行重绘（[#6300](https://github.com/earendil-works/pi/issues/6300)） | 系统内置旧版 conhost、经典控制台 | 使用默认的全屏模式，或换用自带新版 conhost 的终端 |

---

## 7. 把 Pi 装进口袋：Android Termux 实战

通勤路上或者沙发上，想随手看一眼仓库、让 AI 写个脚本？通过 Android 端的 Linux 终端环境 [Termux](https://termux.dev/)，你可以直接把完整版 Pi 装进手机里。

先了解清楚移动端的能力边界：**文本输入、文件读写工具和 Shell 命令全部原生支持**；安装 Termux:API 后，Pi 还能直接读写 Android 系统剪贴板的**纯文本**；唯一限制是**暂不支持粘贴剪贴板图片**。

### 7.1 准备工作与 5 步安装

1. 从 [GitHub Releases 或 F-Droid](https://github.com/termux/termux-app#installation) 安装 Termux。**切勿安装 Google Play 上已停止维护的旧版！**
2. [Termux:API](https://github.com/termux/termux-api#installation) 属于可选项——只有当你需要 Pi 读写 Android 剪贴板文本，或者想在 Shell 命令中调用手机硬件/系统 API 时才需安装（务必从与 Termux **相同的分发渠道**安装，保证签名一致）。

打开 Termux，依次执行 5 条命令即可完成部署：

```bash
# 1. 更新 Termux 软件包索引与已装组件
pkg update && pkg upgrade

# 2. 安装 Node.js 与 Git
pkg install nodejs git

# 3. 安装 Pi（注意加上 --ignore-scripts）
npm install -g --ignore-scripts @earendil-works/pi-coding-agent

# 4. 验证安装
pi --version

# 5. 进入工作目录并启动 Pi
cd /path/to/working-folder
pi
```

接下来只需按 [第 1 篇：初识 Pi](../pi-01-quickstart/index.md) 的步骤登录或选定模型，就能在手机上指挥智能体干活了。

### 7.2 授权访问 Android 共享存储

默认情况下，Termux 被隔离在自己的沙盒内，无法触碰手机的公共存储目录。确实需要访问手机文件时，运行一次授权命令：

```bash
termux-setup-storage
```

在系统弹窗里点击允许后，Android 共享存储会挂载在 `/storage/emulated/0`，同时 Termux 也会在 `~/storage/` 下建立便捷软链接。

> **最小权限提醒**：只有在任务确实需要读写公共目录时才授予此权限——Pi 以及它调用的 Shell 工具会继承与 Termux 进程完全相同的存储访问权限。

### 7.3 打通 Android 剪贴板

Pi 在 Termux 中会自动调用 `termux-clipboard-set` 复制文本，并调用 `termux-clipboard-get` 响应粘贴快捷键；你和模型执行的 Shell 命令也可以直接调用这两个工具。

装好 Termux:API 安卓客户端后，在 Termux 里安装对应的命令行包：

```bash
pkg install termux-api
```

用两条命令验证集成是否畅通：

```bash
printf 'Pi clipboard test' | termux-clipboard-set
termux-clipboard-get
```

若第二条命令原样打印出 `Pi clipboard test`，说明剪贴板链路已打通。再次提醒，Termux 剪贴板 API 仅支持纯文本，Pi 的粘贴快捷键会将文本插入输入框，但无法粘贴剪贴板图片。

### 7.4 给手机端的 Pi 写一份专属 `AGENTS.md`

Pi 虽然能自动识别自己跑在 Termux 里，但它不知道你希望它怎样与 Android 系统打交道。你可以在 `~/.pi/agent/AGENTS.md` 中只写入与你工作相关的环境约定：

```markdown
# Termux environment

- Pi runs in Termux on Android.
- Shared Android storage is under `/storage/emulated/0`.
- Open URLs with `termux-open-url "https://example.com"`.
- Open files with `termux-open <path>`.
- Do not access shared storage unless the task requires it.
```

如果正处于活跃会话中，改完后运行 `/reload` 让规则立刻生效。

### 7.5 Termux 常见排错

- **剪贴板复制/粘贴失败**：核对两个组件是否齐全——① 与 Termux 来自同一安装源（同为 F-Droid 或同为 GitHub）的 **Termux:API 安卓 App**；② Termux 内已执行 `pkg install termux-api`。先退出 Pi 在 Shell 里直接跑上面的 `termux-clipboard-set` / `termux-clipboard-get` 测试，确保外部正常后再回到 Pi 重试。
- **访问共享存储提示 Permission denied**：重新运行 `termux-setup-storage`，在 Android 权限弹窗中点击允许，再重试访问 `~/storage/` 或 `/storage/emulated/0`。
- **装完提示 `pi: command not found`**：重开一个全新的 Termux Shell，运行下面两条命令排查全局 npm 可执行目录是否位于 `PATH` 中，若包确实丢失则重新执行安装：

```bash
npm prefix -g
command -v pi
```

---

## 动手试一试

挑出与你当前主力设备最贴合的 2～3 个小实验，花 5 分钟亲手验证一遍：

1. **验证本地 `llama.cpp` 路由器闭环**：
   - 安装并运行 `llama serve`（注意不带 `-m`），在另一终端执行 `curl http://127.0.0.1:9931/health` 确认返回正常；
   - 启动 Pi，运行 `/login llama.cpp` 接入默认地址 `http://127.0.0.1:9931`，执行 `/llama` 体验模型加载、卸载与来源标签排序；
   - 选中一个支持推理的本地模型，运行 `/thinking` 观察其自动识别出的思考档位。
2. **给 Pi 注入你的常用 Bash 别名**：
   - 创建 `~/.bash_aliases` 并写入一条 `alias gs='git status --short'`；
   - 在 `~/.pi/agent/settings.json` 添加 `"shellCommandPrefix": "shopt -s expand_aliases\nsource ~/.bash_aliases"`；
   - 进入 Pi 输入 `/reload`，再运行 `!gs`，确认输出与直接在终端中一致。
3. **一次到位验完你的终端与平台手感**：
   - 在主力终端（以及 `tmux` 内部）启动 Pi，依次测试：`Shift+Enter` 是否换行、`Enter` 是否提交、`Alt+Enter`（Windows/WSL 为 `Ctrl+Q`）是否排队追问；
   - Windows 用户顺手在 Pi 中运行 `!printf 'Bash is working\n'` 检验 Git Bash 链路；Android Termux 用户则可运行 `printf 'ok' | termux-clipboard-set && termux-clipboard-get` 检验剪贴板联通性。

---

## 小结与下一步

到这里，Pi 已经彻底摆脱了“只能连云端、只能挑特定终端”的束缚：

- 在算力层面，你可以通过 `llama.cpp` 路由模式动态管理本地 GGUF 模型、借用 NVIDIA RTX 官方配方压榨显卡性能，甚至让本地模型承担 `choice` / `bool` / `score` 结构化分类决策；
- 在座舱层面，从 Ghostty / WezTerm / Windows Terminal 的键盘协议，到非交互式 Bash 别名、`tmux` 扩展键，再到 Windows conhost 选型和 Android Termux 口袋终端，所有跨端磨合问题都有了明确落地的解法。

硬件和运行环境全部就绪后，下一步就该打造真正契合你个人与团队习惯的**专属工作流**了——下一篇我们将深入 Pi 的分层配置体系、Prompt 模板、Skills 技能按需加载、主题定制以及完整的设置项与环境变量速查手册。

---

**系列导航**：[← 上一篇：第 4 篇 安全防线与容器隔离](../pi-04-security-isolation/index.md) · [返回第 1 篇：系列总路线图](../pi-01-quickstart/index.md) · [下一篇：第 6 篇 打造专属工作流 →](../pi-06-customization/index.md)
