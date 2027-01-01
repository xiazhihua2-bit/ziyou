/* ============================================================
 * 真实网络诊断：上海机场 / 港灯-SS / 香港电讯-SS
 *
 * 背景：
 *   ① hk02638（港灯-SS）/ hk06823（香港电讯-SS）自选里不显示「息 / 分位」；
 *   ② sh600009（上海机场）卡片有息/分位，但详情页股息率曲线疑似不画；
 *   ③ 星系排序 badge 压到相邻星体（布局）。
 *
 * 带真实网络跑完整链路：东财分红方案 + 腾讯日线 → store → 渲染，
 * dump：星系 badge、calc 各环产出、详情页股息率卡片 DOM 状态，并截图。
 *
 * 用法：node tools/probe-detail-ss.mjs
 * ============================================================ */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.join(ROOT, '..');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const SRC = path.join(PROJ, 'dist', '自由.html');
const PORT = 9362;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CDP {
  constructor(wsUrl) { this.wsUrl = wsUrl; this.id = 0; this.pending = new Map(); }
  connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.wsUrl);
      this.ws.onopen = () => resolve();
      this.ws.onerror = () => reject(new Error('WebSocket 连接失败'));
      this.ws.onmessage = (ev) => {
        let msg; try { msg = JSON.parse(ev.data); } catch (e) { return; }
        if (msg.id && this.pending.has(msg.id)) {
          const { resolve: rs, reject: rj } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) rj(new Error(JSON.stringify(msg.error))); else rs(msg.result);
        }
      };
    });
  }
  send(method, params, sessionId) {
    const id = ++this.id;
    const payload = { id, method, params: params || {} };
    if (sessionId) payload.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify(payload));
      setTimeout(() => {
        if (this.pending.has(id)) { this.pending.delete(id); reject(new Error('CDP 超时: ' + method)); }
      }, 60000);
    });
  }
  close() { try { this.ws.close(); } catch (e) {} }
}

const symRec = (sym, name) => ({
  symbol: sym, code: sym.slice(2), market: sym.slice(0, 2), name, type: 'STOCK', updatedAt: '2026-01-01T00:00:00Z',
});

const seed = {
  version: 6, createdAt: '2026-01-01T00:00:00Z',
  accounts: [{ accountId: 'acc_1', name: '主账户', type: 'BROKER', sortOrder: 1, createdAt: '2026-01-01T00:00:00Z' }],
  symbols: {
    sh600009: symRec('sh600009', '上海机场'),
    hk02638: symRec('hk02638', '港灯-SS'),
    hk06823: symRec('hk06823', '香港电讯-SS'),
  },
  transactions: [],
  plans: {},
  received: [],
  expenses: [{ expenseId: 'e1', key: 'MEALS', label: '三餐', icon: '🍱', monthlyAmount: 600, enabled: true, sortOrder: 1, category: 'essential' }],
  projection: { configId: 'proj_default', monthlyInvest: 5000, years: 10, reinvestRatio: 1, divGrowthRate: 0, startAssets: null },
  settings: { id: 'app_settings', quoteRefreshMs: 60000, defaultAccountId: 'acc_1', onboarded: true, fx: { HKD: 0.92, USD: 7.2 } },
  watchlist: {
    groups: [{ groupId: 'wlg_ss', name: '诊断', sortOrder: 1, createdAt: '2026-01-01T00:00:00Z' }],
    items: [
      { itemId: 'wli_1', groupId: 'wlg_ss', symbol: 'sh600009', addedAt: '2026-01-02T00:00:00Z' },
      { itemId: 'wli_2', groupId: 'wlg_ss', symbol: 'hk02638', addedAt: '2026-01-03T00:00:00Z' },
      { itemId: 'wli_3', groupId: 'wlg_ss', symbol: 'hk06823', addedAt: '2026-01-04T00:00:00Z' },
    ],
  },
  quoteCache: {},
  priceHistory: {},
  yieldHistory: {},
};

const STEP_INIT = `(async () => {
  var sleep = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
  var out = {};
  var XJ = window.XJ;
  if (!(XJ && XJ.store && XJ.store.state)) { out.fatal = '未启动'; return out; }

  XJ.store.init(XJ.model.fromImport(SEED_JSON));
  XJ.store.ui.accountId = XJ.calc.ALL;
  XJ.store.setUI({ tab: 'watchlist', subPage: null });

  var syms = ['sh600009', 'hk02638', 'hk06823'];
  for (var round = 0; round < 25; round++) {
    await sleep(1000);
    var ready = syms.every(function (s) {
      var p = XJ.calc.plansOf(XJ.store.state, s) || [];
      var yh = XJ.store.state.yieldHistory[s];
      return p.length > 0 && !!(yh && yh.day && yh.day.length >= 2);
    });
    if (ready) break;
  }

  /* calc 链路逐环 dump */
  out.calc = {};
  syms.forEach(function (s) {
    var plans = XJ.calc.plansOf(XJ.store.state, s) || [];
    var closes = XJ.calc.yieldClosesOf(XJ.store.state, s) || [];
    var steps = XJ.calc.yieldFiscalSteps(plans);
    var series = XJ.calc.dividendYieldSeries(plans, closes);
    var r = closes.length >= 2 ? XJ.calc.yieldPercentile(plans, closes, { years: 3, today: XJ.util.today(), price: closes[closes.length - 1][1] }) : null;
    out.calc[s] = {
      plans: plans.length,
      firstPlan: plans.length ? {
        reportDate: plans[0].reportDate, reportType: plans[0].reportType,
        per10: plans[0].pretaxBonusPer10, notice: plans[0].planNoticeDate,
        profile: plans[0].implPlanProfile, source: plans[0].source,
      } : null,
      closes: closes.length,
      steps: steps.length,
      series: series.length,
      pct: r ? (r.insufficient ? 'insufficient(' + r.days + ')' : Math.round(r.pct)) : null,
    };
  });

  /* 星系 badge：点「百分位」排序后（数据此刻应已齐） */
  XJ.store.setUI({ wlGalaxySel: null });
  await sleep(400);
  var pctBtn = document.querySelector('.wl-sortbtn[data-f="pct"]');
  if (pctBtn) { pctBtn.click(); await sleep(600); }
  out.galaxy = {};
  ['sh600009', 'hk02638', 'hk06823'].forEach(function (s) {
    var n = document.querySelector('.wl-galaxy .gx-node[data-sym="' + s + '"]');
    var b = n ? n.querySelector('.gx-badge') : null;
    out.galaxy[s] = { star: !!n, badge: b ? b.textContent : null };
  });
  return out;
})()`;

