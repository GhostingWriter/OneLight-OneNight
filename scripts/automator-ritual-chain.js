// 仪式链端到端自动验证：合成触摸手势驱动 PICK→STRIKE→LIGHT→SMOKE→STUB→ARCHIVE
// 前置: cli.bat auto --project <repo> --auto-port 9420 已执行
// ws://localhost:9420 为微信开发者工具官方自动化端口（本机调试）
const automator = require('miniprogram-automator');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const argToStr = (a) => { try { return typeof a === 'string' ? a : JSON.stringify(a); } catch { return String(a); } };

async function hintOf(page) {
  const d = await page.data();
  return d.hint;
}

(async () => {
  const miniProgram = await automator.connect({ wsEndpoint: 'ws://localhost:9420' });
  const logs = [];
  miniProgram.on('exception', (exc) => logs.push((exc && (exc.message || String(exc)) || '').slice(0, 200)));

  // 快照存储，结束后恢复，不污染用户真实进度
  const snapshot = await miniProgram.evaluate(() => JSON.stringify(wx.getStorageSync('jiegehuo_save') || null));
  try {
    // 确保年龄已确认 + 配额可用（GameStore 内存缓存老问题：直接冷启，靠 evaluate 写存储后 reLaunch 仍读旧缓存，
    // 故先完整关闭自动化会话期间的新进程不可行 —— 改用 page.setData 推进 UI，资格校验由仪式页 onLoad 真实执行）
    await miniProgram.reLaunch('/pages/index/index');
    await sleep(1500);
    let page = await miniProgram.currentPage();
    await miniProgram.evaluate(() => {
      const d = wx.getStorageSync('jiegehuo_save') || {};
      d.ageConfirmed = true;
      wx.setStorageSync('jiegehuo_save', d);
    });
    await page.setData({ ageConfirmed: true, canStart: true });
    // GameStore 内存缓存可能残留 dayUsed=true（app service 未重启）——快进时钟一天，
    // 让 ensureSettled 走真实跨天结算清掉当日配额（等价用户次日回来），进入仪式页后恢复
    await miniProgram.evaluate(() => {
      const real = Date.now;
      globalThis.__realNow = real;
      Date.now = () => real() + 28 * 3600 * 1000;
    });

    // 冷启后按钮元素可能因重渲染失效：点击后校验跳转，最多重试 3 次
    for (let i = 0; i < 3; i++) {
      const btn2 = await page.$('.main-btn');
      if (!btn2) break;
      await btn2.tap();
      await sleep(2000);
      page = await miniProgram.currentPage();
      if (page.path === 'pkg-ritual/ritual/ritual') break;
      console.log('[retry]', i + 1, '未跳转，当前:', page.path);
    }
    page = await miniProgram.currentPage();
    console.log('[ritual]', page.path, 'hint =', JSON.stringify(await hintOf(page)));
    // 已进入仪式页（onLoad 资格校验已过）：恢复真实时钟，避免导演的 3 秒火苗计时失真
    await miniProgram.evaluate(() => { if (globalThis.__realNow) Date.now = globalThis.__realNow; });

    const gl = await page.$('#gl');
    if (!gl) { console.log('[FAIL] 未找到 #gl canvas'); process.exit(1); }
    const hasTouch = typeof gl.touchstart === 'function';
    console.log('[canvas] 元素命中，触摸 API', hasTouch ? '可用' : '不可用');
    if (!hasTouch) process.exit(1);

    // 让一次性打火机确定性打着（成功率 0.9，Math.random 固定 0.5 < 0.9）
    await miniProgram.evaluate(() => {
      Math.random = () => 0.5;
      globalThis.__page = getCurrentPages()[getCurrentPages().length - 1];
    });
    const phase = () => miniProgram.evaluate(() => (globalThis.__page && globalThis.__page.director ? globalThis.__page.director.phase : 'no-director'));

    // PICK → 上滑拿起打火机并进入 STRIKE（页面层不会把普通 flick 转发给导演）
    await gl.touchstart({ touches: [{ identifier: 0, x: 180, y: 400, clientX: 180, clientY: 400 }], changedTouches: [{ identifier: 0 }], timeStamp: 0 });
    await sleep(60);
    await gl.touchmove({ touches: [{ identifier: 0, x: 181, y: 200, clientX: 181, clientY: 200 }], changedTouches: [{ identifier: 0 }], timeStamp: 60 });
    await sleep(60);
    await gl.touchend({ touches: [], changedTouches: [{ identifier: 0 }], timeStamp: 120 });
    await sleep(400);
    console.log('[STRIKE?]', 'phase=', await phase(), JSON.stringify(await hintOf(page)));

    // STRIKE → 快速上滑搓轮（180ms 内 dy≈-200，陡峭 |dx| 极小）
    await gl.touchstart({ touches: [{ identifier: 0, x: 180, y: 400, clientX: 180, clientY: 400 }], changedTouches: [{ identifier: 0 }], timeStamp: 1000 });
    await sleep(60);
    await gl.touchmove({ touches: [{ identifier: 0, x: 181, y: 340, clientX: 181, clientY: 340 }], changedTouches: [{ identifier: 0 }], timeStamp: 1060 });
    await sleep(70);
    await gl.touchmove({ touches: [{ identifier: 0, x: 182, y: 200, clientX: 182, clientY: 200 }], changedTouches: [{ identifier: 0 }], timeStamp: 1130 });
    await sleep(60);
    await gl.touchend({ touches: [], changedTouches: [{ identifier: 0 }], timeStamp: 1180 });
    await sleep(600);
    console.log('[LIGHT?]', 'phase=', await phase(), JSON.stringify(await hintOf(page)));

    // LIGHT → 按住 600ms 点燃（hold timer 200ms + isStationary）
    await gl.touchstart({ touches: [{ identifier: 0, x: 200, y: 300 }], changedTouches: [{ identifier: 0, x: 200, y: 300 }], timeStamp: 2000 });
    await sleep(700);
    await gl.touchend({ touches: [], changedTouches: [{ identifier: 0, x: 200, y: 300 }], timeStamp: 2700 });
    await sleep(400);
    console.log('[SMOKE?]', JSON.stringify(await hintOf(page)));

    // SMOKE → 按住吸一口
    await gl.touchstart({ touches: [{ identifier: 0, x: 210, y: 320 }], changedTouches: [{ identifier: 0, x: 210, y: 320 }], timeStamp: 3000 });
    await sleep(600);
    await gl.touchend({ touches: [], changedTouches: [{ identifier: 0, x: 210, y: 320 }], timeStamp: 3600 });
    // SMOKE → 滑动吐烟
    await gl.touchstart({ touches: [{ identifier: 0, x: 150, y: 350 }], changedTouches: [{ identifier: 0, x: 150, y: 350 }], timeStamp: 4000 });
    await gl.touchmove({ touches: [{ identifier: 0, x: 200, y: 300 }], changedTouches: [{ identifier: 0, x: 200, y: 300 }], timeStamp: 4080 });
    await gl.touchend({ touches: [], changedTouches: [{ identifier: 0, x: 230, y: 180 }], timeStamp: 4180 });
    await sleep(400);
    console.log('[still SMOKE?]', JSON.stringify(await hintOf(page)));

    // SMOKE → STUB：下滑（dy>120）。clientX/clientY 必带：合成事件缺省坐标被补 0，classify 判 flick 导致 STUB 进不去
    await gl.touchstart({ touches: [{ identifier: 0, x: 200, y: 200, clientX: 200, clientY: 200 }], changedTouches: [{ identifier: 0, x: 200, y: 200, clientX: 200, clientY: 200 }], timeStamp: 5000 });
    await gl.touchmove({ touches: [{ identifier: 0, x: 200, y: 420, clientX: 200, clientY: 420 }], changedTouches: [{ identifier: 0, x: 200, y: 420, clientX: 200, clientY: 420 }], timeStamp: 5100 });
    await gl.touchend({ touches: [], changedTouches: [{ identifier: 0, x: 200, y: 400, clientX: 200, clientY: 400 }], timeStamp: 5150 });
    await sleep(400);
    console.log('[STUB?]', JSON.stringify(await hintOf(page)));

    // STUB → 按住掐灭
    await gl.touchstart({ touches: [{ identifier: 0, x: 200, y: 300, clientX: 200, clientY: 300 }], changedTouches: [{ identifier: 0, x: 200, y: 300, clientX: 200, clientY: 300 }], timeStamp: 6000 });
    await sleep(700);
    await gl.touchend({ touches: [], changedTouches: [{ identifier: 0, x: 200, y: 300, clientX: 200, clientY: 300 }], timeStamp: 6700 });
    await sleep(500);
    console.log('[ARCHIVE?]', JSON.stringify(await hintOf(page)));

    // 等 2.2s 自动返回 + 归档落库
    await sleep(2600);
    page = await miniProgram.currentPage();
    console.log('[back]', page.path);
    const save = await miniProgram.evaluate(() => {
      const d = wx.getStorageSync('jiegehuo_save');
      return JSON.stringify({ dayUsed: d && d.quota.dayUsed, ashtrayLen: d ? d.ashtray.length : -1, entry: d && d.ashtray[d.ashtray.length - 1] });
    });
    console.log('[存档]', save);
    if (page.path === 'pages/index/index') {
      const d = await page.data();
      console.log('[今日页复检]', JSON.stringify({ quotaLeft: d.quotaLeft, buttCount: d.buttCount, canStart: d.canStart }));
    }
    await miniProgram.screenshot({ path: 'docs/screenshots/ritual-chain-after.png' });
    console.log('[DONE] 仪式链自动走查结束');
  } finally {
    // 顺序很重要：先离开仪式页（触发 onUnload 的磨损回写把脏缓存落盘），再恢复测试前存储，
    // 最后断开。后续若再跑，先执行 `cli.bat auto ...` 冷启 app（GameStore 缓存重建）。
    try { await miniProgram.reLaunch('/pages/index/index'); await sleep(800); } catch (e) { /* 忽略 */ }
    if (snapshot) {
      await miniProgram.evaluate((s) => wx.setStorageSync('jiegehuo_save', JSON.parse(s)), snapshot)
        .catch((e) => console.log('[warn] 存档恢复失败:', e.message));
      console.log('[存档已恢复为测试前状态]');
    }
    console.log('[异常收集]', logs.length, '条');
    logs.slice(0, 6).forEach((l) => console.log('   ', l));
    await miniProgram.disconnect();
  }
})().catch((e) => { console.error('AUTOMATOR_FAIL:', e && (e.message || e)); process.exit(1); });
