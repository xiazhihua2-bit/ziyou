/* ==================== UI 基建：图标 / 组件 / 弹层 / 事件委托 ==================== */
XJ.ui = (function () {
  var U = XJ.util;

  /* ---------------- 图标（精密几何线条 · SpaceX 极简工程审美） ---------------- */
  var ICONS = {
    overview: '<path d="M3.5 10.8 12 3.5l8.5 7.3"/><path d="M5.8 9.2v10.3h12.4V9.2"/><path d="M9.8 19.5v-5.3h4.4v5.3"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15.2" rx="2"/><path d="M3.5 9.6h17M8.2 3v3.5M15.8 3v3.5"/>',
    plan: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.2"/><circle cx="12" cy="12" r="1.1" fill="currentColor" stroke="none"/>',
    mine: '<circle cx="12" cy="8.2" r="3.5"/><path d="M4.8 20c1.1-3.8 3.9-5.8 7.2-5.8s6.1 2 7.2 5.8"/>',
    refresh: '<path d="M19.8 12a7.8 7.8 0 1 1-2.2-5.4"/><path d="M20 4.2v4.3h-4.3"/>',
    plus: '<path d="M12 4.8v14.4M4.8 12h14.4"/>',
    chevron: '<path d="M9.2 5.6 15.6 12l-6.4 6.4"/>',
    back: '<path d="M14.8 5.6 8.4 12l6.4 6.4"/>',
    close: '<path d="M6.2 6.2l11.6 11.6M17.8 6.2 6.2 17.8"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    /* 自选星标：空心（stroke）与实心（fill）两个形态，图五搜索结果用 */
    star: '<path d="M12 3.8l2.4 5 5.6.8-4 3.9.9 5.5L12 16.4l-4.9 2.6.9-5.5-4-3.9 5.6-.8z"/>',
    starF: '<path fill="currentColor" stroke="none" d="M12 3.8l2.4 5 5.6.8-4 3.9.9 5.5L12 16.4l-4.9 2.6.9-5.5-4-3.9 5.6-.8z"/>',
    trash: '<path d="M4.2 7h15.6"/><path d="M9.5 7V5h5v2"/><path d="M6.8 7l.7 12.2a1.5 1.5 0 0 0 1.5 1.3h6a1.5 1.5 0 0 0 1.5-1.3L17.2 7"/>',
    edit: '<path d="M4.5 19.5h3.8L19.6 8.2a2.4 2.4 0 0 0-3.4-3.4L4.5 16.1v3.4z"/>',
    download: '<path d="M12 3.5v11.6"/><path d="M7.6 10.8 12 15.2l4.4-4.4"/><path d="M4.2 20h15.6"/>',
    upload: '<path d="M12 15.2V3.6"/><path d="M7.6 7.8 12 3.4l4.4 4.4"/><path d="M4.2 20h15.6"/>',
    search: '<circle cx="10.8" cy="10.8" r="6.3"/><path d="M15.4 15.4 20 20"/>',
    check: '<path d="M4.8 12.4l4.8 4.8L19.2 6.8"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.2M12 7.8v.3"/>',
    warn: '<path d="M12 4 3 19.2h18z"/><path d="M12 10v4M12 16.8v.3"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 14.3a1.6 1.6 0 0 0 .3 1.8l.1.1a1.9 1.9 0 1 1-2.7 2.7l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a1.9 1.9 0 1 1-3.8 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a1.9 1.9 0 1 1-2.7-2.7l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a1.9 1.9 0 1 1 0-3.8h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a1.9 1.9 0 1 1 2.7-2.7l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a1.9 1.9 0 1 1 3.8 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a1.9 1.9 0 1 1 2.7 2.7l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1h.1a1.9 1.9 0 1 1 0 3.8h-.1a1.6 1.6 0 0 0-1.3 1z"/>',
    wallet: '<rect x="3.5" y="5.8" width="17" height="12.4" rx="2"/><path d="M3.5 10h17"/><circle cx="16.4" cy="14" r="1.1" fill="currentColor" stroke="none"/>',
    chart: '<path d="M4.2 19.2v-8.8M9.6 19.2V5M15 19.2v-6M20.4 19.2H3.2"/>',
    /* 火焰（FIRE Tab）：利落双层水滴线框 */
    flame: '<path d="M12 3.2c.6 2.5-.3 4-1.6 5.5-1.2 1.4-2.7 2.8-2.7 5.2a4.3 4.3 0 0 0 8.6 0c0-1.6-.7-2.7-1.4-3.8"/><path d="M12 20.6a2.4 2.4 0 0 1-2.4-2.4c0-1.2.7-1.8 1.4-2.7.6-.8 1-1.5 1-2.7 1.3 1.1 2.4 2.6 2.4 4.5a2.4 2.4 0 0 1-2.4 3.3z"/>',
    /* SpaceX 航天遥测扩展线框符号 */
    scan: '<path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16"/><path d="M7.5 12h9"/>',
    shield: '<path d="M12 3.4 5 6.3v5.3c0 4.4 3 7.8 7 9 4-1.2 7-4.6 7-9V6.3L12 3.4z"/><path d="M9.4 12.1l1.8 1.8 3.6-3.7"/>',
    spark: '<path d="M12 3.2 14.1 9.9 20.8 12l-6.7 2.1L12 20.8l-2.1-6.7L3.2 12l6.7-2.1L12 3.2z"/>',
    sliders: '<path d="M4 7h10M18 7h2M4 12h4M12 12h8M4 17h12M20 17h0"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="17" r="2"/>',
    layers: '<path d="M12 3.8 3.6 8.2 12 12.6l8.4-4.4L12 3.8z"/><path d="M3.6 12.2 12 16.6l8.4-4.4"/><path d="M3.6 16.2 12 20.6l8.4-4.4"/>',
    globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.6 12h16.8M12 3.5c2.4 2.4 3.7 5.4 3.7 8.5s-1.3 6.1-3.7 8.5c-2.4-2.4-3.7-5.4-3.7-8.5S9.6 5.9 12 3.5z"/>',
    palette: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17" fill="currentColor" fill-opacity=".18" stroke="none"/>',
    bell: '<path d="M6.5 16.5h11l-1.3-2V10a4.2 4.2 0 1 0-8.4 0v4.5l-1.3 2z"/><path d="M10.2 19a2 2 0 0 0 3.6 0"/>',
    tag: '<path d="M3.8 12.2V5.4a1.6 1.6 0 0 1 1.6-1.6h6.8l8 8-6.8 6.8-8-8z"/><circle cx="8.2" cy="8.2" r="1.2" fill="currentColor" stroke="none"/>',
    radar: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.2" stroke-dasharray="2.5 2.5"/><path d="M12 12l5.8-5.8"/><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/>',
    mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="m4.2 6.5 7.8 6 7.8-6"/>',
    rocket: '<path d="M12 2.8c2.6 2.8 4 6.5 4 10.6v2.6l-2.2 2.2H10.2L8 16v-2.6c0-4.1 1.4-7.8 4-10.6z"/><path d="M8 13.5 5 16.5v2.7h3M16 13.5l3 3v2.7h-3"/><circle cx="12" cy="9.5" r="1.3" fill="currentColor" stroke="none"/><path d="M10.4 18.2 12 21.4l1.6-3.2"/>',
    satellite: '<rect x="9" y="9" width="6" height="6" rx="1"/><path d="M3.2 6.5 7.5 10.8M4.8 4.9 9.1 9.2M14.9 14.8l4.3 4.3M16.5 13.2l4.3 4.3"/><path d="M15.8 4.2a5.5 5.5 0 0 1 4 4M14.2 6.4a3 3 0 0 1 2.4 2.4"/>',
    ai: '<circle cx="12" cy="12" r="2.6"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7"/>',
    moon: '<path d="M20.2 14.6A8.4 8.4 0 1 1 9.4 3.8a6.8 6.8 0 0 0 10.8 10.8z"/>',
    crosshair: '<circle cx="12" cy="12" r="7.5"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/>',
    eye: '<path d="M2.4 12s3.6-6.2 9.6-6.2S21.6 12 21.6 12s-3.6 6.2-9.6 6.2S2.4 12 2.4 12Z"/><circle cx="12" cy="12" r="2.8"/>',
    eyeOff: '<path d="M3 3l18 18"/><path d="M10.6 6.1A9.8 9.8 0 0 1 12 5.8c6 0 9.6 6.2 9.6 6.2a16.7 16.7 0 0 1-3.2 3.8"/><path d="M6.4 8.2A16.5 16.5 0 0 0 2.4 12s3.6 6.2 9.6 6.2c1.4 0 2.7-.3 3.9-.8"/>',
    arrowUp: '<path d="M12 19V5"/><path d="m6 11 6-6 6 6"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    galaxy: '<circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none"/><ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(-28 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(32 12 12)" opacity=".6"/>',
    list: '<path d="M4 6.5h16M4 12h16M4 17.5h16"/>',
    share: '<path d="M4 12v7a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19v-7"/><path d="M12 3.5v12M7.8 7.7 12 3.5l4.2 4.2"/>',
    keyboard: '<rect x="2.5" y="5.5" width="19" height="13" rx="2"/><path d="M6.5 9.5h.01M10 9.5h.01M13.5 9.5h.01M17 9.5h.01M6.5 13h.01M10 13h.01M13.5 13h.01M17 13h.01M8.5 16h7"/>',
    cmd: '<path d="M18 3a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3 3 3 0 0 0 3-3 3 3 0 0 0-3-3H6a3 3 0 0 0-3 3 3 3 0 0 0 3 3 3 3 0 0 0 3-3V6a3 3 0 0 0-3-3 3 3 0 0 0-3 3 3 3 0 0 0 3 3h12a3 3 0 0 0 3-3 3 3 0 0 0-3-3Z"/>',

    /* ---- 底部 Tab 填充式图标（SpaceX 航天实底几何字形，currentColor 着色） ---- */
    /* 持仓 = 实底星舰火箭剪影 */
    'tab-hold': '<path fill="currentColor" stroke="none" d="M12 2.3c2.8 2.9 4.2 6.6 4.2 10.9v2.4l2.4 2.5c.3.3.1.9-.4.9h-2.5l-1.1 1.6H9.4L8.3 19H5.8c-.5 0-.7-.6-.4-.9l2.4-2.5v-2.4C7.8 8.9 9.2 5.2 12 2.3Zm0 5.4a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.4Z"/>',
    /* 自选 = 实底星链卫星与太阳翼 */
    'tab-watch': '<path fill="currentColor" stroke="none" d="M2.6 8.2 5.8 5l4.4 4.4-3.2 3.2Zm11.2 6.4 3.2-3.2 4.4 4.4-3.2 3.2ZM9.4 9.4h5.2v5.2H9.4Z"/>' +
      '<path fill="currentColor" stroke="none" d="M16.2 3.6c2.2.3 3.9 2 4.2 4.2l-1.8.2a2.6 2.6 0 0 0-2.6-2.6Z"/>',
    /* 分红日历 = 精密发射窗口矩阵 */
    'tab-cal': '<path fill="currentColor" stroke="none" d="M7.8 2.5h1.8v3H7.8Zm6.6 0h1.8v3h-1.8Z"/>' +
      '<path fill="currentColor" stroke="none" fill-rule="evenodd" d="' +
      'M4.8 5.4h14.4c1 0 1.8.8 1.8 1.8v11.6c0 1-.8 1.8-1.8 1.8H4.8c-1 0-1.8-.8-1.8-1.8V7.2c0-1 .8-1.8 1.8-1.8Z' +
      'M7.4 9.6h2.4v2.4H7.4Zm3.4 0h2.4v2.4h-2.4Zm3.4 0h2.4v2.4h-2.4Z' +
      'M7.4 13.6h2.4V16H7.4Zm3.4 0h2.4V16h-2.4Z"/>',
    /* FIRE = 猛禽推进核心火焰 */
    'tab-fire': '<path fill="currentColor" stroke="none" fill-rule="evenodd" d="' +
      'M12 21.3c-3.4 0-6.1-2.6-6.1-6 0-2.4 1.3-4.1 2.6-5.5 1.3-1.4 2.5-2.8 2.9-4.9.3.9.4 2.1.1 3.3 1-1 1.9-2.3 2-4.1 2.5 1.7 4.7 4.8 4.7 8.4 0 3.3-2.7 5.8-6.2 5.8Z' +
      'M12 19.4c-1.4 0-2.6-1.1-2.6-2.5 0-1.1.7-1.9 1.4-2.6.5-.6.9-1.1 1.2-1.9.9 1 2.6 2.6 2.6 4.5 0 1.4-1.2 2.5-2.6 2.5Z"/>',
    /* 我的 = 飞行指挥官面罩徽章 */
    'tab-mine': '<path fill="currentColor" stroke="none" d="' +
      'M12 3.2a4.6 4.6 0 0 1 4.6 4.6v.4c0 1.9-1.1 3.5-2.7 4.2-.6.3-1.2.4-1.9.4s-1.3-.1-1.9-.4A4.6 4.6 0 0 1 7.4 8.2v-.4A4.6 4.6 0 0 1 12 3.2Z' +
      'M5 19.2c.6-2.9 3.4-5 7-5s6.4 2.1 7 5c.2.9-.5 1.8-1.5 1.8H6.5c-1 0-1.7-.9-1.5-1.8Z"/>',
  };

  function icon(name, size, stroke) {
    var p = ICONS[name] || '';
    size = size || 24;
    return '<svg viewBox="0 0 24 24" width="' + size + '" height="' + size +
      '" fill="none" stroke="currentColor" stroke-width="' + (stroke || 1.6) +
      '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
  }

  /* ---------------- 小组件 ---------------- */
  /**
   * 头像：优先展示股票官方图标（logo 传 URL），加载失败或没有时自动回退到文字头像。
   * 回退靠 img 自身的 onerror 隐藏自己，露出底下的文字 —— 不需要额外 JS。
   * 尺寸够大（≥40px）时用两个字的中文简称，更像品牌标识；小头像仍用单个首字以免拥挤。
   */
  function avatar(name, key, size, logo, cls) {
    size = size || 38;
    var two = size >= 40;
    var txt = two ? U.shortName(name) : U.initial(name);
    var fs = two ? Math.round(size * 0.30) : Math.round(size * 0.42);
    var bg = U.colorOf(key || name);
    return '<div class="avatar' + (cls ? ' ' + cls : '') + '" style="width:' + size + 'px;height:' + size +
      'px;background:' + bg + ';font-size:' + fs + 'px">' +
      '<span class="av-txt">' + U.esc(txt) + '</span>' +
      (logo ? '<img class="av-img" src="' + U.esc(logo) + '" alt="" loading="lazy" ' +
        'referrerpolicy="no-referrer" onerror="this.style.display=&quot;none&quot;">' : '') +
      '</div>';
  }

  function moneyCell(v, dec, forceColor) {
    return '<span class="' + (forceColor || U.dirClass(v)) + '">' + U.moneySign(v, dec) + '</span>';
  }

  function deltaPill(v, dec) {
    var d = U.direction(v);
    return '<span class="pill ' + (d === 'flat' ? 'gray' : d) + '">' + U.signPct(v, dec === undefined ? 2 : dec) + '</span>';
  }

  var EMPTY_ICON_MAP = {
    '🌱': 'radar', '🔎': 'search', '🔍': 'search', '📭': 'layers',
    '📒': 'layers', '🌾': 'radar', '📊': 'chart', '🔥': 'flame', '⭐': 'star',
  };

  function emptyState(iconChar, title, desc, actionHtml) {
    var key = ICONS[iconChar] ? iconChar : (EMPTY_ICON_MAP[iconChar] || 'radar');
    return '<div class="card empty-card"><div class="empty">' +
      '<div class="ico hud-emblem" aria-hidden="true">' +
      '<span class="hud-ring"></span><span class="hud-sweep"></span>' + icon(key, 22, 1.5) + '</div>' +
      '<h3>' + U.esc(title) + '</h3>' +
      '<p>' + U.esc(desc) + '</p>' +
      (actionHtml || '') +
      '</div></div>';
  }

  /* ---------------- Toast（语义玻璃药丸 + 倒计时进度条） ---------------- */
  function toast(msg, ms) {
    var root = document.getElementById('toast-root');
    if (!root) return;
    var dur = ms || 1900;
    var text = String(msg || '');
    var kind = 'info', ico = 'info';
    if (/成功|已复制|已保存|已生成|已更新|已同步|完成|已重置|已恢复|已添加/.test(text)) {
      kind = 'ok'; ico = 'check';
    } else if (/失败|异常|错误|无法|缺少|未|请先|不支持|超出/.test(text)) {
      kind = 'warn'; ico = 'warn';
    }
    var d = document.createElement('div');
    d.className = 'toast is-' + kind;
    d.innerHTML = '<span class="toast-ico" aria-hidden="true">' + icon(ico, 14, 2) + '</span>' +
      '<span class="toast-msg">' + U.esc(text) + '</span>' +
      '<i class="toast-bar" aria-hidden="true" style="animation-duration:' + dur + 'ms"></i>';
    root.replaceChildren(d);
    setTimeout(function () {
      d.style.transition = 'opacity .2s ease, transform .2s ease';
      d.style.opacity = '0';
      d.style.transform = 'translateY(6px) scale(.97)';
      setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 220);
    }, dur);
  }

  /* ---------------- 弹层 ---------------- */
  /** 关闭弹层：同步清空（语义与旧版完全一致，uitest 等调用方零感知），
      出场动画由【克隆节点】播放 —— 原节点立即消失，ghost 挂 body 播 220ms 后移除。
      为什么不用「先加 closing 类再延时移除」：那会把 closeSheet 变成异步语义，
      开 A→关 A→开 B 的流程里 B 会被挂起的清场定时器一起删掉（实测 uitest 全线挂）。
      immediate=true 或 reduced-motion：不播动画。 */
  var sheetHist = null;
  var dismissSheet = null;
  var returnFocus = null;

  function closeSheet(immediate, silentHist) {
    var root = document.getElementById('modal-root');
    if (!root) return;
    var mask = root.querySelector('.mask');
    if (!mask) return;
    var hid = sheetHist && sheetHist.id;
    var animate = !immediate && !(XJ.anim && XJ.anim.reduced());
    var ghost = animate ? mask.cloneNode(true) : null;
    var dismiss = dismissSheet;
    dismissSheet = null;
    root.innerHTML = '';
    sheetHist = null;
    var trigger = returnFocus;
    returnFocus = null;
    if (trigger && trigger.isConnected) trigger.focus({ preventScroll: true });
    if (ghost) {
      ghost.classList.add('closing');
      var host = document.createElement('div');
      host.setAttribute('aria-hidden', 'true');
      host.style.cssText = 'position:fixed;inset:0;z-index:999;pointer-events:none;';
      host.appendChild(ghost);
      document.body.appendChild(host);
      setTimeout(function () { if (host.parentNode) host.parentNode.removeChild(host); }, 240);
    }
    /* 入栈的内容型 sheet 被 UI 关闭时通知 app 弹掉对应历史条目（栈与画面同步）；
       silentHist = 调用方自己在同步栈（openSheet 顶替旧层 / popstate 还原），不要再 back() */
    if (hid && !silentHist && XJ.app && XJ.app.onSheetClose) XJ.app.onSheetClose(hid);
    if (dismiss) dismiss();
  }

  function openSheet(opts) {
    opts = opts || {};
    var prevHist = sheetHist && sheetHist.id;
    var trigger = returnFocus || document.activeElement;
    closeSheet(false, true);
    returnFocus = trigger;
    var root = document.getElementById('modal-root');
    var mask = document.createElement('div');
    mask.className = 'mask';
    var inner = '<div class="sheet-grip"></div>' +
      (opts.title ? '<h3' + (opts.center ? ' class="center"' : '') + '>' + U.esc(opts.title) + '</h3>' : '') +
      (opts.html || '');
    mask.innerHTML = '<div class="sheet" role="dialog" aria-modal="true" aria-label="' +
      U.esc(opts.title || '操作面板') + '" tabindex="-1">' + inner + '</div>';
    mask.addEventListener('click', function (e) { if (e.target === mask) closeSheet(); });
    root.appendChild(mask);
    sheetHist = opts.hist ? { id: opts.hist, arg: opts.histArg === undefined ? null : opts.histArg } : null;
    var sheet = mask.querySelector('.sheet');
    dismissSheet = opts.onDismiss || null;
    mask.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') { ev.preventDefault(); closeSheet(); }
      if (ev.key !== 'Tab') return;
      var focusable = Array.from(sheet.querySelectorAll('button, input, select, textarea, a[href], [tabindex]'))
        .filter(function (el) { return !el.disabled && el.tabIndex >= 0 && el.getClientRects().length; });
      var index = focusable.indexOf(document.activeElement);
      if (!focusable.length || index < 0 || (ev.shiftKey ? index === 0 : index === focusable.length - 1)) {
        ev.preventDefault();
        (focusable[ev.shiftKey ? focusable.length - 1 : 0] || sheet).focus();
      }
    });
    /* iOS 底部抽屉下拉手势关闭（仅 grip / 顶部 56px 区域且未滚动） */
    (function bindSheetDrag() {
      var startY = 0, lastY = 0, startT = 0, dragging = false;
      function canStart(ev) {
        if (!ev.touches || ev.touches.length !== 1) return false;
        if (sheet.scrollTop > 0) return false;
        var tgt = ev.target;
        if (tgt && tgt.closest && tgt.closest('input,select,textarea,button[data-act="close"]')) return false;
        var rect = sheet.getBoundingClientRect();
        var ty = ev.touches[0].clientY;
        return (tgt && tgt.closest && tgt.closest('.sheet-grip')) || (ty - rect.top <= 56);
      }
      sheet.addEventListener('touchstart', function (ev) {
        if (!canStart(ev)) { dragging = false; return; }
        startY = lastY = ev.touches[0].clientY;
        startT = Date.now();
        dragging = true;
        sheet.classList.add('is-dragging');
      }, { passive: true });
      sheet.addEventListener('touchmove', function (ev) {
        if (!dragging || !ev.touches || !ev.touches.length) return;
        lastY = ev.touches[0].clientY;
        var dy = Math.max(0, lastY - startY);
        sheet.style.transform = 'translateY(' + dy + 'px)';
        mask.style.backgroundColor = 'rgba(0,0,0,' + Math.max(0.08, 0.52 * (1 - dy / 340)).toFixed(3) + ')';
      }, { passive: true });
      function endDrag() {
        if (!dragging) return;
        dragging = false;
        sheet.classList.remove('is-dragging');
        var dy = Math.max(0, lastY - startY);
        var vy = dy / Math.max(1, Date.now() - startT);
        if (dy > 84 || vy > 0.55) {
          try { if (navigator && navigator.vibrate) navigator.vibrate(6); } catch (e) {}
          closeSheet();
        } else {
          sheet.style.transform = '';
          mask.style.backgroundColor = '';
        }
      }
      sheet.addEventListener('touchend', endDrag, { passive: true });
      sheet.addEventListener('touchcancel', endDrag, { passive: true });
    })();
    if (opts.onMount) opts.onMount(sheet);
    if (!sheet.contains(document.activeElement)) sheet.focus({ preventScroll: true });
    /* 入栈 sheet 被无栈 sheet 顶替（如分组选择里点「新建分组」开表单）：
       旧 sheet 不会再回来，静默弹掉它的历史条目，保持栈与画面同步 */
    if (prevHist && !sheetHist && XJ.app && XJ.app.onSheetClose) XJ.app.onSheetClose(prevHist);
    if (sheetHist && XJ.app && XJ.app.onSheetOpen) XJ.app.onSheetOpen(sheetHist.id);
    return sheet;
  }

  /** 当前打开的入栈 sheet 标识（history 还原用；未入栈 sheet 为 null） */
  function sheetHistId() { return sheetHist ? sheetHist.id : null; }
  function sheetHistArg() { return sheetHist ? sheetHist.arg : null; }

  function confirmDialog(opts) {
    return new Promise(function (resolve) {
      openSheet({
        title: opts.title || '确认操作',
        onDismiss: function () { resolve(false); },
        html:
          '<p class="muted" style="font-size:13.5px;line-height:1.7;margin:0 0 16px">' + (opts.html || U.esc(opts.message || '')) + '</p>' +
          '<button class="btn-block ' + (opts.danger ? 'danger' : '') + '" data-act="__confirm_ok">' + U.esc(opts.confirmText || '确定') + '</button>' +
          '<button class="btn-block ghost" data-act="__confirm_cancel">取消</button>',
        onMount: function () {
          on('__confirm_ok', function () { resolve(true); closeSheet(); });
          on('__confirm_cancel', function () { closeSheet(); });
        },
      });
    });
  }

  /* ---------------- 事件委托 ---------------- */
  var actions = {};
  function on(name, fn) { actions[name] = fn; }

  function runAction(node, ev) {
    var name = node.getAttribute('data-act');
    var fn = actions[name];
    if (fn) { ev.preventDefault(); fn(node, ev); }
  }

  var TAP_SEL = '.icon-btn,.ghost-btn,.btn-block,.tab,.chip,.wl-chip,.segmented button,.float-btn,.float-item,.hc-main,.list-row,.wl-row,.hd-dividend,.cal-cell.has,.cover-head,.cover-cat,.hero-swatch,.gx-node,.mine-q-btn,.ov-pulse-pill,.ty-chip,.view-toggle button,.drip-seg button,.rp-top-row,.cal-rp-link,.hd-share-btn';
  function spawnTapPulse(ev) {
    if (ev.button && ev.button !== 0) return;
    if (XJ.anim && XJ.anim.reduced()) return;
    var target = ev.target && ev.target.closest ? ev.target.closest(TAP_SEL) : null;
    if (!target || target.disabled) return;
    var x = ev.clientX, y = ev.clientY;
    if (!isFinite(x) || !isFinite(y) || (!x && !y)) return;
    var p = document.createElement('span');
    p.className = 'tap-pulse';
    p.setAttribute('aria-hidden', 'true');
    p.style.left = x + 'px';
    p.style.top = y + 'px';
    document.body.appendChild(p);
    setTimeout(function () { if (p.parentNode) p.parentNode.removeChild(p); }, 340);
  }

  function installDelegation() {
    document.addEventListener('pointerdown', spawnTapPulse, { passive: true });
    document.addEventListener('click', function (ev) {
      var node = ev.target && ev.target.closest ? ev.target.closest('[data-act]') : null;
      if (node) runAction(node, ev);
    });
    document.addEventListener('change', function (ev) {
      var node = ev.target && ev.target.closest ? ev.target.closest('[data-change]') : null;
      if (!node) return;
      var fn = actions[node.getAttribute('data-change')];
      if (fn) fn(node, ev);
    });
    document.addEventListener('input', function (ev) {
      var node = ev.target && ev.target.closest ? ev.target.closest('[data-input]') : null;
      if (!node) return;
      var fn = actions[node.getAttribute('data-input')];
      if (fn) fn(node, ev);
    });
  }

  /* ---------------- 表单辅助 ---------------- */
  function field(label, inputHtml, hint) {
    return '<div class="field"><label>' + U.esc(label) + '</label>' + inputHtml +
      (hint ? '<div class="err">' + U.esc(hint) + '</div>' : '') + '</div>';
  }

  function inputHtml(name, value, opts) {
    opts = opts || {};
    return '<input type="' + (opts.type || 'text') + '"' +
      (opts.inputmode ? ' inputmode="' + opts.inputmode + '"' : '') +
      (opts.dataInput ? ' data-input="' + U.esc(opts.dataInput) + '"' : '') +
      (opts.placeholder ? ' placeholder="' + U.esc(opts.placeholder) + '"' : '') +
      ' data-k="' + name + '" value="' + U.esc(value === undefined || value === null ? '' : value) + '"' +
      (opts.autofocus ? ' autofocus' : '') + '>';
  }

  /** 读取弹层内所有 [data-k] 字段 */
  function readFields(scope) {
    var out = {};
    scope.querySelectorAll('[data-k]').forEach(function (n) {
      out[n.getAttribute('data-k')] = n.value;
    });
    return out;
  }

  return {
    ICONS: ICONS,
    icon: icon,
    avatar: avatar,
    moneyCell: moneyCell,
    deltaPill: deltaPill,
    emptyState: emptyState,
    toast: toast,
    openSheet: openSheet,
    closeSheet: closeSheet,
    sheetHistId: sheetHistId,
    sheetHistArg: sheetHistArg,
    confirm: confirmDialog,
    on: on,
    installDelegation: installDelegation,
    field: field,
    inputHtml: inputHtml,
    readFields: readFields,
  };
})();

