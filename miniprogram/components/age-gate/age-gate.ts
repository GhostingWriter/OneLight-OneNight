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
    refuse() { wx.exitMiniProgram?.(); },
  },
});
