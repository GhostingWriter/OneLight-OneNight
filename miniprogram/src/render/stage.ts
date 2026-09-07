// 仪式舞台：深夜车内 —— 暖暗场柔光（参考截图定调：暗棕氛围，非冷蓝非高饱和橙）+ 雨夜背景板
// P0 fit-to-frame 取景（fov+宽高比反推道具位）；P1 氛围层：背景板漂移/聚光主光/烟头火光噪声闪烁/
//   火苗瞬态照明/相机微呼吸与吸气 push-in（接地光池经用户验收移除）；火光区=偏红高温色
// env fallback 梯位（截图验收用）：①scene.environment（现行）→②逐材质 mat.envMap=envTex →③PMREMGenerator.fromEquirectangular →④keyLight ×1.5 + 金属 emissive 微光
import * as THREE from 'three-platformize';
import { CigaretteMesh } from './cigaretteMesh';
import { LighterMesh } from './lighterMesh';
import { RitualFX } from './particles';
import { CigSpec, LighterSpec } from '../domain/types';
import { makeEnvTexture } from './env';
import { makeNightDriveBackdropTexture } from './textures';
import { RitualHotspot } from '../game/ritualInput';
import { loadAshtrayModel } from './assets/ashtrayModel';

// 点烟页模型尺寸的唯一调节点。GLB 加载后已归一化：打火机高度=1，烟灰缸外径=1。
// 因此只改这里即可调视觉大小，不需要重导模型或改布局中的散落数值。
export const RITUAL_LIGHTER_SCALE_BY_ID: Record<string, number> = {
  brass: .72,
  lighter1: .74,
  lighter2: .72,
  lighter3: .72,
  lighter4: .74,
  engraved: .72,
};
export const RITUAL_ASHTRAY_SCALE = .68;

