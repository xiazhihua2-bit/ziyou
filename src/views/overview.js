/* ==================== 视图：概览 + 持仓（含公共组件与个股档案） ==================== */
XJ.views = XJ.views || {};

/* ---------------- 公共组件 ---------------- */
XJ.views.common = (function () {
  var U = XJ.util, UI = XJ.ui;

  function accountSwitcher() {
    var st = XJ.store;
    var list = [{ id: XJ.calc.ALL, name: '全部账户' }].concat(
      st.accounts().map(function (a) { return { id: a.accountId, name: a.name }; })
    );
    if (list.length <= 2 && !st.state.transactions.length) return '';
    var cur = st.acc();
    return '<div class="segmented" style="margin-bottom:12px">' +
      list.map(function (a) {
        return '<button class="' + (a.id === cur ? 'active' : '') + '" data-act="switchAccount" data-id="' +
          U.esc(a.id) + '">' + U.esc(a.name) + '</button>';
      }).join('') + '</div>';
  }

  var SLOGANS = [
    '分红就像生日礼物，每年都会准时到来',
    '一股一股地攒，一年一年地收，这就是收息的浪漫',
    '被动收入是打开人生选择权的钥匙',
    '时间的力量，远比你想象的强大',
    '每一次加仓，都是在给未来加薪',
    '方向对了，就不怕路远',
    '你不需要很厉害才能开始，你需要开始才能变厉害',
    '你在做一件大多数人不愿意做的事：延迟满足',
    '收息之路没有捷径，但每一步都不会白走',
    '持仓在默默为你工作',
  ];
  function slogan() {
    var d = new Date();
    var doy = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 86400000);
    return SLOGANS[doy % SLOGANS.length];
  }

  function statusBanner() {
    var st = XJ.store;
    var parts = [];
    if (st.ui.busy) {
      parts.push('<div class="offline-bar">' + UI.icon('refresh', 15) + '<span>' + U.esc(st.ui.status || '正在同步数据…') + '</span></div>');
    } else if (st.ui.status) {
      parts.push('<div class="offline-bar">' + UI.icon('info', 15) + '<span>' + U.esc(st.ui.status) + '</span></div>');
    }
    if (!st.ui.busy && !st.ui.status && st.state.settings.lastQuoteAt && st.ui.offline) {
      parts.push('<div class="offline-bar">' + UI.icon('warn', 15) +
        '<span>行情未能刷新，当前展示缓存数据（' + U.esc(String(st.state.settings.lastQuoteAt).slice(5, 16).replace('T', ' ')) + '）</span></div>');
    }
    return parts.join('');
  }

  function planBasisLabel(h) {
    if (!h || !h.annualPerShare) return '暂无分红方案';
    if (h.annualBasis === 'fiscal') {
      var d = h.annualBasisDetail || {};
      if (d.years > 1) return '近 ' + d.years + ' 个财年年均（' + d.fromYear + '–' + d.year + '）';
      return '最近一财年（' + h.annualBasisYear + '）方案';
    }
    if (h.annualBasis === 'ttm') return '按近 12 个月方案年化';
    if (h.annualBasis === 'fundTtm') return '按近 12 个月已分配金额年化';
    if (h.annualBasis === 'usTtm') return '按近 12 个月（除息日归属）美股派息年化';
    if (h.annualBasis === 'single') return '按 ' + h.annualBasisYear + ' 年方案预估';
    return '暂无分红方案';
  }

  function costMethodLabel(m) {
    return ({ weighted: '加权平均', diluted: '摊薄成本', dividendDiluted: '分红摊薄' })[m] || '加权平均';
  }

  function progressLabel(plan) {
    var p = plan.assignProgress || '';
    if (p.indexOf('实施分配') >= 0 || p.indexOf('实施方案') >= 0) return { cls: 'div', text: '已实施' };
    if (p.indexOf('股东大会通过') >= 0 || p.indexOf('股东大会预案') >= 0 || p.indexOf('股东大会决议通过') >= 0) return { cls: 'blue', text: '股东大会通过' };
    if (p.indexOf('董事会决议通过') >= 0 || p.indexOf('董事会预案') >= 0) return { cls: 'gray', text: '董事会预案' };
    if (p.indexOf('否决') >= 0) return { cls: 'gray', text: '已否决' };
    if (p.indexOf('暂缓') >= 0) return { cls: 'gray', text: '暂缓分配' };
    if (p.indexOf('取消') >= 0 || p.indexOf('停止实施') >= 0) return { cls: 'gray', text: '已取消' };
    return { cls: 'gray', text: p || '—' };
  }

  function dateCell(d) { return d ? d : '<span class="muted">—</span>'; }

  /** 指标旁的解释气泡 */
  function qmark(text) {
    return '<button class="qmark" aria-label="查看指标说明" data-act="explain" data-text="' + U.esc(text) + '">?</button>';
  }

  /**
   * 持仓的公司图标 URL。
   * 由同步管线多源解析后写进 symbols[sym].logoUrl（icon.horse → 公司官网 favicon → 同花顺 F10），
   * 每个候选都经过 canvas 验真，占位图不会走到这里。
   * 返回 null 时视图回退到「中文简称」文字头像。
   */
  function logoOf(h) {
    if (!h) return null;
    try { if (XJ.store.state.settings.showLogo === false) return null; } catch (e) { /* 忽略 */ }
    return XJ.fetcher.bundledLogo(h.symbol) || h.logoUrl || null;
  }

  /** 只有 symbol 时的公司图标（分红日历 / 年度总览等列表用） */
  function logoFor(symbol) {
    var meta = (XJ.store.state.symbols && XJ.store.state.symbols[symbol]) || {};
    return logoOf({ symbol: symbol, logoUrl: meta.logoUrl });
  }

  /* ---------------- 个股详情：跳转到独立页（见 views/symbol.js） ---------------- */
  function openSymbolDetail(symbol) {
    if (XJ.app && XJ.app.openSymbolPage) { XJ.app.openSymbolPage(symbol); return; }
    XJ.store.setUI({ subPage: 'symbol', subArg: symbol, floatOpen: false });
    window.scrollTo(0, 0);
    if (XJ.app && XJ.app.ensureSymbolDividends) XJ.app.ensureSymbolDividends(symbol);
  }

  return {
    logoOf: logoOf,
    logoFor: logoFor,
    accountSwitcher: accountSwitcher,
    slogan: slogan,
    statusBanner: statusBanner,
    planBasisLabel: planBasisLabel,
    costMethodLabel: costMethodLabel,
    progressLabel: progressLabel,
    qmark: qmark,
    openSymbolDetail: openSymbolDetail,
  };
})();

