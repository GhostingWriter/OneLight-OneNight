import { Engine, acquireWebglCanvas } from '../../src/render/engine';
import { RitualStage } from '../../src/render/stage';
import { Director, DirectorFinish, RitualAction, StagePhase } from '../../src/game/director';
import { isStationary, TouchSample } from '../../src/game/gesture';
import { accumulatedTurn, hitTestHotspot, pointInHotspot, RitualHotspot, RitualHotspotId } from '../../src/game/ritualInput';
import { sfx, preloadSfx, unloadSfx } from '../../src/game/audio';
import { ensureSettled, store } from '../../src/game/context';
import { consumeQuotaForRitual, DEV_UNLIMITED_SMOKING } from '../../src/game/ritualEconomy';
import { cigById, lighterById, SCENES } from '../../src/domain/catalog';
import { newLighter } from '../../src/domain/lighter';
import { disposeSharedSpriteTexture } from '../../src/render/particleCore';
import { modelBootstrapRoute } from '../../src/ui/lighterPresentation';

const PHASE_UI: Record<StagePhase, { label: string; eyebrow: string; primary: string; target: RitualHotspotId | '' }> = {
  PICK: { label: '备火', eyebrow: 'TOUCH THE OBJECT', primary: '拿起打火机', target: 'lighter' },
  STRIKE: { label: '搓火', eyebrow: 'SWIPE THE WHEEL', primary: '搓出火来', target: 'wheel' },
  LIGHT: { label: '点烟', eyebrow: 'BRING PAPER TO FLAME', primary: '靠近并点燃', target: 'cigarette' },
  SMOKE: { label: '吸一口', eyebrow: 'HOLD · RELEASE · BREATHE', primary: '按住吸一口', target: 'cigarette' },
  STUB: { label: '掐灭', eyebrow: 'TURN IN THE ASHTRAY', primary: '按住掐灭', target: 'ashtray' },
  ARCHIVE: { label: '熄灯', eyebrow: 'THE LIGHT IS OUT', primary: '', target: '' },
};
const coord = (a: any, b: any) => (a === undefined || a === null ? b : a);
const pointOf = (e: any, changed = false) => {
  const list = changed ? e.changedTouches : e.touches;
  const p = list && list[0] ? list[0] : (e.changedTouches && e.changedTouches[0]);
  return p ? { x: coord(p.x, p.clientX), y: coord(p.y, p.clientY) } : null;
};

