// P1 质感轮分阶段截图：PICK（氛围层/取景）→ LIGHT（火苗瞬态照明）→ SMOKE（烟头闪烁/烟雾/状态栏）
// 前置: cli.bat auto 冷启 + --auto-port 9420；结束恢复存储快照（点燃会扣配额）
const automator = require('miniprogram-automator');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const mp = await automator.connect({ wsEndpoint: 'ws://localhost:9420' });
  const snapshot = await mp.evaluate(() => JSON.stringify(wx.getStorageSync('jiegehuo_save') || null));

  await mp.reLaunch('/pages/index/index');
  await sleep(1500);
  let page = await mp.currentPage();
  await mp.evaluate(() => {
    const d = wx.getStorageSync('jiegehuo_save') || {};
    d.ageConfirmed = true;
    wx.setStorageSync('jiegehuo_save', d);
  });
  await page.setData({ ageConfirmed: true, canStart: true });
  const btn = await page.$('.main-btn');
  await btn.tap();
  await sleep(4500);
  page = await mp.currentPage();
  console.log('[page]', page.path);

  const gl = await page.$('#gl');
  await mp.evaluate(() => {
    Math.random = () => 0.5;
    globalThis.__page = getCurrentPages()[getCurrentPages().length - 1];
  });
  const phase = () => mp.evaluate(() => (globalThis.__page && globalThis.__page.director ? globalThis.__page.director.phase : '?'));

  // [1] PICK：氛围层静置帧
  await mp.screenshot({ path: 'docs/screenshots/ui-revamp/50-p1-pick.png' });
  console.log('[1] PICK shot, phase=', await phase());

  // PICK → STRIKE
  await gl.touchstart({ touches: [{ identifier: 0, x: 180, y: 300, clientX: 180, clientY: 300 }], changedTouches: [{ identifier: 0 }], timeStamp: 0 });
  await gl.touchend({ touches: [], changedTouches: [{ identifier: 0 }], timeStamp: 60 });
  await sleep(400);
  // STRIKE → 搓火（随机固定 0.5 < 0.9 成功率 → LIGHT）
  await gl.touchstart({ touches: [{ identifier: 0, x: 180, y: 400, clientX: 180, clientY: 400 }], changedTouches: [{ identifier: 0, x: 180, y: 400, clientX: 180, clientY: 400 }], timeStamp: 1000 });
  await sleep(60);
  await gl.touchmove({ touches: [{ identifier: 0, x: 181, y: 340, clientX: 181, clientY: 340 }], changedTouches: [{ identifier: 0, x: 181, y: 340, clientX: 181, clientY: 340 }], timeStamp: 1060 });
  await sleep(70);
  await gl.touchmove({ touches: [{ identifier: 0, x: 182, y: 200, clientX: 182, clientY: 200 }], changedTouches: [{ identifier: 0, x: 182, y: 200, clientX: 182, clientY: 200 }], timeStamp: 1130 });
  await sleep(60);
  await gl.touchend({ touches: [], changedTouches: [{ identifier: 0 }], timeStamp: 1180 });
  await sleep(900);

  // [2] LIGHT：火苗燃烧帧（flameLight 照亮烟纸/机身 + 火焰粒子）
  await mp.screenshot({ path: 'docs/screenshots/ui-revamp/51-p1-light-flame.png' });
  console.log('[2] LIGHT shot, phase=', await phase());

  // LIGHT → SMOKE：按住点燃
  await gl.touchstart({ touches: [{ identifier: 0, x: 200, y: 300, clientX: 200, clientY: 300 }], changedTouches: [{ identifier: 0, x: 200, y: 300, clientX: 200, clientY: 300 }], timeStamp: 2000 });
  await sleep(700);
  await gl.touchend({ touches: [], changedTouches: [{ identifier: 0, x: 200, y: 300, clientX: 200, clientY: 300 }], timeStamp: 2700 });
  await sleep(800);
  // [3] SMOKE：烟头火光 + 阴燃侧流烟 + 状态栏
  await mp.screenshot({ path: 'docs/screenshots/ui-revamp/52-p1-smoke-ember.png' });
  console.log('[3] SMOKE shot, phase=', await phase());

  // [4] 吐烟团
  await gl.touchstart({ touches: [{ identifier: 0, x: 150, y: 350, clientX: 150, clientY: 350 }], changedTouches: [{ identifier: 0, x: 150, y: 350, clientX: 150, clientY: 350 }], timeStamp: 4000 });
  await gl.touchmove({ touches: [{ identifier: 0, x: 200, y: 300, clientX: 200, clientY: 300 }], changedTouches: [{ identifier: 0, x: 200, y: 300, clientX: 200, clientY: 300 }], timeStamp: 4080 });
  await gl.touchend({ touches: [], changedTouches: [{ identifier: 0, x: 230, y: 180, clientX: 230, clientY: 180 }], timeStamp: 4180 });
  await sleep(700);
  await mp.screenshot({ path: 'docs/screenshots/ui-revamp/53-p1-exhale.png' });
  console.log('[4] exhale shot');

  // 收尾：STUB → ARCHIVE，离开仪式页后恢复存档
  await gl.touchstart({ touches: [{ identifier: 0, x: 200, y: 200, clientX: 200, clientY: 200 }], changedTouches: [{ identifier: 0, x: 200, y: 200, clientX: 200, clientY: 200 }], timeStamp: 5000 });
  await gl.touchmove({ touches: [{ identifier: 0, x: 200, y: 420, clientX: 200, clientY: 420 }], changedTouches: [{ identifier: 0, x: 200, y: 420, clientX: 200, clientY: 420 }], timeStamp: 5100 });
  await gl.touchend({ touches: [], changedTouches: [{ identifier: 0, x: 200, y: 400, clientX: 200, clientY: 400 }], timeStamp: 5150 });
  await sleep(400);
  await gl.touchstart({ touches: [{ identifier: 0, x: 200, y: 300, clientX: 200, clientY: 300 }], changedTouches: [{ identifier: 0, x: 200, y: 300, clientX: 200, clientY: 300 }], timeStamp: 6000 });
  await sleep(700);
  await gl.touchend({ touches: [], changedTouches: [{ identifier: 0, x: 200, y: 300, clientX: 200, clientY: 300 }], timeStamp: 6700 });
  await sleep(2600);
  page = await mp.currentPage();
  console.log('[back]', page.path);

  try { await mp.reLaunch('/pages/index/index'); await sleep(800); } catch (e) { /* 忽略 */ }
  if (snapshot) {
    await mp.evaluate((s) => wx.setStorageSync('jiegehuo_save', JSON.parse(s)), snapshot)
      .catch((e) => console.log('[warn] 存档恢复失败:', e.message));
    console.log('[存档已恢复]');
  }
  await mp.disconnect();
  console.log('[DONE]');
})().catch((e) => { console.error('FAIL:', e && (e.message || e)); process.exit(1); });
