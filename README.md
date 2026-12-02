# YouTube 声画同步微调（Chrome 扩展）

![面板截图](store/screenshot-1-1280x800.png)

> **English** — A Chrome extension that lets you nudge YouTube audio ahead or behind the picture
> in 10 ms steps. Two engines switch automatically: a Web Audio `DelayNode` for "audio later",
> and a `MediaStreamTrackProcessor` frame pipeline for "audio earlier". Per-video memory, hotkeys,
> zh/en UI. No network requests, no data collection, `storage` permission only.

YouTube 上有些视频**画面先出来、声音后到**（也有人反过来）。这个扩展让你手动把音画拉齐：
毫秒级偏移、10ms 步进微调、按视频分别记忆、键盘快捷键，全部在播放器里操作。

- 偏移量符号以「声音」为参照：**负数 = 声音更早**（画面后到），**正数 = 声音更晚**（画面先到）。
- 你遇到的「画面先行、声音后行」→ 往左拖滑块，面板会显示「声音更早」。

实测（`tools/e2e.mjs`，37 项断言全绿）：设定 −200ms，用色带编码量出的**画面实际延迟 = 200ms**。

---

## 一、安装

1. 浏览器打开 `chrome://extensions`（Edge 为 `edge://extensions`）。
2. 打开右上角 **开发者模式**。
3. 点 **加载已解压的扩展程序**，选择这个文件夹（`youtube-av-sync`）。
4. 打开任意 YouTube 视频并播放，播放器**右上角**会出现「声画同步」面板。

> 说明：Chrome 137 之后命令行参数 `--load-extension` 被官方禁用，但开发者模式里手动「加载已解压的扩展程序」不受影响，可以正常用。
> 如果分发成 `.crx` 或上架商店，也是同一套代码，不需要改动。

---

## 二、怎么用

### 面板

```
声画同步            [ −100 ms ]
      声音更早 −100 ms
   ← 声音更早(画面更晚)   声音更晚 →
   ├─────────●──────────┤        ← 拖动即可，范围 ±2000ms
   [−500] [−200] [−100]
   [−50]  [  0 ] [ +50]          ← 预设，点一下直接到位
   [+100] [+200] [+500]
   [−10] [ 输入框 ] [+10] [归零]
   ☑启用  ☑按视频记忆  步长[10]ms
   引擎：画面延迟 100 ms（声音不动）
```

- **滑块**：拖动实时生效，听着/看着画面调就行。
- **预设**：`±50 / ±100 / ±200 / ±500` 常用档位，`0` 是归零。
- **±10 按钮 / 步长**：步长可选 5 / 10 / 25 / 50 / 100 ms，配合按钮或快捷键做微调。
- **输入框**：直接敲毫秒数（回车生效），可到 ±10000。
- **启用**：临时关掉偏移（不动记忆值）。
- **按视频记忆**：勾上后每个 videoId 单独记偏移，换视频自动切回它自己的值；不勾则所有视频共用一个值。
- 拖动标题栏可移动面板，`−` 收起成小胶囊，`×` 隐藏（popup 里可再显示）。

### 快捷键

| 操作 | 页内（需先点一下页面） | 全局（焦点在浏览器任意位置） |
| --- | --- | --- |
| 声音更早（画面更晚） | `Alt` + `[` | `Alt` + `Shift` + `,` |
| 声音更晚（画面更早） | `Alt` + `]` | `Alt` + `Shift` + `.` |
| 归零 | `Alt` + `\` | `Alt` + `Shift` + `0` |
| 显示/隐藏面板 | — | `Alt` + `Shift` + `P` |
| 步长 ×10 | 加按 `Shift` | — |

全局快捷键可在 `chrome://extensions/shortcuts` 里改。

### 工具栏 popup

点扩展图标：显示当前偏移、`±10 / ±100`、归零、启用/停用、显示面板，以及**界面语言**选择。

### 界面语言（中 / 英，自动）

- **默认自动跟随浏览器界面语言**：`chrome.i18n.getUILanguage()` 是 `zh*` 就中文，其它一律英文
- 想强制指定：popup 里「界面语言」选 `中文` / `English` / `自动`，选择会保存在本机并立刻应用到面板
- 扩展在商店/工具栏里显示的名称也做了本地化：中文环境是「YouTube 声画同步微调」，英文环境是「YouTube A/V Sync Tuner」（由 `_locales/` 提供）

---

## 三、原理（为什么要两条引擎）

Web Audio 只能把声音**推后**，没法提前。所以：

