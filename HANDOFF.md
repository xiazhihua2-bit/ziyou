# HANDOFF.md · 项目完整交接文档（自由 / SpaceX · 轨道股息遥测）

> **致接手本仓库的 AI Agent**：
> 本文档是一份**自包含、零遗漏**的项目交接手册，覆盖产品定位、三种交付形态、本机环境、完整代码地图、金融业务口径、外部数据源、安卓 App（Capacitor 9.2.1）+ OTA 热更新全链路、日常开发/测试/发布 SOP 与历史踩坑记录。
> - **部署实操细节与故障速查**：见 [`AGENTS.md`](./AGENTS.md)
> - **对外用户说明**：见 [`README.md`](./README.md)
> - **自动发布约定**：每次修改代码并在本地构建、回归全绿后，直接自动执行 `tools/deploy-pages.mjs` 并完成 `AGENTS.md` §6 线上核验（除非用户明确要求仅本地修改）。

---

## 1. 项目总览与三种交付形态

本项目是一款**个人股息追踪与财务自由（FIRE）推演终端**（中文名「自由」，UI 品牌与桌面应用名「SpaceX · 轨道股息遥测」，简称 **SpaceX**）。**无业务后端服务器**，用户持仓、交易、分红到账与设置全部保存在本机 IndexedDB / localStorage 中，仅在拉取行情、分红、汇率、同步 Gist 或检查热更新时访问公开接口。

| 项目身份 | 值 |
|---|---|
| 线上唯一地址 | `https://xiazhihua2-bit.github.io/ziyou/` |
| GitHub 仓库 | `xiazhihua2-bit/ziyou`（Pages legacy 分支模式，产物放仓库根） |
| **废弃仓库（禁碰）** | `xiazhihua2-bit/xiji`（`https://xiazhihua2-bit.github.io/xiji/`）已废弃，切勿部署或修改 |
| 当前线上内核版本 | `cd48ed65`（设计系统 v2 · Round 1 上线版；同时作为 `sw.js` 版本、`window.ziyouWebVersion` 与 `ota.json.webVersion`） |
| 开源协议 | MIT（`LICENSE`） |

### 三种交付产物

| 产物 | 生成命令 | 用途 | 关键特征 |
|---|---|---|---|
| `dist/自由.html` | `node build.mjs` | 本地双击即用 | 全内联单文件（含 39 个 JS），可选从 `ZIYOU_OCR_KEY` 注入本地 OCR Key。**不上传仓库**（`.gitignore` 忽略） |
| `dist/pwa/` | `node build.mjs` | GitHub Pages 线上 PWA | OCR Key **强制置空**；拆出按 SHA-256 命名的 `pool-*.js` / `holder-*.js` 快照；附带 `sw.js`、`manifest.webmanifest`、图标与 **`ota.json`** |
| `dist/SpaceX-android.apk` | `node tools/build-android.mjs` | 安卓独立 App（`com.ziyou.spacex`） | Capacitor 9.2.1 封装 `dist/pwa/`（排除 `sw.js` 与 `.nojekyll`），本地离线秒开，支持网页包自动热更新 + 原生大版本检测。**不上传仓库**（`.gitignore` 忽略） |

---

## 2. 本机开发环境与硬性约束

### 2.1 工具与绝对路径（Windows 11 / PowerShell 5.1）

| 工具 | 绝对路径 / 版本 | 说明 |
|---|---|---|
| Node.js | `C:\Users\29699\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe`（v24.21.0） | 沙箱 PATH 不含 `node`，务必使用绝对路径 |
| pnpm | `C:\Users\29699\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\pnpm\bin\pnpm.cjs`（11.28.5） | 通过 `& $node $pnpm ...` 调用，仅 `mobile/` 目录需要依赖 |
| Temurin JDK 21 | `%LOCALAPPDATA%\Android\jdk-21`（`21.0.13.1 LTS`） | `tools/build-android.mjs` 会自动注入 `JAVA_HOME` |
| Android SDK | `%LOCALAPPDATA%\Android\Sdk` | 已装 `platform-tools`、`platforms;android-37.0`、`build-tools;37.0.0`（AGP 首次构建时自动补了 `build-tools;36.0.0`） |
| Chrome | `C:\Program Files\Google\Chrome\Application\chrome.exe` | 供 `uitest.mjs`、`tools/shoot-*.mjs`、`tools/make-*.mjs` CDP 驱动使用 |

