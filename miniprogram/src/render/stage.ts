// 仪式舞台 V3：玩法状态仍由 Director 管理；本文件只负责镜头、物件编排和直接操控反馈。
// 核心原则：屏幕中心属于当前动作；任意时刻最多一个主体 + 一个交互目标；不用的器物必须退场。
import * as THREE from 'three-platformize';
import { CigaretteMesh } from './cigaretteMesh';
import { LighterMesh } from './lighterMesh';
import { RitualFX } from './particles';
import { CigSpec, LighterSpec } from '../domain/types';
import { makeEnvTexture } from './env';
import { makeNightDriveBackdropTexture } from './textures';
import { RitualHotspot } from '../game/ritualInput';
import { loadAshtrayModel } from './assets/ashtrayModel';
import { RITUAL_SHOTS, RitualShot, CigShotPose, LighterShotPose, AshtrayShotPose } from './ritualShots';

// 点烟页模型尺寸的唯一调节点。GLB 加载后已归一化：打火机高度=1，烟灰缸外径=1。
export const RITUAL_LIGHTER_SCALE_BY_ID: Record<string, number> = {
  brass: .72,
  lighter1: .74,
  lighter2: .72,
  lighter3: .72,
  lighter4: .74,
  engraved: .72,
};
export const RITUAL_ASHTRAY_SCALE = .68;

const PHASE_SHOT: Record<string, RitualShot> = {
  PICK: 'PICK_OBJECT',
  STRIKE: 'STRIKE_CLOSEUP',
  LIGHT: 'LIGHT_COMPOSE',
  SMOKE: 'SMOKE_HERO',
  STUB: 'STUB_CONTACT',
  ARCHIVE: 'ARCHIVE',
};

