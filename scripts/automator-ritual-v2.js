// V2 仪式端到端验收。
// 用法：node scripts/automator-ritual-v2.js gesture|fallback|early
// 每次运行只消费一份测试存档，并在页面卸载完成后恢复原始 wx storage。
const automator = require('miniprogram-automator');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const mode = process.argv[2] || 'gesture';
const automationPort = process.env.WECHAT_AUTOMATION_PORT || '9420';
const skipPreLight = process.env.RITUAL_SKIP_PRELIGHT === '1';
if (!['gesture', 'fallback', 'early'].includes(mode)) throw new Error('mode must be gesture, fallback, or early');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const format = (value) => {
  if (value && value.message) return value.message + (value.stack ? ' ' + value.stack : '');
  try { return typeof value === 'string' ? value : JSON.stringify(value); } catch (e) { return String(value); }
};
const touch = (x, y) => ({ identifier: 0, x, y, pageX: x, pageY: y, clientX: x, clientY: y });
const touchOptions = (touches, changed) => ({ touches, changedTouches: changed, changeTouches: changed, timeStamp: Date.now() });
const captureDir = path.join(__dirname, '..', 'docs', 'screenshots', 'ui-v2');
async function capture(name) {
  if (!process.env.RITUAL_CAPTURE || !mp) return;
  fs.mkdirSync(captureDir, { recursive: true });
  await mp.screenshot({ path: path.join(captureDir, name) });
}

async function waitFor(page, predicate, label, timeout = 7000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const data = await page.data();
    if (predicate(data)) return data;
    await sleep(80);
  }
  throw new Error('timeout waiting for ' + label + ': ' + JSON.stringify(await page.data()));
}

async function hotspot(page, id) {
  const spots = await page.callMethod('debugHotspots');
  const found = spots.find((item) => item.id === id);
  assert.ok(found, 'missing hotspot: ' + id);
  return found;
}

async function stroke(gl, points, dwell = 0) {
  const first = touch(points[0].x, points[0].y);
  await gl.touchstart(touchOptions([first], [first]));
  for (let i = 1; i < points.length - 1; i += 1) {
    const point = touch(points[i].x, points[i].y);
    await gl.touchmove(touchOptions([point], [point]));
  }
  if (dwell) await sleep(dwell);
  const lastPoint = points[points.length - 1];
  const last = touch(lastPoint.x, lastPoint.y);
  await gl.touchend(touchOptions([], [last]));
}

async function tapFallback(page) {
  const button = await page.$('.fallback-main');
  assert.ok(button, 'fallback primary button missing');
  await button.tap();
}

async function strikeUntilLit(page, gl, pathMode) {
  for (let attempt = 1; attempt <= 10; attempt += 1) {
    if ((await page.data()).phase !== 'STRIKE') return;
    if (pathMode === 'fallback') await tapFallback(page);
    else {
      const wheel = await hotspot(page, 'wheel');
      await stroke(gl, [{ x: wheel.x, y: wheel.y + 16 }, { x: wheel.x, y: wheel.y - 72 }]);
    }
    await sleep(120);
  }
  assert.equal((await page.data()).phase, 'LIGHT', 'lighter failed ten attempts');
}

async function reachSmoke(page, gl, pathMode) {
  if (pathMode === 'fallback') await tapFallback(page);
  else {
    const lighter = await hotspot(page, 'lighter');
    await stroke(gl, [{ x: lighter.x, y: lighter.y }, { x: lighter.x, y: lighter.y }]);
  }
  await waitFor(page, (data) => data.phase === 'STRIKE', 'STRIKE');
  await sleep(520);
  await capture('ritual-phase-strike.png');
  await strikeUntilLit(page, gl, pathMode);
  await waitFor(page, (data) => data.phase === 'LIGHT', 'LIGHT');
  await sleep(620);
  await capture('ritual-phase-light.png');

  if (pathMode === 'fallback') await tapFallback(page);
  else {
    const cigarette = await hotspot(page, 'cigarette');
    const wick = await hotspot(page, 'wick');
    const start = touch(cigarette.x, cigarette.y);
    await gl.touchstart(touchOptions([start], [start]));
    const contact = touch(wick.x, wick.y);
    await gl.touchmove(touchOptions([contact], [contact]));
    await sleep(520);
    await gl.touchend(touchOptions([], [contact]));
  }
  return waitFor(page, (data) => data.phase === 'SMOKE', 'SMOKE');
}

