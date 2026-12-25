/* 一次性工具：生成 PWA 的 4 张 PNG 图标 → assets/icons/
 *
 * 项目零依赖，所以不引 npm 图形库，改用「CDP 驱动 headless Chrome + Canvas 2D」画好再导出 PNG，
 * 复用的正是 uitest.mjs 里已验证的那套 CDP 模式。
 *
 * 图标设计：SpaceX 轨道发射徽章 —— 深空黑曜底色 + 星野微粒 + 钛金属轨道环 +
 * 锐利几何 X 与斜穿右上方的星舰轨道弧光。maskable 版整体收进中心 80% 安全区。
 *
 * 用法： node tools/make-icons.mjs
 * 只有主色或图形变了才需要重跑；产物提交进仓库，build.mjs 只做复制。
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'assets', 'icons');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9401;

const TARGETS = [
  { file: 'icon-192.png', size: 192, maskable: false },
  { file: 'icon-512.png', size: 512, maskable: false },
  { file: 'apple-touch-icon.png', size: 180, maskable: false },
  { file: 'icon-maskable-512.png', size: 512, maskable: true },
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

function drawExpr(size, maskable) {
  return `(function(){
  var S=${size}, MASK=${maskable}, c=document.createElement('canvas'); c.width=c.height=S;
  var g=c.getContext('2d');
  var u=S/512;
  /* 深空黑曜径向背景 */
  var bg=g.createRadialGradient(S*0.5,S*0.36,S*0.04,S*0.5,S*0.5,S*0.72);
  bg.addColorStop(0,'#0B1220'); bg.addColorStop(0.6,'#06090F'); bg.addColorStop(1,'#04060A');
  g.fillStyle=bg; g.fillRect(0,0,S,S);
  /* 确定性星野微粒 */
  var stars=[[0.12,0.18,1.5],[0.24,0.12,1.1],[0.78,0.16,1.4],[0.86,0.28,1.0],[0.15,0.74,1.2],[0.82,0.72,1.5],[0.68,0.85,1.0],[0.32,0.86,1.3],[0.09,0.46,1.0],[0.91,0.52,1.2],[0.45,0.11,1.0],[0.62,0.24,0.9],[0.36,0.68,0.9],[0.74,0.44,1.1]];
  for(var i=0;i<stars.length;i++){
    g.fillStyle='rgba(226,242,255,'+(0.35+(i%3)*0.2)+')';
    g.beginPath(); g.arc(stars[i][0]*S,stars[i][1]*S,stars[i][2]*u,0,Math.PI*2); g.fill();
  }
  var cx=S/2, cy=S/2;
  var scale = MASK ? 0.72 : 0.88;
  var r = S*0.42*scale;
  /* 轨道纬线/经线极细工程圆弧 */
  g.save();
  g.strokeStyle='rgba(148,197,255,0.14)'; g.lineWidth=1.5*u;
  g.beginPath(); g.arc(cx,cy,r,0,Math.PI*2); g.stroke();
  g.strokeStyle='rgba(56,189,248,0.10)'; g.lineWidth=1.2*u;
  g.beginPath(); g.ellipse(cx,cy,r*1.08,r*0.36,-0.32,0,Math.PI*2); g.stroke();
  g.strokeStyle='rgba(255,255,255,0.14)'; g.lineWidth=2.2*u;
  g.beginPath(); g.arc(cx,cy,r*0.86,0,Math.PI*2); g.stroke();
  /* 十字刻度线 */
  g.strokeStyle='rgba(148,197,255,0.28)'; g.lineWidth=1.5*u;
  var tk=10*u;
  g.beginPath();
  g.moveTo(cx,cy-r-tk*0.6); g.lineTo(cx,cy-r+tk*0.6);
  g.moveTo(cx,cy+r-tk*0.6); g.lineTo(cx,cy+r+tk*0.6);
  g.moveTo(cx-r-tk*0.6,cy); g.lineTo(cx-r+tk*0.6,cy);
  g.moveTo(cx+r-tk*0.6,cy); g.lineTo(cx+r+tk*0.6,cy);
  g.stroke();
  /* 几何 SpaceX 主体 X */
  g.translate(cx,cy);
  var k = scale * u;
  g.fillStyle='#F0F4F8';
  /* 左上→右下粗锋 */
  g.beginPath();
  g.moveTo(-118*k,-112*k);
  g.lineTo(-56*k,-112*k);
  g.lineTo(118*k,112*k);
  g.lineTo(56*k,112*k);
  g.closePath(); g.fill();
  /* 左下短折锋 */
  g.beginPath();
  g.moveTo(-120*k,112*k);
  g.lineTo(-68*k,112*k);
  g.lineTo(-6*k,36*k);
  g.lineTo(-34*k,6*k);
  g.closePath(); g.fill();
  /* 星舰轨道弧光扫掠（右上方青白渐变） */
  var arcGrad=g.createLinearGradient(-40*k,96*k,172*k,-148*k);
  arcGrad.addColorStop(0,'rgba(56,189,248,0.12)');
  arcGrad.addColorStop(0.32,'#38BDF8');
  arcGrad.addColorStop(0.75,'#E6F7FF');
  arcGrad.addColorStop(1,'#FFFFFF');
  g.save();
  g.shadowColor='rgba(56,189,248,0.65)'; g.shadowBlur=18*k;
  g.strokeStyle=arcGrad; g.lineCap='round'; g.lineWidth=18*k;
  g.beginPath();
  g.moveTo(-48*k,106*k);
  g.bezierCurveTo(6*k,10*k,76*k,-74*k,166*k,-140*k);
  g.stroke();
  /* 弧光内芯高光 */
  g.strokeStyle='#FFFFFF'; g.lineWidth=6*k;
  g.beginPath();
  g.moveTo(8*k,28*k);
  g.bezierCurveTo(46*k,-34*k,98*k,-92*k,166*k,-140*k);
  g.stroke();
  /* 推进器星点 */
  g.shadowColor='#38BDF8'; g.shadowBlur=22*k;
  g.fillStyle='#FFFFFF';
  g.beginPath(); g.arc(166*k,-140*k,11*k,0,Math.PI*2); g.fill();
  g.restore();
  g.restore();
  return c.toDataURL('image/png');
})()`;
}

async function main() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'xj-icon-'));
  fs.mkdirSync(OUT_DIR, { recursive: true });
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

  for (const t of TARGETS) {
    const res = await cdp.send('Runtime.evaluate', {
      expression: drawExpr(t.size, t.maskable), returnByValue: true,
    }, sessionId);
    if (res.exceptionDetails) throw new Error('绘制失败: ' + JSON.stringify(res.exceptionDetails).slice(0, 200));
    const dataUrl = res.result.value;
    const b64 = String(dataUrl).replace(/^data:image\/png;base64,/, '');
    const buf = Buffer.from(b64, 'base64');
    fs.writeFileSync(path.join(OUT_DIR, t.file), buf);
    console.log('  ✓ ' + t.file.padEnd(26) + t.size + '×' + t.size +
      (t.maskable ? ' (maskable)' : '') + '  ' + (buf.length / 1024).toFixed(1) + ' KB');
  }

  chrome.kill();
  console.log('\n输出目录: ' + OUT_DIR);
  console.log('设计：SpaceX 轨道发射徽章（深空黑曜 + 钛环 + 星舰弧光 X）');
}

main().catch((e) => { console.error('生成图标失败:', e.message); process.exit(1); });
