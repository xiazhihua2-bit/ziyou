/* 股息率分位 / 自选实时息率 CDP 验收：\n * ① 自选 A股/港股行 = 「息 x.xx% + 分位 N」，ETF/美股不显示；\n * ② 详情页分位区块（大数字 / 3·5·10 年切换 / 区间 / 样本）；\n * ③ 持仓卡「股价息」格的分位徽标（含港股持仓卡）。\n * 断网跑：数据全部来自种子，不依赖行情源。\n * 用法： node tools/shoot-yieldpct.mjs\n */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.join(ROOT, '..');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const SRC = path.join(PROJ, 'dist', '自由.html');
const PORT = 9361;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = new Date();
const todayStr = iso(today);

const symRec = (sym, name) => ({ symbol: sym, code: sym.slice(2), market: sym.slice(0, 2), name, type: 'STOCK', updatedAt: '2026-01-01T00:00:00Z' });
const plan = (sym, reportDate, per10, notice, implemented) => ({
  planId: sym + '_' + reportDate, symbol: sym, reportDate,
  reportType: String(reportDate).slice(5, 7) === '12' ? '年报' : '中报',
  pretaxBonusPer10: per10, afterTaxPer10: null, implPlanProfile: '10派' + per10 + '元(含税)',
  planNoticeDate: notice, noticeDate: null, equityRecordDate: null, exDividendDate: null,
  assignProgress: implemented === false ? '董事会预案' : '实施分配',
  progressRank: implemented === false ? 60 : 100, isImplemented: implemented !== false,
});

/* 700 天收盘：正弦波动 → 当前价落在中位附近，分位应≈50 */
const closes = [];
for (let i = 699; i >= 0; i--) {
  const d = new Date(today.getTime() - i * 86400000);
  const price = 6 + 0.8 * Math.sin(i / 40);
  closes.push([iso(d), Math.round(price * 100) / 100]);
}

const closes2 = [];
for (let i = 699; i >= 0; i--) {
  const d = new Date(today.getTime() - i * 86400000);
  const price = 41 + 3 * Math.sin(i / 40);
  closes2.push([iso(d), Math.round(price * 100) / 100]);
}

const closesHk = [];
for (let i = 699; i >= 0; i--) {
  const d = new Date(today.getTime() - i * 86400000);
  const price = 380 + 30 * Math.sin(i / 40);
  closesHk.push([iso(d), Math.round(price * 100) / 100]);
}

const closesHkHold = [];
for (let i = 699; i >= 0; i--) {
  const d = new Date(today.getTime() - i * 86400000);
  const price = 78 + 6 * Math.sin(i / 40);
  closesHkHold.push([iso(d), Math.round(price * 100) / 100]);
}

const closesHkRed = [];
for (let i = 699; i >= 0; i--) {
  const d = new Date(today.getTime() - i * 86400000);
  const price = 18 + 2 * Math.sin(i / 40);
  closesHkRed.push([iso(d), Math.round(price * 100) / 100]);
}

const hkPlan = (sym, reportDate, perShare, notice, payout) => ({
  planId: sym + '_' + reportDate, symbol: sym, reportDate,
  reportType: '年度分配',
  pretaxBonusPer10: perShare * 10, afterTaxPer10: null,
  implPlanProfile: '每股派港币' + perShare + '元',
  planNoticeDate: notice, noticeDate: notice, equityRecordDate: null,
  exDividendDate: notice, payoutDate: payout,
  assignProgress: '实施分配', progressRank: 100, isImplemented: true,
  currency: 'HKD', source: 'hk',
});

