/* 持仓页 CDP 验收：分红覆盖、工具栏操作、独立试算、卡片配色和总分红。
 * 用法： node tools/shoot-overview.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.join(ROOT, '..');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const SRC = path.join(PROJ, 'dist', '自由.html');
const PORT = 9347;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* 种子：两条生存 + 一条品质，年分红 8000（月均 666.67）→
   生存年支出 (600+900)×12 = 18000 无法全亮 → 品质项必须全灰（分红不流向品质）。 */
const seed = {
  version: 6, createdAt: '2026-01-01T00:00:00Z',
  accounts: [{ accountId: 'acc_1', name: '主账户', type: 'BROKER', sortOrder: 1, createdAt: '2026-01-01T00:00:00Z' }],
  symbols: {}, transactions: [], plans: {}, received: [],
  expenses: [
    { expenseId: 'e1', key: 'MEALS', label: '三餐', icon: '🍱', monthlyAmount: 600, enabled: true, sortOrder: 1, category: 'essential' },
    { expenseId: 'e2', key: 'MORTGAGE', label: '房贷', icon: '🏠', monthlyAmount: 900, enabled: true, sortOrder: 2, category: 'essential' },
    { expenseId: 'e3', key: 'TRAVEL', label: '旅行', icon: '✈️', monthlyAmount: 400, enabled: true, sortOrder: 3, category: 'quality' },
  ],
  projection: { configId: 'proj_default', monthlyInvest: 5000, years: 10, reinvestRatio: 1, divGrowthRate: 0, startAssets: null },
  settings: { id: 'app_settings', quoteRefreshMs: 60000, defaultAccountId: 'acc_1', onboarded: true },
  quoteCache: {},
  priceHistory: {},
};
[['sh600036', 40]].forEach(([sym, price]) => {
  const qty = 2000;
  seed.symbols[sym] = { symbol: sym, code: sym.slice(2), market: 'sh', name: '招商银行', type: 'STOCK', dividendBasis: { type: 'years', value: 1 } };
  seed.quoteCache[sym] = { symbol: sym, name: '招商银行', code: sym.slice(2), price, prevClose: price - 0.2, changePct: 0.5, quoteTime: '20260910150000' };
  seed.transactions.push({ txId: 'tx_' + sym, accountId: 'acc_1', symbol: sym, action: 'BUY', date: '2024-01-10', quantity: qty, price: price * 0.9, fee: 5, note: '', createdAt: '2024-01-10T00:00:00Z' });
  seed.plans[sym + '_2025-12-31'] = {
    planId: sym + '_2025-12-31', symbol: sym, securityCode: sym.slice(2), securityName: '',
    reportDate: '2025-12-31', reportType: '年报', pretaxBonusPer10: 20, afterTaxPer10: null,
    implPlanProfile: '10派20元', planNoticeDate: null, noticeDate: null,
    equityRecordDate: '2026-06-01', exDividendDate: '2026-06-02', assignProgress: '实施分配',
    progressRank: 100, isImplemented: true, dividendRatio: null, fetchedAt: '2026-09-01T00:00:00Z',
  };
});

