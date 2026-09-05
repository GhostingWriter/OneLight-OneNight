// 引擎封装：webgl canvas 获取、renderer 生命周期、RAF 循环
import * as THREE from 'three-platformize';
// 小程序 require 不解析目录 index：必须显式指到文件（'./wechat-platform' 会 module not found）
import { WechatPlatform } from './wechat-platform/index';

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
  private logicalW: number;      // 逻辑视口尺寸（缓冲 = 逻辑 × dpr × ssaa），取景与 SSAA 梯位共用
  private logicalH: number;
  private baseDpr: number;
  private ssaa: number;
  // 性能看门狗状态：预热期（着色器编译卡顿）不计，其后滚动窗口统计慢帧占比，超阈触发一次降档回调
  private perfWarm: number;
  private perfElapsed: number;
  private perfFrames: number;
  private perfSlow: number;
  private perfFired: boolean;
  private perfCb: (() => void) | null;

  constructor(canvas: any, logicalWidth?: number, logicalHeight?: number, dprCap?: number) {
    this.scene = new THREE.Scene();
    this.lastT = Date.now();
    this.running = false;
    this.perfWarm = 0;
    this.perfElapsed = 0;
    this.perfFrames = 0;
    this.perfSlow = 0;
    this.perfFired = false;
    this.perfCb = null;
    // wx 无 window 全局；three-platformize 官方做法 PLATFORM.set(new WechatPlatform(canvas))：
    // 注入 $window/$document/$XMLHttpRequest/$Blob/$URL 等平台面——GLTFLoader 的 FileLoader 走包内
    // fs 读取、贴图解码走 canvas.createImage 都依赖它（devtools npm 产物只认 index.js，深路径
    // three-platformize/src/WechatPlatform 不存在，故 vendor 在 ./wechat-platform/）
    // 必须先于 WebGLRenderer 构造：platform 会给 canvas 补 addEventListener（contextlost 监听用）
    (THREE as any).PLATFORM.set(new WechatPlatform(canvas, undefined, undefined));   // width/height 缺省取 canvas 尺寸（上游无默认值语法，显式传 undefined 保 vendored 文件原样）
    const win = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
    const dpr = Math.min(win.pixelRatio, dprCap || 2);
    const w = logicalWidth || win.windowWidth;
    const h = logicalHeight || win.windowHeight;
    this.canvas = canvas;
    this.logicalW = w;
    this.logicalH = h;
    this.baseDpr = dpr;
    this.ssaa = 1;
    this.renderer = new THREE.WebGLRenderer({
      canvas, context: canvas.getContext('webgl', { alpha: true, antialias: true }),
    });
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);          // 逻辑尺寸 × dpr 恰好一次（勿手动改 canvas.width）
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 100);
    this.camera.position.set(0, 0, 6);
  }

  /** 画质管线（packStage/ritual 共用）：sRGB 输出贴图标色不再发灰发白 + ACES 胶片色调映射
   *  （高光柔和过渡、暗部有层次）+ 返回各向异性上限供贴图斜视角采样拉满 */
  setupQualityPipeline(exposure: number): number {
    this.renderer.outputEncoding = (THREE as any).sRGBEncoding;
    this.renderer.toneMapping = (THREE as any).ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = exposure;
    return this.renderer.capabilities.getMaxAnisotropy();
  }

  /** 渲染缓冲档位：buffer = 逻辑尺寸 × dpr × ssaa（SSAA 超采样在合成器降采样回 CSS 尺寸），视锥不变 */
  applyBufferScale(dpr: number, ssaa: number) {
    this.ssaa = ssaa;
    this.renderer.setPixelRatio(dpr * ssaa);
    this.renderer.setSize(this.logicalW, this.logicalH, false);
  }

  /** 全屏页画质梯位：低端机（benchmarkLevel≤15，仅 Android 上报）压 dpr 1.5 不超采；
   *  其余 dpr 顶满后在像素预算（3.6M 缓冲像素）内叠 SSAA×1.5，超预算（iPad 等大屏）只保 dpr */
  pickFullscreenQuality(): { dpr: number; ssaa: number } {
    let bench = -1;
    try {
      const sys = wx.getSystemInfoSync();
      if (sys && typeof sys.benchmarkLevel === 'number') bench = sys.benchmarkLevel;
    } catch (e) { bench = -1; }
    if (bench >= 0 && bench <= 15) return { dpr: Math.min(this.baseDpr, 1.5), ssaa: 1 };
    const bufPx = this.logicalW * this.logicalH * this.baseDpr * this.baseDpr * 2.25;
    return { dpr: this.baseDpr, ssaa: bufPx <= 3600000 ? 1.5 : 1 };
  }

  /** RAF 主循环。onPerfDrop 可选：预热 2.5s（着色器编译）后按 3s 滚动窗口统计，
   *  慢帧（dt≥40ms）占比 >50% 且仍有超采样档位可降时触发一次（降档由调用方执行） */
  start(update: (dtSec: number, tMs: number) => void, onPerfDrop?: () => void) {
    if (this.running) return;
    this.running = true;
    this.perfCb = onPerfDrop || null;
    this.perfWarm = 0; this.perfElapsed = 0; this.perfFrames = 0; this.perfSlow = 0; this.perfFired = false;
    const loop = () => {
      if (!this.running) return;
      const t = Date.now();
      // dt 钳到 [0,0.05]：时钟跳变（NTP 校时/测试快进）会产生巨幅负差值，负 dt 会污染全部下游时间累加器
      const dt = Math.max(0, Math.min(0.05, (t - this.lastT) / 1000));
      this.lastT = t;
      update(dt, t);
      this.renderer.render(this.scene, this.camera);
      if (this.perfCb && !this.perfFired) {
        if (this.perfWarm < 2.5) this.perfWarm += dt;
        else {
          this.perfElapsed += dt; this.perfFrames += 1;
          if (dt >= 0.04) this.perfSlow += 1;
          if (this.perfElapsed >= 3) {
            if (this.perfSlow / this.perfFrames > 0.5 && this.ssaa > 1) { this.perfFired = true; this.perfCb(); }
            this.perfElapsed = 0; this.perfFrames = 0; this.perfSlow = 0;
          }
        }
      }
      // wx canvas 的 RAF 在本 port 无 cancel：停止仅靠 running 守卫
      this.canvas.requestAnimationFrame(loop);
    };
    this.canvas.requestAnimationFrame(loop);
  }

  stop() { this.running = false; }
  dispose() {
    this.stop();
    this.renderer.dispose();   // 内部 stop() 会用 $window.cancelAnimationFrame
    // 清平台注入的全局面（$window/$XMLHttpRequest 等置 null）+ platform 自清理（停传感器）；
    // 页面卸载语境调用，platform 内部顺带清零 canvas 尺寸无副作用
    (THREE as any).PLATFORM.dispose();
  }
}