### 2.2 硬性红线（绝对遵守）

1. **禁止 `git push`**：本机到 GitHub 的 git 通道不可用（schannel `SEC_E_NO_CREDENTIALS` / openssl reset），且 API 禁写 `.github/workflows/*`。**唯一发布通道 = `tools/deploy-pages.mjs`（GitHub Contents API）**。
2. **禁止打印或提交任何密钥**：
   - `.token`（GitHub 发布用 classic PAT，`repo` 权限，已 gitignore）
   - `.token.sync`、`.gist-id`（跨设备同步本地留档，已 gitignore）
   - `ZIYOU_OCR_KEY`（环境变量，只注入本地 `dist/自由.html`）
   - `mobile/android/keystore/ziyou-release.jks` 与 `mobile/android/keystore.properties`（安卓发布签名私钥，已 gitignore，**切勿删除，否则无法覆盖升级已安装的 APK**）
3. **PowerShell 5.1 语法**：不要使用 `&&` 或 `||`，用 `;` 分隔并检查 `$LASTEXITCODE`。也不要假设存在 `head`、`tail`、`rm -rf`、`grep` 等 POSIX 命令。
4. **根仓库保持零 npm 依赖**：Web 端构建（`build.mjs`）和验收脚本（`verify.mjs` 等）全部只用 Node 内置模块。Capacitor 依赖严格隔离在 `mobile/` 目录内。

---

## 3. 前端架构与数据流

```mermaid
flowchart LR
  V["src/views/* (13 个视图)"] --> ST["src/store.js (单一状态源 + 订阅)"]
  V --> C["src/calc.js (纯函数计算引擎)"]
  ST --> MO["src/model.js (数据模型/校验/迁移)"]
  ST --> SG["src/storage.js (IDB → LS 降级)"]
  APP["src/app.js (启动/路由/交互)"] --> F["src/fetcher.js / usdiv.js / ocr.js"]
  APP --> SY["src/sync.js (编排) → sync-core.js → sync-transport.js"]
  APP --> NU["src/native-update.js (仅 Capacitor 原生容器激活)"]
  SY -. "beforeSave 钩子" .-> SG
```

### 关键架构机制

1. **单一命名空间 `window.XJ` + 顺序拼接 IIFE**：
   - 没有 Vite / Webpack / Rollup。`build.mjs` 按 `JS_FILES` 数组**严格顺序**拼接 39 个 JS 文件并包进 `(function(){ 'use strict'; ... })();`。
   - 依赖关系由数组顺序保证，新增模块时务必插在所有依赖它的文件之前。
2. **手动主题通道构建期派生**：
   - `src/style.css` 只维护两份变量块：浅色 `:root` 与 `@media (prefers-color-scheme: dark)` 内的 `:root`。
   - `build.mjs` 的 `deriveThemeChannels()` 会自动复制派生出 `:root[data-theme="light"]` 和 `:root[data-theme="dark"]` 追加到构建产物 CSS 末尾。**不要在源码里手写第二份主题变量。**
3. **双构建模式与快照拆分**：
   - `dist/自由.html`：全部 39 个 JS 内联进一个 HTML。
   - `dist/pwa/`（及安卓 APK 内置包）：把体积最大的 `src/pool-515450.js` 和 `src/holder-515450.js` 拆成按内容 SHA-256 命名的独立脚本（如 `pool-3abfde52d812e8b0.js`），并在 `<head>` 注入 `window.ziyouSnapshots` 与 `window.ziyouWebVersion`。
   - `sw.js` 版本号与 `ota.json.webVersion` 统一使用 `sha1(onlineBundle + css + JSON.stringify(snapshots) + swTemplate).slice(0, 8)`（**CSS 也计入**，只改样式也会触发缓存刷新与热更新）。
