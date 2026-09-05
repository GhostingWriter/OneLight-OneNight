// 粒子系统编队：一个 RitualFX 持有全部子系统，按状态机事件驱动
// 数值为初版调参基线，执行者可在 ±40% 内微调手感后回填本文件
import * as THREE from 'three-platformize';
import { ParticleSystem, getSmokePuffTexture, getFlameCoreTexture } from './particleCore';
import { CigSpec } from '../domain/types';

// 吐烟渐变冷端：构造基线与 setColors 重着色共用同一常量（首次吐烟不再悄悄改调色）
const EXHALE_COLOR_B = 0x7a7e88;

export class RitualFX {
  sideStream: ParticleSystem;   // 静置阴燃的细烟
  exhale: ParticleSystem;       // 吐烟大团
  flame: ParticleSystem;        // 打火机火焰（橙焰层）
  sparks: ParticleSystem;       // 火石火星
  ash: ParticleSystem;          // 烟灰碎屑

  constructor() {
    this.flameAcc = 0;   // 类字段初始化器入构造函数（ES2022 类字段真机不支持，全项目禁用）
    this.power = 1;
    this.sideStream = new ParticleSystem({
      max: 300, blending: THREE.NormalBlending,
      colorA: 0xc9ccd4, colorB: 0x565a63, opacity: 0.34,
      scaleStart: 3, scaleEnd: 30, turbulence: 0.55, gravity: -0.4,
      tex: getSmokePuffTexture(),
    });
    this.exhale = new ParticleSystem({
      max: 500, blending: THREE.NormalBlending,
      colorA: 0xd8dae0, colorB: EXHALE_COLOR_B, opacity: 0.40,
      scaleStart: 8, scaleEnd: 72, turbulence: 0.7, gravity: -0.25,
      tex: getSmokePuffTexture(),
    });
    this.flame = new ParticleSystem({
      max: 220, blending: THREE.AdditiveBlending,
      colorA: 0xfff6c8, colorB: 0xff7a1e, opacity: 0.95,   // 白炽芯→亮橙焰边
      // 尺寸必须低于着色器 256px 硬上限（旧值 11/7 全被钳在 256 糊成大团——"缩小无效"根因）；
      // 128px 焰芯贴图 + 纵向拉长不旋转 = 纤细立式焰柱；0.55 起始让相邻粒子融成连续焰体。
      // 重力只留微量：正重力过大时老粒子被拽回下坠，与上升新粒子叠成"串珠"
      scaleStart: 0.55, scaleEnd: 0.25, turbulence: 0.04, gravity: 0.1,
      spin: 0, stretch: 0.48, tex: getFlameCoreTexture(),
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
    for (const p of [this.sideStream, this.exhale, this.flame, this.sparks, this.ash]) scene.add(p.points);
  }

  /** 点尺寸透视因子：预期传 drawingBufferHeight * 0.5，转发至全部子系统 */
  setSizeFactor(px: number) {
    for (const p of [this.sideStream, this.exhale, this.flame, this.sparks, this.ash]) p.setSizeFactor(px);
  }

  update(dtSec?: number) { for (const p of [this.sideStream, this.exhale, this.flame, this.sparks, this.ash]) p.update(dtSec); }

  /** 低功耗档（性能看门狗降档联动）：发射率整体乘 p（0~1]，粒子行为/尺寸不变 */
  setPower(p: number) { this.power = p; }

  /** 阴燃侧流烟：调用方每帧以概率/间隔调用 */
  emitSideStream(emberTip: THREE.Vector3, dtSec: number) {
    if (Math.random() < dtSec * 9 * this.power) {   // 平均 ~9 粒/秒（power=1）
      this.sideStream.spawn(emberTip,
        new THREE.Vector3((Math.random() - 0.5) * 0.12, 0.55 + Math.random() * 0.3, (Math.random() - 0.5) * 0.05),
        3.5 + Math.random() * 2.5, 0.7 + Math.random() * 0.5);
    }
  }

  /** 吐烟：dir 为手指滑动方向（单位向量，y 分量至少 0.2） */
  emitExhale(mouth: THREE.Vector3, dir: THREE.Vector3, spec: CigSpec, strength: number) {
    const n = Math.round((30 + 60 * spec.smokeDensity * strength) * this.power);
    for (let i = 0; i < n; i++) {
      const jitter = new THREE.Vector3((Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.15, (Math.random() - 0.5) * 0.2);
      this.exhale.spawn(mouth,
        dir.clone().multiplyScalar(0.8 + Math.random() * 0.5).add(jitter),
        2.8 + Math.random() * 2.2, 0.8 + Math.random() * 0.6);
    }
    const [r, g, b] = spec.smokeTint;
    // 重着色立即作用于所有在飞粒子（单烟仪式内无感）；RitualFX 为每页实例，跨仪式不复用
    this.exhale.setColors(new THREE.Color(r, g, b).getHex(), EXHALE_COLOR_B);
  }

  /** 火焰：打火机燃烧期间每帧调用（内部按 120 粒/秒累积发射，低功耗档减半） */
  emitFlame(wick: THREE.Vector3, dtSec: number) {
    this.flameAcc += dtSec * 120 * this.power;
    while (this.flameAcc >= 1) {
      this.flame.spawn(wick,
        new THREE.Vector3((Math.random() - 0.5) * 0.06, 0.85 + Math.random() * 0.35, (Math.random() - 0.5) * 0.06),
        0.22 + Math.random() * 0.2, 0.55 + Math.random() * 0.35);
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

  dispose() { for (const p of [this.sideStream, this.exhale, this.flame, this.sparks, this.ash]) p.dispose(); }

  private flameAcc: number;
  private power: number;   // 发射率系数（setPower 调），构造函数置 1
}
