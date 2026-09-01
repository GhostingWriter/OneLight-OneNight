// 仪式页：画布 + 舞台 + 状态机桥接（本任务先跑通挂载与循环；C3 接入仪式链）
import { Engine, acquireWebglCanvas } from '../../src/render/engine';
import { RitualStage } from '../../src/render/stage';
import { cigById, lighterById } from '../../src/domain/catalog';
import { disposeSharedSpriteTexture } from '../../src/render/particleCore';
import { ensureSettled } from '../../src/game/context';

Page({
  data: { hint: '加载中…', metaText: '' },
  engine: null as Engine | null,
  stage: null as RitualStage | null,

  async onReady() {
    const save = await ensureSettled();
    const canvas = await acquireWebglCanvas(this, '#gl');
    const engine = new Engine(canvas);           // 全屏画布：默认逻辑尺寸即窗口
    const stage = new RitualStage(engine.scene, cigById(save.inventory.activeCigId), lighterById(save.inventory.activeLighterId));
    stage.fx.setSizeFactor(canvas.height * 0.5);
    this.engine = engine; this.stage = stage;
    engine.start((dt, t) => {
      stage.update(dt, t, 0);
    });
    this.setData({ hint: '（C3 接入仪式链后生效）' });
  },

  onTouchStart() {}, onTouchMove() {}, onTouchEnd() {},

  onUnload() {
    this.engine?.stop(); // 先停帧：确保不再有渲染回调触碰资源，再逐一释放
    this.stage?.fx.dispose();
    disposeSharedSpriteTexture();
    this.engine?.dispose();
  },
});
