// 仪式舞台：深夜车内 —— 仪表盘暖橙主光 + 车窗冷蓝补光 + 雨夜深色底
// P0 无环境贴图（P1 接 HDR），用双色光营造；场景参数来自 catalog.SCENES
import * as THREE from 'three-platformize';
import { CigaretteMesh } from './cigaretteMesh';
import { LighterMesh } from './lighterMesh';
import { RitualFX } from './particles';
import { CigSpec, LighterSpec } from '../domain/types';

export class RitualStage {
  private keyLight: THREE.PointLight;
  private emberLight: THREE.PointLight;   // 随燃锥明暗的火光
  cig: CigaretteMesh;
  lighter: LighterMesh;
  fx = new RitualFX();

  constructor(scene: THREE.Scene, cigSpec: CigSpec, lighterSpec: LighterSpec) {
    scene.background = new THREE.Color(0x0d0b09);
    scene.fog = new THREE.Fog(0x0d0b09, 6, 16);

    scene.add(new THREE.HemisphereLight(0x3a3f52, 0x14100c, 0.55));  // 车窗冷蓝顶光
    this.keyLight = new THREE.PointLight(0xffa258, 24, 18);          // 仪表盘暖橙
    this.keyLight.position.set(2.2, -1.4, 2.5);
    this.emberLight = new THREE.PointLight(0xff5a1f, 0, 6);          // 烟头火光
    scene.add(this.keyLight, this.emberLight);

    this.cig = new CigaretteMesh(cigSpec);
    this.cig.group.position.set(-0.4, -0.2, 3.2);
    scene.add(this.cig.group);

    this.lighter = new LighterMesh(lighterSpec);
    this.lighter.group.position.set(0.9, -1.5, 3.4);
    scene.add(this.lighter.group);

    this.fx.addTo(scene);
  }

  /** 每帧：燃锥火光同步 + 粒子更新 */
  update(dtSec: number, tMs: number, emberIntensity: number) {
    this.emberLight.position.copy(this.cig.emberTipWorld()); // tipScratch 即取即用，copy 后失效
    this.emberLight.intensity = emberIntensity * 3.5;
    this.lighter.update(dtSec);
    this.fx.update();
  }

  /** 吐烟方向：手指滑动向量（世界系 xz→舞台系） */
  static swipeToDir(dx: number, dy: number): THREE.Vector3 {
    const v = new THREE.Vector3(dx, -dy, 0);   // 屏幕系 y 向下为正 → 世界系翻转
    if (v.lengthSq() < 0.01) v.set(0, 1, 0);
    return v.normalize();
  }
}
