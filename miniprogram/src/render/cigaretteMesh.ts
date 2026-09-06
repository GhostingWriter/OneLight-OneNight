// 烟支网格：三段拟物——水松纸滤嘴 / 烫金接装圈 / 罗纹烟纸
// 造型：滤嘴与烟身保持克制，燃烧头改为烧蚀纸边、炭化层、斑驳余烬和会生长的裂纹灰壳。
// 布局：原点在滤嘴底端，烟沿 +Y 立起；总长 1（世界单位由舞台统一缩放）
import * as THREE from 'three-platformize';
import { CigSpec } from '../domain/types';
import { CigState } from '../domain/cigarette';
import { getSoftSpriteTexture } from './particleCore';
import { makeCharTexture, makeCrackedAshTexture, makeEmberTexture } from './textures';

/** 规则圆柱的侧壁按固定谐波扰动，得到稳定、不闪烁的烧蚀边缘。 */
function makeIrregularCylinder(radiusTop: number, radiusBottom: number, height: number, radial: number, heightSegments: number, seed: number, topJitter: number, bottomJitter: number): THREE.BufferGeometry {
  const geometry = new THREE.CylinderGeometry(radiusTop, radiusBottom, height, radial, heightSegments, false);
  const position = geometry.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    const radius = Math.sqrt(x * x + z * z);
    if (radius < .0001) continue;
    const angle = Math.atan2(z, x);
    const along = Math.max(0, Math.min(1, y / height + .5));
    const jitter = bottomJitter + (topJitter - bottomJitter) * along;
    const wave = Math.sin(angle * 5 + seed) * .52
      + Math.sin(angle * 9 + seed * 1.71) * .31
      + Math.sin(angle * 17 + seed * .63) * .17;
    const nextRadius = Math.max(radius * .72, radius + wave * jitter);
    position.setXYZ(i, x * nextRadius / radius, y, z * nextRadius / radius);
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

export class CigaretteMesh {
  group: THREE.Group;                     // 类字段初始化器入构造函数（ES2022 类字段真机不支持，全项目禁用）
  private emberMat: THREE.MeshStandardMaterial;
  private paperGroup: THREE.Group;        // 锚点在底部（滤嘴端）
  private paper: THREE.Mesh;
  private headGroup: THREE.Group;         // 烧蚀纸边 / 炭化层 / 红热炭芯 / 裂纹灰壳
  private burnEdge: THREE.Mesh;
  private charBand: THREE.Mesh;
  private emberCore: THREE.Mesh;
  private ashCap: THREE.Mesh;
  private emberFlecks: THREE.Group;
  private emberFleckMats: THREE.MeshBasicMaterial[];
  private emberGlow: THREE.Sprite;        // 炭火辉光（billboard 加色，随呼吸脉动）
  private tipScratch: THREE.Vector3;      // emberTipWorld 复用，避免每帧 GC
  private smokeScratch: THREE.Vector3;
  private ashTipY: number;
  private emberEnergy: number;
  private lastUpdateMs: number;
  private wasBurning: boolean;

  constructor(spec: CigSpec) {
    this.group = new THREE.Group();
    this.paperGroup = new THREE.Group();
    this.headGroup = new THREE.Group();
    this.tipScratch = new THREE.Vector3();
    this.smokeScratch = new THREE.Vector3();
    this.ashTipY = 0;
    this.emberFlecks = new THREE.Group();
    this.emberFleckMats = [];
    this.emberEnergy = 0;
    this.lastUpdateMs = 0;
    this.wasBurning = false;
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

    const emberTexture = makeEmberTexture();
    this.emberMat = new THREE.MeshStandardMaterial({
      color: 0x3b0a04, map: emberTexture, emissiveMap: emberTexture,
      emissive: 0xff4a12, emissiveIntensity: 0, roughness: .96,
    });
    this.emberMat.name = 'ember';

    this.paper = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.047, paperLen, 48), paperMat);
    this.paper.position.y = filterLen + paperLen / 2;   // 相对 paperGroup（锚点=滤嘴顶）

    // 金圈：骑在滤嘴顶与烟纸交界（y = filterLen + 0.015，高 0.03），半径略小于滤嘴、略大于烟纸
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.03, 48), bandMat);
    band.position.y = filterLen + 0.015;

    // —— 微距燃烧头：轮廓固定扰动，避免规则圆环与逐帧随机闪烁。——
    this.burnEdge = new THREE.Mesh(
      makeIrregularCylinder(.045, .047, .016, 28, 2, .7, .007, .002),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(0x7a5632).convertSRGBToLinear(), roughness: 1 }),
    );
    this.charBand = new THREE.Mesh(
      makeIrregularCylinder(.043, .046, .027, 28, 3, 1.9, .006, .003),
      new THREE.MeshStandardMaterial({ map: makeCharTexture(), roughness: .98, emissive: 0x2a0802, emissiveIntensity: .42 }),
    );
    this.emberCore = new THREE.Mesh(
      makeIrregularCylinder(.041, .044, .036, 28, 3, 3.2, .009, .004),
      this.emberMat,
    );
    this.ashCap = new THREE.Mesh(
      makeIrregularCylinder(.027, .043, .14, 28, 5, 4.1, .019, .005),
      new THREE.MeshStandardMaterial({ map: makeCrackedAshTexture(), color: 0x555a5d, roughness: 1 }),
    );
    this.ashCap.scale.y = .12;

    // 正面可见的高温点：只做少量不规则亮斑，不让整圈同步发橙光。
    const fleckLayout = [[-.026,-.010,.044],[.004,-.013,.045],[.027,-.003,.041],[-.012,.009,.046],[.020,.014,.041],[-.034,.005,.034]];
    for (let i = 0; i < fleckLayout.length; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: i % 3 === 0 ? 0xffd36c : 0xff641c, transparent: true, opacity: 0 });
      const fleck = new THREE.Mesh(new THREE.SphereGeometry(i % 2 ? .006 : .008, 6, 4), mat);
      fleck.position.set(fleckLayout[i][0], fleckLayout[i][1], fleckLayout[i][2]);
      this.emberFlecks.add(fleck);
      this.emberFleckMats.push(mat);
    }

    this.headGroup.add(this.burnEdge, this.charBand, this.emberCore, this.ashCap, this.emberFlecks);
    this.headGroup.visible = false;   // 点燃（burning/inhaling）才整体显示，由 update() 按 phase 切换
    this.paperGroup.add(this.paper, band, this.headGroup);
    this.paperGroup.userData = { paperLen, filterLen };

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

    // 烟灰环已移除（用户定调）：烟身烟灰不做渐生堆积，燃烧全程保持刚点燃时的样子；
    // 弹灰改为按钮触发"烟灰从顶部抖落"的粒子效果

    this.group.add(filter, this.paperGroup);
  }

  /** 每帧同步状态机 → 网格 */
  update(state: CigState, inhaling: boolean, tMs: number) {
    const { paperLen, filterLen } = this.paperGroup.userData as any;
    const remainRatio = 1 - state.burn;
    const curLen = Math.max(0.02, paperLen * remainRatio);
    const paperTop = filterLen + curLen;
    this.paper.scale.y = Math.max(0.02, remainRatio);
    this.paper.position.y = filterLen + curLen / 2;

    this.burnEdge.position.y = paperTop + .007;
    this.charBand.position.y = paperTop + .025;
    this.emberCore.position.y = paperTop + .048;
    const ashUnits = Math.max(0, state.ashSegments + state.ashProgress);
    const ashLength = .012 + Math.min(.145, ashUnits * .040);
    this.ashCap.scale.y = ashLength / .14;
    this.ashCap.position.y = paperTop + .058 + ashLength / 2;
    this.ashTipY = paperTop + .058 + ashLength;
    this.emberFlecks.position.y = paperTop + .048;

    const burning = state.phase === 'burning' || state.phase === 'inhaling';
    const dt = this.lastUpdateMs ? Math.max(0, Math.min(.05, (tMs - this.lastUpdateMs) / 1000)) : 1 / 60;
    this.lastUpdateMs = tMs;
    if (burning && !this.wasBurning) this.emberEnergy = 1;
    const target = burning ? (inhaling ? 1 : .30) : 0;
    const response = target > this.emberEnergy ? 7.5 : 2.0;
    this.emberEnergy += (target - this.emberEnergy) * Math.min(1, dt * response);
    const flicker = .90 + .07 * Math.sin(tMs * .019) + .03 * Math.sin(tMs * .053 + 1.7);
    const glowStrength = Math.max(0, this.emberEnergy * flicker);
    this.emberMat.emissiveIntensity = burning ? .30 + glowStrength * 1.85 : 0;
    for (let i = 0; i < this.emberFlecks.children.length; i++) {
      const localPulse = .76 + .24 * Math.sin(tMs * (.010 + i * .0017) + i * 1.9);
      this.emberFleckMats[i].opacity = burning ? Math.min(.78, .08 + glowStrength * localPulse * .64) : 0;
      this.emberFlecks.children[i].scale.setScalar(.70 + glowStrength * (.20 + (i % 3) * .05));
    }
    this.emberGlow.position.y = paperTop + .052;
    this.emberGlow.material.opacity = burning ? .06 + .24 * glowStrength : 0;
    this.emberGlow.scale.setScalar(.070 + .048 * glowStrength);
    this.headGroup.visible = burning;
    this.wasBurning = burning;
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

  /** 烟丝从灰壳最外端升起；与红热发光点分离，灰增长后不会从烟身内部冒烟。 */
  smokeTipWorld(): THREE.Vector3 {
    const { paperLen, filterLen } = this.paperGroup.userData as any;
    const fallback = filterLen + paperLen * Math.max(.02, this.paper.scale.y) + .07;
    return this.group.localToWorld(this.smokeScratch.set(0, this.ashTipY || fallback, 0));
  }
}