4. **原生容器安全隔离**：
   - `src/native-update.js` 仅在 `window.Capacitor.isNativePlatform() === true` 时生效。普通浏览器、PWA 和双击单文件版下为零开销空操作。
   - `src/app.js` 的 `registerSW()` 在原生容器下直接跳过 Service Worker 注册，避免与 OTA 本地文件目录冲突。

---

## 4. 完整代码地图

### 4.1 根目录关键文件

| 文件 | 职责 |
|---|---|
| `build.mjs` | 零依赖构建脚本：产出 `dist/自由.html` 与 `dist/pwa/`（含 `sw.js`、`ota.json`、快照与图标），自检无 OCR Key 与无占位符 |
| `template.html` | HTML 外壳模板（`__HEAD__`、`__CSS__`、`__APP__` 占位符） |
| `assets/sw.template.js` | Service Worker 模板：校验并缓存首页 + 双快照，导航走本地缓存优先，跨域请求一律不拦截 |
| `verify.mjs` | **金标准数值验收脚本**（独立复算所有核心金融公式 + 静态巡检如 URL hash 白名单） |
| `uitest.mjs` | 多端 UI 自动化测试（CDP 驱动 headless Chrome，全程断网） |
| `AGENTS.md` | 部署、GitHub Contents API 机制、线上核验与故障排查手册 |
| `HANDOFF.md` | 本文件（完整 AI 交接文档） |
| `README.md` | 面向终端用户的功能介绍与免责声明 |
| `fixtures.json` | 验收与测试夹具 |

### 4.2 `src/` 核心模块（26 个 JS + 1 个 CSS，按加载依赖顺序）

| 模块 | 行数 | 职责 |
|---|---|---|
| `src/util.js` | 274 | 命名空间 `XJ`、日期/数值/格式化、折叠默认常量 `FOLD`、`download()`（原生环境下自动委托 `XJ.native.saveTextFile`） |
| `src/market.js` | 711 | 市场抽象：A股/港股/美股/日股/ETF 代码规范化、币种、交易时段、腾讯行情字段解析、美股代码别名（`usBRK → usBRK.B`）、图标候选链 |
| `src/universe.js` | 131 | 美股/日股搜索准入白名单（静态快照） |
| `src/model.js` | 737 | 数据模型、默认值、字段校验、导入导出、结构迁移、`TAB_IDS` |
| `src/storage.js` | 223 | 单文档原子存储：`IndexedDB (ziyou_app)` → `localStorage (ziyou_state_v1)` 降级、备用账本恢复、落盘前 `onBeforeSave` 钩子 |
| `src/transfer.js` | 276 | 跨设备搬运：gzip + base64url 编解码与合并去重（无后端，支持 `#xjimport=`） |
| `src/sync-core.js` | 1248 | 跨设备同步纯逻辑内核（修订账本、墓碑、三路合并、配对口令加解密） |
| `src/usdiv.js` | 220 | 美股分红模块：东财美股 F10 后缀探测、JSONP 取数、同形方案转换、USD 折算 |
| `src/fetcher.js` | 2026 | 统一取数层：腾讯行情/汇率/K 线/分时、东财 A/港/美分红、天天基金、同花顺/品牌图标解析（全部 `<script>` / JSONP） |
| `src/ocr.js` | 460 | 智谱 GLM-4V 多模态截图识别（用户自填 Key，直连） |
| `src/chart.js` | 835 | 零依赖内联 SVG 图表库：对比曲线、分时、散点、`brush` 区间拖选条 |
| `src/calc.js` | 3906 | **核心纯函数计算引擎**：加权/摊薄持仓、股息率/财年口径/历史分位、TWR 收益率、按日汇率估值曲线、FIRE 外推、技术信号（BOLL/KDJ）、日历事件、自动入账 |
| `src/pool-515450.js` | 30 | **生成物勿手改**：515450 股票池静态快照（含对齐收盘价 uint32 base64 与全量内嵌 logo，由 `tools/build-pool-515450.mjs` 生成） |
| `src/holder-515450.js` | 73 | **生成物勿手改**：515450 股东持股静态快照（十大流通股东 8 期历史 + 行业占比 + 全量内嵌 logo，由 `tools/build-holder-515450.mjs` 生成） |
| `src/store.js` | 372 | 单一状态源、订阅通知、折叠状态存取 `folded()` |
| `src/anim.js` | 169 | 全局数字变化动效（模糊→清晰 + count-up） |
| `src/sync-transport.js` | 165 | 跨设备同步传输层（当前实现 GitHub Gist；**换后端只需改此文件**） |
| `src/sync.js` | 515 | 跨设备同步编排层（挂接 `storage.onBeforeSave`、前后台监听、退避重试） |
| `src/ui.js` | 561 | UI 基建：SVG 图标、Sheet/Modal、Toast、全局事件委托 `UI.on()`、星系漩涡布局引擎 |
| `src/spacex-fx.js` | 316 | SpaceX 轨道背景、前景飞行层（`#sx-space-fg`）与遥测 HUD |
| `src/dnd.js` | 205 | 长按拖拽排序引擎（Tab 顺序 / 自选分组管理共用） |
| `src/wl-sort.js` | 140 | 自选列表按分组排序 hook（独立 LS 键 `xj.wl.sort`） |
| `src/holder-sort.js` | 107 | 股东持股四列表头排序（独立 LS 键 `xj.holder.sort`，**绝不复用 `wl-sort.js`**） |
| `src/holder-chart.js` | 235 | 股东持股环形图与双轴柱线图（复用 `chart.js` 的 `brush`，选区拖动只替换 `.hd-main` 内 SVG） |
| `src/native-update.js` | 333 | **安卓原生桥接**：OTA 热更新检测/应用、原生 APK 大版本提示、崩溃回滚提示、物理返回键逐级回退、`XJ.native.saveTextFile` 导出桥 |
| `src/app.js` | 5667 | 总入口：启动、路由、history 导航栈、下拉刷新、隐私模式、快捷键、30s 实时汇率独立轮询、60s 行情轮询、所有交互 `UI.on(...)` |
| `src/style.css` | 4785 | 全局样式表（浅/深双色变量、SpaceX 视觉体系、`.ota-banner` 热更新提示条） |

