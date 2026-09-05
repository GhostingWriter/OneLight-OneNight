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

  // 特写：放大打火机组并把相机对准它（只动渲染层实例字段，页面即恢复）
  await mp.evaluate(() => {
    const pages = getCurrentPages();
    const p = pages[pages.length - 1];
    const st = p.stage;
    if (st && st.lighter) {
      st.lighter.group.scale.setScalar(1.0);
      st.lighter.group.position.set(0.0, -0.62, 3.2);
      st.lighter.group.rotation.y = -0.85;
    }
  });
  // 盖子四元数探针：x 分量 0.737=+95°(新) / 0.913=+132°(旧)
  const lidQ = await mp.evaluate(() => {
    const pages = getCurrentPages();
    const p = pages[pages.length - 1];
    let lid;
    p.stage.lighter.group.traverse((o) => { if (o.name === 'lid') lid = o; });
    if (!lid) return 'NO_LID';
    return { q: [lid.quaternion.x, lid.quaternion.y, lid.quaternion.z, lid.quaternion.w].map((v) => +v.toFixed(3)), pos: [lid.position.x, lid.position.y, lid.position.z].map((v) => +v.toFixed(3)) };
  });
  console.log('[lid]', JSON.stringify(lidQ));
  await new Promise((r) => setTimeout(r, 1200));
  await mp.screenshot({ path: 'docs/screenshots/lighter-closeup.png' });
  console.log('[shot] docs/screenshots/lighter-closeup.png');

  // 恢复
  await mp.evaluate(() => {
    const pages = getCurrentPages();
    const p = pages[pages.length - 1];
    const st = p.stage;
    if (st && st.lighter) {
      st.lighter.group.scale.setScalar(0.55);
      st.lighter.group.position.set(0.24, -1.32, 2.6);
      st.lighter.group.rotation.y = 0.6;
    }
  });
  await new Promise((r) => setTimeout(r, 1200));
  await mp.screenshot({ path: 'docs/screenshots/lighter-ritual-default.png' });
  console.log('[shot] docs/screenshots/lighter-ritual-default.png');
  const errs = logs.filter((l) => l.type === 'error' || l.type === 'exception');
  console.log('[errs]', errs.length, errs.slice(0, 4).map((e) => (e.text || '').slice(0, 150)));
  await mp.disconnect();
})().catch((e) => { console.error('CLOSEUP_FAIL:', e && (e.message || e)); process.exit(1); });
