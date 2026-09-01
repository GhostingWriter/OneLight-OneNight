// Spike S2: 程序化黄铜打火机「黄铜信使」资产验证（旋转 + 上盖周期开合 + 帧率）
import * as THREE from 'three-platformize';
import { createBrassCourier } from '../../src/render/assets/brassCourier';

Page({
  data: { fps: 0, rev: THREE.REVISION || '?' },
  async onReady() {
    const canvas = await this.getCanvas('#gl');
    const info = wx.getSystemInfoSync();
    const dpr = Math.min(info.pixelRatio, 2);
    const renderer = new THREE.WebGLRenderer({
      canvas,
      context: canvas.getContext('webgl', { alpha: true, antialias: true }),
    });
    renderer.setPixelRatio(dpr);
    renderer.setSize(info.windowWidth, info.windowHeight * 0.8, false);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, info.windowWidth / (info.windowHeight * 0.8), 0.1, 100);
    camera.position.set(0, 0, 5);

    scene.add(new THREE.HemisphereLight(0x8a7a5c, 0x11100e, 1.2));
    const key = new THREE.PointLight(0xffb066, 30, 20);
    key.position.set(2, 3, 4);
    scene.add(key);

    const lighter = createBrassCourier();
    const lid = lighter.getObjectByName('lid')!;
    lighter.position.y = -0.2; // 取景微调：闭合总高约 2.05（body -0.75~0.75 + lid 0.75~1.3）
    scene.add(lighter);

    let frames = 0, last = Date.now(), lastT = last;
    const loop = () => {
      const t = Date.now();
      const dt = (t - lastT) / 1000;
      lastT = t;
      lighter.rotation.y += dt * 0.8;
      lid.rotation.x = Math.sin(t / 400) > 0 ? 0 : -Math.PI * 0.55; // 约 2.5 秒一个开合周期（2π×400ms）
      renderer.render(scene, camera);
      frames++;
      if (t - last > 1000) {
        this.setData({ fps: frames });
        frames = 0; last = t;
      }
      canvas.requestAnimationFrame(loop);
    };
    canvas.requestAnimationFrame(loop);
  },
  getCanvas(id: string): Promise<any> {
    return new Promise((resolve, reject) =>
      wx.createSelectorQuery().in(this as any)
        .select(id).fields({ node: true }).exec((res) => {
          if (!res || !res[0] || !res[0].node) {
            reject(new Error(`getCanvas(${id}) failed: selector query returned no canvas node (res=${JSON.stringify(res)})`));
            return;
          }
          resolve(res[0].node);
        })
    );
  }
});