const PROBE = `(async () => {
  var sleep = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
  var out = {};
  var XJ = window.XJ;
  if (!(XJ && XJ.store && XJ.store.state)) { out.fatal = '未启动'; return out; }

  XJ.store.init(XJ.model.fromImport(JSON.parse(JSON.stringify(SEED_JSON))));
  XJ.store.ui.accountId = XJ.calc.ALL;
  XJ.store.setUI({ tab: 'overview', subPage: null });
  await sleep(400);

  // 用真实计时器驱动固定时钟：验收局部更新、午夜归零、前后台和账户隔离。
  var realNow = Date.now;
  try {
    var clockNow = Date.parse('2026-12-03T12:00:00+08:00');
    Date.now = function () { return clockNow; };
    XJ.views.overview.bind();
    var number = document.getElementById('earning-number');
    var card = document.querySelector('.earnings-card');
    var annual = XJ.calc.summary(XJ.store.state, XJ.store.acc()).totalPredicted;
    var amount = function () { return Number(number.textContent.replace(/,/g, '')); };
    var expected = function (seconds) { return Number((annual / 365 / 86400 * seconds).toFixed(4)); };
    var initial = amount();
    var totalNumber = document.getElementById('earning-total-number');
    var totalAmount = function () { return Number(totalNumber.textContent.replace(/,/g, '')); };
    var initialTotal = totalAmount();
    var totalExpected = function () { return Number((annual / 365 / 86400000 * (clockNow - Date.parse('2024-01-10T00:00:00+08:00'))).toFixed(4)); };
    var initialTotalExpected = totalExpected();
    var input = document.getElementById('holding-search');
    input.focus(); input.value = '招商'; input.setSelectionRange(1, 2);
    clockNow += 1000;
    await sleep(1750);
    out.earnings = {
      startsAtNow: initial === expected(43200),
      cumulativeStart: initialTotal === initialTotalExpected,
      cumulativeTicks: totalAmount() === totalExpected() && totalAmount() > initialTotal,
      cumulativeFraction: !!totalNumber.querySelector('.earning-fraction'),
      sideBySide: totalNumber.getBoundingClientRect().left > number.getBoundingClientRect().right,
      ticks: amount() === expected(43201) && amount() > initial,
      localOnly: number === document.getElementById('earning-number') && input === document.activeElement && input.selectionStart === 1,
      topCard: !!(card.compareDocumentPosition(document.querySelector('.overview-hero')) & Node.DOCUMENT_POSITION_FOLLOWING),
      fraction: !!number.querySelector('.earning-fraction')
    };
    var paceBtn = document.querySelector('.earning-pace');
    var paceDayVal = annual / 365;
    var paceHourVal = paceDayVal / 24;
    var paceFmt = function (v) { return '¥' + XJ.util.money(v, (v > 0 && v < 0.01) ? 4 : 2); };
    out.earnings.paceDay = !!(paceBtn && paceBtn.getAttribute('data-unit') === 'day' &&
      paceBtn.querySelector('.ep-label').textContent === '日收入' &&
      paceBtn.querySelector('.ep-val').textContent === paceFmt(paceDayVal));
    var numBeforePace = document.getElementById('earning-number');
    if (paceBtn) paceBtn.click();
    out.earnings.paceHour = !!(paceBtn && paceBtn.getAttribute('data-unit') === 'hour' &&
      paceBtn.classList.contains('is-hour') &&
      paceBtn.querySelector('.ep-label').textContent === '时收入' &&
      paceBtn.querySelector('.ep-val').textContent === paceFmt(paceHourVal) &&
      numBeforePace === document.getElementById('earning-number'));
    if (paceBtn) paceBtn.click();
    out.earnings.paceBackDay = !!(paceBtn && paceBtn.getAttribute('data-unit') === 'day' &&
      !paceBtn.classList.contains('is-hour') &&
      paceBtn.querySelector('.ep-label').textContent === '日收入');
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
    clockNow += 10000;
    var frozen = amount();
    var frozenTotal = totalAmount();
    await sleep(1100);
    out.earnings.backgroundPaused = amount() === frozen;
    out.earnings.totalBackgroundPaused = totalAmount() === frozenTotal;
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    document.dispatchEvent(new Event('visibilitychange'));
    out.earnings.foreground = amount() === expected(43211);
    out.earnings.totalForeground = totalAmount() === totalExpected();
    clockNow = Date.parse('2026-12-04T00:00:00+08:00');
    await sleep(1750);
    out.earnings.midnight = amount() === 0 && !!number.querySelector('.earning-fraction');
    out.earnings.totalMidnight = totalAmount() === totalExpected() && totalAmount() > initialTotal;
    XJ.store.state.accounts.push({accountId:'clock-empty',name:'空账户',type:'BROKER',sortOrder:2});
    input.blur();
    XJ.store.setUI({accountId:'clock-empty'});
    out.earnings.account = document.getElementById('earning-number').textContent === '0.0000';
    out.earnings.totalAccount = document.getElementById('earning-total-number').textContent === '0.0000';
    clockNow += 5000;
    await sleep(1100);
    out.earnings.zero = document.getElementById('earning-number').textContent === '0.0000';
    var oldNode = document.getElementById('earning-number');
    XJ.store.setUI({tab:'calendar'});
    clockNow += 5000;
    await sleep(1100);
    out.earnings.leave = !document.getElementById('earning-number') && oldNode.textContent === '0.0000';
    XJ.store.setUI({tab:'overview',accountId:XJ.calc.ALL});
    var savedSummary = XJ.calc.summary;
    try {
      XJ.calc.summary = function () { var s = savedSummary.apply(this, arguments); s.missingFx = true; return s; };
      XJ.store.setUI({tab:'overview'});
      out.earnings.missingFx = document.getElementById('earning-number').textContent === '—' &&
        document.querySelector('.earning-pace .ep-val').textContent === '—' &&
        document.querySelector('.earning-note').textContent.includes('汇率');
    } finally { XJ.calc.summary = savedSummary; }
  } finally {
    try { localStorage.removeItem('xj.clock.pace'); } catch (e) {}
    Date.now = realNow;
    delete document.hidden;
    XJ.store.init(XJ.model.fromImport(JSON.parse(JSON.stringify(SEED_JSON))));
    XJ.store.setUI({tab:'overview',subPage:null,accountId:XJ.calc.ALL,holdingQuery:''});
  }

  // 展开/收起必须沿用所选收益口径；长说明默认收起，风险提示不隐藏。
  XJ.store.state.priceHistory.sh600036 = {points: [['2024-01-10',40], ['2024-01-11',44]]};
  XJ.store.state.transactions.push({txId:'curve-add',accountId:'acc_1',symbol:'sh600036',action:'BUY',date:'2024-01-11',quantity:1000,price:44,fee:0,createdAt:'2024-01-11T00:00:00Z'});
  XJ.store.revision++;
  XJ.store.ui.nwRange = 'all';
  XJ.store.ui.nwMetric = 'ret';
  XJ.store.ui.nwCollapsed = false;
  var host0 = document.createElement('div');
  host0.innerHTML = XJ.views.networth.render('');
  var expanded0 = host0.querySelector('.nw-amount').textContent;
  var details0 = host0.querySelector('.nw-method');
  if (!details0 || details0.open || !details0.querySelector('li')) throw new Error('图表口径未默认收起');
  if (host0.querySelector('.nw-retmodes') || host0.querySelector('.nw-modes')) throw new Error('仍存在收益率口径切换或K线切换');
  XJ.store.ui.nwCollapsed = true;
  host0.innerHTML = XJ.views.networth.render('');
  var mini0 = host0.querySelector('.nw-mini-v').textContent;
  if (mini0 !== expanded0) throw new Error('twr 收起后收益率口径改变: ' + mini0 + '/' + expanded0);
  out.networthSummary = { twr: mini0 };
  // 隔夜跳空 + 无分时持仓：市值必须完整，收益不能从开盘价归零。
  XJ.store.state.symbols.sh601398 = {symbol:'sh601398',name:'工商银行',costMethod:'weighted'};
  XJ.store.state.transactions.push({txId:'pending-stock',accountId:'acc_1',symbol:'sh601398',action:'BUY',date:'2024-01-10',quantity:100,price:10,fee:0,createdAt:'2024-01-10T00:00:00Z'});
  XJ.store.state.quoteCache.sh601398 = {price:10,prevClose:10};
  XJ.store.state.quoteCache.sh600036 = {price:42,prevClose:40};
  XJ.store.revision++;
  var originalIntraday = XJ.store.intradayFor;
  var originalCompare = XJ.chart.renderCompare;
  var plotted;
  XJ.store.intradayFor = function() { return {sh600036:{points:[{t:'09:30',p:41},{t:'09:31',p:42}]}}; };
  XJ.chart.renderCompare = function(points, opts) { plotted = points; return originalCompare(points, opts); };
  XJ.store.ui.nwRange = 'today';
  ['mv', 'nw', 'ret'].forEach(function(metric) {
    XJ.store.ui.nwMetric = metric;
    XJ.store.ui.nwCollapsed = false;
    var host = document.createElement('div');
    host.innerHTML = XJ.views.networth.render('');
    var expanded = host.querySelector('.nw-amount').textContent;
    var line = plotted.filter(function(item) { return item.key === metric; })[0].points;
    var expected = metric === 'mv' ? [124000,127000] : metric === 'nw' ? [3000,6000] : [2.48,4.96];
    if (line[0].pct !== expected[0] || line[1].pct !== expected[1]) throw new Error(metric + ' 分时手算不一致 ' + JSON.stringify(line));
    if (host.querySelector('.note-line').textContent.indexOf('按昨收估值保留') < 0) throw new Error('分时缺口未提示');
    XJ.store.ui.nwCollapsed = true;
    host.innerHTML = XJ.views.networth.render('');
    if (host.querySelector('.nw-mini-v').textContent !== expanded) throw new Error(metric + ' 当日收起后变成日线数值');
  });
  XJ.store.intradayFor = function() { return {
    sh600036:{points:[{t:'09:30',p:41},{t:'09:31',p:42}]},
    sh601398:{points:[{t:'09:31',p:10},{t:'09:32',p:11}]}
  }; };
  XJ.store.ui.nwMetric = 'mv';
  XJ.store.ui.nwCollapsed = false;
  XJ.views.networth.render('');
  if (plotted[0].points.map(function(p){return p.pct;}).join(',') !== '124000,127000,127100') throw new Error('错峰开盘造成市值跳变');
  XJ.store.ui.nwCollapsed = true;
  XJ.store.intradayFor = function() {return {};};
  if (XJ.views.networth.render('').indexOf('暂无分时数据') < 0) throw new Error('无分时误显示历史收益');
  XJ.store.intradayFor = originalIntraday;
  XJ.chart.renderCompare = originalCompare;
  out.intradayCurves = true;

  XJ.store.init(XJ.model.fromImport(JSON.parse(JSON.stringify(SEED_JSON))));
  XJ.store.ui.accountId = XJ.calc.ALL;
  XJ.store.setUI({ tab: 'overview', subPage: null });
  await sleep(400);

  var body = document.getElementById('view-body');
  out.coverRemoved = !document.querySelector('.cover-head, .cover-cat, .cover-icons') &&
    (body.textContent || '').indexOf('分红覆盖') < 0;

  var embNw = document.querySelector('.overview-hero .nw-card.is-embedded');
  var embBtn = embNw ? embNw.querySelector('[data-act="toggleNw"]') : null;
  out.nwEmbedded = {
    insideHero: !!embNw,
    noStandaloneCard: !document.querySelector('.card.nw-card'),
    collapsedInit: !!(embNw && embNw.classList.contains('collapsed')),
  };
  if (embBtn) {
    embBtn.click();
    await sleep(160);
    out.nwEmbedded.expanded = !!document.querySelector('.overview-hero .nw-card.is-embedded .nw-metrics');
    var embBtn2 = document.querySelector('.overview-hero .nw-card.is-embedded [data-act="toggleNw"]');
    if (embBtn2) { embBtn2.click(); await sleep(140); }
    out.nwEmbedded.recollapsed = !!document.querySelector('.overview-hero .nw-card.is-embedded.collapsed .nw-mini');
  }

  /* ---- 隐私模式 & 命令面板 (Ctrl+K) & 回到顶部 ---- */
  var privBtn = document.querySelector('[data-act="togglePrivacy"]');
  var privOk = false;
  if (privBtn) {
    privBtn.click();
    var pOn = document.documentElement.getAttribute('data-privacy') === '1';
    var privBtn2 = document.querySelector('[data-act="togglePrivacy"]');
    if (privBtn2) privBtn2.click();
    var pOff = !document.documentElement.getAttribute('data-privacy');
    privOk = pOn && pOff;
  }
  var cmdkOk = false;
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true }));
  await sleep(60);
  var cmdkInp = document.getElementById('cmdk-input');
  if (cmdkInp) {
    cmdkInp.value = '招商';
    cmdkInp.dispatchEvent(new Event('input', { bubbles: true }));
    var hasCmb = !!document.querySelector('.cmdk-item');
    cmdkInp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    cmdkOk = hasCmb && !document.querySelector('.cmdk-mask');
  }
  out.uxEnhancements = {
    privacyToggle: privOk,
    cmdPalette: cmdkOk,
    backToTop: !!document.getElementById('back-to-top'),
    noAiStrip: !document.querySelector('.sx-ai-strip'),
    footNote: !!document.querySelector('.overview-foot-note'),
  };

  /* ---- 持仓页 星系 ↔ 列表 视图切换 ---- */
  var listBtn = document.querySelector('[data-act="setHoldView"][data-v="list"]');
  var holdViewToggleOk = false;
  if (listBtn) {
    listBtn.click();
    await sleep(100);
    var inList = !!document.querySelector('.hold-list .hold-card');
    var galBtn = document.querySelector('[data-act="setHoldView"][data-v="galaxy"]');
    if (galBtn) galBtn.click();
    await sleep(100);
    holdViewToggleOk = inList && !!document.querySelector('.hold-galaxy .gx-node');
    try { localStorage.removeItem('ziyou.holdView'); } catch (e) {}
  }
  out.uxEnhancements.holdViewToggle = holdViewToggleOk;

  /* ---- 持仓卡价格行：点开星体后检查预览卡主位涨跌% / 次位现价 / 价差已删除 ---- */
  var holdNode = document.querySelector('.hold-galaxy .gx-node[data-symbol="sh600036"]') || document.querySelector('.hold-galaxy .gx-node');
  if (holdNode) { holdNode.click(); await sleep(120); }
  var pxRow = document.querySelector('.hc-intra');
  var pxChg = document.querySelector('.hc-px .chg-lg');
  var pxb = document.querySelector('.hc-px b');
  var cs = pxChg ? getComputedStyle(pxChg) : null;
  var csb = pxb ? getComputedStyle(pxb) : null;
  out.price = {
    rowExists: !!pxRow,
    chgText: pxChg ? pxChg.textContent : null,
    chgFontSize: cs ? parseFloat(cs.fontSize) : null,
    chgBg: cs ? cs.backgroundColor : null,
    pxText: pxb ? pxb.textContent : null,
    pxFontSize: csb ? parseFloat(csb.fontSize) : null,
    pxColor: csb ? csb.color : null,
    pxAmtGone: !document.querySelector('[data-anim-key$=":pxamt"]'),
    codeBadgeGone: !document.querySelector('.hc-code .chg'),
    codeText: (document.querySelector('.hc-code') || {}).textContent,
  };

  var forecastToggle = document.querySelector('[data-act="toggleOverviewForecast"]');
  var add = document.querySelector('[data-act="toggleFloat"]');
  out.layout = {
    toolbarAdd: !!(add && add.closest('.topbar')),
    noOverlay: !document.querySelector('.float-mask, .slogan-hero'),
    forecastClosed: !!forecastToggle && forecastToggle.getAttribute('aria-expanded') === 'false',
  };
  if (forecastToggle) {
    forecastToggle.click();
    out.layout.forecastOpened = !!document.querySelector('.forecast-card .hd-forecast');
  }

  var calc = XJ.calc;
  var before = XJ.store.state.received;
  var today = XJ.util.today();
  XJ.store.state.received = [{ accountId: 'acc_1', symbol: 'sh600036', source: 'AUTO',
    amount: 234.56, exDividendDate: today }];
  XJ.store.setUI({ accountId: 'acc_1', divsumRange: 'year' });
  var collapsed = XJ.store.state.settings.heroCollapsed;
  XJ.store.state.settings.heroCollapsed = true;
  XJ.store.notify();
  var daily = document.querySelector('.hd-daily-amount');
  var receipts = document.querySelector('.hd-receipts');
  var receiptAmount = document.querySelector('.hd-receipts-amount');
  var expected = XJ.util.moneySign(calc.summary(XJ.store.state, 'acc_1').totalPredicted / 365, 2);
  out.dividends = {
    daily: !!daily && daily.textContent === expected && daily.getClientRects().length > 0,
    received: !!receiptAmount && receiptAmount.textContent === '¥234.56' && receiptAmount.getClientRects().length > 0,
    estimated: !!receipts && receipts.textContent.includes('含公告税前估算，实际到账待核对'),
    oldLabelGone: !document.querySelector('.overview-hero').textContent.includes('今年确认实收'),
  };
  if (receipts) receipts.click();
  out.dividends.detail = XJ.store.ui.subPage === 'divsummary' && XJ.store.ui.divsumRange === 'all' &&
    XJ.store.acc() === 'acc_1' && document.querySelector('.ds-total').textContent === '¥234.56';
  XJ.store.state.received = Array.from({length:8}, function(_,i) {return {
    recId:'many-'+i,accountId:'acc_1',symbol:'sh600036',source:'MANUAL',amount:10,
    exDividendDate: (2018+i)+'-01-02'
  };});
  XJ.store.setUI({divsumRange:'all',divsumOpen:'sh600036'});
  await sleep(120);
  var detailRows = Array.from(document.querySelectorAll('.ds-rec'));
  if (detailRows.filter(function(r){return r.checkVisibility();}).length !== 5) throw new Error('分红明细未只显示最近5笔: '+detailRows.length+'/'+detailRows.filter(function(r){return r.checkVisibility();}).length);
  if (detailRows[0].querySelector('.ds-rec-d').textContent !== '2025-01-02') throw new Error('分红日期缺少年份或顺序错误');
  if (!detailRows[0].textContent.includes('主账户') || !detailRows[0].textContent.includes('按登记金额汇总')) throw new Error('分红账户/手动金额口径缺失');
  var more = document.querySelector('.ds-more');
  if (!more || more.open || !more.textContent.includes('展开其余 3 笔')) throw new Error('分红展开入口异常');
  more.querySelector('summary').click();
  if (!more.open || detailRows.filter(function(r){return r.checkVisibility();}).length !== 8) throw new Error('分红记录未完整展开');
  more.querySelector('summary').click();
  if (more.open || document.querySelector('.ds-total').textContent !== '¥80.00') throw new Error('折叠改变了分红合计');
  var yearsMore = document.querySelector('.ds-years-more');
  if (!yearsMore || Array.from(document.querySelectorAll('.ds-year')).filter(function(r){return r.checkVisibility();}).length !== 5) throw new Error('年度记录未折叠');
  yearsMore.querySelector('summary').click();
  if (Array.from(document.querySelectorAll('.ds-year')).filter(function(r){return r.checkVisibility();}).length !== 8) throw new Error('历史年份未完整展开');
  XJ.store.state.received = before;
  XJ.store.state.settings.heroCollapsed = collapsed;
  XJ.store.setUI({ subPage: null, accountId: calc.ALL });

  /* 顶部预计年度分红卡片：主题自适应（与相邻卡片同底色，不含 .hero-dark）+ 点缀色切换 */
  var rgbNums = function (s) {
    var m = String(s || '').match(/rgba?\\(([^)]+)\\)/);
    return m ? m[1].split(',').slice(0, 3).map(function (v) { return parseFloat(v); }) : [];
  };
  var isLightRgb = function (s) { var n = rgbNums(s); return n.length === 3 && n[0] > 240 && n[1] > 240 && n[2] > 240; };
  XJ.store.commit(function (s) { s.settings.theme = 'light'; });
  document.documentElement.setAttribute('data-theme', 'light');
  await sleep(160);
  var heroL = document.querySelector('.overview-hero');
  var earnL = document.querySelector('.earnings-card');
  var amtL = document.querySelector('.overview-hero .hd-amount');
  out.heroLight = {
    exists: !!heroL,
    noHeroDark: !!(heroL && !heroL.classList.contains('hero-dark')),
    dataHero: heroL ? heroL.getAttribute('data-hero') : null,
    amountColor: amtL ? getComputedStyle(amtL).color : null,
    sameBgAsEarn: !!(heroL && earnL && getComputedStyle(heroL).backgroundColor === getComputedStyle(earnL).backgroundColor),
    isLightBg: !!(heroL && isLightRgb(getComputedStyle(heroL).backgroundColor)),
  };

  XJ.store.commit(function (s) { s.settings.theme = 'dark'; });
  document.documentElement.setAttribute('data-theme', 'dark');
  await sleep(160);
  var hero = document.querySelector('.overview-hero');
  var earnD = document.querySelector('.earnings-card');
  var amt = document.querySelector('.overview-hero .hd-amount');
  out.hero = {
    exists: !!hero,
    noHeroDark: !!(hero && !hero.classList.contains('hero-dark')),
    dataHero: hero ? hero.getAttribute('data-hero') : null,
    amountColor: amt ? getComputedStyle(amt).color : null,
    sameBgAsEarn: !!(hero && earnD && getComputedStyle(hero).backgroundColor === getComputedStyle(earnD).backgroundColor),
    bgImage: hero ? getComputedStyle(hero).backgroundImage.slice(0, 80) : null,
  };
  /* 打开「设置指标」弹层 → 色板 → 切晴空蔚蓝（navy） */
  var ms = document.querySelector('[data-act="openMetricSettings"]');
  if (ms) { ms.click(); await sleep(320); }
  var sw = Array.prototype.slice.call(document.querySelectorAll('.hero-swatch'));
  out.swatches = { count: sw.length, labels: sw.map(function (s) { return s.textContent.trim(); }),
    active: (document.querySelector('.hero-swatch.active') || {}).getAttribute
      ? document.querySelector('.hero-swatch.active').getAttribute('data-v') : null };
  var navy = document.querySelector('.hero-swatch[data-v="navy"]');
  if (navy) { navy.click(); await sleep(360); }
  var hero2 = document.querySelector('.overview-hero');
  var amt2 = document.querySelector('.overview-hero .hd-amount');
  var darkNavyRes = {
    dataHero: hero2 ? hero2.getAttribute('data-hero') : null,
    amountColor: amt2 ? getComputedStyle(amt2).color : null,
    bgImage: hero2 ? getComputedStyle(hero2).backgroundImage.slice(0, 80) : null,
    persisted: XJ.store.state.settings.heroColor,
    sheetClosed: !document.querySelector('.sheet'),
  };
  /* 切回浅色验证 navy 点缀色下底色依然保持浅色 */
  XJ.store.commit(function (s) { s.settings.theme = 'light'; });
  document.documentElement.setAttribute('data-theme', 'light');
  await sleep(140);
  var hero2L = document.querySelector('.overview-hero');
  darkNavyRes.lightBgKept = !!(hero2L && isLightRgb(getComputedStyle(hero2L).backgroundColor));
  out.heroAfter = darkNavyRes;
  XJ.store.commit(function (s) { s.settings.theme = 'dark'; });
  document.documentElement.setAttribute('data-theme', 'dark');
  var assert = function (value, message) { if (!value) throw Error(message); };
  var S = XJ.store;
  S.setUI({ tab: 'overview', subPage: null, marketFilter: 'all' });
  var input = document.getElementById('holding-search');
  function searchFor(value) {
    input = document.getElementById('holding-search');
    input.focus();
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    assert(document.activeElement === input, '持仓搜索丢失焦点');
  }
  searchFor('招商');
  assert(document.querySelectorAll('#holding-results .gx-node').length === 1 &&
    document.querySelectorAll('#holding-results .hc-main').length === 1, '中文名称搜索失败');
  searchFor('SH600036');
  assert(document.querySelectorAll('#holding-results .gx-node').length === 1 &&
    document.querySelectorAll('#holding-results .hc-main').length === 1, '代码搜索失败');
  searchFor('无匹配 <test>');
  assert(document.querySelectorAll('#holding-results .gx-node').length === 0 &&
    document.getElementById('holding-results').textContent.includes('没有找到'), '搜索空态失败');
  document.querySelector('.holding-search button').click();
  assert(!S.ui.holdingQuery && document.querySelector('#holding-results .hc-main'), '清除搜索失败');
  searchFor('600');
  input.setSelectionRange(1, 1);
  S.setUI({ sortMode: 'marketValue' });
  input = document.getElementById('holding-search');
  assert(document.activeElement === input && input.selectionStart === 1 && input.value === '600', '刷新后光标或查询丢失');
  input.dispatchEvent(new CompositionEvent('compositionstart', {bubbles:true}));
  S.setUI({ sortMode: 'dividend' });
  assert(input === document.getElementById('holding-search'), '输入法组合过程中替换了输入框');
  input.value = '招商';
  input.dispatchEvent(new CompositionEvent('compositionend', {bubbles:true}));
  assert(S.ui.holdingQuery === '招商' && document.querySelectorAll('#holding-results .hc-main').length === 1, '输入法结束搜索失败');
  S.setUI({ marketFilter: 'us' });
  assert(!document.querySelector('#holding-results .hc-main'), '搜索忽略市场筛选');
  S.setUI({ marketFilter: 'all' });
  document.querySelector('.holding-search button').click();
  S.commit(function(state) {
    var p = Object.values(state.plans)[0];
    p.equityRecordDate = XJ.util.today();
    p.exDividendDate = XJ.util.today();
    p.payoutDate = XJ.util.today();
    p.source = 'fund';
  });
  assert(!document.querySelector('.recent-div, .recent-event'), '持仓页仍存在近期分红模块');
  /* 资产走势曲线触摸防误触：竖向滑页不抢手势/不弹数据；横向拖或长按才激活；鼠标立即生效 */
  S.commit(function (state) {
    state.priceHistory.sh600036 = { points: [['2024-01-10', 38], ['2024-01-11', 40], ['2024-01-12', 42]] };
  });
  S.setUI({ nwRange: 'all', nwMetric: 'ret', nwCollapsed: false });
  await sleep(160);
  var cmpSvg = document.querySelector('svg[data-chart="cmp"]');
  assert(cmpSvg, '未找到资产走势曲线 SVG');
  assert(getComputedStyle(cmpSvg).touchAction === 'pan-y', '资产走势曲线 touch-action 应为 pan-y: ' + getComputedStyle(cmpSvg).touchAction);
  function pe(type, x, y, el, ptype, pid) {
    var ev = new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: pid, isPrimary: true, pointerType: ptype });
    el.dispatchEvent(ev);
    return ev.defaultPrevented;
  }
  function cmpVisible() {
    var mk = cmpSvg.querySelector('.xjc-cmpmarker');
    return !!(mk && mk.style.display !== 'none');
  }
  XJ.chart.hideAll();
  var cr = cmpSvg.getBoundingClientRect();
  var cx = cr.left + cr.width * 0.5, cy = cr.top + cr.height * 0.5;
  /* 轻触不弹气泡且不拦截默认事件 */
  assert(!pe('pointerdown', cx, cy, cmpSvg, 'touch', 11), 'touch pointerdown 不应拦截滚动');
  assert(!cmpVisible(), 'touch 轻触瞬间不应弹出读数');
  await sleep(40);
  pe('pointerup', cx, cy, cmpSvg, 'touch', 11);
  assert(!cmpVisible(), 'touch 短按抬起后不应弹出读数');
  /* 竖向滑动让给页面滚动 */
  assert(!pe('pointerdown', cx, cy, cmpSvg, 'touch', 12), 'touch 竖滑 down 不应拦截');
  assert(!pe('pointermove', cx + 2, cy + 24, cmpSvg, 'touch', 12), 'touch 竖滑 move 不应拦截');
  pe('pointerup', cx + 2, cy + 24, cmpSvg, 'touch', 12);
  assert(!cmpVisible(), 'touch 竖滑不应弹出读数');
  /* 横向拖动激活读数 */
  pe('pointerdown', cx, cy, cmpSvg, 'touch', 13);
  pe('pointermove', cx + 24, cy + 2, cmpSvg, 'touch', 13);
  assert(cmpVisible(), 'touch 横向拖动应显示读数');
  pe('pointerup', cx + 24, cy + 2, cmpSvg, 'touch', 13);
  XJ.chart.hideAll();
  /* 长按 240ms 激活读数 */
  pe('pointerdown', cx, cy, cmpSvg, 'touch', 14);
  assert(!cmpVisible(), 'touch 长按未达阈值前不应显示读数');
  await sleep(280);
  assert(cmpVisible(), 'touch 长按应显示读数');
  pe('pointerup', cx, cy, cmpSvg, 'touch', 14);
  XJ.chart.hideAll();
  /* 鼠标点击立即显示 */
  pe('pointerdown', cx, cy, cmpSvg, 'mouse', 15);
  assert(cmpVisible(), 'mouse pointerdown 应立即显示读数');
  pe('pointerup', cx, cy, cmpSvg, 'mouse', 15);
  XJ.chart.hideAll();
  S.setUI({ nwCollapsed: true });
  await sleep(150);
  document.querySelector('.tab[data-tab="calendar"]').click();
  await sleep(100);
  document.querySelector('.tab[data-tab="overview"]').click();
  await sleep(150);
  assert(document.documentElement.scrollWidth <= innerWidth, '手机页面横向溢出');
  document.activeElement.blur();
  var stock = document.querySelector('.hc-main');
  if (!stock) {
    var gn0 = document.querySelector('.hold-galaxy .gx-node');
    if (gn0) { gn0.click(); await sleep(120); }
    stock = document.querySelector('.hc-main');
  }
  stock.scrollIntoView({block:'center'});
  await sleep(100);
  var listY = window.scrollY;
  var listTop = stock.getBoundingClientRect().top;
  assert(listY > 50, '测试列表未滚动');
  stock.click();
  await sleep(200);
  assert(S.ui.subPage === 'symbol' && window.scrollY === 0, '个股详情未从顶部打开');
  document.querySelector('[data-act="closeSubPage"]').click();
  await sleep(300);
  assert(!S.ui.subPage && Math.abs(document.querySelector('.hc-main').getBoundingClientRect().top - listTop) < 12, '返回持仓时丢失滚动位置：' + window.scrollY + '/' + listY);
  document.querySelector('.hc-main').click();
  await sleep(200);
  window.scrollTo(0, 350);
  await sleep(100);
  var detailY = window.scrollY;
  history.back();
  await sleep(300);
  assert(!S.ui.subPage && Math.abs(document.querySelector('.hc-main').getBoundingClientRect().top - listTop) < 12, '浏览器返回丢失持仓位置');
  history.forward();
  await sleep(300);
  assert(S.ui.subPage === 'symbol' && Math.abs(window.scrollY - detailY) < 12, '浏览器前进未恢复详情页位置');
  history.back();
  await sleep(300);
  document.querySelector('.tab[data-tab="watchlist"]').click();
  await sleep(150);
  document.querySelector('[data-act="openWlGroups"]').click();
  document.querySelector('[data-act="openWlManage"]').click();
  await sleep(150);
  assert(document.querySelector('.sheet') && XJ.ui.sheetHistId() === 'wlManage', '自选管理弹层未打开');
  history.back();
  await sleep(250);
  assert(!document.querySelector('.sheet') && S.ui.tab === 'watchlist' && !S.ui.subPage, '关闭弹层时错误返回上一页');
  document.querySelector('.tab[data-tab="overview"]').click();
  await sleep(150);
  var now = XJ.util.today(), ym = now.slice(0, 7), year = Number(now.slice(0, 4)), month = Number(now.slice(5, 7));
  S.commit(function(state) {
    var p = Object.values(state.plans)[0];
    p.equityRecordDate = ym + '-05';
    p.exDividendDate = ym + '-06';
    p.payoutDate = ym + '-07';
    p.source = 'fund';
  });
  S.setUI({tab:'calendar',subPage:null,calView:'calendar',calYear:year,calMonth:month,selDate:null,calType:'all'});
  assert(document.querySelectorAll('.cal-day-group h3 time').length === 3, '全月事件缺少三个日期分组');
  assert(document.querySelector('.cal-day-group h3 time').textContent === ym + '-05', '全月日期排序错误');
  assert(document.querySelector('[data-act="calPrev"] svg').innerHTML.includes('14.8'), '上月箭头方向错误');
  document.querySelector('[data-act="setCalType"][data-type="payout"]').click();
  assert(document.querySelectorAll('.calendar-event').length === 1 &&
    document.querySelector('.calendar-event').getAttribute('data-type') === 'payout', '派息筛选未生效');
  assert(document.querySelectorAll('.cal-grid [data-act="selDate"]').length === 1, '月历标记未随类型更新');
  document.querySelector('.cal-grid [data-act="selDate"]').click();
  assert(S.ui.selDate === ym + '-07', '筛选后日期选择错误');
  document.querySelector('[data-act="setCalType"][data-type="register"]').click();
  assert(document.querySelector('.calendar-empty').textContent.includes('没有这类'), '筛选无结果错误提示');
  document.querySelector('.calendar-empty button').click();
  assert(S.ui.calType === 'all' && document.querySelector('.calendar-event'), '恢复全部类型失败');
  document.querySelector('[data-act="selDate"][data-date=""]').click();
  assert(document.querySelectorAll('.calendar-event').length === 3, '恢复全月失败');
  document.querySelector('[data-act="calPrev"]').click();
  document.querySelector('[data-act="calNext"]').click();
  assert(S.ui.calYear === year && S.ui.calMonth === month && S.ui.selDate === null, '跨月往返失败');
  S.commit(function(state) { delete Object.values(state.plans)[0].source; });
  assert(document.querySelector('.calendar-event[data-type="payout"]').textContent.includes('预计派息日'), '推算派息日期缺少预计标记');
  document.querySelector('.calendar-event').click();
  assert(S.ui.subPage === 'symbol', '日历分组事件无法进入个股详情');
  history.back();
  await sleep(250);
  S.commit(function(state) {
    state.received.push({recId:'calendar_test',accountId:'acc_1',symbol:'sh600036',
      exDividendDate:ym+'-07',amount:10,perShareAmount:0.005,qtyAtRecord:2000,source:'MANUAL'});
  });
  S.setUI({tab:'calendar',subPage:null,calView:'annual',annualYear:year,annualMonth:month});
  assert(document.querySelector('[data-act="openSymbol"]'), '年度分红记录未显示');
  assert(document.querySelector('[data-act="setCalView"][data-v="calendar"]'), '年度总览渲染失败');
  S.setUI({calView:'calendar',calType:'all',selDate:null});
  assert(document.documentElement.scrollWidth <= innerWidth, '日历在手机上横向溢出');
  out.calendar = true;
  (function () {
    var savedSyms = JSON.parse(JSON.stringify(S.state.symbols));
    var savedPlans = JSON.parse(JSON.stringify(S.state.plans));
    var savedTxs = JSON.parse(JSON.stringify(S.state.transactions));
    var isRedColor = function (c) {
      var parts = String(c).split('(')[1];
      if (!parts) return false;
      var nums = parts.split(')')[0].split(',').map(Number);
      return nums[0] > 200 && nums[0] > nums[1] * 2;
    };
    S.commit(function (state) {
      state.symbols.sh601088 = { symbol: 'sh601088', name: '中国神华', market: 'CN', currency: 'CNY', price: 40 };
      state.symbols.sz000858 = { symbol: 'sz000858', name: '五粮液', market: 'CN', currency: 'CNY', price: 150 };
      state.transactions.push(
        { txId: 'fc_test_tx_1', accountId: 'acc_1', symbol: 'sh601088', action: 'BUY', date: '2026-01-05', quantity: 500, price: 38, fee: 0 },
        { txId: 'fc_test_tx_2', accountId: 'acc_1', symbol: 'sz000858', action: 'BUY', date: '2026-01-05', quantity: 200, price: 140, fee: 0 }
      );
      state.plans.fc_test_plan_cmb = {
        planId: 'fc_test_plan_cmb', symbol: 'sh600036', reportDate: '2026-12-31', reportType: '年报',
        noticeDate: '2027-03-28', equityRecordDate: '2027-06-15', exDividendDate: '2027-06-16',
        payoutDate: '2027-06-16', pretaxBonusPer10: 20, assignProgress: '实施分配', implPlanProfile: '10派20元'
      };
      state.plans.fc_test_plan_sh = {
        planId: 'fc_test_plan_sh', symbol: 'sh601088', reportDate: '2026-12-31', reportType: '年报',
        noticeDate: '2027-03-28', equityRecordDate: '2027-06-17', exDividendDate: '2027-06-18',
        payoutDate: '2027-06-18', pretaxBonusPer10: 22.6, assignProgress: '实施分配', implPlanProfile: '10派22.6元'
      };
      state.plans.fc_test_plan_wly = {
        planId: 'fc_test_plan_wly', symbol: 'sz000858', reportDate: '2026-12-31', reportType: '年报',
        noticeDate: '2027-04-20', equityRecordDate: '2027-06-20', exDividendDate: '2027-06-21',
        payoutDate: '2027-06-21', pretaxBonusPer10: 46.7, assignProgress: '实施分配', implPlanProfile: '10派46.7元'
      };
    });
    S.setUI({ tab: 'calendar', subPage: null, calView: 'annual', annualYear: 2027, annualMonth: 6 });
    var segs = Array.prototype.slice.call(document.querySelectorAll('.forecast-bars [data-m="6"] .forecast-seg'));
    assert(segs.length === 3, '2027-06 堆叠柱应有 3 个公司色块，实际 ' + segs.length);
    var segColors = {};
    segs.forEach(function (el) { segColors[getComputedStyle(el).backgroundColor] = true; });
    assert(Object.keys(segColors).length === 3, '2027-06 三个公司色块颜色应互不相同');
    var legItems = Array.prototype.slice.call(document.querySelectorAll('.forecast-company-legend .fc-leg-item'));
    var legText = legItems.map(function (el) { return el.textContent; }).join('|');
    assert(legItems.length >= 3 && legText.includes('招商银行') && legText.includes('中国神华') && legText.includes('五粮液'),
      '预测公司图例缺失：' + legText);
    var fcTotalColor = getComputedStyle(document.querySelector('.annual-forecast-total')).color;
    var fcHeadColor = getComputedStyle(document.querySelector('.annual-forecast-heading strong')).color;
    assert(isRedColor(fcTotalColor), '2027 预计到账总额应为红色：' + fcTotalColor);
    assert(isRedColor(fcHeadColor), '2027 月度预计到账应为红色：' + fcHeadColor);
    assert(document.documentElement.scrollWidth <= innerWidth, '2027 预测总览在手机上横向溢出');
    S.commit(function (state) {
      state.symbols = savedSyms;
      state.plans = savedPlans;
      state.transactions = savedTxs;
    });
    S.setUI({ calView: 'calendar', calType: 'all', selDate: null });
    out.forecastStacked = true;
  })();
  S.setUI({tab:'overview',subPage:null});
  document.querySelector('.overview-holdings-head [data-act="openAddHolding"]').click();
  document.querySelector('.sheet [data-act="pickMarket"][data-key="custom"]').click();
  var query = document.querySelector('.sheet [data-k="query"]');
  query.value = 'sh600036'; query.dispatchEvent(new Event('input', {bubbles:true}));
  var field = function(key) { return document.querySelector('.sheet [data-k="' + key + '"]'); };
  field('quantity').value = '1200';
  field('price').value = '10.25';
  field('fee').value = '2.50';
  field('date').value = '2025-04-02';
  field('accountId').value = 'acc_1';
  field('negativeCost').checked = true;
  document.querySelector('.sheet [data-act="pickCostMethod"][data-key="weighted"]').click();
  assert(field('quantity').value === '1200' && field('price').value === '10.25' &&
    field('fee').value === '2.50' && field('date').value === '2025-04-02' && field('negativeCost').checked,
    '切换成本算法清空了持仓输入');
  assert(document.querySelector('#add-holding-preview').textContent.includes('12,302.50'), '记账金额预览错误');
  document.querySelector('.sheet [data-act="pickBasis"][data-v="5"]').click();
  assert(field('price').value === '10.25' && field('quantity').value === '1200' &&
    field('date').value === '2025-04-02' && field('accountId').value === 'acc_1', '切换预测口径丢失持仓输入');
  field('quantity').value = '0.5';
  field('quantity').dispatchEvent(new Event('input', {bubbles:true}));
  assert(field('quantity').inputMode === 'decimal' &&
    document.querySelector('#add-holding-preview').textContent.includes('7.63'), '小数持仓金额预览错误');
  var beforeAdd = S.state.transactions.length;
  field('date').value = '';
  document.querySelector('.sheet [data-act="saveAddHolding"]').click();
  assert(S.state.transactions.length === beforeAdd && field('price').value === '10.25', '空日期误记为今天或输入丢失');
  field('date').value = '2025-04-02';
  field('fee').value = '错误费用';
  document.querySelector('.sheet [data-act="saveAddHolding"]').click();
  assert(S.state.transactions.length === beforeAdd, '无效费用被作为0保存');
  field('fee').value = '-2';
  document.querySelector('.sheet [data-act="saveAddHolding"]').click();
  assert(S.state.transactions.length === beforeAdd, '负费用保存成功');
  assert(document.querySelectorAll('#toast-root .toast').length === 1, '多次校验提示叠加遮挡表单');
  field('fee').value = '2.50';
  field('negativeCost').checked = false;
  document.querySelector('.sheet [data-act="saveAddHolding"]').click();
  var added = S.state.transactions[S.state.transactions.length - 1];
  assert(S.state.transactions.length === beforeAdd + 1 && added.quantity === 0.5 && added.price === 10.25 &&
    added.fee === 2.5 && added.date === '2025-04-02' && added.accountId === 'acc_1', '新增持仓流水与表单不一致');
  document.querySelector('.overview-holdings-head [data-act="openAddHolding"]').click();
  assert(!field('quantity').value && !field('price').value && field('date').value === XJ.util.today() &&
    !field('negativeCost').checked, '新一笔持仓沿用了上一笔输入');
  document.querySelector('.sheet [data-act="pickMarket"][data-key="custom"]').click();
  field('query').value = 'sh600036';
  field('query').dispatchEvent(new Event('input', {bubbles:true}));
  field('quantity').value = '1200'; field('price').value = '10.25'; field('fee').value = '2.50';
  field('price').dispatchEvent(new Event('input', {bubbles:true}));
  field('query').value = 'usAAPL';
  field('query').dispatchEvent(new Event('input', {bubbles:true}));
  assert(document.querySelector('#add-holding-preview').textContent.includes('USD 12,302.50') &&
    field('quantity').value === '1200', '更换标的后原币预览错误或输入丢失');
  var sheetBox = document.querySelector('.sheet');
  assert(sheetBox.scrollWidth <= sheetBox.clientWidth + 1, '新增持仓表单横向溢出');
  XJ.ui.closeSheet();
  S.commit(function(state) {
    state.symbols.usAAPL = XJ.model.symbolRecord('usAAPL', {name:'苹果'});
    state.quoteCache.usAAPL = {symbol:'usAAPL',name:'苹果',price:100,prevClose:99};
    state.settings.fx = Object.assign({}, state.settings.fx, {USD:7});
    state.transactions.push({txId:'editor_us',accountId:'acc_1',symbol:'usAAPL',action:'BUY',
      date:'2025-01-03',quantity:2,price:100,fee:1,note:'原始备注',createdAt:'2025-01-03T09:01:00Z',sourceTag:'imported'});
  });
  S.setUI({tab:'overview',subPage:'symbol',subArg:'usAAPL'});
  document.querySelector('[data-act="addTxFor"]').click();
  await sleep(250);
  assert(field('price').closest('.field').textContent.includes('USD') &&
    field('fee').closest('.field').textContent.includes('USD'), '美股交易表单币种标注错误');
  assert(field('code').value === 'usAAPL' && field('quantity').inputMode === 'decimal', '交易代码或小数键盘错误');
  field('quantity').value = '0.5'; field('price').value = '100'; field('fee').value = '1';
  field('price').dispatchEvent(new Event('input', {bubbles:true}));
  assert(document.querySelector('#tx-preview').textContent.includes('USD 51.00'), '买入支出预览错误');
  field('action').value = 'SELL';
  field('action').dispatchEvent(new Event('input', {bubbles:true}));
  assert(document.querySelector('#tx-preview').textContent.includes('USD 49.00') &&
    document.querySelector('#tx-preview').textContent.includes('卖出净额') && field('quantity').value === '0.5',
    '卖出净额预览错误或切换方向丢失数量');
  var txCount = S.state.transactions.length;
  field('fee').value = '无效费用';
  document.querySelector('.sheet [data-act="saveTx"]').click();
  assert(S.state.transactions.length === txCount, '交易编辑器将无效费用记为0');
  field('fee').value = '1';
  var originalDate = field('date').value;
  field('date').value = '';
  document.querySelector('.sheet [data-act="saveTx"]').click();
  assert(S.state.transactions.length === txCount, '空交易日期误记为今天');
  field('date').value = originalDate;
  document.querySelector('.sheet [data-act="saveTx"]').click();
  var sold = S.state.transactions[S.state.transactions.length - 1];
  assert(sold.symbol === 'usAAPL' && sold.action === 'SELL' && sold.quantity === 0.5 && sold.price === 100 && sold.fee === 1,
    '美股交易保存与预览不一致');
  S.commit(function(state) {
    state.transactions.push({txId:'editor_same_day',accountId:'acc_1',symbol:'usAAPL',action:'SELL',
      date:'2025-01-03',quantity:1,price:105,fee:0,note:'同日后续卖出',createdAt:'2025-01-03T09:02:00Z'});
  });
  S.setUI({foldTx:false});
  var oldQuantity = XJ.calc.position(S.state.transactions.filter(function(t){return t.symbol === 'usAAPL';})).qty;
  document.querySelector('.tx-row[data-id="editor_us"]').click();
  field('price').value = '101';
  field('note').value = '修改备注';
  document.querySelector('.sheet [data-act="saveTx"]').click();
  var updated = S.state.transactions.find(function(t){return t.txId === 'editor_us';});
  assert(updated.createdAt === '2025-01-03T09:01:00Z' && updated.sourceTag === 'imported' &&
    updated.price === 101 && updated.note === '修改备注', '编辑交易重写创建时间或丢失原始信息');
  assert(XJ.calc.position(S.state.transactions.filter(function(t){return t.symbol === 'usAAPL';})).qty === oldQuantity,
    '编辑价格改变了同日交易顺序和持股数量');
  S.commit(function(state) {
    state.symbols.of000001 = XJ.model.symbolRecord('of000001', {name:'测试基金'});
    state.transactions.push({txId:'editor_fund',accountId:'acc_1',symbol:'of000001',action:'BUY',
      date:'2025-01-03',quantity:10,price:1,fee:0,note:'',createdAt:'2025-01-03T09:00:00Z'});
  });
  S.setUI({subPage:'symbol',subArg:'of000001'});
  document.querySelector('.tx-row[data-id="editor_fund"]').click();
  assert(field('code').value === 'of000001', '基金交易丢失市场前缀');
  document.querySelector('.sheet [data-act="saveTx"]').click();
  assert(S.state.transactions.find(function(t){return t.txId === 'editor_fund';}).symbol === 'of000001',
    '编辑基金后误识别为同代码股票');
  document.querySelector('.tx-row[data-id="editor_fund"]').click();
  out.holdingSearch = true;
  return out;
})()`;

