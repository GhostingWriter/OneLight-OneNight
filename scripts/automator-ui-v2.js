// V2 页面结构与截图走查。连接已启动的微信开发者工具自动化端口。
const fs = require('fs');
const path = require('path');
const automator = require('miniprogram-automator');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const automationPort = process.env.WECHAT_AUTOMATION_PORT || '9420';
const outDir = path.join(__dirname, '..', 'docs', 'screenshots', 'ui-v2');
const stringify = (value) => { try { return typeof value === 'string' ? value : JSON.stringify(value); } catch (e) { return String(value); } };

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const miniProgram = await automator.connect({ wsEndpoint: 'ws://localhost:' + automationPort });
  const logs = [];
  miniProgram.on('console', (msg) => logs.push({ type: msg.type, text: (msg.args || []).map(stringify).join(' ') }));
  miniProgram.on('exception', (error) => logs.push({ type: 'exception', text: error && (error.message || String(error)) }));
  const snapshot = await miniProgram.evaluate(() => JSON.stringify(wx.getStorageSync('jiegehuo_save') || null));

  try {
    await miniProgram.reLaunch('/pages/index/index');
    await sleep(1800);
    let page = await miniProgram.currentPage();
    // 强制展示首启分支，再真正点击自定义组件按钮；原存档在 finally 恢复。
    await page.setData({ accessReady: true, ageConfirmed: false });
    await sleep(500);
    console.log('[age-state]', JSON.stringify({ accessReady: (await page.data()).accessReady, ageConfirmed: (await page.data()).ageConfirmed }));
    const gate = await page.$('#age-gate');
    if (!gate) throw new Error('age gate did not render');
    await miniProgram.screenshot({ path: path.join(outDir, 'age-gate.png') });
    const enter = await gate.$('.enter');
    if (!enter) throw new Error('age gate enter button missing');
    await enter.tap();
    await sleep(700);
    if (!(await page.data()).ageConfirmed) throw new Error('age gate did not confirm');
    console.log('[home]', JSON.stringify(await page.data()));
    await miniProgram.screenshot({ path: path.join(outDir, 'home.png') });

    // 纯函数由 Jest 覆盖，这里确认三个不可开始状态都能投到唯一主按钮文案。
    const homeModes = [
      ['quota-used', 'ashtray', '查看今晚烟蒂'],
      ['cig-unavailable', 'cig-locker', '去选一支'],
      ['lighter-unavailable', 'lighter-locker', '去换火 · 加油'],
    ];
    for (const [homeMode, primaryAction, primaryLabel] of homeModes) {
      await page.setData({ homeMode, primaryAction, primaryLabel });
      const dock = await page.$('#home-dock');
      if (!dock || (await dock.data()).primaryLabel !== primaryLabel) throw new Error('home mode did not reach dock: ' + homeMode);
    }
    await page.callMethod('onShow');
    await sleep(300);

    await miniProgram.reLaunch('/pages/locker/locker?tab=cig');
    await sleep(1200);
    page = await miniProgram.currentPage();
    console.log('[locker]', page.path, JSON.stringify({ tab: (await page.data()).tab, focus: (await page.data()).focus && (await page.data()).focus.id }));
    await miniProgram.screenshot({ path: path.join(outDir, 'locker.png') });
    await page.callMethod('applyFocus', 'yehang');
    await sleep(250);
    await miniProgram.screenshot({ path: path.join(outDir, 'locker-cig-yehang.png') });
    const lockerData = await page.data();
    const redeem = lockerData.focus;
    await page.callMethod('applyFocus', 'yuanshan');
    await sleep(250);
    await miniProgram.screenshot({ path: path.join(outDir, 'locker-cig-yuanshan.png') });
    await page.callMethod('applyFocus', 'yehang');
    if (lockerData.tickets >= redeem.ticketCost) {
      if (redeem.actionLabel !== '兑换 · 3 烟票') throw new Error('locker redeem action mismatch: ' + redeem.actionLabel);
      await page.callMethod('primaryAction');
      await sleep(300);
      if ((await page.data()).focus.id !== 'yehang' || !(await page.data()).focus.selected) throw new Error('locker redeem/select failed');
    } else {
      const shortage = redeem.ticketCost - lockerData.tickets;
      if (redeem.actionLabel !== '还差 ' + shortage + ' 张烟票') throw new Error('locker shortage action mismatch: ' + redeem.actionLabel);
    }
    await page.callMethod('switchTab', { currentTarget: { dataset: { tab: 'ltr' } } });
    await page.callMethod('applyFocus', 'brass');
    await sleep(250);
    await miniProgram.screenshot({ path: path.join(outDir, 'locker-lighter-brass.png') });
    const brass = (await page.data()).focus;
    if (!brass.owned && brass.ticketCost > (await page.data()).tickets) {
      if (!brass.actionLabel.includes('还差')) throw new Error('locker shortage reason missing');
    } else if (brass.owned && !['换上这只', '正在使用', '加油并换石'].includes(brass.actionLabel)) {
      throw new Error('locker owned action mismatch: ' + brass.actionLabel);
    }

    await miniProgram.reLaunch('/pages/ashtray/ashtray');
    await sleep(1000);
    page = await miniProgram.currentPage();
    console.log('[ashtray]', page.path, JSON.stringify({ entries: (await page.data()).entries.length }));
    await miniProgram.screenshot({ path: path.join(outDir, 'ashtray.png') });
    const sample = { day: '2026-09-05', ts: 1788590400000, cigId: 'baiqiao', lighterId: 'lighter1', puffs: 3, seconds: 72, sceneId: 'car-rainy-night', endedEarly: true, cigName: '白桥', lighterName: '星盘合金', sceneName: '深夜车内', when: '2026-09-05 · 20:00', time: '20:00', duration: '1分12秒', filterColor: '#6b4d92' };
    await page.setData({ entries: [sample], recent: [sample], groups: [{ day: sample.day, items: [sample] }] });
    await page.callMethod('openEntry', { currentTarget: { dataset: { ts: sample.ts } } });
    if (!(await page.data()).detail || !(await page.data()).detail.endedEarly) throw new Error('ash detail did not open');
    await miniProgram.screenshot({ path: path.join(outDir, 'ashtray-record.png') });
    await page.callMethod('closeDetail');

    await miniProgram.reLaunch('/pkg-ritual/ritual/ritual?cigId=baiqiao');
    await sleep(5000);
    page = await miniProgram.currentPage();
    const ritual = await page.data();
    const spots = await page.callMethod('debugHotspots');
    console.log('[ritual]', page.path, JSON.stringify({ phase: ritual.phase, hint: ritual.hint, spots: spots }));
    await miniProgram.screenshot({ path: path.join(outDir, 'ritual.png') });

    const errors = logs.filter((item) => item.type === 'error' || item.type === 'exception');
    console.log('[errors]', errors.length);
    errors.slice(0, 20).forEach((item) => console.log(item.type, item.text));
    if (errors.length) process.exitCode = 1;
  } finally {
    try { await miniProgram.reLaunch('/pages/index/index'); await sleep(400); } catch (e) { /* ignore */ }
    if (snapshot) await miniProgram.evaluate((saved) => wx.setStorageSync('jiegehuo_save', JSON.parse(saved)), snapshot).catch(() => undefined);
    await miniProgram.disconnect();
  }
})().catch((error) => { console.error('UI_V2_AUTOMATOR_FAIL', error && (error.stack || error.message || error)); process.exit(1); });
