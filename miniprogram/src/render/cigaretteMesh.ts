// 烟支网格：三段拟物——水松纸滤嘴 / 烫金接装圈 / 罗纹烟纸
// 造型定调（用户参考图验收）：滤嘴加长（34%）、全身光滑无颗粒（纯色材质+光照塑形，无贴图噪点）、
//   燃烧头压短且无锯齿（四层总高 0.06，撕纸/断口类 alpha 镂空全部移除）
// 布局：原点在滤嘴底端，烟沿 +Y 立起；总长 1（世界单位由舞台统一缩放）
import * as THREE from 'three-platformize';
import { CigSpec } from '../domain/types';
import { CigState } from '../domain/cigarette';
import { getSoftSpriteTexture } from './particleCore';
import { makeCharTexture, makeAshTipTexture, makeGlowGradientTexture, makeCrackedAshTexture } from './textures';

export class CigaretteMesh {
  group: THREE.Group;                     // 类字段初始化器入构造函数（ES2022 类字段真机不支持，全项目禁用）
  private emberMat: THREE.MeshStandardMaterial;
  private paperGroup: THREE.Group;        // 锚点在底部（滤嘴端）
  private paper: THREE.Mesh;
  private headGroup: THREE.Group;         // 燃烧头四层（burnEdge/charBand/glowBand/ashCap），按 phase 整体显隐
  private ashCap: THREE.Mesh;             // 灰帽（光滑顶缘）
  private emberGlow: THREE.Sprite;        // 炭火辉光（billboard 加色，随呼吸脉动）
  private ashRings: THREE.Mesh[];
  private tipScratch: THREE.Vector3;      // emberTipWorld 复用，避免每帧 GC

