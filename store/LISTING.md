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
A/V Sync Tuner 会在 YouTube 播放器上加一个小面板，让你把画面和声音重新对齐。

■ 为什么要装
有些视频本身的音画就不同步；另外用蓝牙耳机、电视或音响时，声音也会比画面晚几十到几百毫秒。与其换播放器，不如直接拖一下滑块把两条轨道对齐。偏移会按视频记住，下次打开同一个视频已经是对好的。

■ 具体做什么
· 在播放器右上角加入「声画同步」面板，可以拖动位置、可以收起
· 偏移以毫秒计，支持 5 / 10 / 25 / 50 / 100 ms 步长，也有 ±50 到 ±500 ms 的预设和精确输入框
· 负数让声音更早（画面被推后），正数让声音更晚（画面完全不动）
· 两种播放路径自动切换：声音更晚走 Web Audio 延迟线，声音更早走画面帧缓冲
· 「按视频记忆」为每个视频单独保存偏移
· 快捷键：Alt + [ / ] 微调，加 Shift 是十倍，Alt + \ 归零，Alt + Shift + P 显示/隐藏面板
· 界面有中文和英文，跟随浏览器语言，也可以在 popup 里手动切换

■ 隐私
扩展只申请 storage 权限。偏移和界面偏好保存在本机的 chrome.storage.local，不上传、不统计、无广告、无远程代码；不读取网页内容，也不改动视频文件本身。

■ 已知限制
· 在「画面延迟」模式下，画中画显示的是未延迟的原画面
· 受 DRM 保护的内容无法抓帧，这类视频请用正偏移
· 偏移只存在这台电脑上，不跨设备同步

适用于桌面版 Chrome 和 Edge。本扩展是独立项目，与 YouTube、Google 无关联，也未获得其认可或赞助。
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
A/V Sync Tuner adds a small offset panel to the YouTube player so you can fix videos where the picture and the sound do not line up.

WHY PEOPLE INSTALL IT
Some uploads simply ship out of sync, and with Bluetooth headphones, TVs or soundbars the audio also arrives later than the picture. Instead of switching to another player, you drag one slider until the two tracks match. The offset is saved per video, so the next time you open that video it is already corrected.

WHAT IT DOES
· Adds an "A/V Sync" panel to the top-right corner of the player; it can be dragged and collapsed.
· The offset is measured in milliseconds, adjustable in steps of 5 / 10 / 25 / 50 / 100 ms, with presets from ±50 ms to ±500 ms and an exact input box.
· A negative value makes the audio earlier (the picture is held back); a positive value makes the audio later (the picture is left untouched).
· Two playback paths are picked automatically: a Web Audio delay line for "audio later", and a frame buffer for "audio earlier".
· "Per video" memory keeps a separate offset for every video ID.
· Keyboard: Alt + [ / ] to nudge, Shift for 10x, Alt + \ to reset, Alt + Shift + P to show or hide the panel.
· The interface is available in Chinese and English and follows the browser language; it can also be switched in the popup.

PRIVACY
The extension requests the storage permission only. Offsets and preferences are stored locally with chrome.storage.local; nothing is transmitted. No analytics, no ads, no remote code. It does not read page content and does not modify the video file.

LIMITATIONS
· In picture-delay mode, Picture-in-Picture shows the undelayed original.
· Videos protected by DRM cannot be captured; use a positive offset for those.
· Offsets are stored on this computer only and are not synced between devices.

Works on desktop Chrome and Edge. This extension is an independent project and is not affiliated with, endorsed by, or sponsored by YouTube or Google.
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
