// 今日页：配额/烟票总览 + 仪式入口
import { ensureSettled, store } from '../../src/game/context';
import { preloadSfx, setSoundOn } from '../../src/game/audio';
import { cigById, lighterById, SCENES } from '../../src/domain/catalog';

Page({
  data: {
    quotaLeft: 1, tickets: 0, streak: 0, buttCount: 0,
    activeCigName: '', activeLighterName: '', canStart: true, dayUsed: false,
    soundOn: true, openingCopy: SCENES[0].openingCopy,
    ageConfirmed: true, // 默认 true 避免首帧闪弹；onShow 读档后若为 false 再弹门槛
    statusBarH: 20, filterColor: '#e8d9b8', activeCigId: 'baiqiao', activeLighterId: 'bluebox',
  },

  async onShow() {
    preloadSfx();
    const d = await ensureSettled();
    const win = wx.getWindowInfo();
    this.setData({ statusBarH: win.statusBarHeight || 20 });
    const activeSpec = cigById(d.inventory.activeCigId);
    const stockOk = d.inventory.activeCigId === 'baiqiao' || (d.inventory.cigCounts[d.inventory.activeCigId] || 0) > 0;
    const activeLighter = d.inventory.lighters.find((l) => l.specId === d.inventory.activeLighterId);
    const lighterDead = activeLighter ? (activeLighter.dead || activeLighter.oil <= 0 || activeLighter.flint <= 0) : false;
    this.setData({
      quotaLeft: d.quota.dayUsed ? 0 : 1,
      tickets: d.quota.tickets,
      streak: d.quota.restraintStreak,
      buttCount: d.ashtray.length,
      activeCigName: activeSpec.name,
      activeCigId: activeSpec.id,
      filterColor: activeSpec.filterColor,
      activeLighterId: d.inventory.activeLighterId,
      activeLighterName: lighterById(d.inventory.activeLighterId).name + (lighterDead ? '（没火了）' : ''),
      soundOn: d.settings.soundOn,
      canStart: !d.quota.dayUsed && stockOk && d.ageConfirmed,
      dayUsed: d.quota.dayUsed,
      ageConfirmed: d.ageConfirmed,
    });
    setSoundOn(d.settings.soundOn);
  },

  async startRitual() {
    if (!this.data.canStart) return;
    const d = await ensureSettled();
    wx.navigateTo({ url: `/pages/ritual/ritual?cigId=${d.inventory.activeCigId}` });
  },

  onAgeConfirmed() {
    this.setData({ ageConfirmed: true });
    // 重跑 onShow 重算 canStart（异步，fire-and-forget）
    (this as any).onShow();
  },

  goAshtray() { wx.navigateTo({ url: '/pages/ashtray/ashtray' }); },
  goLocker() { wx.navigateTo({ url: '/pages/locker/locker' }); },
  async toggleSound() {
    const d = await store.mutate((x) => ({ ...x, settings: { ...x.settings, soundOn: !x.settings.soundOn } }));
    setSoundOn(d.settings.soundOn);
    this.setData({ soundOn: d.settings.soundOn });
  },

  onShareAppMessage() {
    return {
      title: '借个火？就一根。',
      path: '/pages/index/index',
      // P0 用 900×500 纯色金句卡（图片可后补：design/assets/share-card.png）
      imageUrl: '',
    };
  },
});
