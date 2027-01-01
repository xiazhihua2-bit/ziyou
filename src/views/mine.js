/* ==================== 视图：我的（数据管理 / 账户 / 设置） ==================== */
XJ.views.mine = (function () {
  var U = XJ.util, UI = XJ.ui;

  /* 实时汇率（本机 settings.fx，刻意不进跨设备同步）：显示当前数值与更新时间，
     让「用实时汇率显示数据」这件事在界面上可被验证。 */
  function fxLine() {
    var fx = (XJ.store.state && XJ.store.state.settings && XJ.store.state.settings.fx) || {};
    var parts = ['USD', 'HKD', 'JPY'].filter(function (code) { return U.num(fx[code]) > 0; }).map(function (code) {
      var at = new Date((fx.observedAt || {})[code] || fx.updatedAt || '');
      return code + '/CNY ' + U.money(fx[code], 4) + (!isNaN(at.getTime()) ? '（' +
        U.pad2(at.getMonth() + 1) + '-' + U.pad2(at.getDate()) + ' ' + U.pad2(at.getHours()) + ':' + U.pad2(at.getMinutes()) + '）' : '');
    });
    if (!parts.length) return '尚未取得汇率，外币金额按原币显示';
    return parts.join(' · ') + '（每 30 秒刷新，回到前台立即刷新）' +
      (XJ.store.ui.fxError ? ' · 本次刷新失败，仍用上一次的汇率' : '');
  }

  function renderAccounts() {
    var st = XJ.store;
    var list = st.accounts();
    var counts = {};
    st.state.transactions.forEach(function (t) {
      counts[t.accountId] = (counts[t.accountId] || 0) + 1;
    });

    var html = '<div class="card flush">' +
      '<div style="padding:14px 16px 10px"><div class="card-head" style="margin:0"><h2>账户管理</h2>' +
      '<div class="spacer"></div><span class="hint">' + list.length + ' 个</span></div></div>';
    html += list.map(function (a) {
      return '<button class="list-row" data-act="openAccountEditor" data-id="' + U.esc(a.accountId) + '">' +
        '<div class="row-main">' +
        '<div class="row-t">' + U.esc(a.name) +
        (a.accountId === st.state.settings.defaultAccountId ? '<span class="pill blue">默认</span>' : '') +
        '</div>' +
        '<div class="row-s">' + U.esc({ BROKER: '券商账户', FAMILY: '家人账户', OTHER: '其他' }[a.type] || '其他') +
        ' · ' + (counts[a.accountId] || 0) + ' 笔交易</div>' +
        '</div>' +
        '<span class="chev">' + UI.icon('chevron', 16) + '</span>' +
        '</button>';
    }).join('');
    html += '</div>';
    html += '<div style="margin-top:10px"><button class="btn-block ghost" data-act="openAccountEditor">' +
      UI.icon('plus', 16) + ' 新建账户</button></div>';
    return html;
  }

  function renderTransactions() {
    var st = XJ.store;
    var folded = XJ.store.folded('foldMineTx');   // 默认折叠（util.FOLD.collapsed）
    var f = st.ui.ledgerFilters || {};
    var query = (f.query || '').trim().toLowerCase();
    var txs = st.state.transactions.filter(function (t) {
      return (!f.account || f.account === t.accountId) && (!f.action || f.action === t.action) &&
        (!f.beg || t.date >= f.beg) && (!f.end || t.date <= f.end) &&
        (!query || (t.symbol + ' ' + st.symbolName(t.symbol)).toLowerCase().includes(query));
    }).sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return String(b.createdAt || '').localeCompare(String(a.createdAt || '')) || String(a.txId).localeCompare(String(b.txId));
    });
    var limit = st.ui.ledgerLimit || 30;

    var html = '<div class="card flush">' +
      '<div style="padding:14px 16px 10px">' +
      '<div class="card-head" style="margin:0">' +
      '<button class="fold-head" data-act="toggleFoldMineTx">' +
      '<h2>交易流水</h2>' +
      '<span class="hint">共 ' + st.state.transactions.length + ' 笔</span>' +
      '<span class="fold-caret' + (folded ? ' folded' : '') + '">' + UI.icon('chevron', 14) + '</span>' +
      '</button>' +
      '<div class="spacer"></div>' +
      '<button class="ghost-btn" data-act="openTxEditor">' + UI.icon('plus', 14) + ' 记一笔</button>' +
      '</div></div>';
    if (!st.state.transactions.length) {
      html += '<div style="padding:0 16px 16px" class="tiny">暂无交易记录。持仓由交易流水推导，添加交易即可建立持仓。</div>';
    } else if (folded) {
      html += '<div class="fold-hint">展开查看和筛选全部流水</div>';
    } else {
      function option(value, label, selected) {
        return '<option value="' + U.esc(value) + '"' + (selected === value ? ' selected' : '') + '>' + U.esc(label) + '</option>';
      }
      html += '<form class="ledger-filters" id="ledger-filters">' +
        '<label>名称或代码<input type="search" name="query" value="' + U.esc(f.query || '') + '"></label>' +
        '<label>账户<select name="account"><option value="">全部账户</option>' +
        st.state.accounts.map(function (a) { return option(a.accountId, a.name, f.account); }).join('') + '</select></label>' +
        '<label>交易类型<select name="action"><option value="">全部类型</option>' +
        [['BUY', '买入'], ['SELL', '卖出'], ['ADJUST', '成本调整']].map(function (a) { return option(a[0], a[1], f.action); }).join('') + '</select></label>' +
        '<label>起始日期<input type="date" name="beg" value="' + U.esc(f.beg || '') + '"></label>' +
        '<label>结束日期<input type="date" name="end" value="' + U.esc(f.end || '') + '"></label>' +
        '<div class="ledger-actions"><button type="submit" class="ghost-btn primary">筛选</button>' +
        '<button type="button" class="ghost-btn" data-act="resetLedgerFilters">重置</button></div></form>' +
        '<div class="fold-hint">' + (txs.length ? '符合条件 ' + txs.length + ' 笔' : '没有符合条件的交易') + '</div>';
      html += txs.slice(0, limit).map(function (t) {
        var isAdj = t.action === 'ADJUST';
        var amt = isAdj ? U.n0(t.amount) : U.n0(t.quantity) * U.n0(t.price);
        return '<button class="list-row" data-act="openTxEditor" data-id="' + U.esc(t.txId) + '">' +
          '<div class="row-main">' +
          '<div class="row-t">' + U.esc(st.symbolName(t.symbol)) +
          (isAdj
            ? '<span class="pill div">成本调整</span>'
            : '<span class="pill ' + (t.action === 'BUY' ? 'up' : 'down') + '">' + (t.action === 'BUY' ? '买入' : '卖出') + '</span>') +
          '</div>' +
          '<div class="row-s">' + U.esc(XJ.market.displayCode(t.symbol)) + ' · ' + U.esc(t.date) + ' · ' +
          U.esc(st.accountName(t.accountId)) +
          (isAdj ? '' : ' · ' + U.qtyText(t.quantity) + '股 @ ' + U.money(t.price, 3)) + '</div>' +
          '</div>' +
          '<div class="row-right"><div class="row-v' + (isAdj ? ' ' + U.dirClass(amt) : '') + '" data-anim="A">' + U.signMoney(amt) + '</div>' +
          (!isAdj && U.n0(t.fee) ? '<div class="row-v2" data-anim="A">费 ' + U.money(t.fee) + '</div>' : '') +
          '</div>' +
          '<span class="chev">' + UI.icon('chevron', 16) + '</span>' +
          '</button>';
      }).join('');
      if (txs.length > limit) html += '<button class="btn-block ghost" data-act="loadMoreLedger">显示更多交易</button>';
    }
    html += '</div>';
    return html;
  }

  function renderExpenses() {
    var st = XJ.store;
    var list = st.state.expenses.slice().sort(function (a, b) { return a.sortOrder - b.sortOrder; });
    var total = U.sum(list.filter(function (e) { return e.enabled; }), function (e) { return U.n0(e.monthlyAmount) * 12; });

    var html = '<div class="card flush">' +
      '<div style="padding:14px 16px 10px"><div class="card-head" style="margin:0"><h2>息覆生活 · 支出项</h2>' +
      '<div class="spacer"></div><span class="hint">' + U.moneySign(total, 0) + '/年</span></div></div>';
    html += list.map(function (e) {
      return '<button class="list-row" data-act="openExpenseEditor" data-key="' + U.esc(e.key) + '">' +
        '<div class="row-main">' +
        '<div class="row-t">' + U.esc(e.label) +
        (e.enabled ? '' : '<span class="pill gray">已停用</span>') + '</div>' +
        '<div class="row-s">' + U.moneySign(e.monthlyAmount, 0) + '/月 · ' + U.moneySign(U.n0(e.monthlyAmount) * 12, 0) + '/年</div>' +
        '</div>' +
        '<span class="chev">' + UI.icon('chevron', 16) + '</span>' +
        '</button>';
    }).join('');
    html += '</div>';
    return html;
  }

  /* ---------------- 跨设备同步（精简面板） ----------------
   * 一张卡只回答四件事：开没开 / 上次同步怎么样 / 怎么配对 / 出错怎么自救。
   * 连接信息与详细日志收在折叠区里，需要时再展开。 */
  function renderSync() {
    var st = XJ.store;
    var SY = XJ.sync;
    if (!SY) return '';
    var s = SY.status();
    var available = false;
    try { available = (location.protocol === 'http:' || location.protocol === 'https:'); } catch (e) { available = false; }

    if (!available) {
      return '<div class="card flush sync-card">' +
        '<div style="padding:14px 16px 10px"><div class="card-head" style="margin:0"><h2>跨设备同步</h2></div></div>' +
        '<div class="list-row" style="pointer-events:none"><div class="row-main">' +
        '<div class="row-t">当前打开方式不支持同步</div>' +
        '<div class="row-s">双击本地 HTML 打开时浏览器无法联网同步。用网址（http/https）打开即可；本地功能不受影响。</div>' +
        '</div></div></div>';
    }

    var head = '<div class="card flush sync-card">' +
      '<div style="padding:14px 16px 10px"><div class="card-head" style="margin:0"><h2>跨设备同步</h2>' +
      '<label class="switch"><input type="checkbox" data-act="toggleSync"' + (s.enabled ? ' checked' : '') +
      '><span></span></label></div></div>';

    /* 状态一行：连没连上 / 上次同步 / 待推条数 */
    var main = s.paired ? '已连接 · 位置 ' + (s.boxFingerprint || '—') : '未配对';
    var sub = s.lastOkAt
      ? '上次同步 ' + fmtWhen(s.lastOkAt) + ' · 待推 ' + s.pending + ' 条'
      : (s.enabled ? '已开启，正在等待首次同步' : '打开开关并完成一次配对后生效');
    if (s.rateResetAt) sub = '触发 GitHub 限流，将于 ' + new Date(s.rateResetAt).toLocaleTimeString() + ' 后自动继续';

    var body = '<div class="list-row" style="pointer-events:none"><div class="row-main">' +
      '<div class="row-t">' + U.esc(main) + '</div>' +
      '<div class="row-s">' + U.esc(sub) + '</div></div></div>';

    /* 错误行：只在真的出错时出现，并把「该做什么」说清楚 */
    if (s.lastErr) {
      var mins = s.failSince ? Math.max(1, Math.round((Date.now() - s.failSince) / 60000)) : 0;
      body += '<div class="list-row sync-err" style="pointer-events:none"><div class="row-main">' +
        '<div class="row-t">' + U.esc(s.lastErr.msg) + '</div>' +
        '<div class="row-s">' + (mins > 1 ? '已连续失败 ' + mins + ' 分钟' : '本机数据完好无损') + '</div></div></div>';
    }

    /* 折叠区 1：连接信息（只读）—— 语义统一：true = 折叠 */
    var connFolded = XJ.store.folded('foldSyncConn');
    body += '<button class="fold-head" data-act="syncFoldConn">连接信息' +
      '<span class="fold-caret' + (connFolded ? ' folded' : '') + '"></span></button>';
    if (!connFolded) {
      body += '<div class="sync-kv">' +
        kvLine('云端位置', s.gistId || '—') +
        kvLine('位置指纹', s.boxFingerprint || '—') +
        kvLine('云端版本', s.version ? ('第 ' + s.version + ' 版') : '—') +
        kvLine('本机设备', shortId(s.deviceId)) +
        kvLine('修订账本', s.ledger + ' 条记录' + (s.tombstones ? ' · 墓碑 ' + s.tombstones : '')) +
        kvLine('令牌权限', s.tokenScopes || '未知') +
        kvLine('存储方式', s.storageMode === 'idb' ? 'IndexedDB' : (s.storageMode === 'ls' ? '浏览器本地存储' : '不可用')) +
        '<div class="sync-btns">' +
        '<button class="btn-block ghost" data-act="syncNow">立即同步</button>' +
        '<button class="btn-block ghost" data-act="syncRepair">重新配对（粘贴口令）</button>' +
        (s.paired ? '<button class="btn-block ghost" data-act="syncCopyCode">复制配对口令</button>' : '') +
        '<button class="btn-block ghost" data-act="syncReset">重置连接</button>' +
        '</div>' +
        '<div class="tiny">配对口令等同云端钥匙，复制后 8 秒会自动清空剪贴板。' +
        '多台设备各点一次配对链接即可，之后自动保持一致。</div>' +
        '</div>';
    }

    /* 折叠区 2：详细日志（只在内存里，刷新即清） */
    var logs = SY.logAll ? SY.logAll() : [];
    var logFolded = XJ.store.folded('foldSyncLog');
    body += '<button class="fold-head" data-act="syncFoldLog">详细日志' +
      '<span class="fold-caret' + (logFolded ? ' folded' : '') + '"></span></button>';
    if (!logFolded) {
      body += '<div class="sync-log">' + (logs.length
        ? logs.slice().reverse().map(function (l) {
            return '<div class="sync-log-l"><span class="t">' + U.esc(String(l.ts).slice(11, 19)) +
              '</span><span class="k k-' + U.esc(l.kind) + '">' + U.esc(l.kind) + '</span>' +
              '<span class="x">' + U.esc(l.text) + '</span></div>';
          }).join('')
        : '<div class="tiny">本次打开页面后暂无记录</div>') + '</div>';
    }

    return head + body + '</div>';
  }
  function kvLine(k, v) {
    return '<div class="sync-kv-r"><span class="k">' + U.esc(k) + '</span><span class="v">' + U.esc(v) + '</span></div>';
  }
  function shortId(id) {
    if (!id) return '—';
    return String(id).length > 12 ? String(id).slice(0, 12) + '…' : String(id);
  }
  function fmtWhen(ts) {
    try {
      var d = new Date(ts);
      var today = new Date();
      var sameDay = d.toDateString() === today.toDateString();
      return (sameDay ? '今天 ' : (d.getMonth() + 1) + '/' + d.getDate() + ' ') +
        d.toTimeString().slice(0, 5);
    } catch (e) { return '—'; }
  }

  function renderData() {
    var st = XJ.store;
    var s = XJ.calc.summary(st.state, st.acc());
    var modeLabel = XJ.storage.modeLabel();
    var lastQuote = st.state.settings.lastQuoteAt;

    var html = '<div class="card flush">' +
      '<div style="padding:14px 16px 10px"><div class="card-head" style="margin:0"><h2>数据管理</h2></div></div>';

    if (XJ.storage.recoveryCopy()) html += '<button class="list-row" data-act="openRecoveryCopy">' +
      '<div class="row-main"><div class="row-t">发现备用账本</div><div class="row-s">预览、导出或合并本机备用记录</div></div>' +
      '<span class="chev">' + UI.icon('chevron', 16) + '</span></button>';

    html += '<button class="list-row" data-act="exportJson">' +
      '<span class="row-ico">' + UI.icon('download', 16) + '</span>' +
      '<div class="row-main"><div class="row-t">导出全部数据（JSON）</div>' +
      '<div class="row-s">含账户、持仓、交易、分红方案与到账记录，可在其他设备导入</div></div>' +
      '<span class="chev">' + UI.icon('chevron', 16) + '</span></button>';

    html += '<button class="list-row" data-act="openTransfer">' +
      '<span class="row-ico">' + UI.icon('globe', 16) + '</span>' +
      '<div class="row-main"><div class="row-t">跨设备搬运（手机 / 平板）</div>' +
      '<div class="row-s">生成一段文本或链接，用微信/QQ 发到另一台设备打开即可导入，不经过任何服务器</div></div>' +
      '<span class="chev">' + UI.icon('chevron', 16) + '</span></button>';

    /* 同步卡片紧跟搬运入口：两者是「手动搬」与「自动同步」的关系 */
    html += renderSync();

    html += '<button class="list-row" data-act="importJson">' +
      '<span class="row-ico">' + UI.icon('upload', 16) + '</span>' +
      '<div class="row-main"><div class="row-t">导入数据（JSON）</div>' +
      '<div class="row-s">从别的设备/浏览器迁移数据</div></div>' +
      '<span class="chev">' + UI.icon('chevron', 16) + '</span></button>';

    html += '<button class="list-row" data-act="exportCsvTx">' +
      '<span class="row-ico">' + UI.icon('download', 16) + '</span>' +
      '<div class="row-main"><div class="row-t">导出交易流水（CSV）</div>' +
      '<div class="row-s">可用 Excel 直接打开</div></div>' +
      '<span class="chev">' + UI.icon('chevron', 16) + '</span></button>';

    html += '<button class="list-row" data-act="exportCsvRec">' +
      '<span class="row-ico">' + UI.icon('download', 16) + '</span>' +
      '<div class="row-main"><div class="row-t">导出分红台账（CSV）</div>' +
      '<div class="row-s">按到账日期排序</div></div>' +
      '<span class="chev">' + UI.icon('chevron', 16) + '</span></button>';

    html += '<button class="list-row" data-act="clearData">' +
      '<span class="row-ico danger">' + UI.icon('trash', 16) + '</span>' +
      '<div class="row-main"><div class="row-t c-up">清空本地数据</div>' +
      '<div class="row-s">删除本机保存的全部记录，操作前建议先导出备份</div></div>' +
      '<span class="chev">' + UI.icon('chevron', 16) + '</span></button>';

    html += '</div>';

    html += '<div class="card sys-card">' +
      '<div class="sys-grid">' +
      '<div class="sys-cell"><span class="k">STORAGE · 存储方式</span><strong class="v">' + U.esc(modeLabel) + '</strong></div>' +
      '<div class="sys-cell"><span class="k">HOLDINGS · 持仓标的</span><strong class="v">' + s.count + ' 只</strong></div>' +
      '<div class="sys-cell"><span class="k">RECORDS · 交易 / 到账</span><strong class="v">' + st.state.transactions.length + ' / ' + st.state.received.length + '</strong></div>' +
      '<div class="sys-cell"><span class="k">LAST SYNC · 最近行情</span><strong class="v is-mono">' +
      (lastQuote ? U.esc(String(lastQuote).slice(0, 16).replace('T', ' ')) : '尚未同步') + '</strong></div>' +
      '</div></div>';
    return html;
  }

  function renderSettings() {
    var st = XJ.store;
    var s = st.state.settings;
    var html = '<div class="card flush">' +
      '<div style="padding:14px 16px 10px"><div class="card-head" style="margin:0"><h2>提醒与设置</h2></div></div>';

    /* 外观：跟随系统 / 浅色 / 深色（本机偏好，不参与跨设备同步） */
    var theme = (s.theme === 'light' || s.theme === 'dark' || s.theme === 'auto') ? s.theme : 'dark';
    var THEMES = [['auto', '跟随系统'], ['light', '洁净浅色'], ['dark', '深空黑']];
    var themeLabel = THEMES.filter(function (t) { return t[0] === theme; })[0][1];
    html += '<div class="list-row" style="pointer-events:none">' +
      '<span class="row-ico">' + UI.icon('palette', 16) + '</span>' +
      '<div class="row-main">' +
      '<div class="row-t">外观</div>' +
      '<div class="row-s">当前 ' + U.esc(themeLabel) + ' · 只影响这台设备（不参与同步）</div></div></div>';
    html += '<div class="chips" style="padding:0 16px 12px 56px">' + THEMES.map(function (t) {
      return '<button type="button" class="chip' + (theme === t[0] ? ' active' : '') +
        '" data-act="setTheme" data-v="' + t[0] + '">' + t[1] + '</button>';
    }).join('') + '</div>';

    html += '<button class="list-row" data-act="openOcrSettings">' +
      '<span class="row-ico">' + UI.icon('scan', 16) + '</span>' +
      '<div class="row-main"><div class="row-t">截图识别设置</div>' +
      '<div class="row-s">智谱 GLM-4V 多模态识别 · 模型与 API Key（截图会上传到智谱服务器）</div></div>' +
      '<span class="chev">' + UI.icon('chevron', 16) + '</span></button>';
    html += '<button class="list-row" data-act="openReminderSetting">' +
      '<span class="row-ico">' + UI.icon('bell', 16) + '</span>' +
      '<div class="row-main"><div class="row-t">分红提前提醒</div>' +
      '<div class="row-s">在除权除息日前 ' + U.n0(s.reminderLeadDays) + ' 天提示（需保持页面打开）</div></div>' +
      '<span class="chev">' + UI.icon('chevron', 16) + '</span></button>';
    html += '<button class="list-row" data-act="openDivFunSetting">' +
      '<span class="row-ico">' + UI.icon('spark', 16) + '</span>' +
      '<div class="row-main"><div class="row-t">分红换算基准</div>' +
      '<div class="row-s">「分红汇总」里「相当于 N 个月 ___」的换算对象与月费（当前 ' +
      U.esc((s.dividendFun && s.dividendFun.name) || '视频会员') + ' ¥' +
      U.thousands(U.n0(s.dividendFun && s.dividendFun.monthly)) + '/月）</div></div>' +
      '<span class="chev">' + UI.icon('chevron', 16) + '</span></button>';
    html += '<button class="list-row" data-act="refreshLogos">' +
      '<span class="row-ico">' + UI.icon('tag', 16) + '</span>' +
      '<div class="row-main"><div class="row-t">重新获取公司图标</div>' +
      '<div class="row-s">清空图标缓存并重新解析（A股取同花顺，美股按代码直取品牌源，港股取官网图标）</div></div>' +
      '<span class="chev">' + UI.icon('chevron', 16) + '</span></button>';
    html += '<button class="list-row" data-act="checkReminders">' +
      '<span class="row-ico">' + UI.icon('calendar', 16) + '</span>' +
      '<div class="row-main"><div class="row-t">立即检查待收分红</div>' +
      '<div class="row-s">列出即将到账的分红</div></div>' +
      '<span class="chev">' + UI.icon('chevron', 16) + '</span></button>';
    if (XJ.nativeUpdate && typeof XJ.nativeUpdate.renderMineRow === 'function') {
      html += XJ.nativeUpdate.renderMineRow();
    }
    html += '</div>';

    html += '<div class="card">' +
      '<div class="card-head"><h2>关于</h2></div>' +
      '<div class="tiny" style="line-height:1.85">' +
      '<b>SPACEX · 轨道股息遥测</b> · 单文件 PWA。数据默认全部保存在你自己的浏览器里，' +
      '只在取行情与分红时访问公开接口。<br><br>' +
      '<b>只做记录</b>：本应用不提供股票买卖、不推荐标的、不提供任何投资建议或收益承诺。<br><br>' +
      '<b>数据来源</b>：行情与汇率来自腾讯财经公开接口，分红方案来自东方财富（A股 / 港股 / 美股）与天天基金公开接口，均为公开信息的整理，可能存在延迟或偏差，请以券商与交易所披露为准。<br><br>' +
      '<b>实时汇率</b>：' + U.esc(fxLine()) + '<br><br>' +
      '<b>已知局限</b>：<br>' +
      '· A 股分红数据源没有独立的「派息日」字段，口径上「派息日 = 除权除息日」，界面标注为「预计派息日」；基金、港股、美股为数据源给出的真实派息日<br>' +
      '· 美股分红自动同步自东方财富美股 F10 公开报表；实施状态按【除息日推断】，并非官方进度；币种 USD、金额税前，未计入境外预扣税（美股通常 10%）<br>' +
      '· 美股单笔分红按实时汇率折人民币展示；汇率未取到时显示 USD 原币、不折算。跨市场汇总数字仍沿用原有口径<br>' +
      '· 美股按季度/月度派息，没有年报预案公告日，不绘制按财年口径的股息率曲线；预测年分红按近 12 个月（除息日归属）年化<br>' +
      '· 分红统一按税前口径，未计入分红个税与境外预扣税<br>' +
      '· 多币种以人民币折算为主口径；其它统计在汇率缺失时按 1 折算<br>' +
      '· 跨设备迁移用「跨设备搬运」或 JSON 导出导入，数据不经过任何服务器<br>' +
      '· 直接以 file:// 打开时浏览器不支持 Service Worker 与系统级推送' +
      '</div></div>';
    return html;
  }

  function render() {
    var hasPool = !!(XJ.pool515450 || window.ziyouSnapshots);
    var html = '<div class="card mine-quick-card" aria-label="快捷工具"><div class="mine-quick-grid">' +
      '<button type="button" class="mine-q-btn" data-act="openAnalysis">' +
      '<span class="mine-q-ico">' + UI.icon('chart', 18) + '</span><span>账户分析</span></button>' +
      '<button type="button" class="mine-q-btn" data-act="openDivSum">' +
      '<span class="mine-q-ico">' + UI.icon('calendar', 18) + '</span><span>分红汇总</span></button>' +
      '<button type="button" class="mine-q-btn" data-act="openReport" data-mode="monthly">' +
      '<span class="mine-q-ico">' + UI.icon('mail', 18) + '</span><span>投资报告</span></button>' +
      (hasPool
        ? '<button type="button" class="mine-q-btn" data-act="poolEnter">' +
          '<span class="mine-q-ico">' + UI.icon('layers', 18) + '</span><span>股票池</span></button>'
        : '<button type="button" class="mine-q-btn" data-act="openTransfer">' +
          '<span class="mine-q-ico">' + UI.icon('globe', 18) + '</span><span>跨设备搬运</span></button>') +
      '</div></div>';
    html += renderAccounts();
    html += '<div class="section-title">交易记录</div>';
    html += renderTransactions();
    html += '<div class="section-title">息覆生活</div>';
    html += renderExpenses();
    html += '<div class="section-title">账户分析</div>';
    html += '<div class="card flush">' +
      '<button class="list-row" data-act="openAnalysis">' +
      '<span class="row-ico">' + UI.icon('chart', 16) + '</span>' +
      '<div class="row-main"><div class="row-t">账户分析</div>' +
      '<div class="row-s">资产走势曲线（市值/净资产/收益率） · 持仓盈亏榜 · 股息率分层 · 市场分布 · 集中度</div></div>' +
      '<span class="chev">' + UI.icon('chevron', 16) + '</span></button>' +
      '</div>';

    html += '<div class="section-title">数据</div>';
    html += renderData();
    html += '<div class="section-title">设置</div>';
    html += renderSettings();
    return html;
  }

  return { render: render };
})();
