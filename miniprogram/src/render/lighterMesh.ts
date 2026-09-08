// 打火机行为封装：统一暴露 wheel/wick 世界坐标与击打反馈动画
import * as THREE from 'three-platformize';
import { createZippo } from './assets/zippo';
import { loadLighterModel } from './assets/lighterModel';
import { LighterSpec } from '../domain/types';

const LID_OPEN_ANGLE = 0.95;
const INSERT_RISE = 0.24;

export class LighterMesh {
  group: THREE.Group;
  frameHalfW: number;
  interactionHeight: number;
  private wheel: THREE.Object3D | undefined;
  private lid: THREE.Object3D | undefined;
  private insert: THREE.Object3D | undefined;
  private scanModel: boolean;
  private strikeAnim: number;
  private strikeProxy: THREE.Group | null;
  private strikeFocused: boolean;
  private wScratch: THREE.Vector3;
  private wickAnchor: THREE.Object3D | undefined;
  private anchorWarned: boolean;
  private lidAngle: number;
  private lidTarget: number;
  private insSlide: number;
  private insTarget: number;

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
    this.strikeProxy = null;
    this.strikeFocused = false;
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
    this.wickAnchor = this.group.getObjectByName('wick') || this.group.getObjectByName('chimney');

    // Scan GLBs are often a single mesh, so there is no physical wheel node to
    // rotate. Add a tiny metal proxy exactly at the calibrated wheel anchor and
    // only reveal it in STRIKE. The gesture now moves something visible rather
    // than acting like an invisible button.
    if (scanModel && this.wheel) {
      const proxy = new THREE.Group();
      proxy.name = 'strikeWheelProxy';
      const metal = new THREE.MeshStandardMaterial({ color: 0xb89b72, metalness: .92, roughness: .28 });
      const dark = new THREE.MeshStandardMaterial({ color: 0x5b4b37, metalness: .82, roughness: .42 });
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(.058, .058, .046, 28), metal);
      drum.rotation.x = Math.PI / 2;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.060, .007, 8, 28), dark);
      ring.position.z = .026;
      proxy.add(drum, ring);
      proxy.position.copy(this.wheel.position);
      proxy.position.z += .035;
      proxy.visible = false;
      this.group.add(proxy);
      this.strikeProxy = proxy;
    }
  }

  onStrike() { this.strikeAnim = 1; }

  setStrikeFocused(active: boolean) {
    this.strikeFocused = active;
    if (this.strikeProxy) this.strikeProxy.visible = active;
  }

  /** Finger-driven preview before the strike commits. Negative dy means upward. */
  setStrikeDrag(dyPx: number) {
    if (!this.strikeProxy || !this.strikeFocused) return;
    this.strikeProxy.rotation.z = Math.max(-2.5, Math.min(2.5, -dyPx * .035));
  }

  setLidOpen(open: boolean) {
    if (this.scanModel) return;
    this.lidTarget = open ? LID_OPEN_ANGLE : 0;
    this.insTarget = open ? INSERT_RISE : 0;
  }

  update(dtSec: number) {
    // Proxy animation remains available even when the source GLB is one piece.
    if (this.strikeAnim > 0) {
      if (this.scanModel && this.strikeProxy) {
        this.strikeProxy.visible = true;
        this.strikeProxy.rotation.z -= dtSec * this.strikeAnim * 42;
        this.strikeAnim = Math.max(0, this.strikeAnim - dtSec * 5);
        if (this.strikeAnim === 0 && !this.strikeFocused) this.strikeProxy.visible = false;
      } else if (this.wheel) {
        this.wheel.rotation.x += dtSec * this.strikeAnim * 42;
        this.strikeAnim = Math.max(0, this.strikeAnim - dtSec * 5);
      }
    }

    if (this.scanModel) return;
    if (this.insert && this.insSlide !== this.insTarget) {
      this.insSlide += (this.insTarget - this.insSlide) * Math.min(1, dtSec * 15);
      if (Math.abs(this.insTarget - this.insSlide) < 0.004) this.insSlide = this.insTarget;
      this.insert.position.y = this.insSlide - INSERT_RISE;
    }
    if (this.lid && this.lidAngle !== this.lidTarget) {
      this.lidAngle += (this.lidTarget - this.lidAngle) * Math.min(1, dtSec * 10);
      if (Math.abs(this.lidTarget - this.lidAngle) < 0.01) this.lidAngle = this.lidTarget;
      this.lid.rotation.z = this.lidAngle;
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
      if (!this.anchorWarned) { console.warn('lighter anchor missing:', name); this.anchorWarned = true; }
      this.group.getWorldPosition(this.wScratch);
    }
    return this.wScratch;
  }
}
