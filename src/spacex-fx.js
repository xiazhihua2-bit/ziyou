/* ==================== SpaceX 发射直播遥测 HUD（Webcast Telemetry HUD） ====================
 * 参照 Falcon 9 / Starship 发射直播与 spacex.com 官网工业美学：
 *   - webcastGaugesSvg(s, cov)  双圆弧表盘（YIELD / COVER）+ 9 机猛禽引擎点火点阵
 *   - propellantDayBar(now)     LOX / DAY 推进剂式 24 小时进度条 + 北京时间 T+ 任务时钟
 *   - aiTelemetryStrip()        弧形任务时间轴（LIFTOFF → ORBIT）+ LOX/CH4 横向分布条
 *   - escapeTrajectorySvg(tier) 2D 地球地平线 + 抛物线飞行剖面图（无 data-chart）
 *   - playIntro(force)          全屏直播级星舰回收 + 星链阵列 + 卫星中继 + AI GNC 引导 + 三分栏遥测
 *   - mountBackdrop()           高频深空轨道背景（星链列车 / 星舰 / 猎鹰9号 / 卫星持续飞越）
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
      '<path d="' + arcPath(32, 34, 24, 1) + '" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="2.4" stroke-linecap="round"/>' +
      (yldPct > 0 ? '<path d="' + arcPath(32, 34, 24, yldPct) + '" fill="none" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round"/>' : '') +
      '<text x="32" y="34" text-anchor="middle" fill="#FFFFFF" font-family="var(--mono)" font-size="11.5" font-weight="700">' + U.esc(yldTxt) + '</text>' +
      '<text x="32" y="46" text-anchor="middle" fill="rgba(255,255,255,0.52)" font-family="var(--mono)" font-size="6.4" letter-spacing="0.12em">YIELD</text>' +
      '<path d="' + arcPath(102, 34, 24, 1) + '" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="2.4" stroke-linecap="round"/>' +
      (covPct > 0 ? '<path d="' + arcPath(102, 34, 24, covPct) + '" fill="none" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round"/>' : '') +
      '<text x="102" y="34" text-anchor="middle" fill="#FFFFFF" font-family="var(--mono)" font-size="11.5" font-weight="700">' + U.esc(covTxt) + '</text>' +
      '<text x="102" y="46" text-anchor="middle" fill="rgba(255,255,255,0.52)" font-family="var(--mono)" font-size="6.4" letter-spacing="0.12em">COVER</text>' +
      '<line x1="142" y1="12" x2="142" y2="52" stroke="rgba(255,255,255,0.12)" stroke-width="1"/>' +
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
      '<path d="M-20 76 Q 160 40 340 76" fill="none" stroke="var(--line)" stroke-width="1"/>' +
      '<path d="' + pathD + '" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="3 3"/>' +
      '<path d="' + pathD + '" fill="none" stroke="var(--text)" stroke-width="1.4" opacity=".85"/>' +
      circles + '</svg></div>';
  }

  /* ---------------- 辅助：生成背景星链列车 SVG 组 ---------------- */
  function starlinkTrainSvg(pathId, dur, begin, count, gap) {
    var nodes = '';
    for (var i = 0; i < count; i++) {
      var off = (begin - i * gap).toFixed(2) + 's';
      var r = (i === 0 ? 2.4 : (i === count - 1 ? 1.4 : 1.9));
      var op = (i === 0 ? 0.95 : (0.85 - i * 0.08)).toFixed(2);
      nodes += '<g opacity="' + op + '">' +
        '<circle r="' + r + '" fill="currentColor" class="sx-sl-dot"/>' +
        (i === 0 ? '<circle r="5.5" fill="none" stroke="currentColor" stroke-width="0.6" opacity="0.45"/>' : '') +
        '<animateMotion dur="' + dur + 's" begin="' + off + '" repeatCount="indefinite" rotate="auto">' +
        '<mpath href="#' + pathId + '"/></animateMotion></g>';
    }
    /* 激光链路拖尾 */
    nodes += '<path d="M-' + (count * 12) + ' 0 L0 0" stroke="currentColor" stroke-width="0.7" stroke-dasharray="4 3" opacity="0.42">' +
      '<animateMotion dur="' + dur + 's" begin="' + begin + 's" repeatCount="indefinite" rotate="auto">' +
      '<mpath href="#' + pathId + '"/></animateMotion></path>';
    return '<g class="sx-sat-group sx-train">' + nodes + '</g>';
  }

  /* ---------------- 宇宙与星系背景层（日间星图太阳仪 / 夜间银河弯月星云） ---------------- */
  function buildCosmosSvg() {
    function spiralArm(arms, turns, rStart, rEnd, step, phase) {
      var pts = [];
      for (var i = 0; i <= step; i++) {
        var t = i / step;
        var ang = t * Math.PI * 2 * turns + phase;
        var r = rStart + (rEnd - rStart) * Math.pow(t, 1.08);
        pts.push((r * Math.cos(ang)).toFixed(1) + ',' + (r * Math.sin(ang)).toFixed(1));
      }
      return 'M' + pts.join(' L');
    }

    var gal1Arms = '';
    for (var a = 0; a < 4; a++) {
      var ph = a * Math.PI / 2;
      gal1Arms += '<path d="' + spiralArm(4, 1.35, 10, 148, 34, ph) + '" fill="none" stroke="' +
        (a % 2 === 0 ? 'var(--cos-gal-arm)' : 'var(--cos-gal-arm2)') +
        '" stroke-width="' + (a % 2 === 0 ? '2.4' : '1.4') + '" stroke-linecap="round"/>';
    }
    var gal2Arms =
      '<path d="' + spiralArm(2, 1.15, 6, 82, 26, 0) + '" fill="none" stroke="var(--cos-gal-arm2)" stroke-width="1.8" stroke-linecap="round"/>' +
      '<path d="' + spiralArm(2, 1.15, 6, 82, 26, Math.PI) + '" fill="none" stroke="var(--cos-gal-arm)" stroke-width="1.5" stroke-linecap="round"/>';

    /* 日间太阳仪刻度（24 条细射线） */
    var sunTicks = '';
    for (var st = 0; st < 24; st++) {
      var sa = st * Math.PI / 12;
      var r0 = st % 3 === 0 ? 48 : 54;
      var r1 = st % 3 === 0 ? 74 : 64;
      sunTicks += '<line x1="' + (r0 * Math.cos(sa)).toFixed(1) + '" y1="' + (r0 * Math.sin(sa)).toFixed(1) +
        '" x2="' + (r1 * Math.cos(sa)).toFixed(1) + '" y2="' + (r1 * Math.sin(sa)).toFixed(1) +
        '" stroke="rgba(217,119,6,.36)" stroke-width="' + (st % 3 === 0 ? '1.3' : '0.8') + '"/>';
    }

    /* 夜间闪烁深空繁星（36 颗确定性分布） */
    var nightStars = '';
    for (var ns = 0; ns < 36; ns++) {
      var nx = (((ns * 97.3 + 41.2) % 100) / 100 * 1440).toFixed(1);
      var ny = (((ns * 61.7 + 17.9) % 100) / 100 * 900).toFixed(1);
      var nr = (0.8 + (ns % 4) * 0.48).toFixed(2);
      var dur = (2.6 + (ns % 5) * 0.7).toFixed(1);
      var delay = (-((ns * 0.73) % 4)).toFixed(2);
      nightStars += '<circle class="sx-star-tw" cx="' + nx + '" cy="' + ny + '" r="' + nr +
        '" fill="var(--cos-star)" style="animation-duration:' + dur + 's;animation-delay:' + delay + 's"/>';
    }

    return '<svg class="sx-bg-cosmos" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
      '<defs>' +
      '<radialGradient id="sxCosGalCore1" cx="50%" cy="50%" r="50%">' +
      '<stop offset="0%" stop-color="var(--cos-gal-core)" stop-opacity="1"/>' +
      '<stop offset="42%" stop-color="var(--cos-gal-arm)" stop-opacity="0.38"/>' +
      '<stop offset="100%" stop-color="var(--cos-gal-arm2)" stop-opacity="0"/>' +
      '</radialGradient>' +
      '<radialGradient id="sxCosGalCore2" cx="50%" cy="50%" r="50%">' +
      '<stop offset="0%" stop-color="var(--cos-gal-arm2)" stop-opacity="0.72"/>' +
      '<stop offset="100%" stop-color="var(--cos-gal-arm2)" stop-opacity="0"/>' +
      '</radialGradient>' +
      '<radialGradient id="sxCosSunGlow" cx="50%" cy="50%" r="50%">' +
      '<stop offset="0%" stop-color="rgba(245,158,11,.50)"/>' +
      '<stop offset="35%" stop-color="rgba(251,191,36,.22)"/>' +
      '<stop offset="100%" stop-color="rgba(251,191,36,0)"/>' +
      '</radialGradient>' +
      '<radialGradient id="sxCosMoonGlow" cx="50%" cy="50%" r="50%">' +
      '<stop offset="0%" stop-color="rgba(226,232,240,.30)"/>' +
      '<stop offset="55%" stop-color="rgba(147,197,253,.12)"/>' +
      '<stop offset="100%" stop-color="rgba(147,197,253,0)"/>' +
      '</radialGradient>' +
      '<linearGradient id="sxCosMilkyWay" x1="0" y1="1" x2="1" y2="0">' +
      '<stop offset="0%" stop-color="rgba(56,189,248,0)"/>' +
      '<stop offset="28%" stop-color="rgba(99,102,241,.14)"/>' +
      '<stop offset="55%" stop-color="rgba(148,197,255,.18)"/>' +
      '<stop offset="82%" stop-color="rgba(192,132,252,.13)"/>' +
      '<stop offset="100%" stop-color="rgba(192,132,252,0)"/>' +
      '</linearGradient>' +
      '<linearGradient id="sxCosMeteorGrad" x1="0" y1="0" x2="1" y2="0">' +
      '<stop offset="0%" stop-color="rgba(255,255,255,0)"/>' +
      '<stop offset="100%" stop-color="rgba(226,242,255,.95)"/>' +
      '</linearGradient>' +
      '<mask id="sxCosMoonMask">' +
      '<rect x="-50" y="-50" width="100" height="100" fill="white"/>' +
      '<circle cx="11" cy="-9" r="24" fill="black"/>' +
      '</mask>' +
      '</defs>' +

      /* ---- 夜间专属：银河星带 / 闪烁星海 / 弯月 / 流星 ---- */
      '<g class="sx-cos-night">' +
      '<polygon points="-120,860 320,980 1540,40 1120,-80" fill="url(#sxCosMilkyWay)"/>' +
      nightStars +
      '<g transform="translate(1245 128)">' +
      '<circle r="92" fill="url(#sxCosMoonGlow)"/>' +
      '<circle r="27" fill="rgba(241,245,249,.88)" mask="url(#sxCosMoonMask)"/>' +
      '</g>' +
      '<line class="sx-meteor sx-m1" x1="180" y1="110" x2="360" y2="195" stroke="url(#sxCosMeteorGrad)" stroke-width="1.6" stroke-linecap="round"/>' +
      '<line class="sx-meteor sx-m2" x1="920" y1="240" x2="1110" y2="335" stroke="url(#sxCosMeteorGrad)" stroke-width="1.3" stroke-linecap="round"/>' +
      '</g>' +

      /* ---- 日间专属：太阳星盘 / 日冕光晕 / 黄道星图 ---- */
      '<g class="sx-cos-day">' +
      '<g transform="translate(1240 124)">' +
      '<circle r="150" fill="url(#sxCosSunGlow)"/>' +
      '<circle r="34" fill="rgba(245,158,11,.24)" stroke="rgba(217,119,6,.42)" stroke-width="1.2"/>' +
      '<circle r="18" fill="rgba(245,158,11,.42)"/>' +
      '<circle r="68" fill="none" stroke="rgba(217,119,6,.24)" stroke-width="0.9" stroke-dasharray="4 6"/>' +
      '<g class="sx-gal-spin-slow">' + sunTicks + '</g>' +
      '</g>' +
      '<circle cx="195" cy="705" r="145" fill="none" stroke="rgba(2,132,199,.14)" stroke-width="0.9" stroke-dasharray="2 7"/>' +
      '<circle cx="195" cy="705" r="210" fill="none" stroke="rgba(100,116,139,.11)" stroke-width="0.8"/>' +
      '</g>' +

      /* ---- 双态共享：倾斜螺旋星系 ×2 + 土星环行星 + 星座连线 ---- */
      '<g class="sx-cos-galaxy-1" transform="translate(1110 255) rotate(-22) scale(1 0.44)">' +
      '<circle r="150" fill="url(#sxCosGalCore1)"/>' +
      '<g class="sx-gal-spin">' + gal1Arms + '</g>' +
      '<circle r="12" fill="var(--cos-gal-core)"/>' +
      '</g>' +

      '<g class="sx-cos-galaxy-2" transform="translate(225 695) rotate(26) scale(1 0.48)">' +
      '<circle r="86" fill="url(#sxCosGalCore2)"/>' +
      '<g class="sx-gal-spin-rev">' + gal2Arms + '</g>' +
      '<circle r="7" fill="var(--cos-gal-arm)"/>' +
      '</g>' +

      '<g class="sx-cos-planet" transform="translate(182 212) rotate(-18)">' +
      '<ellipse cx="0" cy="0" rx="58" ry="14" fill="none" stroke="var(--cos-planet-ring)" stroke-width="2.2" opacity="0.55"/>' +
      '<circle r="24" fill="var(--cos-planet)" stroke="var(--cos-planet-ring)" stroke-width="1"/>' +
      '<ellipse cx="0" cy="0" rx="44" ry="10" fill="none" stroke="var(--cos-planet-ring)" stroke-width="1.2" opacity="0.8"/>' +
      '</g>' +

      '<g class="sx-cos-constellation" fill="var(--cos-const)" stroke="var(--cos-const)" stroke-width="0.9">' +
      '<polyline points="72,380 128,430 196,408 248,468 292,438" fill="none" opacity="0.72"/>' +
      '<circle cx="72" cy="380" r="2.6"/><circle cx="128" cy="430" r="2.1"/><circle cx="196" cy="408" r="2.8"/>' +
      '<circle cx="248" cy="468" r="2.2"/><circle cx="292" cy="438" r="2.5"/>' +
      '<polyline points="1165,520 1230,565 1295,535 1352,602 1285,648" fill="none" opacity="0.68"/>' +
      '<circle cx="1165" cy="520" r="2.4"/><circle cx="1230" cy="565" r="2.9"/><circle cx="1295" cy="535" r="2.1"/>' +
      '<circle cx="1352" cy="602" r="2.6"/><circle cx="1285" cy="648" r="2.0"/>' +
      '</g>' +
      '</svg>';
  }

  /* ---------------- 高频深空轨道背景（星链 / 星舰 / 猎鹰9 / 卫星） ---------------- */
  function mountBackdrop() {
    if (!document.getElementById('sx-space-bg')) {
      var el = document.createElement('div');
      el.id = 'sx-space-bg';
      el.setAttribute('aria-hidden', 'true');
      el.innerHTML =
        '<div class="sx-bg-nebula"></div>' +
        '<div class="sx-bg-grid"></div>' +
        '<div class="sx-bg-stars"></div>' +
        buildCosmosSvg() +
        '<div class="sx-bg-limb"></div>';
      var app = document.getElementById('app');
      if (app && app.parentNode) app.parentNode.insertBefore(el, app);
      else document.body.insertBefore(el, document.body.firstChild);
    }
    if (document.getElementById('sx-space-fg')) return;
    var fg = document.createElement('div');
    fg.id = 'sx-space-fg';
    fg.setAttribute('aria-hidden', 'true');
    fg.innerHTML =
      '<svg class="sx-bg-orbit" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">' +
      '<defs>' +
      /* 5 条跨全屏的轨道弧线 */
      '<path id="sx-orb-1" d="M-160 220 Q 720 -60 1600 280"/>' +
      '<path id="sx-orb-2" d="M-180 620 Q 680 120 1620 420"/>' +
      '<path id="sx-orb-3" d="M-140 860 C 320 560, 960 240, 1580 60"/>' +
      '<path id="sx-orb-4" d="M1600 800 Q 740 520 -180 680"/>' +
      '<path id="sx-orb-5" d="M-120 140 Q 720 460 1560 760"/>' +
      '<linearGradient id="sxBgPlume" x1="1" x2="0" y1="0" y2="0">' +
      '<stop offset="0%" stop-color="currentColor" stop-opacity="0.95"/>' +
      '<stop offset="45%" stop-color="#38BDF8" stop-opacity="0.68"/>' +
      '<stop offset="100%" stop-color="currentColor" stop-opacity="0"/>' +
      '</linearGradient>' +
      '</defs>' +

      /* 轨道参考发丝线 */
      '<g fill="none" stroke="currentColor" stroke-width="0.8">' +
      '<use href="#sx-orb-1" opacity="0.14" stroke-dasharray="6 8"/>' +
      '<use href="#sx-orb-2" opacity="0.11"/>' +
      '<use href="#sx-orb-3" opacity="0.13" stroke-dasharray="3 6"/>' +
      '<use href="#sx-orb-4" opacity="0.10"/>' +
      '<use href="#sx-orb-5" opacity="0.11" stroke-dasharray="4 10"/>' +
      '</g>' +

      /* 2 列高频星链卫星列车（每列 7 颗，激光互联） */
      starlinkTrainSvg('sx-orb-1', 8.5, -1.2, 7, 0.22) +
      starlinkTrainSvg('sx-orb-4', 11.0, -5.0, 7, 0.26) +

      /* 火箭 1：Starship 星舰高速掠过 */
      '<g class="sx-sat-group sx-bg-rocket">' +
      '<path d="M-54 0 Q -24 -4 -10 0 Q -24 4 -54 0 Z" fill="url(#sxBgPlume)"/>' +
      '<path d="M-10 -3 L10 -3 L18 0 L10 3 L-10 3 Z" fill="currentColor" opacity="0.9"/>' +
      '<path d="M-10 -3 L-15 -8 L-5 -3 Z M-10 3 L-15 8 L-5 3 Z" fill="currentColor" opacity="0.72"/>' +
      '<path d="M8 -3 L11 -6 L13 -3 Z M8 3 L11 6 L13 3 Z" fill="currentColor" opacity="0.72"/>' +
      '<animateMotion dur="7.5s" begin="-2.2s" repeatCount="indefinite" rotate="auto"><mpath href="#sx-orb-3"/></animateMotion>' +
      '</g>' +

      /* 火箭 2：Falcon 9 猎鹰九号爬升 */
      '<g class="sx-sat-group sx-bg-rocket">' +
      '<path d="M-46 0 L-12 -2.6 L-12 2.6 Z" fill="url(#sxBgPlume)"/>' +
      '<rect x="-12" y="-2.2" width="24" height="4.4" rx="1" fill="currentColor" opacity="0.88"/>' +
      '<path d="M12 -2.6 Q 19 0 12 2.6 Z" fill="currentColor" opacity="0.92"/>' +
      '<line x1="-10" y1="-4.8" x2="-8" y2="-2.2" stroke="currentColor" stroke-width="1"/>' +
      '<line x1="-10" y1="4.8" x2="-8" y2="2.2" stroke="currentColor" stroke-width="1"/>' +
      '<animateMotion dur="9.8s" begin="-6.1s" repeatCount="indefinite" rotate="auto"><mpath href="#sx-orb-2"/></animateMotion>' +
      '</g>' +

      /* 卫星 1：双太阳翼轨道遥测卫星 */
      '<g class="sx-sat-group sx-bg-sat">' +
      '<rect x="-4" y="-3" width="8" height="6" fill="currentColor" opacity="0.9"/>' +
      '<rect x="-16" y="-2.2" width="10" height="4.4" fill="none" stroke="currentColor" stroke-width="0.9" opacity="0.75"/>' +
      '<rect x="6" y="-2.2" width="10" height="4.4" fill="none" stroke="currentColor" stroke-width="0.9" opacity="0.75"/>' +
      '<circle cx="0" cy="0" r="1.4" fill="#38BDF8" class="sx-beacon"/>' +
      '<animateMotion dur="6.4s" begin="-1.5s" repeatCount="indefinite" rotate="auto"><mpath href="#sx-orb-5"/></animateMotion>' +
      '</g>' +

      /* 卫星 2：中继通信卫星 */
      '<g class="sx-sat-group sx-bg-sat">' +
      '<rect x="-3.5" y="-2.5" width="7" height="5" fill="currentColor" opacity="0.85"/>' +
      '<line x1="-14" y1="0" x2="14" y2="0" stroke="currentColor" stroke-width="1.2" opacity="0.65"/>' +
      '<rect x="-14" y="-3" width="8" height="6" fill="none" stroke="currentColor" stroke-width="0.8" opacity="0.65"/>' +
      '<rect x="6" y="-3" width="8" height="6" fill="none" stroke="currentColor" stroke-width="0.8" opacity="0.65"/>' +
      '<circle cx="0" cy="0" r="1.2" fill="#FFFFFF" class="sx-beacon"/>' +
      '<animateMotion dur="8.9s" begin="-4.3s" repeatCount="indefinite" rotate="auto"><mpath href="#sx-orb-1"/></animateMotion>' +
      '</g>' +

      /* 卫星 3：Dragon 龙飞船轮廓 */
      '<g class="sx-sat-group sx-bg-sat">' +
      '<path d="M-8 -3.2 L3 -3.2 L9 0 L3 3.2 L-8 3.2 Z" fill="currentColor" opacity="0.8"/>' +
      '<path d="M-12 -1.6 L-8 -3 L-8 3 L-12 1.6 Z" fill="none" stroke="currentColor" stroke-width="0.8" opacity="0.6"/>' +
      '<circle cx="2" cy="0" r="1.2" fill="#38BDF8" class="sx-beacon"/>' +
      '<animateMotion dur="12.5s" begin="-8.4s" repeatCount="indefinite" rotate="auto"><mpath href="#sx-orb-4"/></animateMotion>' +
      '</g>' +
      '</svg>';
    document.body.appendChild(fg);
  }

  /* ---------------- 全屏 SpaceX 发射直播级助推器回收（星链 + 卫星 + AI GNC） ---------------- */
  function playIntro(force) {
    /* 开屏火箭回收动画已按需求关闭 */
    return;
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

    /* 顶部星链 V2 卫星阵列节点 */
    var slNodes = '';
    for (var si = 0; si < 6; si++) {
      slNodes += '<circle class="sx-sp-sl-dot" cx="' + (si * 16) + '" cy="0" r="' + (si === 5 ? 2.6 : 1.9) + '" fill="#FFFFFF"/>';
    }

    var splash = document.createElement('div');
    splash.id = 'sx-launch-splash';
    splash.setAttribute('role', 'dialog');
    splash.setAttribute('aria-label', 'SpaceX 星舰回收直播动画');
    splash.innerHTML =
      '<div class="sx-sp-stars" aria-hidden="true"></div>' +
      '<div class="sx-sp-grid-bg" aria-hidden="true"></div>' +
      '<div class="sx-sp-hud">' +
      /* 顶部直播状态栏 */
      '<div class="sx-sp-top">' +
      '<div class="sx-sp-top-l">' +
      '<span class="sx-feed-tag sx-sp-live"><i class="sx-live-dot" aria-hidden="true"></i>LIVE | STARBASE PAD A · FLIGHT TELEMETRY</span>' +
      '<span class="sx-sp-chip">STARLINK UPLINK</span>' +
      '<span class="sx-sp-chip is-ai">AI GNC: AUTO</span>' +
      '</div>' +
      '<button type="button" class="sx-sp-skip" data-sx-skip="1">SKIP // 跳过</button>' +
      '</div>' +

      /* 主舞台 SVG */
      '<div class="sx-sp-stage" aria-hidden="true">' +
      '<svg class="sx-sp-scene" viewBox="0 0 420 500">' +
      '<defs>' +
      '<linearGradient id="sxBoosterMetal" x1="0" x2="1" y1="0" y2="0">' +
      '<stop offset="0%" stop-color="#1E1E22"/><stop offset="26%" stop-color="#F8FAFC"/>' +
      '<stop offset="52%" stop-color="#A1A1AA"/><stop offset="82%" stop-color="#27272A"/>' +
      '<stop offset="100%" stop-color="#09090B"/></linearGradient>' +
      '<linearGradient id="sxPlumeOuter" x1="0" x2="0" y1="0" y2="1">' +
      '<stop offset="0%" stop-color="#FFFFFF"/><stop offset="24%" stop-color="#BAE6FD"/>' +
      '<stop offset="58%" stop-color="#FF8A3D"/><stop offset="100%" stop-color="rgba(255,90,40,0)"/></linearGradient>' +
      '<linearGradient id="sxLimbGlow" x1="0" x2="0" y1="0" y2="1">' +
      '<stop offset="0%" stop-color="rgba(56,189,248,0.34)"/><stop offset="100%" stop-color="rgba(56,189,248,0)"/></linearGradient>' +
      '<linearGradient id="sxBeam" x1="0" x2="0" y1="0" y2="1">' +
      '<stop offset="0%" stop-color="rgba(56,189,248,0.28)"/><stop offset="100%" stop-color="rgba(56,189,248,0)"/></linearGradient>' +
      '</defs>' +

      /* 地球大气弧形地平线与高空轨道线 */
      '<path d="M-20 112 Q 210 24 440 112" fill="none" stroke="rgba(186,230,253,0.45)" stroke-width="1.2"/>' +
      '<path d="M-20 112 Q 210 24 440 112 L440 144 Q 210 62 -20 144 Z" fill="url(#sxLimbGlow)" opacity="0.5"/>' +
      '<path d="M-10 86 Q 210 8 430 86" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="0.8" stroke-dasharray="4 6"/>' +

      /* 顶部星链 V2 卫星列车 + 激光链路 */
      '<g id="sx-sp-starlink" transform="translate(20,56) rotate(-5)">' +
      '<line x1="0" y1="0" x2="80" y2="0" stroke="rgba(125,211,252,0.58)" stroke-width="0.9" stroke-dasharray="3 2"/>' +
      slNodes +
      '<text x="0" y="-8" fill="rgba(186,230,253,0.8)" font-family="var(--mono)" font-size="6.8" letter-spacing="0.12em">STARLINK V2</text>' +
      '</g>' +

      /* 轨道遥测卫星 + 下行波束 */
      '<g id="sx-sp-sat" transform="translate(328,74)">' +
      '<polygon points="0,4 -42,130 42,130" fill="url(#sxBeam)" opacity="0.32"/>' +
      '<rect x="-6" y="-4" width="12" height="8" fill="#E4E4E7" stroke="#FFFFFF" stroke-width="0.6"/>' +
      '<rect x="-24" y="-3" width="16" height="6" fill="none" stroke="#7DD3FC" stroke-width="0.9"/>' +
      '<rect x="8" y="-3" width="16" height="6" fill="none" stroke="#7DD3FC" stroke-width="0.9"/>' +
      '<circle cx="0" cy="0" r="1.8" fill="#38BDF8"/>' +
      '<text x="0" y="-10" text-anchor="middle" fill="rgba(255,255,255,0.68)" font-family="var(--mono)" font-size="6.2" letter-spacing="0.1em">SAT RELAY</text>' +
      '</g>' +

      /* AI GNC 预测着陆轨迹虚线 */
      '<path d="M236 112 C 232 210, 224 285, 224 358" fill="none" stroke="rgba(56,189,248,0.42)" stroke-width="1" stroke-dasharray="4 4"/>' +
      '<text x="242" y="130" fill="rgba(125,211,252,0.72)" font-family="var(--mono)" font-size="6.5" letter-spacing="0.08em">AI GNC PATH</text>' +

      /* 发射台基准面 */
      '<line x1="20" y1="446" x2="400" y2="446" stroke="rgba(255,255,255,0.34)" stroke-width="1"/>' +
      '<line x1="40" y1="452" x2="380" y2="452" stroke="rgba(255,255,255,0.12)" stroke-width="0.8" stroke-dasharray="6 4"/>' +

      /* 着陆冲击波/低温蒸汽环 */
      '<g class="sx-sp-steam" id="sx-sp-steam">' +
      '<ellipse cx="224" cy="442" rx="28" ry="8" fill="none" stroke="#FFFFFF" stroke-width="1.8" opacity="0"/>' +
      '<ellipse cx="224" cy="442" rx="46" ry="12" fill="none" stroke="rgba(186,230,253,0.68)" stroke-width="1.2" opacity="0"/>' +
      '<ellipse cx="224" cy="442" rx="64" ry="16" fill="none" stroke="rgba(255,255,255,0.34)" stroke-width="0.9" opacity="0"/>' +
      '</g>' +

      /* 机械筷子发射塔（Mechazilla） */
      '<g class="sx-sp-tower" stroke="rgba(255,255,255,0.48)" fill="none" stroke-width="1.5">' +
      '<rect x="92" y="128" width="42" height="318" stroke="rgba(255,255,255,0.7)" stroke-width="1.6"/>' +
      '<path d="M92 158l42 30M134 158l-42 30M92 218l42 30M134 218l-42 30M92 278l42 30M134 278l-42 30M92 338l42 30M134 338l-42 30M92 398l42 30M134 398l-42 30" stroke-width="0.95" opacity="0.62"/>' +
      '<rect x="82" y="118" width="62" height="10" fill="#111111" stroke="rgba(255,255,255,0.72)" stroke-width="1.2"/>' +
      '<line x1="113" y1="100" x2="113" y2="118" stroke="rgba(255,255,255,0.5)" stroke-width="1.2"/>' +
      '<circle cx="113" cy="98" r="2.6" fill="#E0312F" stroke="none"/>' +
      '</g>' +

      /* 机械捕获臂 */
      '<g id="sx-sp-arm-top" transform="translate(134,242)">' +
      '<rect x="0" y="-6" width="122" height="9" rx="1" fill="#27272A" stroke="#FFFFFF" stroke-width="1"/>' +
      '<rect x="98" y="-11" width="9" height="19" rx="1" fill="#FFFFFF" stroke="none"/>' +
      '<line x1="10" y1="-2" x2="94" y2="-2" stroke="rgba(255,255,255,0.35)" stroke-width="0.8"/></g>' +
      '<g id="sx-sp-arm-bot" transform="translate(134,258)">' +
      '<rect x="0" y="-2" width="114" height="6" rx="1" fill="#18181B" stroke="rgba(255,255,255,0.6)" stroke-width="0.9"/></g>' +

      /* Super Heavy B14 助推器 */
      '<g id="sx-sp-booster" transform="translate(224, -20)">' +
      /* 4 片栅格翼 */
      '<rect x="-25" y="-134" width="10" height="11" fill="#52525B" stroke="#F4F4F5" stroke-width="0.8"/>' +
      '<rect x="15" y="-134" width="10" height="11" fill="#52525B" stroke="#F4F4F5" stroke-width="0.8"/>' +
      '<line x1="-22" y1="-130" x2="-18" y2="-130" stroke="#09090B" stroke-width="0.8"/>' +
      '<line x1="18" y1="-130" x2="22" y2="-130" stroke="#09090B" stroke-width="0.8"/>' +
      /* 不锈钢箭体 */
      '<rect x="-15" y="-150" width="30" height="176" rx="2" fill="url(#sxBoosterMetal)" stroke="#FFFFFF" stroke-width="0.75"/>' +
      /* 热级间段（黑色） */
      '<rect x="-15" y="-150" width="30" height="14" rx="1" fill="#09090B" stroke="rgba(255,255,255,0.35)" stroke-width="0.6"/>' +
      /* 捕获挂点 */
      '<rect x="-21" y="-118" width="7" height="4" fill="#FFFFFF"/>' +
      '<rect x="14" y="-118" width="7" height="4" fill="#FFFFFF"/>' +
      /* 箭体铭文 */
      '<text x="0" y="-60" text-anchor="middle" fill="#09090B" font-size="7.2" font-weight="800" letter-spacing="2" transform="rotate(-90 0 -60)" font-family="var(--mono)">SPACEX</text>' +
      '<text x="0" y="10" text-anchor="middle" fill="#18181B" font-size="6.4" font-weight="700" font-family="var(--mono)">B14</text>' +
      /* 猛禽喷口 */
      '<path d="M-12 26l-3 9h7l-1-9M-3 26l-2 9h6l-1-9M6 26l-2 9h7l-2-9" fill="#18181B" stroke="#A1A1AA" stroke-width="0.7"/>' +
      /* 多层马赫环尾焰 */
      '<g id="sx-sp-plume">' +
      '<path d="M-13 34 Q0 156 13 34 Z" fill="url(#sxPlumeOuter)"/>' +
      '<path d="M-6 34 Q0 96 6 34 Z" fill="#FFFFFF" opacity="0.96"/>' +
      '<polygon points="0,48 -3,55 0,62 3,55" fill="#E0F2FE" opacity="0.85"/>' +
      '<polygon points="0,68 -2.2,74 0,80 2.2,74" fill="#FFFFFF" opacity="0.75"/>' +
      '</g></g>' +

      /* AI GNC 动态锁定框（跟随助推器） */
      '<g id="sx-sp-reticle" transform="translate(224,40)" stroke="#38BDF8" fill="none" stroke-width="1.2" opacity="0.88">' +
      '<path d="M-34 -18 L-34 -28 L-24 -28 M24 -28 L34 -28 L34 -18 M34 18 L34 28 L24 28 M-24 28 L-34 28 L-34 18"/>' +
      '<text id="sx-sp-reticle-txt" x="38" y="-18" fill="#7DD3FC" stroke="none" font-family="var(--mono)" font-size="6.4" letter-spacing="0.08em">LOCK 99.8%</text>' +
      '</g>' +

      /* 右侧高度标尺 */
      '<g stroke="rgba(255,255,255,0.28)" font-family="var(--mono)" font-size="7.2" fill="rgba(255,255,255,0.62)">' +
      '<line x1="364" y1="112" x2="364" y2="446" stroke-width="0.9"/>' +
      '<line x1="358" y1="112" x2="364" y2="112"/><text x="370" y="115">100KM</text>' +
      '<line x1="358" y1="196" x2="364" y2="196"/><text x="370" y="199">15KM</text>' +
      '<line x1="358" y1="280" x2="364" y2="280"/><text x="370" y="283">05KM</text>' +
      '<line x1="358" y1="364" x2="364" y2="364"/><text x="370" y="367">01KM</text>' +
      '<line x1="358" y1="446" x2="364" y2="446"/><text x="370" y="448">PAD</text>' +
      '</g>' +
      '</svg>' +
      '<div class="sx-sp-wordmark" id="sx-sp-wordmark">' + spacexWordmark() + '<span>ORBITAL DIVIDEND TELEMETRY // AI · STARLINK</span></div>' +
      '</div>' +

      /* 底部直播级三分栏遥测条 */
      '<div class="sx-sp-webcast sx-sp-webcast-3">' +
      /* 左栏：速度 / 高度圆弧表 + 13 机引擎 + LOX/CH4 */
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

      /* 中栏：任务时钟 + 飞行阶段 + 弧形时间轴 */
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
      '</svg></div>' +

      /* 右栏：星链 / AI GNC / 卫星中继 */
      '<div class="sx-sp-wc-right">' +
      '<div class="sx-sp-stat"><span>STARLINK</span><b id="sx-sp-sl-ms">24 MS</b></div>' +
      '<div class="sx-sp-stat"><span>AI GNC</span><b id="sx-sp-ai-conf">99.8%</b></div>' +
      '<div class="sx-sp-stat"><span>PITCH</span><b id="sx-sp-pitch">0.0°</b></div>' +
      '<div class="sx-sp-stat"><span>SAT RELAY</span><b class="is-lock">LOCKED</b></div>' +
      '</div>' +
      '</div></div>';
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
    var reticle = document.getElementById('sx-sp-reticle');
    var reticleTxt = document.getElementById('sx-sp-reticle-txt');
    var slTrain = document.getElementById('sx-sp-starlink');
    var satNode = document.getElementById('sx-sp-sat');
    var elAlt = document.getElementById('sx-sp-alt');
    var elVel = document.getElementById('sx-sp-vel');
    var elAltArc = document.getElementById('sx-sp-alt-arc');
    var elSpdArc = document.getElementById('sx-sp-spd-arc');
    var elLox = document.getElementById('sx-sp-lox');
    var elCh4 = document.getElementById('sx-sp-ch4');
    var elClock = document.getElementById('sx-sp-clock');
    var elPhase = document.getElementById('sx-sp-phase');
    var elTlArc = document.getElementById('sx-sp-tl-arc');
    var elSlMs = document.getElementById('sx-sp-sl-ms');
    var elAiConf = document.getElementById('sx-sp-ai-conf');
    var elPitch = document.getElementById('sx-sp-pitch');
    var engDots = splash.querySelectorAll('.sx-sp-eng');

    var t0 = null;
    var TOTAL = 3500;
    function frame(ts) {
      if (closed) return;
      if (t0 === null) t0 = ts;
      var elapsed = ts - t0;
      var p = Math.min(1, elapsed / TOTAL);

      var dropP = Math.min(1, p / 0.60);
      var easeDrop = 1 - Math.pow(1 - dropP, 3.2);
      var y = -20 + easeDrop * 378;
      var tilt = (1 - easeDrop) * 7.2 * Math.sin(elapsed * 0.0075);
      if (booster) booster.setAttribute('transform', 'translate(224,' + y.toFixed(1) + ') rotate(' + tilt.toFixed(2) + ')');

      /* AI GNC 锁定框跟随助推器并实时更新置信度 */
      if (reticle) {
        var ry = Math.min(340, y - 58);
        reticle.setAttribute('transform', 'translate(224,' + ry.toFixed(1) + ')');
        reticle.setAttribute('opacity', p < 0.72 ? '0.88' : String(Math.max(0, 1 - (p - 0.72) * 3.8).toFixed(2)));
      }
      var confVal = (98.4 + Math.min(1.5, easeDrop * 1.5)).toFixed(1) + '%';
      if (reticleTxt) reticleTxt.textContent = p < 0.58 ? 'LOCK ' + confVal : 'CAUGHT ✓';
      if (elAiConf) elAiConf.textContent = confVal;
      if (elPitch) elPitch.textContent = tilt.toFixed(1) + '°';
      if (elSlMs) elSlMs.textContent = (22 + Math.round(4 * Math.abs(Math.sin(elapsed * 0.004)))) + ' MS';

      /* 星链阵列与轨道卫星连续滑行 */
      if (slTrain) {
        var sx = 14 + p * 186;
        var sy = 58 - Math.sin(p * Math.PI) * 14;
        slTrain.setAttribute('transform', 'translate(' + sx.toFixed(1) + ',' + sy.toFixed(1) + ') rotate(-4)');
      }
      if (satNode) {
        var satX = 338 - p * 44;
        var satY = 72 + Math.sin(p * Math.PI * 1.2) * 6;
        satNode.setAttribute('transform', 'translate(' + satX.toFixed(1) + ',' + satY.toFixed(1) + ')');
      }

      if (plume) {
        if (dropP < 0.99) {
          var flick = 0.88 + 0.24 * Math.sin(elapsed * 0.095);
          var flameLen = (dropP < 0.2 ? 0.88 : (1.20 - dropP * 0.44)) * flick;
          plume.setAttribute('transform', 'scale(1,' + flameLen.toFixed(2) + ')');
          plume.setAttribute('opacity', String(Math.max(0, 1 - Math.max(0, dropP - 0.84) * 6.4).toFixed(2)));
        } else {
          plume.setAttribute('opacity', '0');
        }
      }

      if (armTop && armBot) {
        var armP = p < 0.46 ? 0 : Math.min(1, (p - 0.46) / 0.16);
        armTop.setAttribute('transform', 'translate(134,242) rotate(' + ((1 - armP) * -19).toFixed(1) + ')');
        armBot.setAttribute('transform', 'translate(134,258) rotate(' + ((1 - armP) * 15).toFixed(1) + ')');
      }

      if (steam && p >= 0.56) {
        var sp = Math.min(1, (p - 0.56) / 0.36);
        var rings = steam.querySelectorAll('ellipse');
        if (rings[0]) {
          rings[0].setAttribute('rx', (32 + sp * 116).toFixed(1));
          rings[0].setAttribute('ry', (8 + sp * 20).toFixed(1));
          rings[0].setAttribute('opacity', ((1 - sp) * 0.78).toFixed(2));
        }
        if (rings[1]) {
          rings[1].setAttribute('rx', (52 + sp * 148).toFixed(1));
          rings[1].setAttribute('ry', (12 + sp * 26).toFixed(1));
          rings[1].setAttribute('opacity', ((1 - sp) * 0.48).toFixed(2));
        }
        if (rings[2]) {
          rings[2].setAttribute('rx', (70 + sp * 170).toFixed(1));
          rings[2].setAttribute('ry', (16 + sp * 32).toFixed(1));
          rings[2].setAttribute('opacity', ((1 - sp) * 0.28).toFixed(2));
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
      if (elClock) elClock.textContent = 'T+ 00:06:' + U.pad2(48 + Math.floor(p * 4.9));
      if (elTlArc) elTlArc.setAttribute('stroke-dashoffset', String(Math.round(200 * (1 - p))));

      /* 引擎点火矩阵：13 台 → 着陆减推 3 台 → 捕获关机 0 台 */
      var litEngines = p < 0.26 ? 13 : (p < 0.60 ? 3 : 0);
      for (var k = 0; k < engDots.length; k++) {
        engDots[k].setAttribute('fill', k < litEngines ? '#FFFFFF' : 'none');
      }

      if (elPhase) {
        if (p < 0.20) elPhase.textContent = 'ENTRY BURN';
        else if (p < 0.36) elPhase.textContent = 'AI GNC ACQUIRE';
        else if (p < 0.56) elPhase.textContent = 'LANDING BURN';
        else if (p < 0.72) elPhase.textContent = 'CHOPSTICK CATCH';
        else elPhase.textContent = 'BOOSTER CAUGHT ✓';
      }

      if (p < 1) rafId = requestAnimationFrame(frame);
      else closeTimer = setTimeout(dismiss, 280);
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