/* ---------------- 概览视图 ---------------- */
XJ.views.overview = (function () {
  var U = XJ.util, UI = XJ.ui, C = XJ.views.common;

  /* 分红时钟只是年度预测的时间折算，不产生到账记录。固定北京时间、365 天口径。 */
  function dividendClock(annual, now) {
    var ms = now === undefined ? Date.now() : now;
    var shifted = ms + 8 * 3600000;
    var elapsed = ((shifted % 86400000) + 86400000) % 86400000;
    var rate = Math.max(0, U.num(annual) || 0) / 365 / 86400;
    return { rate: rate, amount: rate * elapsed / 1000, day: Math.floor(shifted / 86400000) };
  }

  function clockNumberHtml(text) {
    var parts = text.split('.');
    return U.esc(parts[0]) + (parts.length > 1 ? '<span class="earning-fraction">.' + U.esc(parts[1]) + '</span>' : '');
  }

  function writeClockNumber(el, text) {
    el.innerHTML = clockNumberHtml(text);
    el.style.setProperty('--earning-units', text.split('.')[0].length * .62 + 1.9);
    el.classList.toggle('is-long', text.split('.')[0].length > 7);
    el.classList.toggle('is-very-long', text.split('.')[0].length > 10);
  }

  function earningsCard(s) {
    var clock = dividendClock(s.totalPredicted);
    var st = XJ.store;
    var cumulative = XJ.calc.dividendAccrual(st.state, st.acc());
    var unavailable = s.missingFx;
    var note = unavailable ? '补齐汇率后，查看完整的今日分红估算' :
      (!s.count ? (cumulative.from ? '历史持有期间的估算已保留，空仓期间不再增长' : '添加第一只持仓，让分红开始为你工作') :
        clock.rate ? '这笔钱，你不用上班它也在涨' : '同步或补充分红数据，开启你的分红时钟');
    return '<section class="card earnings-card" aria-label="今日分红估算" data-annual="' +
      (unavailable ? '' : s.totalPredicted) + '">' +
      '<div class="earning-head"><span class="eh-title"><i class="eh-tick" aria-hidden="true"></i>今天钱替你赚了</span><span class="earning-badge">T+ LIVE · 分红时钟' +
      C.qmark('今日金额按当前账户预测年度分红 ÷ 365 ÷ 86400，从北京时间零点累计，午夜归零。累计金额按历史每段实际持股数量和时长，以最新年度每股分红及当前汇率折算，包含已清仓标的的持有期间，空仓期间不增长。交易日期按北京时间当日零点生效，未有分红数据的标的按零估算。两项均为分红估算，不是实际到账或行情盈亏；不与已登记分红相加。闰年仍按365天折算，数据变化后重新估算。') + '</span></div>' +
      '<div class="earning-columns"><div class="earning-column"><div class="earning-label">今日分红估算</div>' +
      '<div class="earning-amount" aria-live="off"><span class="earning-currency">¥</span>' +
      '<span class="earning-number" id="earning-number">' + clockNumberHtml(unavailable ? '—' : U.money(clock.amount, 4)) + '</span></div>' +
      '<div class="earning-caption">北京时间零点起</div></div>' +
      '<div class="earning-column"><div class="earning-label">累计钱替你赚了</div>' +
      '<div class="earning-amount" aria-live="off"><span class="earning-currency">¥</span>' +
      '<span class="earning-number" id="earning-total-number">' + clockNumberHtml(cumulative.missingFx ? '—' : U.money(cumulative.amount, 4)) + '</span></div>' +
      '<div class="earning-caption">' + (cumulative.missingFx ? '补齐历史标的汇率后可计算' :
        (cumulative.from ? '自 ' + cumulative.from + ' 建仓起估算' : '添加持仓后开始累计')) + '</div></div></div>' +
      '<div class="earning-rate' + (unavailable || !clock.rate ? ' is-idle' : '') + '"><i aria-hidden="true"></i>' +
      (unavailable ? '每秒收益待计算' : '每秒 +¥' + U.money(clock.rate, 4)) + '</div>' +
      (XJ.spacex && XJ.spacex.propellantDayBar ? XJ.spacex.propellantDayBar() : '') +
      '<p class="earning-note">' + note + '</p></section>';
  }

  var earningTimer = null, earningNode = null, earningTotalNode = null, earningAnnual = 0, earningDay = null, earningCumulative = null;
  function settleEarnings() {
    [earningNode, earningTotalNode].forEach(function (node) {
      if (node && XJ.anim) XJ.anim.patch(node, node.textContent, 'A', writeClockNumber, true);
    });
  }
  function unbind() {
    clearTimeout(earningTimer);
    earningTimer = null;
    settleEarnings();
    earningNode = null;
    earningTotalNode = null;
  }
  function tickEarnings(immediate) {
    clearTimeout(earningTimer);
    earningTimer = null;
    if (!earningNode || !document.contains(earningNode) || document.hidden) return;
    var now = Date.now(), clock = dividendClock(earningAnnual, now);
    var text = earningAnnual === null ? '—' : U.money(clock.amount, 4);
    if (XJ.anim) XJ.anim.patch(earningNode, text, 'A', writeClockNumber, immediate || clock.day !== earningDay);
    else writeClockNumber(earningNode, text);
    if (clock.day !== earningDay || now < earningCumulative.at) {
      var st = XJ.store;
      earningCumulative = XJ.calc.dividendAccrual(st.state, st.acc(), now);
    }
    var totalText = earningCumulative.missingFx ? '—' : U.money(earningCumulative.amount + earningCumulative.rate * (now - earningCumulative.at) / 1000, 4);
    if (XJ.anim) XJ.anim.patch(earningTotalNode, totalText, 'A', writeClockNumber, immediate);
    else writeClockNumber(earningTotalNode, totalText);
    earningDay = clock.day;
    var propClk = document.querySelector('.sx-prop-clk');
    var propFill = document.querySelector('.sx-prop-track i');
    if (propClk || propFill) {
      var shifted = now + 8 * 3600000;
      var elapsedMs = ((shifted % 86400000) + 86400000) % 86400000;
      if (propFill) propFill.style.width = (elapsedMs / 86400000 * 100).toFixed(1) + '%';
      if (propClk) {
        var sec = Math.floor(elapsedMs / 1000);
        propClk.textContent = 'T+ ' + U.pad2(Math.floor(sec / 3600)) + ':' +
          U.pad2(Math.floor((sec % 3600) / 60)) + ':' + U.pad2(sec % 60);
      }
    }
    earningTimer = setTimeout(function () { tickEarnings(false); }, 1000);
  }
  function ensureHoldingLogos() {
    var st = XJ.store;
    if (!XJ.app || !XJ.app.ensureLogosFor) return;
    if (!st.state || st.state.settings.showLogo === false) return;
    var syms = XJ.calc.holdings(st.state, st.acc())
      .filter(function (h) { return !C.logoOf(h); })
      .map(function (h) { return h.symbol; });
    if (syms.length) XJ.app.ensureLogosFor(syms);
  }
  function ensureHoldingYieldData() {
    if (!XJ.app || !XJ.app.ensurePctData || !XJ.store || !XJ.store.state) return;
    XJ.store.activeSymbols().forEach(function (sym) {
      if (!XJ.market.supportsWatchlistYield(sym)) return;
      if (XJ.calc.yieldClosesOf(XJ.store.state, sym)) return;
      XJ.app.ensurePctData(sym);
    });
  }
  function bind() {
    unbind();
    ensureHoldingLogos();
    ensureHoldingYieldData();
    var card = document.querySelector('.earnings-card');
    if (!card) return;
    earningNode = document.getElementById('earning-number');
    earningTotalNode = document.getElementById('earning-total-number');
    earningAnnual = card.getAttribute('data-annual') === '' ? null : Number(card.getAttribute('data-annual'));
    earningCumulative = XJ.calc.dividendAccrual(XJ.store.state, XJ.store.acc());
    tickEarnings(true);
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      clearTimeout(earningTimer);
      earningTimer = null;
      settleEarnings();
    } else tickEarnings(true);
  });

  function sortHoldings(rows, mode) {
    var list = rows.slice();
    /* 排序一律用人民币口径：混币排序会让港股/美股的名次失真（港币数值天然更大） */
    if (mode === 'marketValue') list.sort(function (a, b) { return (b.marketValueCny || 0) - (a.marketValueCny || 0); });
    else if (mode === 'yield') list.sort(function (a, b) { return (b.dividendYield || 0) - (a.dividendYield || 0); });
    else if (mode === 'costYield') list.sort(function (a, b) { return (b.costYield || 0) - (a.costYield || 0); });
    else if (mode === 'pl') list.sort(function (a, b) { return (b.unrealizedPct || -1e9) - (a.unrealizedPct || -1e9); });
    else if (mode === 'holdDays') list.sort(function (a, b) { return (b.holdDays || 0) - (a.holdDays || 0); });
    else list.sort(function (a, b) { return (b.predictedDividend || 0) - (a.predictedDividend || 0); });
    return list;
  }

  /* ---------------- 预计年度分红卡（主题自适应，与周围卡片完全统一） ---------------- */
  function coverageRingHtml(cov) {
    var hasExp = !!(cov && cov.totalCount > 0);
    var covVal = hasExp ? Math.max(0, Math.min(100, Number(cov.overallProgress) || 0)) : 0;
    var covPct = covVal / 100;
    var dashOff = (150.796 * (1 - covPct)).toFixed(2);
    return '<div class="ad-ring" aria-label="支出覆盖率">' +
      '<svg viewBox="0 0 60 60" class="ad-ring-svg" aria-hidden="true">' +
      '<circle cx="30" cy="30" r="24" fill="none" stroke="var(--line-2)" stroke-width="4.5"/>' +
      (hasExp && covPct > 0
        ? '<circle cx="30" cy="30" r="24" fill="none" stroke="var(--ad-accent)" stroke-width="4.5" stroke-linecap="round" stroke-dasharray="150.80" stroke-dashoffset="' + dashOff + '" transform="rotate(-90 30 30)"/>'
        : '') +
      '</svg>' +
      '<div class="ad-ring-txt">' +
      '<b>' + (hasExp ? Math.round(covVal) + '%' : '—') + '</b>' +
      '<small>覆盖率</small>' +
      '</div></div>';
  }

  /**
   * 当日参考盈亏（卡片内的一行）。
   * 口径 = 现价相对【昨收】的浮动，人民币、跨币种已折算；缺昨收的标的跳过。
   * 文案刻意中性：只陈述数字，不给任何建议。
   */
  function todayPnlLine(s) {
    if (s.todayPnl === null || s.todayPnl === undefined) return '';
    var up = s.todayPnl >= 0;
    return '<div class="ad-today ' + (up ? 'is-up' : 'is-down') + '" data-anim="A">' +
      '<span class="ad-today-val ' + (up ? 'c-up' : 'c-down') + '">' +
      (up ? '▲' : '▼') + ' 当日参考盈亏 ' + U.signMoney(s.todayPnl, 0) +
      (s.todayPnlPct === null ? '' : ' · ' + U.signPct(s.todayPnlPct)) + '</span>' +
      '<span class="ad-today-note">较昨收 · 跨币种已折算</span></div>';
  }

  function heroCard(st, s, cov) {
    var cfg = st.state.settings;
    var collapsed = XJ.store.folded('heroCollapsed', cfg);   // 默认折叠（util.FOLD.collapsed）
    var all = XJ.model.HERO_METRICS;
    var chosen = (cfg.heroMetrics && cfg.heroMetrics.length) ? cfg.heroMetrics : all.map(function (m) { return m.key; });

    var vals = {
      receivedThisYear: U.moneySign(s.receivedThisYear, 0) + (s.missingReceiptFx ? '（部分）' : ''),
      totalCost: '¥' + U.moneyCompact(s.totalCost),
      totalMarketValue: '¥' + U.moneyCompact(s.totalMarketValue),
      costYield: s.missingFx ? '—' : (s.costYield === null ? '已回本' : U.pct(s.costYield)),
      marketYield: s.marketYield === null ? '—' : U.pct(s.marketYield),
      monthlyDividend: U.moneySign(s.monthlyDividend, 0),
    };
    var accent = { costYield: 1, marketYield: 1, monthlyDividend: 1, receivedThisYear: 1 };

    var metrics = chosen.map(function (key) {
      var m = all.filter(function (x) { return x.key === key; })[0];
      if (!m) return '';
      return '<div class="ad-metric hd-metric' + (accent[key] ? ' accent' : '') + '">' +
        '<div class="k">' + U.esc(m.label) + C.qmark(m.hint) + '</div>' +
        '<div class="v" data-anim="A" data-anim-key="' + U.esc(key) + '">' + U.esc(vals[key] || '—') + '</div>' +
        '</div>';
    }).join('');

    /* 收起态必须保留一个「展开」按钮 —— 不能把自己锁死在收起态。 */
    var actions = '<button type="button" class="ad-act-btn hd-metrics-toggle" data-act="toggleHero" aria-expanded="' + !collapsed + '">' +
      (collapsed ? '查看全部指标' : '收起指标') + UI.icon('chevron', 14) + '</button>' +
      '<button type="button" class="ad-act-btn" data-act="openMetricSettings">' + UI.icon('gear', 15) + ' 指标设置</button>';

    /* 点缀色由 settings.heroColor 决定（本机偏好、不同步）；非法值已在 model.normalize 兜底 */
    var heroColor = XJ.model.HERO_COLORS.some(function (c) { return c.key === cfg.heroColor; })
      ? cfg.heroColor : XJ.model.HERO_COLOR_DEFAULT;

    var badgeTxt = s.count + (s.marketYield !== null ? ' 只 · 息率 ' + U.esc(U.pct(s.marketYield)) : ' 只持仓');
    var costYieldTxt = s.missingFx ? '—' : (s.costYield === null ? '已回本' : U.pct(s.costYield));
    var ledgerNote = s.includesAutoReceipts
      ? '含公告税前估算，实际到账待核对'
      : (s.receivedCount ? '共 ' + s.receivedCount + ' 笔记录 · 点击查看明细' : '点击查看或手动登记分红');

    return '<section class="card annual-div-card overview-hero' + (collapsed ? ' collapsed' : '') + '" data-hero="' + U.esc(heroColor) + '" aria-label="预计年度分红">' +
      /* Zone 1：标题栏 */
      '<div class="ad-head">' +
      '<span class="ad-title"><i class="ad-tick" aria-hidden="true"></i>预计年度分红' +
      C.qmark('按当前账户各持仓数量 × 每股年度分红基准（多币种按实时汇率折算人民币，港股默认扣除港股通股息税）汇总。仅作被动收入测算，不代表实际派息承诺。') + '</span>' +
      '<span class="ad-badge">' + badgeTxt + '</span>' +
      '</div>' +
      /* Zone 2：主金额与支出覆盖率圆环 */
      '<div class="ad-hero">' +
      '<div class="ad-main">' +
      '<div class="ad-amount hd-amount" data-anim="S"><span class="cur">¥</span>' + U.money(s.totalPredicted) + '</div>' +
      '<div class="ad-subrow">' +
      '<span class="ad-sub-item">月均约 <b>' + U.moneySign(s.monthlyDividend, 0) + '</b></span>' +
      '<span class="ad-sub-dot" aria-hidden="true">·</span>' +
      '<span class="ad-sub-item">成本息率 <b>' + U.esc(costYieldTxt) + '</b></span>' +
      '</div>' +
      '</div>' +
      coverageRingHtml(cov) +
      '</div>' +
      /* Zone 3：当日参考盈亏 */
      todayPnlLine(s) +
      /* Zone 4：日均折算与分红登记双栏（收起态保持可见） */
      '<div class="ad-cadence hd-dividends">' +
      '<div class="ad-cad-cell hd-dividend">' +
      '<span class="ad-cad-lbl hd-dividend-label">每日到账约</span>' +
      '<strong class="ad-cad-val hd-daily-amount">' + U.moneySign(s.totalPredicted / 365, 2) + '</strong>' +
      '<small class="ad-cad-note">按年度预测折算' + (s.missingFx ? ' · 合计不完整' : '') + '</small>' +
      '</div>' +
      '<button type="button" class="ad-cad-cell hd-dividend hd-receipts" data-act="openDivSum" data-range="all">' +
      '<span class="ad-cad-top"><span class="ad-cad-lbl hd-dividend-label">分红登记总额</span>' + UI.icon('chevron', 14) + '</span>' +
      '<strong class="ad-cad-val hd-receipts-amount' + (s.receivedCount ? '' : ' is-empty') + '">' +
      (s.receivedCount ? XJ.calc.dividendAmountText(s.receivedAmounts, 2) : '暂无到账记录') + '</strong>' +
      '<small class="ad-cad-note">' + ledgerNote + '</small>' +
      '</button>' +
      '</div>' +
      (s.missingFx ? '<div class="ad-fx-warn">部分持仓缺少汇率，人民币合计不完整</div>' : '') +
      /* Zone 5：可展开指标网格 */
      (collapsed ? '' : '<div class="ad-metrics hd-metrics">' + metrics + '</div>') +
      /* Zone 6：底部操作栏 */
      '<div class="ad-actions hd-actions">' + actions + '</div>' +
      '</section>';
  }

  /* ---------------- 深色卡「测算带」 ----------------
   * 「在当前持仓下，每年投入 X 万、买入 y% 股息率的股票，N 年后月均预测分红约 Z」。
   *
   * Z 是**派生量**：永远等于 f(X, y, N, r) 的计算结果，不单独存储。
   * 编辑它只是「取目标 → 反解 N 或 X → 写回参数 → 重新正算」，
   * 所以界面上不可能出现与参数自相矛盾的数字（这是需求里「不允许计算矛盾」的落法）。
   * 口径与公式见 calc.js 的 forecastRows 注释；与「展望未来」是两套独立模型。 */
  function wanText(yuan) {
    return String(Math.round(U.n0(yuan) / 1000) / 10);   // 元 → 万，保留 1 位小数
  }

  function forecastStrip(st, s) {
    var cfg = st.state.settings.heroForecast || {};
    var P0 = U.n0(s.totalPredicted);
    var follow = (cfg.yieldPct === null || cfg.yieldPct === undefined);
    var mvYield = U.n0(s.marketYield);
    /* 未手改过 → 跟随组合市值息率；组合还没有市值数据时按 4% 假设（口径说明里写明） */
    var yPct = follow ? (mvYield > 0 ? mvYield : 4) : U.n0(cfg.yieldPct);

    var fc = XJ.calc.forecastRows({
      annualInvest: cfg.annualInvest, yieldPct: yPct,
      years: cfg.years, reinvestPct: cfg.reinvestPct,
    }, P0);
    var split = XJ.calc.forecastSplit(fc.monthly, P0 / 12);
    var solveFor = cfg.solveFor === 'invest' ? 'invest' : 'years';

    function numBtn(k, text) {
      return '<button class="hf-num" data-anim="A" data-anim-key="' + U.esc(k) + '" data-act="editForecast" data-k="' + k + '">' + U.esc(text) + '</button>';
    }

    return '<div class="hd-forecast">' +
      '<div class="hf-line">在当前持仓下，每年投入' +
      numBtn('annualInvest', wanText(fc.cfg.annualInvest)) + '万，买入' +
      numBtn('yieldPct', yPct.toFixed(1) + '%') + ' 股息率的股票，' +
      numBtn('years', String(fc.cfg.years)) + '年后月均预测分红约' +
      numBtn('monthly', U.moneySign(split.total, 0)) + '</div>' +
      '<div class="hf-sub">其中现有持仓 ' + U.moneySign(split.existing, 0) +
      ' + 新投入 ' + U.moneySign(split.fromNew, 0) +
      '<span class="hf-dot">·</span>分红再投' +
      numBtn('reinvestPct', String(Math.round(fc.cfg.reinvestPct)) + '%') + '</div>' +
      '<div class="hf-foot">' +
      '<span class="hf-solve">编辑月均时反解' +
      '<button class="hf-chip' + (solveFor === 'years' ? ' active' : '') +
      '" data-act="setForecastSolve" data-v="years">年数</button>' +
      '<button class="hf-chip' + (solveFor === 'invest' ? ' active' : '') +
      '" data-act="setForecastSolve" data-v="invest">每年投入</button></span>' +
      '<button class="hf-link" data-act="forecastDetail">逐年明细 ›</button>' +
      C.qmark('假设：现有持仓按当前「预测年度分红」保持不变；每年新投入与再投部分按你填的股息率生息；' +
        '再投发生在年末，从次年起才计息。股息率未手动设置时跟随当前组合市值息率（组合还没有市值数据时按 4% 假设）。' +
        '这里是按你设定的假设做的推演，与「发现 · 展望未来」是两套口径（那边把期初息率作用于全部资产），不代表实际收益。') +
      '</div></div>';
  }

  /* ---------------- 分红覆盖 ----------------
   * 2026-10-05：支出按两大类展示（生存 / 品质），点分类条才展开该类具体支出（手风琴，
   *   默认展开生存类）。点亮顺序由 calc.coverage() 决定：分红先填生存、生存全亮后才流向品质。
   */
  var COVER_CATS = [
    { key: 'essential', name: '生存支出', icon: 'shield' },
    { key: 'quality', name: '品质支出', icon: 'spark' },
  ];

  function catOf(e) { return e && e.category === 'quality' ? 'quality' : 'essential'; }

  function coverageCard(st, cov, ms) {
    /* 「已点亮」集合先算好，明细区用它排序：已覆盖排左、未覆盖排右，同组内按原顺序。 */
    var litKeys = {};
    cov.items.forEach(function (it) { if (it.lit) litKeys[it.key] = true; });
    var nextKey = cov.nextItem ? cov.nextItem.key : null;

    /* 展开态：两类【各自独立】的布尔集合（可同时展开；默认两类都收起）。
       ★ 两类明细走同一个 itemIcons()，样式（间距/字号/色值/图标/对齐）天然完全一致。 */
    var openSet = (st.ui.coverOpenCats && typeof st.ui.coverOpenCats === 'object')
      ? st.ui.coverOpenCats : {};
    function isOpen(cat) {
      var v = openSet[cat];
      return (v === undefined || v === null) ? U.FOLD.open : v === true;   // 默认折叠（不展开）
    }

    function itemIcons(cat) {
      var list = st.state.expenses.filter(function (e) {
        return e.enabled && catOf(e) === cat;
      }).sort(function (a, b) {
        var la = litKeys[a.key] ? 0 : 1;
        var lb = litKeys[b.key] ? 0 : 1;
        if (la !== lb) return la - lb;
        return (a.sortOrder || 0) - (b.sortOrder || 0);
      });
      if (!list.length) {
        return '<div class="tiny" style="padding:2px 2px 8px">这一类还没有支出项 —— 去 FIRE 视图的「支出分组」里给支出选分类。</div>';
      }
      return '<div class="cover-icons">' + list.map(function (e) {
        var on = litKeys[e.key];
        var cls = 'cover-icon' + (on ? ' on' : '') + (e.key === nextKey ? ' next' : '');
        return '<button class="' + cls + '" data-act="openExpenseEditor" data-key="' + U.esc(e.key) + '">' +
          '<span class="box">' + U.esc(e.icon || '💰') + '</span>' +
          '<span class="nm">' + U.esc(e.label) + '</span>' +
          '</button>';
      }).join('') + '</div>';
    }

    var cats = COVER_CATS.map(function (c) {
      var g = (cov.groups && cov.groups[c.key]) ||
        { count: 0, litCount: 0, monthlyAmount: 0, progress: 0 };
      var open = isOpen(c.key);
      return '<button class="cover-cat' + (open ? ' open' : '') + (g.count ? '' : ' empty') +
        '" data-act="toggleCoverCat" data-v="' + c.key + '">' +
        '<span class="cc-ico">' + UI.icon(c.icon, 15) + '</span>' +
        '<span class="cc-main"><span class="cc-name">' + c.name + '</span>' +
        '<span class="cc-sub">' + U.moneySign(g.monthlyAmount, 0) + '/月 · ' +
        g.litCount + '/' + g.count + ' 已覆盖</span></span>' +
        '<span class="cc-right">' + (g.count ? Math.round(g.progress) + '%' : '—') +
        '<span class="cc-caret">' + UI.icon('chevron', 13) + '</span></span>' +
        '</button>' +
        '<div class="bar"><i style="width:' + g.progress.toFixed(1) + '%"></i></div>' +
        (open ? itemIcons(c.key) : '');
    }).join('');

    /* 整卡可折叠（默认展开）：折叠后仍保留卡头与「X/N 项已被覆盖」大数字，
       明细（总进度条 + 两大类 + 口径说明）收进 .cover-body。 */
    var collapsed = XJ.store.folded('coverCollapsed');   // 默认折叠（util.FOLD.collapsed）

    return '<div class="card' + (collapsed ? ' cover-collapsed' : '') + '">' +
      '<div class="card-head">' +
      '<h2><span class="hd-tag is-light">STAGE COVERAGE</span>分红覆盖</h2><div class="spacer"></div>' +
      '<span class="hint">' + U.esc(ms.name) + '</span>' +
      '<button class="ghost-btn" data-act="gotoTab" data-tab="find">详情</button></div>' +
      '<button class="cover-head" data-act="toggleCoverCard" aria-expanded="' + (collapsed ? 'false' : 'true') + '">' +
      '<span class="cov-big" style="font-size:24px;font-weight:750;letter-spacing:-.8px;color:var(--dividend)">' +
      cov.litCount +
      '<span style="font-size:14px;color:var(--text-3);font-weight:600">/' + cov.totalCount + '</span></span>' +
      '<span class="muted" style="font-size:12.5px">项支出已被股息覆盖</span>' +
      '<span class="cov-caret">' + UI.icon('chevron', 16) + '</span>' +
      '</button>' +
      '<div class="cover-body">' +
      '<div class="bar"><i style="width:' + cov.overallProgress.toFixed(1) + '%"></i></div>' +
      '<div class="cov-cats">' + cats + '</div>' +
      '<div class="tiny" style="margin-top:6px">分红先覆盖生存支出，生存全部满足后再流向品质支出' +
      (cov.nextItem
        ? '；再攒 <b class="c-div">' + U.moneySign(cov.needMore) + '</b> 分红就能点亮 ' +
        (cov.nextItem.icon || '') + U.esc(cov.nextItem.label)
        : '；全部支出项已被股息覆盖，恭喜！') +
      '</div>' +
      '</div>' +
      '</div>';
  }

  /* ---------------- 持仓卡片 ----------------
   * 结构：身份行（图标 / 名称 + 实心涨跌徽章 / 代码）→ 当日分时（交易时段内）→ 四列数据。
   * 代码用市场缩写大写（SH601919），不再单独挂「沪」标签，也不再写「· 股票」。
   */

  /**
   * 技术信号标记（BOLL 下轨 + KDJ 的 J<0）。
   *
   * 口径与红线：
   *   - 文案是中性的「日线下轨 / 周线下轨」，不出现「买入/卖出/推荐」等字样
   *     （项目红线：只做记录，不构成投资建议）。
   *   - 结果【绝不缓存】：K 线缓存是历史，现价每跳一次都可能让信号亮/灭，
   *     所以每次 render 都现算一遍。
   *   - 周线优先于日线（两个都亮时只显示周线）。
   *
   * @returns 有信号时返回 { text, cls }，否则 null
   */
  function signalOf(h) {
    var st = XJ.store;
    var cache = st.state.klineCache && st.state.klineCache[h.symbol];
    if (!cache || !cache.day || cache.day.length < 2) return null;
    var sig = XJ.calc.bollSignal(h.symbol, cache.day, cache.week || [], h.price, XJ.util.today());
    if (!sig) return null;
    return { text: sig.text, cls: sig.cls };
  }

  function holdingCard(h) {
    var state = XJ.store.state;
    var chg = h.changePct;
    var dir = (chg === null || chg === undefined) ? 'flat' : U.direction(chg);
    /* 成本口径标签（分红摊薄 / 加权平均 / 摊薄成本）不再挂在名字旁 —— 太占地方，
       名字会被挤到只剩一两个字。口径在个股详情页的「持仓明细」里仍完整可见。
       这里只保留极少触发、但出现即重要的「已回本」。 */
    var tag = h.costRecovered ? '<span class="hc-tag pill div">已回本</span>' : '';
    var mvDec = (h.marketValueCny !== null && Math.abs(h.marketValueCny) >= 10000) ? 0 : 2;

    /* 技术信号（中性文案，随现价每次重算；周线优先于日线） */
    var sigObj = signalOf(h);
    var sig = sigObj
      ? '<span class="hc-sig ' + sigObj.cls + '">' + U.esc(sigObj.text) + '</span>'
      : '';

    /* 当日分时：收盘后也画（缓存里留着最近一个交易日的数据，落盘持久化）。
       非当日的数据挂一行小字标注日期，免得收盘后 / 周末看到一条静止曲线误以为实时。 */
    var min = XJ.store.minuteOf(h.symbol);
    var minToday = min && min.date === U.today();
    var showMin = !!(min && min.points && min.points.length >= 2);
    var prev = h.prevClose;
    var chgAmt = (h.price !== null && h.price !== undefined && prev) ? h.price - prev : null;
    /* 当日参考盈亏（人民币口径）：持股数 ×（现价 − 昨收）× 该标的币种汇率 */
    var dayPnl = (U.num(chg) !== null && chgAmt !== null && h.qty > 0 && h.fxRate > 0) ? chgAmt * h.qty * h.fxRate : null;

    /* 股息率分位徽标：与个股详情页同一函数、同一窗口；现价一变就跟着重算。
       口径提示写进 title —— 它和左边那个「股价息」的分子不是同一个（那边只算已实施、按财年基准平均）。 */
    var pctBadge = (function () {
      var plans = XJ.calc.plansOf(XJ.store.state, h.symbol) || [];
      var closes = XJ.calc.yieldClosesOf(XJ.store.state, h.symbol);
      if (!plans.length || !closes) return '';
      var w = U.num(XJ.store.state.settings && XJ.store.state.settings.yieldPctWin);
      if (XJ.calc.YIELD_PCT_WINDOWS.indexOf(w) < 0) w = XJ.calc.YIELD_PCT_DEFAULT;
      var r = XJ.calc.yieldPercentile(plans, closes, { years: w, today: U.today(), price: h.price });
      if (!r) return '';
      if (r.insufficient) {
        return '<i class="hc-pct lo" title="近 ' + w + ' 年只有 ' + r.days +
          ' 个交易日（不足 120 天），样本还不够算分位">样本不足</i>';
      }
      var v = Math.round(r.pct);
      return '<i class="hc-pct' + (v >= 80 ? ' hi' : (v <= 20 ? ' lo' : '')) + '"' +
        ' title="股息率分位：按本财年派现（含预案）÷ 实时价，高于近 ' + w + ' 年 ' + v +
        '% 的交易日">' + v + '</i>';
    })();

    /* 价格行（2026-10-06 重排）：
         【主位】涨跌% —— 放大实底徽章（红涨绿跌，白字），一眼看到今天涨跌
         【次位】实时价格 —— 小号灰色，退为次要信息
       价差（±金额）已移除；这一行【始终显示】—— 无分时数据时只是没有曲线，
       停牌 / 无缓存 / 非交易时段也能看到涨跌主信息。 */
    var quoteDay = String(h.quoteTime || '').replace(/\D/g, '').slice(0, 8);
    var date = quoteDay.length === 8 ? quoteDay.slice(4, 6) + '/' + quoteDay.slice(6, 8) : '';
    var source = h.quoteSource === 'nav' ? '公布净值' : (h.quoteSource === 'close' ? '日线报价' : '行情');
    var quoteLabel = h.price === null ? '等待报价' : source + (date ? ' · ' + date : '');
    var intra = '<div class="hc-intra">' +
      (showMin ? '<div class="hc-spark">' + XJ.chart.sparkline(min.points, { prevClose: prev }) + '</div>' :
        '<span class="hc-quote-label">' + U.esc(quoteLabel) + '</span>') +
      '<div class="hc-px">' +
      (chg === null || chg === undefined ? '<span class="chg chg-lg flat hc-quote-missing">暂无涨跌</span>' : '<span class="chg chg-lg ' + dir +
        '" data-anim="A" data-anim-key="' + U.esc(h.symbol) + ':pxchg">' + U.signPct(chg) + '</span>') +
      '<b data-anim="A" data-anim-key="' + U.esc(h.symbol) + ':px">' +
      (h.price === null || h.price === undefined ? '—' : U.money(h.price, h.quoteSource === 'nav' ? 4 : 2)) + '</b>' +
      (showMin && (!minToday || h.quoteSource === 'close') ? '<i class="hc-at">' + U.esc(h.quoteSource === 'close' ? quoteLabel : U.mdShort(min.date)) + '</i>' : '') +
      '</div>' +
      /* 当日参考盈亏（金额）：持股数 ×（现价 − 昨收）× 汇率 —— 报价一变就跟着变 */
      (dayPnl === null ? '' : '<div class="hc-daypnl ' + U.dirClass(dayPnl) + '">' + (h.quoteSource === 'nav' ? '净值变动 ' : '较昨收 ') +
        U.signMoney(dayPnl, 0) + '</div>') +
      '</div>';

    /* 卡片主体是「进详情」按钮，删除是独立按钮 —— 不能嵌套 button */
    return '<div class="hold-card">' +
      '<button class="hc-main" data-act="openSymbol" data-symbol="' + U.esc(h.symbol) + '">' +
      '<div class="hc-head">' +
      UI.avatar(h.name, h.symbol, 42, C.logoOf(h), 'hc-avatar') +
      '<div class="hc-id">' +
      /* 名字独占第一行，窄屏也能完整显示。
         ★ 2026-10-06：代码旁的涨跌幅徽章已移除 —— 涨跌% 只在价格行以大号实底徽章出现一次，
           同一信息不在卡片上重复两遍。 */
      '<div class="hc-name"><span class="nm">' + U.esc(h.name) + '</span>' + tag + '</div>' +
      '<div class="hc-code">' + U.esc(XJ.market.displayCode(h.symbol)) +
      sig +
      '</div>' +
      '</div>' +
      '<div class="hc-right">' +
      '<div class="hc-div" data-anim="A" data-anim-key="' + U.esc(h.symbol) + ':market">' + XJ.usdiv.moneyText(state, h.symbol, h.marketValue, mvDec) + '</div>' +
      '<div class="hc-div-lbl">市值</div>' +
      '</div>' +
      '</div>' +
      intra +
      '<div class="hc-grid">' +
      '<div class="hc-cell"><div class="k">持仓</div><div class="v" data-anim="B" data-anim-key="' + U.esc(h.symbol) + ':qty">' + U.qtyText(h.qty) + '股</div></div>' +
      '<div class="hc-cell"><div class="k">预测分红</div><div class="v" data-anim="B" data-anim-key="' + U.esc(h.symbol) + ':div">' + XJ.usdiv.moneyText(state, h.symbol, h.predictedDividend) + '</div></div>' +
      '<div class="hc-cell"><div class="k">成本</div><div class="v' + (h.avgCost < 0 ? ' c-div' : '') + '" data-anim="B" data-anim-key="' + U.esc(h.symbol) + ':cost">' + U.money(h.avgCost, 4) + '</div></div>' +
      '<div class="hc-cell"><div class="k">股价息</div><div class="v c-div"><span data-anim="B" data-anim-key="' + U.esc(h.symbol) + ':yld"' +
      (h.hkTaxRate > 0 && h.dividendYield !== null
        ? ' title="已扣 ' + Math.round(h.hkTaxRate * 100) + '% 港股通股息税（税前 ' + U.pct(h.dividendYield / (1 - h.hkTaxRate)) + '）"'
        : '') +
      '>' + (h.dividendYield === null ? '—' : U.pct(h.dividendYield)) + '</span>' + pctBadge + '</div></div>' +
      '</div>' +
      '</button>' +
      '<button class="hc-del" data-act="deleteHolding" data-symbol="' + U.esc(h.symbol) + '" ' +
      'aria-label="删除该持仓" title="删除该持仓">' + UI.icon('trash', 15, 1.8) + '</button>' +
      '</div>';
  }

  /* ---------------- 市场筛选芯片 ---------------- */
  function marketChips(st, rows) {
    var counts = { all: rows.length };
    rows.forEach(function (h) { counts[h.assetType] = (counts[h.assetType] || 0) + 1; });
    var order = [
      { key: 'all', label: '全部' },
      { key: 'stock', label: 'A股' },
      { key: 'etf', label: 'ETF' },
      { key: 'of', label: '场外基金' },
      { key: 'hk', label: '港股' },
      { key: 'us', label: '美股' },
    ];
    var cur = st.ui.marketFilter || 'all';
    var visible = order.filter(function (o) { return counts[o.key]; });
    // 只有一种资产类型时，筛选没有意义
    if (visible.filter(function (o) { return o.key !== 'all'; }).length <= 1) return '';
    return '<div class="chips">' + visible.map(function (o) {
      return '<button class="chip' + (o.key === cur ? ' active' : '') + '" data-act="setMarketFilter" data-key="' + o.key + '">' +
        '<span class="dotm"></span>' + U.esc(o.label) + ' ' + (counts[o.key] || 0) + '</button>';
    }).join('') + '</div>';
  }

  function recentDividends(st, holdings) {
    var symbols = new Set(holdings.map(function (h) { return h.symbol; }));
    var order = { payout: 0, register: 1, exdiv: 2 };
    var labels = { payout: '派息日', register: '股权登记日', exdiv: '除权除息日' };
    var events = XJ.calc.calendarEvents(st.state, st.acc(), U.today(), null).filter(function (e) {
      return symbols.has(e.symbol) && !e.isEstimate;
    }).sort(function (a, b) {
      return a.date.localeCompare(b.date) || order[a.type] - order[b.type];
    }).slice(0, 3);
    return '<section class="card recent-div"><header><strong>近期分红</strong>' +
      '<button class="ghost-btn" data-act="openRecentCalendar" data-date="' + (events.length ? events[0].date : U.today()) + '">查看日历</button></header>' +
      (events.length ? events.map(function (e) {
        return '<button class="recent-event" data-act="openRecentCalendar" data-date="' + U.esc(e.date) + '">' +
          '<i class="re-dot ' + U.esc(e.type) + '" aria-hidden="true"></i>' +
          '<time>' + U.esc(e.date) + '</time><b>' + U.esc(e.name) +
          '</b><span>' + labels[e.type] + '</span>' + UI.icon('chevron', 14) + '</button>';
      }).join('') : '<p class="tiny">暂无已披露的近期分红日期</p>') + '</section>';
  }

  function holdingResults(st, all) {
    var filter = st.ui.marketFilter || 'all';
    var query = String(st.ui.holdingQuery || '').trim().toLocaleLowerCase();
    var marketRows = filter === 'all' ? all : all.filter(function (h) { return h.assetType === filter; });
    var rows = marketRows.filter(function (h) {
      return !query || [h.name, h.symbol, XJ.market.displayCode(h.symbol)].join(' ').toLocaleLowerCase().indexOf(query) >= 0;
    });
    var html = '<div class="holding-result-count tiny" role="status">' +
      (query ? '找到 ' + rows.length + ' / ' + marketRows.length + ' 只持仓' : '') + '</div>';
    if (!rows.length) {
      return html + (query
        ? UI.emptyState('🔎', '没有找到这只持仓', '可修改名称或代码，或清除搜索后查看当前市场的持仓。',
          '<button class="ghost-btn" data-act="clearHoldingSearch">清除搜索</button>')
        : UI.emptyState('📭', '当前市场暂无持仓', '切换市场，或添加一笔新的持仓。',
          '<button class="ghost-btn primary" data-act="openAddHolding">添加持仓</button>'));
    }
    return html + '<div class="hold-list">' + rows.map(holdingCard).join('') + '</div>';
  }

  function updateSearch(node) {
    var st = XJ.store;
    st.ui.holdingQuery = node.value;
    var region = document.getElementById('holding-results');
    if (region) region.innerHTML = holdingResults(st, sortHoldings(XJ.calc.summary(st.state, st.acc()).holdings, st.ui.sortMode));
    var clear = document.querySelector('.holding-search [data-act="clearHoldingSearch"]');
    if (clear) clear.hidden = !node.value;
  }

  function render() {
    var st = XJ.store;
    var s = XJ.calc.summary(st.state, st.acc());
    var cov = XJ.calc.coverage(s.totalPredicted, st.state.expenses, 7);
    var ms = XJ.calc.milestone(cov.overallProgress);

    var html = '';
    html += C.statusBanner();
    html += C.accountSwitcher();
    html += '<div class="sx-command-grid">' + earningsCard(s);

    if (!st.hasAnyData() && !s.receivedCount) {
      html += heroCard(st, s, cov) + '</div>';
      html += UI.emptyState('rocket', '还没有持仓记录',
        '添加第一只持仓，启动你的轨道股息遥测。只需股票代码、持有数量和成本价。',
        '<button class="ghost-btn primary" data-act="openAddHolding">' + UI.icon('plus', 15) + ' 添加持仓</button>');
      html += renderAboutCard();
      return html;
    }

    html += heroCard(st, s, cov) + '</div>';
    if (XJ.spacex && XJ.spacex.aiTelemetryStrip) html += XJ.spacex.aiTelemetryStrip(st, s, cov);
    var quoteAt = new Date(st.state.settings.lastQuoteAt || '');
    if (isFinite(quoteAt.getTime())) {
      html += '<div class="tiny" style="text-align:right;margin:0 2px 8px">行情上次更新 ' +
        U.esc(quoteAt.toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })) + '</div>';
    }
    html += '<div class="card forecast-card"><button class="fold-head" data-act="toggleOverviewForecast" aria-expanded="' +
      !!st.ui.overviewForecast + '"><span>分红试算</span>' + UI.icon('chevron', 16) + '</button>' +
      (st.ui.overviewForecast ? (s.missingFx ? '<p class="forecast-unavailable">补齐汇率后可计算组合预测。</p>' : forecastStrip(st, s)) : '') + '</div>';
    if (!s.missingFx) html += coverageCard(st, cov, ms);

    /* ---- 资产走势（市值 / 净资产曲线，卡片自带标题与折叠） ---- */
    html += XJ.views.networth.render();

    /* ---- 我的持仓 ---- */
    var all = sortHoldings(s.holdings, st.ui.sortMode);

    html += '<div class="overview-holdings-head"><h2><span class="hd-tag is-light">ACTIVE PAYLOADS</span>我的持仓 <span>' + all.length + ' 只</span></h2>' +
      '<button class="ghost-btn primary" data-act="openAddHolding">' + UI.icon('plus', 15) + ' 添加持仓</button></div>';
    if (all.length) html += recentDividends(st, all);

    html += '<div class="chips overview-sort" role="group" aria-label="持仓排序">' + [['dividend', '分红'], ['marketValue', '市值'], ['yield', '股价息'], ['costYield', '成本息率'], ['pl', '盈亏']].map(function (o) {
      var selected = st.ui.sortMode === o[0];
      return '<button class="chip' + (selected ? ' active' : '') + '" data-act="setSort" data-mode="' + o[0] +
        '" aria-pressed="' + selected + '">' + o[1] + '</button>';
    }).join('') + '</div>';

    html += marketChips(st, all);

    if (all.length) html += '<div class="holding-search">' + UI.icon('search', 18) +
      '<input id="holding-search" type="search" autocomplete="off" aria-label="搜索当前账户持仓" ' +
      'placeholder="搜索持仓名称或代码" data-input="searchHoldings" value="' + U.esc(st.ui.holdingQuery || '') + '">' +
      '<button class="ghost-btn" data-act="clearHoldingSearch"' + (st.ui.holdingQuery ? '' : ' hidden') +
      ' aria-label="清除持仓搜索">清除</button></div>';
    html += '<div id="holding-results">' + holdingResults(st, all) + '</div>';

    html += renderAboutCard();
    return html;
  }

  function renderAboutCard() {
    return '<div class="card" style="margin-top:14px">' +
      '<div class="tiny" style="line-height:1.8">' +
      '<b style="color:var(--text-2)">SPACEX · 轨道股息遥测</b> · 只做记录，不提供股票买卖、不推荐标的、不提供任何投资建议。' +
      '分红方案来自公开数据，派息日为按除权除息日推算的<b>预估值</b>（基金/港股为数据源给出的真实发放日），请以券商实际到账为准。' +
      '</div></div>';
  }

  return {
    render: render,
    bind: bind,
    unbind: unbind,
    dividendClock: dividendClock,
    updateSearch: updateSearch,
    sortHoldings: sortHoldings,
    holdingCard: holdingCard,
    heroCard: heroCard,
    marketChips: marketChips,
  };
})();

