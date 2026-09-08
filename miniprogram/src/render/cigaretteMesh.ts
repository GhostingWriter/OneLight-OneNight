// 烟支网格：水松纸滤嘴 / 烫金接装圈 / 暖白烟纸 / 克制的阴燃烟头。
import * as THREE from 'three-platformize';
import { CigSpec } from '../domain/types';
import { CigState } from '../domain/cigarette';
import { getSoftSpriteTexture } from './particleCore';
import { makeCharTexture, makeCrackedAshTexture, makeEmberTexture } from './textures';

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
    const nextRadius = Math.max(radius * .76, radius + wave * jitter);
    position.setXYZ(i, x * nextRadius / radius, y, z * nextRadius / radius);
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

export class CigaretteMesh {
  group: THREE.Group;
  private emberMat: THREE.MeshStandardMaterial;
  private paperGroup: THREE.Group;
  private paper: THREE.Mesh;
  private headGroup: THREE.Group;
  private burnEdge: THREE.Mesh;
  private charBand: THREE.Mesh;
  private emberCore: THREE.Mesh;
  private ashCap: THREE.Mesh;
  private emberFlecks: THREE.Group;
  private emberFleckMats: THREE.MeshBasicMaterial[];
  private emberGlow: THREE.Sprite;
  private tipScratch: THREE.Vector3;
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

