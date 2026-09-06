// 打火机行为封装：统一暴露 wheel/wick 世界坐标与击打反馈动画
import * as THREE from 'three-platformize';
import { createZippo } from './assets/zippo';
import { loadLighterModel } from './assets/lighterModel';
import { LighterSpec } from '../domain/types';

const LID_OPEN_ANGLE = 0.95;    // 绕左棱铰链逆时针翻开 ~54°（用户定稿：只翻盖，机身保持不倾）
const INSERT_RISE = 0.24;       // 开盖时内胆升出量（与 zippo.ts 资产 RISE 对齐）

export class LighterMesh {
  group: THREE.Group;
  frameHalfW: number;           // 取景半宽（含开盖姿态外悬）：舞台右缘让边用
  interactionHeight: number;    // 热区计算用模型高度（不参与渲染缩放）
  private wheel: THREE.Object3D | undefined;
  private lid: THREE.Object3D | undefined;
  private insert: THREE.Object3D | undefined;
  private scanModel: boolean;   // lighter.glb 一体扫描资产：源姿态原样展示，内部件不做二次动画
  private strikeAnim: number;   // 搓轮旋转剩余动画量
  // wheelWorld/wickWorld 每帧调用，复用同一 scratch 避免 GC（同 CigaretteMesh.tipScratch 模式）
  // 返回引用会被后续调用改写——调用方不得持有
  private wScratch: THREE.Vector3;
  private wickAnchor: THREE.Object3D | undefined; // wick/chimney 火焰锚点构造期一次解析（免每帧 getObjectByName 树遍历）
  private anchorWarned: boolean; // 锚点缺失只告警一次（fallback 每帧调用，不刷屏）
  private lidAngle: number;     // 翻盖当前角（0=关，负=开）：真机禁类字段，全部入构造函数
  private lidTarget: number;
  private insSlide: number;     // 内胆当前升出量（zippo 专属：开盖先升胆后甩盖，闭盖反向）
  private insTarget: number;

  /** 异步工厂：扫描款展示各自 GLB（加载失败回落 procedural zippo，仪式不因资产缺席黑屏）。 */
  static async create(spec: LighterSpec): Promise<LighterMesh> {
    let group: THREE.Group;
    let scan = false;
    try {
      group = await loadLighterModel(spec.id);
      scan = true;
    } catch (e: any) {
      console.warn('lighter glb load failed, fallback procedural zippo:', spec.id, e && (e.message || e));
      group = createZippo();
    }
    return new LighterMesh(spec, group, scan);
  }

  private constructor(spec: LighterSpec, group: THREE.Group, scanModel: boolean) {
    this.strikeAnim = 0;
    this.wScratch = new THREE.Vector3();
    this.anchorWarned = false;
    this.lidAngle = 0;
    this.lidTarget = 0;
    this.insSlide = 0;
    this.insTarget = 0;
    this.scanModel = scanModel;
    const assetHalfW = (group.userData as any).frameHalfW;
    const assetHeight = (group.userData as any).modelHeight;
    this.frameHalfW = scanModel && typeof assetHalfW === 'number' ? assetHalfW : 0.40;
    this.interactionHeight = scanModel && typeof assetHeight === 'number' ? assetHeight : 1.0;
    this.group = group;
    this.group.scale.setScalar(0.9);
    this.wheel = this.group.getObjectByName('wheel');
    this.lid = this.group.getObjectByName('lid');
    this.insert = this.group.getObjectByName('insert');
    // 火焰锚点：wick 优先、chimney 兜底（Object3D 恒真值，|| 语义与 ?? 等价且真机安全）
    this.wickAnchor = this.group.getObjectByName('wick') || this.group.getObjectByName('chimney');
  }

  /** 搓轮手势：每次击打调用，轮子快转 240° 衰减 */
  onStrike() { this.strikeAnim = 1; }

  /** 上盖开（煤油机）：false 关 / true 开。lighter.glb 是一体网格，资产模式保持源姿态不变。 */
  setLidOpen(open: boolean) {
    if (this.scanModel) return;
    this.lidTarget = open ? LID_OPEN_ANGLE : 0;
    this.insTarget = open ? INSERT_RISE : 0;
  }

  update(dtSec: number) {
    if (this.scanModel) return;   // 一体资产：视觉严格跟随源文件，击打反馈由火星与音效承担
    if (this.strikeAnim > 0) {
      if (!this.wheel) return;
      // 轮体 rotation.z=π/2 使圆柱轴指向父系 X；Euler 'XYZ' 下 R=Rx·Ry·Rz，增量 .x 是绕父系 X 轴旋转，
      // 且 y=0，故恰为绕轮自身轮轴自转
      // ω = strikeAnim·42 且 strikeAnim 以 5/s 衰减 → 0.2s 内积分 42·0.1 = 4.2 rad ≈ 240°，兑现 onStrike 文档
      this.wheel.rotation.x += dtSec * this.strikeAnim * 42;
      this.strikeAnim = Math.max(0, this.strikeAnim - dtSec * 5);
    }
    // 开合缓动：内胆指数趋近快一档（15/s vs 10/s）——升胆先于甩盖，烟囱躲开翻盖扫掠轨迹防穿模
    if (this.insert && this.insSlide !== this.insTarget) {
      this.insSlide += (this.insTarget - this.insSlide) * Math.min(1, dtSec * 15);
      if (Math.abs(this.insTarget - this.insSlide) < 0.004) this.insSlide = this.insTarget;
      this.insert.position.y = this.insSlide - INSERT_RISE;   // 资产构造即闭盖态（-RISE），滑移量叠加其上
    }
    if (this.lid && this.lidAngle !== this.lidTarget) {
      this.lidAngle += (this.lidTarget - this.lidAngle) * Math.min(1, dtSec * 10);
      if (Math.abs(this.lidTarget - this.lidAngle) < 0.01) this.lidAngle = this.lidTarget;
      this.lid.rotation.z = this.lidAngle;   // 左棱铰链：绕 Z 逆时针（正角）向左翻开；机身不跟随翻转（用户定稿）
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
