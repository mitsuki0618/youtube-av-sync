/**
 * 生成商店素材用的原始截图（2x 像素密度）：
 *   tools/store/raw-page.png       整页真实使用画面
 *   tools/store/raw-panel-neg.png  面板（负偏移）
 *   tools/store/raw-panel-pos.png  面板（正偏移）
 *   tools/store/raw-popup.png      popup
 * 之后交给 make-store-assets.py 合成 1280x800 商店图。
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
const OUT = join(HERE, 'store');
const BROWSER = process.env.AVS_BROWSER || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 8900 + Math.floor(Math.random() * 90);
const DP = 9600 + Math.floor(Math.random() * 300);
const EXT = join(tmpdir(), 'avs-shots-ext-' + Date.now());
const PROFILE = join(tmpdir(), 'avs-shots-profile-' + Date.now());
const LANG = process.env.AVS_LANG || 'zh-CN';
const PREFIX = LANG.toLowerCase().startsWith('zh') ? 'zh' : 'en';

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };

await mkdir(OUT, { recursive: true });
await rm(EXT, { recursive: true, force: true });
await cp(join(ROOT, 'src'), join(EXT, 'src'), { recursive: true });
for (const f of ['manifest.json', 'background.js', 'popup.html']) await cp(join(ROOT, f), join(EXT, f));
await cp(join(ROOT, 'icons'), join(EXT, 'icons'), { recursive: true });
await cp(join(ROOT, '_locales'), join(EXT, '_locales'), { recursive: true });
const mf = JSON.parse(await readFile(join(EXT, 'manifest.json'), 'utf8'));
mf.content_scripts[0].matches.push('http://127.0.0.1/*');
await writeFile(join(EXT, 'manifest.json'), JSON.stringify(mf, null, 2));

const server = createServer(async (req, res) => {
  const u = new URL(req.url, 'http://127.0.0.1');
  let file;
  if (u.pathname === '/' || u.pathname.startsWith('/watch') || u.pathname.startsWith('/shorts')) file = join(HERE, 'mock.html');
  else { file = join(EXT, u.pathname); if (!existsSync(file)) return res.writeHead(404).end('nope'); }
  const body = await readFile(file);
  res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' }).end(body);
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

const browser = spawn(BROWSER, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--mute-audio',
  '--autoplay-policy=no-user-gesture-required',
  `--lang=${LANG}`,
  `--user-data-dir=${PROFILE}`,
  `--remote-debugging-port=${DP}`,
  `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`,
  '--window-size=1440,900',
  'about:blank',
], { stdio: 'ignore' });

for (let i = 0; i < 80; i++) {
  try { if ((await fetch(`http://127.0.0.1:${DP}/json/version`)).ok) break; } catch (e) {}
  await new Promise((r) => setTimeout(r, 250));
}

const mk = async (url) => (await (await fetch(`http://127.0.0.1:${DP}/json/new?${encodeURIComponent(url)}`, { method: 'PUT' })).json());

function client(wsUrl) {
  return new Promise((resolve) => {
    const ws = new WebSocket(wsUrl);
    let id = 0;
    const pend = new Map();
    ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && pend.has(m.id)) { const r = pend.get(m.id); pend.delete(m.id); r(m.result || m.error); }
    });
    ws.addEventListener('open', () => resolve({
      ws,
      send: (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); }),
    }), { once: true });
  });
}

const save = async (res, name) => { if (!res?.data) throw new Error('screenshot failed ' + JSON.stringify(res)); await writeFile(join(OUT, name), Buffer.from(res.data, 'base64')); console.log('saved', name); };

try {
  // ---------- 页面 ----------
  const t = await mk(`http://127.0.0.1:${PORT}/watch?v=storeDemo`);
  const c = await client(t.webSocketDebuggerUrl);
  await c.send('Runtime.enable');
  await c.send('Page.enable');
  await c.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 760, deviceScaleFactor: 2, mobile: false });
  await c.send('Page.navigate', { url: `http://127.0.0.1:${PORT}/watch?v=storeDemo` });
  await new Promise((r) => setTimeout(r, 4500));

  // 让播放器铺满视口，拍出来像"网页全屏看视频"的样子
  await c.send('Runtime.evaluate', {
    expression: `(() => {
      const p = document.getElementById('movie_player');
      p.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;margin:0;background:#000;overflow:hidden';
      const hud = document.getElementById('hud'); if (hud) hud.remove();
      document.body.style.background = '#000';
    })()`,
  });
  await new Promise((r) => setTimeout(r, 900));

  const panelBox = async () => (await c.send('Runtime.evaluate', {
    expression: `(() => { const r = document.querySelector('#avs-root').getBoundingClientRect(); return {x:r.x, y:r.y, w:r.width, h:r.height}; })()`,
    returnByValue: true,
  })).result.value;

  await c.send('Runtime.evaluate', { expression: `document.querySelector('[data-set="-100"]').click()`, userGesture: true });
  await new Promise((r) => setTimeout(r, 1800));
  let b = await panelBox();
  await save(await c.send('Page.captureScreenshot', { format: 'png', clip: { x: b.x - 4, y: b.y - 4, width: b.w + 8, height: b.h + 8, scale: 1 } }), PREFIX + '-raw-panel-neg.png');
  await save(await c.send('Page.captureScreenshot', { format: 'png' }), PREFIX + '-raw-page.png');

  await c.send('Runtime.evaluate', { expression: `document.querySelector('[data-set="200"]').click()`, userGesture: true });
  await new Promise((r) => setTimeout(r, 1200));
  b = await panelBox();
  await save(await c.send('Page.captureScreenshot', { format: 'png', clip: { x: b.x - 4, y: b.y - 4, width: b.w + 8, height: b.h + 8, scale: 1 } }), PREFIX + '-raw-panel-pos.png');
  c.ws.close();

  // ---------- popup ----------
  const t2 = await mk('about:blank');
  const c2 = await client(t2.webSocketDebuggerUrl);
  await c2.send('Runtime.enable');
  await c2.send('Page.enable');
  const stubStatus = LANG.toLowerCase().startsWith('zh')
    ? '引擎：画面延迟 120 ms（声音不动）'
    : 'Engine: picture delayed 120 ms (sound untouched)';
  const stub = `window.__calls=[];window.chrome={tabs:{query:async()=>[{id:1}],sendMessage:async(i,m)=>m.type==='avs:get'?{ok:true,offset:-120,enabled:true,perVideo:true,step:10,engine:'video',status:${JSON.stringify(stubStatus)},videoId:'demo'}:{ok:true,offset:0,enabled:true,step:10,engine:'none',status:'',videoId:'demo'}},storage:{local:{get:async()=>({}),set:async()=>{}}},runtime:{}};`;
  await c2.send('Page.addScriptToEvaluateOnNewDocument', { source: stub });
  await c2.send('Emulation.setDeviceMetricsOverride', { width: 900, height: 700, deviceScaleFactor: 3, mobile: false });
  await c2.send('Page.navigate', { url: 'file:///' + join(ROOT, 'popup.html').replace(/\\/g, '/') });
  await new Promise((r) => setTimeout(r, 2000));
  const pb = (await c2.send('Runtime.evaluate', {
    expression: `(() => { const b = document.body.getBoundingClientRect(); return {x:b.x,y:b.y,w:b.width,h:b.height}; })()`,
    returnByValue: true,
  })).result.value;
  await save(await c2.send('Page.captureScreenshot', { format: 'png', clip: { x: pb.x, y: pb.y, width: pb.w, height: pb.h, scale: 1 } }), PREFIX + '-raw-popup.png');
  c2.ws.close();
} catch (e) {
  console.error('FAILED', e.message);
} finally {
  try { spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command',
    `Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -and ($_.CommandLine -like '*${PROFILE.replace(/\\/g, '\\\\')}*' -or $_.CommandLine -like '*${EXT.replace(/\\/g, '\\\\')}*') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`], { stdio: 'ignore' }); } catch (e) {}
  try { browser.kill(); } catch (e) {}
  server.close();
  setTimeout(() => process.exit(0), 300);
}

