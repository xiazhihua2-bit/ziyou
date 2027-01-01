/* ==================== 视图：个股详情（独立页） ==================== */
XJ.views.symbol = (function () {
  var U = XJ.util, UI = XJ.ui, C = XJ.views.common;

  /* 分红金额展示（模块级，详情页各段共用）：
     非美股沿用原「按 cnyRateOf 折人民币」口径；
     美股按 settings.fx.USD 实时汇率折 ¥，汇率缺失时显示 USD 原币（绝不按 1 折算）。 */
  function divMoney(st, symbol, amount, dec) {
    return XJ.usdiv.moneyText(st.state, symbol, amount, dec);
  }

  /* 交易明细是账户【原币流水】：美股一律用 $ 原币（买入金额、分红摊薄都按 USD 记账）。
     下方「分红记录」卡片仍按实时汇率折人民币，两个卡片口径不同、各自标注清楚。 */
  function txMoney(symbol, v, dec) {
    if (XJ.market.assetType(symbol) === 'us') return '$' + U.money(v, dec);
    return U.moneySign(v, dec);
  }
  function txSignMoney(symbol, v, dec) {
    if (XJ.market.assetType(symbol) !== 'us') return U.signMoney(v, dec);
    var n = U.n0(v);
    return (n > 0 ? '+' : n < 0 ? '-' : '') + '$' + U.money(Math.abs(n), dec);
  }

  /**
   * 技术信号（BOLL 下轨 + KDJ 的 J<0）。
   * 与持仓卡片保持同一口径：中性文案、周线优先、结果不缓存、每次 render 现算。
   * 这里单独实现一份（而非从 views.common 导出），是因为两处取 price 的方式不同：
   * 卡片用 h.price，详情页在无持仓时会退回 quoteCache 的价格。
   */
  function signalOf(symbol, price) {
    var cache = XJ.store.state.klineCache && XJ.store.state.klineCache[symbol];
    if (!cache || !cache.day || cache.day.length < 2) return null;
    var sig = XJ.calc.bollSignal(symbol, cache.day, cache.week || [], price, U.today());
    return sig ? { text: sig.text, cls: sig.cls } : null;
  }

  /* ---------------- 股息率曲线（财年口径） ----------------
   * 口径见 calc.yieldFiscalSteps / calc.dividendYieldSeries 的注释。
   *
   * 时间轴：默认最近十年，**一律交易日（日线）粒度**。
   * 腾讯单次 count 上限 2000 根（只够 8.2 年），所以取数分两个窗口拼接
   * （见 fetcher.fetchYieldHistory），而不是退回周线 —— 退周线会让相邻点差好几天。
   */
  var YJ_COLOR = 'var(--chart-ret)';       // 股息率（信号橙红）
  var YJ_BENCH_COLOR = '#9A9EA4';          // 余额宝七日年化（中性银灰）
  var YJ_MARK_COLOR = '#FF5A3C';           // 除权除息日散点
  var YJ_AVG_COLOR = 'var(--chart-nw)';    // 历史平均股息率（分财年，虚线）
  var YJ_TEN_YEARS = 3653;         // ≈10 年

  function yjBenchOn(st) {
    return !!(st.state.settings && st.state.settings.showYieldBench === true);
  }

  function sliceByDate(list, beg, end) {
    return (list || []).filter(function (p) { return p.date >= beg && p.date <= end; });
  }

  /**
   * 生成股息率卡片。
   * @param symbol 内部代码
   * @param plans  该标的的全部 DividendPlan
   * @param st     XJ.store
   * @param h      持仓行（可能为 undefined，无持仓也照常出图）
   */
  function yieldCard(symbol, plans, st, h) {
    var open = '<div class="card yj-card" style="margin-bottom:12px">';
    var head = function (hint, extra) {
      return '<div class="card-head" style="margin-bottom:10px">' +
        '<h2>股息率</h2>' +
        C.qmark('股息率 = 该财年派现总额 ÷ 当时总市值 × 100%。' +
          '数学上等价于「每股派现 ÷ 当时股价」（总股本约掉）。' +
          '分子的生效时点取该财年年报的预案公告日；含已公告的预案。') +
        '<span class="hint">' + U.esc(hint) + '</span>' +
        '<div class="spacer"></div>' + (extra || '') + '</div>';
    };

    /* ① 不支持的市场：美股没有财年切换锚点、场外基金没有「财年派现」概念 */
    if (!XJ.market.supportsYieldCurve(symbol)) {
      var at = XJ.market.assetType(symbol);
      var why = at === 'of'
        ? '场外基金的分红不定期、没有「财年派现」这个概念'
        : at === 'us'
          ? '美股按季度/月度派息，没有「年报预案公告日」这个财年切换锚点'
          : XJ.market.kind(symbol) + '暂无公开可用的免费分红数据源';
      return open + head('不适用') +
        '<div class="tiny" style="line-height:1.7">因' + U.esc(why) +
        '，无法按财年口径绘制股息率曲线。' +
        (at === 'us' ? '分红记录、日历、预测年分红与回本进度照常支持。' : '') +
        '</div></div>';
    }

    var steps = XJ.calc.yieldFiscalSteps(plans || []);
    var closes = XJ.calc.yieldClosesOf(st.state, symbol) || [];

    /* ② 没有可用的财年方案 */
    if (!steps.length) {
      return open + head('—') +
        '<div class="tiny" style="line-height:1.7">' +
        (st.ui.symLoading === symbol ? '正在同步分红数据…' :
          '还没有可用的年报分红数据。' +
          '点下方「同步该标的数据」获取分红方案后即可绘制。') +
        '</div></div>';
    }

    /* ③ 有方案但收盘价缓存还没到位 */
    if (closes.length < 2) {
      return open + head('—',
        '<button class="ghost-btn" data-act="refreshOne" data-symbol="' + U.esc(symbol) + '">刷新</button>') +
        '<div class="tiny" style="line-height:1.7">' +
        (st.ui.busy || st.ui.symLoading === symbol || st.ui.valLoading === symbol ? '正在获取历史收盘价…' : '还没有历史收盘价。点右上「刷新」拉取后即可绘制曲线。') +
        '</div></div>';
    }

    /* ---- 序列（只保留算得出股息率的点；港股按港股通股息税率折算为税后） ---- */
    var hkTax = XJ.calc.hkTaxRate(st.state, symbol);
    var hkNet = XJ.calc.hkNetFactor(st.state, symbol);
    var all = XJ.calc.dividendYieldSeries(plans, closes).map(function (p) {
      return hkNet === 1 ? p : { date: p.date, y: p.y * hkNet, year: p.year };
    });
    if (all.length < 2) {
      /* 价格有了，但没有任何一天落在财年生效日之后（例如刚上市的新股） */
      return open + head('—') +
        '<div class="tiny" style="line-height:1.7">历史收盘价与已公告的分红方案没有重叠区间，暂时画不出曲线。</div></div>';
    }

    /* ---- 平均股息率线（分财年） ----
       口径由 ui.yieldAvgMode 决定，且**只吃 2022-01-01 起的样本**（calc 内部固定）。
       刻意不用时间轴选区去切样本：均值是「该财年」的属性，不该随缩放而变。 */
    var avgMode = st.ui.yieldAvgMode === 'cum' ? 'cum' : 'year';
    var avgGroups = XJ.calc.yieldYearAverages(plans, closes);
    var avgAll = XJ.calc.yieldAverageSeries(plans, closes, avgMode).map(function (p) {
      return hkNet === 1 ? p : { date: p.date, y: p.y * hkNet, year: p.year, enough: p.enough };
    });

    /* 默认最近十年：右端取序列最后一天，左端取「最后一天 − 10 年」但不早于序列起点 */
    var endD = all[all.length - 1].date;
    var begLimit = all[0].date;
    var begD = U.addDays(endD, -YJ_TEN_YEARS);
    if (!begD || begD < begLimit) begD = begLimit;
    /* 若用户上次拖过时间轴，恢复他选的范围（静默写在 ui 里，见 onChange） */
    if (st.ui.yjBeg && st.ui.yjEnd && st.ui.yjEnd >= begLimit && st.ui.yjBeg <= endD && st.ui.yjBeg < st.ui.yjEnd) {
      begD = st.ui.yjBeg < begLimit ? begLimit : st.ui.yjBeg;
      endD = st.ui.yjEnd > endD ? endD : st.ui.yjEnd;
    }

    var marks = XJ.calc.exDividendDates(plans || []);
    var benchPts = (st.state.benchHistory && st.state.benchHistory.points) || [];
    var showBench = yjBenchOn(st);

    function buildMain(beg, end) {
      var pts = sliceByDate(all, beg, end);
      if (pts.length < 2) {
        return { html: '<div class="tiny" style="padding:18px 0;text-align:center">该区间内数据不足。</div>' };
      }
      var seriesList = [{
        key: 'yj', name: '股息率', color: YJ_COLOR,
        points: pts.map(function (p) { return { date: p.date, pct: p.y }; }),
      }];
      /* 平均股息率线：与主曲线同一批日期（同一个 dividendYieldSeries 派生），按区间直接切片。
         样本门槛只会落在首尾两个财年段 —— 中间的财年都有约 240 个交易日，不可能不足 120 天 ——
         所以被跳过的那段永远在序列两端，折线不会跨过它连出一条假的斜线。 */
      var av = sliceByDate(avgAll, beg, end);
      if (av.length >= 2) {
        seriesList.push({
          key: 'avg', name: '历史平均股息率', color: YJ_AVG_COLOR, dash: '6 4', width: 1.5,
          points: av.map(function (p) { return { date: p.date, pct: p.y }; }),
        });
      }
      if (showBench && benchPts.length) {
        var bp = sliceByDate(benchPts.map(function (p) { return { date: p[0], y: p[1] }; }), beg, end);
        if (bp.length >= 2) {
          seriesList.push({
            key: 'bench', name: '余额宝七日年化', color: YJ_BENCH_COLOR,
            points: bp.map(function (p) { return { date: p.date, pct: p.y }; }),
          });
        }
      }
      var svg = XJ.chart.renderCompare(seriesList, {
        chartKey: 'yield', unit: 'yield', fmtY: U.pctAxis, xTicks: 4,
        markers: marks, markerColor: YJ_MARK_COLOR,
      });
      return { html: svg || '<div class="tiny" style="padding:18px 0;text-align:center">该区间内数据不足。</div>' };
    }

    var built = buildMain(begD, endD);

    /* brush 的概览序列：与主图同一批数据，这样拖动时左右边界一眼能对上 */
    var overview = all;

    function idxOfDate(list, d) {
      var best = 0, bestGap = Infinity;
      for (var i = 0; i < list.length; i++) {
        var g = Math.abs(U.daysBetween(list[i].date, d) || 0);
        if (g < bestGap) { bestGap = g; best = i; }
      }
      return best;
    }

    /* 拖动时间轴：**不碰 store**，直接重画主图容器的 innerHTML。
       brush 是独立的第二个 SVG，所以重画主图不会销毁抓手、手势不会断。 */
    function onChange(b, e, isFinal) {
      if (!(b && e) || b >= e) return;
      var box = document.querySelector('.yj-chart[data-yj-chart="1"]');
      if (box) box.innerHTML = buildMain(b, e).html;
      /* 每次变化都**静默**记进 ui（不走 setUI，否则整页重建 + 滚动跳动）。
         拖动中记是为了「万一中途被后台重渲染打断」时能接着拖（chart.js 会据此把选区找回来）；
         松手后记是为了让后续任何整页重渲染都能恢复用户选定的范围。 */
      st.ui.yjBeg = b;
      st.ui.yjEnd = e;
      void isFinal;
    }

    var brushHtml = XJ.chart.brush(overview, {
      chartKey: 'yield',
      begIdx: idxOfDate(overview, begD),
      endIdx: idxOfDate(overview, endD),
      color: '#A8C4E8',
      onChange: onChange,
    });

    /* ---- 图例 ----
       余额宝那条是「开 / 关」；平均股息率那条**不是开关**（均线常亮、不可关闭），
       点它是换口径 —— 所以刻意不给它 off 态，否则会被读成「这条线已关闭」。 */
    var benchOn = showBench && benchPts.length >= 2;
    var avgCum = avgMode === 'cum';
    var legend = '<div class="yj-legend">' +
      '<span class="on"><i class="ln" style="background:' + YJ_COLOR + '"></i>股息率</span>' +
      '<button class="yj-leg-btn" data-act="switchYieldAvg"' +
      ' title="点击切换口径：该财年整年均值 ⇄ 自切换日起逐日累积">' +
      '<i class="ln dash" style="--lnc:' + YJ_AVG_COLOR + '"></i>历史平均股息率 · ' +
      (avgCum ? '自切换日起累积' : '整年均值') + '</button>' +
      '<button class="yj-leg-btn' + (benchOn ? ' on' : ' off') + '" data-act="toggleYieldBench">' +
      '<i class="ln" style="background:' + (benchOn ? YJ_BENCH_COLOR : 'var(--text-3)') + '"></i>余额宝七日年化收益率</button>' +
      '<span class="on"><i class="sq" style="background:' + YJ_MARK_COLOR + '"></i>除权除息日</span>' +
      '</div>';

    /* ---- 当前读数 vs 均线：只给「高于 / 低于」，不给任何建议性措辞 ---- */
    var viewPts = sliceByDate(all, begD, endD);
    var lastPt = viewPts.length ? viewPts[viewPts.length - 1] : null;
    var avgStat = '';
    if (lastPt) {
      var avgRef = null;
      for (var ai = avgAll.length - 1; ai >= 0; ai--) {
        if (avgAll[ai].date <= lastPt.date) { avgRef = avgAll[ai]; break; }
      }
      if (avgRef && avgRef.year === lastPt.year) {
        avgStat = '当前 ' + lastPt.y.toFixed(2) + '% · FY' + lastPt.year +
          (avgCum ? ' 累积均值 ' : ' 均值 ') + avgRef.y.toFixed(3) + '% → ' +
          (lastPt.y >= avgRef.y ? '高于均值' : '低于均值');
      } else {
        var gg = null;
        for (var yi = 0; yi < avgGroups.length; yi++) {
          if (avgGroups[yi].year === lastPt.year) gg = avgGroups[yi];
        }
        if (gg) {
          avgStat = 'FY' + gg.year + ' 生效 ' + gg.days + ' 个交易日，不足 ' +
            XJ.calc.YIELD_AVG_MIN_DAYS + ' 天，暂不绘制该财年平均线。';
        }
      }
    }
    var avgStatHtml = avgStat ? '<div class="tiny yj-avg-stat">' + avgStat + '</div>' : '';

    var benchTip = '';
    if (benchOn) benchTip = '余额宝七日年化为周频（该数据本身极平滑，画日频只是徒增体积）。';
    else if (showBench) benchTip = '正在获取余额宝七日年化数据…';

    /* ---- 股息率分位：当前股息率在「窗口内全部交易日」中的位置 ----
       0% = 历史最低（价格最贵），100% = 历史最高（价格最便宜）。
       分母用交易日收盘价的股息率分布，分子 cur 用**实时价**（拿不到才退收盘价），
       所以行情一跳，这个数字就跟着动。统计窗口可切 1 / 2 / 3 / 5 / 10 年，与下方时间轴无关。 */
    var pctWin = (function () {
      var w = st.state.settings && U.num(st.state.settings.yieldPctWin);
      return XJ.calc.YIELD_PCT_WINDOWS.indexOf(w) >= 0 ? w : XJ.calc.YIELD_PCT_DEFAULT;
    })();
    var liveQuote = (st.state.quoteCache && st.state.quoteCache[symbol]) || null;
    var pctPrice = (h && h.price) || (liveQuote && liveQuote.price) || null;
    var pctRes = XJ.calc.yieldPercentile(plans, closes, { years: pctWin, today: U.today(), price: pctPrice });
    if (pctRes && !pctRes.insufficient && hkNet !== 1) {
      pctRes = Object.assign({}, pctRes, {
        cur: pctRes.cur * hkNet,
        min: pctRes.min * hkNet,
        max: pctRes.max * hkNet,
      });
    }

    function pctSeg() {
      return '<div class="yj-pct-seg">' + XJ.calc.YIELD_PCT_WINDOWS.map(function (w) {
        return '<button class="yj-pct-btn' + (w === pctWin ? ' on' : '') + '"' +
          ' data-act="setYieldPctWin" data-y="' + w + '">近' + w + '年</button>';
      }).join('') + '</div>';
    }

    var pctHtml = '';
    if (pctRes && pctRes.insufficient) {
      pctHtml = '<div class="yj-pct">' +
        '<div class="yj-pct-hd"><span class="yj-pct-t">股息率分位</span><div class="spacer"></div>' +
        pctSeg() + '</div>' +
        '<div class="tiny" style="line-height:1.7">近' + pctWin + '年只有 ' + pctRes.days +
        ' 个交易日（不足 ' + XJ.calc.YIELD_PCT_MIN_DAYS + ' 天），样本不够，暂不计算分位。</div></div>';
    } else if (pctRes) {
      var pctR = Math.round(pctRes.pct);
      var pctTone = pctR >= 80 ? ' hi' : (pctR <= 20 ? ' lo' : '');
      pctHtml = '<div class="yj-pct">' +
        '<div class="yj-pct-hd"><span class="yj-pct-t">股息率分位</span><div class="spacer"></div>' +
        pctSeg() + '</div>' +
        '<div class="yj-pct-body">' +
        '<div class="yj-pct-num' + pctTone + '">' + pctR + '<span>%</span></div>' +
        '<div class="yj-pct-side">' +
        '<div class="yj-pct-line">' + (pctRes.onClose ? '收盘 ' : '现价 ') +
        '<b>' + pctRes.cur.toFixed(2) + '%</b> · 高于近 ' + pctWin + ' 年 <b>' + pctR + '%</b> 交易日</div>' +
        '<div class="yj-pct-bar"><i style="width:' + pctR + '%"></i><u style="left:' + pctR + '%"></u></div>' +
        '<div class="tiny yj-pct-range">区间 ' + pctRes.min.toFixed(2) + '%（' + pctRes.minDate + '）～ ' +
        pctRes.max.toFixed(2) + '%（' + pctRes.maxDate + '）· 样本 ' + pctRes.days + ' 个交易日</div>' +
        '</div></div></div>';
    }

    return open + head('最近十年 · 日线',
      '<button class="ghost-btn" data-act="refreshOne" data-symbol="' + U.esc(symbol) + '">刷新</button>') +
      pctHtml + legend + avgStatHtml +
      '<div class="yj-chart" data-yj-chart="1">' + built.html + '</div>' +
      (brushHtml ? '<div class="yj-brush">' + brushHtml + '</div>' : '') +
      '<div class="tiny yj-note" style="line-height:1.7">' +
      '注：股息率 = 该财年派现总额 ÷ 当时总市值（等价于每股派现 ÷ 当时股价）；' +
      (hkTax > 0 ? '港股已按扣 ' + Math.round(hkTax * 100) + '% 港股通股息税折算；' : '') +
      '分子含已公告的预案，以最终实施方案为准。' +
      (benchTip ? '<br>' + U.esc(benchTip) : '') +
      '<br>曲线上的橙色方块是除权除息日；拖动下方时间轴可缩放时间尺度。' +
      '<br>平均股息率按财年分段计算：一个财年窗口内分子是常数，所以均线的高低只反映价格，' +
      '与「当年分红比历史平均多还是少」无关。' +
      (avgCum
        ? '当前口径「自切换日起累积」：只用生效日到当天的样本，没有前视偏差；代价是财年开头样本少、均线会较陡。'
        : '当前口径「整年均值」：用该财年整段窗口的样本，线条平稳；代价是年内用到了后面才发生的价格，回看历史信号有前视偏差。') +
      '<br>分子换档（年报预案公告日）会让均线跳一格，切换日附近读数仅供参考；' +
      '新财年样本不足 ' + XJ.calc.YIELD_AVG_MIN_DAYS + ' 个交易日时，该财年段不绘制。' +
      '<br>「股息率分位」= 当前股息率在所选窗口内全部交易日中的位置：100% 表示窗口内最高' +
      '（价格最便宜），0% 表示最低。分子在财年内是常数，所以它实际反映的是价格的相对高低；' +
      '分母与曲线同源，切窗口只换统计区间，不重新取数。' +
      '分子换档与一次性特别分红会让分位整体跳一格，这里不剔除极值。' +
      '</div></div>';
  }

  function valuationCard(symbol, st, h) {
    if (!XJ.market.supportsWatchlistYield(symbol)) return '';
    var isHk = XJ.market.assetType(symbol) === 'hk';
    var valWin = (function () {
      var uw = U.num(st.ui && st.ui.valPctWin);
      if (XJ.calc.YIELD_PCT_WINDOWS.indexOf(uw) >= 0) return uw;
      var sw = st.state.settings && U.num(st.state.settings.yieldPctWin);
      return XJ.calc.YIELD_PCT_WINDOWS.indexOf(sw) >= 0 ? sw : XJ.calc.YIELD_PCT_DEFAULT;
    })();
    var seg = '<div class="yj-pct-seg">' + XJ.calc.YIELD_PCT_WINDOWS.map(function (w) {
      return '<button class="yj-pct-btn' + (w === valWin ? ' on' : '') + '"' +
        ' data-act="setValPctWin" data-y="' + w + '">近' + w + '年</button>';
    }).join('') + '</div>';
    var head = '<div class="card-head" style="margin-bottom:10px">' +
      '<h2>PE / PB 历史分位</h2>' +
      C.qmark('PE（市盈率 TTM）/ PB（市净率）在所选时间窗口内全部交易日中的历史分位。' +
        '0% 表示窗口内最低估值（最便宜），100% 表示最高估值（最贵）。') +
      '<div class="spacer"></div>' +
      '<button class="ghost-btn" data-act="refreshValuation" data-symbol="' + U.esc(symbol) + '">刷新</button></div>';

    var vCache = st.ui && st.ui.valuationCache && st.ui.valuationCache[symbol];
    if (!vCache) {
      return '<div class="card val-card" style="margin-bottom:12px">' + head +
        '<div class="tiny" style="line-height:1.7">' +
        (st.ui && st.ui.valLoading === symbol ? '正在获取历史 PE / PB 估值数据…' : '暂无估值历史数据，点右上「刷新」获取。') +
        '</div></div>';
    }

    var liveQuote = (st.state.quoteCache && st.state.quoteCache[symbol]) || null;
    var livePrice = (h && h.price) || (liveQuote && liveQuote.price) || null;
    var rows = vCache.type === 'hkFin'
      ? XJ.calc.hkValuationSeries(vCache.fin || [], XJ.calc.yieldClosesOf(st.state, symbol) || [],
        { livePrice: livePrice, livePb: liveQuote && liveQuote.pb })
      : (vCache.rows || []);

    var peRes = XJ.calc.valuationPercentile(rows, 'pe',
      { years: valWin, today: U.today(), price: livePrice, liveVal: liveQuote && liveQuote.peTtm });
    var pbRes = XJ.calc.valuationPercentile(rows, 'pb',
      { years: valWin, today: U.today(), price: livePrice, liveVal: liveQuote && liveQuote.pb });

    function itemHtml(label, res) {
      var curTxt = res && typeof res.cur === 'number' && isFinite(res.cur) ? res.cur.toFixed(2) : '—';
      if (!res) {
        return '<div class="val-item"><div class="val-hd"><span class="val-lbl">' + label + '</span>' +
          '<span class="val-cur">' + curTxt + '</span></div>' +
          '<div class="tiny" style="margin-top:8px">暂无历史数据</div></div>';
      }
      if (res.negative) {
        return '<div class="val-item"><div class="val-hd"><span class="val-lbl">' + label + '</span>' +
          '<span class="val-cur">' + curTxt + '</span></div>' +
          '<div class="tiny" style="margin-top:8px">当前为负值（亏损），不计分位</div></div>';
      }
      if (res.insufficient) {
        return '<div class="val-item"><div class="val-hd"><span class="val-lbl">' + label + '</span>' +
          '<span class="val-cur">' + curTxt + '</span></div>' +
          '<div class="tiny" style="margin-top:8px">近' + valWin + '年只有 ' + res.days +
          ' 个交易日（不足 ' + XJ.calc.YIELD_PCT_MIN_DAYS + ' 天），样本不足</div></div>';
      }
      var pctR = Math.round(res.pct);
      var tone = pctR <= 20 ? ' low' : (pctR >= 80 ? ' high' : '');
      return '<div class="val-item">' +
        '<div class="val-hd"><span class="val-lbl">' + label + '</span><span class="val-cur">' + curTxt + '</span></div>' +
        '<div class="val-num' + tone + '">' + pctR + '<span>%</span></div>' +
        '<div class="yj-pct-bar"><i style="width:' + pctR + '%"></i><u style="left:' + pctR + '%"></u></div>' +
        '<div class="val-line">' + (res.onClose ? '收盘 ' : '现价 ') + '高于近 ' + valWin + ' 年 <b>' + pctR + '%</b> 交易日</div>' +
        '<div class="val-range">区间 ' + res.min.toFixed(2) + '（' + res.minDate + '）～ ' +
        res.max.toFixed(2) + '（' + res.maxDate + '）· ' + res.days + ' 天</div></div>';
    }

    return '<div class="card val-card" style="margin-bottom:12px">' + head +
      '<div class="yj-pct-hd" style="margin-bottom:10px"><span class="yj-pct-t">统计窗口</span><div class="spacer"></div>' + seg + '</div>' +
      '<div class="val-grid">' +
      itemHtml('PE (TTM)', peRes) +
      itemHtml(isHk ? 'PB (TTM)' : 'PB (MRQ)', pbRes) +
      '</div>' +
      '<div class="tiny" style="margin-top:10px;line-height:1.65">' +
      (isHk
        ? '港股历史估值由东财港股主要指标（EPS_TTM / BPS）对齐不复权日线推算，并按当前报价自动折算财报币种；'
        : 'A股历史估值来自东财日频估值分析表（PE_TTM / PB_MRQ）；') +
      '0% 为窗口内最低估值，100% 为最高估值。仅供参考，不构成投资建议。</div></div>';
  }

  function fiscalBars(symbol, plans, price) {
    var source = XJ.market.dividendSource(symbol);
    var steps = (source === 'cn' || source === 'hk') ? XJ.calc.yieldFiscalSteps(plans).filter(function (s) {
      return s.effectiveFrom <= U.today();
    }) : [];
    var fiscalFolded = XJ.store.folded('foldFiscal');
    if (!steps.length) {
      return '<section class="card fiscal-bars"><h2>年度每股分红</h2><p class="tiny">暂无可核实的完整财年数据</p></section>';
    }
    var head = '<section class="card fiscal-bars"><div class="card-head" style="margin:0 0 6px">' +
      '<button class="fold-head" data-act="toggleFoldFiscal" aria-expanded="' + (fiscalFolded ? 'false' : 'true') + '">' +
      '<h2>年度每股分红</h2>' +
      '<span class="hint">' + steps.length + ' 年</span>' +
      '<span class="fold-caret' + (fiscalFolded ? ' folded' : '') + '">' + UI.icon('chevron', 14) + '</span>' +
      '</button></div>';
    var max = Math.max.apply(null, steps.map(function (s) { return s.perShare; }));
    var hkTax = XJ.calc.hkTaxRate(XJ.store.state, symbol);
    var hkNet = XJ.calc.hkNetFactor(XJ.store.state, symbol);
    var current = XJ.calc.yieldNow(plans, price, U.today());
    if (current !== null) current *= hkNet;
    var summary = '<p class="tiny">税前 · ' + U.esc(XJ.market.currency(symbol)) + '/股 · ' +
      steps[steps.length - 1].year + ' 财年股息率 ' + (current === null ? '—' : U.pct(current)) +
      (hkTax > 0 ? '（扣' + Math.round(hkTax * 100) + '%税）' : '') +
      (fiscalFolded ? ' · 点标题展开查看' : '') + '</p>';
    /* 连续分红年数 & 复合增长率 CAGR 徽章 */
    var consec = 1;
    for (var ci = steps.length - 1; ci > 0; ci--) {
      if (steps[ci].year - steps[ci - 1].year === 1 && steps[ci].perShare > 0 && steps[ci - 1].perShare > 0) consec++;
      else break;
    }
    var badges = '<div class="sym-div-badges">';
    badges += '<span class="sym-dbadge">连续分红 <b>' + consec + '</b> 年</span>';
    if (steps.length >= 3) {
      var lookback = Math.min(5, steps.length - 1);
      var sEnd = steps[steps.length - 1];
      var sBeg = steps[steps.length - 1 - lookback];
      var spanY = sEnd.year - sBeg.year;
      if (spanY >= 2 && sBeg.perShare > 0 && sEnd.perShare > 0) {
        var cagr = (Math.pow(sEnd.perShare / sBeg.perShare, 1 / spanY) - 1) * 100;
        if (isFinite(cagr) && Math.abs(cagr) < 200) {
          badges += '<span class="sym-dbadge' + (cagr >= 0 ? ' is-up' : ' is-dn') + '">近 ' + spanY + ' 年复合 <b>' +
            (cagr >= 0 ? '+' : '') + cagr.toFixed(1) + '%/年</b></span>';
        }
      }
    }
    badges += '</div>';
    if (fiscalFolded) return head + badges + summary + '</section>';
    return head + badges + summary +
      steps.slice().reverse().map(function (s) {
        return '<details><summary><b>' + s.year + '</b><i><em style="width:' +
          (max ? s.perShare / max * 100 : 0) + '%"></em></i><strong>' + U.money(s.perShare, 4) + '</strong></summary>' +
          plans.filter(function (p) {
            return Number(p.reportDate.slice(0, 4)) === s.year &&
              !/取消|否决|停止实施|暂缓/.test(p.assignProgress || '') &&
              !(p.amountUnknown && /预披露/.test(p.assignProgress || ''));
          }).map(function (p) {
            return '<p class="tiny">' + U.esc(p.reportType || p.reportDate) + ' · ' + U.money(p.pretaxBonusPer10 / 10, 4) +
              ' /股 · ' + U.esc(p.assignProgress || '状态待核实') + ' · 公告 ' + U.esc(p.planNoticeDate || p.noticeDate || '待补') + '</p>';
          }).join('') + '</details>';
      }).join('') + '</section>';
  }

  function range52wHtml(st, symbol, price) {
    if (!(price > 0)) return '';
    var closes = XJ.calc.yieldClosesOf ? XJ.calc.yieldClosesOf(st.state, symbol) : null;
    if (!closes || closes.length < 20) return '';
    var cutoff = new Date(Date.now() - 365 * 86400000).toISOString().slice(0, 10);
    var lo = Infinity, hi = -Infinity, cnt = 0;
    for (var i = 0; i < closes.length; i++) {
      var row = closes[i];
      if (!row || row.length < 2 || row[0] < cutoff) continue;
      var v = U.num(row[1]);
      if (v !== null && v > 0) {
        if (v < lo) lo = v;
        if (v > hi) hi = v;
        cnt++;
      }
    }
    if (cnt < 20 || !(hi > lo)) return '';
    if (price < lo) lo = price;
    if (price > hi) hi = price;
    var pct = U.clamp((price - lo) / (hi - lo) * 100, 0, 100);
    var dec = price >= 100 ? 2 : 3;
    return '<div class="sym-52w" aria-label="52周价格区间">' +
      '<div class="sym-52w-hd"><span>52周区间</span><span>当前处于 <b>' + Math.round(pct) + '%</b> 位置</span></div>' +
      '<div class="sym-52w-bar"><i style="width:' + pct.toFixed(1) + '%"></i><u style="left:' + pct.toFixed(1) + '%"></u></div>' +
      '<div class="sym-52w-ft"><span>低 ' + U.money(lo, dec) + '</span><span>高 ' + U.money(hi, dec) + '</span></div>' +
      '</div>';
  }

  function calcDrip(h, price, years) {
    var y = (years === 5 || years === 10 || years === 20) ? years : 10;
    var r = Math.min(0.25, Math.max(0, h.annualPerShare / price));
    var baseDiv = h.qty * h.annualPerShare;
    var cashTotal = baseDiv * y;
    var dripShares = h.qty * Math.pow(1 + r, y);
    var dripDiv = dripShares * h.annualPerShare;
    var gainPct = baseDiv > 0 ? (dripDiv - baseDiv) / baseDiv * 100 : 0;
    return { years: y, ratePct: r * 100, baseDiv: baseDiv, cashTotal: cashTotal, dripShares: dripShares, dripDiv: dripDiv, gainPct: gainPct };
  }

  function dripCard(symbol, st, h, price) {
    if (!h || !(h.qty > 0 && h.annualPerShare > 0 && price > 0)) return '';
    var map = (st.ui && st.ui.dripYearsMap) || {};
    var years = map[symbol] || 10;
    var d = calcDrip(h, price, years);
    var presets = [5, 10, 20];
    var ratioBar = d.dripDiv > 0 ? U.clamp(d.baseDiv / d.dripDiv * 100, 10, 95) : 50;
    return '<section class="card drip-card" data-drip-sym="' + U.esc(symbol) + '" aria-label="股息复利雪球推演">' +
      '<div class="drip-head">' +
      '<span class="drip-title">红利再投 · DRIP 复利雪球</span>' +
      '<div class="drip-seg" role="group" aria-label="推演年限">' +
      presets.map(function (yv) {
        return '<button type="button" class="' + (yv === d.years ? 'active' : '') + '" data-act="setDripYears" data-symbol="' +
          U.esc(symbol) + '" data-y="' + yv + '">' + yv + '年</button>';
      }).join('') +
      '</div></div>' +
      '<div class="drip-grid">' +
      '<div class="drip-box"><span class="k">仅领现金 · 第<em data-drip-y>' + d.years + '</em>年分红</span>' +
      '<b class="v" data-drip-base>' + U.moneySign(d.baseDiv, 0) + '</b>' +
      '<span class="s" data-drip-cash>累计现金 ' + U.moneySign(d.cashTotal, 0) + '</span></div>' +
      '<div class="drip-box is-drip"><span class="k">红利再投 · 第<em data-drip-y2>' + d.years + '</em>年分红</span>' +
      '<b class="v c-receipt" data-drip-val>' + U.moneySign(d.dripDiv, 0) + '</b>' +
      '<span class="s" data-drip-gain>年分红 +' + d.gainPct.toFixed(0) + '% · 约 ' + U.qtyText(Math.round(d.dripShares)) + ' 股</span></div>' +
      '</div>' +
      '<div class="drip-bar" aria-hidden="true">' +
      '<i class="db-base" style="width:' + ratioBar.toFixed(1) + '%"></i>' +
      '<i class="db-bonus" style="width:' + (100 - ratioBar).toFixed(1) + '%"></i></div>' +
      '<div class="tiny drip-note">按当前股价息率 ' + d.ratePct.toFixed(2) + '% 静态恒定测算（不含股价涨跌），仅作复利直觉参考。</div>' +
      '</section>';
  }

  function updateDrip(symbol, years) {
    var card = document.querySelector('.drip-card[data-drip-sym="' + symbol + '"]');
    if (!card) return;
    var st = XJ.store;
    var h = XJ.calc.holdings(st.state, st.acc()).filter(function (x) { return x.symbol === symbol; })[0];
    var quote = st.state.quoteCache[symbol];
    var price = h ? h.price : (quote ? U.num(quote.price) : null);
    if (!h || !(h.qty > 0 && h.annualPerShare > 0 && price > 0)) return;
    var d = calcDrip(h, price, Number(years));
    var ratioBar = d.dripDiv > 0 ? U.clamp(d.baseDiv / d.dripDiv * 100, 10, 95) : 50;
    var set = function (sel, txt) { var el = card.querySelector(sel); if (el) el.textContent = txt; };
    set('[data-drip-y]', String(d.years));
    set('[data-drip-y2]', String(d.years));
    set('[data-drip-base]', U.moneySign(d.baseDiv, 0));
    set('[data-drip-cash]', '累计现金 ' + U.moneySign(d.cashTotal, 0));
    set('[data-drip-val]', U.moneySign(d.dripDiv, 0));
    set('[data-drip-gain]', '年分红 +' + d.gainPct.toFixed(0) + '% · 约 ' + U.qtyText(Math.round(d.dripShares)) + ' 股');
    var b1 = card.querySelector('.db-base'), b2 = card.querySelector('.db-bonus');
    if (b1) b1.style.width = ratioBar.toFixed(1) + '%';
    if (b2) b2.style.width = (100 - ratioBar).toFixed(1) + '%';
    var btns = card.querySelectorAll('.drip-seg button');
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('active', Number(btns[i].getAttribute('data-y')) === d.years);
    }
  }

  function calcTargetYield(annualPerShare, price, targetPct) {
    var tp = Math.max(1.5, Math.min(12, Number(targetPct) || 5));
    var targetPrice = annualPerShare > 0 ? annualPerShare / (tp / 100) : null;
    var curYield = (annualPerShare > 0 && price > 0) ? annualPerShare / price * 100 : null;
    var gapPct = (targetPrice !== null && price > 0) ? (targetPrice - price) / price * 100 : null;
    return {
      targetPct: tp,
      targetPrice: targetPrice,
      curYield: curYield,
      gapPct: gapPct,
      reached: gapPct !== null && gapPct >= 0,
    };
  }

  function targetYieldData(symbol, st) {
    var acc = st.acc();
    var h = XJ.calc.holdings(st.state, acc).filter(function (x) { return x.symbol === symbol; })[0];
    var plans = XJ.calc.plansOf(st.state, symbol);
    var quote = st.state.quoteCache[symbol];
    var price = h ? h.price : (quote ? U.num(quote.price) : null);
    var hkTax = XJ.calc.hkTaxRate(st.state, symbol);
    var annual = 0;
    if (h && h.annualPerShare > 0) {
      annual = h.annualPerShare;
    } else {
      var source = XJ.market.dividendSource(symbol);
      if (source === 'cn' || source === 'hk') {
        var steps = XJ.calc.yieldFiscalSteps(plans).filter(function (s) { return s.effectiveFrom <= U.today(); });
        if (steps.length) annual = steps[steps.length - 1].perShare * XJ.calc.hkNetFactor(st.state, symbol);
      }
    }
    return { annual: annual, price: price, hkTax: hkTax };
  }

  function defaultTargetPct(annual, price) {
    if (!(annual > 0 && price > 0)) return 5;
    var cur = annual / price * 100;
    return Math.min(12, Math.max(2, Math.ceil((cur + 0.3) * 2) / 2));
  }

  function targetYieldCard(symbol, st, h, plans, price) {
    var info = targetYieldData(symbol, st);
    var annual = info.annual;
    if (!(annual > 0 && price > 0)) return '';
    var map = (st.ui && st.ui.targetYieldMap) || {};
    var targetPct = (map[symbol] !== undefined && map[symbol] !== null)
      ? Number(map[symbol])
      : defaultTargetPct(annual, price);
    var r = calcTargetYield(annual, price, targetPct);
    var curSym = XJ.market.currencySymbol ? XJ.market.currencySymbol(symbol) : '';
    var pxDec = r.targetPrice >= 100 ? 2 : 3;
    var presets = [4, 5, 6, 7, 8];
    var pillTxt = r.reached ? '已达标' : ('距买点 ' + r.gapPct.toFixed(1) + '%');
    var gapTxt = r.reached
      ? ('高于目标价 +' + r.gapPct.toFixed(1) + '%')
      : ('需回调 ' + Math.abs(r.gapPct).toFixed(1) + '%');
    return '<section class="card ty-card" data-ty-sym="' + U.esc(symbol) + '" aria-label="目标买点反算">' +
      '<div class="ty-head">' +
      '<div class="ty-title">目标买点反算</div>' +
      '<span class="ty-pill' + (r.reached ? ' is-hit' : '') + '" data-ty-pill>' + U.esc(pillTxt) + '</span>' +
      '</div>' +
      '<div class="ty-main">' +
      '<div class="ty-left">' +
      '<div class="tiny">目标买入价（税' + (info.hkTax > 0 ? '后' : '前') + '）</div>' +
      '<div class="ty-price" data-ty-price>' + U.esc(curSym) + U.money(r.targetPrice, pxDec) + '</div>' +
      '</div>' +
      '<div class="ty-right">' +
      '<div class="ty-gap' + (r.reached ? ' is-hit' : '') + '" data-ty-gap>' + U.esc(gapTxt) + '</div>' +
      '<div class="tiny">现价 ' + U.esc(curSym) + U.money(price, price >= 100 ? 2 : 3) +
      ' · 当前息率 ' + r.curYield.toFixed(2) + '%</div>' +
      '</div></div>' +
      '<div class="ty-chips" role="group" aria-label="快捷目标股息率">' +
      presets.map(function (v) {
        var on = Math.abs(r.targetPct - v) < 0.05;
        return '<button type="button" class="ty-chip' + (on ? ' active' : '') + '" data-act="setTargetYield" data-symbol="' +
          U.esc(symbol) + '" data-v="' + v + '">' + v + '%</button>';
      }).join('') +
      '</div>' +
      '<div class="ty-ctrl">' +
      '<input type="range" class="ty-range" min="1.5" max="12" step="0.1" value="' + r.targetPct.toFixed(1) +
      '" data-input="slideTargetYield" data-symbol="' + U.esc(symbol) + '" aria-label="目标股息率滑块">' +
      '<label class="ty-input-wrap">' +
      '<input type="number" class="ty-num" min="1.5" max="12" step="0.1" value="' + r.targetPct.toFixed(1) +
      '" data-input="inputTargetYield" data-symbol="' + U.esc(symbol) + '" aria-label="目标股息率数值"><span>%</span></label>' +
      '</div>' +
      (info.hkTax > 0 ? '<div class="tiny ty-note">已按港股通扣 ' + Math.round(info.hkTax * 100) + '% 股息税后的每股年分红估算</div>' : '') +
      '</section>';
  }

  function updateTargetYield(symbol, val) {
    var card = document.querySelector('.ty-card[data-ty-sym="' + symbol + '"]');
    if (!card) return;
    var info = targetYieldData(symbol, XJ.store);
    if (!(info.annual > 0 && info.price > 0)) return;
    var r = calcTargetYield(info.annual, info.price, val);
    var curSym = XJ.market.currencySymbol ? XJ.market.currencySymbol(symbol) : '';
    var pxDec = r.targetPrice >= 100 ? 2 : 3;
    var elPrice = card.querySelector('[data-ty-price]');
    var elPill = card.querySelector('[data-ty-pill]');
    var elGap = card.querySelector('[data-ty-gap]');
    var elRange = card.querySelector('.ty-range');
    var elNum = card.querySelector('.ty-num');
    if (elPrice) elPrice.textContent = curSym + U.money(r.targetPrice, pxDec);
    if (elPill) {
      elPill.textContent = r.reached ? '已达标' : ('距买点 ' + r.gapPct.toFixed(1) + '%');
      elPill.classList.toggle('is-hit', r.reached);
    }
    if (elGap) {
      elGap.textContent = r.reached
        ? ('高于目标价 +' + r.gapPct.toFixed(1) + '%')
        : ('需回调 ' + Math.abs(r.gapPct).toFixed(1) + '%');
      elGap.classList.toggle('is-hit', r.reached);
    }
    if (elRange && document.activeElement !== elRange) elRange.value = r.targetPct.toFixed(1);
    if (elNum && document.activeElement !== elNum) elNum.value = r.targetPct.toFixed(1);
    var chips = card.querySelectorAll('.ty-chip');
    for (var i = 0; i < chips.length; i++) {
      var cv = Number(chips[i].getAttribute('data-v'));
      chips[i].classList.toggle('active', Math.abs(r.targetPct - cv) < 0.05);
    }
  }

  function render() {
    var st = XJ.store;
    var symbol = st.ui.subArg;
    if (!symbol) {
      return UI.emptyState('🔍', '未指定标的', '请从持仓列表进入。',
        '<button class="ghost-btn primary" data-act="closeSubPage">返回</button>');
    }

    var acc = st.acc();
    var h = XJ.calc.holdings(st.state, acc).filter(function (x) { return x.symbol === symbol; })[0];
    var plans = XJ.calc.plansOf(st.state, symbol);
    var txs = XJ.calc.txOf(st.state, acc, symbol).slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    var recs = st.state.received.filter(function (r) {
      return r.symbol === symbol && (acc === XJ.calc.ALL || r.accountId === acc);
    }).sort(function (a, b) { return a.exDividendDate < b.exDividendDate ? 1 : -1; });

    var name = st.symbolName(symbol);
    var quote = st.state.quoteCache[symbol];
    var price = h ? h.price : (quote ? U.num(quote.price) : null);
    var html = '';

    /* 技术信号（中性文案「日线下轨 / 周线下轨」，周线优先）。
       与持仓卡片共用同一套纯函数与口径，结果每次 render 现算、不缓存。 */
    var sigObj = signalOf(symbol, price);
    var sig = sigObj ? '<span class="hc-sig ' + sigObj.cls + '">' + U.esc(sigObj.text) + '</span>' : '';

    /* 美股给口径说明；日股等无分红源的市场如实提示，并给出手工补录的出口 */
    var isUs = XJ.market.assetType(symbol) === 'us';
    if (isUs) {
      html += '<div class="warn-card"><span class="ic">' + UI.icon('info', 15) + '</span><span>' +
        '<b>美股分红口径</b>：方案自动同步自东方财富美股 F10 公开报表，' +
        U.esc(XJ.usdiv.rateNote(st.state, symbol)) + '。<br>' +
        '实施状态按【除息日推断】（数据源没有官方进度字段）；派息日为数据源给出的真实发放日。<br>' +
        '美股按季度/月度派息，没有年报预案公告日，不绘制按财年口径的股息率曲线；' +
        '预测年分红按近 12 个月（除息日归属）年化。</span></div>';
    } else if (!XJ.market.supportsDividend(symbol)) {
      html += '<div class="warn-card"><span class="ic">' + UI.icon('info', 15) + '</span><span>' +
        '<b>' + U.esc(XJ.market.kind(symbol)) + '暂无公开可用的免费分红数据源</b>，无法自动同步分红方案与派息日。<br>' +
        '可在下方「分红记录」中手工补录历史分红，系统会照常计算股价息率与分红回本进度。</span></div>';
    }

    /* ① 预测年分红 */
    if (h) {
      html += '<div class="card sym-div-hero">' +
        '<div style="display:flex;align-items:flex-start;gap:10px">' +
        '<div style="flex:1;min-width:0">' +
        '<div class="muted" style="font-size:11.5px;display:flex;align-items:center;gap:6px">预测年分红</div>' +
        '<div style="font-size:32px;font-weight:700;letter-spacing:-1px;color:var(--dividend);margin-top:5px;font-variant-numeric:tabular-nums">' +
        U.moneySign(h.predictedDividendCny) + '</div>' +
        '<div class="tiny" style="margin-top:6px;font-variant-numeric:tabular-nums">每股 ' + U.money(h.annualPerShare, 4) + ' × ' + U.qtyText(h.qty) + '股</div>' +
        '<div class="tiny" style="margin-top:2px">' + U.esc(C.planBasisLabel(h)) + '</div>' +
        '</div>' +
        '<button class="ghost-btn" data-act="openBasisEditor" data-symbol="' + U.esc(symbol) + '">口径调整</button>' +
        '</div>' +
        '</div>';
    }

    /* ② 当前市值 */
    html += '<div class="card" style="margin-bottom:12px">' +
      '<div style="display:flex;align-items:center;gap:12px">' +
      /* 非持仓标的 h 为 null，logo 只能从 symbols 档案里取 —— 先用 logoFor，再退回 h.logoUrl */
      UI.avatar(name, symbol, 44, C.logoFor(symbol) || C.logoOf(h)) +
      '<div style="flex:1;min-width:0">' +
      '<div class="row-t"><span class="nm">' + U.esc(name) + '</span>' +
      (h && h.changePct !== null && h.changePct !== undefined
        ? '<span class="chg ' + (U.direction(h.changePct) === 'flat' ? 'flat' : U.direction(h.changePct)) + '" data-anim="A">' + U.signPct(h.changePct) + '</span>' : '') +
      '</div>' +
      '<div class="row-s"><button type="button" class="sym-code-copy" data-act="copySymbolCode" data-code="' +
      U.esc(XJ.market.displayCode(symbol)) + '" title="点击复制股票代码">' +
      U.esc(XJ.market.displayCode(symbol)) + UI.icon('copy', 11) + '</button>' + sig + '</div>' +
      '</div>' +
      '<div style="text-align:right">' +
      '<div class="row-v ' + U.dirClass(h ? h.changePct : null) + '" data-anim="S">' +
      (price === null ? '—' : U.money(price, price >= 100 ? 2 : 3)) + '</div>' +
      '<div class="row-v2" data-anim="S">' + U.esc(XJ.market.currency(symbol)) + '</div>' +
      '</div></div>';

    if (h) {
      html += '<div class="hc-grid">' +
        '<div class="hc-cell" data-anim="B"><div class="k">当前市值</div><div class="v">' + U.moneySign(h.marketValueCny) + '</div></div>' +
        '<div class="hc-cell" data-anim="B"><div class="k">收盘价 × 股数</div><div class="v">' +
        (price === null ? '—' : U.money(price) + ' × ' + U.qtyText(h.qty)) + '</div></div>' +
        '</div>';
    } else {
      html += '<div class="tiny" style="margin-top:10px">当前账户下没有该标的的持仓。</div>';
    }
    html += range52wHtml(st, symbol, price);
    html += '</div>';

    /* ★ 目标买点反算器（目标股息率 ↔ 目标买入价）+ DRIP 复利雪球 + 股息率曲线 */
    html += targetYieldCard(symbol, st, h, plans, price);
    html += dripCard(symbol, st, h, price);
    html += fiscalBars(symbol, plans, price);
    html += yieldCard(symbol, plans, st, h);
    html += valuationCard(symbol, st, h);

    if (h) {
      /* ③④⑤ 双息率 */
      var hkTaxNote = h.hkTaxRate > 0 ? '（已扣 ' + Math.round(h.hkTaxRate * 100) + '% 港股通股息税）' : '';
      html += '<div class="hc-grid" style="margin:0 0 12px;padding:0">' +
        '<div class="card" style="margin:0;padding:12px 14px">' +
        '<div class="tiny">成本息率' + C.qmark('每股年分红 ÷ 持仓成本 = ' + U.money(h.annualPerShare, 4) + ' ÷ ' + U.money(h.avgCost, 4) + hkTaxNote) + '</div>' +
        '<div style="font-size:22px;font-weight:730;color:var(--dividend);margin-top:3px">' +
        (h.costYield === null ? '已回本' : U.pct(h.costYield)) + '</div>' +
        '<div class="tiny">成本 ' + U.money(h.avgCost, 4) + '</div></div>' +
        '<div class="card" style="margin:0;padding:12px 14px">' +
        '<div class="tiny">股价息率' + C.qmark('每股年分红 ÷ 最新收盘价' + hkTaxNote) + '</div>' +
        '<div style="font-size:22px;font-weight:730;color:var(--dividend);margin-top:3px">' +
        (h.dividendYield === null ? '—' : U.pct(h.dividendYield)) + '</div>' +
        '<div class="tiny">基于收盘价 ' + (price === null ? '—' : U.money(price)) + '</div></div>' +
        '</div>';

      /* ⑥⑦ 持仓明细：数量与成本可直接改（改的是流水，见下方说明） */
      html += '<div class="card" style="margin-bottom:12px">' +
        '<div class="card-head"><h2>持仓明细</h2><div class="spacer"></div>' +
        '<span class="hint">点带笔的数值可修改</span></div>' +
        '<button class="kv-edit" data-act="editQty" data-symbol="' + U.esc(symbol) + '">' +
        '<span class="k">持仓数量</span>' +
        '<span class="v">' + U.qtyText(h.qty) + ' 股<span class="pen">' + UI.icon('edit', 13, 1.9) + '</span></span></button>' +
        '<button class="kv-edit" data-act="editCost" data-symbol="' + U.esc(symbol) + '">' +
        '<span class="k">当前成本' + C.qmark('成本口径：' + C.costMethodLabel(h.costMethod)) + '</span>' +
        '<span class="v">' + U.money(h.avgCost, 4) +
        ' <span class="pill div">' + C.costMethodLabel(h.costMethod) + '</span>' +
        '<span class="pen">' + UI.icon('edit', 13, 1.9) + '</span></span></button>' +
        '<div class="kv"><span class="k">已实现盈亏' + C.qmark('由卖出价格与卖出时点的加权成本共同决定，所以不可直接编辑') + '</span>' +
        '<span class="v ' + (h.costMethod === 'weighted' ? U.dirClass(h.realizedCny) : 'muted') + '">' +
        (h.costMethod === 'weighted' ? U.signMoney(h.realizedCny) : '摊薄口径下不适用') + '</span></div>' +
        '<div class="kv"><span class="k">持股天数' + C.qmark('自首笔买入日起算') + '</span>' +
        '<span class="v">' + h.holdDays + ' 天' + (h.holdSince ? '（' + U.esc(h.holdSince) + ' 起）' : '') + '</span></div>' +
        '<div class="kv"><span class="k">累计登记分红</span><span class="v c-div c-receipt" data-anim="A">' + U.moneySign(h.receivedTotalCny) + '</span></div>' +
        (h.costMethod === 'dividendDiluted'
          ? (h.receivedTotalCny > 0
            ? '<div class="note-line" style="margin-top:8px">' + UI.icon('check', 13) +
              /* 这一句讲的是「每股成本被摊薄了多少」，而每股成本是**原币**（港股就是港元），
                 所以金额也用原币并标出币种符号，否则 ¥ 总额配 HK$ 每股会自相矛盾。 */
              '<span>已用累计分红 <b class="c-div c-receipt">' + U.esc(h.curSymbol) + U.money(h.receivedTotal, 0) +
              '</b> 摊薄成本（每股摊薄 ' + U.esc(h.curSymbol) + U.money(h.receivedTotal / (h.qty || 1), 4) +
              '）—— 分红到账后成本自动下降，无需手工改。</span></div>'
            : '<div class="note-line" style="margin-top:8px">' + UI.icon('info', 13) +
              '<span>当前口径是「分红摊薄」，但该标的还没有已到账的分红记录，所以成本尚未下降；' +
              '分红到账后会自动摊薄（A股按除权除息日、基金与港股按数据源给出的派息日）。</span></div>')
          : '') +
        '<div class="note-line" style="margin-top:8px">' + UI.icon('info', 13) +
        '<span>持仓由交易流水推导，因此改动会落成一笔记录：改数量补一笔买入/卖出，改成本补一笔「成本调整」，都可以在下方交易明细里删除。</span></div>' +
        '</div>';

    /* ⑧ 交易明细（可伸缩；点击任意一行可编辑）
     * 另外把该标的的**分红到账**以只读行并入，这样「分红摊薄成本」是怎么降下来的能直接看到
     * （同花顺的交易流水也是这么呈现的）。分红只是展示，真正的计算仍走 received 记录，
     * 因此不会与分红记录重复计数。 */
    /* 金额列按账户原币显示（美股 $、其它 ¥）；下方「分红记录」卡片才按汇率折人民币 */
    var divRows = recs.map(function (r) {
      return { kind: 'div', date: r.exDividendDate, amount: U.n0(r.amount), perShare: U.n0(r.perShareAmount),
               qty: U.n0(r.qtyAtRecord), source: r.source };
    });
    var txFolded = XJ.store.folded('foldTx');   // 默认折叠（util.FOLD.collapsed）
    html += '<div class="card flush" style="margin-bottom:12px">';
    html += '<div style="padding:14px 16px 8px"><div class="card-head" style="margin:0">' +
      '<button class="fold-head" data-act="toggleFoldTx">' +
      '<h2>交易明细</h2>' +
      '<span class="hint">' + txs.length + ' 笔' + (divRows.length ? ' + 分红 ' + divRows.length + ' 笔' : '') + '</span>' +
      '<span class="fold-caret' + (txFolded ? ' folded' : '') + '">' + UI.icon('chevron', 14) + '</span>' +
      '</button>' +
      '<div class="spacer"></div>' +
      '<button class="ghost-btn" data-act="addTxFor" data-symbol="' + U.esc(symbol) + '">+ 添加</button></div>' +
      '<div class="tiny" style="margin-top:2px">点击任意一行即可编辑；送股/转增用 0 元买入记录即可（股数增加而总成本不变）' +
      (XJ.usdiv.isUs(symbol) ? '；美股金额按 USD 原币显示（$），下方「分红记录」按实时汇率折人民币' : '') + '</div>' +
      '</div>';
    if (!txs.length && !divRows.length) {
      html += '<div style="padding:0 16px 16px" class="tiny">暂无交易记录。</div>';
    } else if (txFolded) {
      html += '<div class="fold-hint">已收起，共 ' + txs.length + ' 笔' +
        (divRows.length ? ' 交易 + ' + divRows.length + ' 笔分红摊薄' : '') + ' · 点标题展开查看</div>';
    } else {
      html += '<div class="table-wrap"><table class="tbl"><thead><tr>' +
        '<th>日期</th><th>方向</th><th>数量</th><th>价格</th><th>金额</th><th></th></tr></thead><tbody>';
      var combined = txs.map(function (t) { return { kind: 'tx', t: t, date: t.date }; })
        .concat(divRows)
        .sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
      combined.forEach(function (row) {
        if (row.kind === 'div') {
          html += '<tr class="tx-row tx-div" title="分红到账自动摊薄成本（只读；手工补录的分红可在下方「分红记录」里删除）">' +
            '<td>' + U.esc(row.date) + '</td>' +
            '<td><span class="pill div">分红摊薄</span></td>' +
            '<td><span class="muted">—</span></td>' +
            '<td>' + (row.perShare > 0 ? U.money(row.perShare, 4) : '<span class="muted">—</span>') + '</td>' +
            '<td class="c-div">' + txMoney(symbol, row.amount) + '</td>' +
            '<td class="tx-edit">' + (row.source === 'AUTO' ? '<span class="tiny">自动</span>' : '<span class="tiny">手动</span>') + '</td>' +
            '</tr>';
          return;
        }
        var t = row.t;
        var isAdj = t.action === 'ADJUST';
        var amt = isAdj ? U.n0(t.amount) : U.n0(t.quantity) * U.n0(t.price);
        var dirPill = isAdj
          ? '<span class="pill div">成本调整</span>'
          : '<span class="pill ' + (t.action === 'BUY' ? 'up' : 'down') + '">' +
            (t.action === 'BUY' ? (U.n0(t.price) === 0 ? '送股' : '买入') : '卖出') + '</span>';
        html += '<tr class="tx-row" data-act="editTx" data-id="' + U.esc(t.txId) + '" title="点击编辑这笔记录">' +
          '<td>' + U.esc(t.date) + '</td>' +
          '<td>' + dirPill + '</td>' +
          '<td>' + (isAdj ? '<span class="muted">—</span>' : U.qtyText(t.quantity)) + '</td>' +
          '<td>' + (isAdj ? '<span class="muted">—</span>' : U.money(t.price, 4)) + '</td>' +
          '<td class="' + (isAdj ? U.dirClass(amt) : '') + '">' + txSignMoney(symbol, amt) + '</td>' +
          '<td class="tx-edit">' + UI.icon('edit', 13) + '</td>' +
          '</tr>';
      });
      html += '</tbody></table></div>';
    }
    html += '</div>';

      /* ⑨ 分红回本进度 */
      html += '<div class="card" style="margin-bottom:12px">' +
        '<div class="card-head" style="margin-bottom:10px"><h2>分红回本进度</h2><div class="spacer"></div>' +
        '<span class="hint">' + (h.costRecovered ? '已标记回本' : U.pct(h.recoveryPct, 1)) + '</span></div>' +
        '<div class="bar' + (h.recoveryPct >= 100 ? ' green' : '') + '"><i style="width:' +
        U.clamp(h.recoveryPct, 0, 100).toFixed(1) + '%"></i></div>' +
        '<div class="recover-grid">' +
        '<div class="rc"><div class="k">净投入</div><div class="v" data-anim="A">' + U.moneySign(h.netInvestedCny, 0) + '</div></div>' +
        '<div class="rc accent"><div class="k">登记分红</div><div class="v" data-anim="A">' + U.moneySign(h.receivedTotalCny, 0) + '</div></div>' +
        '<div class="rc"><div class="k">剩余待回收</div><div class="v" data-anim="A">' + U.moneySign(h.remainingCny, 0) + '</div></div>' +
        '</div>' +
        '<div class="kv" style="margin-top:6px"><span class="k">预计回本</span><span class="v" data-anim="A">' +
        (h.remainingCny <= 0 ? '已回本' : (h.expectedYears === null ? '—' : h.expectedYears.toFixed(1) + ' 年')) +
        '</span></div>' +
        '<div class="note-line" style="margin-top:8px">' + UI.icon('info', 13) +
        '<span>净投入 = 累计买入 − 累计卖出（卖出回款也算收回本金）；剩余待回收 ÷ 当前年分红 = 预计回本年。</span></div>' +
        '</div>';
    }

    /* ⑩ 分红档案（可折叠） */
    html += '<div class="card flush" style="margin-bottom:12px">';
    var planFolded = XJ.store.folded('foldPlans');   // 默认折叠（util.FOLD.collapsed）
    html += '<div style="padding:14px 16px 8px"><div class="card-head" style="margin:0">' +
      '<button class="fold-head" data-act="toggleFoldPlans">' +
      '<h2>分红档案</h2>' +
      '<span class="hint">' + plans.length + ' 条</span>' +
      '<span class="fold-caret' + (planFolded ? ' folded' : '') + '">' + UI.icon('chevron', 14) + '</span>' +
      '</button>' +
      '<div class="spacer"></div>' +
      '<button class="ghost-btn" data-act="openBasisEditor" data-symbol="' + U.esc(symbol) + '">口径</button></div></div>';
    if (!plans.length) {
      html += '<div style="padding:0 16px 16px" class="tiny">' +
        (st.ui.symLoading === symbol ? '正在同步分红数据…' : '暂无分红数据，点下方「同步该标的数据」获取。') +
        '</div>';
    } else if (planFolded) {
      html += '<div style="padding:0 16px 14px" class="tiny">已收起，共 ' + plans.length +
        ' 条方案与预案 · 点标题展开查看</div>';
    } else {
      html += '<div class="table-wrap"><table class="tbl"><thead><tr>' +
        '<th>报告期</th><th>方案</th><th>股权登记日</th><th>除权除息日</th><th>状态</th></tr></thead><tbody>';
      plans.forEach(function (p) {
        var pl = C.progressLabel(p);
        html += '<tr>' +
          '<td>' + U.esc(p.reportDate) + '<div class="tiny">' + U.esc(p.reportType) + '</div></td>' +
          '<td style="text-align:left">' + U.esc(p.implPlanProfile || ('10派' + U.money(p.pretaxBonusPer10, 4) + '元')) + '</td>' +
          '<td>' + (p.equityRecordDate || '<span class="muted">—</span>') + '</td>' +
          '<td>' + (p.exDividendDate || '<span class="muted">—</span>') + '</td>' +
          '<td><span class="pill ' + pl.cls + '">' + U.esc(pl.text) + '</span></td>' +
          '</tr>';
      });
      html += '</tbody></table></div>';
    }
    html += '</div>';

    /* ⑪ 分红记录（可折叠） */
    html += '<div class="card flush" style="margin-bottom:12px">';
    var recFolded = XJ.store.folded('foldRecs');
    html += '<div style="padding:14px 16px 8px"><div class="card-head" style="margin:0">' +
      '<button class="fold-head" data-act="toggleFoldRecs" aria-expanded="' + (recFolded ? 'false' : 'true') + '">' +
      '<h2>分红记录</h2>' +
      '<span class="hint">' + recs.length + ' 笔</span>' +
      '<span class="fold-caret' + (recFolded ? ' folded' : '') + '">' + UI.icon('chevron', 14) + '</span>' +
      '</button>' +
      '<div class="spacer"></div><span class="hint">累计 <b class="c-receipt">' +
      XJ.calc.dividendAmountText(XJ.calc.dividendAmounts(st.state, recs, true)) + '</b></span>' +
      '<button class="ghost-btn" data-act="openReceiveEditor" data-symbol="' + U.esc(symbol) + '">+ 添加</button></div>' +
      (XJ.usdiv.isUs(symbol) ? '<div class="tiny" style="padding:0 16px 8px">' + U.esc(XJ.usdiv.rateNote(st.state, symbol)) + '</div>' : '') +
      '</div>';
    if (!recs.length) {
      html += '<div style="padding:0 16px 16px" class="tiny">还没有分红记录。公告派息日后生成待核对估算，并不代表券商已入账；实收记录可手动补录。</div>';
    } else if (recFolded) {
      html += '<div style="padding:0 16px 14px" class="tiny">已收起，共 ' + recs.length + ' 笔分红记录 · 点标题展开查看</div>';
    } else {
      var recHkTax = XJ.calc.hkTaxRate(st.state, symbol);
      var recHkPct = recHkTax > 0 ? Math.round(recHkTax * 100) : 0;
      html += '<div class="table-wrap"><table class="tbl"><thead><tr>' +
        '<th>到账日</th><th>每股(' + (recHkPct ? '税后' : '税前') + ')</th><th>数量</th><th>金额</th></tr></thead><tbody>';
      recs.forEach(function (r) {
        var plan = st.state.plans[r.planId];
        var needsReview = XJ.calc.autoDividendNeedsReview(st.state, r);
        var dates = plan ? [['登记', plan.equityRecordDate], ['除息', plan.exDividendDate], ['公告派息', plan.payoutDate]]
          .filter(function (d) { return d[1]; }).map(function (d) { return U.esc(d[0] + ' ' + d[1]); }).join('<br>') : '';
        html += '<tr><td>' + U.esc(r.exDividendDate) + '<div class="tiny">' +
          (needsReview ? '待核对' : (r.source === 'AUTO' ? (recHkPct ? '待核对 · 扣 ' + recHkPct + '% 税估算' : '待核对 · 公告税前估算') : '手动登记')) +
          (dates ? '<br>' + dates : '') + '</div></td>' +
          '<td>' + (r.perShareAmount > 0 ? U.money(r.perShareAmount, 4) : '<span class="muted">—</span>') + '</td>' +
          '<td>' + (r.qtyAtRecord > 0 ? U.qtyText(r.qtyAtRecord) : '<span class="muted">—</span>') + '</td>' +
          '<td class="c-div c-receipt">' + U.esc(XJ.market.currency(symbol)) + ' ' + U.money(r.amount) +
          '<div class="tiny c-receipt">' + XJ.usdiv.moneyText(st.state, symbol, r.amount, undefined, r.exDividendDate) + '</div>' +
          '<button class="ghost-btn" data-act="openReceiveEditor" data-symbol="' + U.esc(symbol) + '" data-id="' + U.esc(r.recId) + '">核对</button>' +
          (r.source === 'MANUAL'
            ? '<div><button class="tiny" style="color:var(--up);margin-top:2px" data-act="deleteReceive" data-id="' +
            U.esc(r.recId) + '">删除</button></div>'
            : '') +
          '</td></tr>';
      });
      html += '</tbody></table></div>';
    }
    html += '</div>';

    /* ⑫ 操作 */
    var wlCnt = st.wlGroupsOf ? st.wlGroupsOf(symbol).length : (st.wlHas && st.wlHas(symbol) ? 1 : 0);
    html += '<button class="btn-block" data-act="addTxFor" data-symbol="' + U.esc(symbol) + '">记一笔交易</button>';
    html += '<button class="btn-block ghost" data-act="wlStar" data-sym="' + U.esc(symbol) + '" data-name="' + U.esc(name) + '">' +
      (wlCnt ? '自选分组（已加入 ' + wlCnt + ' 个）' : '加入自选分组') + '</button>';
    html += '<button class="btn-block ghost" data-act="openPositionEditor" data-symbol="' + U.esc(symbol) + '">⚙ 编辑持仓</button>';
    html += '<button class="btn-block ghost" data-act="refreshOne" data-symbol="' + U.esc(symbol) + '">同步该标的数据</button>';

    return html;
  }

  return { render: render, updateTargetYield: updateTargetYield, updateDrip: updateDrip };
})();

