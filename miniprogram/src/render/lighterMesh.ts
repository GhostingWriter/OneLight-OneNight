// 打火机行为封装：统一暴露 wheel/wick 世界坐标与击打反馈动画
import * as THREE from 'three-platformize';
import { createBluebox } from './assets/bluebox';
import { createBrassCourier } from './assets/brassCourier';
import { LighterSpec } from '../domain/types';

export class LighterMesh {
  group: THREE.Group;
  private wheel: THREE.Object3D | undefined;
  private lid: THREE.Object3D | undefined;
  private strikeAnim: number;   // 搓轮旋转剩余动画量
  // wheelWorld/wickWorld 每帧调用，复用同一 scratch 避免 GC（同 CigaretteMesh.tipScratch 模式）
  // 返回引用会被后续调用改写——调用方不得持有
  private wScratch: THREE.Vector3;
  private wickAnchor: THREE.Object3D | undefined; // wick/chimney 火焰锚点构造期一次解析（免每帧 getObjectByName 树遍历）
  private anchorWarned: boolean; // 锚点缺失只告警一次（fallback 每帧调用，不刷屏）

  constructor(spec: LighterSpec) {
    // 类字段初始化器入构造函数（ES2022 类字段真机不支持，全项目禁用）
    this.strikeAnim = 0;
    this.wScratch = new THREE.Vector3();
    this.anchorWarned = false;
    this.group = spec.id === 'brass' ? createBrassCourier() : createBluebox();
    this.group.scale.setScalar(0.9);
    this.wheel = this.group.getObjectByName('wheel');
    this.lid = this.group.getObjectByName('lid');
    // 火焰锚点：wick 优先、chimney 兜底（Object3D 恒真值，|| 语义与 ?? 等价且真机安全）
    this.wickAnchor = this.group.getObjectByName('wick') || this.group.getObjectByName('chimney');
  }

  /** 搓轮手势：每次击打调用，轮子快转 240° 衰减 */
  onStrike() { this.strikeAnim = 1; }

  /** 上盖开（煤油机）：false 关 / true 开 */
  setLidOpen(open: boolean) {
    if (this.lid) this.lid.rotation.x = open ? -Math.PI * 0.55 : 0;
  }

  update(dtSec: number) {
    if (this.strikeAnim > 0) {
      if (!this.wheel) return;
      // 轮体 rotation.z=π/2 使圆柱轴指向父系 X；Euler 'XYZ' 下 R=Rx·Ry·Rz，增量 .x 是绕父系 X 轴旋转，
      // 且 y=0，故恰为绕轮自身轮轴自转
      // ω = strikeAnim·42 且 strikeAnim 以 5/s 衰减 → 0.2s 内积分 42·0.1 = 4.2 rad ≈ 240°，兑现 onStrike 文档
      this.wheel.rotation.x += dtSec * this.strikeAnim * 42;
      this.strikeAnim = Math.max(0, this.strikeAnim - dtSec * 5);
    }
  }

  wheelWorld(): THREE.Vector3 { return this._world('wheel'); }
  wickWorld(): THREE.Vector3 { return this._worldObj(this.wickAnchor, 'wick'); }

  private _world(name: string): THREE.Vector3 {
    return this._worldObj(this.group.getObjectByName(name), name);
  }

  private _worldObj(obj: THREE.Object3D | undefined, name: string): THREE.Vector3 {
    if (obj) obj.getWorldPosition(this.wScratch);
    else {
      // 锚点缺失：回落到 group 原点（否则火焰从中心静默发射），一次性告警便于发现资产命名回归
      if (!this.anchorWarned) { console.warn('lighter anchor missing:', name); this.anchorWarned = true; }
      this.group.getWorldPosition(this.wScratch);
    }
    return this.wScratch;
  }
}
