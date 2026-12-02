/**
 * 端到端测试：用真实 Chrome 加载扩展，跑一个"假 YouTube 播放器"页面，
 * 验证两条引擎（音频延迟 / 画面延迟）、面板、快捷键、持久化。
 *
 *   node tools/e2e.mjs
 *
 * 输出 JSON 报告 + tools/e2e-shot.png 截图。
 */
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, cp, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = dirname(HERE);
const CHROME = process.env.AVS_BROWSER || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 8800 + Math.floor(Math.random() * 900);
const DEBUG_PORT = 9500 + Math.floor(Math.random() * 400);
const EXT_TEST = join(tmpdir(), 'avs-ext-test');
const PROFILE = join(tmpdir(), 'avs-e2e-profile-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6));

const RUN = Math.random().toString(36).slice(2, 8);
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
};

const report = { steps: [], errors: [], ok: true };
function check(name, pass, detail) {
  report.steps.push({ name, pass, detail });
  if (!pass) report.ok = false;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  → ' + JSON.stringify(detail) : ''));
}

// ---------------------------------------------------------------- 1. 准备测试用扩展副本
await rm(EXT_TEST, { recursive: true, force: true });
await mkdir(EXT_TEST, { recursive: true });
await cp(join(ROOT, 'src'), join(EXT_TEST, 'src'), { recursive: true });
for (const f of ['manifest.json', 'background.js', 'popup.html']) {
  await cp(join(ROOT, f), join(EXT_TEST, f));
}
await cp(join(ROOT, 'icons'), join(EXT_TEST, 'icons'), { recursive: true });
await cp(join(ROOT, '_locales'), join(EXT_TEST, '_locales'), { recursive: true });
const manifest = JSON.parse(await readFile(join(EXT_TEST, 'manifest.json'), 'utf8'));
manifest.content_scripts[0].matches.push('http://127.0.0.1/*');
await writeFile(join(EXT_TEST, 'manifest.json'), JSON.stringify(manifest, null, 2));

