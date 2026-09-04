// 仪式舞台：深夜车内 —— 仪表盘暖橙聚光主光 + 车窗冷蓝补光 + 雨夜车窗背景板
// P0 fit-to-frame 取景（fov+宽高比反推道具位）；P1 氛围层：背景板 bokeh 漂移 / 打火机接地光池 /
//   聚光主光 / 烟头火光噪声闪烁 / 火苗瞬态照明 / 相机微呼吸与吸气 push-in
// env fallback 梯位（截图验收用）：①scene.environment（现行）→②逐材质 mat.envMap=envTex →③PMREMGenerator.fromEquirectangular →④keyLight ×1.5 + 金属 emissive 微光
import * as THREE from 'three-platformize';
import { CigaretteMesh } from './cigaretteMesh';
import { LighterMesh } from './lighterMesh';
import { RitualFX } from './particles';
import { CigSpec, LighterSpec } from '../domain/types';
import { makeEnvTexture } from './env';
import { makeNightDriveBackdropTexture, makeGroundGlowTexture } from './textures';

export class RitualStage {
  private keyLight: THREE.SpotLight;      // 仪表盘暖橙聚光（右下向上打的光池，替代无方向点光）
  private keyTarget: THREE.Object3D;      // 聚光瞄准点（入射指向烟支）
  private emberLight: THREE.PointLight;   // 随燃锥明暗的火光
  private flameLight: THREE.PointLight;   // 打火机火苗瞬态照明（点燃期间照亮烟纸/机身）
  private envTex: THREE.Texture | null;   // 字段初始化器入构造函数（ES2022 类字段真机不支持）
  private backdropTex: THREE.Texture | null;
  private backdrop: THREE.Mesh;           // 深夜车窗背景板（bokeh 漂移由整片平移实现）
  private poolTex: THREE.Texture | null;
  private groundPool: THREE.Mesh;         // 打火机身后落地光池 + 接触影（透明面片）
  private camera: THREE.PerspectiveCamera;
  private camBaseZ: number;               // 微呼吸相机基准（fit-to-frame 依赖此距离，只做小幅偏移）
  private pushIn: number;                 // 吸气 push-in 平滑量
  exhaleOrigin: THREE.Vector3;            // 吐烟发射点：随取景布局算出，ritual 层不再写死坐标
  cig: CigaretteMesh;
  lighter: LighterMesh;
  fx: RitualFX;

  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera, cigSpec: CigSpec, lighterSpec: LighterSpec) {
    this.envTex = null;
    this.backdropTex = null;
    this.poolTex = null;
    this.pushIn = 0;
    this.exhaleOrigin = new THREE.Vector3();
    this.fx = new RitualFX();
    scene.background = new THREE.Color(0x0a0908);
    scene.fog = new THREE.Fog(0x0a0908, 7, 16);

    this.envTex = makeEnvTexture();
    scene.environment = this.envTex;   // 金属反光来源；WebGL1 经内部 PMREM 转换（roughness 分级模糊）；老设备缺 half-float RT 时 env 退化，走文件头梯位②③④
    scene.add(new THREE.HemisphereLight(0x3a3f52, 0x14100c, 0.35));  // 车窗冷蓝顶光
    this.keyLight = new THREE.SpotLight(0xffa258, 3.2, 18, 0.62, 0.7, 1);   // 仪表盘暖橙聚光（legacy 单位）
    this.keyTarget = new THREE.Object3D();
    this.keyLight.target = this.keyTarget;
    this.emberLight = new THREE.PointLight(0xff5a1f, 0, 6);          // 烟头火光
    this.flameLight = new THREE.PointLight(0xff8a3c, 0, 5);          // 火苗瞬态照明
    const rim = new THREE.DirectionalLight(0x6a86c8, 1.2);   // 冷蓝轮廓光（后上，平行光与道具距离无关，取景移动不影响入射角）
    rim.position.set(-1.5, 3, -2.5);
    scene.add(this.keyLight, this.keyTarget, this.emberLight, this.flameLight, rim);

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

    // 烟支（主角）：目标占屏高 ~33%（原 ~45% 顶天出画），顶留白 17% 避让 HUD 大字，底部留白给打火机/提示区
    const CIG_VIS_H = 1.06;   // 烟支全长 1.0 + 燃烧头外露余量
    const cigDepth = CIG_VIS_H / 0.33 / 2 / tanHalf;
    const cigZ = camZ - cigDepth;
    const halfH = tanHalf * cigDepth;
    const cigY = halfH * (1 - 0.17 * 2) - CIG_VIS_H;   // 烟尖 y → 顶留白恰为 17% 屏高
    this.cig = new CigaretteMesh(cigSpec);
    this.cig.group.position.set(0, cigY, cigZ);
    scene.add(this.cig.group);
    // 主光随台面走：与烟支的相对几何保持构造期调好的光位（聚光位置换系平移，瞄准点压在烟身）
    this.keyLight.position.set(2.2, cigY - 1.05, cigZ - 0.6);
    this.keyTarget.position.set(0, cigY + 0.3, cigZ);
    this.exhaleOrigin.set(0, cigY - 0.25, cigZ - 0.6);   // 吐烟点沿用旧相对位（烟中段前下方）

    // 打火机（配角）：右下三分点、整体入画（右/下缘各留 ≥5%/8% 屏宽/高），z 略近于烟支保体量；
    // 资产原始包围盒（bluebox 高 1.40×宽 0.40 / brass 高 1.92×宽 0.96 含外伸轮）→ 缩放后换算锚点
    this.lighter = new LighterMesh(lighterSpec);
    const lScale = lighterSpec.kind === 'kerosene' ? 0.40 : 0.55;
    this.lighter.group.scale.setScalar(lScale);
    const lZ = 2.6;
    const lHalfW = tanHalf * (camZ - lZ) * aspect;
    const lHalfH = tanHalf * (camZ - lZ);
    const bMinY = lighterSpec.kind === 'kerosene' ? -0.93 : -0.55;   // 原点在机身后：底缘为负
    const bHalfW = lighterSpec.kind === 'kerosene' ? 0.56 : 0.20;
    const sHalfW = bHalfW * lScale * 1.35;   // ×1.35：侧转 -0.5rad 的投影展宽 + 安全余量
    const lx = Math.min(lHalfW * 0.40, lHalfW * 0.90 - sHalfW);   // 先按右三分线摆，宽机压边距时右移钳制
    const ly = -lHalfH * 0.84 - bMinY * lScale;   // 机底缘贴 8% 屏高的下边距线
    this.lighter.group.position.set(lx, ly, lZ);
    this.lighter.group.rotation.y = -0.5;   // 略侧对镜头，露出轮/火口工作面
    scene.add(this.lighter.group);

    // 落地光池：暗接触影居中、暖橙光池外圈——道具"落在被主光照亮的台面上"（面片立在道具身后免平角掠射）
    this.poolTex = makeGroundGlowTexture();
    this.groundPool = new THREE.Mesh(
      new THREE.PlaneGeometry(1.6, 1.0),
      new THREE.MeshBasicMaterial({ map: this.poolTex, transparent: true, depthWrite: false }),
    );
    this.groundPool.position.set(lx + 0.03, ly + 0.30, lZ - 0.12);
    this.groundPool.renderOrder = -0.5;
    scene.add(this.groundPool);

    this.fx.addTo(scene);
  }

  /** 每帧：燃锥火光同步（噪声闪烁）+ 火苗瞬态照明 + 背景板漂移 + 粒子更新 */
  update(dtSec: number, tMs: number, emberIntensity: number, flameLit: boolean) {
    this.emberLight.position.copy(this.cig.emberTipWorld()); // tipScratch 即取即用，copy 后失效
    // 火光噪声闪烁：双正弦叠加近似烛光抖动（纯周期会读作"呼吸灯"）
    const emberFlick = 0.86 + 0.10 * Math.sin(tMs * 0.017) + 0.04 * Math.sin(tMs * 0.047 + 1.1);
    this.emberLight.intensity = emberIntensity * 3.5 * emberFlick;
    if (flameLit) {
      this.flameLight.position.copy(this.lighter.wickWorld());
      this.flameLight.intensity = 2.6 * (0.72 + 0.20 * Math.sin(tMs * 0.021) + 0.08 * Math.sin(tMs * 0.055 + 1.3));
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
    if (this.poolTex) this.poolTex.dispose();
    this.poolTex = null;
  }

  /** 吐烟方向：手指滑动向量（屏幕系 x,y → 世界系 x,y，y 翻转） */
  static swipeToDir(dx: number, dy: number): THREE.Vector3 {
    const v = new THREE.Vector3(dx, -dy, 0);   // 屏幕系 y 向下为正 → 世界系翻转
    if (v.lengthSq() < 0.01) v.set(0, 1, 0);
    return v.normalize();
  }
}
