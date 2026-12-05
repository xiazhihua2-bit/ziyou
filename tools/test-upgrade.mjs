import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = (file) => fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const ctx = vm.createContext({ XJ: {}, console });
ctx.window = ctx;
for (const file of ['util', 'market', 'model', 'calc']) vm.runInContext(source('src/' + file + '.js'), ctx);

const C = ctx.XJ.calc;
// 独立手算：大额加仓、清仓/重建、同日往返与手续费。
const curveState = ctx.XJ.model.defaultState();
curveState.accounts = [{accountId:'curve'}];
curveState.transactions = [
  {txId:'c1',accountId:'curve',symbol:'sh600036',date:'2025-01-02',action:'BUY',quantity:10,price:10,fee:0},
  {txId:'c2',accountId:'curve',symbol:'sh600036',date:'2025-01-03',action:'BUY',quantity:1000,price:10,fee:0},
  {txId:'c3',accountId:'curve',symbol:'sh600036',date:'2025-01-06',action:'SELL',quantity:1010,price:9,fee:0},
  {txId:'c4',accountId:'curve',symbol:'sh600036',date:'2025-02-03',action:'BUY',quantity:10,price:10,fee:1},
];
const curvePrices = {sh600036:[['2025-01-02',10],['2025-01-03',9],['2025-01-06',9],['2025-02-03',11]]};
const rebuilt = C.marketValueSeries(curveState,'curve',curvePrices,{periodPerformance:true,end:'2025-02-03'}).series;
const curveIndex = C.twrIndex(rebuilt);
assert.equal(rebuilt[2].flowIn,10000);
assert.equal(rebuilt[2].flowOut,0);
assert.equal(rebuilt[2].nw,-1010);
assert.equal(curveIndex[2].idx,0.9); // 10100 元实际投入亏损 1010 元 = -10%，不是 -1010%。
assert.equal(rebuilt[3].mv,0);
assert.equal(rebuilt[3].flowOut,9090);
assert.equal(rebuilt[3].nw,-1010);
assert.equal(curveIndex[3].idx,0.9); // 按收盘价清仓不凭空改变收益率。
assert.ok(Math.abs(curveIndex[4].idx - 0.9*110/101)<1e-8);
assert.equal(C.downsample(curveIndex,'month').at(-1).idx,curveIndex.at(-1).idx);
const roundTrip = ctx.XJ.model.defaultState();
roundTrip.transactions = [
  {txId:'r1',accountId:'curve',symbol:'sh600036',date:'2025-01-02',createdAt:'2025-01-02T09:30:00Z',action:'BUY',quantity:10,price:10,fee:1},
  {txId:'r2',accountId:'curve',symbol:'sh600036',date:'2025-01-02',createdAt:'2025-01-02T10:30:00Z',action:'SELL',quantity:10,price:11,fee:1}
];
const roundSeries=C.marketValueSeries(roundTrip,'curve',{sh600036:[['2025-01-02',11]]},{periodPerformance:true,end:'2025-01-02'}).series;
assert.equal(roundSeries[1].flowIn,101);
assert.equal(roundSeries[1].flowOut,109);
assert.equal(roundSeries[1].nw,8);
assert.ok(Math.abs(C.twrIndex(roundSeries)[1].idx - 109/101)<1e-8);
// 同股多账户必须与分别计算后相加一致，已清仓账户的成本调整不能串到账户 A。
const multi = ctx.XJ.model.defaultState();
multi.symbols.sh600036 = {symbol:'sh600036',costMethod:'weighted'};
multi.transactions = [
  {txId:'a',accountId:'a',symbol:'sh600036',date:'2025-01-02',action:'BUY',quantity:100,price:10,fee:0},
  {txId:'b',accountId:'b',symbol:'sh600036',date:'2025-01-02',action:'BUY',quantity:100,price:20,fee:0},
  {txId:'c',accountId:'b',symbol:'sh600036',date:'2025-01-03',action:'SELL',quantity:100,price:30,fee:0},
  {txId:'d',accountId:'b',symbol:'sh600036',date:'2025-01-06',action:'ADJUST',amount:500}
];
const multiPrices={sh600036:[['2025-01-02',20],['2025-01-03',30],['2025-01-06',30]]};
const multiSeries = id => C.marketValueSeries(multi,id,multiPrices,{periodPerformance:true,end:'2025-01-06'}).series;
const ma=multiSeries('a'), mb=multiSeries('b'), mall=multiSeries(C.ALL);
for (const row of mall) {
  const a=ma.find(p=>p.date===row.date),b=mb.find(p=>p.date===row.date);
  for (const field of ['mv','cost','net','recv','nw','flowIn','flowOut']) {
    assert.equal(row[field],(a?.[field]||0)+(b?.[field]||0), 'multi-account '+row.date+' '+field);
  }
}
assert.equal(mall.at(-1).cost,1000);
assert.equal(mall.at(-1).net,0);
assert.equal(mall.at(-1).nw,3000);
console.log('Curve checks passed: large inflow, liquidation, restart, same-day round trip, fees and monthly sampling.');

