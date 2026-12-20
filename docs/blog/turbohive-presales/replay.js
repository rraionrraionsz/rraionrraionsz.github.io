(() => {
  const panel = document.getElementById("th-replay");
  const buttons = panel.querySelectorAll("button");
  const notes = [
    "三条记录按时到达。10:03 平台就能判定超温，通知是否送达还要看收件记录。",
    "10:10 一次补齐三条记录。平台可以追溯到 10:03，无法据此证明调度员在车辆断网时就收到了提醒。",
    "10:02 的读数缺失。前后两次都超温，仍不足以证明连续三次超温，也不能判定全程正常。",
    "10:02 恰好为 8.0 °C。三条读数都在，但中间一次没有高于阈值，可以明确判定本轮条件未满足。"
  ];
  const clock = minute => "10:" + String(minute).padStart(2, "0");
  function replay(mode) {
    const samples = [8.4, 8.9, 9.2].map((value, i) => ({
      minute: i + 1, value: mode === 3 && i === 1 ? 8 : value, received: mode === 1 ? 10 : i + 1
    })).filter(row => mode !== 2 || row.minute !== 2);
    const complete = samples.length === 3;
    const hot = complete && samples.every(row => row.value > 8);
    const result = hot ? clock(samples[2].minute) : complete ? "不满足" : "证据不足";
    const known = complete ? clock(Math.max(...samples.map(row => row.received))) : "无法确认";
    const mid = samples.find(row => row.minute === 2);
    panel.querySelector("#th-mid").textContent = mid ? mid.value.toFixed(1) + " °C" : "缺样";
    panel.querySelector("#th-event").textContent = result;
    panel.querySelector("#th-known").textContent = known;
    panel.querySelector("#th-note").textContent = notes[mode];
    buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === mode)));
  }
  buttons.forEach((button, i) => button.addEventListener("click", () => replay(i)));
  replay(1);
})();