Page({
  data: {
    hint: '', metaText: '', phaseLabel: '', phase: 'PICK' as StagePhase,
    smoking: false, burnPct: 0, puffs: 0, ashPct: 0, statusBarH: 20,
    guideEyebrow: PHASE_UI.PICK.eyebrow, primaryLabel: PHASE_UI.PICK.primary,
    guideOpen: true, moreOpen: false,
    showHotspot: false, hotspotX: 0, hotspotY: 0, hotspotSize: 0,
    summary: null as any, exitConfirm: false,
  },
  engine: null as Engine | null,
  stage: null as RitualStage | null,
  director: null as Director | null,
  samples: [] as TouchSample[], hotspots: [] as RitualHotspot[],
  viewportW: 0, viewportH: 0, sceneId: SCENES[0].id, pendingCigId: 'baiqiao',
  allowed: false, consumed: false, destroyed: false, archiving: false, exitAfterArchive: false,
  cigSpec: null as any, lighterSpec: null as any,
  holdTimer: null as any, lightTimer: null as any, fallbackTimer: null as any,
  holding: false, fallbackHolding: false, suppressFallbackTap: false,
  ignitionHolding: false,
  touchActive: false, touchTarget: '' as RitualHotspotId | '', touchPhase: 'PICK' as StagePhase,
  lightContactAt: 0, hudAcc: 0, consumePromise: null as Promise<boolean> | null,
  loadPromise: null as Promise<void> | null,

  onLoad(query: any) {
    const win = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
    this.setData({ statusBarH: win.statusBarHeight || 20, metaText: SCENES[0].openingCopy });
    this.loadPromise = this.prepareAccess(query);
  },

  async prepareAccess(query: any) {
    const save = await ensureSettled();
    const cigId = (query.cigId as string) || save.inventory.activeCigId;
    // Direct/deep links also pass through the selected model package once.
    // Its page can only execute after the package (including assets/lighter.glb)
    // has finished downloading on a physical device.
    if (query.modelReady !== save.inventory.activeLighterId) {
      wx.redirectTo({ url: modelBootstrapRoute(save.inventory.activeLighterId, cigId) });
      return;
    }
    const allowed = DEV_UNLIMITED_SMOKING ? true : (cigId === 'baiqiao' ? !save.quota.dayUsed : (save.inventory.cigCounts[cigId] || 0) > 0);
    if (!allowed) {
      wx.showToast({ title: cigId === 'baiqiao' ? '今天的额度用完了' : '库存里没有这支烟', icon: 'none' });
      setTimeout(() => wx.navigateBack(), 800);
      return;
    }
    this.pendingCigId = cigId;
    this.allowed = true;
  },

  onPhase(phase: StagePhase, stage: RitualStage, lighterSpec: any) {
    sfx.phase(phase);
    stage.setPhasePose(phase);
    if (lighterSpec.kind === 'kerosene') {
      if (phase === 'STRIKE') { stage.lighter.setLidOpen(true); sfx.lighterOpen(); }
      if (phase === 'ARCHIVE') stage.lighter.setLidOpen(false);
    }
    if (phase === 'SMOKE' && !this.consumePromise) this.consumePromise = this.consumeOnLight();
    const ui = PHASE_UI[phase];
    this.setData({ phase: phase, phaseLabel: ui.label, guideEyebrow: ui.eyebrow, primaryLabel: ui.primary, smoking: phase === 'SMOKE', moreOpen: false });
    setTimeout(() => { if (!this.destroyed) this.syncHotspots(ui.target); }, 300);
  },

  async onReady() {
    try {
      await this.initReady();
    } catch (error: any) {
      console.error('ritual v2 init failed:', error && (error.message || String(error)), error && error.stack ? error.stack : '');
      this.setData({ hint: '画面没有点亮，请返回后重试' });
    }
  },

  async initReady() {
    if (this.loadPromise) await this.loadPromise;
    if (!this.allowed || this.director) return;
    preloadSfx();
    const save = await ensureSettled();
    if (this.destroyed) return;
    const cigSpec = cigById(this.pendingCigId);
    const lighterSpec = lighterById(save.inventory.activeLighterId);
    this.cigSpec = cigSpec; this.lighterSpec = lighterSpec;
    const initialLighter = save.inventory.lighters.find((l) => l.specId === save.inventory.activeLighterId) || newLighter(lighterSpec);
    const canvas = await acquireWebglCanvas(this, '#gl');
    if (this.destroyed) return;
    const win = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
    const viewportW = win.windowWidth;
    const viewportH = win.windowHeight;
    const engine = new Engine(canvas, viewportW, viewportH);
    engine.setupQualityPipeline(1.0);
    const tier = engine.pickFullscreenQuality();
    engine.applyBufferScale(tier.dpr, tier.ssaa);
    const stage = await RitualStage.create(engine.scene, engine.camera, cigSpec, lighterSpec);
    stage.fx.setSizeFactor(viewportH * .5);
    this.viewportW = viewportW; this.viewportH = viewportH;
    const director = new Director({
      cigSpec: cigSpec, lighterSpec: lighterSpec, initialLighter: initialLighter,
      onHint: (text) => this.setData({ hint: text }),
      onPhase: (phase) => this.onPhase(phase, stage, lighterSpec),
      onFinish: (result) => this.archive(result),
    });
    this.engine = engine; this.stage = stage; this.director = director;
    this.syncHotspots('lighter');

    engine.start((dt, t) => {
      director.frame(dt);
      stage.cig.update(director.cig, director.inhaling, t);
      stage.updateCamera(dt, t, director.inhaling);
      if (director.lighterLit) stage.fx.emitFlame(stage.lighter.wickWorld(), dt);
      if (director.cig.phase === 'burning' || director.cig.phase === 'inhaling') stage.fx.emitSideStream(stage.cig.smokeTipWorld(), dt);
      const glow = (director.cig.phase === 'burning' || director.cig.phase === 'inhaling') ? (director.inhaling ? 1.4 : .5) : 0;
      stage.update(dt, t, glow, director.lighterLit);
      this.hudAcc += dt;
      if (this.hudAcc >= .5) {
        this.hudAcc = 0;
        const cig = director.cig;
        this.setData({ burnPct: Math.min(100, Math.round(cig.burn * 100)), puffs: cig.puffs, ashPct: Math.min(100, Math.round(cig.ashSegments / (cigSpec.ashSegments || 1) * 100)) });
      }
    }, () => {
      engine.applyBufferScale(tier.dpr, 1); stage.fx.setPower(.5); stage.fx.setSizeFactor(viewportH * .5);
    });
  },

  syncHotspots(target?: RitualHotspotId | '') {
    if (!this.stage || !this.viewportW || !this.viewportH) return;
    this.hotspots = this.stage.projectHotspots(this.viewportW, this.viewportH);
    const id = target === undefined ? PHASE_UI[this.data.phase as StagePhase].target : target;
    const spot = this.hotspots.find((item) => item.id === id);
    this.setData(spot ? { showHotspot: true, hotspotX: spot.x, hotspotY: spot.y, hotspotSize: spot.radius * 2 } : { showHotspot: false });
  },
  debugHotspots() { if (this.stage) this.hotspots = this.stage.projectHotspots(this.viewportW, this.viewportH); return this.hotspots; },
  debugAssets() { return this.stage ? this.stage.debugAssets() : null; },

  dispatch(action: RitualAction) { return this.director ? this.director.onAction(action) : { accepted: false }; },
  onTouchStart(e: any) {
    if (!this.director || !this.stage || this.data.summary || this.data.exitConfirm) return;
    const p = pointOf(e); if (!p) return;
    this.touchActive = true; this.holding = false; this.touchPhase = this.director.phase;
    this.samples = [{ x: p.x, y: p.y, t: Date.now() }];
    this.hotspots = this.stage.projectHotspots(this.viewportW, this.viewportH);
    const allowed: Record<StagePhase, RitualHotspotId[]> = { PICK: ['lighter'], STRIKE: ['wheel'], LIGHT: ['cigarette','ember'], SMOKE: ['cigarette','ember','ashtray'], STUB: ['ashtray'], ARCHIVE: [] };
    const hit = hitTestHotspot(this.hotspots, p.x, p.y, allowed[this.touchPhase]);
    this.touchTarget = hit ? hit.id : '';
    clearTimeout(this.holdTimer); clearTimeout(this.lightTimer);
    if (this.touchPhase === 'LIGHT' && (this.touchTarget === 'cigarette' || this.touchTarget === 'ember')) this.dispatch({ type: 'lightStart' });
    if (this.touchPhase === 'SMOKE' && (this.touchTarget === 'cigarette' || this.touchTarget === 'ember')) {
      this.holdTimer = setTimeout(() => {
        if (!this.touchActive || !isStationary(this.samples, 180)) return;
        this.holding = true; sfx.inhale(); this.dispatch({ type: 'inhaleStart' });
      }, 220);
    }
  },
  onTouchMove(e: any) {
    if (!this.touchActive) return;
    const p = pointOf(e); if (!p) return;
    this.samples.push({ x: p.x, y: p.y, t: Date.now() });
    if (this.touchPhase === 'LIGHT' && (this.touchTarget === 'cigarette' || this.touchTarget === 'ember')) {
      const wick = this.hotspots.find((item) => item.id === 'wick') || null;
      if (pointInHotspot(wick, p.x, p.y, 1.55)) {
        if (!this.lightContactAt) {
          this.lightContactAt = Date.now();
          this.setData({ hint: '稳住，等火焰贴上烟纸' });
          this.lightTimer = setTimeout(() => { if (this.touchActive) this.commitLight(); }, 450);
        }
      } else {
        this.lightContactAt = 0; clearTimeout(this.lightTimer);
      }
    }
    if (this.samples.length > 1 && !isStationary(this.samples, 0)) clearTimeout(this.holdTimer);
  },
  onTouchEnd(e: any) {
    if (!this.touchActive || !this.director || !this.stage) return;
    this.touchActive = false; clearTimeout(this.holdTimer); clearTimeout(this.lightTimer);
    const p = pointOf(e, true) || (this.samples.length ? this.samples[this.samples.length - 1] : null);
    if (p) this.samples.push({ x: p.x, y: p.y, t: Date.now() });
    if (this.holding) {
      this.holding = false; this.dispatch({ type: 'inhaleEnd' }); sfx.exhaleSoft();
      if (!this.ignitionHolding) this.stage.fx.emitExhale(this.stage.exhaleOrigin, RitualStage.swipeToDir(0, -1), this.cigSpec, .7);
      this.ignitionHolding = false;
      return;
    }
    const first = this.samples[0], last = this.samples[this.samples.length - 1] || first;
    const dx = last.x - first.x, dy = last.y - first.y, dist = Math.sqrt(dx * dx + dy * dy);
    if (this.touchPhase === 'PICK' && this.touchTarget === 'lighter' && (dist < 24 || dy < -38)) this.dispatch({ type: 'pickLighter' });
    else if (this.touchPhase === 'STRIKE' && this.touchTarget === 'wheel' && dy < -55 && Date.now() - first.t < 520) this.performStrike();
    else if (this.touchPhase === 'LIGHT' && this.director.phase === 'LIGHT') this.setData({ hint: '从烟身拖向火苗，并停住半秒' });
    else if (this.touchPhase === 'SMOKE') {
      const tray = this.hotspots.find((item) => item.id === 'ashtray') || null;
      if ((this.touchTarget === 'cigarette' || this.touchTarget === 'ember') && pointInHotspot(tray, last.x, last.y, 1.15)) this.dispatch({ type: 'beginStub' });
      else if ((this.touchTarget === 'cigarette' || this.touchTarget === 'ember') && dist < 18) this.performFlick();
      else if (dist > 30) this.performExhale(dx, dy);
    } else if (this.touchPhase === 'STUB' && this.touchTarget === 'ashtray') {
      const tray = this.hotspots.find((item) => item.id === 'ashtray');
      const turn = tray ? accumulatedTurn(this.samples, tray) : 0;
      this.dispatch({ type: 'stubTurn', radians: turn });
      if (turn >= Math.PI) this.dispatch({ type: 'stubCommit' }); else this.setData({ hint: '沿烟灰缸捻过半圈' });
    }
    this.touchTarget = ''; this.lightContactAt = 0;
  },

  commitLight() {
    if (!this.director || this.director.phase !== 'LIGHT') return;
    this.holding = true; this.ignitionHolding = true; sfx.inhale(); this.dispatch({ type: 'lightCommit' });
  },
  performStrike() {
    if (!this.director || !this.stage || this.director.phase !== 'STRIKE') return;
    this.stage.lighter.onStrike(); sfx.wheel();
    this.dispatch({ type: 'strike' });
    if (this.director.phase === 'STRIKE') this.stage.fx.emitSparks(this.stage.lighter.wheelWorld());
  },
  performFlick() {
    if (!this.stage) return;
    const result = this.dispatch({ type: 'flickAsh' });
    if (!result.accepted) return;
    this.stage.fx.emitAshFall(this.stage.cig.emberTipWorld(), Math.max(1, result.ashDropped || 0)); sfx.ashFall();
  },
  performExhale(dx: number, dy: number) {
    if (!this.stage || !this.cigSpec) return;
    this.dispatch({ type: 'exhale', dx: dx, dy: dy });
    this.stage.fx.emitExhale(this.stage.exhaleOrigin, RitualStage.swipeToDir(dx, dy), this.cigSpec, 1); sfx.exhale();
  },

  toggleGuide() { this.setData({ guideOpen: !this.data.guideOpen }); },
  toggleMore() { this.setData({ moreOpen: !this.data.moreOpen }); },
  onFallbackStart() {
    this.suppressFallbackTap = false; clearTimeout(this.fallbackTimer);
    if (!this.director) return;
    if (this.director.phase === 'SMOKE') {
      this.fallbackTimer = setTimeout(() => { this.fallbackHolding = true; this.suppressFallbackTap = true; sfx.inhale(); this.dispatch({ type: 'inhaleStart' }); }, 220);
    } else if (this.director.phase === 'STUB') {
      this.fallbackTimer = setTimeout(() => {
        this.fallbackHolding = true; this.suppressFallbackTap = true;
        this.dispatch({ type: 'stubTurn', radians: Math.PI });
        this.dispatch({ type: 'stubCommit' });
      }, 500);
    }
  },
  onFallbackEnd() {
    clearTimeout(this.fallbackTimer);
    if (this.fallbackHolding && this.director && this.director.phase === 'SMOKE') {
      this.dispatch({ type: 'inhaleEnd' }); sfx.exhaleSoft();
      if (this.stage) this.stage.fx.emitExhale(this.stage.exhaleOrigin, RitualStage.swipeToDir(0, -1), this.cigSpec, .7);
    }
    this.fallbackHolding = false;
  },
  onFallbackTap() {
    if (this.suppressFallbackTap || !this.director) { this.suppressFallbackTap = false; return; }
    if (this.director.phase === 'PICK') this.dispatch({ type: 'pickLighter' });
    else if (this.director.phase === 'STRIKE') this.performStrike();
    else if (this.director.phase === 'LIGHT') this.commitLight();
  },
  fallbackFlick() { this.performFlick(); },
  fallbackRing() { this.performExhale(30, -100); },
  fallbackStub() { this.dispatch({ type: 'beginStub' }); },

  async consumeOnLight(): Promise<boolean> {
    const ok = await consumeQuotaForRitual(this.pendingCigId);
    if (ok) this.consumed = true;
    else { wx.showToast({ title: '额度不足', icon: 'none' }); wx.navigateBack(); }
    return ok;
  },
  async persistLighterWear() {
    const director = this.director; if (!director) return;
    const wear = director.lighter;
    await store.mutate((x) => ({ ...x, inventory: { ...x.inventory, lighters: x.inventory.lighters.map((l) => l.specId === wear.specId ? wear : l) } }));
  },
  async archive(result: DirectorFinish) {
    if (this.archiving) return;
    this.archiving = true;
    const consumed = this.consumePromise ? await this.consumePromise : this.consumed;
    if (!consumed) { this.archiving = false; return; }
    sfx.stub();
    await this.persistLighterWear();
    await store.mutate((d) => ({
      ...d,
      ashtray: [...d.ashtray, { day: d.quota.currentDay, ts: Date.now(), cigId: this.pendingCigId, lighterId: d.inventory.activeLighterId, puffs: result.cig.puffs, seconds: result.seconds, sceneId: this.sceneId, endedEarly: result.endedEarly }],
    }));
    if (this.destroyed) return;
    if (this.exitAfterArchive) { wx.navigateBack(); return; }
    this.setData({ summary: { puffs: result.cig.puffs, duration: result.seconds >= 60 ? Math.floor(result.seconds / 60) + '分' + result.seconds % 60 + '秒' : result.seconds + '秒', burnPct: Math.round(result.cig.burn * 100), endedEarly: result.endedEarly }, showHotspot: false, guideOpen: false });
  },

  requestExit() {
    if (!this.director) return wx.navigateBack();
    if (this.data.summary || this.director.phase === 'ARCHIVE') return this.returnHome();
    if (this.director.phase === 'SMOKE' || this.director.phase === 'STUB') this.setData({ exitConfirm: true });
    else this.persistLighterWear().then(() => wx.navigateBack());
  },
  cancelExit() { this.setData({ exitConfirm: false }); },
  confirmExit() {
    this.setData({ exitConfirm: false }); this.exitAfterArchive = true;
    if (this.director && !this.director.finishEarly()) wx.navigateBack();
  },
  returnHome() { wx.navigateBack(); },

  onUnload() {
    if (this.director && !this.archiving && (this.director.phase === 'SMOKE' || this.director.phase === 'STUB')) {
      this.exitAfterArchive = true; this.director.finishEarly();
    }
    this.destroyed = true;
    clearTimeout(this.holdTimer); clearTimeout(this.lightTimer); clearTimeout(this.fallbackTimer);
    this.persistLighterWear();
    if (this.engine) this.engine.stop();
    if (this.stage) this.stage.dispose();
    disposeSharedSpriteTexture();
    if (this.engine) this.engine.dispose();
    unloadSfx();
  },
});
