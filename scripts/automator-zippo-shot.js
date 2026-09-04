// zippo 重构目验脚本：刷票买黄铜信使并换上 → 进仪式页 → 闭盖/开盖/点火三张截图 + 控制台错误收集
// 前置: cli.bat auto --project <repo> --auto-port 9420 已执行（仓库根，非 miniprogram/ 子目录）
// 存档最后恢复快照；GameStore 内存缓存的脏状态随下一次真实冷启自然重建
const automator = require('miniprogram-automator');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const argToStr = (a) => { try { return typeof a === 'string' ? a : JSON.stringify(a); } catch (e) { return String(a); } };

(async () => {
  const miniProgram = await automator.connect({ wsEndpoint: 'ws://localhost:9420' });
  const logs = [];
  miniProgram.on('console', (msg) => logs.push({ type: msg.type, text: (msg.args || []).map(argToStr).join(' ') }));
  miniProgram.on('exception', (exc) => logs.push({ type: 'exception', text: (exc && (exc.message || String(exc)) || '') }));

  const snapshot = await miniProgram.evaluate(() => JSON.stringify(wx.getStorageSync('jiegehuo_save') || null));
  try {
    await miniProgram.reLaunch('/pages/index/index');
    await sleep(1500);
    let page = await miniProgram.currentPage();

    // 年龄门（存储 + UI 缓存双写）
    await miniProgram.evaluate(() => {
      const d = wx.getStorageSync('jiegehuo_save') || {};
      d.ageConfirmed = true;
      wx.setStorageSync('jiegehuo_save', d);
    });
    await page.setData({ ageConfirmed: true, canStart: true });

    // —— 刷票：连续跨天每天 +1（settle 只认 gap==1，28h 步进；每次 reLaunch 触发 index onShow 的 ensureSettled）——
    // 时钟快进由全局 Date.now 注入，连续 12 次足够从 0 攒到 7 票买黄铜信使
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
      if (k % 4 === 0 || tickets >= 7) console.log('[farm] day+' + k, 'tickets=', tickets);
      if (tickets >= 7) break;
    }
    if (tickets < 7) { console.log('[FAIL] 刷票不足:', tickets); process.exit(1); }

    // —— 衣柜：买黄铜信使并换上（走真实 UI， mutations 才会进 GameStore 缓存）——
    const swap = await page.$('.fire-swap');
    await swap.tap();
    await sleep(1500);
    page = await miniProgram.currentPage();
    await page.setData({ tab: 'ltr' });
    await sleep(800);
    const cards = await page.$$('.p-card');
    await cards[cards.length - 1].tap();   // LIGHTERS 序：[bluebox, brass]
    await sleep(900);
    let d = await page.data();
    console.log('[locker] 详情:', d.detail && d.detail.id, d.detail && d.detail.actionText, 'tickets=', d.tickets);
    if (d.detail && d.detail.actionText !== '使用中') {
      // 煤油机未拥有时详情只有 1 个 act 按钮（买+换上）；已拥有则 2 个（加油在前）——统一点最后一个
      const acts = await page.$$('.btn-primary.act');
      await acts[acts.length - 1].tap();
      await sleep(900);
    }
    d = await page.data();
    console.log('[locker] 操作后:', d.detail && d.detail.actionText);
    await miniProgram.navigateBack();
    await sleep(1200);
    page = await miniProgram.currentPage();
    const afterName = (await page.data()).activeLighterName;
    console.log('[index] 换后打火机:', afterName);
    if (String(afterName || '').indexOf('黄铜') === -1) { console.log('[FAIL] 未换上黄铜信使'); process.exit(1); }

    // —— 进仪式页（先恢复真实时钟，导演 3 秒火苗计时才准）——
    await miniProgram.evaluate(() => { if (globalThis.__realNow) Date.now = globalThis.__realNow; });
    for (let i = 0; i < 3; i++) {
      const btn = await page.$('.main-btn');
      await btn.tap();
      await sleep(2200);
      page = await miniProgram.currentPage();
      if (page.path === 'pages/ritual/ritual') break;
      console.log('[retry]', i + 1, '未跳转:', page.path);
    }
    if (page.path !== 'pages/ritual/ritual') { console.log('[FAIL] 未进仪式页'); process.exit(1); }
    await sleep(4000);   // 3D 初始化稳定

    await miniProgram.evaluate(() => {
      globalThis.__page = getCurrentPages()[getCurrentPages().length - 1];
    });
    const phase = () => miniProgram.evaluate(() => (globalThis.__page && globalThis.__page.director ? globalThis.__page.director.phase : 'no-director'));
    console.log('[ritual] 初始 phase:', await phase());

    const gl = await page.$('#gl');
    if (!gl) { console.log('[FAIL] 未找到 #gl'); process.exit(1); }

    // 上滑合成（strike 需 dy<-150 且 dt<350ms；实测 tap 不触发 PICK→STRIKE，上滑顺路开盖）
    const swipeUp = async (base) => {
      await gl.touchstart({ touches: [{ identifier: 0, x: 180, y: 400, clientX: 180, clientY: 400 }], changedTouches: [{ identifier: 0 }], timeStamp: base });
      await sleep(60);
      await gl.touchmove({ touches: [{ identifier: 0, x: 181, y: 340, clientX: 181, clientY: 340 }], changedTouches: [{ identifier: 0 }], timeStamp: base + 60 });
      await sleep(70);
      await gl.touchmove({ touches: [{ identifier: 0, x: 182, y: 200, clientX: 182, clientY: 200 }], changedTouches: [{ identifier: 0 }], timeStamp: base + 130 });
      await sleep(60);
      await gl.touchend({ touches: [], changedTouches: [{ identifier: 0 }], timeStamp: base + 190 });
    };

    // [1] 闭盖（PICK）
    await miniProgram.screenshot({ path: 'docs/screenshots/zippo-closed.png' });
    console.log('[shot] zippo-closed.png');

    // [2] 开盖：PICK→STRIKE（盖后仰 + 内胆升起，缓动 ~0.5s）
    await swipeUp(1000);
    await sleep(1300);
    console.log('[phase]', await phase());
    await miniProgram.screenshot({ path: 'docs/screenshots/zippo-open.png' });
    console.log('[shot] zippo-open.png');

    // [3] 点火：STRIKE→LIGHT，带重试（合成手势实测半数落 flick 分支）
    for (let i = 0; i < 4 && (await phase()) !== 'LIGHT'; i++) {
      await swipeUp(3000 + i * 1000);
      await sleep(800);
      console.log('[strike]', i + 1, 'phase=', await phase());
    }
    await sleep(600);
    await miniProgram.screenshot({ path: 'docs/screenshots/zippo-lit.png' });
    console.log('[shot] zippo-lit.png, phase=', await phase());

    const errs = logs.filter((l) => l.type === 'error' || l.type === 'exception');
    console.log('[errors]', errs.length, '条');
    errs.slice(0, 10).forEach((e) => console.log('   [err]', (e.text || '').slice(0, 300)));
  } finally {
    try { await miniProgram.reLaunch('/pages/index/index'); await sleep(800); } catch (e) { /* 忽略 */ }
    if (snapshot) {
      await miniProgram.evaluate((s) => wx.setStorageSync('jiegehuo_save', JSON.parse(s)), snapshot)
        .catch((e) => console.log('[warn] 存档恢复失败:', e.message));
      console.log('[存档已恢复]');
    }
    await miniProgram.disconnect();
    console.log('[DONE]');
  }
})().catch((e) => { console.error('AUTOMATOR_FAIL:', e && (e.message || e)); process.exit(1); });
