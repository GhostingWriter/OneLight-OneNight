// 测试档直接改数据：抹平配额字段 + 发测试票，开发期用（区别于刷票/真实购买流程）
// 用法: node scripts/dev-seed-save.js [票数=99]
// 注意：GameStore 内存缓存只在 app service 冷启时读 storage——本脚本写完后必须
//   cli.bat quit → cli.bat auto --project <仓库根> --auto-port 9420 冷启才生效。
const automator = require('miniprogram-automator');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ticketsWanted = Number(process.argv[2]) || 99;

(async () => {
  const miniProgram = await automator.connect({ wsEndpoint: 'ws://localhost:9420' });
  try {
    // 真实时钟写入：currentDay 对齐真实今天（凌晨 4 点分界，同 domain/quota.smokingDay），
    // 修掉刷票把 currentDay 推进未来导致的"永不再结算"
    await miniProgram.evaluate((want) => {
      const d = wx.getStorageSync('jiegehuo_save') || {};
      const pad = (n) => (n < 10 ? '0' + n : '' + n);
      const t = new Date(Date.now() - 4 * 3600 * 1000);
      const today = t.getFullYear() + '-' + pad(t.getMonth() + 1) + '-' + pad(t.getDate());
      d.version = 1;
      d.ageConfirmed = true;
      d.quota = { currentDay: today, dayUsed: false, tickets: want, restraintStreak: 0 };
      wx.setStorageSync('jiegehuo_save', d);
      return JSON.stringify({ today: today, tickets: want, active: d.inventory && d.inventory.activeLighterId });
    }, ticketsWanted).then((r) => console.log('[seed] 写入:', r));

    await miniProgram.disconnect();
  } catch (e) {
    console.error('seed 写入失败:', e && (e.message || e));
    process.exit(1);
  }
  console.log('[next] 请冷启 app service: cli.bat quit → cli.bat auto --project <仓库根> --auto-port 9420');
  process.exit(0);
})();
