// 阴燃侧烟：细、软、低对比的连续烟丝。
import * as THREE from 'three-platformize';

interface RibbonStrip {
  geometry: THREE.BufferGeometry;
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  positions: Float32Array;
  centers: Float32Array;
  nodes: number;
  phase: number;
  length: number;
  width: number;
  opacity: number;
}

function makeRibbonTexture(): THREE.Texture {
  const canvas = wx.createOffscreenCanvas({ type: '2d', width: 32, height: 256 } as any);
  const ctx = canvas.getContext('2d');
  const cross = ctx.createLinearGradient(0, 0, 32, 0);
  cross.addColorStop(0, 'rgba(255,255,255,0)');
  cross.addColorStop(.34, 'rgba(255,255,255,.16)');
  cross.addColorStop(.5, 'rgba(255,255,255,.42)');
  cross.addColorStop(.66, 'rgba(255,255,255,.16)');
  cross.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = cross;
  ctx.fillRect(0, 0, 32, 256);
  ctx.globalCompositeOperation = 'destination-in';
  const life = ctx.createLinearGradient(0, 0, 0, 256);
  life.addColorStop(0, 'rgba(255,255,255,0)');
  life.addColorStop(.10, 'rgba(255,255,255,.9)');
  life.addColorStop(.52, 'rgba(255,255,255,.54)');
  life.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = life;
  ctx.fillRect(0, 0, 32, 256);
  return new THREE.CanvasTexture(canvas as any);
}

function createStrip(texture: THREE.Texture, nodes: number, phase: number, length: number, width: number, opacity: number): RibbonStrip {
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(nodes * 2 * 3);
  const centers = new Float32Array(nodes * 3);
  const uvs = new Float32Array(nodes * 2 * 2);
  const indices: number[] = [];
  for (let i = 0; i < nodes; i++) {
    const s = i / (nodes - 1), u = i * 4;
    uvs[u] = 0; uvs[u + 1] = s; uvs[u + 2] = 1; uvs[u + 3] = s;
    if (i < nodes - 1) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  const material = new THREE.MeshBasicMaterial({
    map: texture, color: 0xd8dce2, transparent: true, opacity: 0,
    depthWrite: false, blending: THREE.NormalBlending, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 0;
  mesh.visible = false;
  return { geometry, mesh, material, positions, centers, nodes, phase, length, width, opacity };
}

export class SmokeRibbon {
  private texture: THREE.Texture;
  private strips: RibbonStrip[];
  private time: number;
  private visibility: number;

  constructor() {
    this.texture = makeRibbonTexture();
    this.strips = [
      createStrip(this.texture, 20, .35, .72, .018, .23),
      createStrip(this.texture, 15, 2.4, .52, .011, .075),
    ];
    this.time = 0;
    this.visibility = 0;
  }

  addTo(scene: THREE.Scene) { for (const strip of this.strips) scene.add(strip.mesh); }

  update(origin: THREE.Vector3, dtSec: number, active: boolean, power: number) {
    this.time += dtSec;
    const target = active ? 1 : 0;
    this.visibility += (target - this.visibility) * Math.min(1, dtSec * (active ? 2.5 : 1.4));
    const shown = this.visibility > .012;
    for (let i = 0; i < this.strips.length; i++) {
      const strip = this.strips[i];
      strip.mesh.visible = shown && (i === 0 || power > .7);
      strip.material.opacity = strip.opacity * this.visibility * (power < .75 ? .75 : 1);
      if (strip.mesh.visible) this.updateStrip(strip, origin, i);
    }
  }

  private updateStrip(strip: RibbonStrip, origin: THREE.Vector3, stripIndex: number) {
    const t = this.time, centers = strip.centers;
    for (let i = 0; i < strip.nodes; i++) {
      const s = i / (strip.nodes - 1);
      // Fewer/smaller turns prevent the old S-shaped grey cable look.
      const amp = .006 + s * (.060 + stripIndex * .010);
      const curl = Math.sin(t * .42 + s * 4.3 + strip.phase) * amp
        + Math.sin(t * .19 + s * 7.2 + strip.phase * 1.7) * amp * .22;
      const drift = (stripIndex ? -.014 : .010) * s;
      centers[i * 3] = origin.x + curl + drift;
      centers[i * 3 + 1] = origin.y + .010 + strip.length * s + Math.sin(t * .23 + s * 3.2 + strip.phase) * .010 * s;
      centers[i * 3 + 2] = origin.z + .065 + Math.cos(t * .27 + s * 4.0 + strip.phase) * .010 * s;
    }
    for (let i = 0; i < strip.nodes; i++) {
      const prev = Math.max(0, i - 1), next = Math.min(strip.nodes - 1, i + 1);
      const dx = centers[next * 3] - centers[prev * 3];
      const dy = centers[next * 3 + 1] - centers[prev * 3 + 1];
      const inv = 1 / Math.max(.0001, Math.sqrt(dx * dx + dy * dy));
      const nx = -dy * inv, ny = dx * inv;
      const s = i / (strip.nodes - 1);
      const breathe = .78 + .12 * Math.sin(t * .55 + s * 5.0 + strip.phase);
      const half = strip.width * (.34 + .66 * s) * breathe;
      const p = i * 6, c = i * 3;
      strip.positions[p] = centers[c] + nx * half;
      strip.positions[p + 1] = centers[c + 1] + ny * half;
      strip.positions[p + 2] = centers[c + 2];
      strip.positions[p + 3] = centers[c] - nx * half;
      strip.positions[p + 4] = centers[c + 1] - ny * half;
      strip.positions[p + 5] = centers[c + 2];
    }
    (strip.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }

  dispose() {
    for (const strip of this.strips) { strip.geometry.dispose(); strip.material.dispose(); }
    this.texture.dispose();
  }
}
