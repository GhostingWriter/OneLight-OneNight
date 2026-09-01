// B2+B3+B4+B5+B6: 程序化烟支 + 打火机 + 粒子编队 demo 页，B6 起由 RitualStage 统一组装
// 舞台：深夜车内（仪表盘暖橙主光 + 车窗冷蓝补光 + 雨夜深色底），相机用 Engine 默认（fov 42 / (0,0,6)）
// 吐烟由仪式页手势触发（C3 接入），本页不调用；灰屑由下方 ~8s 自动弹灰触发；蓝盒机 ~4s 自动击打
import * as THREE from 'three-platformize';
import { disposeSharedSpriteTexture } from '../../src/render/particleCore';
import { Engine, acquireWebglCanvas } from '../../src/render/engine';
import { RitualStage } from '../../src/render/stage';
import { cigById, lighterById } from '../../src/domain/catalog';
import { initialCig, light, tick, flick } from '../../src/domain/cigarette';

Page({
  data: { fps: 0, rev: THREE.REVISION || '?' },
  engine: null as Engine | null,
  stage: null as RitualStage | null,

  async onReady() {
    const canvas = await acquireWebglCanvas(this, '#gl');
    // canvas 元素为 100vw × 80vh：显式传逻辑尺寸（Engine 内部恰好 ×dpr 一次，勿手动改 canvas.width）
    const info = wx.getSystemInfoSync();
    const engine = new Engine(canvas, info.windowWidth, info.windowHeight * 0.8);
    this.engine = engine;

    // B6：舞台统一组装灯光/烟支/蓝盒打火机/粒子编队（本页不再手工拼场景）
    const cigSpec = cigById('baiqiao');
    const stage = new RitualStage(engine.scene, cigSpec, lighterById('bluebox'));
    stage.fx.setSizeFactor(canvas.height * 0.5); // Engine setSize 后 canvas.height 即 drawing-buffer 高度（×0.5 对齐 three sizeAttenuation）
    this.stage = stage;

    // 白桥 burnMinutes=6，太慢，dt×20 演示加速
    let cig = light(initialCig);
    let flickMs = 0;   // 距上次弹灰的累计毫秒
    let strikeMs = 0;  // 距上次自动击打的累计毫秒

    let frames = 0, last = Date.now();
    engine.start((dt, t) => {
      // 烟支状态机推进 + 网格同步（dt×20 演示加速：6 分钟烧完 → 约 18 秒演示完）
      cig = tick(cig, cigSpec, dt * 20);
      stage.cig.update(cig, false, t);
      // 侧流烟从烟头燃锥发射（真实点燃源），粒子速率用真实 dt 不加速；燃尽/掐灭后停发
      if (cig.phase === 'burning' || cig.phase === 'inhaling') stage.fx.emitSideStream(stage.cig.emberTipWorld(), dt);
      // 蓝盒机喷口火焰（内部 120 粒/秒累积）
      stage.fx.emitFlame(stage.lighter.wickWorld(), dt);

      // ~4s 自动搓轮一次（演示击打动画 + 火石火星）
      strikeMs += dt * 1000;
      if (strikeMs > 4000) {
        stage.lighter.onStrike();
        stage.fx.emitSparks(stage.lighter.wheelWorld());
        strikeMs = 0;
      }

      // ~8s 自动弹灰一次（有灰段才弹）：domain flick 重置 ashSegments，灰屑从燃锥洒落
      flickMs += dt * 1000;
      if (cig.ashSegments > 0 && flickMs > 8000) {
        const r = flick(cig);
        cig = r.state;
        stage.fx.emitAshFall(stage.cig.emberTipWorld(), r.dropped);
        flickMs = 0;
      }

      // 舞台收尾更新：燃锥火光同步（燃烧/吸气时常亮 1，其余 0）+ 打火机动画 + 粒子推进
      stage.update(dt, t, cig.phase === 'burning' || cig.phase === 'inhaling' ? 1 : 0);

      frames++;
      if (t - last > 1000) {
        this.setData({ fps: frames });
        frames = 0; last = t;
      }
    });
  },

  onUnload() {
    this.engine?.stop(); // 先停帧：确保不再有渲染回调触碰资源，再逐一释放
    this.stage?.fx.dispose();
    this.stage = null;
    disposeSharedSpriteTexture();
    this.engine?.dispose();
    this.engine = null;
  }
});
