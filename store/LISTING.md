# Chrome 应用商店文案（可直接复制粘贴）

> 字段名后面括号里是商店的字数上限。中文按字符计。
> **扩展本体已做多语言**：清单里的名称/描述走 `__MSG__`，中文环境显示「YouTube 声画同步微调」，英文环境显示「YouTube A/V Sync Tuner」，界面文案也自动跟随浏览器语言（可在 popup 里手动覆盖）。
> 商店条目建议建两份本地化列表：**中文（简体）** 和 **English**，素材分别用中文截图和 `screenshot-4-1280x800-en.png`。

---

## 一、中文（主语言：中文（简体））

> 条目里填的名称就是中文列表显示的名称；英文列表另填下面「二、English」那套。

### 名称（≤45）
```
YouTube 声画同步微调
```

### 简要说明 / Summary（≤132）
```
手动微调 YouTube 的音画偏移：声音更早或更晚，10ms 级调整，支持预设、按视频记忆与快捷键。
```

### 类别
```
工具（Tools）
```

### 详细描述（≤16000，纯文本，换行有效）
```
有些 YouTube 视频画面先出来、声音后到，或者反过来。这个扩展让你在播放器右上角直接把两条轨道对齐，不用换播放器，也不用下载视频。

■ 怎么用
· 打开任意 YouTube 视频，播放器右上角出现「声画同步」面板
· 拖动滑块，或点预设（±50 / ±100 / ±200 / ±500），边看边调直到对上
· 面板上的偏移量以「声音」为准：负数 = 声音更早（画面后移），正数 = 声音更晚（画面不动）
· 勾选「按视频记忆」，每个视频记住自己的偏移，下次打开自动恢复

■ 两条引擎，自动切换
· 正偏移：用 Web Audio 延迟音频，画面完全不动，零画质损失
· 负偏移：抓取视频画面逐帧延迟后再显示，原视频继续出声，于是声音相对画面就提前了
· 偏移为 0 时两条路径都归零，不留任何可感知延迟

■ 微调与快捷键
· 步长可选 5 / 10 / 25 / 50 / 100 ms，也可以直接输入毫秒数
· Alt + [ / ] 加减一个步长，加 Shift 是十倍；Alt + \ 归零
· Alt + Shift + , / . / 0 在浏览器任意位置都能用；Alt + Shift + P 显示/隐藏面板

■ 隐私
· 只在本机保存偏移设置（chrome.storage.local），不联网、不上传、不统计
· 不读取网页内容，不注入广告，不修改视频本身

■ 已知限制
· 负偏移（画面延迟）模式下，画中画显示的是未延迟的原画面
· 少数受 DRM 保护的内容无法抓取画面，此时只能用正偏移
· 偏移值是本机设置，不跨设备同步

适用于桌面版 Chrome / Edge。
```

### 单一用途说明（≤1000）
```
把 YouTube 视频的音轨与画面重新对齐。扩展只做一件事：在播放器上加一个偏移量面板，并按要求延迟音频或延迟画面。
```

### 权限用途说明
- **storage**：在本机保存「每个视频的偏移量」和面板位置等设置。不涉及任何网络请求。

（本扩展没有 host_permissions；content script 仅通过 manifest 的 matches 限定在 youtube.com 上运行。）

### 数据使用声明（隐私惯例表单）
- 是否收集用户数据：**否**
- 是否出售/转让给第三方：**否**
- 是否用于与核心功能无关的用途：**否**
- 是否使用远程代码（Remote code）：**否** —— 全部逻辑随安装包一起分发
- 是否使用分析/统计：**否**

### 审核备注（给审核员看，可选但建议填）
```
1) 扩展只在 youtube.com 页面注入一个调节面板，唯一权限是 storage（保存本机偏移设置）。
2) 正偏移使用 Web Audio 的 DelayNode 延迟音频；负偏移使用 MediaStreamTrackProcessor 抓取 <video> 的画面帧做延迟显示，原始 <video> 元素继续播放声音。
3) 不发起任何网络请求，不加载远程脚本，不读取页面内容。
4) 面板可以通过 Alt+Shift+P 显示/隐藏；不使用时可在扩展管理页停用。
```

---

## 二、English（可选，但强烈建议加一份）

### Name (≤45)
```
YouTube A/V Sync Tuner
```

### Summary (≤132)
```
Nudge YouTube audio ahead or behind the picture in 10 ms steps, with presets, per-video memory and hotkeys.
```

### Detailed description
```
Some YouTube videos play with the picture ahead of the sound, or the other way round. This extension puts a small panel in the top-right corner of the player so you can line the two up by ear, without switching players or downloading anything.

HOW IT WORKS
· Open any YouTube video — the "声画同步 / A/V Sync" panel appears in the player
· Drag the slider or hit a preset (±50 / ±100 / ±200 / ±500 ms) and tune until it lines up
· The number is relative to the audio: negative = audio earlier (picture is held back), positive = audio later (picture untouched)
· Tick "per-video memory" and each video keeps its own offset

TWO ENGINES, AUTOMATIC
· Positive offset: a Web Audio DelayNode delays the audio; the picture is untouched, no quality loss
· Negative offset: frames are captured and re-emitted with a delay over an overlay while the original element keeps playing sound — so audio ends up ahead of the picture
· At 0 both paths are bypassed

FINE CONTROL
· Step size 5 / 10 / 25 / 50 / 100 ms, or type an exact value
· Alt + [ / ] to nudge, add Shift for 10×, Alt + \ to reset
· Alt + Shift + , / . / 0 work anywhere in the browser; Alt + Shift + P toggles the panel

PRIVACY
· Settings stay on your machine (chrome.storage.local). No network requests, no analytics, no data collected.

LIMITATIONS
· In picture-delay mode, Picture-in-Picture shows the undelayed original
· Some DRM-protected content cannot be captured; use a positive offset there
· Offsets are local to this computer

For desktop Chrome / Edge.
```

---

## 三、素材文件对应关系

| 商店字段 | 文件 | 尺寸 |
| --- | --- | --- |
| 商店图标 | `store/icon-128.png` | 128×128 |
| 截图 1–3（中文列表） | `store/screenshot-1-1280x800.png` … `-3-…` | 1280×800 |
| 截图（英文列表） | `store/screenshot-4-1280x800-en.png`、`-5-`、`-6-` | 1280×800 |
| 小型宣传图（英文） | `store/tile-440x280-en.png` | 440×280 |
| 顶部宣传图（英文） | `store/marquee-1400x560-en.png` | 1400×560 |
| 小型宣传图 | `store/tile-440x280.png` | 440×280 |
| 顶部宣传图（可选） | `store/marquee-1400x560.png` | 1400×560 |
| 上传包 | `dist/youtube-av-sync-1.1.1.zip` | — |
| 隐私政策 | https://mitsuki0618.github.io/youtube-av-sync/privacy.html （源文件 `store/PRIVACY.md` / `site/privacy.html`） | — |