const seed = {
  version: 6, createdAt: '2026-01-01T00:00:00Z',
  accounts: [{ accountId: 'acc_1', name: '主账户', type: 'BROKER', sortOrder: 1, createdAt: '2026-01-01T00:00:00Z' }],
  symbols: {
    sh601398: symRec('sh601398', '工商银行'), sh600036: symRec('sh600036', '招商银行'),
    sh510880: symRec('sh510880', '红利ETF'),
    hk00700: Object.assign(symRec('hk00700', '腾讯控股'), { hkSecType: '非H股', hkTaxRate: 0.20 }),
    hk00883: Object.assign(symRec('hk00883', '中国海洋石油'), { hkSecType: '红筹股', hkTaxRate: 0.28 }),
    hk00941: Object.assign(symRec('hk00941', '中国移动'), { hkSecType: '红筹股', hkTaxRate: 0.28 }),
    usAAPL: symRec('usAAPL', '苹果'),
    /* 601288：有方案、没有日线 → 验「取数失败不锁死 + 冷却后可重试」；301999：只有 30 天日线 → 验「样本不足」 */
    sh601288: symRec('sh601288', '农业银行'), sz301999: symRec('sz301999', '次新股'),
  },
  transactions: [
    { txId: 'tx_1', accountId: 'acc_1', symbol: 'sh600036', action: 'BUY', date: '2024-01-10', quantity: 2000, price: 33, fee: 5, note: '', createdAt: '2024-01-10T00:00:00Z' },
    { txId: 'tx_2', accountId: 'acc_1', symbol: 'hk00941', action: 'BUY', date: '2024-01-15', quantity: 500, price: 70, fee: 5, note: '', createdAt: '2024-01-15T00:00:00Z' },
  ],
  /* state.plans 是按 planId 索引的对象（不是按 symbol），plansOf 靠 p.symbol 过滤 */
  plans: {
    sh601398_a: plan('sh601398', '2024-12-31', 30, '2025-06-20'),
    sh601398_b: plan('sh601398', '2025-12-31', 30, '2026-06-20', false),
    sh600036_a: plan('sh600036', '2024-12-31', 20, '2025-07-10'),
    sh600036_b: plan('sh600036', '2025-12-31', 22, '2026-07-10', false),
    hk00700_a: hkPlan('hk00700', '2024-12-31', 4.5, '2025-03-19', '2025-05-30'),
    hk00700_b: hkPlan('hk00700', '2025-12-31', 5.3, '2026-03-18', '2026-06-01'),
    hk00883_a: hkPlan('hk00883', '2024-12-31', 1.4, '2025-03-27', '2025-07-11'),
    hk00883_b: hkPlan('hk00883', '2025-12-31', 1.28, '2026-03-26', '2026-07-10'),
    hk00941_a: hkPlan('hk00941', '2024-12-31', 4.8, '2025-03-20', '2025-06-25'),
    hk00941_b: hkPlan('hk00941', '2025-12-31', 5.0, '2026-03-26', '2026-06-24'),
    sh601288_a: plan('sh601288', '2024-12-31', 25, '2025-06-15'),
    sh601288_b: plan('sh601288', '2025-12-31', 26, '2026-06-15', false),
    sz301999_a: plan('sz301999', '2024-12-31', 10, '2025-06-01'),
    sz301999_b: plan('sz301999', '2025-12-31', 12, '2026-06-01', false),
  },
  received: [],
  expenses: [{ expenseId: 'e1', key: 'MEALS', label: '三餐', icon: '🍱', monthlyAmount: 600, enabled: true, sortOrder: 1, category: 'essential' }],
  projection: { configId: 'proj_default', monthlyInvest: 5000, years: 10, reinvestRatio: 1, divGrowthRate: 0, startAssets: null },
  settings: { id: 'app_settings', quoteRefreshMs: 60000, defaultAccountId: 'acc_1', onboarded: true, fx: { HKD: 0.92, USD: 7.2 } },
  watchlist: {
    groups: [{ groupId: 'wlg_cn', name: 'A股', sortOrder: 1, createdAt: '2026-01-01T00:00:00Z' }],
    items: [
      { itemId: 'wli_1', groupId: 'wlg_cn', symbol: 'sh601398', addedAt: '2026-01-02T00:00:00Z' },
      { itemId: 'wli_2', groupId: 'wlg_cn', symbol: 'sh510880', addedAt: '2026-01-03T00:00:00Z' },
      { itemId: 'wli_3', groupId: 'wlg_cn', symbol: 'hk00700', addedAt: '2026-01-04T00:00:00Z' },
      { itemId: 'wli_3b', groupId: 'wlg_cn', symbol: 'hk00883', addedAt: '2026-01-04T12:00:00Z' },
      { itemId: 'wli_4', groupId: 'wlg_cn', symbol: 'usAAPL', addedAt: '2026-01-05T00:00:00Z' },
      { itemId: 'wli_5', groupId: 'wlg_cn', symbol: 'sh601288', addedAt: '2026-01-06T00:00:00Z' },
      { itemId: 'wli_6', groupId: 'wlg_cn', symbol: 'sz301999', addedAt: '2026-01-07T00:00:00Z' },
    ],
  },
  quoteCache: {
    sh601398: { symbol: 'sh601398', price: 6.12, prevClose: 6.05, change: 0.07, changePct: 1.16, at: '2026-11-04T07:00:00Z' },
    sh600036: { symbol: 'sh600036', price: 41.2, prevClose: 40.8, change: 0.4, changePct: 0.98, at: '2026-11-04T07:00:00Z' },
    sh510880: { symbol: 'sh510880', price: 1.234, prevClose: 1.23, change: 0.004, changePct: 0.33, at: '2026-11-04T07:00:00Z' },
    hk00700: { symbol: 'hk00700', price: 380, prevClose: 378, change: 2, changePct: 0.53, peTtm: 12.72, pb: 2.24, at: '2026-11-04T07:00:00Z' },
    hk00883: { symbol: 'hk00883', price: 18.5, prevClose: 18.2, change: 0.3, changePct: 1.65, peTtm: 6.47, pb: 1.06, at: '2026-11-04T07:00:00Z' },
    hk00941: { symbol: 'hk00941', price: 79.5, prevClose: 79, change: 0.5, changePct: 0.63, peTtm: 11.34, pb: 1.03, at: '2026-11-04T07:00:00Z' },
    usAAPL: { symbol: 'usAAPL', price: 220, prevClose: 219, change: 1, changePct: 0.46, at: '2026-11-04T07:00:00Z' },
    sh601288: { symbol: 'sh601288', price: 5.05, prevClose: 5.0, change: 0.05, changePct: 1.0, at: '2026-11-04T07:00:00Z' },
    sz301999: { symbol: 'sz301999', price: 18.8, prevClose: 18.6, change: 0.2, changePct: 1.08, at: '2026-11-04T07:00:00Z' },
  },
  priceHistory: {},
  yieldHistory: {
    sh601398: { v: 2, at: todayStr, day: closes },
    sh600036: { v: 2, at: todayStr, day: closes2 },
    hk00700: { v: 2, at: todayStr, day: closesHk },
    hk00883: { v: 2, at: todayStr, day: closesHkRed },
    hk00941: { v: 2, at: todayStr, day: closesHkHold },
    /* 只有 30 个交易日 → 分位样本不足 */
    sz301999: { v: 2, at: todayStr, day: closes.slice(-30) },
  },
};

