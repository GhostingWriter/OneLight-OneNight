// 藏品室烟支页：夜航/远山主题盒海报目验。
const path = require('path');
const automator = require('miniprogram-automator');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const outDir = path.join(__dirname, '..', 'docs', 'screenshots', 'poster-check');

(async () => {
  const miniProgram = await automator.connect({ wsEndpoint: 'ws://localhost:9420' });
  try {
    await miniProgram.reLaunch('/pages/locker/locker?tab=cig');
    await sleep(1400);
    const page = await miniProgram.currentPage();
    for (const id of ['yehang', 'yuanshan']) {
      await page.callMethod('applyFocus', id);
      await sleep(450);
      await miniProgram.screenshot({ path: path.join(outDir, 'locker-cig-' + id + '.png') });
    }
  } finally {
    await miniProgram.disconnect();
  }
})().catch((error) => { console.error('CIG_CHECK_FAIL', error && (error.message || error)); process.exit(1); });
