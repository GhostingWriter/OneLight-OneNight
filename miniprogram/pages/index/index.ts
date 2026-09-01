// B2+B3+B4: RitualFX 编队 + 程序化烟支 demo 页（烟头处侧流烟、打火机 wick 火焰 + fps）
// 吐烟/火星由仪式页手势触发（C3 接入），本页不调用；灰屑由下方 ~8s 自动弹灰触发
// 相机在页内覆写回 S3 原参数（fov 45 / z=5）；Engine 默认 fov 42 / z=6 是仪式页取景
// B5：右侧加挂蓝盒一次性 LighterMesh（~4s 自动 onStrike 演示搓轮动画），黄铜机保持 raw group 演示
import * as THREE from 'three-platformize';
import { createBrassCourier } from '../../src/render/assets/brassCourier';
import { disposeSharedSpriteTexture } from '../../src/render/particleCore';
import { RitualFX } from '../../src/render/particles';
import { Engine, acquireWebglCanvas } from '../../src/render/engine';
import { CigaretteMesh } from '../../src/render/cigaretteMesh';
import { LighterMesh } from '../../src/render/lighterMesh';
import { cigById, lighterById } from '../../src/domain/catalog';
import { initialCig, light, tick, flick } from '../../src/domain/cigarette';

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

    // 粒子编队（本页用侧流烟（烟头）+ 火焰（wick）+ 灰屑（自动弹灰）；速率与分布由 RitualFX 内部管理）
    const fx = new RitualFX();
    fx.addTo(engine.scene);
    fx.setSizeFactor(canvas.height * 0.5); // Engine setSize 后 canvas.height 即 drawing-buffer 高度（×0.5 对齐 three sizeAttenuation）
    this.fx = fx;

    // B4：程序化烟支挂在打火机旁，驱动真实状态机（白桥 burnMinutes=6，太慢，下面 dt×20 演示加速）
    const cigSpec = cigById('baiqiao');
    const cigMesh = new CigaretteMesh(cigSpec);
    cigMesh.group.position.set(-1.1, -0.2, 0);
    cigMesh.group.rotation.z = Math.PI * 0.18; // 微倾，烟头朝上偏左（rotation.z 为正把 +Y 压向 −X）
    engine.scene.add(cigMesh.group);
    let cig = light(initialCig);
    let flickMs = 0; // 距上次弹灰的累计毫秒

    // B5：蓝盒一次性（另一资产走 LighterMesh 封装；火焰仍留黄铜机 wick，此处仅演示击打搓轮动画）
    const blue = new LighterMesh(lighterById('bluebox'));
    blue.group.position.set(1.2, -0.3, 0);
    engine.scene.add(blue.group);
    let strikeMs = 0; // 距上次自动击打的累计毫秒

    let frames = 0, last = Date.now();
    engine.start((dt, t) => {
      lighter.rotation.y += dt * 0.8;
      lid.rotation.x = Math.sin(t / 400) > 0 ? 0 : -Math.PI * 0.55; // 约 2.5 秒一个开合周期（2π×400ms）
      // 每帧以打火机 wick 世界坐标为发射原点（随旋转拖尾）
      wick.getWorldPosition(wickWorld);
      fx.emitFlame(wickWorld, dt); // wick 火焰（内部 120 粒/秒累积）

      // 烟支状态机推进 + 网格同步（dt×20 演示加速：6 分钟烧完 → 约 18 秒演示完）
      cig = tick(cig, cigSpec, dt * 20);
      cigMesh.update(cig, false, t);
      // 侧流烟改从烟头燃锥发射（真实点燃源），粒子速率用真实 dt 不加速；燃尽/掐灭后停发
      if (cig.phase === 'burning' || cig.phase === 'inhaling') fx.emitSideStream(cigMesh.emberTipWorld(), dt);

      // ~8s 自动弹灰一次（有灰段才弹）：domain flick 重置 ashSegments，灰屑从燃锥洒落
      flickMs += dt * 1000;
      if (cig.ashSegments > 0 && flickMs > 8000) {
        const r = flick(cig);
        cig = r.state;
        fx.emitAshFall(cigMesh.emberTipWorld(), r.dropped);
        flickMs = 0;
      }

      // B5：蓝盒机推进击打动画，~4s 自动搓轮一次
      blue.update(dt);
      strikeMs += dt * 1000;
      if (strikeMs > 4000) {
        blue.onStrike();
        strikeMs = 0;
      }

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