const symbol = 'usAAPL';
const plan = { planId: 'p', symbol, source: 'us', isImplemented: true, reportDate: '2024-12-31',
  exDividendDate: '2025-01-07', payoutDate: '2025-02-10', pretaxBonusPer10: 10 };
const tx = (accountId, date, action) => ({ accountId, symbol, date, action, quantity: 10, price: 100 });
const ledger = { accounts: [{ accountId: 'sold' }, { accountId: 'late' }], symbols: {},
  transactions: [tx('sold', '2025-01-01', 'BUY'), tx('sold', '2025-01-15', 'SELL'), tx('late', '2025-01-15', 'BUY')],
  received: [], plans: { p: plan }, quoteCache: {}, settings: { fx: { USD: 7.2, updatedAt: '2025-02-11' } },
  snapshots: { '2025-02-07': { fx: { USD: 7 } }, '2025-02-11': { fx: { USD: 7.2 } } } };
const events = (account) => C.calendarEvents(ledger, account, plan.payoutDate, plan.payoutDate);
assert.equal(events('sold')[0].amount, 10);
assert.equal(events('late').length, 0);
assert.equal(events(C.ALL)[0].amount, 10);
assert.equal(C.applyAutoReceived(ledger), 1);
assert.equal(C.applyAutoReceived(ledger), 0);
assert.equal(ledger.received[0].accountId, 'sold');
assert.equal(C.historicalReceiptCny(ledger, ledger.received[0]), 70);
assert.equal(C.historicalReceiptCny({ settings: ledger.settings }, ledger.received[0]), null);
assert.equal(C.autoDividendNeedsReview(ledger, { ...ledger.received[0], accountId: 'late' }), true);
assert.equal(C.fxRate('USD', {}), null);
assert.equal(C.dividendAmounts({ settings: {} }, [{ symbol, amount: 10 }, { symbol: 'sh600036', amount: 5 }], false).total, 5);
const originalEx = plan.exDividendDate;
delete plan.exDividendDate;
assert.equal(events('late')[0].needsReview, true);
assert.equal(C.applyAutoReceived(ledger), 0);
plan.exDividendDate = originalEx;

const receipt = ledger.received[0];
const date = ctx.XJ.util.today();
const future = ctx.XJ.util.addDays(date, 1);
const another = { accountId: 'late', symbol: 'sh600036', amount: 6, exDividendDate: date, source: 'MANUAL' };
const foreign = { accountId: 'late', symbol: 'hk00700', amount: 12, exDividendDate: date, source: 'MANUAL' };
ledger.received.push(another, foreign, { ...another, exDividendDate: future, amount: 500 });
const sold = C.summary(ledger, 'sold');
assert.equal(sold.count, 0);
assert.equal(sold.receivedTotal, 70);
assert.equal(sold.includesAutoReceipts, true);
const combined = C.summary(ledger, C.ALL);
assert.equal(combined.receivedTotal, C.dividendSummary(ledger, C.ALL, 'all').total);
assert.equal(combined.receivedTotal, 76);
assert.equal(combined.receivedCount, 3);
assert.equal(combined.receivedThisYear, 6);
assert.equal(C.dividendAmountText(combined.receivedAmounts, 2), '¥76.00（合计不完整 · 待折算 HKD 12.00）');
assert.equal(C.dividendAmountText(C.dividendAmounts(ledger, [foreign], true), 2), 'HKD 12.00（待折算）');
ledger.received[0] = { ...receipt, source: 'MANUAL', amount: 8 };
assert.equal(C.applyAutoReceived(ledger), 0);
assert.equal(C.summary(ledger, 'sold').receivedTotal, 56);
assert.equal(C.summary(ledger, 'sold').receivedCount, 1);
assert.equal(C.summary(ledger, 'sold').includesAutoReceipts, false);

// 中信股份 2026 中期：9/14 除净、9/21 登记、11/17 派息。交易按除净前持股判定。
const citic = ctx.XJ.model.defaultState();
citic.accounts=[{accountId:'citic'}];
citic.settings.fx={HKD:0.9};
const citicPlan={planId:'citic-2026',symbol:'hk00267',source:'hk',isImplemented:true,
  equityRecordDate:'2026-09-21',exDividendDate:'2026-09-14',payoutDate:'2026-11-17',pretaxBonusPer10:2.426886};
