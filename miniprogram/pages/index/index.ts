// 今日页：配额/烟票总览 + 仪式入口
import { ensureSettled, store } from '../../src/game/context';
import { preloadSfx, setSoundOn } from '../../src/game/audio';
import { cigById, lighterById, SCENES } from '../../src/domain/catalog';

Page({
  data: {
    quotaLeft: 1, tickets: 0, streak: 0, buttCount: 0,
    activeCigName: '', activeLighterName: '', canStart: true,
    soundOn: true, openingCopy: SCENES[0].openingCopy,
  },

  async onShow() {
    preloadSfx();
    const d = await ensureSettled();
    this.setData({
      quotaLeft: d.quota.dayUsed ? 0 : 1,
      tickets: d.quota.tickets,
      streak: d.quota.restraintStreak,
      buttCount: d.ashtray.length,
      activeCigName: cigById(d.inventory.activeCigId).name,
      activeLighterName: lighterById(d.inventory.activeLighterId).name,
      soundOn: d.settings.soundOn,
      canStart: !d.quota.dayUsed,
    });
    setSoundOn(d.settings.soundOn);
  },

  async startRitual() {
    if (!this.data.canStart) return;
    const d = await ensureSettled();
    wx.navigateTo({ url: `/pages/ritual/ritual?cigId=${d.inventory.activeCigId}` });
  },

  goAshtray() { wx.navigateTo({ url: '/pages/ashtray/ashtray' }); },
  goLocker() { wx.navigateTo({ url: '/pages/locker/locker' }); },
  async toggleSound() {
    const d = await store.mutate((x) => ({ ...x, settings: { ...x.settings, soundOn: !x.settings.soundOn } }));
    setSoundOn(d.settings.soundOn);
    this.setData({ soundOn: d.settings.soundOn });
  },
});
