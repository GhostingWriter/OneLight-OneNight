// 引擎封装：webgl canvas 获取、renderer 生命周期、RAF 循环
import * as THREE from 'three-platformize';

export async function acquireWebglCanvas(component: any, selector: string): Promise<any> {
  return new Promise((resolve, reject) => {
    wx.createSelectorQuery().in(component)
      .select(selector).fields({ node: true, size: true })
      .exec((res) => (res && res[0] && res[0].node ? resolve(res[0].node) : reject(new Error('no webgl canvas: ' + JSON.stringify(res)))));
  });
}

export class Engine {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  private canvas: any;
  private lastT = Date.now();
  private running = false;
  private rafId = 0;

  constructor(canvas: any, logicalWidth?: number, logicalHeight?: number) {
    const info = wx.getSystemInfoSync();
    const dpr = Math.min(info.pixelRatio, 2);
    const w = logicalWidth || info.windowWidth;
    const h = logicalHeight || info.windowHeight;
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas, context: canvas.getContext('webgl', { alpha: true, antialias: true }),
    });
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);          // 逻辑尺寸 × dpr 恰好一次（勿手动改 canvas.width）
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 100);
    this.camera.position.set(0, 0, 6);
  }

  /** 逻辑宽高（CSS px），供粒子系统 setSizeFactor(canvas.height*0.5) 等使用 */
  get logicalSize(): { width: number; height: number } {
    return { width: this.canvas.width / this.renderer.getPixelRatio(), height: this.canvas.height / this.renderer.getPixelRatio() };
  }

  start(update: (dtSec: number, tMs: number) => void) {
    if (this.running) return;
    this.running = true;
    const loop = () => {
      if (!this.running) return;
      const t = Date.now();
      const dt = Math.min(0.05, (t - this.lastT) / 1000);
      this.lastT = t;
      update(dt, t);
      this.renderer.render(this.scene, this.camera);
      this.rafId = this.canvas.requestAnimationFrame(loop);
    };
    this.rafId = this.canvas.requestAnimationFrame(loop);
  }

  stop() { this.running = false; }
  dispose() { this.stop(); this.renderer.dispose(); }
}
