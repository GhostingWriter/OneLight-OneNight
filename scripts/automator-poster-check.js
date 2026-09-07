// 海报改版验证：首页平头烟支 + 直立打火机海报 + 藏品室把玩 tilt。
// 只做展示层覆盖（setData/applyFocus），不动存储。
const fs = require('fs');
const path = require('path');
const automator = require('miniprogram-automator');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const automationPort = process.env.WECHAT_AUTOMATION_PORT || '9420';
const outDir = path.join(__dirname, '..', 'docs', 'screenshots', 'poster-check');
const stringify = (value) => { try { return typeof value === 'string' ? value : JSON.stringify(value); } catch (e) { return String(value); } };

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const miniProgram = await automator.connect({ wsEndpoint: 'ws://localhost:' + automationPort });
  const logs = [];
  miniProgram.on('console', (msg) => logs.push({ type: msg.type, text: (msg.args || []).map(stringify).join(' ') }));
  miniProgram.on('exception', (error) => logs.push({ type: 'exception', text: error && (error.message || String(error)) }));

  try {
    // ---- 首页：平头烟支 + 星盘合金（默认激活）直立海报 ----
    await miniProgram.reLaunch('/pages/index/index');
    await sleep(1600);
    let page = await miniProgram.currentPage();
    await page.setData({ accessReady: true, ageConfirmed: true });
    await page.callMethod('onShow');
    await sleep(900);
    await miniProgram.screenshot({ path: path.join(outDir, 'home-lighter1.png') });

    // 首页展示层切换为铜芯旧火（只 setData，不改激活存储）
    await page.setData({ lighterPoster: '/assets/ui/lighter4.png', activeLighterId: 'lighter4', activeLighterName: '铜芯旧火' });
    await sleep(400);
    await miniProgram.screenshot({ path: path.join(outDir, 'home-lighter4.png') });
    await page.setData({ lighterPoster: '/assets/ui/lighter2.png', activeLighterId: 'lighter2', activeLighterName: '银色经典' });
    await sleep(400);
    await miniProgram.screenshot({ path: path.join(outDir, 'home-lighter2-ref.png') });

    // ---- 藏品室打火机页：六个机位逐一目验 + tilt 把玩 ----
    await miniProgram.reLaunch('/pages/locker/locker?tab=ltr');
    await sleep(1400);
    page = await miniProgram.currentPage();
    const ids = ['lighter1', 'lighter2', 'lighter3', 'lighter4', 'brass', 'engraved'];
    for (const id of ids) {
      await page.callMethod('applyFocus', id);
      await sleep(450);
      await miniProgram.screenshot({ path: path.join(outDir, 'locker-' + id + '.png') });
    }

    // tilt：按住往右下拖，截中途帧，松手后读回正
    const stage = await page.$('.focus-stage');
    if (!stage) throw new Error('focus-stage missing');
    await stage.touchstart({ touches: [{ identifier: 1, clientX: 260, clientY: 380, pageX: 260, pageY: 380 }] });
    await stage.touchmove({ touches: [{ identifier: 1, clientX: 330, clientY: 340, pageX: 330, pageY: 340 }] });
    await sleep(120);
    const tilted = { tiltX: (await page.data()).tiltX, tiltY: (await page.data()).tiltY };
    await miniProgram.screenshot({ path: path.join(outDir, 'locker-tilt.png') });
    await stage.touchend({ touches: [] });
    await sleep(400);
    const settled = { tiltX: (await page.data()).tiltX, tiltY: (await page.data()).tiltY };
    console.log('[tilt]', JSON.stringify({ tilted: tilted, settled: settled }));
    if (tilted.tiltY === 0) throw new Error('tilt did not respond to drag');
    if (settled.tiltX !== 0 || settled.tiltY !== 0) throw new Error('tilt did not spring back');

    const errors = logs.filter((item) => item.type === 'error' || item.type === 'exception');
    console.log('[errors]', errors.length);
    errors.slice(0, 10).forEach((item) => console.log(item.type, item.text));
    if (errors.length) process.exitCode = 1;
  } finally {
    try { await miniProgram.reLaunch('/pages/index/index'); await sleep(300); } catch (e) { /* ignore */ }
    await miniProgram.disconnect();
  }
})().catch((error) => { console.error('POSTER_CHECK_FAIL', error && (error.stack || error.message || error)); process.exit(1); });