/* ==================== 星系漩涡布局引擎（持仓 & 自选共用） ==================== */
XJ.galaxy = (function () {
  var U = XJ.util;

  function computeRadii(items, opts) {
    var n = items.length;
    if (n === 1) return [34];
    var rMin = (opts && opts.rMin) || 19;
    var rMax = (opts && opts.rMax) || 38;
    var aMin = rMin * rMin;
    var aMax = rMax * rMax;
    var areaMode = (opts && opts.areaMode) || 'value';

    var vals = [];
    items.forEach(function (it) {
      if (typeof it.val === 'number' && isFinite(it.val)) vals.push(it.val);
    });

    var useRank = areaMode === 'rank' || vals.length < 2;
    var minV = useRank ? 0 : Math.min.apply(null, vals);
    var maxV = useRank ? 0 : Math.max.apply(null, vals);
    if (!useRank && maxV === minV) useRank = true;

    return items.map(function (it, i) {
      var hasVal = typeof it.val === 'number' && isFinite(it.val);
      if (useRank) {
        if (!hasVal && areaMode !== 'rank') return rMin;
        var rt = n > 1 ? 1 - i / (n - 1) : 1;
        return Math.sqrt(aMin + (0.25 + 0.75 * rt) * (aMax - aMin));
      }
      if (!hasVal) return rMin;
      var t;
      if (minV < 0) {
        t = (it.val - minV) / (maxV - minV);
      } else if (maxV / Math.max(minV, 1e-6) >= 2.2) {
        t = Math.max(0, Math.min(1, it.val / maxV));
      } else {
        t = 0.12 + 0.88 * ((it.val - minV) / (maxV - minV));
      }
      return Math.sqrt(aMin + Math.max(0, Math.min(1, t)) * (aMax - aMin));
    });
  }

  function layout(items, opts) {
    opts = opts || {};
    var pad = opts.pad !== undefined ? opts.pad : 8;
    /* 星体下方带指标标签时（自选按股息率/百分位排序），标签会垂到圆外 ——
       给带标签的星体加一段「碰撞半径」，星体间距按它放大，标签不再压到相邻星体。 */
    var badgeSpace = (opts.badgeSpace || 0);
    function bsOf(it) { return it && it.badge ? badgeSpace : 0; }
    var radii = computeRadii(items, opts);
    var n = items.length;
    var placed = [];
    if (!n) return { W: 336, H: 230, coreX: 168, coreY: 115, maxTheta: 0, r0: 24, b: 12, placed: [] };

    var avgR = radii.reduce(function (s, r) { return s + r; }, 0) / n;
    var r0 = radii[0] * 0.78;
    var b = Math.max(10, avgR * 0.44);

    function posOf(th) {
      var rad = r0 + b * th;
      var a = th - Math.PI / 2;
      return { x: rad * Math.cos(a), y: rad * Math.sin(a) };
    }

    placed.push({ x: 0, y: 0, r: radii[0], theta: 0, bs: bsOf(items[0]) });
    var lastTheta = 0;
    for (var i = 1; i < n; i++) {
      var ri = radii[i];
      var bsI = bsOf(items[i]);
      var th = lastTheta + 0.42;
      var guard = 0;
      while (guard++ < 4000) {
        var p = posOf(th);
        var ok = true;
        for (var j = 0; j < placed.length; j++) {
          var o = placed[j];
          var dx = p.x - o.x;
          var dy = p.y - o.y;
          var minD = ri + bsI + o.r + o.bs + pad;
          if (dx * dx + dy * dy < minD * minD) { ok = false; break; }
        }
        if (ok) {
          placed.push({ x: p.x, y: p.y, r: ri, theta: th, bs: bsI });
          lastTheta = th;
          break;
        }
        th += 0.06;
      }
    }

    var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    placed.forEach(function (pt) {
      if (pt.x - pt.r < minX) minX = pt.x - pt.r;
      if (pt.x + pt.r > maxX) maxX = pt.x + pt.r;
      if (pt.y - pt.r < minY) minY = pt.y - pt.r;
      if (pt.y + pt.r + pt.bs > maxY) maxY = pt.y + pt.r + pt.bs;   // 标签垂在圆下方
    });
    var M = 20;
    var rawW = (maxX - minX) + M * 2;
    var rawH = (maxY - minY) + M * 2;
    var W = Math.max(336, rawW);
    var H = Math.max(230, rawH);
    var offX = (W - (maxX - minX)) / 2 - minX;
    var offY = (H - (maxY - minY)) / 2 - minY;
    placed.forEach(function (pt) {
      pt.x += offX;
      pt.y += offY;
    });

    return {
      W: W,
      H: H,
      coreX: offX,
      coreY: offY,
      maxTheta: lastTheta,
      r0: r0,
      b: b,
      placed: placed,
    };
  }

  function spiralArmPath(cx, cy, r0, b, maxTheta, phase) {
    var end = Math.max(Math.PI * 2.4, maxTheta + 0.65);
    var steps = Math.max(48, Math.ceil(end / 0.14));
    var pts = [];
    for (var s = 0; s <= steps; s++) {
      var th = end * (s / steps);
      var rad = r0 * 0.45 + b * th;
      var a = th + phase - Math.PI / 2;
      pts.push((cx + rad * Math.cos(a)).toFixed(1) + ',' + (cy + rad * Math.sin(a)).toFixed(1));
    }
    return 'M' + pts.join(' L');
  }

  function renderHtml(items, opts) {
    opts = opts || {};
    var L = layout(items, opts);
    var gradId = 'gx-glow-' + String(opts.id || 'default').replace(/[^a-zA-Z0-9_-]/g, '');
    var glowR = Math.max(L.W, L.H) * 0.48;

    var rings = [0.28, 0.52, 0.78].map(function (f) {
      var rr = Math.min(L.W, L.H) * f * 0.62;
      return '<circle cx="' + L.coreX.toFixed(1) + '" cy="' + L.coreY.toFixed(1) + '" r="' + rr.toFixed(1) +
        '" fill="none" stroke="var(--gx-arm-2)" stroke-width="0.9" stroke-dasharray="3 5"/>';
    }).join('');

    var arms =
      '<path d="' + spiralArmPath(L.coreX, L.coreY, L.r0, L.b, L.maxTheta, 0) +
      '" fill="none" stroke="var(--gx-arm)" stroke-width="1.6" stroke-linecap="round"/>' +
      '<path d="' + spiralArmPath(L.coreX, L.coreY, L.r0, L.b, L.maxTheta, Math.PI * 2 / 3) +
      '" fill="none" stroke="var(--gx-arm-2)" stroke-width="1.1" stroke-linecap="round"/>' +
      '<path d="' + spiralArmPath(L.coreX, L.coreY, L.r0, L.b, L.maxTheta, Math.PI * 4 / 3) +
      '" fill="none" stroke="var(--gx-arm-2)" stroke-width="1.1" stroke-linecap="round"/>';

    var stars = '';
    for (var k = 0; k < 24; k++) {
      var sx = (((k * 73.1 + 19.7) % 100) / 100 * L.W).toFixed(1);
      var sy = (((k * 41.9 + 53.3) % 100) / 100 * L.H).toFixed(1);
      var sr = (0.7 + (k % 3) * 0.45).toFixed(2);
      var sop = (0.28 + (k % 5) * 0.13).toFixed(2);
      stars += '<circle cx="' + sx + '" cy="' + sy + '" r="' + sr + '" fill="var(--gx-star)" opacity="' + sop + '"/>';
    }

    var svgBg = '<svg class="gx-bg" viewBox="0 0 ' + L.W.toFixed(1) + ' ' + L.H.toFixed(1) +
      '" preserveAspectRatio="none" aria-hidden="true">' +
      '<defs><radialGradient id="' + gradId + '" cx="50%" cy="50%" r="50%">' +
      '<stop offset="0%" stop-color="var(--gx-core)" stop-opacity="1"/>' +
      '<stop offset="100%" stop-color="var(--gx-core)" stop-opacity="0"/>' +
      '</radialGradient></defs>' +
      stars +
      '<circle cx="' + L.coreX.toFixed(1) + '" cy="' + L.coreY.toFixed(1) + '" r="' + glowR.toFixed(1) +
      '" fill="url(#' + gradId + ')"/>' +
      rings + arms + '</svg>';

    var nodes = items.map(function (it, i) {
      var pt = L.placed[i];
      var isSel = opts.selected === it.symbol;
      var cls = 'gx-node' + (i === 0 ? ' is-core' : '') + (isSel ? ' is-sel' : '') +
        (it.dir === 'up' ? ' is-up' : (it.dir === 'down' ? ' is-down' : ''));
      var leftPct = (pt.x / L.W * 100).toFixed(3);
      var topPct = (pt.y / L.H * 100).toFixed(3);
      var wPct = (pt.r * 2 / L.W * 100).toFixed(3);
      var hPct = (pt.r * 2 / L.H * 100).toFixed(3);
      var bg = U.colorOf(it.symbol || it.name);
      var mono = U.shortName(it.name || it.symbol);
      var title = it.title || it.name || it.symbol;
      var img = it.logo
        ? '<img class="av-img" src="' + U.esc(it.logo) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display=&quot;none&quot;">'
        : '';
      /* 行星下方的当前指标值（仅排序激活时由视图层传入，如「分位 85」「息 5.62%」） */
      var badge = it.badge
        ? '<span class="gx-badge' + (it.badgeDim ? ' is-dim' : '') + '">' + U.esc(it.badge) + '</span>'
        : '';
      return '<button type="button" class="' + cls + '" data-act="' + U.esc(opts.act || '') +
        '" data-symbol="' + U.esc(it.symbol) + '" data-sym="' + U.esc(it.symbol) +
        '" data-rank="' + i + '" data-r="' + pt.r.toFixed(1) +
        '" title="' + U.esc(title) + '" aria-label="' + U.esc(title) +
        '" aria-pressed="' + (isSel ? 'true' : 'false') +
        '" style="left:' + leftPct + '%;top:' + topPct + '%;width:' + wPct + '%;height:' + hPct + '%">' +
        '<span class="gx-ico" style="background:' + bg + '"><span class="av-txt">' + U.esc(mono) + '</span>' + img + '</span>' +
        badge + '</button>';
    }).join('');

    return '<div class="gx-card">' +
      (opts.caption ? '<div class="gx-cap">' + U.esc(opts.caption) + '</div>' : '') +
      '<div class="gx-stage" style="aspect-ratio:' + L.W.toFixed(1) + ' / ' + L.H.toFixed(1) + '">' +
      svgBg + nodes + '</div>' +
      (opts.hint ? '<div class="gx-hint">' + U.esc(opts.hint) + '</div>' : '') +
      '</div>';
  }

  return { layout: layout, renderHtml: renderHtml };
})();