async function runPreLightExit(mp, pathMode, before) {
  const page = await mp.navigateTo('/pkg-ritual/ritual/ritual?cigId=baiqiao');
  await waitFor(page, (data) => data.phaseLabel === '备火', 'ritual ready');
  const gl = await page.$('#gl');
  assert.ok(gl, 'ritual canvas missing');
  if (pathMode === 'fallback') await tapFallback(page);
  else {
    const lighter = await hotspot(page, 'lighter');
    await stroke(gl, [{ x: lighter.x, y: lighter.y }, { x: lighter.x, y: lighter.y }]);
  }
  await waitFor(page, (data) => data.phase === 'STRIKE', 'pre-light STRIKE');
  await strikeUntilLit(page, gl, pathMode);
  assert.ok(['STRIKE', 'LIGHT'].includes((await page.data()).phase));
  await page.callMethod('requestExit');
  await sleep(900);
  assert.equal((await mp.currentPage()).path, 'pages/index/index', 'pre-light exit did not return home');
  const after = await mp.evaluate(() => wx.getStorageSync('jiegehuo_save'));
  assert.equal(after.quota.dayUsed, before.quota.dayUsed, 'pre-light exit consumed quota');
  assert.equal(after.ashtray.length, before.ashtray.length, 'pre-light exit created an ash entry');
  const id = before.inventory.activeLighterId;
  const oldLighter = before.inventory.lighters.find((item) => item.specId === id);
  const newLighter = after.inventory.lighters.find((item) => item.specId === id);
  assert.ok(newLighter.strikes > oldLighter.strikes, 'pre-light strike wear was not retained');
  console.log('[pre-light]', JSON.stringify({ quotaUntouched: true, ashUntouched: true, wear: [oldLighter.strikes, newLighter.strikes] }));
  return after;
}

async function runGestureCompletion(page, gl) {
  await reachSmoke(page, gl, 'gesture');
  await sleep(900);
  await capture('ritual-burning-v2.png');
  let cigarette = await hotspot(page, 'cigarette');
  let point = touch(cigarette.x, cigarette.y);
  await gl.touchstart(touchOptions([point], [point]));
  await sleep(270);
  await gl.touchend(touchOptions([], [point]));
  await sleep(220);
  await capture('ritual-burning-inhale-v2.png');
  cigarette = await hotspot(page, 'cigarette');
  await stroke(gl, [{ x: cigarette.x, y: cigarette.y }, { x: cigarette.x, y: cigarette.y }]);
  await stroke(gl, [{ x: 210, y: 500 }, { x: 292, y: 390 }]);
  cigarette = await hotspot(page, 'cigarette');
  const tray = await hotspot(page, 'ashtray');
  await stroke(gl, [{ x: cigarette.x, y: cigarette.y }, { x: tray.x, y: tray.y }]);
  await waitFor(page, (data) => data.phase === 'STUB', 'STUB');
  await sleep(380);
  await capture('ritual-phase-stub.png');
  const currentTray = await hotspot(page, 'ashtray');
  const radius = Math.min(50, currentTray.radius * .62);
  const points = [];
  for (let i = 0; i <= 10; i += 1) {
    const angle = i / 10 * Math.PI * 1.25;
    points.push({ x: currentTray.x + Math.cos(angle) * radius, y: currentTray.y + Math.sin(angle) * radius });
  }
  await stroke(gl, points);
  return waitFor(page, (data) => !!data.summary, 'gesture archive summary');
}

async function runFallbackCompletion(page, gl) {
  await reachSmoke(page, gl, 'fallback');
  let button = await page.$('.fallback-main');
  assert.ok(button);
  await button.touchstart();
  await sleep(280);
  await button.touchend();
  const more = await page.$('.more-toggle');
  assert.ok(more);
  await more.tap();
  await sleep(120);
  let actions = await page.$$('.more-action');
  assert.equal(actions.length, 3, 'fallback secondary actions missing');
  await actions[0].tap();
  actions = await page.$$('.more-action');
  await actions[1].tap();
  actions = await page.$$('.more-action');
  await actions[2].tap();
  await waitFor(page, (data) => data.phase === 'STUB', 'fallback STUB');
  button = await page.$('.fallback-main');
  assert.ok(button);
  await button.touchstart();
  await sleep(560);
  await button.touchend();
  return waitFor(page, (data) => !!data.summary, 'fallback archive summary');
}

