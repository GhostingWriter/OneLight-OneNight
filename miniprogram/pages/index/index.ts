// B2+B3: RitualFX 编队驱动 demo 页（打火机 wick 处侧流烟 + 火焰 + fps）
// 吐烟/火星/灰屑由仪式页手势触发（C3 接入），本页不调用
// 相机在页内覆写回 S3 原参数（fov 45 / z=5）；Engine 默认 fov 42 / z=6 是仪式页取景
import * as THREE from 'three-platformize';
import { createBrassCourier } from '../../src/render/assets/brassCourier';
import { disposeSharedSpriteTexture } from '../../src/render/particleCore';
import { RitualFX } from '../../src/render/particles';
import { Engine, acquireWebglCanvas } from '../../src/render/engine';

Page({
  data: { fps: 0, rev: THREE.REVISION || '?' },
  engine: null as Engine | null,
  fx: null as RitualFX | null,

  async onReady() {
    const canvas = await acquireWebglCanvas(this, '#gl');
    // canvas 元素为 100vw × 80vh：显式传逻辑尺寸（Engine 内部恰好 ×dpr 一次，勿手动改 canvas.width）
    const info = wx.getSystemInfoSync();
    const engine = new Engine(canvas, info.windowWidth, info.windowHeight * 0.8);
    // 覆写回 S3 原相机（fov 45 / z=5），保证 demo 与 S3 逐像素对照成立
    engine.camera.fov = 45;
    engine.camera.position.set(0, 0, 5);
    engine.camera.updateProjectionMatrix();
    this.engine = engine;

    engine.scene.add(new THREE.HemisphereLight(0x8a7a5c, 0x11100e, 1.2));
    const key = new THREE.PointLight(0xffb066, 30, 20);
    key.position.set(2, 3, 4);
    engine.scene.add(key);

    const lighter = createBrassCourier();
    const lid = lighter.getObjectByName('lid')!;
    const wick = lighter.getObjectByName('wick')!;
    const wickWorld = new THREE.Vector3();
    lighter.position.y = -0.2; // 取景微调：闭合总高约 2.05（body -0.75~0.75 + lid 0.75~1.3）
    engine.scene.add(lighter);

    // 粒子编队（本页仅用侧流烟 + 火焰；发射速率与分布由 RitualFX 内部管理）
    const fx = new RitualFX();
    fx.addTo(engine.scene);
    fx.setSizeFactor(canvas.height * 0.5); // Engine setSize 后 canvas.height 即 drawing-buffer 高度（×0.5 对齐 three sizeAttenuation）
    this.fx = fx;

    let frames = 0, last = Date.now();
    engine.start((dt, t) => {
      lighter.rotation.y += dt * 0.8;
      lid.rotation.x = Math.sin(t / 400) > 0 ? 0 : -Math.PI * 0.55; // 约 2.5 秒一个开合周期（2π×400ms）
      // 每帧以打火机 wick 世界坐标为发射原点（随旋转拖尾）
      wick.getWorldPosition(wickWorld);
      fx.emitSideStream(wickWorld, dt); // wick 阴燃细烟（平均 ~9 粒/秒）
      fx.emitFlame(wickWorld, dt);      // wick 火焰（内部 120 粒/秒累积）
      fx.update();
      frames++;
      if (t - last > 1000) {
        this.setData({ fps: frames });
        frames = 0; last = t;
      }
    });
  },

  onUnload() {
    this.engine?.stop(); // 先停帧：确保不再有渲染回调触碰资源，再逐一释放
    this.fx?.dispose();
    this.fx = null;
    disposeSharedSpriteTexture();
    this.engine?.dispose();
    this.engine = null;
  }
});
