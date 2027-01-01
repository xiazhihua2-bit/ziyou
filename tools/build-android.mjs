/* 一键构建签名版 SpaceX 安卓 APK
 *
 * 流程：
 *   1. node build.mjs 生成 dist/pwa/（含 ota.json 与按内容命名的快照）
 *   2. 如缺安卓图标（或传 --icons），运行 tools/make-android-icons.mjs
 *   3. 同步 dist/pwa/ → mobile/www/（排除 sw.js 与 .nojekyll）
 *   4. 执行 cap copy android
 *   5. 首次运行自动生成本地 release keystore（保存在 mobile/android/keystore/，已 gitignore）
 *   6. 调用 gradlew.bat assembleRelease 并输出 dist/SpaceX-android.apk
 *
 * 用法：
 *   node tools/build-android.mjs
 *   node tools/build-android.mjs --icons
 */
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MOBILE = path.join(ROOT, 'mobile');
const ANDROID = path.join(MOBILE, 'android');
const PWA_DIR = path.join(ROOT, 'dist', 'pwa');
const WWW_DIR = path.join(MOBILE, 'www');
const KEYSTORE_DIR = path.join(ANDROID, 'keystore');
const KEYSTORE_FILE = path.join(KEYSTORE_DIR, 'ziyou-release.jks');
const KEYSTORE_PROPS = path.join(ANDROID, 'keystore.properties');
const OUT_APK = path.join(ROOT, 'dist', 'SpaceX-android.apk');

const localAppData = process.env.LOCALAPPDATA || '';
const JAVA_HOME = process.env.JAVA_HOME || path.join(localAppData, 'Android', 'jdk-21');
const ANDROID_HOME = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || path.join(localAppData, 'Android', 'Sdk');
const KEYTOOL = path.join(JAVA_HOME, 'bin', process.platform === 'win32' ? 'keytool.exe' : 'keytool');
const GRADLEW = path.join(ANDROID, process.platform === 'win32' ? 'gradlew.bat' : 'gradlew');

function run(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, {
    stdio: 'inherit',
    cwd: opts.cwd || ROOT,
    env: opts.env || process.env,
    shell: opts.shell || false,
  });
  if (res.status !== 0) {
    throw new Error(`命令执行失败 (${res.status}): ${cmd} ${args.join(' ')}`);
  }
}

function ensureKeystore() {
  if (fs.existsSync(KEYSTORE_FILE) && fs.existsSync(KEYSTORE_PROPS)) {
    console.log('[android] 复用现有发布签名 keystore');
    return;
  }
  if (!fs.existsSync(KEYTOOL)) {
    throw new Error('未找到 keytool，请先完成 JDK 21 安装: ' + KEYTOOL);
  }
  fs.mkdirSync(KEYSTORE_DIR, { recursive: true });
  const pass = crypto.randomBytes(18).toString('hex');
  const alias = 'spacex';
  run(KEYTOOL, [
    '-genkeypair',
    '-v',
    '-keystore', KEYSTORE_FILE,
    '-alias', alias,
    '-keyalg', 'RSA',
    '-keysize', '2048',
    '-validity', '10000',
    '-storepass', pass,
    '-keypass', pass,
    '-dname', 'CN=SpaceX, OU=Ziyou, O=Ziyou, L=CN, ST=CN, C=CN',
  ]);
  const props = [
    'storeFile=keystore/ziyou-release.jks',
    `storePassword=${pass}`,
    `keyAlias=${alias}`,
    `keyPassword=${pass}`,
    '',
  ].join('\n');
  fs.writeFileSync(KEYSTORE_PROPS, props, 'utf8');
  console.log('[android] 已生成新的本地签名密钥（已加入 .gitignore，请勿泄漏或随意删除）');
}

function syncWebAssets() {
  fs.rmSync(WWW_DIR, { recursive: true, force: true });
  fs.mkdirSync(WWW_DIR, { recursive: true });
  const entries = fs.readdirSync(PWA_DIR);
  for (const name of entries) {
    if (name === 'sw.js' || name === '.nojekyll') continue;
    const src = path.join(PWA_DIR, name);
    const dst = path.join(WWW_DIR, name);
    if (fs.statSync(src).isFile()) {
      fs.copyFileSync(src, dst);
    }
  }
  console.log('[android] 已同步网页资源 dist/pwa/ → mobile/www/');
}

