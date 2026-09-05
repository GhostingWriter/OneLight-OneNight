// 打火机特写截图：进仪式页后临时放大 lighter.group 拍特写帧，拍完恢复原取景
const automator = require('miniprogram-automator');

function argToStr(a) {
  try { return typeof a === 'string' ? a : JSON.stringify(a); } catch { return String(a); }
}

(async () => {
  const mp = await automator.connect({ wsEndpoint: 'ws://localhost:9420' });
  const logs = [];
  mp.on('console', (msg) => logs.push({ type: msg.type, text: (msg.args || []).map(argToStr).join(' ') }));

  await mp.reLaunch('/pages/index/index');
  await new Promise((r) => setTimeout(r, 2000));
  await mp.evaluate(() => {
    const d = wx.getStorageSync('jiegehuo_save') || {};
    d.ageConfirmed = true;
    wx.setStorageSync('jiegehuo_save', d);
  });
  let page = await mp.currentPage();
  await page.setData({ ageConfirmed: true, canStart: true }).catch(() => {});
  const btn = await page.$('.main-btn');
  if (btn) await btn.tap();
  await new Promise((r) => setTimeout(r, 5000));
  page = await mp.currentPage();
  console.log('[page]', page.path);

  // 先保存舞台的真实取景；模型尺寸由 stage.ts 集中配置，脚本不再写死旧资产的恢复值。
  const original = await mp.evaluate(() => {
    const pages = getCurrentPages();
    const p = pages[pages.length - 1];
    const g = p.stage.lighter.group;
    return { scale: g.scale.x, pos: g.position.toArray(), rotY: g.rotation.y };
  });

  // 特写：放大打火机组并把相机对准它（只动渲染层实例字段，拍完恢复真实取景）
  await mp.evaluate(() => {
    const pages = getCurrentPages();
    const p = pages[pages.length - 1];
    const st = p.stage;
    if (st && st.lighter) {
      st.lighter.group.scale.setScalar(1.0);
      st.lighter.group.position.set(0.0, -0.62, 3.2);
      st.lighter.group.rotation.y = 0;
    }
  });
  const assetProbe = await mp.evaluate(() => {
    const pages = getCurrentPages();
    const p = pages[pages.length - 1];
    const g = p.stage.lighter.group;
    return {
      name: g.name,
      model: !!g.getObjectByName('node_0'),
      wheel: !!g.getObjectByName('wheel'),
      wick: !!g.getObjectByName('wick'),
    };
  });
  console.log('[asset]', JSON.stringify(assetProbe));
  await new Promise((r) => setTimeout(r, 1200));
  await mp.screenshot({ path: 'docs/screenshots/lighter-closeup.png' });
  console.log('[shot] docs/screenshots/lighter-closeup.png');

  // 恢复
  await mp.evaluate((saved) => {
    const pages = getCurrentPages();
    const p = pages[pages.length - 1];
    const st = p.stage;
    if (st && st.lighter) {
      st.lighter.group.scale.setScalar(saved.scale);
      st.lighter.group.position.fromArray(saved.pos);
      st.lighter.group.rotation.y = saved.rotY;
    }
  }, original);
  await new Promise((r) => setTimeout(r, 1200));
  await mp.screenshot({ path: 'docs/screenshots/lighter-ritual-default.png' });
  console.log('[shot] docs/screenshots/lighter-ritual-default.png');
  const errs = logs.filter((l) => l.type === 'error' || l.type === 'exception');
  console.log('[errs]', errs.length, errs.slice(0, 4).map((e) => (e.text || '').slice(0, 150)));
  await mp.disconnect();
})().catch((e) => { console.error('CLOSEUP_FAIL:', e && (e.message || e)); process.exit(1); });
