/**
 * YouTube 声画同步微调 —— 主控
 *
 * 偏移量符号约定（以"声音"为参照）：
 *   +ms  → 声音更晚：画面先出来，声音后到（音频加 DelayNode）
 *   -ms  → 声音更早：声音先到，画面后到（画面走帧延迟管线）
 *    0   → 原始同步
 */
(function () {
  'use strict';
  if (window.__avsBooted) return;
  window.__avsBooted = true;

  const SLIDER_LIMIT = 2000;   // 滑块范围 ±2000ms
  const HARD_LIMIT = 10000;    // 输入框/快捷键允许的极限
  const PANEL_ID = 'avs-root';

  const DEFAULTS = {
    enabled: true,
    step: 10,
    perVideo: true,
    globalOffset: 0,
    offsets: {},        // videoId -> ms
    visible: true,
    collapsed: false,
    pos: null,
    lang: 'auto',   // 'auto' | 'zh' | 'en'
  };

  const log = (...a) => { try { console.log('[声画同步]', ...a); } catch (e) {} };

  // ---------------------------------------------------------------- 状态与存储
  const S = Object.assign({}, DEFAULTS, { offset: 0, loaded: false });
  let lastStatus = '';
  let lastStatusError = false;
  let saveTimer = 0;

  function persist() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try {
        chrome.storage.local.set({
          avs: {
            enabled: S.enabled,
            step: S.step,
            perVideo: S.perVideo,
            globalOffset: S.globalOffset,
            offsets: S.offsets,
            visible: S.visible,
            collapsed: S.collapsed,
            pos: S.pos,
            lang: S.lang,
          },
        });
      } catch (e) {}
    }, 250);
  }

  async function loadPersisted() {
    try {
      const got = await chrome.storage.local.get('avs');
      const v = (got && got.avs) || {};
      S.enabled = typeof v.enabled === 'boolean' ? v.enabled : DEFAULTS.enabled;
      S.step = Number(v.step) || DEFAULTS.step;
      S.perVideo = typeof v.perVideo === 'boolean' ? v.perVideo : DEFAULTS.perVideo;
      S.globalOffset = Number(v.globalOffset) || 0;
      S.offsets = v.offsets && typeof v.offsets === 'object' ? v.offsets : {};
      S.visible = typeof v.visible === 'boolean' ? v.visible : DEFAULTS.visible;
      S.collapsed = !!v.collapsed;
      S.pos = v.pos || null;
      S.lang = v.lang === 'zh' || v.lang === 'en' ? v.lang : 'auto';
      S.lang = v.lang === 'zh' || v.lang === 'en' ? v.lang : 'auto';
    } catch (e) {
      log('读取设置失败', e);
    }
    S.loaded = true;
  }

  // ---------------------------------------------------------------- 定位 video / 容器
  function isWatchPage() {
    const p = location.pathname;
    return p === '/watch' || p.startsWith('/shorts/') || p.startsWith('/live/') || p.startsWith('/embed/');
  }

  function findVideo() {
    return (
      document.querySelector('#movie_player video.html5-main-video') ||
      document.querySelector('#movie_player video') ||
      document.querySelector('#shorts-player video') ||
      document.querySelector('video.html5-main-video') ||
      // 兜底：只在视频页里找，避免误接主页的悬浮预览
      (isWatchPage() ? document.querySelector('video') : null)
    );
  }

  function findHost() {
    return (
      document.querySelector('#movie_player') ||
      document.querySelector('#shorts-player') ||
      document.querySelector('ytd-player') ||
      document.body
    );
  }

  function currentVideoId() {
    try {
      const u = new URL(location.href);
      if (u.pathname === '/watch') return u.searchParams.get('v') || 'watch';
      const m = u.pathname.match(/^\/shorts\/([\w-]+)/);
      if (m) return 'shorts:' + m[1];
      if (u.pathname.startsWith('/embed/')) return 'embed:' + u.pathname.split('/')[2];
      if (u.pathname.startsWith('/live/')) return 'live:' + u.pathname.split('/')[2];
      return u.pathname;
    } catch (e) {
      return 'unknown';
    }
  }

  // ---------------------------------------------------------------- 引擎
  const engineLog = (m) => { try { console.warn('[AVS]', m); } catch (e) {} };
  const audio = new AVS.AudioDelayEngine(engineLog);
  const frame = new AVS.FrameDelayEngine(engineLog);
  let panel = null;
  let engineMode = 'none';   // none | audio | video
  let mountedHost = null;

  function userActivated() {
    try {
      return !navigator.userActivation || navigator.userActivation.hasBeenActive;
    } catch (e) {
      return true;
    }
  }

  function effectiveOffset() {
    return S.enabled ? Math.round(S.offset) : 0;
  }

  let frameStarting = false;
  let retryCount = 0;
  let retryTimer = 0;

  function scheduleRetry() {
    if (retryCount >= 30) return;
    clearTimeout(retryTimer);
    retryTimer = setTimeout(() => {
      const v = findVideo();
      if (!v) return;
      if (!S.enabled || Math.round(S.offset) >= 0) return;
      if (frame.active) return;
      retryCount++;
      apply();
    }, 1200);
  }

  let gestureArmed = false;
  /** 自动播放策略下，音频图要等用户交互才能建立；这里挂一次性监听补上 */
  function armGestureRetry() {
    if (gestureArmed) return;
    gestureArmed = true;
    const kick = () => {
      gestureArmed = false;
      window.removeEventListener('pointerdown', kick, true);
      window.removeEventListener('keydown', kick, true);
      if (S.enabled && Math.round(S.offset) > 0 && !audio.ctx) apply();
    };
    window.addEventListener('pointerdown', kick, true);
    window.addEventListener('keydown', kick, true);
  }

  /** 把当前偏移量落到具体的引擎上 */
  function apply() {
    const v = findVideo();
    const ms = effectiveOffset();
    lastStatus = '';
    lastStatusError = false;

    if (!v) {
      if (audio.ctx) audio.bypass();
      frame.stop();
      engineMode = 'none';
      lastStatus = AVS.i18n.t('noVideo');
      return render();
    }

    if (ms > 0) {
      frame.stop();
      clearTimeout(retryTimer);
      if (!AVS.AudioDelayEngine.supported) {
        engineMode = 'none';
        lastStatus = AVS.i18n.t('errNoWebAudio');
        lastStatusError = true;
      } else if (!audio.ctx && !userActivated()) {
        engineMode = 'none';
        lastStatus = AVS.i18n.t('errNeedGesture');
        armGestureRetry();
      } else if (audio.ensure(v)) {
        audio.setDelay(ms);
        engineMode = 'audio';
      } else {
        engineMode = 'none';
        lastStatus = AVS.i18n.t('errAudioInit');
        lastStatusError = true;
      }
    } else if (ms < 0) {
      if (audio.ctx) audio.bypass();
      if (!AVS.FrameDelayEngine.supported) {
        engineMode = 'none';
        lastStatus = AVS.i18n.t('errNoMSTP');
        lastStatusError = true;
      } else if (frame.active && frame.video === v) {
        frame.setDelay(-ms);
        engineMode = 'video';
        retryCount = 0;
      } else if (!frameStarting) {
        engineMode = 'video';
        frameStarting = true;
        frame.start(v, -ms).then((ok) => {
          frameStarting = false;
          if (ok) {
            retryCount = 0;
            lastStatusError = false;
          } else {
            engineMode = 'none';
            lastStatus = AVS.i18n.t('errVideoRetry');
            lastStatusError = true;
            scheduleRetry();
          }
          render();
        });
      }
    } else {
      if (audio.ctx) audio.bypass();
      frame.stop();
      clearTimeout(retryTimer);
      engineMode = 'none';
      retryCount = 0;
    }
    render();
  }

  // ---------------------------------------------------------------- 取值/写值
  function clamp(ms) {
    const n = Number(ms);
    const v = Number.isFinite(n) ? n : 0;
    return Math.max(-HARD_LIMIT, Math.min(HARD_LIMIT, Math.round(v)));
  }

  function setOffset(ms, opts) {
    S.offset = clamp(ms);
    retryCount = 0;
    clearTimeout(retryTimer);
    if (S.perVideo) S.offsets[currentVideoId()] = S.offset;
    else S.globalOffset = S.offset;
    persist();
    if (!opts || opts.apply !== false) apply();
    else render();
  }

  function nudge(d) {
    if (!d) return;
    setOffset(S.offset + d);
  }

  function loadOffsetForCurrentVideo() {
    const id = currentVideoId();
    if (S.perVideo) {
      const saved = S.offsets[id];
      S.offset = typeof saved === 'number' ? saved : S.globalOffset;
    } else {
      S.offset = S.globalOffset;
    }
  }

  // ---------------------------------------------------------------- 面板
  function statusLine() {
    const id = currentVideoId();
    if (lastStatus) return lastStatus;
    if (engineMode === 'audio') return AVS.i18n.t('engineAudio', Math.round(audio.appliedMs));
    if (engineMode === 'video') return AVS.i18n.t('engineVideo', Math.round(frame.delayMs));
    return AVS.i18n.t(S.enabled ? 'engineBypass' : 'engineDisabled', id);
  }

  function render() {
    if (!panel) return;
    const v = findVideo();
    panel.mount(findHost(), S.pos);
    mountedHost = findHost();
    panel.update({
      offset: S.offset,
      limit: SLIDER_LIMIT,
      step: S.step,
      enabled: S.enabled,
      perVideo: S.perVideo,
      collapsed: S.collapsed,
      visible: S.visible && !!v,
      engine: engineMode,
      status: statusLine(),
      statusError: lastStatusError,
    });
    const applied = engineMode === 'audio' ? audio.appliedMs : engineMode === 'video' ? frame.delayMs : 0;
    if (panel.root) panel.root.setAttribute('data-applied', String(Math.round(applied)));
  }

  /** 切换界面语言并重建面板（'auto' | 'zh' | 'en'） */
  function setLang(lang) {
    S.lang = lang === 'zh' || lang === 'en' ? lang : 'auto';
    AVS.i18n.setOverride(S.lang);
    persist();
    if (panel) {
      panel.destroy();
      panel = null;
    }
    buildPanel();
    render();
    return S.lang;
  }

  function buildPanel() {
    if (panel) return;
    panel = new AVS.Panel({
      onSet: (ms) => setOffset(ms),
      onNudge: (d) => nudge(d),
      onReset: () => setOffset(0),
      onStep: (v) => { S.step = v; persist(); render(); },
      onHide: () => { S.visible = false; persist(); render(); },
      onMove: (pos) => { S.pos = pos; persist(); },
      onToggle: (key, val) => {
        if (key === 'enabled') {
          S.enabled = val;
          if (!val) { audio.bypass(); frame.stop(); }
        } else if (key === 'perVideo') {
          S.perVideo = val;
          if (val) S.offsets[currentVideoId()] = S.offset;
          else S.globalOffset = S.offset;
        } else if (key === 'collapsed') {
          S.collapsed = val;
        }
        persist();
        apply();
      },
    });
  }

  // ---------------------------------------------------------------- 快捷键（页内）
  function onKey(e) {
    if (!e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    const mult = e.shiftKey ? 10 : 1;
    let handled = true;
    switch (e.code) {
      case 'BracketLeft': nudge(-S.step * mult); break;
      case 'BracketRight': nudge(+S.step * mult); break;
      case 'Backslash': case 'Backquote': setOffset(0); break;
      default: handled = false;
    }
    if (handled) {
      e.preventDefault();
      e.stopPropagation();
    }
  }

  // ---------------------------------------------------------------- 消息（popup / 后台快捷键）
  function snapshot() {
    return {
      ok: !!findVideo(),
      offset: Math.round(S.offset),
      enabled: S.enabled,
      perVideo: S.perVideo,
      step: S.step,
      visible: S.visible,
      engine: engineMode,
      status: statusLine(),
      statusError: lastStatusError,
      videoId: currentVideoId(),
      lang: S.lang,
      uiLang: AVS.i18n.current,
      videoReady: frame.active,
      supported: {
        audio: AVS.AudioDelayEngine.supported,
        video: AVS.FrameDelayEngine.supported,
      },
    };
  }

  function initMessaging() {
    if (!chrome || !chrome.runtime || !chrome.runtime.onMessage) return;
    chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
      if (!msg || typeof msg.type !== 'string' || msg.type.indexOf('avs:') !== 0) return undefined;
      switch (msg.type) {
        case 'avs:get':
          sendResponse(snapshot());
          break;
        case 'avs:nudge':
          nudge(Number(msg.ms) || 0);
          sendResponse(snapshot());
          break;
        case 'avs:nudge-step':
          nudge((Number(msg.dir) || 0) * S.step * (Number(msg.mult) || 1));
          sendResponse(snapshot());
          break;
        case 'avs:set':
          setOffset(Number(msg.ms) || 0);
          sendResponse(snapshot());
          break;
        case 'avs:reset':
          setOffset(0);
          sendResponse(snapshot());
          break;
        case 'avs:toggle-visible':
          S.visible = !S.visible;
          persist();
          render();
          sendResponse(snapshot());
          break;
        case 'avs:set-lang':
          setLang(msg.lang);
          sendResponse(snapshot());
          break;
        case 'avs:toggle-enabled':
          S.enabled = !S.enabled;
          if (!S.enabled) { audio.bypass(); frame.stop(); }
          persist();
          apply();
          sendResponse(snapshot());
          break;
        default:
          sendResponse({ ok: false, error: 'unknown' });
      }
      return true;
    });
  }

  function watchStorage() {
    if (!chrome || !chrome.storage || !chrome.storage.onChanged) return;
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !changes.avs) return;
      const v = changes.avs.newValue || {};
      const lang = v.lang === 'zh' || v.lang === 'en' ? v.lang : 'auto';
      if (lang !== S.lang) setLang(lang);
    });
  }

  // ---------------------------------------------------------------- 生命周期
  let lastVideo = null;

  function attachVideo(force) {
    const v = findVideo();
    if (!v) return;
    if (!force && v === lastVideo && !frame.active) return;
    lastVideo = v;
    apply();
  }

  let lastNavKey = '';

  function onNavigate() {
    const key = currentVideoId();
    // yt-page-data-updated 会反复触发，同一个视频没必要反复重建引擎
    if (key === lastNavKey && frame.video === findVideo() && findVideo()) return;
    lastNavKey = key;
    loadOffsetForCurrentVideo();
    lastVideo = null;
    // 整页结构可能被替换，面板重新挂载
    if (panel && mountedHost !== findHost()) {
      mountedHost = findHost();
      panel.mount(mountedHost, S.pos);
    }
    // 视频元素换了，引擎要重连
    frame.stop();
    setTimeout(() => { attachVideo(true); render(); }, 60);
  }

  let moTimer = 0;
  function watchDom() {
    const mo = new MutationObserver(() => {
      clearTimeout(moTimer);
      moTimer = setTimeout(() => {
        const v = findVideo();
        if (v && v !== lastVideo) {
          attachVideo(true);
        }
        if (panel && mountedHost !== findHost()) {
          render();
        }
      }, 200);
    });
    mo.observe(document.documentElement, { childList: true, subtree: true });
  }

  function boot() {
    initMessaging();
    watchStorage();
    loadPersisted().then(() => {
      AVS.i18n.init(S.lang);
      buildPanel();
      loadOffsetForCurrentVideo();
      attachVideo(true);
      render();
    });

    window.addEventListener('keydown', onKey, true);
    document.addEventListener('yt-navigate-finish', onNavigate, true);
    document.addEventListener('yt-page-data-updated', onNavigate, true);
    window.addEventListener('popstate', onNavigate);
    watchDom();

    // 视频换源（同一元素播下一个视频）时重新对齐
    setInterval(() => {
      const v = findVideo();
      if (v && v !== lastVideo) attachVideo(true);
    }, 1500);

    // 首屏：YouTube 的播放器可能晚于 content script 出现
    let tries = 0;
    const wait = setInterval(() => {
      if (++tries > 40) return clearInterval(wait);
      if (findVideo()) {
        clearInterval(wait);
        attachVideo(true);
        render();
      }
    }, 250);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();

