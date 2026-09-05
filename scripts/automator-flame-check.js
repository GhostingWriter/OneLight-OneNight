// 打火交互专项检查：扫描资产下 STRIKE 火星 / LIGHT 火苗的锚点是否正确
// （wick=烟囱口、wheel=左壁火石轮，均为 lighterModel.ts 常量推导的锚点，本脚本目验+数值双核对）
const automator = require('miniprogram-automator');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const mp = await automator.connect({ wsEndpoint: 'ws://localhost:9420' });
  const logs = [];
  mp.on('console', (m) => logs.push({ type: m.type, text: (m.args || []).map(String).join(' ') }));

  await mp.reLaunch('/pages/index/index');
  await sleep(2000);
  let page = await mp.currentPage();
  await mp.evaluate(() => {
    const d = wx.getStorageSync('jiegehuo_save') || {};
    d.ageConfirmed = true;
    wx.setStorageSync('jiegehuo_save', d);
    Math.random = () => 0.5;
    globalThis.__page = null;
  });
  await page.setData({ ageConfirmed: true, canStart: true }).catch(() => {});
  const btn = await page.$('.main-btn');
  await btn.tap();
  await sleep(5000);
  page = await mp.currentPage();
  console.log('[page]', page.path);
  if (page.path !== 'pkg-ritual/ritual/ritual') process.exit(1);

  // 抓 [2d] getContext 噪声的调用栈（console.error 通道，包装后重入仪式页触发）
  await mp.evaluate(() => {
    const oe = console.error;
    globalThis.__oe = oe;
    console.error = function () {
      const parts = [];
      for (let i = 0; i < arguments.length; i++) parts.push(String(arguments[i]));
      if (parts.join(' ').indexOf('2d') !== -1) {
        oe.call(console, '[2d-stack]', new Error().stack);
      }
      oe.apply(console, arguments);
    };
  });

  // 绑定页面实例引用 + 打火机特写取景（含烟囱口上方火苗区，方便看火苗/火星细节）
  await mp.evaluate(() => {
    const p = getCurrentPages()[getCurrentPages().length - 1];
    globalThis.__page = p;
    const st = p.stage;
    st.lighter.group.scale.setScalar(1.2);
    st.lighter.group.position.set(0, -0.78, 2.9);
    st.lighter.group.rotation.y = 0.9;
  });
  await sleep(800);

  const phase = () => mp.evaluate(() => (globalThis.__page && globalThis.__page.director ? globalThis.__page.director.phase : 'no-director'));
  const gl = await page.$('#gl');

  // PICK → 轻点进 STRIKE
  await gl.touchstart({ touches: [{ identifier: 0, x: 180, y: 300, clientX: 180, clientY: 300 }], changedTouches: [{ identifier: 0 }], timeStamp: 0 });
  await gl.touchend({ touches: [], changedTouches: [{ identifier: 0 }], timeStamp: 60 });
  await sleep(500);
  console.log('[phase]', await phase());

  // STRIKE：快速上滑（带重试，最多 4 次；火星在 touchend 时发射，抓帧放发射后 300ms）
  for (let i = 0; i < 4; i++) {
    await gl.touchstart({ touches: [{ identifier: 0, x: 180, y: 400, clientX: 180, clientY: 400 }], changedTouches: [{ identifier: 0 }], timeStamp: Date.now() });
    await sleep(60);
    await gl.touchmove({ touches: [{ identifier: 0, x: 181, y: 340, clientX: 181, clientY: 340 }], changedTouches: [{ identifier: 0 }], timeStamp: Date.now() });
    await sleep(70);
    await gl.touchmove({ touches: [{ identifier: 0, x: 182, y: 200, clientX: 182, clientY: 200 }], changedTouches: [{ identifier: 0 }], timeStamp: Date.now() });
    await sleep(50);
    await gl.touchend({ touches: [], changedTouches: [{ identifier: 0 }], timeStamp: Date.now() });
    await sleep(300);
    // 火星存活窗口内抓帧
    await mp.screenshot({ path: 'docs/screenshots/lighter-sparks-' + i + '.png' });
    await sleep(400);
    const ph = await phase();
    console.log('[strike', i + 1, ']', ph);
    if (ph === 'LIGHT') break;
  }

  // LIGHT：火苗已点燃，等粒子长出后抓帧
  await sleep(600);
  await mp.screenshot({ path: 'docs/screenshots/lighter-flame.png' });

  // 数值核对：wick/wheel 锚点世界坐标（wickWorld/wheelWorld 共享 scratch 向量，必须立即拷贝）
  const anchors = await mp.evaluate(() => {
    const st = globalThis.__page.stage;
    const d = globalThis.__page.director;
    const w = st.lighter.wickWorld();
    const wv = [w.x, w.y, w.z].map((x) => +x.toFixed(3));
    const k = st.lighter.wheelWorld();
    const kv = [k.x, k.y, k.z].map((x) => +x.toFixed(3));
    return {
      phase: d.phase, lighterLit: d.lighterLit,
      wick: wv, wheel: kv,
      groupPos: st.lighter.group.position.toArray().map((x) => +x.toFixed(2)),
    };
  });
  console.log('[anchors]', JSON.stringify(anchors));

  const errs = logs.filter((l) => l.type === 'error' || l.type === 'exception');
  console.log('[errs]', errs.length, errs.slice(0, 3).map((e) => (e.text || '').slice(0, 120)));
  await mp.disconnect();
})().catch((e) => { console.error('FLAME_CHECK_FAIL:', e && (e.message || e)); process.exit(1); });
