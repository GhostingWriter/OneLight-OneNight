// 仪式页完整版：手势 → 导演 → 舞台/粒子/音效 → 存档
// 本页位于 pkg-ritual 分包（lighter.glb 运行时副本同包携带，主包 2MB 放不下 1.8MB GLB；
// preloadRule 首页进场预下载本分包，进仪式页零等待）
import { Engine, acquireWebglCanvas } from '../../src/render/engine';
import { RitualStage } from '../../src/render/stage';
import { Director } from '../../src/game/director';
import { classify, isStationary, TouchSample } from '../../src/game/gesture';
import { sfx, preloadSfx, unloadSfx } from '../../src/game/audio';
import { ensureSettled, store } from '../../src/game/context';
import { consumeQuotaForRitual, DEV_UNLIMITED_SMOKING } from '../../src/game/ritualEconomy';
import { cigById, lighterById, SCENES } from '../../src/domain/catalog';
import { newLighter } from '../../src/domain/lighter';
import { disposeSharedSpriteTexture } from '../../src/render/particleCore';

// 阶段 → HUD 衬线大字（电影化层）
const PHASE_LABEL: Record<string, string> = {
  PICK: '备火', STRIKE: '搓火', LIGHT: '点烟', SMOKE: '吸一口', STUB: '掐灭', ARCHIVE: '熄灯',
};

// 手写 nullish 兜底：?? 是 ES2020 语法，IDE 编译产物不降级，真机 JS 引擎报 SyntaxError（全项目禁用 ?./??/||=）
const coord = (a: any, b: any) => (a === undefined || a === null ? b : a);

