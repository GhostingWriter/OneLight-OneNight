// 打火交互专项检查：lighter.glb 下 STRIKE 火星 / LIGHT 火苗的锚点是否正确
// （源模型是一体网格，wheel / wick 是 lighterModel.ts 按整体包围盒设置的特效锚点）
const automator = require('miniprogram-automator');
const targetLighterId = process.argv[2] || '';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const mp = await automator.connect({ wsEndpoint: 'ws://localhost:9420' });
  const snapshot = await mp.evaluate(() => wx.getStorageSync('jiegehuo_save') || null);
  const logs = [];
  mp.on('console', (m) => logs.push({ type: m.type, text: (m.args || []).map(String).join(' ') }));

  let page;
  if (targetLighterId) {
    // Use the page's automation-only domain selector so the in-memory store and
    // persisted save agree; mutating wx storage alone leaves GameStore.cache stale.
    await mp.reLaunch('/pages/locker/locker?tab=ltr');
    await sleep(1200);
    await mp.evaluate(async (modelId) => {
      const routePage = getCurrentPages()[getCurrentPages().length - 1];
      await routePage.debugSelectLighter(modelId);
    }, targetLighterId);
    console.log('[select-done]', targetLighterId);
    await mp.reLaunch('/pkg-ritual/ritual/ritual?cigId=baiqiao');
  } else {
    await mp.reLaunch('/pages/index/index');
    await sleep(2000);
    page = await mp.currentPage();
    await mp.evaluate(() => {
      const d = wx.getStorageSync('jiegehuo_save') || {};
      d.ageConfirmed = true;
      wx.setStorageSync('jiegehuo_save', d);
    });
    await page.setData({ ageConfirmed: true, canStart: true }).catch(() => {});
    const btn = await page.$('.main-btn');
    await btn.tap();
  }
  await sleep(5000);
  page = await mp.currentPage();
  await mp.evaluate(() => { Math.random = () => 0.5; globalThis.__page = null; });
  const route = await mp.evaluate(() => getCurrentPages()[getCurrentPages().length - 1].route);
  console.log('[page]', route);
  if (route !== 'pkg-ritual/ritual/ritual') process.exit(1);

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
    st.lighter.group.rotation.y = 0;
  });
  await sleep(800);

  const phase = () => mp.evaluate(() => (globalThis.__page && globalThis.__page.director ? globalThis.__page.director.phase : 'no-director'));
  // Use the page's accessibility fallback for state changes. The close-up camera
  // above deliberately moves the model, so stale hard-coded touch coordinates
  // no longer describe the projected lighter/wheel hotspots.
  await mp.evaluate(() => globalThis.__page.onFallbackTap());
  await sleep(500);
  console.log('[phase]', await phase());

  // STRIKE：备用交互与手势共用 performStrike，因此仍覆盖真实火星/点火链路。
  for (let i = 0; i < 4; i++) {
    const strikeState = await mp.evaluate(() => {
      const p = globalThis.__page;
      p.performStrike();
      return {
        phase: p.director.phase,
        lit: p.director.lighterLit,
        lighter: p.director.lighter,
        spec: p.lighterSpec && { id: p.lighterSpec.id, kind: p.lighterSpec.kind },
      };
    });
    const ph = strikeState.phase;
    console.log('[strike', i + 1, ']', ph, JSON.stringify(strikeState));
    if (ph === 'LIGHT') break;
    await sleep(150);
    // Only failed strikes stay in STRIKE and expose the short spark burst.
    await mp.screenshot({ path: 'docs/screenshots/lighter-' + (targetLighterId || 'active') + '-sparks-' + i + '.png' });
    await sleep(150);
  }

  if (await phase() !== 'LIGHT') throw new Error('lighter never reached LIGHT');
  // LIGHT：火苗已点燃，给连续焰面一个短暂淡入时间。
  await sleep(350);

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
  if (anchors.phase !== 'LIGHT' || !anchors.lighterLit) throw new Error('runtime flame was not lit');
  await mp.screenshot({ path: 'docs/screenshots/lighter-' + (targetLighterId || 'active') + '-flame.png' });

  const errs = logs.filter((l) => l.type === 'error' || l.type === 'exception');
  console.log('[errs]', errs.length, errs.slice(0, 3).map((e) => (e.text || '').slice(0, 120)));
  if (snapshot) await mp.evaluate((saved) => wx.setStorageSync('jiegehuo_save', saved), snapshot);
  else await mp.evaluate(() => wx.removeStorageSync('jiegehuo_save'));
  await mp.disconnect();
})().catch((e) => { console.error('FLAME_CHECK_FAIL:', e && (e.message || e)); process.exit(1); });
