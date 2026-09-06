// Verify every catalog lighter package plus the ashtray GLB in the real Mini Program runtime.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const automator = require('miniprogram-automator');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const outputDir = path.join(__dirname, '..', 'docs', 'screenshots', 'model-runtime');
const catalogIds = ['lighter1', 'lighter2', 'lighter3', 'lighter4', 'brass'];
const requestedIds = process.argv.slice(2);
const ids = requestedIds.length ? requestedIds : catalogIds;
for (const id of ids) assert.ok(catalogIds.includes(id), 'unknown model id: ' + id);

(async () => {
  fs.mkdirSync(outputDir, { recursive: true });
  const miniProgram = await automator.connect({ wsEndpoint: 'ws://localhost:9420' });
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
    const catalog = (await page.data()).lighters;
    assert.deepEqual(catalog.map((item) => item.id), catalogIds);
    assert.ok(catalog.every((item) => item.poster.endsWith('.webp')));
    await miniProgram.screenshot({ path: path.join(outputDir, 'catalog.png') });

    for (const id of ids) {
      await page.callMethod('applyFocus', id);
      let focus = (await page.data()).focus;
      if (!focus.selected) {
        // In DEV_UNLIMITED_SMOKING mode the domain method intentionally grants
        // the model without tickets, while the production-facing button stays
        // disabled. Call the domain-backed page method directly in that case.
        if (focus.actionDisabled) await page.callMethod('chooseLighter', id);
        else await page.callMethod('primaryAction');
        await page.callMethod('refresh');
        await sleep(350);
        focus = (await page.data()).focus;
        assert.equal(focus.selected, true, id + ' was not selected');
      }

      await miniProgram.reLaunch('/pkg-ritual/ritual/ritual?cigId=baiqiao');
      await sleep(5200);
      page = await miniProgram.currentPage();
      const data = await page.data();
      const assets = await page.callMethod('debugAssets');
      const hotspots = await page.callMethod('debugHotspots');
      assert.equal(data.phase, 'PICK');
      assert.equal(assets.lighter, 'lighterReplica', id + ' used procedural fallback');
      assert.equal(assets.ashtray, 'ashtrayReplica', 'ashtray used procedural fallback');
      assert.ok(hotspots.some((item) => item.id === 'wheel'));
      assert.ok(hotspots.some((item) => item.id === 'wick'));
      assert.ok(hotspots.some((item) => item.id === 'ashtray'));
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
