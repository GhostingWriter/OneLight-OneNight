import { Engine, acquireWebglCanvas } from '../../src/render/engine';
import { RitualStage } from '../../src/render/stage';
import { Director, DirectorFinish, RitualAction, StagePhase } from '../../src/game/director';
import { isStationary, TouchSample } from '../../src/game/gesture';
import { hitTestHotspot, RitualHotspot, RitualHotspotId } from '../../src/game/ritualInput';
import { sfx, preloadSfx, unloadSfx } from '../../src/game/audio';
import { ensureSettled, store } from '../../src/game/context';
import { consumeQuotaForRitual, DEV_UNLIMITED_SMOKING } from '../../src/game/ritualEconomy';
import { cigById, lighterById, SCENES } from '../../src/domain/catalog';
import { newLighter } from '../../src/domain/lighter';
import { disposeSharedSpriteTexture } from '../../src/render/particleCore';
import { modelBootstrapRoute } from '../../src/ui/lighterPresentation';

type InteractionMode =
  | 'NONE'
  | 'LIGHT_DRAG'
  | 'INHALE_PENDING'
  | 'INHALE_HOLD'
  | 'IGNITION_HOLD'
  | 'END_DRAG'
  | 'STUB_HOLD';

const PHASE_UI: Record<StagePhase, { label: string; eyebrow: string; primary: string; target: RitualHotspotId | '' }> = {
  PICK: { label: '备火', eyebrow: 'TOUCH THE OBJECT', primary: '拿起打火机', target: 'lighter' },
  STRIKE: { label: '搓火', eyebrow: 'SWIPE THE WHEEL', primary: '搓出火来', target: 'wheel' },
  LIGHT: { label: '点烟', eyebrow: 'BRING PAPER TO FLAME', primary: '靠近并点燃', target: 'cigarette' },
  SMOKE: { label: '这一口', eyebrow: 'HOLD · RELEASE · BREATHE', primary: '按住吸气', target: 'cigarette' },
  STUB: { label: '熄灭', eyebrow: 'LET THE LIGHT GO', primary: '按住熄灭', target: 'ashtray' },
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
    statusBarH: 20,
    guideEyebrow: PHASE_UI.PICK.eyebrow, primaryLabel: PHASE_UI.PICK.primary,
    guideOpen: true, moreOpen: false,
    summary: null as any, exitConfirm: false,
  },
  engine: null as Engine | null,
  stage: null as RitualStage | null,
  director: null as Director | null,
  samples: [] as TouchSample[], hotspots: [] as RitualHotspot[],
  viewportW: 0, viewportH: 0, sceneId: SCENES[0].id, pendingCigId: 'baiqiao',
  allowed: false, consumed: false, destroyed: false, archiving: false, exitAfterArchive: false,
  cigSpec: null as any, lighterSpec: null as any,
  holdTimer: null as any, lightTimer: null as any, stubTimer: null as any, fallbackTimer: null as any, openingTimer: null as any,
  fallbackHolding: false, suppressFallbackTap: false,
  touchActive: false, touchTarget: '' as RitualHotspotId | '', touchPhase: 'PICK' as StagePhase,
  interactionMode: 'NONE' as InteractionMode,
  lightContactAt: 0, lightContactHaptic: false,
  openingDone: false,
  consumePromise: null as Promise<boolean> | null,
  loadPromise: null as Promise<void> | null,

  onLoad(query: any) {
    const win = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
    this.setData({ statusBarH: win.statusBarHeight || 20, metaText: '深夜车内' });
    this.loadPromise = this.prepareAccess(query);
  },

  async prepareAccess(query: any) {
    const save = await ensureSettled();
    const cigId = (query.cigId as string) || save.inventory.activeCigId;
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
    const previous = this.data.phase as StagePhase;
    sfx.phase(phase);
    // 初次 PICK 之前先保留 1 秒 Opening Tableau。玩法仍已在 PICK，只有输入被页面暂时锁住。
    if (phase === 'PICK' && !this.openingDone) stage.setShot('OPENING');
    else stage.setPhasePose(phase);

    if (lighterSpec.kind === 'kerosene') {
      if (phase === 'STRIKE') { stage.lighter.setLidOpen(true); sfx.lighterOpen(); }
      if (phase === 'ARCHIVE') stage.lighter.setLidOpen(false);
    }
    if (phase === 'SMOKE' && !this.consumePromise) this.consumePromise = this.consumeOnLight();

    // 点燃成功后的 260ms 保留“火焰刚退、烟头刚亮”的交接镜头，再让烟接管画面。
    if (phase === 'SMOKE' && previous === 'LIGHT') {
      stage.setShot('LIGHT_CONTACT');
      setTimeout(() => {
        if (!this.destroyed && this.director && this.director.phase === 'SMOKE') stage.setShot('SMOKE_HERO');
      }, 260);
    }

    const ui = PHASE_UI[phase];
    this.setData({ phase: phase, phaseLabel: ui.label, guideEyebrow: ui.eyebrow, primaryLabel: ui.primary, moreOpen: false });
  },

  async onReady() {
    try {
      await this.initReady();
    } catch (error: any) {
      console.error('ritual v3 init failed:', error && (error.message || String(error)), error && error.stack ? error.stack : '');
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
      onHint: (text) => { if (this.openingDone) this.setData({ hint: text }); },
      onPhase: (phase) => this.onPhase(phase, stage, lighterSpec),
      onFinish: (result) => this.archive(result),
    });
    this.engine = engine; this.stage = stage; this.director = director;

    // Opening 不进入领域状态机：烟和火共同出现，随后打火机成为 PICK 主体。
    this.setData({ hint: SCENES[0].openingCopy });
    this.openingTimer = setTimeout(() => {
      if (this.destroyed || !this.stage || !this.director || this.director.phase !== 'PICK') return;
      this.openingDone = true;
      this.stage.setShot('PICK_OBJECT');
      this.setData({ hint: '轻触拿起' });
    }, 1050);

    engine.start((dt, t) => {
      director.frame(dt);
      stage.cig.update(director.cig, director.inhaling, t);
      stage.updateCamera(dt, t, director.inhaling);
      if (director.lighterLit) stage.fx.emitFlame(stage.lighter.wickWorld(), dt);
      if (director.cig.phase === 'burning' || director.cig.phase === 'inhaling') stage.fx.emitSideStream(stage.cig.smokeTipWorld(), dt);
      const glow = (director.cig.phase === 'burning' || director.cig.phase === 'inhaling') ? (director.inhaling ? 1.4 : .5) : 0;
      stage.update(dt, t, glow, director.lighterLit);
    }, () => {
      engine.applyBufferScale(tier.dpr, 1); stage.fx.setPower(.5); stage.fx.setSizeFactor(viewportH * .5);
    });
  },

  syncHotspots() {
    if (!this.stage || !this.viewportW || !this.viewportH) return;
    this.hotspots = this.stage.projectHotspots(this.viewportW, this.viewportH);
  },
  debugHotspots() { this.syncHotspots(); return this.hotspots; },
  debugAssets() { return this.stage ? this.stage.debugAssets() : null; },
  debugShot() { return this.stage ? this.stage.debugShot() : null; },

  dispatch(action: RitualAction) { return this.director ? this.director.onAction(action) : { accepted: false }; },

  onTouchStart(e: any) {
    if (!this.openingDone || !this.director || !this.stage || this.data.summary || this.data.exitConfirm) return;
    const p = pointOf(e); if (!p) return;
    this.touchActive = true;
    this.touchPhase = this.director.phase;
    this.samples = [{ x: p.x, y: p.y, t: Date.now() }];
    this.syncHotspots();
    const allowed: Record<StagePhase, RitualHotspotId[]> = {
      PICK: ['lighter'], STRIKE: ['wheel'], LIGHT: ['cigarette', 'ember'],
      SMOKE: ['cigarette', 'ember'], STUB: ['ashtray', 'cigarette', 'ember'], ARCHIVE: [],
    };
    const hit = hitTestHotspot(this.hotspots, p.x, p.y, allowed[this.touchPhase]);
    this.touchTarget = hit ? hit.id : '';
    this.interactionMode = 'NONE';
    this.lightContactAt = 0; this.lightContactHaptic = false;
    clearTimeout(this.holdTimer); clearTimeout(this.lightTimer); clearTimeout(this.stubTimer);

    if (this.touchPhase === 'LIGHT' && (this.touchTarget === 'cigarette' || this.touchTarget === 'ember')) {
      this.interactionMode = 'LIGHT_DRAG';
      this.dispatch({ type: 'lightStart' });
      this.stage.beginCigDrag(p.x, p.y);
      this.setData({ hint: '把烟头带到火苗边' });
      return;
    }

    if (this.touchPhase === 'SMOKE' && (this.touchTarget === 'cigarette' || this.touchTarget === 'ember')) {
      this.interactionMode = 'INHALE_PENDING';
      this.stage.beginCigDrag(p.x, p.y);
      this.holdTimer = setTimeout(() => {
        if (!this.touchActive || this.interactionMode !== 'INHALE_PENDING' || !isStationary(this.samples, 180)) return;
        this.interactionMode = 'INHALE_HOLD';
        sfx.inhale(); this.dispatch({ type: 'inhaleStart' });
        this.setData({ hint: '' });
      }, 220);
      return;
    }

    if (this.touchPhase === 'STUB' && this.touchTarget) {
      this.interactionMode = 'STUB_HOLD';
      this.beginStubHold();
    }
  },

  onTouchMove(e: any) {
    if (!this.touchActive || !this.stage || !this.director) return;
    const p = pointOf(e); if (!p) return;
    this.samples.push({ x: p.x, y: p.y, t: Date.now() });
    const first = this.samples[0];
    const dx = p.x - first.x, dy = p.y - first.y;
    const dist = Math.sqrt(dx * dx + dy * dy);

    if (this.interactionMode === 'LIGHT_DRAG') {
      this.stage.updateCigDrag(p.x, p.y, this.viewportW, this.viewportH, .72);
      this.syncHotspots();
      const ember = this.hotspots.find((item) => item.id === 'ember');
      const wick = this.hotspots.find((item) => item.id === 'wick');
      const contact = !!(ember && wick && Math.hypot(ember.x - wick.x, ember.y - wick.y) <= Math.max(ember.radius, wick.radius) * 1.35);
      if (contact) {
        if (!this.lightContactAt) {
          this.lightContactAt = Date.now();
          this.stage.setLightContact(true);
          if (!this.lightContactHaptic) {
            this.lightContactHaptic = true;
            wx.vibrateShort({ type: 'light' });
          }
          this.setData({ hint: '稳住' });
          this.lightTimer = setTimeout(() => {
            if (this.touchActive && this.interactionMode === 'LIGHT_DRAG') this.commitLight();
          }, 390);
        }
      } else if (this.lightContactAt) {
        this.lightContactAt = 0;
        clearTimeout(this.lightTimer);
        this.stage.setLightContact(false);
        this.setData({ hint: '把烟头带到火苗边' });
      }
      return;
    }

    if (this.interactionMode === 'INHALE_PENDING') {
      if (dist > 12) clearTimeout(this.holdTimer);
      // 明确的向下动作表示“今晚到这里”。横向滑动不再承担吐烟语义。
      if (dy > 24 && Math.abs(dy) > Math.abs(dx) * .72) {
        this.interactionMode = 'END_DRAG';
        clearTimeout(this.holdTimer);
        this.setData({ hint: '往下，送进烟灰缸' });
      }
    }

    if (this.interactionMode === 'END_DRAG') {
      this.stage.updateCigDrag(p.x, p.y, this.viewportW, this.viewportH, .58);
      this.stage.setStubReveal(Math.min(1, Math.max(0, (dy - 20) / 110)));
      this.syncHotspots();
      const ember = this.hotspots.find((item) => item.id === 'ember');
      const tray = this.hotspots.find((item) => item.id === 'ashtray');
      if (ember && tray && Math.hypot(ember.x - tray.x, ember.y - tray.y) <= tray.radius * .95) {
        const result = this.dispatch({ type: 'beginStub' });
        if (result.accepted) {
          this.interactionMode = 'STUB_HOLD';
          this.setData({ hint: '按住，让火熄灭' });
          this.beginStubHold();
        }
      }
    }
  },

  onTouchEnd(e: any) {
    if (!this.touchActive || !this.director || !this.stage) return;
    this.touchActive = false;
    clearTimeout(this.holdTimer); clearTimeout(this.lightTimer); clearTimeout(this.stubTimer);
    const p = pointOf(e, true) || (this.samples.length ? this.samples[this.samples.length - 1] : null);
    if (p) this.samples.push({ x: p.x, y: p.y, t: Date.now() });
    const first = this.samples[0], last = this.samples[this.samples.length - 1] || first;
    const dx = last.x - first.x, dy = last.y - first.y, dist = Math.sqrt(dx * dx + dy * dy);
    const mode = this.interactionMode;
    this.interactionMode = 'NONE';

    if (mode === 'INHALE_HOLD' || mode === 'IGNITION_HOLD') {
      this.dispatch({ type: 'inhaleEnd' });
      sfx.exhaleSoft();
      this.stage.fx.emitExhale(this.stage.exhaleOrigin, RitualStage.swipeToDir(0, -1), this.cigSpec, .72);
      this.stage.endCigDrag(false);
      this.setData({ hint: '按住吸气 · 松开呼出' });
      return;
    }

    if (mode === 'LIGHT_DRAG') {
      if (this.director.phase === 'LIGHT') {
        this.stage.setLightContact(false);
        this.stage.endCigDrag(true);
        this.setData({ hint: '把烟头带到火苗边' });
      }
      return;
    }

    if (mode === 'END_DRAG') {
      if (this.director.phase === 'SMOKE') {
        this.stage.endCigDrag(false);
        this.stage.setShot('SMOKE_HERO');
        this.setData({ hint: '按住吸气 · 松开呼出' });
      }
      return;
    }

    if (mode === 'STUB_HOLD') {
      if (this.director.phase === 'STUB') this.setData({ hint: '按住，让火熄灭' });
      return;
    }

    if (this.touchPhase === 'PICK' && this.touchTarget === 'lighter' && (dist < 24 || dy < -38)) {
      this.dispatch({ type: 'pickLighter' });
    } else if (this.touchPhase === 'STRIKE' && this.touchTarget === 'wheel' && dy < -55 && Date.now() - first.t < 520) {
      this.performStrike();
    } else if (this.touchPhase === 'SMOKE' && (this.touchTarget === 'cigarette' || this.touchTarget === 'ember') && dist < 18) {
      // 弹灰保留为自然的次级动作，但不再占据主提示。
      this.performFlick();
    }
    this.touchTarget = '';
  },

  beginStubHold() {
    clearTimeout(this.stubTimer);
    this.stubTimer = setTimeout(() => {
      if (!this.touchActive || !this.director || this.director.phase !== 'STUB' || this.interactionMode !== 'STUB_HOLD') return;
      this.dispatch({ type: 'stubTurn', radians: Math.PI });
      this.dispatch({ type: 'stubCommit' });
    }, 560);
  },

  commitLight() {
    if (!this.director || !this.stage || this.director.phase !== 'LIGHT') return;
    clearTimeout(this.lightTimer);
    sfx.inhale();
    this.interactionMode = 'IGNITION_HOLD';
    this.dispatch({ type: 'lightCommit' });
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
    this.stage.fx.emitAshFall(this.stage.cig.emberTipWorld(), Math.max(1, result.ashDropped || 0));
    sfx.ashFall();
  },

  performExhale(dx: number, dy: number) {
    if (!this.stage || !this.cigSpec) return;
    this.dispatch({ type: 'exhale', dx: dx, dy: dy });
    this.stage.fx.emitExhale(this.stage.exhaleOrigin, RitualStage.swipeToDir(dx, dy), this.cigSpec, 1);
    sfx.exhale();
  },

  toggleGuide() { this.setData({ guideOpen: !this.data.guideOpen }); },
  toggleMore() { this.setData({ moreOpen: !this.data.moreOpen }); },

  onFallbackStart() {
    this.suppressFallbackTap = false; clearTimeout(this.fallbackTimer);
    if (!this.director) return;
    if (this.director.phase === 'SMOKE') {
      this.fallbackTimer = setTimeout(() => {
        this.fallbackHolding = true; this.suppressFallbackTap = true;
        sfx.inhale(); this.dispatch({ type: 'inhaleStart' });
      }, 220);
    } else if (this.director.phase === 'STUB') {
      this.fallbackTimer = setTimeout(() => {
        this.fallbackHolding = true; this.suppressFallbackTap = true;
        this.dispatch({ type: 'stubTurn', radians: Math.PI });
        this.dispatch({ type: 'stubCommit' });
      }, 560);
    }
  },

  onFallbackEnd() {
    clearTimeout(this.fallbackTimer);
    if (this.fallbackHolding && this.director && this.director.phase === 'SMOKE') {
      this.dispatch({ type: 'inhaleEnd' }); sfx.exhaleSoft();
      if (this.stage) this.stage.fx.emitExhale(this.stage.exhaleOrigin, RitualStage.swipeToDir(0, -1), this.cigSpec, .72);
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
  fallbackRing() { this.performExhale(0, -100); },
  fallbackStub() {
    if (!this.director || this.director.phase !== 'SMOKE') return;
    if (this.dispatch({ type: 'beginStub' }).accepted) this.setData({ hint: '按住，让火熄灭' });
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
    this.setData({ summary: {
      puffs: result.cig.puffs,
      duration: result.seconds >= 60 ? Math.floor(result.seconds / 60) + '分' + result.seconds % 60 + '秒' : result.seconds + '秒',
      burnPct: Math.round(result.cig.burn * 100), endedEarly: result.endedEarly,
    }, guideOpen: true });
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
    clearTimeout(this.holdTimer); clearTimeout(this.lightTimer); clearTimeout(this.stubTimer); clearTimeout(this.fallbackTimer); clearTimeout(this.openingTimer);
    this.persistLighterWear();
    if (this.engine) this.engine.stop();
    if (this.stage) this.stage.dispose();
    disposeSharedSpriteTexture();
    if (this.engine) this.engine.dispose();
    unloadSfx();
  },
});