const PROBE = `(async () => {
  var sleep = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
  var out = {};
  var XJ = window.XJ;
  if (!(XJ && XJ.store && XJ.store.state)) { out.fatal = '未启动'; return out; }

  XJ.store.init(XJ.model.fromImport(SEED_JSON));
  XJ.store.ui.accountId = XJ.calc.ALL;
  /* 拦下图标解析：只记录被要求解析哪些 symbol（真实解析要走网络，探针里断网） */
  out.logoAsk = [];
  XJ.app.ensureLogosFor = function (syms) { out.logoAsk = out.logoAsk.concat(syms || []); return Promise.resolve(0); };
  XJ.store.setUI({ tab: 'watchlist', subPage: null });
  await sleep(500);

  XJ.store.init(XJ.model.fromImport(SEED_JSON));
  XJ.store.ui.accountId = XJ.calc.ALL;
  XJ.store.setUI({ tab: 'watchlist', subPage: null });
  await sleep(500);

  var body = document.getElementById('view-body');
  var gNodes = Array.prototype.slice.call(body.querySelectorAll('.wl-galaxy .gx-node'));
  out.rows = [];
  for (var gi = 0; gi < gNodes.length; gi++) {
    var gSym = gNodes[gi].getAttribute('data-sym');
    var curNode = body.querySelector('.wl-galaxy .gx-node[data-sym="' + gSym + '"]');
    if (curNode) curNode.click();
    await sleep(60);
    var rEl = body.querySelector('.wl-row[data-sym="' + gSym + '"]');
    var y = rEl ? rEl.querySelector('.wl-yld') : null;
    out.rows.push({
      sym: gSym,
      code: (rEl && rEl.querySelector('.wl-code') || {}).textContent || null,
      text: y ? y.textContent.replace(/\\s+/g, ' ').trim() : null,
      hasYld: !!y,
      pct: !!(y && y.querySelector('.wl-pct')),
      pctTxt: (y && y.querySelector('.wl-pct')) ? y.querySelector('.wl-pct').textContent : null,
      pctClass: (y && y.querySelector('.wl-pct')) ? y.querySelector('.wl-pct').className : null,
    });
  }
  out.win = XJ.store.state.settings.yieldPctWin;

  /* ★ 星系视图：按「百分位 / 股息率」排序时，星体下方应出现该股当前指标值；取消排序后消失 */
  XJ.store.setUI({ wlGalaxySel: null });
  await sleep(160);
  var gxNodes = function () { return Array.prototype.slice.call(document.querySelectorAll('.wl-galaxy .gx-node')); };
  var gxBadgeMap = function () {
    var o = {};
    gxNodes().forEach(function (n) {
      var b = n.querySelector('.gx-badge');
      o[n.getAttribute('data-sym')] = b ? { txt: b.textContent, dim: b.classList.contains('is-dim') } : null;
    });
    return o;
  };
  var expectBadges = function (field) {
    var ctx = {
      state: XJ.store.state, win: out.win || 3,
      price: function (s) { var q = XJ.store.state.quoteCache && XJ.store.state.quoteCache[s]; return q && q.price != null ? q.price : null; },
    };
    var map = gxBadgeMap(), bads = [];
    gxNodes().forEach(function (n) {
      var sym = n.getAttribute('data-sym');
      var m = XJ.wlSort.metricsOf(ctx, sym);
      var v = field === 'pct' ? m.pct : m.yld;
      var want = v === null || v === undefined
        ? '—'
        : (field === 'pct' ? '分位 ' + Math.round(v) : '息 ' + XJ.util.pct(v));
      var got = map[sym];
      if (!got || got.txt !== want || got.dim !== (v === null)) bads.push({ sym: sym, want: want, got: got });
    });
    return { map: map, bads: bads };
  };
  out.gxBadge = { before: gxNodes().filter(function (n) { return !!n.querySelector('.gx-badge'); }).length };
  var gpBtn = document.querySelector('.wl-sortbtn[data-f="pct"]');
  if (gpBtn) { gpBtn.click(); await sleep(340); }
  out.gxBadge.pctOn = XJ.wlSort.stateOf(XJ.store.ui.wlGroup || 'all');
  var ep = expectBadges('pct');
  out.gxBadge.pctCount = gxNodes().filter(function (n) { return !!n.querySelector('.gx-badge'); }).length;
  out.gxBadge.pctMismatch = ep.bads;
  out.gxBadge.pctTexts = ep.map;
  /* 标签确实位于圆形星体下方：比较星体圆框与标签的 bounding box */
  out.gxBadge.below = (function () {
    var okAll = true;
    gxNodes().forEach(function (n) {
      var b = n.querySelector('.gx-badge'); if (!b) return;
      var nr = n.getBoundingClientRect(), br = b.getBoundingClientRect();
      if (!(br.top >= nr.bottom - 1 && Math.abs((br.left + br.right) / 2 - (nr.left + nr.right) / 2) <= 2)) okAll = false;
    });
    return okAll;
  })();
  var gyBtn = document.querySelector('.wl-sortbtn[data-f="yld"]');
  if (gyBtn) { gyBtn.click(); await sleep(340); }
  out.gxBadge.yldOn = XJ.wlSort.stateOf(XJ.store.ui.wlGroup || 'all');
  var ey = expectBadges('yld');
  out.gxBadge.yldCount = gxNodes().filter(function (n) { return !!n.querySelector('.gx-badge'); }).length;
  out.gxBadge.yldMismatch = ey.bads;
  out.gxBadge.yldTexts = ey.map;
  /* 再点一下切到升序仍在排序中 → 标签仍保留；第三下取消 → 标签全部消失 */
  var gy2 = document.querySelector('.wl-sortbtn[data-f="yld"]');
  if (gy2) { gy2.click(); await sleep(340); }
  out.gxBadge.ascOn = XJ.wlSort.stateOf(XJ.store.ui.wlGroup || 'all');
  out.gxBadge.ascCount = gxNodes().filter(function (n) { return !!n.querySelector('.gx-badge'); }).length;
  var gy3 = document.querySelector('.wl-sortbtn[data-f="yld"]');
  if (gy3) { gy3.click(); await sleep(340); }
  out.gxBadge.offState = XJ.wlSort.stateOf(XJ.store.ui.wlGroup || 'all');
  out.gxBadge.afterOff = gxNodes().filter(function (n) { return !!n.querySelector('.gx-badge'); }).length;

  /* ★ A方案就地回填：分位数据晚到 → fillYield 只补 badge 文字，星体位置/大小不动 */
  var fbSym = 'sh601398';
  var fbHist = XJ.store.state.yieldHistory[fbSym];
  delete XJ.store.state.yieldHistory[fbSym];
  var fbBtn = document.querySelector('.wl-sortbtn[data-f="pct"]');
  if (fbBtn) { fbBtn.click(); await sleep(340); }
  var fbNode = document.querySelector('.wl-galaxy .gx-node[data-sym="' + fbSym + '"]');
  var fbBadge = fbNode ? fbNode.querySelector('.gx-badge') : null;
  out.fillBack = {
    before: fbBadge ? fbBadge.textContent : null,
    dimBefore: fbBadge ? fbBadge.classList.contains('is-dim') : null,
    styleBefore: fbNode ? fbNode.getAttribute('style') : null,
  };
  XJ.store.state.yieldHistory[fbSym] = fbHist;
  XJ.views.watchlist.fillYield(fbSym);
  await sleep(60);
  var fbNode2 = document.querySelector('.wl-galaxy .gx-node[data-sym="' + fbSym + '"]');
  var fbBadge2 = fbNode2 ? fbNode2.querySelector('.gx-badge') : null;
  var fbCtx = {
    state: XJ.store.state, win: out.win || 3,
    price: function (s) { var q = XJ.store.state.quoteCache[s]; return q && q.price != null ? q.price : null; },
  };
  var fbM = XJ.wlSort.metricsOf(fbCtx, fbSym);
  out.fillBack.after = fbBadge2 ? fbBadge2.textContent : null;
  out.fillBack.dimAfter = fbBadge2 ? fbBadge2.classList.contains('is-dim') : null;
  out.fillBack.styleKept = out.fillBack.styleBefore === (fbNode2 ? fbNode2.getAttribute('style') : null);
  out.fillBack.expect = (fbM && fbM.pct !== null && fbM.pct !== undefined) ? '分位 ' + Math.round(fbM.pct) : null;

  /* ★ 休市口径：实时价拿不到 → 按上一交易日收盘价照常显示分位 / 股息率 */
  var cmQuote = XJ.store.state.quoteCache[fbSym];
  XJ.store.state.quoteCache[fbSym] = { symbol: fbSym, price: null, prevClose: null };
  XJ.store.setUI({ wlSortTick: Date.now() });
  await sleep(340);
  var cmBadge = document.querySelector('.wl-galaxy .gx-node[data-sym="' + fbSym + '"] .gx-badge');
  var cmPlans = XJ.calc.plansOf(XJ.store.state, fbSym);
  var cmRef = fbHist.day[fbHist.day.length - 1][1];
  var cmR = XJ.calc.yieldPercentile(cmPlans, fbHist.day, { years: out.win || 3, today: XJ.util.today(), price: null });
  var cmY = XJ.calc.yieldNow(cmPlans, cmRef, XJ.util.today());
  out.closedMkt = {
    badgePct: cmBadge ? cmBadge.textContent : null,
    dim: cmBadge ? cmBadge.classList.contains('is-dim') : null,
    ref: cmRef,
    expectPct: (cmR && typeof cmR.pct === 'number') ? '分位 ' + Math.round(cmR.pct) : null,
    expectYld: cmY !== null ? '息 ' + XJ.util.pct(cmY) : null,
  };
  var cyBtn = document.querySelector('.wl-sortbtn[data-f="yld"]');
  if (cyBtn) { cyBtn.click(); await sleep(340); }
  var cyBadge = document.querySelector('.wl-galaxy .gx-node[data-sym="' + fbSym + '"] .gx-badge');
  out.closedMkt.badgeYld = cyBadge ? cyBadge.textContent : null;
  /* 恢复：排序清零（yld desc→asc→none）+ 行情缓存还原，不污染后续探针段 */
  var cmBtn = document.querySelector('.wl-sortbtn[data-f="yld"]');
  if (cmBtn) { cmBtn.click(); await sleep(220); cmBtn.click(); await sleep(220); }
  XJ.store.state.quoteCache[fbSym] = cmQuote;
  XJ.store.setUI({ wlSortTick: Date.now() });
  await sleep(160);

  /* 预先写入 A股 & 港股 PE/PB 估值缓存（断网环境），验证详情页 PE/PB 分位卡片 */
  var valDaily = [];
  var refNow = Date.now();
  for (var vi = 500; vi >= 0; vi--) {
    var vd = new Date(refNow - vi * 86400000);
    var vds = vd.getFullYear() + '-' + ('0' + (vd.getMonth() + 1)).slice(-2) + '-' + ('0' + vd.getDate()).slice(-2);
    valDaily.push([vds, 5.5 + 1.5 * Math.sin(vi / 35), 0.55 + 0.15 * Math.sin(vi / 35), 6.0 + 0.6 * Math.sin(vi / 35)]);
  }
  XJ.store.ui.valuationCache = {
    sh601398: { at: XJ.util.today(), type: 'daily', rows: valDaily },
    hk00700: {
      at: XJ.util.today(), type: 'hkFin',
      fin: [
        { reportDate: '2024-12-31', currency: 'HKD', epsTtm: 22, bps: 115, peTtm: 14, pbTtm: 2.6 },
        { reportDate: '2025-12-31', currency: 'HKD', epsTtm: 25, bps: 128, peTtm: 13, pbTtm: 2.4 },
        { reportDate: '2026-09-30', currency: 'HKD', epsTtm: 26, bps: 133, peTtm: 12.7, pbTtm: 2.24 },
      ],
    },
  };

  /* 点进 A股星体 → 预览卡片 → 详情页分位区块 */
  var gnCn = body.querySelector('.wl-galaxy .gx-node[data-sym="sh601398"]');
  if (gnCn) { gnCn.click(); await sleep(120); }
  var row = body.querySelector('.wl-row[data-sym="sh601398"]');
  if (row) row.click();
  await sleep(700);
  var valCardCn = document.querySelector('.val-card');
  out.cnVal = valCardCn ? {
    nums: Array.prototype.slice.call(valCardCn.querySelectorAll('.val-num')).map(function (el) { return el.textContent; }),
    labels: Array.prototype.slice.call(valCardCn.querySelectorAll('.val-lbl')).map(function (el) { return el.textContent; }),
  } : null;
  var pctBox = document.querySelector('.yj-pct');
  out.pctBox = !!pctBox;
  if (pctBox) {
    out.pctNum = (pctBox.querySelector('.yj-pct-num') || {}).textContent;
    out.pctLine = (pctBox.querySelector('.yj-pct-line') || {}).textContent;
    out.pctRange = (pctBox.querySelector('.yj-pct-range') || {}).textContent;
    out.segLabels = Array.prototype.slice.call(pctBox.querySelectorAll('.yj-pct-btn')).map(function (b) { return b.textContent; });
    out.segOn = (pctBox.querySelector('.yj-pct-btn.on') || {}).textContent;
  }

  /* 切 5 年 */
  var fHead = document.querySelector('[data-act="toggleFoldFiscal"]');
  if (!fHead || !fHead.querySelector('.fold-caret.folded') || document.querySelector('.fiscal-bars details')) {
    throw Error('年度分红默认未收起');
  }
  fHead.click();
  await sleep(200);
  var year = document.querySelector('.fiscal-bars details');
  if (!year) throw Error('年度分红柱展开失败');
  year.querySelector('summary').click();
  if (!year.open || !year.querySelector('p').textContent.includes('/股')) throw Error('年度分红明细未展开');
  document.querySelector('[data-act="toggleFoldFiscal"]').click();
  await sleep(150);
  if (!document.querySelector('[data-act="toggleFoldFiscal"] .fold-caret.folded') || document.querySelector('.fiscal-bars details')) {
    throw Error('年度分红二次点击未收起');
  }
  var b5 = document.querySelector('[data-act="setYieldPctWin"][data-y="5"]');
  if (b5) b5.click();
  await sleep(600);
  out.win5 = XJ.store.state.settings.yieldPctWin;
  var box5 = document.querySelector('.yj-pct');
  out.pctNum5 = box5 ? (box5.querySelector('.yj-pct-num') || {}).textContent : null;
  out.segOn5 = box5 ? (box5.querySelector('.yj-pct-btn.on') || {}).textContent : null;
  out.range5 = box5 ? (box5.querySelector('.yj-pct-range') || {}).textContent : null;

  /* 切 1 年（2026-11-04 新增窗口） */
  var b1 = document.querySelector('[data-act="setYieldPctWin"][data-y="1"]');
  if (b1) b1.click();
  await sleep(600);
  out.win1 = XJ.store.state.settings.yieldPctWin;
  var box1 = document.querySelector('.yj-pct');
  out.pctNum1 = box1 ? (box1.querySelector('.yj-pct-num') || {}).textContent : null;
  out.segOn1 = box1 ? (box1.querySelector('.yj-pct-btn.on') || {}).textContent : null;
  out.line1 = box1 ? (box1.querySelector('.yj-pct-line') || {}).textContent : null;

  /* 打开港股详情页，验证 PE/PB 历史分位卡片 */
  XJ.app.openSymbolPage('hk00700');
  await sleep(500);
  var valCardHk = document.querySelector('.val-card');
  out.hkVal = valCardHk ? {
    nums: Array.prototype.slice.call(valCardHk.querySelectorAll('.val-num')).map(function (el) { return el.textContent; }),
    labels: Array.prototype.slice.call(valCardHk.querySelectorAll('.val-lbl')).map(function (el) { return el.textContent; }),
  } : null;
  /* 回持仓页点星体看卡片徽标 */
  XJ.store.setUI({ tab: 'overview', subPage: null, holdGalaxySel: 'sh600036' });
  await sleep(500);
  var badge = document.querySelector('.hc-main[data-symbol="sh600036"] .hc-pct');
  out.badge = badge ? { txt: badge.textContent, cls: badge.className, title: badge.getAttribute('title') } : null;
  XJ.store.setUI({ holdGalaxySel: 'hk00941' });
  await sleep(160);
  var hkBadge = document.querySelector('.hc-main[data-symbol="hk00941"] .hc-pct');
  var hkYld = document.querySelector('.hc-main[data-symbol="hk00941"] [data-anim-key="hk00941:yld"]');
  var hkDiv = document.querySelector('.hc-main[data-symbol="hk00941"] [data-anim-key="hk00941:div"]');
  XJ.store.setUI({ holdGalaxySel: 'sh600036' });
  await sleep(120);
  out.hkCard = hkBadge ? {
    txt: hkBadge.textContent,
    cls: hkBadge.className,
    yld: hkYld ? hkYld.textContent.replace(/\\s+/g, ' ').trim() : null,
    div: hkDiv ? hkDiv.textContent.replace(/\\s+/g, ' ').trim() : null,
  } : null;

  /* 检验 #sx-space-fg 前景轨道飞行层（位于卡片与模块之上、click-through） */
  var fg = document.getElementById('sx-space-fg');
  var appEl = document.getElementById('app');
  if (fg) {
    var fgCs = getComputedStyle(fg);
    var appCs = appEl ? getComputedStyle(appEl) : null;
    out.spaceFg = {
      exists: true,
      zIndex: fgCs.zIndex,
      pointerEvents: fgCs.pointerEvents,
      appZIndex: appCs ? appCs.zIndex : null,
      hasOrbit: !!fg.querySelector('.sx-bg-orbit'),
      rockets: fg.querySelectorAll('.sx-bg-rocket').length,
      trains: fg.querySelectorAll('.sx-train').length,
      sats: fg.querySelectorAll('.sx-bg-sat').length,
    };
  } else {
    out.spaceFg = { exists: false };
  }

  /* 检验持仓卡回退 priceHistory + 样本不足徽标 */
  var oldYh = XJ.store.state.yieldHistory['sh600036'];
  delete XJ.store.state.yieldHistory['sh600036'];
  XJ.store.state.priceHistory['sh600036'] = { at: XJ.util.today(), deep: 2, points: oldYh.day };
  XJ.store.notify();
  await sleep(250);
  var fbBadge = document.querySelector('.hc-main[data-symbol="sh600036"] .hc-pct');
  out.holdFallback = fbBadge ? { txt: fbBadge.textContent, cls: fbBadge.className } : null;
  XJ.store.state.yieldHistory['sh600036'] = { v: 2, at: oldYh.at, day: oldYh.day.slice(-30) };
  delete XJ.store.state.priceHistory['sh600036'];
  XJ.store.notify();
  await sleep(250);
  var thinHold = document.querySelector('.hc-main[data-symbol="sh600036"] .hc-pct');
  out.holdThin = thinHold ? { txt: thinHold.textContent, cls: thinHold.className } : null;
  XJ.store.state.yieldHistory['sh600036'] = oldYh;
  XJ.store.notify();
  await sleep(200);

  /* —— 新增 1：样本不足要写出来，不能留空 —— */
  XJ.store.setUI({ tab: 'watchlist', subPage: null, wlGalaxySel: 'sz301999' });
  await sleep(400);
  var thin = document.querySelector('.wl-row[data-sym="sz301999"] .wl-pct');
  out.thin = thin ? { txt: thin.textContent, cls: thin.className } : null;

  /* —— 新增 2：取数失败不再锁死当天；冷却过后自动重试成功 —— */
  var calls = 0;
  XJ.fetcher.fetchYieldHistory = function (syms) {
    calls++;
    if (calls === 1) return Promise.reject(new Error('boom'));
    /* 借用种子里的 700 天序列（PROBE 是模板串，取不到 Node 侧的 closes 变量） */
    var base = ((XJ.store.state.yieldHistory || {})['sh601398'] || {}).day || [];
    var o = {};
    (syms || []).forEach(function (s) { o[s] = { day: base }; });
    return Promise.resolve(o);
  };
  XJ.store.ui.pctTriedAt = XJ.store.ui.pctTriedAt || {};
  XJ.store.ui.pctTriedAt['sh601288'] = Date.now() - 21 * 60000;   // 假装上次失败已过冷却
  XJ.app.ensurePctData('sh601288');
  await sleep(900);
  out.failCalls = calls;
  out.failLocked = !!(XJ.store.state.yieldHistory || {})['sh601288'];
  /* 冷却内再触发：不该再发请求 */
  XJ.app.ensurePctData('sh601288');
  await sleep(400);
  out.callsInCooldown = calls;
  /* 冷却过期后重试 → 成功填上分位 */
  XJ.store.ui.pctTriedAt['sh601288'] = Date.now() - 21 * 60000;
  XJ.store.setUI({ wlGalaxySel: 'sh601288' });
  XJ.app.ensurePctData('sh601288');
  await sleep(900);
  out.retryCalls = calls;
  out.retryHist = !!((XJ.store.state.yieldHistory || {})['sh601288'] || {}).day;
  var rr = document.querySelector('.wl-row[data-sym="sh601288"] .wl-yld');
  out.retryText = rr ? rr.textContent.replace(/\\s+/g, ' ').trim() : null;
  return out;
})();`;

