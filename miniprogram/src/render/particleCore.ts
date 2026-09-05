// 通用 GPU 粒子系统：环形缓冲 + 顶点着色器计算轨迹（curl 近似扰动 + 风）
// 所有粒子子系统（烟/火/灰/火星）共用本类，差异仅在 ParticleSystemConfig
// 柔光贴图/烟团贴图均为模块级懒共享：多套系统共用一份纹理，统一由 disposeSharedSpriteTexture() 释放
import * as THREE from 'three-platformize';
import { makeSoftSpriteTexture, makeSmokePuffTexture, makeFlameCoreTexture } from './textures';

let sharedTex: THREE.Texture | null = null;
let sharedPuffTex: THREE.Texture | null = null;
let sharedFlameTex: THREE.Texture | null = null;

/** 柔光软点贴图（径向渐变）：模块级懒共享（同款显式 if 懒初始化，理由见上） */
export function getSoftSpriteTexture(): THREE.Texture {
  if (!sharedTex) sharedTex = makeSoftSpriteTexture();
  return sharedTex;
}

/** 烟团贴图（絮状结构）：模块级懒共享，sideStream/exhale 共用同一实例。
 *  懒初始化用显式 if 而非 ??=/||=（ES2020/21 语法，IDE 产物不降级，真机 SyntaxError） */
export function getSmokePuffTexture(): THREE.Texture {
  if (!sharedPuffTex) sharedPuffTex = makeSmokePuffTexture();
  return sharedPuffTex;
}

/** 焰芯贴图（128px 亮核紧凑）：flame 专用，颗粒感与清晰度都高于通用柔光 */
export function getFlameCoreTexture(): THREE.Texture {
  if (!sharedFlameTex) sharedFlameTex = makeFlameCoreTexture();
  return sharedFlameTex;
}

export interface ParticleSystemConfig {
  max: number;                      // 粒子上限
  blending: THREE.Blending;         // NormalBlending(烟/灰) | AdditiveBlending(火/火星)
  colorA: number; colorB: number;   // 寿命颜色 ramp 两端
  opacity: number;
  scaleStart: number; scaleEnd: number; // 点尺寸(px @300 距离) 随龄变化
  turbulence: number;               // 侧向涡卷强度
  gravity: number;                  // 负值上升 / 正值下坠
  tex?: THREE.Texture;              // 自定义粒子贴图；缺省共享柔光软点
  spin?: number;                    // 自转系数（0=不转；烟/灰 1，火焰 0——焰形不能打转）
  stretch?: number;                 // 纵向拉伸采样 <1=竖向拉长（火焰柱状）；缺省 1 不变
}