citic.plans[citicPlan.planId]=citicPlan;
citic.transactions=[{txId:'buy-citic',accountId:'citic',symbol:'hk00267',action:'BUY',date:'2026-08-01',quantity:1000,price:10,fee:0}];
assert.equal(C.applyAutoReceived(citic),1);
const originalCiticId=citic.received[0].recId;
assert.equal(citic.received[0].amount,242.69);
const sale={txId:'sell-citic',accountId:'citic',symbol:'hk00267',action:'SELL',date:'2026-09-11',quantity:1000,price:10,fee:0};
citic.transactions.push(sale);
assert.equal(C.calendarEvents(citic,'citic','2026-11-01','2026-11-30').length,0);
assert.equal(C.applyAutoReceived(citic),0);
assert.equal(citic.received.length,0); // 修复之前已生成的错误记录，而非仅阻止新增。
assert.equal(C.monthView(citic,'citic',2026,11).receivedTotal,0);
assert.equal(C.dividendSummary(citic,'citic','all').total,0);
sale.date='2026-09-14';
assert.equal(C.applyAutoReceived(citic),1); // 除净当天卖出仍有权领取。
assert.equal(C.calendarEvents(citic,'citic','2026-11-01','2026-11-30')[0].qty,1000);
assert.equal(C.calendarEvents(citic,'citic','2026-11-01','2026-11-30')[0].soldWithEntitlement,true);
sale.date='2026-09-28';
citic.transactions[0].date='2026-09-10';
assert.equal(C.reconcileAutoReceived(citic),0);
assert.equal(C.calendarEvents(citic,'citic','2026-11-01','2026-11-30')[0].soldWithEntitlement,true);
const qualifiedId=citic.received[0].recId;
sale.date='2026-09-11';sale.quantity=400;
assert.equal(C.reconcileAutoReceived(citic),1);
assert.equal(citic.received[0].qtyAtRecord,600);
assert.equal(citic.received[0].amount,145.61);
assert.equal(citic.received[0].recId,qualifiedId);
assert.equal(C.reconcileAutoReceived(citic),0);
citic.received[0].source='MANUAL';sale.quantity=1000;
assert.equal(C.reconcileAutoReceived(citic),0);
assert.equal(citic.received[0].amount,145.61); // 用户核对的实际到账不擅自删除。
citic.received=[];citic.transactions=[{...citic.transactions[0],date:'2026-09-14'}];
assert.equal(C.applyAutoReceived(citic),0); // 除净后买入，即使登记日持有也不带本次股息。
assert.equal(C.calendarEvents(citic,'citic','2026-11-01','2026-11-30').length,0);
console.log('CITIC liquidation checks passed: pre-ex sale, ex-date sale, late purchase, partial sale, stale auto cleanup and manual receipt preservation.');

async function storageFixture(primary, fallback, { abort = false, pending = false } = {}) {
  const key = 'ziyou_state_v1';
  const local = new Map([[key, JSON.stringify(fallback)]]);
  if (pending) local.set(key + '_pending', '1');
  let stored = primary;
  const db = { transaction() {
    const transaction = { objectStore() {
      return {
        get() {
          const request = { result: stored };
          queueMicrotask(() => request.onsuccess());
          return request;
        },
        put(value, recordKey) {
          const request = {};
          queueMicrotask(() => {
            request.onsuccess?.();
            queueMicrotask(() => {
              if (recordKey === 'state' && abort) transaction.onabort?.();
              else {
                if (recordKey === 'state') stored = value;
                transaction.oncomplete?.();
              }
            });
          });
          return request;
        },
        delete() { queueMicrotask(() => transaction.oncomplete?.()); },
      };
    } };
    return transaction;
  } };
  const sandbox = { XJ: {}, setTimeout: () => 0, indexedDB: { open() {
    const request = { result: db };
    queueMicrotask(() => request.onsuccess());
    return request;
  } }, localStorage: { getItem: (k) => local.get(k), removeItem: (k) => local.delete(k),
    setItem: (k, value) => local.set(k, value) } };
  sandbox.window = sandbox;
  vm.runInNewContext(source('src/storage.js'), sandbox);
  const storage = sandbox.XJ.storage;
  assert.equal(await storage.init(), 'idb');
  return { storage, local, current: () => stored };
}

const old = { transactions: [{ txId: 'old' }] };
const backup = { transactions: [{ txId: 'backup' }] };
const restored = await storageFixture(null, backup);
assert.equal((await restored.storage.load()).transactions[0].txId, 'backup');
assert.equal(restored.current().transactions[0].txId, 'backup');
assert.equal(restored.local.size, 0);
const interrupted = await storageFixture(null, backup, { abort: true });
assert.equal((await interrupted.storage.load()).transactions[0].txId, 'backup');
assert.equal(interrupted.current(), null);
assert.equal(interrupted.local.size, 1);
const conflict = await storageFixture(old, backup);
assert.equal(await conflict.storage.load(), old);
assert.equal(conflict.storage.recoveryCopy().transactions[0].txId, 'backup');
const recentFallback = await storageFixture(old, backup, { pending: true });
assert.equal((await recentFallback.storage.load()).transactions[0].txId, 'backup');