function writeLocalProperties() {
  const sdkPathEscaped = ANDROID_HOME.replace(/\\/g, '\\\\').replace(/:/g, '\\:');
  fs.writeFileSync(path.join(ANDROID, 'local.properties'), `sdk.dir=${sdkPathEscaped}\n`, 'utf8');
}

async function main() {
  if (!fs.existsSync(path.join(JAVA_HOME, 'bin'))) {
    throw new Error('未找到 JDK 21: ' + JAVA_HOME);
  }
  if (!fs.existsSync(ANDROID_HOME)) {
    throw new Error('未找到 Android SDK: ' + ANDROID_HOME);
  }

  // 1) 构建网页产物与 ota.json
  console.log('[android] 1/5 构建网页产物...');
  run(process.execPath, [path.join(ROOT, 'build.mjs')]);

  // 2) 检查/生成安卓图标
  const iconCheck = path.join(ANDROID, 'app', 'src', 'main', 'res', 'mipmap-xxxhdpi', 'ic_launcher.png');
  if (process.argv.includes('--icons') || !fs.existsSync(iconCheck)) {
    console.log('[android] 2/5 生成 SpaceX 安卓图标...');
    run(process.execPath, [path.join(ROOT, 'tools', 'make-android-icons.mjs')]);
  } else {
    console.log('[android] 2/5 跳过图标生成（已存在，如需重绘请传 --icons）');
  }

  // 3) 同步到 Capacitor www 并执行 cap copy android
  console.log('[android] 3/5 同步资源到 Capacitor...');
  syncWebAssets();
  const capBin = path.join(MOBILE, 'node_modules', '@capacitor', 'cli', 'bin', 'capacitor');
  run(process.execPath, [capBin, 'copy', 'android'], { cwd: MOBILE });

  // 4) 确保签名密钥与 local.properties 就绪
  console.log('[android] 4/5 检查签名与 SDK 配置...');
  ensureKeystore();
  writeLocalProperties();

  // 5) 编译 Release APK
  console.log('[android] 5/5 编译签名版 APK...');
  const buildEnv = {
    ...process.env,
    JAVA_HOME,
    ANDROID_HOME,
    ANDROID_SDK_ROOT: ANDROID_HOME,
    PATH: path.join(JAVA_HOME, 'bin') + path.delimiter + (process.env.PATH || ''),
  };
  run(GRADLEW, ['assembleRelease', '--no-daemon'], {
    cwd: ANDROID,
    env: buildEnv,
    shell: process.platform === 'win32',
  });

  const builtApk = path.join(ANDROID, 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk');
  if (!fs.existsSync(builtApk)) {
    throw new Error('Gradle 未生成预期 APK: ' + builtApk);
  }
  fs.mkdirSync(path.dirname(OUT_APK), { recursive: true });
  fs.copyFileSync(builtApk, OUT_APK);

  const apkBytes = fs.readFileSync(OUT_APK);
  const sha256 = crypto.createHash('sha256').update(apkBytes).digest('hex');
  const sizeMb = (apkBytes.length / (1024 * 1024)).toFixed(2);
  const ota = JSON.parse(fs.readFileSync(path.join(PWA_DIR, 'ota.json'), 'utf8'));
  const rel = JSON.parse(fs.readFileSync(path.join(MOBILE, 'release.json'), 'utf8'));

  console.log('\n========================================');
  console.log('[android] 构建成功 ✓');
  console.log(`  APK 路径  : ${OUT_APK}`);
  console.log(`  文件大小  : ${sizeMb} MB`);
  console.log(`  SHA-256   : ${sha256}`);
  console.log(`  原生版本  : SpaceX v${rel.versionName} (build ${rel.versionCode})`);
  console.log(`  内置内核  : ${ota.webVersion}`);
  console.log('========================================\n');
}

main().catch((err) => {
  console.error('[android] 构建失败:', err.message);
  process.exit(1);
});