/* ---------------- CDP 直连（与 shoot-fire 同款极简客户端） ---------------- */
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

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'xj-ov-'));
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
  if (process.argv.includes('--reduced')) await browser.send('Emulation.setEmulatedMedia', { features: [{name:'prefers-reduced-motion',value:'reduce'}] }, sessionId);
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
  const out = r.result ? (r.result.value || {}) : (r || {});
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  if (!out.calendar) throw new Error('日历日期分组和筛选未通过');
  if (!out.holdingSearch) throw new Error('持仓搜索和事件跳转未通过');
  if (!out.earnings || !Object.values(out.earnings).every(Boolean)) throw new Error('分红时钟验收失败 ' + JSON.stringify(out.earnings));
  ok('分红时钟：局部增长、四位小数、首屏位置、账户隔离、后台暂停/恢复、午夜归零和缺汇率');
  if (process.argv.includes('--reduced')) {
    const reduced = await browser.send('Runtime.evaluate', {expression:'XJ.anim.reduced()',returnByValue:true}, sessionId);
    if (!reduced.result.value) throw new Error('减少动态效果未启用');
    ok('减少动态效果下金额仍按秒更新，取消滚动及模糊');
  }
  const errs = browser.events.filter((m) => (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') || m.method === 'Runtime.exceptionThrown');
  if (errs.length) bad('控制台错误: ' + JSON.stringify(errs.slice(0, 2)).slice(0, 300)); else ok('控制台零错误');

  if (out.fatal) bad(out.fatal);
  else {
    if (out.coverRemoved) ok('② 持仓页已移除「分红覆盖」模块');
    else bad('持仓页仍残留「分红覆盖」模块');

    const ne = out.nwEmbedded || {};
    if (ne.insideHero && ne.noStandaloneCard && ne.collapsedInit && ne.expanded && ne.recollapsed)
      ok('★ 资产走势已融入预计年度分红卡片（无独立卡、点击展开/收起正常）');
    else bad('资产走势融入检查异常 ' + JSON.stringify(ne));

    const ux = out.uxEnhancements || {};
    if (ux.privacyToggle && ux.cmdPalette && ux.backToTop)
      ok('★ 新交互增强：隐私模式开关、Ctrl+K 命令面板、回到顶部按钮均通过');
    else bad('新交互增强异常 ' + JSON.stringify(ux));

    const px = out.price || {};
    if (px.rowExists && px.chgText && /[+-]?\d/.test(px.chgText)) ok('② 价格行始终显示（涨跌% 主位：' + px.chgText + '）');
    else bad('价格行异常 ' + JSON.stringify(px));
    if (px.chgFontSize && px.pxFontSize && px.chgFontSize > px.pxFontSize)
      ok('★ 涨跌% 主信息更大：' + px.chgFontSize + 'px > 现价 ' + px.pxFontSize + 'px');
    else bad('主次字号异常 chg=' + px.chgFontSize + ' px=' + px.pxFontSize);
    if (px.chgBg && px.chgBg !== 'rgba(0, 0, 0, 0)') ok('★ 涨跌% 实底徽章生效（' + px.chgBg + '）'); else bad('徽章底色缺失');
    if (px.pxText && /^\d/.test(px.pxText) && px.pxColor && px.pxColor.replace(/\\s/g, '') !== 'rgb(224,49,47)')
      ok('② 实时价格降为次要（' + px.pxText + '，' + px.pxColor + '）');
    else bad('现价样式异常 ' + JSON.stringify(px));
    if (px.pxAmtGone) ok('② 价差（±金额）已删除'); else bad('价差仍在');
    if (px.codeBadgeGone) ok('★ 代码旁涨跌徽章已移除（代码行：' + (px.codeText || '').trim() + '）');
    else bad('代码旁徽章仍在');

    const layout = out.layout || {};
    if (layout.toolbarAdd && layout.noOverlay && layout.forecastClosed && layout.forecastOpened)
      ok('⑤ 工具栏添加持仓，分红试算独立展开，首屏没有浮动遮挡');
    else bad('首屏操作布局异常 ' + JSON.stringify(layout));
    if (Object.values(out.dividends || {}).length === 5 && Object.values(out.dividends).every(Boolean))
      ok('⑥ 收起时每日到账和累计到账仍可见，累计进入当前账户历史汇总');
    else bad('持仓分红总览异常 ' + JSON.stringify(out.dividends));

    const hL = out.heroLight || {};
    if (hL.exists && hL.noHeroDark && hL.dataHero === 'graphite' && hL.sameBgAsEarn && hL.isLightBg &&
      hL.amountColor && hL.amountColor.replace(/\s/g, '') === 'rgb(232,70,31)')
      ok('③ 浅色模式：预计年度分红与相邻卡片同为浅底（无 .hero-dark，默认橙红 #E8461F）');
    else bad('浅色卡片自适应异常 ' + JSON.stringify(hL));

    const hd = out.hero || {};
    if (hd.exists && hd.noHeroDark && hd.dataHero === 'graphite' && hd.sameBgAsEarn)
      ok('③ 深色模式：默认点缀 = 经典橙红，与相邻卡片底色一致');
    else bad('默认配色异常 ' + JSON.stringify(hd));
    if (hd.amountColor && hd.amountColor.replace(/\s/g, '') === 'rgb(255,90,60)')
      ok('★ 深色总分红点缀色 = #FF5A3C（' + hd.amountColor + '）');
    else bad('总分红颜色异常 ' + hd.amountColor);

    const sw = out.swatches || {};
    if (sw.count === 6) ok('④ 色板六款可选（' + sw.labels.join('/') + '）'); else bad('色板数量 ' + sw.count);
    if (sw.active === 'graphite') ok('④ 当前配色高亮 = graphite'); else bad('高亮异常 ' + sw.active);
    const ha = out.heroAfter || {};
    if (ha.dataHero === 'navy' && ha.persisted === 'navy' && ha.bgImage !== hd.bgImage &&
      ha.amountColor !== hd.amountColor && ha.lightBgKept)
      ok('★ 点晴空蔚蓝即时生效并持久化（点缀色与浅光晕已变，浅色底面保持浅色）');
    else bad('配色切换异常 ' + JSON.stringify(ha));
    if (ha.sheetClosed) ok('④ 选完自动关闭弹层'); else bad('弹层未关闭');
  }

  await browser.send('Runtime.evaluate', {expression:"(document.getElementById('tx-preview') || document.getElementById('add-holding-preview') || document.querySelector('.overview-holdings-head, .cal-col')).scrollIntoView({block:'start'});"}, sessionId);
  await browser.send('Page.captureScreenshot', {}, sessionId).then(async (shot) => {
    const dir = path.join(PROJ, 'shots', 'overview');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'overview.png'), Buffer.from(shot.data, 'base64'));
    console.log('  📸 shots/overview/overview.png');
  }).catch(() => {});

  // 新卡片的手机首屏视觉验收，覆盖窄屏和深浅模式（切换为 auto 跟随系统 prefers-color-scheme）。
  await browser.send('Runtime.evaluate', {expression:'XJ.ui.closeSheet(true,true); XJ.store.init(XJ.model.fromImport(SEED_JSON)); XJ.store.commit(function(s){ s.settings.theme="auto"; }); document.documentElement.removeAttribute("data-theme"); XJ.store.setUI({tab:"overview",subPage:null,accountId:XJ.calc.ALL}); window.scrollTo(0,0);'}, sessionId);
  for (const [width, theme] of [[390,'light'],[320,'light'],[320,'dark']]) {
    await browser.send('Emulation.setDeviceMetricsOverride', {width,height:900,deviceScaleFactor:2,mobile:true}, sessionId);
    await browser.send('Emulation.setEmulatedMedia', {features:[{name:'prefers-color-scheme',value:theme},{name:'prefers-reduced-motion',value:process.argv.includes('--reduced')?'reduce':'no-preference'}]}, sessionId);
    await sleep(650);
    const layout = await browser.send('Runtime.evaluate', {expression:'(()=>{var c=document.querySelector(".earnings-card").getBoundingClientRect();var h=document.querySelector(".overview-hero").getBoundingClientRect();return c.top>=0 && c.bottom<innerHeight && h.right<=innerWidth && [...document.querySelectorAll(".earning-number")].every(n=>n.getBoundingClientRect().right<=n.closest(".earning-column").getBoundingClientRect().right) && document.documentElement.scrollWidth<=innerWidth;})()',returnByValue:true}, sessionId);
    if (!layout.result.value) throw new Error('分红卡片布局溢出 '+width+' '+theme);
    const shot = await browser.send('Page.captureScreenshot', {}, sessionId);
    fs.writeFileSync(path.join(PROJ,'shots','overview','earnings-'+width+'-'+theme+'.png'),Buffer.from(shot.data,'base64'));
  }
  ok('动态分红卡片 390/320px、深浅主题首屏布局通过');
  await browser.send('Runtime.evaluate', {expression:'XJ.store.state.transactions[0].quantity=2000000; XJ.store.setUI({tab:"overview"});'}, sessionId);
  const largeLayout = await browser.send('Runtime.evaluate', {expression:'[...document.querySelectorAll(".earning-number")].every(n=>n.getBoundingClientRect().height<parseFloat(getComputedStyle(n).fontSize)*1.5 && n.getBoundingClientRect().right<=n.closest(".earning-column").getBoundingClientRect().right)',returnByValue:true}, sessionId);
  if (!largeLayout.result.value) throw new Error('千万级累计金额在320px屏幕换行或溢出');
  const largeShot = await browser.send('Page.captureScreenshot', {}, sessionId);
  fs.writeFileSync(path.join(PROJ,'shots','overview','earnings-large-320.png'),Buffer.from(largeShot.data,'base64'));
  ok('千万级累计金额在320px窄屏保持单行');

  // 美股持仓图标验收：先恢复在线网络，再注入 AAPL / BRK / KO / SPY，验证持仓卡片渲染官方公司图标且解码成功
  await browser.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }, sessionId);
  const usLogoCheck = await browser.send('Runtime.evaluate', {
    expression: `(async () => {
      var sleep = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
      var s = XJ.model.fromImport(SEED_JSON);
      s.settings.fx = { HKD: 0.92, USD: 7.2, JPY: 0.048, updatedAt: '2026-12-25T00:00:00Z' };
      var stocks = [
        ['usAAPL', 'AAPL', '苹果', 230],
        ['usBRK', 'BRK', '伯克希尔', 450],
        ['usKO', 'KO', '可口可乐', 65],
        ['usSPY', 'SPY', 'SPDR标普500ETF', 580],
      ];
      stocks.forEach(function(item) {
        var sym = item[0], code = item[1], name = item[2], price = item[3];
        s.symbols[sym] = { symbol: sym, code: code, market: 'us', name: name, type: 'STOCK', dividendBasis: { type: 'years', value: 1 } };
        s.quoteCache[sym] = { symbol: sym, name: name, code: code, price: price, prevClose: price - 1, changePct: 0.3, quoteTime: '20261224160000' };
        s.transactions.push({ txId: 'tx_' + sym, accountId: 'acc_1', symbol: sym, action: 'BUY', date: '2025-01-10', quantity: 10, price: price * 0.95, fee: 0, note: '', createdAt: '2025-01-10T00:00:00Z' });
      });
      XJ.store.init(s);
      XJ.store.setUI({ tab: 'overview', subPage: null, accountId: XJ.calc.ALL, marketFilter: 'us' });
      var listEl = document.querySelector('.hold-galaxy');
      if (listEl) listEl.scrollIntoView({ block: 'start' });
      function readRows() {
        return stocks.map(function(item) {
          var sym = item[0];
          var node = document.querySelector('.hold-galaxy .gx-node[data-symbol="' + sym + '"]');
          var img = node && node.querySelector('.av-img');
          var rec = XJ.store.state.symbols[sym] || {};
          return {
            symbol: sym,
            logoState: rec.logoState || null,
            logoSource: rec.logoSource || null,
            logoUrl: rec.logoUrl || null,
            hasImg: !!img,
            complete: !!(img && img.complete),
            naturalWidth: img ? img.naturalWidth : 0,
          };
        });
      }
      var rows = readRows();
      for (var i = 0; i < 60; i++) {
        var el = document.querySelector('.hold-galaxy');
        if (el) el.scrollIntoView({ block: 'start' });
        rows = readRows();
        var allOk = rows.every(function(r){ return r.logoState === 'ok' && r.hasImg && r.complete && r.naturalWidth > 0; });
        var allSettled = rows.every(function(r){ return r.logoState === 'ok' || r.logoState === 'bad'; });
        if (allOk || (allSettled && rows.some(function(r){ return r.logoState === 'bad'; }))) break;
        await sleep(250);
      }
      return rows;
    })()`.replace('SEED_JSON', JSON.stringify(seed)),
    awaitPromise: true,
    returnByValue: true,
  }, sessionId);
  const usRows = (usLogoCheck.result && usLogoCheck.result.value) || [];
  if (usRows.length === 4 && usRows.every((r) => r.hasImg && r.complete && r.naturalWidth > 0 && r.logoState === 'ok')) {
    ok('美股持仓卡片公司图标全部渲染成功（' + usRows.map((r) => r.symbol + ':' + r.naturalWidth + 'px').join(', ') + '）');
  } else {
    bad('美股持仓图标渲染异常 ' + JSON.stringify(usRows));
  }
  browser.close();
} catch (e) {
  bad('异常: ' + (e && e.message ? e.message : String(e)));
} finally {
  try { chrome.kill(); } catch (e) {}
}

console.log(fail ? '\\n[overview] 失败 ' + fail + ' 项 ✗' : '\\n[overview] 全部通过 ✓');
process.exit(fail ? 1 : 0);
