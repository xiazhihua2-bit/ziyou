/* ==================== 安卓原生热更新与壳能力桥接 ====================
 * 仅在 Capacitor 安卓容器（window.Capacitor.isNativePlatform() === true）下激活；
 * 普通浏览器 / PWA / 双击单文件版下所有入口都是零开销空操作。
 *
 * 与原生插件 ZiyouUpdaterPlugin.java 协作实现：
 *   1. 启动确认 confirmBoot()：解除崩溃回滚看门狗
 *   2. 静默检查并差分下载网页包 ota.json（复用未变化的 pool/holder 快照）
 *   3. 新版本就绪后弹出轻量提示条，用户点一下即切换到新版本（保留本地账本数据）
 *   4. 原生壳大版本更新检测（minNativeVersion / latestNativeVersion）与 APK 覆盖安装
 *   5. 导出 JSON / CSV 时走原生 MediaStore.Downloads + 系统分享菜单
 *   6. 安卓物理返回键 / 侧滑返回逐级退出弹层、子页、切回首页
 */
XJ.nativeUpdate = (function () {
  var U = XJ.util, UI = XJ.ui;
  var MANIFEST_URL = 'https://xiazhihua2-bit.github.io/ziyou/ota.json';
  var CHECK_COOLDOWN_MS = 30 * 60 * 1000;

  var initialized = false;
  var bannerDismissed = false;
  var lastCheckAt = 0;

  var state = {
    appVersionName: '1.0.0',
    appVersionCode: 1,
    builtInWebVersion: '',
    activeWebVersion: '',
    pendingWebVersion: '',
    isOtaActive: false,
    lastRollbackReason: '',
    status: 'idle',          // 'idle' | 'checking' | 'up_to_date' | 'ready' | 'native_required' | 'error'
    nativeUpdateAvailable: false,
    latestNativeVersion: 1,
    latestNativeVersionName: '',
    apkUrl: '',
    releaseNotes: '',
    remoteWebVersion: '',
    lastError: '',
    lastCheckedText: '',
  };

  function isNative() {
    try {
      return !!(typeof window !== 'undefined' &&
        window.Capacitor &&
        typeof window.Capacitor.isNativePlatform === 'function' &&
        window.Capacitor.isNativePlatform());
    } catch (e) {
      return false;
    }
  }

  function getPlugin() {
    try {
      var cap = window.Capacitor;
      if (!cap || !cap.Plugins) return null;
      return cap.Plugins.ZiyouUpdater || null;
    } catch (e) {
      return null;
    }
  }

  function currentWebVersion() {
    return state.activeWebVersion || state.builtInWebVersion ||
      (typeof window !== 'undefined' && window.ziyouWebVersion ? String(window.ziyouWebVersion) : '—');
  }

  function formatNowShort() {
    var d = new Date();
    return U.pad2(d.getHours()) + ':' + U.pad2(d.getMinutes());
  }

  function removeBanner() {
    var el = document.getElementById('ota-banner');
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }

  function renderBanner() {
    if (!isNative() || bannerDismissed) { removeBanner(); return; }
    var showReady = state.status === 'ready' && !!state.pendingWebVersion;
    var showNative = state.status === 'native_required' || (state.nativeUpdateAvailable && !showReady);
    if (!showReady && !showNative) { removeBanner(); return; }

    var el = document.getElementById('ota-banner');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ota-banner';
      el.className = 'ota-banner';
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }

    if (showReady) {
      el.innerHTML =
        '<div class="ota-banner-txt">' +
        '<strong>新版本已就绪</strong>' +
        '<span>内核 ' + U.esc(state.pendingWebVersion) + ' · 点右侧立即生效</span>' +
        '</div>' +
        '<button type="button" class="ota-banner-btn" data-act="applyOtaUpdate">立即更新</button>' +
        '<button type="button" class="ota-banner-x" data-act="dismissUpdateBanner" aria-label="稍后">×</button>';
    } else {
      var verTxt = state.latestNativeVersionName ? ('v' + state.latestNativeVersionName) : '新版安装包';
      el.innerHTML =
        '<div class="ota-banner-txt">' +
        '<strong>发现新版本 ' + U.esc(verTxt) + '</strong>' +
        '<span>' + (state.status === 'native_required' ? '需升级安装包以继续热更新' : '建议升级 SpaceX 安装包') + '</span>' +
        '</div>' +
        '<button type="button" class="ota-banner-btn" data-act="installNativeApk">升级</button>' +
        '<button type="button" class="ota-banner-x" data-act="dismissUpdateBanner" aria-label="稍后">×</button>';
    }
  }

  function refreshInfo() {
    var plugin = getPlugin();
    if (!plugin || typeof plugin.getInfo !== 'function') return Promise.resolve(state);
    return plugin.getInfo().then(function (info) {
      if (!info) return state;
      if (info.appVersionName) state.appVersionName = String(info.appVersionName);
      if (info.appVersionCode !== undefined) state.appVersionCode = Number(info.appVersionCode) || 1;
      if (info.builtInWebVersion !== undefined) state.builtInWebVersion = String(info.builtInWebVersion || '');
      if (info.activeWebVersion !== undefined) state.activeWebVersion = String(info.activeWebVersion || '');
      if (info.pendingWebVersion !== undefined) state.pendingWebVersion = String(info.pendingWebVersion || '');
      state.isOtaActive = !!info.isOtaActive;
      state.lastRollbackReason = String(info.lastRollbackReason || '');
      if (state.pendingWebVersion && state.status === 'idle') state.status = 'ready';
      return state;
    }).catch(function () { return state; });
  }

  function checkUpdate(opts) {
    opts = opts || {};
    var silent = !!opts.silent;
    var plugin = getPlugin();
    if (!plugin || typeof plugin.checkAndDownload !== 'function') {
      if (!silent) UI.toast('当前环境不支持原生更新检查');
      return Promise.resolve(null);
    }
    if (state.status === 'checking') return Promise.resolve(null);

    state.status = 'checking';
    state.lastError = '';
    lastCheckAt = Date.now();
    if (!silent) UI.toast('正在检查更新…');

    return plugin.checkAndDownload({ manifestUrl: MANIFEST_URL }).then(function (res) {
      res = res || {};
      state.lastCheckedText = formatNowShort();
      state.nativeUpdateAvailable = !!res.nativeUpdateAvailable;
      if (res.latestNativeVersion) state.latestNativeVersion = Number(res.latestNativeVersion) || state.latestNativeVersion;
      if (res.latestNativeVersionName) state.latestNativeVersionName = String(res.latestNativeVersionName);
      if (res.apkUrl !== undefined) state.apkUrl = String(res.apkUrl || '');
      if (res.releaseNotes !== undefined) state.releaseNotes = String(res.releaseNotes || '');
      if (res.webVersion) state.remoteWebVersion = String(res.webVersion);

      if (res.status === 'ready') {
        state.status = 'ready';
        state.pendingWebVersion = String(res.webVersion || state.pendingWebVersion);
        bannerDismissed = false;
        renderBanner();
        if (!silent) UI.toast('新版本 ' + state.pendingWebVersion + ' 已下载完成，可立即更新');
      } else if (res.status === 'native_required') {
        state.status = 'native_required';
        bannerDismissed = false;
        renderBanner();
        if (!silent) UI.toast('需要升级 SpaceX 安装包后才能继续更新');
      } else {
        state.status = 'up_to_date';
        renderBanner();
        if (!silent) {
          UI.toast(state.nativeUpdateAvailable ? '网页内核已是最新，发现新版安装包' : '已是最新版本');
        }
      }
      return res;
    }).catch(function (err) {
      state.status = 'error';
      state.lastError = (err && err.message) ? String(err.message) : '检查更新失败，请稍后重试';
      state.lastCheckedText = formatNowShort();
      if (!silent) UI.toast('检查更新失败：' + state.lastError);
      return null;
    });
  }

  function openUpdateSheet() {
    var modeLabel = state.isOtaActive ? '热更新' : '内置';
    var statusText = '尚未检查';
    if (state.status === 'checking') statusText = '正在检查…';
    else if (state.status === 'up_to_date') statusText = '已是最新版本' + (state.lastCheckedText ? '（' + state.lastCheckedText + '）' : '');
    else if (state.status === 'ready') statusText = '新版本 ' + state.pendingWebVersion + ' 已就绪，点击下方按钮立即生效';
    else if (state.status === 'native_required') statusText = '发现不兼容的重大更新，请先升级安装包';
    else if (state.status === 'error') statusText = '上次检查失败：' + (state.lastError || '网络异常');

    var html =
      '<div class="sync-kv" style="padding:4px 0 12px">' +
      '<div class="sync-kv-r"><span class="k">应用版本</span><span class="v">SpaceX v' + U.esc(state.appVersionName) + ' (build ' + U.esc(String(state.appVersionCode)) + ')</span></div>' +
      '<div class="sync-kv-r"><span class="k">网页内核</span><span class="v">' + U.esc(currentWebVersion()) + ' · ' + modeLabel + '</span></div>' +
      '<div class="sync-kv-r"><span class="k">更新状态</span><span class="v">' + U.esc(statusText) + '</span></div>' +
      (state.releaseNotes ? '<div class="tiny" style="margin-top:8px;line-height:1.6">更新说明：' + U.esc(state.releaseNotes) + '</div>' : '') +
      '</div>' +
      '<div style="display:flex;flex-direction:column;gap:8px;margin-top:6px">';

    if (state.status === 'ready' && state.pendingWebVersion) {
      html += '<button type="button" class="btn-block" data-act="applyOtaUpdate">立即重启并应用 ' + U.esc(state.pendingWebVersion) + '</button>';
    }
    if (state.nativeUpdateAvailable || state.status === 'native_required') {
      html += '<button type="button" class="btn-block' + (state.status === 'ready' ? ' ghost' : '') + '" data-act="installNativeApk">下载并升级 SpaceX ' + (state.latestNativeVersionName ? ('v' + U.esc(state.latestNativeVersionName)) : '安装包') + '</button>';
    }
    html += '<button type="button" class="btn-block ghost" data-act="checkAppUpdate">检查更新</button>';
    if (state.isOtaActive) {
      html += '<button type="button" class="btn-block ghost" data-act="resetOtaBundle">恢复 APK 内置版本</button>';
    }
    html += '</div>' +
      '<div class="tiny" style="margin-top:10px;line-height:1.6">日常功能更新会自动在后台下载并保留本地全部持仓与设置，无需卸载或重装 APK。</div>';

    UI.openSheet({ title: '应用更新', html: html });
  }

  function handleBack() {
    var cmdk = document.getElementById('cmdk-root');
    if (cmdk && cmdk.innerHTML && cmdk.innerHTML.trim()) {
      var mask = cmdk.querySelector('.cmdk-mask, [data-act="closeCmdK"]');
      if (mask) { mask.click(); return 'handled'; }
    }
    var flt = document.getElementById('float-root');
    if (flt && flt.innerHTML && flt.innerHTML.trim()) {
      var fmask = flt.querySelector('[data-act="closeFloat"]');
      if (fmask) { fmask.click(); return 'handled'; }
    }
    var modalRoot = document.getElementById('modal-root');
    if (modalRoot && modalRoot.children && modalRoot.children.length > 0) {
      if (UI.closeSheet) {
        UI.closeSheet();
        return 'handled';
      }
      var closeBtn = modalRoot.querySelector('[data-act="closeSheet"], .sheet-mask, .modal-mask');
      if (closeBtn) { closeBtn.click(); return 'handled'; }
    }
    if (XJ.store && XJ.store.ui && XJ.store.ui.subPage) {
      var backBtn = document.querySelector('[data-act="closeSubPage"]');
      if (backBtn) { backBtn.click(); return 'handled'; }
      try { history.back(); } catch (e) { /* ignore */ }
      return 'handled';
    }
    if (XJ.store && XJ.store.ui && XJ.store.ui.tab && XJ.store.ui.tab !== 'overview') {
      var homeTab = document.querySelector('.tabbar [data-tab="overview"], .tab-btn[data-tab="overview"]');
      if (homeTab) { homeTab.click(); return 'handled'; }
      XJ.store.setUI({ tab: 'overview', subPage: null, floatOpen: false });
      return 'handled';
    }
    return 'exit';
  }

  function renderMineRow() {
    if (!isNative()) return '';
    var hasUpdate = (state.status === 'ready' && !!state.pendingWebVersion) ||
      state.nativeUpdateAvailable || state.status === 'native_required';
    var modeLabel = state.isOtaActive ? '热更新' : '内置';
    var sub = hasUpdate
      ? '发现新版本，点此升级（当前 ' + currentWebVersion() + '）'
      : ('SpaceX v' + state.appVersionName + ' · 内核 ' + currentWebVersion() + '（' + modeLabel + '）');
    return '<button class="list-row" data-act="openAppUpdate">' +
      '<span class="row-ico">' + UI.icon('download', 16) + '</span>' +
      '<div class="row-main"><div class="row-t">应用更新' +
      (hasUpdate ? '<span class="pill blue" style="margin-left:6px">新版本</span>' : '') +
      '</div><div class="row-s">' + U.esc(sub) + '</div></div>' +
      '<span class="chev">' + UI.icon('chevron', 16) + '</span></button>';
  }

  function bindActions() {
    if (!UI || typeof UI.on !== 'function') return;
    UI.on('openAppUpdate', function () {
      refreshInfo().then(openUpdateSheet);
    });
    UI.on('checkAppUpdate', function () {
      checkUpdate({ silent: false }).then(function () {
        if (document.getElementById('modal-root') && document.getElementById('modal-root').children.length > 0) {
          openUpdateSheet();
        }
      });
    });
    UI.on('applyOtaUpdate', function () {
      var plugin = getPlugin();
      if (!plugin || typeof plugin.applyUpdate !== 'function') return;
      UI.toast('正在切换到新版本…');
      plugin.applyUpdate().catch(function (err) {
        UI.toast('应用更新失败：' + ((err && err.message) || '未知错误'));
      });
    });
    UI.on('installNativeApk', function () {
      var plugin = getPlugin();
      if (!plugin || typeof plugin.installApk !== 'function') return;
      if (!state.apkUrl) {
        UI.toast('暂未配置新版本安装包地址');
        return;
      }
      UI.toast('正在下载安装包…');
      plugin.installApk({ url: state.apkUrl }).catch(function (err) {
        UI.toast('下载安装包失败：' + ((err && err.message) || '网络异常'));
      });
    });
    UI.on('resetOtaBundle', function () {
      var plugin = getPlugin();
      if (!plugin || typeof plugin.resetToBuiltIn !== 'function') return;
      UI.toast('正在恢复内置版本…');
      plugin.resetToBuiltIn().catch(function (err) {
        UI.toast('恢复失败：' + ((err && err.message) || '未知错误'));
      });
    });
    UI.on('dismissUpdateBanner', function () {
      bannerDismissed = true;
      removeBanner();
    });
  }

  function init() {
    if (!isNative() || initialized) return;
    initialized = true;

    var plugin = getPlugin();
    if (plugin && typeof plugin.confirmBoot === 'function') {
      plugin.confirmBoot({ clearReason: false }).catch(function () { /* ignore */ });
    }

    XJ.native = {
      isNative: isNative,
      saveTextFile: function (filename, content, mime) {
        if (!plugin || typeof plugin.saveTextFile !== 'function') return Promise.resolve(false);
        return plugin.saveTextFile({ filename: filename, content: content, mime: mime })
          .then(function () { return true; })
          .catch(function (err) {
            UI.toast('保存文件失败：' + ((err && err.message) || '请检查存储权限'));
            return false;
          });
      },
    };

    window.__xjHandleAndroidBack = handleBack;
    bindActions();

    refreshInfo().then(function () {
      if (state.lastRollbackReason) {
        UI.toast('检测到异常，已自动回退到稳定版本');
        if (plugin && typeof plugin.confirmBoot === 'function') {
          plugin.confirmBoot({ clearReason: true }).catch(function () { /* ignore */ });
        }
      }
      renderBanner();
    });

    setTimeout(function () { checkUpdate({ silent: true }); }, 2500);
    if (typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', function () {
        if (!document.hidden && (Date.now() - lastCheckAt) > CHECK_COOLDOWN_MS) {
          checkUpdate({ silent: true });
        }
      });
    }
  }

  return {
    isNative: isNative,
    init: init,
    checkUpdate: checkUpdate,
    renderMineRow: renderMineRow,
    handleBack: handleBack,
    getState: function () { return state; },
  };
})();
