import { Engine, acquireWebglCanvas } from '../../src/render/engine';
import { RitualStage } from '../../src/render/stage';
import { Director, DirectorFinish, RitualAction, StagePhase } from '../../src/game/director';
import { TouchSample } from '../../src/game/gesture';
import { hitTestHotspot, pointInHotspot, RitualHotspot, RitualHotspotId } from '../../src/game/ritualInput';
import { sfx, preloadSfx, unloadSfx } from '../../src/game/audio';
import { ensureSettled, store } from '../../src/game/context';
import { consumeQuotaForRitual, DEV_UNLIMITED_SMOKING } from '../../src/game/ritualEconomy';
import { cigById, lighterById, SCENES } from '../../src/domain/catalog';
import { newLighter } from '../../src/domain/lighter';
import { disposeSharedSpriteTexture } from '../../src/render/particleCore';
import { modelBootstrapRoute } from '../../src/ui/lighterPresentation';
import { RITUAL_V3_BACKGROUND_DATA_URI } from '../../src/ui/ritualV3Background';

const PHASE_UI: Record<StagePhase, { hint: string; target: RitualHotspotId | '' }> = {
  PICK: { hint: '轻触拿起', target: 'lighter' },
  STRIKE: { hint: '沿火轮上划', target: 'wheel' },
  LIGHT: { hint: '拖近火苗', target: 'cigarette' },
  SMOKE: { hint: '按住 · 松开', target: 'cigarette' },
  STUB: { hint: '按住熄灭', target: 'ashtray' },
  ARCHIVE: { hint: '', target: '' },
};

const coord = (a: any, b: any) => (a === undefined || a === null ? b : a);
const pointOf = (e: any, changed = false) => {
  const list = changed ? e.changedTouches : e.touches;
  const p = list && list[0] ? list[0] : (e.changedTouches && e.changedTouches[0]);
  return p ? { x: coord(p.x, p.clientX), y: coord(p.y, p.clientY) } : null;
};
const distance = (a: { x: number; y: number }, b: { x: number; y: number }) => {
  const dx = b.x - a.x, dy = b.y - a.y;
  return Math.sqrt(dx * dx + dy * dy);
};

type InteractionMode = 'NONE' | 'PICK' | 'STRIKE' | 'LIGHT_DRAG' | 'SMOKE_PENDING' | 'INHALE' | 'END_DRAG' | 'STUB_HOLD';

