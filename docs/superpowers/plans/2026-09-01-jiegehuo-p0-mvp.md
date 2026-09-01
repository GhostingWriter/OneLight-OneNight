# 「借个火」P0 MVP 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 交付「借个火」微信小程序 P0 MVP：完整抽烟仪式链（选烟→取火→点烟→吸→弹灰→掐灭→归档）、WebGL 粒子烟火渲染、每日 1 根配额 + 烟票克制奖励、3 款烟 + 2 款打火机、电子烟灰缸历史、1 个场景（深夜车内）。

**Architecture:** 原生微信小程序（TypeScript）。领域逻辑（配额/状态机/库存/持久化）为纯 TS 模块，严格 TDD（jest）；渲染层为 three.js（three-platformize 适配）统一 WebGL 载体——通用 GPU 粒子系统（Points + ShaderMaterial）驱动烟/火/灰，烟支与打火机为程序化/代码资产网格；仪式链由 director 状态编排器驱动；P0 全本地存储、无后端、不接支付。

**Tech Stack:** 微信小程序（useCompilerPlugins: typescript）、three-platformize、jest + ts-jest、wx.createInnerAudioContext、wx.vibrateShort。

**设计文档：** `docs/差异化方案与产品设计.md`（v0.3，含 §5.3 技术选型定稿与 §10.1 决策记录）

**测试策略说明：** 领域逻辑（Task A1–A5）严格 TDD；渲染/页面/交互（Task B/C/D/E）无实用单测手段，以「实现 → 微信开发者工具预览 → 真机验收清单」替代，每个任务内附具体验收项。视觉资产的"手感调参"（颜色、粒子规模、光强）允许执行者在标注范围内微调，不视为偏离计划。

**环境注意（Windows + Git Bash）：**
- 微信开发者工具的「构建 npm」「预览」「真机调试」是 GUI/CLI 操作，无法在 bash 中完成——执行到相应步骤时明确暂停并提示用户操作，写明预期结果后再继续。
- bash 命令均在仓库根 `D:\Zcode workspace\smoke-miniprogram` 执行。
- 若 `three-platformize` 集成失败（Spike S1 判定），兜底方案见 Task S1 末尾，**不得**静默改为官方 threejs-miniprogram r108（img2threejs 资产不兼容）。

---

## 任务总览

| 阶段 | 任务 | 产出 |
|---|---|---|
| 0 脚手架 | Task 0 | git 仓库 + 小程序 TS 工程 + jest 环境 |
| S Spike | Task S1 / S2 / S3 | three-platformize 集成 / img2threejs 资产 / 粒子帧率，三项 Go-NoGo |
| A 领域逻辑 | Task A1–A5 | 配额烟票 / 燃烧状态机 / 打火机模型 / 目录库存 / 持久化（全部 TDD） |
| B 渲染层 | Task B1–B6 | 引擎 / 粒子核心 / 粒子配置 / 烟支网格 / 打火机网格 / 仪式舞台 |
| C 仪式页 | Task C1–C4 | 页面骨架 / 手势桥接 / 导演编排 / 音效震动 |
| D 页面 | Task D1–D3 | 今日页 / 烟灰缸页 / 仓库兑换页 |
| E 收尾 | Task E1–E3 | 年龄门槛+健康警示 / 全局配置 / 真机验收 |

---

# 阶段 0：脚手架

### Task 0: 仓库初始化与小程序 TS 工程

**Files:**
- Create: `.gitignore`、`package.json`、`jest.config.js`、`tsconfig.json`、`project.config.json`、`miniprogram/app.ts`、`miniprogram/app.json`、`miniprogram/app.wxss`、`miniprogram/package.json`、`miniprogram/sitemap.json`、`tests/smoke.test.ts`

- [ ] **Step 1: 初始化 git 仓库**

```bash
cd "D:\Zcode workspace\smoke-miniprogram" && git init
```

- [ ] **Step 2: 写 .gitignore**

`.gitignore` 内容：

```gitignore
node_modules/
miniprogram/miniprogram_npm/
dist/
*.log
.DS_Store
```

（`miniprogram_npm` 是开发者工具「构建 npm」的产物，可再生，不入库。）

- [ ] **Step 3: 写根 package.json（工具链，非小程序依赖）**

```json
{
  "name": "jiegehuo",
  "private": true,
  "scripts": {
    "test": "jest"
  },
  "devDependencies": {
    "jest": "^29.7.0",
    "ts-jest": "^29.1.1",
    "typescript": "^5.4.5"
  }
}
```

- [ ] **Step 4: 写 jest.config.js 与 tsconfig.json**

`jest.config.js`：

```js
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  testMatch: ['**/*.test.ts']
};
```

`tsconfig.json`：

```json
{
  "compilerOptions": {
    "target": "ES2018",
    "module": "CommonJS",
    "strict": true,
    "esModuleInterop": true,
    "lib": ["ES2018"],
    "types": ["jest", "miniprogram-api-typings"]
  },
  "include": ["miniprogram/**/*.ts", "tests/**/*.ts"]
}
```

- [ ] **Step 5: 安装类型与工具依赖**

```bash
npm install && npm install -D miniprogram-api-typings
```

预期：`npm test` 报 "No tests found"（正常，稍后补测试）。

- [ ] **Step 6: 写小程序工程骨架**

`project.config.json`（appid 用测试号占位，用户有正式 appid 后替换）：

```json
{
  "appid": "touristappid",
  "compileType": "miniprogram",
  "miniprogramRoot": "miniprogram/",
  "projectname": "jiegehuo",
  "setting": {
    "useCompilerPlugins": ["typescript"],
    "minified": true,
    "urlCheck": false
  },
  "libVersion": "3.0.0"
}
```

`miniprogram/package.json`（小程序 npm 依赖，供「构建 npm」）：

```json
{
  "name": "jiegehuo-mp",
  "version": "1.0.0",
  "dependencies": {
    "three-platformize": "^0.1.0"
  }
}
```

注意：版本号以 `npm view three-platformize version` 实际最新为准，装完把实际版本回填此处。

`miniprogram/app.json`：

```json
{
  "pages": ["pages/index/index", "pages/ritual/ritual", "pages/ashtray/ashtray", "pages/locker/locker"],
  "window": {
    "navigationBarBackgroundColor": "#0b0b0d",
    "navigationBarTextStyle": "white",
    "navigationBarTitleText": "借个火",
    "backgroundColor": "#0b0b0d",
    "backgroundTextStyle": "dark"
  },
  "lazyCodeLoading": "requiredComponents",
  "sitemapLocation": "sitemap.json"
}
```

`miniprogram/sitemap.json`：

```json
{ "desc": "关于本文件的更多信息，请参考文档", "rules": [{ "action": "allow", "page": "*" }] }
```

`miniprogram/app.ts`：

```ts
// app.ts
App({
  onLaunch() {
    // P0 无全局初始化逻辑；领域状态由各页面经 src/game/context.ts 读取
  }
});
```

`miniprogram/app.wxss`（全局深色基调，风格化写实的底色）：

```css
page {
  background: #0b0b0d;
  color: #e8e2d6;
  font-family: -apple-system, "PingFang SC", "Helvetica Neue", sans-serif;
}
.card {
  background: #15151a;
  border: 1rpx solid #2a2a30;
  border-radius: 20rpx;
  padding: 32rpx;
}
.gold { color: #d4b06a; }
.btn-primary {
  background: linear-gradient(180deg, #3a3126, #2b241b);
  border: 1rpx solid #d4b06a;
  color: #f0e6d2;
  border-radius: 16rpx;
}
.health-warn {
  color: #b03a2e;
  font-size: 20rpx;
  letter-spacing: 2rpx;
  text-align: center;
  opacity: 0.85;
}
```

随后创建四个空页面目录（占位文件，后续任务填充）：`pages/index/`、`pages/ritual/`、`pages/ashtray/`、`pages/locker/`，每个目录放同名 `.ts`(空 Page)、`.wxml`(空 view)、`.wxss`(空)、`.json`(`{"usingComponents":{}}`)。

- [ ] **Step 7: 写冒烟测试验证 jest 管线**

`tests/smoke.test.ts`：

```ts
test('jest + ts pipeline works', () => {
  expect(1 + 1).toBe(2);
});
```

```bash
npm test
```

预期：1 passed。

- [ ] **Step 8: 用微信开发者工具打开工程验证编译**

> ⏸ 暂停提示用户：用微信开发者工具「导入项目」选择仓库根目录（识别 project.config.json），确认 TypeScript 编译无报错、四 个占位页面可打开。

预期：模拟器显示四个空白深色页面，控制台无红色错误。

- [ ] **Step 9: Commit**

```bash
git add -A && git commit -m "chore: miniprogram TS scaffold + jest pipeline"
```

---

# 阶段 S：Spike 验证（Go/NoGo 关口）

### Task S1: three-platformize 渲染集成 Spike

**Files:**
- Create: `miniprogram/pages/index/index.ts`（覆盖占位）、`miniprogram/pages/index/index.wxml`、`miniprogram/pages/index/index.wxss`

- [ ] **Step 1: 安装并构建 npm**

```bash
cd miniprogram && npm install
```

> ⏸ 暂停提示用户：微信开发者工具 → 菜单「工具 → 构建 npm」。预期：生成 `miniprogram/miniprogram_npm/three-platformize/`，无报错。

- [ ] **Step 2: 写旋转立方体验证页**

`miniprogram/pages/index/index.wxml`：

```xml
<canvas type="webgl" id="gl" class="gl"></canvas>
<view class="tip">three-platformize Spike：{{fps}} fps / r{{rev}}</view>
```

`miniprogram/pages/index/index.wxss`：

```css
.gl { width: 100vw; height: 80vh; display: block; }
.tip { text-align: center; padding: 24rpx; color: #d4b06a; }
```

`miniprogram/pages/index/index.ts`：

```ts
// Spike S1: 验证 three-platformize 在微信小程序内可用（旋转金属立方体 + 帧率）
import * as THREE from 'three-platformize';

Page({
  data: { fps: 0, rev: THREE.REVISION || '?' },
  async onReady() {
    const canvas = await this.getCanvas('#gl');
    const info = wx.getSystemInfoSync();
    const dpr = Math.min(info.pixelRatio, 2);
    canvas.width = info.windowWidth * dpr;
    canvas.height = info.windowHeight * 0.8 * dpr;
    const renderer = new THREE.WebGLRenderer({
      canvas,
      context: canvas.getContext('webgl', { alpha: true, antialias: true }),
    });
    renderer.setPixelRatio(dpr);
    renderer.setSize(canvas.width, canvas.height, false);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, canvas.width / canvas.height, 0.1, 100);
    camera.position.set(0, 0, 5);

    scene.add(new THREE.HemisphereLight(0x8a7a5c, 0x11100e, 1.2));
    const key = new THREE.PointLight(0xffb066, 30, 20);
    key.position.set(2, 3, 4);
    scene.add(key);

    const box = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 1.6, 1.6),
      new THREE.MeshStandardMaterial({ color: 0xd4b06a, metalness: 0.85, roughness: 0.35 })
    );
    scene.add(box);

    let frames = 0, last = Date.now(), lastT = last;
    const loop = () => {
      const t = Date.now();
      const dt = (t - lastT) / 1000;
      lastT = t;
      box.rotation.x += dt * 0.8;
      box.rotation.y += dt * 1.1;
      renderer.render(scene, camera);
      frames++;
      if (t - last > 1000) {
        this.setData({ fps: frames });
        frames = 0; last = t;
      }
      canvas.requestAnimationFrame(loop);
    };
    canvas.requestAnimationFrame(loop);
  },
  getCanvas(id: string): Promise<any> {
    return new Promise((resolve) =>
      wx.createSelectorQuery().in(this as any)
        .select(id).fields({ node: true }).exec((res) => resolve(res[0].node))
    );
  }
});
```

> ⏸ 暂停提示用户：开发者工具模拟器 + 「预览」到一台 Android 真机与一台 iPhone。验收：金色金属立方体平滑旋转，模拟器与真机均显示 fps；记录真机 fps 到 `docs/perf-log.md`（本任务创建该文件，格式：`| 日期 | 机型 | 场景 | fps | 备注 |`）。

- [ ] **Step 3: Go/NoGo 判定**

- **Go**：双端真机 fps ≥ 50 → 继续。
- **NoGo**（黑屏/WebGL 上下文获取失败/帧率 < 30）：依次尝试：① 升降基础库版本（project.config.json libVersion 2.33.0 ↔ 3.x）；② 改用付费 ThreeX（three-x.cn，个人版 498 元，需用户确认购买）；③ 仍失败则停下向用户汇报，不得自行降级到 Canvas 2D 主渲染（那是 P0 范围变更，需重新拍板）。

- [ ] **Step 4: Commit**

```bash
git add -A && git commit -m "spike(S1): three-platformize rotating metal cube on webgl canvas"
```

---

### Task S2: img2threejs 打火机资产 Spike（含程序化兜底）

**Files:**
- Create: `design/assets/brass-courier-ref.png`（参考图）、`miniprogram/src/render/assets/brassCourier.ts`（AI 生成或程序化兜底）、`tests/spike-s2.note.md`（记录生成过程与结论）

- [ ] **Step 1: 准备参考图**

用任意绘图/AI 生图手段产出一张**风格化写实的黄铜煤油打火机**（Zippo 轮廓、开盖状态、哑光黄铜）参考图，存为 `design/assets/brass-courier-ref.png`。要求：单物体、深色背景、侧 45° 视角、分辨率 ≥ 768px。此图同时是后续美术基调板的第一块。

- [ ] **Step 2: 运行 img2threejs 生成代码资产**

