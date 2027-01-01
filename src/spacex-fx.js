/* ==================== SpaceX 发射直播遥测 HUD（Webcast Telemetry HUD） ====================
 * 参照 Falcon 9 / Starship 发射直播与 spacex.com 官网工业美学：
 *   - propellantDayBar(now)     LOX / DAY 推进剂式 24 小时进度条 + 北京时间 T+ 任务时钟
 *   - escapeTrajectorySvg(tier) 2D 地球地平线 + 抛物线飞行剖面图（无 data-chart）
 *   - mountBackdrop()           高频深空轨道背景（星链列车 / 星舰 / 猎鹰9号 / 卫星持续飞越 + 日/夜宇宙星系）
 *   - spacexWordmark()          官方纯白几何 SPACEX 字标
 */
XJ.spacex = (function () {
  var U = XJ.util;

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


  function playIntro() {}

  return {
    playIntro: playIntro,
    mountBackdrop: mountBackdrop,
    spacexWordmark: spacexWordmark,
    propellantDayBar: propellantDayBar,
    escapeTrajectorySvg: escapeTrajectorySvg,
  };
})();
