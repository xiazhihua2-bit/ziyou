/* 生成 SpaceX 安卓 App 的多密度图标与启动徽章
 *
 * 复用 tools/make-icons.mjs 的 CDP + Canvas 2D 绘制逻辑：
 *   - 传统/圆形桌面图标：mipmap-{mdpi,hdpi,xhdpi,xxhdpi,xxxhdpi}/ic_launcher(.png / _round.png)
 *   - 自适应图标前景层：mipmap-{mdpi,hdpi,xhdpi,xxhdpi,xxxhdpi}/ic_launcher_foreground.png（透明底，主体收进中心 62% 安全区）
 *   - 启动画面徽章：drawable-nodpi/splash_logo.png（384×384 透明底，居中 SpaceX X）
 *
 * 用法： node tools/make-android-icons.mjs
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RES_DIR = path.join(ROOT, 'mobile', 'android', 'app', 'src', 'main', 'res');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9409;

const DENSITIES = [
  { name: 'mdpi', legacy: 48, fg: 108 },
  { name: 'hdpi', legacy: 72, fg: 162 },
  { name: 'xhdpi', legacy: 96, fg: 216 },
  { name: 'xxhdpi', legacy: 144, fg: 324 },
  { name: 'xxxhdpi', legacy: 192, fg: 432 },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CDP {
  constructor(wsUrl) { this.wsUrl = wsUrl; this.id = 0; this.pending = new Map(); }
  connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.wsUrl);
      this.ws.onopen = () => resolve();
      this.ws.onerror = () => reject(new Error('WebSocket 连接失败'));
      this.ws.onmessage = (ev) => {
        let msg; try { msg = JSON.parse(ev.data); } catch (e) { return; }
        if (msg.id && this.pending.has(msg.id)) {
          const { resolve: rs, reject: rj } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) rj(new Error(JSON.stringify(msg.error))); else rs(msg.result);
        }
      };
    });
  }
  send(method, params, sessionId) {
    const id = ++this.id;
    const payload = { id, method, params: params || {} };
    if (sessionId) payload.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify(payload));
      setTimeout(() => { if (this.pending.has(id)) { this.pending.delete(id); reject(new Error('CDP 超时: ' + method)); } }, 40000);
    });
  }
}

/**
 * mode:
 *   'square'     纯黑曜背景 + 轨道环 + SpaceX X
 *   'round'      圆形裁切版
 *   'foreground' 透明背景，主体收进自适应图标中心 62% 安全区
 *   'splash'     透明背景启动徽章（带微弱星环与纯白 X）
 */
