/* ==================== SpaceX 航天视效 / 火箭回收开场 / 星链+AI 遥测模块 ====================
 * 纯视觉与本机事实统计组件：
 *   - playIntro(force)        全屏星舰/超重助推器垂直回收 & 筷子臂捕获动画（约 2.8s，可随时点击跳过）
 *   - mountBackdrop()         常驻深空坐标网格 + 星链轨道弧与微光卫星节点（pointer-events:none）
 *   - spacexWordmark()        精密几何 SPACEX 字标（SVG，含斜穿轨道弧光）
 *   - starshipBlueprintSvg()  星舰蓝图线框水印（不带 data-chart，不影响图表探针）
 *   - escapeTrajectorySvg(t)  FIRE 逃逸轨道示意（EARTH → LEO → TRANSIT → MARS）
 *   - aiTelemetryStrip()      星链 + AI 本机事实遥测舱（严格遵守「只做记录，不荐股」）
 */
XJ.spacex = (function () {
  var U = XJ.util;
  var introRunning = false;

  function shouldSkipAuto() {
    try {
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
      if (navigator && navigator.webdriver) return true;
      if (window.SEED_JSON !== undefined) return true;
    } catch (e) { /* 忽略 */ }
    return false;
  }

  /* ---------------- 精密字标：SPACEX ---------------- */
  function spacexWordmark(cls) {
    return '<svg class="sx-wordmark' + (cls ? ' ' + cls : '') + '" viewBox="0 0 264 32" width="132" height="16" role="img" aria-label="SPACEX">' +
      '<g fill="currentColor">' +
      /* S */
      '<path d="M4 25h22v-5H10v-2.5h15V9H4v5h15v2.5H4V25z"/>' +
      /* P */
      '<path d="M42 25h6v-6.5h16V9H42v16zm6-11.5h10V14H48v-.5z"/>' +
      /* A */
      '<path d="M80 25h6.5l2.3-4.5h11.4L102.5 25H109L98 9h-7L80 25zm11-9 3.5-6.8 3.5 6.8H91z"/>' +
      /* C */
      '<path d="M126 25h21v-5h-15v-6h15V9h-21v16z"/>' +
      /* E */
      '<path d="M164 25h21v-4.5h-15v-2h12v-3.8h-12v-1.2h15V9h-21v16z"/>' +
      /* X 左锋 + 左下短锋 */
      '<path d="M204 9h8l26 16h-8L204 9z"/>' +
      '<path d="M204 25h8l6.8-5.4-4.2-3.4L204 25z"/>' +
      '</g>' +
      /* X 右上星舰轨道弧光（spacex.com 纯白/银灰官方单色） */
      '<path d="M217 24.5C226 15.5 239 8.2 258 3.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" opacity=".92"/>' +
      '<circle cx="258" cy="3.5" r="1.9" fill="currentColor" opacity=".92"/>' +
      '</svg>';
  }

  /* ---------------- 星舰蓝图线框水印（英雄卡背景） ---------------- */
  function starshipBlueprintSvg() {
    return '<svg class="sx-blueprint" viewBox="0 0 180 220" width="140" height="170" aria-hidden="true">' +
      '<g fill="none" stroke="currentColor" stroke-width="1">' +
      /* 轨道环 */
      '<ellipse cx="98" cy="112" rx="74" ry="26" transform="rotate(-24 98 112)" stroke-dasharray="3 3" opacity=".55"/>' +
      '<circle cx="152" cy="70" r="2.2" fill="currentColor" stroke="none"/>' +
      /* 星舰箭头轮廓 */
      '<path d="M98 18c8 12 12 26 12 42v58H86V60c0-16 4-30 12-42z"/>' +
      '<path d="M86 58h24M86 88h24M86 118h24"/>' +
      /* 前襟翼 */
      '<path d="M86 46l-10 14h10M110 46l10 14h-10"/>' +
      /* 后襟翼 */
      '<path d="M86 98l-16 18h16M110 98l16 18h-16"/>' +
      /* 超重助推器 */
      '<rect x="86" y="122" width="24" height="72"/>' +
      '<path d="M82 128h4M110 128h4M86 154h24M86 182h24"/>' +
      /* 发动机喷口 */
      '<path d="M89 194l-2 7h6l-1-7M98 194l-2 7h6l-1-7M106 194l-2 7h6l-1-7"/>' +
      /* 标尺线 */
      '<path d="M132 18v183M128 18h8M128 120h8M128 201h8" opacity=".45"/>' +
      '</g></svg>';
  }

  /* ---------------- FIRE 逃逸轨道示意图（非 data-chart） ---------------- */
  function escapeTrajectorySvg(tier) {
    var nodes = [
      { key: 'earth', x: 24, y: 50, label: 'EARTH' },
      { key: 'lean', x: 102, y: 31, label: 'LEO · LEAN' },
      { key: 'regular', x: 194, y: 18, label: 'TRANSIT · REG' },
      { key: 'fat', x: 294, y: 12, label: 'MARS · FAT' },
    ];
    var targetIdx = tier === 'lean' ? 1 : (tier === 'fat' ? 3 : 2);
    var pathD = 'M24 50 C 78 30, 146 16, 294 12';
    var circles = nodes.map(function (n, idx) {
      var active = idx === targetIdx;
      var reached = idx <= targetIdx;
      return '<g>' +
        (active ? '<circle cx="' + n.x + '" cy="' + n.y + '" r="8" fill="none" stroke="var(--dividend)" stroke-width="1.2" opacity=".75"/>' : '') +
        '<circle cx="' + n.x + '" cy="' + n.y + '" r="' + (active ? 3.8 : 2.6) + '" fill="' +
        (active ? 'var(--dividend)' : (reached ? 'var(--tab-accent)' : 'var(--text-3)')) + '"/>' +
        '<text x="' + n.x + '" y="' + (idx === 0 ? 64 : (n.y + 16)) + '" text-anchor="' +
        (idx === 0 ? 'start' : (idx === 3 ? 'end' : 'middle')) + '" fill="' +
        (active ? 'var(--text)' : 'var(--text-3)') + '" font-size="7.5" font-family="var(--mono)" letter-spacing="0.06em">' +
        n.label + '</text></g>';
    }).join('');
    return '<div class="sx-traj-wrap" aria-hidden="true">' +
      '<svg viewBox="0 0 320 72" class="sx-traj-svg">' +
      '<path d="' + pathD + '" fill="none" stroke="var(--line)" stroke-width="1.5" stroke-dasharray="3 3"/>' +
      '<path d="' + pathD + '" fill="none" stroke="var(--tab-accent)" stroke-width="1.8" opacity=".85"/>' +
      circles + '</svg></div>';
  }

  /* ---------------- 常驻深空轨道背景 ---------------- */
  function mountBackdrop() {
    if (document.getElementById('sx-space-bg')) return;
    var el = document.createElement('div');
    el.id = 'sx-space-bg';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML =
      '<div class="sx-bg-grid"></div>' +
      '<div class="sx-bg-stars"></div>' +
      '<svg class="sx-bg-orbit" viewBox="0 0 1200 420" preserveAspectRatio="xMidYMin slice">' +
      '<path id="sx-orbit-track" d="M-60 320 Q 600 40 1260 300" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="4 6" opacity=".28"/>' +
      '<path d="M-60 365 Q 600 95 1260 345" fill="none" stroke="currentColor" stroke-width="0.8" opacity=".14"/>' +
      '<g class="sx-sat-group">' +
      '<circle r="2.6" fill="currentColor" class="sx-sat s1"><animateMotion dur="26s" repeatCount="indefinite" path="M-60 320 Q 600 40 1260 300"/></circle>' +
      '<circle r="2.0" fill="currentColor" class="sx-sat s2"><animateMotion dur="26s" begin="-9s" repeatCount="indefinite" path="M-60 320 Q 600 40 1260 300"/></circle>' +
      '<circle r="2.2" fill="currentColor" class="sx-sat s3"><animateMotion dur="26s" begin="-17s" repeatCount="indefinite" path="M-60 320 Q 600 40 1260 300"/></circle>' +
      '</g></svg>';
    var app = document.getElementById('app');
    if (app && app.parentNode) app.parentNode.insertBefore(el, app);
    else document.body.insertBefore(el, document.body.firstChild);
  }

  /* ---------------- 全屏星舰火箭回收 & 筷子臂捕获动画 ---------------- */
  function playIntro(force) {
    if (introRunning) return;
    if (!force && shouldSkipAuto()) return;
    if (force) {
      try {
        if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          XJ.ui.toast('当前系统已开启减少动态效果，已跳过火箭回收动画');
          return;
        }
      } catch (e) { /* 忽略 */ }
    }
    introRunning = true;
    var existing = document.getElementById('sx-launch-splash');
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);

    var splash = document.createElement('div');
    splash.id = 'sx-launch-splash';
    splash.setAttribute('role', 'dialog');
    splash.setAttribute('aria-label', 'SpaceX 星舰回收开场动画');
    splash.innerHTML =
      '<div class="sx-sp-stars" aria-hidden="true"></div>' +
      '<div class="sx-sp-hud">' +
      '<div class="sx-sp-top">' +
      '<span class="sx-sp-badge"><i aria-hidden="true"></i>STARBASE · MECHAZILLA</span>' +
      '<button type="button" class="sx-sp-skip" data-sx-skip="1">SKIP // 跳过</button>' +
      '</div>' +
      '<div class="sx-sp-stage" aria-hidden="true">' +
      '<svg class="sx-sp-scene" viewBox="0 0 360 520">' +
      '<defs>' +
      '<linearGradient id="sxBoosterMetal" x1="0" x2="1" y1="0" y2="0">' +
      '<stop offset="0%" stop-color="#334155"/><stop offset="28%" stop-color="#E2E8F0"/>' +
      '<stop offset="56%" stop-color="#94A3B8"/><stop offset="100%" stop-color="#1E293B"/></linearGradient>' +
      '<linearGradient id="sxPlumeOuter" x1="0" x2="0" y1="0" y2="1">' +
      '<stop offset="0%" stop-color="#FFFFFF"/><stop offset="22%" stop-color="#38BDF8"/>' +
      '<stop offset="65%" stop-color="#FF7A2F"/><stop offset="100%" stop-color="rgba(255,90,60,0)"/></linearGradient>' +
      '</defs>' +
      /* 雷达测距圆环 */
      '<circle cx="195" cy="360" r="145" fill="none" stroke="rgba(56,189,248,.12)" stroke-dasharray="4 6"/>' +
      '<circle cx="195" cy="360" r="95" fill="none" stroke="rgba(56,189,248,.18)"/>' +
      /* 发射场基准面 */
      '<line x1="20" y1="448" x2="340" y2="448" stroke="rgba(148,197,255,.35)" stroke-width="1.5"/>' +
      '<line x1="20" y1="454" x2="340" y2="454" stroke="rgba(56,189,248,.16)" stroke-dasharray="6 4"/>' +
      /* 排放冷气雾环 */
      '<g class="sx-sp-steam" id="sx-sp-steam">' +
      '<ellipse cx="195" cy="444" rx="28" ry="8" fill="none" stroke="#BAE6FD" stroke-width="2" opacity="0"/>' +
      '<ellipse cx="195" cy="444" rx="46" ry="12" fill="none" stroke="#38BDF8" stroke-width="1.4" opacity="0"/>' +
      '</g>' +
      /* 发射塔架（Mechazilla Tower） */
      '<g class="sx-sp-tower" stroke="#64748B" fill="none" stroke-width="2">' +
      '<rect x="74" y="136" width="38" height="312" stroke="#94A3B8" stroke-width="2"/>' +
      '<path d="M74 166l38 30M112 166l-38 30M74 226l38 30M112 226l-38 30M74 286l38 30M112 286l-38 30M74 346l38 30M112 346l-38 30M74 406l38 30M112 406l-38 30" stroke-width="1.2" opacity=".7"/>' +
      '<rect x="66" y="128" width="54" height="8" fill="#1E293B" stroke="#94A3B8" stroke-width="1.5"/>' +
      '<circle cx="93" cy="124" r="2.5" fill="#FF5A3C" stroke="none"/>' +
      '</g>' +
      /* 筷子捕获臂 */
      '<g id="sx-sp-arm-top" transform="translate(112,248)">' +
      '<rect x="0" y="-6" width="114" height="8" rx="2" fill="#334155" stroke="#BAE6FD" stroke-width="1.2"/>' +
      '<rect x="92" y="-10" width="8" height="16" rx="1" fill="#38BDF8" stroke="none"/></g>' +
      '<g id="sx-sp-arm-bot" transform="translate(112,262)">' +
      '<rect x="0" y="-2" width="106" height="6" rx="2" fill="#1E293B" stroke="#94A3B8" stroke-width="1"/></g>' +
      /* 超重助推器主体 */
      '<g id="sx-sp-booster" transform="translate(195, -20)">' +
      /* 栅格翼 */
      '<rect x="-24" y="-128" width="10" height="10" fill="#475569" stroke="#CBD5E1" stroke-width="0.9"/>' +
      '<rect x="14" y="-128" width="10" height="10" fill="#475569" stroke="#CBD5E1" stroke-width="0.9"/>' +
      /* 箭体不锈钢柱体 */
      '<rect x="-15" y="-142" width="30" height="168" rx="3" fill="url(#sxBoosterMetal)" stroke="#F8FAFC" stroke-width="0.8"/>' +
      /* 捕获销钉 */
      '<rect x="-20" y="-114" width="6" height="4" fill="#38BDF8"/>' +
      '<rect x="14" y="-114" width="6" height="4" fill="#38BDF8"/>' +
      /* 热防护黑环 & 箭体 SPACEX 字样 */
      '<rect x="-15" y="-142" width="30" height="10" rx="2" fill="#0F172A"/>' +
      '<text x="0" y="-56" text-anchor="middle" fill="#0F172A" font-size="7.5" font-weight="800" letter-spacing="2" transform="rotate(-90 0 -56)" font-family="var(--mono)">SPACEX</text>' +
      /* 猛禽喷口 */
      '<path d="M-12 26l-3 9h7l-1-9M-3 26l-2 9h6l-1-9M6 26l-2 9h7l-2-9" fill="#1E293B" stroke="#94A3B8" stroke-width="0.7"/>' +
      /* 推进火焰 */
      '<g id="sx-sp-plume">' +
      '<path d="M-12 34 Q0 142 12 34 Z" fill="url(#sxPlumeOuter)"/>' +
      '<path d="M-5 34 Q0 88 5 34 Z" fill="#FFFFFF" opacity=".92"/>' +
      '</g></g>' +
      /* 高度标尺 */
      '<g stroke="rgba(148,197,255,.35)" font-family="var(--mono)" font-size="8" fill="#7DD3FC">' +
      '<line x1="308" y1="120" x2="308" y2="448" stroke-width="1"/>' +
      '<text x="314" y="130">15KM</text><text x="314" y="210">10KM</text>' +
      '<text x="314" y="290">05KM</text><text x="314" y="370">01KM</text>' +
      '<text x="314" y="446">PAD</text></g>' +
      '</svg>' +
      '<div class="sx-sp-wordmark" id="sx-sp-wordmark">' + spacexWordmark() + '<span>ORBITAL DIVIDEND TELEMETRY</span></div>' +
      '</div>' +
      '<div class="sx-sp-telemetry">' +
      '<div class="sx-sp-phase" id="sx-sp-phase">ENTRY BURN // 再入点火</div>' +
      '<div class="sx-sp-grid">' +
      '<div><span>ALTITUDE</span><b id="sx-sp-alt">14.80 KM</b></div>' +
      '<div><span>VELOCITY</span><b id="sx-sp-vel">1,680 KM/H</b></div>' +
      '<div><span>PROPELLANT</span><b id="sx-sp-prop">18.0%</b></div>' +
      '</div></div></div>';
    document.body.appendChild(splash);

    var closed = false;
    var rafId = null;
    var closeTimer = null;
    function dismiss() {
      if (closed) return;
      closed = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (closeTimer) clearTimeout(closeTimer);
      splash.classList.add('is-leaving');
      setTimeout(function () {
        if (splash.parentNode) splash.parentNode.removeChild(splash);
        introRunning = false;
      }, 360);
    }

    splash.addEventListener('click', dismiss);

    var booster = document.getElementById('sx-sp-booster');
    var plume = document.getElementById('sx-sp-plume');
    var armTop = document.getElementById('sx-sp-arm-top');
    var armBot = document.getElementById('sx-sp-arm-bot');
    var steam = document.getElementById('sx-sp-steam');
    var wordmark = document.getElementById('sx-sp-wordmark');
    var elAlt = document.getElementById('sx-sp-alt');
    var elVel = document.getElementById('sx-sp-vel');
    var elProp = document.getElementById('sx-sp-prop');
    var elPhase = document.getElementById('sx-sp-phase');

    var t0 = null;
    var TOTAL = 2650;
    function frame(ts) {
      if (closed) return;
      if (t0 === null) t0 = ts;
      var elapsed = ts - t0;
      var p = Math.min(1, elapsed / TOTAL);

      /* 0 -> 0.58 减速下降；0.58 -> 1 筷子臂锁定悬停 */
      var dropP = Math.min(1, p / 0.58);
      var easeDrop = 1 - Math.pow(1 - dropP, 3.2);
      var y = -20 + easeDrop * 384; /* 最终停靠 y = 364（筷子臂精准接住销钉） */
      var tilt = (1 - easeDrop) * 6.5 * Math.sin(elapsed * 0.008);
      if (booster) booster.setAttribute('transform', 'translate(195,' + y.toFixed(1) + ') rotate(' + tilt.toFixed(2) + ')');

      /* 火焰随高度衰减并在捕获瞬间熄灭 */
      if (plume) {
        if (dropP < 0.99) {
          var flick = 0.88 + 0.24 * Math.sin(elapsed * 0.09);
          var flameLen = (dropP < 0.2 ? 0.85 : (1.18 - dropP * 0.42)) * flick;
          plume.setAttribute('transform', 'scale(1,' + flameLen.toFixed(2) + ')');
          plume.setAttribute('opacity', String(Math.max(0, 1 - Math.max(0, dropP - 0.85) * 6.6).toFixed(2)));
        } else {
          plume.setAttribute('opacity', '0');
        }
      }

      /* 筷子臂收拢捕获 */
      if (armTop && armBot) {
        var armP = p < 0.46 ? 0 : Math.min(1, (p - 0.46) / 0.16);
        var armRotTop = (1 - armP) * -18;
        var armRotBot = (1 - armP) * 14;
        armTop.setAttribute('transform', 'translate(112,248) rotate(' + armRotTop.toFixed(1) + ')');
        armBot.setAttribute('transform', 'translate(112,262) rotate(' + armRotBot.toFixed(1) + ')');
      }

      /* 捕获瞬间的液氧冷气环 */
      if (steam && p >= 0.56) {
        var sp = Math.min(1, (p - 0.56) / 0.36);
        var rings = steam.querySelectorAll('ellipse');
        if (rings[0]) {
          rings[0].setAttribute('rx', (32 + sp * 110).toFixed(1));
          rings[0].setAttribute('ry', (8 + sp * 20).toFixed(1));
          rings[0].setAttribute('opacity', ((1 - sp) * 0.72).toFixed(2));
        }
        if (rings[1]) {
          rings[1].setAttribute('rx', (52 + sp * 140).toFixed(1));
          rings[1].setAttribute('ry', (12 + sp * 26).toFixed(1));
          rings[1].setAttribute('opacity', ((1 - sp) * 0.45).toFixed(2));
        }
      }

      /* 字标显现 */
      if (wordmark && p >= 0.62) wordmark.classList.add('is-visible');

      /* 遥测读数 */
      var alt = Math.max(0, (1 - easeDrop) * 14.8);
      var vel = Math.max(0, Math.round((1 - Math.pow(dropP, 0.85)) * 1680));
      var prop = Math.max(2.2, 18.0 - easeDrop * 15.8);
      if (elAlt) elAlt.textContent = alt.toFixed(2) + ' KM';
      if (elVel) elVel.textContent = vel.toLocaleString('en-US') + ' KM/H';
      if (elProp) elProp.textContent = prop.toFixed(1) + '%';
      if (elPhase) {
        if (p < 0.28) elPhase.textContent = 'ENTRY BURN // 再入点火';
        else if (p < 0.56) elPhase.textContent = 'LANDING BURN // 垂直着陆燃烧';
        else if (p < 0.72) elPhase.textContent = 'CHOPSTICK LOCK // 筷子臂锁定';
        else elPhase.textContent = 'BOOSTER CAUGHT ✓ // 助推器回收完成';
      }

      if (p < 1) {
        rafId = requestAnimationFrame(frame);
      } else {
        closeTimer = setTimeout(dismiss, 240);
      }
    }
    rafId = requestAnimationFrame(frame);
  }

  /* ---------------- 星链 + AI 本机事实遥测舱 ---------------- */
  function aiTelemetryStrip(st, s, cov) {
    if (!st || !st.hasAnyData()) return '';
    var open = !!st.ui.aiDeckOpen;
    var hs = (s.holdings || []).slice();
    var totalMv = Math.max(0, U.n0(s.totalMarketValue));

    /* 市场轨道分布（人民币口径占比） */
    var mktMap = { stock: 'A股', hk: '港股', us: '美股', etf: 'ETF', of: '基金' };
    var mktSums = {};
    hs.forEach(function (h) {
      var k = mktMap[h.assetType] || '其他';
      mktSums[k] = (mktSums[k] || 0) + Math.max(0, U.n0(h.marketValueCny));
    });
    var mktRows = Object.keys(mktSums).map(function (k) {
      var pct = totalMv > 0 ? mktSums[k] / totalMv * 100 : 0;
      return { name: k, pct: pct };
    }).sort(function (a, b) { return b.pct - a.pct; });

    /* 前三大持仓集中度 + 最高息率标的（纯事实统计） */
    var byMv = hs.slice().sort(function (a, b) { return (b.marketValueCny || 0) - (a.marketValueCny || 0); });
    var top3Mv = byMv.slice(0, 3).reduce(function (acc, h) { return acc + Math.max(0, U.n0(h.marketValueCny)); }, 0);
    var top3Pct = totalMv > 0 ? top3Mv / totalMv * 100 : 0;
    var byYld = hs.filter(function (h) { return h.dividendYield !== null && h.dividendYield !== undefined; })
      .sort(function (a, b) { return (b.dividendYield || 0) - (a.dividendYield || 0); });
    var topYld = byYld[0] || null;
    var yldTxt = s.marketYield === null ? '—' : U.pct(s.marketYield);
    var fxOk = !s.missingFx;
    var summary = '载荷 ' + s.count + ' 只 · 组合息率 ' + yldTxt + ' · 覆盖 ' + cov.litCount + '/' + cov.totalCount +
      ' · ' + (fxOk ? '星链汇率在线' : '待补齐汇率');

    var panel = '';
    if (open) {
      var bars = mktRows.map(function (r) {
        return '<div class="sx-ai-bar-row"><span class="k">' + U.esc(r.name) + '</span>' +
          '<div class="sx-ai-bar-track"><i style="width:' + Math.min(100, r.pct).toFixed(1) + '%"></i></div>' +
          '<span class="v">' + r.pct.toFixed(1) + '%</span></div>';
      }).join('');
      panel = '<div class="sx-ai-body">' +
        '<div class="sx-ai-kpis">' +
        '<div class="sx-ai-kpi"><span>TOP 3 集中度</span><b>' + top3Pct.toFixed(1) + '%</b></div>' +
        '<div class="sx-ai-kpi"><span>最高息率载荷</span><b>' + (topYld ? U.esc(topYld.name) + ' ' + U.pct(topYld.dividendYield) : '—') + '</b></div>' +
        '<div class="sx-ai-kpi"><span>任务里程碑</span><b>' + cov.litCount + '/' + cov.totalCount + (cov.nextItem ? ' → ' + U.esc(cov.nextItem.label) : ' 全满') + '</b></div>' +
        '</div>' +
        (bars ? '<div class="sx-ai-bars"><div class="sx-ai-sub">ORBITAL ALLOCATION · 市场轨道分布</div>' + bars + '</div>' : '') +
        '<div class="sx-ai-foot">AI 遥测引擎 · 仅基于本机持仓实时统计，不构成任何投资建议</div>' +
        '</div>';
    }

    return '<section class="card sx-ai-strip' + (open ? ' is-open' : '') + '" aria-label="星链与AI组合遥测">' +
      '<button type="button" class="sx-ai-head" data-act="toggleAiDeck" aria-expanded="' + (open ? 'true' : 'false') + '">' +
      '<span class="sx-ai-orb" aria-hidden="true">' + XJ.ui.icon('ai', 13, 1.5) + '</span>' +
      '<span class="sx-ai-meta">' +
      '<span class="sx-ai-tag">TELEMETRY // LOCAL ENGINE</span>' +
      '<span class="sx-ai-line">' + U.esc(summary) + '</span>' +
      '</span>' +
      '<span class="sx-ai-caret">' + XJ.ui.icon('chevron', 14) + '</span>' +
      '</button>' + panel + '</section>';
  }

  return {
    playIntro: playIntro,
    mountBackdrop: mountBackdrop,
    spacexWordmark: spacexWordmark,
    starshipBlueprintSvg: starshipBlueprintSvg,
    escapeTrajectorySvg: escapeTrajectorySvg,
    aiTelemetryStrip: aiTelemetryStrip,
  };
})();
