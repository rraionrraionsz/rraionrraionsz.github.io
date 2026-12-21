---
title: Codex 斜杠命令完全指南｜从 /plan 到 /review，77 个命令名速查
description: 从 /plan 写方案到 /review 查回归，按 CLI、IDE 和桌面端筛选 77 个命令名。附 TurboHive 实例、中文搜索、一键复制和容易混淆的命令对照。
section: 博客
cover: covers/codex-slash-commands-guide.webp
order: -9
updated: "2026-12-21"
---

# Codex 斜杠命令完全指南｜从 /plan 到 /review，77 个命令名速查

2026 年 12 月 21 日 · Rraion · 终端版本 `codex-cli 0.179.0`

如果刚装好 Codex，我建议先试一条 `/plan`。打开仓库，在终端运行 `codex`，等输入框出现，再把下面这一行发给它。

```text
/plan 阅读这个项目，找出启动入口、测试命令和最容易改坏的三个地方。请给出文件路径和验证方法，先不改代码。
```

第一次打开陌生仓库，我想先知道改动会影响谁。等方案说清楚了，再让 Codex 动手。改完用 `/diff` 看实际改动，接着用 `/review` 找遗漏。这三个命令刚好对应开工前、改完后和提交前。

如果正在找某条指令，可以直接用下面的速查表。**在 Codex 对话框输入半角斜杠 `/`**，继续打字筛选候选项。普通终端里的 `codex --version` 用来查版本，`/plan` 这类命令要进到交互会话里再输入。

