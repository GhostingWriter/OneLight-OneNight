// 打火机行为封装：统一暴露 wheel/wick 世界坐标与击打反馈动画
import * as THREE from 'three-platformize';
import { createBluebox } from './assets/bluebox';
import { createBrassCourier } from './assets/brassCourier';
import { LighterSpec } from '../domain/types';

export class LighterMesh {
  group: THREE.Group;
  private wheel: THREE.Object3D | undefined;
  private lid: THREE.Object3D | undefined;
  private strikeAnim = 0;   // 搓轮旋转剩余动画量
  // wheelWorld/wickWorld 每帧调用，复用同一 scratch 避免 GC（同 CigaretteMesh.tipScratch 模式）
  // 返回引用会被后续调用改写——调用方不得持有
  private wScratch = new THREE.Vector3();

  constructor(spec: LighterSpec) {
    this.group = spec.id === 'brass' ? createBrassCourier() : createBluebox();
    this.group.scale.setScalar(0.9);
    this.wheel = this.group.getObjectByName('wheel');
    this.lid = this.group.getObjectByName('lid');
  }

  /** 搓轮手势：每次击打调用，轮子快转 240° 衰减 */
  onStrike() { this.strikeAnim = 1; }

  /** 上盖开（煤油机）：false 关 / true 开 */
  setLidOpen(open: boolean) {
    if (this.lid) this.lid.rotation.x = open ? -Math.PI * 0.55 : 0;
  }

  update(dtSec: number) {
    if (this.strikeAnim > 0) {
      // 轮体 rotation.z=π/2 使圆柱轴指向父系 X；Euler 'XYZ' 下 R=Rx·Ry·Rz，增量 .x 是绕父系 X 轴旋转，
      // 且 y=0，故恰为绕轮自身轮轴自转
      this.wheel!.rotation.x += dtSec * this.strikeAnim * 24;
      this.strikeAnim = Math.max(0, this.strikeAnim - dtSec * 5);
    }
  }

  wheelWorld(): THREE.Vector3 { return this._world('wheel'); }
  wickWorld(): THREE.Vector3 { return this._world(this.group.getObjectByName('wick') ? 'wick' : 'chimney'); }

  private _world(name: string): THREE.Vector3 {
    const obj = this.group.getObjectByName(name);
    (obj || this.group).getWorldPosition(this.wScratch);
    return this.wScratch;
  }
}
