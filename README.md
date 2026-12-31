# YouTube A/V Sync Tuner · YouTube 声画同步微调

**English** · **[简体中文](#简体中文)**

![version](https://img.shields.io/badge/version-1.1.1-blue)
[![License: MITNC-1.1](https://img.shields.io/badge/License-MITNC--1.1-red.svg)](LICENSE)
![platform](https://img.shields.io/badge/platform-Chrome%20%7C%20Edge-lightgrey)
![permissions](https://img.shields.io/badge/permissions-storage%20only-brightgreen)

A Chrome extension that fixes videos where the picture and the sound do not line up — drag one slider
and nudge the audio ahead or behind the picture in 10 ms steps, while the panel remembers the offset
per video. Interface available in English and Chinese.

[![English UI](store/screenshot-4-1280x800-en.png)](store/screenshot-4-1280x800-en.png)

---

## English

### Why this exists

Some YouTube uploads simply ship out of sync. With Bluetooth headphones, TVs or soundbars the audio
also arrives later than the picture. Switching to VLC or mpv just to shift audio by 120 ms is overkill —
this extension puts the control inside the player.

### Features

- **±2000 ms range, 10 ms steps** — slider, presets (±50 / ±100 / ±200 / ±500) and an exact input box.
- **Two engines, picked automatically**
  - *audio later* → a Web Audio `DelayNode` delays the audio; the picture is untouched, so no quality loss.
  - *audio earlier* → frames are captured with `captureStream()` + `MediaStreamTrackProcessor`, delayed, and re-emitted over an overlay while the original element keeps playing sound.
- **Per-video memory** — every video ID keeps its own offset (`chrome.storage.local`).
- **Hotkeys** — `Alt` + `[` / `]` to nudge, `Shift` for ×10, `Alt` + `\` to reset; `Alt+Shift+,` `.` `0` work anywhere in the browser, `Alt+Shift+P` toggles the panel.
- **Bilingual UI** — follows the browser language, switchable in the popup.
- **Private by design** — the only permission is `storage`. No network requests, no analytics, no remote code.

### Install (unpacked)

1. Download `dist/*.zip` from [Releases](../../releases) or build it yourself (see below) and unzip it.
2. Open `chrome://extensions` → enable **Developer mode**.
3. **Load unpacked** → select the unzipped folder.
4. Open any YouTube video; the panel appears in the top-right corner of the player.

### How the offset reads

The number is relative to the **audio**:

| Value | Meaning | What the extension does |
| --- | --- | --- |
| negative | audio earlier | holds the **picture** back |
| `0` | untouched | both paths bypassed |
| positive | audio later | delays the **audio** |

### Privacy

Settings (per-video offsets, step size, panel position, language) are stored locally with
`chrome.storage.local` and never leave the device. No analytics, no ads, no remote code.
Full policy: <https://mitsuki0618.github.io/youtube-av-sync/privacy.html>

### Limitations

- In picture-delay mode, Picture-in-Picture shows the undelayed original.
- Videos protected by DRM cannot be captured — use a positive offset there.
- Offsets are per computer and are not synced across devices.

---

## 简体中文

### 这是什么

YouTube 上有些视频**画面先出来、声音后到**（也有人反过来），用蓝牙耳机、电视或音响时声音还会更晚。
为了挪 100 毫秒去换个播放器不划算——这个扩展把调节放在播放器里。

[![中文界面](store/screenshot-1-1280x800.png)](store/screenshot-1-1280x800.png)

### 功能

- **±2000 ms 范围，10 ms 步进**——滑块、预设（±50 / ±100 / ±200 / ±500）和精确输入框
- **两条引擎自动切换**
  - *声音更晚* → 用 Web Audio `DelayNode` 延迟音频，画面完全不动，零画质损失
  - *声音更早* → 用 `captureStream()` + `MediaStreamTrackProcessor` 抓帧延迟后覆盖显示，原视频继续出声
- **按视频记忆**——每个 videoId 单独保存偏移（`chrome.storage.local`）
- **快捷键**——`Alt` + `[` / `]` 微调，加 `Shift` 十倍，`Alt` + `\` 归零；`Alt+Shift+,` `.` `0` 在浏览器任意位置可用，`Alt+Shift+P` 显示/隐藏面板
- **中英双语**——跟随浏览器语言，popup 里可手动切换
- **只申请 `storage` 权限**——不联网、不统计、无远程代码

### 安装（加载已解压）

1. 从 [Releases](../../releases) 下载 `dist/*.zip`（或按下文自己打包）并解压
2. 打开 `chrome://extensions` → 开启右上角 **开发者模式**
3. 点 **加载已解压的扩展程序** → 选择解压出来的文件夹
4. 打开任意 YouTube 视频，播放器右上角出现面板

### 偏移量怎么读

数字以**声音**为参照：

| 值 | 含义 | 扩展做了什么 |
| --- | --- | --- |
| 负数 | 声音更早 | 把**画面**推后 |
| `0` | 原样 | 两条路径都旁路 |
| 正数 | 声音更晚 | 把**音频**延迟 |

### 隐私

偏移、步长、面板位置、界面语言等设置只保存在本机 `chrome.storage.local`，不上传、不统计、无广告、无远程代码。
完整政策：<https://mitsuki0618.github.io/youtube-av-sync/privacy.html>

### 已知限制

- 「画面延迟」模式下，画中画显示的是未延迟的原画面
- 受 DRM 保护的内容无法抓帧，这类视频请用正偏移
- 偏移值只存在这台电脑，不跨设备同步

---

## Screenshots · 截图

| English | 中文 |
| --- | --- |
| [![en-1](store/screenshot-4-1280x800-en.png)](store/screenshot-4-1280x800-en.png) | [![zh-1](store/screenshot-1-1280x800.png)](store/screenshot-1-1280x800.png) |
| [![en-2](store/screenshot-5-1280x800-en.png)](store/screenshot-5-1280x800-en.png) | [![zh-2](store/screenshot-2-1280x800.png)](store/screenshot-2-1280x800.png) |
| [![en-3](store/screenshot-6-1280x800-en.png)](store/screenshot-6-1280x800-en.png) | [![zh-3](store/screenshot-3-1280x800.png)](store/screenshot-3-1280x800.png) |

## Build · 打包

```bash
python tools/build-release.py      # -> dist/youtube-av-sync-<version>.zip
```

Bump `version` in `manifest.json` before preparing a release. The ZIP includes the runtime
files and the full license, with `manifest.json` and `LICENSE` at its root.

打包新版本前先更新 `manifest.json` 中的 `version`。ZIP 包含运行文件和完整许可文本，`manifest.json` 和 `LICENSE` 均位于根目录。

## Test · 测试

`tools/e2e.mjs` launches a real browser with the extension and drives a self-generated mock player
(no YouTube account, no network). It checks panel injection, both engines, the **measured** delay
(colour-barcode timing), hotkeys, persistence and drag-boundary regressions — 37 assertions.

```bash
# 需要 node 18+ 和一个仍接受 --load-extension 的 Chromium（Chrome 137+ 已禁用该开关，Edge 仍可用）
AVS_BROWSER="C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" node tools/e2e.mjs
# Linux / macOS: AVS_BROWSER=/path/to/chrome node tools/e2e.mjs
```

`tools/e2e.mjs` 会启动真实浏览器加载扩展，并驱动一个自制播放器（自己用 MediaRecorder 生成视频，
不访问 YouTube），验证面板注入、两条引擎、**实测延迟**（色带编码量测）、快捷键、持久化和拖动边界，
共 37 项断言。

## Project layout · 目录结构

```
manifest.json          MV3 manifest (name/description via __MSG__, zh + en)
background.js          global hotkey forwarding
popup.html             toolbar popup
_locales/              en, zh, zh_CN message catalogs
src/i18n.js            UI dictionaries + language resolution
src/engine-audio.js    DelayNode engine (audio later)
src/engine-video.js    frame-buffer engine (audio earlier)
src/ui.js              in-player panel
src/content.js         orchestrator: find video, route engine, persist, hotkeys
store/                 Chrome Web Store copy, screenshots, policy text
site/                  GitHub Pages (privacy policy)
tools/                 e2e harness, asset generators, packaging script
```

## License

[MITNC-1.1](LICENSE) (MIT + No Capture License) · © 2026 mitsuki0618

Not affiliated with, endorsed by, or sponsored by YouTube or Google.
与 YouTube、Google 无关联，也未获得其认可或赞助。
