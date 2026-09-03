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
  scene: THREE.Scene;            // 类字段初始化器入构造函数（ES2022 类字段真机不支持，全项目禁用）
  camera: THREE.PerspectiveCamera;
  private canvas: any;
  private lastT: number;
  private running: boolean;

  constructor(canvas: any, logicalWidth?: number, logicalHeight?: number, dprCap?: number) {
    this.scene = new THREE.Scene();
    this.lastT = Date.now();
    this.running = false;
    // wx 无 window 全局；three-platformize 的动画助手/RAF 取自 THREE.$window（官方做法是
    // THREE.PLATFORM.set(new WechatPlatform(canvas))，此处仅注入我们实际用到的 RAF 面）
    const win = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
    const dpr = Math.min(win.pixelRatio, dprCap || 2);
    const w = logicalWidth || win.windowWidth;
    const h = logicalHeight || win.windowHeight;
    this.canvas = canvas;
    // wx webgl canvas 无 DOM 事件 API，WebGLRenderer 构造时要注册 webglcontextlost/restored
    if (typeof canvas.addEventListener !== 'function') {
      const noop = () => {};
      canvas.addEventListener = noop;
      canvas.removeEventListener = noop;
    }
    (THREE as any).$window = {
      requestAnimationFrame: canvas.requestAnimationFrame.bind(canvas),
      cancelAnimationFrame: canvas.cancelAnimationFrame.bind(canvas),
      AudioContext: function () {},  // AudioLoader 路径未使用，占位防炸
    };
    this.renderer = new THREE.WebGLRenderer({
      canvas, context: canvas.getContext('webgl', { alpha: true, antialias: true }),
    });
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);          // 逻辑尺寸 × dpr 恰好一次（勿手动改 canvas.width）
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 100);
    this.camera.position.set(0, 0, 6);
  }

  start(update: (dtSec: number, tMs: number) => void) {
    if (this.running) return;
    this.running = true;
    const loop = () => {
      if (!this.running) return;
      const t = Date.now();
      // dt 钳到 [0,0.05]：时钟跳变（NTP 校时/测试快进）会产生巨幅负差值，负 dt 会污染全部下游时间累加器
      const dt = Math.max(0, Math.min(0.05, (t - this.lastT) / 1000));
      this.lastT = t;
      update(dt, t);
      this.renderer.render(this.scene, this.camera);
      // wx canvas 的 RAF 在本 port 无 cancel：停止仅靠 running 守卫
      this.canvas.requestAnimationFrame(loop);
    };
    this.canvas.requestAnimationFrame(loop);
  }

  stop() { this.running = false; }
  dispose() {
    this.stop();
    this.renderer.dispose();   // 内部 stop() 会用 $window.cancelAnimationFrame
    (THREE as any).$window = null;
  }
}
