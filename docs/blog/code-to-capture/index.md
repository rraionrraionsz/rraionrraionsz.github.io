---
title: 从一行代码，到一张照片
description: 用 Python、OpenGL 和小相机的真实工程文件，做一支 90 秒的产品动画。
section: 博客
cover: covers/code-to-capture.webp
order: -1
updated: "2026-12-12"
---

# 从一行代码，到一张照片

2026 年 12 月 12 日 · Rraion

翻看小相机的固件时，有一行代码很适合当电影的开头。它只有一个布尔变量，记录现在要不要拍照。给它赋值 `false`，故事开始。等它变成 `true`，相机得已经能拍出第一张照片了。

我和 Codex 把这两个值之间的过程，做成了这支 90 秒的动画。

<video id="capture-film" controls playsinline preload="metadata" width="1920" height="1080" poster="poster.webp" aria-label="从一行代码，到一张照片，90 秒小相机开发动画" style="display:block;width:100%;height:auto;aspect-ratio:16/9;background:#090c14;border-radius:14px">
  <source src="film.mp4" type="video/mp4">
  <a href="film.mp4">打开 MP4 视频</a>
</video>

<div id="film-cuts" aria-label="跳到影片片段">
<button type="button" data-at="0">00:00 工作台</button>
<button type="button" data-at="11.3">00:11 画电路</button>
<button type="button" data-at="28.2">00:28 焊接</button>
<button type="button" data-at="34.7">00:35 建模</button>
<button type="button" data-at="41.3">00:41 打印</button>
<button type="button" data-at="48.8">00:49 装配</button>
<button type="button" data-at="56.3">00:56 烧录</button>
<button type="button" data-at="69.4">01:09 开机</button>
<button type="button" data-at="79.7">01:20 取景</button>
</div>
<style>
#film-cuts{display:flex;flex-wrap:wrap;gap:8px;margin:16px 0}
#film-cuts button{border:1px solid var(--line);border-radius:8px;padding:7px 12px;color:var(--ink);font-size:14px;cursor:pointer;font-variant-numeric:tabular-nums}
#film-cuts button:is(:hover,:focus-visible),#film-cuts button[aria-current]{color:var(--md-primary-fg-color);border-color:currentColor}
</style>
<script>
(()=>{
 const film=document.getElementById('capture-film');
 const cuts=[...document.querySelectorAll('#film-cuts button')];
 function select(){
   const active=cuts.filter(btn=>Number(btn.dataset.at)<=film.currentTime).pop();
   cuts.forEach(btn=>btn===active?btn.setAttribute('aria-current','true'):btn.removeAttribute('aria-current'));
 }
 cuts.forEach(btn=>btn.addEventListener('click',()=>{
   film.currentTime=Number(btn.dataset.at);
   film.play().catch(()=>film.focus());
 }));
 film.addEventListener('timeupdate',select);
 select();
})();
</script>

[单独打开视频](film.mp4) · [查看小相机实物和操作演示](../../产品细节/小相机v1.0.md)

## 为什么从 30 秒又剪回了 90 秒

第一版有 60 秒。镜头慢慢绕过机身，再把零件拆开、装回去。看完之后，我觉得节奏有点拖。第二版压到 30 秒，换成微距快切，连机身配色都跟着鼓点变。

但我最想给朋友看的，其实是怎么把桌面上那堆零件变成一台相机。于是第三版加进了焊接和建模，做成 45 秒。再看一遍，发现从写程序到屏幕亮起来，中间还少了几步。最后这一版，我把时间留给了鼠标拉出的那根线、回车键落下的瞬间，还有等烧录进度条走完的几秒钟。

## 把工程文件直接放进镜头