export class RitualStage {
  private keyLight: THREE.SpotLight;
  private keyTarget: THREE.Object3D;
  private fillLight: THREE.PointLight;
  private emberLight: THREE.PointLight;
  private flameLight: THREE.PointLight;
  private envTex: THREE.Texture | null;
  private backdropTex: THREE.Texture | null;
  private backdrop: THREE.Mesh;
  private camera: THREE.PerspectiveCamera;
  private camBaseZ: number;
  private pushIn: number;
  private ashtray: THREE.Group;
  private cigTarget: THREE.Vector3;
  private cigScaleTarget: THREE.Vector3;
  private cigRotXTarget: number;
  private cigRotZTarget: number;
  private lighterTarget: THREE.Vector3;
  private lighterScaleBase: number;
  private lighterScaleTarget: THREE.Vector3;
  private ashtrayTarget: THREE.Vector3;
  private ashtrayScaleTarget: THREE.Vector3;
  private phase: string;
  private currentShot: RitualShot;
  private poseStiffness: number;
  private exhaleLocal: THREE.Vector3;
  private dragStartScreen: THREE.Vector2;
  private dragBaseTarget: THREE.Vector3;
  private dragManualTarget: THREE.Vector3;
  private draggingCig: boolean;
  private lightMagnet: boolean;
  exhaleOrigin: THREE.Vector3;
  cig: CigaretteMesh;
  lighter!: LighterMesh;
  fx: RitualFX;

  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera, cigSpec: CigSpec, ashtray?: THREE.Group) {
    this.envTex = null;
    this.backdropTex = null;
    this.pushIn = 0;
    this.ashtray = ashtray || this.buildFallbackAshtray();
    this.cigTarget = new THREE.Vector3();
    this.cigScaleTarget = new THREE.Vector3(1, 1, 1);
    this.cigRotXTarget = 0;
    this.cigRotZTarget = -.62;
    this.lighterTarget = new THREE.Vector3();
    this.lighterScaleBase = 1;
    this.lighterScaleTarget = new THREE.Vector3(1, 1, 1);
    this.ashtrayTarget = new THREE.Vector3(0, -2.2, 2.0);
    this.ashtrayScaleTarget = new THREE.Vector3(.001, .001, .001);
    this.phase = 'PICK';
    this.currentShot = 'OPENING';
    this.poseStiffness = RITUAL_SHOTS.OPENING.stiffness;
    this.exhaleLocal = new THREE.Vector3();
    this.exhaleOrigin = new THREE.Vector3();
    this.dragStartScreen = new THREE.Vector2();
    this.dragBaseTarget = new THREE.Vector3();
    this.dragManualTarget = new THREE.Vector3();
    this.draggingCig = false;
    this.lightMagnet = false;
    this.fx = new RitualFX();

    scene.background = new THREE.Color(0x130d09);
    scene.fog = new THREE.Fog(0x130d09, 7, 16);
    this.envTex = makeEnvTexture();
    scene.environment = this.envTex;
    scene.add(new THREE.HemisphereLight(0x4a4136, 0x161009, 0.4));
    this.keyLight = new THREE.SpotLight(0xffe4c4, 2.0, 18, 0.75, 0.9, 1);
    this.keyTarget = new THREE.Object3D();
    this.keyLight.target = this.keyTarget;
    this.fillLight = new THREE.PointLight(0xd8c2aa, 0.4, 12);
    this.emberLight = new THREE.PointLight(0xef3512, 0, 2.4);
    this.flameLight = new THREE.PointLight(0xffa24a, 0, 3.2);
    const rim = new THREE.DirectionalLight(0x9a8570, 1.0);
    rim.position.set(-1.5, 3, -2.5);
    scene.add(this.keyLight, this.keyTarget, this.fillLight, this.emberLight, this.flameLight, rim);

    this.backdropTex = makeNightDriveBackdropTexture();
    this.backdrop = new THREE.Mesh(
      new THREE.PlaneGeometry(7, 7),
      new THREE.MeshBasicMaterial({ map: this.backdropTex, depthWrite: false, fog: false }),
    );
    this.backdrop.position.set(0, 0, -2.5);
    this.backdrop.renderOrder = -1;
    scene.add(this.backdrop);

    this.camera = camera;
    this.camBaseZ = camera.position.z;

    this.cig = new CigaretteMesh(cigSpec);
    // 初始位置只负责避免异步装配前闪到原点；真正构图由 OPENING shot 接管。
    this.cig.group.position.set(-.45, -.85, 2.6);
    this.cig.group.rotation.set(.18, 0, -.88);
    this.cigTarget.copy(this.cig.group.position);
    scene.add(this.cig.group);

    this.keyLight.position.set(1.6, 1.1, 3.8);
    this.keyTarget.position.set(0, -.1, 2.6);
    this.fillLight.position.set(-2.2, -.2, 3.6);

    this.ashtray.scale.setScalar(.001);
    this.ashtray.position.copy(this.ashtrayTarget);
    scene.add(this.ashtray);
    this.fx.addTo(scene);
  }

  /** 异步工厂：打火机与烟灰缸就位后立即建立 OPENING 构图。 */
  static async create(scene: THREE.Scene, camera: THREE.PerspectiveCamera, cigSpec: CigSpec, lighterSpec: LighterSpec): Promise<RitualStage> {
    const ashtrayPromise = loadAshtrayModel().catch((error: any) => {
      console.warn('ashtray glb load failed, fallback procedural tray:', error && (error.message || error));
      return undefined;
    });
    const results = await Promise.all([ashtrayPromise, LighterMesh.create(lighterSpec)]);
    const s = new RitualStage(scene, camera, cigSpec, results[0]);
    s.lighter = results[1];
    const lScale = RITUAL_LIGHTER_SCALE_BY_ID[lighterSpec.id] || .72;
    s.lighter.group.scale.setScalar(lScale);
    s.lighterScaleBase = lScale;
    s.lighterScaleTarget.setScalar(lScale);
    s.lighter.group.position.set(.55, -.75, 2.6);
    s.lighter.group.rotation.y = 0;
    s.lighterTarget.copy(s.lighter.group.position);
    scene.add(s.lighter.group);
    s.setShot('OPENING');
    return s;
  }

  /** 屏幕归一化坐标映射到指定 worldZ 的相机平面。 */
  private screenWorld(screen: [number, number], worldZ: number): THREE.Vector3 {
    const depth = Math.max(.25, this.camBaseZ - worldZ);
    const halfH = Math.tan(this.camera.fov * Math.PI / 360) * depth;
    const halfW = halfH * this.camera.aspect;
    return new THREE.Vector3((screen[0] * 2 - 1) * halfW, (1 - screen[1] * 2) * halfH, worldZ);
  }

  private setCigPose(pose: CigShotPose) {
    const worldZ = this.camBaseZ - pose.depth;
    const desiredAnchor = this.screenWorld(pose.screen, worldZ);
    this.cig.group.updateMatrixWorld(true);
    const localAnchor = this.cig.group.worldToLocal(this.cig.emberTipWorld().clone());
    const offset = localAnchor
      .multiplyScalar(pose.scale)
      .applyEuler(new THREE.Euler(pose.rotX, 0, pose.rotZ));
    this.cigTarget.copy(desiredAnchor).sub(offset);
    this.cigScaleTarget.setScalar(pose.scale);
    this.cigRotXTarget = pose.rotX;
    this.cigRotZTarget = pose.rotZ;
  }

  private lighterAnchorLocal(anchor: LighterShotPose['anchor']): THREE.Vector3 {
    if (anchor === 'center') return new THREE.Vector3(0, this.lighter.interactionHeight * .46, 0);
    this.lighter.group.updateMatrixWorld(true);
    const world = anchor === 'wheel' ? this.lighter.wheelWorld().clone() : this.lighter.wickWorld().clone();
    return this.lighter.group.worldToLocal(world);
  }

  private setLighterPose(pose: LighterShotPose) {
    const targetScale = this.lighterScaleBase * pose.scale;
    const worldZ = this.camBaseZ - pose.depth;
    const desiredAnchor = this.screenWorld(pose.screen, worldZ);
    const localAnchor = this.lighterAnchorLocal(pose.anchor).multiplyScalar(targetScale);
    this.lighterTarget.copy(desiredAnchor).sub(localAnchor);
    this.lighterScaleTarget.setScalar(targetScale);
  }

  private setAshtrayPose(pose: AshtrayShotPose) {
    const worldZ = this.camBaseZ - pose.depth;
    this.ashtrayTarget.copy(this.screenWorld(pose.screen, worldZ));
    this.ashtrayScaleTarget.setScalar(RITUAL_ASHTRAY_SCALE * pose.scale);
  }

  /** 单一分镜入口。缺席的烟灰缸自动退到画面外。 */
  setShot(shot: RitualShot) {
    const spec = RITUAL_SHOTS[shot];
    this.currentShot = shot;
    this.poseStiffness = spec.stiffness;
    if (spec.cig) this.setCigPose(spec.cig);
    if (spec.lighter && this.lighter) this.setLighterPose(spec.lighter);
    if (spec.ashtray) this.setAshtrayPose(spec.ashtray);
    else {
      this.ashtrayTarget.copy(this.screenWorld([.50, 1.12], this.camBaseZ - 3.8));
      this.ashtrayScaleTarget.setScalar(.001);
    }
    if (shot !== 'LIGHT_CONTACT') this.lightMagnet = false;
  }

  /** Director phase → 默认镜头。Opening 由页面层在初次 PICK 前暂时覆盖。 */
  setPhasePose(phase: string) {
    this.phase = phase;
    this.draggingCig = false;
    this.lightMagnet = false;
    this.setShot(PHASE_SHOT[phase] || 'PICK_OBJECT');
  }

  /** LIGHT / 结束拖拽共用：烟真正跟手，但只跟 72%，保留器物重量。 */
  beginCigDrag(screenX: number, screenY: number) {
    this.draggingCig = true;
    this.dragStartScreen.set(screenX, screenY);
    this.dragBaseTarget.copy(this.cigTarget);
    this.dragManualTarget.copy(this.cigTarget);
  }

  updateCigDrag(screenX: number, screenY: number, width: number, height: number, weight = .72) {
    if (!this.draggingCig || this.lightMagnet) return;
    const depth = Math.max(.4, this.camBaseZ - this.dragBaseTarget.z);
    const halfH = Math.tan(this.camera.fov * Math.PI / 360) * depth;
    const halfW = halfH * this.camera.aspect;
    const dxWorld = (screenX - this.dragStartScreen.x) * (halfW * 2 / Math.max(1, width)) * weight;
    const dyWorld = -(screenY - this.dragStartScreen.y) * (halfH * 2 / Math.max(1, height)) * weight;
    this.dragManualTarget.copy(this.dragBaseTarget).add(new THREE.Vector3(dxWorld, dyWorld, 0));
    this.cigTarget.copy(this.dragManualTarget);
    this.poseStiffness = 8.2;
  }

  /** 进入火苗吸附区后，控制权从手指平滑交给 LIGHT_CONTACT 构图。 */
  setLightContact(active: boolean) {
    if (this.phase !== 'LIGHT') return;
    if (active) {
      if (this.lightMagnet) return;
      this.lightMagnet = true;
      this.setShot('LIGHT_CONTACT');
      this.lightMagnet = true;
    } else if (this.lightMagnet) {
      this.lightMagnet = false;
      this.currentShot = 'LIGHT_COMPOSE';
      this.poseStiffness = 7.2;
      this.cigTarget.copy(this.dragManualTarget);
    }
  }

  endCigDrag(resetToShot = true) {
    this.draggingCig = false;
    if (!resetToShot || this.lightMagnet) return;
    if (this.phase === 'LIGHT') this.setShot('LIGHT_COMPOSE');
    else if (this.phase === 'SMOKE' && this.currentShot !== 'STUB_REVEAL') this.setShot('SMOKE_HERO');
  }

  /** 用户向下拖烟时，烟灰缸不是突然出现，而是按拖拽进度从下方被“带”进镜头。 */
  setStubReveal(progress: number) {
    const p = Math.max(0, Math.min(1, progress));
    const spec = RITUAL_SHOTS.STUB_REVEAL;
    const tray = spec.ashtray!;
    this.currentShot = 'STUB_REVEAL';
    this.poseStiffness = spec.stiffness;
    if (spec.lighter) this.setLighterPose(spec.lighter);
    const y = 1.08 + (tray.screen[1] - 1.08) * p;
    const worldZ = this.camBaseZ - tray.depth;
    this.ashtrayTarget.copy(this.screenWorld([tray.screen[0], y], worldZ));
    this.ashtrayScaleTarget.setScalar(Math.max(.001, RITUAL_ASHTRAY_SCALE * tray.scale * p));
  }

  /** 每帧：火光、氛围漂移、镜头目标缓动。 */
  update(dtSec: number, tMs: number, emberIntensity: number, flameLit: boolean) {
    this.emberLight.position.copy(this.cig.emberTipWorld());
    const emberFlick = 0.86 + 0.10 * Math.sin(tMs * 0.017) + 0.04 * Math.sin(tMs * 0.047 + 1.1);
    this.emberLight.intensity = emberIntensity * 2.8 * emberFlick;
    if (flameLit) {
      this.flameLight.position.copy(this.lighter.wickWorld());
      const contactBoost = this.currentShot === 'LIGHT_CONTACT' ? 1.24 : 1;
      this.flameLight.intensity = contactBoost * 2.0 * (0.76 + 0.17 * Math.sin(tMs * 0.021) + 0.07 * Math.sin(tMs * 0.055 + 1.3));
    } else this.flameLight.intensity = 0;

    this.backdrop.position.x = Math.sin(tMs * 0.00016) * 0.16;
    this.backdrop.position.y = Math.sin(tMs * 0.00011 + 1.2) * 0.06;
    const poseEase = Math.min(1, dtSec * this.poseStiffness);
    this.cig.group.position.lerp(this.cigTarget, poseEase);
    this.cig.group.scale.lerp(this.cigScaleTarget, poseEase);
    this.cig.group.rotation.x += (this.cigRotXTarget - this.cig.group.rotation.x) * poseEase;
    this.cig.group.rotation.z += (this.cigRotZTarget - this.cig.group.rotation.z) * poseEase;
    this.exhaleOrigin.copy(this.cig.group.localToWorld(this.exhaleLocal.set(0, .16, -.18)));
    this.lighter.group.position.lerp(this.lighterTarget, poseEase);
    this.lighter.group.scale.lerp(this.lighterScaleTarget, poseEase);
    this.ashtray.position.lerp(this.ashtrayTarget, poseEase);
    this.ashtray.scale.lerp(this.ashtrayScaleTarget, poseEase);
    this.lighter.update(dtSec);
    this.fx.update(dtSec);
  }

  /** 相机生命感：常态几乎不可察；吸气时轻微 push-in。 */
  updateCamera(dtSec: number, tMs: number, inhaling: boolean) {
    const target = inhaling ? 0.13 : 0;
    this.pushIn += (target - this.pushIn) * Math.min(1, dtSec * 2.6);
    this.camera.position.z = this.camBaseZ - this.pushIn;
    this.camera.position.x = Math.sin(tMs * 0.00019) * 0.013;
    this.camera.position.y = Math.sin(tMs * 0.00031 + 2.0) * 0.009;
  }

  /** 真实 3D 锚点投影为逻辑触摸热区；V3 不再把这些 hitbox 画给用户看。 */
  projectHotspots(width: number, height: number): RitualHotspot[] {
    const minSide = Math.min(width, height);
    const spots: RitualHotspot[] = [];
    const push = (id: any, world: THREE.Vector3, radius: number) => {
      const projected = world.clone().project(this.camera);
      spots.push({ id: id, x: (projected.x + 1) * width / 2, y: (1 - projected.y) * height / 2, radius: minSide * radius });
    };
    const lighterCenter = this.lighter.group.localToWorld(new THREE.Vector3(0, this.lighter.interactionHeight * .46, 0));
    const cigCenter = this.cig.group.localToWorld(new THREE.Vector3(0, this.phase === 'SMOKE' ? .82 : .62, 0));
    push('lighter', lighterCenter, .18);
    push('wheel', this.lighter.wheelWorld().clone(), .11);
    push('wick', this.lighter.wickWorld().clone(), .11);
    push('cigarette', cigCenter, .16);
    push('ember', this.cig.emberTipWorld().clone(), .12);
    if (this.phase === 'STUB' || this.phase === 'ARCHIVE' || this.currentShot === 'STUB_REVEAL' || this.currentShot === 'STUB_CONTACT') {
      push('ashtray', this.ashtrayTargetWorld(), .21);
    }
    return spots;
  }

  debugAssets() {
    return {
      lighter: this.lighter.group.name,
      lighterHeight: this.lighter.interactionHeight,
      lighterHalfWidth: this.lighter.frameHalfW,
      ashtray: this.ashtray.name,
      ashtrayHeight: (this.ashtray.userData as any).modelHeight || 0,
      shot: this.currentShot,
    };
  }

  debugShot() { return this.currentShot; }

  private ashtrayTargetWorld(): THREE.Vector3 {
    const stub = this.ashtray.getObjectByName('stub');
    return stub ? stub.getWorldPosition(new THREE.Vector3()) : this.ashtray.getWorldPosition(new THREE.Vector3());
  }

  private buildFallbackAshtray(): THREE.Group {
    const group = new THREE.Group();
    group.name = 'ashtray';
    const ceramic = new THREE.MeshStandardMaterial({ color: 0x3e3935, roughness: .38, metalness: .12 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x181412, roughness: .8, metalness: 0 });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(.38, .065, 10, 42), ceramic);
    rim.rotation.x = Math.PI / 2;
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(.33, .42, .12, 42), ceramic);
    bowl.position.y = -.055;
    const well = new THREE.Mesh(new THREE.CircleGeometry(.29, 42), dark);
    well.rotation.x = -Math.PI / 2;
    well.position.y = .012;
    const stub = new THREE.Object3D();
    stub.name = 'stub';
    stub.position.y = .04;
    group.add(bowl, rim, well, stub);
    group.scale.setScalar(1 / .89);
    return group;
  }

  dispose() {
    this.fx.dispose();
    if (this.envTex) this.envTex.dispose();
    this.envTex = null;
    if (this.backdropTex) this.backdropTex.dispose();
    this.backdropTex = null;
  }

  static swipeToDir(dx: number, dy: number): THREE.Vector3 {
    const v = new THREE.Vector3(dx, -dy, 0);
    if (v.lengthSq() < 0.01) v.set(0, 1, 0);
    return v.normalize();
  }
}