[命令速查](#lookup) · [TurboHive 实战](#practice) · [易混命令对照](#compare) · [找不到命令怎么办](#missing)

## 一、按客户端和用途查命令 { #lookup }

试试搜「权限」「回放」「后台」「上下文」或 `/plan`。每行的按钮只复制文字。有些命令会立即改变状态，粘贴后先核对再按回车。

<div id="cx-guide">
<link rel="stylesheet" href="guide.css">
<div class="cx-bar" hidden>
  <div class="cx-search"><input type="search" aria-label="搜索 Codex 命令或中文用途" placeholder="搜命令或用途，例如 /plan、审批、旁聊"><button type="button" id="cx-reset">重置</button></div>
  <div class="cx-filter" role="group" aria-label="选择客户端"><button type="button" aria-pressed="true">全部</button><button type="button" aria-pressed="false">CLI</button><button type="button" aria-pressed="false">IDE</button><button type="button" aria-pressed="false">桌面</button></div>
  <select aria-label="按用途筛选"><option value="">所有用途</option></select>
  <div id="cx-count" role="status"></div>
</div>
<div class="cx-group"><h3>规划与执行</h3>
<div class="cx-row" data-where="CLI IDE 桌面"><div><code>/plan</code><small>CLI · IDE · 桌面</small></div><div>先梳理需求、约束和验收办法，再决定是否实施。CLI 空闲时可把任务写在同一行。<samp>/plan 设计断网补传回放测试，列出边界和验收步骤</samp></div></div>
<div class="cx-row" data-where="CLI IDE 桌面"><div><code>/goal</code><small>CLI · IDE · 桌面</small></div><div>给长任务设定可验收的目标。传统 Goal 模式下单独输入可查看或管理目标，支持持续模式的客户端可能走另一套流程。</div></div>
<div class="cx-row" data-where="CLI 桌面"><div><code>/persistent</code><small>CLI · 桌面</small></div><div>开启持续工作模式，让模型按目标继续迭代。仅部分模型和配置提供，可能显著增加用量。</div></div>
<div class="cx-row" data-where="CLI IDE 桌面"><div><code>/side</code><small>CLI · IDE · 桌面</small></div><div>给主任务开一段独立旁聊。适合临时问概念或查背景，旁聊里的决定要带回主线。<samp>/side 采样时间和接收时间分别代表什么？</samp></div></div>
<div class="cx-row" data-where="CLI"><div><code>/btw</code><small>CLI</small></div><div>CLI 中 /side 的别名。主任务运行时想顺便问一句，就用它。<samp>/btw 这里用 UTC 存时间有什么好处？</samp></div></div>
<div class="cx-row" data-where="CLI"><div><code>/agents</code><small>CLI</small></div><div>打开会话与智能体管理界面，查找、切换当前连接下的任务。想找另一个项目的对话时用。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/subagents</code><small>CLI</small></div><div>查看或切换本次会话已有的子智能体线程，跟进某个分工的进展。单独输入不会自动组建团队。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/dot</code><small>CLI</small></div><div>打开 Dot 对话。0.179.0 源码里有这个入口，只有启用对应功能才会出现。</div></div>
</div>
<div class="cx-group"><h3>读代码、改项目与验收</h3>
<div class="cx-row" data-where="CLI IDE 桌面"><div><code>/init</code><small>CLI · IDE · 桌面</small></div><div>在当前项目生成 AGENTS.md 初稿。先核对目录，再检查里面的构建命令、测试步骤和变更边界。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/mention</code><small>CLI</small></div><div>从文件选择器引用具体文件或目录。提到“这个配置”时，直接把目标文件带进对话。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/ide</code><small>CLI</small></div><div>把已连接编辑器中的选区、打开的文件等带进 CLI 的下一次请求。<samp>/ide 解释选中函数的错误处理分支</samp></div></div>
<div class="cx-row" data-where="IDE 桌面"><div><code>/ide-context</code><small>IDE · 桌面</small></div><div>切换 IDE 上下文共享。切换到不相关的项目或敏感文件前，检查当前共享状态。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/diff</code><small>CLI</small></div><div>查看 Git 改动，包括已暂存、未暂存和未跟踪文件。适合提交前核对改动范围。</div></div>
<div class="cx-row" data-where="CLI IDE 桌面"><div><code>/review</code><small>CLI · IDE · 桌面</small></div><div>发起代码审查。可按界面选择未提交改动或基准分支。检查逻辑回归、边界条件和漏测项，测试仍要实际执行。</div></div>
<div class="cx-row" data-where="CLI IDE 桌面"><div><code>/fork</code><small>CLI · IDE · 桌面</small></div><div>从当前进度分出一段新对话，保留原来的讨论。两段对话若共用目录，文件改动仍会相互影响。</div></div>
<div class="cx-row" data-where="CLI IDE 桌面"><div><code>/worktree</code><small>CLI · IDE · 桌面</small></div><div>为本地 Git 仓库创建独立工作树。适合同时试两套实现。CLI 还可选择在新目录延续当前对话。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/pwd</code><small>CLI</small></div><div>确认本次 CLI 会话当前的工作目录。适合排查为什么改到了同名项目。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/cwd</code><small>CLI</small></div><div>/pwd 的别名，同样显示当前工作目录。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/cd</code><small>CLI</small></div><div>改变本次会话的工作目录。要求主会话空闲、无排队输入和后台终端。省略路径会回到用户主目录。<samp>/cd ./docs</samp></div></div>
<div class="cx-row" data-where="IDE 桌面"><div><code>/project</code><small>IDE · 桌面</small></div><div>给新对话选择项目。开始前先确认打开的是哪份代码。</div></div>
<div class="cx-row" data-where="桌面"><div><code>/chat</code><small>桌面</small></div><div>在不绑定项目的情况下开始聊天。适合先讨论需求和公开资料。</div></div>
<div class="cx-row" data-where="IDE 桌面"><div><code>/local</code><small>IDE · 桌面</small></div><div>选择本地工作区执行。要用本地未提交文件时先确认这个选项。</div></div>
<div class="cx-row" data-where="IDE 桌面"><div><code>/cloud-environment</code><small>IDE · 桌面</small></div><div>选择云端任务使用的环境。先核对仓库和依赖配置，再运行云任务。</div></div>
<div class="cx-row" data-where="IDE 桌面"><div><code>/cloud</code><small>IDE · 桌面</small></div><div>切到云端执行，需有对应访问权限。不要假设云端能看到本机尚未同步的文件。</div></div>
</div>
<div class="cx-group"><h3>会话、上下文与导出</h3>
<div class="cx-row" data-where="CLI 桌面"><div><code>/new</code><small>CLI · 桌面</small></div><div>同一工作区另开空白对话。CLI 保留原来的终端画面，也可在命令后填写新会话名。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/clear</code><small>CLI</small></div><div>清空终端画面并新开对话。只想清屏、保留当前上下文时，在空闲的 CLI 按 Ctrl+L。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/resume</code><small>CLI</small></div><div>从历史列表恢复旧会话。可按当前目录、仓库或全部目录查找，具体范围以菜单为准。</div></div>
<div class="cx-row" data-where="CLI 桌面"><div><code>/rename</code><small>CLI · 桌面</small></div><div>给当前会话改名。把项目和问题放在一起，过几天更容易搜到。</div></div>
<div class="cx-row" data-where="桌面"><div><code>/pin</code><small>桌面</small></div><div>把会话置顶或取消置顶。适合正在跟进的故障或长期项目。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/recap</code><small>CLI</small></div><div>生成一份进度摘要给自己看。中途离开后回来接手时用，原上下文保留。</div></div>
<div class="cx-row" data-where="CLI IDE 桌面"><div><code>/compact</code><small>CLI · IDE · 桌面</small></div><div>把较早的对话压成摘要，腾出上下文。长日志分析后很有用，精确参数和原始证据应另存。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/copy</code><small>CLI</small></div><div>复制最近完成的回答、代码块或引文。CLI 里按 Ctrl+O 可直接复制最近完成的回答。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/export</code><small>CLI</small></div><div>把整段会话导出为 Markdown 文件或复制到剪贴板。等当前轮结束，分享前检查日志和敏感字段。<samp>/export session-notes.md</samp></div></div>
<div class="cx-row" data-where="CLI 桌面"><div><code>/archive</code><small>CLI · 桌面</small></div><div>归档会话并保留记录。CLI 确认归档会停止当前轮，之后可从终端用 codex unarchive 恢复。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/delete</code><small>CLI</small></div><div>永久删除当前会话记录，连同已保存的旁聊和派生子会话。只想整理列表时用 /archive。删除对话不会撤销代码。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/app</code><small>CLI</small></div><div>在 macOS 或 Windows 上把当前终端会话接到已安装的桌面应用中继续。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/exit</code><small>CLI</small></div><div>退出 CLI。退出前确认需要的编辑、日志和测试结果已保存。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/quit</code><small>CLI</small></div><div>/exit 的别名，同样退出终端客户端。</div></div>
</div>
<div class="cx-group"><h3>模型、用量与权限</h3>
<div class="cx-row" data-where="CLI IDE 桌面"><div><code>/model</code><small>CLI · IDE · 桌面</small></div><div>选择当前模型。CLI 也可调推理强度，例如 /model --reasoning=high，前提是当前模型支持。</div></div>
<div class="cx-row" data-where="IDE 桌面"><div><code>/reasoning</code><small>IDE · 桌面</small></div><div>在 IDE 或桌面端单独选择推理强度。复杂排查可以提高，简单改字可选较低档。</div></div>
<div class="cx-row" data-where="CLI IDE 桌面"><div><code>/fast</code><small>CLI · IDE · 桌面</small></div><div>切换当前模型提供的快速服务档位。可见性和消耗规则取决于账户与模型，和推理强度分开看。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/daybreak</code><small>CLI</small></div><div>切换 Daybreak 访问模式。仅适用于已获相应资格的账户与模型，选择可能保存为后续会话默认值。</div></div>
<div class="cx-row" data-where="CLI IDE 桌面"><div><code>/status</code><small>CLI · IDE · 桌面</small></div><div>看当前会话状态。CLI 可核对模型、审批策略、可写范围和上下文用量。IDE 与桌面端侧重会话 ID、上下文和限额。</div></div>
<div class="cx-row" data-where="CLI 桌面"><div><code>/usage</code><small>CLI · 桌面</small></div><div>CLI 查看账户用量，部分账户可使用可用的额度重置机会。桌面端打开用量与账单设置。CLI 可输入 /usage weekly。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/permissions</code><small>CLI</small></div><div>选择当前会话的权限方案。只想读仓库做评估时，可以选只读。可选范围受组织策略约束。</div></div>
<div class="cx-row" data-where="CLI IDE 桌面"><div><code>/approve</code><small>CLI · IDE · 桌面</small></div><div>自动审批刚拒绝某项操作时，核对原因和具体命令后，可批准一次重试。不会永久放宽权限。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/setup-default-sandbox</code><small>CLI</small></div><div>仅 Windows 处于受限的降级沙箱时显示。按管理员设置流程配置默认的增强沙箱。</div></div>
<div class="cx-row" data-where="CLI IDE 桌面"><div><code>/memories</code><small>CLI · IDE · 桌面</small></div><div>管理是否使用既有记忆、是否生成新记忆。CLI 的变更作用于后续会话。团队共识建议写进仓库。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/logout</code><small>CLI</small></div><div>退出 Codex 登录并清除当前用户的本地登录凭据。在共享电脑上结束工作时用。</div></div>
</div>
<div class="cx-group"><h3>技能、外部工具与自动化</h3>
<div class="cx-row" data-where="CLI IDE 桌面"><div><code>/mcp</code><small>CLI · IDE · 桌面</small></div><div>检查 MCP 服务器和工具连接。CLI 用 /mcp verbose 看详情，用 /mcp login 服务名 登录已配置的服务。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/apps</code><small>CLI</small></div><div>查看可用的应用连接器，引用某个应用来提供上下文。部分 CLI 默认菜单隐藏此项，需启用连接器。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/plugins</code><small>CLI</small></div><div>浏览已安装和可发现的插件，检查它们提供哪些工具、技能和连接能力。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/skills</code><small>CLI</small></div><div>浏览并选用技能。需要重复使用某套文档整理或项目检查流程时，先找已有技能。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/hooks</code><small>CLI</small></div><div>检查生命周期钩子、信任状态和执行时机。启用前先阅读将要运行的命令。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/presets</code><small>CLI</small></div><div>保存并复用常用提示词或斜杠命令。打开后按 n 新建，按 s 从当前设置生成，按数字调用。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/import</code><small>CLI</small></div><div>导入受支持的 Claude Code 或 Cursor 设置、项目资料和近期聊天。先检查目标机器、导入范围和私人内容。</div></div>
</div>
<div class="cx-group"><h3>进程与诊断</h3>
<div class="cx-row" data-where="CLI"><div><code>/ps</code><small>CLI</small></div><div>列出当前会话的后台终端和最近输出。预览服务、构建或测试久久没动静时先看这里。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/stop</code><small>CLI</small></div><div>停止当前会话的全部后台终端。会影响仍在跑的测试和开发服务器，先用 /ps 看范围。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/clean</code><small>CLI</small></div><div>/stop 的别名。会停止后台终端，和清缓存、清屏、删除文件无关。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/daemon</code><small>CLI</small></div><div>查看后台服务的连接与管理选项。确认更新或重启可能中断其他会话的运行或排队任务。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/rc</code><small>CLI</small></div><div>管理本地后台服务的远程控制设置。共享机器上要先确认连接对象和访问范围。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/remote</code><small>CLI</small></div><div>/rc 的别名，打开同一组远程控制设置。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/warnings</code><small>CLI</small></div><div>重新查看本次运行保留的警告与诊断细节。适合找启动时一闪而过的提示。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/debug-config</code><small>CLI</small></div><div>打印配置层级、生效状态和策略来源。配置文件改了却没生效时用。默认候选菜单可能隐藏此命令。</div></div>
<div class="cx-row" data-where="CLI IDE 桌面"><div><code>/feedback</code><small>CLI · IDE · 桌面</small></div><div>提交反馈，可选择是否附日志。本地 CLI 还可保存诊断 ZIP。发送前检查其中的路径与项目内容。</div></div>
</div>
<div class="cx-group"><h3>终端操作和个性化</h3>
<div class="cx-row" data-where="CLI"><div><code>/config</code><small>CLI</small></div><div>搜索和修改终端偏好，如通知、快捷键、文本选择和显示方式。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/experimental</code><small>CLI</small></div><div>查看或切换实验功能。部分选项保存后需要重启客户端。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/keymap</code><small>CLI</small></div><div>查看、重设键盘快捷键。按输入框、弹窗等场景选择要改的按键绑定。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/vim</code><small>CLI</small></div><div>切换当前会话输入框的 Vim 编辑模式。方向键和输入行为突然变化时检查它。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/raw</code><small>CLI</small></div><div>切换适合终端选取文字的原始回滚显示。可用 /raw on 或 /raw off 明确开关。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/tui</code><small>CLI</small></div><div>选择下一次启动的终端界面模式，例如全屏对话或保留终端回滚记录。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/statusline</code><small>CLI</small></div><div>自定义底部状态栏，常用项有项目、模型、分支和上下文余量。下面的行内写法只改本次会话。<samp>/statusline model project-name</samp></div></div>
<div class="cx-row" data-where="CLI"><div><code>/title</code><small>CLI</small></div><div>自定义终端窗口或标签页标题。开着多个项目时，可以把项目名放在最前。<samp>/title project-name model</samp></div></div>
<div class="cx-row" data-where="CLI"><div><code>/theme</code><small>CLI</small></div><div>预览和选择终端的代码语法高亮主题。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/voice</code><small>CLI</small></div><div>支持语音时开关语音对话。/voice settings 选声音，/voice mute 切换麦克风，/voice stop 结束语音。</div></div>
<div class="cx-row" data-where="CLI"><div><code>/pets</code><small>CLI</small></div><div>选择或隐藏终端宠物。输入 /pets off 可以隐藏。</div></div>
<div class="cx-row" data-where="CLI 桌面"><div><code>/pet</code><small>CLI · 桌面</small></div><div>CLI 中是 /pets 的别名。桌面端用于唤起或收起桌面宠物。</div></div>
</div>
</div>

<script src="guide.js" defer></script>

**这 77 个名字怎么算？** 我按 [CLI 参考](https://learn.chatgpt.com/docs/developer-commands?surface=cli#built-in-slash-commands)、[IDE 扩展参考](https://learn.chatgpt.com/docs/developer-commands?surface=ide#available-slash-commands)和[桌面端命令表](https://learn.chatgpt.com/docs/reference/slash-commands)合并同名项。CLI 主表有 64 个不同写法，另收录正文提到的 `/clean`，以及 0.179.0 源码中的 `/persistent`、`/dot`、`/rc`、`/remote`。这样 CLI 有 69 个名字，IDE 有 21 个，桌面端有 29 个。别名各占一行，方便照着记忆中的拼法搜索。

这里的“桌面”指官方文档所列的 ChatGPT 桌面应用里的 Codex 功能。ChatGPT 网页版有独立的菜单。平台标签表示有文档或该版本实现可查，个人菜单还要看系统、模型、登录方式和组织配置。

## 二、用 TurboHive 跑一次从计划到审查的流程 { #practice }

在[冷链车断网十分钟的售前演示](../turbohive-presales/index.md)里，10:03 采到的温度可能到 10:10 才传回平台。假设要把这两种时间拆开显示，我会按下面的顺序操作。每个代码块都是在 CLI 里单独发的一条消息。

### 第一步，用 /plan 把验收条件写清楚

```text
/plan 找出冷链回放页从读数到告警的处理路径。区分采样时间和平台接收时间。列出最小改动、缺失字段的显示规则、回归测试。先用模拟数据，不连接真实设备。
```

我会检查方案里的缺省行为。如果只有采样时间，页面能不能显示“接收时间未知”？假如它打算把两个时间都填成 10:03，我就先改方案。计划模式可以帮助对齐需求。要限制文件写入，还应在 `/permissions` 中核对权限。

CLI 正在执行任务时，`/plan` 可能暂不可用。等当前轮结束再切换。计划确认后，可以选择界面里的实施选项，或者回到普通模式继续发任务。需要把完整方案带到新会话时，留意清空上下文并实施的选项。

### 第二步，用 /goal 约定完成条件

如果 CLI 使用传统 Goal 模式，我会这样写。

```text
/goal 按已确认的方案修改本地回放页。验证正常上报、断网补传、缺样和恰好 8 °C 四种场景。列出测试结果与未验证项。完成后停在本地，不提交、不发布。
```

在这种模式下，单独输入 `/goal` 查看目标，`/goal edit` 修改，`/goal pause` 暂停，`/goal resume` 继续，`/goal clear` 清除。目标正文最多 4,000 个字符，长规格可以放进文件，在目标里引用路径。

**如果菜单显示 Persistent，先看清模式。** 支持持续模式的桌面端，`/goal` 和 `/persistent` 都可能开启持续工作。CLI 0.179.0 也有对应的条件分支。此时先单独选中模式，再按输入框提示发任务。传统的目标管理子命令并非处处通用。长任务可能消耗更多额度，提前写好范围、停止条件和遇到阻塞时要报告的内容。[持续工作说明](https://learn.chatgpt.com/docs/long-running-work) · [CLI 命令分派源码](https://github.com/openai/codex/blob/rust-v0.179.0/codex-rs/tui/src/chatwidget/slash_dispatch.rs)

### 第三步，用 /btw 临时查个概念

```text
/btw 如果设备时间比平台慢两分钟，还能直接用两个时间戳相减计算网络延迟吗？
```

这会打开旁聊，主任务可以继续。两边时钟有偏差，算出的差值也带着偏差。如果讨论后决定增加时钟校准检查，我会回到主对话明确告诉它。旁聊和主线各有记录。审查模式中或已经处于旁聊时，不能再套一层旁聊。

### 第四步，用 /diff 看范围，用 /review 找问题

先发 `/diff`。如果只改展示逻辑却动到了设备配置，我会先问清原因。然后再发下面的审查请求。

```text
/review 审查这次改动，重点检查补传记录是否被当成实时告警、缺样是否被当成正常、重复消息是否被多算。请按影响排序，给出文件位置和复现条件。
```

最后还要跑测试。把接收时间从 10:03 改到 10:10，采样时间应保持不动。删掉接收字段，页面应显示未知。这两个动作能直接验证最初想解决的问题。

## 三、最容易选错的六组命令 { #compare }

| 我现在想做什么 | 该用哪个 |
| --- | --- |
| 先讨论方向，还是已有明确终点？ | 方向待定选 `/plan`，验收条件明确后再考虑 `/goal`。 |
| 刚回到电脑，还是上下文快满了？ | 想补进度用 `/recap`，要腾空间用 `/compact`，看剩余空间用 `/status`。 |
| 临时问一句，还是要试另一种实现？ | 短问题用 `/side`。保留两套讨论用 `/fork`。要分开改文件，选独立 `/worktree`。 |
| 清理屏幕、重开对话，还是停掉进程？ | 只清屏按 Ctrl+L。新对话用 `/new`。同时清屏用 `/clear`。停后台终端用 `/stop` 或 `/clean`。 |
| 想知道它改了什么，还是想知道哪里可能出错？ | `/diff` 展示文件差异，`/review` 分析改动。审查结果不等同于测试结果。 |
| 想改权限，还是批准刚才那一次重试？ | `/permissions` 调整权限方案，`/approve` 处理最近一次自动审批拒绝。先核对操作对象和影响。 |

## 四、为什么我的菜单里没有这条命令？ { #missing }

1. **先看客户端。** IDE 的 `/ide-context` 是共享上下文开关，CLI 的 `/ide` 是把当前编辑器资料带进请求。在 IDE 内置终端里运行 `codex`，用的仍然是 CLI 那一列。
2. **再看会话状态。** `/cd` 要求主会话空闲且没有排队输入和后台终端。先用 `/ps` 查看，别为了切目录把还在跑的服务全停掉。
3. **检查平台和模型。** `/app` 限 macOS、Windows，`/setup-default-sandbox` 只在特定 Windows 沙箱状态下出现。快速档位由模型目录提供，所以某些模型没有 `/fast`。
4. **区分隐藏入口和别名。** 在这个 CLI 版本里，默认菜单可能隐藏 `/debug-config`、`/apps`、`/btw` 和 `/quit`。直接输入完整名字试试。仍不可用就检查版本、连接器和功能开关。[菜单过滤规则](https://github.com/openai/codex/blob/rust-v0.179.0/codex-rs/tui/src/bottom_pane/slash_commands.rs) · [别名显示规则](https://github.com/openai/codex/blob/rust-v0.179.0/codex-rs/tui/src/bottom_pane/command_popup.rs)
5. **区分固定命令和自己的扩展。** 桌面端启用的技能也可能出现在斜杠菜单，输入 `$` 可以选择技能。有自定义提示词时，还可能看到 `/prompts:<名称>`。这些随个人配置变化，没算进上面的 77 个名字。

翻阅 [0.179.0 命令定义](https://github.com/openai/codex/blob/rust-v0.179.0/codex-rs/tui/src/slash_command.rs)时还会看到四个内部名字。`/rollout` 用于显示会话记录文件路径，`/test-approval` 用于测试审批界面，两者仅限调试构建。`/debug-m-drop` 和 `/debug-m-update` 是内部记忆维护占位项，源码明确标注不要使用。这四项不放进日常速查表。

## 五、把常用流程存下来

我会把第一段“接手陌生仓库”的 `/plan` 存到 CLI 的 `/presets` 里。输入 `/presets`，按 `n` 新建，粘贴那一行并保存。下次打开预设，按对应数字就能调用。想让同事也遵循相同的测试和发布流程，就用 `/init` 起草一份 `AGENTS.md`，检查后放进仓库。

如果你也用 Antigravity，可以对照[上一篇 AGY 斜杠命令指南](../agy-slash-commands-guide/index.md)。即使两个工具都有 `/plan`，参数和组合方式也可能不同。本文示例都按 Codex 的用法分条发送。

本文按 2026 年 12 月 21 日查阅的官方资料整理。将来菜单有变化，可以先在普通终端执行 `codex --version`，再对照 [Codex 更新记录](https://learn.chatgpt.com/docs/changelog)查看相应版本。
