---
title: 冷链车断网十分钟，超温还能报警吗？我想用 TurboHive 做的售前工具
description: 同一条温度曲线，为什么会有两种告警时间？从 Pi 巡检、工单工作台和 TurboHive 原型出发，用 Harness、Loop、Graph 设计一场能复测的冷链演示。
section: 博客
cover: covers/turbohive-presales.webp
order: -6
updated: "2026-12-20"
---

# 冷链车断网十分钟，超温还能报警吗？我想用 TurboHive 做的售前工具

2026 年 12 月 20 日 · Rraion

> 车进隧道，十分钟没信号。中途冷机出了问题，司机什么时候知道？我坐在调度室，什么时候能看到？等车出来，我还能查到这段温度吗？

假设我正在给客户演示冷链监控。大屏上有车辆位置、温度曲线和一列红色告警。客户问了上面这几个问题，我把鼠标移到曲线最高点，提示框写着「10:03，9.2 °C」。

**光看这张图，我答不出来。**

这条记录可能在 10:03 就到了平台，也可能是车在 10:10 驶出隧道后才补传的。两种情况下，回看历史曲线几乎一模一样。可对调度员来说，中间差了七分钟。

读完 Whitemon 的 [Harness, Loop, Graph: The 3 Layers That Decide If Your AI Agent Works](https://x.com/0xWhitemon/status/2119430401701621865)，我想把这套思路放到自己更熟悉的工作里试试。做嵌入式时，我习惯沿着传感器、固件、报文一路查到平台。做售前时，顺序刚好可以倒过来，先问客户在哪一刻需要做什么决定，再往回找证据。

下面用一组自拟的冷链数据，讲讲我已有的项目能帮上什么忙，以及我接下来想给 TurboHive 做哪些工具。文中的阈值和时延只用于演示，不代表产品规格或交付承诺。

## 一、把同一趟车跑四遍

先定一条方便复测的规则。每分钟采一次温度，**连续三个整分钟的读数都高于 8 °C**，就满足本次演示的超温条件。假设 10:00 到 10:10 之间车辆断网，终端在 10:01、10:02、10:03 分别采到 8.4、8.9 和 9.2 °C。为了单独看清传输的影响，先忽略正常联网时的传输和计算耗时。

先在「正常联网」和「断网补传」之间切换，留意最后两行时间。再试试改掉或删掉中间那个读数。

<div id="th-replay" role="group" aria-label="冷链温度模拟回放">
  <div class="th-caption">模拟回放 · 同一台车 · 同一条规则</div>
  <div class="th-modes" role="group" aria-label="上报方式">
    <button type="button" aria-pressed="false">正常联网</button>
    <button type="button" aria-pressed="true">断网补传</button>
    <button type="button" aria-pressed="false">缺一条记录</button>
    <button type="button" aria-pressed="false">刚好 8 °C</button>
  </div>
  <div aria-live="polite" aria-atomic="true">
    <div class="th-samples">
      <div>10:01<strong>8.4 °C</strong></div>
      <div>10:02<strong id="th-mid">8.9 °C</strong></div>
      <div>10:03<strong>9.2 °C</strong></div>
    </div>
    <div class="th-row">按采样时间满足条件<b id="th-event">10:03</b></div>
    <div class="th-row">平台最早能判定<b id="th-known">10:10</b></div>
    <div id="th-note">10:10 一次补齐三条记录。平台可以追溯到 10:03，无法据此证明调度员在车辆断网时就收到了提醒。</div>
  </div>
</div>

<style>
#th-replay{margin:1.25em 0;padding:clamp(12px,3vw,24px);border-radius:16px;background:#0b2b40;color:#f5fcff;line-height:1.55;font-variant-numeric:tabular-nums}
#th-replay .th-caption{color:#aad4df;font-size:.85em}
#th-replay .th-modes,#th-replay .th-samples{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;text-align:center;margin:14px 0}
#th-replay .th-modes{grid-template-columns:repeat(4,1fr)}
@media(max-width:600px){#th-replay .th-modes{grid-template-columns:repeat(2,1fr)}}
#th-replay button{background:#1d485e;color:#e4f6ff;border-radius:8px;font:inherit;font-size:.86em;cursor:pointer;min-height:44px;padding:5px 1px}
#th-replay button[aria-pressed=true]{background:#ffcf79;color:#172f45;font-weight:700}
#th-replay button:focus-visible{outline:2px solid white;outline-offset:2px}
#th-replay .th-samples{color:#b6dbe6;font-size:.9em}
#th-replay strong{display:block;color:#ffda97;font-size:1.3em}
#th-replay .th-row{display:flex;gap:6px;justify-content:space-between;border-top:1px solid #315063;padding:9px 0;font-size:.95em}
#th-replay b{color:#88ecdc}
#th-note{padding:12px;background:#143c51;border-radius:8px;color:#ecf9fb;font-size:.92em}
</style>
<script src="replay.js" defer></script>

再加一项很容易漏掉的检查。把中间那条记录改成刚好 8.0 °C。三条数据都在，但按「高于」这个约定，条件没有满足。如果删掉中间那条，结论又变成了「证据不足」。**没超温和不知道有没有超温，在界面上应该看得出区别。**

至于司机，哪怕平台收齐了三条记录，也不能推断驾驶室里响过蜂鸣器。这要单独确认终端能否离线判断、接了什么提醒装置，以及现场能否听见或看见。平台判定、通知发出、收件人收到，也各有自己的时间。

## 二、Harness，我已经有了哪些可以用的工具

Whitemon 把模型可以使用的环境叫作 Harness。我翻了一遍自己手头的项目，发现有三件事不用从头做。

**从 [Pi 每日运维巡检](../pi-daily-ops-workflow/index.md) 借一条分工原则。** 巡检时，我让程序采集和统计，再让 AI 解释异常。换成冷链售前，时间排序、单位换算、连续采样判断也可以交给程序。AI 更适合读完客户的原话，追问一句「您说的报警，是要司机当场处理，还是要调度中心留档？」

**把工单工作台里的排查方法往前挪。** 在工单里查一次“没有告警”，我会找对应设备、固件版本、故障时间段和通讯报文。缺一项就得再问一轮。到了售前，我希望在寄样机之前就约好测试用哪个版本，设备端留什么日志，平台端导出什么记录。以后即使换人跟进，也知道当时验证了什么。

**把 TurboHive 现有的原型当成演示起点。** 我已经在整理接口资料，也做了车队、冷链等行业演示和组件工坊。拿冷链页来说，曲线、车辆和告警可以放在一起看。下一步我想让演示者点一下曲线上的点，就知道这条读数来自样例、设备实测，还是一段补传记录。

这里得拆开两个维度。样例和实测说的是**数据来源**，实时上报和断网补传说的是**到达方式**。一条真实读数也可能晚到七分钟。

## 三、Loop，给售前答复写一组能失败的测试

上一篇[关于巡检系统如何持续改进的笔记](../harness2-auto-harness-ops/index.md)里，我关心的是改完以后怎样防止老问题重来。放在售前，我最想防住的错误是把「页面有这个功能」直接写成「这套配置已经验证通过」。

我会先给演示写一张验收表。下面是我想交给工具自动回放的第一批用例。

| 测试动作 | 预期结果 |
| --- | --- |
| 三条超温记录按时到达 | 10:03 具备判定条件 |
| 10:10 才补齐三条记录 | 保留 10:03 的事件时间，同时显示 10:10 才可判定 |
| 中间一条恰好为 8.0 °C | 数据完整，未满足连续超温规则 |
| 中间一条丢失，最后一条重复两次 | 去重后仍缺样，不能补算为三次 |
| 平台查询失败 | 提示查询失败，不把告警数写成零 |

但这张表全过，也只说明演示逻辑符合约定。验证真实设备还差一步。

做概念验证（PoC）时，我会让测试人员在受控环境里断开样机的上行网络，保留本地采样和提醒功能，用可控输入模拟超温。先对齐时钟，再记下本地提醒、恢复联网、平台收齐数据和调度端收到通知的时间。把现场录像、终端日志、平台接收记录按同一轮测试编号对上，才能分别回答开头的三个问题。

如果平台只提供采样时间，拿不到接收时间呢？我会在记录里写「平台到达时刻待核实」，另存测试端首次看到这批数据的时间。后者可以说明我什么时候看见了它，不能代替服务器收包时间。

## 四、Graph，哪些工作可以同时开始

假设客户又补充了一句，「我们有自己的调度平台，只想接告警，司机还是用车上的提醒器。」

这句话会改变我的演示顺序。我会先收起大屏，画两条线。

- **车上这条线**由硬件和固件侧确认探头、采样周期、离线判断与本地提醒，交付一段断网实测记录。
- **平台这条线**由对接侧确认事件时间、接收时间、重复消息和通知方式，交付一份客户系统能核对的样例和接收日志。

两边只要先约好设备标识、时区、阈值和测试编号，就可以同时准备。等到联调，再用同一台样机跑同一轮测试，把两边的记录拼起来。两份各自通过的报告，不能自动证明端到端链路跑通了。

这就是我理解的 Graph。把真正需要等待的步骤找出来，其余的就能同时开工。客户只改了接收端的去重规则，保留原来的车端记录，重放消息并复测受影响的链路就好。要是改了固件的采样周期，原来那份连续超温的结论也得重新验证。

## 五、我想给 TurboHive 补上的三件工具

下面是我的开发计划。前面的交互小样只在浏览器里计算模拟数据，这三件工具还需要逐步实现。

1. **售前需求单。** 输入客户的一段原话，先列出谁需要收到提醒、最晚什么时候收到、能否接受事后补传。再把每项要求关联到具体型号、固件版本、资料出处和待确认项。资料里只写了“支持温度上报”，就保留“离线提醒待测”。
2. **场景回放器。** 从现有组件工坊选温度曲线、设备状态和事件列表，用同一组数据切换正常、断网、补传、乱序和缺样。支持导出脱敏样例，让客户的开发同事也能在自己的系统里复测。
3. **PoC 验收记录生成器。** 把客户原话、测试条件、预期、实测、证据和未决项整理到一页里。每条结论标清「样例演示」「指定配置已验证」或「待实测」。AI 可以起草，发给客户之前由负责这次方案的人核对范围和承诺。

我会先做回放器。只要能把「同一条曲线，两个时间」讲明白，下一次演示就能少一点猜测。等几次演示里重复出现了同样的问题，再把它们写进需求单和验收模板。

## 六、如果现在就要回客户

只拿着本文这组模拟数据，我愿意给出的答复是这样的。

> 目前可以演示断网后补传的效果。按这组样例，10:03 已满足超温条件，平台到 10:10 才有足够的数据判定。如果贵司要求司机在隧道里就收到提醒，我们会用选定的终端和提醒器做一次断网测试。如果调度室也必须在 10:03 收到消息，还需要确认当时是否有其他可用的通信通道。下一次联调，我们把车上提醒和调度端收件的时间分别记录给您看。

以后再把鼠标移到 10:03 那个点上，我希望能多看到一行小字。

> 采样于 10:03，平台收到于 10:10。

它能提醒我问一个比温度高低更要紧的问题。**在 10:03 那一分钟，谁已经知道了这件事？**