### 4.3 `src/views/` 视图模块（13 个）

| 视图 | 对应 Tab / 子页 | 说明 |
|---|---|---|
| `overview.js` | Tab「持仓」 | 年度分红总览卡、持仓卡片/星系视图、个股分位徽标 |
| `networth.js` | 持仓页内嵌卡 | 资产走势（市值 / 净资产 / TWR 收益率、当日分时、指数对比） |
| `watchlist.js` | Tab「自选」 | 指数栏、多分组自选、股息率与历史分位列、排序、进入股票池入口 |
| `pool.js` | 子页 `pool` | 515450 股票池（当期披露前 50 只，独立行情轮询、两字段排序、进入股东持股入口） |
| `holder.js` | 子页 `holder` | 515450 股东持股情况（8 期切换、前 5 大行业环形图、四列排序、展开双轴图） |
| `calendar.js` | Tab「日历」 | 月历三色点（登记/除权/派息）、年度总览、待除权提示 |
| `plan.js` | Tab「FIRE」 | 被动收入财务自由推演（四滑杆、三档目标 Lean/Regular/Fat、覆盖率外推曲线） |
| `divsummary.js` | 子页 `divsum` | 分红汇总、趣味换算基准、年度对比 |
| `report.js` | 子页 `report` | 月度阅读报告 / 年度投资报告 |
| `analysis.js` | 子页 `analysis` | 账户分析、盈亏榜、股息率分层、市场分布、集中度 |
| `search.js` | 子页 `search` | 搜索添加自选/持仓 |
| `symbol.js` | 子页 `symbol` | 个股详情（分红方案、PE/PB 分位、股息率分位窗口切换 1/2/3/5/10 年、实收核对录入） |
| `mine.js` | Tab「我的」 | 账户管理、交易流水筛选、支出项、跨设备搬运/同步、JSON/CSV 导出、外观/OCR/提醒设置、**原生「应用更新」入口行** |

