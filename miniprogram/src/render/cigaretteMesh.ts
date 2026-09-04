// 烟支网格：三段拟物——水松纸滤嘴 / 烫金接装圈 / 罗纹烟纸
// 燃烧头五层拟真（从下往上）：纸身 → 剥落层 flakeRing（撕纸锯齿边缘）→ 红黑未燃尽层 charBand（阴燃暗红）
//   → 火光层 glowBand（炽亮橙红，emissive 呼吸）→ 龟裂烟灰帽 ashCap；四件收进 headGroup 按 phase 整体显隐
// 纸体随 burn 缩短、烟灰环分段外露堆叠在灰帽之下
// 布局：原点在滤嘴底端，烟沿 +Y 立起；总长 1（世界单位由舞台统一缩放）
import * as THREE from 'three-platformize';
import { CigSpec } from '../domain/types';
import { CigState } from '../domain/cigarette';
import { makeCorkTexture, makeCorkBumpTexture, makeCrackedAshTexture, makeFlakeTexture, makePaperTexture, makePaperBumpTexture, makeAshCapTexture, makeCharTexture, makeGlowGradientTexture } from './textures';

export class CigaretteMesh {
  group: THREE.Group;                     // 类字段初始化器入构造函数（ES2022 类字段真机不支持，全项目禁用）
  private emberMat: THREE.MeshStandardMaterial;
  private paperGroup: THREE.Group;        // 锚点在底部（滤嘴端）
  private paper: THREE.Mesh;
  private headGroup: THREE.Group;         // 燃烧头四层（flakeRing/charBand/glowBand/ashCap），按 phase 整体显隐
  private flakeRing: THREE.Mesh;          // ① 剥落层：撕纸锯齿边缘
  private charBand: THREE.Mesh;           // ② 红黑未燃尽层：阴燃暗红
  private glowBand: THREE.Mesh;           // ③ 火光层：炽亮橙红（emberMat 呼吸）
  private ashCap: THREE.Mesh;             // ④ 薄灰壳（点燃后随 headGroup 常显）
  private ashRings: THREE.Mesh[];
  private tipScratch: THREE.Vector3;      // emberTipWorld 复用，避免每帧 GC

