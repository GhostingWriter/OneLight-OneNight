// 粒子系统编队：一个 RitualFX 持有全部子系统，按状态机事件驱动
// 数值为初版调参基线，执行者可在 ±40% 内微调手感后回填本文件
import * as THREE from 'three-platformize';
import { ParticleSystem, getSmokePuffTexture, getFlameCoreTexture } from './particleCore';
import { CigSpec } from '../domain/types';
import { SmokeRibbon } from './smokeRibbon';
import { FlameEffect } from './flameEffect';

// 吐烟渐变冷端：构造基线与 setColors 重着色共用同一常量（首次吐烟不再悄悄改调色）
const EXHALE_COLOR_B = 0x7a7e88;

export class RitualFX {
  sideStream: ParticleSystem;   // ribbon 周围极淡的体积烟
  smokeRibbon: SmokeRibbon;     // 连续阴燃烟丝（主视觉）
  exhale: ParticleSystem;       // 吐烟大团
  flame: ParticleSystem;        // 火焰上沿的少量飘散亮屑（主体由 flameBody 承担）
  flameBody: FlameEffect;       // 蓝芯→白热→橙色外焰的连续程序化焰面
  sparks: ParticleSystem;       // 火石火星
  ash: ParticleSystem;          // 烟灰碎屑

  constructor() {
    this.flameAcc = 0;   // 类字段初始化器入构造函数（ES2022 类字段真机不支持，全项目禁用）
    this.flameRequested = false;
    this.flameOrigin = new THREE.Vector3();
    this.power = 1;
    this.ribbonRequested = false;
    this.ribbonOrigin = new THREE.Vector3();
    this.smokeRibbon = new SmokeRibbon();
    this.flameBody = new FlameEffect();
    this.sideStream = new ParticleSystem({
      max: 36, blending: THREE.NormalBlending,
      colorA: 0xcdd2da, colorB: 0x696d75, opacity: 0.055,
      scaleStart: .8, scaleEnd: 3.8, turbulence: 0.18, gravity: -0.30,
      tex: getSmokePuffTexture(),
    });
    this.exhale = new ParticleSystem({
      max: 300, blending: THREE.NormalBlending,
      colorA: 0xd8dae0, colorB: EXHALE_COLOR_B, opacity: 0.27,
      scaleStart: 3.2, scaleEnd: 25, turbulence: 0.48, gravity: -0.23,
      tex: getSmokePuffTexture(),
    });
    this.flame = new ParticleSystem({
      max: 28, blending: THREE.AdditiveBlending,
      colorA: 0xfff2b0, colorB: 0xff6718, opacity: 0.72,
      scaleStart: 0.16, scaleEnd: 0.05, turbulence: 0.08, gravity: -0.06,
      spin: 0, stretch: 0.38, tex: getFlameCoreTexture(),
    });
    this.sparks = new ParticleSystem({
      max: 90, blending: THREE.AdditiveBlending,
      colorA: 0xffe9a8, colorB: 0xff9040, opacity: 0.95,
      scaleStart: 5, scaleEnd: 1, turbulence: 0.15, gravity: 0.6,
    });
    this.ash = new ParticleSystem({
      max: 150, blending: THREE.NormalBlending,
      colorA: 0xa8a49a, colorB: 0x6f6b62, opacity: 0.85,
      scaleStart: 4, scaleEnd: 2, turbulence: 0.25, gravity: 1.2,
    });
    // 显式混合分层：正常混合（烟/灰）renderOrder 0 先绘，加色（火/火星）1 后绘叠加于烟上
    this.sideStream.points.renderOrder = 0;
    this.exhale.points.renderOrder = 0;
    this.ash.points.renderOrder = 0;
    this.flame.points.renderOrder = 1;
    this.sparks.points.renderOrder = 1;
  }

  addTo(scene: THREE.Scene) {
    this.smokeRibbon.addTo(scene);
    this.flameBody.addTo(scene);
    for (const p of [this.sideStream, this.exhale, this.flame, this.sparks, this.ash]) scene.add(p.points);
  }

  /** 点尺寸透视因子：预期传 drawingBufferHeight * 0.5，转发至全部子系统 */
  setSizeFactor(px: number) {
    for (const p of [this.sideStream, this.exhale, this.flame, this.sparks, this.ash]) p.setSizeFactor(px);
  }

