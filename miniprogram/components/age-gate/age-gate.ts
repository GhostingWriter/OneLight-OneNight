// 年龄门槛：首启一次性确认，结果写档
Component({
  options: { styleIsolation: 'apply-shared' },   // 应用 app.wxss 共享样式（btn-primary 等）
  properties: { show: { type: Boolean, value: false } },
  methods: {
    async confirm() {
      const { store } = require('../../src/game/context') as typeof import('../../src/game/context');
      await store.mutate((d) => ({ ...d, ageConfirmed: true }));
      this.triggerEvent('confirmed');
    },
    refuse() {
      // 可选链 ?. 是 ES2020 语法，IDE 编译产物不降级，真机 JS 引擎报 SyntaxError —— 全项目禁用（下同）
      if (wx.exitMiniProgram) wx.exitMiniProgram();
    },
  },
});
