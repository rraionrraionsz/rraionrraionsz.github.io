---
title: Loop 与 Graph 的最小实践：不用重框架，150 行纯 Python 搭出可控 AI Agent
description: 接续 Harness、Loop、Graph 三层架构视角，抛开重型编排框架，用纯 Python 标准库实现生产可用的最小 Loop（外部验收 + 错误指纹熔断）与最小 Graph（同层并行 + 硬门禁路由 + 按节点哈希断点续跑），附交互模拟沙盒与避坑清单。
section: 博客
cover: covers/loop-graph-minimal-practice.webp
order: -7
updated: "2026-12-20"
---

# Loop 与 Graph 的最小实践：不用重框架，150 行纯 Python 搭出可控 AI Agent

2026 年 12 月 20 日 · Rraion

> 前面两篇实战笔记把 **Harness**（确定性采数、只读工具白名单、`AGENTS.md` / `SKILL.md` 与离线回归门禁）拆得很透，上一篇[冷链售前工具构想](../turbohive-presales/index.md)也借 Whitemon 的 [Harness, Loop, Graph](https://x.com/0xWhitemon/status/2119430401701621865) 三层视角画了张业务草图。这篇不讲抽象概念，直接落到代码：**抛开动辄上万行的编排框架，用纯 Python 标准库、约 150 行代码，把生产可用的最小 Loop 和最小 Graph 亲手写出来并跑通。**

很多团队一做 AI Agent，容易滑向两个极端：

- **极端 A**：写一个裸 `while True` 不断把工具报错塞回对话，等模型自己说“我做完了”。结果要么在同一个报错里打转烧光额度，要么漏了关键约束还一本正经地交差。
- **极端 B**：单步任务还没跑稳，就先引入重型图编排框架、画二三十个节点，结果维护状态粘合代码的精力比写业务本身还多。

工程上更稳妥的办法是先把最小骨架跑明白：**Loop 负责把单点任务带外部验收地跑收敛，Graph 负责在必要时把多个脚本和 Loop 编排起来。** 把所有装饰剥干净后，这两层真正不可再减的原语其实少得惊人。

---

## 一、先定边界：什么时候只要 Loop，什么时候才上 Graph？

在写第一行代码前，先把 Harness、Loop、Graph 三层各自的职责和“坏掉时的症状”对齐清楚：

![Harness、Loop、Graph 三层分工与演进顺序](fig-three-layers.svg)
*点击图片可放大查看细节*

| 层级 | 解决的核心问题 | 缺位或失控时的典型表现 | 最小落地形态 |
| :--- | :--- | :--- | :--- |
| **Harness（底座）** | 模型能看见什么、能碰什么、怎么安全运行 | 误改文件、被日志提示词注入、原始数据撑爆上下文 | 确定性采数脚本 + 只读工具白名单 + `AGENTS.md` / `SKILL.md`（见[运维巡检实战](../pi-daily-ops-workflow/index.md)） |
| **Loop（单点收敛）** | 单任务内“生成 → 外部检验 → 按误差修正 → 止损” | 模型自评“好了”却抄错数字，或反复踩同个坑进入死循环 | `max_steps` + 外部 `verify()` + 错误指纹熔断 + `trace.jsonl` |
| **Graph（多路编排）** | 多步骤并行、硬门禁路由、上下文隔离与局部重跑 | 一处小改动要全链路重跑，或 LLM 绕过前置校验直接乱出报告 | 依赖图 DAG + 同层并发 + 条件边门禁 + 按节点哈希缓存 |

**一条非常管用的工程铁律：不要用上一层的复杂度，去修下一层的地基漏洞。** 如果单个 Loop 连格式和事实都守不住，把它硬拆成 15 个节点的 Graph 只会得到 15 倍难调试的胶水代码。

那什么时候才真正值得从单 Loop 升级到 Graph？盯紧下面 **4 个硬信号**，一条都没命中就先老老实实用 Loop：

1. **存在真正无依赖的并行子任务（Fan-out / Fan-in）**：例如端侧日志核查与平台指标核查互不依赖，可以同时跑，最后在汇合点对齐；
2. **存在绝不允许模型绕过的硬门禁或人工审批点**：例如证据样本不齐时，必须由代码直接路由到人工复核，连 LLM 都不该调用；
3. **两项职责放进同一段上下文会互相污染**：比如原始协议报文排查和对外话术起草，拆成两个节点只传递精炼 JSON 产物，注意力干净得多；
4. **需要局部重跑与断点续跑**：前序耗时步骤已经跑通，只改了某条分支的输入或下游提示词，不想从头烧一遍时间和额度。

---

## 二、先看运行效果：Loop 与 Graph 最小交互沙盒

在读完整代码之前，可以先在下面的交互沙盒里切一遍本文两份最小脚本的 **4 种典型运行路径**，直观感受“定向收敛”“同指纹熔断”“局部缓存命中”和“硬门禁零 LLM 拦截”分别是怎么发生的。

<div id="lg-sim" role="group" aria-label="Loop 与 Graph 最小实践交互沙盒">
  <div class="lg-head">
    <span class="lg-kicker">交互沙盒 · 对照下文 minimal_loop.py 与 minimal_graph.py 实测输出</span>
    <span id="lg-badge" class="lg-badge" data-tone="ok">Loop · status = passed · 2 / 4 步收敛</span>
  </div>
  <div class="lg-tabs" role="group" aria-label="选择运行场景">
    <button type="button" aria-pressed="true">1. Loop：第 2 轮收敛</button>
    <button type="button" aria-pressed="false">2. Loop：同错熔断</button>
    <button type="button" aria-pressed="false">3. Graph：局部缓存重跑</button>
    <button type="button" aria-pressed="false">4. Graph：硬门禁转人工</button>
  </div>
  <div aria-live="polite" aria-atomic="true">
    <p id="lg-summary" class="lg-summary"></p>
    <div id="lg-nodes" class="lg-nodes"></div>
    <pre id="lg-trace" class="lg-trace"></pre>
  </div>
</div>

<style>
#lg-sim{margin:1.35em 0;padding:clamp(14px,2.8vw,24px);border-radius:16px;background:#0b162c;color:#edf4ff;border:1px solid #223557;line-height:1.6}
#lg-sim .lg-head{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;justify-content:space-between;margin-bottom:12px}
#lg-sim .lg-kicker{font-size:.82em;color:#9cb3d4}
#lg-sim .lg-badge{font-size:.8em;font-weight:700;padding:4px 11px;border-radius:999px;background:#133a2c;color:#7ef0be;border:1px solid #1f6d4f}
#lg-sim .lg-badge[data-tone=err]{background:#3e1720;color:#ffa4aa;border-color:#8a2c3b}
#lg-sim .lg-badge[data-tone=info]{background:#152e59;color:#93c5fd;border-color:#2b5ca8}
#lg-sim .lg-badge[data-tone=warn]{background:#3f2a10;color:#fcd37d;border-color:#915f18}
#lg-sim .lg-tabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:0 0 14px}
@media(max-width:700px){#lg-sim .lg-tabs{grid-template-columns:repeat(2,minmax(0,1fr))}}
#lg-sim .lg-tabs button{background:#152544;color:#d6e6ff;border:1px solid #2a4068;border-radius:9px;font:inherit;font-size:.85em;font-weight:600;cursor:pointer;min-height:44px;padding:6px 8px;transition:background .15s,border-color .15s}
#lg-sim .lg-tabs button:hover{border-color:#6895ff}
#lg-sim .lg-tabs button[aria-pressed=true]{background:#2b63f0;color:#ffffff;border-color:#78a2ff}
#lg-sim .lg-tabs button:focus-visible{outline:2px solid #93c5fd;outline-offset:2px}
#lg-sim .lg-summary{margin:0 0 12px;padding:10px 12px;border-radius:10px;background:#11203d;color:#dce9ff;font-size:.92em}
#lg-sim .lg-nodes{display:grid;grid-template-columns:repeat(auto-fit,minmax(132px,1fr));gap:8px;margin-bottom:12px}
#lg-sim .lg-node{padding:10px 12px;border-radius:10px;background:#132340;border:1px solid #294066}
#lg-sim .lg-node strong{display:block;font-size:.88em;color:#f8fbff;margin-bottom:3px}
#lg-sim .lg-node span{display:block;font-size:.8em;color:#a8bedd}
#lg-sim .lg-node[data-state=ok]{border-color:#229464;background:#0e2a24}
#lg-sim .lg-node[data-state=ok] span{color:#86efac}
#lg-sim .lg-node[data-state=err]{border-color:#c2414b;background:#2f141d}
#lg-sim .lg-node[data-state=err] span{color:#fca5a5}
#lg-sim .lg-node[data-state=warn]{border-color:#b87516;background:#2e2111}
#lg-sim .lg-node[data-state=warn] span{color:#fcd37d}
#lg-sim .lg-node[data-state=cache]{border-color:#3b76f6;background:#10244a}
#lg-sim .lg-node[data-state=cache] span{color:#93c5fd}
#lg-sim .lg-node[data-state=run]{border-color:#7c5cff;background:#1e1942}
#lg-sim .lg-node[data-state=run] span{color:#c4b5fd}
#lg-sim .lg-node[data-state=skip]{border-style:dashed;border-color:#455878;opacity:.76}
#lg-sim .lg-trace{margin:0;padding:12px 14px;border-radius:10px;background:#060c19;border:1px solid #1c2d4d;color:#b8d4ff;font-family:Consolas,"SFMono-Regular",Menlo,monospace;font-size:.8em;line-height:1.55;overflow-x:auto;white-space:pre-wrap;word-break:break-word}
</style>
<script src="sandbox.js" defer></script>

---

## 三、Loop 的最小实践：65 行纯 Python 守住 5 条底线

很多人以为 Agent Loop 就是 `while not done: response = llm(messages)`。但在生产里，这样写很快就会失控。一个真正经得起无人值守考验的最小 Loop，至少要钉死下面 **5 个不可再减的原语**：

![最小生产级 Loop 解剖：5 个不可再减原语](fig-minimal-loop.svg)
*点击图片可放大查看细节*

1. **外部确定性验收器（`verify_fn`）**：绝不让大模型自己宣布“任务已完成”。验收函数由纯代码编写，只检查客观事实——必填结构字段齐不齐、硬阈值告警级别有没有被私自降级、引用的核心指标与真值快照是否一致。
2. **精确错误回灌（Actionable Feedback）**：验收失败时，不要泛泛回复“格式不对请重试”，而是返回机器可读的误差清单（如 `["missing:actions", "level_floor:must_be_critical", "fact_mismatch:err_5xx=2"]`），下一轮模型能直奔问题修。
3. **硬预算封顶（`max_steps`）**：明确迭代上限（生产中再叠上单次调用 `timeout`），彻底杜绝无限循环。
4. **错误指纹停滞熔断（`error_fingerprint` + `max_repeats`）**：把排序后的错误列表做哈希。如果模型连续两轮触发**一模一样的错误指纹**，说明当前提示词或上下文已经卡死（Doom Loop），立刻返回 `stagnated` 提前止损，不必白白烧光剩余步数。
5. **结构化退出状态 + `trace.jsonl` 落盘**：明确返回 `passed / stagnated / budget_exhausted`，让调用方决定是直接发布、走兜底模板还是转人工；同时每轮追加一行 JSONL，既方便排障，也能直接沉淀为[离线回归集](../harness2-auto-harness-ops/index.md)的失败样本。

### 完整可运行代码：`minimal_loop.py`

零第三方依赖，Python 3.10+ 直接 `python3 minimal_loop.py` 即可跑出“2 轮收敛”与“同错熔断”两种轨迹：

```python
from __future__ import annotations

import hashlib
import json
import time
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any, Callable


@dataclass
class LoopResult:
    status: str  # "passed" | "stagnated" | "budget_exhausted"
    steps: int
    output: dict[str, Any] | None
    errors: list[str]
    trace_path: str


def error_fingerprint(errors: list[str]) -> str:
    payload = json.dumps(sorted(errors), ensure_ascii=False)
    return hashlib.sha256(payload.encode()).hexdigest()[:12]


def run_minimal_loop(
    facts: dict[str, Any],
    act_fn: Callable[[dict[str, Any], list[str], int], dict[str, Any]],
    verify_fn: Callable[[dict[str, Any], dict[str, Any]], list[str]],
    *,
    max_steps: int = 4,
    max_repeats: int = 2,
    trace_path: str | Path = "trace.jsonl",
) -> LoopResult:
    """最小生产级 Agent Loop：有界预算 + 外部验收 + 停滞熔断 + 轨迹落盘。"""
    trace_file = Path(trace_path)
    feedback: list[str] = []
    last_fp: str | None = None
    repeat_count = 0
    draft: dict[str, Any] | None = None

    for step in range(1, max_steps + 1):
        t0 = time.perf_counter()
        draft = act_fn(facts, feedback, step)
        errors = verify_fn(draft, facts)
        fp = error_fingerprint(errors) if errors else "ok"
        elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)

        with trace_file.open("a", encoding="utf-8") as f:
            f.write(
                json.dumps(
                    {
                        "step": step,
                        "ok": not errors,
                        "fingerprint": fp,
                        "errors": errors,
                        "elapsed_ms": elapsed_ms,
                    },
                    ensure_ascii=False,
                )
                + "\n"
            )

        if not errors:
            return LoopResult("passed", step, draft, [], str(trace_file))

        repeat_count = repeat_count + 1 if fp == last_fp else 1
        last_fp = fp
        if repeat_count >= max_repeats:
            return LoopResult("stagnated", step, draft, errors, str(trace_file))

        feedback = errors

    return LoopResult("budget_exhausted", max_steps, draft, feedback, str(trace_file))


def verify_ops_brief(draft: dict[str, Any], facts: dict[str, Any]) -> list[str]:
    """确定性外部验收器：不靠模型自评，只核对结构字段与硬指标。"""
    errors: list[str] = []
    for key in ("level", "err_5xx", "summary", "actions"):
        if key not in draft or draft[key] in (None, "", []):
            errors.append(f"missing:{key}")

    need_critical = facts["err_5xx"] > 0 or facts["tls_days"] < 7
    if need_critical and draft.get("level") != "critical":
        errors.append("level_floor:must_be_critical")

    if draft.get("err_5xx") != facts["err_5xx"]:
        errors.append(f"fact_mismatch:err_5xx={facts['err_5xx']}")
    return errors


if __name__ == "__main__":
    facts = {"err_5xx": 2, "tls_days": 5, "uv": 128}

    # 演示 1：第 1 轮漏写 actions、抄错指标且误判健康；第 2 轮收到精确 diff 后收敛
    def improving_agent(f: dict[str, Any], feedback: list[str], step: int) -> dict[str, Any]:
        if step == 1:
            return {"level": "healthy", "err_5xx": 0, "summary": "今日整体平稳，流量 128 UV。"}
        return {
            "level": "critical",
            "err_5xx": f["err_5xx"],
            "summary": f"发现 {f['err_5xx']} 次 5xx 报错且 TLS 仅剩 {f['tls_days']} 天。",
            "actions": ["排查 5xx 上游日志", "立即续签 TLS 证书"],
        }

    # 演示 2：坏提示词连续两轮犯同样错误 → 触发停滞熔断，提前止损
    def stubborn_agent(f: dict[str, Any], feedback: list[str], step: int) -> dict[str, Any]:
        return {"level": "healthy", "err_5xx": 0, "summary": "一切正常"}

    for path in (Path("/tmp/loop_pass.jsonl"), Path("/tmp/loop_stagnate.jsonl")):
        path.unlink(missing_ok=True)

    r1 = run_minimal_loop(facts, improving_agent, verify_ops_brief, trace_path="/tmp/loop_pass.jsonl")
    r2 = run_minimal_loop(facts, stubborn_agent, verify_ops_brief, trace_path="/tmp/loop_stagnate.jsonl")
    print("CASE 1 (收敛):", json.dumps(asdict(r1), ensure_ascii=False))
    print("CASE 2 (熔断):", json.dumps(asdict(r2), ensure_ascii=False))
```

实测输出：

```text
CASE 1 (收敛): {"status": "passed", "steps": 2, "output": {"level": "critical", "err_5xx": 2, "summary": "发现 2 次 5xx 报错且 TLS 仅剩 5 天。", "actions": ["排查 5xx 上游日志", "立即续签 TLS 证书"]}, "errors": [], "trace_path": "/tmp/loop_pass.jsonl"}
CASE 2 (熔断): {"status": "stagnated", "steps": 2, "output": {"level": "healthy", "err_5xx": 0, "summary": "一切正常"}, "errors": ["missing:actions", "level_floor:must_be_critical", "fact_mismatch:err_5xx=2"], "trace_path": "/tmp/loop_stagnate.jsonl"}
```

顺手记一个写这段 Demo 时当场踩到的真实小坑：我第一版验收器图省事写了 `str(facts["err_5xx"]) not in summary`，结果 `err_5xx = 2` 竟然匹配上了 `"流量 128 UV"` 里的字符 `"2"`，漏报了一次事实错误！**这也是为什么外部验收尽量核对结构化字段（`draft["err_5xx"] == facts["err_5xx"]`），而不是对自然语言做松散子串匹配。**

### 怎么接入真实大模型或 Pi CLI？

因为 `run_minimal_loop` 把循环骨架和模型调用彻底解耦，切换成真实的无头 `pi -p`（或任意 OpenAI / Gemini SDK）只需要替换 `act_fn`，循环控制逻辑一行不用动：

```python
import subprocess

def pi_act(facts: dict, feedback: list[str], step: int) -> dict:
    prompt = (
        f"只输出合法 JSON，包含 level/err_5xx/summary/actions。\n"
        f"事实快照：{json.dumps(facts, ensure_ascii=False)}\n"
        f"上轮未通过项（请逐条修正）：{feedback or '无'}"
    )
    proc = subprocess.run(
        ["pi", "--no-session", "--tools", "read,grep,find,ls", "-p", prompt],
        capture_output=True, text=True, timeout=90, check=False,
    )
    try:
        return json.loads(proc.stdout.strip())
    except json.JSONDecodeError:
        return {}  # 返回空字典，自然由 verify_fn 报 missing:* 并触发下一轮修正
```

---

## 四、Graph 的最小实践：85 行纯 Python 实现「Graph of Loops」

单点 Loop 跑稳之后，再来看 Graph。做 Graph 最容易犯的错，是把所有步骤都塞成 LLM 节点、在节点之间透传几万字的完整对话记录。

更干净的工程范式是 **Graph of Loops**：把确定性脚本和有界 Loop 都包装成统一契约的 `Node`，由一层极薄的调度器负责四件事：

![最小 Graph of Loops 执行与按节点哈希断点续跑架构图](fig-minimal-graph.svg)
*点击图片可放大查看细节*

1. **极简节点契约（`Node`）**：每个节点只声明 4 项元数据——`deps`（上游依赖）、`input_keys`（只订阅自己关心的初始字段，避免不相关变更击穿缓存）、`version`（改规则或提示词时把 `"v1"` 升成 `"v2"`，主动失效旧缓存）和可选的 `when`（条件路由边）。
2. **同层无依赖自动并发**：每一轮扫出“所有前置依赖已完成”的就绪节点，交给 `ThreadPoolExecutor` 并行跑完，自然形成 Fan-out / Fan-in。
3. **确定性条件门禁（`when`）**：像 `join_gate` 这样决定“能不能进入出稿环节”的判断完全用确定性代码写死。设备端缺样时，`draft_brief` 会被直接标为 `skipped`，连一次大模型调用都不会触发。
4. **按节点哈希原子断点续跑（`graph_state.json`）**：以 `sha256(node + version + sliced_inputs + dep_outputs)` 作为缓存键，每层跑完用 `.tmp → replace` 原子落盘。同时约好一条小规则：**未收敛的 Loop 结果返回 `"__no_cache__": True`**，绝不让一次临时失败污染后续缓存。

### 完整可运行代码：`minimal_graph.py`

与上面的 `minimal_loop.py` 放在同一目录，运行 `python3 minimal_graph.py`，直接连续演示三轮真实场景（首次并行执行 → 单分支变更缓存命中 → 缺样硬门禁拦截）：

```python
from __future__ import annotations

import hashlib
import json
import time
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable

from minimal_loop import run_minimal_loop, verify_ops_brief


@dataclass(frozen=True)
class Node:
    name: str
    fn: Callable[[dict[str, Any]], dict[str, Any]]
    deps: tuple[str, ...] = ()
    input_keys: tuple[str, ...] = ()                      # 仅订阅自己关心的初始输入字段
    version: str = "v1"                                   # 规则或提示词改版时递增，主动失效缓存
    when: Callable[[dict[str, Any]], bool] | None = None  # 条件边：返回 False 时跳过


def stable_hash(obj: Any) -> str:
    raw = json.dumps(obj, sort_keys=True, ensure_ascii=False)
    return hashlib.sha256(raw.encode()).hexdigest()[:16]


def run_minimal_graph(
    nodes: list[Node],
    initial_inputs: dict[str, Any],
    *,
    checkpoint_path: str | Path = "graph_state.json",
    max_hops: int = 20,
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    """最小生产级 Graph：并行分层执行 + 确定性条件路由 + 按输入哈希断点续跑。"""
    ckpt_file = Path(checkpoint_path)
    cache: dict[str, dict[str, Any]] = (
        json.loads(ckpt_file.read_text(encoding="utf-8")) if ckpt_file.exists() else {}
    )
    node_map = {n.name: n for n in nodes}
    outputs: dict[str, Any] = {"__input__": initial_inputs}
    done: set[str] = set()
    events: list[dict[str, Any]] = []
    hops = 0

    while len(done) < len(nodes):
        hops += 1
        if hops > max_hops:
            raise RuntimeError(f"Graph exceeded max_hops={max_hops} (possible cycle)")

        ready = [n for n in nodes if n.name not in done and all(d in done for d in n.deps)]
        if not ready:
            unresolved = sorted(set(node_map) - done)
            raise RuntimeError(f"Unsatisfiable dependencies or cycle: {unresolved}")

        runnable: list[tuple[Node, dict[str, Any], str]] = []
        for n in ready:
            # 1) 上游被跳过或条件边不满足 → 当前节点标记为 skipped
            if any(outputs.get(d, {}).get("__skipped__") for d in n.deps) or (
                n.when and not n.when(outputs)
            ):
                outputs[n.name] = {"__skipped__": True}
                done.add(n.name)
                events.append({"node": n.name, "action": "skipped"})
                continue

            # 2) 按“节点名 + 版本 + 订阅输入 + 上游输出”计算哈希，命中缓存则跳过
            sliced_input = {k: initial_inputs[k] for k in n.input_keys if k in initial_inputs}
            node_input = {"__input__": sliced_input, **{d: outputs[d] for d in n.deps}}
            in_hash = stable_hash({"node": n.name, "ver": n.version, "input": node_input})
            cached = cache.get(n.name)
            if cached and cached.get("input_hash") == in_hash:
                outputs[n.name] = cached["output"]
                done.add(n.name)
                events.append({"node": n.name, "action": "cached", "hash": in_hash[:8]})
                continue

            runnable.append((n, node_input, in_hash))

        # 3) 同一层无依赖冲突的就绪节点并行执行（Fan-out / Fan-in）
        if runnable:
            def _exec(item: tuple[Node, dict[str, Any], str]) -> tuple[str, str, dict[str, Any], float]:
                node, n_in, h = item
                t0 = time.perf_counter()
                res = node.fn(n_in)
                return node.name, h, res, round((time.perf_counter() - t0) * 1000, 2)

            with ThreadPoolExecutor(max_workers=len(runnable)) as pool:
                for name, in_hash, res, ms in pool.map(_exec, runnable):
                    outputs[name] = res
                    if not res.get("__no_cache__"):
                        cache[name] = {"input_hash": in_hash, "output": res}
                    done.add(name)
                    events.append({"node": name, "action": "executed", "hash": in_hash[:8], "ms": ms})

            # 每层原子落盘，任意节点失败都能从断点续跑
            tmp = ckpt_file.with_suffix(".tmp")
            tmp.write_text(json.dumps(cache, ensure_ascii=False, indent=2), encoding="utf-8")
            tmp.replace(ckpt_file)

    return outputs, events


if __name__ == "__main__":
    def check_device(ctx: dict[str, Any]) -> dict[str, Any]:
        time.sleep(0.05)  # 模拟设备端日志核查
        n = ctx["__input__"]["device_samples"]
        return {"device_ok": n >= 3, "samples": n}

    def check_platform(ctx: dict[str, Any]) -> dict[str, Any]:
        time.sleep(0.05)  # 模拟平台侧统计核查
        return {
            "platform_ok": True,
            "err_5xx": ctx["__input__"]["err_5xx"],
            "tls_days": ctx["__input__"]["tls_days"],
        }

    def join_gate(ctx: dict[str, Any]) -> dict[str, Any]:
        ok = ctx["check_device"]["device_ok"] and ctx["check_platform"]["platform_ok"]
        return {
            "route": "draft" if ok else "escalate",
            "reason": "evidence_complete" if ok else "device_samples_missing",
        }

    def draft_brief(ctx: dict[str, Any]) -> dict[str, Any]:
        facts = {
            "err_5xx": ctx["check_platform"]["err_5xx"],
            "tls_days": ctx["check_platform"]["tls_days"],
        }

        def fake_llm(f: dict[str, Any], fb: list[str], step: int) -> dict[str, Any]:
            if step == 1:
                return {"level": "healthy", "err_5xx": -1, "summary": "初稿漏掉关键字段"}
            urgent = f["err_5xx"] > 0 or f["tls_days"] < 7
            return {
                "level": "critical" if urgent else "healthy",
                "err_5xx": f["err_5xx"],
                "summary": f"5xx={f['err_5xx']}，TLS 剩余 {f['tls_days']} 天。",
                "actions": ["核查上游 5xx", "安排续签证书"] if urgent else ["保持例行巡检"],
            }

        res = run_minimal_loop(facts, fake_llm, verify_ops_brief, trace_path="/tmp/graph_loop.jsonl")
        return {
            "loop_status": res.status,
            "steps": res.steps,
            "brief": res.output,
            "__no_cache__": res.status != "passed",  # 未收敛的结果不污染缓存
        }

    def escalate_human(ctx: dict[str, Any]) -> dict[str, Any]:
        return {"ticket": "MANUAL_REVIEW", "reason": ctx["join_gate"]["reason"]}

    workflow = [
        Node("check_device", check_device, input_keys=("device_samples",)),
        Node("check_platform", check_platform, input_keys=("err_5xx", "tls_days")),
        Node("join_gate", join_gate, deps=("check_device", "check_platform")),
        Node(
            "draft_brief",
            draft_brief,
            deps=("join_gate", "check_platform"),
            when=lambda out: out["join_gate"]["route"] == "draft",
        ),
        Node(
            "escalate_human",
            escalate_human,
            deps=("join_gate",),
            when=lambda out: out["join_gate"]["route"] == "escalate",
        ),
    ]

    ckpt = Path("/tmp/minimal_graph_state.json")
    ckpt.unlink(missing_ok=True)
    Path("/tmp/graph_loop.jsonl").unlink(missing_ok=True)

    print("=== Run 1: 完整证据（并行双路 → 门禁放行 → Loop 出稿） ===")
    out1, ev1 = run_minimal_graph(
        workflow, {"device_samples": 3, "err_5xx": 2, "tls_days": 5}, checkpoint_path=ckpt
    )
    print(json.dumps(ev1, ensure_ascii=False))

    print("\n=== Run 2: 仅平台指标变化（check_device 缓存命中，仅重跑受影响链路） ===")
    out2, ev2 = run_minimal_graph(
        workflow, {"device_samples": 3, "err_5xx": 0, "tls_days": 30}, checkpoint_path=ckpt
    )
    print(json.dumps(ev2, ensure_ascii=False))

    print("\n=== Run 3: 设备端缺样（硬门禁拦截 → 直转人工复核，不调 LLM） ===")
    out3, ev3 = run_minimal_graph(
        workflow, {"device_samples": 2, "err_5xx": 0, "tls_days": 30}, checkpoint_path=ckpt
    )
    print(json.dumps(ev3, ensure_ascii=False))
    print("escalate_human:", json.dumps(out3["escalate_human"], ensure_ascii=False))
```

实测输出：

```text
=== Run 1: 完整证据（并行双路 → 门禁放行 → Loop 出稿） ===
[{"node": "check_device", "action": "executed", "hash": "d9e02aef", "ms": 50.14},
 {"node": "check_platform", "action": "executed", "hash": "90baa329", "ms": 50.11},
 {"node": "join_gate", "action": "executed", "hash": "0915bd88", "ms": 0.0},
 {"node": "escalate_human", "action": "skipped"},
 {"node": "draft_brief", "action": "executed", "hash": "23d3d2cd", "ms": 0.49}]

=== Run 2: 仅平台指标变化（check_device 缓存命中，仅重跑受影响链路） ===
[{"node": "check_device", "action": "cached", "hash": "d9e02aef"},
 {"node": "check_platform", "action": "executed", "hash": "2d9d6348", "ms": 50.11},
 {"node": "join_gate", "action": "executed", "hash": "9f58f628", "ms": 0.0},
 {"node": "escalate_human", "action": "skipped"},
 {"node": "draft_brief", "action": "executed", "hash": "f53e81d6", "ms": 0.75}]

=== Run 3: 设备端缺样（硬门禁拦截 → 直转人工复核，不调 LLM） ===
[{"node": "check_platform", "action": "cached", "hash": "2d9d6348"},
 {"node": "check_device", "action": "executed", "hash": "35a83ffb", "ms": 50.11},
 {"node": "join_gate", "action": "executed", "hash": "4b5802db", "ms": 0.0},
 {"node": "draft_brief", "action": "skipped"},
 {"node": "escalate_human", "action": "executed", "hash": "37c88fd3", "ms": 0.0}]
escalate_human: {"ticket": "MANUAL_REVIEW", "reason": "device_samples_missing"}
```

留意这三轮里最关键的细节：Run 2 改了平台指标，`check_device` 稳稳命中 `d9e02aef`；Run 3 改了设备采样，`check_platform` 反过来命中 `2d9d6348`，而且 `join_gate` 把 `draft_brief` 直接短路跳过。**不需要装任何 SDK，不到 90 行代码，就已经拿到了编排框架最核心的四个生产能力。**

---

## 五、接回真实项目与 5 个高频避坑点

把这两份最小脚本放回我最近正在做的两个实际场景里，定位一下子就很清楚：

| 落地场景 | Harness（先搭） | 最小 Loop（核心） | 最小 Graph（按需引入） |
| :--- | :--- | :--- | :--- |
| **[Pi 每日运维巡检](../pi-daily-ops-workflow/index.md)** | `collect.py` 脱敏采数 + `--tools read,grep,find,ls` + `AGENTS.md` | 把单次调用升级为 `run_minimal_loop`：`validate_report` 核对 6 章节与核心指标，不通过带 diff 重试 1 次，仍失败走兜底报告 | 单站点其实**不需要 Graph**；未来扩展到 3 个以上站点并行采数 + 汇总周报时，再套 85 行 Graph 壳即可 |
| **[冷链 PoC 售前核验](../turbohive-presales/index.md)** | 统一测试编号、时区、阈值与脱敏回放样例 | 用外部验收表校验每条客户答复是否把「样例演示」误写成「已实测通过」 | 天然适合最小 Graph：车端日志与平台回执双路并发，修改接收端去重规则时保留车端缓存，证据不齐直接阻断发客户 |

### 最小实践最容易踩的 5 个坑

1. **把整个全局输入塞进节点缓存哈希**：一开始我忘了给 `Node` 加 `input_keys`，结果只改一个平台字段就把 `check_device` 的缓存也一起击穿了。每个节点只订阅自己真正用到的切片，才能真正享受局部重跑。
2. **用松散子串做外部验收**：像前面遇到的 `str(2) in "128 UV"` 误匹配，会让验收器形同虚设。优先核对强类型 JSON 字段，再对必须出现在正文里的数值使用带边界的正则或解析器。
3. **把失败或降级输出写进断点缓存**：外部 API 超时或 Loop 触发 `stagnated` 时，如果顺手落盘进 `graph_state.json`，下次重跑就会把坏结果当缓存复用。务必用 `__no_cache__` 把未收敛产物挡在缓存之外。
4. **节点之间透传整段原始聊天记录**：Graph 节点之间应该只传递精炼、可序列化的结构化产物（JSON / 文件路径），把大段日志与推理过程留在各自的 `trace.jsonl` 里。
5. **什么时候才需要换成专业框架？** 当你真正遇到**跨进程/跨天暂停等待人工审批、分布式队列重试、多租户状态持久化与可视化追踪**时，再把这套清晰的节点契约迁移到 LangGraph、Temporal 或自建持久化队列上。反过来，如果你连 150 行标准库版本都理不顺节点边界，换再重的框架也只会把混乱放大。

---

## 小结

写完这两份最小实现，再回头看 **Harness / Loop / Graph** 三层模型，其实可以压成三句很好记的检查清单：

- **Harness** 决定模型会不会闯祸、看到的事实准不准；
- **Loop** 靠「外部验收 + 精确 diff + 同错熔断 + 轨迹落盘」把单点任务跑收敛；
- **Graph** 靠「并行分层 + 硬门禁路由 + 节点哈希续跑」把确定性脚本和有界 Loop 拼成可靠流水线。

下一次想给业务加一个 AI Agent，不妨先把 65 行的 `minimal_loop.py` 跑通，等真的出现“并行、硬门禁或局部重跑”的痛点，再套上 85 行的 `minimal_graph.py`。保持骨架透明，系统才真正握在你自己手里。

### 延伸阅读
- 本站前篇：[冷链车断网十分钟，超温还能报警吗？我想用 TurboHive 做的售前工具](../turbohive-presales/index.md)
- 本站前篇：[读懂 Harness²、auto-harness 与 Jev 决策层：让每日 AI 运维巡检从“静态脚本”走向“可控自进化”](../harness2-auto-harness-ops/index.md)
- 本站前篇：[用 Pi 搭建全自动每日运维巡检工作流：从思路设计到后台上线](../pi-daily-ops-workflow/index.md)
- 本站合集：[Pi 终端 AI 智能体完全指南（全 12 篇）](../pi-guide/index.md)
- 启发原文（Whitemon）：[Harness, Loop, Graph: The 3 Layers That Decide If Your AI Agent Works](https://x.com/0xWhitemon/status/2119430401701621865)