### 4.4 `mobile/` 安卓原生工程（Capacitor 9.2.1）

| 路径 | 是否入库 | 职责 |
|---|---|---|
| `mobile/release.json` | 入库（并随 Pages 部署） | 原生壳发版唯一元数据：`versionCode`、`versionName`、`minNativeVersion`、`latestNativeVersion`、`latestNativeVersionName`、`apkUrl`、`releaseNotes` |
| `mobile/capacitor.config.json` | 入库 | `appId: com.ziyou.spacex`、`appName: SpaceX`、`webDir: www`、`https://localhost`、`backgroundColor: #000000` |
| `mobile/package.json` / `pnpm-lock.yaml` | 入库 | 仅含 `@capacitor/core`、`@capacitor/android`、`@capacitor/cli`（9.2.1） |
| `mobile/android/app/src/main/java/com/ziyou/spacex/ZiyouUpdaterPlugin.java` | 入库 | 核心原生插件：OTA 检查/差分下载/SHA-256 校验/原子切换/回退、`installApk`、`saveTextFile` |
| `mobile/android/app/src/main/java/com/ziyou/spacex/MainActivity.java` | 入库 | 插件注册、启动看门狗（`versionCode` 升级清理 + 连续 2 次失败回滚）、纯黑 EdgeToEdge 安全区、物理返回键逐级回退与双击退出 |
| `mobile/android/app/src/main/AndroidManifest.xml` | 入库 | 声明 `INTERNET` 与 `REQUEST_INSTALL_PACKAGES`，支持横竖屏 |
| `mobile/android/app/src/main/res/` | 入库 | 全密度 SpaceX 图标、自适应前景层、纯黑启动屏 `drawable/splash.xml`、`styles.xml`、`strings.xml`（`SpaceX`）、`xml/file_paths.xml` |
| `mobile/android/app/build.gradle` | 入库 | 从 `mobile/release.json` 读取 `versionCode`/`versionName`，从 `keystore.properties` 读取发布签名，`minifyEnabled false` |
| `mobile/android/gradle.properties` | 入库 | 含 `android.overridePathCheck=true`（允许中文路径构建） |
| `mobile/android/keystore/` & `keystore.properties` | **gitignore** | 持久化 RSA-2048 发布签名密钥（10000 天有效期）。**务必自行备份** |
| `mobile/node_modules/`、`mobile/www/`、`mobile/android/.gradle/`、`build/`、`local.properties` | **gitignore** | 构建脚本自动生成 |

### 4.5 `tools/` 常用脚本速查

| 分类 | 脚本 | 用途 |
|---|---|---|
| 发布与构建 | `deploy-pages.mjs` | 通过 GitHub Contents API 幂等上传（手写 `FILES` 清单 + `PRUNE` 清理 + `>1MB` blob 比对 + `--check` 密钥检查） |
| 安卓打包 | `build-android.mjs` | 一键串联 `build.mjs` → 图标检查 → 同步 `mobile/www` → `cap copy` → 密钥检查 → `gradlew assembleRelease` → `dist/SpaceX-android.apk` |
| 图标生成 | `make-icons.mjs` / `make-android-icons.mjs` | CDP + Canvas 2D 生成 PWA 4 张图标与安卓全密度/自适应/启动徽章图标 |
| 快照再生 | `build-pool-515450.mjs` / `build-holder-515450.mjs` | 拉取东财与同花顺 F10 数据重新生成 `src/*-515450.js` 与 `tools/*-raw.json` |
| 核心单测 | `test-ota.mjs` / `test-fire.mjs` / `test-usdiv.mjs` / `test-wl-sort.mjs` / `test-upgrade.mjs` / `test-divsum.mjs` / `test-yieldcurve.mjs` / `test-signal.mjs` / `test-alignminute.mjs` | 模块级独立单元测试 |
| 同步测试 | `test-sync.mjs` / `test-syncnet.mjs` / `sync-e2e.mjs` / `smoke-sync-panel.mjs` | 同步内核、假服务端网络重试与 E2E 测试 |
| 浏览器冒烟 | `shoot-yieldpct.mjs` / `shoot-pool.mjs` / `shoot-holder.mjs` / `shoot-overview.mjs` / `shoot-tabs.mjs` / `shoot-watchlist.mjs` / `shoot-theme.mjs` / `shoot-fire.mjs` | CDP 驱动 Chrome 验证真实 DOM、交互与零控制台报错 |