const STEP_DETAIL = (sym) => `(async () => {
  var sleep = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
  var out = {};
  var XJ = window.XJ;
  XJ.app.openSymbolPage('${sym}');
  await sleep(2500);
  var card = document.querySelector('.yj-card');
  var chartSvg = card ? card.querySelector('.yj-chart svg') : null;
  out.detail = {
    hasCard: !!card,
    headHint: card ? (card.querySelector('.card-head .hint') || {}).textContent || null : null,
    chartSvg: !!chartSvg,
    paths: chartSvg ? chartSvg.querySelectorAll('path').length : 0,
    pctNum: card ? (card.querySelector('.yj-pct-num') || {}).textContent || null : null,
    gateTexts: card ? Array.prototype.slice.call(card.querySelectorAll('.tiny')).map(function (e) { return e.textContent.trim(); }).slice(0, 2) : [],
  };
  return out;
})()`;

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'xj-ss-'));
const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage',
  '--allow-file-access-from-files', '--hide-scrollbars', '--mute-audio',
  '--remote-debugging-port=' + PORT, '--user-data-dir=' + profile, 'about:blank',
], { stdio: 'ignore' });

async function waitForDevtools() {
  for (let i = 0; i < 100; i++) {
    try {
      const r = await fetch('http://127.0.0.1:' + PORT + '/json/version');
      if (r.ok) return (await r.json()).webSocketDebuggerUrl;
    } catch (e) { /* retry */ }
    await sleep(150);
  }
  throw new Error('Chrome DevTools 未能启动');
}

const SHOT_DIR = path.join(PROJ, 'shots', 'ss-diag');
const shotDir = fs.mkdtempSync ? SHOT_DIR : SHOT_DIR;
try { fs.mkdirSync(SHOT_DIR, { recursive: true }); } catch (e) {}
let shotSeq = 0;
async function shoot(browser, sessionId, name) {
  await sleep(500);
  const s = await browser.send('Page.captureScreenshot', { captureBeyondViewport: false }, sessionId);
  if (s && s.data) {
    shotSeq++;
    const f = path.join(SHOT_DIR, shotSeq + '-' + name + '.png');
    fs.writeFileSync(f, Buffer.from(s.data, 'base64'));
    console.log('  📸 ' + path.relative(PROJ, f));
  }
}

try {
  const wsUrl = await waitForDevtools();
  const browser = new CDP(wsUrl);
  await browser.connect();
  const t = await browser.send('Target.createTarget', { url: 'about:blank' });
  const a = await browser.send('Target.attachToTarget', { targetId: t.targetId, flatten: true });
  const sessionId = a.sessionId;
  await browser.send('Page.enable', {}, sessionId);
  await browser.send('Runtime.enable', {}, sessionId);
  await browser.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 900, deviceScaleFactor: 2, mobile: true }, sessionId);
  await browser.send('Runtime.evaluate', { expression: 'window.SEED_JSON = ' + JSON.stringify(seed) + ';', returnByValue: true }, sessionId);
  await browser.send('Page.navigate', { url: pathToFileURL(SRC).href }, sessionId);
  for (let i = 0; i < 120; i++) {
    await sleep(120);
    try {
      const r = await browser.send('Runtime.evaluate', { expression: '!!(window.XJ && XJ.store && XJ.store.state && document.getElementById("view-body"))', returnByValue: true }, sessionId);
      if (r.result && r.result.value) break;
    } catch (e) { /* retry */ }
  }
  await sleep(700);
  await browser.send('Runtime.evaluate', { expression: 'window.SEED_JSON = ' + JSON.stringify(seed) + ';', returnByValue: true }, sessionId);

  const r1 = await browser.send('Runtime.evaluate', { expression: STEP_INIT, awaitPromise: true, returnByValue: true }, sessionId);
  if (r1.exceptionDetails) throw new Error(r1.exceptionDetails.exception?.description || r1.exceptionDetails.text);
  const out = r1.result ? (r1.result.value || {}) : {};
  await shoot(browser, sessionId, 'galaxy');

  for (const sym of ['sh600009', 'hk02638', 'hk06823']) {
    const r2 = await browser.send('Runtime.evaluate', { expression: STEP_DETAIL(sym), awaitPromise: true, returnByValue: true }, sessionId);
    if (r2.exceptionDetails) throw new Error(r2.exceptionDetails.exception?.description || r2.exceptionDetails.text);
    out['detail_' + sym] = (r2.result.value || {}).detail || null;
    await shoot(browser, sessionId, 'detail-' + sym);
  }
  await browser.send('Runtime.evaluate', { expression: "XJ.store.setUI({ subPage: null });", returnByValue: true }, sessionId);
  console.log(JSON.stringify(out, null, 2));
  browser.close();
} catch (e) {
  console.error('探针异常:', e && e.message ? e.message : String(e));
  process.exitCode = 1;
} finally {
  try { chrome.kill(); } catch (e) {}
}
