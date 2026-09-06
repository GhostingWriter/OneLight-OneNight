// 打火机火焰主体：单张程序化焰面 + 底部柔光。
// 比持续堆叠上百个圆点粒子更稳定，也能明确分出蓝芯、白热区和橙色外焰。
import * as THREE from 'three-platformize';
import { getSoftSpriteTexture } from './particleCore';

/** 火焰观感的唯一调参入口；模型锚点仍由 assets/lighterModel.ts 管理。 */
export const FLAME_VISUAL = {
  width: .24,
  height: .46,
  glowSize: .24,
  swayRadians: .045,
};

const VERT = `
uniform float uTime;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec3 p = position;
  float tip = pow(uv.y, 1.7);
  p.x += (sin(uTime * 5.1 + uv.y * 3.4) * 0.020
        + sin(uTime * 8.7 + uv.y * 6.1) * 0.008) * tip;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

const FRAG = `
uniform float uTime;
uniform float uPower;
varying vec2 vUv;

float flameNoise(vec2 p) {
  return sin(p.x * 17.0 + uTime * 5.3) * 0.055
       + sin(p.y * 23.0 - uTime * 7.1) * 0.035
       + sin((p.x + p.y) * 31.0 + uTime * 3.7) * 0.020;
}

void main() {
  float y = clamp(vUv.y, 0.0, 1.0);
  float x = (vUv.x - 0.5) * 2.0;
  float tipSway = sin(uTime * 4.4 + y * 4.0) * 0.11 * y * y;
  float width = mix(0.53, 0.025, pow(y, 0.78));
  width *= 1.0 + flameNoise(vec2(x, y));
  float radial = abs(x - tipSway) / max(width, 0.025);
  float body = 1.0 - smoothstep(0.72, 1.0, radial);
  body *= smoothstep(0.0, 0.055, y) * (1.0 - smoothstep(0.82, 1.0, y));

  // 外缘橙红、主体金黄、中心白热；根部单独混入短而清晰的蓝色焰芯。
  vec3 outer = vec3(1.0, 0.17, 0.025);
  vec3 gold = vec3(1.0, 0.62, 0.08);
  vec3 hot = vec3(1.0, 0.96, 0.68);
  vec3 color = mix(outer, gold, smoothstep(0.96, 0.48, radial));
  color = mix(color, hot, smoothstep(0.48, 0.08, radial) * smoothstep(0.05, 0.25, y));
  float blueCore = (1.0 - smoothstep(0.10, 0.29, y)) * (1.0 - smoothstep(0.05, 0.72, radial));
  color = mix(color, vec3(0.16, 0.55, 1.0), blueCore * 0.92);

  float flicker = 0.90 + 0.07 * sin(uTime * 13.0) + 0.03 * sin(uTime * 21.0 + 1.2);
  float alpha = body * flicker * uPower;
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(color, alpha);
}`;

export class FlameEffect {
  group: THREE.Group;
  private body: THREE.Mesh;
  private bodyMaterial: THREE.ShaderMaterial;
  private glow: THREE.Sprite;
  private time: number;
  private strength: number;

  constructor() {
    this.time = 0;
    this.strength = 0;
    this.group = new THREE.Group();
    this.group.name = 'runtimeFlame';
    this.group.visible = false;

    this.bodyMaterial = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { uTime: { value: 0 }, uPower: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.body = new THREE.Mesh(new THREE.PlaneGeometry(FLAME_VISUAL.width, FLAME_VISUAL.height, 1, 8), this.bodyMaterial);
    this.body.position.y = FLAME_VISUAL.height * .48;
    this.body.renderOrder = 2;

    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: getSoftSpriteTexture(), color: 0xff7a22, transparent: true,
      opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.glow.position.y = .045;
    this.glow.position.z = -.006;
    this.glow.scale.set(FLAME_VISUAL.glowSize, FLAME_VISUAL.glowSize, 1);
    this.glow.renderOrder = 1;
    this.group.add(this.glow, this.body);
  }

  addTo(scene: THREE.Scene) { scene.add(this.group); }

  update(origin: THREE.Vector3, dtSec: number, lit: boolean) {
    this.time += dtSec;
    const target = lit ? 1 : 0;
    this.strength += (target - this.strength) * Math.min(1, dtSec * (lit ? 18 : 24));
    if (!lit && this.strength < .015) this.strength = 0;
    this.group.visible = this.strength > 0;
    this.bodyMaterial.uniforms.uPower.value = this.strength;
    if (!this.group.visible) return;

    this.group.position.copy(origin);
    this.group.position.z += .012; // 焰面略靠近相机，避免与烟囱口争深度。
    const f1 = Math.sin(this.time * 11.7);
    const f2 = Math.sin(this.time * 17.3 + 1.4);
    this.group.rotation.z = (f1 * .68 + f2 * .32) * FLAME_VISUAL.swayRadians;
    this.body.scale.set(1 + f2 * .045, 1 + f1 * .055, 1);
    this.bodyMaterial.uniforms.uTime.value = this.time;
    const glowMaterial = this.glow.material as THREE.SpriteMaterial;
    glowMaterial.opacity = this.strength * (.34 + .07 * f2);
  }

  dispose() {
    (this.body.geometry as THREE.BufferGeometry).dispose();
    this.bodyMaterial.dispose();
    // glow 使用 particleCore 的共享柔光贴图，纹理由页面卸载流程统一释放。
    (this.glow.material as THREE.SpriteMaterial).dispose();
  }
}
