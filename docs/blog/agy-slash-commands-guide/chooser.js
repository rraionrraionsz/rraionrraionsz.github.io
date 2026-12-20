(() => {
  const root = document.getElementById("agy-cmd-picker");
  if (!root) return;

  const buttons = Array.from(root.querySelectorAll(".agy-tabs button"));
  const cmdEl = root.querySelector("#agy-cmd");
  const tierEl = root.querySelector("#agy-tier");
  const whyEl = root.querySelector("#agy-why");
  const effectEl = root.querySelector("#agy-effect");
  const promptEl = root.querySelector("#agy-prompt");
  const copyBtn = root.querySelector("#agy-copy");

  const items = [
    {
      cmd: "/plan  或  /plan /grill-me",
      tier: "全套餐 · App / CLI / 全 IDE 扩展",
      why: "需求还不明确、改动跨多个模块或涉及认证/数据库等高风险修改时，最怕 Agent 一上来就盲改一堆文件。",
      effect: "强制先只读调研代码库，必要时逐题采访对齐边界，产出可审阅的 Implementation Plan Artifact，等你确认后再动代码。",
      prompt: "/plan /grill-me 重构认证中间件以支持 OIDC Token 校验与 JWKS 本地缓存"
    },
    {
      cmd: "/goal",
      tier: "全套餐 · App / CLI / IDE 扩展",
      why: "迁移、批量修单测或通宵长任务里，默认模式往往做到一半就停下来汇报进度等你催“继续”。",
      effect: "开启目标模式：只要还没拿出实测证据覆盖全部交付项，系统会拦住提前结束并继续自检修复，直到真正完成或被你中止。",
      prompt: "/goal 把旧版 session cookie 鉴权迁到 OAuth2，并确保全部单测与集成测试通过"
    },
    {
      cmd: "/btw",
      tier: "全套餐 · App / CLI / IDE 扩展",
      why: "Agent 正在跑长任务，你突然想查个接口定义、配置项或刚才做过的决定，直接发消息会打断主任务并污染后续上下文。",
      effect: "从当前会话开一个只读旁白分叉：能读文件搜代码、共享已有上下文，主任务照常跑，答完不写回主对话历史。",
      prompt: "/btw 刚才排查到的 UserSession 接口是在哪两个文件里引用的？"
    },
    {
      cmd: "/boost",
      tier: "付费套餐 · App / CLI / IDE 扩展",
      why: "任务不是文件多，而是逻辑极深：偶发并发竞态、复杂内存/锁 Bug、核心算法性能瓶颈，单轮思考容易只修表象。",
      effect: "启动多代理深度推理闭环：由工作代理实现、挑刺代理反证击穿、再修复并实跑验证，反复打磨直至过关。",
      prompt: "/boost 定位库存扣减接口在高并发下偶发超卖的竞态根因，并补齐可复现并发测试"
    },
    {
      cmd: "/swarm  /  /teamwork",
      tier: "/swarm 全套餐 · /teamwork 付费套餐",
      why: "任务面广且能拆成多块独立工作（多包重构、多端排查），单代理串行做太慢；或项目跨数小时到数天需要多里程碑审计。",
      effect: "/swarm 拆给命名 Worker 并行执行 + 共享消息板 + @verifier 验收（CLI 按 Alt+S 看看板）；超长多阶段项目升级用 /teamwork。",
      prompt: "/swarm 分别给 api、web、worker 三个包补齐统一错误码与单测，全部通过后汇总变更"
    },
    {
      cmd: "/browser  /  /schedule",
      tier: "全套餐 · App / CLI / IDE 扩展",
      why: "改完前端要进真浏览器验证渲染和交互报错，或者想等 10 分钟后自动回查一次部署/CI 状态又不想干等。",
      effect: "/browser 委派浏览器子代理实测页面并截图；/schedule 注册非阻塞单次或 Cron 定时唤醒，释放当前对话。",
      prompt: "/browser 打开 http://localhost:3000/dashboard 验证图表渲染与控制台零报错并截图"
    },
    {
      cmd: "/compact  (+ /context)",
      tier: "全套餐 · App / CLI",
      why: "调研阶段读了大量文件与日志，上下文窗口越撑越满，不仅变慢变贵，还容易让旧日志干扰下一阶段注意力。",
      effect: "把已完成的对话压成结构化检查点（保留关键决策、路径、Artifact 与后台任务），零文件改动；后面可接新指令立刻续跑。",
      prompt: "/compact 保留前面的接口分析结论，接下来开始给新处理器补齐集成测试"
    },
    {
      cmd: "/learn",
      tier: "全套餐 · App / CLI / IDE 扩展",
      why: "花了二十分钟才教会 Agent 你们仓库的特殊测试参数或代码规范，关掉会话下次又得从头讲一遍。",
      effect: "自动复盘本轮纠偏记录，判定该沉淀为 Rule 还是 Skill，优先更新已有配置，并先出提案等你审阅后再落盘。",
      prompt: "/learn 记住本仓库运行集成测试必须加 --runInBand 且依赖本地 Redis 6380 端口"
    }
  ];

  let current = 0;

  function render(index) {
    current = index;
    const item = items[index];
    cmdEl.textContent = item.cmd;
    tierEl.textContent = item.tier;
    whyEl.textContent = item.why;
    effectEl.textContent = item.effect;
    promptEl.textContent = item.prompt;
    if (copyBtn) copyBtn.textContent = "复制示例";
    buttons.forEach((btn, i) => btn.setAttribute("aria-pressed", String(i === index)));
  }

  buttons.forEach((btn, i) => btn.addEventListener("click", () => render(i)));

  if (copyBtn && navigator.clipboard) {
    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(items[current].prompt);
        copyBtn.textContent = "已复制";
        setTimeout(() => {
          copyBtn.textContent = "复制示例";
        }, 1600);
      } catch {
        copyBtn.textContent = "请手动复制";
      }
    });
  }

  render(0);
})();
