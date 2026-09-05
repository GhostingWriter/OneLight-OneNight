// 带错误信息提取的探针：patch console.error 把 Error.message 转字符串再打印
const automator = require('miniprogram-automator');

function argToStr(a) {
  try { return typeof a === 'string' ? a : JSON.stringify(a); } catch { return String(a); }
}

(async () => {
  const miniProgram = await automator.connect({ wsEndpoint: 'ws://localhost:9420' });
  const logs = [];
  miniProgram.on('console', (msg) => logs.push({ type: msg.type, text: (msg.args || []).map(argToStr).join(' ') }));
  miniProgram.on('exception', (exc) => logs.push({ type: 'exception', text: exc && (exc.message || String(exc)) + ' ||stack|| ' + (exc && exc.stack ? String(exc.stack).slice(0, 400) : '') }));

  // app 级 console.error 补丁：Error 对象转 message+stack 字符串（automator 序列化丢信息）
  await miniProgram.evaluate(() => {
    const oe = console.error;
    console.error = function () {
      const parts = [];
      for (let i = 0; i < arguments.length; i++) {
        const x = arguments[i];
        try { parts.push(x && x.message ? (x.message + ' @@ ' + String(x.stack || '').slice(0, 500)) : x); }
        catch (e) { parts.push('[unserializable]'); }
      }
      oe.apply(console, parts);
    };
  });

  await miniProgram.reLaunch('/pages/index/index');
  await new Promise((r) => setTimeout(r, 10000));
  console.log('--- logs', logs.length, '---');
  logs.forEach((l) => console.log(l.type, '|', (l.text || '').slice(0, 500)));
  await miniProgram.disconnect();
})().catch((e) => { console.error('PROBE_FAIL:', e && (e.message || e)); process.exit(1); });