| 偏移 | 用什么 | 发生了什么 |
| --- | --- | --- |
| **正数**（声音更晚） | `AudioContext` + `DelayNode` | 接管 `<video>` 的音频，延迟 N ms 再送到扬声器；画面完全不动，零画质损失 |
| **负数**（声音更早） | `captureStream()` + `MediaStreamTrackProcessor` | 物理上「声音提前 N ms」等价于「画面推后 N ms」：逐帧抓 <video> 的画面，按时间戳压 N ms 再吐给一层覆盖 video 显示；**原 video 继续出声**，于是声音相对画面就提前了 |

细节：

- 音频引擎每帧都走 `case` 直通，偏移为 0 时延时归零，不会留下可感知延迟。
- 画面引擎的队列按延迟时长自动限长（最多 150 帧），换源/切广告会自动重启；帧写入有背压保护，堆积就丢帧而不是卡住。
- 覆盖层会持续跟随原 video 的几何尺寸（窗口缩放、剧场模式、全屏都会重新对齐），`object-fit` 也复制自原 video，所以不会变形。

---

## 四、已知限制

- **负偏移时**（画面延迟模式）：
  - 画中画（PiP）显示的是未延迟的原画面。
  - 极少数受 DRM 保护的内容不允许抓帧，会提示「画面延迟启动失败」，此时只能用正偏移。
  - 画面多经过一次重采样，4K/HDR 内容画质会有极轻微损失（1080p 及以下无感）。
- 画面延迟的时间越长，占用内存越多（按帧缓存）；滑块上限 ±2000ms，日常 50–500ms 完全够用。
- 直播、Shorts 支持；Shorts 的面板位置跟随其播放器。
- 偏移是**每台电脑、每个视频**的本地记忆（`chrome.storage.local`），不跨设备同步。

---

## 五、排错

| 现象 | 处理 |
| --- | --- |
| 面板没出现 | 刷新页面；确认地址是 `youtube.com`；确认扩展在开发者模式里是「已启用」 |
| 提示「点一下页面或播放器后再试」 | 浏览器要求用户交互才允许接管音频，点一下播放器/页面就会自动生效 |
| 提示「画面延迟还没就绪，正在重试」 | 视频 metadata 还没加载完，最多自动重试 30 次；也可以先播两秒再调 |
| 声音没了 / 变小 | 极少见；刷新页面即可恢复（音频接管不可逆，刷新会重建） |
| 调完觉得更糟 | 点「归零」，或按 `Alt` + `\` |
| 想恢复默认 | 关掉「按视频记忆」并归零；或删除扩展重装 |

---

## 六、开发与测试

目录结构：

```
manifest.json          MV3 清单（名称/描述走 __MSG__，支持中英）
background.js          全局快捷键转发
popup.html / src/popup.js
_locales/en|zh|zh_CN/  清单文案的多语言（商店名称、描述、快捷键说明）
src/i18n.js            界面文案词典 + 语言解析（自动检测 / 手动覆盖）
src/engine-audio.js    音频延迟引擎（正偏移）
src/engine-video.js    画面帧延迟引擎（负偏移）
src/ui.js              面板 UI
src/panel.css          面板样式
src/content.js         主控：找 video、路由引擎、持久化、快捷键、消息
tools/e2e.mjs          端到端测试（真实浏览器 + 假 YouTube 播放器）
tools/mock.html        假播放器页面（自己用 MediaRecorder 生成视频，底部色带编码时间）
tools/make-icons.py    生成图标
tools/capture-shots.mjs / make-store-assets.py   商店截图与宣传图
tools/build-release.py 打商店上传包
```

加语言：在 `src/i18n.js` 的 `DICT` 里加一份词典，在 `_locales/` 里加同名目录（例如 `zh_TW`），再把 `AVS.i18n.uiLang()` 的匹配规则扩一下即可。

跑测试：

```powershell
# Edge 目前仍支持命令行加载未打包扩展；Chrome 137+ 已禁用该开关
$env:AVS_BROWSER="C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
node tools/e2e.mjs
```

测试会启动浏览器、注入扩展、驱动一个自造视频的播放器，检查：
面板注入 / 两条引擎切换 / 覆盖层帧率与几何 / **色带量测的真实延迟** / 快捷键 / 归零 / 刷新后记忆恢复 / popup 渲染与消息。产物：`tools/e2e-shot.png`、`tools/e2e-popup.png`。

---

## 更新记录

- **1.1.1** 修复拖动面板时坐标基准错位导致面板飞出播放器（被 `overflow:hidden` 裁掉）；位置现在始终夹在播放器可视范围内，窗口/全屏变化后自动回收
- **1.1.0** 界面中英双语，自动跟随浏览器语言，popup 可手动覆盖
- **1.0.0** 首个版本：两条引擎、预设、按视频记忆、快捷键
