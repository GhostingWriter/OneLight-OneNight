// 烟雾视觉验收：驱动仪式链到 SMOKE，抓吐烟粒子中帧截图
// 用法: node scripts/automator-smoke-shot.js docs/screenshots/ui-revamp/06-smoke.png
// 手势合成参数与 automator-ritual-chain.js 同源（strike 陡峭上滑 / hold 点燃 / 平缓斜滑=exhale）
const automator = require('miniprogram-automator');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const OUT = process.argv[2] || 'docs/screenshots/ui-revamp/06-smoke.png';

(async () => {
  const miniProgram = await automator.connect({ wsEndpoint: 'ws://localhost:9420' });
  const snapshot = await miniProgram.evaluate(() => JSON.stringify(wx.getStorageSync('jiegehuo_save') || null));
  try {
    await miniProgram.reLaunch('/pages/index/index');
    await sleep(1500);
    let page = await miniProgram.currentPage();
    await miniProgram.evaluate(() => {
      const d = wx.getStorageSync('jiegehuo_save') || {};
      d.ageConfirmed = true;
      wx.setStorageSync('jiegehuo_save', d);
    });
    await page.setData({ ageConfirmed: true, canStart: true });
    await miniProgram.evaluate(() => {
      const real = Date.now;
      globalThis.__realNow = real;
      Date.now = () => real() + 28 * 3600 * 1000;
      // 确定性伪随机（LCG）：strike 首采样 <0.9 必打着，同时保留粒子抖动差异（固定 0.5 会让全部粒子重叠成一球）
      let seed = 7;
      Math.random = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
      globalThis.__page = null;
    });
    for (let i = 0; i < 3; i++) {
      const btn = await page.$('.main-btn');
      if (btn) await btn.tap();
      await sleep(2000);
      page = await miniProgram.currentPage();
      if (page.path === 'pages/ritual/ritual') break;
    }
    if (page.path !== 'pages/ritual/ritual') { console.log('[FAIL] 未进入仪式页'); process.exit(1); }
    await miniProgram.evaluate(() => {
      if (globalThis.__realNow) Date.now = globalThis.__realNow;
      globalThis.__page = getCurrentPages()[getCurrentPages().length - 1];
    });
    const gl = await page.$('#gl');
    const phase = () => miniProgram.evaluate(() => (globalThis.__page && globalThis.__page.director ? globalThis.__page.director.phase : 'no-director'));

    // PICK → 轻点 → STRIKE
    await gl.touchstart({ touches: [{ identifier: 0, x: 180, y: 300, clientX: 180, clientY: 300 }], changedTouches: [{ identifier: 0 }], timeStamp: 0 });
    await gl.touchend({ touches: [], changedTouches: [{ identifier: 0 }], timeStamp: 60 });
    await sleep(400);
    // STRIKE → 上滑搓轮
    await gl.touchstart({ touches: [{ identifier: 0, x: 180, y: 400, clientX: 180, clientY: 400 }], changedTouches: [{ identifier: 0 }], timeStamp: 1000 });
    await sleep(60);
    await gl.touchmove({ touches: [{ identifier: 0, x: 181, y: 340, clientX: 181, clientY: 340 }], changedTouches: [{ identifier: 0 }], timeStamp: 1060 });
    await sleep(70);
    await gl.touchmove({ touches: [{ identifier: 0, x: 182, y: 200, clientX: 182, clientY: 200 }], changedTouches: [{ identifier: 0 }], timeStamp: 1130 });
    await sleep(60);
    await gl.touchend({ touches: [], changedTouches: [{ identifier: 0 }], timeStamp: 1180 });
    await sleep(600);
    console.log('[phase]', await phase());
    // LIGHT → 按住点燃
    await gl.touchstart({ touches: [{ identifier: 0, x: 200, y: 300, clientX: 200, clientY: 300 }], changedTouches: [{ identifier: 0, x: 200, y: 300 }], timeStamp: 2000 });
    await sleep(700);
    await gl.touchend({ touches: [], changedTouches: [{ identifier: 0, x: 200, y: 300 }], timeStamp: 2700 });
    await sleep(500);
    console.log('[phase]', await phase());

    // SMOKE：第一口吸+吐，抓烟团中帧
    await gl.touchstart({ touches: [{ identifier: 0, x: 210, y: 320, clientX: 210, clientY: 320 }], changedTouches: [{ identifier: 0, x: 210, y: 320, clientX: 210, clientY: 320 }], timeStamp: 3000 });
    await sleep(600);
    await gl.touchend({ touches: [], changedTouches: [{ identifier: 0, x: 210, y: 320, clientX: 210, clientY: 320 }], timeStamp: 3600 });
    await gl.touchstart({ touches: [{ identifier: 0, x: 150, y: 350, clientX: 150, clientY: 350 }], changedTouches: [{ identifier: 0, x: 150, y: 350 }], timeStamp: 4000 });
    await gl.touchmove({ touches: [{ identifier: 0, x: 200, y: 300, clientX: 200, clientY: 300 }], changedTouches: [{ identifier: 0, x: 200, y: 300 }], timeStamp: 4080 });
    await gl.touchend({ touches: [], changedTouches: [{ identifier: 0, x: 230, y: 180, clientX: 230, clientY: 180 }], timeStamp: 4180 });
    await sleep(350);
    await miniProgram.screenshot({ path: OUT });
    console.log('[shot1]', OUT);
    // 第二口更大的吐烟，抓第二帧
    await gl.touchstart({ touches: [{ identifier: 0, x: 210, y: 320, clientX: 210, clientY: 320 }], changedTouches: [{ identifier: 0, x: 210, y: 320, clientX: 210, clientY: 320 }], timeStamp: 5000 });
    await sleep(700);
    await gl.touchend({ touches: [], changedTouches: [{ identifier: 0, x: 210, y: 320, clientX: 210, clientY: 320 }], timeStamp: 5700 });
    await gl.touchstart({ touches: [{ identifier: 0, x: 150, y: 350, clientX: 150, clientY: 350 }], changedTouches: [{ identifier: 0, x: 150, y: 350 }], timeStamp: 6000 });
    await gl.touchmove({ touches: [{ identifier: 0, x: 210, y: 310, clientX: 210, clientY: 310 }], changedTouches: [{ identifier: 0, x: 210, y: 310 }], timeStamp: 6080 });
    await gl.touchend({ touches: [], changedTouches: [{ identifier: 0, x: 250, y: 170, clientX: 250, clientY: 170 }], timeStamp: 6180 });
    await sleep(300);
    await miniProgram.screenshot({ path: OUT.replace('.png', '-2.png') });
    console.log('[shot2]', OUT.replace('.png', '-2.png'));
  } finally {
    try { await miniProgram.reLaunch('/pages/index/index'); await sleep(800); } catch (e) { /* 忽略 */ }
    if (snapshot) {
      await miniProgram.evaluate((s) => wx.setStorageSync('jiegehuo_save', JSON.parse(s)), snapshot)
        .catch((e) => console.log('[warn] 存档恢复失败:', e.message));
      console.log('[存档已恢复]');
    }
    await miniProgram.disconnect();
  }
})().catch((e) => { console.error('AUTOMATOR_FAIL:', e && (e.message || e)); process.exit(1); });
