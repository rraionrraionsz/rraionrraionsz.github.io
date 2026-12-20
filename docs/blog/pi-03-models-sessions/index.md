---
title: Pi 指南 03：模型、Provider 认证与树状会话管理
description: 全面掌握 Pi 的大模型接入、主流 Provider 与订阅制认证、models.json 深度兼容配置，以及树状会话分支与上下文压缩实战。
section: 博客
cover: covers/pi-03-models-sessions.webp
order: 3
updated: "2026-12-20"
in_collection: pi-guide
stage: 入门实战
---

# Pi 指南 03：模型、Provider 认证与树状会话管理

2026 年 12 月 20 日 · Rraion · 《Pi 终端 AI 智能体完全指南》第 3 / 12 篇

> **本篇定位**：系统掌握 Pi 的模型选择与多源认证、35+ 主流 Provider 与 10 大订阅制接入、`models.json` 全量配置与兼容开关参考，以及树状会话分支、上下文压缩与导出分享。
>
> **对应官方文档**：[Choose a Model](https://docs.pi.dev/latest/models) · [Providers](https://docs.pi.dev/latest/providers) · [Subscriptions](https://docs.pi.dev/latest/subscriptions) · [Models Configuration](https://docs.pi.dev/latest/models-configuration) · [Sessions and Context](https://docs.pi.dev/latest/sessions)
>
> **系列导航**：上一篇 [第 2 篇：终端日常实战](../pi-02-daily-usage/index.md) · 总目录 [第 1 篇：初识 Pi](../pi-01-quickstart/index.md) · 下一篇 [第 4 篇：安全防线与容器隔离](../pi-04-security-isolation/index.md)

## 本篇导读

如果把 Pi 看作一辆在代码世界里飞驰的模块化跑车，那么前两篇我们已经学会了发动车辆和熟练打方向盘；而这一篇要讲的，则是跑车最核心的两套系统：**动力总成（模型与认证）**与**行车黑匣子（树状会话与上下文）**。

- **模型与 Provider 就像发动机与供油系统**：你既可以用官方加油站按升付费（API Key），也可以直接刷自己已经办好的会员月卡（ChatGPT、GitHub Copilot、Google AI Ultra 等订阅制），甚至在自家车库接上私有电站（`llama.cpp`、Ollama、vLLM 等本地模型）。Pi 把这些路径统一在一套清晰的认证链路与 `models.json` 配置协议里，让你几秒钟就能无缝换引擎。
- **树状会话就像带“时光机”和“平行宇宙存档”的行车记录仪**：普通聊天软件是一条单行道，走岔了只能从头再来或忍受满屏废话污染上下文；而 Pi 把每段对话存成一棵树。你可以在任意历史节点原地分叉（`/tree`）、切出独立新任务（`/fork`）、拷贝当前状态（`/clone`），或者在对话变长时一键把旧路浓缩成精炼摘要（`/compact`），同时完整保留原始记录不丢失。

学完本篇，你将掌握：

1. 根据手头的资源（订阅、API Key、本地模型、自建网关）选择最合适的接入路径，并理清 Pi 的认证优先级。
2. 熟练使用 `/login`、环境变量、密码管理器 `!command` 完成主流云厂商、聚合网关与订阅制账号的接入。
3. 将 `models.json` 当作趁手的调校工具箱：配置兼容端点、代理转发、图像缩放、提示词缓存、思考等级映射、采样参数及全量 `compat` 兼容开关。
4. 借助 `codemode` 调用非对话式的**决策模型（Decision Models）**与**图像模型（Image Models）**。
5. 用好树状会话、工作目录绑定、自动/手动压缩、会话导出分享与 `/bug` 诊断上报。

---

## 一、选对接入路径：Pi 连接大模型的五种方式

对于 Pi 已经内置的 Provider，最省心的起步动作永远只有两步：运行 `/login` 完成登录，再用 `/model` 选好模型。只有在 Pi 尚未内置你要连接的端点或需要定制参数时，才需要动用 `models.json` 或 Provider 扩展。

### 1. 五种场景对应表

| 你手头有什么 | 推荐接入方式 | 延伸阅读 |
|---|---|---|
| 已付费的受支持订阅套餐（如 ChatGPT、Copilot、Google AI Ultra） | 通过 `/login` 账号登录或填入套餐专属 Key | 见下文「三、订阅制账号接入」 |
| 主流模型服务商的 API Key | 通过 `/login` 存入本地，或设置对应环境变量 | 见下文「二、Provider 认证实战」 |
| 本地 GGUF 权重文件 | 直接对接 `llama.cpp` 路由器（`/llama` 管理、`/model` 选用） | [第 5 篇：本地大模型与全平台运行](../pi-05-local-platforms/index.md) |
| OpenAI、Anthropic 或 Google 协议兼容端点（Ollama、LM Studio、vLLM、SGLang、代理网关等） | 在 `models.json` 中声明自定义 Provider 或覆盖 `baseUrl` | 见下文「四、玩转 `models.json`」 |
| 拥有私有协议、特殊流式格式或独特认证流的服务商 | 安装或编写 Provider 扩展 | [第 9 篇：扩展进阶](../pi-09-extensions-advanced/index.md) |

想要查看当前所有内置 Provider、模型 ID、能力特性、上下文上限与定价，可以随时浏览官方模型目录 [pi.dev/models](https://pi.dev/models)。Pi 启动时会加载随程序打包的内置目录，并在联网时从 `pi.dev` 叠加拉取最新目录数据；拉取下来的缓存支持完全离线使用。如果想立刻强制刷新本地目录，运行：

```bash
pi update --models
```

### 2. 认证机制与凭据优先级

当你同时配置了多种凭据来源（例如系统环境变量里写着公司的 Key，同时 `auth.json` 里又登录了个人账号），Pi 会严格按照**从高到低**的顺序决定最终使用哪一份凭据：

1. **运行时参数 `--api-key`**：单次启动临时传入，优先级最高。
2. **`auth.json` 中保存的凭据**：由 `/login` 写入（或手动编辑），位于 Agent 配置目录（默认 `~/.pi/agent/auth.json`，目录结构详见 [第 6 篇：配置体系](../pi-06-customization/index.md)）。
3. **`models.json` 中的 `apiKey` 字段**：面向自定义或覆写 Provider 配置的密钥。
4. **Provider 专属环境变量或隐式云凭据（Ambient Cloud Credentials）**：如 `ANTHROPIC_API_KEY`、AWS IAM Profile/IRSA、Google ADC 等，非常适合 CI/CD 或不希望把密钥落盘的环境。

> **注**：通过扩展注册的自定义 Provider 可以定义完全独立的认证解析逻辑。

![Pi 模型接入四种路径与认证优先级链路图](fig-model-connections.svg)
*点击图片可放大查看细节*

> **安全提醒**：`auth.json` 以及你配置的动态密钥读取命令属于高度敏感信息，务必保持私有，切勿提交到 Git 仓库。此外，一旦你信任了某个项目目录，其中的项目级配置与扩展都将在 Pi 进程内部运行。加载来自陌生目录的配置前，请务必先阅读 [第 4 篇：安全防线与容器隔离](../pi-04-security-isolation/index.md)。

### 3. 模型选择、思考等级与快捷轮换

完成认证后，日常切换模型与推理深度主要依赖四个高频操作：

- **`/model` 搜索并切换模型**：选择器只会列出**已具备可用认证**的 Provider 下的模型。在列表中选中某个模型后按下 `Ctrl+S`，即可把它保存为**新会话的默认模型**。
- **`/thinking` 调整思考等级**：为当前模型选择推理思考强度（例如 `off`、`minimal`、`low`、`medium`、`high`，以及部分模型显式开启的 `xhigh`、`max`）。Pi 会自动把选项收敛到当前模型实际支持的等级范围内；同样可以按 `Ctrl+S` 将该等级保存为启动默认值。
- **`Ctrl+P` 与 `/scoped-models` 模型快速轮换**：直接按 `Ctrl+P` 可以在可用模型间循环切换。如果可用模型太多，可以运行 `/scoped-models` 圈定你常切的那两三个主力模型（例如“快模型 + 强推理模型”）并保存，或在 `settings.json` 中通过匹配模式配置轮换范围（参见 [第 6 篇：配置体系](../pi-06-customization/index.md)）。
- **会话级状态独立记忆**：你在某个会话中途切换的模型和思考等级，都会被记录在该会话文件里。以后恢复该会话时，Pi 会自动还原当时使用的模型与思考等级，而**不会**污染你新开会话的全局默认设置。

---

## 二、Provider 认证实战：交互登录、环境变量与密码管理器

大多数云端模型服务商都支持两种认证方式之一（或两者皆支持）：

- **OAuth 交互式登录**：通过浏览器跳转或设备授权码完成登录。
- **API Key 认证**：填入服务商控制台签发的密钥。

此外，Amazon Bedrock 和 Google Vertex AI 还支持直接复用云环境的隐式凭据（Ambient Cloud Credentials）。想知道某家 Provider 具体支持哪几种方式，直接运行 `/login [provider]` 即可查看。

### 1. 交互式登录 `/login` 与退出 `/logout`

运行 `/login` 并选中目标 Provider，Pi 会引导你走完 OAuth 或 API Key 录入流程，并将凭据持久化到 `auth.json`。

- **远程 / 无头（Headless）服务器场景**：在 SSH 远程主机或容器内执行 OAuth 登录时，浏览器回调地址可能无法直连本地的 Pi 进程。此时只需要把 Pi 给出的登录链接复制到任意一台带浏览器的设备上打开并完成授权，然后将浏览器最终跳转后的完整回调 URL（或页面上显示的授权码）粘贴回 Pi 终端即可完成闭环。
- **退出登录 `/logout`**：运行 `/logout` 并选择 Provider 会从本地 `auth.json` 中删除该项凭据。注意：`/logout` **不会**取消当前 Shell 的环境变量，**不会**修改 `models.json`，也**不会**在服务商侧吊销令牌或密钥；如需彻底撤销授权，请前往服务商账号后台操作。

### 2. 环境变量 API Key 全量速查表

在 CI 流水线、临时沙箱或任何不希望把密钥写入磁盘的场景下，只需在启动 Pi 之前导出对应的环境变量即可：

```bash
export ANTHROPIC_API_KEY=sk-ant-...
pi
```

下表汇总了 Pi 内置支持单一主 API Key 环境变量的全部 Provider（需要多字段或云环境凭据的服务商见下一节）：

| Provider | 环境变量 |
|---|---|
| Anthropic | `ANTHROPIC_API_KEY` |
| Ant Ling | `ANT_LING_API_KEY` |
| OpenAI | `OPENAI_API_KEY` |
| DeepSeek | `DEEPSEEK_API_KEY` |
| NVIDIA NIM | `NVIDIA_API_KEY` |
| Google Gemini | `GEMINI_API_KEY` |
| GitHub Copilot | `COPILOT_GITHUB_TOKEN` |
| Mistral | `MISTRAL_API_KEY` |
| Groq | `GROQ_API_KEY` |
| Cerebras | `CEREBRAS_API_KEY` |
| xAI | `XAI_API_KEY` |
| OpenRouter | `OPENROUTER_API_KEY` |
| Vercel AI Gateway | `AI_GATEWAY_API_KEY` |
| ZAI Coding Plan (Global) | `ZAI_API_KEY` |
| ZAI Coding Plan (China) | `ZAI_CODING_CN_API_KEY` |
| OpenCode Zen and Go | `OPENCODE_API_KEY` |
| Radius | `RADIUS_API_KEY` |
| TypeSafe（决策模型） | `TYPESAFE_API_KEY` |
| Hugging Face | `HF_TOKEN` |
| Fireworks | `FIREWORKS_API_KEY` |
| Together AI | `TOGETHER_API_KEY` |
| Baseten | `BASETEN_API_KEY` |
| Kimi For Coding | `KIMI_API_KEY` |
| Meta | `META_API_KEY` |
| MiniMax | `MINIMAX_API_KEY` |
| MiniMax (China) | `MINIMAX_CN_API_KEY` |
| Moonshot AI (Global and China) | `MOONSHOT_API_KEY` |
| Qwen Token Plan Team | `QWEN_TOKEN_PLAN_TEAM_API_KEY` |
| Qwen Token Plan Team (China) | `QWEN_TOKEN_PLAN_TEAM_CN_API_KEY` |
| Qwen Token Plan Individual | `QWEN_TOKEN_PLAN_INDIVIDUAL_API_KEY` |
| Qwen Token Plan Individual (China) | `QWEN_TOKEN_PLAN_INDIVIDUAL_CN_API_KEY` |
| Xiaomi MiMo | `XIAOMI_API_KEY` |
| Xiaomi MiMo Token Plan (China) | `XIAOMI_TOKEN_PLAN_CN_API_KEY` |
| Xiaomi MiMo Token Plan (Amsterdam) | `XIAOMI_TOKEN_PLAN_AMS_API_KEY` |
| Xiaomi MiMo Token Plan (Singapore) | `XIAOMI_TOKEN_PLAN_SGP_API_KEY` |

#### Anthropic 额外认证方式与 Workload Identity Federation

除了常规的 `ANTHROPIC_API_KEY`，Anthropic Provider 还支持：

- `ANTHROPIC_OAUTH_TOKEN`：识别为 API 凭据。
- `ANTHROPIC_AUTH_TOKEN`：识别为 Bearer Token 认证。
- **工作负载身份联合（Workload Identity Federation）**：当未设置任何 API Key 或 Token，但同时设置了 `ANTHROPIC_FEDERATION_RULE_ID`、`ANTHROPIC_ORGANIZATION_ID` 和 `ANTHROPIC_IDENTITY_TOKEN_FILE` 时，Anthropic SDK 会自动读取身份令牌文件并换取短期访问令牌，且自行负责刷新（刷新时会重新读取该令牌文件，因此长会话期间请确保外部机制持续更新该文件）。如果同时设置了 `ANTHROPIC_SERVICE_ACCOUNT_ID` 和 `ANTHROPIC_WORKSPACE_ID`，Pi 也会原样透传。

### 3. 通过命令动态读取密钥（对接密码管理器）

如果你不想让明文 API Key 出现在磁盘上的 `auth.json` 里，可以把 `auth.json` 中的 `key` 设为一条以 `!` 开头的 Shell 命令（例如对接 macOS 钥匙串、1Password CLI、Bitwarden CLI 或 `pass`）：

```json
{
  "anthropic": {
    "type": "api_key",
    "key": "!security find-generic-password -ws 'anthropic'"
  }
}
```

- **执行与缓存机制**：Pi 会在首次需要该密钥时执行这条命令，并将其标准输出**缓存于整个进程生命周期内**（注意区分：下文 `models.json` 里的 `!command` 则是在每次请求时执行且**不缓存**）。
- **解析失败如何处理**：如果命令输出为空、执行超时或返回非零退出码，该密钥会被标记为未解析，`/login` 界面中该 Provider 会显示 `stored key did not resolve`。待你解锁密码管理器或修好命令后，只需在 `/login` 中重新录入相同的 `!command` 或重启 Pi 即可重试。

### 4. 主流与云平台 Provider 专属配置

部分服务商需要除 API Key 之外的附加信息（如账户 ID、网关 ID、部署映射或云平台凭据）。

先记住一个非常实用的通用技巧：在 `auth.json` 里保存的 `api_key` 类型凭据，可以附带一个 `env` 对象；其中声明的键值对会**优先于进程环境变量**生效，方便把配套 ID 集中托管在一起：

```json
{
  "cloudflare-workers-ai": {
    "type": "api_key",
    "key": "...",
    "env": {
      "CLOUDFLARE_ACCOUNT_ID": "account-id"
    }
  }
}
```

下面逐一展开各专属 Provider 的配置要点：

#### Radius

Radius 是由 Pi 背后团队 Earendil Works 专为 Pi 打造的配套服务（详见 [radius.earendil.com](https://radius.earendil.com)，目前处于早期 Alpha 阶段快速演进中），提供带组织级管控与分析能力的可定制 AI 网关，以及用于分享 Pi 成果的 Artifact 托管。

- 运行 `/login radius` 即可接入，完成后其模型会像普通 Provider 一样出现在 `/model` 中。
- Radius 还提供了专属 MCP 服务器，允许你直接让 Pi 帮你管理 Radius（MCP 接入见 [第 7 篇：Pi 包管理与 MCP 服务器实战](../pi-07-packages-mcp/index.md)）。
- 认证后会拉取网关目录并缓存刷新后的模型元数据，支持后续离线启动。如果你在 `models.json` 里配置了自定义 Radius 网关，它会使用该网关自身的目录，而不会继承公共的 `radius.pi.dev` 目录。

#### OpenRouter

使用 `/login openrouter` 或 `OPENROUTER_API_KEY` 完成认证。

- **按 Key 精准过滤模型**：配置好密钥后，Pi 会调用 OpenRouter 的 `/models/user` 接口，仅列出当前密钥实际有权使用的聊天模型，并同步该密钥下的上下文窗口、最大输出与价格（自动反映你在 OpenRouter 控制台设定的护栏与供应商限制）。注意：图像模型与决策模型不受此过滤影响。
- **刷新与离线策略**：Pi 会在交互模式启动后台、打开 `/model`、完成 `/login` 以及运行 `pi update --models` 时刷新这份列表，并把最新结果持久化用于离线模式、`pi -p` 批处理和 RPC 模式。如果你绕过 `/login` 直接更换了环境变量里的 Key，Pi 会暂时沿用旧 Key 的列表直到下一次刷新触发。
- **区域端点与代理回退**：OpenRouter 的区域端点会将模型限定在对应区域内，可在 `models.json` 中改写 `baseUrl` 来指定：

```json
{
  "providers": {
    "openrouter": { "baseUrl": "https://us.openrouter.ai/api/v1" }
  }
}
```

如果自定义 `baseUrl`（例如中转代理）在 `/models/user` 上拒绝了密钥或根本未实现该接口，Pi 会优雅降级并列出全部 OpenRouter 模型。

#### Azure OpenAI（与 Microsoft Foundry）

Azure 的 Provider ID 为 `azure`（旧版本曾命名为 `azure-openai-responses`）。在 `auth.json`、`models.json`、`settings.json` 以及命令行参数（如 `--model azure/gpt-5.4`）中均统一使用 `azure`。

- **双接口路由**：`azure` Provider 会通过 Responses API 调用 OpenAI 模型，通过 Chat Completions 调用 Microsoft Foundry 模型（如 `azure/deepseek-v4-pro`）。
- **基础环境变量**：需要设置 API Key，再搭配 Base URL 或资源名二选一：

```bash
export AZURE_OPENAI_API_KEY=...
export AZURE_OPENAI_BASE_URL=https://your-resource.ai.azure.com
# 或者使用资源名：
export AZURE_OPENAI_RESOURCE_NAME=your-resource
```

指向 `ai.azure.com`、`cognitiveservices.azure.com` 或 `openai.azure.com` 的资源根 URL 会被 Pi 自动规范化到正确的 OpenAI API 路径。

- **部署名映射与 API 版本**：默认情况下 Pi 直接拿模型 ID 作为 Azure 部署名。如果控制台里的部署名与模型 ID 不一致，用 `AZURE_OPENAI_DEPLOYMENT_NAME_MAP` 映射；如需覆盖 OpenAI 模型的 API 版本（默认 `v1`），设置 `AZURE_OPENAI_API_VERSION`：

```bash
export AZURE_OPENAI_DEPLOYMENT_NAME_MAP=gpt-5.4=my-gpt-deployment,deepseek-v4-pro=my-deepseek
export AZURE_OPENAI_API_VERSION=v1
```

- **添加未内置的 Foundry 模型**：在 `models.json` 的 `azure` 下声明，并设置 `api: "openai-completions"`。自定义模型需要填写 `baseUrl`（如果同时设置了 `AZURE_OPENAI_BASE_URL` 或 `AZURE_OPENAI_RESOURCE_NAME`，环境变量优先级更高）：

```json
{
  "providers": {
    "azure": {
      "baseUrl": "https://your-resource.services.ai.azure.com",
      "models": [
        { "id": "your-deployment", "api": "openai-completions" }
      ]
    }
  }
}
```

#### Amazon Bedrock

Bedrock 同时支持 Bearer Token 与多种标准 AWS 隐式凭据来源：

```bash
# 方式 1：使用已配置的 AWS 命名 Profile
export AWS_PROFILE=your-profile

# 方式 2：使用 IAM 访问密钥（临时凭据需附带 SESSION_TOKEN）
export AWS_ACCESS_KEY_ID=AKIA...
export AWS_SECRET_ACCESS_KEY=...
export AWS_SESSION_TOKEN=...

# 方式 3：使用 Bedrock Bearer Token
export AWS_BEARER_TOKEN_BEDROCK=...

# 区域（当 Profile 或 AWS SDK 未指定时必填；同样支持 AWS_DEFAULT_REGION）
export AWS_REGION=us-west-2
```

在容器或 Kubernetes 环境中，Pi 同样原生支持通过标准环境变量 `AWS_CONTAINER_CREDENTIALS_*`（ECS 任务凭据）与 `AWS_WEB_IDENTITY_TOKEN_FILE`（EKS IRSA）自动获取凭据。

#### Cloudflare AI Gateway

需要同时提供 Token、Account ID 与 Gateway ID（后两者也可写入 `auth.json` 的 `env` 对象中）：

```bash
export CLOUDFLARE_API_KEY=...
export CLOUDFLARE_ACCOUNT_ID=...
export CLOUDFLARE_GATEWAY_ID=...
```

其中 `CLOUDFLARE_API_KEY` 仅用于向网关本身鉴权；访问上游模型则可以采用 Cloudflare 统一计费（Unified Billing）、网关内托管的上游密钥，或在 `models.json` 中为该 Provider 手动指定 `Authorization` 请求头。

#### Cloudflare Workers AI

需要 Token 与 Account ID（`CLOUDFLARE_ACCOUNT_ID` 同样可存入 `auth.json` 的 `env` 对象）：

```bash
export CLOUDFLARE_API_KEY=...
export CLOUDFLARE_ACCOUNT_ID=...
```

#### Google Vertex AI

Vertex AI 提供三种认证路径：

1. **Google Cloud API Key**：

```bash
export GOOGLE_CLOUD_API_KEY=...
```

2. **应用默认凭据（ADC）**：配置项目与区域（`GCLOUD_PROJECT` 同样受支持），然后通过 `gcloud` 登录：

```bash
export GOOGLE_CLOUD_PROJECT=your-project
export GOOGLE_CLOUD_LOCATION=us-central1
gcloud auth application-default login
```

3. **服务账号密钥文件**：在设置 `GOOGLE_CLOUD_PROJECT` 与 `GOOGLE_CLOUD_LOCATION` 的同时，将 `GOOGLE_APPLICATION_CREDENTIALS` 指向 JSON 密钥文件路径。

---

## 三、用已有套餐跑 Pi：订阅制账号接入全攻略

如果你已经购买了主流 AI 服务的个人或团队订阅套餐，不必再额外按 Token 充值 API——多家服务商允许直接在 Pi 里使用订阅额度，消耗计入套餐配额。

### 1. 两种接入姿势

根据服务商策略不同，Pi 接入订阅分为两种模式：

- **账号直连（Sign in with an account）**：运行 `/login` → 选择 **Sign in with an account** → 选定对应套餐。Pi 会拉起浏览器或输出设备码供你在官网输入。成功后凭据存入 `auth.json`，只要服务商允许，Pi 会自动续期。在 `/model` 中，订阅提供的模型会带有对应的 Provider ID 标签（例如 `[openai-codex]`）。无头远程机器同样支持异机打开链接并粘贴最终 URL 或授权码。
- **套餐专属 API Key（Sign in with an API key）**：部分服务商为订阅套餐签发**独立于按量付费的专属 API Key**（切勿混用普通按量 Key）。在官网生成套餐 Key 后，运行 `/login` → **Sign in with an API key** → 选中对应套餐粘贴即可（或配置其专属环境变量）。

> 提醒：各家套餐究竟包含哪些模型、是否允许 API 访问及限额多少，均以服务商自身条款为准。运行 `/logout` 仅清除本机凭据，不会退订或在服务商侧取消应用授权。

### 2. 支持的 10 大订阅计划总表

| 订阅计划 | Provider ID | 接入方式 |
|---|---|---|
| ChatGPT plan | `openai`、`openai-codex` | 账号登录 |
| GitHub Copilot | `github-copilot` | 账号登录 |
| Google AI Ultra plan | `google-ai-ultra` | 账号登录 |
| Kimi Code | `kimi-coding` | 账号登录 或 套餐 API Key |
| Meta Muse | `meta` | 账号登录 |
| SuperGrok or X Premium | `xai` | 账号登录 |
| OpenCode Go | `opencode-go` | 套餐 API Key |
| Z.AI GLM Coding Plan | `zai`、`zai-coding-cn` | 套餐 API Key |
| Qwen Token Plan | `qwen-token-plan`、`qwen-token-plan-individual` 及 `-cn` 变体 | 套餐 API Key |
| Xiaomi MiMo Token Plan | `xiaomi-token-plan-ams`、`xiaomi-token-plan-sgp`、`xiaomi-token-plan-cn` | 套餐 API Key |

### 3. 各家订阅接入细节与避坑清单

#### ChatGPT plan（`openai` 与 `openai-codex`）

同一个 ChatGPT 订阅有两种不同的连接入口：

- **Sign in with ChatGPT（`openai`）**：运行 `/login openai` 并选择 **Sign in with ChatGPT**，可在 Go、Plus、Pro 与 Business 套餐下调用 OpenAI API 模型。**注意**：此登录方式**不支持**决策模型（如 `gpt-6-luna`）。
- **Codex（`openai-codex`）**：运行 `/login openai-codex` 并选择 **Sign in with an account**，走与官方 Codex 应用相同的服务通道，消耗套餐内的 Codex 配额（参考 OpenAI 官方说明 [Using Codex with your ChatGPT plan](https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan)）。

如果是 ChatGPT Business 工作区且触达用量上限，需联系工作区管理员提升限额。

#### GitHub Copilot（`github-copilot`）

运行 `/login github-copilot`。Pi 会询问 GitHub Enterprise 域名（使用公共 `github.com` 直接留空回车即可），随后展示设备授权码供你在 GitHub 页面输入。最终可见的模型列表取决于你的 Copilot 套餐与组织策略。

#### Google AI Ultra plan（`google-ai-ultra`）

让你用 Google AI Ultra 订阅直接调用 Gemini 模型（参考 Google 官方连接指南 [ai.dev/connect](https://ai.dev/connect)）：

1. 运行 `/login google-ai-ultra`（或 `/login` → **Sign in with an account** → **Google AI Ultra plan**）。
2. 在浏览器中使用持有 AI Ultra 订阅的 Google 账号授权。
3. 看到 `Google AI Ultra plan connected` 提示后，用 `/model` 即可选用。

包含模型：**Gemini Helium**、**Gemini Hydrogen**、**Gemini Neon**、**Gemini Carbon** 与 **Gemini 3.5 Flash-Lite**。

使用前务必知晓四条关键规则：

- **共享月度配额**：以上五个模型共享套餐在 Pi 中的月度额度。额度耗尽时 Pi 会停止并展示 Google 返回的提示信息（如有重置时间也会一并显示）；在重置前可临时切换至 Gemini API Key。
- **7 天登录过期**：Google 会在 7 天后使登录态失效，届时 Pi 会提示你重新运行 `/login`。
- **隐私与数据条款**：通过该订阅发出的请求适用 Google [Unpaid Services 条款](https://ai.google.dev/gemini-api/terms#unpaid-services)，Google 可能会记录并审查提示词与回复内容。
- **随时切回按量 API Key**：如果处理涉密或商业代码库（或月度配额已用完），请在 `/login` 的 API Keys 分类下选择 **Google**，或设置环境变量 `GEMINI_API_KEY`，对应请求将直接计费到该 API Key。

#### Kimi Code（`kimi-coding`）

支持两种方式二选一：运行 `/login kimi-coding` 选择 **Sign in with Kimi Code** 在 `kimi.com` 输入设备码；或者使用 Kimi Code 会员页生成的 API Key，通过 **Sign in with an API key** 录入或设置环境变量 `KIMI_API_KEY`。

#### Meta Muse（`meta`）

运行 `/login meta` 并选择 **Sign in with Meta**，在 `meta.com` 输入设备码。**注意**：Meta 的登录凭据无法自动续期，到期后 Pi 会提醒你重新登录。

#### SuperGrok or X Premium（`xai`）

运行 `/login xai` 并选择 **Sign in with SuperGrok or X Premium**，随后在 `x.ai` 输入设备码完成绑定。

#### OpenCode Go（`opencode-go`）

在 [opencode.ai](https://opencode.ai) 创建密钥后，通过 `/login opencode-go` 存入或导出 `OPENCODE_API_KEY`。注意同一个环境变量也同时服务于按量计费的 OpenCode Zen（`opencode`）。

#### Z.AI GLM Coding Plan（`zai`、`zai-coding-cn`）

请务必生成 **GLM Coding Plan 专属密钥**（普通按量付费密钥无效）。国际版选 `zai`（`ZAI_API_KEY`），中国区选 `zai-coding-cn`（`ZAI_CODING_CN_API_KEY`）。

#### Qwen Token Plan（4 个变体）

Qwen Token Plan 分为个人版与团队版：海外在 [QwenCloud](https://docs.qwencloud.com/token-plan/overview) 购买，中国区在阿里云百炼（Alibaba Cloud Model Studio）购买。订阅后需在 Token Plan 专属页面生成计划密钥（QwenCloud 套餐密钥以 `sk-sp-` 开头；普通按量 Key 不可用），按版本与区域对号入座：

| 套餐版本 | Provider ID | 环境变量 |
|---|---|---|
| Team（国际） | `qwen-token-plan` | `QWEN_TOKEN_PLAN_TEAM_API_KEY` |
| Team（中国） | `qwen-token-plan-cn` | `QWEN_TOKEN_PLAN_TEAM_CN_API_KEY` |
| Personal（国际） | `qwen-token-plan-individual` | `QWEN_TOKEN_PLAN_INDIVIDUAL_API_KEY` |
| Personal（中国） | `qwen-token-plan-individual-cn` | `QWEN_TOKEN_PLAN_INDIVIDUAL_CN_API_KEY` |

#### Xiaomi MiMo Token Plan（3 个地域变体）

订阅后前往 [Token Plan 管理页](https://platform.xiaomimimo.com/#/console/plan-manage) 复制套餐密钥（个人版以 `tp-` 开头，团队版以 `ttp-` 开头；按量密钥 `sk-` 不可用），并根据页面显示的 Base URL 匹配对应地域的 Provider：

| 区域 | Provider ID | 环境变量 |
|---|---|---|
| 欧洲（`token-plan-ams`） | `xiaomi-token-plan-ams` | `XIAOMI_TOKEN_PLAN_AMS_API_KEY` |
| 新加坡（`token-plan-sgp`） | `xiaomi-token-plan-sgp` | `XIAOMI_TOKEN_PLAN_SGP_API_KEY` |
| 中国（`token-plan-cn`） | `xiaomi-token-plan-cn` | `XIAOMI_TOKEN_PLAN_CN_API_KEY` |

---

## 四、玩转 `models.json`：本地模型、代理转发与深度调优

当你想接入本地模型、公司内网代理、自定义网关，或者微调内置模型的缓存策略与兼容行为时，`models.json`（位于 Agent 配置目录，默认 `~/.pi/agent/models.json`）就是你的主战场。

### 1. 本地模型的两条路径

- **路径 A：`llama.cpp` 路由器原生直连**：Pi 内置了对 `llama.cpp` 路由器的直接集成，路由器会自动发现 GGUF 模型并按需装卸。在 Pi 里用 `/llama` 管理路由器，用 `/model` 选用当前已加载的模型。完整的安装、目录布局、模型下载与 RTX 调优请移步 [第 5 篇：本地大模型与全平台运行](../pi-05-local-platforms/index.md)。
- **路径 B：兼容端点写入 `models.json`**：对于 Ollama、LM Studio、vLLM、SGLang 以及各类聚合代理，只要端点说的是 Pi 支持的协议（如 `openai-completions`、`openai-responses`、`anthropic-messages`、`google-generative-ai`），都直接在 `models.json` 中配置。

### 2. 入门配置、代理转发与解析规则

下面是最典型的本地 Ollama 配置。强烈建议在顶层加上 `$schema`，让 VS Code 等编辑器提供实时的字段补全与校验：

```json
{
  "$schema": "https://pi.dev/schemas/models.schema.json",
  "providers": {
    "ollama": {
      "baseUrl": "http://localhost:11434/v1",
      "api": "openai-completions",
      "apiKey": "ollama",
      "models": [
        { "id": "qwen2.5-coder:7b" }
      ]
    }
  }
}
```

配置 `models.json` 时有四条黄金规律必须牢记：

1. **占位 Key 与值解析**：上面示例中的 `"apiKey": "ollama"` 只是一个占位值，用来告诉 Pi 该 Provider 具备可用凭据（Ollama 本身会忽略它）。对于需要真实鉴权的端点，`apiKey` 和 `headers` 的值都支持三种写法：字面字符串、环境变量插值（`$NAME` 或 `${NAME}`），以及以 `!` 开头的外部命令（如 `"!op read op://dev/api/key"`）。如需输出字面量 `$` 或 `!`，使用 `$$` 和 `$!` 转义。**注意**：`models.json` 中的 `!command` 会在**每次请求时执行且 Pi 不缓存结果**。
2. **热重载**：改完 `models.json` 不需要重启 Pi，只要运行一次 `/model` 打开选择器，Pi 就会自动重新加载该文件。
3. **内置 Provider 走代理**：如果想把内置服务商（比如 Anthropic）的流量转发到自建代理，只需覆盖它的 `baseUrl`，它原本的全部内置模型列表和认证逻辑都会原封不动保留下来：

```json
{
  "providers": {
    "anthropic": { "baseUrl": "https://proxy.example.com/v1" }
  }
}
```

4. **新增替换 vs 局部覆写**：
   - 在 `models` 数组中写入条目，会按 `(type, id)` 组合向该 Provider 新增模型，或完全替换同类型同 ID 的已有模型（省略 `type` 时默认为 `"chat"`）。
   - 如果你只想微调内置或扩展模型的个别属性（比如改个别名、补上缓存时间或调整兼容开关）而不愿重写整个模型列表，请使用 `modelOverrides`（针对对话模型）、`imageModelOverrides`（针对图像模型）或 `classifierModelOverrides`（针对决策模型）。对象字段（如 `cost`）会逐键深度合并，非对象字段直接替换；找不到的 ID 会被静默忽略。

### 3. 高级调优三板斧

#### （1）图像缩放限制（`inputLimits`）与提示词缓存（`promptCache`）

通过 `inputLimits.images.resize`，你可以精确控制新附带的图片、`read` 读入的图片以及工具返回的图片在写入对话历史前如何编码缩放：

```json
{
  "id": "vision-model",
  "input": ["text", "image"],
  "inputLimits": {
    "images": {
      "resize": {
        "maxWidth": 1568,
        "maxHeight": 1568,
        "maxBytes": 524288,
        "jpegQuality": 75
      }
    }
  }
}
```

- `maxBytes` 限制的是 **base64 编码后的字节数**。未指定的缩放字段会采用保守默认值：最大 2000×2000 像素、编码后 4.5 MiB、JPEG 质量 80。
- 图片只在进入对话历史时编码一次，之后在会话里切换模型不会重新编码历史图片。
- 模型目录还支持通过 `inputLimits.maxRequestBytes`、`images.maxPerMessage` 与 `images.maxPerRequest` 描述服务商硬限制，但目前 Pi 尚不会据此主动拒绝或改写历史消息。

通过 `promptCache` 可以声明该模型在 `short` 和 `long` 两个缓存保留档位上的最佳努力有效时长（单位：秒）：

```json
{
  "id": "claude-sonnet-5",
  "promptCache": { "short": 300, "long": 3600 }
}
```

建议填写服务商公布区间的保守下限。如果当前生效档位没有声明时长，该模型就不具备参与缓存预热（`cacheWarming`，配置方法见 [第 6 篇：配置体系](../pi-06-customization/index.md)）的资格。你同样可以在 `modelOverrides` 中为内置模型或经过验证的代理模型补充 `inputLimits` 和 `promptCache`。

#### （2）思考等级映射（`thinkingLevelMap`）

`thinkingLevelMap` 决定 `/thinking` 菜单暴露哪些等级，以及每个等级实际发往 Provider 的 effort 参数值：

```json
{
  "id": "reasoning-model",
  "reasoning": true,
  "thinkingLevelMap": { "minimal": null, "xhigh": "xhigh", "max": "max" }
}
```

- 映射为**字符串**：以该字符串作为 effort 值发送给 Provider（必须为 Provider 所接受的值）。
- 映射为 **`null`**：从 `/thinking` 中隐藏该等级。
- **省略的等级**：`off` 到 `high` 沿用 Provider 默认值；而 `xhigh` 和 `max` 是显式启用（opt-in）项，只有当映射表中为它们配置了字符串时才会向用户开放。
- **配置位置**：只能写在 `models.json`（自定义模型或 `modelOverrides`）中，**不能**写在 `settings.json` 里。

#### （3）按思考等级动态调节采样参数（`samplingParams`）

对于 `openai-completions`、`openai-responses` 和 `azure-openai-responses` 这三类 OpenAI 兼容 API（其他 API 会忽略），你可以设置全局默认采样参数 `samplingParams`，再通过 `samplingParamsByThinkingLevel` 按不同思考等级覆盖（例如开启深度思考时调高温度、关闭思考时收紧采样）：

```json
{
  "id": "qwen-thinking-model",
  "reasoning": true,
  "samplingParams": {
    "temperature": 1.0,
    "top_p": 0.95
  },
  "samplingParamsByThinkingLevel": {
    "off": {
      "temperature": 0.7,
      "top_p": 0.8
    },
    "high": {
      "top_k": 20
    }
  }
}
```

- **键名规则**：`samplingParamsByThinkingLevel` 的键必须是 Pi 自身的思考等级名（`off`、`minimal`、`low`、`medium`、`high`、`xhigh`、`max`），而不是经 `thinkingLevelMap` 转换后的 Provider 参数值。
- **合并优先级**：Pi 会先把当前思考等级裁剪（clamp）到模型支持的范围内，然后按 **模型 `samplingParams` → 生效等级的 `samplingParamsByThinkingLevel` → 单次请求级 `samplingParams`** 的顺序逐键合并，后者覆盖前者。未单独配置的等级直接继承模型默认；在 `modelOverrides` 中覆盖时，各等级配置同样逐键合并。

> **兼容性配置原则**：下文将列出详尽的 `compat` 开关。请务必只为你**实测验证过**的端点差异开启对应开关，千万不要仅仅因为某个服务宣称“兼容 OpenAI/Anthropic”就盲目套用一堆开关。

---

### 4. `models.json` 完整字段参考手册

本节完整收录 `models.json` 的全部配置字段，方便随时查阅对照。

#### A. `providers.<id>` 顶层字段

`providers` 下的每个键都是一个 Provider ID：使用内置 ID 表示修改内置 Provider，使用新 ID 则表示新增 Provider（新增时必须在 Provider 级或 Model 级提供 `baseUrl` 与 `api`）。

| 字段 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `name` | `string` | — | Provider 显示名称 |
| `baseUrl` | `string` | — | API 根地址；同时作用于该 Provider 的所有内置模型 |
| `apiKey` | `string` | — | 密钥：支持字面值、`$NAME`/`${NAME}` 环境变量插值或 `!command` |
| `api` | `string` | — | 该 Provider 对话模型使用的协议，如 `openai-completions`、`openai-responses`、`anthropic-messages`、`google-generative-ai` |
| `oauth` | `"radius"` | — | OAuth 登录流标识，需同时配置 `baseUrl` |
| `headers` | `object` | — | 自定义请求头，值的解析规则与 `apiKey` 相同 |
| `compat` | `object` | — | Provider 级兼容开关覆写（见下文 G 节） |
| `authHeader` | `boolean` | `false` | 是否将解析后的 `apiKey` 以 `Authorization: Bearer` 头发送 |
| `models` | `object[]` | — | 新增或替换的模型条目数组 |
| `modelOverrides` | `object` | — | 按 ID 局部覆写对话模型元数据 |
| `imageModelOverrides` | `object` | — | 按 ID 局部覆写图像模型元数据 |
| `classifierModelOverrides` | `object` | — | 按 ID 局部覆写决策模型元数据 |

#### B. `models[]` 对话模型字段（`type: "chat"`，默认）

| 字段 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `type` | `"chat"` | `"chat"` | 标识为对话模型 |
| `id` | `string` | **必填** | 发送给上游 API 的真实模型 ID |
| `name` | `string` | — | 展示名称，同时参与 `--model` 模式匹配 |
| `api` | `string` | — | 覆盖 Provider 级的 `api` |
| `baseUrl` | `string` | — | 覆盖 Provider 级的 `baseUrl` |
| `input` | `("text" \| "image")[]` | `["text"]` | 支持的输入模态 |
| `inputLimits` | `object` | — | 输入体积与图像缩放限制（见下文 F 节） |
| `cost` | `object` | — | 定价配置（美元 / 百万 Tokens）；含以下子字段： |
| `cost.input` | `number` | **必填**（配 `cost` 时） | 输入单价（USD / 1M tokens） |
| `cost.output` | `number` | **必填**（配 `cost` 时） | 输出单价（USD / 1M tokens） |
| `cost.cacheRead` | `number` | **必填**（配 `cost` 时） | 缓存读取单价（USD / 1M tokens） |
| `cost.cacheWrite` | `number` | **必填**（配 `cost` 时） | 缓存写入单价（USD / 1M tokens） |
| `cost.imageOutput` | `number` | — | 图像输出单价（USD / 1M tokens）；文本与推理仍走 `output`；未设则图像输出同 `output` |
| `cost.tiers` | `object[]` | — | 整请求阶梯定价数组；命中的最高输入阈值作用于该次完整请求 |
| `cost.tiers[].inputTokensAbove` | `number` | **必填** | 触发该阶梯的总输入 Token 阈值（超过此值时生效） |
| `cost.tiers[].input` / `output` / `cacheRead` / `cacheWrite` | `number` | **必填** | 该阶梯对应的四项单价（USD / 1M tokens） |
| `headers` | `object` | — | 模型级请求头，解析规则同 `apiKey` |
| `reasoning` | `boolean` | `false` | 是否支持思考/推理模式 |
| `thinkingLevelMap` | `object` | — | 各思考等级映射到 Provider effort 值或 `null` |
| `promptCache` | `object` | — | `short` / `long` 缓存档位的最佳努力留存时长（秒） |
| `contextWindow` | `number` | `128000` | 上下文窗口大小（Tokens） |
| `maxTokens` | `number` | `16384` | 单次最大输出长度（Tokens） |
| `samplingParams` | `object` | — | 合并进每次请求体的采样参数（仅 OpenAI 兼容 API 生效） |
| `samplingParamsByThinkingLevel` | `object` | — | 按 Pi 思考等级覆写的采样参数（覆盖在 `samplingParams` 之上） |
| `compat` | `object` | — | 模型级兼容开关覆写（优先级高于 Provider 级 `compat`） |

#### C. `models[]` 图像模型字段（`type: "image"`）

与对话模型共享 `id`（必填）、`name`、`baseUrl`、`input`（默认 `["text"]`）、`inputLimits`、`cost`（含全部子字段与 `tiers`）及 `headers`，并有以下专属字段：

| 字段 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `type` | `"image"` | **必填** | 标识为图像生成模型 |
| `api` | `string` | **必填**（替换已有模型时可省） | 图像模型专用 API（Provider 级 `api` 仅适用于 chat 模型；替换同 Provider 同类型同 ID 模型时自动继承原 `api`） |
| `output` | `("text" \| "image")[]` | `["image"]` | 输出模态，必须包含 `"image"`；包含 `"text"` 表示模型也可同时返回文本 |

#### D. `models[]` 决策模型字段（`type: "classifier"`）

与对话模型共享 `id`（必填）、`name`、`baseUrl`、`input`（默认 `["text"]`）、`inputLimits`、`cost`（含全部子字段与 `tiers`）及 `headers`，并有以下专属字段：

| 字段 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `type` | `"classifier"` | **必填** | 标识为决策模型 |
| `api` | `string` | **必填**（替换已有模型时可省） | 决策模型专用 API（替换同类型同 ID 已有模型时自动继承） |
| `contextWindow` | `number` | **必填** | 上下文窗口大小（Tokens） |
| `compat` | `object` | — | System One 决策 API 兼容设置（见下文 G.7 节） |

#### E. `modelOverrides`、`imageModelOverrides` 与 `classifierModelOverrides`

三者均以模型 ID 为键，用于局部修改内置或扩展模型的字段（对象字段逐键合并，基础类型字段直接替换；`cost` 内所有子字段在覆写时均为可选，仅 `cost.tiers[]` 条目中的五项保持必填）：

- **`modelOverrides` 可覆写字段**：`name`、`reasoning`、`thinkingLevelMap`、`input`、`inputLimits`、`cost`（含 `imageOutput`、`tiers`）、`promptCache`、`contextWindow`、`maxTokens`、`samplingParams`、`samplingParamsByThinkingLevel`、`headers`、`compat`。
- **`imageModelOverrides` 可覆写字段**：`name`、`input`、`inputLimits`、`cost`（含 `imageOutput`、`tiers`）、`headers`、`output`。
- **`classifierModelOverrides` 可覆写字段**：`name`、`input`、`inputLimits`、`cost`（含 `imageOutput`、`tiers`）、`headers`、`contextWindow`、`compat`（System One 兼容项）。

#### F. `inputLimits` 字段表

| 字段 | 类型 | 说明 |
|---|---|---|
| `maxRequestBytes` | `integer` | 序列化后单次 Provider 请求的最大字节数 |
| `images.resize.maxWidth` | `integer` | 新图像入库前的最大缩放宽度（像素，默认 2000） |
| `images.resize.maxHeight` | `integer` | 新图像入库前的最大缩放高度（像素，默认 2000） |
| `images.resize.maxBytes` | `integer` | base64 编码后的最大载荷字节数（默认 4.5 MiB） |
| `images.resize.jpegQuality` | `integer` | JPEG 压缩质量（默认 80） |
| `images.maxPerMessage` | `integer` | 单条消息允许携带的最大图片数 |
| `images.maxPerRequest` | `integer` | 单次请求允许携带的最大图片总数 |

#### G. `compat` 七大 API 兼容开关全表

模型级 `compat` 按字段覆盖 Provider 级 `compat`。具体生效哪些字段，取决于该模型使用的 `api` 类型。

##### G.1 `openai-completions`

| 字段 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `supportsStore` | `boolean` | 按 URL 自动检测 | 是否支持请求体中的 `store` 字段 |
| `supportsDeveloperRole` | `boolean` | 仅 `api.openai.com` 为 `true` | 推理模型的系统提示词与对话中系统消息是否使用 `developer` 角色替代 `system` |
| `supportsReasoningEffort` | `boolean` | 按 URL 自动检测 | 是否支持 `reasoning_effort` 参数 |
| `supportsUsageInStreaming` | `boolean` | `true` | 是否支持 `stream_options.include_usage` 以在流式响应中返回 Token 用量 |
| `supportsFinishReason` | `boolean` | `true` | 流式响应是否包含 `finish_reason`；设为 `false` 时 Pi 在流结束时自行推断 `stop` 或 `toolUse` |
| `maxTokensField` | `"max_completion_tokens" \| "max_tokens"` | 按 URL 自动检测 | 指定最大输出 Token 字段名 |
| `requiresToolResultName` | `boolean` | 按 URL 自动检测 | 工具返回消息是否必须携带 `name` 字段 |
| `requiresAssistantAfterToolResult` | `boolean` | 按 URL 自动检测 | 工具结果后若紧跟用户消息，是否必须在中间插入一条助手消息 |
| `requiresNonNullAssistantContent` | `boolean` | `false` | 重放无文本的助手消息（如纯工具调用）时，是否必须发送 `""` 而非 `null` |
| `requiresToolsWithToolHistory` | `boolean` | `false` | 当会话含工具历史但本次请求无工具时，是否必须显式发送 `"tools": []`（如部分旧版 LiteLLM 代理前端接 Anthropic 时需要） |
| `requiresThinkingAsText` | `boolean` | 按 URL 自动检测 | 是否必须将思考块转为带 `<thinking>` 分隔符的纯文本块 |
| `requiresReasoningContentOnAssistantMessages` | `boolean` | 按 URL 自动检测 | 开启推理时，所有重放的助手消息是否都必须带一个空的 `reasoning_content` 字段 |
| `thinkingFormat` | 11 种枚举值（见下） | 按 URL 自动检测 | 思考/推理参数格式：`"openai"`（`reasoning_effort`）、`"openrouter"`（`reasoning.effort`）、`"deepseek"`（旧别名 `"ant-ling"`，`thinking.type` + 支持时附带 `reasoning_effort`）、`"together"`（`reasoning.enabled` + 支持时附带 `reasoning_effort`）、`"baseten"`（可配 `chat_template_args` + 支持时附带 `reasoning_effort`）、`"zai"`（`thinking.type`）、`"qwen"`（顶层 `enable_thinking`）、`"qwen-chat-template"`（`chat_template_kwargs.enable_thinking` 与 `preserve_thinking`）、`"chat-template"`（自定义 `chat_template_kwargs`）、`"string-thinking"`（顶层 `thinking`） |
| `chatTemplateKwargs` | `object` | — | 当 `thinkingFormat` 为 `"chat-template"` 时作为 `chat_template_kwargs` 发送；可用 `$var` 引用 `"thinking.enabled"`、`"thinking.effort"` 或 `"thinking.budget"` 由 Pi 动态注入 |
| `chatTemplateArgs` | `object` | — | 当 `thinkingFormat` 为 `"baseten"` 时作为 `chat_template_args` 发送；同样支持 `$var` 引用上述三个 Pi 托管变量 |
| `openRouterRouting` | `object` | — | OpenRouter 上游路由偏好，作为请求体 `provider` 字段发送（参考 OpenRouter Provider Selection 文档） |
| `vercelGatewayRouting` | `object` | — | Vercel AI Gateway 上游路由偏好 |
| `zaiToolStream` | `boolean` | `false` | Z.AI 是否支持顶层 `tool_stream` 流式工具调用增量 |
| `thinkingTokenBudgetField` | `"thinking_token_budget" \| "thinking_budget" \| "thinking_budget_tokens"` | 关闭 | 指定通过 `thinkingBudgets` 限制推理 Token 上限的顶层字段（推理与回答共享 `max_tokens`）：`"thinking_token_budget"` 适用于 vLLM，`"thinking_budget"` 适用于 Qwen/DashScope/SGLang，`"thinking_budget_tokens"` 适用于 llama.cpp |
| `supportsThinkingTokenBudget` | `boolean` | `false` | `thinkingTokenBudgetField: "thinking_token_budget"`（vLLM）的旧别名，建议改用前者 |
| `supportsOpenAIGrammarTools` | `boolean` | `false` | 是否支持带 Lark 或正则语法的 OpenAI 自定义工具；为 `false` 时回退为普通函数工具 |
| `supportsMidConvoSystemMessages` | `boolean` | `false` | 对话开始后是否允许中途插入 `system`/`developer` 消息；为 `false` 时折叠进首条系统消息 |
| `supportsMidConvoToolAdditions` | `boolean` | `false` | 对话中途系统消息是否能追加新工具（依赖 `supportsMidConvoSystemMessages`） |
| `supportsStrictMode` | `boolean` | `false` | 工具定义是否支持 `strict` 字段 |
| `cacheControlFormat` | `"anthropic"` | — | 提示词缓存控制规范；`"anthropic"` 会在系统提示词、最后一个工具定义及最后一条用户/助手/工具文本内容上添加 `cache_control` 标记 |
| `sendSessionAffinityHeaders` | `boolean` | OpenRouter 默认 `true`，其余 `false` | 是否基于 `options.sessionId` 发送会话亲和请求头 |
| `sessionAffinityFormat` | `"openai" \| "openai-nosession" \| "openrouter"` | 自动检测 | 会话亲和头格式：`openai` 发 `session_id` + `x-client-request-id` + `x-session-affinity`；`openai-nosession` 发后两者；`openrouter` 发 `x-session-id`（不影响 `prompt_cache_key`） |
| `promptCacheKeyMode` | `"auto" \| "enabled" \| "disabled"` | `"auto"` | 控制 `prompt_cache_key` 字段：`auto` 仅对 `api.openai.com` 或支持长缓存留存时发送；`enabled` 只要启用缓存就发送（适合兼容代理）；`disabled` 永不发送 |
| `supportsLongCacheRetention` | `boolean` | 按 Provider/URL 自动检测 | 是否支持长缓存留存（`prompt_cache_retention: "24h"` 或 Anthropic 风格的 `cache_control.ttl: "1h"`） |
| `vllmPriority` | `number` | 关闭 | 发送给 vLLM 调度器的顶层 `priority` 字段（值越小越先调度，服务端默认 `0`，仅在 vLLM 开启 `--scheduling-policy priority` 时有意义） |

##### G.2 `openai-responses`（同时适用于 `azure-openai-responses`、`openai-codex-responses`）

| 字段 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `supportsDeveloperRole` | `boolean` | `true` | 是否支持 `developer` 角色替代 `system` |
| `supportsMidConvoSystemMessages` | `boolean` | `false` | 是否支持对话中途插入系统/开发者消息；为 `false` 时折叠至首条系统消息 |
| `sessionAffinityFormat` | `"openai" \| "openai-nosession" \| "openrouter"` | 自动检测 | 会话亲和头格式：`openai` 发 `session-id` + `x-client-request-id`；`openai-nosession` 仅发 `x-client-request-id`；`openrouter` 发 `x-session-id` |
| `promptCacheKeyMode` | `"auto" \| "enabled" \| "disabled"` | `"auto"` | 控制 `prompt_cache_key`：`auto` 与 `enabled` 均在启用缓存时发送；`disabled` 永不发送（适配拒收该字段的兼容代理） |
| `supportsLongCacheRetention` | `boolean` | `true` | 是否支持长缓存留存（GPT-5.6+ 使用 `prompt_cache_options.ttl: "30m"`，早期模型使用 `prompt_cache_retention: "24h"`） |
| `supportsStrictMode` | `boolean` | 按 API 决定 | 是否支持严格 JSON Schema 函数工具（内置 OpenAI 模型显式开启） |
| `supportsOpenAIGrammarTools` | `boolean` | `false` | 是否发射 Lark/正则语法约束的自定义工具；否则回退为普通函数工具 |
| `supportsAdditionalTools` | `boolean` | `false` | 是否支持消息锚定的 `additional_tools` 输入项 |
| `supportsToolSearch` | `boolean` | `false` | 是否支持客户端执行的工具搜索（用于锚定在对话记录中的新增工具） |
| `supportsExplicitPromptCacheMode` | `boolean` | `false` | 是否接受 `prompt_cache_options`（较旧 OpenAI 模型会拒收该参数） |
| `supportsMidConvoEffort` | `boolean` | `false` | 切换思考等级时是否通过 `configuration_update` 输入项发送而非修改 `reasoning.effort`，从而保留提示词缓存（适用于 `openai-responses` 与 `openai-codex-responses`，在 `openai` Provider 使用 Sign in with ChatGPT 时会被忽略） |
| `supportsMaxOutputTokens` | `boolean` | `true` | 是否接受 `max_output_tokens`（部分 Codex 协议网关会拒收） |

##### G.3 `anthropic-messages`

| 字段 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `supportsEagerToolInputStreaming` | `boolean` | `true` | 是否支持单工具级的 `eager_input_streaming`；设为 `false` 时省略 `tools[].eager_input_streaming` 并改发旧版 `fine-grained-tool-streaming-2025-05-14` Beta 头 |
| `supportsLongCacheRetention` | `boolean` | `true` | 是否支持通过 `cache_control.ttl` 实现长缓存留存 |
| `sendSessionAffinityHeaders` | `boolean` | OpenRouter 默认 `true`，其余 `false` | 启用缓存时是否根据 `options.sessionId` 发送 `x-session-affinity`（例如 Fireworks 需要靠会话亲和将请求路由到同一副本以提高缓存命中率） |
| `sessionAffinityFormat` | `"openrouter"` | — | 设为 `"openrouter"` 时发 `x-session-id`；未设时发 `x-session-affinity` |
| `supportsCacheControlOnTools` | `boolean` | `true` | 工具定义上是否支持 `cache_control` 标记；部分 Anthropic 兼容平台（如 Fireworks）不支持，设为 `false` 可省略 |
| `supportsTemperature` | `boolean` | `true` | 是否接受 `temperature` 字段（Claude Opus 4.7+ 会拒绝非默认温度值） |
| `forceAdaptiveThinking` | `boolean` | `false` | 忽略模型 ID 强制启用自适应思考（`thinking.type: adaptive` + `output_config.effort`）；自定义 Anthropic 兼容端点可设为 `true`，覆写内置模型时也可设为 `false` 退出 |
| `allowEmptySignature` | `boolean` | `false` | 是否原样重放空签名的思考块，而非转为纯文本 |
| `supportsStrictTools` | `boolean` | `false` | 是否支持 Anthropic 严格工具 Schema |
| `supportsMidConvoEffort` | `boolean` | `false` | 传输层是否支持仅调整 effort 的系统消息与思考绑定控制 |
| `supportsMidConvoSystemMessages` | `boolean` | `false` | 对话中途是否接受 `system` 角色消息；为 `false` 时折叠进顶层系统提示词 |
| `supportsMidConvoToolChanges` | `boolean` | `false` | 是否接受对话中途的 `tool_addition` 与 `tool_removal` 块（依赖 `supportsMidConvoSystemMessages`） |
| `supportsMessageThreads` | `boolean` | `api.anthropic.com` 默认 `true`，其余 `false` | 是否支持 Anthropic Message Threads（携带 Session ID 仅发增量新消息并承接上次回复）；支持转发 `thread` 字段的网关可设为 `true` |
| `allowedFallbackModels` | `object[]` | — | Anthropic 服务端拒绝回退（refusal fallback）允许的模型列表及本地定价元数据；缺省或为空时不得发送 `fallbacks` 字段 |

##### G.4 `bedrock-converse-stream`

| 字段 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `supportsStrictMode` | `boolean` | `false` | 是否支持 Bedrock 严格工具 Schema |
| `supportsReasoningReplay` | `boolean` | `true` | 是否允许回传早期助手消息中的推理块；设为 `false` 则不回传（内置目录为 Kimi K3 关闭了此项以避免 Converse 报错） |

##### G.5 `mistral-conversations`

| 字段 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `supportsMidConvoSystemMessages` | `boolean` | `false` | 对话开始后是否接受中途系统消息；为 `false` 时折叠进首条系统消息 |
| `supportsStrictMode` | `boolean` | `false` | 是否支持严格 Schema 约束的函数工具 |

##### G.6 `google-generative-ai`（同时适用于 `google-vertex`）

| 字段 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `supportsStrictMode` | `boolean` | 模型 ID 含 `gemini-3` 及以上版本为 `true`，其余 `false` | 是否通过 Gemini 的 `VALIDATED` 函数调用模式强制执行严格工具；若 Gemini 3+ 模型挂载在不含版本号的 ID（如 `gemini-helium`）下需显式设为 `true` |
| `thinkingConfig` | `"level" \| "budget"` | Gemini 3 Pro/Flash、Gemini 4+、`gemini-flash-latest`、`gemini-flash-lite-latest` 及 Gemma 4 默认 `"level"`，其余 `"budget"` | 思考配置模式：`"level"` 发送 `thinkingConfig.thinkingLevel`，`"budget"` 发送 `thinkingConfig.thinkingBudget`（Token 预算，用于 Gemini 2.5）；无版本号的 Gemini 3+ 模型请显式设为 `"level"` |
| `requiresToolCallId` | `boolean` | `gemini-3` 及以上版本、`claude-*`、`gpt-oss-*` 默认 `true`，其余 `false` | 函数调用与响应是否必须携带工具调用 ID；无版本号的 Gemini 3+ 模型请显式设为 `true` |

##### G.7 `typesafe-system-one`（同时适用于 `cloudflare-workers-ai-system-one`）

| 字段 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `imageInput` | `"assets" \| "images" \| "state-image-urls"` | 按 Provider、`baseUrl` 与模型 ID 自动检测 | 决策模型接收图片的格式：`"assets"` 发送 TypeSafe 的 `assets` 映射（PNG/JPEG）并在 state 中引用（TypeSafe 与 Workers AI 上的 Jev）；`"images"` 发送 Clef 的 data URL 列表（PNG/JPEG/WebP，数量受 `inputLimits.images.maxPerRequest` 限制，用于 Workers AI 上的 Clef）；`"state-image-urls"` 在 state 前放置 `image_url` 部分（OpenRouter 专用，否则 OpenRouter 会静默丢弃 `assets`）。读取自 Provider 级 `compat`、模型条目或 `classifierModelOverrides` |
| `sendImageOptInHeader` | `boolean` | `typesafe-system-one` 默认 `true`（检测到 OpenRouter 时除外） | 带图请求是否附带 `TypeSafe-Danger-Zone-Images: true` 请求头（TypeSafe 自有 API 实验性图像输入要求） |

### 5. 一份可直接改造的综合 `models.json` 示例

下面把常见需求（代理内置服务商 + 接入自建 vLLM 推理服务 + 动态采样与思考等级映射）整合进一份完整示例，方便直接套用：

```json
{
  "$schema": "https://pi.dev/schemas/models.schema.json",
  "providers": {
    "anthropic": {
      "baseUrl": "https://gateway.internal.example.com/anthropic",
      "modelOverrides": {
        "claude-sonnet-4-5": {
          "promptCache": { "short": 300, "long": 3600 }
        }
      }
    },
    "vllm-local": {
      "name": "Local vLLM",
      "baseUrl": "http://127.0.0.1:8000/v1",
      "api": "openai-completions",
      "apiKey": "${VLLM_API_KEY}",
      "compat": {
        "thinkingFormat": "qwen-chat-template",
        "thinkingTokenBudgetField": "thinking_token_budget",
        "supportsUsageInStreaming": true
      },
      "models": [
        {
          "id": "Qwen/Qwen3-32B",
          "name": "Qwen3 32B (Local)",
          "reasoning": true,
          "contextWindow": 131072,
          "maxTokens": 16384,
          "thinkingLevelMap": {
            "minimal": null,
            "xhigh": "xhigh"
          },
          "samplingParams": {
            "temperature": 0.6,
            "top_p": 0.95
          },
          "samplingParamsByThinkingLevel": {
            "off": { "temperature": 0.7, "top_p": 0.8 },
            "high": { "top_k": 20 }
          },
          "cost": {
            "input": 0,
            "output": 0,
            "cacheRead": 0,
            "cacheWrite": 0
          }
        }
      ]
    }
  }
}
```

---

## 五、不止于聊天：决策模型（Decision）与图像模型（Image）

除了常规的对话模型（`chat`），Pi 还原生支持两类专业模型：**决策模型（`classifier`）**与**图像模型（`image`）**。它们**不会出现在 `/model` 列表**里，而是作为智能体的专业副手，由模型通过 `codemode` 工具（或在扩展中通过 `ctx.modelRegistry`）按需调用。

### 1. 决策模型（Decision Models）

决策模型不负责自由闲聊，而是专门针对结构化的 JSON 状态快速回答强类型问题——例如多选一、是非判断或给出分值，并附带精确的概率分布。

#### 内置支持的决策模型与 Provider 全清单

| Provider | 内置模型 ID | 认证方式 |
|---|---|---|
| `typesafe` | `jev-latest` | `TYPESAFE_API_KEY` |
| `openrouter` | `typesafe/jev-1.13`、`typesafe/jev-1.14`、`~typesafe/jev-latest`、`cloudflare/clef`、`cloudflare/clef-flash`、`cloudflare/clef-omni` | `OPENROUTER_API_KEY` 或 `/login` |
| `cloudflare-workers-ai` | `typesafe/jev`、`typesafe/jev-1.14.0`、`@cf/cloudflare/clef-2`、`@cf/cloudflare/clef`、`@cf/cloudflare/clef-flash`、`@cf/cloudflare/clef-omni` | `CLOUDFLARE_API_KEY` 与 `CLOUDFLARE_ACCOUNT_ID` |
| `vercel-ai-gateway` | `typesafe-ai/jev` | `AI_GATEWAY_API_KEY` |
| `opencode` | `jev-1.13`、`jev-1.13-free`、`jev-1.14`、`gemini-decision-1`、`gpt-6-luna-decision` | `OPENCODE_API_KEY` |
| `opencode-go` | `jev-1.14`、`gemini-decision-1`、`gpt-6-luna-decision` | `OPENCODE_API_KEY` |
| `openai` | `gpt-6-luna`（基于 OpenAI [Decisions API](https://developers.openai.com/api/docs/guides/decisions)） | `OPENAI_API_KEY` |
| `baseten` | `decision-models/baseten-bison-latest`、`decision-models/baseten-groundhog-latest`、`decision-models/baseten-elephant-9b-latest`、`decision-models/baseten-mammoth-27b-latest`、`decision-models/baseten-joey-2b-latest` | `BASETEN_API_KEY` |
| `github-copilot` | `gpt-6-luna-decisions`、`microsoft-decision-1` | `COPILOT_GITHUB_TOKEN` 或 `/login` |

此外，连接在 `llama.cpp` 路由器上的本地聊天模型同样会自动以 `classifier` 类型列出（详见 [第 5 篇：本地大模型与全平台运行](../pi-05-local-platforms/index.md)）。

#### 两条容易踩坑的服务商限制

- **OpenAI `gpt-6-luna`**：Decisions API **必须使用 API Key**，不支持 Sign in with ChatGPT 登录态。如果你已经用 `/login openai` 登录了 ChatGPT 订阅，即使同时设置了 `OPENAI_API_KEY`，Pi 也不会列出 `gpt-6-luna`——必须先 `/logout` 掉 `openai` 才能使用 API Key 调用。此外，该接口硬性拒绝超过 922K Tokens 的输入，而耗时超过约 5 秒（当前大约在 600K 输入 Tokens 以上）的请求会触发网关超时。
- **GitHub Copilot 决策模型**：可用模型受套餐与组织设置制约，`microsoft-decision-1` 仅限 Business 与 Enterprise 套餐，且组织管理员可随时关闭。使用 `/login` 时 Pi 只列出该账号 Copilot 目录实际开放的决策模型；使用 `COPILOT_GITHUB_TOKEN` 则两个模型都会列出。

#### 如何启用与调用决策模型

`codemode` 工具默认处于关闭状态（除非某个 MCP 服务器主动开启了它）。你可以在 `settings.json` 中加上 `"defaultTools": ["+codemode"]` 来启用它（完整用法见 [第 10 篇：自动化、SDK 与 Codemode](../pi-10-automation-sdk/index.md)）。启用后，脚本可通过 `models.getAvailableOfType("classifier")` 列出可用模型，并用 `models.classify(model, { state, questions })` 发起判断：

```javascript
const jev = await models.getModelOfType("classifier", "typesafe", "jev-latest");
const result = await models.classify(jev, {
  state: { message: "The change works, thanks." },
  questions: {
    approved: {
      type: "bool",
      instructions: "Does the user approve of the result?",
      criteria: { true: "Approval", false: "No approval" },
    },
  },
});
return result.answers;
```

- **图像判断能力与格式陷阱**：只有 `input` 包含 `"image"` 的决策模型才支持在 `images` 中传图（包括 GPT-6 Luna、`typesafe` 与 `cloudflare-workers-ai` 的 Jev、`cloudflare-workers-ai` 的 Clef、Baseten 系列以及目录注明支持图像的 OpenRouter 模型）；不支持的模型会直接报错。其中 Jev 接受 PNG/JPEG（TypeSafe 官方直连 API 的图像输入目前为实验特性）；Clef 接受 PNG/JPEG/WebP，Clef 2 单次最多 32 张、其余 Clef 最多 4 张；而 `vercel-ai-gateway` 和 `opencode` 上的 Jev 仅支持纯文本。各 System One 服务的图像载荷格式由 `compat.imageInput` 决定：内置模型已经配好（覆盖 `baseUrl` 也会保留），但如果通过自定义 Provider 代理转发，必须在 Provider 级 `compat` 中显式设置——**特别小心**：OpenRouter 收到 TypeSafe 格式时**不会报错，但会悄悄丢弃所有图片**！
- **用量与费用归集**：只要上游返回 Token 计数（所有 System One 服务均会返回），`result.usage` 就会携带用量和对应目录单价，并汇总进 `codemode` 工具结果，最终计入状态栏和 `/session` 的会话总成本（无公开单价的模型，如 TypeSafe 直连的 `jev-latest`，仅统计 Token、费用记为 0）。
- **扩展直调**：在 Pi 扩展中无需经过 `codemode`，可直接调用 `ctx.modelRegistry.classify()`，例如在虚拟模型中用决策模型动态路由请求（如 `jev-router.ts` 示例，详见 [第 9 篇：扩展进阶](../pi-09-extensions-advanced/index.md)）。

### 2. 图像模型（Image Models）

图像模型用于根据文本提示词（以及可选的参考图/待编辑图）生成图片。Pi 目前内置列出了 **OpenRouter**（如 `google/gemini-2.5-flash-image`、`black-forest-labs/flux.2-pro`）与 **Radius**（当组织启用时）的图像模型，直接复用对应 Provider 对话模型的 API Key 或 `/login` 凭据。

同样经由 `codemode` 使用：`models.getAvailableOfType("image")` 发现可用模型，`models.generateImages(model, { input }, options?)` 执行生成，并用 `image(block)` 把返回的 base64 图像块附着到工具结果里让主对话模型看见：

```javascript
const painter = await models.getModelOfType("image", "openrouter", "google/gemini-2.5-flash-image");
const result = await models.generateImages(
  painter,
  { input: [{ type: "text", text: "A red fox in the snow, watercolor" }] },
  { aspectRatio: "16:9", size: "2K" },
);
if (result.stopReason !== "stop") return result.errorMessage;
for (const block of result.output) if (block.type === "image") image(block);
```

- **图生图与图像编辑**：`input` 数组里同样可以传入 `{ type: "image", data, mimeType }` 块作为参考图或编辑底图。
- **不自动落盘与费用统计**：生成用量会同决策模型一样汇总进 `codemode` 结果并计入会话费用；但生成的图片**不会自动保存到本地磁盘**，如需保存请显式落盘。
- **扩展直调**：在扩展中可直接调用 `ctx.modelRegistry.generateImages()`。

### 3. 在 `models.json` 中自行声明与覆写

要在自定义 Provider 中声明决策模型或图像模型，只需在 `models` 数组里写明 `"type": "classifier"` 或 `"type": "image"`，并显式指定各自的 `api`（因为 Provider 级的 `api` 只作用于 `chat` 模型；只有替换同 Provider 同类型同 ID 的已有模型时才可省略并继承原 `api` 与 `baseUrl`）。

由于模型按 `(type, id)` 区分，同一个服务上的同一权重可以同时挂成对话模型与决策模型：

```json
{
  "providers": {
    "home": {
      "baseUrl": "http://localhost:4000/v1",
      "api": "openai-completions",
      "apiKey": "home",
      "models": [
        { "id": "gemma4" },
        { "type": "classifier", "id": "gemma4", "api": "typesafe-system-one", "contextWindow": 32768 }
      ]
    }
  }
}
```

> **版本兼容提示**：早于“决策与图像模型”特性的旧版 Pi 会忽略 `type` 字段，把上面第二条也当成对话模型，从而覆盖第一条。

所有内置的决策与图像 API 都可以挂在任意自定义 Provider 上使用：

- **内置决策 API**：`typesafe-system-one`、`cloudflare-workers-ai-system-one`、`openai-decisions`、`llama-cpp-classify`、`pi-decision`。
- **内置图像 API**：`openrouter-images`、`openrouter-chat-images`、`pi-image`。

如果某个内置 Provider 自己对该 API 有专属实现（例如 Cloudflare 自动填充 Account ID），Provider 自身实现优先。注意不能张冠李戴——例如把不带 `type` 的对话模型配在 `typesafe-system-one` 上会被 Pi 直接拒绝。

若只需微调内置的决策或图像模型（甚至像 OpenRouter 的 `google/gemini-3-pro-image` 这样存在同 ID 对话与图像双模型的情况），分别使用 `classifierModelOverrides` 与 `imageModelOverrides` 即可互不干扰：

```json
{
  "providers": {
    "typesafe": {
      "classifierModelOverrides": {
        "jev-latest": {
          "name": "Jev",
          "inputLimits": { "images": { "maxPerRequest": 2 } }
        }
      }
    }
  }
}
```

---

## 六、树状会话管理：随时回溯、分支探索与无损压缩

调通了趁手的模型，接下来就该管理好你与 AI 之间的每一次深度协作。Pi 默认会自动把每段对话保存为一个**会话（Session）**（除非启动时传了 `--no-session`）。

### 1. 继续、切换会话与工作目录绑定

日常切回历史工作只需要两条命令或两个斜杠指令：

```bash
# 直接续上当前目录下最近一次会话
pi --continue

# 打开交互式会话选择器
pi --resume
```

在交互模式内部，`/resume` 会呼出同一个会话选择器，`/new` 则立刻开启全新会话。你可以随时用 `/name`（或启动参数 `--name`）给会话起一个易辨识的名字，并用 `/session` 查看当前会话的文件路径、ID、消息数、Token 消耗与累计费用。

会话选择器不仅能挑会话，还内置了搜索、重命名、删除、切换路径显示、调整排序以及“仅显示已命名会话”等功能（对应快捷键详见 [第 2 篇：终端日常实战](../pi-02-daily-usage/index.md)）。

#### 关键机制：每个会话永久绑定其创建时的工作目录

每一份会话在诞生时都会记下当时的工作目录，并且**永不改变**。之后恢复该会话时，所有工具调用、`@path` 文件引用、项目配置与上下文发现，都会以该会话绑定的工作目录为基准：

| 打开方式 | 实际运行的工作目录 |
|---|---|
| `--continue` | 当前终端所在目录 |
| `--resume`、`/resume`、`--session`、`/import` | **该会话原本记录的工作目录**（即使与当前终端目录不同） |
| `--fork`，或在另一目录用 `--session` 按 ID 打开后选择 Fork | 当前终端所在目录（并生成新会话） |

如果某个历史会话的原目录已经不存在了（例如你把项目文件夹改了名或移了位置），交互模式会弹出三个选项让你决定：

- **Continue**：临时在当前目录继续运行该会话。Pi 不会记住这个临时决定，下次打开该会话时仍会再次询问。
- **Fork**：把原会话完整复制一份到当前目录，生成一个带全新 ID 的新会话（行为等同 `--fork`）。原会话保持原样不动，新副本则按当前目录的正常规则保存。
- **Cancel**：保留当前已打开的会话不动（若是在启动阶段触发，则直接退出）。

> 注意：在非交互模式（如批处理或 RPC）下，若目标会话的工作目录已不存在，Pi 会直接报错退出。

### 2. 树状会话与三大分支利器

在传统单线聊天工具里，一旦你让 AI 顺着某个重构方向试了五轮发现走不通，就只能忍痛重开对话，或者眼睁睁看着五轮无效试错继续浪费 Token、干扰后续判断。

Pi 彻底换了思路：**会话文件内部是一棵树**。你可以随时退回到历史上的任意节点长出新枝干，刚才走过的旧枝干既不会被删掉，也不会再污染你新分支的上下文。

![Pi 树状会话机制：Branch、/tree 跳转、/fork 分叉与 /compact 压缩全景](fig-session-tree.svg)
*点击图片可放大查看细节*

遇到需要探索替代方案时，按场景挑选三大指令：

| 指令 | 产生结果 | 最适合的场景 |
|---|---|---|
| `/tree` | 在**当前会话文件内部**切换或长出新分支 | 围绕同一任务对比多种方案，希望把相关尝试收拢在同一份记录里 |
| `/fork` | 从某条较早的**用户消息**切出一份**全新会话** | 某个探索方向演变成了独立任务，值得单独跟踪与命名 |
| `/clone` | 将**当前活动分支**完整复制到一份**全新会话** | 希望保留当前进度快照，另开一份独立副本放心折腾 |

使用 `/tree` 跳转时的两个贴心细节：

- **选中一条用户消息**：Pi 会把那条消息的原文重新填回输入框，你直接修改后提交，就会从该节点生出一条全新分支。
- **选中一条助手回复或其他条目**：Pi 会直接定位在该条目之后并保持输入框为空，方便你接着往下发新指令。
- **跨分支自动摘要（Branch Summary）**：当你离开一条分支切向另一条时，Pi 可以自动为即将离开的分支生成一份浓缩摘要并附着到新分支上。这样既保留了被放弃路径中踩出来的宝贵结论（比如“测试证实方案 A 存在并发死锁”），又不必把冗长的对话原文一股脑拖进上下文。关于树节点的底层 JSONL 存储格式，我们将在 [第 11 篇：内核解剖](../pi-11-session-internals/index.md) 中彻底拆解。

### 3. 上下文管理与自动/手动压缩

每次发往大模型的请求，**只包含当前活动分支的历史**（绝不会混入树上其他旁枝），再拼装上系统提示词、自动发现的项目上下文文件、可用工具定义与已加载的 Skill 描述（上下文拼装全景可回顾 [第 1 篇：初识 Pi](../pi-01-quickstart/index.md)）。

终端底部状态栏会实时展示当前的上下文占用率。当对话变长、接近模型窗口上限时：

- **自动压缩（Auto-compaction）**：默认自动触发。Pi 会把较早的历史提炼成一份结构化摘要，同时原样保留最近几轮消息。**压缩是追加式的，绝不会删除原始会话条目**，所有历史依然完整保存在会话树中。
- **手动压缩（`/compact`）**：不等快满，随时都能手动瘦身。你还可以在命令后附带自然语言指令，精准告诉 Pi 摘要里必须保留哪些关键决策或细节，例如：

```text
/compact 重点保留数据库表结构变更决策和未解决的 3 个边界用例
```

- **配置与异常处理**：可以在 `settings.json` 中微调自动压缩阈值与保留策略（见 [第 6 篇：配置体系](../pi-06-customization/index.md)）。**即使你关闭了自动压缩，手动运行 `/compact` 依然有效**。如果压缩因 Provider 断网或拒收摘要请求而失败，修好 Provider 后重新执行 `/compact` 即可。更底层的压缩阈值、切分边界与扩展钩子详见 [第 11 篇：内核解剖](../pi-11-session-internals/index.md)。

### 4. 控制会话存储位置与临时模式

默认情况下，Pi 把所有会话保存在 `~/.pi/agent/sessions/` 下，并按工作目录分组归档。

如需更改存放位置，有三种途径，**优先级从高到低**如下：

1. 启动参数 `--session-dir <path>`（最高优先级）
2. 环境变量 `PI_CODING_AGENT_SESSION_DIR`
3. `settings.json` 中的 `sessionDir` 配置项

> **一个容易忽略的落点细节**：如果没有通过上述三种方式显式指定自定义存储目录，即便你是按文件路径直接打开了一份外部会话文件，或跨目录恢复了其他项目的会话，你在该会话里执行 `/new`、`/fork` 或 `/clone` 创建出的新会话，依然会存进**该会话绑定工作目录对应的默认文件夹**，而不会写进你当初打开的那个文件所在目录。

如果你只是想随手问个一次性问题、不留任何历史记录，加上 `--no-session` 启动即可；临时会话在 Pi 退出后无法恢复。

### 5. 导出、分享与问题上报（`/export`、`/share`、`/bug`）

#### 导出与在线分享

- **`/export`**：将当前会话导出为本地 **HTML**（带排版，方便团队审阅或归档）或原始 **JSONL** 文件。
- **`/share`**：一键上传当前会话并生成可浏览的分享链接。默认情况下，如果你已配置 Radius 认证，Pi 会发布为 **Radius Artifact**；否则会创建一个**私有 GitHub Gist**。如果想固定分享目标，可在 `settings.json` 中将 `sessionShareDestination` 设为 `"gist"` 或 `"radius"`。

> **隐私检查清单**：无论是导出还是分享，发送前请务必先审查内容！会话记录里往往包含完整提示词、模型回复、工具参数、终端命令输出、读取过的文件原文以及扩展产生的消息，避免不小心泄露密钥或内部业务数据。

#### 向开发者提交诊断报告：`/bug`

遇到 Pi 本身的异常或疑难 Bug 时，运行：

```text
/bug [简短问题描述]
```

Pi 会为你生成一份发给开发团队的私密诊断报告：

- **灵活控制会话内容**：你可以选择附上完整会话记录、完全省略，或让当前模型先帮你把问题过程总结成摘要（同样请先检查脱敏）。
- **自动脱敏的诊断信息**：报告会附带运行环境、**已剥离凭据值**的 Provider 配置，以及记录在案的错误诊断日志。
- **上传或本地导出**：可直接上传至 `radius.pi.dev`（**无需登录**即可上传；如果已认证 Radius，报告会自动关联到你的账号以便开发者跟进），也可以导出为本地 `.zip` 压缩包自行查验与转发。若上传失败，Pi 会自动提供导出 zip 的备选方案。

---

## 七、高频排错指南

| 现象 | 常见原因 | 排查与解决步骤 |
|---|---|---|
| **模型没有出现在 `/model` 列表中** | 对应 Provider 缺少可用认证，或 `llama.cpp` 尚未加载该模型 | 运行 `/login` 确认该 Provider 认证状态；自定义 `models.json` 中的模型虽已加载，但解析不出凭据前仍不可选；本地 `llama.cpp` 仅显示路由器当前已加载的模型（用 `/llama` 检查）。 |
| **认证只在一个终端窗口里生效** | 密钥来自临时 `export` 的环境变量，而非 `auth.json` | 环境变量只在当前 Shell 及其子进程内有效。长期使用请通过 `/login` 存入 `auth.json`，或写入 `~/.zshrc` / `~/.bashrc`。 |
| **SSH 远程服务器上登录试图打开浏览器** | 无头环境无法回调本机端口 | 走无头登录流程：把终端输出的链接复制到本地电脑浏览器打开，授权完成后将浏览器最终跳转的完整 URL 或页面授权码粘贴回远程终端。 |
| **兼容端点频繁拒收请求或报错** | `api` 协议选错，或 `compat` 开关与上游真实行为不符 | 核对 `models.json` 中的 `api`（如 `openai-completions` vs `openai-responses`），对照第四章 G 节逐项检查实际触发报错的请求字段（如 `max_tokens`、`store`、`reasoning_effort`、`cache_control` 等）。 |
| **已配 `OPENAI_API_KEY` 却看不到 `gpt-6-luna` 决策模型** | 同时通过 `/login openai` 登录了 ChatGPT 订阅 | OpenAI Decisions API 不支持 ChatGPT OAuth 凭据，且 `auth.json` 优先级高于环境变量。运行 `/logout` 移除 `openai` 凭据后再试。 |
| **`auth.json` 中的 `!command` 提示 `stored key did not resolve`** | 命令输出为空、超时、非零退出，或密码管理器尚未解锁 | 先在终端手动执行该命令确认有明文输出且返回码为 0；解锁密码管理器后，在 `/login` 中重新填入同一 `!command` 或重启 Pi。 |

---

## 动手试一试

花 5 分钟按顺序完成下面三个小练习，本篇的核心能力就能真正变成你的肌肉记忆：

### 练习 1：锁定主力模型与快捷轮换圈

1. 启动 `pi`，运行 `/login` 确认你的主力 Provider 状态。
2. 运行 `/model` 找到最常用的模型，按 `Ctrl+S` 设为新会话默认模型；再运行 `/thinking` 选好默认推理深度并按 `Ctrl+S` 保存。
3. 运行 `/scoped-models` 勾出 2 个常用模型（如一个日常极速模型 + 一个强推理模型），退出选择器后连续按 `Ctrl+P` 体验一键切换。

### 练习 2：体验 `models.json` 热重载

在 `~/.pi/agent/models.json` 中为自己常用的内置 Provider 加一条 `modelOverrides`（比如改个顺眼的 `name` 别名，或者配置一个本地 Ollama 模型），保存文件后**不重启 Pi**，直接在当前会话输入 `/model`，验证新别名或新模型立刻出现在列表里。

### 练习 3：树状会话时光机与带指令压缩

1. 在任意测试目录启动 `pi`，先用 `/name tree-demo` 给会话命名，随便让 AI 针对一个功能给出方案 A。
2. 接着输入 `/tree`，选中刚才你发出的第一条用户消息回车——你会发现原文回填到了输入框。把它改写成请求“方案 B”并提交，观察新分支生成。
3. 再次用 `/tree` 切回方案 A 分支，体验分支切换与摘要；最后运行 `/compact 仅保留方案 A 与方案 B 的优缺点对比` 查看压缩效果，再用 `/export` 导出成 HTML 在浏览器中打开欣赏完整的树状与摘要视图。

---

## 小结与下一步

到这里，你已经彻底打通了 Pi 的两大核心底座：

- **模型与认证层**：理清了从订阅、API Key、环境变量、密码管理器 `!command` 到 `models.json` 代理与兼容开关的整条链路，也知道了如何在 `codemode` 里驾驭非对话式的决策模型与图像模型。
- **会话与上下文层**：掌握了工作目录绑定、`/tree` / `/fork` / `/clone` 分支协作、无损自动与手动 `/compact` 压缩，以及安全的 `/export`、`/share` 和 `/bug` 工作流。

现在 Pi 已经足够聪明、也足够听话了——但当你把整个代码仓库和终端执行权限交给一个如此强大的 AI 时，**安全边界该如何划定？哪些目录值得信任，什么时候必须套上容器或沙箱隔离？**

下一篇，我们将直面这个问题，带你构建一套既不拖慢研发效率、又能让你安心把代码库交给 AI 的纵深安全防线。

---

**系列导航**：[← 上一篇：Pi 指南 02：终端日常实战](../pi-02-daily-usage/index.md) · [返回第 1 篇总路线图](../pi-01-quickstart/index.md) · [下一篇：Pi 指南 04：安全防线与容器隔离 →](../pi-04-security-isolation/index.md)