素材从 [cam_ui 仓库](https://github.com/RraionWang/cam_ui) 里找。这里面有三样东西，正好能串起开发过程。

**第一样是按键原理图。** 我用 Python 打开 `.epro` 工程，读取原理图里的元件、连线和属性。看 00:14 左右，鼠标拉出一根横线，依次接上三组按键支路。画面里 R2、R3、R7 分别是 10 kΩ、20 kΩ 和 47 kΩ。按下不同按键，分压不同，程序就能用一个 ADC 输入区分操作。

**第二样是 PCB。** 在同一个工程中，程序读到了 359 条走线记录和 95 个过孔。我把坐标转换成纹理，贴到三维电路板上。为了让观众看清线路，画面把顶层和底层叠在一起。镜头最后对准 3V3 网络上的一个过孔，沿着发光圆环推近，切到烙铁尖端。

![影片中的按键原理图、PCB 走线、外壳打印和装配分解图](process.webp)

**第三样是外壳。** [3D 文件夹](https://github.com/RraionWang/cam_ui/tree/main/3d文件) 里有一份 3MF，打开后能单独取出“主体”和“底盖”。这让我可以先画出开孔轮廓，再让外壳从平面长出来。取轮廓时用到的核心操作只有几行。

```python
import trimesh

scene = trimesh.load("小相机v1.0外壳.3mf")
body = scene.geometry["主体"]
section = body.section(plane_origin=[0, 0, 23], plane_normal=[0, 0, 1])
outlines = section.discrete
```

这里相当于在模型的 Z = 23 mm 处横切一刀。把截面上的点按顺序连起来，就能画出屏幕窗口和按键孔。再用时间控制显示到第几个点，草图就有了逐笔绘制的过程。

## 怎么让焊锡、打印机和屏幕动起来

三维画面由 Python 调用 ModernGL 绘制，材质、光照和部分动画写在 GLSL 着色器里。做的时候，我给每个镜头挑了一个最值得看的变化。

- **焊接看反光。** 用一条曲线绕轴旋转生成焊点，烙铁接触焊盘后，焊点逐渐鼓起来。高光沿着曲面移动，旁边再升起一缕淡烟。
- **打印看高度。** 按喷头当前高度裁去还没打印到的部分，喷头下方留一圈暖色亮边。模型逐层显形。喷头轨迹经过简化，实际打印仍要用切片软件生成路径。
- **开机看第一束光。** 我按 [screens.c](https://github.com/RraionWang/cam_ui/blob/main/main/ui/screens.c) 中的 320 × 172 布局，重画了“浏览照片”“拍照”“一封信”三个按钮。亮光从屏幕中心向外扩散，最后露出绿色的拍照键。

片中工作台、EDA 编辑器和烧录终端都是动画。烧录进度和校验提示是模拟演示，内部元件与装配也做了简化。片尾的日落和城市由程序绘制，实拍效果可以在上方的小相机项目页查看。

## 让回车键和鼓点落在同一帧

我把节奏设为每分钟 128 拍，画面每秒 32 帧。这样一拍刚好是 15 帧，全片 192 拍，共 2880 帧。写动画时，直接用拍数安排动作。

```python
fps, bpm = 32, 128
beat = frame_index * bpm / (60 * fps)
```

例如第 120 拍，也就是 56.25 秒，切回电脑。终端输入 `idf.py flash monitor`，镜头下移到橙色回车键，再切到写入进度和开发板指示灯。键盘声、打印机步进声和快门声都用 NumPy 和 SciPy 合成，最后用 FFmpeg 把画面和立体声音轨封装成 MP4。

有个细节是在看成片时才发现的。大部分镜头把相邻两次渲染采样混合起来，旋转会更顺滑。可打印喷头走得太快，画面里竟然同时出现了两个喷头。最后单独给打印段减速，每帧只保留一个位置，喷头就清楚了。

## 最后一张照片

在 [cam.c](https://github.com/RraionWang/cam_ui/blob/main/main/cam.c) 里，拍照标志最初是这样声明的。

```c
volatile bool g_take_photo = false;
```

影片接近尾声，手边这台小相机终于可以按下快门。画面回到黑底代码，只留下一行。

```c
g_take_photo = true;
```

快门响了，屏幕上出现一张日落。文件名是 `000000.jpg`，也是这台相机在空存储卡上为第一张照片准备的名字。
