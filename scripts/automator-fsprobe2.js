// 单读精探：fs 读取 GLB 的返回值真实类型/长度/magic（跨 realm instanceof 检验）
const automator = require('miniprogram-automator');

(async () => {
  const mp = await automator.connect({ wsEndpoint: 'ws://localhost:9420' });
  const r = await mp.evaluate(() => new Promise((resolve) => {
    wx.getFileSystemManager().readFile({
      filePath: 'pkg-ritual/assets/lighter-open.glb',
      success: (d) => {
        const b = d.data;
        const out = {
          hasData: b !== undefined && b !== null,
          toStringTag: Object.prototype.toString.call(b),
          byteLength: b && b.byteLength,
          instanceOfAB: b instanceof ArrayBuffer,
          head: '',
        };
        try {
          const u8 = new Uint8Array(b, 0, 4);
          out.head = String.fromCharCode(u8[0], u8[1], u8[2], u8[3]);
        } catch (e) { out.headErr = e && e.message; }
        resolve(out);
      },
      fail: (e) => resolve({ fail: e && e.errMsg }),
    });
  }));
  console.log(JSON.stringify(r, null, 1));
  await mp.disconnect();
})().catch((e) => { console.error('FAIL:', e && (e.message || e)); process.exit(1); });
