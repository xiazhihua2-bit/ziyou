/* ==================== 视图：分红汇总（独立子页面） ====================
 *
 * 取代了原先挂在「发现」页底部的「股息统计」区块 —— 内容搬到这里，并且多了：
 *   · 五个时间档位（今年 / 近2年 / 近5年 / 历史至今 / 自定义）
 *   · 「已到账」与「预计到账」分开列（预计绝不混进主数字）
 *   · 每只标的可展开的到账明细
 *
 * 口径全部来自 calc.dividendSummary（纯函数，verify.mjs 里有对应断言），
 * 视图层只负责排版，不自己算钱。
 */
XJ.views.divsummary = (function () {
  var U = XJ.util, UI = XJ.ui, C = XJ.views.common;

  /* ---------------- 时间档位 ---------------- */
  function chips(cur) {
    return '<div class="ds-ranges">' + XJ.calc.DIVSUM_RANGES.map(function (r) {
      return '<button class="chip' + (cur === r.key ? ' active' : '') +
        '" data-act="setDivsumRange" data-v="' + r.key + '">' + U.esc(r.label) + '</button>';
    }).join('') + '</div>';
  }

  function customRow(st) {
    if (st.ui.divsumRange !== 'custom') return '';
    return '<div class="ds-custom">' +
      '<input type="date" data-change="setDivsumBeg" aria-label="起始日期" value="' +
      U.esc(st.ui.divsumBeg || '') + '">' +
      '<span class="ds-custom-sep">至</span>' +
      '<input type="date" data-change="setDivsumEnd" aria-label="结束日期" value="' +
      U.esc(st.ui.divsumEnd || '') + '">' +
      '</div>';
  }

  /* ---------------- 主卡 ---------------- */
  function hero(sum, fun) {
    var n = sum.confirmedAmounts.missing || !sum.confirmedAmounts.total ? null : XJ.calc.funEquivalent(sum.confirmedAmounts.total, fun.monthly);
    return '<div class="card ds-hero">' +
      '<div class="ds-cap"><span class="hd-tag is-light">DIVIDEND LEDGER</span>登记分红总额</div>' +
      '<div class="ds-total" data-anim="S">' + XJ.calc.dividendAmountText(sum.amounts) + '</div>' +
      '<div class="ds-rule"></div>' +
      '<div class="ds-kv"><span>确认实收</span><span class="c-receipt" style="font-weight:700">' + XJ.calc.dividendAmountText(sum.confirmedAmounts) + '</span></div>' +
      ((sum.autoAmounts.total || sum.autoAmounts.missing) ? '<div class="ds-kv"><span>待核对 · 公告税前估算</span><span class="c-receipt" style="font-weight:700">' + XJ.calc.dividendAmountText(sum.autoAmounts) + '</span></div>' : '') +
      '<div class="ds-kv"><span>登记笔数</span><span>' + sum.count + ' 笔</span></div>' +
      '<div class="ds-kv"><span>涉及标的</span><span>' + sum.bySymbolList.length + ' 只</span></div>' +
      (sum.pendingCount > 0
        ? '<div class="ds-kv ds-pend" data-anim="A"><span>另有预计到账</span><span>' +
          XJ.calc.dividendAmountText(sum.pendingAmounts) + '</span></div>'
        : '') +
      (n !== null
        ? '<div class="ds-fun" data-anim="A">' + UI.icon('spark', 13) + ' <span>这些分红相当于 ' + U.thousands(n) + ' 个月' +
          U.esc(fun.name) + '</span></div>'
        : '') +
      '<div class="ds-quote">公告估算不代表券商已入账，请按资金流水核对。</div>' +
      '</div>';
  }

  /* ---------------- 按标的（可展开到账明细） ---------------- */
  function symList(sum, st) {
    var open = st.ui.divsumOpen || '';
    return '<div class="section-title">按标的</div>' +
      sum.bySymbolList.map(function (g) {
        var isOpen = open === g.symbol;
        var rows = (isOpen ? g.records.slice().reverse() : []).map(function (r) {
          var qty = U.n0(r.qtyAtRecord);
          return '<div class="ds-rec">' +
            '<span class="ds-rec-d">' + U.esc(r.exDividendDate || '日期未登记') + '</span>' +
            '<span class="ds-rec-m">' + U.esc(st.accountName(r.accountId)) + ' · ' +
            (U.num(r.perShareAmount) !== null && U.num(r.qtyAtRecord) !== null
              ? '每股 ' + U.money(r.perShareAmount, 3) + ' × ' + U.qtyText(qty) + ' 股'
              : '按登记金额汇总') + '</span>' +
            '<span class="ds-rec-a" data-anim="B">' + XJ.usdiv.moneyText(st.state, r.symbol, r.amount, undefined, r.exDividendDate) + '</span>' +
            '</div>';
        });
        var detail = rows.slice(0, 5).join('');
        if (rows.length > 5) detail += '<details class="ds-more"><summary><span class="ds-more-show">展开其余 ' +
          (rows.length - 5) + ' 笔</span><span class="ds-more-hide">收起较早记录</span></summary>' +
          rows.slice(5).join('') + '</details>';
        return '<div class="ds-sym' + (isOpen ? ' open' : '') + '">' +
          '<button class="ds-row" data-act="toggleDivsumSym" data-sym="' + U.esc(g.symbol) + '"' +
          ' aria-expanded="' + (isOpen ? 'true' : 'false') + '">' +
          '<span class="ds-code">' + U.esc(XJ.model.codeOf(g.symbol)) + '</span>' +
          '<span class="ds-name">' + U.esc(st.symbolName(g.symbol)) + '</span>' +
          '<span class="ds-sp"></span>' +
          '<span class="ds-amt" data-anim="A">' + XJ.calc.dividendAmountText(XJ.calc.dividendAmounts(st.state, g.records, true)) + '</span>' +
          '<span class="chev">' + UI.icon('chevron', 15, 2) + '</span>' +
          '</button>' +
          (isOpen ? '<div class="ds-detail">' + detail + '</div>' : '') +
          '</div>';
      }).join('');
  }

  /* ---------------- 里程碑速览（月均实收 / 单笔最高 / 同比增速 YoY） ---------------- */
  function milestoneStrip(sum, st) {
    if (!sum || !sum.count) return '';
    var allRecs = [];
    (sum.bySymbolList || []).forEach(function (g) {
      (g.records || []).forEach(function (r) { allRecs.push(r); });
    });
    var monthsSpan = 12;
    if (sum.years && sum.years.length > 1) {
      monthsSpan = sum.years.length * 12;
    } else if (st.ui.divsumRange === 'year' || !st.ui.divsumRange) {
      monthsSpan = Math.max(1, U.monthOf(U.today()) || 1);
    }
    var monthlyAvg = (!sum.amounts.missing && sum.amounts.total > 0) ? sum.amounts.total / monthsSpan : 0;

    var maxRec = null, maxCny = -1;
    allRecs.forEach(function (r) {
      var a = XJ.calc.dividendAmounts(st.state, [r], true).total || 0;
      if (a > maxCny) { maxCny = a; maxRec = r; }
    });

    var yoyHtml = '';
    if (sum.years && sum.years.length >= 2 && !sum.amounts.missing) {
      var yCur = sum.years[0], yPrev = sum.years[1];
      var vCur = sum.byYear[yCur] || 0, vPrev = sum.byYear[yPrev] || 0;
      var yoy = vPrev > 0 ? (vCur - vPrev) / vPrev * 100 : null;
      yoyHtml = '<div class="ds-ms-cell">' +
        '<span class="ds-ms-k">' + yCur + ' 同比 ' + yPrev + '</span>' +
        '<b class="ds-ms-v ' + (yoy === null ? '' : (yoy >= 0 ? 'c-receipt' : 'c-down')) + '">' +
        (yoy === null ? '—' : U.signPct(yoy, 1)) + '</b></div>';
    } else {
      var avgRec = (!sum.amounts.missing && sum.count > 0) ? sum.amounts.total / sum.count : 0;
      yoyHtml = '<div class="ds-ms-cell">' +
        '<span class="ds-ms-k">平均每笔</span>' +
        '<b class="ds-ms-v c-receipt">' + (avgRec > 0 ? U.moneySign(avgRec, 0) : '—') + '</b></div>';
    }

    var maxCell = maxRec
      ? '<button type="button" class="ds-ms-cell is-btn" data-act="openSymbol" data-symbol="' + U.esc(maxRec.symbol) + '">' +
        '<span class="ds-ms-k">单笔最高 · ' + U.esc(st.symbolName(maxRec.symbol)) + '</span>' +
        '<b class="ds-ms-v c-receipt">' + U.moneySign(maxCny, 0) + '</b></button>'
      : '<div class="ds-ms-cell"><span class="ds-ms-k">单笔最高</span><b class="ds-ms-v">—</b></div>';

    return '<div class="card ds-ms-strip" aria-label="分红里程碑速览">' +
      '<div class="ds-ms-cell"><span class="ds-ms-k">折算月均</span>' +
      '<b class="ds-ms-v c-receipt">' + (monthlyAvg > 0 ? U.moneySign(monthlyAvg, 0) : '—') + '</b></div>' +
      maxCell + yoyHtml + '</div>';
  }

  /* ---------------- 按年（原「发现 · 股息统计」的年度汇总，搬到这里） ----------------
     区间跨 2 个自然年以上才有意义，单年区间不占版面。 */
  function yearBars(sum) {
    if (sum.years.length < 2) return '';
    var max = Math.max.apply(null, sum.years.map(function (y) { return sum.byYear[y]; }).concat([1]));
    var rows = sum.years.map(function (y, idx) {
        var amt = sum.byYear[y];
        var w = Math.max(2, amt / max * 100);
        var prevY = sum.years[idx + 1];
        var prevAmt = prevY !== undefined ? (sum.byYear[prevY] || 0) : null;
        var yoyTag = '';
        if (prevAmt !== null && prevAmt > 0) {
          var yoy = (amt - prevAmt) / prevAmt * 100;
          yoyTag = '<em class="ds-yoy ' + (yoy >= 0 ? 'is-up' : 'is-dn') + '">' + U.signPct(yoy, 1) + '</em>';
        }
        return '<div class="ds-year">' +
          '<div class="ds-year-top"><span>' + y + ' 年' + yoyTag + '</span>' +
          '<span class="c-div ds-year-amt" data-anim="B">' + U.moneySign(amt) + '</span></div>' +
          '<div class="bar"><i style="width:' + w.toFixed(1) + '%"></i></div>' +
          '</div>';
      });
    var history = rows.length > 5 ? '<details class="ds-more ds-years-more"><summary>' +
      '<span class="ds-more-show">展开更早 ' + (rows.length - 5) + ' 年</span>' +
      '<span class="ds-more-hide">收起较早年份</span></summary>' + rows.slice(5).join('') + '</details>' : '';
    return '<div class="section-title">按年</div><div class="card">' + rows.slice(0, 5).join('') + history + '</div>';
  }

  /* ---------------- 主渲染 ---------------- */
  function render() {
    var st = XJ.store;
    var html = '';
    html += C.statusBanner();
    html += C.accountSwitcher();

    if (!st.hasAnyData() && !st.state.received.length) {
      html += UI.emptyState('📒', '还没有数据',
        '先添加持仓。公告派息日后系统会生成待核对估算，这里就会汇总出来。',
        '<button class="ghost-btn primary" data-act="openAddHolding">添加持仓</button>');
      return html;
    }

    /* 档位校验：ui 里可能是旧值/脏值，一律退回「今年」 */
    var key = st.ui.divsumRange;
    var known = XJ.calc.DIVSUM_RANGES.some(function (r) { return r.key === key; });
    if (!known) key = 'year';

    var sum = XJ.calc.dividendSummary(st.state, st.acc(), {
      type: key, beg: st.ui.divsumBeg, end: st.ui.divsumEnd,
    });
    var fun = (st.state.settings && st.state.settings.dividendFun) || { name: '视频会员', monthly: 25 };

    html += '<div class="ds-head">分红汇总</div>';
    html += chips(key);
    html += customRow(st);

    if (!sum.count && !sum.pendingCount) {
      html += UI.emptyState('🌾', '这个区间没有分红',
        '换一个时间档位看看，或者在「我的 · 分红流水」里补录一笔。');
      return html;
    }

    html += hero(sum, fun);
    html += milestoneStrip(sum, st);

    if (sum.count) {
      html += symList(sum, st);
      if (!sum.amounts.missing) html += yearBars(sum);
    } else {
      html += '<div class="card"><div class="tiny" style="line-height:1.8">' +
        '这个区间还没有分红到账，另有 <b class="c-div c-receipt">' + XJ.calc.dividendAmountText(sum.pendingAmounts) +
        '</b> 预计到账（' + sum.pendingCount + ' 笔）。公告派息日后会生成待核对估算。</div></div>';
    }

    html += '<div class="tiny ds-note">' +
      '自动记录是公告税前估算，软件无法查询你的券商实际入账。已核对的记录可填入券商实际到账额。未来派息单独汇总。' +
      'A 股派息日按除权除息日推算，实际到账可能晚 1-2 天。' +
      '</div>';
    return html;
  }

  return { render: render };
})();
