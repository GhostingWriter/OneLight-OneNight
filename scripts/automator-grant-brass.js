// 开发档一次性发放黄铜信使：刷票 → 衣柜真实购买+换上 → 不恢复存档（区别于 automator-zippo-shot）
// 用途：新档/回滚后的档想直接看 zippo 3D 与 CSS 卡时跑一次。前置同其他 automator 脚本。
const automator = require('miniprogram-automator');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const miniProgram = await automator.connect({ wsEndpoint: 'ws://localhost:9420' });
  try {
    await miniProgram.reLaunch('/pages/index/index');
    await sleep(1500);
    let page = await miniProgram.currentPage();
    await miniProgram.evaluate(() => {
      const d = wx.getStorageSync('jiegehuo_save') || {};
      d.ageConfirmed = true;
      wx.setStorageSync('jiegehuo_save', d);
    });
    await page.setData({ ageConfirmed: true, canStart: true });

    // 刷票：连续跨天每天 +1（gap==1 才发，28h 步进 reLaunch 走 onShow 结算）
    let tickets = 0;
    for (let k = 1; k <= 14; k++) {
      await miniProgram.evaluate((dayOff) => {
        const real = globalThis.__realNow || Date.now;
        globalThis.__realNow = real;
        Date.now = () => real() + dayOff * 24 * 3600 * 1000;
      }, k);
      await miniProgram.reLaunch('/pages/index/index');
      await sleep(1300);
      page = await miniProgram.currentPage();
      await page.setData({ ageConfirmed: true, canStart: true });
      tickets = (await page.data()).tickets;
      if (tickets >= 7) break;
    }
    console.log('[farm] tickets =', tickets);
    if (tickets < 7) { console.log('[FAIL] 刷票不足'); process.exit(1); }

    // 衣柜购买 + 换上（真实 UI 流程，变更才会进 GameStore 缓存）
    const swap = await page.$('.fire-swap');
    await swap.tap();
    await sleep(1500);
    page = await miniProgram.currentPage();
    await page.setData({ tab: 'ltr' });
    await sleep(800);
    const cards = await page.$$('.p-card');
    await cards[cards.length - 1].tap();
    await sleep(900);
    const acts = await page.$$('.btn-primary.act');
    await acts[acts.length - 1].tap();
    await sleep(1000);
    await miniProgram.navigateBack();
    await sleep(1200);
    page = await miniProgram.currentPage();
    const name = (await page.data()).activeLighterName;
    console.log('[equip] activeLighterName =', name);
    if (String(name || '').indexOf('黄铜') === -1) { console.log('[FAIL] 未换上'); process.exit(1); }

    // 恢复真实时钟 + 落一份当前存档（mutate 链已写，这里只是保险）
    await miniProgram.evaluate(() => { if (globalThis.__realNow) Date.now = globalThis.__realNow; });

    // [截图 1] 首页取火卡（CSS 拟物新配色）
    await miniProgram.screenshot({ path: 'docs/screenshots/zippo-css-card.png' });
    console.log('[shot] zippo-css-card.png');

    // [截图 2] 仪式页 3D 闭盖态
    for (let i = 0; i < 3; i++) {
      const btn = await page.$('.main-btn');
      await btn.tap();
      await sleep(2200);
      page = await miniProgram.currentPage();
      if (page.path === 'pages/ritual/ritual') break;
    }
    if (page.path !== 'pages/ritual/ritual') { console.log('[FAIL] 未进仪式页'); process.exit(1); }
    await sleep(4000);
    await miniProgram.screenshot({ path: 'docs/screenshots/zippo-ritual-live.png' });
    console.log('[shot] zippo-ritual-live.png');
    console.log('[DONE] 黄铜信使已购入并激活（存档保留）');
  } finally {
    await miniProgram.disconnect();
  }
})().catch((e) => { console.error('FAIL:', e && (e.message || e)); process.exit(1); });
