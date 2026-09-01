// 烟支网格：纸体随 burn 缩短、烟头 emissive 呼吸（吸气增亮）、烟灰环分段外露
// 布局：原点在滤嘴底端，烟沿 +Y 立起；总长 1（世界单位由舞台统一缩放）
import * as THREE from 'three-platformize';
import { CigSpec } from '../domain/types';
import { CigState } from '../domain/cigarette';

export class CigaretteMesh {
  group = new THREE.Group();
  private emberMat: THREE.MeshStandardMaterial;
  private paperGroup = new THREE.Group();   // 锚点在底部（滤嘴端）
  private paper: THREE.Mesh;
  private ashRings: THREE.Mesh[] = [];
  private tipScratch = new THREE.Vector3(); // emberTipWorld 复用，避免每帧 GC

  constructor(spec: CigSpec) {
    const paperLen = 0.72, filterLen = 0.28;
    const paperMat = new THREE.MeshStandardMaterial({ color: 0xe6ddc8, roughness: 0.85, metalness: 0 });
    const filterMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(spec.filterColor), roughness: 0.95 });
    this.emberMat = new THREE.MeshStandardMaterial({
      color: 0x1a0d08, emissive: 0xff3a00, emissiveIntensity: 0.0, roughness: 1,
    });

    this.paper = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, paperLen, 20), paperMat);
    this.paper.position.y = filterLen + paperLen / 2;   // 相对 paperGroup（锚点=滤嘴顶）
    // ember：燃锥
    const ember = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 10), this.emberMat);
    ember.position.y = filterLen + paperLen;
    this.emberMat.name = 'ember';

    this.paperGroup.add(this.paper, ember);
    this.paperGroup.userData = { paperLen, filterLen, ember };

    const filter = new THREE.Mesh(new THREE.CylinderGeometry(0.057, 0.057, filterLen, 20), filterMat);
    filter.position.y = filterLen / 2;

    // 烟灰环：比纸体略粗的短管，初始 invisible
    const ashMat = new THREE.MeshStandardMaterial({ color: 0xb9b4a8, roughness: 1 });
    for (let i = 0; i < spec.ashSegments; i++) {
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.11, 16), ashMat.clone());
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
    this.paper.scale.y = Math.max(0.02, remainRatio);
    this.paper.position.y = filterLen + curLen / 2;
    ember.position.y = filterLen + curLen;

    // 燃锥呼吸：静置 0.35+0.25sin，吸气 1.4+0.6sin（快速脉动）
    const breathe = inhaling
      ? 1.4 + 0.6 * Math.sin(tMs / 60)
      : state.phase === 'burning' || state.phase === 'inhaling' ? 0.35 + 0.25 * Math.sin(tMs / 320) : 0;
    this.emberMat.emissiveIntensity = breathe;

    // 烟灰环从燃锥向下堆叠外露；灰环不得沉入滤嘴——环底一旦越过滤嘴顶（y < filterLen）即隐藏
    this.ashRings.forEach((ring, i) => {
      const bottomY = filterLen + curLen - 0.055 - i * 0.105 - 0.055; // 环底（环高 0.11 的一半）
      ring.visible = i < state.ashSegments && remainRatio > 0.03 && bottomY > filterLen;
      ring.position.y = filterLen + curLen - 0.055 - i * 0.105;
    });
  }

  /** 燃锥世界坐标（粒子发射点）。
   *  与 update() 同源：paper.scale.y 即 remainRatio，燃锥位于残余纸体顶端
   *  filterLen + paperLen·remainRatio（burn→1 时退向滤嘴）。
   *  注意 localToWorld 会就地改写传入向量——这里复用 tipScratch，调用方不得持有返回值引用。 */
  emberTipWorld(): THREE.Vector3 {
    const { paperLen, filterLen } = this.paperGroup.userData as any;
    const remainRatio = Math.max(0.02, this.paper.scale.y);
    const local = this.tipScratch.set(0, filterLen + paperLen * remainRatio, 0);
    return this.group.localToWorld(local);
  }
}