async function runEarlyExit(page, gl, mp) {
  await reachSmoke(page, gl, 'gesture');
  await page.callMethod('requestExit');
  let data = await waitFor(page, (item) => item.exitConfirm, 'exit confirmation');
  assert.equal(data.summary, null);
  const cancel = await page.$('.confirm-cancel');
  assert.ok(cancel); await cancel.tap();
  data = await waitFor(page, (item) => !item.exitConfirm, 'exit cancellation');
  assert.equal(data.phase, 'SMOKE');
  await page.callMethod('requestExit');
  await waitFor(page, (item) => item.exitConfirm, 'second exit confirmation');
  const confirm = await page.$('.confirm .v2-action');
  assert.ok(confirm); await confirm.tap();
  const started = Date.now();
  while (Date.now() - started < 7000 && (await mp.currentPage()).path !== 'pages/index/index') await sleep(100);
  assert.equal((await mp.currentPage()).path, 'pages/index/index', 'early exit did not return home after archive');
}

let mp;
let snapshot;
const logs = [];
(async () => {
  mp = await automator.connect({ wsEndpoint: 'ws://localhost:' + automationPort });
  mp.on('console', (msg) => logs.push({ type: msg.type, text: (msg.args || []).map(format).join(' ') }));
  mp.on('exception', (error) => logs.push({ type: 'exception', text: format(error) }));
  snapshot = await mp.evaluate(() => wx.getStorageSync('jiegehuo_save') || null);
  assert.ok(snapshot && snapshot.ageConfirmed, 'acceptance run requires an already confirmed local test save');
  assert.equal(snapshot.quota.dayUsed, false, 'acceptance run requires tonight quota to be unused');
  await mp.reLaunch('/pages/index/index');
  await sleep(900);
  const afterPre = skipPreLight ? snapshot : await runPreLightExit(mp, mode === 'fallback' ? 'fallback' : 'gesture', snapshot);
  const page = await mp.navigateTo('/pkg-ritual/ritual/ritual?cigId=baiqiao');
  await waitFor(page, (data) => data.phaseLabel === '备火', 'second ritual ready');
  const gl = await page.$('#gl');
  assert.ok(gl);
  if (mode === 'early') await runEarlyExit(page, gl, mp);
  else {
    const summaryData = mode === 'fallback' ? await runFallbackCompletion(page, gl) : await runGestureCompletion(page, gl);
    assert.ok(summaryData.summary, 'archive summary not shown');
    assert.equal(summaryData.summary.endedEarly, false);
    console.log('[summary]', JSON.stringify(summaryData.summary));
    await page.callMethod('returnHome');
    await sleep(900);
  }
  const saved = await mp.evaluate(() => wx.getStorageSync('jiegehuo_save'));
  assert.equal(saved.quota.dayUsed, true, 'lighting did not consume daily quota');
  assert.equal(saved.ashtray.length, afterPre.ashtray.length + 1, 'archive count was not exactly one');
  const entry = saved.ashtray[saved.ashtray.length - 1];
  assert.equal(!!entry.endedEarly, mode === 'early', 'endedEarly flag mismatch');
  console.log('[archive]', JSON.stringify({ mode, quotaUsed: saved.quota.dayUsed, ashDelta: saved.ashtray.length - afterPre.ashtray.length, endedEarly: !!entry.endedEarly }));
  const errors = logs.filter((item) => item.type === 'error' || item.type === 'exception');
  console.log('[errors]', errors.length);
  errors.forEach((item) => console.log(item.type, item.text));
  assert.equal(errors.length, 0, 'runtime errors were logged');
})().catch((error) => {
  process.exitCode = 1;
  console.error('RITUAL_V2_FAIL', error && (error.stack || error.message || error));
}).finally(async () => {
  if (!mp) return;
  try {
    const page = await mp.currentPage();
    if (page && page.path === 'pkg-ritual/ritual/ritual') {
      await mp.reLaunch('/pages/index/index');
      await sleep(1200);
    }
    if (snapshot) await mp.evaluate((saved) => wx.setStorageSync('jiegehuo_save', saved), snapshot);
  } catch (error) {
    console.error('RITUAL_V2_RESTORE_FAIL', format(error));
    process.exitCode = 1;
  }
  mp.disconnect();
});
