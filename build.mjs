/* 零依赖构建脚本：把多文件源码合并成单文件 HTML，并产出可部署的 PWA 目录
 * 用法： node build.mjs
 *
 * 产出两份互不影响的东西：
 *   dist/自由.html        单文件，双击即用（可选从 ZIYOU_OCR_KEY 读取本地 OCR Key）
 *   dist/pwa/             部署用（index.html + manifest + Service Worker + PNG 图标），OCR Key 置空
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

// JS 拼接顺序即执行顺序，必须与源码里的依赖关系一致
const JS_FILES = [
  'src/util.js',
  'src/market.js',
  'src/universe.js',       // 指数成分白名单（美股/日股搜索准入，静态快照）
  'src/model.js',
  'src/storage.js',
  'src/transfer.js',
  'src/sync-core.js',      // 同步纯逻辑内核（依赖 transfer 的 base64url 工具）
  'src/usdiv.js',          // 美股分红（东财 F10：后缀探测 + JSONP + 同形方案 + 金额折算）
  'src/fetcher.js',
  'src/ocr.js',
  'src/chart.js',
  'src/calc.js',
  'src/pool-515450.js',    // 515450 股票池静态快照（tools/build-pool-515450.mjs 生成）
  'src/holder-515450.js',  // 515450 股东持股快照（tools/build-holder-515450.mjs 生成）
  'src/store.js',
  'src/anim.js',           // 全局数字动效（值比对 → 模糊→清晰 + count-up），render 与 firePatchDom 共用
  'src/sync-transport.js', // 传输层（换后端只改这个文件）
  'src/sync.js',           // 编排层（依赖 store / storage / sync-core）
  'src/ui.js',
  'src/spacex-fx.js',      // SpaceX 火箭回收开场动效 / 轨道背景 / 星链+AI遥测组件
  'src/dnd.js',            // 长按拖拽排序引擎（Tab / 分组管理共用）
  'src/views/overview.js',
  'src/views/networth.js',
  'src/views/calendar.js',
  'src/views/plan.js',
  'src/views/divsummary.js',
  'src/views/report.js',
  'src/wl-sort.js',        // 自选列表排序 hook（按 groupId 存状态，所有分组共用）
  'src/holder-sort.js',     // 股东持股四列排序（独立 LS key，不动 wl-sort）
  'src/holder-chart.js',    // 股东持股环形图 / 双轴柱线图（复用 chart.js 的 brush）
  'src/views/watchlist.js',
  'src/views/pool.js',      // 股票池独立子页（依赖 wl-sort / pool-515450）
  'src/views/holder.js',    // 股东持股独立子页（依赖 holder-* / holder-515450）
  'src/views/search.js',
  'src/views/mine.js',
  'src/views/analysis.js',
  'src/views/symbol.js',
  'src/native-update.js',  // 安卓原生壳热更新与返回键桥接（非原生环境零开销空操作）
  'src/app.js',
];

/* OCR 默认 Key：只注入单文件产物；部署版置空（公开即等于把额度送人） */
const OCR_KEY = (process.env.ZIYOU_OCR_KEY || '').trim();
const KEY_PLACEHOLDER = '__XJ_OCR_KEY__';

const APP_NAME = 'SpaceX · 轨道股息遥测';
const SHORT_NAME = 'SpaceX';
const THEME = '#000000';
const ICON_FILES = ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];

/* ---------------- 手动主题通道（构建期派生，源码零漂移） ----------------
 * 源码只维护两份变量：「浅色 :root」与「@media (prefers-color-scheme: dark) 里的 :root」。
 * 这里把它们复制成带 data-theme 的属性选择器版本追加到末尾：
 *   :root[data-theme="light"]  —— 系统深色时手动选浅色
 *   :root[data-theme="dark"]   —— 系统浅色时手动选深色
 * 特异性 :root[data-theme=x] (0,1,1) > :root (0,1,0)，所以手动档能盖住系统偏好。
 * 手写第二份必然漂移，交给构建派生。 */
