# 发布到 Chrome 应用商店 · 操作手册

## 0. 先做一遍发布前自测（10 分钟）

在你自己的 Chrome 里（已加载这个扩展）打开一个「画面先出声音后到」的视频，逐条确认：

- [ ] 面板出现在播放器右上角，能拖动、能收起
- [ ] 往左拖（负数）后，声音确实提前了，画面没卡
- [ ] 往右拖（正数）后，声音确实延后了，画面无变化
- [ ] 点「归零」回到同步
- [ ] `Alt + [` / `Alt + ]` / `Alt + \` 生效
- [ ] 勾选「按视频记忆」后，换一个视频再回来，偏移还在
- [ ] 全屏下（按 F）面板仍然可见、可操作
- [ ] 刷新页面、切换视频、播放广告后依然正常
- [ ] 关掉扩展（chrome://extensions 里禁用）后，视频声音画面恢复原样

任何一条不过就先修，再发布。

---

## 1. 注册开发者账号（一次性 $5）

1. 打开 <https://chrome.google.com/webstore/devconsole>
2. 用你的 Google 账号登录，同意开发者协议
3. 支付一次性注册费 **5 美元**（需要信用卡/借记卡）
4. 填写开发者名称（会显示在商店里，建议用品牌名而不是真名）

> 注意：注册费按账号收一次，之后发布多少个扩展都不再收费。

---

## 2. 创建条目并上传安装包

1. 开发者控制台点 **新增项目 / New item**
2. 上传 `dist/youtube-av-sync-1.1.1.zip`
   - 确认压缩包根目录中有 `manifest.json` 和完整的 `LICENSE`。
   - 检查包内只包含运行文件和许可文本。
3. 上传后会自动校验 manifest，报错就按提示改。

如果改了代码，重新打包：

```powershell
python tools/build-release.py
```

---

## 3. 填写商店信息

直接复制 `store/LISTING.md` 里的内容，逐项粘贴：

| 商店字段 | 内容来源 |
| --- | --- |
| 名称 | `YouTube 声画同步微调` |
| 简要说明 | LISTING.md「简要说明」 |
| 详细描述 | LISTING.md「详细描述」 |
| 类别 | 工具（Tools） |
| 语言 | 中文（简体），建议再加 English |
| 商店图标 | `store/icon-128.png` |
| 截图 | `store/screenshot-1..3-1280x800.png`（最多 5 张，建议三张都传） |
| 小型宣传图 | `store/tile-440x280.png` |
| 顶部宣传图 | `store/marquee-1400x560.png`（可选） |

**关于名称里的 “YouTube”**：商店允许「for YouTube / 某某 YouTube 工具」这类描述性命名，但：

- 不要使用 YouTube 的 logo、频道图标或界面截图当素材（我们用的是抽象图形，安全）
- 不要把名称写成会被误认为 YouTube 官方的形式

---

## 4. 隐私惯例表单（Privacy practices）

在条目左侧 **隐私权 / Privacy practices** 里填写：

- **单一用途说明**：复制 LISTING.md 里那段
- **权限理由**：
  - `storage` → “Save per-video offsets and UI preferences locally on the user's device.”
- **数据使用**：全部选「不收集」（我们不发任何网络请求）
- **远程代码**：选 **否**
- **隐私政策网址**：必填一项，见下一步

---

## 5. 隐私政策放到一个可访问的网址（免费方案）

`store/PRIVACY.md` 已经写好，随便选一个方式发布成网页：

**方案 A：GitHub Pages（推荐，最稳）**
1. 新建仓库，把 `PRIVACY.md` 内容保存为 `index.md` 或 `privacy.md`
2. Settings → Pages → Source 选 `main` 分支 → Save
3. 得到 `https://<用户名>.github.io/<仓库名>/privacy.html` 这类地址

**方案 B：GitHub Gist**
1. 新建 gist，粘贴内容，文件名 `privacy.md`
2. 用 gist 的 raw 链接（`https://gist.githubusercontent.com/.../raw/privacy.md`）

**方案 C：任意静态托管**（Cloudflare Pages / Vercel / 自己的域名）

把最终 URL 填进「隐私政策网址」。

**本项目已经配好**：仓库里的 `site/privacy.html` 由 GitHub Pages 托管。确认 Settings → Pages → Source = **GitHub Actions** 已开启即可，
隐私政策网址就是 https://mitsuki0618.github.io/youtube-av-sync/privacy.html

---

## 6. 分发设置

- **可见性**：公开（Public）——想先内测可以选「不公开列出（Unlisted）」，只有拿到链接的人能装
- **地区**：全部地区
- **定价**：免费
- **付款**：不需要（免费扩展可跳过）

---

## 7. 提交审核

1. 点 **提交审核 / Submit for review**
2. 首次审核通常 **1–7 个工作日**（带 `<all_urls>`、远程代码、大量权限的会慢；我们这个只有 `storage`，一般较快）
3. 期间可以在控制台看状态；被拒会给出具体条款，按提示改完重新提交即可

### 常见拒审原因与对策

| 原因 | 对策 |
| --- | --- |
| 权限说明不充分 | 权限理由写具体用途，别写“为了更好体验” |
| 单一用途不清晰 | 一句话说清“只做音画偏移”，别把无关功能塞进来 |
| 隐私政策缺失/打不开 | 确认 URL 公网可访问、内容与该扩展一致 |
| 截图不合规 | 不要出现 YouTube logo、不要放误导性内容；尺寸必须 1280×800 或 640×400 |
| 远程代码 | 我们没有任何远程脚本，勾“否”即可 |

---

## 8. 发布之后

- 审核通过后点 **发布 / Publish**，几小时后商店可见
- 用户大约 1–2 天内会收到自动更新（Chrome 每几小时检查一次更新）
- 商店页面地址可在控制台复制，方便发给别人

---

## 9. 后续版本更新

1. 改 `manifest.json` 的 `version`（例如 `1.0.1`）
2. 重新打包：

```powershell
python tools/build-release.py
```

3. 控制台 → 该条目 → **上传新版本包** → 填「更新说明」→ 提交审核
4. 版本号只能递增，不能回退

**更新说明示例**：
```
1.1.1
· 修复拖动面板时可能飞出播放器、被裁掉看不见的问题
· 面板位置现在会被自动限制在播放器范围内（含全屏/剧场切换）
```

---

## 10. 发布前的最后一件事

打包脚本会输出文件清单、包大小和 SHA-256。确认清单包含 `LICENSE`，并用本次构建的输出核对待上传文件。

加入 `LICENSE` 前的 `dist/youtube-av-sync-1.1.1.zip` 曾记录以下 SHA-256，仅供核对旧包。

```
3d11bf202e6926973f429208d944dadef2b7c3173b05c39d64b6bcaa83d99e02
```