class CDP {
  constructor(wsUrl) { this.wsUrl = wsUrl; this.id = 0; this.pending = new Map(); this.events = []; }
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
        } else if (msg.method) this.events.push(msg);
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
      }, 40000);
    });
  }
  close() { try { this.ws.close(); } catch (e) {} }
}

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'xj-yld-'));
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

let fail = 0;
const bad = (m) => { fail++; console.log('  ✗ ' + m); };
const ok = (m) => console.log('  ✓ ' + m);

try {
  const wsUrl = await waitForDevtools();
  const browser = new CDP(wsUrl);
  await browser.connect();
  const t = await browser.send('Target.createTarget', { url: 'about:blank' });
  const a = await browser.send('Target.attachToTarget', { targetId: t.targetId, flatten: true });
  const sessionId = a.sessionId;
  await browser.send('Page.enable', {}, sessionId);
  await browser.send('Runtime.enable', {}, sessionId);
  await browser.send('Network.enable', {}, sessionId);
  await browser.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 }, sessionId);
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

  const r = await browser.send('Runtime.evaluate', { expression: PROBE, awaitPromise: true, returnByValue: true }, sessionId);
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  const out = r.result ? (r.result.value || {}) : (r || {});
  if (!r.result || r.result.value === undefined) console.log('RAW=' + JSON.stringify(r).slice(0, 900));
  console.log(JSON.stringify(out, null, 2));

  const errs = browser.events.filter((m) => (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') || m.method === 'Runtime.exceptionThrown');
  if (errs.length) bad('控制台错误: ' + JSON.stringify(errs.slice(0, 2)).slice(0, 400)); else ok('控制台零错误');

  if (out.fatal) bad(out.fatal);
  else {
    const rows = out.rows || [];
    const cn = rows.find((x) => x.sym === 'sh601398') || {};
    const etf = rows.find((x) => x.sym === 'sh510880') || {};
    const hk = rows.find((x) => x.sym === 'hk00700') || {};
    const hkRed = rows.find((x) => x.sym === 'hk00883') || {};
    const us = rows.find((x) => x.sym === 'usAAPL') || {};
    if (cn.code === 'SH601398' && hk.code === 'HK00700' && hkRed.code === 'HK00883' && etf.code === 'SH510880' && us.code === 'US AAPL')
      ok('★ 自选卡片显示完整市场代码（SH601398 / HK00700 / HK00883 / SH510880 / US AAPL）');
    else bad('自选卡片代码异常 ' + JSON.stringify([cn.code, hk.code, hkRed.code, etf.code, us.code]));
    if (cn.pct && /息\s*\d+\.\d+%/.test(cn.text || '')) ok('★ A股自选行：' + cn.text);
    else bad('A股自选行异常 ' + JSON.stringify(cn));
    if (hk.hasYld && hk.pct && /息\s*1\.12%/.test(hk.text || '') && /分位\s*\d+/.test(hk.text || ''))
      ok('★ 港股非H股自选行（扣 20% 税）：' + hk.text);
    else bad('港股非H股自选行异常 ' + JSON.stringify(hk));
    if (hkRed.hasYld && hkRed.pct && /息\s*4\.98%/.test(hkRed.text || '') && /分位\s*\d+/.test(hkRed.text || ''))
      ok('★ 港股红筹自选行（扣 28% 税）：' + hkRed.text);
    else bad('港股红筹自选行异常 ' + JSON.stringify(hkRed));
    if (!etf.pct && !us.pct && !(etf.text || '') && !(us.text || ''))
      ok('★ 非 A股/港股（ETF/美股）不显示息与分位');
    else bad('ETF/美股串味 ' + JSON.stringify([etf, us]));
    if (out.cnVal && out.cnVal.nums.length === 2 && out.cnVal.nums.every((s) => /^\d+%$/.test(s)))
      ok('★ A股详情页 PE/PB 历史分位：' + out.cnVal.labels.map((l, i) => l + ' ' + out.cnVal.nums[i]).join(' · '));
    else bad('A股详情页 PE/PB 异常 ' + JSON.stringify(out.cnVal));
    if (out.hkVal && out.hkVal.nums.length === 2 && out.hkVal.nums.every((s) => /^\d+%$/.test(s)))
      ok('★ 港股详情页 PE/PB 历史分位：' + out.hkVal.labels.map((l, i) => l + ' ' + out.hkVal.nums[i]).join(' · '));
    else bad('港股详情页 PE/PB 异常 ' + JSON.stringify(out.hkVal));

    /* ★ 自选星系：排序后星体下方的当前分位 / 股息率标签 */
    const gb = out.gxBadge || {};
    if (gb.before === 0 && gb.pctOn && gb.pctOn.field === 'pct' &&
      gb.pctCount >= 5 && (!gb.pctMismatch || gb.pctMismatch.length === 0) && gb.below === true) {
      const pctSample = Object.keys(gb.pctTexts || {}).slice(0, 4)
        .map((s) => s + '=' + (gb.pctTexts[s] ? gb.pctTexts[s].txt : '')).join(' · ');
      ok('★ 点「百分位」后星体下方出现当前分位（' + gb.pctCount + ' 颗：' + pctSample + '…，位置在圆下方）');
    } else bad('星体下方分位标签异常 ' + JSON.stringify({ before: gb.before, on: gb.pctOn, n: gb.pctCount, bad: gb.pctMismatch, below: gb.below }));
    if (gb.yldOn && gb.yldOn.field === 'yld' && gb.yldCount >= 5 &&
      (!gb.yldMismatch || gb.yldMismatch.length === 0) && gb.ascCount === gb.yldCount &&
      gb.offState && gb.offState.field === null && gb.afterOff === 0) {
      const yldSample = Object.keys(gb.yldTexts || {}).slice(0, 4)
        .map((s) => s + '=' + (gb.yldTexts[s] ? gb.yldTexts[s].txt : '')).join(' · ');
      ok('★ 点「股息率」后星体下方换成当前股息率（' + gb.yldCount + ' 颗：' + yldSample + '…）');
      ok('★ 升序仍保留标签（' + gb.ascCount + ' 颗），取消排序后标签全部消失');
    } else bad('星体下方股息率标签异常 ' + JSON.stringify({ on: gb.yldOn, n: gb.yldCount, bad: gb.yldMismatch, asc: gb.ascCount, off: gb.offState, afterOff: gb.afterOff }));

    /* ★ A方案就地回填 + 休市按上一交易日收盘价显示 */
    const fb = out.fillBack || {};
    if (fb.before === '—' && fb.dimBefore === true && fb.after && /^分位 \d+$/.test(fb.after) &&
      fb.after === fb.expect && fb.dimAfter === false && fb.styleKept === true)
      ok('★ 数据晚到就地回填：badge「—」→ ' + fb.after + '，星体位置/大小不动（A方案）');
    else bad('就地回填异常 ' + JSON.stringify(fb));
    const cm = out.closedMkt || {};
    if (cm.badgePct && cm.expectPct && cm.badgePct === cm.expectPct && cm.dim === false)
      ok('★ 休市无实时价：分位按上一交易日收盘 ' + cm.ref + ' 照常显示（badge = ' + cm.badgePct + '）');
    else bad('休市分位回退异常 ' + JSON.stringify(cm));
    if (cm.badgeYld && cm.expectYld && cm.badgeYld === cm.expectYld)
      ok('★ 休市无实时价：股息率按上一交易日收盘照常显示（badge = ' + cm.badgeYld + '）');
    else bad('休市股息率回退异常 ' + JSON.stringify({ badgeYld: cm.badgeYld, expectYld: cm.expectYld }));

    if (out.pctBox && /^\d+%$/.test(out.pctNum || '')) ok('★ 详情页分位大数字 = ' + out.pctNum);
    else bad('详情页分位区块异常 ' + JSON.stringify({ box: out.pctBox, num: out.pctNum }));
    if (out.segLabels && out.segLabels.join('/') === '近1年/近2年/近3年/近5年/近10年' && out.segOn === '近3年') ok('★ 窗口切换按钮 = ' + out.segLabels.join('/') + '，当前 3年');
    else bad('窗口按钮异常 ' + JSON.stringify({ seg: out.segLabels, on: out.segOn }));
    if (out.win5 === 5 && out.segOn5 === '近5年') ok('★ 切 5 年生效（分位 ' + out.pctNum + ' → ' + out.pctNum5 + '）');
    else bad('切 5 年异常 ' + JSON.stringify({ win: out.win5, on: out.segOn5 }));
    if (out.win1 === 1 && out.segOn1 === '近1年' && /^\d+%$/.test(out.pctNum1 || '')) ok('★ 切 1 年生效（分位 ' + out.pctNum5 + ' → ' + out.pctNum1 + '）');
    else bad('切 1 年异常 ' + JSON.stringify({ win: out.win1, on: out.segOn1, num: out.pctNum1 }));
    if (out.badge && /^\d+%?$/.test(out.badge.txt || '')) ok('★ 持仓卡徽标 = ' + out.badge.txt + '（' + out.badge.cls + '）');
    else bad('持仓卡徽标异常 ' + JSON.stringify(out.badge));
    if (out.hkCard && /^\d+%?$/.test(out.hkCard.txt || '') && /4\.53%/.test(out.hkCard.yld || '') && /1,656\.00/.test(out.hkCard.div || ''))
      ok('★ 港股红筹持仓卡（扣 28% 税）：徽标=' + out.hkCard.txt + '，股价息=' + out.hkCard.yld + '，预测分红=' + out.hkCard.div);
    else bad('港股持仓卡徽标/扣税异常 ' + JSON.stringify(out.hkCard));

    const fg = out.spaceFg || {};
    if (fg.exists && fg.pointerEvents === 'none' && Number(fg.zIndex) === 250 && fg.hasOrbit && fg.rockets >= 2 && fg.trains >= 2 && fg.sats >= 3)
      ok('★ #sx-space-fg 前景轨道飞行层就绪（z=' + fg.zIndex + '，pointer-events=none，火箭×' + fg.rockets + ' 星链×' + fg.trains + ' 卫星×' + fg.sats + '）');
    else bad('#sx-space-fg 异常 ' + JSON.stringify(fg));

    if (out.holdFallback && /^\d+%?$/.test(out.holdFallback.txt || ''))
      ok('★ 持仓卡缺 yieldHistory 时自动回退 priceHistory → 徽标 ' + out.holdFallback.txt);
    else bad('持仓卡回退异常 ' + JSON.stringify(out.holdFallback));

    if (out.holdThin && out.holdThin.txt === '样本不足' && /lo/.test(out.holdThin.cls || ''))
      ok('★ 持仓卡样本 < 120 天显示「样本不足」');
    else bad('持仓卡样本不足异常 ' + JSON.stringify(out.holdThin));

    /* 新增三项 */
    const logoAsk = out.logoAsk || [];
    const wantLogo = ['sh601398', 'sh601288', 'sz301999'];
    if (wantLogo.every((s) => logoAsk.indexOf(s) >= 0)) ok('★ 自选渲染时对 A股 发起官方图标解析（' + wantLogo.join('/') + '）');
    else bad('未触发图标解析 ' + JSON.stringify(logoAsk.slice(0, 12)));

    if (out.thin && out.thin.txt === '样本不足' && /lo/.test(out.thin.cls || '')) ok('★ 样本不足的 A股 显示「样本不足」占位');
    else bad('样本不足占位异常 ' + JSON.stringify(out.thin));

    if (out.failCalls === 1 && out.failLocked === false && out.callsInCooldown === 1 &&
      out.retryCalls === 2 && out.retryHist === true && /分位\s*\d+/.test(out.retryText || ''))
      ok('★ 取数失败不锁死：冷却内不重发，冷却过后重试成功 → ' + out.retryText);
    else bad('重试链路异常 ' + JSON.stringify({ f: out.failCalls, locked: out.failLocked, cd: out.callsInCooldown, r: out.retryCalls, hist: out.retryHist, txt: out.retryText }));
  }

  const dir = path.join(PROJ, 'shots', 'yieldpct');
  fs.mkdirSync(dir, { recursive: true });
  const shoot = async (step, name) => {
    await browser.send('Runtime.evaluate', { expression: step, returnByValue: true }, sessionId);
    await sleep(650);
    const shot = await browser.send('Page.captureScreenshot', {captureBeyondViewport:false}, sessionId);
    const data = shot && shot.data;
    if (data) { fs.writeFileSync(path.join(dir, name + '.png'), Buffer.from(data, 'base64')); console.log('  📸 shots/yieldpct/' + name + '.png'); }
  };
  await shoot("XJ.store.setUI({ tab: 'watchlist', subPage: null });", 'watchlist');
  await shoot("document.querySelector('.wl-sortbtn[data-f=\"pct\"]').click();", 'watchlist-pct');
  await shoot("document.querySelector('.wl-sortbtn[data-f=\"yld\"]').click();", 'watchlist-yld');
  await shoot("document.querySelector('.wl-row[data-sym=\"sh601398\"]').click();", 'symbol');
  await shoot("XJ.app.openSymbolPage('hk00700');", 'symbol-hk');
  await shoot("XJ.store.setUI({ tab: 'overview', subPage: null });", 'overview1');
  await shoot("document.querySelector('.hc-grid') && document.querySelector('.hc-grid').scrollIntoView({block:'center',behavior:'instant'});", 'overview');

  browser.close();
} catch (e) {
  bad('异常: ' + (e && e.message ? e.message : String(e)));
} finally {
  try { chrome.kill(); } catch (e) {}
}

console.log(fail ? '\n[yieldpct] 失败 ' + fail + ' 项 ✗' : '\n[yieldpct] 全部通过 ✓');
process.exit(fail ? 1 : 0);











