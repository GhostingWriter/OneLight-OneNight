// 烟支网格：三段拟物——水松纸滤嘴 / 烫金接装圈 / 罗纹烟纸
// 燃烧头（从下往上）：纸身 → 炽热火星带 emberRing（燃烧界面，emissive 呼吸）→ 龟裂烟灰帽 ashCap
// 纸体随 burn 缩短、烟灰环分段外露堆叠在灰帽之下
// 布局：原点在滤嘴底端，烟沿 +Y 立起；总长 1（世界单位由舞台统一缩放）
import * as THREE from 'three-platformize';
import { CigSpec } from '../domain/types';
import { CigState } from '../domain/cigarette';
import { makeCorkTexture, makeCrackedAshTexture, makePaperTexture } from './textures';

export class CigaretteMesh {
  group = new THREE.Group();
  private emberMat: THREE.MeshStandardMaterial;
  private paperGroup = new THREE.Group();   // 锚点在底部（滤嘴端）
  private paper: THREE.Mesh;
  private ashCap: THREE.Mesh;               // 龟裂烟灰帽（点燃后常显）
  private ashRings: THREE.Mesh[] = [];
  private tipScratch = new THREE.Vector3(); // emberTipWorld 复用，避免每帧 GC

  constructor(spec: CigSpec) {
    const paperLen = 0.72, filterLen = 0.28;
    // ① 滤嘴：水松纸贴图自带 tint（spec.filterColor），不再叠 color
    const filterMat = new THREE.MeshStandardMaterial({ map: makeCorkTexture(spec.filterColor), roughness: 0.9 });
    // ② 接装纸金圈：metalness 0.9 吃 scene.environment 反光，成为滤嘴/烟纸交界的"烫金水线"
    const bandMat = new THREE.MeshStandardMaterial({ color: 0xC9A24B, metalness: 0.9, roughness: 0.35 });
    // ③ 烟纸：罗纹贴图自带纸色（删除原 color 0xe6ddc8，让贴图说话）
    const paperMat = new THREE.MeshStandardMaterial({ map: makePaperTexture(), roughness: 0.85 });

    this.emberMat = new THREE.MeshStandardMaterial({
      color: 0x1a0d08, emissive: 0xff4a00, emissiveIntensity: 0.0, roughness: 1,
    });
    this.emberMat.name = 'ember';

    this.paper = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, paperLen, 20), paperMat);
    this.paper.position.y = filterLen + paperLen / 2;   // 相对 paperGroup（锚点=滤嘴顶）

    // 金圈：骑在滤嘴顶与烟纸交界（y = filterLen + 0.015，高 0.03），半径略小于滤嘴、略大于烟纸
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.0565, 0.0565, 0.03, 20), bandMat);
    band.position.y = filterLen + 0.015;

    // emberRing：炽热火星带——纸身顶端的燃烧界面，emissive 呼吸仍走 emberMat（update 内驱动）
    const emberRing = new THREE.Mesh(new THREE.CylinderGeometry(0.0565, 0.0555, 0.03, 20), this.emberMat);

    // ashCap：龟裂烟灰帽——燃烧残余，紧贴火星带上方（底面=火星带顶面），只在点燃后可见
    this.ashCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0575, 0.0575, 0.05, 20),
      new THREE.MeshStandardMaterial({ map: makeCrackedAshTexture(), roughness: 1 }),
    );
    this.ashCap.visible = false;

    this.paperGroup.add(this.paper, band, emberRing, this.ashCap);
    this.paperGroup.userData = { paperLen, filterLen, ember: emberRing };

    const filter = new THREE.Mesh(new THREE.CylinderGeometry(0.057, 0.057, filterLen, 20), filterMat);
    filter.position.y = filterLen / 2;

    // 烟灰环：龟裂烟灰贴图 + 双色 tint——近燃烧界面前 1/3 亮（0xD8D2C4），其余灰深（0xB9B4A8）；
    // three.js 中 map×color 相乘，龟裂纹保留、两档色差按比例保留（整体略深于纯色，见汇报）
    const ashLightMat = new THREE.MeshStandardMaterial({ map: makeCrackedAshTexture(), color: 0xD8D2C4, roughness: 1 });
    const ashDarkMat = new THREE.MeshStandardMaterial({ map: makeCrackedAshTexture(), color: 0xB9B4A8, roughness: 1 });
    const lightCount = Math.ceil(spec.ashSegments / 3);
    for (let i = 0; i < spec.ashSegments; i++) {
      const ring = new THREE.Mesh(
        new THREE.CylinderGeometry(0.058, 0.058, 0.11, 16),
        i < lightCount ? ashLightMat : ashDarkMat,
      );
      ring.visible = false;
      ring.rotation.z = (Math.random() - 0.5) * 0.08;
      this.ashRings.push(ring);
      this.paperGroup.add(ring);
    }

    this.group.add(filter, this.paperGroup);
  }

  /** 每帧同步状态机 → 网格 */
  update(state: CigState, inhaling: boolean, tMs: number) {
    const { paperLen, filterLen, ember } = this.paperGroup.userData as any;
    const remainRatio = 1 - state.burn;
    const curLen = Math.max(0.02, paperLen * remainRatio);
    const paperTop = filterLen + curLen;
    this.paper.scale.y = Math.max(0.02, remainRatio);
    this.paper.position.y = filterLen + curLen / 2;
    // emberRing（高 0.03）骑在纸顶交界：中心 = paperTop + 0.015
    ember.position.y = paperTop + 0.015;
    // ashCap（高 0.05）底面贴 emberRing 顶面：中心 = paperTop + 0.03 + 0.025
    this.ashCap.position.y = paperTop + 0.055;

    // ember 呼吸（由原燃锥迁到 emberRing 材质）：静置 0.35+0.25sin，吸气 1.4+0.6sin（快速脉动）
    const breathe = inhaling
      ? 1.4 + 0.6 * Math.sin(tMs / 60)
      : state.phase === 'burning' || state.phase === 'inhaling' ? 0.35 + 0.25 * Math.sin(tMs / 320) : 0;
    this.emberMat.emissiveIntensity = breathe;

    // 灰帽只在点燃后常显（unlit/stubbed/burnt 下隐藏）
    this.ashCap.visible = state.phase === 'burning' || state.phase === 'inhaling';

    // 烟灰环从燃烧界面向下堆叠外露；灰环不得沉入滤嘴——环底一旦越过滤嘴顶（y < filterLen）即隐藏
    this.ashRings.forEach((ring, i) => {
      const bottomY = filterLen + curLen - 0.055 - i * 0.105 - 0.055; // 环底（环高 0.11 的一半）
      ring.visible = i < state.ashSegments && remainRatio > 0.03 && bottomY > filterLen;
      ring.position.y = filterLen + curLen - 0.055 - i * 0.105;
    });
  }

  /** 燃烧界面（纸顶）世界坐标（粒子发射点）。
   *  与 update() 同源：paper.scale.y 即 remainRatio，燃烧界面位于残余纸体顶端
   *  filterLen + paperLen·remainRatio（burn→1 时退向滤嘴）。
   *  注意 localToWorld 会就地改写传入向量——这里复用 tipScratch，调用方不得持有返回值引用。 */
  emberTipWorld(): THREE.Vector3 {
    const { paperLen, filterLen } = this.paperGroup.userData as any;
    const remainRatio = Math.max(0.02, this.paper.scale.y);
    const local = this.tipScratch.set(0, filterLen + paperLen * remainRatio, 0);
    return this.group.localToWorld(local);
  }
}