    const paperLen = 0.83, filterLen = 0.42;
    const filterMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(spec.filterColor).convertSRGBToLinear(),
      roughness: 0.58,
    });
    const bandMat = new THREE.MeshStandardMaterial({ color: 0xC9A24B, metalness: 0.88, roughness: 0.38, envMapIntensity: 1.2 });
    const paperMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0xf5f1e8).convertSRGBToLinear(),
      roughness: 0.66,
    });

    const emberTexture = makeEmberTexture();
    this.emberMat = new THREE.MeshStandardMaterial({
      color: 0x290907, map: emberTexture, emissiveMap: emberTexture,
      emissive: 0xed3a12, emissiveIntensity: 0, roughness: .98,
    });
    this.emberMat.name = 'ember';

    this.paper = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.047, paperLen, 48), paperMat);
    this.paper.position.y = filterLen + paperLen / 2;

    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.026, 48), bandMat);
    band.position.y = filterLen + 0.013;

    // Real-device review: previous four stacked cylinders read as red building
    // blocks in SMOKE. Keep the burning construction shallow and irregular.
    this.burnEdge = new THREE.Mesh(
      makeIrregularCylinder(.043, .047, .010, 28, 2, .7, .004, .0015),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(0x735337).convertSRGBToLinear(), roughness: 1 }),
    );
    this.charBand = new THREE.Mesh(
      makeIrregularCylinder(.039, .045, .018, 28, 2, 1.9, .004, .002),
      new THREE.MeshStandardMaterial({ map: makeCharTexture(), roughness: 1, emissive: 0x210603, emissiveIntensity: .22 }),
    );
    this.emberCore = new THREE.Mesh(
      makeIrregularCylinder(.033, .039, .022, 28, 2, 3.2, .005, .003),
      this.emberMat,
    );
    this.ashCap = new THREE.Mesh(
      makeIrregularCylinder(.021, .040, .11, 28, 4, 4.1, .012, .004),
      new THREE.MeshStandardMaterial({ map: makeCrackedAshTexture(), color: 0x66645f, roughness: 1 }),
    );
    this.ashCap.scale.y = .08;

    const fleckLayout = [[-.021,-.005,.037],[.003,-.007,.039],[.022,-.002,.035],[-.010,.007,.039],[.016,.010,.035]];
    for (let i = 0; i < fleckLayout.length; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: i % 3 === 0 ? 0xffc45f : 0xff5b19, transparent: true, opacity: 0 });
      const fleck = new THREE.Mesh(new THREE.SphereGeometry(i % 2 ? .004 : .005, 6, 4), mat);
      fleck.position.set(fleckLayout[i][0], fleckLayout[i][1], fleckLayout[i][2]);
      this.emberFlecks.add(fleck);
      this.emberFleckMats.push(mat);
    }

    this.headGroup.add(this.burnEdge, this.charBand, this.emberCore, this.ashCap, this.emberFlecks);
    this.headGroup.visible = false;
    this.paperGroup.add(this.paper, band, this.headGroup);
    this.paperGroup.userData = { paperLen, filterLen };

    this.emberGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: getSoftSpriteTexture(), color: 0xe63c18,
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0,
    }));
    this.emberGlow.position.set(0, filterLen + paperLen + 0.035, 0.055);
    this.emberGlow.scale.setScalar(0.075);
    this.headGroup.add(this.emberGlow);

    const filter = new THREE.Mesh(new THREE.CylinderGeometry(0.049, 0.049, filterLen, 48), filterMat);
    filter.position.y = filterLen / 2;
    this.group.add(filter, this.paperGroup);
  }

  update(state: CigState, inhaling: boolean, tMs: number) {
    const { paperLen, filterLen } = this.paperGroup.userData as any;
    const remainRatio = 1 - state.burn;
    const curLen = Math.max(0.02, paperLen * remainRatio);
    const paperTop = filterLen + curLen;
    this.paper.scale.y = Math.max(0.02, remainRatio);
    this.paper.position.y = filterLen + curLen / 2;

    this.burnEdge.position.y = paperTop + .004;
    this.charBand.position.y = paperTop + .014;
    this.emberCore.position.y = paperTop + .028;
    const ashUnits = Math.max(0, state.ashSegments + state.ashProgress);
    const ashLength = .008 + Math.min(.105, ashUnits * .030);
    this.ashCap.scale.y = ashLength / .11;
    this.ashCap.position.y = paperTop + .036 + ashLength / 2;
    this.ashTipY = paperTop + .036 + ashLength;
    this.emberFlecks.position.y = paperTop + .028;

    const burning = state.phase === 'burning' || state.phase === 'inhaling';
    const dt = this.lastUpdateMs ? Math.max(0, Math.min(.05, (tMs - this.lastUpdateMs) / 1000)) : 1 / 60;
    this.lastUpdateMs = tMs;
    if (burning && !this.wasBurning) this.emberEnergy = .72;
    const target = burning ? (inhaling ? .82 : .18) : 0;
    const response = target > this.emberEnergy ? 6.5 : 1.8;
    this.emberEnergy += (target - this.emberEnergy) * Math.min(1, dt * response);
    const flicker = .92 + .055 * Math.sin(tMs * .019) + .025 * Math.sin(tMs * .053 + 1.7);
    const glowStrength = Math.max(0, this.emberEnergy * flicker);
    this.emberMat.emissiveIntensity = burning ? .12 + glowStrength * 1.05 : 0;
    for (let i = 0; i < this.emberFlecks.children.length; i++) {
      const localPulse = .80 + .20 * Math.sin(tMs * (.010 + i * .0017) + i * 1.9);
      this.emberFleckMats[i].opacity = burning ? Math.min(.46, .025 + glowStrength * localPulse * .38) : 0;
      this.emberFlecks.children[i].scale.setScalar(.72 + glowStrength * (.12 + (i % 3) * .03));
    }
    this.emberGlow.position.y = paperTop + .032;
    (this.emberGlow.material as THREE.SpriteMaterial).opacity = burning ? .025 + .12 * glowStrength : 0;
    this.emberGlow.scale.setScalar(.045 + .028 * glowStrength);
    this.headGroup.visible = burning;
    this.wasBurning = burning;
  }

  emberTipWorld(): THREE.Vector3 {
    const { paperLen, filterLen } = this.paperGroup.userData as any;
    const remainRatio = Math.max(0.02, this.paper.scale.y);
    return this.group.localToWorld(this.tipScratch.set(0, filterLen + paperLen * remainRatio, 0));
  }

  smokeTipWorld(): THREE.Vector3 {
    const { paperLen, filterLen } = this.paperGroup.userData as any;
    const fallback = filterLen + paperLen * Math.max(.02, this.paper.scale.y) + .05;
    return this.group.localToWorld(this.smokeScratch.set(0, this.ashTipY || fallback, 0));
  }
}