  constructor(spec: CigSpec) {
    this.group = new THREE.Group();
    this.paperGroup = new THREE.Group();
    this.headGroup = new THREE.Group();
    this.ashRings = [];
    this.tipScratch = new THREE.Vector3();
    const paperLen = 0.72, filterLen = 0.28;
    // ① 滤嘴：水松纸贴图自带 tint（spec.filterColor）+ 凹凸斑点（map/bump 同源颗粒），特写主角用 256 高清版
    const filterMat = new THREE.MeshStandardMaterial({
      map: makeCorkTexture(spec.filterColor, 256),
      bumpMap: makeCorkBumpTexture(128), bumpScale: 0.018,
      roughness: 0.9,
    });
    // ② 接装纸金圈：metalness 0.9 吃 scene.environment 反光（envMapIntensity 提一档更"烫金"），成为滤嘴/烟纸交界的"烫金水线"
    const bandMat = new THREE.MeshStandardMaterial({ color: 0xC9A24B, metalness: 0.9, roughness: 0.35, envMapIntensity: 1.35 });
    // ③ 烟纸：纯白罗纹贴图（差异化留给滤嘴）+ 横向罗纹凹凸（低对比防摩尔纹），特写主角用 256 高清版
    const paperMat = new THREE.MeshStandardMaterial({
      map: makePaperTexture(256),
      bumpMap: makePaperBumpTexture(128), bumpScale: 0.005,
      roughness: 0.6,
    });

    this.emberMat = new THREE.MeshStandardMaterial({
      color: 0x1a0d08, emissive: 0xff6200, emissiveIntensity: 0.0, roughness: 1,
    });
    this.emberMat.name = 'ember';

    this.paper = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, paperLen, 20), paperMat);
    this.paper.position.y = filterLen + paperLen / 2;   // 相对 paperGroup（锚点=滤嘴顶）

    // 金圈：骑在滤嘴顶与烟纸交界（y = filterLen + 0.015，高 0.03），半径略小于滤嘴、略大于烟纸
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.0565, 0.0565, 0.03, 20), bandMat);
    band.position.y = filterLen + 0.015;

    // —— 燃烧头四层（自下而上堆叠，构造时中心 y 由 update() 按 paperTop 定位）——
    // ① 剥落层 flakeRing：纸顶撕纸锯齿边缘——干纸棕贴图，顶部按列随机透明，
    //    alphaTest 0.5 走 three 内建 discard（WebGL1 可用，无需 transparent）；半径略小于纸身（向上递减）
    this.flakeRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0545, 0.0545, 0.022, 20),
      new THREE.MeshStandardMaterial({ map: makeFlakeTexture(), alphaTest: 0.5, roughness: 1 }),
    );
    // ② 红黑未燃尽层 charBand：贴图底部干纸棕与剥落层同色无缝衔接，向上渐入暗红黑（低 emissive 阴燃）
    this.charBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.053, 0.053, 0.03, 20),
      new THREE.MeshStandardMaterial({ map: makeCharTexture(), roughness: 0.9, emissive: 0x3A0E00, emissiveIntensity: 0.35 }),
    );
    // ③ 火光层 glowBand：炽亮橙红燃烧界面——emissiveMap 纵向亮度渐变（顶亮底暗），呼吸走 emberMat
    this.glowBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0515, 0.0515, 0.032, 20),
      this.emberMat,
    );
    this.emberMat.emissiveMap = makeGlowGradientTexture();

    // ④ ashCap：薄灰壳——粗锯齿 + 断点缺口 + 微锥度 + 歪斜 + 非均匀缩放；半径全层最小（向上递减）
    this.ashCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.047, 0.026, 20),
      new THREE.MeshStandardMaterial({ map: makeAshCapTexture(), alphaTest: 0.5, roughness: 1 }),
    );
    this.ashCap.rotation.z = (Math.random() - 0.5) * 0.12;
    this.ashCap.scale.set(0.94 + Math.random() * 0.12, 1, 0.94 + Math.random() * 0.12);

    this.headGroup.add(this.flakeRing, this.charBand, this.glowBand, this.ashCap);
    this.headGroup.visible = false;   // 点燃（burning/inhaling）才整体显示，由 update() 按 phase 切换
    this.paperGroup.add(this.paper, band, this.headGroup);
    this.paperGroup.userData = { paperLen, filterLen, ember: this.glowBand };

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

    // 燃烧头四层自下而上无缝堆叠（高度 0.022 / 0.03 / 0.032 / 0.026，半径向上递减 0.0545→0.053→0.0515→0.05）：
    //   灰壳底缘的火光暖渐变（makeAshCapTexture）与 glowBand 上缘软分界；
    //   红黑层贴图底部干纸棕与剥落层同色无缝衔接
    //   flakeRing 骑在纸顶：            中心 = paperTop + 0.022/2            = paperTop + 0.011
    //   charBand 底贴 flakeRing 顶：    中心 = paperTop + 0.022 + 0.03/2     = paperTop + 0.037
    //   glowBand 底贴 charBand 顶：     中心 = paperTop + 0.052 + 0.032/2    = paperTop + 0.068
    //   ashCap 底贴 glowBand 顶：       中心 = paperTop + 0.084 + 0.026/2    = paperTop + 0.097
    this.flakeRing.position.y = paperTop + 0.011;
    this.charBand.position.y = paperTop + 0.037;
    ember.position.y = paperTop + 0.068;   // userData.ember 即 glowBand（火光层）
    this.ashCap.position.y = paperTop + 0.097;

    // ember 呼吸（glowBand 材质）：静置 0.6+0.3sin，吸气 2.2+0.8sin（炽亮快速脉动）
    const breathe = inhaling
      ? 2.2 + 0.8 * Math.sin(tMs / 60)
      : state.phase === 'burning' || state.phase === 'inhaling' ? 0.6 + 0.3 * Math.sin(tMs / 320) : 0;
    this.emberMat.emissiveIntensity = breathe;

    // 燃烧头四层整体显隐：只在点燃后（burning/inhaling）可见（unlit/stubbed/burnt 下隐藏）
    this.headGroup.visible = state.phase === 'burning' || state.phase === 'inhaling';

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
