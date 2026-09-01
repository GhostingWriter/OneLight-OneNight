// Spike S1: 验证 three-platformize 在微信小程序内可用（旋转金属立方体 + 帧率）
import * as THREE from 'three-platformize';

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

    const box = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 1.6, 1.6),
      new THREE.MeshStandardMaterial({ color: 0xd4b06a, metalness: 0.85, roughness: 0.35 })
    );
    scene.add(box);

    let frames = 0, last = Date.now(), lastT = last;
    const loop = () => {
      const t = Date.now();
      const dt = (t - lastT) / 1000;
      lastT = t;
      box.rotation.x += dt * 0.8;
      box.rotation.y += dt * 1.1;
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