export class RitualStage {
  private keyLight: THREE.SpotLight;      // 前上方柔光主光（上亮下暗的柔和纵向渐变，产品棚拍布光）
  private keyTarget: THREE.Object3D;      // 聚光瞄准点（入射指向烟身）
  private fillLight: THREE.PointLight;    // 左侧弱补光（开阴影，避免单光源的"塑料硬阴影"）
  private emberLight: THREE.PointLight;   // 随燃锥明暗的火光
  private flameLight: THREE.PointLight;   // 打火机火苗瞬态照明（点燃期间照亮烟纸/机身）
  private envTex: THREE.Texture | null;   // 字段初始化器入构造函数（ES2022 类字段真机不支持）
  private backdropTex: THREE.Texture | null;
  private backdrop: THREE.Mesh;           // 深夜车窗背景板（bokeh 漂移由整片平移实现）
  private camera: THREE.PerspectiveCamera;
  private camBaseZ: number;               // 微呼吸相机基准（fit-to-frame 依赖此距离，只做小幅偏移）
  private pushIn: number;                 // 吸气 push-in 平滑量
  private ashtray: THREE.Group;
  private cigBase: THREE.Vector3;
  private cigTarget: THREE.Vector3;
  private cigSmokeTarget: THREE.Vector3;
  private cigScaleTarget: THREE.Vector3;
  private cigBaseRotX: number;
  private cigBaseRotZ: number;
  private cigRotXTarget: number;
  private cigRotZTarget: number;
  private lighterBase: THREE.Vector3;
  private lighterTarget: THREE.Vector3;
  private lighterScaleBase: number;
  private lighterScaleTarget: THREE.Vector3;
  private ashtrayBase: THREE.Vector3;
  private ashtraySmoke: THREE.Vector3;
  private ashtrayTarget: THREE.Vector3;
  private ashtrayScaleTarget: THREE.Vector3;
  private phase: string;
  private exhaleLocal: THREE.Vector3;
  exhaleOrigin: THREE.Vector3;            // 吐烟发射点：随取景布局算出，ritual 层不再写死坐标
  cig: CigaretteMesh;
  lighter!: LighterMesh;                  // 工厂 create() 异步装配后赋值（GLB 加载是异步；! 为 TS 断言编译期擦除）
  fx: RitualFX;

  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera, cigSpec: CigSpec, ashtray?: THREE.Group) {
    this.envTex = null;
    this.backdropTex = null;
    this.pushIn = 0;
    this.ashtray = ashtray || this.buildFallbackAshtray();
    this.cigBase = new THREE.Vector3();
    this.cigTarget = new THREE.Vector3();
    this.cigSmokeTarget = new THREE.Vector3();
    this.cigScaleTarget = new THREE.Vector3(1, 1, 1);
    this.cigBaseRotX = 0;
    this.cigBaseRotZ = -.62;
    this.cigRotXTarget = 0;
    this.cigRotZTarget = this.cigBaseRotZ;
    this.lighterBase = new THREE.Vector3();
    this.lighterTarget = new THREE.Vector3();
    this.lighterScaleBase = 1;
    this.lighterScaleTarget = new THREE.Vector3(1, 1, 1);
    this.ashtrayBase = new THREE.Vector3(-.34, -.90, 2.28);
    this.ashtraySmoke = new THREE.Vector3(-.48, -1.04, 2.18);
    this.ashtrayTarget = new THREE.Vector3(-.84, -1.42, 2.12);
    this.ashtrayScaleTarget = new THREE.Vector3(.001, .001, .001);
    this.phase = 'PICK';
    this.exhaleLocal = new THREE.Vector3();
    this.exhaleOrigin = new THREE.Vector3();
    this.fx = new RitualFX();
    scene.background = new THREE.Color(0x130d09);   // 暖暗棕黑（参考截图定调：暗棕氛围，非纯黑非冷蓝）
    scene.fog = new THREE.Fog(0x130d09, 7, 16);
    this.envTex = makeEnvTexture();   // 暖调环境贴图（金属反光带回微暖；冷调变体 makeEnvTexture(true) 弃用）
    scene.environment = this.envTex;   // 金属反光来源；WebGL1 经内部 PMREM 转换（roughness 分级模糊）；老设备缺 half-float RT 时 env 退化，走文件头梯位②③④
    scene.add(new THREE.HemisphereLight(0x4a4136, 0x161009, 0.4));   // 暖暗环境补光（低强度，只提暗部不抢火光）
    this.keyLight = new THREE.SpotLight(0xffe4c4, 2.0, 18, 0.75, 0.9, 1);   // 柔和暖白聚光（大半影=软光；强度两轮下压治过曝）
    this.keyTarget = new THREE.Object3D();
    this.keyLight.target = this.keyTarget;
    this.fillLight = new THREE.PointLight(0xd8c2aa, 0.4, 12);   // 左侧弱补光
    this.emberLight = new THREE.PointLight(0xef3512, 0, 2.4);        // 局部烟头火光，不再把整根烟染成橙色
    this.flameLight = new THREE.PointLight(0xffa24a, 0, 3.2);        // 小范围暖光：保留金属层次，不把烟纸洗成橙色
    const rim = new THREE.DirectionalLight(0x9a8570, 1.0);   // 暖灰轮廓光（后上，平行光与道具距离无关，取景移动不影响入射角）
    rim.position.set(-1.5, 3, -2.5);
    scene.add(this.keyLight, this.keyTarget, this.fillLight, this.emberLight, this.flameLight, rim);

    // —— P1 氛围层：深夜车窗背景板（自发光不受灯光）——
    // 面片 7×7 远大于取景需求（半高 3.26@z=-2.5），漂移振幅 0.16 不会露边；
    // fog 关闭：场景雾在其深度约吃 17% 亮度，冷蓝夜色/雨痕会被压回不可辨
    this.backdropTex = makeNightDriveBackdropTexture();
    this.backdrop = new THREE.Mesh(
      new THREE.PlaneGeometry(7, 7),
      new THREE.MeshBasicMaterial({ map: this.backdropTex, depthWrite: false, fog: false }),
    );
    this.backdrop.position.set(0, 0, -2.5);
    this.backdrop.renderOrder = -1;
    scene.add(this.backdrop);

    // —— fit-to-frame 取景：由 fov + 画布宽高比反推道具位置，替换逐机型调参的魔法数 ——
    // 竖屏下纵向边界由垂直 fov 唯一决定（与机型无关），横向按 aspect 求半宽，两档机型通吃
    this.camera = camera;
    this.camBaseZ = camera.position.z;
    const tanHalf = Math.tan(camera.fov * Math.PI / 360);   // tan(fov/2)
    const aspect = camera.aspect;
    const camZ = camera.position.z;

    // 烟支（主角）：可见长度显式控占屏 50%（用户回调链：60% 仍长），烟尖下移至顶 24% 留白处、
    // 向下生长；相机距离由 长度/占比 推出（勿再由边距反推，否则长度变化会被相机移动抵消）
    const CIG_LEN = 1.25;
    const CIG_SCREEN_FRACTION = 0.50;
    const TOP_MARGIN = 0.24;
    const halfHCig = CIG_LEN / CIG_SCREEN_FRACTION / 2;   // 屏幕半高（世界单位）
    const cigDepth = halfHCig / tanHalf;
    const cigZ = camZ - cigDepth;
    const tipY = halfHCig * (1 - TOP_MARGIN * 2);         // 烟尖 y → 顶留白恰为 24% 屏高
    const cigY = tipY - CIG_LEN;                          // 组原点在滤嘴底端，烟自原点向上长到烟尖
    this.cig = new CigaretteMesh(cigSpec);
    // Opening composition: a relaxed diagonal from lower-left toward the
    // ignition area. Keeping this axis through LIGHT avoids the rigid upright
    // overlap seen in the first pass and gives the flame a clear approach path.
    const openingTip = new THREE.Vector3(.22, Math.min(.58, tipY), cigZ);
    const openingSpan = new THREE.Vector3(0, CIG_LEN, 0).applyEuler(new THREE.Euler(0, 0, this.cigBaseRotZ));
    this.cig.group.position.copy(openingTip.sub(openingSpan));
    this.cig.group.rotation.z = this.cigBaseRotZ;
    this.cigBase.copy(this.cig.group.position);
    this.cigTarget.copy(this.cigBase);
    // SMOKE 微距构图：烟从左下斜入，燃烧头停在右侧偏中，为上升烟丝留出半屏空间。
    // 径向放大而不拉长烟身，既提高烟头像素数，也保留参考图的局部裁切感。
    const smokeZ = Math.min(camZ - .8, cigZ + .46);
    const smokeHalfH = tanHalf * (camZ - smokeZ);
    const smokeHalfW = smokeHalfH * aspect;
    const smokeAngle = -.93;
    const smokeTipX = smokeHalfW * .34;
    const smokeTipY = smokeHalfH * .12;
    this.cigSmokeTarget.set(
      smokeTipX + Math.sin(smokeAngle) * CIG_LEN,
      smokeTipY - Math.cos(smokeAngle) * CIG_LEN,
      smokeZ,
    );
    scene.add(this.cig.group);
    // 主光随台面走：前上方往下的棚拍柔光（烟身上亮下暗的纵向渐变）；补光从左开阴影
    this.keyLight.position.set(1.6, cigY + 1.7, cigZ + 1.3);
    this.keyTarget.position.set(0, cigY + 0.35, cigZ);
    this.fillLight.position.set(-2.2, cigY + 0.2, cigZ + 1.2);
    this.exhaleOrigin.set(-.58, cigY - 0.08, cigZ - 0.6);

    // 打火机（配角）装配挪到 create()；烟灰缸是掐灭阶段的真实交互目标。
    // The tray belongs to the smoking action, not the preparation tableau. It
    // starts below frame, then enters quietly in SMOKE and comes forward for STUB.
    this.ashtray.scale.setScalar(.001);
    this.ashtray.position.copy(this.ashtrayTarget);
    scene.add(this.ashtray);
    this.fx.addTo(scene);
  }

  /** 异步工厂：等打火机资产就位再取景摆位（GLB 异步加载/失败回落 procedural 均在此消化） */
  static async create(scene: THREE.Scene, camera: THREE.PerspectiveCamera, cigSpec: CigSpec, lighterSpec: LighterSpec): Promise<RitualStage> {
    const ashtrayPromise = loadAshtrayModel().catch((error: any) => {
      console.warn('ashtray glb load failed, fallback procedural tray:', error && (error.message || error));
      return undefined;
    });
    const results = await Promise.all([ashtrayPromise, LighterMesh.create(lighterSpec)]);
    const s = new RitualStage(scene, camera, cigSpec, results[0]);
    // 打火机（配角）：右下三分点、整体入画（右/下缘各留 ≥5%/8% 屏宽/高），z 略近于烟支保体量；
    // lighter.glb 保留源文件原始单位，procedural 资产沿用原比例；两者原点均在底边中心。
    s.lighter = results[1];
    const tanHalf = Math.tan(camera.fov * Math.PI / 360);
    const camZ = camera.position.z;
    const lScale = RITUAL_LIGHTER_SCALE_BY_ID[lighterSpec.id] || .72;
    s.lighter.group.scale.setScalar(lScale);
    s.lighterScaleBase = lScale;
    s.lighterScaleTarget.setScalar(lScale);
    const lZ = 2.6;
    const lHalfW = tanHalf * (camZ - lZ) * camera.aspect;
    const lHalfH = tanHalf * (camZ - lZ);
    const bMinY = 0;      // 扫描模型统一为底边中心原点；fallback 也遵守同一契约
    const sHalfW = s.lighter.frameHalfW * lScale * 1.08;
    const lx = Math.min(lHalfW * 0.40, lHalfW * 0.90 - sHalfW);   // 先按右三分线摆，宽机压边距时右移钳制
    const ly = -lHalfH * 0.84 - bMinY * lScale;   // 机底缘贴 8% 屏高的下边距线
    s.lighter.group.position.set(lx, ly, lZ);
    s.lighterBase.copy(s.lighter.group.position);
    s.lighterTarget.copy(s.lighterBase);
    // 源模型已经按正面取景；不再用大角度侧转改变 lighter.glb 的视觉轮廓。
    s.lighter.group.rotation.y = 0;
    scene.add(s.lighter.group);
    return s;
  }

  /** 每帧：燃锥火光同步（噪声闪烁）+ 火苗瞬态照明 + 背景板漂移 + 粒子更新 */
  update(dtSec: number, tMs: number, emberIntensity: number, flameLit: boolean) {
    this.emberLight.position.copy(this.cig.emberTipWorld()); // tipScratch 即取即用，copy 后失效
    // 火光噪声闪烁：双正弦叠加近似烛光抖动（纯周期会读作"呼吸灯"）；冷场下火光加亮（×5）
    const emberFlick = 0.86 + 0.10 * Math.sin(tMs * 0.017) + 0.04 * Math.sin(tMs * 0.047 + 1.1);
    this.emberLight.intensity = emberIntensity * 2.8 * emberFlick;
    if (flameLit) {
      this.flameLight.position.copy(this.lighter.wickWorld());
      this.flameLight.intensity = 2.0 * (0.76 + 0.17 * Math.sin(tMs * 0.021) + 0.07 * Math.sin(tMs * 0.055 + 1.3));
    } else {
      this.flameLight.intensity = 0;
    }
    // 背景板 bokeh 缓慢漂移：双轴异周期正弦（约 39s/57s 一循环），振幅 0.16/0.06 远小于出画余量
    this.backdrop.position.x = Math.sin(tMs * 0.00016) * 0.16;
    this.backdrop.position.y = Math.sin(tMs * 0.00011 + 1.2) * 0.06;
    const poseEase = Math.min(1, dtSec * 4.8);
    this.cig.group.position.lerp(this.cigTarget, poseEase);
    this.cig.group.scale.lerp(this.cigScaleTarget, poseEase);
    this.cig.group.rotation.x += (this.cigRotXTarget - this.cig.group.rotation.x) * poseEase;
    this.cig.group.rotation.z += (this.cigRotZTarget - this.cig.group.rotation.z) * poseEase;
    // The mouth-side exhale source follows the cigarette instead of lingering
    // at the old upright layout after the cigarette rotates into close-up.
    this.exhaleOrigin.copy(this.cig.group.localToWorld(this.exhaleLocal.set(0, .16, -.18)));
    this.lighter.group.position.lerp(this.lighterTarget, poseEase);
    this.lighter.group.scale.lerp(this.lighterScaleTarget, poseEase);
    this.ashtray.position.lerp(this.ashtrayTarget, poseEase);
    this.ashtray.scale.lerp(this.ashtrayScaleTarget, poseEase);
    this.lighter.update(dtSec);
    this.fx.update(dtSec);
  }

  /** 相机生命感：待机微呼吸（<0.5% 屏高的双轴噪声）+ 吸气轻 push-in（平滑趋近，呼气回位） */
  updateCamera(dtSec: number, tMs: number, inhaling: boolean) {
    const target = inhaling ? 0.13 : 0;
    this.pushIn += (target - this.pushIn) * Math.min(1, dtSec * 2.6);
    this.camera.position.z = this.camBaseZ - this.pushIn;
    this.camera.position.x = Math.sin(tMs * 0.00019) * 0.013;
    this.camera.position.y = Math.sin(tMs * 0.00031 + 2.0) * 0.009;
  }

  /** 阶段编排只设置目标位，具体过渡在 update 中缓动。 */
  setPhasePose(phase: string) {
    this.phase = phase;
    this.cigTarget.copy(this.cigBase);
    this.cigScaleTarget.set(1, 1, 1);
    this.cigRotXTarget = this.cigBaseRotX;
    this.cigRotZTarget = this.cigBaseRotZ;
    this.lighterTarget.copy(this.lighterBase);
    this.lighterScaleTarget.setScalar(this.lighterScaleBase);
    this.ashtrayTarget.set(-.84, -1.42, 2.12);
    this.ashtrayScaleTarget.setScalar(.001);
    if (phase === 'STRIKE') {
      this.lighterTarget.x -= 0.10;
      this.lighterTarget.y += 0.22;
      this.lighterTarget.z += 0.10;
    }
    if (phase === 'LIGHT') {
      // Place the real per-model wick directly under the cigarette tip. This
      // uses the GLB anchor, so differently shaped scans converge on one pose.
      this.lighter.group.updateMatrixWorld(true);
      const wickLocal = this.lighter.group.worldToLocal(this.lighter.wickWorld().clone());
      const emberLocal = this.cig.group.worldToLocal(this.cig.emberTipWorld().clone());
      const tipOffset = emberLocal
        .multiply(this.cigScaleTarget)
        .applyEuler(new THREE.Euler(this.cigRotXTarget, 0, this.cigRotZTarget));
      const desiredWick = this.cigTarget.clone().add(tipOffset).add(new THREE.Vector3(0, -.12, .06));
      this.lighterTarget.copy(desiredWick).sub(wickLocal.multiplyScalar(this.lighterScaleBase));
    }
    if (phase === 'SMOKE') {
      this.cigTarget.copy(this.cigSmokeTarget);
      this.cigScaleTarget.set(1.22, 1, 1.22);
      this.cigRotXTarget = .11;
      this.cigRotZTarget = -.93;
      this.lighterTarget.x += .18;
      this.lighterTarget.y -= .16;
      this.lighterTarget.z -= .76;
      this.lighterScaleTarget.setScalar(this.lighterScaleBase * .58);
      this.ashtrayTarget.copy(this.ashtraySmoke);
      this.ashtrayScaleTarget.setScalar(RITUAL_ASHTRAY_SCALE * .58);
    }
    if (phase === 'STUB' || phase === 'ARCHIVE') {
      this.ashtray.updateMatrixWorld(true);
      const currentStub = this.ashtrayTargetWorld();
      const stubLocal = this.ashtray.worldToLocal(currentStub.clone());
      this.ashtrayTarget.copy(this.ashtrayBase);
      this.ashtrayScaleTarget.setScalar(RITUAL_ASHTRAY_SCALE);
      this.cigRotXTarget = .08;
      this.cigRotZTarget = -.34;
      const desiredStub = this.ashtrayBase.clone().add(stubLocal.multiplyScalar(RITUAL_ASHTRAY_SCALE));
      desiredStub.y += .04;
      const emberLocal = this.cig.group.worldToLocal(this.cig.emberTipWorld().clone())
        .multiply(this.cigScaleTarget)
        .applyEuler(new THREE.Euler(this.cigRotXTarget, 0, this.cigRotZTarget));
      this.cigTarget.copy(desiredStub).sub(emberLocal);
      this.lighterTarget.y -= 0.18;
      this.lighterTarget.x += .42;
      this.lighterTarget.z -= .82;
      this.lighterScaleTarget.setScalar(this.lighterScaleBase * .42);
    }
  }

  /** 将真实 3D 锚点投影成逻辑屏幕热区，触摸命中与引导圈共用。 */
  projectHotspots(width: number, height: number): RitualHotspot[] {
    const minSide = Math.min(width, height);
    const spots: RitualHotspot[] = [];
    const push = (id: any, world: THREE.Vector3, radius: number) => {
      const projected = world.clone().project(this.camera);
      spots.push({ id: id, x: (projected.x + 1) * width / 2, y: (1 - projected.y) * height / 2, radius: minSide * radius });
    };
    const lighterCenter = this.lighter.group.localToWorld(new THREE.Vector3(0, this.lighter.interactionHeight * .46, 0));
    const cigCenter = this.cig.group.localToWorld(new THREE.Vector3(0, this.phase === 'SMOKE' ? .86 : .62, 0));
    push('lighter', lighterCenter, .18);
    push('wheel', this.lighter.wheelWorld().clone(), .10);
    push('wick', this.lighter.wickWorld().clone(), .10);
    push('cigarette', cigCenter, .14);
    push('ember', this.cig.emberTipWorld().clone(), .10);
    if (this.phase === 'SMOKE' || this.phase === 'STUB' || this.phase === 'ARCHIVE') {
      push('ashtray', this.ashtrayTargetWorld(), .19);
    }
    return spots;
  }

  /** 自动化验收只读探针：确认命中的是真实 GLB，而不是加载失败 fallback。 */
  debugAssets() {
    return {
      lighter: this.lighter.group.name,
      lighterHeight: this.lighter.interactionHeight,
      lighterHalfWidth: this.lighter.frameHalfW,
      ashtray: this.ashtray.name,
      ashtrayHeight: (this.ashtray.userData as any).modelHeight || 0,
    };
  }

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

  /** 释放本舞台拥有的资源（粒子系统 + env/背景板/光池纹理）。烟支/打火机网格的 geo/mat 随画布销毁
   *  由引擎侧统一回收——本类不持有其所有权，不越权释放。 */
  dispose() {
    this.fx.dispose();
    if (this.envTex) this.envTex.dispose();   // r133 scene.environment 走内部 PMREM 且监听源纹理 dispose，此处连带释放 PMREM RT（envTex 判空赋值后恒可用）
    this.envTex = null;
    if (this.backdropTex) this.backdropTex.dispose();
    this.backdropTex = null;
  }

  /** 吐烟方向：手指滑动向量（屏幕系 x,y → 世界系 x,y，y 翻转） */
  static swipeToDir(dx: number, dy: number): THREE.Vector3 {
    const v = new THREE.Vector3(dx, -dy, 0);   // 屏幕系 y 向下为正 → 世界系翻转
    if (v.lengthSq() < 0.01) v.set(0, 1, 0);
    return v.normalize();
  }
}