---

## 5. 核心业务规则与金融口径（防改错清单）

1. **持仓推导**：持仓永远由 `state.transactions`（`BUY` / `SELL` / `ADJUST`）实时推导。默认成本口径是**分红摊薄**（分红到账自动降成本）；`verify.mjs` 的基准夹具里显式指定了 `costMethod: 'weighted'`（加权平均）。
2. **多市场与税率**：
   - 美股代码别名：`usBRK` 请求腾讯行情时映射为 `usBRK.B`，注入前必须预创建 `window.v_usBRK` 容器，否则整批腾讯脚本抛 `ReferenceError`。
   - 港股税率：非 H 股按 20%，红筹按 28%。
   - 美股分红：来自东财 F10，USD 税前，按实时汇率折人民币展示；因季度/月度派息，预测年分红按近 12 个月（除息日归属）年化。
3. **汇率防漂移**：
   - 实时汇率独立 30s 轮询（回到前台立即补一次），不与 60s 行情轮询耦合。
   - 历史资产曲线与快照使用**按日汇率**，实时汇率变动只影响今天，不会改写历史。
4. **股息率历史分位**：历史收盘价必须使用 **`fqt=0`（不复权）**，与 `src/fetcher.js` 的 `fetchKline` 同源；样本不足 120 个交易日显示「样本不足」。
5. **515450 双快照页隔离原则**：
   - `src/pool-515450.js`：基金当期披露持仓前 50 只，跟 60s 节拍拉实时价。
   - `src/holder-515450.js`：515450 作为**十大流通股东**出现在上市公司股东榜的汇总（2024年报 ~ 2026三季报共 8 期），**不拉实时行情**。
   - **排序必须隔离**：自选用 `xj.wl.sort`（`wl-sort.js`），股东持股用 `xj.holder.sort`（`holder-sort.js`）。
   - **官方 logo 硬校验**：两个快照构建脚本均要求当期所有股票官方 F10 PNG 图标 100% 齐全，缺一张直接报错退出，不做文字首字母降级。
6. **存储键与 URL Hash 白名单**：
   - 存储标识：`IndexedDB = ziyou_app`，`localStorage = ziyou_state_v1`、`ziyou.privacy`、`xj.wl.sort`、`xj.holder.sort`。
   - **URL Hash 键白名单（`verify.mjs` 31 节强断言）**：全仓严格只允许 `#xjimport=` 与 `#xjsync=`。新增任何 `#...=` 键会直接导致 `verify.mjs` 失败。

---

## 6. 外部数据源与同步协议

| 用途 | 数据源 | 接入方式 |
|---|---|---|
| 行情 / 汇率 / K 线 / 分时 | 腾讯财经（`qt.gtimg.cn` 等） | `<script>` 注入（GBK） |
| A股 / 港股 / 美股分红 | 东方财富公开报表（`datacenter-web` / `datacenter`） | JSONP |
| 515450 股东持股明细 | 东财 `RPT_F10_EH_FREEHOLDERS`（`HOLDER_CODE='515450'`） | 构建期脚本抓取 |
| 基金 / ETF 分红与净值 | 天天基金公开接口 | `<script>` / JSONP |
| 公司官方图标 | 同花顺 F10 / 品牌域名直取 | 构建期转 data URI 或运行时回填 |
| 截图识别（可选） | 智谱 GLM-4V | 用户自备 Key，`fetch` 直连 |
| 跨设备自动同步 | GitHub Gist 私有单文件（`ziyou-sync.json`） | `Authorization: Bearer`、`If-None-Match`（pull）、`If-Match`（push 乐观锁）。限流判定看 `status === 429 \|\| X-RateLimit-Remaining === '0'`，**不要只看 `X-RateLimit-Reset`** |
| 安卓 OTA 清单 | `https://xiazhihua2-bit.github.io/ziyou/ota.json` | 原生 `HttpURLConnection` GET（带 `?t=` 防缓存） |

