// 仪式舞台：深夜车内 —— 仪表盘暖橙主光 + 车窗冷蓝补光 + 雨夜深色底
// P0 程序化 equirect 环境贴图（P1 接 HDR），双色光辅助；场景参数来自 catalog.SCENES
// env fallback 梯位（截图验收用）：①scene.environment（现行）→②逐材质 mat.envMap=envTex →③PMREMGenerator.fromEquirectangular →④keyLight ×1.5 + 金属 emissive 微光
import * as THREE from 'three-platformize';
import { CigaretteMesh } from './cigaretteMesh';
import { LighterMesh } from './lighterMesh';
import { RitualFX } from './particles';
import { CigSpec, LighterSpec } from '../domain/types';
import { makeEnvTexture } from './env';

export class RitualStage {
  private keyLight: THREE.PointLight;
  private emberLight: THREE.PointLight;   // 随燃锥明暗的火光
  private envTex: THREE.Texture | null;   // 字段初始化器入构造函数（ES2022 类字段真机不支持）
  exhaleOrigin: THREE.Vector3;            // 吐烟发射点：随取景布局算出，ritual 层不再写死坐标
  cig: CigaretteMesh;
  lighter: LighterMesh;
  fx: RitualFX;

  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera, cigSpec: CigSpec, lighterSpec: LighterSpec) {
    this.envTex = null;
    this.exhaleOrigin = new THREE.Vector3();
    this.fx = new RitualFX();
    scene.background = new THREE.Color(0x0a0908);
    scene.fog = new THREE.Fog(0x0a0908, 7, 16);

    this.envTex = makeEnvTexture();
    scene.environment = this.envTex;   // 金属反光来源；WebGL1 经内部 PMREM 转换（roughness 分级模糊）；老设备缺 half-float RT 时 env 退化，走文件头梯位②③④
    scene.add(new THREE.HemisphereLight(0x3a3f52, 0x14100c, 0.35));  // 车窗冷蓝顶光
    this.keyLight = new THREE.PointLight(0xffa258, 3, 18);           // 仪表盘暖橙（legacy 单位（physicallyCorrectLights=false），1~3 常规区间）
    this.emberLight = new THREE.PointLight(0xff5a1f, 0, 6);          // 烟头火光
    const rim = new THREE.DirectionalLight(0x6a86c8, 1.2);   // 冷蓝轮廓光（后上，平行光与道具距离无关，取景移动不影响入射角）
    rim.position.set(-1.5, 3, -2.5);
    scene.add(this.keyLight, this.emberLight, rim);

    // —— fit-to-frame 取景：由 fov + 画布宽高比反推道具位置，替换逐机型调参的魔法数 ——
    // 竖屏下纵向边界由垂直 fov 唯一决定（与机型无关），横向按 aspect 求半宽，两档机型通吃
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
    // 主光随台面走：与烟支的相对几何保持构造期调好的光位（点光按系平移）
    this.keyLight.position.set(2.2, cigY - 1.05, cigZ - 0.6);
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

    this.fx.addTo(scene);
  }

  /** 每帧：燃锥火光同步 + 粒子更新 */
  update(dtSec: number, tMs: number, emberIntensity: number) {
    this.emberLight.position.copy(this.cig.emberTipWorld()); // tipScratch 即取即用，copy 后失效
    this.emberLight.intensity = emberIntensity * 3.5;
    this.lighter.update(dtSec);
    this.fx.update(dtSec);
  }

  /** 释放本舞台拥有的资源（粒子系统 + env 纹理）。烟支/打火机网格的 geo/mat 随画布销毁
   *  由引擎侧统一回收——本类不持有其所有权，不越权释放。 */
  dispose() {
    this.fx.dispose();
    if (this.envTex) this.envTex.dispose();   // r133 scene.environment 走内部 PMREM 且监听源纹理 dispose，此处连带释放 PMREM RT（envTex 判空赋值后恒可用）
    this.envTex = null;
  }

  /** 吐烟方向：手指滑动向量（屏幕系 x,y → 世界系 x,y，y 翻转） */
  static swipeToDir(dx: number, dy: number): THREE.Vector3 {
    const v = new THREE.Vector3(dx, -dy, 0);   // 屏幕系 y 向下为正 → 世界系翻转
    if (v.lengthSq() < 0.01) v.set(0, 1, 0);
    return v.normalize();
  }
}
