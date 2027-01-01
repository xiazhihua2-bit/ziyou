/* 部署到 GitHub Pages(ziyou 仓库,Pages legacy 分支模式 = 产物放仓库根)。
 * 沙箱内 git push 不可达、API 禁写 .github/workflows → 唯一通道 = Contents API。
 * 幂等:GET sha → PUT(内容没变 GitHub 会 409/304,脚本按 sha 跳过未变更文件)。
 * 用法: node tools/deploy-pages.mjs   (需要项目根 .token,repo 权限 classic 令牌)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TOKEN = fs.readFileSync(path.join(ROOT, '.token'), 'utf8').trim();
if (!TOKEN) throw new Error('缺少 GitHub 发布令牌');
const OWNER = 'xiazhihua2-bit';
const REPO = 'ziyou';
const API = 'https://api.github.com';
const H = {
  Authorization: 'Bearer ' + TOKEN,
  Accept: 'application/vnd.github+json',
  'Content-Type': 'application/json',
  'User-Agent': 'ziyou-deploy',
};

/* [仓库路径, 本地文件] —— 仓库根 = dist/pwa 产物(Pages 构建)+ src 源码 */
const FILES = [
  ['src/util.js', 'src/util.js'],
  ['src/anim.js', 'src/anim.js'],
  ['src/app.js', 'src/app.js'],
  ['src/calc.js', 'src/calc.js'],
  ['src/chart.js', 'src/chart.js'],
  ['src/market.js', 'src/market.js'],
  ['src/fetcher.js', 'src/fetcher.js'],
  ['src/usdiv.js', 'src/usdiv.js'],
  ['src/universe.js', 'src/universe.js'],
  ['src/model.js', 'src/model.js'],
  ['src/storage.js', 'src/storage.js'],
  ['src/store.js', 'src/store.js'],
  ['src/ui.js', 'src/ui.js'],
  ['src/spacex-fx.js', 'src/spacex-fx.js'],
  ['src/native-update.js', 'src/native-update.js'],
  ['src/dnd.js', 'src/dnd.js'],
  ['src/style.css', 'src/style.css'],
  ['src/sync.js', 'src/sync.js'],
  ['src/sync-core.js', 'src/sync-core.js'],
  ['src/views/overview.js', 'src/views/overview.js'],
  ['src/views/watchlist.js', 'src/views/watchlist.js'],
  ['src/wl-sort.js', 'src/wl-sort.js'],
  ['src/pool-515450.js', 'src/pool-515450.js'],
  ['src/holder-515450.js', 'src/holder-515450.js'],
  ['src/holder-sort.js', 'src/holder-sort.js'],
  ['src/holder-chart.js', 'src/holder-chart.js'],
  ['src/views/pool.js', 'src/views/pool.js'],
  ['src/views/holder.js', 'src/views/holder.js'],
  ['src/views/search.js', 'src/views/search.js'],
  ['src/views/plan.js', 'src/views/plan.js'],
  ['src/views/networth.js', 'src/views/networth.js'],
  ['src/views/analysis.js', 'src/views/analysis.js'],
  ['src/views/calendar.js', 'src/views/calendar.js'],
  ['src/views/divsummary.js', 'src/views/divsummary.js'],
  ['src/views/report.js', 'src/views/report.js'],
  ['src/views/mine.js', 'src/views/mine.js'],
  ['src/views/symbol.js', 'src/views/symbol.js'],
  ['build.mjs', 'build.mjs'],
  ['template.html', 'template.html'],
  ['assets/sw.template.js', 'assets/sw.template.js'],
  ['AGENTS.md', 'AGENTS.md'],
  ['HANDOFF.md', 'HANDOFF.md'],
  ['README.md', 'README.md'],
  ['verify.mjs', 'verify.mjs'],
  ['uitest.mjs', 'uitest.mjs'],
  ['tools/test-fire.mjs', 'tools/test-fire.mjs'],
  ['tools/test-wl-sort.mjs', 'tools/test-wl-sort.mjs'],
  ['tools/test-usdiv.mjs', 'tools/test-usdiv.mjs'],
  ['tools/test-upgrade.mjs', 'tools/test-upgrade.mjs'],
  ['tools/build-pool-515450.mjs', 'tools/build-pool-515450.mjs'],
  ['tools/pool-515450-raw.json', 'tools/pool-515450-raw.json'],
  ['tools/shoot-pool.mjs', 'tools/shoot-pool.mjs'],
  ['tools/build-holder-515450.mjs', 'tools/build-holder-515450.mjs'],
  ['tools/holder-515450-raw.json', 'tools/holder-515450-raw.json'],
  ['tools/shoot-holder.mjs', 'tools/shoot-holder.mjs'],
  ['tools/shoot-fire.mjs', 'tools/shoot-fire.mjs'],
  ['tools/shoot-overview.mjs', 'tools/shoot-overview.mjs'],
  ['tools/shoot-tabs.mjs', 'tools/shoot-tabs.mjs'],
  ['tools/shoot-watchlist.mjs', 'tools/shoot-watchlist.mjs'],
  ['tools/shoot-yieldpct.mjs', 'tools/shoot-yieldpct.mjs'],
  ['tools/probe-detail-ss.mjs', 'tools/probe-detail-ss.mjs'],
  ['tools/shoot-theme.mjs', 'tools/shoot-theme.mjs'],
  ['tools/sync-e2e.mjs', 'tools/sync-e2e.mjs'],
  ['tools/deploy-pages.mjs', 'tools/deploy-pages.mjs'],
  ['tools/make-icons.mjs', 'tools/make-icons.mjs'],
  ['tools/test-ota.mjs', 'tools/test-ota.mjs'],
  ['tools/make-android-icons.mjs', 'tools/make-android-icons.mjs'],
  ['tools/build-android.mjs', 'tools/build-android.mjs'],
  ['mobile/release.json', 'mobile/release.json'],
  ['manifest.webmanifest', 'dist/pwa/manifest.webmanifest'],
  ['icon-192.png', 'dist/pwa/icon-192.png'],
  ['icon-512.png', 'dist/pwa/icon-512.png'],
  ['icon-maskable-512.png', 'dist/pwa/icon-maskable-512.png'],
  ['apple-touch-icon.png', 'dist/pwa/apple-touch-icon.png'],
  ...fs.readdirSync(path.join(ROOT, 'dist/pwa')).filter(f => /^(pool|holder)-[0-9a-f]{16}\.js$/.test(f))
    .map(f => [f, 'dist/pwa/' + f]),
  ['index.html', 'dist/pwa/index.html'],
  ['sw.js', 'dist/pwa/sw.js'],
  ['ota.json', 'dist/pwa/ota.json'],
];

