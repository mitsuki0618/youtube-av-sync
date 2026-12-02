/**
 * YouTube 声画同步微调 —— 音频延迟引擎
 *
 * 原理：把 <video> 的音频用 Web Audio 接管，经过一个 DelayNode 再送回扬声器。
 *   offset > 0（声音更晚 / 画面更早）：音频延时 offset 毫秒。
 *   offset = 0：延时归零，等价于直通。
 *
 * 注意：createMediaElementSource() 对同一个元素只能调用一次，而且一旦调用，
 * 该元素的音频就永久走这个 AudioContext。因此本引擎绝不 close() 上下文，
 * 只用把 delayTime 归零的方式来"关闭"延时。
 */
var AVS = (window.__AVS = window.__AVS || {});

AVS.AudioDelayEngine = class AudioDelayEngine {
  constructor(log) {
    this.log = log || function () {};
    this.video = null;
    this.ctx = null;      // AudioContext
    this.src = null;      // MediaElementAudioSourceNode
    this.delay = null;    // DelayNode
    this.gain = null;     // GainNode（直通/音量）
    this.appliedMs = 0;   // 当前实际延时
    this.hooked = new WeakSet();
    this._resumeBound = false;
  }

  static get supported() {
    return !!(window.AudioContext || window.webkitAudioContext);
  }

  get running() {
    return !!(this.ctx && this.ctx.state === 'running');
  }

  get stateText() {
    if (!this.ctx) return '未接管';
    if (this.ctx.state === 'running') return '音频延迟 ' + Math.round(this.appliedMs) + ' ms';
    return '音频上下文挂起（点一下页面/播放键即可恢复）';
  }

  /** 为目标 video 建立（或复用）音频图。返回是否可用。 */
  ensure(video) {
    if (!AVS.AudioDelayEngine.supported || !video) return false;
    if (this.ctx && this.video === video) {
      this.resume();
      return true;
    }
    if (this.ctx && this.video !== video) this._destroy(true); // 旧元素已经不用了，可以关闭
    if (!this.ctx && this.hooked.has(video)) {
      // createMediaElementSource 对同一元素只能调用一次，关掉上下文后就回不去了
      this.log('该 video 已被接管过，刷新页面后可以重新接管');
      return false;
    }

    const AC = window.AudioContext || window.webkitAudioContext;
    try {
      const ctx = new AC({ latencyHint: 'interactive' });
      const src = ctx.createMediaElementSource(video);
      const delay = ctx.createDelay(12);       // 最大 12s，够用了
      const gain = ctx.createGain();
      delay.delayTime.value = 0;
      gain.gain.value = 1;
      src.connect(delay);
      delay.connect(gain);
      gain.connect(ctx.destination);

      this.video = video;
      this.ctx = ctx;
      this.src = src;
      this.delay = delay;
      this.gain = gain;
      this.appliedMs = 0;
      this.hooked.add(video);
      this._bindResume(video);
      this.resume();
      return true;
    } catch (err) {
      this.log('音频引擎初始化失败：' + (err && err.message ? err.message : err));
      this._destroy(true);
      return false;
    }
  }

  /** 有些情况下上下文会因自动播放策略挂起，这里尽量拉起来。 */
  resume() {
    if (!this.ctx) return;
    if (this.ctx.state !== 'running' && this.ctx.state !== 'closed') {
      this.ctx.resume().catch(function () {});
    }
  }

  _bindResume(video) {
    if (this._resumeBound) return;
    this._resumeBound = true;
    const self = this;
    const kick = function () { self.resume(); };
    // 用户第一次交互时补一次 resume（自动播放策略）
    window.addEventListener('pointerdown', kick, { capture: true, passive: true });
    window.addEventListener('keydown', kick, { capture: true, passive: true });
    video.addEventListener('play', kick);
    video.addEventListener('playing', kick);
    document.addEventListener('visibilitychange', kick);
  }

  /** 设置音频延时（毫秒，>=0）。返回实际生效值。 */
  setDelay(ms) {
    const v = Math.max(0, Math.min(12000, Number(ms) || 0));
    this.appliedMs = v;
    if (!this.ctx || !this.delay) return v;
    const t = this.ctx.currentTime;
    const target = v / 1000;
    // 平滑过渡，避免拖动滑块时出现"咔"的爆音
    try {
      this.delay.delayTime.cancelScheduledValues(t);
      this.delay.delayTime.setTargetAtTime(target, t, 0.012);
    } catch (e) {
      this.delay.delayTime.value = target;
    }
    this.resume();
    return v;
  }

  /** 关闭延时（保留音频图，零延时直通）。 */
  bypass() {
    return this.setDelay(0);
  }

  _destroy(closeCtx) {
    if (this.src) { try { this.src.disconnect(); } catch (e) {} }
    if (this.delay) { try { this.delay.disconnect(); } catch (e) {} }
    if (this.gain) { try { this.gain.disconnect(); } catch (e) {} }
    if (closeCtx && this.ctx) { try { this.ctx.close(); } catch (e) {} }
    if (closeCtx) {
      this.video = null;
      this.ctx = null;
      this.src = null;
      this.delay = null;
      this.gain = null;
      this.appliedMs = 0;
    }
  }

  destroy() {
    this._destroy(true);
  }
};
