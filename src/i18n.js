/**
 * 界面文案（中/英）
 *
 * - 自动：读浏览器界面语言（chrome.i18n.getUILanguage()，回退 navigator.language），zh* → 中文，其余 → English
 * - 手动：popup 里可以选「自动 / 中文 / English」，存到 chrome.storage.local 的 avs.lang
 * - 清单里的扩展名/描述由 _locales 提供（manifest 用 __MSG_xxx__）
 */
var AVS = (window.__AVS = window.__AVS || {});

AVS.i18n = (function () {
  const DICT = {
    zh: {
      panelTitle: '声画同步',
      dirSync: '同步',
      dirEarlier: '声音更早',
      dirLater: '声音更晚',
      scaleEarlier: '← 声音更早（画面更晚）',
      scaleLater: '声音更晚 →',
      btnReset: '归零',
      optEnable: '启用',
      optPerVideo: '按视频记忆',
      optStep: '步长',
      unitMs: 'ms',
      tipMinus: 'Alt + [（快捷键）',
      tipPlus: 'Alt + ]（快捷键）',
      tipReset: 'Alt + \\',
      tipNum: '直接输入毫秒偏移，回车生效',
      tipCollapse: '收起 / 展开',
      tipHide: '隐藏面板（Alt+Shift+P）',
      engineBypass: '引擎：直通 · {0}',
      engineDisabled: '引擎：直通（已停用）· {0}',
      engineAudio: '引擎：音频延迟 {0} ms（画面不动）',
      engineVideo: '引擎：画面延迟 {0} ms（声音不动）',
      noVideo: '当前页面没有找到视频',
      errNoWebAudio: '此浏览器不支持 Web Audio，无法延后声音',
      errNoMSTP: '此浏览器不支持 MediaStreamTrackProcessor，无法推迟画面',
      errNeedGesture: '点一下页面或播放器后再试（浏览器要求用户交互才能处理音频）',
      errAudioInit: '音频引擎初始化失败（该视频可能不允许音频接管）',
      errVideoRetry: '画面延迟还没就绪，正在重试…（如果一直失败，可先试正向偏移）',
      errAudioHooked: '这个 video 已被接管过，刷新页面后可重新接管',
      hint: 'Alt + [ / ] 微调 · Alt + \\ 归零 · Alt+Shift ×10',
      popupReset: '归零',
      popupToggle: '启用 / 停用',
      popupShow: '显示面板',
      popupNotYouTube: '当前标签页不是 YouTube 视频页面，或刚安装还没刷新。',
      popupNoVideo: '当前页面没有检测到视频（{0}）',
      popupLang: '界面语言',
      langAuto: '自动',
      langZh: '中文',
      langEn: 'English',
      popupTip1: '负数 = 声音更早（画面后到）；正数 = 声音更晚。',
      popupTip2: '页内快捷键 Alt + [ / ]，Alt + \\ 归零。',
    },
    en: {
      panelTitle: 'A/V Sync',
      dirSync: 'in sync',
      dirEarlier: 'audio earlier',
      dirLater: 'audio later',
      scaleEarlier: '← audio earlier',
      scaleLater: 'audio later →',
      btnReset: 'Reset',
      optEnable: 'Enable',
      optPerVideo: 'Per video',
      optStep: 'Step',
      unitMs: 'ms',
      tipMinus: 'Alt + [',
      tipPlus: 'Alt + ]',
      tipReset: 'Alt + \\',
      tipNum: 'Type an exact offset in ms and press Enter',
      tipCollapse: 'Collapse / expand',
      tipHide: 'Hide panel (Alt+Shift+P)',
      engineBypass: 'Engine: bypass · {0}',
      engineDisabled: 'Engine: bypass (disabled) · {0}',
      engineAudio: 'Engine: audio delayed {0} ms (picture untouched)',
      engineVideo: 'Engine: picture delayed {0} ms (sound untouched)',
      noVideo: 'No video found on this page',
      errNoWebAudio: 'Web Audio is unavailable — cannot delay audio',
      errNoMSTP: 'MediaStreamTrackProcessor is unavailable — cannot delay the picture',
      errNeedGesture: 'Click the page once so the browser unlocks audio processing',
      errAudioInit: 'Audio engine failed to start (this video may block capture)',
      errVideoRetry: 'Picture delay not ready yet, retrying… (you can try a positive offset meanwhile)',
      errAudioHooked: 'This video element was already captured — reload the page to re-attach',
      hint: 'Alt + [ / ] nudge · Alt + \\ reset · Alt+Shift ×10',
      popupReset: 'Reset',
      popupToggle: 'Enable / disable',
      popupShow: 'Show panel',
      popupNotYouTube: 'This tab is not a YouTube video page, or the page was open before installing.',
      popupNoVideo: 'No video detected on this page ({0})',
      popupLang: 'Language',
      langAuto: 'Auto',
      langZh: '中文',
      langEn: 'English',
      popupTip1: 'Negative = audio earlier (picture later). Positive = audio later.',
      popupTip2: 'Hotkeys in page: Alt + [ / ], Alt + \\ to reset.',
    },
  };

  const api = {
    dict: DICT,
    current: 'en',
    override: 'auto',

    /** 语言是否支持 */
    supported(lang) {
      return lang === 'zh' || lang === 'en';
    },

    /** 浏览器界面语言 */
    uiLang() {
      let raw = '';
      try {
        if (window.chrome && chrome.i18n && chrome.i18n.getUILanguage) raw = chrome.i18n.getUILanguage();
      } catch (e) {}
      if (!raw) raw = navigator.language || navigator.userLanguage || 'en';
      return raw;
    },

    /** 解析最终语言：手动优先，否则按浏览器语言；zh* 一律走中文 */
    resolve(override) {
      const ov = override === undefined ? api.override : override;
      if (ov === 'zh' || ov === 'en') return ov;
      return /^zh/i.test(api.uiLang()) ? 'zh' : 'en';
    },

    init(override) {
      api.override = api.supported(override) ? override : 'auto';
      api.current = api.resolve();
      return api.current;
    },

    setOverride(override) {
      api.override = api.supported(override) ? override : 'auto';
      api.current = api.resolve();
      return api.current;
    },

    /** 取文案；{0} {1} 为占位符 */
    t(key, ...args) {
      const table = DICT[api.current] || DICT.en;
      let s = Object.prototype.hasOwnProperty.call(table, key) ? table[key] : DICT.en[key];
      if (s === undefined) return key;
      args.forEach((v, i) => { s = s.split('{' + i + '}').join(String(v)); });
      return s;
    },

    /** 给带 data-i18n 的静态节点填文案（popup 用） */
    applyDom(root, doc) {
      const r = root || document;
      r.querySelectorAll('[data-i18n]').forEach((el) => {
        const key = el.getAttribute('data-i18n');
        const val = api.t(key);
        if (el.hasAttribute('data-i18n-attr')) {
          el.setAttribute(el.getAttribute('data-i18n-attr'), val);
        } else {
          el.textContent = val;
        }
      });
      if (doc) doc.documentElement.lang = api.current === 'zh' ? 'zh-CN' : 'en';
    },
  };

  return api;
})();