/* 已下线、需要从仓库里删掉的文件（幂等：不存在就跳过）。
   2026-11-04 删「新闻」视图时留下这两个，不清理的话仓库里会一直躺着死代码。 */
const PRUNE = [
  'src/views/news.js',
  'tools/shoot-news.mjs',
];

async function api(method, url, body) {
  const r = await fetch(API + url, {
    method, headers: H,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch (e) { /* keep null */ }
  return { status: r.status, json };
}

const possibleOcrKey = /\b[a-f\d]{32}\.[A-Za-z\d]{12,}\b/i;
const localOcrKey = (process.env.ZIYOU_OCR_KEY || '').trim();
const publishFiles = FILES.map(([repoPath, localPath]) => {
  const content = fs.readFileSync(path.join(ROOT, localPath));
  const source = content.toString('utf8');
  if (possibleOcrKey.test(source) || (localOcrKey && source.includes(localOcrKey)) || content.includes(TOKEN)) {
    throw new Error('发布检查失败，疑似密钥：' + repoPath);
  }
  return [repoPath, content];
});
if (process.argv.includes('--check')) {
  console.log('[deploy] 已检查 ' + publishFiles.length + ' 个发布文件');
  process.exit(0);
}

if (process.env.ZIYOU_EXPECT_MAIN) {
  const baseline = await api('GET', '/repos/' + OWNER + '/' + REPO + '/git/ref/heads/main');
  if (baseline.status !== 200 || baseline.json?.object?.sha !== process.env.ZIYOU_EXPECT_MAIN) {
    throw new Error('远端 main 已变化，请更新回滚基线后发布');
  }
}

let fail = 0;
for (const [repoPath, content] of publishFiles) {
  const b64 = content.toString('base64');
  /* 现有 sha(不存在 = 新文件) */
  const cur = await api('GET', '/repos/' + OWNER + '/' + REPO + '/contents/' + encodeURIComponent(repoPath).replace(/%2F/g, '/') + '?ref=main');
  if (cur.status !== 200 && cur.status !== 404) throw new Error('无法核对远端文件：' + repoPath + ' HTTP ' + cur.status);
  if (cur.status === 200 && cur.json && cur.json.content) {
    const remote = Buffer.from(cur.json.content, 'base64');
    if (remote.equals(content)) { console.log('  · ' + repoPath + ' 未变更'); continue; }
  } else if (cur.status === 200 && cur.json && cur.json.sha && cur.json.size === content.length) {
    /* index.html 已超 1MB：contents API 对这类文件只给元数据、content 为空（''），
       老逻辑会因此每次都重推一遍（每次都多一个 commit + 一次 Pages 重建）。
       这里退回 git/blobs 拿全文再比字节。 */
    const bl = await api('GET', '/repos/' + OWNER + '/' + REPO + '/git/blobs/' + cur.json.sha);
    if (bl.status === 200 && bl.json && bl.json.content) {
      const remote = Buffer.from(String(bl.json.content).replace(/\s/g, ''), 'base64');
      if (remote.equals(content)) { console.log('  · ' + repoPath + ' 未变更(>1MB，走 blob 比对)'); continue; }
    }
  }
  const put = await api('PUT', '/repos/' + OWNER + '/' + REPO + '/contents/' + encodeURIComponent(repoPath).replace(/%2F/g, '/'), {
    message: 'deploy: ' + repoPath + ' (ledger and interface update)',
    content: b64,
    sha: cur.status === 200 && cur.json ? cur.json.sha : undefined,
  });
  if (put.status === 200 || put.status === 201) console.log('  ✓ ' + repoPath);
  else throw new Error('上传失败：' + repoPath + ' HTTP ' + put.status);
}

/* 删掉已下线的文件（不看内容，存在即删） */
for (const repoPath of PRUNE) {
  const url = '/repos/' + OWNER + '/' + REPO + '/contents/' + encodeURIComponent(repoPath).replace(/%2F/g, '/');
  const cur = await api('GET', url + '?ref=main');
  if (cur.status === 404) { console.log('  · ' + repoPath + ' 已不存在'); continue; }
  if (cur.status !== 200 || !cur.json || !cur.json.sha) {
    fail++; console.log('  ✗ ' + repoPath + ' 查询失败 HTTP ' + cur.status); continue;
  }
  const del = await api('DELETE', url, { message: 'chore: 下线 ' + repoPath, sha: cur.json.sha });
  if (del.status === 200) console.log('  − ' + repoPath + ' 已删除');
  else { fail++; console.log('  ✗ ' + repoPath + ' 删除失败 HTTP ' + del.status + ' ' + JSON.stringify(del.json || {}).slice(0, 160)); }
}

/* Pages 构建状态 */
const pages = await api('GET', '/repos/' + OWNER + '/' + REPO + '/pages');
if (pages.status === 200) console.log('  [pages] status=' + (pages.json.status || '?') + ' build_type=' + (pages.json.build_type || '?'));
else console.log('  [pages] 查询失败 HTTP ' + pages.status);

if (fail) { console.log('[deploy] 失败 ' + fail + ' 个文件'); process.exit(1); }
console.log('[deploy] 全部完成 ✓ 共 ' + FILES.length + ' 个文件(未变更的已跳过)');
