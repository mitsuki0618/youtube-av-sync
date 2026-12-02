/**
 * 后台 Service Worker：只做一件事 —— 把 Chrome 全局快捷键转发给当前标签页的 content script。
 * 这样即使焦点不在网页上（比如在地址栏），也能微调。
 */
const COMMANDS = {
  earlier: { type: 'avs:nudge-step', dir: -1, mult: 1 },
  later: { type: 'avs:nudge-step', dir: 1, mult: 1 },
  reset: { type: 'avs:reset' },
  'toggle-panel': { type: 'avs:toggle-visible' },
};

chrome.commands.onCommand.addListener(async (command) => {
  const msg = COMMANDS[command];
  if (!msg) return;
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const tab = tabs && tabs[0];
    if (!tab || typeof tab.id !== 'number') return;
    await chrome.tabs.sendMessage(tab.id, msg);
  } catch (e) {
    // 当前页面没有注入 content script（不是 YouTube），忽略
  }
});