  update(dtSec?: number) {
    const dt = dtSec === undefined ? 1 / 60 : dtSec;
    this.smokeRibbon.update(this.ribbonOrigin, dt, this.ribbonRequested, this.power);
    this.ribbonRequested = false;
    this.flameBody.update(this.flameOrigin, dt, this.flameRequested);
    this.flameRequested = false;
    for (const p of [this.sideStream, this.exhale, this.flame, this.sparks, this.ash]) p.update(dt);
  }

  /** 低功耗档（性能看门狗降档联动）：发射率整体乘 p（0~1]，粒子行为/尺寸不变 */
  setPower(p: number) { this.power = p; }

  /** 阴燃侧流烟：调用方每帧以概率/间隔调用 */
  emitSideStream(emberTip: THREE.Vector3, dtSec: number) {
    this.ribbonOrigin.copy(emberTip);
    this.ribbonRequested = true;
    // 阴燃主体完全交给 ribbon；不再生成会在微距画面里膨胀成白云的圆形 puff。
  }

  /** 吐烟：dir 为手指滑动方向（单位向量，y 分量至少 0.2） */
  emitExhale(mouth: THREE.Vector3, dir: THREE.Vector3, spec: CigSpec, strength: number) {
    const n = Math.round((18 + 36 * spec.smokeDensity * strength) * this.power);
    for (let i = 0; i < n; i++) {
      const jitter = new THREE.Vector3((Math.random() - 0.5) * 0.20, (Math.random() - 0.5) * 0.10, (Math.random() - 0.5) * 0.13);
      this.exhale.spawn(mouth,
        dir.clone().multiplyScalar(0.72 + Math.random() * 0.38).add(jitter),
        2.3 + Math.random() * 1.4, 0.55 + Math.random() * 0.35);
    }
    const [r, g, b] = spec.smokeTint;
    // 重着色立即作用于所有在飞粒子（单烟仪式内无感）；RitualFX 为每页实例，跨仪式不复用
    this.exhale.setColors(new THREE.Color(r, g, b).getHex(), EXHALE_COLOR_B);
  }

  /** 火焰：连续焰面每帧跟随 wick；上沿仅以低频率补少量亮屑，避免旧版粒子糊团。 */
  emitFlame(wick: THREE.Vector3, dtSec: number) {
    this.flameOrigin.copy(wick);
    this.flameRequested = true;
    this.flameAcc += dtSec * 8 * this.power;
    while (this.flameAcc >= 1) {
      this.flame.spawn(wick,
        new THREE.Vector3((Math.random() - 0.5) * 0.11, 0.48 + Math.random() * 0.26, (Math.random() - 0.5) * 0.04),
        0.20 + Math.random() * 0.16, 0.45 + Math.random() * 0.35);
      this.flameAcc -= 1;
    }
  }

  /** 火石火星：strike 时一次性爆发 */
  emitSparks(wheel: THREE.Vector3) {
    for (let i = 0; i < 14; i++) {
      this.sparks.spawn(wheel,
        new THREE.Vector3((Math.random() - 0.5) * 1.6, 0.4 + Math.random() * 0.9, (Math.random() - 0.5) * 0.4),
        0.3 + Math.random() * 0.25, 0.5 + Math.random() * 0.5);
    }
  }

  /** 弹灰/灰段断落：dropped 段数 × 碎屑 */
  emitAshFall(tip: THREE.Vector3, dropped: number) {
    for (let s = 0; s < dropped; s++) {
      for (let i = 0; i < 10; i++) {
        this.ash.spawn(tip,
          new THREE.Vector3((Math.random() - 0.5) * 0.5, -0.2 + Math.random() * 0.3, (Math.random() - 0.5) * 0.3),
          0.9 + Math.random() * 0.6, 0.6 + Math.random() * 0.6);
      }
    }
  }

  dispose() {
    this.smokeRibbon.dispose();
    this.flameBody.dispose();
    for (const p of [this.sideStream, this.exhale, this.flame, this.sparks, this.ash]) p.dispose();
  }

  private flameAcc: number;
  private flameRequested: boolean;
  private flameOrigin: THREE.Vector3;
  private power: number;   // 发射率系数（setPower 调），构造函数置 1
  private ribbonRequested: boolean;
  private ribbonOrigin: THREE.Vector3;
}
