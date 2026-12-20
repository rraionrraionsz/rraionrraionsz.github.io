(() => {
  const root = document.getElementById("lg-sim");
  if (!root) return;

  const buttons = Array.from(root.querySelectorAll(".lg-tabs button"));
  const badgeEl = root.querySelector("#lg-badge");
  const summaryEl = root.querySelector("#lg-summary");
  const nodesEl = root.querySelector("#lg-nodes");
  const traceEl = root.querySelector("#lg-trace");

  const scenarios = [
    {
      badge: "Loop · status = passed · 2 / 4 步收敛",
      tone: "ok",
      summary:
        "第 1 轮模型漏写 actions 且误把 level 写成 healthy；外部 verify() 返回精确错误清单，第 2 轮定向修复后立即收敛退出，避免多余消耗。",
      nodes: [
        { name: "Step 1 · act_fn()", state: "warn", detail: "初稿：healthy / err_5xx=0" },
        { name: "Step 1 · verify()", state: "err", detail: "拦截 3 项错误 · fp=3d400f2b" },
        { name: "Step 2 · act_fn()", state: "run", detail: "带精确 diff 定向修正" },
        { name: "Step 2 · verify()", state: "ok", detail: "0 错误 → status: passed" }
      ],
      trace: [
        '{"step": 1, "ok": false, "fingerprint": "3d400f2b6355", "errors": ["missing:actions", "level_floor:must_be_critical", "fact_mismatch:err_5xx=2"]}',
        '{"step": 2, "ok": true,  "fingerprint": "ok",           "errors": []}'
      ]
    },
    {
      badge: "Loop · status = stagnated · 第 2 轮熔断止损",
      tone: "err",
      summary:
        "提示词失效导致模型连犯两次完全相同的错误（同一指纹 3d400f2b6355）。停滞熔断器在第 2 轮立刻叫停，省下第 3、4 轮无效 Token 消耗并交由兜底流程。",
      nodes: [
        { name: "Step 1 · verify()", state: "err", detail: "报错指纹 fp=3d400f2b（第 1 次）" },
        { name: "Step 2 · verify()", state: "err", detail: "同指纹 fp=3d400f2b（第 2 次）" },
        { name: "Circuit Breaker", state: "err", detail: "repeat_count == 2 → 立刻熔断" },
        { name: "Step 3-4 · 预算", state: "skip", detail: "已跳过 · 节省 50% 调用预算" }
      ],
      trace: [
        '{"step": 1, "ok": false, "fingerprint": "3d400f2b6355", "errors": ["missing:actions", "level_floor:must_be_critical", "fact_mismatch:err_5xx=2"]}',
        '{"step": 2, "ok": false, "fingerprint": "3d400f2b6355", "errors": ["missing:actions", "level_floor:must_be_critical", "fact_mismatch:err_5xx=2"]}',
        '// repeat_count >= max_repeats(2) -> return LoopResult(status="stagnated")'
      ]
    },
    {
      badge: "Graph · 仅平台指标变更 · 1 节点命中缓存",
      tone: "info",
      summary:
        "承接上一轮 graph_state.json，仅平台侧 err_5xx 与 tls_days 变化。因为按 input_keys 切片算哈希，check_device 0ms 复用缓存，仅重跑受影响的 3 个节点。",
      nodes: [
        { name: "check_device", state: "cache", detail: "cached (hash d9e02aef · 0ms)" },
        { name: "check_platform", state: "run", detail: "executed (hash 2d9d6348)" },
        { name: "join_gate", state: "ok", detail: "route = draft（双路齐备）" },
        { name: "draft_brief (Loop)", state: "ok", detail: "内嵌 Loop 2 轮收敛出稿" }
      ],
      trace: [
        '{"node": "check_device",   "action": "cached",   "hash": "d9e02aef"}',
        '{"node": "check_platform", "action": "executed", "hash": "2d9d6348", "ms": 50.11}',
        '{"node": "join_gate",      "action": "executed", "hash": "9f58f628", "ms": 0.0}',
        '{"node": "escalate_human", "action": "skipped"}',
        '{"node": "draft_brief",    "action": "executed", "hash": "f53e81d6", "ms": 0.75}'
      ]
    },
    {
      badge: "Graph · 设备端缺样 · 硬门禁拦截零 LLM 消耗",
      tone: "warn",
      summary:
        "device_samples 降至 2（未达 3 条下限）。check_platform 直接命中缓存，join_gate 确定性切到 escalate 分支：draft_brief 被彻底跳过，零大模型调用。",
      nodes: [
        { name: "check_platform", state: "cache", detail: "cached (hash 2d9d6348 · 0ms)" },
        { name: "check_device", state: "warn", detail: "device_ok = false (2/3)" },
        { name: "join_gate", state: "err", detail: "route = escalate（拦截）" },
        { name: "draft_brief", state: "skip", detail: "skipped · 0 Token 消耗" },
        { name: "escalate_human", state: "warn", detail: "生成 MANUAL_REVIEW 工单" }
      ],
      trace: [
        '{"node": "check_platform", "action": "cached",   "hash": "2d9d6348"}',
        '{"node": "check_device",   "action": "executed", "hash": "35a83ffb", "ms": 50.11}',
        '{"node": "join_gate",      "action": "executed", "hash": "4b5802db", "ms": 0.0}',
        '{"node": "draft_brief",    "action": "skipped"}',
        '{"node": "escalate_human", "action": "executed", "hash": "37c88fd3", "ms": 0.0}'
      ]
    }
  ];

  function render(index) {
    const s = scenarios[index];
    badgeEl.textContent = s.badge;
    badgeEl.dataset.tone = s.tone;
    summaryEl.textContent = s.summary;
    nodesEl.innerHTML = "";
    s.nodes.forEach((n) => {
      const card = document.createElement("div");
      card.className = "lg-node";
      card.dataset.state = n.state;
      const title = document.createElement("strong");
      title.textContent = n.name;
      const meta = document.createElement("span");
      meta.textContent = n.detail;
      card.append(title, meta);
      nodesEl.appendChild(card);
    });
    traceEl.textContent = s.trace.join("\n");
    buttons.forEach((btn, i) => btn.setAttribute("aria-pressed", String(i === index)));
  }

  buttons.forEach((btn, i) => btn.addEventListener("click", () => render(i)));
  render(0);
})();
