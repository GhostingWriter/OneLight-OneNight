// 运行时装配诊断：直读 lighter.group 及各契约节点的世界包围盒/变换，定位错位
// （evaluate 环境无 THREE 全局：手写 16 元素列主序矩阵乘法）
const automator = require('miniprogram-automator');

(async () => {
  const mp = await automator.connect({ wsEndpoint: 'ws://localhost:9420' });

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

  const r = await mp.evaluate(() => {
    const pages = getCurrentPages();
    const p = pages[pages.length - 1];
    const st = p.stage;
    if (!st || !st.lighter) return { fail: 'no stage/lighter' };
    const g = st.lighter.group;
    const out = {
      groupPos: g.position.toArray().map((x) => +x.toFixed(3)),
      groupScale: g.scale.toArray(),
      groupRotY: +g.rotation.y.toFixed(3),
      camPos: st.camera ? st.camera.position.toArray().map((x) => +x.toFixed(2)) : null,
      camAspect: st.camera ? +st.camera.aspect.toFixed(3) : null,
      nodes: {},
    };
    const xform = (m, x, y, z) => {   // 列主序 4x4
      const e = m.elements;
      return [
        e[0] * x + e[4] * y + e[8] * z + e[12],
        e[1] * x + e[5] * y + e[9] * z + e[13],
        e[2] * x + e[6] * y + e[10] * z + e[14],
      ];
    };
    const bbox = (name) => {
      const o = g.getObjectByName(name);
      if (!o) return { missing: true };
      o.updateWorldMatrix(true, true);
      const meshes = [];
      o.traverse((c) => { if (c.isMesh) meshes.push(c); });
      if (!meshes.length) {
        const wp = o.matrixWorld.elements;
        return { empty: true, worldPos: [wp[12], wp[13], wp[14]].map((x) => +x.toFixed(3)) };
      }
      const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
      meshes.forEach((m) => {
        const pos = m.geometry.attributes.position;
        for (let i = 0; i < pos.count; i += 5) {   // 采样 1/5 顶点
          const w = xform(m.matrixWorld, pos.getX(i), pos.getY(i), pos.getZ(i));
          for (let k = 0; k < 3; k++) {
            if (w[k] < mn[k]) mn[k] = w[k];
            if (w[k] > mx[k]) mx[k] = w[k];
          }
        }
      });
      return {
        min: mn.map((x) => +x.toFixed(3)), max: mx.map((x) => +x.toFixed(3)),
        localPos: o.position.toArray().map((x) => +x.toFixed(3)),
        localRotZ: +o.rotation.z.toFixed(3),
      };
    };
    ['body', 'lid', 'insert', 'wheelMesh', 'wheel', 'wick'].forEach((n) => { out.nodes[n] = bbox(n); });
    return out;
  });
  console.log(JSON.stringify(r, null, 1));
  await mp.disconnect();
})().catch((e) => { console.error('DIAG_FAIL:', e && (e.message || e)); process.exit(1); });
