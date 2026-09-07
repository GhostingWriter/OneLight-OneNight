import { ensureSettled, store } from '../../src/game/context';
import { preloadSfx, setSoundOn } from '../../src/game/audio';
import { cigById, lighterById, SCENES } from '../../src/domain/catalog';
import { DEV_UNLIMITED_SMOKING } from '../../src/game/ritualEconomy';
import { deriveHomeMode, HomeAction } from '../../src/ui/homeMode';
import { modelBootstrapRoute, posterForLighter } from '../../src/ui/lighterPresentation';
import { posterForCigarette } from '../../src/ui/cigarettePresentation';

const rarityLabel = (r: string) => r === 'epic' ? '史诗' : r === 'rare' ? '稀有' : '日常';

const homeTopInset = (statusBarH: number): number => {
  try {
    const capsule = wx.getMenuButtonBoundingClientRect && wx.getMenuButtonBoundingClientRect();
    if (capsule && capsule.bottom) return Math.max(statusBarH + 8, capsule.bottom + 12);
  } catch (e) { /* Older clients fall back to the status-bar inset. */ }
  return statusBarH + 20;
};

Page({
  data: {
    quotaLeft: 1, tickets: 0, streak: 0, buttCount: 0,
    activeCigName: '', activeLighterName: '', activeCigId: 'baiqiao', activeLighterId: 'lighter1',
    filterColor: '#6b4d92', cigPoster: '/assets/ui/pack-baiqiao.png', lighterPoster: '/assets/ui/lighter1.png',
    cigRarityLabel: '日常', cigStockText: '每日一支',
    soundOn: true, openingCopy: SCENES[0].openingCopy,
    accessReady: false, ageConfirmed: false, statusBarH: 20, homeTopInsetH: 40,
    homeMode: 'ready', primaryAction: 'start' as HomeAction, primaryLabel: '开始今晚', modeCopy: '',
    deskShiftX: 0, deskShiftY: 0, lighterShiftX: 0, lighterShiftY: 0, cigShiftX: 0, cigShiftY: 0,
  },
  deskOrigin: null as { x: number; y: number } | null,
  lastParallaxAt: 0,

  async onShow() {
    const d = await ensureSettled();
    const win = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
    const statusBarH = win.statusBarHeight || 20;
    const cig = cigById(d.inventory.activeCigId);
    const lighter = lighterById(d.inventory.activeLighterId);
    const presentation = deriveHomeMode(d, DEV_UNLIMITED_SMOKING);
    const count = cig.ticketCost === 0 ? '每日一支' : '余 ' + (d.inventory.cigCounts[cig.id] || 0) + ' 支';
    this.setData({
      statusBarH: statusBarH, homeTopInsetH: homeTopInset(statusBarH),
      quotaLeft: DEV_UNLIMITED_SMOKING ? 1 : (d.quota.dayUsed ? 0 : 1),
      tickets: d.quota.tickets, streak: d.quota.restraintStreak, buttCount: d.ashtray.length,
      activeCigName: cig.name, activeCigId: cig.id, filterColor: cig.filterColor, cigPoster: posterForCigarette(cig.id),
      cigRarityLabel: rarityLabel(cig.rarity), cigStockText: count,
      activeLighterId: lighter.id, activeLighterName: lighter.name,
      lighterPoster: posterForLighter(lighter.id),
      soundOn: d.settings.soundOn, accessReady: true, ageConfirmed: d.ageConfirmed,
      homeMode: presentation.mode, primaryAction: presentation.action,
      primaryLabel: presentation.label, modeCopy: presentation.copy,
    });
    if (d.ageConfirmed) {
      preloadSfx();
      setSoundOn(d.settings.soundOn);
    }
  },

  onAgeConfirmed() { this.setData({ accessReady: true, ageConfirmed: true }); (this as any).onShow(); },
  openCollection() { wx.navigateTo({ url: '/pages/locker/locker?tab=cig' }); },
  goLocker(e: any) {
    const tab = e && e.currentTarget && e.currentTarget.dataset ? e.currentTarget.dataset.tab : 'cig';
    wx.navigateTo({ url: '/pages/locker/locker?tab=' + (tab === 'ltr' ? 'ltr' : 'cig') });
  },
  goAshtray() { wx.navigateTo({ url: '/pages/ashtray/ashtray' }); },
  async handlePrimary() {
    const action = this.data.primaryAction as HomeAction;
    if (action === 'ashtray') return this.goAshtray();
    if (action === 'cig-locker') return wx.navigateTo({ url: '/pages/locker/locker?tab=cig' });
    if (action === 'lighter-locker') return wx.navigateTo({ url: '/pages/locker/locker?tab=ltr' });
    const d = await ensureSettled();
    wx.navigateTo({ url: modelBootstrapRoute(d.inventory.activeLighterId, d.inventory.activeCigId) });
  },
  onDeskTouchStart(e: any) {
    const t = e.touches && e.touches[0];
    if (t) this.deskOrigin = { x: t.clientX || t.x || 0, y: t.clientY || t.y || 0 };
  },
  onDeskTouchMove(e: any) {
    const now = Date.now();
    if (!this.deskOrigin || now - this.lastParallaxAt < 48) return;
    const t = e.touches && e.touches[0];
    if (!t) return;
    this.lastParallaxAt = now;
    const dx = Math.max(-10, Math.min(10, (t.clientX || t.x || 0) - this.deskOrigin.x));
    const dy = Math.max(-8, Math.min(8, (t.clientY || t.y || 0) - this.deskOrigin.y));
    this.setData({ deskShiftX: dx * .35, deskShiftY: dy * .22, lighterShiftX: -dx * .45, lighterShiftY: -dy * .3, cigShiftX: dx * .7, cigShiftY: dy * .45 });
  },
  onDeskTouchEnd() {
    this.deskOrigin = null;
    this.setData({ deskShiftX: 0, deskShiftY: 0, lighterShiftX: 0, lighterShiftY: 0, cigShiftX: 0, cigShiftY: 0 });
  },
  async toggleSound() {
    const d = await store.mutate((x) => ({ ...x, settings: { ...x.settings, soundOn: !x.settings.soundOn } }));
    setSoundOn(d.settings.soundOn); this.setData({ soundOn: d.settings.soundOn });
  },
  onShareAppMessage() { return { title: '借个火？就一根。', path: '/pages/index/index', imageUrl: '' }; },
});