Page({
  data: { hint: '', metaText: '', phaseLabel: '', smoking: false, burnPct: 0, puffs: 0, ashPct: 0 },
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
  hudAcc: 0,
  btnHolding: false,   // 左侧"深吸一口"按钮按住态（与画布按住态互不影响）

  async onLoad(query: any) {
    const save = await ensureSettled();
    const cigId = (query.cigId as string) || save.inventory.activeCigId;
    // 入场只校验资格；真正扣配额/库存发生在点燃瞬间（SMOKE，烟支着火），未点燃退出不扣
    // 开发放量开关打开时资格校验全短路（开发期频繁测试）
    const allowed = DEV_UNLIMITED_SMOKING
      ? true
      : (cigId === 'baiqiao'
          ? !save.quota.dayUsed
          : (save.inventory.cigCounts[cigId] || 0) > 0);
    if (!allowed) {
      wx.showToast({ title: cigId === 'baiqiao' ? '今天的额度用完了' : '库存里没有这支烟', icon: 'none' });
      setTimeout(() => wx.navigateBack(), 800);
      return;
    }
    this.pendingCigId = cigId;
    this.allowed = true;
    this.setData({ metaText: SCENES[0].openingCopy });
  },

  /** 阶段切换副作用：音效/开合盖/扣费/HUD 标签（从 onPhase 回调抽出便于诊断） */
  onPhase(p: string, stage: RitualStage, lighterSpec: any) {
    sfx.phase(p);
    if (lighterSpec.kind === 'kerosene') {
      if (p === 'STRIKE') { stage.lighter.setLidOpen(true); sfx.lighterOpen(); }   // 开盖一声叮
      if (p === 'ARCHIVE') stage.lighter.setLidOpen(false);
    }
    if (p === 'SMOKE' && !this.consumed) this.consumeOnLight();   // 点燃（进入 SMOKE）才扣额度；SMOKE 每场仅进入一次
    this.setData({ phaseLabel: PHASE_LABEL[p] || '', smoking: p === 'SMOKE' });
  },

  async onReady() {
    if (!this.allowed || this.director) return;
    preloadSfx();
    const save = await ensureSettled();
    if (this.destroyed) return;
    const cigSpec = cigById(this.pendingCigId);
    this.cigSpec = cigSpec;
    const lighterSpec = lighterById(save.inventory.activeLighterId);
    // 打火机磨损从存档带入（找不到对应个体则按规格新建兜底）
    const initialLighter = save.inventory.lighters.find((l) => l.specId === save.inventory.activeLighterId) || newLighter(lighterSpec);

    let canvas: any;

    try {
      canvas = await acquireWebglCanvas(this, '#gl');
    } catch (e) {
      console.error('ritual canvas acquire failed', e);
      this.setData({ hint: '画布获取失败' });
      return;
    }
    if (this.destroyed) return;
    let engine: Engine, stage: RitualStage, director: Director;
    const tier = { dpr: 2, ssaa: 1 };   // try 外可见（性能降档回调在 start 处引用）
    try {
      engine = new Engine(canvas);
      // 画质管线对齐首页 pack 舞台（sRGB+ACES 治发灰发白）；全屏页按机型走 SSAA 梯位（低配自动让路）
      engine.setupQualityPipeline(1.0);   // 曝光回基准，配合主光下压治烟身过曝
      const t = engine.pickFullscreenQuality();
      tier.dpr = t.dpr; tier.ssaa = t.ssaa;
      engine.applyBufferScale(tier.dpr, tier.ssaa);
      stage = await RitualStage.create(engine.scene, engine.camera, cigSpec, lighterSpec);   // 打火机 GLB 异步装配（加载失败内部回落 procedural）
      stage.fx.setSizeFactor(canvas.height * 0.5);   // 粒子尺寸基准跟缓冲高度（SSAA/降档后重设）
      director = new Director({
        cigSpec, lighterSpec, initialLighter,
        onHint: (text) => this.setData({ hint: text }),
        onPhase: (p) => { this.onPhase(p, stage, lighterSpec); },
        onFinish: (r) => this.archive(r),
      });
    } catch (e: any) {
      // 诊断：Three 初始化异常在此被吞成 {}，显式打 message 定位
      console.error('ritual init failed:', e && (e.message || String(e)), e && e.stack ? e.stack.split('\n')[1] : '');
      throw e;
    }
    this.engine = engine; this.stage = stage; this.director = director;

    engine.start((dt, t) => {
      director.frame(dt);
      stage.cig.update(director.cig, director.inhaling, t);
      stage.updateCamera(dt, t, director.inhaling);   // 微呼吸 + 吸气 push-in（只动相机不改取景）

      if (director.lighterLit) stage.fx.emitFlame(stage.lighter.wickWorld(), dt);
      const emberTip = stage.cig.emberTipWorld();
      if (director.cig.phase === 'burning' || director.cig.phase === 'inhaling') {
        stage.fx.emitSideStream(emberTip, dt);
      }
      const glow = (director.cig.phase === 'burning' || director.cig.phase === 'inhaling') ? (director.inhaling ? 1.4 : 0.5) : 0;
      stage.update(dt, t, glow, director.lighterLit);   // lighterLit：火苗瞬态照亮烟纸/机身

      // HUD 燃烧状态节流同步（0.5s 一次，严禁每帧 setData）
      this.hudAcc += dt;
      if (this.hudAcc >= 0.5) {
        this.hudAcc = 0;
        const cig = director.cig;
        this.setData({
          burnPct: Math.min(100, Math.round(cig.burn * 100)),
          puffs: cig.puffs,
          ashPct: Math.min(100, Math.round((cig.ashSegments / (cigSpec.ashSegments || 1)) * 100)),
        });
      }
    }, () => {
      // 性能看门狗降档：关超采样保帧率 + 粒子发射率减半，尺寸基准随缓冲高度同步
      engine.applyBufferScale(tier.dpr, 1);
      stage.fx.setPower(0.5);
      stage.fx.setSizeFactor(canvas.height * 0.5);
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
    this.holding = false;   // 上一手势的按住态不得泄漏到新手势（吞手势修复）
    const t0 = e.touches[0];
    this.samples = [{ x: coord(t0.x, t0.clientX), y: coord(t0.y, t0.clientY), t: Date.now() }];
    // 兼容：真机 canvas 触摸事件给 x/y；automator 合成事件给 clientX/clientY（coord 手写 nullish 兜底，?? 真机不认）
    clearTimeout(this.holdTimer);
    this.holdTimer = setTimeout(() => {          // 按住 200ms 不动 → 吸气开始
      const last = this.samples[this.samples.length - 1];
      if (last) this.samples.push({ x: last.x, y: last.y, t: Date.now() });  // 合成当前时刻样本：以真实时程判按住
      if (!isStationary(this.samples, 180)) return;
      this.holding = true;
      sfx.inhale();
      if (this.director) this.director.onGesture({ kind: 'inhale-start' });
    }, 200);
  },
  onTouchMove(e: any) {
    const t = e.touches[0];
    this.samples.push({ x: coord(t.x, t.clientX), y: coord(t.y, t.clientY), t: Date.now() });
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
      const before = d.phase;
      if (before === 'PICK' || before === 'STRIKE') { st.lighter.onStrike(); sfx.wheel(); } // 只在搓轮语境给击打反馈
      d.onGesture(g);
      if (before === 'STRIKE' && d.phase === 'STRIKE') st.fx.emitSparks(st.lighter.wheelWorld()); // 打不着也有火星
    }
    if (g.kind === 'flick') {
      const dropped = Math.max(1, d.flickAsh());
      st.fx.emitAshFall(st.cig.emberTipWorld(), dropped);   // 烟灰从烟顶抖落
      sfx.ashFall();
    }
    if (g.kind === 'exhale') {
      const lit = d.cig.phase === 'burning' || d.cig.phase === 'inhaling';
      if (lit && this.cigSpec) {
        const dir = RitualStage.swipeToDir(g.dx, g.dy);
        st.fx.emitExhale(st.exhaleOrigin, dir, this.cigSpec, 1);
        sfx.exhale();
      }
      d.onGesture(g);   // 无论是否点着都交给导演（dy>120 → STUB 路径依赖于此）
    }
  },

  /** —— 左侧竖排按钮：与手势走同一条导演管线，按相位自动生效/忽略 —— */

  /** 深吸一口（按住）：LIGHT=点燃、SMOKE=吸气、STUB=掐灭收尾，touchend 收口 */
  onBtnHoldStart() {
    const d = this.director; if (!d) return;
    if (d.phase !== 'LIGHT' && d.phase !== 'SMOKE' && d.phase !== 'STUB') return;
    this.btnHolding = true;
    sfx.inhale();
    d.onGesture({ kind: 'inhale-start' });
  },
  onBtnHoldEnd() {
    if (!this.btnHolding) return;
    this.btnHolding = false;
    const d = this.director; if (!d) return;
    sfx.exhaleSoft();
    d.onGesture({ kind: 'inhale-end' });
  },

  /** 弹灰（轻点）：烟灰从烟顶抖落 */
  onBtnFlick() {
    const d = this.director, st = this.stage; if (!d || !st) return;
    if (d.phase !== 'SMOKE') return;
    const dropped = Math.max(1, d.flickAsh());
    st.fx.emitAshFall(st.cig.emberTipWorld(), dropped);
    sfx.ashFall();
  },

  /** 吐烟圈（轻点，向上吐） */
  onBtnSmokeRing() {
    const d = this.director, st = this.stage; if (!d || !st || !this.cigSpec) return;
    if (d.phase !== 'SMOKE') return;
    if (d.cig.phase === 'burning' || d.cig.phase === 'inhaling') {
      st.fx.emitExhale(st.exhaleOrigin, RitualStage.swipeToDir(0.35, 1), this.cigSpec, 1);
      sfx.exhale();
    }
  },

  /** 掐灭（轻点）：SMOKE → STUB → 掐灭收尾归档，一次完成 */
  onBtnStub() {
    const d = this.director; if (!d) return;
    if (d.phase !== 'SMOKE') return;
    d.onGesture({ kind: 'strike' });         // 与下滑手势同路径：SMOKE → STUB
    d.onGesture({ kind: 'inhale-start' });   // STUB → stubOut → ARCHIVE
  },

  /** 打火机磨损回写（仪式结束与退出时都写，幂等替换） */
  async persistLighterWear() {
    const d = this.director;
    if (!d) return;
    const wear = d.lighter;
    await store.mutate((x) => ({
      ...x,
      inventory: { ...x.inventory, lighters: x.inventory.lighters.map((l) => (l.specId === wear.specId ? wear : l)) },
    }));
  },

  async archive(r: { cig: any; seconds: number }) {
    if (!this.consumed) return;   // 未点燃的会话不落灰缸（防御：SMOKE 扣费失败/未完成时不归档）
    sfx.stub();
    await this.persistLighterWear();   // 先回写磨损，再记灰缸（mutate 队列串行化）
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
    this.persistLighterWear();   // 中途退出也保留击打/油耗磨损（fire-and-forget）
    if (this.engine) this.engine.stop();
    if (this.stage) this.stage.dispose();
    disposeSharedSpriteTexture();
    if (this.engine) this.engine.dispose();
    unloadSfx();   // 释放音效池（雨声循环已由 sfx.phase('ARCHIVE') 停止，此处兜底销毁全部上下文）
  },
});
