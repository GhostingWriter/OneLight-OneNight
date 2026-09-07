// Verify every catalog lighter package plus the ashtray GLB in the real Mini Program runtime.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const automator = require('miniprogram-automator');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const automationPort = process.env.WECHAT_AUTOMATION_PORT || '9420';
const outputDir = path.join(__dirname, '..', 'docs', 'screenshots', 'model-runtime');
const catalogIds = ['lighter1', 'lighter2', 'lighter3', 'lighter4', 'brass', 'engraved'];
const lockerOnly = process.argv.includes('--locker-only');
const requestedIds = process.argv.slice(2).filter((arg) => arg !== '--locker-only');
const ids = requestedIds.length ? requestedIds : catalogIds;
for (const id of ids) assert.ok(catalogIds.includes(id), 'unknown model id: ' + id);

async function waitForRuntime(miniProgram, timeout = 20000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    try {
      const runtime = await miniProgram.evaluate(() => {
        const routePage = getCurrentPages()[getCurrentPages().length - 1];
        if (!routePage || typeof routePage.debugAssets !== 'function') return null;
        return {
          phase: routePage.data.phase,
          assets: routePage.debugAssets(),
          hotspots: routePage.debugHotspots(),
        };
      });
      if (runtime && runtime.assets) return runtime;
    } catch (error) { /* Page may be between bootstrap redirect and ritual. */ }
    await sleep(400);
  }
  throw new Error('timed out waiting for ritual runtime assets');
}

(async () => {
  fs.mkdirSync(outputDir, { recursive: true });
  const miniProgram = await automator.connect({ wsEndpoint: 'ws://localhost:' + automationPort });
  const snapshot = await miniProgram.evaluate(() => wx.getStorageSync('jiegehuo_save') || null);
  const errors = [];
  miniProgram.on('exception', (error) => errors.push(error && (error.message || String(error))));
  miniProgram.on('console', (message) => {
    if (message.type === 'error') errors.push((message.args || []).map(String).join(' '));
  });

  try {
    await miniProgram.reLaunch('/pages/locker/locker?tab=ltr');
    await sleep(1500);
    let page = await miniProgram.currentPage();
    // DevTools 3.17.2 can make the automation Page handle expose the last
    // custom-component data. Read the actual route page from the service layer.
    const catalog = await miniProgram.evaluate(() => {
      const routePage = getCurrentPages()[getCurrentPages().length - 1];
      return routePage.data.lighters;
    });
    assert.deepEqual(catalog.map((item) => item.id), catalogIds);
    assert.ok(catalog.every((item) => item.poster.endsWith('.png')));
    await miniProgram.screenshot({ path: path.join(outputDir, 'catalog.png') });

    for (const id of ids) {
      const focus = await miniProgram.evaluate(async (modelId) => {
        const routePage = getCurrentPages()[getCurrentPages().length - 1];
        await routePage.debugSelectLighter(modelId);
        return routePage.data.focus;
      }, id);
      assert.equal(focus.selected, true, id + ' was not selected');
      await sleep(300);
      await miniProgram.screenshot({ path: path.join(outputDir, 'locker-' + id + '.png') });
      if (lockerOnly) continue;

      await miniProgram.reLaunch('/pkg-ritual/ritual/ritual?cigId=baiqiao');
      await sleep(1200);
      page = await miniProgram.currentPage();
      const runtime = await waitForRuntime(miniProgram);
      const assets = runtime.assets;
      const hotspots = runtime.hotspots;
      assert.equal(runtime.phase, 'PICK');
      assert.equal(assets.lighter, 'lighterReplica', id + ' used procedural fallback');
      assert.equal(assets.ashtray, 'ashtrayReplica', 'ashtray used procedural fallback');
      assert.ok(hotspots.some((item) => item.id === 'wheel'));
      assert.ok(hotspots.some((item) => item.id === 'wick'));
      assert.ok(!hotspots.some((item) => item.id === 'ashtray'), 'hidden PICK ashtray exposed a hotspot');
      console.log('[model]', id, JSON.stringify({ assets, hotspots }));
      await miniProgram.screenshot({ path: path.join(outputDir, id + '.png') });

      await miniProgram.reLaunch('/pages/locker/locker?tab=ltr');
      await sleep(900);
      page = await miniProgram.currentPage();
    }

    assert.deepEqual(errors, []);
    console.log('[DONE] model catalog/runtime validation passed');
  } finally {
    try { await miniProgram.reLaunch('/pages/index/index'); await sleep(500); } catch (error) { /* ignore */ }
    if (snapshot) await miniProgram.evaluate((saved) => wx.setStorageSync('jiegehuo_save', saved), snapshot).catch(() => undefined);
    else await miniProgram.evaluate(() => wx.removeStorageSync('jiegehuo_save')).catch(() => undefined);
    await miniProgram.disconnect();
  }
})().catch((error) => {
  console.error('MODEL_ASSET_VALIDATION_FAIL', error && (error.stack || error.message || error));
  process.exit(1);
});
