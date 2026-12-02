/* ==================== 视图：分红日历 + 年度总览（同一 Tab 分段切换） ==================== */
XJ.views.calendar = (function () {
  var U = XJ.util, UI = XJ.ui, C = XJ.views.common;

  var TYPE_META = {
    register: { dot: 'register', color: 'var(--blue)', label: '股权登记日' },
    exdiv: { dot: 'exdiv', color: 'var(--up)', label: '除权除息日' },
    payout: { dot: 'payout', color: 'var(--payout)', label: '派息日' },
  };

  /* ---------------- 顶部切换 ---------------- */
  function segSwitch(st) {
    var cur = st.ui.calView || 'calendar';
    return '<div class="segmented" style="margin-bottom:12px">' +
      [['calendar', '日历'], ['annual', '年度总览']].map(function (o) {
        return '<button class="' + (o[0] === cur ? 'active' : '') + '" data-act="setCalView" data-v="' + o[0] + '">' + o[1] + '</button>';
      }).join('') + '</div>';
  }

  /* ---------------- 待除权（已公布方案、等待除权日）—— 对齐息记的卡片样式 ---------------- */
  /** 去掉多余的尾随 0：2.0000 → 2、25.1000 → 25.1、8.1331 → 8.1331 */
  function trimNum(v) {
    var s = U.money(v, 4);
    return s.indexOf('.') >= 0 ? s.replace(/\.?0+$/, '') : s;
  }

  function pendingCard(st, pend) {
    if (!pend.count) return '';
    var collapsed = XJ.store.folded('pendCollapsed');   // 默认折叠（util.FOLD.collapsed）
    return '<div class="pend-card' + (collapsed ? ' collapsed' : '') + '">' +
      '<button class="pend-head" data-act="togglePend">' +
      '<span class="pend-ico">💌</span>' +
      '<span class="pend-hmain">' +
      '<span class="pend-title">你有 <b>' + pend.count + '</b> 只持仓已公布分红方案，等待除权日</span>' +
      '<span class="pend-sub" data-anim="A">预计共可得 <b>' + XJ.calc.dividendAmountText(pend.amounts) + '</b>' +
      /* 除权日还没公告的那部分金额是估算，这里如实说明，不混进确定值里 */
      (pend.undatedTotal > 0
        ? '<i class="pend-subnote" data-anim="A">其中 ' + XJ.calc.dividendAmountText(pend.undatedAmounts) + ' 除权日待定</i>'
        : '') +
      '</span>' +
      '</span>' +
      '<span class="pend-caret">' + UI.icon('chevron', 16) + '</span>' +
      '</button>' +
      '<div class="pend-body">' +
      pend.items.map(function (it) {
        /* 第二行右侧放「除权日 / 除权日待定」；日期只显示 MM-DD（完整日期放 title），
           否则窄屏上会把左边的「每10股派 X 元 · 持有 N股」挤掉 */
        return '<button class="pend-item" data-act="openSymbol" data-symbol="' + U.esc(it.symbol) +
          '" title="' + U.esc(it.exDate ? '除权日 ' + it.exDate : '除权日尚未公告（金额按当前持股数预估）') + '">' +
          '<span class="pi-row">' +
          '<span class="pi-name">' + U.esc(it.name) +
          '<i class="pi-tag">' + U.esc(XJ.market.displayCode(it.symbol)) + '</i></span>' +
          '<span class="pi-amt" data-anim="A">' + XJ.usdiv.moneyText(st.state, it.symbol, it.amount) + '</span>' +
          '</span>' +
          '<span class="pi-row">' +
          '<span class="pi-desc">每10股派 ' + trimNum(it.per10) + ' ' + U.esc(it.currency) + ' · 持有 ' + U.qtyText(it.qty) + '股</span>' +
          '<span class="pi-when">' + (it.exDate
            ? '除权日 ' + U.esc(String(it.exDate).slice(5))
            : '<i class="pi-tbd">除权日待定</i>') +
          (it.undatedCount && it.exDate ? ' +' + it.undatedCount + ' 待定' : '') +
          '</span>' +
          '</span>' +
          '</button>';
      }).join('') +
      '<div class="pend-foot">📅 ' + (pend.undatedCount
        ? '除权日尚未公告的方案，金额按当前持股数预估；'
        : '') +
      '除权日确定后的第二天，会自动排进日历，公告派息日后生成待核对估算，实际入账以券商流水为准</div>' +
      '</div>' +
      '</div>';
  }

  /* ---------------- 日历 ---------------- */
  /* st 用于取 settings.fx.USD：美股单笔金额按实时汇率折人民币展示，
     汇率未取到时 moneyText 会显示 USD 原币，不会把 1 美元当 1 元。 */
  function eventLine(e, st) {
    var m = TYPE_META[e.type] || TYPE_META.payout;
    var amtTxt = XJ.usdiv.moneyText(st.state, e.symbol, e.amount);
    var right = e.amount === null || e.amount === undefined
      ? ''
      : '<div class="row-v c-div">' + amtTxt + '</div>';
    var sub = e.needsReview ? '分红资格待核对，可按券商记录补录'
      : '每股 ' + U.money(e.perShare, 4) + ' ' + XJ.market.currency(e.symbol) + ' · ' +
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

  function monthGrid(mv, selDate) {
    var first = new Date(mv.year, mv.month - 1, 1);
    var startPad = first.getDay();
    var daysInMonth = new Date(mv.year, mv.month, 0).getDate();
    var prevDays = new Date(mv.year, mv.month - 1, 0).getDate();
    var today = U.today();

    var cells = '';
    for (var i = startPad - 1; i >= 0; i--) cells += '<div class="cal-cell other">' + (prevDays - i) + '</div>';
    for (var d = 1; d <= daysInMonth; d++) {
      var ds = mv.year + '-' + U.pad2(mv.month) + '-' + U.pad2(d);
      var evs = mv.byDate[ds] || [];
      var types = {};
      evs.forEach(function (e) { types[e.type] = true; });
      var cls = 'cal-cell';
      if (ds === today) cls += ' today';
      else if (evs.length) cls += ' has';
      if (selDate === ds && ds !== today) cls += ' sel';
      var dots = ['register', 'exdiv', 'payout'].filter(function (t) { return types[t]; })
        .map(function (t) { return '<span class="cal-dot ' + t + '"></span>'; }).join('');
      var tag = evs.length ? 'button' : 'div';
      cells += '<' + tag + ' class="' + cls + '"' + (evs.length ? ' data-act="selDate" data-date="' + ds +
        '" aria-label="' + ds + '，' + evs.length + ' 条分红事件" aria-pressed="' + (selDate === ds) + '"' : '') + '>' +
        '<span>' + d + '</span>' +
        (dots ? '<span class="cal-dots">' + dots + '</span>' : '<span class="cal-dots"></span>') +
        '</' + tag + '>';
    }
    var total = startPad + daysInMonth;
    var tail = (7 - (total % 7)) % 7;
    for (var t = 1; t <= tail; t++) cells += '<div class="cal-cell other">' + t + '</div>';
    return cells;
  }

  function renderCalendar(st, acc) {
    var y = st.ui.calYear, m = st.ui.calMonth;
    var mv = XJ.calc.monthView(st.state, acc, y, m);
    var type = TYPE_META[st.ui.calType] ? st.ui.calType : 'all';
    var visibleEvents = mv.events.filter(function (e) { return type === 'all' || e.type === type; });
    var visibleDates = {};
    visibleEvents.forEach(function (e) { (visibleDates[e.date] || (visibleDates[e.date] = [])).push(e); });
    var visibleMonth = Object.assign({}, mv, { events: visibleEvents, byDate: visibleDates });
    var pend = XJ.calc.pendingExDiv(st.state, acc);
    var html = '';

    /* 待除权：已公布分红方案、等待除权日（息记同款卡片） */
    if (pend.count > 0) {
      html += pendingCard(st, pend);
    } else if (mv.receivedTotal > 0 || mv.receivedAmounts.missing) {
      html += '<div class="cal-banner" data-anim="A" style="background:var(--payout-banner-grad);border-color:var(--payout-banner-line);color:var(--payout-banner-fg)">' +
        '本月分红登记（可能含未核对估算） <b style="color:var(--down)">' + XJ.calc.dividendAmountText(mv.receivedAmounts) + '</b></div>';
    } else {
      html += '<div class="cal-banner" data-anim="A" style="background:var(--card-2);border-color:var(--line);color:var(--text-2)">' +
        '当前没有等待除权的分红方案。</div>';
    }

    html += '<div class="chips calendar-types" role="group" aria-label="分红事件类型">' +
      [['all', '全部'], ['payout', '派息'], ['register', '登记'], ['exdiv', '除息']].map(function (item) {
        var count = mv.events.filter(function (e) { return item[0] === 'all' || e.type === item[0]; }).length;
        return '<button class="chip' + (type === item[0] ? ' active' : '') + '" data-act="setCalType" data-type="' +
          item[0] + '" aria-pressed="' + (type === item[0]) + '">' + item[1] + ' <span>' + count + '</span></button>';
      }).join('') + '</div>';

    /* 月历（平板横屏时与右侧事件区并排，见 style.css 的 .cal-split） */
    html += '<div class="cal-split">';
    html += '<div class="card">' +
      '<div class="cal-head">' +
      '<button class="icon-btn" data-act="calPrev" aria-label="上一个月">' + UI.icon('back', 16) + '</button>' +
      '<div class="ym">' + y + ' 年 ' + m + ' 月</div>' +
      '<button class="icon-btn" data-act="calNext" aria-label="下一个月">' + UI.icon('chevron', 16) + '</button>' +
      '</div>' +
      '<div style="text-align:center;margin:-6px 0 10px"><button class="tiny" style="color:var(--blue);font-weight:600" data-act="calToday">点击回今天</button></div>' +
      '<div class="cal-week"><span>日</span><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span></div>' +
      '<div class="cal-grid">' + monthGrid(visibleMonth, st.ui.selDate) + '</div>' +
      '<div class="cal-legend">' +
      '<span><i style="background:var(--blue)"></i>股权登记</span>' +
      '<span><i style="background:var(--up)"></i>除权除息</span>' +
      '<span><i style="background:var(--payout)"></i>派息日</span>' +
      '</div>' +
      '<details class="cal-note"><summary>日期与金额说明</summary>' +
      '<p>日历根据已同步的分红方案生成。A 股派息日沿用除权除息日，为预计日期；基金、港股、美股使用数据源提供的发放日。' +
      '方案金额与券商实际到账可能有差异，实际到账请按券商记录核对。美股金额为税前，按实时汇率折人民币；汇率缺失时显示原币。</p></details>' +
      '</div>';

    /* 当日 / 当月事件（右侧一列，与左侧月历并排，见 .cal-split） */
    html += '<div class="cal-col">';
    var sel = st.ui.selDate;
    var listEvents = sel ? (visibleDates[sel] || []) : visibleEvents;
    var title = sel ? (sel + ' · ' + listEvents.length + ' 个事件') : ('本月安排 · ' + visibleEvents.length + ' 个事件');
    html += '<div class="section-title calendar-event-heading"><span role="status">' + U.esc(title) + '</span>' +
      (sel ? '<button class="ghost-btn" data-act="selDate" data-date="">显示全月</button>' : '') + '</div>';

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
    html += '</div>';                 // 收 .cal-col
    html += '</div>';                 // 收 .cal-split
    return html;
  }

  /* ---------------- 年度总览 ---------------- */
  function renderAnnual(st, acc) {
    var years = XJ.calc.availableYears(st.state, acc);
    var year = st.ui.annualYear || years[0] || U.yearOf(U.today());
    var av = XJ.calc.annualView(st.state, acc, year);
    var max = Math.max.apply(null, av.months.concat([1]));
    var curMonth = U.monthOf(U.today());
    var isCurYear = year === U.yearOf(U.today());

    /* 默认选中月：优先当月（有数据时），否则取最近有数据的月份，再否则取当月 */
    var selMonth = st.ui.annualMonth;
    if (!selMonth) {
      if (isCurYear && av.months[curMonth - 1] > 0) selMonth = curMonth;
      else {
        for (var i = 12; i >= 1; i--) { if (av.months[i - 1] > 0) { selMonth = i; break; } }
        if (!selMonth) selMonth = isCurYear ? curMonth : 12;
      }
    }

    var html = '';

    /* 年份切换 */
    html += '<div class="cal-head">' +
      '<button class="icon-btn" data-act="annualPrev">' + UI.icon('chevron', 16) + '</button>' +
      '<div class="ym">' + year + ' 年</div>' +
      '<button class="icon-btn" data-act="annualNext">' + UI.icon('chevron', 16) + '</button>' +
      '</div>' +
      '<div style="text-align:center;margin:-6px 0 12px"><span class="tiny">年度分红总览</span></div>';

    /* 大数字 */
    html += '<div class="card" style="background:var(--slogan-grad);border:1px solid var(--warn-line)">' +
      '<div style="font-size:12px;color:var(--warn-fg)">年度已到账分红</div>' +
      '<div style="font-size:34px;font-weight:750;letter-spacing:-1.2px;color:var(--dividend);margin-top:4px">' +
      XJ.calc.dividendAmountText(av.amounts) + '</div>' +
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

    /* 月度明细 */
    var monthRecords = av.records.filter(function (r) { return U.monthOf(r.exDividendDate) === selMonth; });
    var monthAmounts = XJ.calc.dividendAmounts(st.state, monthRecords, true);
    html += '<div class="section-title" style="display:flex;align-items:center">' +
      '<span>' + selMonth + '月到账明细</span><span style="flex:1"></span>' +
      '<span class="c-div" style="font-weight:700">' + XJ.calc.dividendAmountText(monthAmounts) + '</span></div>';

    if (!monthRecords.length) {
      html += '<div class="card"><div class="tiny" style="text-align:center;padding:14px 0">该月没有到账记录。</div></div>';
    } else {
      html += '<div class="list">' + monthRecords.map(function (r) {
        return '<button class="list-row" data-act="openSymbol" data-symbol="' + U.esc(r.symbol) + '">' +
          UI.avatar(XJ.store.symbolName(r.symbol), r.symbol, 38, C.logoFor(r.symbol)) +
          '<div class="row-main">' +
          '<div class="row-t"><span class="nm">' + U.esc(XJ.store.symbolName(r.symbol)) + '</span></div>' +
          '<div class="row-s">' + U.esc(XJ.market.displayCode(r.symbol)) + ' · ' +
          U.esc(r.exDividendDate) + ' 到账 · ' + U.qtyText(r.qtyAtRecord) + ' 股 × ' +
          U.money(r.perShareAmount, 4) + '</div>' +
          '</div>' +
          '<div class="row-right"><div class="row-v c-div">' + XJ.usdiv.moneyText(st.state, r.symbol, r.amount, undefined, r.exDividendDate) + '</div></div>' +
          '<span class="chev">' + UI.icon('chevron', 16) + '</span>' +
          '</button>';
      }).join('') + '</div>';
    }

    /* 月均 */
    html += '<div class="card" style="margin-top:12px;background:var(--slogan-grad)">' +
      '<div class="tiny" style="color:var(--warn-fg)">平均每月到账，持仓在默默为你工作 🌱</div>' +
      '<div style="font-size:18px;font-weight:700;color:var(--dividend);margin-top:4px">' +
      U.moneySign(av.monthlyAvg) + '<span class="tiny" style="color:var(--pend-text);font-weight:400;margin-left:6px">/月</span></div>' +
      '<div class="tiny" style="margin-top:4px">' +
      (isCurYear ? '按已过去的 ' + av.denom + ' 个月平均' : '按 12 个月平均') + '</div>' +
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
