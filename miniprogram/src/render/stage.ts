// Ritual V3 stage: photographic background lives in WXML; WebGL only renders
// the real interactive props, contact shadow/reflection, flame and smoke.
import * as THREE from 'three-platformize';
import { CigaretteMesh } from './cigaretteMesh';
import { LighterMesh } from './lighterMesh';
import { RitualFX } from './particles';
import { CigSpec, LighterSpec } from '../domain/types';
import { makeEnvTexture } from './env';
import { RitualHotspot } from '../game/ritualInput';
import { loadAshtrayModel } from './assets/ashtrayModel';
import { getSoftSpriteTexture } from './particleCore';
import { RITUAL_V3_SHOTS, RitualVisualShot, ShotObjectPose } from './ritualV3Layout';

export const RITUAL_LIGHTER_SCALE_BY_ID: Record<string, number> = {
  brass: .64,
  lighter1: .66,
  lighter2: .64,
  lighter3: .64,
  lighter4: .66,
  engraved: .64,
};
export const RITUAL_ASHTRAY_SCALE = .66;

export class RitualStage {
  private camera: THREE.PerspectiveCamera;
  private camBaseZ: number;
  private pushIn: number;
  private keyLight: THREE.SpotLight;
  private keyTarget: THREE.Object3D;
  private fillLight: THREE.PointLight;
  private emberLight: THREE.PointLight;
  private flameLight: THREE.PointLight;
  private envTex: THREE.Texture | null;
  private ashtray: THREE.Group;
  private contactShadow: THREE.Sprite;
  private wetReflection: THREE.Sprite;

  private currentShot: RitualVisualShot;
  private phase: string;
  private stiffness: number;

  private cigTarget: THREE.Vector3;
  private cigScaleTarget: THREE.Vector3;
  private cigRotXTarget: number;
  private cigRotZTarget: number;
  private lighterTarget: THREE.Vector3;
  private lighterScaleTarget: THREE.Vector3;
  private lighterBaseScale: number;
  private ashtrayTarget: THREE.Vector3;
  private ashtrayScaleTarget: THREE.Vector3;
  private ashtrayReveal: number;

  private shadowTarget: THREE.Vector3;
  private shadowScaleTarget: THREE.Vector3;
  private reflectionTarget: THREE.Vector3;
  private reflectionScaleTarget: THREE.Vector3;

  private dragActive: boolean;
  private dragStartX: number;
  private dragStartY: number;
  private dragStartTarget: THREE.Vector3;
  private dragDepth: number;
  private exhaleLocal: THREE.Vector3;