// ---------------------------------------------------------------- 2. 静态服务
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  let file;
  if (url.pathname === '/' || url.pathname.startsWith('/watch') || url.pathname.startsWith('/shorts')) {
    file = join(HERE, 'mock.html');
  } else {
    file = join(EXT_TEST, url.pathname);
    if (!existsSync(file)) { res.writeHead(404).end('nope'); return; }
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch (e) {
    res.writeHead(500).end(String(e));
  }
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

// ---------------------------------------------------------------- 3. 启动 Chrome
await rm(PROFILE, { recursive: true, force: true });
const chrome = spawn(CHROME, [
  (process.env.AVS_HEADED ? '--window-position=40,40' : '--headless=new'),
  '--disable-gpu',
  '--no-first-run',
  '--no-default-browser-check',
  '--autoplay-policy=no-user-gesture-required',
  '--mute-audio',
  `--user-data-dir=${PROFILE}`,
  `--remote-debugging-port=${DEBUG_PORT}`,
  `--disable-extensions-except=${EXT_TEST}`,
  `--load-extension=${EXT_TEST}`,
  '--window-size=1000,700',
  'about:blank',
], { stdio: ['ignore', 'pipe', 'pipe'] });

let chromeErr = '';
chrome.stderr.on('data', (d) => { chromeErr += d.toString(); });

async function waitVersion(timeoutMs = 15000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try {
      const r = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/version`);
      if (r.ok) return await r.json();
    } catch (e) {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Chrome CDP 没有起来: ' + chromeErr.slice(-500));
}

let ws, msgId = 0;
const pending = new Map();
const consoleLines = [];
const exceptions = [];
const extOrigins = [];

function send(method, params = {}) {
  const id = ++msgId;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function evaluate(expression, awaitPromise = true) {
  const r = await send('Runtime.evaluate', {
    expression, awaitPromise, returnByValue: true, userGesture: true, includeCommandLineAPI: true,
  });
  if (r.exceptionDetails) {
    throw new Error('eval 失败: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  }
  return r.result?.value;
}

async function waitFor(expression, timeoutMs = 12000, interval = 150) {
  const t0 = Date.now();
  let last;
  while (Date.now() - t0 < timeoutMs) {
    try { last = await evaluate(expression); if (last) return last; } catch (e) { last = String(e); }
    await new Promise((r) => setTimeout(r, interval));
  }
  return false;
}

async function main() {
  const ver = await waitVersion();
  const t = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/new?about:blank`, { method: 'PUT' })).json();
  ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', rej, { once: true });
  });
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const { resolve, reject } = pending.get(m.id);
      pending.delete(m.id);
      m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result);
      return;
    }
    if (m.method === 'Runtime.consoleAPICalled') {
      const text = m.params.args.map((a) => a.value ?? a.description ?? a.type).join(' ');
      consoleLines.push(m.params.type + ': ' + text);
    }
    if (m.method === 'Runtime.executionContextCreated') {
      const ctx = m.params.context;
      if (ctx && ctx.origin && ctx.origin.startsWith('chrome-extension://')) extOrigins.push(ctx.origin);
    }
    if (m.method === 'Runtime.exceptionThrown') {
      exceptions.push(JSON.stringify(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
    }
  });

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Log.enable');

  check('Chrome 已启动', true, { version: ver.Browser });

  await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/watch?v=e2eTEST1` });
  const playing = await waitFor('!!window.__ready');
  check('mock 视频已生成并播放', !!playing, await evaluate('document.getElementById("hud")?.textContent'));
  const meta = await evaluate(`(() => { const v=document.querySelector('video.html5-main-video'); return {w:v.videoWidth,h:v.videoHeight,paused:v.paused,hasAudio: !!v.webkitAudioDecodedByteCount}; })()`);
  check('视频有真实画面尺寸', meta && meta.w > 0, meta);

  const panel = await waitFor('!!document.querySelector("#avs-root")');
  check('扩展面板已注入', !!panel);

  const boot = await evaluate(`(() => { const p=document.querySelector('#avs-root'); return {engine:p&&p.dataset.engine, val:document.querySelector('[data-role=\"val\"]')?.textContent, status:document.querySelector('[data-role=\"status\"]')?.textContent}; })()`);
  check('初始偏移为 0', boot && boot.val === '0', boot);

  // --- 拖动回归：拖到屏幕外也不能飞出播放器（历史 bug：坐标基准错位后被裁掉）
  const dragInfo = await evaluate(`(() => {
    const root = document.querySelector('#avs-root');
    const head = root.querySelector('[data-role="head"]');
    const host = document.querySelector('#movie_player');
    const hr = host.getBoundingClientRect();
    const opt = (x, y, extra) => Object.assign({ clientX: x, clientY: y, bubbles: true, cancelable: true, pointerId: 1, isPrimary: true }, extra);
    const down = (t, x, y) => t.dispatchEvent(new PointerEvent('pointerdown', opt(x, y, { button: 0, buttons: 1 })));
    const move = (x, y) => window.dispatchEvent(new PointerEvent('pointermove', opt(x, y, { buttons: 1 })));
    const up = (x, y) => window.dispatchEvent(new PointerEvent('pointerup', opt(x, y, { button: 0, buttons: 0 })));
    const inside = (r) => r.left >= hr.left - 2 && r.top >= hr.top - 2 && r.right <= hr.right + 2 && r.bottom <= hr.bottom + 2;

    let pr = root.getBoundingClientRect();
    down(head, pr.left + 40, pr.top + 12);
    for (const [x, y] of [[pr.left + 200, pr.top + 200], [1900, 1200], [2400, 1600], [-500, -400]]) move(x, y);
    up(2400, 1600);
    const far = root.getBoundingClientRect();

    down(head, far.left + 40, far.top + 12);
    move(hr.left + hr.width / 2, hr.top + hr.height / 2);
    up(hr.left + hr.width / 2, hr.top + hr.height / 2);
    const mid = root.getBoundingClientRect();

    return {
      host: { l: Math.round(hr.left), t: Math.round(hr.top), w: Math.round(hr.width), h: Math.round(hr.height) },
      far: { l: Math.round(far.left), t: Math.round(far.top), r: Math.round(far.right), b: Math.round(far.bottom) },
      mid: { l: Math.round(mid.left), t: Math.round(mid.top) },
      farInside: inside(far),
      midInside: inside(mid),
      pos: { left: root.style.left, top: root.style.top },
    };
  })()`);
  check('拖到屏幕外后面板仍在播放器内', !!(dragInfo && dragInfo.farInside), dragInfo);
  check('拖回中间后位置正确落在播放器内', !!(dragInfo && dragInfo.midInside), dragInfo && { mid: dragInfo.mid, host: dragInfo.host });

  // --- 负偏移：画面延迟引擎
  await evaluate(`document.querySelector('[data-set="-200"]').click()`);
  const negOk = await waitFor(`document.querySelector('#avs-root').dataset.engine === 'video'`, 8000);
  const framesUp = await waitFor(`(() => { const o = document.querySelector('video.avs-overlay-video'); return !!(o && o.videoWidth > 0 && !o.paused); })()`, 8000);
  const negState = await evaluate(`(() => {
    const p = document.querySelector('#avs-root');
    const o = document.querySelector('video.avs-overlay-video');
    const v = document.querySelector('video.html5-main-video');
    return {
      engine: p.dataset.engine,
      applied: p.dataset.applied,
      val: document.querySelector('[data-role="val"]').textContent,
      status: document.querySelector('[data-role="status"]').textContent,
      overlay: !!o, overlayW: o && o.videoWidth, overlayH: o && o.videoHeight,
      overlayPaused: o && o.paused,
      overlayRect: o && o.getBoundingClientRect().width,
      srcRect: v.getBoundingClientRect().width,
    };
  })()`);
  check('负偏移切换到画面延迟引擎', !!negOk, negState);
  check('画面延迟有真实帧输出', !!framesUp, negState && { w: negState.overlayW, h: negState.overlayH, paused: negState.overlayPaused });
  check('面板报告实际生效的画面延迟', !!(negState && negState.applied === '200'), negState && negState.applied);
  check('覆盖层与原画面等宽', !!(negState && Math.abs(negState.overlayRect - negState.srcRect) < 1.5), negState && { overlay: negState.overlayRect, src: negState.srcRect });

  // 换帧是否真的在流动（错开时间点比较 overlay 画面像素）
  const flowing = await evaluate(`(async () => {
    const o = document.querySelector('video.avs-overlay-video');
    const c = document.createElement('canvas'); c.width=32; c.height=18;
    const g = c.getContext('2d');
    const snap = () => { g.drawImage(o,0,0,32,18); return g.getImageData(0,0,32,18).data.join(','); };
    const a = snap();
    await new Promise(r => setTimeout(r, 700));
    const b = snap();
    return a !== b;
  })()`);
  check('延迟画面在持续刷新', !!flowing);

  // 量化：用底部色带编码的时间桶，量出画面实际被推迟了多少毫秒
  const measured = await evaluate(`(async () => {
    const src = document.querySelector('video.html5-main-video');
    const ov = document.querySelector('video.avs-overlay-video');
    if (!src || !ov || !window.__sampleStrip) return { error: 'sample helper missing' };
    const B = window.__BUCKETS;
    const deltas = [];
    for (let i = 0; i < 6; i++) {
      const a = window.__bucketOf(window.__sampleStrip(src));
      const b = window.__bucketOf(window.__sampleStrip(ov));
      deltas.push(((a - b) % B + B) % B);
      await new Promise((r) => setTimeout(r, 90));
    }
    const counts = {};
    deltas.forEach((d) => { counts[d] = (counts[d] || 0) + 1; });
    const mode = Number(Object.entries(counts).sort((x, y) => y[1] - x[1])[0][0]);
    return { deltas, buckets: mode, ms: mode * window.__BUCKET_MS };
  })()`);
  const msOk = measured && measured.ms >= 100 && measured.ms <= 300;
  check('实测画面延迟 ≈ 设定值 200ms', !!msOk, measured);

  // --- 正偏移：音频延迟引擎
  await evaluate(`document.querySelector('[data-set="200"]').click()`);
  const posOk = await waitFor(`document.querySelector('#avs-root').dataset.engine === 'audio'`, 8000);
  const posState = await evaluate(`(() => ({
    engine: document.querySelector('#avs-root').dataset.engine,
    val: document.querySelector('[data-role="val"]').textContent,
    status: document.querySelector('[data-role="status"]').textContent,
    overlayGone: !document.querySelector('video.avs-overlay-video'),
  }))()`);
  check('正偏移切换到音频延迟引擎', !!posOk, posState);
  check('画面覆盖层已移除', !!(posState && posState.overlayGone), posState);
  const posApplied = await evaluate(`(() => ({engine: document.querySelector('#avs-root').dataset.engine, applied: document.querySelector('#avs-root').dataset.applied}))()`);
  check('音频引擎已应用 200ms', !!(posApplied && posApplied.engine === 'audio' && posApplied.applied === '200'), posApplied);

  // --- 面板快捷键（Alt+[ 与 Alt+]）
  await evaluate(`document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'[',code:'BracketLeft',altKey:true,bubbles:true}))`);
  const afterKey = await evaluate(`Number(document.querySelector('[data-role="val"]').textContent)`);
  check('Alt+[ 让偏移减小一个步长', afterKey === 190, { afterKey });

  await evaluate(`document.body.dispatchEvent(new KeyboardEvent('keydown',{key:']',code:'BracketRight',altKey:true,bubbles:true}))`);
  const afterKey2 = await evaluate(`Number(document.querySelector('[data-role="val"]').textContent)`);
  check('Alt+] 让偏移增加一个步长', afterKey2 === 200, { afterKey2 });

  await evaluate(`document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'[',code:'BracketLeft',altKey:true,shiftKey:true,bubbles:true}))`);
  const afterKey3 = await evaluate(`Number(document.querySelector('[data-role="val"]').textContent)`);
  check('Alt+Shift+[ 按 10 倍步长微调', afterKey3 === 100, { afterKey3 });

  // --- 归零
  await evaluate(`document.querySelector('[data-role="reset"]').click()`);
  const zero = await waitFor(`document.querySelector('[data-role="val"]').textContent === '0'`, 4000);
  const zeroState = await evaluate(`(() => ({engine: document.querySelector('#avs-root').dataset.engine, overlay: !!document.querySelector('video.avs-overlay-video')}))()`);
  check('归零后引擎全部停用', !!zero && zeroState.engine === 'none' && !zeroState.overlay, zeroState);

  // --- 持久化：设 -150 后刷新页面，应恢复并自动重启画面引擎
  await evaluate(`document.querySelector('[data-set="-50"]').click()`);
  await evaluate(`document.querySelector('[data-role="num"]').value = '-150'; document.querySelector('[data-role="num"]').dispatchEvent(new Event('change',{bubbles:true}))`);
  await new Promise((r) => setTimeout(r, 700));
  await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/watch?v=e2eTEST1` });
  await waitFor('!!window.__ready', 15000);
  const restored = await waitFor(`document.querySelector('#avs-root') && document.querySelector('[data-role="val"]').textContent === '-150'`, 12000);
  const revived = await waitFor(`document.querySelector('#avs-root')?.dataset.engine === 'video'`, 12000);
  const restoredState = await evaluate(`(() => ({val: document.querySelector('[data-role="val"]')?.textContent, engine: document.querySelector('#avs-root')?.dataset.engine, applied: document.querySelector('#avs-root')?.dataset.applied, status: document.querySelector('[data-role="status"]')?.textContent}))()`);
  check('刷新后按视频记忆恢复偏移', !!restored, restoredState);
  check('刷新后画面延迟引擎自动重连', !!revived, restoredState);
  const posAfterReload = await evaluate(`(() => {
    const root = document.querySelector('#avs-root');
    const hr = document.querySelector('#movie_player').getBoundingClientRect();
    const r = root.getBoundingClientRect();
    return { inside: r.left >= hr.left - 2 && r.top >= hr.top - 2 && r.right <= hr.right + 2 && r.bottom <= hr.bottom + 2, left: Math.round(r.left), top: Math.round(r.top), styleLeft: root.style.left, styleTop: root.style.top };
  })()`);
  check('刷新后面板位置仍在播放器内', !!(posAfterReload && posAfterReload.inside), posAfterReload);

  // --- 语言：自动检测 + 手动切换
  const langInfo = await evaluate(`(() => ({
    title: document.querySelector('#avs-root .avs-title').textContent.trim(),
    lang: document.documentElement.lang,
  }))()`);
  check('面板文案已本地化（中文或英文）', !!(langInfo && (langInfo.title === '声画同步' || langInfo.title === 'A/V Sync')), langInfo);

  // 扩展 ID 来自页面里的隔离世界 origin（最可靠，不受其它扩展干扰）
  const ourOrigin = extOrigins.find((o) => /^chrome-extension:\/\/[a-p]{32}$/.test(o));
  const ourId = ourOrigin ? ourOrigin.split('://')[1] : null;
  check('从隔离世界拿到扩展 ID', !!ourId, { origins: extOrigins.slice(0, 4) });

  if (ourId) {
    const pt = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/new?${encodeURIComponent('chrome-extension://' + ourId + '/popup.html')}`, { method: 'PUT' })).json();
    const pw = new WebSocket(pt.webSocketDebuggerUrl);
    await new Promise((r, j) => { pw.addEventListener('open', r, { once: true }); pw.addEventListener('error', j, { once: true }); });
    let pid2 = 0; const pp = new Map(); const perr = [];
    pw.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && pp.has(m.id)) { pp.get(m.id)(m.result || m.error); pp.delete(m.id); return; }
      if (m.method === 'Runtime.exceptionThrown') perr.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    });
    const ps = (method, params = {}) => new Promise((res) => { const i = ++pid2; pp.set(i, res); pw.send(JSON.stringify({ id: i, method, params })); });
    await ps('Runtime.enable');
    await ps('Page.enable');
    await new Promise((r) => setTimeout(r, 1500));

    const popupInfo = (await ps('Runtime.evaluate', {
      expression: `(() => ({ url: location.href, title: document.querySelector('.title')?.textContent?.trim(), buttons: document.querySelectorAll('button').length, lang: document.querySelector('#lang')?.value }))()`,
      returnByValue: true,
    })).result?.value;
    check('真实扩展页 popup 能打开', !!(popupInfo && /popup\.html$/.test(popupInfo.url) && popupInfo.buttons >= 6), popupInfo);

    const setLang = async (lang) => (await ps('Runtime.evaluate', {
      expression: `(async () => {
        const tabs = await chrome.tabs.query({});
        for (const t of tabs) { try { await chrome.tabs.sendMessage(t.id, { type: 'avs:set-lang', lang: '${lang}' }); } catch (e) {} }
        return tabs.length;
      })()`,
      awaitPromise: true, returnByValue: true,
    })).result?.value;

    await setLang('en');
    await new Promise((r) => setTimeout(r, 900));
    const enState = await evaluate(`(() => ({
      title: document.querySelector('#avs-root .avs-title').textContent.trim(),
      reset: document.querySelector('[data-role="reset"]').textContent.trim(),
      status: document.querySelector('[data-role="status"]').textContent.trim(),
    }))()`);
    check('切到英文后界面变英文', !!(enState && enState.title === 'A/V Sync' && enState.reset === 'Reset'), enState);

    const popupEn = (await ps('Runtime.evaluate', {
      expression: `(() => ({ title: document.querySelector('.title')?.textContent?.trim(), reset: document.querySelector('[data-set="0"]')?.textContent?.trim() }))()`,
      returnByValue: true,
    })).result?.value;
    check('popup 也跟着切换语言', !!(popupEn && popupEn.title === 'A/V Sync'), popupEn);

    await setLang('zh');
    await new Promise((r) => setTimeout(r, 900));
    const zhState = await evaluate(`(() => ({
      title: document.querySelector('#avs-root .avs-title').textContent.trim(),
      reset: document.querySelector('[data-role="reset"]').textContent.trim(),
    }))()`);
    check('切回中文后界面变中文', !!(zhState && zhState.title === '声画同步' && zhState.reset === '归零'), zhState);
    check('popup 无未捕获异常', perr.length === 0, perr.slice(0, 2));
    pw.close();
  }

  // 截图（面板可见状态）
  await evaluate(`document.querySelector('[data-set="-100"]').click()`);
  await new Promise((r) => setTimeout(r, 900));
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  await writeFile(join(HERE, 'e2e-shot.png'), Buffer.from(shot.data, 'base64'));

  // --- popup 页面
  const extId = ourId;
  check('拿到扩展 ID', !!extId, { extId });
  // --- popup 页面：用 file:// + chrome API 打桩验证渲染与交互
  {
    const pt = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/new?about:blank`, { method: 'PUT' })).json();
    const pws = new WebSocket(pt.webSocketDebuggerUrl);
    await new Promise((r, j) => { pws.addEventListener('open', r, { once: true }); pws.addEventListener('error', j, { once: true }); });
    let pid = 0;
    const ppend = new Map();
    const perrors = [];
    pws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && ppend.has(m.id)) { ppend.get(m.id)(m.result || m.error); ppend.delete(m.id); return; }
      if (m.method === 'Runtime.exceptionThrown') perrors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    });
    const psend = (method, params = {}) => new Promise((res) => { const i = ++pid; ppend.set(i, res); pws.send(JSON.stringify({ id: i, method, params })); });
    await psend('Runtime.enable');
    await psend('Page.enable');

    const stub = `window.__calls = []; window.chrome = {
      tabs: {
        query: async () => [{ id: 1, url: 'https://www.youtube.com/watch?v=demo' }],
        sendMessage: async (id, msg) => { window.__calls.push(msg);
          if (msg.type === 'avs:get') return { ok: true, offset: -120, enabled: true, perVideo: true, step: 10, engine: 'video', status: '引擎：画面延迟 120 ms（声音不动）', videoId: 'demo' };
          if (msg.type === 'avs:nudge') return { ok: true, offset: -120 + msg.ms, enabled: true, step: 10, engine: 'video', status: 'ok', videoId: 'demo' };
          return { ok: true, offset: 0, enabled: true, step: 10, engine: 'none', status: 'ok', videoId: 'demo' }; }
      }, storage: { local: { get: async () => ({}), set: async () => {} } }, runtime: {}
    };`;
    await psend('Page.addScriptToEvaluateOnNewDocument', { source: stub });
    const popupUrl = 'file:///' + join(ROOT, 'popup.html').replace(/\\/g, '/');
    await psend('Page.navigate', { url: popupUrl });
    await new Promise((r) => setTimeout(r, 1500));

    const pv = (await psend('Runtime.evaluate', {
      expression: `(() => ({
        val: document.querySelector('#val')?.textContent,
        status: document.querySelector('#status')?.textContent,
        buttons: document.querySelectorAll('button').length,
        hasLang: !!document.querySelector('#lang'),
        langOpts: document.querySelectorAll('#lang option').length,
        sign: document.querySelector('#value')?.dataset.sign,
      }))()`,
      returnByValue: true,
    })).result?.value;

    await psend('Runtime.evaluate', { expression: `document.querySelector('[data-nudge="-10"]').click()`, userGesture: true, returnByValue: true });
    await new Promise((r) => setTimeout(r, 300));
    const calls = (await psend('Runtime.evaluate', { expression: 'JSON.stringify(window.__calls)', returnByValue: true })).result?.value;

    check('popup 正常渲染', !!(pv && pv.val === '-120' && pv.buttons >= 6 && pv.sign === 'neg'), pv);
  check('popup 有语言选择器', !!(pv && pv.hasLang && pv.langOpts === 3), pv && { hasLang: pv.hasLang, langOpts: pv.langOpts });
    check('popup 按钮能发消息', !!(calls && calls.includes('avs:nudge')), calls);
    check('popup 无异常', perrors.length === 0, perrors.slice(0, 2));

    const shot2 = await psend('Page.captureScreenshot', { format: 'png' });
    if (shot2 && shot2.data) await writeFile(join(HERE, 'e2e-popup.png'), Buffer.from(shot2.data, 'base64'));
    pws.close();
  }

  const panelLog = consoleLines.filter((l) => l.includes('声画同步') || l.includes('avs'));
  check('无未捕获异常', exceptions.length === 0, exceptions.slice(0, 3));
  check('控制台无报错日志', !consoleLines.some((l) => l.startsWith('error:')), consoleLines.filter((l) => l.startsWith('error:')).slice(0, 3));
  if (panelLog.length) console.log('CONSOLE:', JSON.stringify(panelLog.slice(0, 10), null, 2));
}

