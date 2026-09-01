// Spike S3: 通用 GPU 粒子系统验证（打火机灯芯处持续冒烟 + 火焰 + 帧率）
import * as THREE from 'three-platformize';
import { createBrassCourier } from '../../src/render/assets/brassCourier';
import { ParticleSystem } from '../../src/render/particleCore';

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
    const wick = lighter.getObjectByName('wick')!;
    const origin = new THREE.Vector3();
    lighter.position.y = -0.2; // 取景微调：闭合总高约 2.05（body -0.75~0.75 + lid 0.75~1.3）
    scene.add(lighter);

    // S3 粒子 demo：烟（NormalBlending，升腾扩散）+ 火（AdditiveBlending，短命收缩）
    const smoke = new ParticleSystem({ max: 600, blending: THREE.NormalBlending,
      colorA: 0xcfd2d8, colorB: 0x6a6e78, opacity: 0.35,
      scaleStart: 6, scaleEnd: 42, turbulence: 0.5, gravity: -0.35 });
    const flame = new ParticleSystem({ max: 200, blending: THREE.AdditiveBlending,
      colorA: 0xfff3c0, colorB: 0xff5a1f, opacity: 0.9,
      scaleStart: 10, scaleEnd: 3, turbulence: 0.06, gravity: 0.25 });
    scene.add(smoke.points); scene.add(flame.points);

    let frames = 0, last = Date.now(), lastT = last;
    const loop = () => {
      const t = Date.now();
      const dt = (t - lastT) / 1000;
      lastT = t;
      lighter.rotation.y += dt * 0.8;
      lid.rotation.x = Math.sin(t / 400) > 0 ? 0 : -Math.PI * 0.55; // 约 2.5 秒一个开合周期（2π×400ms）
      // 每帧以打火机 wick 世界坐标为发射原点（随旋转拖尾）
      wick.getWorldPosition(origin);
      smoke.spawn(origin, new THREE.Vector3((Math.random()-0.5)*0.1, 0.6+Math.random()*0.3, 0), 4+Math.random()*2, 0.8+Math.random()*0.5);
      if (Math.random() < 0.7) flame.spawn(origin, new THREE.Vector3(0, 0.8+Math.random()*0.4, 0), 0.25+Math.random()*0.2, 0.5+Math.random()*0.3);
      smoke.update(); flame.update();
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