  exhaleOrigin: THREE.Vector3;
  cig: CigaretteMesh;
  lighter!: LighterMesh;
  fx: RitualFX;

  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera, cigSpec: CigSpec, ashtray?: THREE.Group) {
    this.camera = camera;
    this.camBaseZ = camera.position.z;
    this.pushIn = 0;
    this.envTex = null;
    this.ashtray = ashtray || this.buildFallbackAshtray();
    this.currentShot = 'OPENING';
    this.phase = 'OPENING';
    this.stiffness = RITUAL_V3_SHOTS.OPENING.stiffness;

    this.cigTarget = new THREE.Vector3();
    this.cigScaleTarget = new THREE.Vector3(1, 1, 1);
    this.cigRotXTarget = 0;
    this.cigRotZTarget = 0;
    this.lighterTarget = new THREE.Vector3();
    this.lighterScaleTarget = new THREE.Vector3(1, 1, 1);
    this.lighterBaseScale = .64;
    this.ashtrayTarget = new THREE.Vector3();
    this.ashtrayScaleTarget = new THREE.Vector3(.001, .001, .001);
    this.ashtrayReveal = 0;

    this.shadowTarget = new THREE.Vector3();
    this.shadowScaleTarget = new THREE.Vector3(.001, .001, 1);
    this.reflectionTarget = new THREE.Vector3();
    this.reflectionScaleTarget = new THREE.Vector3(.001, .001, 1);

    this.dragActive = false;
    this.dragStartX = 0;
    this.dragStartY = 0;
    this.dragStartTarget = new THREE.Vector3();
    this.dragDepth = 3.4;
    this.exhaleLocal = new THREE.Vector3();
    this.exhaleOrigin = new THREE.Vector3();

    this.fx = new RitualFX();
    this.cig = new CigaretteMesh(cigSpec);
    scene.add(this.cig.group);

    // Renderer is alpha-enabled; leave the scene clear so WXML's photographic
    // plate remains untouched behind the WebGL objects.
    scene.background = null;
    this.envTex = makeEnvTexture();
    scene.environment = this.envTex;
    scene.add(new THREE.HemisphereLight(0x57493c, 0x090706, .31));
    this.keyLight = new THREE.SpotLight(0xffd8b3, 1.75, 18, .78, .95, 1);
    this.keyTarget = new THREE.Object3D();
    this.keyLight.target = this.keyTarget;
    this.keyLight.position.set(1.8, 3.0, 5.0);
    this.keyTarget.position.set(0, -.1, 3.35);
    this.fillLight = new THREE.PointLight(0xb09b86, .27, 10);
    this.fillLight.position.set(-2.1, .25, 4.4);
    this.emberLight = new THREE.PointLight(0xe73514, 0, 2.1);
    this.flameLight = new THREE.PointLight(0xffa15a, 0, 2.6);
    const rim = new THREE.DirectionalLight(0x846f60, .70);
    rim.position.set(-1.4, 2.6, -2.0);
    scene.add(this.keyLight, this.keyTarget, this.fillLight, this.emberLight, this.flameLight, rim);

    const soft = getSoftSpriteTexture();
    this.contactShadow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: soft, color: 0x000000, transparent: true, opacity: .30,
      depthWrite: false, depthTest: false,
    }));
    this.contactShadow.renderOrder = -1;
    scene.add(this.contactShadow);
    this.wetReflection = new THREE.Sprite(new THREE.SpriteMaterial({
      map: soft, color: 0x9a5b2d, transparent: true, opacity: .055,
      depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    }));
    this.wetReflection.renderOrder = -1;
    scene.add(this.wetReflection);

    this.ashtray.scale.setScalar(.001);
    scene.add(this.ashtray);
    this.fx.addTo(scene);
  }

  static async create(scene: THREE.Scene, camera: THREE.PerspectiveCamera, cigSpec: CigSpec, lighterSpec: LighterSpec): Promise<RitualStage> {
    const ashtrayPromise = loadAshtrayModel().catch((error: any) => {
      console.warn('ashtray glb load failed, fallback procedural tray:', error && (error.message || error));
      return undefined;
    });
    const results = await Promise.all([ashtrayPromise, LighterMesh.create(lighterSpec)]);
    const stage = new RitualStage(scene, camera, cigSpec, results[0]);
    stage.lighter = results[1];
    stage.lighterBaseScale = RITUAL_LIGHTER_SCALE_BY_ID[lighterSpec.id] || .64;
    stage.lighter.group.scale.setScalar(stage.lighterBaseScale);
    stage.lighter.group.rotation.set(0, 0, 0);
    scene.add(stage.lighter.group);
    stage.cig.group.updateMatrixWorld(true);
    stage.lighter.group.updateMatrixWorld(true);
    stage.ashtray.updateMatrixWorld(true);
    stage.setShot('OPENING', true);
    return stage;
  }

  setOpeningPose() {
    this.phase = 'OPENING';
    this.setShot('OPENING');
  }

  setPhasePose(phase: string) {
    this.phase = phase;
    this.dragActive = false;
    this.ashtrayReveal = 0;
    if (phase === 'PICK') this.setShot('PICK');
    else if (phase === 'STRIKE') this.setShot('STRIKE');
    else if (phase === 'LIGHT') this.setShot('LIGHT');
    else if (phase === 'SMOKE') this.setShot('SMOKE');
    else if (phase === 'STUB') this.setShot('STUB');
    else if (phase === 'ARCHIVE') this.setShot('ARCHIVE');
  }

  setLightContact(active: boolean) {
    if (this.phase !== 'LIGHT') return;
    this.setShot(active ? 'LIGHT_CONTACT' : 'LIGHT');
  }

  beginCigDrag(x: number, y: number) {
    this.dragActive = true;
    this.dragStartX = x;
    this.dragStartY = y;
    this.dragStartTarget.copy(this.cigTarget);
    this.dragDepth = this.cigTarget.z;
  }

  updateCigDrag(x: number, y: number, width: number, height: number, weight?: number) {
    if (!this.dragActive || !width || !height) return;
    const w = weight === undefined ? .72 : weight;
    const a = this.screenToWorld(this.dragStartX / width, this.dragStartY / height, this.dragDepth);
    const b = this.screenToWorld(x / width, y / height, this.dragDepth);
    this.cigTarget.copy(this.dragStartTarget).add(b.sub(a).multiplyScalar(w));
  }

  endCigDrag() { this.dragActive = false; }

  setStubReveal(progress: number) {
    if (this.phase !== 'SMOKE') return;
    const p = Math.max(0, Math.min(1, progress));
    this.ashtrayReveal = p;
    const pose = RITUAL_V3_SHOTS.STUB.ashtray!;
    const revealPose: ShotObjectPose = {
      anchor: 'stub',
      screen: [pose.screen[0], 1.02 - (1.02 - pose.screen[1]) * p],
      z: pose.z,
      scale: Math.max(.001, pose.scale * p),
    };
    this.applyAshtrayPose(revealPose);
  }

  update(dtSec: number, tMs: number, emberIntensity: number, flameLit: boolean) {
    this.emberLight.position.copy(this.cig.emberTipWorld());
    const emberFlick = .89 + .075 * Math.sin(tMs * .017) + .035 * Math.sin(tMs * .049 + 1.1);
    this.emberLight.intensity = emberIntensity * 2.25 * emberFlick;
    if (flameLit) {
      this.flameLight.position.copy(this.lighter.wickWorld());
      this.flameLight.intensity = 1.35 * (.82 + .12 * Math.sin(tMs * .021) + .06 * Math.sin(tMs * .057 + 1.2));
    } else this.flameLight.intensity = 0;

    const ease = Math.min(1, dtSec * this.stiffness);
    this.cig.group.position.lerp(this.cigTarget, ease);
    this.cig.group.scale.lerp(this.cigScaleTarget, ease);
    this.cig.group.rotation.x += (this.cigRotXTarget - this.cig.group.rotation.x) * ease;
    this.cig.group.rotation.z += (this.cigRotZTarget - this.cig.group.rotation.z) * ease;
    this.lighter.group.position.lerp(this.lighterTarget, ease);
    this.lighter.group.scale.lerp(this.lighterScaleTarget, ease);
    this.ashtray.position.lerp(this.ashtrayTarget, ease);
    this.ashtray.scale.lerp(this.ashtrayScaleTarget, ease);
    this.contactShadow.position.lerp(this.shadowTarget, ease);
    this.contactShadow.scale.lerp(this.shadowScaleTarget, ease);
    this.wetReflection.position.lerp(this.reflectionTarget, ease);
    this.wetReflection.scale.lerp(this.reflectionScaleTarget, ease);
    const reflectMat = this.wetReflection.material as THREE.SpriteMaterial;
    reflectMat.opacity = this.shadowScaleTarget.x > .01 ? (.045 + (flameLit ? .055 : 0)) : 0;

    this.exhaleOrigin.copy(this.cig.group.localToWorld(this.exhaleLocal.set(0, .16, -.18)));
    this.lighter.update(dtSec);
    this.fx.update(dtSec);
  }

  updateCamera(dtSec: number, tMs: number, inhaling: boolean) {
    const target = inhaling && this.phase === 'SMOKE' ? .075 : 0;
    this.pushIn += (target - this.pushIn) * Math.min(1, dtSec * 2.5);
    this.camera.position.z = this.camBaseZ - this.pushIn;
    // Keep composition locked; movement should come from the object, fire and smoke.
    this.camera.position.x = Math.sin(tMs * .00015) * .0015;
    this.camera.position.y = Math.sin(tMs * .00019 + 2.0) * .0012;
  }

  projectHotspots(width: number, height: number): RitualHotspot[] {
    const minSide = Math.min(width, height);
    this.cig.group.updateMatrixWorld(true);
    this.lighter.group.updateMatrixWorld(true);
    this.ashtray.updateMatrixWorld(true);
    const spots: RitualHotspot[] = [];
    const push = (id: any, world: THREE.Vector3, radius: number) => {
      const projected = world.clone().project(this.camera);
      spots.push({ id, x: (projected.x + 1) * width / 2, y: (1 - projected.y) * height / 2, radius: minSide * radius });
    };
    const lighterCenter = this.lighter.group.localToWorld(new THREE.Vector3(0, this.lighter.interactionHeight * .50, 0));
    const cigCenter = this.cig.group.localToWorld(new THREE.Vector3(0, .63, 0));
    push('lighter', lighterCenter, .22);
    push('wheel', this.lighter.wheelWorld().clone(), .20);
    push('wick', this.lighter.wickWorld().clone(), .13);
    push('cigarette', cigCenter, .18);
    push('ember', this.cig.emberTipWorld().clone(), .14);
    if (this.ashtrayReveal > .05 || this.phase === 'STUB' || this.phase === 'ARCHIVE') {
      push('ashtray', this.ashtrayTargetWorld(), .22);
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
      ashtrayReveal: this.ashtrayReveal,
    };
  }

  private setShot(shot: RitualVisualShot, snap?: boolean) {
    this.currentShot = shot;
    const spec = RITUAL_V3_SHOTS[shot];
    this.stiffness = spec.stiffness;
    this.lighter.setStrikeFocused(shot === 'STRIKE');
    if (spec.cig) this.applyCigPose(spec.cig);
    if (spec.lighter) this.applyLighterPose(spec.lighter);
    if (spec.ashtray) {
      this.ashtrayReveal = 1;
      this.applyAshtrayPose(spec.ashtray);
    } else {
      this.ashtrayReveal = 0;
      this.ashtrayScaleTarget.setScalar(.001);
      this.ashtrayTarget.copy(this.screenToWorld(.5, 1.08, 3.7));
    }
    this.applyGroundCue(shot, spec.lighter);
    if (snap) {
      this.cig.group.position.copy(this.cigTarget);
      this.cig.group.scale.copy(this.cigScaleTarget);
      this.cig.group.rotation.x = this.cigRotXTarget;
      this.cig.group.rotation.z = this.cigRotZTarget;
      this.lighter.group.position.copy(this.lighterTarget);
      this.lighter.group.scale.copy(this.lighterScaleTarget);
      this.ashtray.position.copy(this.ashtrayTarget);
      this.ashtray.scale.copy(this.ashtrayScaleTarget);
      this.contactShadow.position.copy(this.shadowTarget);
      this.contactShadow.scale.copy(this.shadowScaleTarget);
      this.wetReflection.position.copy(this.reflectionTarget);
      this.wetReflection.scale.copy(this.reflectionScaleTarget);
      this.cig.group.updateMatrixWorld(true);
      this.lighter.group.updateMatrixWorld(true);
      this.ashtray.updateMatrixWorld(true);
    }
  }

  private applyGroundCue(shot: RitualVisualShot, pose?: ShotObjectPose) {
    const onSurface = !!pose && (shot === 'OPENING' || shot === 'PICK' || shot === 'LIGHT' || shot === 'LIGHT_CONTACT');
    if (!onSurface || !pose) {
      this.shadowScaleTarget.set(.001, .001, 1);
      this.reflectionScaleTarget.set(.001, .001, 1);
      return;
    }
    const y = Math.min(.86, pose.screen[1] + (shot === 'LIGHT' || shot === 'LIGHT_CONTACT' ? .12 : .105));
    this.shadowTarget.copy(this.screenToWorld(pose.screen[0], y, pose.z + .08));
    this.shadowScaleTarget.set(.62 * pose.scale, .115 * pose.scale, 1);
    this.reflectionTarget.copy(this.screenToWorld(pose.screen[0], Math.min(.91, y + .065), pose.z + .10));
    this.reflectionScaleTarget.set(.30 * pose.scale, .20 * pose.scale, 1);
  }

  private applyCigPose(pose: ShotObjectPose) {
    const scale = pose.scale;
    const rotX = pose.rotX || 0;
    const rotZ = pose.rotZ || 0;
    const desired = this.screenToWorld(pose.screen[0], pose.screen[1], pose.z);
    this.cig.group.updateMatrixWorld(true);
    const local = pose.anchor === 'center'
      ? new THREE.Vector3(0, .625, 0)
      : this.cig.group.worldToLocal(this.cig.emberTipWorld().clone());
    const offset = local.multiplyScalar(scale).applyEuler(new THREE.Euler(rotX, 0, rotZ));
    this.cigTarget.copy(desired).sub(offset);
    this.cigScaleTarget.setScalar(scale);
    this.cigRotXTarget = rotX;
    this.cigRotZTarget = rotZ;
  }

  private applyLighterPose(pose: ShotObjectPose) {
    const scale = this.lighterBaseScale * pose.scale;
    const desired = this.screenToWorld(pose.screen[0], pose.screen[1], pose.z);
    this.lighter.group.updateMatrixWorld(true);
    let local: THREE.Vector3;
    if (pose.anchor === 'wheel') local = this.lighter.group.worldToLocal(this.lighter.wheelWorld().clone());
    else if (pose.anchor === 'wick') local = this.lighter.group.worldToLocal(this.lighter.wickWorld().clone());
    else local = new THREE.Vector3(0, this.lighter.interactionHeight * .5, 0);
    this.lighterTarget.copy(desired).sub(local.multiplyScalar(scale));
    this.lighterScaleTarget.setScalar(scale);
  }

  private applyAshtrayPose(pose: ShotObjectPose) {
    const scale = RITUAL_ASHTRAY_SCALE * pose.scale;
    const desired = this.screenToWorld(pose.screen[0], pose.screen[1], pose.z);
    this.ashtray.updateMatrixWorld(true);
    const local = this.ashtray.worldToLocal(this.ashtrayTargetWorld().clone());
    this.ashtrayTarget.copy(desired).sub(local.multiplyScalar(scale));
    this.ashtrayScaleTarget.setScalar(scale);
  }

  private screenToWorld(x: number, y: number, z: number): THREE.Vector3 {
    this.camera.updateMatrixWorld(true);
    const ndc = new THREE.Vector3(x * 2 - 1, 1 - y * 2, 0).unproject(this.camera);
    const dir = ndc.sub(this.camera.position).normalize();
    if (Math.abs(dir.z) < .0001) return new THREE.Vector3(0, 0, z);
    const distance = (z - this.camera.position.z) / dir.z;
    return this.camera.position.clone().add(dir.multiplyScalar(distance));
  }

  private ashtrayTargetWorld(): THREE.Vector3 {
    const stub = this.ashtray.getObjectByName('stub');
    return stub ? stub.getWorldPosition(new THREE.Vector3()) : this.ashtray.getWorldPosition(new THREE.Vector3());
  }

  private buildFallbackAshtray(): THREE.Group {
    const group = new THREE.Group();
    group.name = 'ashtray';
    const ceramic = new THREE.MeshStandardMaterial({ color: 0x292522, roughness: .48, metalness: .08 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x100e0d, roughness: .88, metalness: 0 });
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
    (this.contactShadow.material as THREE.SpriteMaterial).dispose();
    (this.wetReflection.material as THREE.SpriteMaterial).dispose();
  }

  static swipeToDir(dx: number, dy: number): THREE.Vector3 {
    const v = new THREE.Vector3(dx, -dy, 0);
    if (v.lengthSq() < .01) v.set(0, 1, 0);
    return v.normalize();
  }
}