  constructor(spec: CigSpec) {
    this.group = new THREE.Group();
    this.paperGroup = new THREE.Group();
    this.headGroup = new THREE.Group();
    this.ashRings = [];
    this.tipScratch = new THREE.Vector3();
    const paperLen = 0.83, filterLen = 0.42;   // 加长版（总长 1.25，比例不变：滤嘴 34%）
    // ① 滤嘴：纯色水松纸（sRGB 色值转线性，出口还原品牌色）——光滑缎面质感，无斑点凹凸
    const filterMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(spec.filterColor).convertSRGBToLinear(),
      roughness: 0.55,
    });
    // ② 接装纸金圈：metalness 0.9 吃 scene.environment 反光（envMapIntensity 1.35），滤嘴/烟纸交界的"烫金水线"
    const bandMat = new THREE.MeshStandardMaterial({ color: 0xC9A24B, metalness: 0.9, roughness: 0.35, envMapIntensity: 1.35 });
    // ③ 烟纸：暖白纯色，光滑缎面（粗糙度略高把高光铺开防过曝热点；形态明暗交给灯光）
    const paperMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0xf5f1e8).convertSRGBToLinear(),
      roughness: 0.6,
    });

    this.emberMat = new THREE.MeshStandardMaterial({
      color: 0x1a0d08, emissive: 0xe8360f, emissiveIntensity: 0.0, roughness: 1,   // 偏红高温色（用户定调：燃烧区要读作红）
    });
    this.emberMat.name = 'ember';

    this.paper = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.047, paperLen, 48), paperMat);
    this.paper.position.y = filterLen + paperLen / 2;   // 相对 paperGroup（锚点=滤嘴顶）

    // 金圈：骑在滤嘴顶与烟纸交界（y = filterLen + 0.015，高 0.03），半径略小于滤嘴、略大于烟纸
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.03, 48), bandMat);
    band.position.y = filterLen + 0.015;

    // —— 燃烧头四层（自下而上堆叠，总高 0.064；火光层最宽最亮，保证"看得出在燃烧"）——
    // ① 干纸过渡带（原"撕纸锯齿"层改光滑）：纸顶棕色调，无 alpha 镂空
    const burnEdge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.046, 0.046, 0.010, 32),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(0x7a5632).convertSRGBToLinear(), roughness: 1 }),
    );
    // ② 红黑未燃尽层：棕→暗红黑平滑渐变 + 阴燃自发光（提亮让燃烧段整体读作"烧红"）
    const charBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.016, 32),
      new THREE.MeshStandardMaterial({ map: makeCharTexture(), roughness: 0.9, emissive: 0x3A0E00, emissiveIntensity: 0.7 }),
    );
    // ③ 火光层 glowBand：炽亮橙红燃烧界面（四层中最宽）——emissiveMap 纵向亮度渐变，呼吸走 emberMat
    const glowBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.044, 0.044, 0.024, 32),
      this.emberMat,
    );
    this.emberMat.emissiveMap = makeGlowGradientTexture();

    // ④ ashCap：光滑灰帽——平滑灰渐变 + 底部火光暖渗，顶缘平直无锯齿无断口
    this.ashCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0425, 0.0395, 0.014, 32),
      new THREE.MeshStandardMaterial({ map: makeAshTipTexture(), roughness: 1 }),
    );

    this.headGroup.add(burnEdge, charBand, glowBand, this.ashCap);
    this.headGroup.visible = false;   // 点燃（burning/inhaling）才整体显示，由 update() 按 phase 切换
    this.paperGroup.add(this.paper, band, this.headGroup);
    this.paperGroup.userData = { paperLen, filterLen, ember: glowBand };

    // 炭火辉光精灵：billboard 加色叠在烟头上（几何太小，纯 emissive 读不出"在燃烧"），
    // 随呼吸脉动；z 前移出纸面防深度测试裁掉
    this.emberGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: getSoftSpriteTexture(), color: 0xf2401e,
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0,
    }));
    this.emberGlow.position.set(0, filterLen + paperLen + 0.048, 0.07);   // 满长初值，update 按 paperTop 校正
    this.emberGlow.scale.setScalar(0.12);
    this.headGroup.add(this.emberGlow);

    const filter = new THREE.Mesh(new THREE.CylinderGeometry(0.049, 0.049, filterLen, 48), filterMat);
    filter.position.y = filterLen / 2;

    // 烟灰环：龟裂烟灰贴图 + 双色 tint——近燃烧界面前 1/3 亮（0xD8D2C4），其余灰深（0xB9B4A8）；
    // three.js 中 map×color 相乘，龟裂纹保留、两档色差按比例保留（整体略深于纯色，见汇报）
    const ashLightMat = new THREE.MeshStandardMaterial({ map: makeCrackedAshTexture(), color: 0xD8D2C4, roughness: 1 });
    const ashDarkMat = new THREE.MeshStandardMaterial({ map: makeCrackedAshTexture(), color: 0xB9B4A8, roughness: 1 });
    const lightCount = Math.ceil(spec.ashSegments / 3);
    for (let i = 0; i < spec.ashSegments; i++) {
      const ring = new THREE.Mesh(
        new THREE.CylinderGeometry(0.049, 0.049, 0.11, 32),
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

    // 燃烧头四层自下而上无缝堆叠（高度 0.010 / 0.016 / 0.024 / 0.014，总 0.064；火光层最宽）：
    //   burnEdge 骑在纸顶：          中心 = paperTop + 0.010/2            = paperTop + 0.005
    //   charBand 底贴 burnEdge 顶：  中心 = paperTop + 0.010 + 0.016/2    = paperTop + 0.018
    //   glowBand 底贴 charBand 顶：  中心 = paperTop + 0.026 + 0.024/2    = paperTop + 0.038
    //   ashCap 底贴 glowBand 顶：    中心 = paperTop + 0.050 + 0.014/2    = paperTop + 0.057
    const layers = this.headGroup.children;
    layers[0].position.y = paperTop + 0.005;
    layers[1].position.y = paperTop + 0.018;
    ember.position.y = paperTop + 0.038;   // userData.ember 即 glowBand（火光层）
    this.ashCap.position.y = paperTop + 0.057;

    // ember 呼吸（glowBand 材质）：静置 1.8+0.5sin（静置也读得出燃烧），吸气 3.2+1.0sin（炽亮快速脉动）
    const breathe = inhaling
      ? 3.2 + 1.0 * Math.sin(tMs / 60)
      : state.phase === 'burning' || state.phase === 'inhaling' ? 1.8 + 0.5 * Math.sin(tMs / 320) : 0;
    this.emberMat.emissiveIntensity = breathe;

    // 炭火辉光精灵：骑在灰帽与火光层交界，随呼吸脉动（几何太小，靠加色 billboard 读出"在燃烧"）
    this.emberGlow.position.y = paperTop + 0.050;
    const glowStrength = Math.min(1, breathe / 3);   // breathe∈[0,4.2] 归一
    this.emberGlow.material.opacity = 0.28 + 0.5 * glowStrength;
    this.emberGlow.scale.setScalar(0.09 + 0.06 * glowStrength);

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
