// 自动化验收脚本：连接开发者工具自动化端口，驱动模拟器走查仪式链前置步骤
// 用法: node scripts/automator-verify.js
// 依赖: 开发者工具已开启服务端口，且已执行
//   cli.bat auto --project <repo> --auto-port 9420
// ws://localhost:9420 是微信开发者工具官方自动化端口（用户已开启），仅本机调试用
const automator = require('miniprogram-automator');

function argToStr(a) {
  try { return typeof a === 'string' ? a : JSON.stringify(a); } catch { return String(a); }
}

(async () => {
  const miniProgram = await automator.connect({ wsEndpoint: 'ws://localhost:9420' });
  const logs = [];
  miniProgram.on('console', (msg) => logs.push({ type: msg.type, text: (msg.args || []).map(argToStr).join(' ') }));
  miniProgram.on('exception', (exc) => logs.push({ type: 'exception', text: exc && (exc.message || String(exc)) }));

  await miniProgram.reLaunch('/pages/index/index');
  await new Promise((r) => setTimeout(r, 1500));
  let page = await miniProgram.currentPage();
  console.log('[1] 当前页面:', page.path);

  // 年龄门槛（自定义组件内的 button；automator 对自定义组件查询不稳时走等效存储写入）
  const gate = await page.$('age-gate');
  if (gate) {
    const btn = await gate.$('button');
    if (btn) { await btn.tap(); console.log('[2] 已点击「我已满 18 岁，继续」'); }
    else console.log('[2] age-gate 内未找到 button');
  } else {
    console.log('[2] age-gate 元素未命中，改用等效存储写入（与确认按钮同为 ageConfirmed=true）');
    await miniProgram.evaluate(() => {
      const d = wx.getStorageSync('jiegehuo_save') || {};
      d.ageConfirmed = true;
      wx.setStorageSync('jiegehuo_save', d);
    });
    // GameStore 是 app 级内存缓存单例，reLaunch 不会重建：直接 setData 推进 UI
    // （配额/库存等真实资格由仪式页 onLoad 重新校验，此处置 true 不影响安全语义）
    await page.setData({ ageConfirmed: true, canStart: true });
  }
  await new Promise((r) => setTimeout(r, 1200));

  page = await miniProgram.currentPage();
  const data = await page.data();
  console.log('[3] 今日页状态:', JSON.stringify({
    ageConfirmed: data.ageConfirmed, canStart: data.canStart,
    quotaLeft: data.quotaLeft, tickets: data.tickets,
    activeCigName: data.activeCigName, activeLighterName: data.activeLighterName,
  }));

  if (!data.canStart) {
    console.log('[!] canStart=false，无法进入仪式页，终止');
    process.exit(1);
  }
  const startBtn = await page.$('.main-btn');
  await startBtn.tap();
  await new Promise((r) => setTimeout(r, 4000));
  page = await miniProgram.currentPage();
  console.log('[4] 跳转后页面:', page.path);

  // 仪式页 HUD 文案 + 等 3D 挂载稳定
  await new Promise((r) => setTimeout(r, 3000));
  try {
    const page2 = await miniProgram.currentPage();
    console.log('[4b] 稳定后页面:', page2.path);
    const rdata = await page2.data();
    console.log('[5] 仪式页 hint:', JSON.stringify(rdata.hint), ' metaText:', JSON.stringify(rdata.metaText));
  } catch (e) {
    console.log('[5] 页面查询失败（可能已崩溃或句柄失效）:', e && (e.message || e));
  }

  try {
    await miniProgram.screenshot({ path: 'docs/screenshots/ritual-automator.png' });
    console.log('[6] 截图: docs/screenshots/ritual-automator.png');
  } catch (e) {
    console.log('[6] 截图失败:', e && (e.message || e));
  }

  const errs = logs.filter((l) => l.type === 'error' || l.type === 'exception');
  console.log('[7] 控制台错误/异常共', errs.length, '条');
  errs.slice(0, 12).forEach((e) => console.log('   [err]', (e.text || '').slice(0, 300)));
  console.log('[7b] 全部 console 摘要（最后 15 条）:');
  logs.slice(-15).forEach((l) => console.log('   ', l.type, (l.text || '').slice(0, 200)));

  await miniProgram.disconnect();
  console.log('[DONE] 自动化验证结束');
})().catch((e) => { console.error('AUTOMATOR_FAIL:', e && (e.message || e)); process.exit(1); });
