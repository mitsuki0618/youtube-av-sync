/**
 * YouTube 声画同步微调 —— 面板 UI（文案走 AVS.i18n）
 * 纯 DOM，无依赖；所有交互事件都不向外冒泡，避免误触 YouTube 的点击暂停/快捷键。
 */
var AVS = (window.__AVS = window.__AVS || {});

AVS.Panel = class Panel {
  constructor(handlers) {
    this.h = handlers || {};
    this.root = null;
    this.state = null;
    this.drag = null;
    this._build();
  }

  _t(key, ...args) {
    return AVS.i18n.t(key, ...args);
  }

  _build() {
    const t = (k) => this._t(k);
    const root = document.createElement('div');
    root.className = 'avs-root';
    root.id = 'avs-root';
    root.setAttribute('data-engine', 'none');
    root.innerHTML = [
      '<div class="avs-head" data-role="head">',
      '  <span class="avs-dot"></span>',
      '  <span class="avs-title">' + t('panelTitle') + '</span>',
      '  <span class="avs-badge" data-role="badge">0 ms</span>',
      '  <button class="avs-icon" data-role="collapse" title="' + t('tipCollapse') + '">–</button>',
      '  <button class="avs-icon" data-role="hide" title="' + t('tipHide') + '">×</button>',
      '</div>',
      '<div class="avs-body">',
      '  <div class="avs-value"><span class="avs-dir" data-role="dir">' + t('dirSync') + '</span><b data-role="val">0</b><i>' + t('unitMs') + '</i></div>',
      '  <div class="avs-scale"><span data-role="scaleL">' + t('scaleEarlier') + '</span><span data-role="scaleR">' + t('scaleLater') + '</span></div>',
      '  <input class="avs-range" type="range" min="-2000" max="2000" step="10" value="0" data-role="range">',
      '  <div class="avs-grid" data-role="presets"></div>',
      '  <div class="avs-row">',
      '    <button class="avs-btn avs-wide" data-role="minus" title="' + t('tipMinus') + '">-10</button>',
      '    <input class="avs-num" type="number" step="1" min="-10000" max="10000" value="0" data-role="num" title="' + t('tipNum') + '">',
      '    <button class="avs-btn avs-wide" data-role="plus" title="' + t('tipPlus') + '">+10</button>',
      '    <button class="avs-btn" data-role="reset" title="' + t('tipReset') + '">' + t('btnReset') + '</button>',
      '  </div>',
      '  <div class="avs-opts">',
      '    <label><input type="checkbox" data-role="enable" checked>' + t('optEnable') + '</label>',
      '    <label><input type="checkbox" data-role="pervideo" checked>' + t('optPerVideo') + '</label>',
      '    <label>' + t('optStep') + '<select data-role="step">',
      '      <option value="5">5</option><option value="10" selected>10</option>',
      '      <option value="25">25</option><option value="50">50</option><option value="100">100</option>',
      '    </select>' + t('unitMs') + '</label>',
      '  </div>',
      '  <div class="avs-status" data-role="status"></div>',
      '  <div class="avs-hint">' + t('hint') + '</div>',
      '</div>',
    ].join('');

    this.root = root;
    this.$ = (role) => root.querySelector('[data-role="' + role + '"]');

    // 预设按钮
    const presets = this.$('presets');
    [-500, -200, -100, -50, 0, 50, 100, 200, 500].forEach((ms) => {
      const b = document.createElement('button');
      b.className = 'avs-btn';
      b.dataset.set = String(ms);
      b.textContent = (ms > 0 ? '+' : '') + ms;
      presets.appendChild(b);
    });

    // 防止事件漏到 YouTube（点击视频区域会暂停、方向键会拖动进度条）
    const swallow = (e) => { e.stopPropagation(); };
    ['pointerdown', 'mousedown', 'mouseup', 'click', 'dblclick', 'touchstart', 'touchend', 'wheel'].forEach((t2) => {
      root.addEventListener(t2, swallow, { passive: true });
    });
    root.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter' && e.target && e.target.dataset && e.target.dataset.role === 'num') {
        e.preventDefault();
        this._commitNum();
      }
    });
    root.addEventListener('keyup', (e) => e.stopPropagation());

    // 值操作
    this.$('range').addEventListener('input', (e) => this._emitSet(Number(e.target.value)));
    presets.addEventListener('click', (e) => {
      const el = e.target.closest('[data-set]');
      if (el) this._emitSet(Number(el.dataset.set));
    });
    this.$('minus').addEventListener('click', () => this.h.onNudge && this.h.onNudge(-this._step()));
    this.$('plus').addEventListener('click', () => this.h.onNudge && this.h.onNudge(+this._step()));
    this.$('reset').addEventListener('click', () => this.h.onReset && this.h.onReset());
    this.$('num').addEventListener('change', () => this._commitNum());
    this.$('num').addEventListener('blur', () => this._commitNum());
    this.$('enable').addEventListener('change', (e) => this.h.onToggle && this.h.onToggle('enabled', e.target.checked));
    this.$('pervideo').addEventListener('change', (e) => this.h.onToggle && this.h.onToggle('perVideo', e.target.checked));
    this.$('step').addEventListener('change', (e) => this.h.onStep && this.h.onStep(Number(e.target.value)));
    this.$('hide').addEventListener('click', () => this.h.onHide && this.h.onHide());
    this.$('collapse').addEventListener('click', () => {
      const v = !this.root.classList.contains('avs-collapsed');
      this.root.classList.toggle('avs-collapsed', v);
      this._clampCurrent();
      this.h.onToggle && this.h.onToggle('collapsed', v);
    });

    this._bindDrag();
  }

  _step() {
    return this.state ? this.state.step : 10;
  }

  _commitNum() {
    const n = Number(this.$('num').value);
    if (Number.isFinite(n)) this._emitSet(n);
  }

  _emitSet(ms) {
    if (this.h.onSet) this.h.onSet(ms);
  }

  /**
   * 拖动：全程保持 position:absolute，坐标一律相对宿主（播放器）计算。
   * 之前用 position:fixed 会让坐标基准在拖动中/抬手后不一致，面板会飞出播放器被裁掉。
   */
  _bindDrag() {
    const head = this.$('head');

    const onMove = (e) => {
      const d = this.drag;
      if (!d) return;
      const host = this.root.offsetParent || document.body;
      const hr = host.getBoundingClientRect();
      const w = this.root.offsetWidth;
      const h = this.root.offsetHeight;
      const left = e.clientX - d.dx - hr.left;
      const top = e.clientY - d.dy - hr.top;
      this._place(left, top);
      d.moved = true;
    };

    const onUp = (e) => {
      const d = this.drag;
      if (!d) return;
      this.drag = null;
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('pointerup', onUp, true);
      window.removeEventListener('pointercancel', onUp, true);
      try { head.releasePointerCapture(e.pointerId); } catch (err) {}
      this._clampCurrent();
      if (d.moved && this.h.onMove) {
        this.h.onMove({ left: this.root.style.left, top: this.root.style.top });
      }
    };

    head.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (e.target.closest('button')) return;
      // 先把当前视觉位置固化成宿主内坐标，避免默认的 right/top 造成跳变
      const host = this.root.offsetParent || document.body;
      const hr = host.getBoundingClientRect();
      const r = this.root.getBoundingClientRect();
      this.root.style.left = (r.left - hr.left) + 'px';
      this.root.style.top = (r.top - hr.top) + 'px';
      this.root.style.right = 'auto';
      this.drag = { dx: e.clientX - r.left, dy: e.clientY - r.top, moved: false };
      window.addEventListener('pointermove', onMove, true);
      window.addEventListener('pointerup', onUp, true);
      window.addEventListener('pointercancel', onUp, true);
      e.preventDefault();
    });
  }

  /** 把面板放到宿主内的 (left, top)，自动夹在可视范围内 */
  _place(left, top) {
    const host = this.root.offsetParent || document.body;
    const hr = host.getBoundingClientRect();
    const w = this.root.offsetWidth;
    const h = this.root.offsetHeight;
    const maxLeft = Math.max(0, hr.width - w);
    const maxTop = Math.max(0, hr.height - h);
    const l = Math.min(Math.max(0, Math.round(left)), maxLeft);
    const t = Math.min(Math.max(0, Math.round(top)), maxTop);
    this.root.style.left = l + 'px';
    this.root.style.top = t + 'px';
    this.root.style.right = 'auto';
  }

  /** 宿主变小（剧场/全屏/迷你播放器）后把面板拉回可视范围 */
  _clampCurrent() {
    if (!this.root || this.drag) return;
    if (!this.root.style.left && !this.root.style.top) return;
    const host = this.root.offsetParent || document.body;
    const hr = host.getBoundingClientRect();
    const w = this.root.offsetWidth;
    const h = this.root.offsetHeight;
    const left = parseFloat(this.root.style.left);
    const top = parseFloat(this.root.style.top);
    if (!Number.isFinite(left) || !Number.isFinite(top)) return;
    this._place(left, top);
    // 宿比比面板还矮时，允许面板内部滚动，避免下半截被裁掉
    if (hr.height > 0 && hr.height < h) {
      this.root.style.maxHeight = Math.max(120, hr.height - 8) + 'px';
      this.root.style.overflowY = 'auto';
    } else {
      this.root.style.maxHeight = '';
      this.root.style.overflowY = '';
    }
  }

  /** 挂载到 container（YouTube 播放器容器，便于全屏时依然可见） */
  mount(container, position) {
    const changed = this.root.parentElement !== container;
    if (changed) container.appendChild(this.root);
    this._bindLayout();
    if (position && position.left != null && position.top != null) {
      this._applyPosition(position);
    } else if (changed) {
      this._clampCurrent();
    }
  }

  /** 窗口/全屏变化时把面板拉回可视范围 */
  _bindLayout() {
    if (this._layoutBound) return;
    this._layoutBound = true;
    this._onLayout = () => this._clampCurrent();
    window.addEventListener('resize', this._onLayout);
    document.addEventListener('fullscreenchange', this._onLayout);
  }

  _applyPosition(position) {
    const left = parseFloat(position.left);
    const top = parseFloat(position.top);
    if (!Number.isFinite(left) || !Number.isFinite(top)) {
      // 存档里的坐标坏了就回到默认位置
      this.root.style.left = '';
      this.root.style.top = '';
      this.root.style.right = '';
      return;
    }
    this._place(left, top);
  }

  update(state) {
    this.state = state;
    const r = this.root;
    const ms = Math.round(state.offset);
    this.$('val').textContent = (ms > 0 ? '+' : '') + ms;
    this.$('badge').textContent = (ms > 0 ? '+' : '') + ms + ' ms';
    this.$('dir').textContent = ms === 0 ? this._t('dirSync') : ms > 0 ? this._t('dirLater') : this._t('dirEarlier');
    r.setAttribute('data-sign', ms === 0 ? 'zero' : ms > 0 ? 'pos' : 'neg');
    r.setAttribute('data-engine', state.engine || 'none');
    r.classList.toggle('avs-collapsed', !!state.collapsed);
    r.style.display = state.visible === false ? 'none' : '';

    const range = this.$('range');
    const lim = Math.max(200, state.limit || 2000);
    if (range.max !== String(lim)) { range.min = String(-lim); range.max = String(lim); }
    if (document.activeElement !== range) {
      range.step = String(Math.max(1, Math.round(state.step)));
      range.value = String(Math.max(-lim, Math.min(lim, ms)));
    }

    const num = this.$('num');
    if (document.activeElement !== num) num.value = String(ms);
    this.$('minus').textContent = '-' + state.step;
    this.$('plus').textContent = '+' + state.step;
    this.$('enable').checked = !!state.enabled;
    this.$('pervideo').checked = !!state.perVideo;
    this.$('step').value = String(state.step);

    const st = this.$('status');
    st.textContent = state.status || '';
    st.classList.toggle('err', !!state.statusError);
  }

  setVisible(v) {
    this.root.style.display = v ? '' : 'none';
  }

  destroy() {
    if (this._layoutBound) {
      window.removeEventListener('resize', this._onLayout);
      document.removeEventListener('fullscreenchange', this._onLayout);
      this._layoutBound = false;
    }
    if (this.root) this.root.remove();
    this.root = null;
  }
};