function grabBlock(text, fromIdx) {
  const open = text.indexOf('{', fromIdx);
  let d = 0, close = -1;
  for (let i = open; i < text.length; i++) {
    if (text[i] === '{') d++;
    else if (text[i] === '}') { d--; if (d === 0) { close = i; break; } }
  }
  return text.slice(open + 1, close);
}
function deriveThemeChannels(src) {
  const lightIdx = src.search(/^:root\s*\{/m);
  const mediaIdx = src.indexOf('@media (prefers-color-scheme: dark)');
  if (lightIdx < 0 || mediaIdx < 0) return src;
  const lightBody = grabBlock(src, lightIdx);
  const darkBody = grabBlock(src, src.indexOf(':root', mediaIdx));
  return src + '\n\n/* ==================== 手动主题（build 自动派生，勿手改） ====================\n'
    + ' * 由「浅色 :root」与「@media (prefers-color-scheme: dark) 里的 :root」各复制一份，\n'
    + ' * 换成带 data-theme 的属性选择器：特异性 (0,1,1) > (0,1,0)，故手动档盖得住系统偏好。\n'
    + ' ============================================================================ */\n'
    + ':root[data-theme="light"]{' + lightBody + '}\n'
    + ':root[data-theme="dark"]{' + darkBody + '}\n';
}
const css = deriveThemeChannels(read('src/style.css'));
const body = JS_FILES.map((f) => `\n/* ==================== ${f} ==================== */\n${read(f)}`).join('\n');
const bundle = `(function(){\n'use strict';\n${body}\n})();`;
const tpl = read('template.html');

/** 渲染 HTML。key 传 null 表示置空（部署版） */
function renderHtml(key, headExtra, code = bundle) {
  const app = (key === null || key === undefined)
    ? code
    : code.split(KEY_PLACEHOLDER).join(key);
  return tpl
    .replace('__HEAD__', headExtra || '')
    .replace('__CSS__', () => css)
    .replace('__APP__', () => app);
}

const distDir = path.join(ROOT, 'dist');
fs.mkdirSync(distDir, { recursive: true });

/* ---------------- ① 本地双击版 ---------------- */
const singleHtml = renderHtml(OCR_KEY, '');
const singleFile = path.join(distDir, '自由.html');
fs.writeFileSync(singleFile, singleHtml, 'utf8');

/* ---------------- ② 部署产物 dist/pwa/ ---------------- */
const pwaDir = path.join(distDir, 'pwa');
fs.rmSync(pwaDir, { recursive: true, force: true });
fs.mkdirSync(pwaDir, { recursive: true });

/* ★ 版本号必须把 CSS 一起算进去：CSS 不在 JS bundle 里，只改样式时 bundle 的 sha1 不变，
   sw 版本号就不推进 —— 已安装 PWA 的设备会一直吃旧缓存，新样式永远到不了（实测踩过）。 */
const snapshots = {};
for (const name of ['pool', 'holder']) {
  const bytes = fs.readFileSync(path.join(ROOT, 'src', name + '-515450.js'));
  const digest = createHash('sha256').update(bytes).digest();
  const filename = name + '-' + digest.toString('hex').slice(0, 16) + '.js';
  fs.writeFileSync(path.join(pwaDir, filename), bytes);
  snapshots[name] = { url: './' + filename, integrity: 'sha256-' + digest.toString('base64') };
}
const onlineCode = JS_FILES.filter(f => !/^src\/(pool|holder)-515450\.js$/.test(f))
  .map(f => read(f)).join('\n');
const onlineBundle = '(function(){\n"use strict";\n' + onlineCode + '\n})();';
const swTemplate = read('assets/sw.template.js');
const version = createHash('sha1').update(onlineBundle + css + JSON.stringify(snapshots) + swTemplate).digest('hex').slice(0, 8);
const head = [
  '<link rel="manifest" href="./manifest.webmanifest">',
  '<link rel="apple-touch-icon" href="./apple-touch-icon.png">',
  '<script>window.ziyouSnapshots=' + JSON.stringify(snapshots) + ';window.ziyouWebVersion=' + JSON.stringify(version) + ';</script>',
].join('\n');
const onlineHtml = renderHtml(null, head, onlineBundle);
fs.writeFileSync(path.join(pwaDir, 'index.html'), onlineHtml, 'utf8');

/* 读取安卓原生壳发版元信息（生成 dist/pwa/ota.json 供 App 热更新与大版本检测） */
let nativeRelease = {
  versionCode: 1,
  versionName: '1.0.0',
  minNativeVersion: 1,
  latestNativeVersion: 1,
  latestNativeVersionName: '1.0.0',
  apkUrl: '',
  releaseNotes: '',
};
const releaseJsonPath = path.join(ROOT, 'mobile', 'release.json');
if (fs.existsSync(releaseJsonPath)) {
  try { nativeRelease = { ...nativeRelease, ...JSON.parse(fs.readFileSync(releaseJsonPath, 'utf8')) }; } catch (e) { /* keep defaults */ }
}
const otaFiles = ['index.html', ...Object.values(snapshots).map(s => s.url.replace(/^\.\//, ''))].map((relPath) => {
  const bytes = fs.readFileSync(path.join(pwaDir, relPath));
  return {
    path: relPath,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    size: bytes.length,
  };
});
const otaManifest = {
  schema: 1,
  webVersion: version,
  builtAt: new Date().toISOString(),
  baseUrl: 'https://xiazhihua2-bit.github.io/ziyou/',
  minNativeVersion: Number(nativeRelease.minNativeVersion) || 1,
  latestNativeVersion: Number(nativeRelease.latestNativeVersion) || 1,
  latestNativeVersionName: String(nativeRelease.latestNativeVersionName || nativeRelease.versionName || '1.0.0'),
  apkUrl: String(nativeRelease.apkUrl || ''),
  releaseNotes: String(nativeRelease.releaseNotes || ''),
  files: otaFiles,
};
fs.writeFileSync(path.join(pwaDir, 'ota.json'), JSON.stringify(otaManifest, null, 2), 'utf8');
const manifest = {
  name: APP_NAME,
  short_name: SHORT_NAME,
  description: 'SPACEX 轨道股息遥测终端：星舰级持仓与被动收入任务控制面板。只做记录，不荐股。',
  /* 全部用相对路径：同一份目录既能部署到根路径（Vercel），也能部署到子路径（GitHub Pages /repo/） */
  start_url: './',
  scope: './',
  display: 'standalone',
  orientation: 'any',
  background_color: THEME,
  theme_color: THEME,
  lang: 'zh-CN',
  icons: [
    { src: './icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: './icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: './icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
};
fs.writeFileSync(path.join(pwaDir, 'manifest.webmanifest'), JSON.stringify(manifest, null, 2), 'utf8');

const sw = read('assets/sw.template.js').replaceAll('__XJ_VERSION__', version)
  .replace('__XJ_SNAPSHOTS__', JSON.stringify(Object.values(snapshots)))
  .replace('__XJ_HTML_SRI__', 'sha256-' + createHash('sha256').update(onlineHtml).digest('base64'));
fs.writeFileSync(path.join(pwaDir, 'sw.js'), sw, 'utf8');

/* 关掉 GitHub Pages 的 Jekyll 处理：部署更快、行为更可预测 */
fs.writeFileSync(path.join(pwaDir, '.nojekyll'), '', 'utf8');

/* 图标提交进仓库（assets/icons/），构建只做复制 —— 构建因此不依赖 Chrome，别人也能复现 */
const iconDir = path.join(ROOT, 'assets', 'icons');
let copied = 0;
ICON_FILES.forEach((f) => {
  const src = path.join(iconDir, f);
  if (fs.existsSync(src)) { fs.copyFileSync(src, path.join(pwaDir, f)); copied++; }
});

/* ---------------- 自检 ---------------- */
const kb = (Buffer.byteLength(singleHtml, 'utf8') / 1024).toFixed(1);
console.log(`[build] ok -> ${singleFile}`);
console.log(`[build] size = ${kb} KB, js files = ${JS_FILES.length}, sw version = ${version}`);
console.log(`[build] pwa -> ${pwaDir}  (图标 ${copied}/${ICON_FILES.length})`);
if (copied < ICON_FILES.length) {
  console.log('[build] ⚠️ 缺少 PNG 图标，请先运行: node tools/make-icons.mjs');
}
if (OCR_KEY && fs.readFileSync(path.join(pwaDir, 'index.html'), 'utf8').includes(OCR_KEY)) {
  console.error('[build] ✗ 部署版里竟然含有 OCR Key！已中止');
  process.exit(1);
}
console.log('[build] ✓ 部署版已确认不含 OCR Key');

/* 必须全局替换：模板里 __XJ_VERSION__ 先出现在头部注释，非全局 replace 只会改到注释，
 * 真正起作用的 const VERSION 会残留占位符 → 缓存名恒定、旧缓存永不清理、更新到不了已安装设备 */
if (sw.includes('__XJ_VERSION__')) {
  console.error('[build] ✗ sw.js 里仍有 __XJ_VERSION__ 占位符：SW 版本号未替换，缓存将永不更新');
  process.exit(1);
}
console.log('[build] ✓ sw.js 版本号已替换为 ' + version);