try {
  await main();
} catch (e) {
  report.ok = false;
  report.errors.push(String(e && e.stack ? e.stack : e));
  console.log('ERROR ' + String(e && e.message ? e.message : e));
} finally {
  try { ws && ws.close(); } catch (e) {}

  // 先让浏览器自己优雅退出
  try {
    const v = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/version`)).json();
    if (v && v.webSocketDebuggerUrl) {
      const bws = new WebSocket(v.webSocketDebuggerUrl);
      await new Promise((res) => {
        const done = () => res();
        bws.addEventListener('open', () => { try { bws.send(JSON.stringify({ id: 1, method: 'Browser.close' })); } catch (e) {} setTimeout(done, 400); }, { once: true });
        bws.addEventListener('error', done, { once: true });
        setTimeout(done, 1500);
      });
      try { bws.close(); } catch (e) {}
    }
  } catch (e) {}

  // 再按命令行兜底，干掉这一轮启动的所有相关进程（只匹配本次唯一 profile / 测试副本路径）
  const psCmd = "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -and ($_.CommandLine -like '*" +
    PROFILE.replace(/\\/g, '\\\\') + "*' -or $_.CommandLine -like '*" + EXT_TEST.replace(/\\/g, '\\\\') + "*') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }";
  try { spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', psCmd], { stdio: 'ignore', timeout: 20000 }); } catch (e) {}
  try { chrome.kill(); } catch (e) {}
  server.close();
  console.log('\n--- console ---');
  console.log(JSON.stringify(consoleLines.slice(-25), null, 2));
  console.log('--- exceptions ---');
  console.log(JSON.stringify(exceptions.slice(-10), null, 2));
  await writeFile(join(HERE, 'e2e-report.json'), JSON.stringify(report, null, 2));
  console.log('\nRESULT ' + (report.ok ? 'ALL PASS' : 'FAILED') + `  (${report.steps.filter((s) => s.pass).length}/${report.steps.length})`);
  setTimeout(() => process.exit(report.ok ? 0 : 1), 300);
}