const handlers = {}, deleted = [], written = [];
const scope = 'https://example.test/ziyou/';
const html = (body, status = 200) => new Response(body, { status, headers: { 'content-type': 'text/html' } });
const cached = html('saved shell');
const previousCache = 'ziyou:' + scope + ':previous';
const previousSnapshot = scope + 'pool-0011223344556677.js';
let skips = 0, claims = 0;
let network = () => Promise.resolve(html('server failure', 500));
vm.runInNewContext(source('assets/sw.template.js').replace('__XJ_SNAPSHOTS__', '[]'), {
  URL, Response, setTimeout: (fn) => setTimeout(fn, 2), clearTimeout,
  fetch: () => network(),
  self: { registration: { scope }, addEventListener: (name, fn) => { handlers[name] = fn; },
    clients: { claim: async () => { claims++; } }, skipWaiting: async () => { skips++; } },
  caches: {
    keys: async () => ['other-app-cache', 'ziyou:' + scope + ':old', previousCache,
      'ziyou:' + scope + ':__XJ_VERSION__', 'ziyou:' + scope + ':installing'],
    delete: async (key) => deleted.push(key),
    open: async () => ({ match: async (request) => request === './index.html' ? cached.clone() : undefined,
      put: async (key) => written.push(key), add: async () => {} }),
    match: async (request, opts) => opts.cacheName === previousCache && request.url === previousSnapshot
      ? html('previous snapshot') : undefined,
  },
});
function dispatch(type, request) {
  return new Promise((resolve) => handlers[type]({ request, waitUntil: resolve, respondWith: resolve }));
}
await assert.rejects(dispatch('install'), /Missing/);
assert.equal(skips, 0);
network = () => Promise.resolve(html('new shell'));
await dispatch('install');
assert.deepEqual(written.splice(0), ['./index.html']);
assert.equal(skips, 1);
await dispatch('activate');
assert.equal(claims, 1);
assert.deepEqual(deleted, ['ziyou:' + scope + ':old']);
assert.equal(await (await dispatch('fetch', { url: scope, method: 'GET', mode: 'navigate' })).text(), 'saved shell');
assert.equal(written.length, 0);
network = () => new Promise(() => {});
assert.equal(await (await dispatch('fetch', { url: scope, method: 'GET', mode: 'navigate' })).text(), 'saved shell');
assert.equal(await (await dispatch('fetch', { url: previousSnapshot, method: 'GET', mode: 'same-origin' })).text(), 'previous snapshot');
network = () => Promise.resolve(html('new shell'));
assert.equal(await (await dispatch('fetch', { url: scope, method: 'GET', mode: 'navigate' })).text(), 'saved shell');
assert.deepEqual(written, []);

const apiContext = vm.createContext({ XJ: {}, URL, console, clearTimeout,
  setTimeout: (fn, delay) => delay < 200 ? setTimeout(fn, 0) : 0 });
apiContext.window = apiContext;
apiContext.document = {
  createElement: () => ({}),
  head: { appendChild(script) {
    const url = new URL(script.src);
    if (url.searchParams.get('filter').includes('600036')) {
      apiContext[url.searchParams.get('callback')]({ success: true, result: { data: [] } });
      script.onload();
    } else script.onerror();
  } },
};
for (const file of ['util', 'market', 'model', 'fetcher']) vm.runInContext(source('src/' + file + '.js'), apiContext);
const fetched = await apiContext.XJ.fetcher.fetchDividends(['sh600036', 'sh600023']);
assert.deepEqual(Array.from(fetched.noData), ['sh600036']);
assert.deepEqual(Array.from(fetched.failed), ['sh600023']);
const market = apiContext.XJ.market;
const fields = Array(50).fill('');
fields[1] = '招商银行'; fields[2] = '600036'; fields[3] = '42'; fields[4] = '40';
assert.equal(market.parseQuoteFields('sh600036', fields.join('~')).changePct, 5);
fields[32] = '0';
assert.equal(market.parseQuoteFields('sh600036', fields.join('~')).changePct, 0);
fields[3] = ''; fields[32] = '';
assert.equal(market.parseQuoteFields('sh600036', fields.join('~')).changePct, null);
const close = apiContext.XJ.fetcher.closingQuoteOf('of110022', [['2026-11-09', 1], ['2026-11-10', 1.25]]);
assert.equal(close.changePct, 25);
assert.equal(close.quoteTime, '20261110');
assert.equal(close.source, 'nav');
assert.equal(apiContext.XJ.fetcher.closingQuoteOf('sh600036', [['2026-11-10', 40]]).changePct, null);
console.log('Upgrade checks passed: dividend eligibility, currency gaps, ledger recovery, cache isolation, offline navigation and partial refresh.');
