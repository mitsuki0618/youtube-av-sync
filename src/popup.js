/** popup：读取并操作当前标签页里的同步偏移；界面语言跟随设置 */
const $ = (s) => document.querySelector(s);
let tabId = null;
let state = null;

function t(key, ...a) {
  return AVS.i18n.t(key, ...a);
}

async function send(msg) {
  if (tabId === null) throw new Error('no tab');
  return chrome.tabs.sendMessage(tabId, msg);
}

/** 只更新界面文字（语言切换时也能复用） */
function applyText() {
  AVS.i18n.applyDom(document);
  $('#unit').textContent = t('unitMs');
  document.title = t('panelTitle');
  const sel = $('#lang');
  sel.options[0].textContent = t('langAuto');
  sel.options[1].textContent = t('langZh');
  sel.options[2].textContent = t('langEn');
  sel.value = AVS.i18n.override;
  const ms = state ? state.offset : 0;
  $('#dir').textContent = !state ? '' : ms === 0 ? t('dirSync') : ms > 0 ? t('dirLater') : t('dirEarlier');
  renderStatus();
}

function renderStatus() {
  const st = $('#status');
  if (!state) {
    st.textContent = t('popupNotYouTube');
    st.classList.add('err');
  } else if (!state.ok) {
    st.textContent = t('popupNoVideo', state.videoId || '—');
    st.classList.add('err');
  } else {
    st.textContent = state.status || '';
    st.classList.toggle('err', !!state.statusError);
  }
}

function render() {
  const s = state;
  const ok = !!(s && s.ok);
  const ms = s ? s.offset : 0;
  $('#val').textContent = s ? (ms > 0 ? '+' : '') + ms : '—';
  $('#badge').textContent = s ? (ms > 0 ? '+' : '') + ms + ' ms' : '—';
  $('#value').dataset.sign = ms === 0 ? 'zero' : ms > 0 ? 'pos' : 'neg';
  applyText();
  document.querySelectorAll('button').forEach((b) => {
    if (b.dataset.act === 'show') return;
    b.disabled = !ok;
  });
}

async function readLang() {
  try {
    const got = await chrome.storage.local.get('avs');
    const v = (got && got.avs) || {};
    return v.lang === 'zh' || v.lang === 'en' ? v.lang : 'auto';
  } catch (e) {
    return 'auto';
  }
}

async function saveLang(lang) {
  try {
    const got = await chrome.storage.local.get('avs');
    const v = Object.assign({}, (got && got.avs) || {});
    v.lang = lang;
    await chrome.storage.local.set({ avs: v });
  } catch (e) {}
}

async function refresh() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    tabId = tab && typeof tab.id === 'number' ? tab.id : null;
    state = await send({ type: 'avs:get' });
  } catch (e) {
    state = null;
    tabId = null;
  }
  render();
}

document.addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  try {
    if (b.dataset.nudge) state = await send({ type: 'avs:nudge', ms: Number(b.dataset.nudge) });
    else if (b.dataset.set !== undefined) state = await send({ type: 'avs:set', ms: Number(b.dataset.set) });
    else if (b.dataset.act === 'enable') state = await send({ type: 'avs:toggle-enabled' });
    else if (b.dataset.act === 'show') state = await send({ type: 'avs:toggle-visible' });
    render();
  } catch (err) {
    $('#status').textContent = String(err && err.message ? err.message : err);
    $('#status').classList.add('err');
  }
});

$('#lang').addEventListener('change', async (e) => {
  const lang = e.target.value;
  AVS.i18n.setOverride(lang);
  await saveLang(lang);
  applyText();
  try {
    if (tabId !== null) await send({ type: 'avs:set-lang', lang });
    state = tabId !== null ? await send({ type: 'avs:get' }) : null;
  } catch (err) {}
  render();
});

// 启动：先定语言，再读页面状态
(async () => {
  AVS.i18n.init(await readLang());
  applyText();

  // 别的标签页/页面改了语言时，这个 popup 也实时跟随
  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !changes.avs) return;
      const v = changes.avs.newValue || {};
      const lang = v.lang === 'zh' || v.lang === 'en' ? v.lang : 'auto';
      if (lang !== AVS.i18n.override) {
        AVS.i18n.setOverride(lang);
        applyText();
        render();
      }
    });
  } catch (e) {}

  await refresh();
})();