---

## 7. 安卓 App（SpaceX）与 OTA 热更新全链路

### 7.1 OTA 热更新工作流

1. **构建端（`build.mjs`）**：
   - 先算 `version = sha1(onlineBundle + css + JSON.stringify(snapshots) + swTemplate).slice(0, 8)`。
   - 在 `dist/pwa/index.html` 的 `<head>` 注入 `window.ziyouSnapshots` 与 `window.ziyouWebVersion`。
   - 读取 `mobile/release.json`，产出 `dist/pwa/ota.json`（包含 `webVersion`、`baseUrl`、`minNativeVersion`、`latestNativeVersion`、`apkUrl`、`releaseNotes` 及 `files[]` 中 `index.html` + 两个快照的真实 `sha256` 与字节 `size`）。
2. **发布端（`tools/deploy-pages.mjs`）**：
   - `ota.json` 必须排在 `FILES` **最末尾**（`index.html` 和 `sw.js` 之后），确保客户端拉到新清单时对应文件已全部就绪。
3. **客户端（`ZiyouUpdaterPlugin.java` + `src/native-update.js`）**：
   - App 启动后立即调用 `confirmBoot()` 清零崩溃计数。
   - 启动 2.5 秒后及回前台且距上次检查超过 30 分钟时，静默拉取 `ota.json`。
   - 检查 `minNativeVersion` / `latestNativeVersion` vs 本机 `versionCode`：
     - 若 `minNativeVersion > versionCode`：返回 `native_required`，提示升级安装包。
     - 若 `webVersion` 与当前版本不同：在 `filesDir/ota/staging/<ver>/` 组装新包——先尝试从当前激活 OTA 目录和 APK 内置 `assets/public/` **差分复用** SHA-256 相同的 `pool-*.js` / `holder-*.js` 大快照，仅下载改动文件；全部校验通过后原子 `renameTo` 到 `filesDir/ota/bundles/<ver>/`。
   - 用户点击底部提示条「立即更新」后，写入 `ziyou_ota` + `CapWebViewSettings` 并调用 `bridge.setServerBasePath(bundleDir)` 热切换。因 Origin 保持 `https://localhost`，**IndexedDB / localStorage 持仓与设置零丢失**。
4. **崩溃回滚与 APK 升级兼容（`MainActivity.java` `prepareOtaWatchdog()`）**：
   - 在 `super.onCreate()` **之前**执行（防止 Capacitor 先加载到坏目录）。
   - 若 `active_native_code != versionCode`（用户覆盖安装了新 APK）：清空旧 OTA 与 `CapWebViewSettings.serverBasePath`，直接使用新 APK 内置网页。
   - 若连续 2 次启动未能 `confirmBoot()` 或目录缺失：自动回滚到内置稳定版并弹 Toast 提示。

### 7.2 两种升级 SOP

- **日常加功能 / 改样式 / 修 Bug（99% 场景，无需重装 APK）**：
  1. 改 `src/*` → `node build.mjs` → 跑验收测试 → `node tools/deploy-pages.mjs`。
  2. 完成线上 `sw.js` 与 `ota.json` 核验。
  3. 手机端 SpaceX App 下次打开自动热更。
- **升级安卓原生壳（改了 Java 插件、权限、图标或想发新安装包时）**：
  1. 修改 `mobile/release.json`（递增 `versionCode`、更新 `versionName` / `latestNativeVersion` / `apkUrl` / `releaseNotes`）。
  2. 运行 `node tools/build-android.mjs` 生成新的 `dist/SpaceX-android.apk`（如改过图标加 `--icons`）。
  3. 将 APK 上传至发布地址（例如 GitHub Release），更新 `ota.json`（再跑一次 `build.mjs` + `deploy-pages.mjs`），手机 App 内会提示升级安装包。

---

