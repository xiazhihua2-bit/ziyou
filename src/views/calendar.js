/* ==================== 视图：分红日历 + 年度总览（SpaceX 发射窗口 & 盈亏遥测） ==================== */
XJ.views.calendar = (function () {
  var U = XJ.util, UI = XJ.ui, C = XJ.views.common;

  var TYPE_META = {
    register: { dot: 'register', color: 'var(--blue)', label: '股权登记日' },
    exdiv: { dot: 'exdiv', color: 'var(--up)', label: '除权除息日' },
    payout: { dot: 'payout', color: 'var(--payout)', label: '派息日' },
  };

  /* ---------------- 盈亏数据轻量记忆缓存 ---------------- */
  var pnlMemo = { key: '', value: null };
  function getPnl(st, acc, y, m) {
    var qStamp = (st.state.settings && st.state.settings.lastQuoteAt) || '';
    var key = [st.revision, U.today(), acc, y, m, qStamp].join('|');
    if (pnlMemo.key === key && pnlMemo.value) return pnlMemo.value;
    var val = XJ.calc.calendarPnl(st.state, acc, y, m);
    pnlMemo.key = key;
    pnlMemo.value = val;
    return val;
  }

  function pnlModeOf(st) {
    return st.ui.calPnlMode === 'pct' ? 'pct' : 'amt';
  }

  /* 格子内紧凑格式化（保证在 360px 手机端不拥挤、不遮挡日期与派息点） */
  function fmtCellPnl(rec, mode) {
    if (!rec) return '';
    if (mode === 'pct') {
      if (rec.pct === null || rec.pct === undefined || !isFinite(rec.pct)) return '';
      var pv = Number(rec.pct);
      var sign = pv > 0 ? '+' : (pv < 0 ? '-' : '');
      var ap = Math.abs(pv);
      return sign + (ap >= 10 ? ap.toFixed(1) : ap.toFixed(2)) + '%';
    }
    if (rec.pnl === null || rec.pnl === undefined || !isFinite(rec.pnl)) return '';
    var v = Number(rec.pnl);
    var av = Math.abs(v);
    if (av < 0.05) return '0';
    var s = v > 0 ? '+' : '-';
    if (av >= 10000) return s + (av / 10000).toFixed(1) + 'w';
    if (av >= 1000) return s + (av / 1000).toFixed(1) + 'k';
    if (av >= 10) return s + Math.round(av);
    return s + av.toFixed(1);
  }

  function pnlTitleText(rec) {
    if (!rec) return '';
    var parts = [];
    if (rec.pnl !== null && rec.pnl !== undefined && isFinite(rec.pnl)) {
      parts.push('盈亏 ' + U.signMoney(rec.pnl, 2));
    }
    if (rec.pct !== null && rec.pct !== undefined && isFinite(rec.pct)) {
      parts.push('收益率 ' + U.signPct(rec.pct));
    }
    if (rec.live) parts.push('实时估算');
    return parts.join(' · ');
  }

  function pnlDirClass(v) {
    if (v === null || v === undefined || !isFinite(v)) return 'flat';
    return v > 0.004 ? 'up' : (v < -0.004 ? 'down' : 'flat');
  }

  /* ---------------- 金额 / 收益率 切换条 ---------------- */
  function pnlToggleHtml(mode) {
    return '<div class="cal-pnl-toggle" role="group" aria-label="盈亏显示模式">' +
      '<button type="button" class="' + (mode === 'amt' ? 'active' : '') + '" data-act="setCalPnlMode" data-v="amt" aria-pressed="' + (mode === 'amt') + '">金额 ¥</button>' +
      '<button type="button" class="' + (mode === 'pct' ? 'active' : '') + '" data-act="setCalPnlMode" data-v="pct" aria-pressed="' + (mode === 'pct') + '">收益率 %</button>' +
      '</div>';
  }

  /* ---------------- 月度 / 年度盈亏遥测条（SpaceX 规格表） ---------------- */
  function formatPrimaryStat(stat, mode) {
    if (!stat || (stat.pnl === null && stat.pct === null)) return { main: '—', sub: '暂无数据', cls: 'flat' };
    if (mode === 'pct') {
      var hasPct = stat.pct !== null && stat.pct !== undefined && isFinite(stat.pct);
      return {
        main: hasPct ? U.signPct(stat.pct) : '—',
        sub: stat.pnl !== null && isFinite(stat.pnl) ? U.signMoney(stat.pnl, 0) : '—',
        cls: pnlDirClass(hasPct ? stat.pct : stat.pnl),
      };
    }
    var hasAmt = stat.pnl !== null && stat.pnl !== undefined && isFinite(stat.pnl);
    return {
      main: hasAmt ? U.signMoney(stat.pnl, 0) : '—',
      sub: stat.pct !== null && isFinite(stat.pct) ? U.signPct(stat.pct) : '—',
      cls: pnlDirClass(hasAmt ? stat.pnl : stat.pct),
    };
  }

  function pnlSummaryBar(pnl, mode, y, m) {
    var ms = formatPrimaryStat(pnl.month, mode);
    var ys = formatPrimaryStat(pnl.year, mode);
    return '<section class="cal-pnl-bar" aria-label="月度与年度盈亏遥测">' +
      '<div class="cal-pnl-head">' +
      '<span class="cal-pnl-kicker"><i class="sx-live-dot" aria-hidden="true"></i>P&amp;L TELEMETRY // 盈亏遥测</span>' +
      pnlToggleHtml(mode) +
      '</div>' +
      '<div class="cal-pnl-grid">' +
      '<div class="cal-pnl-col">' +
      '<div class="cal-pnl-lbl">' + y + '年' + m + '月 · MONTH P&amp;L</div>' +
      '<div class="cal-pnl-val ' + ms.cls + '" data-anim="A">' + U.esc(ms.main) + '</div>' +
      '<div class="cal-pnl-sub"><span>' + U.esc(ms.sub) + '</span>' +
      (pnl.month.days ? '<em>胜 ' + pnl.month.winDays + ' / 负 ' + pnl.month.lossDays + '</em>' : '') + '</div>' +
      '</div>' +
      '<div class="cal-pnl-col">' +
      '<div class="cal-pnl-lbl">' + y + '年 · YEAR P&amp;L</div>' +
      '<div class="cal-pnl-val ' + ys.cls + '" data-anim="A">' + U.esc(ys.main) + '</div>' +
      '<div class="cal-pnl-sub"><span>' + U.esc(ys.sub) + '</span>' +
      (pnl.year.days ? '<em>胜 ' + pnl.year.winDays + ' / 负 ' + pnl.year.lossDays + '</em>' : '') + '</div>' +
      '</div>' +
      '</div>' +
      (pnl.missingFx ? '<div class="cal-pnl-warn">部分外币持仓缺少汇率，盈亏统计可能不完整</div>' : '') +
      '</section>';
  }

  /* ---------------- 顶部切换 ---------------- */
  function segSwitch(st) {
    var cur = st.ui.calView || 'calendar';
    var isAnn = cur === 'annual';
    var rpMode = isAnn ? 'annual' : 'monthly';
    var rpPeriod = isAnn
      ? String(st.ui.annualYear || U.yearOf(U.today()))
      : (String(st.ui.calYear || U.yearOf(U.today())) + '-' + U.pad2(Number(st.ui.calMonth || U.monthOf(U.today()))));
    return '<div class="sx-cal-badge"><span class="hd-tag is-light">MISSION TIMELINE | 发射窗口</span></div>' +
      '<div class="segmented" style="margin-bottom:8px">' +
      [['calendar', '日历'], ['annual', '年度总览']].map(function (o) {
        return '<button class="' + (o[0] === cur ? 'active' : '') + '" data-act="setCalView" data-v="' + o[0] + '">' + o[1] + '</button>';
      }).join('') + '</div>' +
      '<button type="button" class="cal-rp-link" data-act="openReport" data-mode="' + rpMode + '" data-period="' + U.esc(rpPeriod) + '">' +
      UI.icon('mail', 12) + '<span>' + (isAnn ? ('阅读 ' + rpPeriod + ' 年度报告 ›') : ('阅读 ' + rpPeriod + ' 月度报告 ›')) + '</span></button>';
  }

  /* ---------------- 分红方案舱（彻底重做：SpaceX PAYLOAD MANIFEST 工业风格） ---------------- */
  function trimNum(v) {
    var s = U.money(v, 4);
    return s.indexOf('.') >= 0 ? s.replace(/\.?0+$/, '') : s;
  }

  function manifestIconSvg() {
    return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="7" stroke-dasharray="3 2.2"/>' +
      '<circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none"/>' +
      '<line x1="12" y1="2" x2="12" y2="5"/><line x1="12" y1="19" x2="12" y2="22"/>' +
      '<line x1="2" y1="12" x2="5" y2="12"/><line x1="19" y1="12" x2="22" y2="12"/>' +
      '</svg>';
  }

  function pendingCard(st, pend) {
    if (!pend.count) return '';
    var collapsed = XJ.store.folded('pendCollapsed');
    var padCount = pend.count < 10 ? '0' + pend.count : String(pend.count);
    return '<section class="pend-card sx-manifest' + (collapsed ? ' collapsed' : '') + '" aria-label="已公布分红方案清单">' +
      '<div class="sx-mf-bar">' +
      '<span class="sx-mf-tag"><i class="sx-live-dot" aria-hidden="true"></i>PAYLOAD MANIFEST // 已公布分红方案</span>' +
      '<span class="sx-mf-count">' + padCount + ' PENDING</span>' +
      '</div>' +
      '<button class="pend-head" data-act="togglePend">' +
      '<span class="pend-ico">' + manifestIconSvg() + '</span>' +
      '<span class="pend-hmain">' +
      '<span class="pend-title"><b>' + pend.count + '</b> 只持仓等待除权窗口</span>' +
      '<span class="pend-sub" data-anim="A">预计入账 <b>' + XJ.calc.dividendAmountText(pend.amounts) + '</b>' +
      (pend.undatedTotal > 0
        ? '<i class="pend-subnote" data-anim="A">含 <b class="c-receipt">' + XJ.calc.dividendAmountText(pend.undatedAmounts) + '</b> 除权日待定</i>'
        : '') +
      '</span>' +
      '</span>' +
      '<span class="pend-caret">' + UI.icon('chevron', 16) + '</span>' +
      '</button>' +
      '<div class="pend-body">' +
      '<div class="sx-mf-cols" aria-hidden="true"><span>PAYLOAD / 载荷</span><span>EST. / 预计入账</span></div>' +
      pend.items.map(function (it, idx) {
        var isTbd = !it.exDate;
        var slotNo = (idx + 1 < 10 ? '0' : '') + (idx + 1);
        return '<button class="pend-item' + (isTbd ? ' is-tbd' : ' is-dated') + '" data-act="openSymbol" data-symbol="' + U.esc(it.symbol) +
          '" title="' + U.esc(it.exDate ? '除权日 ' + it.exDate : '除权日尚未公告（金额按当前持股数预估）') + '">' +
          '<span class="pi-row">' +
          '<span class="pi-name"><em class="sx-mf-idx">' + slotNo + '</em>' + U.esc(it.name) +
          '<i class="pi-tag">' + U.esc(XJ.market.displayCode(it.symbol)) + '</i></span>' +
          '<span class="pi-amt" data-anim="A">' + XJ.usdiv.moneyText(st.state, it.symbol, it.amount) + '</span>' +
          '</span>' +
          '<span class="pi-row">' +
          '<span class="pi-desc">每10股派 ' + trimNum(it.per10) + ' ' + U.esc(it.currency) +
          (it.hkTaxRate > 0 ? '（扣' + Math.round(it.hkTaxRate * 100) + '%税）' : '') +
          ' · 持股 ' + U.qtyText(it.qty) + '股</span>' +
          '<span class="pi-when">' + (it.exDate
            ? '除权日 ' + U.esc(String(it.exDate).slice(5))
            : '<i class="pi-tbd">除权日待定</i>') +
          (it.undatedCount && it.exDate ? ' +' + it.undatedCount + ' 待定' : '') +
          '</span>' +
          '</span>' +
          '</button>';
      }).join('') +
      '<div class="pend-foot">' + UI.icon('calendar', 12) + ' ' +
      '<span>TELEMETRY // ' + (pend.undatedCount ? '待定方案按当前持股数预估；' : '') +
      '除权日确定后自动排入发射日历，实际入账以券商流水为准。</span></div>' +
      '</div>' +
      '</section>';
  }

  /* ---------------- 日历 ---------------- */
  function eventLine(e, st) {
    var m = TYPE_META[e.type] || TYPE_META.payout;
    var amtTxt = XJ.usdiv.moneyText(st.state, e.symbol, e.amount);
    var right = e.amount === null || e.amount === undefined
      ? ''
      : '<div class="row-v c-div">' + amtTxt + '</div>';
    var sub = e.needsReview ? '分红资格待核对，可按券商记录补录'
      : '每股 ' + U.money(e.perShare, 4) + ' ' + XJ.market.currency(e.symbol) +
        (e.hkTaxRate > 0 ? '（扣' + Math.round(e.hkTaxRate * 100) + '%税）' : '') + ' · ' +
        (e.estimatedQty ? '预计持股 ' : '登记数量 ') + U.qtyText(e.qty) + ' 股';
    if (e.soldWithEntitlement) sub += ' · 已清仓，本次仍有分红资格';
    return '<button class="list-row calendar-event" data-date="' + U.esc(e.date) + '" data-type="' + e.type + '" data-act="openSymbol" data-symbol="' + U.esc(e.symbol) + '">' +
      UI.avatar(e.name, e.symbol, 38, C.logoFor(e.symbol)) +
      '<div class="row-main">' +
      '<div class="row-t"><span class="nm">' + U.esc(e.name) + '</span>' +
      (e.isImplemented ? '' : '<span class="pill gray">预案</span>') +
      '</div>' +
      '<div class="row-s">' + U.esc(XJ.market.displayCode(e.symbol)) + ' · ' +
      '<span style="color:' + m.color + ';font-weight:600">' + U.esc(e.isEstimate ? '预计派息日' : m.label) + '</span> · ' + sub + '</div>' +
      '</div>' +
      '<div class="row-right">' + right +
      '<div class="row-v2">' + U.esc(e.reportDate.slice(0, 7)) + ' ' + U.esc(e.reportType) + '</div>' +
      '</div>' +
      '<span class="chev">' + UI.icon('chevron', 16) + '</span>' +
      '</button>';
  }

  function monthGrid(mv, selDate, pnlByDate, pnlMode, pnlDate) {
    var first = new Date(mv.year, mv.month - 1, 1);
    var startPad = first.getDay();
    var daysInMonth = new Date(mv.year, mv.month, 0).getDate();
    var prevDays = new Date(mv.year, mv.month - 1, 0).getDate();
    var today = U.today();
    var activeDate = pnlDate || selDate;

    var cells = '';
    for (var i = startPad - 1; i >= 0; i--) {
      cells += '<div class="cal-cell other"><span class="cal-day">' + (prevDays - i) + '</span><span class="cal-pnl"></span><span class="cal-dots"></span></div>';
    }
    for (var d = 1; d <= daysInMonth; d++) {
      var ds = mv.year + '-' + U.pad2(mv.month) + '-' + U.pad2(d);
      var evs = mv.byDate[ds] || [];
      var types = {};
      evs.forEach(function (e) { types[e.type] = true; });
      var rec = pnlByDate && pnlByDate[ds] ? pnlByDate[ds] : null;
      var pnlTxt = fmtCellPnl(rec, pnlMode);
      var pDir = rec ? pnlDirClass(pnlMode === 'pct' ? rec.pct : rec.pnl) : '';

      var cls = 'cal-cell is-clickable';
      if (ds === today) cls += ' today';
      else if (evs.length) cls += ' has';
      if (activeDate === ds) cls += (ds === today ? ' is-picked' : ' sel is-picked');
      if (pDir === 'up') cls += ' pnl-up';
      else if (pDir === 'down') cls += ' pnl-down';

      var dots = ['register', 'exdiv', 'payout'].filter(function (t) { return types[t]; })
        .map(function (t) { return '<span class="cal-dot ' + t + '"></span>'; }).join('');
      var tip = [ds];
      if (rec) tip.push(pnlTitleText(rec));
      if (evs.length) tip.push(evs.length + ' 条分红事件');

      /* 关键契约：有分红事件的格子用 data-act="selDate"（保持 shoot-overview.mjs 对筛选后数量的断言），
         无分红事件的格子用 data-act="selPnlDate"，这样每一天都可以点击展开/收起当日个股盈亏。 */
      var act = evs.length ? 'selDate' : 'selPnlDate';
      var aria = ds + (evs.length ? '，' + evs.length + ' 条分红事件' : '') + (rec ? '，' + pnlTitleText(rec) : '');
      cells += '<button type="button" class="' + cls + '"' +
        ' title="' + U.esc(tip.join(' · ')) + '"' +
        ' data-act="' + act + '" data-date="' + ds + '"' +
        ' aria-label="' + U.esc(aria) + '"' +
        ' aria-pressed="' + (activeDate === ds) + '">' +
        '<span class="cal-day">' + d + '</span>' +
        '<span class="cal-pnl' + (pnlTxt ? ' ' + pDir : '') + '">' + U.esc(pnlTxt) + '</span>' +
        '<span class="cal-dots">' + dots + '</span>' +
        '</button>';
    }
    var total = startPad + daysInMonth;
    var tail = (7 - (total % 7)) % 7;
    for (var t = 1; t <= tail; t++) {
      cells += '<div class="cal-cell other"><span class="cal-day">' + t + '</span><span class="cal-pnl"></span><span class="cal-dots"></span></div>';
    }
    return cells;
  }

  /* ---------------- 单日个股盈亏抽屉（点击展开，再点日期或收起按钮收回） ---------------- */
  function dayStockPnlPanel(st, acc, date, pnlByDate) {
    if (!date) return '';
    var detail = XJ.calc.dayStockPnl(st.state, acc, date);
    var rec = pnlByDate && pnlByDate[date] ? pnlByDate[date] : null;
    var sumPnl = detail.items.length ? detail.totalPnl : (rec ? rec.pnl : null);
    var sumPct = detail.items.length ? detail.totalPct : (rec ? rec.pct : null);
    var dir = pnlDirClass(sumPnl);
    var closeAct = st.ui.selDate === date ? 'selDate' : 'selPnlDate';

    var body = '';
    if (!detail.items.length) {
      body = '<div class="cdp-empty">该日无持仓或非交易日行情数据 · 再次点击日期可收起</div>';
    } else {
      body = '<div class="cdp-list">' + detail.items.map(function (it) {
        var rDir = pnlDirClass(it.pnlCny);
        return '<button type="button" class="cdp-row" data-act="openSymbol" data-symbol="' + U.esc(it.symbol) + '">' +
          UI.avatar(it.name, it.symbol, 32, C.logoFor(it.symbol)) +
          '<span class="cdp-main">' +
          '<span class="cdp-name">' + U.esc(it.name) +
          (it.divCny > 0 ? '<em class="cdp-div">+' + U.moneySign(it.divCny, 0) + '分红</em>' : '') +
          '</span>' +
          '<span class="cdp-sub">' + U.esc(it.code) + ' · ' + U.qtyText(it.qty) + '股 · ' +
          U.money(it.price, 2) + ' ' + U.esc(it.currency) + '</span>' +
          '</span>' +
          '<span class="cdp-right ' + rDir + '">' +
          '<b class="cdp-amt">' + U.signMoney(it.pnlCny, 2) + '</b>' +
          '<em class="cdp-pct">' + (it.pct !== null && isFinite(it.pct) ? U.signPct(it.pct) : '—') + '</em>' +
          '</span>' +
          '</button>';
      }).join('') + '</div>';
    }

    return '<section class="cal-day-pnl-panel" aria-label="' + U.esc(date) + ' 个股盈亏明细">' +
      '<div class="cdp-head">' +
      '<div class="cdp-hl">' +
      '<span class="cdp-kicker"><i class="sx-live-dot" aria-hidden="true"></i>DAILY STOCK P&amp;L // ' + U.esc(date) +
      (detail.isLive ? ' · 实时' : '') + '</span>' +
      (sumPnl !== null && sumPnl !== undefined && isFinite(sumPnl)
        ? '<span class="cdp-total ' + dir + '">' + U.signMoney(sumPnl, 2) +
          (sumPct !== null && sumPct !== undefined && isFinite(sumPct) ? ' · ' + U.signPct(sumPct) : '') + '</span>'
        : '') +
      '</div>' +
      '<button type="button" class="cdp-close" data-act="' + closeAct + '" data-date="" aria-label="收起当日盈亏">收起 ✕</button>' +
      '</div>' +
      body +
      '</section>';
  }

  /* ---------------- 下一笔派息倒计时横幅（Stock Events / DivTracker 风格） ---------------- */
  function nextPayoutBanner(st, acc) {
    var today = U.today();
    var all = XJ.calc.calendarEvents(st.state, acc, today, null).filter(function (e) {
      return e.type === 'payout' && e.date >= today;
    }).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    if (!all.length) return '';
    var nearestDate = all[0].date;
    var items = all.filter(function (e) { return e.date === nearestDate; });
    var days = U.daysBetween(today, nearestDate);
    var isToday = days !== null && days <= 0;
    var badge = isToday ? 'TODAY' : ('T-' + days + ' 天');
    var nameSum = U.esc(items[0].name) + (items.length > 1 ? ' 等 ' + items.length + ' 只' : '');
    var est = XJ.calc.dividendAmounts(st.state, items.map(function (e) {
      return { symbol: e.symbol, amount: e.amount };
    }), false);
    var amtTxt = (est.total > 0 || est.missing) ? XJ.calc.dividendAmountText(est) : '';
    return '<button type="button" class="card next-payout-card' + (isToday ? ' is-today' : '') +
      '" data-act="jumpToPayoutDate" data-date="' + U.esc(nearestDate) + '">' +
      '<span class="np-badge' + (isToday ? ' is-today' : '') + '">' + U.esc(badge) + '</span>' +
      '<span class="np-main">' +
      '<span class="np-kicker">NEXT PAYOUT // ' + (isToday ? '今日派息' : '下一笔派息') + '</span>' +
      '<span class="np-title"><b>' + nameSum + '</b></span>' +
      '<span class="np-date">' + U.esc(nearestDate) + '</span>' +
      '</span>' +
      (amtTxt ? '<span class="np-amt c-receipt">' + amtTxt + '</span>' : '') +
      '<span class="np-chev">' + UI.icon('chevron', 15) + '</span>' +
      '</button>';
  }

  function renderCalendar(st, acc) {
    var y = st.ui.calYear, m = st.ui.calMonth;
    var mode = pnlModeOf(st);
    var mv = XJ.calc.monthView(st.state, acc, y, m);
    var pnl = getPnl(st, acc, y, m);
    var type = TYPE_META[st.ui.calType] ? st.ui.calType : 'all';
    var visibleEvents = mv.events.filter(function (e) { return type === 'all' || e.type === type; });
    var visibleDates = {};
    visibleEvents.forEach(function (e) { (visibleDates[e.date] || (visibleDates[e.date] = [])).push(e); });
    var visibleMonth = Object.assign({}, mv, { events: visibleEvents, byDate: visibleDates });
    var pend = XJ.calc.pendingExDiv(st.state, acc);
    var html = '';

    /* 下一笔派息倒计时 */
    html += nextPayoutBanner(st, acc);

    /* 待除权：SpaceX 载荷清单 */
    if (pend.count > 0) {
      html += pendingCard(st, pend);
    } else if (mv.receivedTotal > 0 || mv.receivedAmounts.missing) {
      html += '<div class="cal-banner is-payout" data-anim="A">' +
        '本月分红登记（可能含未核对估算） <b>' + XJ.calc.dividendAmountText(mv.receivedAmounts) + '</b></div>';
    } else {
      html += '<div class="cal-banner is-idle" data-anim="A">' +
        'NO PENDING PAYLOAD // 当前没有等待除权的分红方案。</div>';
    }

    /* 月度 / 年度盈亏遥测条 + 数字/收益率自由切换 */
    html += pnlSummaryBar(pnl, mode, y, m);

    html += '<div class="chips calendar-types" role="group" aria-label="分红事件类型">' +
      [['all', '全部'], ['payout', '派息'], ['register', '登记'], ['exdiv', '除息']].map(function (item) {
        var count = mv.events.filter(function (e) { return item[0] === 'all' || e.type === item[0]; }).length;
        return '<button class="chip' + (type === item[0] ? ' active' : '') + '" data-act="setCalType" data-type="' +
          item[0] + '" aria-pressed="' + (type === item[0]) + '">' + item[1] + ' <span>' + count + '</span></button>';
      }).join('') + '</div>';

    /* 月历（平板横屏时与右侧事件区并排，见 style.css 的 .cal-split） */
    var activeDate = st.ui.calPnlDate || st.ui.selDate || null;
    html += '<div class="cal-split">';
    html += '<div class="cal-left-col">';
    html += '<div class="card cal-grid-card">' +
      '<div class="cal-head">' +
      '<button class="icon-btn" data-act="calPrev" aria-label="上一个月">' + UI.icon('back', 16) + '</button>' +
      '<div class="ym">' + y + ' 年 ' + m + ' 月</div>' +
      '<button class="icon-btn" data-act="calNext" aria-label="下一个月">' + UI.icon('chevron', 16) + '</button>' +
      '</div>' +
      '<div style="text-align:center;margin:-6px 0 10px"><button class="tiny cal-today-btn' +
      ((y !== U.yearOf(U.today()) || m !== U.monthOf(U.today()) || (st.ui.selDate && st.ui.selDate !== U.today())) ? ' is-accent' : '') +
      '" data-act="calToday">回到今天</button></div>' +
      '<div class="cal-week"><span>日</span><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span></div>' +
      '<div class="cal-grid">' + monthGrid(visibleMonth, st.ui.selDate, pnl.byDate, mode, st.ui.calPnlDate) + '</div>' +
      '<div class="cal-legend">' +
      '<span><i style="background:var(--blue)"></i>股权登记</span>' +
      '<span><i style="background:var(--up)"></i>除权除息</span>' +
      '<span><i style="background:var(--payout)"></i>派息日</span>' +
      '<span class="cal-leg-sep">|</span>' +
      '<span><i style="background:var(--pnl-up-fg);border-radius:1px"></i>盈利</span>' +
      '<span><i style="background:var(--pnl-down-fg);border-radius:1px"></i>亏损</span>' +
      '</div>' +
      '<details class="cal-note"><summary>日期、盈亏与金额说明</summary>' +
      '<p>点击任意日期可在下方展开当日各股票盈亏明细，再次点击收回。单日盈亏基于持仓日线收盘价（含已收分红）计算，今日格子与首页「当日参考盈亏」实时同步；' +
      '月度与年度收益率采用时间加权口径估算。分红日历中 A 股派息日沿用除权除息日，基金、港股、美股使用数据源发放日。' +
      '美股金额为税前，按实时汇率折人民币；汇率缺失时显示原币。</p></details>' +
      '</div>';
    html += dayStockPnlPanel(st, acc, activeDate, pnl.byDate);
    html += '</div>';

    /* 当日 / 当月事件（右侧一列） */
    html += '<div class="cal-col">';
    var sel = st.ui.selDate;
    var listEvents = sel ? (visibleDates[sel] || []) : visibleEvents;
    var title = sel ? (sel + ' · ' + listEvents.length + ' 个事件') : ('本月安排 · ' + visibleEvents.length + ' 个事件');
    html += '<div class="section-title calendar-event-heading"><span role="status">' + U.esc(title) + '</span>' +
      (sel ? '<button class="ghost-btn" data-act="selDate" data-date="">显示全月</button>' : '') + '</div>';

    if (sel && pnl.byDate && pnl.byDate[sel]) {
      var dr = pnl.byDate[sel];
      var dc = pnlDirClass(dr.pnl);
      html += '<div class="cal-sel-pnl ' + dc + '">' +
        '<span>' + U.esc(sel) + ' 单日盈亏</span>' +
        '<strong>' + U.signMoney(dr.pnl, 2) +
        (dr.pct !== null && dr.pct !== undefined && isFinite(dr.pct) ? ' · ' + U.signPct(dr.pct) : '') +
        '</strong></div>';
    }

    if (!listEvents.length) {
      var hasOtherTypes = (sel ? (mv.byDate[sel] || []) : mv.events).length > 0;
      html += '<div class="card calendar-empty"><p class="tiny">' +
        (hasOtherTypes ? '当前日期范围内没有这类事件。' : sel ? '这一天没有分红安排。' : '本月暂无已同步的分红安排。') + '</p>' +
        (hasOtherTypes ? '<button class="ghost-btn" data-act="setCalType" data-type="all">查看全部类型</button>' : '') + '</div>';
    } else {
      var grouped = {};
      listEvents.forEach(function (e) { (grouped[e.date] || (grouped[e.date] = [])).push(e); });
      Object.keys(grouped).sort().forEach(function (date) {
        var dateText = U.esc(date);
        var weekday = '日一二三四五六'.charAt(new Date(date + 'T12:00:00').getDay());
        html += '<section class="cal-day-group"' + (sel ? ' aria-label="' + dateText + '"' : ' aria-labelledby="cal-day-' + dateText + '"') + '>' +
          (sel ? '' : '<h3 id="cal-day-' + dateText + '"><time datetime="' + dateText + '">' + dateText +
            '</time><span>周' + weekday + (date === U.today() ? ' · 今天' : '') + '</span></h3>') +
          '<div class="list">' + grouped[date].map(function (e) { return eventLine(e, st); }).join('') + '</div></section>';
      });
    }
    html += '</div>';
    html += '</div>';
    return html;
  }

  /* ---------------- 年度总览（含年度盈亏 + 12 个月盈亏矩阵） ---------------- */
  function annualPnlCard(pnl, mode, year) {
    var ys = formatPrimaryStat(pnl.year, mode);
    var cells = (pnl.year.months || []).map(function (mm) {
      var st = formatPrimaryStat(mm, mode);
      var txt = (mm.pnl === null && mm.pct === null) ? '—' :
        (mode === 'pct'
          ? (mm.pct !== null && isFinite(mm.pct) ? U.signPct(mm.pct) : '—')
          : fmtCellPnl({ pnl: mm.pnl, pct: mm.pct }, 'amt'));
      return '<div class="cal-ann-cell ' + st.cls + '">' +
        '<span class="m">' + mm.month + '月</span>' +
        '<b class="v">' + U.esc(txt) + '</b>' +
        (mm.days ? '<span class="s">' + mm.winDays + '胜/' + mm.lossDays + '负</span>' : '<span class="s">—</span>') +
        '</div>';
    }).join('');
    return '<section class="card cal-ann-pnl" aria-label="年度盈亏与收益率">' +
      '<div class="cal-pnl-head">' +
      '<span class="cal-pnl-kicker">ANNUAL P&amp;L // ' + year + ' 年度盈亏</span>' +
      pnlToggleHtml(mode) +
      '</div>' +
      '<div class="cal-ann-hero">' +
      '<div class="cal-pnl-val ' + ys.cls + '" data-anim="A">' + U.esc(ys.main) + '</div>' +
      '<div class="cal-pnl-sub"><span>' + U.esc(ys.sub) + '</span>' +
      (pnl.year.days ? '<em>共 ' + pnl.year.days + ' 交易日 · 胜 ' + pnl.year.winDays + ' / 负 ' + pnl.year.lossDays + '</em>' : '') +
      '</div></div>' +
      '<div class="cal-ann-grid">' + cells + '</div>' +
      '</section>';
  }

  var FORECAST_PALETTE = [
    '#3B82F6', '#F59E0B', '#10B981', '#EC4899',
    '#8B5CF6', '#06B6D4', '#F97316', '#6366F1',
    '#14B8A6', '#E11D48', '#84CC16', '#A855F7',
    '#0EA5E9', '#D97706', '#22C55E', '#F43F5E',
  ];
  function forecastCompanyColor(idx) {
    if (idx < FORECAST_PALETTE.length) return FORECAST_PALETTE[idx];
    return 'hsl(' + Math.round((idx * 137.508) % 360) + ', 68%, 52%)';
  }

  function annualDetail(rows, right, describe, colorMap) {
    return '<div class="list">' + rows.map(function (r) {
      var name = XJ.store.symbolName(r.symbol);
      var dot = colorMap && colorMap[r.symbol]
        ? '<i class="fc-sym-dot" style="background:' + U.esc(colorMap[r.symbol]) + '" aria-hidden="true"></i>'
        : '';
      return '<button class="list-row" data-act="openSymbol" data-symbol="' + U.esc(r.symbol) + '">' +
        UI.avatar(name, r.symbol, 38, C.logoFor(r.symbol)) +
        '<div class="row-main"><div class="row-t">' + dot + '<span class="nm">' + U.esc(name) + '</span></div>' +
        '<div class="row-s">' + U.esc(describe(r)) + '</div></div>' +
        '<div class="row-right"><div class="row-v c-div c-receipt">' + right(r) + '</div></div>' +
        '<span class="chev">' + UI.icon('chevron', 16) + '</span></button>';
    }).join('') + '</div>';
  }

  function receiptDetail(st, rows, colorMap) {
    return annualDetail(rows, function (r) {
      return XJ.usdiv.moneyText(st.state, r.symbol, r.amount, undefined, r.exDividendDate);
    }, function (r) {
      return XJ.market.displayCode(r.symbol) + ' · ' + r.exDividendDate + ' 到账 · ' +
        U.qtyText(r.qtyAtRecord) + ' 股 × ' + U.money(r.perShareAmount, 4);
    }, colorMap);
  }

  function forecastDetail(st, rows, colorMap) {
    return annualDetail(rows, function (r) {
      return XJ.usdiv.moneyText(st.state, r.symbol, r.amount);
    }, function (r) {
      var basis = {
        history: '按历史派息推算', receipt: '按到账记录推算',
        inferred: '已公告 · 月份推算', undated: '已公告 · 日期待定',
      }[r.source];
      if (r.source === 'scheduled') basis = '已公告 · ' + r.date + (r.exact ? ' 派息' : ' 预计派息');
      if (r.historyDate) basis += '（参考 ' + U.ymOf(r.historyDate) + '）';
      if (r.needsReview) basis += ' · 资格待核对';
      return basis + ' · ' + (r.source === 'scheduled' && !r.estimatedQty ? '登记 ' : '预计 ') +
        U.qtyText(r.qty) + ' 股 × ' + U.money(r.perShare, 4) + ' ' + XJ.market.currency(r.symbol);
    }, colorMap);
  }

  function forecastBars(st, av, forecast, receivedMonths, selected, monthBySym, barSyms, colorOfSym) {
    var totals = forecast.monthAmounts.map(function (amounts, i) { return amounts.total + av.months[i]; });
    var max = Math.max.apply(null, totals.concat([1]));
    var barsHtml = totals.map(function (total, i) {
      var month = i + 1, actual = receivedMonths[i], expected = forecast.monthAmounts[i];
      var selection = month === selected;
      var height = total > 0 ? Math.max(8, total / max * 100) : 0;
      var symMap = monthBySym[i] || {};
      var segs = barSyms.map(function (sym) {
        var val = symMap[sym] || 0;
        if (val <= 0) return '';
        var name = st.symbolName(sym);
        return '<i class="forecast-seg" data-symbol="' + U.esc(sym) + '" title="' +
          U.esc(name + ' ' + U.moneySign(val, 0)) + '" style="flex-grow:' + val.toFixed(4) +
          ';background:' + U.esc(colorOfSym[sym]) + '"></i>';
      }).join('');
      var topAmt = (expected.missing || actual.missing)
        ? '<span class="amt" aria-hidden="true">待折算</span>'
        : (selection && total > 0 ? '<span class="amt is-val" aria-hidden="true">' + U.moneySign(total, 0) + '</span>' : '');
      var label = month + '月' +
        (actual.total || actual.missing ? '，已登记 ' + XJ.calc.dividendAmountText(actual) : '') +
        (forecast.byMonth[i].length ? '，预计 ' + XJ.calc.dividendAmountText(expected) : '，暂无预测数据');
      return '<button class="bar-col' + (selection ? ' sel' : '') + '" data-act="selAnnualMonth" data-m="' + month +
        '" aria-pressed="' + selection + '" aria-label="' + U.esc(label) + '">' +
        topAmt +
        '<span class="forecast-stack" style="height:' + height + '%">' + segs +
        '</span><span class="mm">' + month + '</span></button>';
    }).join('');
    var legendHtml = barSyms.length
      ? barSyms.map(function (sym) {
        return '<span class="fc-leg-item"><i style="background:' + U.esc(colorOfSym[sym]) +
          '" aria-hidden="true"></i><span class="fc-leg-nm">' + U.esc(st.symbolName(sym)) + '</span></span>';
      }).join('')
      : '<span><i style="background:var(--fill)"></i>暂无预测数据</span>';
    return '<div class="card"><div class="bars forecast-bars">' + barsHtml +
      '</div><div class="bar-legend forecast-company-legend">' + legendHtml + '</div></div>';
  }

  /* ---------------- 年度月度分红节奏洞察条（高峰月 / 有息月矩阵 / 均匀度） ---------------- */
  function annualRhythmStrip(monthTotals, year) {
    var vals = (monthTotals || []).map(function (v) { return Math.max(0, Number(v) || 0); });
    var total = U.sum(vals, function (v) { return v; });
    if (!(total > 0)) return '';
    var activeCnt = 0, peakIdx = 0, peakVal = 0;
    vals.forEach(function (v, i) {
      if (v > 0) activeCnt++;
      if (v > peakVal) { peakVal = v; peakIdx = i; }
    });
    /* 均匀度：1 - 归一化 HHI，均匀分布在 12 个月 = 100 分，全部集中 1 个月 = 0 分 */
    var hhi = U.sum(vals, function (v) { var w = v / total; return w * w; });
    var evenScore = Math.round(U.clamp((1 - (hhi - 1 / 12) / (1 - 1 / 12)) * 100, 0, 100));
    var dots = vals.map(function (v, i) {
      return '<i class="rhy-dot' + (v > 0 ? ' on' : '') + '" title="' + (i + 1) + '月 ' + U.moneySign(v, 0) + '"></i>';
    }).join('');
    return '<section class="card ann-rhythm-card" aria-label="' + year + '年月度分红节奏">' +
      '<div class="ann-rhythm-grid">' +
      '<div class="rhy-cell"><span class="rhy-k">高峰月</span>' +
      '<b class="rhy-v">' + (peakIdx + 1) + '月 · <span class="c-receipt">' + U.moneySign(peakVal, 0) + '</span></b></div>' +
      '<div class="rhy-cell"><span class="rhy-k">有息月份 ' + activeCnt + '/12</span>' +
      '<span class="rhy-dots" aria-hidden="true">' + dots + '</span></div>' +
      '<div class="rhy-cell"><span class="rhy-k">现金流均匀度</span>' +
      '<b class="rhy-v">' + evenScore + ' 分</b></div>' +
      '</div></section>';
  }

  function renderForecast(st, av, forecast, isCurYear, curMonth) {
    var first = forecast.byMonth.findIndex(function (rows) { return rows.length; }) + 1;
    var selected = st.ui.annualMonth || (isCurYear ? curMonth : first || 1);
    var received = av.months.map(function () { return []; });
    av.records.forEach(function (r) {
      var month = U.monthOf(r.exDividendDate);
      if (month) received[month - 1].push(r);
    });
    var receivedMonths = received.map(function (rows) { return XJ.calc.dividendAmounts(st.state, rows, true); });
    var monthBySym = av.months.map(function () { return {}; });
    var symTotals = {}, symInBars = {};
    function addSymAmount(mi, sym, amt, inBar) {
      if (!sym) return;
      if (symTotals[sym] === undefined) symTotals[sym] = 0;
      if (amt > 0) {
        symTotals[sym] += amt;
        if (inBar) {
          monthBySym[mi][sym] = (monthBySym[mi][sym] || 0) + amt;
          symInBars[sym] = true;
        }
      }
    }
    for (var mi = 0; mi < 12; mi++) {
      received[mi].forEach(function (r) {
        addSymAmount(mi, r.symbol, XJ.calc.dividendAmounts(st.state, [r], true).total || 0, true);
      });
      forecast.byMonth[mi].forEach(function (r) {
        addSymAmount(mi, r.symbol, XJ.calc.dividendAmounts(st.state, [r], false).total || 0, true);
      });
    }
    forecast.undated.forEach(function (r) {
      addSymAmount(0, r.symbol, XJ.calc.dividendAmounts(st.state, [r], false).total || 0, false);
    });
    var orderedSyms = Object.keys(symTotals).sort(function (a, b) {
      return (symTotals[b] - symTotals[a]) || a.localeCompare(b);
    });
    var colorOfSym = {};
    orderedSyms.forEach(function (sym, idx) { colorOfSym[sym] = forecastCompanyColor(idx); });
    var barSyms = orderedSyms.filter(function (sym) { return symInBars[sym]; });

    var monthRows = forecast.byMonth[selected - 1], recorded = received[selected - 1];
    var html = '<div class="card annual-forecast-card"><div class="sx-kicker">DIVIDEND FORECAST</div>' +
      '<div class="tiny">' + av.year + ' 年预计到账分红</div>' +
      '<div class="annual-forecast-total' + (first ? '' : ' is-empty') + '">' + (first ? XJ.calc.dividendAmountText(forecast.amounts) : '暂无预测数据') + '</div>' +
      (av.count ? '<div class="tiny">已登记 <b class="c-receipt">' + XJ.calc.dividendAmountText(av.amounts) + '</b></div>' : '') + '</div>';
    html += forecastBars(st, av, forecast, receivedMonths, selected, monthBySym, barSyms, colorOfSym);
    html += annualRhythmStrip(forecast.monthAmounts.map(function (a, i) { return a.total + av.months[i]; }), av.year);
    html += '<div class="section-title annual-forecast-heading"><span>' + selected + '月预计到账</span>' +
      (monthRows.length ? '<strong>' + XJ.calc.dividendAmountText(forecast.monthAmounts[selected - 1]) + '</strong>' : '') + '</div>' +
      (monthRows.length ? forecastDetail(st, monthRows, colorOfSym) : '<div class="card tiny forecast-empty">暂无预测数据</div>');
    if (recorded.length) {
      html += '<div class="section-title annual-forecast-heading"><span>' + selected + '月已登记</span><strong>' +
        XJ.calc.dividendAmountText(receivedMonths[selected - 1]) + '</strong></div>' + receiptDetail(st, recorded, colorOfSym);
    }
    if (forecast.undated.length) {
      html += '<div class="section-title annual-forecast-heading"><span>日期待定</span><strong>' +
        XJ.calc.dividendAmountText(forecast.undatedAmounts) + '</strong></div>' + forecastDetail(st, forecast.undated, colorOfSym) +
        '<p class="tiny">日期待定金额单列，年度预测合计仅含已归入月份的金额。</p>';
    }
    return html + '<details class="cal-note"><summary>预测口径</summary><p>优先采用已公告方案，其余按近 12 个月的派息月份和每股金额推算。' +
      '历史推算假设持股不变。公告按税前金额估算，手工到账记录沿用登记口径，外币按当前汇率折算。</p></details>';
  }

  function renderAnnual(st, acc) {
    var years = XJ.calc.availableYears(st.state, acc);
    var year = st.ui.annualYear || years[0] || U.yearOf(U.today());
    var mode = pnlModeOf(st);
    var pnl = getPnl(st, acc, year, st.ui.calMonth || 1);
    var av = XJ.calc.annualView(st.state, acc, year);
    var max = Math.max.apply(null, av.months.concat([1]));
    var curMonth = U.monthOf(U.today());
    var isCurYear = year === U.yearOf(U.today());

    var selMonth = st.ui.annualMonth;
    if (!selMonth) {
      if (isCurYear && av.months[curMonth - 1] > 0) selMonth = curMonth;
      else {
        for (var i = 12; i >= 1; i--) { if (av.months[i - 1] > 0) { selMonth = i; break; } }
        if (!selMonth) selMonth = isCurYear ? curMonth : 12;
      }
    }

    var html = '';
    html += '<div class="cal-head">' +
      '<button class="icon-btn" data-act="annualPrev" aria-label="上一年">' + UI.icon('back', 16) + '</button>' +
      '<div class="ym">' + year + ' 年</div>' +
      '<button class="icon-btn" data-act="annualNext" aria-label="下一年">' + UI.icon('chevron', 16) + '</button>' +
      '</div>' +
      '<div style="text-align:center;margin:-6px 0 12px"><span class="sx-kicker">ANNUAL MISSION SUMMARY // 年度总览</span></div>';

    /* 年度盈亏与 12 月盈亏矩阵 */
    html += annualPnlCard(pnl, mode, year);

    var forecast = XJ.calc.annualForecast(st.state, acc, year);
    if (forecast) return html + renderForecast(st, av, forecast, isCurYear, curMonth);

    /* 大数字（SpaceX 黑白工程规格卡，去旧黄底） */
    html += '<div class="card sx-ann-div-card">' +
      '<div class="sx-kicker">ANNUAL DIVIDEND // 年度已到账分红</div>' +
      '<div class="sx-ann-div-val">' + XJ.calc.dividendAmountText(av.amounts) + '</div>' +
      '<div class="tiny" style="margin-top:6px">共 ' + U.cn(av.count) + ' 笔，来自 ' + av.symbolCount + ' 只持仓</div>' +
      '</div>';

    /* 柱状图 */
    html += '<div class="card">' +
      '<div class="bars">' + av.months.map(function (v, i) {
        var mo = i + 1;
        var pct = max > 0 ? Math.max(0, v / max * 100) : 0;
        var cls = 'bar-col' + (v <= 0 ? ' zero' : '') + (mo === selMonth ? ' sel' : '');
        return '<button class="' + cls + '" data-act="selAnnualMonth" data-m="' + mo + '" style="background:none;padding:0">' +
          (mo === selMonth && v > 0 ? '<span class="amt">' + U.moneySign(v, 0) + '</span>' : '') +
          '<span class="barv" style="height:' + (v > 0 ? Math.max(6, pct) : 0) + '%"></span>' +
          '<span class="mm">' + mo + '</span>' +
          '</button>';
      }).join('') + '</div>' +
      '<div class="bar-legend">' +
      '<span><i style="background:var(--dividend-mid)"></i>已到账</span>' +
      '<span><i style="background:var(--fill)"></i>暂无记录</span>' +
      '<span><i style="background:var(--dividend)"></i>选中月</span>' +
      '</div>' +
      '</div>';
    html += annualRhythmStrip(av.months, year);

    /* 月度明细 */
    var monthRecords = av.records.filter(function (r) { return U.monthOf(r.exDividendDate) === selMonth; });
    var monthAmounts = XJ.calc.dividendAmounts(st.state, monthRecords, true);
    html += '<div class="section-title" style="display:flex;align-items:center">' +
      '<span>' + selMonth + '月到账明细</span><span style="flex:1"></span>' +
      '<span class="c-div c-receipt" style="font-weight:700">' + XJ.calc.dividendAmountText(monthAmounts) + '</span></div>';

    if (!monthRecords.length) {
      html += '<div class="card"><div class="tiny" style="text-align:center;padding:14px 0">该月没有到账记录。</div></div>';
    } else {
      html += receiptDetail(st, monthRecords);
    }

    /* 月均（去旧黄底与 🌱 emoji） */
    html += '<div class="card sx-ann-avg-card">' +
      '<div class="sx-kicker">MONTHLY RUN RATE // 月均被动收入</div>' +
      '<div class="sx-ann-avg-val">' +
      U.moneySign(av.monthlyAvg) + '<span class="tiny" style="margin-left:6px">/ 月</span></div>' +
      '<div class="tiny" style="margin-top:4px">' +
      (isCurYear ? '按已过去的 ' + av.denom + ' 个月平均' : '按 12 个月平均') + ' · 载荷持续在轨运行</div>' +
      '</div>';

    return html;
  }

  function render() {
    var st = XJ.store;
    var acc = st.acc();
    var html = '';
    html += C.statusBanner();
    html += C.accountSwitcher();

    if (!st.hasAnyData()) {
      html += UI.emptyState('📅', '暂无分红日历',
        '添加持仓并同步分红方案后，这里会显示每只标的的股权登记日、除权除息日与派息日。',
        '<button class="ghost-btn primary" data-act="openAddHolding">添加持仓</button>');
      return html;
    }

    html += segSwitch(st);
    html += (st.ui.calView === 'annual') ? renderAnnual(st, acc) : renderCalendar(st, acc);
    return html;
  }

  return { render: render, TYPE_META: TYPE_META };
})();
