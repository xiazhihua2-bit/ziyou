/* ==================== SpaceX 发射直播遥测 HUD（Webcast Telemetry HUD） ====================
 * 参照 Falcon 9 / Starship 发射直播界面：
 *   - webcastGaugesSvg(s, cov)  双圆弧表盘（YIELD / COVER）+ 9 机猛禽引擎点火点阵
 *   - propellantDayBar(now)     LOX / DAY 推进剂式 24 小时进度条 + 北京时间 T+ 任务时钟
 *   - aiTelemetryStrip()        弧形任务时间轴（LIFTOFF → ORBIT）+ LOX/CH4 横向分布条
 *   - escapeTrajectorySvg(tier) 2D 地球地平线 + 抛物线飞行剖面图（无 data-chart）
 *   - playIntro(force)          全屏直播级助推器回收 & 底部三分栏实时遥测条
 *   - mountBackdrop()           极简深空地平线弧光 + 微光星野（无多余网格噪声）
 *   - spacexWordmark()          官方纯白几何 SPACEX 字标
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

  /* ---- 通用：计算 240° 圆弧表盘路径（起点 -210°，终点 +30°） ---- */
  function arcPath(cx, cy, r, pct) {
    var p = Math.max(0, Math.min(1, Number(pct) || 0));
    var a0 = -210 * Math.PI / 180;
    var span = 240 * Math.PI / 180 * p;
    var a1 = a0 + span;
    var x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0);
    var x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
    var large = span > Math.PI ? 1 : 0;
    return 'M' + x0.toFixed(2) + ' ' + y0.toFixed(2) +
      ' A' + r + ' ' + r + ' 0 ' + large + ' 1 ' + x1.toFixed(2) + ' ' + y1.toFixed(2);
  }

  /* ---------------- 精密字标：SPACEX（官方纯白） ---------------- */
  function spacexWordmark(cls) {
    return '<svg class="sx-wordmark' + (cls ? ' ' + cls : '') + '" viewBox="0 0 264 32" width="132" height="16" role="img" aria-label="SPACEX">' +
      '<g fill="currentColor">' +
      '<path d="M4 25h22v-5H10v-2.5h15V9H4v5h15v2.5H4V25z"/>' +
      '<path d="M42 25h6v-6.5h16V9H42v16zm6-11.5h10V14H48v-.5z"/>' +
      '<path d="M80 25h6.5l2.3-4.5h11.4L102.5 25H109L98 9h-7L80 25zm11-9 3.5-6.8 3.5 6.8H91z"/>' +
      '<path d="M126 25h21v-5h-15v-6h15V9h-21v16z"/>' +
      '<path d="M164 25h21v-4.5h-15v-2h12v-3.8h-12v-1.2h15V9h-21v16z"/>' +
      '<path d="M204 9h8l26 16h-8L204 9z"/>' +
      '<path d="M204 25h8l6.8-5.4-4.2-3.4L204 25z"/>' +
      '</g>' +
      '<path d="M217 24.5C226 15.5 239 8.2 258 3.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" opacity=".92"/>' +
      '<circle cx="258" cy="3.5" r="1.9" fill="currentColor" opacity=".92"/>' +
      '</svg>';
  }

  /* ---------------- 英雄卡双圆弧仪表盘 + 9 机猛禽点阵 ---------------- */
  function webcastGaugesSvg(s, cov) {
    var yld = (s && s.marketYield !== null && s.marketYield !== undefined) ? Number(s.marketYield) : null;
    var yldPct = yld !== null ? Math.min(1, Math.max(0, yld / 10)) : 0;
    var yldTxt = yld !== null ? yld.toFixed(1) + '%' : '—';
    var covVal = (cov && cov.overallProgress !== undefined) ? Math.max(0, Math.min(100, Number(cov.overallProgress) || 0)) : 0;
    var covPct = covVal / 100;
    var covTxt = Math.round(covVal) + '%';

    /* 9 机同心引擎点阵（1 中心 + 8 外环） */
    var litCount = (s && s.count > 0) ? Math.max(1, Math.round(covPct * 9)) : 0;
    if (covVal >= 100) litCount = 9;
    var dots = [{ x: 170, y: 31 }];
    for (var i = 0; i < 8; i++) {
      var ang = (-90 + i * 45) * Math.PI / 180;
      dots.push({ x: 170 + 13 * Math.cos(ang), y: 31 + 13 * Math.sin(ang) });
    }
    var dotSvg = dots.map(function (d, idx) {
      var on = idx < litCount;
      return '<circle cx="' + d.x.toFixed(1) + '" cy="' + d.y.toFixed(1) + '" r="' + (idx === 0 ? '3.1' : '2.7') +
        '" fill="' + (on ? '#FFFFFF' : 'none') + '" stroke="' + (on ? '#FFFFFF' : 'rgba(255,255,255,0.28)') +
        '" stroke-width="1"/>';
    }).join('');

    return '<div class="sx-gauges-wrap" aria-hidden="true">' +
      '<svg viewBox="0 0 202 64" class="sx-gauges-svg">' +
      /* YIELD 圆弧表 */
      '<path d="' + arcPath(32, 34, 24, 1) + '" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="2.4" stroke-linecap="round"/>' +
      (yldPct > 0 ? '<path d="' + arcPath(32, 34, 24, yldPct) + '" fill="none" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round"/>' : '') +
      '<text x="32" y="34" text-anchor="middle" fill="#FFFFFF" font-family="var(--mono)" font-size="11.5" font-weight="700">' + U.esc(yldTxt) + '</text>' +
      '<text x="32" y="46" text-anchor="middle" fill="rgba(255,255,255,0.52)" font-family="var(--mono)" font-size="6.4" letter-spacing="0.12em">YIELD</text>' +
      /* COVER 圆弧表 */
      '<path d="' + arcPath(102, 34, 24, 1) + '" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="2.4" stroke-linecap="round"/>' +
      (covPct > 0 ? '<path d="' + arcPath(102, 34, 24, covPct) + '" fill="none" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round"/>' : '') +
      '<text x="102" y="34" text-anchor="middle" fill="#FFFFFF" font-family="var(--mono)" font-size="11.5" font-weight="700">' + U.esc(covTxt) + '</text>' +
      '<text x="102" y="46" text-anchor="middle" fill="rgba(255,255,255,0.52)" font-family="var(--mono)" font-size="6.4" letter-spacing="0.12em">COVER</text>' +
      /* 分隔线 */
      '<line x1="142" y1="12" x2="142" y2="52" stroke="rgba(255,255,255,0.12)" stroke-width="1"/>' +
      /* 9 机引擎矩阵 */
      dotSvg +
      '<text x="170" y="56" text-anchor="middle" fill="rgba(255,255,255,0.52)" font-family="var(--mono)" font-size="6" letter-spacing="0.10em">ENG ' + litCount + '/9</text>' +
      '</svg></div>';
  }

  /* ---------------- LOX / DAY 推进剂式 24 小时进度条 ---------------- */
  function propellantDayBar(now) {
    var ms = now === undefined ? Date.now() : now;
    var shifted = ms + 8 * 3600000;
    var elapsed = ((shifted % 86400000) + 86400000) % 86400000;
    var pct = elapsed / 86400000 * 100;
    var sec = Math.floor(elapsed / 1000);
    var hh = U.pad2(Math.floor(sec / 3600));
    var mm = U.pad2(Math.floor((sec % 3600) / 60));
    var ss = U.pad2(sec % 60);
    return '<div class="sx-prop-bar" aria-hidden="true">' +
      '<span class="sx-prop-lbl">DAY // LOX</span>' +
      '<span class="sx-prop-track"><i style="width:' + pct.toFixed(1) + '%"></i></span>' +
      '<span class="sx-prop-clk">T+ ' + hh + ':' + mm + ':' + ss + '</span></div>';
  }

  /* ---------------- 星舰蓝图线框水印（保留兼容） ---------------- */
  function starshipBlueprintSvg() {
    return '';
  }

  /* ---------------- FIRE 2D 地球地平线与抛物线飞行剖面 ---------------- */
  function escapeTrajectorySvg(tier) {
    var nodes = [
      { key: 'earth', x: 24, y: 50, label: 'EARTH' },
      { key: 'lean', x: 102, y: 31, label: 'LEO · LEAN' },
      { key: 'regular', x: 194, y: 18, label: 'GTO · REG' },
      { key: 'fat', x: 294, y: 12, label: 'MARS · FAT' },
    ];
    var targetIdx = tier === 'lean' ? 1 : (tier === 'fat' ? 3 : 2);
    var pathD = 'M24 50 C 78 30, 146 16, 294 12';
    var circles = nodes.map(function (n, idx) {
      var active = idx === targetIdx;
      var reached = idx <= targetIdx;
      return '<g>' +
        (active ? '<circle cx="' + n.x + '" cy="' + n.y + '" r="7.5" fill="none" stroke="var(--dividend)" stroke-width="1.2" opacity=".85"/>' : '') +
        '<circle cx="' + n.x + '" cy="' + n.y + '" r="' + (active ? 3.5 : 2.3) + '" fill="' +
        (active ? 'var(--dividend)' : (reached ? 'var(--text)' : 'var(--text-3)')) + '"/>' +
        '<text x="' + n.x + '" y="' + (idx === 0 ? 64 : (n.y + 15)) + '" text-anchor="' +
        (idx === 0 ? 'start' : (idx === 3 ? 'end' : 'middle')) + '" fill="' +
        (active ? 'var(--text)' : 'var(--text-3)') + '" font-size="7.2" font-family="var(--mono)" letter-spacing="0.08em">' +
        n.label + '</text></g>';
    }).join('');
    return '<div class="sx-traj-wrap" aria-hidden="true">' +
      '<svg viewBox="0 0 320 74" class="sx-traj-svg">' +
      /* 地球弧形地平线 */
      '<path d="M-20 76 Q 160 40 340 76" fill="none" stroke="var(--line)" stroke-width="1"/>' +
      '<path d="' + pathD + '" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="3 3"/>' +
      '<path d="' + pathD + '" fill="none" stroke="var(--text)" stroke-width="1.4" opacity=".85"/>' +
      circles + '</svg></div>';
  }

  /* ---------------- 极简深空地平线背景（Webcast Feed） ---------------- */
  function mountBackdrop() {
    if (document.getElementById('sx-space-bg')) return;
    var el = document.createElement('div');
    el.id = 'sx-space-bg';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML =
      '<div class="sx-bg-stars"></div>' +
      '<svg class="sx-bg-orbit" viewBox="0 0 1200 320" preserveAspectRatio="xMidYMin slice">' +
      '<path d="M-80 280 Q 600 18 1280 280" fill="none" stroke="currentColor" stroke-width="1" opacity=".20"/>' +
      '<circle r="2.2" fill="currentColor" class="sx-sat"><animateMotion dur="32s" repeatCount="indefinite" path="M-80 280 Q 600 18 1280 280"/></circle>' +
      '</svg>';
    var app = document.getElementById('app');
    if (app && app.parentNode) app.parentNode.insertBefore(el, app);
    else document.body.insertBefore(el, document.body.firstChild);
  }

  /* ---------------- 全屏 SpaceX 发射直播级助推器回收 ---------------- */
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

    /* 13 台猛禽着陆引擎集群（1 中 + 4 内 + 8 外） */
    var engPts = [{ x: 24, y: 24 }];
    for (var ei = 0; ei < 4; ei++) {
      var ea = (ei * 90) * Math.PI / 180;
      engPts.push({ x: 24 + 8 * Math.cos(ea), y: 24 + 8 * Math.sin(ea) });
    }
    for (var eo = 0; eo < 8; eo++) {
      var eb = (eo * 45 + 22.5) * Math.PI / 180;
      engPts.push({ x: 24 + 16 * Math.cos(eb), y: 24 + 16 * Math.sin(eb) });
    }
    var engSvg = engPts.map(function (pt, idx) {
      return '<circle class="sx-sp-eng" data-idx="' + idx + '" cx="' + pt.x.toFixed(1) + '" cy="' + pt.y.toFixed(1) +
        '" r="2.2" fill="#FFFFFF" stroke="rgba(255,255,255,0.35)" stroke-width="0.8"/>';
    }).join('');

    var splash = document.createElement('div');
    splash.id = 'sx-launch-splash';
    splash.setAttribute('role', 'dialog');
    splash.setAttribute('aria-label', 'SpaceX 星舰回收直播动画');
    splash.innerHTML =
      '<div class="sx-sp-stars" aria-hidden="true"></div>' +
      '<div class="sx-sp-hud">' +
      '<div class="sx-sp-top">' +
      '<span class="sx-feed-tag sx-sp-live"><i class="sx-live-dot" aria-hidden="true"></i>LIVE | STARBASE PAD · ONBOARD</span>' +
      '<button type="button" class="sx-sp-skip" data-sx-skip="1">SKIP // 跳过</button>' +
      '</div>' +
      '<div class="sx-sp-stage" aria-hidden="true">' +
      '<svg class="sx-sp-scene" viewBox="0 0 360 480">' +
      '<defs>' +
      '<linearGradient id="sxBoosterMetal" x1="0" x2="1" y1="0" y2="0">' +
      '<stop offset="0%" stop-color="#27272A"/><stop offset="28%" stop-color="#F4F4F5"/>' +
      '<stop offset="56%" stop-color="#A1A1AA"/><stop offset="100%" stop-color="#18181B"/></linearGradient>' +
      '<linearGradient id="sxPlumeOuter" x1="0" x2="0" y1="0" y2="1">' +
      '<stop offset="0%" stop-color="#FFFFFF"/><stop offset="28%" stop-color="#E0F2FE"/>' +
      '<stop offset="68%" stop-color="#FF7A2F"/><stop offset="100%" stop-color="rgba(255,90,60,0)"/></linearGradient>' +
      '</defs>' +
      '<line x1="20" y1="426" x2="340" y2="426" stroke="rgba(255,255,255,.32)" stroke-width="1"/>' +
      '<g class="sx-sp-steam" id="sx-sp-steam">' +
      '<ellipse cx="195" cy="422" rx="28" ry="8" fill="none" stroke="#FFFFFF" stroke-width="1.6" opacity="0"/>' +
      '<ellipse cx="195" cy="422" rx="46" ry="12" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="1.2" opacity="0"/>' +
      '</g>' +
      '<g class="sx-sp-tower" stroke="rgba(255,255,255,.45)" fill="none" stroke-width="1.6">' +
      '<rect x="74" y="114" width="38" height="312" stroke="rgba(255,255,255,.65)" stroke-width="1.6"/>' +
      '<path d="M74 144l38 30M112 144l-38 30M74 204l38 30M112 204l-38 30M74 264l38 30M112 264l-38 30M74 324l38 30M112 324l-38 30M74 384l38 30M112 384l-38 30" stroke-width="1" opacity=".6"/>' +
      '<rect x="66" y="106" width="54" height="8" fill="#111111" stroke="rgba(255,255,255,.65)" stroke-width="1.2"/>' +
      '<circle cx="93" cy="102" r="2.2" fill="#E0312F" stroke="none"/>' +
      '</g>' +
      '<g id="sx-sp-arm-top" transform="translate(112,226)">' +
      '<rect x="0" y="-6" width="114" height="8" rx="1" fill="#27272A" stroke="#FFFFFF" stroke-width="1"/>' +
      '<rect x="92" y="-10" width="8" height="16" rx="1" fill="#FFFFFF" stroke="none"/></g>' +
      '<g id="sx-sp-arm-bot" transform="translate(112,240)">' +
      '<rect x="0" y="-2" width="106" height="6" rx="1" fill="#18181B" stroke="rgba(255,255,255,.55)" stroke-width="0.9"/></g>' +
      '<g id="sx-sp-booster" transform="translate(195, -20)">' +
      '<rect x="-24" y="-128" width="10" height="10" fill="#52525B" stroke="#E4E4E7" stroke-width="0.8"/>' +
      '<rect x="14" y="-128" width="10" height="10" fill="#52525B" stroke="#E4E4E7" stroke-width="0.8"/>' +
      '<rect x="-15" y="-142" width="30" height="168" rx="2" fill="url(#sxBoosterMetal)" stroke="#FFFFFF" stroke-width="0.7"/>' +
      '<rect x="-20" y="-114" width="6" height="4" fill="#FFFFFF"/>' +
      '<rect x="14" y="-114" width="6" height="4" fill="#FFFFFF"/>' +
      '<rect x="-15" y="-142" width="30" height="10" rx="1" fill="#09090B"/>' +
      '<text x="0" y="-56" text-anchor="middle" fill="#09090B" font-size="7.5" font-weight="800" letter-spacing="2" transform="rotate(-90 0 -56)" font-family="var(--mono)">SPACEX</text>' +
      '<path d="M-12 26l-3 9h7l-1-9M-3 26l-2 9h6l-1-9M6 26l-2 9h7l-2-9" fill="#18181B" stroke="#A1A1AA" stroke-width="0.7"/>' +
      '<g id="sx-sp-plume">' +
      '<path d="M-12 34 Q0 142 12 34 Z" fill="url(#sxPlumeOuter)"/>' +
      '<path d="M-5 34 Q0 88 5 34 Z" fill="#FFFFFF" opacity=".94"/>' +
      '</g></g>' +
      '<g stroke="rgba(255,255,255,.30)" font-family="var(--mono)" font-size="7.5" fill="rgba(255,255,255,.62)">' +
      '<line x1="308" y1="100" x2="308" y2="426" stroke-width="0.9"/>' +
      '<text x="314" y="108">15KM</text><text x="314" y="188">10KM</text>' +
      '<text x="314" y="268">05KM</text><text x="314" y="348">01KM</text>' +
      '<text x="314" y="424">PAD</text></g>' +
      '</svg>' +
      '<div class="sx-sp-wordmark" id="sx-sp-wordmark">' + spacexWordmark() + '<span>ORBITAL DIVIDEND TELEMETRY</span></div>' +
      '</div>' +
      /* 底部直播级三分栏遥测条 */
      '<div class="sx-sp-webcast">' +
      '<div class="sx-sp-wc-left">' +
      '<svg viewBox="0 0 184 56" class="sx-sp-wc-svg" aria-hidden="true">' +
      '<path d="' + arcPath(28, 31, 22, 1) + '" fill="none" stroke="rgba(255,255,255,.2)" stroke-width="2" stroke-linecap="round"/>' +
      '<path id="sx-sp-spd-arc" d="' + arcPath(28, 31, 22, 1) + '" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round"/>' +
      '<text id="sx-sp-vel" x="28" y="31" text-anchor="middle" fill="#FFFFFF" font-family="var(--mono)" font-size="9" font-weight="700">1680</text>' +
      '<text x="28" y="42" text-anchor="middle" fill="rgba(255,255,255,.52)" font-family="var(--mono)" font-size="5.5" letter-spacing="0.08em">KM/H</text>' +
      '<path d="' + arcPath(86, 31, 22, 1) + '" fill="none" stroke="rgba(255,255,255,.2)" stroke-width="2" stroke-linecap="round"/>' +
      '<path id="sx-sp-alt-arc" d="' + arcPath(86, 31, 22, 1) + '" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round"/>' +
      '<text id="sx-sp-alt" x="86" y="31" text-anchor="middle" fill="#FFFFFF" font-family="var(--mono)" font-size="9" font-weight="700">14.8</text>' +
      '<text x="86" y="42" text-anchor="middle" fill="rgba(255,255,255,.52)" font-family="var(--mono)" font-size="5.5" letter-spacing="0.08em">KM</text>' +
      '<g transform="translate(128,4)">' + engSvg + '</g>' +
      '</svg>' +
      '<div class="sx-sp-props">' +
      '<div><span>LOX</span><span class="sx-sp-ptrack"><i id="sx-sp-lox" style="width:18%"></i></span></div>' +
      '<div><span>CH4</span><span class="sx-sp-ptrack"><i id="sx-sp-ch4" style="width:20%"></i></span></div>' +
      '</div></div>' +
      '<div class="sx-sp-wc-mid">' +
      '<div class="sx-sp-clock" id="sx-sp-clock">T+ 00:06:48</div>' +
      '<div class="sx-sp-phase" id="sx-sp-phase">ENTRY BURN</div>' +
      '<svg viewBox="0 0 220 26" class="sx-sp-arc-svg" aria-hidden="true">' +
      '<path d="M12 20 Q 110 2 208 20" fill="none" stroke="rgba(255,255,255,.24)" stroke-width="1.2"/>' +
      '<path id="sx-sp-tl-arc" d="M12 20 Q 110 2 208 20" fill="none" stroke="#FFFFFF" stroke-width="1.6" stroke-dasharray="200" stroke-dashoffset="160"/>' +
      '<circle cx="12" cy="20" r="2" fill="#FFFFFF"/>' +
      '<circle cx="77" cy="11" r="2" fill="rgba(255,255,255,.45)"/>' +
      '<circle cx="143" cy="11" r="2" fill="rgba(255,255,255,.45)"/>' +
      '<circle cx="208" cy="20" r="2" fill="rgba(255,255,255,.45)"/>' +
      '</svg></div></div></div>';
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
    var elAltArc = document.getElementById('sx-sp-alt-arc');
    var elSpdArc = document.getElementById('sx-sp-spd-arc');
    var elLox = document.getElementById('sx-sp-lox');
    var elCh4 = document.getElementById('sx-sp-ch4');
    var elClock = document.getElementById('sx-sp-clock');
    var elPhase = document.getElementById('sx-sp-phase');
    var elTlArc = document.getElementById('sx-sp-tl-arc');
    var engDots = splash.querySelectorAll('.sx-sp-eng');

    var t0 = null;
    var TOTAL = 2650;
    function frame(ts) {
      if (closed) return;
      if (t0 === null) t0 = ts;
      var elapsed = ts - t0;
      var p = Math.min(1, elapsed / TOTAL);

      var dropP = Math.min(1, p / 0.58);
      var easeDrop = 1 - Math.pow(1 - dropP, 3.2);
      var y = -20 + easeDrop * 362;
      var tilt = (1 - easeDrop) * 6.5 * Math.sin(elapsed * 0.008);
      if (booster) booster.setAttribute('transform', 'translate(195,' + y.toFixed(1) + ') rotate(' + tilt.toFixed(2) + ')');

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

      if (armTop && armBot) {
        var armP = p < 0.46 ? 0 : Math.min(1, (p - 0.46) / 0.16);
        armTop.setAttribute('transform', 'translate(112,226) rotate(' + ((1 - armP) * -18).toFixed(1) + ')');
        armBot.setAttribute('transform', 'translate(112,240) rotate(' + ((1 - armP) * 14).toFixed(1) + ')');
      }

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

      if (wordmark && p >= 0.62) wordmark.classList.add('is-visible');

      var altFrac = Math.max(0, 1 - easeDrop);
      var spdFrac = Math.max(0, 1 - Math.pow(dropP, 0.85));
      var propFrac = Math.max(2.2, 18.0 - easeDrop * 15.8);
      if (elAlt) elAlt.textContent = (altFrac * 14.8).toFixed(1);
      if (elVel) elVel.textContent = String(Math.round(spdFrac * 1680));
      if (elAltArc) elAltArc.setAttribute('d', arcPath(86, 31, 22, altFrac));
      if (elSpdArc) elSpdArc.setAttribute('d', arcPath(28, 31, 22, spdFrac));
      if (elLox) elLox.style.width = propFrac.toFixed(1) + '%';
      if (elCh4) elCh4.style.width = Math.min(100, propFrac + 2).toFixed(1) + '%';
      if (elClock) elClock.textContent = 'T+ 00:06:' + U.pad2(48 + Math.floor(p * 3.9));
      if (elTlArc) elTlArc.setAttribute('stroke-dashoffset', String(Math.round(200 * (1 - p))));

      /* 引擎点火矩阵：13 台 → 着陆减推 3 台 → 捕获关机 0 台 */
      var litEngines = p < 0.28 ? 13 : (p < 0.58 ? 3 : 0);
      for (var k = 0; k < engDots.length; k++) {
        engDots[k].setAttribute('fill', k < litEngines ? '#FFFFFF' : 'none');
      }

      if (elPhase) {
        if (p < 0.28) elPhase.textContent = 'ENTRY BURN';
        else if (p < 0.56) elPhase.textContent = 'LANDING BURN';
        else if (p < 0.72) elPhase.textContent = 'CHOPSTICK LOCK';
        else elPhase.textContent = 'BOOSTER CAUGHT ✓';
      }

      if (p < 1) rafId = requestAnimationFrame(frame);
      else closeTimer = setTimeout(dismiss, 240);
    }
    rafId = requestAnimationFrame(frame);
  }

  /* ---------------- 弧形任务时间轴 + LOX/CH4 分布条抽屉 ---------------- */
  function aiTelemetryStrip(st, s, cov) {
    if (!st || !st.hasAnyData()) return '';
    var open = !!st.ui.aiDeckOpen;
    var hs = (s.holdings || []).slice();
    var totalMv = Math.max(0, U.n0(s.totalMarketValue));
    var prog = Math.max(0, Math.min(100, Number(cov && cov.overallProgress) || 0));

    var mktMap = { stock: 'CN-A', hk: 'HK', us: 'US', etf: 'ETF', of: 'FUND' };
    var mktSums = {};
    hs.forEach(function (h) {
      var k = mktMap[h.assetType] || 'OTHER';
      mktSums[k] = (mktSums[k] || 0) + Math.max(0, U.n0(h.marketValueCny));
    });
    var mktRows = Object.keys(mktSums).map(function (k) {
      return { name: k, pct: totalMv > 0 ? mktSums[k] / totalMv * 100 : 0 };
    }).sort(function (a, b) { return b.pct - a.pct; });

    var byMv = hs.slice().sort(function (a, b) { return (b.marketValueCny || 0) - (a.marketValueCny || 0); });
    var top3Mv = byMv.slice(0, 3).reduce(function (acc, h) { return acc + Math.max(0, U.n0(h.marketValueCny)); }, 0);
    var top3Pct = totalMv > 0 ? top3Mv / totalMv * 100 : 0;
    var byYld = hs.filter(function (h) { return h.dividendYield !== null && h.dividendYield !== undefined; })
      .sort(function (a, b) { return (b.dividendYield || 0) - (a.dividendYield || 0); });
    var topYld = byYld[0] || null;
    var yldTxt = s.marketYield === null ? '—' : U.pct(s.marketYield);
    var summary = '载荷 ' + s.count + ' 只 · 息率 ' + yldTxt + ' · 覆盖 ' + cov.litCount + '/' + cov.totalCount;

    /* 抛物线任务时间轴节点 */
    var stages = [
      { t: 0, label: 'LIFTOFF', x: 18, y: 24 },
      { t: 0.25, label: 'ACCUM', x: 88, y: 12 },
      { t: 0.5, label: 'ESSENT', x: 160, y: 8 },
      { t: 0.75, label: 'QUAL', x: 232, y: 12 },
      { t: 1.0, label: 'ORBIT', x: 302, y: 24 },
    ];
    var frac = prog / 100;
    var arcLen = 290;
    var stageNodes = stages.map(function (nd) {
      var done = frac >= nd.t && (nd.t === 0 || prog > 0);
      return '<g>' +
        '<circle cx="' + nd.x + '" cy="' + nd.y + '" r="' + (done ? 2.8 : 2.1) + '" fill="' +
        (done ? 'var(--text)' : 'var(--bg)') + '" stroke="' + (done ? 'var(--text)' : 'var(--text-3)') + '" stroke-width="1.2"/>' +
        '<text x="' + nd.x + '" y="' + (nd.y + 11.5) + '" text-anchor="' +
        (nd.t === 0 ? 'start' : (nd.t === 1 ? 'end' : 'middle')) + '" fill="' +
        (done ? 'var(--text)' : 'var(--text-3)') + '" font-family="var(--mono)" font-size="6.2" letter-spacing="0.08em">' +
        nd.label + '</text></g>';
    }).join('');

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
        '<div class="sx-ai-kpi"><span>下一里程碑</span><b>' + (cov.nextItem ? U.esc(cov.nextItem.label) : 'ORBIT NOMINAL') + '</b></div>' +
        '</div>' +
        (bars ? '<div class="sx-ai-bars"><div class="sx-ai-sub">PROPELLANT // 市场轨道分布</div>' + bars + '</div>' : '') +
        '<div class="sx-ai-foot">TELEMETRY // 仅基于本机持仓实时统计，不构成任何投资建议</div>' +
        '</div>';
    }

    return '<section class="card sx-ai-strip' + (open ? ' is-open' : '') + '" aria-label="任务时间轴与分布">' +
      '<button type="button" class="sx-ai-head" data-act="toggleAiDeck" aria-expanded="' + (open ? 'true' : 'false') + '">' +
      '<div class="sx-arc-top">' +
      '<span class="sx-ai-tag">MISSION TIMELINE</span>' +
      '<span class="sx-ai-line">' + U.esc(summary) + '</span>' +
      '<span class="sx-ai-caret">' + XJ.ui.icon('chevron', 13) + '</span>' +
      '</div>' +
      '<div class="sx-arc-wrap" aria-hidden="true">' +
      '<svg viewBox="0 0 320 40" class="sx-arc-svg">' +
      '<path d="M18 24 Q 160 -4 302 24" fill="none" stroke="var(--line)" stroke-width="1.2"/>' +
      '<path d="M18 24 Q 160 -4 302 24" fill="none" stroke="var(--text)" stroke-width="1.6" stroke-dasharray="' + arcLen + '" stroke-dashoffset="' + Math.round(arcLen * (1 - frac)) + '"/>' +
      stageNodes + '</svg></div>' +
      '</button>' + panel + '</section>';
  }

  return {
    playIntro: playIntro,
    mountBackdrop: mountBackdrop,
    spacexWordmark: spacexWordmark,
    webcastGaugesSvg: webcastGaugesSvg,
    propellantDayBar: propellantDayBar,
    starshipBlueprintSvg: starshipBlueprintSvg,
    escapeTrajectorySvg: escapeTrajectorySvg,
    aiTelemetryStrip: aiTelemetryStrip,
  };
})();
