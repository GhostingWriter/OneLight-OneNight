// 可复用自动化截图工具：reLaunch 到指定页 → 等 2.5s → 处理年龄门 → 截图到指定路径
// 用法: node scripts/automator-shot.js /pages/index/index docs/screenshots/ui-revamp/00-before-index.png
// 前置: cli.bat auto --project <repo>/miniprogram --auto-port 9420 已执行
// ws://localhost:9420 为微信开发者工具官方自动化端口（本机调试）
const fs = require('fs');
const path = require('path');
const automator = require('miniprogram-automator');

const TARGET_PAGE = process.argv[2] || '/pages/index/index';
const OUT_PATH = process.argv[3];
if (!OUT_PATH) {
  console.error('用法: node scripts/automator-shot.js <页面路径> <截图输出路径>');
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function argToStr(a) {
  try { return typeof a === 'string' ? a : JSON.stringify(a); } catch { return String(a); }
}

(async () => {
  const miniProgram = await automator.connect({ wsEndpoint: 'ws://localhost:9420' });
  const logs = [];
  miniProgram.on('console', (msg) => logs.push({ type: msg.type, text: (msg.args || []).map(argToStr).join(' ') }));
  miniProgram.on('exception', (exc) => logs.push({ type: 'exception', text: exc && (exc.message || String(exc)) }));

  // reLaunch 到目标页（reLaunch 会销毁旧页面，句柄需重新获取）
  await miniProgram.reLaunch(TARGET_PAGE);
  await sleep(2500);
  let page = await miniProgram.currentPage();
  console.log('[1] 当前页面:', page.path, '(目标:', TARGET_PAGE, ')');

  // 年龄门槛（模式照抄 automator-verify.js：自定义组件内的 button 点不到就走等效存储写入）
  const gate = await page.$('age-gate');
  if (gate) {
    const btn = await gate.$('button');
    if (btn) {
      try {
        await btn.tap();
        console.log('[2] 已点击「我已满 18 岁，继续」');
      } catch (e) {
        // 自定义组件内 button 的合成 tap 在部分工具版本会抛对象异常：降级为存储写入
        console.log('[2] btn.tap() 异常，降级存储写入:', e && (e.message || JSON.stringify(e)));
        await miniProgram.evaluate(() => {
          const d = wx.getStorageSync('jiegehuo_save') || {};
          d.ageConfirmed = true;
          wx.setStorageSync('jiegehuo_save', d);
        });
        await page.setData({ ageConfirmed: true, canStart: true });
      }
      await sleep(1200);
    } else {
      console.log('[2] age-gate 内未找到 button，改用等效存储写入（与确认按钮同为 ageConfirmed=true）');
      await miniProgram.evaluate(() => {
        const d = wx.getStorageSync('jiegehuo_save') || {};
        d.ageConfirmed = true;
        wx.setStorageSync('jiegehuo_save', d);
      });
      // GameStore 是 app 级内存缓存单例，reLaunch 不会重建：直接 setData 推进 UI
      await page.setData({ ageConfirmed: true, canStart: true });
      await sleep(1200);
    }
  } else {
    console.log('[2] 无年龄门（可能已确认过），直接截图');
  }

  // 截图（miniProgram.screenshot 渲染模拟器整体画面，对 3D 画布判读够用）
  const outDir = path.dirname(OUT_PATH);
  if (outDir && !fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
  await miniProgram.screenshot({ path: OUT_PATH });
  await sleep(300);

  // 断言文件已生成且非空
  if (!fs.existsSync(OUT_PATH)) {
    console.error('[FAIL] 截图文件未生成:', OUT_PATH);
    process.exit(1);
  }
  const size = fs.statSync(OUT_PATH).size;
  console.log('[3] 截图:', OUT_PATH, '(', size, 'bytes', size > 30 * 1024 ? ', >30KB 应有内容' : ', 偏小可能全黑，需人工复核', ')');

  const errs = logs.filter((l) => l.type === 'error' || l.type === 'exception');
  console.log('[4] 控制台错误/异常共', errs.length, '条');
  errs.slice(0, 8).forEach((e) => console.log('   [err]', (e.text || '').slice(0, 300)));

  await miniProgram.disconnect();
  console.log('[DONE] 截图完成');
})().catch((e) => { console.error('AUTOMATOR_FAIL:', e && (e.message || e)); process.exit(1); });
