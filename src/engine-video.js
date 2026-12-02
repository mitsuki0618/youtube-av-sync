/**
 * YouTube 声画同步微调 —— 视频帧延迟引擎（用于"声音更早 / 画面更晚"这一方向）
 *
 * 为什么需要它：Web Audio 只能让声音变晚，没法让声音提前。
 * 而"声音提前 L 毫秒"在物理上等价于"画面推后 L 毫秒"，所以负偏移走这条路：
 *
 *   video.captureStream() 取到画面轨
 *     → MediaStreamTrackProcessor 逐帧读 VideoFrame
 *     → 按时间戳压进队列，等够 delayMs 再吐出去
 *     → MediaStreamTrackGenerator 合成新画面轨
 *     → 覆盖在原来的 <video> 上的 <video>（画面由它显示）
 * 原 video 继续出声（声音不变），于是声音相对画面就"提前"了 delayMs。
 *
 * 要求：Chrome 94+ 的 Breakout Box（MediaStreamTrackProcessor / VideoFrame）。
 */
var AVS = (window.__AVS = window.__AVS || {});

AVS.FrameDelayEngine = class FrameDelayEngine {
  constructor(log) {
    this.log = log || function () {};
    this.active = false;
    this.video = null;
    this.delayMs = 0;
    this.queue = [];
    this.overlay = null;
    this.reader = null;
    this.writer = null;
    this.generator = null;
    this.captured = null;
    this.outStream = null;
    this.timer = 0;
    this.gen = 0;          // 会话代号，避免旧循环残留
    this.pendingWrites = 0;
    this.rectKey = '';
    this._onResize = null;
    this._onSeek = null;
    this._raf = 0;
  }

  static get supported() {
    return !!(
      window.MediaStreamTrackProcessor &&
      window.MediaStreamTrackGenerator &&
      window.VideoFrame &&
      HTMLMediaElement.prototype.captureStream
    );
  }

  get stateText() {
    if (!this.active) return '未启用';
    return '画面延迟 ' + Math.round(this.delayMs) + ' ms';
  }

  /** 等视频有真实画面（metadata/首帧）再抓流，否则 captureStream 会失败 */
  _waitReady(video, timeoutMs = 5000) {
    if (video.readyState >= 2 && video.videoWidth > 0) return Promise.resolve(true);
    return new Promise((resolve) => {
      let done = false;
      const events = ['loadedmetadata', 'loadeddata', 'canplay', 'playing', 'resize'];
      const finish = (ok) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        events.forEach((ev) => video.removeEventListener(ev, onEv));
        resolve(ok);
      };
      const onEv = () => {
        if (video.videoWidth > 0 && video.readyState >= 2) finish(true);
      };
      const timer = setTimeout(() => finish(video.readyState >= 2 && video.videoWidth > 0), timeoutMs);
      events.forEach((ev) => video.addEventListener(ev, onEv));
      onEv();
    });
  }

  /** 启动（或复用）画面延迟管线。返回 Promise<boolean>。 */
  async start(video, delayMs) {
    if (!AVS.FrameDelayEngine.supported) {
      this.log('浏览器缺少 MediaStreamTrackProcessor/VideoFrame，无法做「画面延迟」');
      return false;
    }
    if (this.active && this.video === video) {
      this.setDelay(delayMs);
      return true;
    }
    if (this.active || this.overlay) this.stop();

    const ready = await this._waitReady(video);
    if (!ready || !video.isConnected) {
      this.log('视频还没准备好，等下一帧再试');
      return false;
    }

    this.video = video;
    this.delayMs = Math.max(0, Number(delayMs) || 0);
    const gen = ++this.gen;

    try {
      this.captured = video.captureStream();
      const track = this.captured.getVideoTracks()[0];
      if (!track) throw new Error('captureStream() 没有画面轨');
      this.processor = new MediaStreamTrackProcessor({ track: track });
      this.reader = this.processor.readable.getReader();
      this.generator = new MediaStreamTrackGenerator({ kind: 'video' });
      this.writer = this.generator.writable.getWriter();
      this.outStream = new MediaStream([this.generator]);

      this._buildOverlay();
      this.active = true;

      this._readLoop(gen);
      // 用 8ms 的定时器推进播放队列：分辨率 10ms 级的调节完全够用
      this.timer = setInterval(() => this._pump(), 8);
      this._bindEvents();

      // 首帧可能还没到，先让 overlay 亮起来
      this.overlay.play?.().catch(() => {});
      return true;
    } catch (err) {
      this.log('画面延迟启动失败：' + (err && err.message ? err.message : err));
      this.stop();
      return false;
    }
  }

  setDelay(ms) {
    this.delayMs = Math.max(0, Number(ms) || 0);
    return this.delayMs;
  }

  _buildOverlay() {
    const video = this.video;
    const parent = video.parentElement || video.parentNode;
    if (!parent) throw new Error('找不到 video 的父节点');

    const overlay = document.createElement('video');
    overlay.className = 'avs-overlay-video';
    overlay.autoplay = true;
    overlay.muted = true;
    overlay.playsInline = true;
    overlay.disablePictureInPicture = true;
    overlay.setAttribute('aria-hidden', 'true');
    overlay.srcObject = this.outStream;

    try {
      const ps = getComputedStyle(parent);
      if (ps.position === 'static') parent.style.position = 'relative';
    } catch (e) {}

    parent.appendChild(overlay);
    this.overlay = overlay;
    this.rectKey = '';
    this._syncRect();
  }

  /** 让 overlay 严丝合缝地盖在原 video 上（含全屏、画质切换、窗口缩放）。 */
  _syncRect() {
    const { video, overlay } = this;
    if (!video || !overlay || !video.isConnected) return;
    const parent = overlay.parentElement;
    if (!parent) return;
    const pr = parent.getBoundingClientRect();
    const vr = video.getBoundingClientRect();
    const cs = getComputedStyle(video);
    const key = [vr.left - pr.left, vr.top - pr.top, vr.width, vr.height, cs.objectFit].join(',');
    if (key === this.rectKey) return;
    this.rectKey = key;
    overlay.style.position = 'absolute';
    overlay.style.left = (vr.left - pr.left) + 'px';
    overlay.style.top = (vr.top - pr.top) + 'px';
    overlay.style.width = vr.width + 'px';
    overlay.style.height = vr.height + 'px';
    overlay.style.objectFit = cs.objectFit || 'contain';
  }

  _bindEvents() {
    const video = this.video;
    this._onSeek = () => this._flush();
    this._onResize = () => {
      this.rectKey = '';
      this._syncRect();
    };
    video.addEventListener('seeking', this._onSeek);
    video.addEventListener('seeked', this._onSeek);
    video.addEventListener('ratechange', this._onSeek);
    window.addEventListener('resize', this._onResize);
    document.addEventListener('fullscreenchange', this._onResize);
    // 播放中持续校正几何（YouTube 会动态改画幅）
    const tick = () => {
      if (!this.active) return;
      this._syncRect();
      this._raf = requestAnimationFrame(tick);
    };
    this._raf = requestAnimationFrame(tick);
  }

  _unbindEvents() {
    const video = this.video;
    if (video) {
      if (this._onSeek) {
        video.removeEventListener('seeking', this._onSeek);
        video.removeEventListener('seeked', this._onSeek);
        video.removeEventListener('ratechange', this._onSeek);
      }
    }
    if (this._onResize) {
      window.removeEventListener('resize', this._onResize);
      document.removeEventListener('fullscreenchange', this._onResize);
    }
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = 0;
  }

  /** 队列上限：按延迟时长折算帧数，避免大延迟时存一堆 1080p 帧把内存吃光 */
  _maxQueue() {
    const fps = 60;
    return Math.max(16, Math.min(150, Math.ceil((this.delayMs / 1000) * fps) + 12));
  }

  async _readLoop(gen) {
    while (this.active && gen === this.gen) {
      let res;
      try {
        res = await this.reader.read();
      } catch (e) {
        break;
      }
      if (res.done) break;
      const frame = res.value;
      // 队列上限，防止后台标签页里帧堆积吃内存
      if (this.queue.length > this._maxQueue()) {
        const old = this.queue.shift();
        try { old.frame.close(); } catch (e) {}
      }
      this.queue.push({ frame: frame, ts: performance.now() });
      this._pump();
    }
    // 流被掐断（换源、广告、DRM…）：收摊，等上层重试
    if (this.active && gen === this.gen) this.stop();
  }

  _pump() {
    if (!this.active) return;
    const now = performance.now();
    while (this.queue.length) {
      const head = this.queue[0];
      const age = now - head.ts;
      if (age < this.delayMs) break;
      this.queue.shift();
      // 落后太多（比如刚把延迟调小、或卡顿过）就丢掉，避免画面"追帧"
      if (age - this.delayMs > 400) {
        try { head.frame.close(); } catch (e) {}
        continue;
      }
      this._write(head.frame);
    }
  }

  _write(frame) {
    if (!this.writer) {
      try { frame.close(); } catch (e) {}
      return;
    }
    // 写入端背压保护：最多同时排 3 帧，多了就丢
    if (this.pendingWrites >= 3) {
      try { frame.close(); } catch (e) {}
      return;
    }
    this.pendingWrites++;
    const done = () => { this.pendingWrites--; };
    this.writer.write(frame).then(done, () => {
      done();
      try { frame.close(); } catch (e) {}
    });
  }

  _flush() {
    const q = this.queue;
    this.queue = [];
    for (const item of q) {
      try { item.frame.close(); } catch (e) {}
    }
  }

  stop() {
    this.gen++;
    this.active = false;
    if (this.timer) { clearInterval(this.timer); this.timer = 0; }
    this._unbindEvents();
    this._flush();

    if (this.reader) { try { this.reader.cancel(); } catch (e) {} this.reader = null; }
    if (this.writer) { try { this.writer.close(); } catch (e) {} this.writer = null; }
    this.processor = null;
    this.generator = null;

    if (this.overlay) {
      try { this.overlay.pause(); } catch (e) {}
      try { this.overlay.srcObject = null; } catch (e) {}
      try { this.overlay.remove(); } catch (e) {}
      this.overlay = null;
    }
    this.outStream = null;

    if (this.captured) {
      try { this.captured.getTracks().forEach((t) => t.stop()); } catch (e) {}
      this.captured = null;
    }
    this.rectKey = '';
  }
};