按 [img2threejs 仓库](https://github.com/img2threejs/img2threejs) README 把该技能装入当前编码代理环境，用 `design/assets/brass-courier-ref.png` 作为参考图跑完整 sculpting 管线（blockout → structure → form → material → surface → lighting → interaction），产出 `THREE.Group` 工厂函数的 TypeScript 文件，人工审查后放入 `miniprogram/src/render/assets/brassCourier.ts`，并做两处适配：① `import * as THREE from 'three-platformize'`；② 导出签名统一为：

```ts
export function createBrassCourier(): THREE.Group { /* img2threejs 生成体，含 lid 开合动画钩子 */ }
```

生成体必须暴露两个命名子对象供动画：`group.getObjectByName('lid')`（上盖，绕铰链旋转开合）与 `group.getObjectByName('wheel')`（火石轮）。若生成代码不含，需手动补齐命名。

- [ ] **Step 3:（兜底路径，仅当 Step 2 产出不可用）写程序化黄铜打火机**

判定标准：生成体在 S1 的画布中渲染出现破面/法线错误/面数 > 3 万/无法命名 lid 与 wheel，即弃用。程序化兜底 `miniprogram/src/render/assets/brassCourier.ts` 完整代码：

```ts
// 程序化黄铜煤油打火机（风格化写实兜底资产）
// 结构：body(下半壳) + lid(上盖,绕铰链开合) + chimney(防风罩) + wheel(火石轮) + wick(灯芯)
import * as THREE from 'three-platformize';

export function createBrassCourier(): THREE.Group {
  const g = new THREE.Group();
  const brass = new THREE.MeshStandardMaterial({ color: 0xb98a3e, metalness: 0.9, roughness: 0.32 });
  const brassDark = new THREE.MeshStandardMaterial({ color: 0x6e5426, metalness: 0.85, roughness: 0.5 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(1, 1.5, 0.32), brass);
  body.name = 'body';
  g.add(body);

  const lid = new THREE.Group();
  lid.name = 'lid';
  const lidShell = new THREE.Mesh(new THREE.BoxGeometry(1, 0.55, 0.32), brass);
  lidShell.position.y = 0.275;
  lid.add(lidShell);
  lid.position.set(0, 0.75, 0);           // 铰链位于顶部
  g.add(lid);

  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.3, 0.2), brassDark);
  chimney.name = 'chimney';
  chimney.position.y = 0.62;
  g.add(chimney);

  const wick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.035, 0.1, 8),
    new THREE.MeshStandardMaterial({ color: 0xd8cfae, roughness: 1 })
  );
  wick.name = 'wick';
  wick.position.y = 0.66;
  g.add(wick);

  const wheel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.09, 0.08, 16),
    new THREE.MeshStandardMaterial({ color: 0x4a4a4f, metalness: 0.95, roughness: 0.4 })
  );
  wheel.rotation.z = Math.PI / 2;
  wheel.position.set(0.28, 0.5, 0);
  wheel.name = 'wheel';
  g.add(wheel);

  return g;
}
```

- [ ] **Step 4: 在 S1 页面加载验证**

把 `index.ts` 中的 `box` 替换为：

```ts
import { createBrassCourier } from '../../src/render/assets/brassCourier';
const lighter = createBrassCourier();
scene.add(lighter);
// 循环内：lighter.rotation.y += dt * 0.8; 且每 2 秒开合一次上盖：
// lid.rotation.x = Math.sin(t / 400) > 0 ? 0 : -Math.PI * 0.55;
```

> ⏸ 验收（模拟器 + 真机）：打火机形完整、金属质感成立、上盖按周期开合、火石轮在位。把「AI 生成 or 兜底」结论与理由写入 `tests/spike-s2.note.md`。

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "spike(S2): brass courier lighter asset (img2threejs or procedural fallback)"
```

---

### Task S3: 粒子系统 Spike（烟雾 + 火焰 + 帧率）

**Files:**
- Create: `miniprogram/src/render/particleCore.ts`（Spike 先行版，阶段 B 会精化）、`miniprogram/src/render/textures.ts`

- [ ] **Step 1: 写程序化柔光贴图工具**

`miniprogram/src/render/textures.ts`：

```ts
// 运行时生成粒子柔光贴图（径向渐变），避免包内放 PNG
import * as THREE from 'three-platformize';

export function makeSoftSpriteTexture(): THREE.Texture {
  const c = wx.createOffscreenCanvas({ type: '2d', width: 64, height: 64 } as any);
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c as any);
  tex.needsUpdate = true;
  return tex;
}
```

- [ ] **Step 2: 写通用 GPU 粒子核心（Spike 版，完整实现即阶段 B 的 B2 雏形）**

`miniprogram/src/render/particleCore.ts`：

```ts
// 通用 GPU 粒子系统：环形缓冲 + 顶点着色器计算轨迹（curl 近似扰动 + 风）
// 所有粒子子系统（烟/火/灰/火星）共用本类，差异仅在 ParticleSystemConfig
import * as THREE from 'three-platformize';
import { makeSoftSpriteTexture } from './textures';

export interface ParticleSystemConfig {
  max: number;                      // 粒子上限
  blending: THREE.Blending;         // NormalBlending(烟/灰) | AdditiveBlending(火/火星)
  colorA: number; colorB: number;   // 寿命颜色 ramp 两端
  opacity: number;
  scaleStart: number; scaleEnd: number; // 点尺寸(px @300 距离) 随龄变化
  turbulence: number;               // 侧向涡卷强度
  gravity: number;                  // 负值上升 / 正值下坠
}

const VERT = `
attribute vec3 aVel; attribute float aBirth; attribute float aLife;
attribute float aSize; attribute float aSeed;
uniform float uTime; uniform vec2 uWind; uniform float uTurb; uniform float uGravity;
uniform float uScaleStart; uniform float uScaleEnd;
varying float vAge;
void main() {
  float t = uTime - aBirth;
  float age = clamp(t / aLife, 0.0, 1.0);
  vAge = age;
  vec3 pos = position + aVel * t;
  float w = uTime * 0.7 + aSeed * 6.2831;
  pos.x += sin(w + pos.y * 1.7) * uTurb * age;
  pos.z += cos(w * 1.3 + pos.y * 2.1) * uTurb * age;
  pos.x += uWind.x * age * age;
  pos.y += (uGravity + uWind.y) * age * age;
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  float size = mix(uScaleStart, uScaleEnd, age) * aSize;
  gl_PointSize = t > aLife ? 0.0 : size * (300.0 / max(0.1, -mv.z));
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = `
uniform sampler2D uTex; uniform vec3 uColorA; uniform vec3 uColorB; uniform float uOpacity;
varying float vAge;
void main() {
  vec4 tex = texture2D(uTex, gl_PointCoord);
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
  private cursor = 0;
  private attrs: { pos: Float32Array; vel: Float32Array; birth: Float32Array;
                   life: Float32Array; size: Float32Array; seed: Float32Array };
  private t0 = Date.now();

  constructor(cfg: ParticleSystemConfig) {
    this.cfg = cfg;
    const n = cfg.max;
    this.attrs = {
      pos: new Float32Array(n * 3), vel: new Float32Array(n * 3),
      birth: new Float32Array(n).fill(-1e6), life: new Float32Array(n).fill(1),
      size: new Float32Array(n), seed: new Float32Array(n),
    };
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.attrs.pos, 3));
    this.geo.setAttribute('aVel', new THREE.BufferAttribute(this.attrs.vel, 3));
    this.geo.setAttribute('aBirth', new THREE.BufferAttribute(this.attrs.birth, 1));
    this.geo.setAttribute('aLife', new THREE.BufferAttribute(this.attrs.life, 1));
    this.geo.setAttribute('aSize', new THREE.BufferAttribute(this.attrs.size, 1));
    this.geo.setAttribute('aSeed', new THREE.BufferAttribute(this.attrs.seed, 1));
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthWrite: false, blending: cfg.blending,
      uniforms: {
        uTime: { value: 0 }, uWind: { value: new THREE.Vector2(0, 0) },
        uTurb: { value: cfg.turbulence }, uGravity: { value: cfg.gravity },
        uScaleStart: { value: cfg.scaleStart }, uScaleEnd: { value: cfg.scaleEnd },
        uTex: { value: makeSoftSpriteTexture() },
        uColorA: { value: new THREE.Color(cfg.colorA) },
        uColorB: { value: new THREE.Color(cfg.colorB) },
        uOpacity: { value: cfg.opacity },
      },
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
  }

  spawn(origin: THREE.Vector3, vel: THREE.Vector3, lifeSec: number, size: number) {
    const i = this.cursor; this.cursor = (this.cursor + 1) % this.cfg.max;
    this.attrs.pos[i * 3] = origin.x; this.attrs.pos[i * 3 + 1] = origin.y; this.attrs.pos[i * 3 + 2] = origin.z;
    this.attrs.vel[i * 3] = vel.x; this.attrs.vel[i * 3 + 1] = vel.y; this.attrs.vel[i * 3 + 2] = vel.z;
    this.attrs.birth[i] = (Date.now() - this.t0) / 1000;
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

  update() { this.mat.uniforms.uTime.value = (Date.now() - this.t0) / 1000; }
  setWind(x: number, y: number) { (this.mat.uniforms.uWind.value as THREE.Vector2).set(x, y); }
  dispose() { this.geo.dispose(); this.mat.dispose(); }
}
```

- [ ] **Step 3: S1 页面挂烟雾 + 火焰 demo 测帧率**

在 `index.ts` 循环内追加（保留立方体）：

```ts
import { ParticleSystem } from '../../src/render/particleCore';
const smoke = new ParticleSystem({ max: 600, blending: THREE.NormalBlending,
  colorA: 0xcfd2d8, colorB: 0x6a6e78, opacity: 0.35,
  scaleStart: 6, scaleEnd: 42, turbulence: 0.5, gravity: -0.35 });
const flame = new ParticleSystem({ max: 200, blending: THREE.AdditiveBlending,
  colorA: 0xfff3c0, colorB: 0xff5a1f, opacity: 0.9,
  scaleStart: 10, scaleEnd: 3, turbulence: 0.06, gravity: 0.25 });
scene.add(smoke.points); scene.add(flame.points);
const origin = new THREE.Vector3(0, -0.8, 0);
// 循环内每帧：
//   smoke.spawn(origin, new THREE.Vector3((Math.random()-0.5)*0.1, 0.6+Math.random()*0.3, 0), 4+Math.random()*2, 0.8+Math.random()*0.5);
//   if (Math.random() < 0.7) flame.spawn(origin, new THREE.Vector3(0, 0.8+Math.random()*0.4, 0), 0.25+Math.random()*0.2, 0.5+Math.random()*0.3);
//   smoke.update(); flame.update();
```

> ⏸ 验收（模拟器 + 双档真机）：烟雾呈灰蓝丝带状上升、火焰亮黄带橙尖、帧率记录进 `docs/perf-log.md`。Go：中端机 ≥ 50fps；NoGo：粒子上限减半（600→300）复测，仍不达标则向用户汇报降级策略（P0 主渲染退 Canvas 2D，属范围变更需拍板）。

- [ ] **Step 4: Commit**

```bash
git add -A && git commit -m "spike(S3): generic GPU particle system, smoke+flame demo, device fps log"
```

---

# 阶段 A：领域逻辑（严格 TDD）

> 以下任务全部遵循「写失败测试 → 跑红 → 最小实现 → 跑绿 → 提交」。领域模块**禁止 import wx**（纯函数化，持久化经适配器注入）。

### Task A1: 每日配额与烟票（凌晨 4:00 重置 + 克制结算）

**Files:**
- Create: `miniprogram/src/domain/quota.ts`、`tests/quota.test.ts`

- [ ] **Step 1: 写失败测试**

`tests/quota.test.ts`：

```ts
import { smokingDay, settle, useQuota, QuotaState } from '../miniprogram/src/domain/quota';

const D = (s: string) => new Date(s).getTime();

describe('smokingDay（凌晨4点为一天的分界）', () => {
  test('03:59 属于前一天', () => {
    expect(smokingDay(D('2026-09-01T03:59:00'))).toBe('2026-08-31');
  });
  test('04:00 属于当天', () => {
    expect(smokingDay(D('2026-09-01T04:00:00'))).toBe('2026-09-01');
  });
});

const base: QuotaState = { currentDay: '2026-09-01', dayUsed: false, tickets: 0, restraintStreak: 0 };

describe('settle（跨天结算）', () => {
  test('同一天不结算', () => {
    expect(settle(base, D('2026-09-01T12:00:00'))).toEqual(base);
  });
  test('连续日未抽：+1 烟票，连忍+1', () => {
    const r = settle(base, D('2026-09-02T04:00:00'));
    expect(r).toEqual({ currentDay: '2026-09-02', dayUsed: false, tickets: 1, restraintStreak: 1 });
  });
  test('连续日已抽：无票，连忍清零', () => {
    const r = settle({ ...base, dayUsed: true }, D('2026-09-02T04:00:00'));
    expect(r).toEqual({ currentDay: '2026-09-02', dayUsed: false, tickets: 0, restraintStreak: 0 });
  });
  test('缺席多天：不发烟票（防挂机薅），连忍清零', () => {
    const r = settle(base, D('2026-09-05T10:00:00'));
    expect(r).toEqual({ currentDay: '2026-09-05', dayUsed: false, tickets: 0, restraintStreak: 0 });
  });
});

