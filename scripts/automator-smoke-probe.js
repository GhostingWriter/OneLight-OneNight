// 烟雾粒子发射探针：驱动到 SMOKE，读取 exhale/sideStream/flame 的在飞粒子数与 uniform
// 用法: node scripts/automator-smoke-probe.js
const automator = require('miniprogram-automator');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const m = await automator.connect({ wsEndpoint: 'ws://localhost:9420' });
  const snapshot = await m.evaluate(() => JSON.stringify(wx.getStorageSync('jiegehuo_save') || null));
  try {
    await m.reLaunch('/pages/index/index');
    await sleep(2000);
    let page = await m.currentPage();
    await m.evaluate(() => {
      const d = wx.getStorageSync('jiegehuo_save') || {};
      d.ageConfirmed = true;
      wx.setStorageSync('jiegehuo_save', d);
    });
    await page.setData({ ageConfirmed: true, canStart: true });
    await m.evaluate(() => {
      const real = Date.now;
      globalThis.__realNow = real;
      Date.now = () => real() + 28 * 3600 * 1000;
      Math.random = () => 0.5;
    });
    for (let i = 0; i < 3; i++) {
      const b = await page.$('.main-btn');
      if (b) await b.tap();
      await sleep(2500);
      page = await m.currentPage();
      if (page.path === 'pages/ritual/ritual') break;
      console.log('[retry]', page.path);
    }
    if (page.path !== 'pages/ritual/ritual') { console.log('[FAIL] 未进入仪式页'); process.exit(1); }
    await m.evaluate(() => {
      if (globalThis.__realNow) Date.now = globalThis.__realNow;
      globalThis.__page = getCurrentPages()[getCurrentPages().length - 1];
    });
    const phase = () => m.evaluate(() => (globalThis.__page && globalThis.__page.director ? globalThis.__page.director.phase : 'no-director'));
    const gl = await page.$('#gl');
    if (!gl) { console.log('[FAIL] #gl 未找到'); process.exit(1); }

    await gl.touchstart({ touches: [{ identifier: 0, x: 180, y: 300, clientX: 180, clientY: 300 }], changedTouches: [{ identifier: 0 }], timeStamp: 0 });
    await gl.touchend({ touches: [], changedTouches: [{ identifier: 0 }], timeStamp: 60 });
    await sleep(500);
    console.log('[p1]', await phase());
    await gl.touchstart({ touches: [{ identifier: 0, x: 180, y: 400, clientX: 180, clientY: 400 }], changedTouches: [{ identifier: 0 }], timeStamp: 1000 });
    await sleep(60);
    await gl.touchmove({ touches: [{ identifier: 0, x: 181, y: 340, clientX: 181, clientY: 340 }], changedTouches: [{ identifier: 0 }], timeStamp: 1060 });
    await sleep(70);
    await gl.touchmove({ touches: [{ identifier: 0, x: 182, y: 200, clientX: 182, clientY: 200 }], changedTouches: [{ identifier: 0 }], timeStamp: 1130 });
    await sleep(60);
    await gl.touchend({ touches: [], changedTouches: [{ identifier: 0 }], timeStamp: 1180 });
    await sleep(700);
    console.log('[p2]', await phase());
    await gl.touchstart({ touches: [{ identifier: 0, x: 200, y: 300 }], changedTouches: [{ identifier: 0, x: 200, y: 300 }], timeStamp: 2000 });
    await sleep(700);
    await gl.touchend({ touches: [], changedTouches: [{ identifier: 0, x: 200, y: 300 }], timeStamp: 2700 });
    await sleep(500);
    console.log('[p3]', await phase());
    await sleep(1500);

    const probe = await m.evaluate(() => {
      const st = globalThis.__page.stage;
      if (!st) return 'no-stage';
      const out = {};
      for (const name of ['sideStream', 'exhale', 'flame']) {
        const sys = st.fx[name];
        const birth = sys.geo.getAttribute('aBirth').array;
        const life = sys.geo.getAttribute('aLife').array;
        const now = sys.time;   // 单调时钟（Task 6 后 birth/uTime 均取自累加 dt）
        let alive = 0, ever = 0;
        for (let i = 0; i < birth.length; i++) {
          if (birth[i] > -1e5) ever++;
          if (birth[i] > -1e5 && now - birth[i] < life[i]) alive++;
        }
        out[name] = { alive, ever, uTime: +sys.time.toFixed(2), sizeFactor: sys.mat.uniforms.uSizeFactor.value };
      }
      return out;
    });
    console.log('[burning probe]', JSON.stringify(probe, null, 1));

    await gl.touchstart({ touches: [{ identifier: 0, x: 150, y: 350 }], changedTouches: [{ identifier: 0, x: 150, y: 350 }], timeStamp: 4000 });
    await gl.touchmove({ touches: [{ identifier: 0, x: 200, y: 300 }], changedTouches: [{ identifier: 0, x: 200, y: 300 }], timeStamp: 4080 });
    await gl.touchend({ touches: [], changedTouches: [{ identifier: 0, x: 230, y: 180 }], timeStamp: 4180 });
    await sleep(300);
    const exh = await m.evaluate(() => {
      const sys = globalThis.__page.stage.fx.exhale;
      const birth = sys.geo.getAttribute('aBirth').array;
      const life = sys.geo.getAttribute('aLife').array;
      const now = sys.time;
      let alive = 0;
      for (let i = 0; i < birth.length; i++) if (birth[i] > -1e5 && now - birth[i] < life[i]) alive++;
      return { aliveAfterExhale: alive, phase: globalThis.__page.director.phase };
    });
    console.log('[exhale probe]', JSON.stringify(exh));
  } finally {
    try { await m.reLaunch('/pages/index/index'); await sleep(800); } catch (e) { /* 忽略 */ }
    if (snapshot) await m.evaluate((s) => wx.setStorageSync('jiegehuo_save', JSON.parse(s)), snapshot).catch(() => {});
    await m.disconnect();
  }
})().catch((e) => { console.error('AUTOMATOR_FAIL:', e && (e.message || JSON.stringify(e))); process.exit(1); });
