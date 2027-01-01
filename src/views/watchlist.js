/* ==================== 视图：自选（六 Tab 二期） ====================
 * 顶栏（图三 + 需求 6）：左 = 指数卡（点卡片弹 8 指数 chips 切换），右 = 搜索框（进搜索子页）。
 * 分组行（图二）：全部 / 持仓（虚拟组）+ 自定义组 + 三条杠（分组弹层）。
 * 列表行：官方 Logo + 名称/代码 + 当日分时迷你曲线（懒加载 5 分钟缓存）+
 *         实底色块白字价格 + 涨跌额/涨跌%（涨红跌绿）。
 * 行情 / 分时走模块级 memo（TTL 缓存，不落盘、不进同步）；自选数据本身走 store 的
 * wgrp/witem（跨设备同步）。
 */
XJ.views.watchlist = (function () {
  var U = XJ.util, UI = XJ.ui, C = XJ.views.common;

  /* ---------------- 指数（图三） ---------------- */
  var WL_INDEXES = [
    { key: 'sh000001', name: '上证指数' },
    { key: 'sz399001', name: '深证成指' },
    { key: 'sz399006', name: '创业板指' },
    { key: 'sh000300', name: '沪深300' },
    { key: 'hkHSI', name: '恒生指数' },
    { key: 'hkHSTECH', name: '恒生科技' },
    { key: 'usDJI', name: '道琼斯' },
    { key: 'usIXIC', name: '纳斯达克' },
  ];
  var IDX_TTL = 60000;
  var idxMemo = { at: 0, quotes: {} };
  var idxPending = false;

  function ensureIndexQuotes() {
    if (idxPending || Date.now() - idxMemo.at < IDX_TTL) return;
    idxPending = true;
    XJ.fetcher.fetchQuotes(WL_INDEXES.map(function (i) { return i.key; })).then(function (qs) {
      idxPending = false;
      var got = 0;
      Object.keys(qs || {}).forEach(function (k) {
        if (qs[k]) { idxMemo.quotes[k] = qs[k]; got++; }
      });
      if (got) { idxMemo.at = Date.now(); XJ.store.setUI({ wlTick: Date.now() }); }
    }).catch(function () { idxPending = false; });
  }

  /* ---------------- 自选行情（价格徽章） ---------------- */
  var PX_TTL = 60000;
  var pxMemo = { at: 0, quotes: {} };
  var pxPending = false;

  function ensurePxQuotes(syms, force) {
    var want = force ? syms.slice() : syms.filter(function (s) {
      return !(pxMemo.quotes[s] && Date.now() - pxMemo.at < PX_TTL);
    });
    if (pxPending || !want.length) return;
    pxPending = true;
    XJ.fetcher.fetchQuotes(want).then(function (qs) {
      pxPending = false;
      var got = 0;
      Object.keys(qs || {}).forEach(function (k) {
        if (qs[k]) { pxMemo.quotes[k] = qs[k]; got++; }
      });
      if (got) {
        pxMemo.at = Date.now();
        /* 合并进 quoteCache：个股档案页（无持仓自选标的）直接读它拿价格/名称 */
        try { XJ.store.mergeQuotes(qs); } catch (e) { /* 忽略 */ }
        /* 整页重渲染 → 每行的「息 / 分位」用新价立刻重算（这就是「实时变动」的实现点） */
        XJ.store.setUI({ wlTick: Date.now() });
      }
    }).catch(function () { pxPending = false; });
  }

  /* ---------------- 股息率分位（A股 / 港股） ----------------
   * 用户定调：自选里 ETF / 美股 / 日股 / 场外一律不显示、也不请求。
   * 数据（分红方案 + 十年日线）由 app.ensurePctData 串行补齐；进视口才发起。
   * 现价一跳，这里重算 → 分位实时变动。 */
  function pctWinOf(st) {
    var w = U.num(st.state.settings && st.state.settings.yieldPctWin);
    return XJ.calc.YIELD_PCT_WINDOWS.indexOf(w) >= 0 ? w : XJ.calc.YIELD_PCT_DEFAULT;
  }

  /** 参考价：实时价优先；拿不到（休市 / 行情未回 / 断网）退回上一交易日收盘价 ——
   *  休市时息率与分位照常显示，口径 = 「按上一次交易日价格」（yieldPercentile 自身的
   *  onClose 兜底与这里同值，两条路殊途同归）。 */
  function refPriceOf(st, sym) {
    var q = quoteOf(sym);
    if (q && q.price != null && q.price > 0) return q.price;
    var closes = XJ.calc.yieldClosesOf ? XJ.calc.yieldClosesOf(st.state, sym) : null;
    if (closes && closes.length) {
      for (var i = closes.length - 1; i >= 0; i--) {
        var c = U.num(closes[i] && closes[i][1]);
        if (c !== null && c > 0) return c;
      }
    }
    return null;
  }

  /** 行内「息 / 分位」的取值上下文：显示与排序共用这一份，口径不会分叉 */
  function sortCtx(st) {
    return {
      state: st.state,
      win: pctWinOf(st),
      price: function (sym) { return refPriceOf(st, sym); },
    };
  }

  function yieldInner(st, sym) {
    if (!XJ.market.supportsWatchlistYield(sym)) return '';
    var plans = XJ.calc.plansOf(st.state, sym) || [];
    if (!plans.length) return '';
    var price = refPriceOf(st, sym);
    var out = '';
    var y = XJ.calc.yieldNow(plans, price, U.today());
    if (y !== null) {
      if (XJ.market.assetType(sym) === 'hk') {
        var tax = XJ.market.hkTaxRateOf(sym, st.state.symbols && st.state.symbols[sym]);
        var afterTax = y * (1 - tax);
        out += '<em class="wl-yld-t" title="港股通扣 ' + Math.round(tax * 100) +
          '% 股息税后实际股息率（税前 ' + U.pct(y) + '）">息 ' + U.pct(afterTax) + '</em>';
      } else {
        out += '<em class="wl-yld-t">息 ' + U.pct(y) + '</em>';
      }
    }
    var closes = XJ.calc.yieldClosesOf(st.state, sym);
    var w = pctWinOf(st);
    if (closes && closes.length >= 2) {
      var r = XJ.calc.yieldPercentile(plans, closes, { years: w, today: U.today(), price: price });
      if (r && r.insufficient) {
        /* 次新股/上市不足半年的样本太少：明确写出来，别让用户以为是坏了 */
        out += '<u class="wl-pct lo" title="近 ' + w + ' 年只有 ' + r.days +
          ' 个交易日（不足 120 天），样本还不够算分位">样本不足</u>';
      } else if (r) {
        var v = Math.round(r.pct);
        out += '<u class="wl-pct' + (v >= 80 ? ' hi' : (v <= 20 ? ' lo' : '')) + '"' +
          ' title="股息率分位：按本财年派现（含预案）÷ 实时价，高于近 ' + w + ' 年 ' +
          v + '% 的交易日">分位 ' + v + '</u>';
      }
    }
    return out;
  }

  function yieldHtmlOf(st, sym) {
    if (!XJ.market.supportsWatchlistYield(sym)) return '';
    return '<i class="wl-yld" data-yld="' + U.esc(sym) + '">' + yieldInner(st, sym) + '</i>';
  }

  /** 星体下方 badge 文案（排序激活时每颗星标当前指标值）：
   *  listHtml 渲染与 fillGxBadge 回填共用这一份，文案与置灰口径不会分叉。 */
  function badgeTextOf(field, m) {
    if (field === 'pct') {
      return (m && m.pct !== null && m.pct !== undefined)
        ? { text: '分位 ' + Math.round(m.pct), dim: false }
        : { text: '—', dim: true };
    }
    if (field === 'yld') {
      return (m && m.yld !== null && m.yld !== undefined)
        ? { text: '息 ' + U.pct(m.yld), dim: false }
        : { text: '—', dim: true };
    }
    return null;
  }

  /** 数据到齐后就地填（app.ensurePctData 完成后调用，不整页重绘）：
   *  ① 列表行的「息 / 分位」；② 星系视图星体下方的 badge —— 分位 / 息率数据晚到时，
   *  把「—」就地补成数值（A 方案：只改文字，星体位置与大小不动，不重排，滚动不跳）。 */
  function fillYield(sym) {
    var st = XJ.store;
    var nodes = document.querySelectorAll('.wl-yld[data-yld="' + sym + '"]');
    if (nodes.length) {
      var html = yieldInner(st, sym);
      for (var i = 0; i < nodes.length; i++) nodes[i].innerHTML = html;
    }
    fillGxBadge(st, sym);
  }

  /** 星系 badge 就地回填：只更新已有 .gx-badge 的文字与置灰态，不触发任何布局变化 */
  function fillGxBadge(st, sym) {
    var badges = document.querySelectorAll('.gx-node[data-sym="' + sym + '"] .gx-badge');
    if (!badges.length) return;
    var s = XJ.wlSort.stateOf(st.ui.wlGroup || 'all');
    if (!s.field) return;                       // 排序未激活时渲染层本就不产 badge
    var b = badgeTextOf(s.field, XJ.wlSort.metricsOf(sortCtx(st), sym));
    if (!b) return;
    for (var i = 0; i < badges.length; i++) {
      if (badges[i].textContent !== b.text) badges[i].textContent = b.text;
      badges[i].classList.toggle('is-dim', !!b.dim);
    }
  }

  /* ---------------- 30 秒实时节拍（只在自选页、只在开市时） ----------------
   * 持仓标的由全局 refreshAll（60s）负责，这里只刷「非持仓的自选 A股 / 港股」，
   * 避免同一只票被两套节拍各请求一次。页面隐藏 / 切走 Tab / 全市场休市 → 不发请求。 */
  var LIVE_MS = 30000;
  var liveSyms = [];

  function liveTick() {
    var st = XJ.store;
    if (st.ui.tab !== 'watchlist' || st.ui.subPage) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    if (!liveSyms.length) return;
    var open = liveSyms.filter(function (s) {
      try { return XJ.market.sessionOpen(s); } catch (e) { return false; }
    });
    if (!open.length) return;
    ensurePxQuotes(open, true);
  }
  if (typeof setInterval !== 'undefined') setInterval(liveTick, LIVE_MS);

  /* ---------------- 当日分时迷你曲线（懒加载 · 5 分钟缓存） ----------------
   * 占位节点 .wl-spark[data-pending="1"] 由 bind() 里的 IntersectionObserver 监听，
   * 进入视口才逐只拉分时（美股走东财 trends，A股/港股走腾讯 minute，见 fetcher）。
   * 拉完直接写 memo + 就地填 DOM —— 不触发整页重绘，滚动不跳。 */
  var SPARK_TTL = 300000;
  var sparkMemo = {};         // sym -> { at, svg }
  var sparkPending = {};      // sym -> true（请求去重）
  var sparkObserver = null;

  function sparkOf(sym) {
    var hit = sparkMemo[sym];
    if (hit && Date.now() - hit.at < SPARK_TTL) return hit.svg;
    return null;
  }

  function buildSparkSvg(points, prevClose) {
    if (!points || points.length < 2) return '';
    var w = 64, h = 24, pad = 1;
    var lo = Infinity, hi = -Infinity;
    points.forEach(function (p) {
      if (p.p < lo) lo = p.p;
      if (p.p > hi) hi = p.p;
    });
    if (prevClose) { if (prevClose < lo) lo = prevClose; if (prevClose > hi) hi = prevClose; }
    if (!isFinite(lo) || hi - lo < 1e-9) { hi = lo + 1; lo -= 1; }
    var span = hi - lo;
    var step = (w - pad * 2) / (points.length - 1);
    var pts = points.map(function (p, i) {
      var x = (pad + i * step).toFixed(1);
      var y = (pad + (hi - p.p) / span * (h - pad * 2)).toFixed(1);
      return x + ',' + y;
    });
    var last = points[points.length - 1].p;
    var up = prevClose ? last >= prevClose : true;
    var color = up ? 'var(--up)' : 'var(--down)';
    var baseLine = '';
    if (prevClose && prevClose >= lo && prevClose <= hi) {
      var by = (pad + (hi - prevClose) / span * (h - pad * 2)).toFixed(1);
      baseLine = '<line x1="' + pad + '" y1="' + by + '" x2="' + (w - pad) + '" y2="' + by +
        '" stroke="var(--text-3)" stroke-width=".6" stroke-dasharray="2 2" opacity=".55"/>';
    }
    return '<svg viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h +
      '" fill="none" aria-hidden="true">' + baseLine +
      '<polyline points="' + pts.join(' ') + '" stroke="' + color + '" stroke-width="1.2" ' +
      'stroke-linejoin="round" stroke-linecap="round" fill="none"/></svg>';
  }

  function loadSpark(sym, prevClose) {
    if (sparkPending[sym] || sparkMemo[sym]) return;
    sparkPending[sym] = true;
    XJ.fetcher.fetchMinutes([sym]).then(function (map) {
      delete sparkPending[sym];
      var m = map && map[sym];
      if (!m || !m.points || m.points.length < 2) { sparkMemo[sym] = { at: Date.now(), svg: '' }; return; }
      var svg = buildSparkSvg(m.points, prevClose);
      sparkMemo[sym] = { at: Date.now(), svg: svg };
      /* 就地填充（不整页重绘，滚动不跳） */
      var el = document.querySelector('.wl-spark[data-spark="' + sym + '"]');
      if (el) { el.innerHTML = svg; el.removeAttribute('data-pending'); }
    }).catch(function () { delete sparkPending[sym]; });
  }

  /** 视图渲染后钩子（app.render 调用）：懒加载 spark + 分位数据 */
  function bind() {
    bindSpark();
    bindYield();
    ensureRowLogos();
  }

  function unbind() {
    if (sparkObserver) { sparkObserver.disconnect(); sparkObserver = null; }
    if (yieldObserver) { yieldObserver.disconnect(); yieldObserver = null; }
  }

  /**
   * 自选行的公司图标：老条目（加自选时还没有解析入口）档案里没有 logoUrl，一直停在中文简称头像。
   * 进页面补一次 —— ensureLogosFor 内部按 logoStale 去重（当天试过/已拿到就不重复拉），
   * 拿到后自己 commitNow 重绘，头像就换成官方标识了。
   */
  function ensureRowLogos() {
    if (!XJ.app || !XJ.app.ensureLogosFor) return;
    var syms = Array.prototype.slice.call(document.querySelectorAll('.gx-node[data-sym], .wl-row[data-sym]'))
      .map(function (el) { return el.getAttribute('data-sym'); })
      .filter(Boolean);
    if (!syms.length) return;
    XJ.app.ensureLogosFor(syms);
  }

  function bindSpark() {
    if (sparkObserver) sparkObserver.disconnect();
    var spots = Array.prototype.slice.call(document.querySelectorAll('.wl-spark[data-pending="1"]'));
    if (!spots.length) return;
    if (typeof IntersectionObserver === 'undefined') {
      spots.forEach(function (el) {
        var s0 = el.getAttribute('data-spark');
        var q0 = quoteOf(s0);
        loadSpark(s0, q0 && q0.prevClose != null ? q0.prevClose : null);
      });
      return;
    }
    sparkObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var sym = en.target.getAttribute('data-spark');
        sparkObserver.unobserve(en.target);
        var q = quoteOf(sym);
        loadSpark(sym, q && q.prevClose != null ? q.prevClose : null);
      });
    }, { rootMargin: '40px' });
    spots.forEach(function (el) { sparkObserver.observe(el); });
  }

  /* 分位数据懒加载：观察进视口的 .wl-row（内含 .wl-yld，避免空 <i> 0×0 永不触发 IO）。
     数据到齐后 app.ensurePctData 调 fillYield 就地填，不整页重绘。 */
  var yieldObserver = null;
  function bindYield() {
    if (yieldObserver) { yieldObserver.disconnect(); yieldObserver = null; }
    var spots = Array.prototype.slice.call(document.querySelectorAll('.gx-node[data-sym], .wl-yld[data-yld]'))
      .map(function (el) { return el.closest('.wl-row') || el; });
    if (!spots.length) return;
    var ask = function (el) {
      var y = el.matches('.wl-yld[data-yld]') ? el : el.querySelector('.wl-yld[data-yld]');
      var sym = (y && y.getAttribute('data-yld')) || el.getAttribute('data-sym');
      if (sym && XJ.app && XJ.app.ensurePctData) XJ.app.ensurePctData(sym);
    };
    if (typeof IntersectionObserver === 'undefined') { spots.forEach(ask); return; }
    yieldObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        yieldObserver.unobserve(en.target);
        ask(en.target);
      });
    }, { rootMargin: '240px' });
    spots.forEach(function (el) { yieldObserver.observe(el); });
  }

  /* ---------------- 渲染 ---------------- */

  function quoteOf(sym) {
    return XJ.store.state.quoteCache[sym] || pxMemo.quotes[sym] || null;
  }

  function indexBar(st) {
    var cur = st.ui.wlIndex || WL_INDEXES[0].key;
    var meta = WL_INDEXES.filter(function (i) { return i.key === cur; })[0] || WL_INDEXES[0];
    var q = idxMemo.quotes[meta.key] || null;
    var chg = q && q.price != null && q.prevClose != null ? q.price - q.prevClose : null;
    var pct = q && chg !== null && q.prevClose ? chg / q.prevClose * 100 : null;
    var dir = chg === null ? '' : (chg >= 0 ? 'c-up' : 'c-down');
    ensureIndexQuotes();
    return '<div class="wl-topbar">' +
      '<button class="wl-index" data-act="wlIndexPick" aria-label="切换指数">' +
      '<div class="wi-kicker">' + UI.icon('satellite', 11, 1.8) + '<span>实时指数</span></div>' +
      '<div class="wi-name">' + U.esc(meta.name) +
      '<svg class="wi-caret" viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 9.5l6 6 6-6"/></svg></div>' +
      '<div class="wi-main"><b class="' + dir + '">' + (q && q.price != null ? U.money(q.price, 2) : '—') + '</b>' +
      '<span class="' + dir + '">' + (chg === null ? '' : (chg >= 0 ? '+' : '') + U.money(chg, 2) + (pct === null ? '' : ' · ' + U.signPct(pct))) + '</span></div>' +
      '</button>' +
      '<button class="wl-search" data-act="openSearch" aria-label="搜索加自选">' +
      UI.icon('search', 15) + '<span>代码 / 名称</span></button>' +
      '</div>';
  }

  function chipsBar(st, groups, cur) {
    var chips = [{ id: 'all', name: '全部' }, { id: 'holding', name: '持仓' }].concat(
      groups.map(function (g) { return { id: g.groupId, name: g.name }; }));
    return '<div class="wl-chips">' + chips.map(function (c) {
      return '<button class="wl-chip' + (cur === c.id ? ' active' : '') +
        '" data-act="wlPickGroup" data-g="' + U.esc(c.id) + '">' + U.esc(c.name) + '</button>';
    }).join('') +
      '<button class="wl-chip wl-more" data-act="openWlGroups" aria-label="管理分组">' +
      UI.icon('menu', 14) + '</button></div>';
  }

  /**
   * 单行 HTML。refresh / reuseSpark 是排序「就地换位」用的两个参数：
   *   普通渲染两者都不传 → 与以前完全一样；
   *   就地换位时复用的是页面上已经渲染好的同一行（DOM 节点整体搬动），
   *   所以复用时必须 reuseSpark（别把已加载的迷你曲线退回待加载占位、再请求一遍），
   *   并且 refresh=true 让「息 / 分位 / 价格」按新价重算 —— 否则排序依据变了、显示没变。
   */
  function rowHtml(st, it, refresh, reuseSpark) {
    var sym = it.symbol;
    var q = quoteOf(sym);
    var name = st.symbolName(sym);
    var code = XJ.market.displayCode(sym);
    var price = q && q.price != null
      ? U.money(q.price, q.price < 10 ? 3 : 2)
      : '—';
    var chg = q && q.price != null && q.prevClose != null ? q.price - q.prevClose : null;
    var pct = chg !== null && q.prevClose ? chg / q.prevClose * 100 : null;
    var dir = chg === null ? '' : (chg >= 0 ? 'up' : 'down');
    var chgTxt = chg === null ? '' :
      (chg >= 0 ? '+' : '') + U.money(chg, 2) + (pct === null ? '' : '  ' + U.signPct(pct));
    var spark = reuseSpark ? null : sparkOf(sym);
    var curGroup = st.ui.wlGroup || 'all';
    var grpCount = st.wlGroupsOf ? st.wlGroupsOf(sym).length : (st.wlHas(sym) ? 1 : 0);
    return '<div class="card wl-row" data-sym="' + U.esc(sym) + '" data-act="wlOpenSymbol">' +
      '<div class="wl-av">' + UI.avatar(name, sym, 40, C.logoFor(sym)) + '</div>' +
      /* 名称 / 代码 / 息·分位 三行：390px 下「代码 + 息 + 分位」挤不进一行（实测差 ~44px），
         硬塞会把代码压成空白或把「息 5.10%」拆成两行、行高忽高忽低 */
      '<div class="wl-nm"><span>' + U.esc(name) + '</span><b><span class="wl-code">' + U.esc(code) + '</span>' +
      (it.holding ? '<i class="wl-tag">持仓</i>' : '') + '</b>' + yieldHtmlOf(st, sym) + '</div>' +
      '<div class="wl-spark" data-spark="' + U.esc(sym) + '"' + (reuseSpark ? '' :
        (spark === null ? ' data-pending="1"' : '')) + '>' +
      (spark || '') + '</div>' +
      '<div class="wl-px">' +
      '<b class="wl-price wl-' + (dir || 'flat') + '">' + price + '</b>' +
      '<div class="wl-chg ' + (dir === 'up' ? 'c-up' : dir === 'down' ? 'c-down' : '') + '">' + chgTxt + '</div>' +
      '</div>' +
      '<div class="wl-acts">' +
      '<button class="wl-grp-btn' + (grpCount > 1 ? ' multi' : '') + '" data-act="wlStar" data-sym="' + U.esc(sym) +
      '" data-name="' + U.esc(name) + '" title="' + (grpCount ? '已加入 ' + grpCount + ' 个分组' : '加入自选分组') +
      '" aria-label="管理分组">' + UI.icon('tag', 11) +
      (grpCount > 1 ? '<em class="wl-gcnt">' + grpCount + '</em>' : '') + '</button>' +
      (it.holding ? '' : '<button class="wl-del" data-act="wlRemoveItem" data-item="' + U.esc(it.itemId) +
        '" data-sym="' + U.esc(sym) + '" data-g="' + U.esc(curGroup) +
        '" aria-label="' + (curGroup === 'all' ? '从自选移除' : '移出当前分组') + '">' + UI.icon('close', 12) + '</button>') +
      '</div>' +
      '</div>';
  }

  /* ---------------- 列表（共用组件 · 每个分组同一套） ----------------
   * 分组只决定「取哪批条目 + 用哪个排序状态（按 groupId）」，渲染代码只有这一份：
   * 已有分组、以后新建的分组、'all' / 'holding' 两个虚拟组，全都走同一个 listHtml。
   * 排序状态由 XJ.wlSort 按 groupId 独立保管，切组互不污染。 */

  /** 分位数据预取条数：按当前排序取前 N 只（一屏多一点），只对 A股 / 港股 生效 */
  var PCT_PREFETCH = 20;

  /** 预取一批标的分位数据（走 app.ensurePctData：它自带冷却、去重与次数上限） */
  function prepPct(list) {
    if (!XJ.app || !XJ.app.ensurePctData) return;
    for (var i = 0; i < list.length; i++) XJ.app.ensurePctData(list[i].symbol);
  }

  /** 当前分组的基序：加入时间（addedAt），「持仓」虚拟组按 sortOrder 稳定序 */
  function baseRows(cur) {
    var items = XJ.store.wlItems(cur);
    return items.slice().sort(function (a, b) {
      return String(a.addedAt || '').localeCompare(String(b.addedAt || ''));
    });
  }

  /** 按当前分组状态排好序的行（缺失值恒置底、同值稳定） */
  function sortedRows(st, cur, base) {
    return XJ.wlSort.sortItems(base || baseRows(cur), cur, sortCtx(st));
  }

  function listHtml(st, cur, rows) {
    var sortState = XJ.wlSort.stateOf(cur);
    var wlView = st.ui.wlView === 'list' ? 'list' : 'galaxy';
    var toggleHtml = '<div class="view-toggle" role="group" aria-label="自选视图">' +
      '<button type="button" class="' + (wlView === 'galaxy' ? 'active' : '') + '" data-act="setWlView" data-v="galaxy" title="星系漩涡视图" aria-label="星系漩涡视图" aria-pressed="' + (wlView === 'galaxy') + '">' + UI.icon('galaxy', 14) + '</button>' +
      '<button type="button" class="' + (wlView === 'list' ? 'active' : '') + '" data-act="setWlView" data-v="list" title="列表视图" aria-label="列表视图" aria-pressed="' + (wlView === 'list') + '">' + UI.icon('list', 14) + '</button>' +
      '</div>';
    var headRow = '<div class="wl-head-row">' + XJ.wlSort.headerHtml(cur) + toggleHtml + '</div>';
    if (wlView === 'list') {
      return headRow +
        '<div class="wl-list" data-wl-group="' + U.esc(cur) + '">' +
        rows.map(function (it) { return rowHtml(st, it); }).join('') +
        '</div>';
    }
    var ctx = sortCtx(st);
    var selSym = st.ui.wlGalaxySel && rows.some(function (it) { return it.symbol === st.ui.wlGalaxySel; })
      ? st.ui.wlGalaxySel : null;
    var selIdx = selSym ? rows.findIndex(function (it) { return it.symbol === selSym; }) : -1;
    var selItem = selIdx >= 0 ? rows[selIdx] : null;

    var modeLabel = sortState.field === 'yld' ? '股息率' : (sortState.field === 'pct' ? '百分位' : '默认排序');
    var caption = sortState.field
      ? '漩涡中心 → 外缘：' + modeLabel + (sortState.dir === 'asc' ? '由低到高' : '由高到低') + ' · 圆面积 ∝ ' + modeLabel
      : '星系视图 · 点击上方「股息率 / 百分位」按指标重排漩涡与面积';

    var gItems = rows.map(function (it, idx) {
      var sym = it.symbol;
      var name = st.symbolName(sym);
      var m = XJ.wlSort.metricsOf(ctx, sym);
      var q = quoteOf(sym);
      var chg = q && q.price != null && q.prevClose != null ? q.price - q.prevClose : null;
      var dir = chg === null ? '' : (chg >= 0 ? 'up' : 'down');
      var val = sortState.field === 'pct' ? m.pct : m.yld;
      var vTxt = sortState.field === 'pct'
        ? (m.pct !== null ? '分位 ' + Math.round(m.pct) : '—')
        : (m.yld !== null ? '息 ' + U.pct(m.yld) : '—');
      var b = badgeTextOf(sortState.field, m);
      return {
        symbol: sym,
        name: name,
        logo: C.logoFor(sym),
        val: val,
        dir: dir,
        title: '#' + (idx + 1) + ' ' + name + ' · ' + vTxt,
        /* 仅当本组启用排序时，在星体下方标出当前指标的数值（分位 / 股息率） */
        badge: b ? b.text : '',
        badgeDim: b ? !!b.dim : false,
      };
    });

    var preview = '';
    if (selItem) {
      var sName = st.symbolName(selItem.symbol);
      preview = '<div class="gx-preview">' +
        '<div class="gx-pv-head">' +
        '<span class="gx-pv-tag">#' + (selIdx + 1) + ' · ' + U.esc(sName) + '</span>' +
        '<span class="gx-pv-hint">再点下方卡片进入详情 ›</span>' +
        '<button type="button" class="gx-pv-close" data-act="closeWlGalaxy" aria-label="收起卡片">' + UI.icon('close', 12) + '</button>' +
        '</div>' +
        rowHtml(st, selItem) +
        '</div>';
    }

    return headRow +
      '<div class="wl-galaxy gx-wrap" data-wl-group="' + U.esc(cur) + '">' +
      XJ.galaxy.renderHtml(gItems, {
        id: 'wl-' + cur,
        act: 'pickWlGalaxy',
        selected: selSym,
        areaMode: sortState.field ? 'value' : 'rank',
        /* 星体下方有指标标签：带标签的星体碰撞半径 + 底边留白一起放大（badgeSpace），
           标签不再压到相邻星体；星体本体大小不变 */
        pad: sortState.field ? 10 : 8,
        badgeSpace: sortState.field ? 14 : 0,
        caption: caption,
        hint: selSym ? '' : '轻点星体查看行情卡片 · 再点卡片进入个股详情',
      }) +
      preview + '</div>';
  }

  /** 就地换行序：按新顺序搬动已有 DOM 节点，不重建整页（不闪、不跳滚动） */
  function applyOrder(cur, rows) {
    var list = document.querySelector('.wl-list[data-wl-group="' + cur + '"]');
    if (!list || !rows.length) return false;
    var bySym = {};
    Array.prototype.forEach.call(list.children, function (el) {
      var sym = el.getAttribute && el.getAttribute('data-sym');
      if (sym) bySym[sym] = el;
    });
    if (Object.keys(bySym).length !== rows.length) return false;
    /* 同一 symbol 可能在列表里出现多次时，bySym 会丢节点 —— 只搬「唯一命中」的那些 */
    var used = {};
    var ordered = [];
    for (var i = 0; i < rows.length; i++) {
      var sym = rows[i].symbol;
      var el = bySym[sym];
      if (!el || used[sym]) return false;
      used[sym] = true;
      ordered.push(el);
    }
    ordered.forEach(function (el) { list.appendChild(el); });   // appendChild 自动搬位
    return true;
  }

  /** 点表头：推进该分组的三态 → 就地重排；当场算不出唯一顺序则整页重绘 */
  function toggleSort(groupId, field) {
    var st = XJ.store;
    var cur = groupId || st.ui.wlGroup || 'all';
    if (cur !== (st.ui.wlGroup || 'all')) return;               // 不在这个分组上：只记状态
    XJ.wlSort.cycle(cur, field);
    st.setUI({ wlSortTick: Date.now() });                       // 漩涡位置与圆面积按新序重算
  }

  /** 股票池入口：独立子页，不参与本页分组 / 排序 / 行情逻辑 */
  function poolEntryHtml() {
    if (!XJ.pool515450 && !window.ziyouSnapshots) return '';
    return '<button class="card pool-enter" data-act="poolEnter">' +
      '<span class="pe-t">股票池 <b>' + '515450' + '</b></span>' +
      '<span class="pe-r">' + (XJ.pool515450 ? XJ.pool515450.items().length + ' 只成分股' : '查看持仓') +
      '<span class="pe-arrow">' + UI.icon('chevron', 14) + '</span></span></button>';
  }

  /* ---------------- 当前分组实时涨跌广度条（涨/平/跌 + 组均息率 + 今日领涨） ---------------- */
  function breadthStrip(st, rows) {
    if (!rows || rows.length < 2) return '';
    var up = 0, flat = 0, dn = 0;
    var best = null, bestChg = -Infinity;
    var yldSum = 0, yldCnt = 0;
    var ctx = sortCtx(st);
    rows.forEach(function (it) {
      var q = quoteOf(it.symbol);
      if (q && q.price != null && q.prevClose != null && q.prevClose > 0) {
        var chg = (q.price - q.prevClose) / q.prevClose * 100;
        if (chg > 0.005) up++;
        else if (chg < -0.005) dn++;
        else flat++;
        if (chg > bestChg) { bestChg = chg; best = { symbol: it.symbol, name: st.symbolName(it.symbol), chg: chg }; }
      }
      var m = XJ.wlSort.metricsOf(ctx, it.symbol);
      if (m && typeof m.yld === 'number' && isFinite(m.yld) && m.yld > 0) { yldSum += m.yld; yldCnt++; }
    });
    var quoted = up + flat + dn;
    if (!quoted && !yldCnt) return '';
    var bar = '';
    if (quoted > 0) {
      bar = '<div class="wl-b-bar" aria-hidden="true">' +
        (up > 0 ? '<i class="is-up" style="flex-grow:' + up + '"></i>' : '') +
        (flat > 0 ? '<i class="is-flat" style="flex-grow:' + flat + '"></i>' : '') +
        (dn > 0 ? '<i class="is-dn" style="flex-grow:' + dn + '"></i>' : '') +
        '</div>';
    }
    return '<div class="wl-breadth" aria-label="分组涨跌广度">' +
      '<div class="wl-b-left">' +
      '<span class="wl-b-stat">' +
      '<em class="c-up">涨 ' + up + '</em>' +
      '<em class="muted">平 ' + flat + '</em>' +
      '<em class="c-down">跌 ' + dn + '</em>' +
      (yldCnt > 0 ? '<span class="wl-b-yld">均息 ' + (yldSum / yldCnt).toFixed(2) + '%</span>' : '') +
      '</span>' + bar + '</div>' +
      (best ? '<button type="button" class="wl-b-lead" data-act="wlOpenSymbol" data-sym="' + U.esc(best.symbol) + '">' +
        '<span>领涨 ' + U.esc(best.name) + '</span>' +
        '<b class="' + (best.chg >= 0 ? 'c-up' : 'c-down') + '">' + U.signPct(best.chg) + '</b></button>' : '') +
      '</div>';
  }

  function render() {
    var st = XJ.store;
    var groups = st.wlGroups();
    var cur = st.ui.wlGroup || 'all';
    var rows = sortedRows(st, cur, null);

    var html = '';
    html += poolEntryHtml();
    html += indexBar(st);
    html += chipsBar(st, groups, cur);

    if (!rows.length) {
      var gName = cur === 'all' || cur === 'holding' ? '' :
        ((groups.filter(function (g) { return g.groupId === cur; })[0] || {}).name || '') + ' ';
      var tip = cur === 'holding' ? '还没有持仓记录' : (gName + '自选还是空的');
      html += UI.emptyState('star', tip, '点上方「代码 / 名称」搜索股票，点星加入自选。');
      return html;
    }

    ensurePxQuotes(rows.map(function (it) { return it.symbol; }));
    /* 实时节拍只管「非持仓的自选 A股 / 港股」：持仓标的有全局 refreshAll（60s）在跑，
       这里再刷就会同一只票双请求。空列表时清掉，避免节拍打到已删除的标的。 */
    liveSyms = rows.filter(function (it) {
      return !it.holding && XJ.market.supportsWatchlistYield(it.symbol);
    }).map(function (it) { return it.symbol; });
    /* 主动预取前 N 只分位数据：ensurePctData 对已就绪条目为 O(1) 跳过，
       能避免未排序状态下首屏卡片因 IO 延迟或空占位一直缺分位。 */
    prepPct(rows.slice(0, PCT_PREFETCH));
    html += breadthStrip(st, rows);
    html += listHtml(st, cur, rows);
    return html;
  }

  return { render: render, bind: bind, unbind: unbind, fillYield: fillYield, toggleSort: toggleSort,
    currentSymbols: function () {
      var store = XJ.store;
      return sortedRows(store, store.ui.wlGroup || 'all', null).map(function (row) { return row.symbol; });
    },
  };
})();