describe('useQuota', () => {
  test('当日首次领取成功并标记', () => {
    const r = useQuota(base, D('2026-09-01T21:00:00'))!;
    expect(r.dayUsed).toBe(true);
  });
  test('当日第二次返回 null', () => {
    expect(useQuota({ ...base, dayUsed: true }, D('2026-09-01T22:00:00'))).toBeNull();
  });
});
```

- [ ] **Step 2: 跑红**

```bash
npm test -- quota
```

预期：Cannot find module（实现不存在）。

- [ ] **Step 3: 最小实现**

`miniprogram/src/domain/quota.ts`：

```ts
// 每日配额：每天 1 根，凌晨 4:00 为分界；克制奖励：在场日未抽 +1 烟票
export interface QuotaState {
  currentDay: string;      // YYYY-MM-DD（吸烟日历日）
  dayUsed: boolean;        // 当日配额是否已用
  tickets: number;         // 烟票余额
  restraintStreak: number; // 连续克制天数
}

const HOUR = 3600_000;
const DAY = 24 * HOUR;
const RESET_HOUR = 4;

const pad = (n: number) => (n < 10 ? '0' + n : '' + n);

export function smokingDay(ts: number): string {
  const d = new Date(ts - RESET_HOUR * HOUR);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function dayIndex(day: string): number {
  return Math.floor(new Date(day + 'T00:00:00Z').getTime() / DAY);
}

export function settle(prev: QuotaState, now: number): QuotaState {
  const today = smokingDay(now);
  const gap = dayIndex(today) - dayIndex(prev.currentDay);
  if (gap <= 0) return prev;
  if (gap === 1) {
    // 连续在场：昨日未抽 → +1 票且连忍 +1；已抽 → 连忍清零
    const earned = prev.dayUsed ? 0 : 1;
    return {
      currentDay: today, dayUsed: false,
      tickets: prev.tickets + earned,
      restraintStreak: prev.dayUsed ? 0 : prev.restraintStreak + 1,
    };
  }
  // 缺席多天：不计克制（防挂机薅票），连忍中断
  return { currentDay: today, dayUsed: false, tickets: prev.tickets, restraintStreak: 0 };
}

export function useQuota(prev: QuotaState, now: number): QuotaState | null {
  const s = settle(prev, now);
  if (s.dayUsed) return null;
  return { ...s, dayUsed: true };
}

export function freshQuota(now: number): QuotaState {
  return { currentDay: smokingDay(now), dayUsed: false, tickets: 0, restraintStreak: 0 };
}
```

- [ ] **Step 4: 跑绿**

```bash
npm test -- quota
```

预期：8 passed。

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat(domain): daily quota with 4am reset and restraint ticket settlement"
```

---

### Task A2: 烟支燃烧状态机

**Files:**
- Create: `miniprogram/src/domain/types.ts`、`miniprogram/src/domain/cigarette.ts`、`tests/cigarette.test.ts`

- [ ] **Step 1: 写领域类型与失败测试**

`miniprogram/src/domain/types.ts`：

```ts
// 烟支参数规格（驱动渲染表现与会话时长）
export interface CigSpec {
  id: string;
  name: string;
  rarity: 'common' | 'rare' | 'epic';
  ticketCost: number;        // 0 = 每日配额默认款，不消耗库存
  burnMinutes: number;       // 静置烧完的总时长
  puffAccel: number;         // 吸气时燃烧加速倍率
  ashSegments: number;       // 烟灰分节数上限
  smokeDensity: number;      // 0-1 吐烟粒子密度系数
  smokeTint: [number, number, number]; // 吐烟色调 RGB 0-1
  filterColor: string;       // 滤嘴色（css 色，渲染映射用）
  blurb: string;             // 图鉴文案
}

export interface LighterSpec {
  id: string;
  name: string;
  kind: 'disposable' | 'kerosene';
  ticketCost: number;
  maxStrikes: number;        // 一次性打火机寿命次数
  windImmune: boolean;       // 煤油防风机为 true
  blurb: string;
}
```

`tests/cigarette.test.ts`：

```ts
import { initialCig, light, inhaleStart, inhaleEnd, tick, flick, stubOut, CigState } from '../miniprogram/src/domain/cigarette';
import { CigSpec } from '../miniprogram/src/domain/types';

const spec: CigSpec = {
  id: 'baiqiao', name: '白桥', rarity: 'common', ticketCost: 0,
  burnMinutes: 6, puffAccel: 8, ashSegments: 4,
  smokeDensity: 0.4, smokeTint: [0.82, 0.84, 0.88], filterColor: '#e8d9b8',
  blurb: '便利店的桥头堡，没有惊喜也没有背叛。',
};

test('未点燃时 tick 不燃烧', () => {
  const s = tick(initialCig, spec, 10);
  expect(s.burn).toBe(0);
});

test('点燃后静置按 burnMinutes 推进', () => {
  let s = light(initialCig);
  s = tick(s, spec, 60); // 1 分钟 = 1/6 进度
  expect(s.burn).toBeCloseTo(1 / 6, 3);
});

test('吸气加速燃烧并计口数', () => {
  let s = light(initialCig);
  s = inhaleStart(s);
  s = tick(s, spec, 3);
  expect(s.puffs).toBe(1);
  expect(s.burn).toBeGreaterThan(3 / 360);
  s = inhaleEnd(s);
  expect(s.phase).toBe('burning');
});

test('烟灰按段生长，弹灰一次全落', () => {
  let s = light(initialCig);
  s = tick(s, spec, 100); // 100/360 ≈ 0.28 > 1/4 段阈值
  expect(s.ashSegments).toBe(1);
  const r = flick(s);
  expect(r.dropped).toBe(1);
  expect(r.state.ashSegments).toBe(0);
  expect(flick(r.state).dropped).toBe(0); // 无灰可弹
});

test('烧尽自动 burnt，掐灭进入 stubbed', () => {
  let s = light(initialCig);
  s = tick(s, spec, 360 * 60);
  expect(s.phase).toBe('burnt');
  let s2 = light(initialCig);
  s2 = stubOut(s2);
  expect(s2.phase).toBe('stubbed');
});
```

- [ ] **Step 2: 跑红** — `npm test -- cigarette`，预期 Cannot find module。

- [ ] **Step 3: 最小实现**

`miniprogram/src/domain/cigarette.ts`：

```ts
// 烟支燃烧状态机：所有渲染与交互由本状态驱动（真因果）
import { CigSpec } from './types';

export type Phase = 'unlit' | 'burning' | 'inhaling' | 'stubbed' | 'burnt';
export interface CigState {
  phase: Phase;
  burn: number;        // 0-1 纸体已燃比例
  ashProgress: number; // 当前段进度 0-1
  ashSegments: number; // 已成段数
  puffs: number;       // 口数
}
export const initialCig: CigState = { phase: 'unlit', burn: 0, ashProgress: 0, ashSegments: 0, puffs: 0 };

export function light(s: CigState): CigState {
  return s.phase === 'unlit' ? { ...s, phase: 'burning' } : s;
}
export function inhaleStart(s: CigState): CigState {
  if (s.phase !== 'burning') return s;
  return { ...s, phase: 'inhaling', puffs: s.puffs + 1 };
}
export function inhaleEnd(s: CigState): CigState {
  return s.phase === 'inhaling' ? { ...s, phase: 'burning' } : s;
}

export function tick(s: CigState, spec: CigSpec, dtSec: number): CigState {
  if (s.phase !== 'burning' && s.phase !== 'inhaling') return s;
  const total = spec.burnMinutes * 60;
  const rate = s.phase === 'inhaling' ? spec.puffAccel : 1;
  const burn = Math.min(1, s.burn + (dtSec * rate) / total);
  const segWindow = total / rate / spec.ashSegments;
  let ashProgress = s.ashProgress + dtSec / segWindow;
  let ashSegments = s.ashSegments;
  while (ashProgress >= 1 && ashSegments < spec.ashSegments) {
    ashProgress -= 1; ashSegments += 1;
  }
  if (ashSegments >= spec.ashSegments) ashProgress = 0; // 灰满不再计
  if (burn >= 1) return { ...s, burn: 1, ashSegments, ashProgress: 0, phase: 'burnt' };
  return { ...s, burn, ashProgress, ashSegments };
}

export function flick(s: CigState): { state: CigState; dropped: number } {
  if (s.ashSegments === 0) return { state: s, dropped: 0 };
  return { state: { ...s, ashSegments: 0, ashProgress: 0 }, dropped: s.ashSegments };
}

export function stubOut(s: CigState): CigState {
  if (s.phase === 'burning' || s.phase === 'inhaling') return { ...s, phase: 'stubbed' };
  return s;
}
```

- [ ] **Step 4: 跑绿** — `npm test -- cigarette`，预期 5 passed。
- [ ] **Step 5: Commit** — `git add -A && git commit -m "feat(domain): cigarette burning state machine"`

---

### Task A3: 打火机耐久模型

**Files:**
- Create: `miniprogram/src/domain/lighter.ts`、`tests/lighter.test.ts`

- [ ] **Step 1: 写失败测试**

`tests/lighter.test.ts`：

```ts
import { newLighter, strike, refuel, replaceFlint, LighterState } from '../miniprogram/src/domain/lighter';
import { LighterSpec } from '../miniprogram/src/domain/types';

const disposable: LighterSpec = {
  id: 'bluebox', name: '蓝盒一次性', kind: 'disposable', ticketCost: 0,
  maxStrikes: 80, windImmune: false, blurb: '便利店 2 元档，蓝火，风一吹就怂。',
};
const kerosene: LighterSpec = {
  id: 'brass', name: '黄铜信使', kind: 'kerosene', ticketCost: 7,
  maxStrikes: 0, windImmune: true, blurb: '煤油防风机，开盖一声叮。',
};

test('一次性：无风高成功率，三次强风几乎打不着', () => {
  let s = newLighter(disposable);
  let ok = 0;
  for (let i = 0; i < 100; i++) if (strike(disposable, s, 0, () => 0.5).ok) ok++;
  expect(ok).toBe(100);                    // rand=0.5 恒小于成功率
  let okWind = 0;
  for (let i = 0; i < 100; i++) if (strike(disposable, s, 3, () => 0.01).ok) okWind++;
  expect(okWind).toBe(0);                  // rand=0.01 恒大于强风成功率
});

test('一次性：打满 maxStrikes 次后报废', () => {
  let s = newLighter(disposable);
  for (let i = 0; i < 80; i++) s = strike(disposable, s, 0).state;
  expect(s.dead).toBe(true);
});

test('煤油机：防风但耗油磨石，油尽/石尽打不着，可加油换石', () => {
  let s = newLighter(kerosene);
  expect(strike(kerosene, s, 3).ok).toBe(true);          // 防风
  s = { ...s, oil: 0 };
  expect(strike(kerosene, s, 0).ok).toBe(false);          // 油尽
  s = refuel(s);
  s = { ...s, flint: 0 };
  expect(strike(kerosene, s, 0).ok).toBe(false);          // 石尽（有火花=false）
  s = replaceFlint(s);
  expect(strike(kerosene, s, 0).ok).toBe(true);
});
```

- [ ] **Step 2: 跑红** — `npm test -- lighter`。

- [ ] **Step 3: 最小实现**

`miniprogram/src/domain/lighter.ts`：

```ts
// 打火机耐久：一次性按次报废；煤油机双消耗（油+火石）且防风
import { LighterSpec } from './types';

export interface LighterState {
  specId: string;
  strikes: number;  // 总击打次数
  oil: number;      // 0-100
  flint: number;    // 0-100
  dead: boolean;    // 一次性打火机到达寿命
}

export function newLighter(spec: LighterSpec): LighterState {
  return { specId: spec.id, strikes: 0, oil: 100, flint: 100, dead: false };
}

export interface StrikeResult { ok: boolean; sparked: boolean; state: LighterState }

export function strike(
  spec: LighterSpec, s: LighterState, windLevel: number,
  rand: () => number = Math.random
): StrikeResult {
  if (spec.kind === 'disposable') {
    if (s.dead) return { ok: false, sparked: false, state: s };
    const chance = Math.max(0, Math.min(0.95, 0.9 - 0.3 * windLevel)); // 三级强风成功率归零
    const ok = rand() < chance;
    const strikes = s.strikes + 1;
    return { ok, sparked: true, state: { ...s, strikes, dead: strikes >= spec.maxStrikes } };
  }
  // kerosene
  if (s.oil <= 0) return { ok: false, sparked: false, state: s };       // 油尽：无火
  if (s.flint <= 0) return { ok: false, sparked: false, state: s };     // 石尽：连火花都没有
  const next: LighterState = { ...s, strikes: s.strikes + 1, oil: Math.max(0, s.oil - 0.4), flint: Math.max(0, s.flint - 1.2) };
  return { ok: true, sparked: true, state: next };                       // 防风：必着
}

export function refuel(s: LighterState): LighterState { return { ...s, oil: 100 }; }
export function replaceFlint(s: LighterState): LighterState { return { ...s, flint: 100 }; }
```

- [ ] **Step 4: 跑绿** — `npm test -- lighter`，预期 3 passed。
- [ ] **Step 5: Commit** — `git add -A && git commit -m "feat(domain): lighter durability model (disposable/kerosene, wind)"`

---

### Task A4: 目录（3 烟 2 打火机）与库存

**Files:**
- Create: `miniprogram/src/domain/catalog.ts`、`miniprogram/src/domain/inventory.ts`、`tests/inventory.test.ts`

- [ ] **Step 1: 写目录数据**

`miniprogram/src/domain/catalog.ts`：

```ts
// 虚构品牌目录（P0 全量 3 烟 2 打火机）。命名与真实烟草品牌无关。
import { CigSpec, LighterSpec } from './types';

export const CIGARETTES: CigSpec[] = [
  {
    id: 'baiqiao', name: '白桥', rarity: 'common', ticketCost: 0,
    burnMinutes: 6, puffAccel: 8, ashSegments: 4,
    smokeDensity: 0.4, smokeTint: [0.82, 0.84, 0.88], filterColor: '#e8d9b8',
    blurb: '便利店的桥头堡，没有惊喜也没有背叛。每日配额默认款。',
  },
  {
    id: 'yehang', name: '夜航', rarity: 'rare', ticketCost: 3,
    burnMinutes: 7, puffAccel: 7, ashSegments: 5,
    smokeDensity: 0.75, smokeTint: [0.62, 0.68, 0.82], filterColor: '#2c3444',
    blurb: '后半夜航班的舷窗色，烟灰白而紧，一口顶三口。',
  },
  {
    id: 'yuanshan', name: '远山', rarity: 'epic', ticketCost: 5,
    burnMinutes: 9, puffAccel: 6, ashSegments: 6,
    smokeDensity: 1.0, smokeTint: [0.55, 0.58, 0.66], filterColor: '#3a4438',
    blurb: '慢燃款，一根能陪你到天亮。图鉴里的山尖。',
  },
];

export const LIGHTERS: LighterSpec[] = [
  {
    id: 'bluebox', name: '蓝盒一次性', kind: 'disposable', ticketCost: 0,
    maxStrikes: 80, windImmune: false,
    blurb: '便利店 2 元档，蓝火。搓轮三次能着一次就算它努力了。',
  },
  {
    id: 'brass', name: '黄铜信使', kind: 'kerosene', ticketCost: 7,
    maxStrikes: 0, windImmune: true,
    blurb: '煤油防风机，开盖一声叮。油窗在侧面，油要自己看着加。',
  },
];

export const SCENES = [
  {
    id: 'car-rainy-night', name: '深夜车内',
    windLevel: 0,
    envTint: '#1a1410',        // 仪表盘暖橙
    ambient: '雨打车顶，电台白噪',
    openingCopy: '凌晨的城市睡了，雨刷还没停。',
    sound: 'car-rain.mp3',
  },
];

export const cigById = (id: string) => CIGARETTES.find((c) => c.id === id)!;
export const lighterById = (id: string) => LIGHTERS.find((l) => l.id === id)!;
```

- [ ] **Step 2: 写失败测试**

`tests/inventory.test.ts`：

```ts
import { initialInventory, buyCig, consumeCig, buyLighter, setActive } from '../miniprogram/src/domain/inventory';

test('初始库存：默认打火机 + 白桥无限（配额款不进库存）', () => {
  const inv = initialInventory();
  expect(inv.lighters.map((l) => l.specId)).toEqual(['bluebox']);
  expect(inv.cigCounts['baiqiao']).toBeUndefined();
});

test('烟票买烟：扣票计数，抽special款消耗库存', () => {
  let inv = initialInventory();
  const r = buyCig(inv, 'yehang', 3)!;
  expect(r.tickets).toBe(0);
  expect(r.inventory.cigCounts['yehang']).toBe(1);
  expect(buyCig(r.inventory, 'yehang', 1)).toBeNull();          // 票不够
  const r2 = consumeCig(r.inventory, 'yehang')!;
  expect(r2.cigCounts['yehang']).toBe(0);
  expect(consumeCig(r2, 'yehang')).toBeNull();                   // 没货
});

test('烟票买煤油机并切换激活', () => {
  let inv = initialInventory();
  const r = buyLighter(inv, 'brass', 7)!;
  expect(r.tickets).toBe(0);
  const inv2 = setActive(r.inventory, 'brass');
  expect(inv2.activeLighterId).toBe('brass');
  expect(setActive(r.inventory, 'brass')).toEqual(r.inventory);  // 未拥有不可激活
});
```

- [ ] **Step 3: 跑红** — `npm test -- inventory`。

- [ ] **Step 4: 最小实现**

`miniprogram/src/domain/inventory.ts`：

```ts
// 库存：配额默认款（白桥）不计数；special 款按支数；打火机按个体状态
import { LighterState } from './lighter';
import { newLighter } from './lighter';
import { cigById, lighterById } from './catalog';

export interface Inventory {
  cigCounts: Record<string, number>;
  lighters: LighterState[];
  activeCigId: string;       // 本次仪式选定的烟款
  activeLighterId: string;
}

export function initialInventory(): Inventory {
  return {
    cigCounts: {},
    lighters: [newLighter(lighterById('bluebox'))],
    activeCigId: 'baiqiao',
    activeLighterId: 'bluebox',
  };
}

export function buyCig(inv: Inventory, specId: string, tickets: number)
  : { inventory: Inventory; tickets: number } | null {
  const spec = cigById(specId);
  if (spec.ticketCost <= 0 || tickets < spec.ticketCost) return null;
  return {
    inventory: { ...inv, cigCounts: { ...inv.cigCounts, [specId]: (inv.cigCounts[specId] || 0) + 1 } },
    tickets: tickets - spec.ticketCost,
  };
}

export function consumeCig(inv: Inventory, specId: string): Inventory | null {
  const n = inv.cigCounts[specId] || 0;
  if (specId === 'baiqiao') return inv;      // 配额款由 quota 管控，不走库存
  if (n <= 0) return null;
  return { ...inv, cigCounts: { ...inv.cigCounts, [specId]: n - 1 } };
}

export function buyLighter(inv: Inventory, specId: string, tickets: number)
  : { inventory: Inventory; tickets: number } | null {
  const spec = lighterById(specId);
  if (spec.ticketCost <= 0 || tickets < spec.ticketCost) return null;
  if (inv.lighters.some((l) => l.specId === specId)) return null;   // 已拥有
  return {
    inventory: { ...inv, lighters: [...inv.lighters, newLighter(spec)], activeLighterId: specId },
    tickets: tickets - spec.ticketCost,
  };
}

export function setActive(inv: Inventory, lighterId: string): Inventory {
  if (!inv.lighters.some((l) => l.specId === lighterId)) return inv;
  return { ...inv, activeLighterId: lighterId };
}
```

- [ ] **Step 5: 跑绿** — `npm test -- inventory`，预期 3 passed。
- [ ] **Step 6: Commit** — `git add -A && git commit -m "feat(domain): catalog (3 cigs, 2 lighters) and inventory"`

---

### Task A5: 持久化层（版本化 Schema + 存储适配器）

**Files:**
- Create: `miniprogram/src/domain/persist.ts`、`miniprogram/src/storage/wxStorage.ts`、`tests/persist.test.ts`

- [ ] **Step 1: 写失败测试**

`tests/persist.test.ts`：

```ts
import { SaveData, GameStore, StorageAdapter } from '../miniprogram/src/domain/persist';

function memAdapter(): StorageAdapter & { map: Map<string, any> } {
  const map = new Map<string, any>();
  return { map, async get(k) { return map.get(k) ?? null; }, async set(k, v) { map.set(k, v); } };
}

test('空存档返回默认档（含年龄未确认）', async () => {
  const store = new GameStore(memAdapter());
  const d = await store.load();
  expect(d.version).toBe(1);
  expect(d.ageConfirmed).toBe(false);
  expect(d.quota.tickets).toBe(0);
  expect(d.ashtray).toEqual([]);
});

test('保存后可读回，烟灰缸追加条目', async () => {
  const ad = memAdapter();
  const store = new GameStore(ad);
  const d = await store.load();
  const entry = { day: '2026-09-01', ts: Date.now(), cigId: 'yehang', lighterId: 'brass',
                  puffs: 6, seconds: 320, sceneId: 'car-rainy-night' };
  d.ashtray.push(entry);
  await store.save(d);
  const d2 = await new GameStore(ad).load();
  expect(d2.ashtray).toHaveLength(1);
  expect(d2.ashtray[0].cigId).toBe('yehang');
});

test('未来版本存档触发迁移钩子而非崩溃', async () => {
  const ad = memAdapter();
  await ad.set('jiegehuo_save', { version: 99, garbage: true });
  const store = new GameStore(ad);
  const d = await store.load();
  expect(d.version).toBe(1); // 回退默认档并待写回
});
```

- [ ] **Step 2: 跑红** — `npm test -- persist`。

- [ ] **Step 3: 最小实现**

`miniprogram/src/domain/persist.ts`：

```ts
// 存档：单一 key、版本化；wx 实现经适配器注入，领域层保持纯净
import { QuotaState, freshQuota } from './quota';
import { Inventory, initialInventory } from './inventory';

export interface AshEntry {
  day: string; ts: number; cigId: string; lighterId: string;
  puffs: number; seconds: number; sceneId: string; giftedBy?: string;
}

export interface SaveData {
  version: 1;
  ageConfirmed: boolean;
  quota: QuotaState;
  inventory: Inventory;
  ashtray: AshEntry[];
  settings: { soundOn: boolean };
}

export interface StorageAdapter {
  get(key: string): Promise<any | null>;
  set(key: string, value: unknown): Promise<void>;
}

const KEY = 'jiegehuo_save';

export function defaultSave(now = Date.now()): SaveData {
  return {
    version: 1,
    ageConfirmed: false,
    quota: freshQuota(now),
    inventory: initialInventory(),
    ashtray: [],
    settings: { soundOn: true },
  };
}

export class GameStore {
  private cache: SaveData | null = null;
  constructor(private adapter: StorageAdapter) {}

  async load(): Promise<SaveData> {
    if (this.cache) return this.cache;
    const raw = await this.adapter.get(KEY);
    // 未知版本：丢弃旧档回默认（P0 只有 v1；未来版本在 defaultSave 前插入迁移链）
    if (raw && raw.version === 1) this.cache = { ...defaultSave(), ...raw };
    else this.cache = defaultSave();
    return this.cache;
  }

  async save(d: SaveData): Promise<void> {
    this.cache = d;
    await this.adapter.set(KEY, d);
  }

  async mutate(fn: (d: SaveData) => SaveData): Promise<SaveData> {
    const d = fn(await this.load());
    await this.save(d);
    return d;
  }
}
```

`miniprogram/src/storage/wxStorage.ts`（唯一接触 wx 的存储文件，不写单测）：

```ts
// wx.storage 适配器：同步 API 包装为 Promise
import { StorageAdapter } from '../domain/persist';

export const wxStorage: StorageAdapter = {
  get(key) { return Promise.resolve(wx.getStorageSync(key) || null); },
  set(key, value) { wx.setStorageSync(key, value); return Promise.resolve(); },
};
```

- [ ] **Step 4: 跑绿** — `npm test -- persist`，预期 3 passed。然后全量 `npm test` 确认 23 passed（smoke 1 + quota 8 + cigarette 5 + lighter 3 + inventory 3 + persist 3）。
- [ ] **Step 5: Commit** — `git add -A && git commit -m "feat(domain): versioned save data with adapter-based persistence"`

---

# 阶段 B：渲染层（three.js）

### Task B1: 渲染引擎封装

**Files:**
- Create: `miniprogram/src/render/engine.ts`

- [ ] **Step 1: 实现 Engine（画布获取 + 渲染循环 + 销毁）**

```ts
// 引擎封装：webgl canvas 获取、renderer 生命周期、RAF 循环
import * as THREE from 'three-platformize';

export async function acquireWebglCanvas(component: any, selector: string): Promise<any> {
  return new Promise((resolve, reject) => {
    wx.createSelectorQuery().in(component)
      .select(selector).fields({ node: true, size: true })
      .exec((res) => (res && res[0] && res[0].node ? resolve(res[0].node) : reject(new Error('no webgl canvas'))));
  });
}

export class Engine {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  private lastT = Date.now();
  private running = false;

  constructor(private canvas: any) {
    const info = wx.getSystemInfoSync();
    const dpr = Math.min(info.pixelRatio, 2);
    canvas.width = info.windowWidth * dpr;
    canvas.height = info.windowHeight * dpr;
    this.renderer = new THREE.WebGLRenderer({
      canvas, context: canvas.getContext('webgl', { alpha: true, antialias: true }),
    });
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(canvas.width, canvas.height, false);
    this.camera = new THREE.PerspectiveCamera(42, canvas.width / canvas.height, 0.1, 100);
    this.camera.position.set(0, 0, 6);
  }

  start(update: (dtSec: number, tMs: number) => void) {
    if (this.running) return;
    this.running = true;
    const loop = () => {
      if (!this.running) return;
      const t = Date.now();
      const dt = Math.min(0.05, (t - this.lastT) / 1000);
      this.lastT = t;
      update(dt, t);
      this.renderer.render(this.scene, this.camera);
      this.canvas.requestAnimationFrame(loop);
    };
    this.canvas.requestAnimationFrame(loop);
  }

  stop() { this.running = false; }
  dispose() { this.stop(); this.renderer.dispose(); }
}
```

- [ ] **Step 2: 验证** — 把 S1/S3 页面改用 Engine（替换手写循环），模拟器确认行为不变。
- [ ] **Step 3: Commit** — `git add -A && git commit -m "feat(render): engine wrapper (canvas, renderer, raf loop)"`

---

### Task B2+B3: 粒子系统精化与四套子系统配置

**Files:**
- Create: `miniprogram/src/render/particles.ts`
- Modify: `miniprogram/src/render/particleCore.ts`（Spike 版补一个 API：`setColors(a,b)` 供烟款染色）

- [ ] **Step 1: particleCore 补 setColors**

在 `ParticleSystem` 类内追加：

```ts
  setColors(a: number, b: number) {
    (this.mat.uniforms.uColorA.value as THREE.Color).set(a);
    (this.mat.uniforms.uColorB.value as THREE.Color).set(b);
  }
```

- [ ] **Step 2: 实现四套子系统工厂（烟支侧流烟/吐烟/火焰/灰烬+火星）**

`miniprogram/src/render/particles.ts`：

```ts
// 粒子系统编队：一个 RitualFX 持有全部子系统，按状态机事件驱动
// 数值为初版调参基线，执行者可在 ±40% 内微调手感后回填本文件
import * as THREE from 'three-platformize';
import { ParticleSystem } from './particleCore';
import { CigSpec } from '../domain/types';

export class RitualFX {
  sideStream: ParticleSystem;   // 静置阴燃的细烟
  exhale: ParticleSystem;       // 吐烟大团
  flame: ParticleSystem;        // 打火机火焰（橙焰层）
  sparks: ParticleSystem;       // 火石火星
  ash: ParticleSystem;          // 烟灰碎屑

  constructor() {
    this.sideStream = new ParticleSystem({
      max: 300, blending: THREE.NormalBlending,
      colorA: 0xc9ccd4, colorB: 0x565a63, opacity: 0.28,
      scaleStart: 4, scaleEnd: 30, turbulence: 0.55, gravity: -0.4,
    });
    this.exhale = new ParticleSystem({
      max: 500, blending: THREE.NormalBlending,
      colorA: 0xd8dae0, colorB: 0x7a7e88, opacity: 0.4,
      scaleStart: 8, scaleEnd: 52, turbulence: 0.7, gravity: -0.25,
    });
    this.flame = new ParticleSystem({
      max: 220, blending: THREE.AdditiveBlending,
      colorA: 0xfff0b8, colorB: 0xff5a1f, opacity: 0.95,
      scaleStart: 11, scaleEnd: 3, turbulence: 0.05, gravity: 0.3,
    });
    this.sparks = new ParticleSystem({
      max: 90, blending: THREE.AdditiveBlending,
      colorA: 0xffe9a8, colorB: 0xff8a3c, opacity: 0.95,
      scaleStart: 5, scaleEnd: 1, turbulence: 0.15, gravity: 0.6,
    });
    this.ash = new ParticleSystem({
      max: 150, blending: THREE.NormalBlending,
      colorA: 0xa8a49a, colorB: 0x6f6b62, opacity: 0.85,
      scaleStart: 4, scaleEnd: 2, turbulence: 0.25, gravity: 1.2,
    });
  }

  addTo(scene: THREE.Scene) {
    for (const p of [this.sideStream, this.exhale, this.flame, this.sparks, this.ash]) scene.add(p.points);
  }

  update() { for (const p of [this.sideStream, this.exhale, this.flame, this.sparks, this.ash]) p.update(); }

  /** 阴燃侧流烟：调用方每帧以概率/间隔调用 */
  emitSideStream(emberTip: THREE.Vector3, dtSec: number) {
    if (Math.random() < dtSec * 9) {   // 平均 ~9 粒/秒
      this.sideStream.spawn(emberTip,
        new THREE.Vector3((Math.random() - 0.5) * 0.12, 0.55 + Math.random() * 0.3, (Math.random() - 0.5) * 0.05),
        3.5 + Math.random() * 2.5, 0.7 + Math.random() * 0.5);
    }
  }

  /** 吐烟：dir 为手指滑动方向（单位向量，y 分量至少 0.2） */
  emitExhale(mouth: THREE.Vector3, dir: THREE.Vector3, spec: CigSpec, strength: number) {
    const n = Math.round(30 + 60 * spec.smokeDensity * strength);
    for (let i = 0; i < n; i++) {
      const jitter = new THREE.Vector3((Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.15, (Math.random() - 0.5) * 0.2);
      this.exhale.spawn(mouth,
        dir.clone().multiplyScalar(0.8 + Math.random() * 0.5).add(jitter),
        2.8 + Math.random() * 2.2, 0.8 + Math.random() * 0.6);
    }
    const [r, g, b] = spec.smokeTint;
    this.exhale.setColors(new THREE.Color(r, g, b).getHex(), 0x6a6e78);
  }

  /** 火焰：打火机燃烧期间每帧调用 */
  emitFlame(wick: THREE.Vector3) {
    for (let i = 0; i < 2; i++) {
      this.flame.spawn(wick,
        new THREE.Vector3((Math.random() - 0.5) * 0.06, 0.85 + Math.random() * 0.35, (Math.random() - 0.5) * 0.06),
        0.22 + Math.random() * 0.2, 0.55 + Math.random() * 0.35);
    }
  }

  /** 火石火星：strike 时一次性爆发 */
  emitSparks(wheel: THREE.Vector3) {
    for (let i = 0; i < 14; i++) {
      this.sparks.spawn(wheel,
        new THREE.Vector3((Math.random() - 0.5) * 1.6, 0.4 + Math.random() * 0.9, (Math.random() - 0.5) * 0.4),
        0.3 + Math.random() * 0.25, 0.5 + Math.random() * 0.5);
    }
  }

  /** 弹灰/灰段断落：dropped 段数 × 碎屑 */
  emitAshFall(tip: THREE.Vector3, dropped: number) {
    for (let s = 0; s < dropped; s++) {
      for (let i = 0; i < 10; i++) {
        this.ash.spawn(tip,
          new THREE.Vector3((Math.random() - 0.5) * 0.5, -0.2 + Math.random() * 0.3, (Math.random() - 0.5) * 0.3),
          0.9 + Math.random() * 0.6, 0.6 + Math.random() * 0.6);
      }
    }
  }

  dispose() { for (const p of [this.sideStream, this.exhale, this.flame, this.sparks, this.ash]) p.dispose(); }
}
```

- [ ] **Step 3: 验证** — S1 页面换成 RitualFX 组合：静置有细烟、按住出大团吐烟、点击出灰屑。模拟器肉眼验收。
- [ ] **Step 4: Commit** — `git add -A && git commit -m "feat(render): ritual FX squad (side-stream, exhale, flame, sparks, ash)"`

---

### Task B4: 烟支程序化网格（燃烧表现核心）

**Files:**
- Create: `miniprogram/src/render/cigaretteMesh.ts`

- [ ] **Step 1: 实现 CigaretteMesh**

```ts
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
  private totalLen = 1;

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

    // 烟灰环从燃锥向下堆叠外露
    this.ashRings.forEach((ring, i) => {
      ring.visible = i < state.ashSegments && remainRatio > 0.03;
      ring.position.y = filterLen + curLen - 0.055 - i * 0.105;
    });
  }

  /** 燃锥世界坐标（粒子发射点） */
  emberTipWorld(): THREE.Vector3 {
    const { filterLen } = this.paperGroup.userData as any;
    const local = new THREE.Vector3(0, filterLen + Math.max(0.02, (1 - this.paper.scale.y)) * (this.paperGroup.userData as any).paperLen, 0);
    return this.group.localToWorld(local);
  }
}
```

- [ ] **Step 2: 验证** — S1 页面挂 CigaretteMesh，手动循环调 `tick()` 与 `update()`：纸体缩短、燃锥呼吸、灰环逐段出现、`flick` 后灰环消失并触发 `emitAshFall`。
- [ ] **Step 3: Commit** — `git add -A && git commit -m "feat(render): procedural cigarette mesh with ember pulse and ash rings"`

---

### Task B5: 打火机网格接入与击打动画

**Files:**
- Create: `miniprogram/src/render/lighterMesh.ts`、`miniprogram/src/render/assets/bluebox.ts`
- Modify: `miniprogram/src/render/assets/brassCourier.ts`（如 S2 用的是 img2threejs 产物，补齐本任务的动画接口）

- [ ] **Step 1: 程序化一次性打火机**

`miniprogram/src/render/assets/bluebox.ts`：

```ts
// 便利店一次性打火机：半透明蓝壳 + 搓轮 + 出火口
import * as THREE from 'three-platformize';

export function createBluebox(): THREE.Group {
  const g = new THREE.Group();
  const shell = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 1.1, 0.24),
    new THREE.MeshStandardMaterial({ color: 0x2a4d8f, roughness: 0.35, metalness: 0.1, transparent: true, opacity: 0.92 })
  );
  shell.name = 'body';
  const guard = new THREE.Mesh(
    new THREE.TorusGeometry(0.09, 0.016, 8, 16),
    new THREE.MeshStandardMaterial({ color: 0x9aa0a8, metalness: 0.9, roughness: 0.4 })
  );
  guard.position.y = 0.62; guard.name = 'guard';
  const wheel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.07, 0.06, 16),
    new THREE.MeshStandardMaterial({ color: 0x5a5f66, metalness: 0.95, roughness: 0.45 })
  );
  wheel.rotation.z = Math.PI / 2; wheel.position.set(0.09, 0.62, 0); wheel.name = 'wheel';
  const nozzle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.02, 0.06, 10),
    new THREE.MeshStandardMaterial({ color: 0x333, metalness: 0.8, roughness: 0.5 })
  );
  nozzle.position.y = 0.58; nozzle.name = 'wick';   // 火焰发射点
  g.add(shell, guard, wheel, nozzle);
  return g;
}
```

- [ ] **Step 2: 打火机行为封装（搓轮动画 + 火焰挂点）**

`miniprogram/src/render/lighterMesh.ts`：

```ts
// 打火机行为封装：统一暴露 wheel/wick 世界坐标与击打反馈动画
import * as THREE from 'three-platformize';
import { createBluebox } from './assets/bluebox';
import { createBrassCourier } from './assets/brassCourier';
import { LighterSpec } from '../domain/types';

export class LighterMesh {
  group: THREE.Group;
  private wheel: THREE.Object3D | undefined;
  private lid: THREE.Object3D | undefined;
  private strikeAnim = 0;   // 搓轮旋转剩余动画量

  constructor(spec: LighterSpec) {
    this.group = spec.id === 'brass' ? createBrassCourier() : createBluebox();
    this.group.scale.setScalar(0.9);
    this.wheel = this.group.getObjectByName('wheel');
    this.lid = this.group.getObjectByName('lid');
  }

  /** 搓轮手势：每次击打调用，轮子快转 240° 衰减 */
  onStrike() { this.strikeAnim = 1; }

  /** 上盖开（煤油机）：0 关 / 1 开 */
  setLidOpen(open: boolean) {
    if (this.lid) this.lid.rotation.x = open ? -Math.PI * 0.55 : 0;
  }

  update(dtSec: number) {
    if (this.strikeAnim > 0) {
      this.wheel!.rotation.x += dtSec * this.strikeAnim * 24;
      this.strikeAnim = Math.max(0, this.strikeAnim - dtSec * 5);
    }
  }

  wheelWorld(): THREE.Vector3 { return this._world('wheel'); }
  wickWorld(): THREE.Vector3 { return this._world(this.group.getObjectByName('wick') ? 'wick' : 'chimney'); }

  private _world(name: string): THREE.Vector3 {
    const obj = this.group.getObjectByName(name);
    const v = new THREE.Vector3();
    (obj || this.group).getWorldPosition(v);
    return v;
  }
}
```

- [ ] **Step 3: 验证** — S1 页面同时挂 Bluebox 与 BrassCourier：搓轮动画、上盖开合、火焰粒子从 wick 口冒出。
- [ ] **Step 4: Commit** — `git add -A && git commit -m "feat(render): lighter meshes with strike animation and flame anchors"`

---

### Task B6: 仪式舞台（深夜车内场景）

**Files:**
- Create: `miniprogram/src/render/stage.ts`

- [ ] **Step 1: 实现场景舞台**

```ts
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
    this.emberLight.position.copy(this.cig.emberTipWorld());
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
```

- [ ] **Step 2: 验证** — S1 页面组装 Stage + 领域状态机（import 领域模块手动 tick）：能看到烟立在暗处、打火机在右下、暖橙光打底。截图留档 `docs/screenshots/b6-stage.png`。
- [ ] **Step 3: Commit** — `git add -A && git commit -m "feat(render): ritual stage (car rainy night lighting + stage assembly)"`

---

# 阶段 C：仪式页（主战场）

### Task C1: 仪式页骨架与画布挂载

**Files:**
- Create: `miniprogram/pages/ritual/ritual.ts`、`ritual.wxml`、`ritual.wxss`、`ritual.json`
- Create: `miniprogram/src/game/context.ts`（全局存档上下文）

- [ ] **Step 1: 存档上下文**

`miniprogram/src/game/context.ts`：

```ts
// 全局存档上下文：App 级单例，页面共享
import { GameStore, SaveData } from '../domain/persist';
import { wxStorage } from '../storage/wxStorage';
import { settle } from '../domain/quota';

export const store = new GameStore(wxStorage);

/** 进入任意页面先调：跨天结算（克制发烟票）后返回最新存档 */
export async function ensureSettled(): Promise<SaveData> {
  const d = await store.load();
  const quota = settle(d.quota, Date.now());
  if (quota !== d.quota) return store.mutate((x) => ({ ...x, quota }));
  return d;
}
```

- [ ] **Step 2: 页面骨架**

`ritual.json`：

```json
{ "usingComponents": {}, "navigationStyle": "custom", "disableScroll": true }
```

`ritual.wxml`：

```xml
<view class="stage">
  <canvas type="webgl" id="gl" class="gl"
    bindtouchstart="onTouchStart" bindtouchmove="onTouchMove"
    bindtouchend="onTouchEnd" bindtouchcancel="onTouchEnd"></canvas>
  <view class="hud">
    <view class="hint">{{hint}}</view>
    <view class="meta">{{metaText}}</view>
    <view class="health-warn">吸烟有害健康 · 虚拟演绎</view>
  </view>
</view>
```

`ritual.wxss`：

```css
.stage { width: 100vw; height: 100vh; position: relative; background: #0d0b09; }
.gl { width: 100vw; height: 100vh; display: block; }
.hud { position: absolute; left: 0; right: 0; bottom: 0; padding: 32rpx 40rpx 60rpx; pointer-events: none; }
.hint { text-align: center; color: #d4b06a; font-size: 30rpx; letter-spacing: 2rpx; }
.meta { text-align: center; color: #8a857a; font-size: 22rpx; margin-top: 12rpx; }
.health-warn { margin-top: 20rpx; }
```

`ritual.ts`（骨架：挂引擎与舞台；编排逻辑 C3 填充）：

```ts
// 仪式页：画布 + 舞台 + 状态机桥接（本任务先跑通挂载与循环）
import { Engine, acquireWebglCanvas } from '../../src/render/engine';
import { RitualStage } from '../../src/render/stage';
import { cigById, lighterById } from '../../src/domain/catalog';

Page({
  data: { hint: '加载中…', metaText: '' },
  engine: null as Engine | null,
  stage: null as RitualStage | null,

  async onReady() {
    const canvas = await acquireWebglCanvas(this, '#gl');
    const engine = new Engine(canvas);
    const stage = new RitualStage(engine.scene, cigById('baiqiao'), lighterById('bluebox'));
    this.engine = engine; this.stage = stage;
    engine.start((dt, t) => {
      stage.update(dt, t, 0);
    });
    this.setData({ hint: '（C3 接入仪式链后生效）' });
  },

  onTouchStart() {}, onTouchMove() {}, onTouchEnd() {},

  onUnload() { this.engine?.dispose(); },
});
```

> ⏸ 验收：模拟器进入 ritual 页（从 index 临时加个跳转按钮 `wx.navigateTo({ url: '/pages/ritual/ritual' })`），画面 = B6 舞台且不崩溃、无白屏。
- [ ] **Step 3: Commit** — `git add -A && git commit -m "feat(ritual): page skeleton with engine + stage mounted"`

---

### Task C2: 手势识别器与状态机桥接

**Files:**
- Create: `miniprogram/src/game/gesture.ts`、`tests/gesture.test.ts`

- [ ] **Step 1: 写失败测试（手势为纯函数，可测）**

`tests/gesture.test.ts`：

```ts
import { classify, isStationary, TouchSample } from '../miniprogram/src/game/gesture';

const T = (x: number, y: number, t: number): TouchSample => ({ x, y, t });

test('快速上滑 = 搓轮（strike）', () => {
  const r = classify([T(100, 500, 0), T(100, 480, 40), T(102, 300, 160), T(103, 260, 200)]);
  expect(r.kind).toBe('strike');
});

test('轻点（位移小、时程短）= 弹灰', () => {
  const r = classify([T(100, 100, 0), T(101, 101, 60)]);
  expect(r.kind).toBe('flick');
});

test('滑动结束且位移明显 = 吐烟（带方向）', () => {
  const r = classify([T(100, 400, 0), T(160, 300, 80), T(230, 180, 180)]);
  expect(r.kind).toBe('exhale');
  expect(Math.abs(r.dx!)).toBeGreaterThan(50);
});

test('isStationary：按住 200ms 不动 = 吸气；中途滑走不算', () => {
  expect(isStationary([T(100, 100, 0), T(101, 101, 220)], 200)).toBe(true);
  expect(isStationary([T(100, 100, 0), T(150, 140, 120), T(180, 160, 240)], 200)).toBe(false);
});
```

- [ ] **Step 2: 跑红 → 实现 → 跑绿**

`miniprogram/src/game/gesture.ts`：

```ts
// 手势分类器：仪式页唯一输入层，纯函数。
// 「按住吸气」不由 classify 判定：页面在 touchstart 后起 200ms 定时器，
// 定时器回调时用 isStationary 检查（位移 < 12px 即视为按住开始吸气）；
// 松手时若处于按住态 → inhale-end。classify 只负责触摸结束时刻的离散手势。
export interface TouchSample { x: number; y: number; t: number }
export type Gesture =
  | { kind: 'strike' }                                  // 快速上滑（搓轮）
  | { kind: 'exhale'; dx: number; dy: number }          // 滑动离开 = 吐烟
  | { kind: 'flick' };                                  // 轻点 = 弹灰

export function classify(samples: TouchSample[]): Gesture {
  if (samples.length < 2) return { kind: 'flick' };
  const a = samples[0], b = samples[samples.length - 1];
  const dt = b.t - a.t;
  const dx = b.x - a.x, dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  if (dt < 120 && dist < 12) return { kind: 'flick' };
  if (dy < -150 && dt < 350) return { kind: 'strike' };
  if (dist > 30) return { kind: 'exhale', dx, dy };
  return { kind: 'flick' };  // 其余情形（含按住后的松手，由页面 holding 态接管）
}

/** 按住检测：样本时程 ≥ windowMs 且位移小于阈值（页面定时器回调使用） */
export function isStationary(samples: TouchSample[], windowMs: number, thresholdPx = 12): boolean {
  if (samples.length < 2) return true;
  const a = samples[0], b = samples[samples.length - 1];
  return (b.t - a.t) >= windowMs && Math.hypot(b.x - a.x, b.y - a.y) < thresholdPx;
}
```

跑绿命令：`npm test -- gesture`，预期 4 passed。Commit：`git add -A && git commit -m "feat(game): touch gesture classifier"`。

---

### Task C3: 仪式链导演（director）

**Files:**
- Create: `miniprogram/src/game/director.ts`、`miniprogram/src/game/audio.ts`（C4 一并写，此处先空函数）
- Modify: `miniprogram/pages/ritual/ritual.ts`（完整版）

- [ ] **Step 1: 导演状态机**

`miniprogram/src/game/director.ts`：

```ts
// 仪式链导演：PICK → STRIKE → LIGHT → SMOKE → STUB → ARCHIVE
// 输入 = 手势事件 + 每帧 tick；输出 = 舞台指令 + UI 提示文案
import * as THREE from 'three-platformize';
import { CigState, initialCig, light, inhaleStart, inhaleEnd, tick, flick, stubOut } from '../domain/cigarette';
import { LighterState, newLighter, strike as strikeLighter } from '../domain/lighter';
import { CigSpec, LighterSpec } from '../domain/types';

export type StagePhase = 'PICK' | 'STRIKE' | 'LIGHT' | 'SMOKE' | 'STUB' | 'ARCHIVE';

export interface DirectorDeps {
  cigSpec: CigSpec;
  lighterSpec: LighterSpec;
  onHint: (text: string) => void;
  onPhase: (p: StagePhase) => void;
  onFinish: (result: { cig: CigState; seconds: number }) => void;
}

export class Director {
  phase: StagePhase = 'PICK';
  cig: CigState = initialCig;
  lighter: LighterState;
  lighterLit = false;      // 打火机火苗是否在燃
  inhaling = false;
  private startTs = 0;
  private lighterLitSince = 0;

  constructor(private deps: DirectorDeps) {
    this.lighter = newLighter(deps.lighterSpec);
    this.enter('PICK');
  }

  private enter(p: StagePhase) {
    this.phase = p;
    this.deps.onPhase(p);
    const hints: Record<StagePhase, string> = {
      PICK: '选好烟了。拿出打火机',
      STRIKE: '在火石轮上快速上滑 · 搓出火来',
      LIGHT: '把烟凑近火苗，按住吸气点燃',
      SMOKE: '按住 · 深吸一口\n轻点 · 弹灰\n滑向烟灰缸 · 掐灭',
      STUB: '在烟灰缸里按住旋转 · 掐灭它',
      ARCHIVE: '今天的额度用完了，早点休息。',
    };
    this.deps.onHint(hints[p]);
  }

  /** 手势事件入口 */
  onGesture(g: { kind: string; dx?: number; dy?: number }) {
    switch (this.phase) {
      case 'PICK':
        if (g.kind === 'flick' || g.kind === 'strike') this.enter('STRIKE');
        break;
      case 'STRIKE':
        if (g.kind === 'strike') this.doStrike();
        break;
      case 'LIGHT':
        if (g.kind === 'inhale-start') {
          this.cig = light(this.cig);
          this.inhaling = true;
          this.extinguishLighterAfterFill();
          this.enter('SMOKE');
          this.startTs = Date.now();
        }
        break;
      case 'SMOKE':
        if (g.kind === 'inhale-start' && this.cig.phase === 'burning') {
          this.cig = inhaleStart(this.cig); this.inhaling = true;
        }
        if (g.kind === 'inhale-end') { this.cig = inhaleEnd(this.cig); this.inhaling = false; }
        if (g.kind === 'flick') this.doFlick();
        if (g.kind === 'exhale') { /* 吐烟方向由页面取 dx/dy 交给 FX */ }
        if (g.kind === 'strike' || (g.kind === 'exhale' && (g.dy ?? 0) > 120)) this.enter('STUB');
        break;
      case 'STUB':
        if (g.kind === 'inhale-start') {
          this.cig = stubOut(this.cig);
          this.enter('ARCHIVE');
          this.deps.onFinish({ cig: this.cig, seconds: Math.round((Date.now() - this.startTs) / 1000) });
        }
        break;
    }
  }

  private doStrike() {
    const r = strikeLighter(this.deps.lighterSpec, this.lighter, 0 /* P0 车内 windLevel=0 */);
    this.lighter = r.state;
    if (r.ok) { this.lighterLit = true; this.lighterLitSince = Date.now(); this.enter('LIGHT'); }
    // 失败：停在 STRIKE，火星已由页面触发 FX（sparked=r.sparked）
  }

  private extinguishLighterAfterFill() { this.lighterLit = false; }

  private doFlick() { /* 结果由页面读取 director.cig 前后差值驱动灰屑 FX */ }

  /** 每帧推进（页面循环调用） */
  frame(dtSec: number) {
    if (this.phase === 'SMOKE' || this.phase === 'LIGHT') {
      this.cig = tick(this.cig, this.deps.cigSpec, dtSec);
      if (this.cig.phase === 'burnt') {
        this.enter('ARCHIVE');
        this.deps.onFinish({ cig: this.cig, seconds: Math.round((Date.now() - this.startTs) / 1000) });
      }
    }
    // 打火机火苗 3 秒后自熄（未点烟）
    if (this.lighterLit && Date.now() - this.lighterLitSince > 3000 && this.phase !== 'LIGHT') {
      this.lighterLit = false;
      if (this.phase === 'STRIKE') { /* 停留 */ }
    }
    if (this.phase === 'LIGHT' && !this.lighterLit) this.lighterLit = true; // LIGHT 阶段保持火苗
  }

  flickAsh(): number {
    const before = this.cig.ashSegments;
    this.cig = flick(this.cig).state;
    return before - this.cig.ashSegments;
  }
}
```

- [ ] **Step 2: 仪式页完整版（桥接导演/手势/FX/存档）**

`miniprogram/pages/ritual/ritual.ts` 完整替换：

```ts
// 仪式页完整版：手势 → 导演 → 舞台/粒子/音效 → 存档
import * as THREE from 'three-platformize';
import { Engine, acquireWebglCanvas } from '../../src/render/engine';
import { RitualStage } from '../../src/render/stage';
import { Director } from '../../src/game/director';
import { classify, isStationary, TouchSample } from '../../src/game/gesture';
import { sfx } from '../../src/game/audio';
import { ensureSettled, store } from '../../src/game/context';
import { consumeQuotaForRitual } from '../../src/game/ritualEconomy';
import { cigById, lighterById, SCENES } from '../../src/domain/catalog';

Page({
  data: { hint: '', metaText: '' },
  engine: null as Engine | null,
  stage: null as RitualStage | null,
  director: null as Director | null,
  samples: [] as TouchSample[],
  sceneId: SCENES[0].id,

  async onLoad(query: any) {
    const save = await ensureSettled();
    const cigId = (query.cigId as string) || save.inventory.activeCigId;
    // 入场只校验资格；真正扣配额/库存发生在点燃瞬间（LIGHT），未点燃退出不扣
    const allowed = cigId === 'baiqiao'
      ? !save.quota.dayUsed
      : (save.inventory.cigCounts[cigId] || 0) > 0;
    if (!allowed) {
      wx.showToast({ title: cigId === 'baiqiao' ? '今天的额度用完了' : '库存里没有这支烟', icon: 'none' });
      setTimeout(() => wx.navigateBack(), 800);
      return;
    }
    this.pendingCigId = cigId;
    this.setData({ metaText: SCENES[0].openingCopy });
  },
  pendingCigId: 'baiqiao',
  consumed: false,
  cigSpec: null as any,
  holdTimer: null as any,
  holding: false,

  async onReady() {
    if (this.director || !this.pendingCigId) return;
    const save = await ensureSettled();
    const cigSpec = cigById(this.pendingCigId);
    this.cigSpec = cigSpec;   // 吐烟粒子按烟款染色时取用
    const lighterSpec = lighterById(save.inventory.activeLighterId);

    const canvas = await acquireWebglCanvas(this, '#gl');
    const engine = new Engine(canvas);
    const stage = new RitualStage(engine.scene, cigSpec, lighterSpec);
    this.engine = engine; this.stage = stage;

    const director = new Director({
      cigSpec, lighterSpec,
      onHint: (text) => this.setData({ hint: text }),
      onPhase: (p) => {
        sfx.phase(p);
        if (p === 'LIGHT' && !this.consumed) this.consumeOnLight();   // 点燃才扣额度
      },
      onFinish: (r) => this.archive(r),
    });
    this.director = director;

    engine.start((dt, t) => {
      director.frame(dt);
      stage.cig.update(director.cig, director.inhaling, t);

      if (director.lighterLit) stage.fx.emitFlame(stage.lighter.wickWorld());
      const emberTip = stage.cig.emberTipWorld();
      if (director.cig.phase === 'burning' || director.cig.phase === 'inhaling') {
        stage.fx.emitSideStream(emberTip, dt);
      }
      stage.update(dt, t, director.cig.phase === 'inhaling' ? 1.4 : 0.5);
    });
  },

  async consumeOnLight() {
    const ok = await consumeQuotaForRitual(this.pendingCigId);
    if (ok) { this.consumed = true; }
    else {
      wx.showToast({ title: '额度不足', icon: 'none' });
      wx.navigateBack();
    }
  },

  onTouchStart(e: any) {
    const t0 = e.touches[0];
    this.samples = [{ x: t0.x, y: t0.y, t: Date.now() }];
    clearTimeout(this.holdTimer);
    this.holdTimer = setTimeout(() => {          // 按住 200ms 不动 → 吸气开始
      if (!isStationary(this.samples, 180)) return;
      this.holding = true;
      sfx.inhale();
      this.director?.onGesture({ kind: 'inhale-start' });
    }, 200);
  },
  onTouchMove(e: any) {
    const t = e.touches[0];
    this.samples.push({ x: t.x, y: t.y, t: Date.now() });
  },
  onTouchEnd(e: any) {
    clearTimeout(this.holdTimer);
    const d = this.director, st = this.stage;
    if (!d || !st) return;
    if (this.holding) {                          // 按住结束 → 呼出
      this.holding = false;
      sfx.exhaleSoft();
      d.onGesture({ kind: 'inhale-end' });
      return;
    }
    const g = classify(this.samples);
    if (g.kind === 'strike') {
      st.lighter.onStrike();
      sfx.wheel();
      const before = d.phase;
      d.onGesture(g);
      if (before === 'STRIKE' && d.phase === 'STRIKE') st.fx.emitSparks(st.lighter.wheelWorld()); // 打不着也有火星
    }
    if (g.kind === 'flick') {
      const dropped = d.flickAsh();
      if (dropped > 0) { st.fx.emitAshFall(st.cig.emberTipWorld(), dropped); sfx.ashFall(); }
      else d.onGesture(g);
    }
    if (g.kind === 'exhale') {
      const dir = RitualStage.swipeToDir(g.dx, g.dy);
      if (this.cigSpec) st.fx.emitExhale(new THREE.Vector3(0, -0.6, 2.5), dir, this.cigSpec, 1);
      sfx.exhale();
      d.onGesture(g);
    }
  },

  async archive(r: { cig: any; seconds: number }) {
    sfx.stub();
    const save = await ensureSettled();
    await store.mutate((d) => ({
      ...d,
      ashtray: [...d.ashtray, {
        day: d.quota.currentDay, ts: Date.now(),
        cigId: this.pendingCigId, lighterId: d.inventory.activeLighterId,
        puffs: r.cig.puffs, seconds: r.seconds, sceneId: this.sceneId,
      }],
    }));
    this.setData({ hint: '今天的额度用完了，早点休息。' });
    setTimeout(() => wx.navigateBack(), 2200);
  },

  onUnload() { this.engine?.dispose(); },
});
```

- [ ] **Step 3: 补配额消耗助手**

`miniprogram/src/game/ritualEconomy.ts`：

```ts
// 进入仪式时的配额/库存消耗（原子性由单进程单页保证，P0 本地档）
import { ensureSettled, store } from './context';
import { useQuota } from '../domain/quota';
import { consumeCig } from '../domain/inventory';

export async function consumeQuotaForRitual(cigId: string): Promise<boolean> {
  const save = await ensureSettled();
  if (cigId === 'baiqiao') {
    const quota = useQuota(save.quota, Date.now());
    if (!quota) return false;
    await store.mutate((d) => ({ ...d, quota }));
    return true;
  }
  const inv = consumeCig(save.inventory, cigId);
  if (!inv) return false;
  await store.mutate((d) => ({ ...d, inventory: inv }));
  return true;
}
```

> ⏸ 验收（模拟器全流程过一遍）：PICK 提示 → 上滑搓轮（一次性打火机大多数一次着，偶发只出火星）→ 火苗出现 → 按住点燃进入 SMOKE（燃锥变亮、侧流烟起）→ 按住吸气口数+1、纸体加速缩短 → 轻点弹灰灰环消失+灰屑 → 滑动吐烟方向正确 → 下滑进 STUB 按住掐灭 → 文案收尾自动返回。点燃后杀进程重进：当日不可二抽（本地档生效）；未点燃就退出：不扣额度。
- [ ] **Step 4: Commit** — `git add -A && git commit -m "feat(ritual): full ritual chain with director, gestures, fx and archive"`

---

### Task C4: 音效与震动

**Files:**
- Create: `miniprogram/src/game/audio.ts`、`miniprogram/assets/sfx/`（音频文件）

- [ ] **Step 1: 准备音频素材**

从 CC0 音源（freesound 等，遵守许可）获取并裁剪以下短样本，放入 `miniprogram/assets/sfx/`（每个 ≤ 200KB，mp3/m4a）：

`wheel.mp3`（火石沙沙）`lighter-open.mp3`（开盖叮，煤油机用）`inhale.mp3`（吸气）`exhale.mp3`（呼气）`exhale-soft.mp3`（轻呼）`ash-fall.mp3`（灰落沙沙）`stub.mp3`（掐灭捻熄）`car-rain.mp3`（场景白噪，可循环，≤ 500KB）

文件与许可来源登记到 `docs/asset-licenses.md`（逐文件列 URL 与许可类型）。

- [ ] **Step 2: 实现音效池**

`miniprogram/src/game/audio.ts`：

```ts
// 音效池：预加载 InnerAudioContext；全局静音开关持久化在 settings.soundOn
let soundOn = true;
export function setSoundOn(v: boolean) { soundOn = v; }

const pool: Record<string, InnerAudioContext> = {};
const FILES: Record<string, string> = {
  wheel: '/assets/sfx/wheel.mp3', 'lighter-open': '/assets/sfx/lighter-open.mp3',
  inhale: '/assets/sfx/inhale.mp3', exhale: '/assets/sfx/exhale.mp3',
  'exhale-soft': '/assets/sfx/exhale-soft.mp3', 'ash-fall': '/assets/sfx/ash-fall.mp3',
  stub: '/assets/sfx/stub.mp3', 'car-rain': '/assets/sfx/car-rain.mp3',
};

export function preloadSfx() {
  for (const [k, src] of Object.entries(FILES)) {
    const a = wx.createInnerAudioContext();
    a.src = src; a.obeyMuteSwitch = false;
    pool[k] = a;
  }
}

function play(k: string, loop = false) {
  if (!soundOn || !pool[k]) return;
  pool[k].stop(); pool[k].loop = loop; pool[k].play();
}
function stop(k: string) { pool[k] && pool[k].stop(); }

export const sfx = {
  wheel: () => { play('wheel'); wx.vibrateShort({ type: 'light' }); },
  lighterOpen: () => { play('lighter-open'); wx.vibrateShort({ type: 'light' }); },
  inhale: () => play('inhale'),
  exhale: () => play('exhale'),
  exhaleSoft: () => play('exhale-soft'),
  ashFall: () => { play('ash-fall'); wx.vibrateShort({ type: 'light' }); },
  stub: () => { play('stub'); wx.vibrateShort({ type: 'heavy' }); },
  phase: (p: string) => { if (p === 'PICK') play('car-rain', true); if (p === 'ARCHIVE') stop('car-rain'); },
};
```

- [ ] **Step 3: ritual.ts onReady 开头加 `preloadSfx()`；index 页提供音效开关（D1 做 UI）** — 验收：全流程各节点有声、震动到位、ARCHIVE 后场景白噪停止。
- [ ] **Step 4: Commit** — `git add -A && git commit -m "feat(audio): sfx pool with vibration and ambient loop"`

---

# 阶段 D：页面

### Task D1: 今日页（index）

**Files:**
- Modify: `miniprogram/pages/index/index.ts`、`index.wxml`、`index.wxss`（覆盖 Spike 页面）

- [ ] **Step 1: 实现**

`index.wxml`：

```xml
<view class="page">
  <view class="title">借个火</view>
  <view class="subtitle">{{openingCopy}}</view>

  <view class="card row">
    <view class="col"><view class="num">{{quotaLeft}}</view><view class="lab">今日配额</view></view>
    <view class="col"><view class="num">{{tickets}}</view><view class="lab">烟票</view></view>
    <view class="col"><view class="num">{{streak}}</view><view class="lab">连忍天数</view></view>
  </view>

  <view class="card">
    <view class="row-between">
      <text>选一支：{{activeCigName}}</text>
      <text class="gold" bindtap="goLocker">换 ›</text>
    </view>
    <view class="row-between" style="margin-top:20rpx">
      <text>取火：{{activeLighterName}}</text>
      <text class="gold" bindtap="goLocker">换 ›</text>
    </view>
  </view>

  <button class="btn-primary main-btn" bindtap="startRitual" disabled="{{!canStart}}">
    {{canStart ? '点上这一根' : '今天的额度用完了'}}
  </button>

  <view class="links">
    <text bindtap="goAshtray">烟灰缸（{{buttCount}}）</text>
    <text bindtap="toggleSound">{{soundOn ? '🔊 音效开' : '🔇 音效关'}}</text>
  </view>

  <view class="health-warn">吸烟有害健康 · 本产品为虚拟演绎 · 18+</view>
</view>
```

`index.wxss`：

```css
.page { padding: 60rpx 40rpx; display: flex; flex-direction: column; gap: 28rpx; }
.title { font-size: 64rpx; font-weight: 700; letter-spacing: 8rpx; color: #f0e6d2; }
.subtitle { color: #8a857a; font-size: 26rpx; }
.row { display: flex; justify-content: space-around; }
.col { text-align: center; }
.num { font-size: 56rpx; color: #d4b06a; font-weight: 700; }
.lab { font-size: 22rpx; color: #8a857a; margin-top: 6rpx; }
.row-between { display: flex; justify-content: space-between; font-size: 28rpx; }
.main-btn { margin-top: 20rpx; font-size: 34rpx; padding: 28rpx 0; }
.links { display: flex; justify-content: space-between; color: #8a857a; font-size: 26rpx; padding: 0 10rpx; }
```

`index.ts`（覆盖 Spike）：

```ts
// 今日页：配额/烟票总览 + 仪式入口
import { ensureSettled, store } from '../../src/game/context';
import { preloadSfx, setSoundOn } from '../../src/game/audio';
import { cigById, lighterById, SCENES } from '../../src/domain/catalog';

Page({
  data: {
    quotaLeft: 1, tickets: 0, streak: 0, buttCount: 0,
    activeCigName: '', activeLighterName: '', canStart: true,
    soundOn: true, openingCopy: SCENES[0].openingCopy,
  },

  async onShow() {
    preloadSfx();
    const d = await ensureSettled();
    this.setData({
      quotaLeft: d.quota.dayUsed ? 0 : 1,
      tickets: d.quota.tickets,
      streak: d.quota.restraintStreak,
      buttCount: d.ashtray.length,
      activeCigName: cigById(d.inventory.activeCigId).name,
      activeLighterName: lighterById(d.inventory.activeLighterId).name,
      soundOn: d.settings.soundOn,
      canStart: !d.quota.dayUsed,
    });
    setSoundOn(d.settings.soundOn);
  },

  async startRitual() {
    if (!this.data.canStart) return;
    const d = await ensureSettled();
    wx.navigateTo({ url: `/pages/ritual/ritual?cigId=${d.inventory.activeCigId}` });
  },

  goAshtray() { wx.navigateTo({ url: '/pages/ashtray/ashtray' }); },
  goLocker() { wx.navigateTo({ url: '/pages/locker/locker' }); },
  async toggleSound() {
    const d = await store.mutate((x) => ({ ...x, settings: { ...x.settings, soundOn: !x.settings.soundOn } }));
    setSoundOn(d.settings.soundOn);
    this.setData({ soundOn: d.settings.soundOn });
  },
});
```

> ⏸ 验收：首启显示配额 1；完成一次仪式后回到首页配额 0、烟灰缸计数 +1、按钮禁用；音效开关生效。
- [ ] **Step 2: Commit** — `git add -A && git commit -m "feat(index): today page with quota summary and ritual entry"`

---

### Task D2: 电子烟灰缸页

**Files:**
- Modify: `miniprogram/pages/ashtray/ashtray.ts`、`ashtray.wxml`、`ashtray.wxss`

- [ ] **Step 1: 实现**

`ashtray.wxml`：

```xml
<view class="page">
  <view class="head">电子烟灰缸</view>
  <view wx:if="{{entries.length === 0}}" class="empty">还干净着。</view>
  <view wx:for="{{entries}}" wx:key="ts" class="card entry">
    <view class="row-between">
      <text class="gold">{{item.cigName}}</text>
      <text class="dim">{{item.when}}</text>
    </view>
    <view class="meta">{{item.puffs}} 口 · {{item.duration}} · {{item.lighterName}} · {{item.sceneName}}</view>
  </view>
  <view class="health-warn">吸烟有害健康</view>
</view>
```

`ashtray.wxss`：

```css
.page { padding: 40rpx; display: flex; flex-direction: column; gap: 20rpx; }
.head { font-size: 40rpx; font-weight: 700; color: #f0e6d2; }
.empty { color: #8a857a; padding: 80rpx 0; text-align: center; }
.entry .dim { color: #8a857a; font-size: 22rpx; }
.entry .meta { color: #a09a8d; font-size: 24rpx; margin-top: 10rpx; }
```

`ashtray.ts`：

```ts
// 电子烟灰缸：每根烟的墓志铭
import { ensureSettled } from '../../src/game/context';
import { cigById, lighterById, SCENES } from '../../src/domain/catalog';
import { AshEntry } from '../../src/domain/persist';

Page({
  data: { entries: [] as Array<AshEntry & { cigName: string; lighterName: string; sceneName: string; when: string; duration: string }> },

  async onShow() {
    const d = await ensureSettled();
    this.setData({
      entries: [...d.ashtray].reverse().map((e) => ({
        ...e,
        cigName: cigById(e.cigId).name,
        lighterName: lighterById(e.lighterId).name,
        sceneName: (SCENES.find((s) => s.id === e.sceneId) || { name: '—' }).name,
        when: `${e.day} ${new Date(e.ts).toTimeString().slice(0, 5)}`,
        duration: e.seconds >= 60 ? `${Math.floor(e.seconds / 60)}分${e.seconds % 60}秒` : `${e.seconds}秒`,
      })),
    });
  },
});
```

> ⏸ 验收：完成过仪式后列表出现条目，字段齐全、倒序。
- [ ] **Step 2: Commit** — `git add -A && git commit -m "feat(ashtray): butt history page"`

---

### Task D3: 仓库兑换页（locker，P0 简版）

**Files:**
- Modify: `miniprogram/pages/locker/locker.ts`、`locker.wxml`、`locker.wxss`

- [ ] **Step 1: 实现（烟票兑换 + 激活切换 + 打火机养护）**

`locker.wxml`：

```xml
<view class="page">
  <view class="head">仓库 <text class="gold">{{tickets}} 烟票</text></view>

  <view class="sec">烟支</view>
  <view wx:for="{{cigs}}" wx:key="id" class="card row-between">
    <view>
      <view>{{item.name}} <text class="dim">{{item.rarity}}</text></view>
      <view class="meta">{{item.blurb}}</view>
      <view class="meta">库存 {{item.count || 0}}</view>
    </view>
    <button size="mini" class="btn-primary" bindtap="pickCig" data-id="{{item.id}}" disabled="{{!item.selectable}}">
      {{item.selected ? '使用中' : item.selectable ? '选它' : '去搞票'}}
    </button>
  </view>

  <view class="sec">打火机</view>
  <view wx:for="{{lighters}}" wx:key="id" class="card row-between">
    <view>
      <view>{{item.name}} <text class="dim">{{item.kind === 'disposable' ? '一次性' : '煤油防风'}}</text></view>
      <view class="meta">{{item.blurb}}</view>
      <view class="meta">{{item.statusText}}</view>
    </view>
    <view class="col-btns">
      <button wx:if="{{item.owned && item.kind === 'disposable' && item.dead}}" size="mini" class="btn-primary" bindtap="newDisposable" data-id="{{item.id}}">再拿一个</button>
      <button wx:if="{{item.owned && item.kind === 'kerosene'}}" size="mini" class="btn-primary" bindtap="refuel" data-id="{{item.id}}">加油</button>
      <button size="mini" class="btn-primary" bindtap="pickLighter" data-id="{{item.id}}" disabled="{{!item.selectable}}">
        {{item.actionText}}
      </button>
    </view>
  </view>

  <view class="health-warn">吸烟有害健康</view>
</view>
```

`locker.wxss`：

```css
.page { padding: 40rpx; display: flex; flex-direction: column; gap: 18rpx; }
.head { font-size: 40rpx; font-weight: 700; color: #f0e6d2; }
.sec { color: #8a857a; font-size: 24rpx; margin-top: 16rpx; }
.dim { color: #8a857a; font-size: 22rpx; }
.meta { color: #a09a8d; font-size: 24rpx; margin-top: 8rpx; }
.col-btns { display: flex; flex-direction: column; gap: 10rpx; }
```

`locker.ts`：

```ts
// 仓库（P0 简版）：烟票兑换 + 激活 + 打火机加油（P0 免费加油，P1 接经济）
import { ensureSettled, store } from '../../src/game/context';
import { CIGARETTES, LIGHTERS, cigById, lighterById } from '../../src/domain/catalog';
import { buyCig, buyLighter, setActive } from '../../src/domain/inventory';
import { refuel, replaceFlint, newLighter } from '../../src/domain/lighter';

Page({
  data: { tickets: 0, cigs: [] as any[], lighters: [] as any[] },

  async onShow() { await this.refresh(); },

  async refresh() {
    const d = await ensureSettled();
    this.setData({
      tickets: d.quota.tickets,
      cigs: CIGARETTES.map((c) => ({
        ...c,
        count: c.ticketCost > 0 ? d.inventory.cigCounts[c.id] || 0 : Infinity,
        selected: d.inventory.activeCigId === c.id,
        selectable: c.ticketCost === 0 || (d.inventory.cigCounts[c.id] || 0) > 0,
      })),
      lighters: LIGHTERS.map((l) => {
        const owned = d.inventory.lighters.find((x) => x.specId === l.id);
        return {
          ...l,
          owned: !!owned,
          dead: owned ? owned.dead : false,
          actionText: d.inventory.activeLighterId === l.id ? '使用中' : owned ? '换上' : `${l.ticketCost} 票`,
          selected: d.inventory.activeLighterId === l.id,
          selectable: !!owned || d.quota.tickets >= l.ticketCost,
          cost: l.ticketCost,
          statusText: owned
            ? l.kind === 'disposable'
              ? `剩 ${Math.max(0, l.maxStrikes - owned.strikes)} 次${owned.dead ? ' · 已报废' : ''}`
              : `油 ${Math.round(owned.oil)}% · 石 ${Math.round(owned.flint)}%`
            : `未拥有 · ${l.ticketCost} 烟票`,
        };
      }),
    });
  },

  async pickCig(e: any) {
    const id = e.currentTarget.dataset.id as string;
    const d = await ensureSettled();
    const spec = cigById(id);
    if (spec.ticketCost === 0 || (d.inventory.cigCounts[id] || 0) > 0) {
      await store.mutate((x) => ({ ...x, inventory: { ...x.inventory, activeCigId: id } }));
    } else {
      const r = buyCig(d.inventory, id, d.quota.tickets);
      if (!r) return wx.showToast({ title: '烟票不够，忍几天', icon: 'none' });
      await store.mutate((x) => ({ ...x, inventory: r.inventory, quota: { ...x.quota, tickets: r.tickets } }));
    }
    await this.refresh();
  },

  async pickLighter(e: any) {
    const id = e.currentTarget.dataset.id as string;
    const d = await ensureSettled();
    if (d.inventory.lighters.some((l) => l.specId === id)) {
      await store.mutate((x) => ({ ...x, inventory: setActive(x.inventory, id) }));
    } else {
      const r = buyLighter(d.inventory, id, d.quota.tickets);
      if (!r) return wx.showToast({ title: '烟票不够，忍几天', icon: 'none' });
      await store.mutate((x) => ({ ...x, inventory: r.inventory, quota: { ...x.quota, tickets: r.tickets } }));
    }
    await this.refresh();
  },

  async refuel(e: any) {
    const id = e.currentTarget.dataset.id as string;
    await store.mutate((x) => ({
      ...x,
      inventory: {
        ...x.inventory,
        lighters: x.inventory.lighters.map((l) => (l.specId === id ? replaceFlint(refuel(l)) : l)),
      },
    }));
    wx.showToast({ title: '油满石新', icon: 'none' });
    await this.refresh();
  },

  // 一次性打火机报废后免费再拿一个（P0 防死锁；P1 接经济收紧）
  async newDisposable(e: any) {
    const id = e.currentTarget.dataset.id as string;
    await store.mutate((x) => ({
      ...x,
      inventory: { ...x.inventory, lighters: x.inventory.lighters.map((l) => (l.specId === id ? newLighter(lighterById(id)) : l)) },
    }));
    wx.showToast({ title: '老板又递来一个', icon: 'none' });
    await this.refresh();
  },
});
```

> ⏸ 验收：攒够 3 票（改本地档模拟或等克制结算）可买「夜航」并选中；仪式页带 `?cigId=yehang` 渲染对应烟（粒子密度/色调不同）；7 票买煤油机后 STRIKE 阶段改用黄铜信使且防风（P0 车内无风，行为等价但资产不同）。
- [ ] **Step 2: Commit** — `git add -A && git commit -m "feat(locker): ticket redemption, activation and lighter maintenance"`

---

# 阶段 E：合规与收尾

### Task E1: 年龄门槛组件

**Files:**
- Create: `miniprogram/components/age-gate/age-gate.ts/.wxml/.wxss/.json`
- Modify: `miniprogram/pages/index/index.wxml`（首行挂组件）、`index.ts`（确认回调写档）

- [ ] **Step 1: 组件实现**

`age-gate.json`：`{ "component": true }`

`age-gate.wxml`：

```xml
<view wx:if="{{show}}" class="mask">
  <view class="dialog">
    <view class="t">开始之前</view>
    <view class="b">「借个火」是一个解压与控烟主题的虚拟演绎工具，不含有任何真实烟草产品，也不鼓励吸烟。请确认你已年满 18 周岁。</view>
    <view class="b warn">吸烟有害健康。</view>
    <button class="btn-primary" bindtap="confirm">我已满 18 岁，继续</button>
    <view class="refuse" bindtap="refuse">未满 18 岁，退出</view>
  </view>
</view>
```

`age-gate.wxss`：

```css
.mask { position: fixed; inset: 0; background: rgba(0,0,0,0.9); z-index: 99; display: flex; align-items: center; justify-content: center; }
.dialog { width: 80%; background: #15151a; border: 1rpx solid #2a2a30; border-radius: 24rpx; padding: 48rpx 40rpx; }
.t { font-size: 38rpx; font-weight: 700; color: #f0e6d2; margin-bottom: 24rpx; }
.b { color: #a09a8d; font-size: 26rpx; line-height: 1.7; margin-bottom: 16rpx; }
.warn { color: #b03a2e; }
.refuse { text-align: center; color: #8a857a; font-size: 24rpx; margin-top: 24rpx; padding: 16rpx; }
```

`age-gate.ts`：

```ts
// 年龄门槛：首启一次性确认，结果写档
Component({
  properties: { show: { type: Boolean, value: false } },
  methods: {
    async confirm() {
      const { store } = require('../../src/game/context');
      await store.mutate((d) => ({ ...d, ageConfirmed: true }));
      this.triggerEvent('confirmed');
    },
    refuse() { wx.exitMiniProgram?.(); },
  },
});
```

`index.json` 注册组件 `"usingComponents": { "age-gate": "/components/age-gate/age-gate" }`；`index.wxml` 顶部加 `<age-gate show="{{!ageConfirmed}}" bind:confirmed="onAgeConfirmed"/>`；`index.ts` 的 onShow setData 加 `ageConfirmed: d.ageConfirmed` 并新增 `onAgeConfirmed() { this.setData({ ageConfirmed: true }); }`，`canStart` 计算追加 `&& d.ageConfirmed`。

> ⏸ 验收：清缓存首启弹门槛；确认后不再出现；拒绝则退出。
- [ ] **Step 2: Commit** — `git add -A && git commit -m "feat(compliance): 18+ age gate component"`

---

### Task E2: 全局合规配置与分享卡

**Files:**
- Modify: `miniprogram/pages/index/index.ts`、`miniprogram/app.json`

- [ ] **Step 1: 分享卡（克制、有氛围的拉新物料）**

`index.ts` 追加：

```ts
  onShareAppMessage() {
    return {
      title: '借个火？就一根。',
      path: '/pages/index/index',
      // P0 用 900×500 纯色金句卡（图片可后补：design/assets/share-card.png）
      imageUrl: '',
    };
  },
```

`app.json` 追加 `"requiredPrivateInfos": []`（P0 无位置需求，保持空数组声明）。

- [ ] **Step 2: 验收** — 转发卡片文案正确；全站每个页面可见健康警示（ritual HUD/index/ashtray/locker 均已有）。
- [ ] **Step 3: Commit** — `git add -A && git commit -m "feat(compliance): share card and global config"`

---

### Task E3: 真机验收与性能记录

**Files:**
- Create: `docs/acceptance-p0.md`、Modify: `docs/perf-log.md`

- [ ] **Step 1: 跑完整验收清单（两档真机：iPhone 近两年款 + 千元安卓）**

逐项打勾记录到 `docs/acceptance-p0.md`（模板即下面清单）：

```
## P0 验收（机型/日期/结果）
- [ ] 首启年龄门槛 + 确认
- [ ] 今日页配额=1，四连跳转无崩溃
- [ ] 仪式链全流程（搓轮→点燃→吸→弹灰→吐烟→掐灭→归档）双端可完成
- [ ] 打火机手感：震动+沙沙声+火星失败分支可见
- [ ] 吸气时燃锥增亮、纸体加速缩短、口数累计
- [ ] 弹灰：灰环消失 + 灰屑粒子 + 音效
- [ ] 吐烟方向跟随滑动；换「夜航」后烟色变蓝灰、更浓
- [ ] 掐灭后回首页：配额=0、按钮禁用、烟灰缸+1
- [ ] 改系统时间到次日 04:01 重进：克制结算 +1 烟票、连忍+1
- [ ] 当日重进不可二抽
- [ ] 仓库：3 票买夜航 → 选中 → 仪式生效；7 票买黄铜信使 → 资产替换
- [ ] 音效开关持久化
- [ ] 主包体积 ≤ 2MB（开发者工具「代码依赖分析」截图贴 docs/perf-log.md）
- [ ] 主仪式页帧率（真机调试 Performance 面板）：iPhone ≥50 / 安卓 ≥45
```

- [ ] **Step 2: 修复清单中发现的问题，逐条单独 commit（fix: …）**
- [ ] **Step 3: 终检** — `npm test` 全绿（领域 19+ 测试）；开发者工具上传体验版，生成二维码交付用户内测。

---

## 计划外事项（本计划不做，防蔓延）

- P1 内容：3D 把玩仓库、风系统与多场景、麦克风吸气、加油动画仪式、公共烟灰缸、赠烟/点烟社交
- 后端/云开发、虚拟支付接入、真实分享图设计稿
- 环境贴图 HDR、后处理 bloom、吐烟圈手势

以上事项待 P0 验收后另立计划。