## 8. 开发、测试、快照再生与发布速查

### 8.1 新增 / 删除文件时的**三处必改清单**

1. `build.mjs` 的 `JS_FILES`（若要打包进单文件 / PWA）
2. `verify.mjs` 的 `SRC_FILES`（参与静态巡检）
3. `tools/deploy-pages.mjs` 的 `FILES`（新增）或 `PRUNE`（删除，脚本幂等 DELETE）

### 8.2 回归命令与当前基线

```powershell
$node = 'C:\Users\29699\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe'

# 1) 构建
& $node build.mjs

# 2) 验收与单测
& $node verify.mjs                  # 金标准全绿
& $node tools/test-ota.mjs          # 15/15 全绿（ota.json 摘要 + native-update.js 双向行为）
& $node tools/test-usdiv.mjs        # 当前基线：150 passed, 1 个既有失败（图标算法版本已升级 got=6 want=5，非新回归）
& $node tools/test-wl-sort.mjs      # 自选排序改动时必跑

# 3) 浏览器级冒烟（要求控制台零错误）
& $node tools/shoot-yieldpct.mjs
& $node tools/shoot-pool.mjs
& $node tools/shoot-holder.mjs

# 4) 部署与检查
& $node tools/deploy-pages.mjs --check
& $node tools/deploy-pages.mjs

# 5) 安卓签名 APK 构建（仅原生壳变更时需要）
& $node tools/build-android.mjs
```

### 8.3 515450 快照再生

```powershell
& $node tools/build-pool-515450.mjs    # 股票池（按自然季末检查披露）
& $node tools/build-holder-515450.mjs  # 股东持股（十大流通股东 8 期）
& $node build.mjs; & $node verify.mjs; & $node tools/shoot-pool.mjs; & $node tools/shoot-holder.mjs
```

---

## 9. 历史踩坑备忘录

| 坑点 | 原因与正确做法 |
|---|---|
| 改 CSS 后已安装设备不更新 | `sw.js` 版本号必须把 CSS 一起算进 hash（`build.mjs` 已实现） |
| 每次部署 `index.html` 都重推 | `index.html` 已 >1MB，GitHub Contents API 返回 `content: ''`；`deploy-pages.mjs` 已自动退回 `git/blobs/<sha>` 逐字节比对 |
| Pages 部署后长时间 `building` | 连续多文件 PUT 可能触发队列堆积（先出现瞬态 `errored` 再卡 `building`）。核验时可 `POST /repos/xiazhihua2-bit/ziyou/pages/builds` 手动触发一次重建，通常 20~30s 变 `built` |
| 安卓 AGP 报非 ASCII 路径错误 | 本仓库目录含中文 `息记模仿版`，已在 `mobile/android/gradle.properties` 设置 `android.overridePathCheck=true` |
| Gradle `validateSigningRelease` 找不到 keystore | `app/build.gradle` 内 `file(...)` 相对 `app/` 而非项目根，已改为 `rootProject.file(keystoreProps.getProperty('storeFile'))` |
| 安卓 Release 包反射找不到插件 | `app/build.gradle` 的 `buildTypes.release` 已设为 `minifyEnabled false` |
| Capacitor 9 API 版本与 SDK | Capacitor 9.2.1 要求 `compileSdkVersion = 37` / `targetSdkVersion = 37` / `minSdkVersion = 26`，对应 SDK 包名是 `platforms;android-37.0`（不是 `android-37`） |
| Capacitor `setServerBasePath` 持久化坑 | `Bridge.setServerBasePath()` 会写入 `CapWebViewSettings` 的 `serverBasePath`；`MainActivity.prepareOtaWatchdog()` 必须在 `super.onCreate()` 之前检查并清理它 |
| 股东持股展开图拖动卡断 | `brush` 选区变化时只能局部替换 `.hd-main` 内的主图 SVG，绝不整页 `render()`（会销毁 pointer capture） |
| `Invoke-WebRequest` 字节数误判 | `.Content.Length` 是字符数（中文多时小于真实 UTF-8 字节数），核对远端一致性请解 base64 后逐字节比对 |
