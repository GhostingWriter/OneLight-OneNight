// 今日页：配额/烟票总览 + 仪式入口
import { ensureSettled, store } from '../../src/game/context';
import { preloadSfx, setSoundOn } from '../../src/game/audio';
import { cigById, lighterById, SCENES } from '../../src/domain/catalog';
import { DEV_UNLIMITED_SMOKING } from '../../src/game/ritualEconomy';
import { PackStage, acquireCanvas } from '../../src/render/packStage';

Page({
  data: {
    quotaLeft: 1, tickets: 0, streak: 0, buttCount: 0,
    activeCigName: '', activeLighterName: '', canStart: true, dayUsed: false,
    soundOn: true, openingCopy: SCENES[0].openingCopy,
    ageConfirmed: true, // 默认 true 避免首帧闪弹；onShow 读档后若为 false 再弹门槛
    statusBarH: 20, filterColor: '#e8d9b8', activeCigId: 'baiqiao', activeLighterId: 'bluebox',
    pack3d: true, // 3D 烟盒舞台；画布/初始化失败降级 CSS 拟物
  },
  packStage: null as PackStage | null,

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
      quotaLeft: DEV_UNLIMITED_SMOKING ? 1 : (d.quota.dayUsed ? 0 : 1),
      tickets: d.quota.tickets,
      streak: d.quota.restraintStreak,
      buttCount: d.ashtray.length,
      activeCigName: activeSpec.name,
      activeCigId: activeSpec.id,
      filterColor: activeSpec.filterColor,
      activeLighterId: d.inventory.activeLighterId,
      activeLighterName: lighterById(d.inventory.activeLighterId).name + (lighterDead ? '（没火了）' : ''),
      soundOn: d.settings.soundOn,
      canStart: (DEV_UNLIMITED_SMOKING || !d.quota.dayUsed) && stockOk && d.ageConfirmed,
      dayUsed: d.quota.dayUsed && !DEV_UNLIMITED_SMOKING,   // 开发放量时 UI 不显示"今日已用"态
      ageConfirmed: d.ageConfirmed,
    });
    setSoundOn(d.settings.soundOn);
    // 3D 烟盒：换规格同步 + 从 onHide 恢复渲染（start 内有运行守卫，幂等）
    if (this.packStage) {
      this.packStage.setSpec(activeSpec);
      this.packStage.start();
    }
  },

  onReady() { this.initPack3d(); },

  async initPack3d() {
    try {
      const c = await acquireCanvas(this, '#packgl');
      if (!this.data.pack3d) return;   // 期间已降级
      this.packStage = new PackStage(c.node, c.width, c.height, cigById(this.data.activeCigId));
      this.packStage.start();
    } catch (e: any) {
      console.error('pack3d init failed:', e && (e.message || String(e)));
      this.setData({ pack3d: false }); // 降级 CSS 拟物烟盒
    }
  },

  onHide() { if (this.packStage) this.packStage.pause(); },

  /** 诊断：读 3D 画布实际渲染分辨率/帧计数（automator callMethod 用） */
  debugPack3d() {
    const s = this.packStage;
    if (!s) return null;
    const dom: any = s.engine.renderer.domElement;
    return {
      cssW: s.sizeW, cssH: s.sizeH,
      bufW: dom.width, bufH: dom.height,
      dpr: s.engine.renderer.getPixelRatio(),
      frames: s.frames,
    };
  },

  onUnload() {
    if (this.packStage) { this.packStage.dispose(); this.packStage = null; }
  },

  async startRitual() {
    if (!this.data.canStart) return;
    const d = await ensureSettled();
    wx.navigateTo({ url: `/pkg-ritual/ritual/ritual?cigId=${d.inventory.activeCigId}` });   // 仪式页在 pkg-ritual 分包（图生3D 资产同包，首页预下载）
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