Page({
  data: {
    statusBarH: 20,
    backgroundSrc: RITUAL_V3_BACKGROUND_DATA_URI,
    opening: true,
    openingCopy: SCENES[0].openingCopy,
    phase: 'PICK' as StagePhase,
    hint: '', showHint: false,
    showEndHint: false,
    helpOpen: false,
    summary: null as any,
    exitConfirm: false,
  },

  engine: null as Engine | null,
  stage: null as RitualStage | null,
  director: null as Director | null,
  samples: [] as TouchSample[],
  hotspots: [] as RitualHotspot[],
  viewportW: 0, viewportH: 0,
  sceneId: SCENES[0].id, pendingCigId: 'baiqiao',
  cigSpec: null as any, lighterSpec: null as any,

  allowed: false, consumed: false, destroyed: false, archiving: false, exitAfterArchive: false,
  consumePromise: null as Promise<boolean> | null,
  loadPromise: null as Promise<void> | null,

  touchActive: false,
  touchTarget: '' as RitualHotspotId | '',
  touchPhase: 'PICK' as StagePhase,
  interactionMode: 'NONE' as InteractionMode,
  strikeTriggered: false,
  lightContact: false,
  stubCompleted: false,

  openingTimer: null as any,
  holdTimer: null as any,
  lightTimer: null as any,
  stubTimer: null as any,
  smokePoseTimer: null as any,
  hintTimer: null as any,
  endHintTimer: null as any,

  onLoad(query: any) {
    const win = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
    this.setData({ statusBarH: win.statusBarHeight || 20 });
    this.loadPromise = this.prepareAccess(query);
  },

  async prepareAccess(query: any) {
    const save = await ensureSettled();
    const cigId = (query.cigId as string) || save.inventory.activeCigId;
    if (query.modelReady !== save.inventory.activeLighterId) {
      wx.redirectTo({ url: modelBootstrapRoute(save.inventory.activeLighterId, cigId) });
      return;
    }
    const allowed = DEV_UNLIMITED_SMOKING
      ? true
      : (cigId === 'baiqiao' ? !save.quota.dayUsed : (save.inventory.cigCounts[cigId] || 0) > 0);
    if (!allowed) {
      wx.showToast({ title: cigId === 'baiqiao' ? '今天的额度用完了' : '库存里没有这支烟', icon: 'none' });
      setTimeout(() => wx.navigateBack(), 800);
      return;
    }
    this.pendingCigId = cigId;
    this.allowed = true;
  },

  async onReady() {
    try { await this.initReady(); }
    catch (error: any) {
      console.error('ritual v3 init failed:', error && (error.message || String(error)), error && error.stack ? error.stack : '');
      wx.showToast({ title: '画面没有点亮，请返回后重试', icon: 'none' });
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
    this.cigSpec = cigSpec;
    this.lighterSpec = lighterSpec;
    const initialLighter = save.inventory.lighters.find((l) => l.specId === save.inventory.activeLighterId) || newLighter(lighterSpec);

    const canvas = await acquireWebglCanvas(this, '#gl');
    if (this.destroyed) return;
    const win = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
    const viewportW = win.windowWidth, viewportH = win.windowHeight;
    const engine = new Engine(canvas, viewportW, viewportH);
    engine.setupQualityPipeline(1.00);
    const tier = engine.pickFullscreenQuality();
    engine.applyBufferScale(tier.dpr, tier.ssaa);
    const stage = await RitualStage.create(engine.scene, engine.camera, cigSpec, lighterSpec);
    stage.fx.setSizeFactor(viewportH * .5);
    stage.setOpeningPose();

    this.viewportW = viewportW;
    this.viewportH = viewportH;
    this.engine = engine;
    this.stage = stage;

    const director = new Director({
      cigSpec, lighterSpec, initialLighter,
      onHint: () => {},
      onPhase: (phase) => this.onPhase(phase, stage, lighterSpec),
      onFinish: (result) => this.archive(result),
    });
    this.director = director;

    engine.start((dt, t) => {
      director.frame(dt);
      stage.cig.update(director.cig, director.inhaling, t);
      stage.updateCamera(dt, t, director.inhaling);
      if (director.lighterLit) stage.fx.emitFlame(stage.lighter.wickWorld(), dt);
      if (director.cig.phase === 'burning' || director.cig.phase === 'inhaling') stage.fx.emitSideStream(stage.cig.smokeTipWorld(), dt);
      const glow = (director.cig.phase === 'burning' || director.cig.phase === 'inhaling') ? (director.inhaling ? 1.15 : .40) : 0;
      stage.update(dt, t, glow, director.lighterLit);
    }, () => {
      engine.applyBufferScale(tier.dpr, 1);
      stage.fx.setPower(.5);
      stage.fx.setSizeFactor(viewportH * .5);
    });

    this.openingTimer = setTimeout(() => {
      if (this.destroyed || !this.stage || !this.director) return;
      this.setData({ opening: false });
      this.stage.setPhasePose(this.director.phase);
      this.applyPhaseUi(this.director.phase);
    }, 1150);
  },

  onPhase(phase: StagePhase, stage: RitualStage, lighterSpec: any) {
    sfx.phase(phase);
    if (lighterSpec.kind === 'kerosene') {
      if (phase === 'STRIKE') { stage.lighter.setLidOpen(true); sfx.lighterOpen(); }
      if (phase === 'ARCHIVE') stage.lighter.setLidOpen(false);
    }

    if (phase === 'PICK' && this.data.opening) {
      stage.setOpeningPose();
      return;
    }

    clearTimeout(this.endHintTimer);
    if (phase !== 'SMOKE') this.setData({ showEndHint: false });

    if (phase === 'SMOKE') {
      if (!this.consumePromise) this.consumePromise = this.consumeOnLight();
      this.applyPhaseUi(phase);
      clearTimeout(this.smokePoseTimer);
      this.smokePoseTimer = setTimeout(() => {
        if (!this.destroyed && this.director && this.director.phase === 'SMOKE') stage.setPhasePose('SMOKE');
      }, 260);
      this.endHintTimer = setTimeout(() => {
        if (!this.destroyed && this.director && this.director.phase === 'SMOKE') this.setData({ showEndHint: true });
      }, 3200);
      return;
    }

    stage.setPhasePose(phase);
    this.applyPhaseUi(phase);
  },

  applyPhaseUi(phase: StagePhase) {
    const ui = PHASE_UI[phase];
    this.setData({ phase, helpOpen: false });
    if (ui.hint) this.showTransientHint(ui.hint, phase === 'SMOKE' ? 2100 : 1850);
    else this.setData({ showHint: false });
  },

  showTransientHint(text: string, ms = 1800) {
    clearTimeout(this.hintTimer);
    this.setData({ hint: text, showHint: true });
    this.hintTimer = setTimeout(() => { if (!this.destroyed) this.setData({ showHint: false }); }, ms);
  },

  dispatch(action: RitualAction) {
    return this.director ? this.director.onAction(action) : { accepted: false };
  },

  refreshHotspots() {
    if (!this.stage || !this.viewportW || !this.viewportH) return [] as RitualHotspot[];
    this.hotspots = this.stage.projectHotspots(this.viewportW, this.viewportH);
    return this.hotspots;
  },

  debugHotspots() { return this.refreshHotspots(); },
  debugAssets() { return this.stage ? this.stage.debugAssets() : null; },

  onTouchStart(e: any) {
    if (!this.director || !this.stage || this.data.opening || this.data.summary || this.data.exitConfirm) return;
    const p = pointOf(e); if (!p) return;
    this.touchActive = true;
    this.touchPhase = this.director.phase;
    this.samples = [{ x: p.x, y: p.y, t: Date.now() }];
    this.strikeTriggered = false;
    this.lightContact = false;
    this.stubCompleted = false;
    clearTimeout(this.holdTimer); clearTimeout(this.lightTimer); clearTimeout(this.stubTimer);

    const spots = this.refreshHotspots();
    let allowed: RitualHotspotId[] = [];
    if (this.touchPhase === 'PICK') allowed = ['lighter'];
    else if (this.touchPhase === 'STRIKE') allowed = ['wheel', 'lighter'];
    else if (this.touchPhase === 'LIGHT') allowed = ['cigarette', 'ember'];
    else if (this.touchPhase === 'SMOKE') allowed = ['cigarette', 'ember'];
    else if (this.touchPhase === 'STUB') allowed = ['ashtray', 'cigarette', 'ember'];
    const hit = hitTestHotspot(spots, p.x, p.y, allowed);
    this.touchTarget = hit ? hit.id : '';

    if (this.touchPhase === 'PICK' && this.touchTarget === 'lighter') this.interactionMode = 'PICK';
    else if (this.touchPhase === 'STRIKE' && (this.touchTarget === 'wheel' || this.touchTarget === 'lighter')) this.interactionMode = 'STRIKE';
    else if (this.touchPhase === 'LIGHT' && (this.touchTarget === 'cigarette' || this.touchTarget === 'ember')) {
      this.interactionMode = 'LIGHT_DRAG';
      this.dispatch({ type: 'lightStart' });
      this.stage.beginCigDrag(p.x, p.y);
    } else if (this.touchPhase === 'SMOKE' && (this.touchTarget === 'cigarette' || this.touchTarget === 'ember')) {
      this.interactionMode = 'SMOKE_PENDING';
      this.holdTimer = setTimeout(() => {
        if (!this.touchActive || this.interactionMode !== 'SMOKE_PENDING' || !this.samples.length) return;
        if (distance(this.samples[0], this.samples[this.samples.length - 1]) > 16) return;
        this.interactionMode = 'INHALE';
        this.setData({ showEndHint: false });
        sfx.inhale();
        this.dispatch({ type: 'inhaleStart' });
      }, 260);
    } else if (this.touchPhase === 'STUB' && this.touchTarget) {
      this.interactionMode = 'STUB_HOLD';
      this.stubTimer = setTimeout(() => this.commitStubHold(), 560);
    } else this.interactionMode = 'NONE';
  },

  onTouchMove(e: any) {
    if (!this.touchActive || !this.stage || !this.director) return;
    const p = pointOf(e); if (!p) return;
    this.samples.push({ x: p.x, y: p.y, t: Date.now() });
    const first = this.samples[0];
    const dx = p.x - first.x, dy = p.y - first.y;
    const dist = Math.sqrt(dx * dx + dy * dy);

    if (this.interactionMode === 'STRIKE' && !this.strikeTriggered) {
      this.stage.lighter.setStrikeDrag(dy);
      if (dy < -44 && Date.now() - first.t < 700) {
        this.strikeTriggered = true;
        this.performStrike();
      }
      return;
    }

    if (this.interactionMode === 'LIGHT_DRAG') {
      this.stage.updateCigDrag(p.x, p.y, this.viewportW, this.viewportH, .70);
      const spots = this.refreshHotspots();
      const wick = spots.find((item) => item.id === 'wick') || null;
      const ember = spots.find((item) => item.id === 'ember') || null;
      // Magnetism follows the actual 3D ember, not merely the finger position.
      const near = !!(wick && ember && pointInHotspot(wick, ember.x, ember.y, 1.12));
      if (near && !this.lightContact) {
        this.lightContact = true;
        this.stage.setLightContact(true);
        try { wx.vibrateShort({ type: 'light' } as any); } catch (err) { /* old base library */ }
        clearTimeout(this.lightTimer);
        this.lightTimer = setTimeout(() => {
          if (this.touchActive && this.interactionMode === 'LIGHT_DRAG' && this.lightContact) this.commitLight();
        }, 390);
      } else if (!near && this.lightContact) {
        this.lightContact = false;
        clearTimeout(this.lightTimer);
        this.stage.setLightContact(false);
        this.stage.beginCigDrag(p.x, p.y);
      }
      return;
    }

    if (this.interactionMode === 'SMOKE_PENDING' && dist > 42) {
      clearTimeout(this.holdTimer);
      if (dy > 42 && Math.abs(dy) > Math.abs(dx) * 1.15) {
        this.interactionMode = 'END_DRAG';
        this.setData({ showEndHint: false });
        this.stage.beginCigDrag(first.x, first.y);
      }
    }

    if (this.interactionMode === 'END_DRAG') {
      this.stage.updateCigDrag(p.x, p.y, this.viewportW, this.viewportH, .38);
      this.stage.setStubReveal(Math.max(0, Math.min(1, (dy - 42) / 135)));
    }
  },

  onTouchEnd(e: any) {
    if (!this.touchActive || !this.director || !this.stage) return;
    this.touchActive = false;
    clearTimeout(this.holdTimer); clearTimeout(this.lightTimer); clearTimeout(this.stubTimer);
    const p = pointOf(e, true) || (this.samples.length ? this.samples[this.samples.length - 1] : null);
    if (p) this.samples.push({ x: p.x, y: p.y, t: Date.now() });
    const first = this.samples[0];
    const last = this.samples[this.samples.length - 1] || first;
    const dx = last.x - first.x, dy = last.y - first.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const mode = this.interactionMode as InteractionMode;
    this.interactionMode = 'NONE';

    if (mode === 'PICK' && this.director.phase === 'PICK' && (dist < 28 || dy < -34)) {
      this.dispatch({ type: 'pickLighter' });
    } else if (mode === 'STRIKE') {
      this.stage.lighter.setStrikeDrag(0);
      if (this.director.phase === 'STRIKE' && !this.strikeTriggered && dy < -44 && Date.now() - first.t < 760) this.performStrike();
    } else if (mode === 'LIGHT_DRAG') {
      this.stage.endCigDrag();
      if (this.director.phase === 'LIGHT') {
        this.lightContact = false;
        this.stage.setLightContact(false);
        this.showTransientHint('拖烟头靠近火苗', 1400);
      }
    } else if (mode === 'INHALE') {
      this.dispatch({ type: 'inhaleEnd' });
      sfx.exhaleSoft();
      this.stage.fx.emitExhale(this.stage.exhaleOrigin, RitualStage.swipeToDir(0, -1), this.cigSpec, .68);
      clearTimeout(this.endHintTimer);
      this.endHintTimer = setTimeout(() => {
        if (!this.destroyed && this.director && this.director.phase === 'SMOKE') this.setData({ showEndHint: true });
      }, 900);
    } else if (mode === 'SMOKE_PENDING' && this.director.phase === 'SMOKE' && dist < 18) {
      this.performFlick();
    } else if (mode === 'END_DRAG' && this.director.phase === 'SMOKE') {
      this.stage.endCigDrag();
      const tray = this.refreshHotspots().find((item) => item.id === 'ashtray') || null;
      const inTray = pointInHotspot(tray, last.x, last.y, 1.20);
      if (dy > 115 || inTray) this.dispatch({ type: 'beginStub' });
      else {
        this.stage.setStubReveal(0);
        this.stage.setPhasePose('SMOKE');
        this.setData({ showEndHint: true });
      }
    }

    this.touchTarget = '';
    this.samples = [];
  },

  commitLight() {
    if (!this.director || !this.stage || this.director.phase !== 'LIGHT') return;
    clearTimeout(this.lightTimer);
    this.stage.endCigDrag();
    this.lightContact = false;
    this.dispatch({ type: 'lightCommit' });
  },

  performStrike() {
    if (!this.director || !this.stage || this.director.phase !== 'STRIKE') return;
    this.stage.lighter.onStrike();
    sfx.wheel();
    this.stage.fx.emitSparks(this.stage.lighter.wheelWorld());
    this.dispatch({ type: 'strike' });
  },

  performFlick() {
    if (!this.stage) return;
    const result = this.dispatch({ type: 'flickAsh' });
    if (!result.accepted) return;
    this.stage.fx.emitAshFall(this.stage.cig.emberTipWorld(), Math.max(1, result.ashDropped || 0));
    sfx.ashFall();
  },

  commitStubHold() {
    if (!this.touchActive || !this.director || this.director.phase !== 'STUB' || this.interactionMode !== 'STUB_HOLD') return;
    this.stubCompleted = true;
    this.dispatch({ type: 'stubTurn', radians: Math.PI });
    this.dispatch({ type: 'stubCommit' });
  },

  toggleHelp() { this.setData({ helpOpen: !this.data.helpOpen }); },
  noop() {},
  onFallbackTap() {
    if (!this.director) return;
    if (this.director.phase === 'PICK') this.dispatch({ type: 'pickLighter' });
    else if (this.director.phase === 'STRIKE') this.performStrike();
    else if (this.director.phase === 'LIGHT') this.commitLight();
    else if (this.director.phase === 'SMOKE') {
      sfx.inhale();
      this.dispatch({ type: 'inhaleStart' });
      setTimeout(() => {
        if (!this.director || this.director.phase !== 'SMOKE' || !this.stage) return;
        this.dispatch({ type: 'inhaleEnd' });
        sfx.exhaleSoft();
        this.stage.fx.emitExhale(this.stage.exhaleOrigin, RitualStage.swipeToDir(0, -1), this.cigSpec, .68);
      }, 420);
    } else if (this.director.phase === 'STUB') {
      this.dispatch({ type: 'stubTurn', radians: Math.PI });
      this.dispatch({ type: 'stubCommit' });
    }
  },
  fallbackStub() {
    if (this.director && this.director.phase === 'SMOKE') this.dispatch({ type: 'beginStub' });
  },

  async consumeOnLight(): Promise<boolean> {
    const ok = await consumeQuotaForRitual(this.pendingCigId);
    if (ok) this.consumed = true;
    else { wx.showToast({ title: '额度不足', icon: 'none' }); wx.navigateBack(); }
    return ok;
  },

  async persistLighterWear() {
    const director = this.director; if (!director) return;
    const wear = director.lighter;
    await store.mutate((x) => ({
      ...x,
      inventory: {
        ...x.inventory,
        lighters: x.inventory.lighters.map((l) => l.specId === wear.specId ? wear : l),
      },
    }));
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
      ashtray: [...d.ashtray, {
        day: d.quota.currentDay,
        ts: Date.now(),
        cigId: this.pendingCigId,
        lighterId: d.inventory.activeLighterId,
        puffs: result.cig.puffs,
        seconds: result.seconds,
        sceneId: this.sceneId,
        endedEarly: result.endedEarly,
      }],
    }));
    if (this.destroyed) return;
    if (this.exitAfterArchive) { wx.navigateBack(); return; }
    this.setData({
      summary: {
        puffs: result.cig.puffs,
        duration: result.seconds >= 60 ? Math.floor(result.seconds / 60) + '分' + result.seconds % 60 + '秒' : result.seconds + '秒',
        burnPct: Math.round(result.cig.burn * 100),
        endedEarly: result.endedEarly,
      },
      helpOpen: false,
      showEndHint: false,
      showHint: false,
    });
  },

  requestExit() {
    if (!this.director) return wx.navigateBack();
    if (this.data.summary || this.director.phase === 'ARCHIVE') return this.returnHome();
    if (this.director.phase === 'SMOKE' || this.director.phase === 'STUB') this.setData({ exitConfirm: true });
    else this.persistLighterWear().then(() => wx.navigateBack());
  },
  cancelExit() { this.setData({ exitConfirm: false }); },
  confirmExit() {
    this.setData({ exitConfirm: false });
    this.exitAfterArchive = true;
    if (this.director && !this.director.finishEarly()) wx.navigateBack();
  },
  returnHome() { wx.navigateBack(); },

  onUnload() {
    if (this.director && !this.archiving && (this.director.phase === 'SMOKE' || this.director.phase === 'STUB')) {
      this.exitAfterArchive = true;
      this.director.finishEarly();
    }
    this.destroyed = true;
    clearTimeout(this.openingTimer); clearTimeout(this.holdTimer); clearTimeout(this.lightTimer);
    clearTimeout(this.stubTimer); clearTimeout(this.smokePoseTimer); clearTimeout(this.hintTimer); clearTimeout(this.endHintTimer);
    this.persistLighterWear();
    if (this.engine) this.engine.stop();
    if (this.stage) this.stage.dispose();
    disposeSharedSpriteTexture();
    if (this.engine) this.engine.dispose();
    unloadSfx();
  },
});