const VERT = `
attribute vec3 aVel; attribute float aBirth; attribute float aLife;
attribute float aSize; attribute float aSeed;
uniform float uTime; uniform vec2 uWind; uniform float uTurb; uniform float uGravity;
uniform float uScaleStart; uniform float uScaleEnd; uniform float uSizeFactor;
varying float vAge; varying float vSeed;
void main() {
  float t = uTime - aBirth;
  float age = clamp(t / aLife, 0.0, 1.0);
  vAge = age;
  vSeed = aSeed;
  vec3 pos = position + aVel * t;
  float w = uTime * 0.7 + aSeed * 6.2831;
  pos.x += sin(w + pos.y * 1.7) * uTurb * age;
  pos.z += cos(w * 1.3 + pos.y * 2.1) * uTurb * age;
  pos.x += uWind.x * age * age;
  pos.y += (uGravity + uWind.y) * age * age;
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  float size = mix(uScaleStart, uScaleEnd, age) * aSize;
  gl_PointSize = t > aLife ? 0.0 : min(size * (uSizeFactor / max(0.1, -mv.z)), 256.0);
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = `
uniform sampler2D uTex; uniform vec3 uColorA; uniform vec3 uColorB; uniform float uOpacity;
uniform float uSpin; uniform float uStretch;
varying float vAge; varying float vSeed;
void main() {
  float ang = (vSeed * 6.2831 + vAge * 1.6) * uSpin;   // uSpin=0 焰形不转，保持竖直
  vec2 uv = (gl_PointCoord - 0.5) * vec2(1.0, uStretch); // 采样压缩=显示竖向拉长
  float cs = cos(ang), sn = sin(ang);
  vec4 tex = texture2D(uTex, mat2(cs, -sn, sn, cs) * uv + 0.5);
  float fade = smoothstep(0.0, 0.15, vAge) * (1.0 - smoothstep(0.55, 1.0, vAge));
  vec3 col = mix(uColorA, uColorB, vAge);
  float a = tex.a * fade * uOpacity;
  if (a < 0.01) discard;
  gl_FragColor = vec4(col, a);
}`;

export class ParticleSystem {
  points: THREE.Points;
  private cfg: ParticleSystemConfig;
  private geo: THREE.BufferGeometry;
  private mat: THREE.ShaderMaterial;
  private cursor: number;   // 类字段初始化器入构造函数（ES2022 类字段真机不支持，全项目禁用）
  private time: number;
  private attrs: { pos: Float32Array; vel: Float32Array; birth: Float32Array;
                   life: Float32Array; size: Float32Array; seed: Float32Array };

  constructor(cfg: ParticleSystemConfig) {
    this.cursor = 0;   // 类字段初始化器入构造函数（ES2022 类字段真机不支持，全项目禁用）
    this.time = 0;
    this.cfg = cfg;
    const n = cfg.max;
    this.attrs = {
      pos: new Float32Array(n * 3), vel: new Float32Array(n * 3),
      birth: new Float32Array(n).fill(-1e6), life: new Float32Array(n).fill(1),
      size: new Float32Array(n), seed: new Float32Array(n),
    };
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.attrs.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aVel', new THREE.BufferAttribute(this.attrs.vel, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aBirth', new THREE.BufferAttribute(this.attrs.birth, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aLife', new THREE.BufferAttribute(this.attrs.life, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aSize', new THREE.BufferAttribute(this.attrs.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aSeed', new THREE.BufferAttribute(this.attrs.seed, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthWrite: false, blending: cfg.blending,
      uniforms: {
        uTime: { value: 0 }, uWind: { value: new THREE.Vector2(0, 0) },
        uTurb: { value: cfg.turbulence }, uGravity: { value: cfg.gravity },
        uScaleStart: { value: cfg.scaleStart }, uScaleEnd: { value: cfg.scaleEnd },
        uSizeFactor: { value: 300 }, // 透视点尺寸因子；预期经 setSizeFactor(canvas.height*0.5) 校准
        uTex: { value: cfg.tex || getSoftSpriteTexture() },
        uColorA: { value: new THREE.Color(cfg.colorA) },
        uColorB: { value: new THREE.Color(cfg.colorB) },
        uOpacity: { value: cfg.opacity },
        uSpin: { value: cfg.spin === undefined ? 1 : cfg.spin },
        uStretch: { value: cfg.stretch === undefined ? 1 : cfg.stretch },
      },
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
  }

  spawn(origin: THREE.Vector3, vel: THREE.Vector3, lifeSec: number, size: number) {
    const i = this.cursor; this.cursor = (this.cursor + 1) % this.cfg.max;
    this.attrs.pos[i * 3] = origin.x; this.attrs.pos[i * 3 + 1] = origin.y; this.attrs.pos[i * 3 + 2] = origin.z;
    this.attrs.vel[i * 3] = vel.x; this.attrs.vel[i * 3 + 1] = vel.y; this.attrs.vel[i * 3 + 2] = vel.z;
    this.attrs.birth[i] = this.time;
    this.attrs.life[i] = lifeSec;
    this.attrs.size[i] = size;
    this.attrs.seed[i] = Math.random();
    (this.geo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.getAttribute('aVel') as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.getAttribute('aBirth') as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.getAttribute('aLife') as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.getAttribute('aSize') as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.getAttribute('aSeed') as THREE.BufferAttribute).needsUpdate = true;
  }

  // 单调时钟：防系统跳时——快进/NTP 校时会让 Date.now 差值出现巨幅负 uTime，粒子全部 fade=0 不可见
  update(dtSec = 1 / 60) {
    this.time += dtSec;
    this.mat.uniforms.uTime.value = this.time;
  }
  setWind(x: number, y: number) { (this.mat.uniforms.uWind.value as THREE.Vector2).set(x, y); }
  /** 运行时改写寿命颜色 ramp 两端（如吐烟按烟支 smokeTint 着色） */
  setColors(a: number, b: number) {
    (this.mat.uniforms.uColorA.value as THREE.Color).set(a);
    (this.mat.uniforms.uColorB.value as THREE.Color).set(b);
  }
  /** 点尺寸透视因子：预期传 drawingBufferHeight * 0.5（对齐 three PointsMaterial sizeAttenuation 约定） */
  setSizeFactor(px: number) { this.mat.uniforms.uSizeFactor.value = px; }
  // 注意：共享柔光/烟团贴图不在此释放（多系统共用），页面彻底卸载时调 disposeSharedSpriteTexture()
  dispose() { this.geo.dispose(); this.mat.dispose(); }
}

/** 页面彻底卸载时释放共享柔光贴图与烟团贴图 */
export function disposeSharedSpriteTexture() {
  if (sharedTex) sharedTex.dispose();
  sharedTex = null;
  if (sharedPuffTex) sharedPuffTex.dispose();
  sharedPuffTex = null;
  if (sharedFlameTex) sharedFlameTex.dispose();
  sharedFlameTex = null;
}
