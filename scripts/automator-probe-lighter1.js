// 探针：读仪式页星盘合金场景节点的实际 rotation，核对 roll 是否进运行时。
const automator = require('miniprogram-automator');

(async () => {
  const miniProgram = await automator.connect({ wsEndpoint: 'ws://localhost:9420' });
  try {
    await miniProgram.reLaunch('/pkg-ritual/ritual/ritual?cigId=baiqiao');
    await new Promise((r) => setTimeout(r, 5000));
    const dump = await miniProgram.evaluate(() => {
      const page = getCurrentPages()[getCurrentPages().length - 1];
      const group = page && page.stage && page.stage.lighter && page.stage.lighter.group;
      if (!group) return 'no lighter group';
      const walk = (obj, depth) => ({
        name: obj.name, type: obj.type,
        rot: ['x', 'y', 'z'].map((k) => +obj.rotation[k].toFixed(3)),
        pos: ['x', 'y', 'z'].map((k) => +obj.position[k].toFixed(3)),
        scale: +obj.scale.x.toFixed(3),
        children: depth > 0 ? obj.children.filter((c) => c.children || c.type === 'Group').map((c) => walk(c, depth - 1)) : obj.children.length,
      });
      return JSON.stringify(walk(group, 3));
    });
    console.log('[scene]', dump);
  } finally {
    await miniProgram.disconnect();
  }
})().catch((e) => { console.error('PROBE_FAIL', e && e.message); process.exit(1); });
