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

// 点烟页打火机尺寸唯一调节点。lighter.glb 的源高度约 0.682，1.06 倍后与旧 Zippo
// 在画面中的视觉高度一致；需要放大/缩小时只改这里，不必重导模型。
export const RITUAL_LIGHTER_SCALE = 1.06;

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
  exhaleOrigin: THREE.Vector3;            // 吐烟发射点：随取景布局算出，ritual 层不再写死坐标
  cig: CigaretteMesh;
  lighter!: LighterMesh;                  // 工厂 create() 异步装配后赋值（GLB 加载是异步；! 为 TS 断言编译期擦除）
  fx: RitualFX;

  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera, cigSpec: CigSpec) {
    this.envTex = null;
    this.backdropTex = null;
    this.pushIn = 0;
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
    this.emberLight = new THREE.PointLight(0xef3512, 0, 6);          // 烟头火光（偏红高温色）
    this.flameLight = new THREE.PointLight(0xff9030, 0, 5);          // 火苗瞬态照明（亮橙）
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
    this.cig.group.position.set(0, cigY, cigZ);
    scene.add(this.cig.group);
    // 主光随台面走：前上方往下的棚拍柔光（烟身上亮下暗的纵向渐变）；补光从左开阴影
    this.keyLight.position.set(1.6, cigY + 1.7, cigZ + 1.3);
    this.keyTarget.position.set(0, cigY + 0.35, cigZ);
    this.fillLight.position.set(-2.2, cigY + 0.2, cigZ + 1.2);
    this.exhaleOrigin.set(0, cigY - 0.25, cigZ - 0.6);   // 吐烟点沿用旧相对位（烟中段前下方）

    // 打火机（配角）装配挪到 create()：GLB 资产异步加载，取景摆放随 lighter 就绪后执行
    this.fx.addTo(scene);
  }

  /** 异步工厂：等打火机资产就位再取景摆位（GLB 异步加载/失败回落 procedural 均在此消化） */
  static async create(scene: THREE.Scene, camera: THREE.PerspectiveCamera, cigSpec: CigSpec, lighterSpec: LighterSpec): Promise<RitualStage> {
    const s = new RitualStage(scene, camera, cigSpec);
    // 打火机（配角）：右下三分点、整体入画（右/下缘各留 ≥5%/8% 屏宽/高），z 略近于烟支保体量；
    // lighter.glb 保留源文件原始单位，procedural 资产沿用原比例；两者原点均在底边中心。
    s.lighter = await LighterMesh.create(lighterSpec);
    const tanHalf = Math.tan(camera.fov * Math.PI / 360);
    const camZ = camera.position.z;
    const lScale = lighterSpec.kind === 'kerosene' ? RITUAL_LIGHTER_SCALE : 0.55;
    s.lighter.group.scale.setScalar(lScale);
    const lZ = 2.6;
    const lHalfW = tanHalf * (camZ - lZ) * camera.aspect;
    const lHalfH = tanHalf * (camZ - lZ);
    const bMinY = lighterSpec.kind === 'kerosene' ? 0 : -0.55;      // 原点在机身后：底缘为负
    const sHalfW = s.lighter.frameHalfW * lScale * 1.08;
    const lx = Math.min(lHalfW * 0.40, lHalfW * 0.90 - sHalfW);   // 先按右三分线摆，宽机压边距时右移钳制
    const ly = -lHalfH * 0.84 - bMinY * lScale;   // 机底缘贴 8% 屏高的下边距线
    s.lighter.group.position.set(lx, ly, lZ);
    // 源模型已经按正面取景；不再用大角度侧转改变 lighter.glb 的视觉轮廓。
    s.lighter.group.rotation.y = lighterSpec.kind === 'kerosene' ? 0 : 0.6;
    scene.add(s.lighter.group);
    return s;
  }

  /** 每帧：燃锥火光同步（噪声闪烁）+ 火苗瞬态照明 + 背景板漂移 + 粒子更新 */
  update(dtSec: number, tMs: number, emberIntensity: number, flameLit: boolean) {
    this.emberLight.position.copy(this.cig.emberTipWorld()); // tipScratch 即取即用，copy 后失效
    // 火光噪声闪烁：双正弦叠加近似烛光抖动（纯周期会读作"呼吸灯"）；冷场下火光加亮（×5）
    const emberFlick = 0.86 + 0.10 * Math.sin(tMs * 0.017) + 0.04 * Math.sin(tMs * 0.047 + 1.1);
    this.emberLight.intensity = emberIntensity * 5.0 * emberFlick;
    if (flameLit) {
      this.flameLight.position.copy(this.lighter.wickWorld());
      this.flameLight.intensity = 3.6 * (0.72 + 0.20 * Math.sin(tMs * 0.021) + 0.08 * Math.sin(tMs * 0.055 + 1.3));
    } else {
      this.flameLight.intensity = 0;
    }
    // 背景板 bokeh 缓慢漂移：双轴异周期正弦（约 39s/57s 一循环），振幅 0.16/0.06 远小于出画余量
    this.backdrop.position.x = Math.sin(tMs * 0.00016) * 0.16;
    this.backdrop.position.y = Math.sin(tMs * 0.00011 + 1.2) * 0.06;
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
