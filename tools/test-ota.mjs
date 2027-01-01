/* 单元测试：OTA 清单（ota.json）一致性 & src/native-update.js 行为验证
 * 用法： node tools/test-ota.mjs
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PWA_DIR = path.join(ROOT, 'dist', 'pwa');

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log('  ✓ ' + name);
}

console.log('[test-ota] 1. 校验 dist/pwa/ota.json 与 sw.js / index.html 一致性');
const otaPath = path.join(PWA_DIR, 'ota.json');
assert.ok(fs.existsSync(otaPath), 'dist/pwa/ota.json 不存在，请先运行 node build.mjs');
const ota = JSON.parse(fs.readFileSync(otaPath, 'utf8'));
const swText = fs.readFileSync(path.join(PWA_DIR, 'sw.js'), 'utf8');
const htmlText = fs.readFileSync(path.join(PWA_DIR, 'index.html'), 'utf8');

check('ota.json schema === 1', () => assert.equal(ota.schema, 1));
check('webVersion 为 8 位十六进制', () => assert.match(ota.webVersion, /^[0-9a-f]{8}$/));
check('ota.json webVersion === sw.js VERSION', () => {
  const m = swText.match(/const VERSION = '([0-9a-f]{8})'/);
  assert.ok(m, '未在 sw.js 中找到 VERSION');
  assert.equal(ota.webVersion, m[1]);
});
check('index.html 注入了相同的 window.ziyouWebVersion', () => {
  assert.ok(htmlText.includes(`window.ziyouWebVersion="${ota.webVersion}"`));
});
check('ota.json 包含 index.html + pool/holder 快照共 3 个文件', () => {
  assert.ok(Array.isArray(ota.files));
  assert.equal(ota.files.length, 3);
  const paths = ota.files.map(f => f.path);
  assert.ok(paths.includes('index.html'));
  assert.ok(paths.some(p => /^pool-[0-9a-f]{16}\.js$/.test(p)));
  assert.ok(paths.some(p => /^holder-[0-9a-f]{16}\.js$/.test(p)));
});
check('ota.json 每个文件的 SHA-256 与字节数与本地产物完全一致', () => {
  for (const item of ota.files) {
    const full = path.join(PWA_DIR, item.path);
    assert.ok(fs.existsSync(full), `缺少文件: ${item.path}`);
    const bytes = fs.readFileSync(full);
    const sha = crypto.createHash('sha256').update(bytes).digest('hex');
    assert.equal(item.size, bytes.length, `${item.path} size 不一致`);
    assert.equal(item.sha256, sha, `${item.path} sha256 不一致`);
  }
});

console.log('\n[test-ota] 2. 校验 src/native-update.js 非原生浏览器环境为零开销空操作');
const nativeUpdateSrc = fs.readFileSync(path.join(ROOT, 'src', 'native-update.js'), 'utf8');
{
  const actions = {};
  const ctx = {
    window: {},
    document: { addEventListener: () => {}, getElementById: () => null },
    XJ: {
      util: { esc: (s) => String(s), pad2: (n) => String(n).padStart(2, '0') },
      ui: { on: (k, fn) => { actions[k] = fn; }, toast: () => {}, icon: () => '', openSheet: () => {} },
    },
    console,
    Date,
    Promise,
    setTimeout: () => 0,
  };
  ctx.window.XJ = ctx.XJ;
  vm.createContext(ctx);
  vm.runInContext(nativeUpdateSrc, ctx, { filename: 'src/native-update.js' });
  check('非原生环境 isNative() === false', () => assert.equal(ctx.XJ.nativeUpdate.isNative(), false));
  check('非原生环境 renderMineRow() 返回空字符串', () => assert.equal(ctx.XJ.nativeUpdate.renderMineRow(), ''));
  check('非原生环境 init() 不抛异常且不注册 XJ.native', () => {
    ctx.XJ.nativeUpdate.init();
    assert.equal(ctx.XJ.native, undefined);
    assert.equal(Object.keys(actions).length, 0);
  });
}

console.log('\n[test-ota] 3. 校验 src/native-update.js 原生 Capacitor mock 环境交互');
{
  const actions = {};
  const calls = [];
  const toasts = [];
  const nodes = {};
  const mockStore = { ui: { tab: 'watchlist', subPage: 'symbol' }, setUI: (p) => Object.assign(mockStore.ui, p) };
  const plugin = {
    confirmBoot: (args) => { calls.push(['confirmBoot', args]); return Promise.resolve({ ok: true }); },
    getInfo: () => Promise.resolve({
      appVersionName: '1.0.0',
      appVersionCode: 1,
      builtInWebVersion: '11111111',
      activeWebVersion: '11111111',
      pendingWebVersion: '',
      isOtaActive: false,
      lastRollbackReason: '',
    }),
    checkAndDownload: (args) => {
      calls.push(['checkAndDownload', args]);
      return Promise.resolve({
        status: 'ready',
        webVersion: '22222222',
        nativeUpdateAvailable: false,
        releaseNotes: '测试热更新',
      });
    },
    applyUpdate: () => { calls.push(['applyUpdate']); return Promise.resolve({ ok: true }); },
    saveTextFile: (args) => { calls.push(['saveTextFile', args]); return Promise.resolve({ ok: true }); },
  };
  const ctx = {
    window: {
      Capacitor: { isNativePlatform: () => true, Plugins: { ZiyouUpdater: plugin } },
      ziyouWebVersion: '11111111',
    },
    document: {
      hidden: false,
      addEventListener: () => {},
      getElementById: (id) => nodes[id] || null,
      createElement: () => ({ id: '', className: '', innerHTML: '', setAttribute: () => {}, parentNode: { removeChild: () => {} } }),
      body: { appendChild: (el) => { nodes[el.id] = el; } },
      querySelector: (sel) => {
        if (sel === '[data-act="closeSubPage"]') return { click: () => { mockStore.ui.subPage = null; } };
        return null;
      },
    },
    XJ: {
      store: mockStore,
      util: { esc: (s) => String(s), pad2: (n) => String(n).padStart(2, '0') },
      ui: {
        on: (k, fn) => { actions[k] = fn; },
        toast: (m) => toasts.push(m),
        icon: () => '',
        openSheet: () => {},
        closeSheet: () => {},
      },
    },
    console,
    Date,
    Promise,
    setTimeout: () => 0,
  };
  ctx.window.XJ = ctx.XJ;
  vm.createContext(ctx);
  vm.runInContext(nativeUpdateSrc, ctx, { filename: 'src/native-update.js' });
  ctx.XJ.nativeUpdate.init();

  check('原生环境 isNative() === true 且立即调用 confirmBoot()', () => {
    assert.equal(ctx.XJ.nativeUpdate.isNative(), true);
    assert.equal(calls[0][0], 'confirmBoot');
  });
  check('原生环境注册了 XJ.native.saveTextFile', () => {
    assert.equal(typeof ctx.XJ.native.saveTextFile, 'function');
  });
  await ctx.XJ.nativeUpdate.checkUpdate({ silent: false });
  check('checkUpdate 发现 ready 后状态更新并渲染更新提示条', () => {
    assert.equal(ctx.XJ.nativeUpdate.getState().status, 'ready');
    assert.equal(ctx.XJ.nativeUpdate.getState().pendingWebVersion, '22222222');
    assert.ok(nodes['ota-banner']);
    assert.ok(nodes['ota-banner'].innerHTML.includes('22222222'));
  });
  check('renderMineRow() 展示新版本徽标', () => {
    const row = ctx.XJ.nativeUpdate.renderMineRow();
    assert.ok(row.includes('应用更新'));
    assert.ok(row.includes('新版本'));
  });
  actions.applyOtaUpdate();
  check('applyOtaUpdate 调用原生 applyUpdate()', () => {
    assert.ok(calls.some(c => c[0] === 'applyUpdate'));
  });
  check('handleBack 逐级关闭子页 → 切回首页 → 返回 exit', () => {
    assert.equal(ctx.window.__xjHandleAndroidBack(), 'handled');
    assert.equal(mockStore.ui.subPage, null);
    assert.equal(ctx.window.__xjHandleAndroidBack(), 'handled');
    assert.equal(mockStore.ui.tab, 'overview');
    assert.equal(ctx.window.__xjHandleAndroidBack(), 'exit');
  });
}

console.log(`\n[test-ota] 全部通过 ✓ 共 ${passed} 项断言`);
