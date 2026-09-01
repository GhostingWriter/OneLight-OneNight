// 仪式页完整版：手势 → 导演 → 舞台/粒子/音效 → 存档
import * as THREE from 'three-platformize';
import { Engine, acquireWebglCanvas } from '../../src/render/engine';
import { RitualStage } from '../../src/render/stage';
import { Director } from '../../src/game/director';
import { classify, isStationary, TouchSample } from '../../src/game/gesture';
import { sfx, preloadSfx } from '../../src/game/audio';
import { ensureSettled, store } from '../../src/game/context';
import { consumeQuotaForRitual } from '../../src/game/ritualEconomy';
import { cigById, lighterById, SCENES } from '../../src/domain/catalog';
import { disposeSharedSpriteTexture } from '../../src/render/particleCore';

Page({
  data: { hint: '', metaText: '' },
  engine: null as Engine | null,
  stage: null as RitualStage | null,
  director: null as Director | null,
  samples: [] as TouchSample[],
  sceneId: SCENES[0].id,
  pendingCigId: 'baiqiao',
  allowed: false,
  consumed: false,
  destroyed: false,
  cigSpec: null as any,
  holdTimer: null as any,
  holding: false,

  async onLoad(query: any) {
    const save = await ensureSettled();
    const cigId = (query.cigId as string) || save.inventory.activeCigId;
    // 入场只校验资格；真正扣配额/库存发生在点燃瞬间（LIGHT），未点燃退出不扣
    const allowed = cigId === 'baiqiao'
      ? !save.quota.dayUsed
      : (save.inventory.cigCounts[cigId] || 0) > 0;
    if (!allowed) {
      wx.showToast({ title: cigId === 'baiqiao' ? '今天的额度用完了' : '库存里没有这支烟', icon: 'none' });
      setTimeout(() => wx.navigateBack(), 800);
      return;
    }
    this.pendingCigId = cigId;
    this.allowed = true;
    this.setData({ metaText: SCENES[0].openingCopy });
  },

  async onReady() {
    if (!this.allowed || this.director) return;
    preloadSfx();
    const save = await ensureSettled();
    if (this.destroyed) return;
    const cigSpec = cigById(this.pendingCigId);
    this.cigSpec = cigSpec;
    const lighterSpec = lighterById(save.inventory.activeLighterId);

    let canvas: any;
    try {
      canvas = await acquireWebglCanvas(this, '#gl');
    } catch (e) {
      console.error('ritual canvas acquire failed', e);
      this.setData({ hint: '画布获取失败' });
      return;
    }
    if (this.destroyed) return;
    const engine = new Engine(canvas);
    const stage = new RitualStage(engine.scene, cigSpec, lighterSpec);
    stage.fx.setSizeFactor(canvas.height * 0.5);
    this.engine = engine; this.stage = stage;

    const director = new Director({
      cigSpec, lighterSpec,
      onHint: (text) => this.setData({ hint: text }),
      onPhase: (p) => {
        sfx.phase(p);
        if (p === 'LIGHT' && !this.consumed) this.consumeOnLight();   // 点燃才扣额度
      },
      onFinish: (r) => this.archive(r),
    });
    this.director = director;

    engine.start((dt, t) => {
      director.frame(dt);
      stage.cig.update(director.cig, director.inhaling, t);

      if (director.lighterLit) stage.fx.emitFlame(stage.lighter.wickWorld(), dt);
      const emberTip = stage.cig.emberTipWorld();
      if (director.cig.phase === 'burning' || director.cig.phase === 'inhaling') {
        stage.fx.emitSideStream(emberTip, dt);
      }
      const glow = director.cig.phase === 'unlit' ? 0 : director.inhaling ? 1.4 : 0.5;
      stage.update(dt, t, glow);
    });
  },

  async consumeOnLight() {
    const ok = await consumeQuotaForRitual(this.pendingCigId);
    if (ok) { this.consumed = true; }
    else {
      wx.showToast({ title: '额度不足', icon: 'none' });
      wx.navigateBack();
    }
  },

  onTouchStart(e: any) {
    const t0 = e.touches[0];
    this.samples = [{ x: t0.x, y: t0.y, t: Date.now() }];
    clearTimeout(this.holdTimer);
    this.holdTimer = setTimeout(() => {          // 按住 200ms 不动 → 吸气开始
      const last = this.samples[this.samples.length - 1];
      if (last) this.samples.push({ x: last.x, y: last.y, t: Date.now() });  // 合成当前时刻样本：以真实时程判按住
      if (!isStationary(this.samples, 180)) return;
      this.holding = true;
      sfx.inhale();
      this.director?.onGesture({ kind: 'inhale-start' });
    }, 200);
  },
  onTouchMove(e: any) {
    const t = e.touches[0];
    this.samples.push({ x: t.x, y: t.y, t: Date.now() });
  },
  onTouchEnd(e: any) {
    clearTimeout(this.holdTimer);
    const d = this.director, st = this.stage;
    if (!d || !st) return;
    if (this.holding) {                          // 按住结束 → 呼出
      this.holding = false;
      sfx.exhaleSoft();
      d.onGesture({ kind: 'inhale-end' });
      return;
    }
    const g = classify(this.samples);
    if (g.kind === 'strike') {
      st.lighter.onStrike();
      sfx.wheel();
      const before = d.phase;
      d.onGesture(g);
      if (before === 'STRIKE' && d.phase === 'STRIKE') st.fx.emitSparks(st.lighter.wheelWorld()); // 打不着也有火星
    }
    if (g.kind === 'flick') {
      const dropped = d.flickAsh();
      if (dropped > 0) { st.fx.emitAshFall(st.cig.emberTipWorld(), dropped); sfx.ashFall(); }
      else d.onGesture(g);
    }
    if (g.kind === 'exhale') {
      const dir = RitualStage.swipeToDir(g.dx, g.dy);
      if (this.cigSpec) st.fx.emitExhale(new THREE.Vector3(0, -0.6, 2.5), dir, this.cigSpec, 1);
      sfx.exhale();
      d.onGesture(g);
    }
  },

  async archive(r: { cig: any; seconds: number }) {
    sfx.stub();
    const save = await ensureSettled();
    await store.mutate((d) => ({
      ...d,
      ashtray: [...d.ashtray, {
        day: d.quota.currentDay, ts: Date.now(),
        cigId: this.pendingCigId, lighterId: d.inventory.activeLighterId,
        puffs: r.cig.puffs, seconds: r.seconds, sceneId: this.sceneId,
      }],
    }));
    this.setData({ hint: '今天的额度用完了，早点休息。' });
    setTimeout(() => wx.navigateBack(), 2200);
  },

  onUnload() {
    this.destroyed = true;
    clearTimeout(this.holdTimer);
    this.engine?.stop();
    this.stage?.dispose();
    disposeSharedSpriteTexture();
    this.engine?.dispose();
  },
});
