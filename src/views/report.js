/* ==================== 视图：月度阅读报告 / 年度投资报告 ==================== */
XJ.views.report = (function () {
  var U = XJ.util, UI = XJ.ui, C = XJ.views.common;

  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  function maskMoney(val, dec, masked) {
    if (masked) return '¥ ****';
    return U.moneySign(val, dec === undefined ? 0 : dec);
  }

  function maskSignMoney(val, dec, masked) {
    if (masked) return '****';
    return U.signMoney(val, dec === undefined ? 0 : dec);
  }

  /** 枚举所有可用期次（从最早交易/分红到当前月份/年份，按新到旧排列） */
  function listPeriods(st, mode) {
    var acc = st.acc();
    var today = U.today();
    var curY = Number(today.slice(0, 4)) || 2027;
    var curM = Number(today.slice(5, 7)) || 1;
    var minY = curY, minM = curM;

    function touch(d) {
      if (!d || d.length < 7) return;
      var y = Number(d.slice(0, 4)), m = Number(d.slice(5, 7));
      if (!y || !m) return;
      if (y < minY || (y === minY && m < minM)) { minY = y; minM = m; }
    }
    (st.state.transactions || []).forEach(function (t) {
      if (acc === XJ.calc.ALL || t.accountId === acc) touch(t.date);
    });
    (st.state.received || []).forEach(function (r) {
      if (acc === XJ.calc.ALL || r.accountId === acc) touch(r.exDividendDate);
    });

    if (mode === 'annual') {
      var years = [];
      for (var y = curY; y >= minY; y--) years.push(String(y));
      return years;
    }
    var months = [];
    var yy = curY, mm = curM;
    var guard = 0;
    while ((yy > minY || (yy === minY && mm >= minM)) && guard < 180) {
      months.push(yy + '-' + pad2(mm));
      mm--;
      if (mm < 1) { mm = 12; yy--; }
      guard++;
    }
    return months;
  }

  function curState(st) {
    var mode = st.ui.reportMode === 'annual' ? 'annual' : 'monthly';
    var periods = listPeriods(st, mode);
    var p = st.ui.reportPeriod;
    if (!p || periods.indexOf(p) < 0) p = periods[0];
    return { mode: mode, periods: periods, period: p, masked: !!st.ui.reportMask };
  }

  function buildMonthlyData(st, period, masked) {
    var acc = st.acc();
    var y = Number(period.slice(0, 4)), m = Number(period.slice(5, 7));
    var ym = y + '-' + pad2(m);
    var recs = (st.state.received || []).filter(function (r) {
      return (acc === XJ.calc.ALL || r.accountId === acc) && String(r.exDividendDate || '').slice(0, 7) === ym;
    }).sort(function (a, b) { return a.exDividendDate < b.exDividendDate ? 1 : -1; });
    var divSum = XJ.calc.dividendAmounts(st.state, recs, true);
    var txs = (st.state.transactions || []).filter(function (t) {
      return (acc === XJ.calc.ALL || t.accountId === acc) && String(t.date || '').slice(0, 7) === ym;
    }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });

    var buyCnt = 0, sellCnt = 0, netInvest = 0;
    txs.forEach(function (t) {
      var amt = U.n0(t.quantity) * U.n0(t.price);
      var fx = XJ.calc.fxRate ? XJ.calc.fxRate(st.state, XJ.market.currency(t.symbol)) : 1;
      var cny = amt * (fx > 0 ? fx : 1);
      if (t.action === 'BUY') { buyCnt++; netInvest += cny; }
      else if (t.action === 'SELL') { sellCnt++; netInvest -= cny; }
    });

    var pnl = XJ.calc.calendarPnl(st.state, acc, y, m);
    var bestDay = null, worstDay = null;
    Object.keys(pnl.byDate || {}).forEach(function (ds) {
      var rec = pnl.byDate[ds];
      if (!rec || rec.pnl === null || !isFinite(rec.pnl)) return;
      if (!bestDay || rec.pnl > bestDay.pnl) bestDay = { date: ds, pnl: rec.pnl, pct: rec.pct };
      if (!worstDay || rec.pnl < worstDay.pnl) worstDay = { date: ds, pnl: rec.pnl, pct: rec.pct };
    });

    /* 下月分红前瞻 */
    var ny = m === 12 ? y + 1 : y, nm = m === 12 ? 1 : m + 1;
    var nBeg = ny + '-' + pad2(nm) + '-01';
    var nEnd = ny + '-' + pad2(nm) + '-' + pad2(new Date(ny, nm, 0).getDate());
    var nextPayouts = XJ.calc.calendarEvents(st.state, acc, nBeg, nEnd).filter(function (e) { return e.type === 'payout'; });
    var nextEst = XJ.calc.dividendAmounts(st.state, nextPayouts.map(function (e) { return { symbol: e.symbol, amount: e.amount }; }), false);

    /* 分红冠军股 */
    var bySym = {};
    recs.forEach(function (r) {
      var v = XJ.calc.dividendAmounts(st.state, [r], true).total || 0;
      bySym[r.symbol] = (bySym[r.symbol] || 0) + v;
    });
    var topSym = Object.keys(bySym).sort(function (a, b) { return bySym[b] - bySym[a]; })[0] || null;
    var winRate = pnl.month.days > 0 ? Math.round(pnl.month.winDays / pnl.month.days * 100) : null;

    var mood = divSum.total > 0 ? '丰收收息月' : (pnl.month.pnl > 0 ? '稳健增值月' : (buyCnt > 0 ? '纪律蓄力月' : '静默持有月'));
    var daysInMonth = new Date(y, m, 0).getDate();
    var fun = (st.state.settings && st.state.settings.dividendFun) || { name: '视频会员', monthly: 25 };
    var funN = (!divSum.missing && divSum.total > 0 && fun.monthly > 0) ? Math.floor(divSum.total / fun.monthly) : 0;

    return {
      mode: 'monthly', period: period, title: y + ' 年 ' + m + ' 月 · 月度阅读报告',
      shortTitle: y + '年' + m + '月报', mood: mood, masked: masked,
      accName: S_accName(st), recs: recs, divTotal: divSum.total || 0, divMissing: !!divSum.missing,
      txs: txs, buyCnt: buyCnt, sellCnt: sellCnt, netInvest: netInvest,
      pnl: pnl.month, winRate: winRate, bestDay: bestDay, worstDay: worstDay,
      topSym: topSym, topSymAmt: topSym ? bySym[topSym] : 0,
      dailyPassive: (divSum.total || 0) / Math.max(1, daysInMonth),
      nextYm: ny + '年' + nm + '月', nextPayouts: nextPayouts, nextEst: nextEst.total || 0,
      funName: fun.name, funN: funN,
    };
  }

  function buildAnnualData(st, period, masked) {
    var acc = st.acc();
    var y = Number(period) || 2026;
    var av = XJ.calc.annualView(st.state, acc, y);
    var prevAv = XJ.calc.annualView(st.state, acc, y - 1);
    var yoy = (prevAv.total > 0 && av.total >= 0) ? (av.total - prevAv.total) / prevAv.total * 100 : null;
    var pnl = XJ.calc.calendarPnl(st.state, acc, y, 1);

    var txs = (st.state.transactions || []).filter(function (t) {
      return (acc === XJ.calc.ALL || t.accountId === acc) && String(t.date || '').slice(0, 4) === String(y);
    });
    var buyCnt = 0, sellCnt = 0, netInvest = 0, buyCountBySym = {};
    txs.forEach(function (t) {
      var amt = U.n0(t.quantity) * U.n0(t.price);
      var fx = XJ.calc.fxRate ? XJ.calc.fxRate(st.state, XJ.market.currency(t.symbol)) : 1;
      var cny = amt * (fx > 0 ? fx : 1);
      if (t.action === 'BUY') {
        buyCnt++; netInvest += cny;
        buyCountBySym[t.symbol] = (buyCountBySym[t.symbol] || 0) + 1;
      } else if (t.action === 'SELL') { sellCnt++; netInvest -= cny; }
    });
    var favBuySym = Object.keys(buyCountBySym).sort(function (a, b) { return buyCountBySym[b] - buyCountBySym[a]; })[0] || null;

    var bySym = {};
    av.records.forEach(function (r) {
      var v = XJ.calc.dividendAmounts(st.state, [r], true).total || 0;
      bySym[r.symbol] = (bySym[r.symbol] || 0) + v;
    });
    var topList = Object.keys(bySym).map(function (sym) {
      return { symbol: sym, name: st.symbolName(sym), amt: bySym[sym], pct: av.total > 0 ? bySym[sym] / av.total * 100 : 0 };
    }).sort(function (a, b) { return b.amt - a.amt; }).slice(0, 5);

    var peakIdx = 0, peakVal = 0, activeMonths = 0;
    av.months.forEach(function (v, i) {
      if (v > 0) activeMonths++;
      if (v > peakVal) { peakVal = v; peakIdx = i; }
    });
    var winRate = pnl.year.days > 0 ? Math.round(pnl.year.winDays / pnl.year.days * 100) : null;
    var fun = (st.state.settings && st.state.settings.dividendFun) || { name: '视频会员', monthly: 25 };
    var funN = (!av.amounts.missing && av.total > 0 && fun.monthly > 0) ? Math.floor(av.total / fun.monthly) : 0;

    var tags = [];
    if (av.total > 0) tags.push('红利丰收');
    if (yoy !== null && yoy > 10) tags.push('股息高增');
    if (activeMonths >= 6) tags.push('现金流稳定');
    if (buyCnt >= 5) tags.push('持续积累');
    if (pnl.year.pnl > 0) tags.push('正收益之年');
    if (!tags.length) tags.push('耐心守候');

    var mood = av.total > 0 && pnl.year.pnl > 0 ? '双丰收之年' : (av.total > 0 ? '稳健收息年' : '布局蓄势年');

    return {
      mode: 'annual', period: period, title: y + ' 年度投资报告',
      shortTitle: y + '年报', mood: mood, masked: masked,
      accName: S_accName(st), av: av, yoy: yoy, pnl: pnl.year, winRate: winRate,
      buyCnt: buyCnt, sellCnt: sellCnt, netInvest: netInvest, favBuySym: favBuySym,
      favBuyCnt: favBuySym ? buyCountBySym[favBuySym] : 0,
      topList: topList, peakMonth: peakIdx + 1, peakVal: peakVal, activeMonths: activeMonths,
      tags: tags, funName: fun.name, funN: funN,
    };
  }

  function S_accName(st) { return st.accountName ? st.accountName(st.acc()) : '全部账户'; }

  function buildText(d, st) {
    var lines = ['【自由 · ' + d.title + '】' + d.accName + ' · ' + d.mood];
    if (d.mode === 'monthly') {
      lines.push('实收分红：' + maskMoney(d.divTotal, 0, d.masked) + '（' + d.recs.length + ' 笔）');
      lines.push('当月盈亏：' + (d.pnl.pnl !== null ? maskSignMoney(d.pnl.pnl, 0, d.masked) : '—') +
        (d.pnl.pct !== null ? '（' + U.signPct(d.pnl.pct) + '）' : ''));
      lines.push('交易复盘：买入 ' + d.buyCnt + ' 笔 · 卖出 ' + d.sellCnt + ' 笔 · 净投入 ' + maskMoney(d.netInvest, 0, d.masked));
      if (d.topSym) lines.push('分红冠军：' + st.symbolName(d.topSym) + '（' + maskMoney(d.topSymAmt, 0, d.masked) + '）');
      if (d.nextPayouts.length) lines.push('下月前瞻：' + d.nextYm + ' 预计 ' + d.nextPayouts.length + ' 笔派息，约 ' + maskMoney(d.nextEst, 0, d.masked));
    } else {
      lines.push('年度分红：' + maskMoney(d.av.total, 0, d.masked) + '（' + d.av.count + ' 笔 / ' + d.activeMonths + ' 个有息月）');
      if (d.yoy !== null) lines.push('同比增速：' + U.signPct(d.yoy, 1));
      lines.push('年度盈亏：' + (d.pnl.pnl !== null ? maskSignMoney(d.pnl.pnl, 0, d.masked) : '—') +
        (d.pnl.pct !== null ? '（' + U.signPct(d.pnl.pct) + '）' : ''));
      lines.push('年度交易：买入 ' + d.buyCnt + ' 笔 · 卖出 ' + d.sellCnt + ' 笔 · 净投入 ' + maskMoney(d.netInvest, 0, d.masked));
      if (d.topList.length) {
        lines.push('分红贡献 Top ' + d.topList.length + '：' + d.topList.map(function (x) {
          return x.name + ' ' + x.pct.toFixed(1) + '%';
        }).join(' / '));
      }
      lines.push('年度关键词：' + d.tags.join(' · '));
    }
    return lines.join('\n');
  }

  function renderPng(d, st) {
    var W = 750, H = 980;
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var ctx = cv.getContext('2d');
    if (!ctx) return UI.toast('当前环境不支持生成图片');
    var bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#0B1220'); bg.addColorStop(0.55, '#070A12'); bg.addColorStop(1, '#111827');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.lineWidth = 2; ctx.strokeRect(36, 36, W - 72, H - 72);

    ctx.fillStyle = '#FF5A3C'; ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(d.mode === 'annual' ? 'ANNUAL REPORT · 年度报告' : 'MONTHLY REPORT · 月度报告', 76, 98);
    ctx.fillStyle = '#F8FAFC'; ctx.font = 'bold 38px system-ui, sans-serif';
    ctx.fillText(d.title, 76, 152);
    ctx.fillStyle = '#94A3B8'; ctx.font = '22px system-ui, sans-serif';
    ctx.fillText(d.accName + ' · ' + d.mood, 76, 194);

    ctx.fillStyle = '#94A3B8'; ctx.font = '22px system-ui, sans-serif';
    ctx.fillText(d.mode === 'annual' ? '全年实收分红' : '当月实收分红', 76, 286);
    ctx.fillStyle = '#FF4D4F'; ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText(maskMoney(d.mode === 'annual' ? d.av.total : d.divTotal, 0, d.masked), 76, 362);

    var pnlPct = d.pnl && d.pnl.pct !== null ? U.signPct(d.pnl.pct) : '—';
    ctx.fillStyle = '#94A3B8'; ctx.font = '22px system-ui, sans-serif'; ctx.fillText('期间收益率', 500, 286);
    ctx.fillStyle = (d.pnl && d.pnl.pct >= 0) ? '#FF8A73' : '#7BD8A6';
    ctx.font = 'bold 46px system-ui, sans-serif'; ctx.fillText(pnlPct, 500, 352);

    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath(); ctx.moveTo(76, 412); ctx.lineTo(W - 76, 412); ctx.stroke();

    var kpis = d.mode === 'annual'
      ? [
        ['年度盈亏', d.pnl.pnl !== null ? maskSignMoney(d.pnl.pnl, 0, d.masked) : '—', '#F8FAFC'],
        ['同比增速', d.yoy !== null ? U.signPct(d.yoy, 1) : '—', '#38BDF8'],
        ['有息月份', d.activeMonths + ' / 12 个月', '#F8FAFC'],
        ['年度交易', '买 ' + d.buyCnt + ' / 卖 ' + d.sellCnt, '#F8FAFC'],
      ]
      : [
        ['当月盈亏', d.pnl.pnl !== null ? maskSignMoney(d.pnl.pnl, 0, d.masked) : '—', '#F8FAFC'],
        ['交易胜率', d.winRate !== null ? d.winRate + '%' : '—', '#38BDF8'],
        ['日均分红', maskMoney(d.dailyPassive, 2, d.masked), '#FF4D4F'],
        ['当月交易', '买 ' + d.buyCnt + ' / 卖 ' + d.sellCnt, '#F8FAFC'],
      ];
    kpis.forEach(function (k, idx) {
      var col = idx % 2, row = Math.floor(idx / 2);
      var x = 76 + col * 320, y = 474 + row * 108;
      ctx.fillStyle = '#94A3B8'; ctx.font = '20px system-ui, sans-serif'; ctx.fillText(k[0], x, y);
      ctx.fillStyle = k[2]; ctx.font = 'bold 34px system-ui, sans-serif'; ctx.fillText(k[1], x, y + 46);
    });

    if (d.mode === 'annual' && d.topList.length) {
      ctx.fillStyle = '#94A3B8'; ctx.font = '20px system-ui, sans-serif';
      ctx.fillText('年度分红贡献榜', 76, 706);
      d.topList.slice(0, 4).forEach(function (it, idx) {
        var y = 746 + idx * 42;
        ctx.fillStyle = '#E2E8F0'; ctx.font = '22px system-ui, sans-serif'; ctx.fillText(it.name, 76, y);
        ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(250, y - 16, 320, 14);
        ctx.fillStyle = '#FF4D4F'; ctx.fillRect(250, y - 16, Math.max(8, 3.2 * U.clamp(it.pct, 0, 100)), 14);
        ctx.fillStyle = '#F8FAFC'; ctx.font = 'bold 20px system-ui, sans-serif'; ctx.fillText(it.pct.toFixed(1) + '%', 592, y);
      });
    } else if (d.mode === 'monthly') {
      ctx.fillStyle = '#E2E8F0'; ctx.font = '24px system-ui, sans-serif';
      ctx.fillText('当月共收到 ' + d.recs.length + ' 笔分红到账', 76, 730);
      if (d.topSym) ctx.fillText('贡献冠军：' + st.symbolName(d.topSym) + '（' + maskMoney(d.topSymAmt, 0, d.masked) + '）', 76, 774);
      if (d.nextPayouts.length) ctx.fillText('下月前瞻：预计 ' + d.nextPayouts.length + ' 笔派息，约 ' + maskMoney(d.nextEst, 0, d.masked), 76, 818);
    }
    ctx.fillStyle = '#64748B'; ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('自由 ziyou · 自动周期阅读报告 · 仅作个人记录', 76, 916);
    var a = document.createElement('a');
    a.href = cv.toDataURL('image/png');
    a.download = 'ziyou-' + d.mode + '-' + d.period + '.png';
    document.body.appendChild(a); a.click(); a.remove();
    UI.toast('已保存报告图片');
  }

  function renderMonthlyBody(st, d) {
    var html = '';
    /* 封面卡 */
    html += '<section class="card rp-cover">' +
      '<div class="rp-cov-top"><span class="rp-kicker">MONTHLY REPORT</span><span class="rp-mood">' + U.esc(d.mood) + '</span></div>' +
      '<h2 class="rp-title">' + U.esc(d.title) + '</h2>' +
      '<div class="rp-sub">' + U.esc(d.accName) + '</div>' +
      '<div class="rp-metrics">' +
      '<div><span class="k">当月实收分红</span><b class="v c-receipt">' + maskMoney(d.divTotal, 0, d.masked) + '</b></div>' +
      '<div><span class="k">当月盈亏</span><b class="v ' + U.dirClass(d.pnl.pnl) + '">' + (d.pnl.pnl !== null ? maskSignMoney(d.pnl.pnl, 0, d.masked) : '—') + '</b></div>' +
      '<div><span class="k">日均被动收入</span><b class="v c-receipt">' + maskMoney(d.dailyPassive, 2, d.masked) + '</b></div>' +
      '</div></section>';

    /* 阅读式摘要 */
    var digest = '本月共收到 <b>' + d.recs.length + '</b> 笔分红到账，合计 <b class="c-receipt">' + maskMoney(d.divTotal, 0, d.masked) + '</b>';
    if (d.topSym) digest += '，其中 <b>' + U.esc(st.symbolName(d.topSym)) + '</b> 贡献最高（' + maskMoney(d.topSymAmt, 0, d.masked) + '）';
    if (d.funN > 0 && !d.masked) digest += '，相当于 <b>' + d.funN + '</b> 个月' + U.esc(d.funName);
    digest += '。期间共记录买入 <b>' + d.buyCnt + '</b> 笔、卖出 <b>' + d.sellCnt + '</b> 笔，净投入 <b>' + maskMoney(d.netInvest, 0, d.masked) + '</b>。';
    if (d.pnl.days > 0) digest += ' 交易日胜率为 <b>' + d.winRate + '%</b>（盈 ' + d.pnl.winDays + ' / 负 ' + d.pnl.lossDays + '）。';
    html += '<section class="card rp-digest"><div class="rp-sec-h">本月阅读摘要</div><p>' + digest + '</p></section>';

    /* 盈亏热力统计 */
    if (d.pnl.days > 0) {
      html += '<section class="card rp-pnl-card"><div class="rp-sec-h">盈亏与胜率</div>' +
        '<div class="rp-stat-grid">' +
        '<div><span>交易日数</span><b>' + d.pnl.days + ' 天</b></div>' +
        '<div><span>胜率</span><b>' + d.winRate + '%</b></div>' +
        '<div><span>最佳单日</span><b class="c-up">' + (d.bestDay ? maskSignMoney(d.bestDay.pnl, 0, d.masked) : '—') + '</b></div>' +
        '<div><span>最差单日</span><b class="c-down">' + (d.worstDay ? maskSignMoney(d.worstDay.pnl, 0, d.masked) : '—') + '</b></div>' +
        '</div></section>';
    }

    /* 当月分红明细 */
    html += '<section class="card flush rp-list-card"><div class="rp-list-hd"><span>当月分红到账</span><em>' + d.recs.length + ' 笔</em></div>';
    if (!d.recs.length) {
      html += '<div class="tiny rp-empty">本月无分红到账记录。</div>';
    } else {
      html += d.recs.map(function (r) {
        return '<button class="list-row" data-act="openSymbol" data-symbol="' + U.esc(r.symbol) + '">' +
          UI.avatar(st.symbolName(r.symbol), r.symbol, 36, C.logoFor(r.symbol)) +
          '<div class="row-main"><div class="row-t"><span class="nm">' + U.esc(st.symbolName(r.symbol)) + '</span></div>' +
          '<div class="row-s">' + U.esc(r.exDividendDate) + ' · ' + U.esc(XJ.market.displayCode(r.symbol)) + '</div></div>' +
          '<div class="row-right"><div class="row-v c-receipt">' + maskMoney(XJ.calc.dividendAmounts(st.state, [r], true).total || 0, 2, d.masked) + '</div></div>' +
          '<span class="chev">' + UI.icon('chevron', 15) + '</span></button>';
      }).join('');
    }
    html += '</section>';

    /* 下月分红前瞻 */
    html += '<section class="card rp-next"><div class="rp-sec-h">下月前瞻 · ' + U.esc(d.nextYm) + '</div>' +
      (d.nextPayouts.length
        ? '<p class="rp-next-p">预计有 <b>' + d.nextPayouts.length + '</b> 笔派息，合计约 <b class="c-receipt">' + maskMoney(d.nextEst, 0, d.masked) + '</b>。</p>'
        : '<p class="tiny" style="margin:0">暂未公告下月派息安排，有新公告将自动纳入。</p>') +
      '</section>';
    return html;
  }

  function renderAnnualBody(st, d) {
    var html = '';
    html += '<section class="card rp-cover is-annual">' +
      '<div class="rp-cov-top"><span class="rp-kicker">ANNUAL REPORT</span><span class="rp-mood">' + U.esc(d.mood) + '</span></div>' +
      '<h2 class="rp-title">' + U.esc(d.title) + '</h2>' +
      '<div class="rp-sub">' + U.esc(d.accName) + ' · 关键词：' + U.esc(d.tags.join(' / ')) + '</div>' +
      '<div class="rp-metrics">' +
      '<div><span class="k">全年实收分红</span><b class="v c-receipt">' + maskMoney(d.av.total, 0, d.masked) + '</b></div>' +
      '<div><span class="k">年度盈亏</span><b class="v ' + U.dirClass(d.pnl.pnl) + '">' + (d.pnl.pnl !== null ? maskSignMoney(d.pnl.pnl, 0, d.masked) : '—') + '</b></div>' +
      '<div><span class="k">同比增速 YoY</span><b class="v ' + (d.yoy === null ? '' : (d.yoy >= 0 ? 'c-receipt' : 'c-down')) + '">' + (d.yoy !== null ? U.signPct(d.yoy, 1) : '—') + '</b></div>' +
      '</div></section>';

    /* 年度摘要 */
    var digest = '这一年你共收到 <b>' + d.av.count + '</b> 笔分红，合计 <b class="c-receipt">' + maskMoney(d.av.total, 0, d.masked) + '</b>，' +
      '覆盖 <b>' + d.activeMonths + '</b> 个月，高峰出现在 <b>' + d.peakMonth + ' 月</b>（' + maskMoney(d.peakVal, 0, d.masked) + '）。';
    if (d.funN > 0 && !d.masked) digest += ' 全年分红相当于 <b>' + d.funN + '</b> 个月' + U.esc(d.funName) + '。';
    digest += ' 全年买入 <b>' + d.buyCnt + '</b> 笔、卖出 <b>' + d.sellCnt + '</b> 笔，净投入 <b>' + maskMoney(d.netInvest, 0, d.masked) + '</b>';
    if (d.favBuySym) digest += '，加仓最勤的是 <b>' + U.esc(st.symbolName(d.favBuySym)) + '</b>（' + d.favBuyCnt + ' 次）';
    digest += '。';
    html += '<section class="card rp-digest"><div class="rp-sec-h">年度阅读摘要</div><p>' + digest + '</p>' +
      '<div class="rp-tags">' + d.tags.map(function (t) { return '<span>' + U.esc(t) + '</span>'; }).join('') + '</div></section>';

    /* 12 月分红柱状图 */
    var maxM = Math.max.apply(null, d.av.months.concat([1]));
    html += '<section class="card rp-bars-card"><div class="rp-sec-h">12 个月分红节奏</div>' +
      '<div class="rp-bars">' + d.av.months.map(function (v, i) {
        var h = v > 0 ? Math.max(8, v / maxM * 100) : 0;
        return '<div class="rp-bcol" title="' + (i + 1) + '月 ' + maskMoney(v, 0, d.masked) + '">' +
          '<i class="rp-bfill' + (v > 0 ? ' on' : '') + '" style="height:' + h.toFixed(1) + '%"></i>' +
          '<span>' + (i + 1) + '</span></div>';
      }).join('') + '</div></section>';

    /* 12 月盈亏矩阵 */
    if (d.pnl.months && d.pnl.months.length) {
      html += '<section class="card rp-pnl-card"><div class="rp-sec-h">12 个月盈亏矩阵' +
        (d.winRate !== null ? ' · 胜率 ' + d.winRate + '%' : '') + '</div>' +
        '<div class="rp-mgrid">' + d.pnl.months.map(function (mm) {
          var cls = mm.pnl === null ? '' : (mm.pnl > 0.01 ? 'is-up' : (mm.pnl < -0.01 ? 'is-dn' : ''));
          var txt = mm.pnl === null ? '—' : (d.masked ? (mm.pct !== null ? U.signPct(mm.pct, 1) : '••') : maskSignMoney(mm.pnl, 0, false));
          return '<div class="rp-mcell ' + cls + '"><span>' + mm.month + '月</span><b>' + U.esc(txt) + '</b></div>';
        }).join('') + '</div></section>';
    }

    /* 年度分红贡献榜 Top 5 */
    if (d.topList.length) {
      html += '<section class="card rp-top-card"><div class="rp-sec-h">年度分红贡献榜 Top ' + d.topList.length + '</div>' +
        d.topList.map(function (x) {
          return '<button type="button" class="rp-top-row" data-act="openSymbol" data-symbol="' + U.esc(x.symbol) + '">' +
            UI.avatar(x.name, x.symbol, 30, C.logoFor(x.symbol)) +
            '<div class="rp-tr-main">' +
            '<div class="rp-tr-line"><span>' + U.esc(x.name) + '</span><b class="c-receipt">' + maskMoney(x.amt, 0, d.masked) + '</b></div>' +
            '<div class="rp-tr-bar"><i style="width:' + U.clamp(x.pct, 2, 100).toFixed(1) + '%"></i></div>' +
            '</div><em>' + x.pct.toFixed(1) + '%</em></button>';
        }).join('') + '</section>';
    }
    return html;
  }

  function render() {
    var st = XJ.store;
    var cs = curState(st);
    var idx = cs.periods.indexOf(cs.period);
    var hasPrev = idx < cs.periods.length - 1;
    var hasNext = idx > 0;
    var d = cs.mode === 'annual'
      ? buildAnnualData(st, cs.period, cs.masked)
      : buildMonthlyData(st, cs.period, cs.masked);

    var html = '';
    html += '<div class="segmented rp-seg" role="group" aria-label="报告周期">' +
      '<button type="button" class="' + (cs.mode === 'monthly' ? 'active' : '') + '" data-act="setReportMode" data-v="monthly">月度报告</button>' +
      '<button type="button" class="' + (cs.mode === 'annual' ? 'active' : '') + '" data-act="setReportMode" data-v="annual">年度报告</button>' +
      '</div>';

    html += '<div class="rp-nav">' +
      '<button type="button" class="icon-btn" data-act="reportPrev"' + (hasPrev ? '' : ' disabled') + ' aria-label="上一期">' + UI.icon('back', 16) + '</button>' +
      '<select class="rp-select" data-change="selectReportPeriod" aria-label="选择报告期次">' +
      cs.periods.map(function (p) {
        var lbl = cs.mode === 'annual' ? (p + ' 年度报告') : (p.slice(0, 4) + '年' + Number(p.slice(5, 7)) + '月报');
        return '<option value="' + U.esc(p) + '"' + (p === cs.period ? ' selected' : '') + '>' + lbl + '</option>';
      }).join('') +
      '</select>' +
      '<button type="button" class="icon-btn" data-act="reportNext"' + (hasNext ? '' : ' disabled') + ' aria-label="下一期">' + UI.icon('chevron', 16) + '</button>' +
      '<button type="button" class="icon-btn' + (cs.masked ? ' is-on' : '') + '" data-act="toggleReportMask" title="隐藏金额" aria-label="隐藏金额" aria-pressed="' + cs.masked + '">' +
      UI.icon(cs.masked ? 'eyeOff' : 'eye', 16) + '</button>' +
      '</div>';

    html += cs.mode === 'annual' ? renderAnnualBody(st, d) : renderMonthlyBody(st, d);

    html += '<div class="rp-actions">' +
      '<button type="button" class="btn-block" data-act="downloadReportPng">' + UI.icon('download', 15) + ' 保存报告图片</button>' +
      '<button type="button" class="btn-block ghost" data-act="copyReportText">' + UI.icon('copy', 15) + ' 复制文字版</button>' +
      '</div>';
    return html;
  }

  function currentReportData() {
    var st = XJ.store;
    var cs = curState(st);
    return cs.mode === 'annual'
      ? buildAnnualData(st, cs.period, cs.masked)
      : buildMonthlyData(st, cs.period, cs.masked);
  }

  return {
    render: render,
    listPeriods: listPeriods,
    downloadPng: function () { renderPng(currentReportData(), XJ.store); },
    copyText: function () { return buildText(currentReportData(), XJ.store); },
  };
})();