function drawExpr(size, mode) {
  return `(function(){
  var S=${size}, MODE=${JSON.stringify(mode)}, c=document.createElement('canvas'); c.width=c.height=S;
  var g=c.getContext('2d');
  var u=S/512;
  var cx=S/2, cy=S/2;

  if (MODE === 'round') {
    g.save();
    g.beginPath();
    g.arc(cx, cy, S * 0.49, 0, Math.PI * 2);
    g.clip();
  }

  if (MODE === 'square' || MODE === 'round') {
    var bg=g.createRadialGradient(S*0.5,S*0.32,S*0.02,S*0.5,S*0.5,S*0.72);
    bg.addColorStop(0,'#111111'); bg.addColorStop(0.55,'#050505'); bg.addColorStop(1,'#000000');
    g.fillStyle=bg; g.fillRect(0,0,S,S);
    var stars=[[0.12,0.18,1.3],[0.24,0.12,1.0],[0.78,0.16,1.2],[0.86,0.28,0.9],[0.15,0.74,1.0],[0.82,0.72,1.3],[0.68,0.85,0.9],[0.32,0.86,1.1]];
    for(var i=0;i<stars.length;i++){
      g.fillStyle='rgba(255,255,255,'+(0.22+(i%3)*0.14)+')';
      g.beginPath(); g.arc(stars[i][0]*S,stars[i][1]*S,stars[i][2]*u,0,Math.PI*2); g.fill();
    }
  }

  var scale = (MODE === 'foreground') ? 0.60 : (MODE === 'splash' ? 0.72 : (MODE === 'round' ? 0.80 : 0.88));
  var r = S*0.42*scale;

  g.save();
  /* 极细单色轨道圆环 */
  g.strokeStyle = (MODE === 'foreground' || MODE === 'splash') ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.14)';
  g.lineWidth=Math.max(1.2, 1.5*u);
  g.beginPath(); g.arc(cx,cy,r,0,Math.PI*2); g.stroke();
  g.strokeStyle='rgba(255,255,255,0.09)'; g.lineWidth=Math.max(1.0, 1.2*u);
  g.beginPath(); g.ellipse(cx,cy,r*1.08,r*0.36,-0.32,0,Math.PI*2); g.stroke();

  if (MODE === 'square' || MODE === 'round') {
    g.strokeStyle='rgba(255,255,255,0.26)'; g.lineWidth=Math.max(1.2, 1.5*u);
    var tk=10*u;
    g.beginPath();
    g.moveTo(cx,cy-r-tk*0.6); g.lineTo(cx,cy-r+tk*0.6);
    g.moveTo(cx,cy+r-tk*0.6); g.lineTo(cx,cy+r+tk*0.6);
    g.moveTo(cx-r-tk*0.6,cy); g.lineTo(cx-r+tk*0.6,cy);
    g.moveTo(cx+r-tk*0.6,cy); g.lineTo(cx+r+tk*0.6,cy);
    g.stroke();
  }

  /* 几何 SpaceX 主体 X（官方纯白） */
  g.translate(cx,cy);
  var k = scale * u;
  g.fillStyle='#FFFFFF';
  g.beginPath();
  g.moveTo(-118*k,-112*k);
  g.lineTo(-56*k,-112*k);
  g.lineTo(118*k,112*k);
  g.lineTo(56*k,112*k);
  g.closePath(); g.fill();
  g.beginPath();
  g.moveTo(-120*k,112*k);
  g.lineTo(-68*k,112*k);
  g.lineTo(-6*k,36*k);
  g.lineTo(-34*k,6*k);
  g.closePath(); g.fill();

  /* 银白轨道弧光扫掠 */
  var arcGrad=g.createLinearGradient(-40*k,96*k,172*k,-148*k);
  arcGrad.addColorStop(0,'rgba(255,255,255,0.22)');
  arcGrad.addColorStop(0.4,'#E5E7EB');
  arcGrad.addColorStop(1,'#FFFFFF');
  g.save();
  g.shadowColor='rgba(255,255,255,0.45)'; g.shadowBlur=14*k;
  g.strokeStyle=arcGrad; g.lineCap='round'; g.lineWidth=17*k;
  g.beginPath();
  g.moveTo(-48*k,106*k);
  g.bezierCurveTo(6*k,10*k,76*k,-74*k,166*k,-140*k);
  g.stroke();
  g.fillStyle='#FFFFFF';
  g.beginPath(); g.arc(166*k,-140*k,10*k,0,Math.PI*2); g.fill();
  g.restore();
  g.restore();

  if (MODE === 'round') g.restore();
  return c.toDataURL('image/png');
})()`;
}

async function main() {
  if (!fs.existsSync(RES_DIR)) throw new Error('未找到 Android res 目录: ' + RES_DIR);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'xj-and-icon-'));
  const chrome = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage',
    '--remote-debugging-port=' + PORT, '--user-data-dir=' + profile, 'about:blank',
  ], { stdio: 'ignore' });

  let wsUrl = null;
  for (let i = 0; i < 100; i++) {
    try {
      const r = await fetch('http://127.0.0.1:' + PORT + '/json/version');
      if (r.ok) { wsUrl = (await r.json()).webSocketDebuggerUrl; break; }
    } catch (e) { /* retry */ }
    await sleep(150);
  }
  if (!wsUrl) { chrome.kill(); throw new Error('Chrome DevTools 未能启动'); }

  const cdp = new CDP(wsUrl);
  await cdp.connect();
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  await cdp.send('Runtime.enable', {}, sessionId);

  async function renderTo(size, mode, outPath) {
    const res = await cdp.send('Runtime.evaluate', {
      expression: drawExpr(size, mode), returnByValue: true,
    }, sessionId);
    if (res.exceptionDetails) throw new Error('绘制失败: ' + JSON.stringify(res.exceptionDetails).slice(0, 200));
    const b64 = String(res.result.value).replace(/^data:image\/png;base64,/, '');
    const buf = Buffer.from(b64, 'base64');
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, buf);
    console.log('  ✓ ' + path.relative(RES_DIR, outPath).padEnd(44) + size + '×' + size + '  ' + (buf.length / 1024).toFixed(1) + ' KB');
  }

  for (const d of DENSITIES) {
    const dir = path.join(RES_DIR, 'mipmap-' + d.name);
    await renderTo(d.legacy, 'square', path.join(dir, 'ic_launcher.png'));
    await renderTo(d.legacy, 'round', path.join(dir, 'ic_launcher_round.png'));
    await renderTo(d.fg, 'foreground', path.join(dir, 'ic_launcher_foreground.png'));
  }

  await renderTo(384, 'splash', path.join(RES_DIR, 'drawable-nodpi', 'splash_logo.png'));

  chrome.kill();
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) { /* ignore */ }
  console.log('\n[android-icons] SpaceX 安卓图标生成完成 ✓');
}

main().catch((e) => { console.error('生成安卓图标失败:', e.message); process.exit(1); });
