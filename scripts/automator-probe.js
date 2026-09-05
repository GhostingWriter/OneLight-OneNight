// 无交互探针：连接后收集 console/exception，定位 index 页初始化异常（Engine/WechatPlatform/GLTF 相关）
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
  await new Promise((r) => setTimeout(r, 12000));
  try {
    const page = await miniProgram.currentPage();
    console.log('[page]', page && page.path);
    const data = await page.data();
    console.log('[data.ageConfirmed]', data.ageConfirmed, '[canStart]', data.canStart);
  } catch (e) {
    console.log('[page-query-fail]', e && (e.message || e));
  }
  console.log('--- logs', logs.length, '---');
  logs.forEach((l) => console.log(l.type, '|', (l.text || '').slice(0, 260)));
  await miniProgram.disconnect();
})().catch((e) => { console.error('PROBE_FAIL:', e && (e.message || e)); process.exit(1); });
