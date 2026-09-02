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
  cig: CigaretteMesh;
  lighter: LighterMesh;
  fx: RitualFX;

  constructor(scene: THREE.Scene, cigSpec: CigSpec, lighterSpec: LighterSpec) {
    this.envTex = null;
    this.fx = new RitualFX();
    scene.background = new THREE.Color(0x0a0908);
    scene.fog = new THREE.Fog(0x0a0908, 7, 16);

    this.envTex = makeEnvTexture();
    scene.environment = this.envTex;   // 金属反光来源；WebGL1 经内部 PMREM 转换（roughness 分级模糊）；老设备缺 half-float RT 时 env 退化，走文件头梯位②③④
    scene.add(new THREE.HemisphereLight(0x3a3f52, 0x14100c, 0.35));  // 车窗冷蓝顶光
    this.keyLight = new THREE.PointLight(0xffa258, 3, 18);           // 仪表盘暖橙（legacy 单位（physicallyCorrectLights=false），1~3 常规区间）
    this.keyLight.position.set(2.2, -1.4, 2.5);
    this.emberLight = new THREE.PointLight(0xff5a1f, 0, 6);          // 烟头火光
    const rim = new THREE.DirectionalLight(0x6a86c8, 1.2);   // 冷蓝轮廓光（后上）
    rim.position.set(-1.5, 3, -2.5);
    scene.add(this.keyLight, this.emberLight, rim);

    this.cig = new CigaretteMesh(cigSpec);
    // 取景：烟整根入画居中（原点在滤嘴底端、向上长 1.0；d≈2.9 处半高≈1.08，
    // 顶 y=0.65 留出 HUD 顶部空间，底 -0.35 安全入画）
    this.cig.group.position.set(0, -0.35, 3.1);
    scene.add(this.cig.group);

    this.lighter = new LighterMesh(lighterSpec);
    // 配角比例：打火机按类型缩放（bluebox 全高 1.08 / brass 全高 1.92），右下切入、底缘允许出画
    this.lighter.group.scale.setScalar(lighterSpec.kind === 'kerosene' ? 0.40 : 0.55);
    const lighterPos = lighterSpec.kind === 'kerosene'
      ? new THREE.Vector3(-0.14, -0.80, 3.3)   // 黄铜（×0.40≈0.77 高）：烟囱/轮工作端在画面左下
      : new THREE.Vector3(0.45, -0.72, 3.3);   // 蓝盒（×0.55≈0.59 高）：整体入画，居右下
    this.lighter.group.position.copy(lighterPos);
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
