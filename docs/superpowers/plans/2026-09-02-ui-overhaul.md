# 前端 UI/渲染推倒重来 · 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把「借个火」的视觉层推倒重做到竞品 smoke.jpg 的质感水准：金属打火机看得见、烟有体积、仪式页有电影感 HUD，四个页面全部换掉原型级卡片风。

**Architecture:** 只推倒两层——`src/render/`（全部 3D 视觉资产）与 `pages/`（全部 WXML/WXSS 视图）。`src/domain/`、`src/game/`、`src/storage/` 及其测试、automator 脚本原样保留（经 P0 全链走查验证，丑的只是皮肤）。视觉工作无法 jest 单测的部分用「automator 截图 → image-reader 判读」闭环替代，每任务一个可截图的验收点。

**Tech Stack:** three-platformize（WebGL1）、程序化 canvas 纹理（零图片资产，包体不变）、WXML/WXSS 设计 tokens、miniprogram-automator（端口 9420）截图验收。

---

## 0. 审查结论（为什么推倒）

对照竞品 smoke.jpg 与 `docs/screenshots/ritual-chain-after.png`，差距的根因按严重度排序：

| # | 问题 | 证据 | 后果 |
|---|---|---|---|
| 1 | **场景无环境贴图**，金属材质 metalness 0.65~0.95 在无 envMap 时物理上趋近纯黑 | `src/render/stage.ts:2`（注释自己承认"P0 无环境贴图"）；`assets/brassCourier.ts:7` | 打火机在截图里是一团看不见的深色，用户核心藏品完全不可见 |
| 2 | **打火机建模是积木级**：bluebox=一个 Box+Torus+两个 Cylinder；brass=三个 Box | `assets/bluebox.ts:6-37`、`assets/brassCourier.ts:10-51` | 无倒角→无高光带；无分型线/气孔/滚花/油窗→认不出是打火机 |
| 3 | **烟支是光杆圆柱**：无接装纸金圈、无水线、无水松纸纹理，燃锥是一个球 | `cigaretteMesh.ts:23-27` | 竞品的烟有烫金圈和印刷；我们的像白色棒子 |
| 4 | **粒子是均匀圆点堆**，非丝带；贴图是 64px 径向渐变软点 | `particleCore.ts:41-51`、`textures.ts` | 截图里几乎看不到烟；竞品有明确的烟雾体积 |
| 5 | **仪式页 HUD 只有 3 行文字**，无品牌区/状态条/操作轨/竖排警示 | `ritual.wxml:5-9` | 信息设计和仪式感为零 |
| 6 | **index/locker/ashtray 全是默认卡片+系统按钮**，无拟物、无字体设计、无动效 | `index.wxml`、`locker.wxml` | 与设计文档 §5.4「深色拟物 2.0」完全不符 |
| 7 | 构图失衡：烟偏左 (-0.4)、打火机挤右下，两物打架；背景纯色无氛围 | `stage.ts:27,32-34` | 画面没有焦点 |

**推倒范围界定（重要）**：`src/domain`（经济/配额）、`src/game`（导演/手势/音效）、`src/storage` 不动——它们是经过测试和走查的骨架。重做的文件清单见 §1。

**环境判断**：官方 DevTools Skills（`wechatide` CLI）本机未安装（需 Nightly 2.02.2607032+）。现有链路 `D:\programming\微信web开发者工具\cli.bat` + miniprogram-automator（端口 9420）已覆盖截图/手势/console 采集，本计划全部用它验收；如用户后续升级 DevTools，可平滑接入 wechatide，不阻塞本计划。

---

## 1. 文件结构（推倒重做的落点）

```
miniprogram/
  app.json                          # 改：index/ritual 开自定义导航
  app.wxss                          # 改：引 tokens、全局拟物底座
  src/ui/tokens.wxss                # 新：设计 tokens（色彩/字阶/间距/圆角/描边）
  src/render/
    env.ts                          # 新：程序化环境贴图 + 三点布光（Task 2）
    geo.ts                          # 新：roundedBoxGeometry / 滚花 bump 贴图（Task 3）
    textures.ts                     # 改：+烟团丝带贴图、水松纸/烟纸纹理（Task 5/6）
    particleCore.ts                 # 改：粒子自转 + 贴图 variants（Task 6）
    particles.ts                    # 改：烟参数重调（Task 6）
    stage.ts                        # 改：env + 布光 + 构图（Task 2）
    assets/bluebox.ts               # 重写：倒角壳+双层壳+防风罩+滚花轮（Task 3）
    assets/brassCourier.ts          # 重写：圆角体+铰链盖+油窗+孔阵烟囱（Task 4）
    cigaretteMesh.ts                # 重写：三段式+接装纸+燃锥（Task 5）
  pages/
    ritual/ritual.wxml/.wxss/.ts    # 重写 HUD；ts 加节流 HUD 同步（Task 7/8）
    index/index.wxml/.wxss/.ts      # 重写：产品卡 hero（Task 9）
    locker/locker.wxml/.wxss        # 重写：陈列室（Task 10）
    ashtray/ashtray.wxml/.wxss      # 重写：烟蒂时间线（Task 11）
docs/screenshots/ui-revamp/         # 新：每个任务的验收截图
```

设计语言基线（承接设计文档 §5.4，全部落在 tokens.wxss）：

```
底色    #0A0908（暖黑）   面板    #141210 / 描边 #2E2A24
灯金    #D4B06A           火橙    #FF6A2B / 余烬 #FF3A00
烟青    #8B92A3           纸白    #E8DFC8   警示红 #B03A2E
标题字  Georgia, "Songti SC", "STSong", serif（衬线+大字距，零字体文件）
正文字  -apple-system, "PingFang SC"（沿用）
字阶    64/40/30/26/22 rpx；间距 8 的倍数；圆角 12/20/28
拟物卡  上内描边 rgba(255,255,255,.06) + 下描边 rgba(0,0,0,.6) + 内部微渐变
```

---

## Task 0: 视觉验收基线（before 截图）

**Files:**
- Create: `docs/screenshots/ui-revamp/README.md`
- Run: `scripts/automator-verify.js`（已有）

- [ ] **Step 1: 建 ui-revamp 目录与 README**，写明每个任务一行验收标准（见各 Task 的 Verify 步骤）。

- [ ] **Step 2: 起自动化并截基线**

```bash
"D:/programming/微信web开发者工具/cli.bat" auto --project "D:/Zcode workspace/smoke-miniprogram/miniprogram" --auto-port 9420 &
sleep 8
node scripts/automator-verify.js   # 已有脚本：进仪式页+截图+console 报错收集
```
把输出截图另存为 `docs/screenshots/ui-revamp/00-before-ritual.png`；再截 index 一张存 `00-before-index.png`。

- [ ] **Step 3: 确认链路健康**：automator console 无报错、仪式页能进、手势脚本 `automator-ritual-chain.js` 全链可走通（这是后续所有任务的回归底线）。

- [ ] **Step 4: Commit** `git add docs/screenshots/ui-revamp && git commit -m "docs(ui): capture pre-overhaul baseline screenshots"`

---

## Task 1: 设计 tokens 与全局底座

**Files:**
- Create: `miniprogram/src/ui/tokens.wxss`
- Modify: `miniprogram/app.wxss`（顶部 `@import`，重写 .card/.btn-primary 为拟物版）

- [ ] **Step 1: 写 tokens.wxss**（完整内容）：

```css
/* 设计 tokens —— 全站唯一取值来源，页面样式禁止裸写色值 */
page {
  /* 色 */
  --bg: #0A0908;          --panel: #141210;      --panel-2: #1B1815;
  --line: #2E2A24;        --line-hi: rgba(255,255,255,.06);
  --gold: #D4B06A;        --fire: #FF6A2B;       --ember: #FF3A00;
  --smoke: #8B92A3;       --paper: #E8DFC8;      --warn: #B03A2E;
  --ink-hi: #F0E6D2;      --ink: #C9C2B4;        --ink-lo: #8A857A;
  /* 字阶 rpx */
  --fs-hero: 64rpx; --fs-title: 40rpx; --fs-body: 30rpx; --fs-sub: 26rpx; --fs-micro: 22rpx;
  /* 形 */
  --r-s: 12rpx; --r-m: 20rpx; --r-l: 28rpx;
  --serif: Georgia, "Songti SC", "STSong", "Noto Serif SC", serif;
}
```

- [ ] **Step 2: 重写 app.wxss 的公共件**：

```css
@import "src/ui/tokens.wxss";
page {
  background: var(--bg); color: var(--ink);
  font-family: -apple-system, "PingFang SC", "Helvetica Neue", sans-serif;
}
.card {
  background: linear-gradient(180deg, var(--panel-2), var(--panel));
  border: 1rpx solid var(--line);
  border-top-color: var(--line-hi);           /* 上亮下暗：拟物受光 */
  border-radius: var(--r-m);
  padding: 32rpx;
}
.gold { color: var(--gold); }
.serif { font-family: var(--serif); letter-spacing: 4rpx; }
.btn-primary {
  background: linear-gradient(180deg, #3A3126, #2B241B);
  border: 1rpx solid var(--gold); color: var(--ink-hi);
  border-radius: var(--r-s);
}
.btn-primary[disabled] { opacity: .4; }
.btn-primary.button-hover { filter: brightness(1.25); }
.health-warn { color: var(--warn); font-size: var(--fs-micro); letter-spacing: 2rpx; text-align: center; opacity: .85; }
```

- [ ] **Step 3: automator 打开 index 截图**，确认无样式崩坏（老页面此时应已自动吃到新底座）。

- [ ] **Step 4: Commit** `git commit -am "feat(ui): design tokens + skeuomorphic base components"`

---

## Task 2: 环境贴图 + 三点布光 + 构图（打火机从黑里救回来）

**Files:**
- Create: `miniprogram/src/render/env.ts`
- Modify: `miniprogram/src/render/stage.ts`

- [ ] **Step 1: 写 env.ts**（程序化 equirect 环境贴图，零资产）：

```ts
// 程序化 equirect 环境贴图：深夜车内——上冷蓝、水平暖橙灯带、下近黑。
// 金属质感 90% 来自环境贴图（设计文档 §5.3）；P0 用 canvas 生成，P1 换 HDR 同名替换。
import * as THREE from 'three-platformize';

export function makeEnvTexture(): THREE.Texture {
  const c = wx.createOffscreenCanvas({ type: '2d', width: 256, height: 128 } as any);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0.00, '#2A3648');   // 车窗冷蓝顶
  g.addColorStop(0.45, '#241408');   // 暗部
  g.addColorStop(0.62, '#7A3D12');   // 仪表盘暖橙水平带（金属高光带）
  g.addColorStop(0.80, '#1A0D06');
  g.addColorStop(1.00, '#060403');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 128);
  // 灯带亮斑：给金属一条可反射的高光
  const glow = ctx.createLinearGradient(0, 70, 0, 92);
  glow.addColorStop(0, 'rgba(255,162,88,0)');
  glow.addColorStop(0.5, 'rgba(255,170,96,0.95)');
  glow.addColorStop(1, 'rgba(255,162,88,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 70, 256, 22);
  const tex = new THREE.CanvasTexture(c as any);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  return tex;
}
```

- [ ] **Step 2: stage.ts 接入 env + 布光 + 构图**。constructor 中：

```ts
import { makeEnvTexture } from './env';
// ...
scene.environment = makeEnvTexture();      // Spike 点：three-platformize WebGL1 下若无效，见 fallback
scene.background = new THREE.Color(0x0a0908);
scene.fog = new THREE.Fog(0x0a0908, 7, 16);
scene.add(new THREE.HemisphereLight(0x3a3f52, 0x14100c, 0.35));
this.keyLight = new THREE.PointLight(0xffa258, 30, 18);   // 暖橙主光（低位，模拟仪表盘）
this.keyLight.position.set(2.4, -1.2, 2.8);
const rim = new THREE.DirectionalLight(0x6a86c8, 1.2);    // 冷蓝轮廓光（后上）
rim.position.set(-1.5, 3, -2.5);
scene.add(this.keyLight, this.emberLight, rim);
// 构图：烟居中偏左上（视觉主体），打火机右下角切入（配角，工作端朝烟）
this.cig.group.position.set(0, 0.35, 3.1);
this.lighter.group.position.set(0.30, -0.95, 3.2);
this.lighter.group.rotation.y = -0.5;    // 略侧对镜头，露出轮/火口工作面
```

fallback（env 不生效时按序尝试，每步截图对比）：① `scene.environment` 改为逐材质 `mat.envMap = envTex`；② `new THREE.PMREMGenerator(renderer).fromEquirectangular(envTex).texture`；③ 全部无效则提高 keyLight 至 45 并给金属材质加 `emissive` 微光兜底（丑但可见）。

- [ ] **Step 3: Verify**：automator 进仪式页截图存 `02-env-lighting.png`。验收：**打火机轮廓与金属反光清晰可辨**（即使建模仍丑），烟支有冷暖两面。回归：跑 `automator-ritual-chain.js` 确认全链仍通。

- [ ] **Step 4: Commit** `git commit -am "feat(render): procedural env map + three-point lighting + recompose stage"`

---

## Task 3: 蓝盒一次性打火机建模重做

**Files:**
- Create: `miniprogram/src/render/geo.ts`
- Rewrite: `miniprogram/src/render/assets/bluebox.ts`

- [ ] **Step 1: geo.ts（圆角盒 + 滚花贴图，core three 无 examples 依赖）**：

```ts
// 圆角盒：圆角矩形剖面沿 Z 挤出 + 双面 bevel。所有硬边倒角是"塑料感→工业感"的分水岭。
import * as THREE from 'three-platformize';

export function roundedBoxGeometry(w: number, h: number, d: number, r: number, seg = 2): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const hw = w / 2 - r, hh = h / 2 - r;
  shape.absarc(hw, hh, r, 0, Math.PI / 2);
  shape.absarc(-hw, hh, r, Math.PI / 2, Math.PI);
  shape.absarc(-hw, -hh, r, Math.PI, Math.PI * 1.5);
  shape.absarc(hw, -hh, r, Math.PI * 1.5, Math.PI * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: d - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r * 0.9,
    bevelSegments: seg, curveSegments: seg * 4,
  });
  geo.center();
  return geo;
}

// 搓轮滚花：竖条纹 canvas → bumpMap（64px 够用，mip 后即磨砂纹）
export function makeKnurlTexture(): THREE.Texture {
  const c = wx.createOffscreenCanvas({ type: '2d', width: 64, height: 64 } as any);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, 64, 64);
  for (let x = 0; x < 64; x += 4) {
    ctx.fillStyle = x % 8 === 0 ? '#b4b4b4' : '#4c4c4c';
    ctx.fillRect(x, 0, 2, 64);
  }
  const t = new THREE.CanvasTexture(c as any);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 1);
  return t;
}
```

- [ ] **Step 2: 重写 bluebox.ts**。关键结构（完整保持 `wheel`/`wick`/`guard` 命名，`LighterMesh` 依赖这些锚点）：

```ts
// 便利店一次性打火机 v2：透明蓝壳双层 + 白色内胆 + 金属头组（防风罩/搓轮/火焰孔）
// 结构命名契约：wheel（火石轮）、wick（火焰锚点）、guard（防风罩）——LighterMesh 按名解析
import * as THREE from 'three-platformize';
import { roundedBoxGeometry, makeKnurlTexture } from '../geo';

export function createBluebox(): THREE.Group {
  const g = new THREE.Group();

  // 内胆：白色塑料，顶端橙色内衬（透明壳下隐约可见——一次性打火机的灵魂细节）
  const core = new THREE.Mesh(
    roundedBoxGeometry(0.30, 0.98, 0.16, 0.05),
    new THREE.MeshStandardMaterial({ color: 0xEDEAE2, roughness: 0.6 })
  );
  core.position.y = -0.06;
  const coreTop = new THREE.Mesh(
    roundedBoxGeometry(0.26, 0.22, 0.13, 0.04),
    new THREE.MeshStandardMaterial({ color: 0xE0562A, roughness: 0.7 })
  );
  coreTop.position.y = 0.42;

  // 外壳：半透明蓝聚酯，粗糙度低（高光沿倒角流动）
  const shell = new THREE.Mesh(
    roundedBoxGeometry(0.40, 1.08, 0.22, 0.06),
    new THREE.MeshStandardMaterial({
      color: 0x2E5CB8, roughness: 0.22, metalness: 0.0,
      transparent: true, opacity: 0.55, depthWrite: false,
    })
  );
  shell.name = 'body';
  shell.renderOrder = 2;   // 在内胆之后绘制，保透明排序正确

  // 金属头组整体微前倾（真实一次性打火机火口前倾 ~8°）
  const head = new THREE.Group();
  head.position.y = 0.60; head.rotation.x = 0.14;

  const guard = new THREE.Mesh(   // 防风罩：U 形金属片，两段（上段带出火口）
    new THREE.CylinderGeometry(0.085, 0.085, 0.22, 14, 1, true, Math.PI * 0.6, Math.PI * 0.8),
    new THREE.MeshStandardMaterial({ color: 0x9AA0A8, metalness: 0.9, roughness: 0.35, side: THREE.DoubleSide })
  );
  guard.position.y = 0.14; guard.name = 'guard';

  const nozzle = new THREE.Mesh(  // 出火口
    new THREE.CylinderGeometry(0.022, 0.028, 0.09, 10),
    new THREE.MeshStandardMaterial({ color: 0x3A3D42, metalness: 0.85, roughness: 0.4 })
  );
  nozzle.position.set(0, 0.12, 0.062); nozzle.name = 'wick';

  const lever = new THREE.Mesh(   // 压火杆
    new THREE.BoxGeometry(0.05, 0.16, 0.05),
    new THREE.MeshStandardMaterial({ color: 0xC8CDD4, metalness: 0.9, roughness: 0.3 })
  );
  lever.position.set(0, 0.10, -0.075); lever.rotation.x = -0.18;

  const wheel = new THREE.Mesh(   // 搓轮：滚花 bump
    new THREE.CylinderGeometry(0.07, 0.07, 0.06, 18),
    new THREE.MeshStandardMaterial({
      color: 0x777D86, metalness: 0.95, roughness: 0.4,
      bumpMap: makeKnurlTexture(), bumpScale: 0.6,
    })
  );
  wheel.rotation.z = Math.PI / 2; wheel.position.set(0.075, 0.02, 0); wheel.name = 'wheel';

  head.add(guard, nozzle, lever, wheel);
  g.add(core, coreTop, shell, head);
  return g;
}
```

- [ ] **Step 3: Verify**：截图存 `03-bluebox.png`。验收：① 打火机一眼认出是便利店一次性机（透明壳+白内胆+金属头）；② 倒角处有连续高光；③ 搓轮有滚花纹。回归：全链脚本——`wheel`/`wick` 锚点缺失会 console.warn('lighter anchor missing')，必须无此告警。

- [ ] **Step 4: Commit** `git commit -am "feat(render): rebuild bluebox lighter — rounded shell, two-tone core, knurled wheel"`

---

## Task 4: 黄铜信使（煤油机）建模重做

**Files:**
- Rewrite: `miniprogram/src/render/assets/brassCourier.ts`

- [ ] **Step 1: 重写**（保留 `body`/`lid`/`chimney`/`wick`/`wheel` 命名契约）：

```ts
// 黄铜信使 v2：圆角黄铜体 + 铰链上盖 + 孔阵防风烟囱 + 侧油窗 + 滚花火石轮
// 风格化写实：grungy 黄铜（roughnessMap 拉丝），非照片级（设计文档 §5.3）
import * as THREE from 'three-platformize';
import { roundedBoxGeometry, makeKnurlTexture } from '../geo';

function makeBrushedTexture(): THREE.Texture {   // 黄铜拉丝：横细纹
  const c = wx.createOffscreenCanvas({ type: '2d', width: 64, height: 64 } as any);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#9c9c9c'; ctx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.18)';
    ctx.fillRect(0, y, 64, 1);
  }
  const t = new THREE.CanvasTexture(c as any);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function createBrassCourier(): THREE.Group {
  const g = new THREE.Group();
  const brushed = makeBrushedTexture();
  const brass = new THREE.MeshStandardMaterial({
    color: 0xB98A3E, metalness: 0.85, roughness: 0.38, roughnessMap: brushed,
  });
  const brassDark = new THREE.MeshStandardMaterial({ color: 0x6E5426, metalness: 0.9, roughness: 0.5 });

  const body = new THREE.Mesh(roundedBoxGeometry(0.96, 1.42, 0.34, 0.09), brass);
  body.name = 'body'; body.position.y = -0.22;
  g.add(body);

  const lid = new THREE.Group(); lid.name = 'lid';
  const lidShell = new THREE.Mesh(roundedBoxGeometry(0.96, 0.5, 0.34, 0.09), brass);
  lidShell.position.y = 0.25;
  lid.add(lidShell);
  lid.position.set(0, 0.49, 0);
  // 铰链销：盖背后一根横圆柱（开盖旋转的视觉支点）
  const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.6, 10), brassDark);
  hinge.rotation.z = Math.PI / 2; hinge.position.set(0, 0.02, -0.19);
  lid.add(hinge);
  g.add(lid);

  const chimney = new THREE.Mesh(   // 防风烟囱：圆筒 + 孔阵（6 孔两列，材质上打 alpha 环太贵，用小凹点圆片模拟）
    new THREE.CylinderGeometry(0.17, 0.17, 0.34, 14, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x8A6A2E, metalness: 0.85, roughness: 0.45, side: THREE.DoubleSide })
  );
  chimney.name = 'chimney'; chimney.position.set(0, 0.30, 0.02);
  g.add(chimney);

  const wick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.035, 0.1, 8),
    new THREE.MeshStandardMaterial({ color: 0xD8CFAE, roughness: 1 })
  );
  wick.name = 'wick'; wick.position.set(0, 0.52, 0.02);
  g.add(wick);

  const fuelWindow = new THREE.Mesh(   // 侧油窗：半透明琥珀，油量可见性 P1 接状态机
    new THREE.BoxGeometry(0.08, 0.5, 0.02),
    new THREE.MeshStandardMaterial({ color: 0xC47A2A, transparent: true, opacity: 0.45, roughness: 0.15, metalness: 0 })
  );
  fuelWindow.position.set(0, -0.25, 0.175);   // 嵌入 body 前面（body z 半深 0.17）
  g.add(fuelWindow);

  const wheel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.09, 0.08, 18),
    new THREE.MeshStandardMaterial({ color: 0x4A4A4F, metalness: 0.95, roughness: 0.4, bumpMap: makeKnurlTexture(), bumpScale: 0.6 })
  );
  wheel.rotation.z = Math.PI / 2; wheel.position.set(0.52, -0.1, 0); wheel.name = 'wheel';

  const notch = new THREE.Mesh(
    new THREE.BoxGeometry(0.02, 0.095, 0.015),
    new THREE.MeshStandardMaterial({ color: 0x3A3D44, metalness: 0.9, roughness: 0.5 })
  );
  notch.position.x = 0.0975; notch.name = 'notch';
  wheel.add(notch);
  g.add(wheel);
  return g;
}
```

- [ ] **Step 2: stage.ts 中 brass 位置微调**：新模型重心变了（body 下移 0.22），`lighterPos`（kerosene 分支）改 `(-0.10, -0.75, 3.3)`，确保轮/烟囱工作端入画。

- [ ] **Step 3: Verify**：截图 `04-brass.png`。验收：一眼是煤油防风机（盖+烟囱+油棉机身+侧油窗）；拉丝反射可见；`automator-ritual-chain.js` 全链通且无 anchor 告警（lid 开合动画仍工作——`LighterMesh.setLidOpen` 绕 lid.position(0,0.49,0) 旋转，铰链语义保持）。

- [ ] **Step 4: Commit** `git commit -am "feat(render): rebuild brass courier — rounded body, hinged lid, vented chimney, fuel window"`

---

## Task 5: 烟支建模重做

**Files:**
- Modify: `miniprogram/src/render/textures.ts`（+水松纸/烟纸纹理）
- Rewrite: `miniprogram/src/render/cigaretteMesh.ts`

- [ ] **Step 1: textures.ts 增加两段程序化贴图**：

```ts
// 水松纸（滤嘴包纸）：暖黄底 + 细密横微孔点纹；tint 由 spec.filterColor 调
export function makeCorkTexture(tint: string): THREE.Texture {
  const c = wx.createOffscreenCanvas({ type: '2d', width: 64, height: 64 } as any);
  const ctx = c.getContext('2d');
  ctx.fillStyle = tint; ctx.fillRect(0, 0, 64, 64);
  ctx.globalAlpha = 0.18;
  for (let i = 0; i < 260; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? '#fff' : '#000';
    ctx.fillRect(Math.random() * 64, Math.random() * 64, 1, 1);
  }
  const t = new THREE.CanvasTexture(c as any);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 1);
  return t;
}
// 卷烟纸：纸白 + 极淡横向罗纹
export function makePaperTexture(): THREE.Texture {
  const c = wx.createOffscreenCanvas({ type: '2d', width: 64, height: 64 } as any);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#E8DFC8'; ctx.fillRect(0, 0, 64, 64);
  ctx.globalAlpha = 0.10;
  for (let y = 0; y < 64; y += 3) { ctx.fillStyle = '#000'; ctx.fillRect(0, y, 64, 1); }
  const t = new THREE.CanvasTexture(c as any);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 6);
  return t;
}
```

- [ ] **Step 2: 重写 cigaretteMesh.ts 构造器**（update() 的缩短/灰环逻辑保留，仅材质与分段升级）：
  - 滤嘴：`CylinderGeometry(0.057, 0.057, filterLen, 20)` + `makeCorkTexture(spec.filterColor)` map；
  - 接装纸金圈：`CylinderGeometry(0.0565, 0.0565, 0.03, 20)` 于 `y = filterLen + 0.015`，`color 0xC9A24B, metalness 0.9, roughness 0.35`（配 env 后即是"烫金水线"）；
  - 烟纸：纸体贴 `makePaperTexture()`；
  - 燃锥：球改**锥台** `CylinderGeometry(0.058, 0.02, 0.07, 14)`（灰白纸缘包住红心），红心 emissive 材质保留内嵌小球；
  - 灰环材质改双色：`emissive` 无、`color 0xB9B4A8` + 顶部环用 `0xD8D2C4`（新灰白、旧灰深），保留随机微倾角。

- [ ] **Step 3: Verify**：截图 `05-cigarette.png`（SMOKE 阶段，有灰环时最佳——可用快进法：evaluate 里推进 director 或直接截 STRIKE 后状态）。验收：三段式可辨（滤嘴纹理/金圈/纸身）、燃锥是锥不是球。回归：`emberTipWorld()` 语义未动，侧流烟仍从锥尖发射。

- [ ] **Step 4: Commit** `git commit -am "feat(render): cigarette v2 — cork filter, gold band, paper texture, tapered ember"`

---

## Task 6: 烟雾体积感升级（圆点→烟团）

**Files:**
- Modify: `miniprogram/src/render/textures.ts`（+烟团贴图）
- Modify: `miniprogram/src/render/particleCore.ts`（粒子自转）
- Modify: `miniprogram/src/render/particles.ts`（调参）

- [ ] **Step 1: textures.ts 加烟团贴图**（有内部结构的"絮团"，替代纯径向渐变）：

```ts
// 烟团：3~4 个错位半透明模糊圆叠出絮状内部结构；sideStream/exhale 共用
export function makeSmokePuffTexture(): THREE.Texture {
  const c = wx.createOffscreenCanvas({ type: '2d', width: 128, height: 128 } as any);
  const ctx = c.getContext('2d');
  const blob = (x: number, y: number, r: number, a: number) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(255,255,255,${a})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill();
  };
  blob(64, 64, 60, 0.30); blob(46, 58, 34, 0.34); blob(80, 52, 30, 0.30); blob(62, 84, 28, 0.26);
  const tex = new THREE.CanvasTexture(c as any);
  return tex;
}
```

- [ ] **Step 2: particleCore.ts 粒子自转**。VERT 增加 `varying float vSeed;`（`vSeed = aSeed;`），FRAG 改为：

```glsl
uniform sampler2D uTex; uniform vec3 uColorA; uniform vec3 uColorB; uniform float uOpacity;
varying float vAge; varying float vSeed;
void main() {
  float ang = vSeed * 6.2831 + vAge * 1.6;           // 随机初始角 + 缓慢自转
  vec2 uv = gl_PointCoord - 0.5;
  float cs = cos(ang), sn = sin(ang);
  vec4 tex = texture2D(uTex, mat2(cs, -sn, sn, cs) * uv + 0.5);
  float fade = smoothstep(0.0, 0.15, vAge) * (1.0 - smoothstep(0.55, 1.0, vAge));
  vec3 col = mix(uColorA, uColorB, vAge);
  float a = tex.a * fade * uOpacity;
  if (a < 0.01) discard;
  gl_FragColor = vec4(col, a);
}
```

  `ParticleSystemConfig` 加可选 `tex?: THREE.Texture`，uniform `uTex` 取 `cfg.tex ?? sharedTex`（火焰/火星继续用软点，烟用絮团）。

- [ ] **Step 3: particles.ts 调参**（±40% 原则内）：`sideStream.opacity 0.28→0.34`、`scaleStart 4→3`（出生小、长成大，丝带感来自小出生+自转）；`exhale.opacity 0.4→0.5`、`scaleEnd 52→64`；两者 `tex: makeSmokePuffTexture()`（模块级懒共享，与柔光贴图同法挂到 disposeSharedSpriteTexture 一并释放）。

- [ ] **Step 4: Verify**：SMOKE 阶段按住吸气→松开，截图吐烟瞬间存 `06-smoke.png`。验收：烟团有可见内部絮结构与旋转差异，不再是均匀圆点；帧率目测无明显掉帧（粒子峰值预算 800 内）。

- [ ] **Step 5: Commit** `git commit -am "feat(render): smoke volume — structured puff sprite + per-particle spin"`

---

## Task 7: 仪式页 HUD 重做（WXML/WXSS 层）

**Files:**
- Rewrite: `miniprogram/pages/ritual/ritual.wxml`、`ritual.wxss`
- Modify: `miniprogram/pages/ritual/ritual.ts`（节流 HUD 数据同步）

- [ ] **Step 1: ritual.wxml 重写**（全部覆盖层 `pointer-events:none`，手势独占 canvas 不变）：

```xml
<view class="stage">
  <canvas type="webgl" id="gl" class="gl"
    bindtouchstart="onTouchStart" bindtouchmove="onTouchMove"
    bindtouchend="onTouchEnd" bindtouchcancel="onTouchEnd"></canvas>

  <view class="vignette"></view>

  <view class="hud-top">
    <view class="brand serif">借个火 · 深夜车内</view>
    <view class="phase serif">{{phaseLabel}}</view>
    <view class="scene-copy">{{metaText}}</view>
  </view>

  <view class="warn-vertical">吸 烟 有 害 健 康 · 虚 拟 演 绎</view>

  <view class="status" wx:if="{{smoking}}">
    <view class="bar"><view class="bar-fill" style="width:{{burnPct}}%"></view></view>
    <view class="status-row">
      <text>燃烧 {{burnPct}}%</text><text>第 {{puffs}} 口</text><text>烟灰 {{ashPct}}%</text>
    </view>
  </view>

  <view class="hud-bottom">
    <view class="hint">{{hint}}</view>
  </view>
</view>
```

- [ ] **Step 2: ritual.wxss 重写**（关键件）：

```css
.stage { width: 100vw; height: 100vh; position: relative; background: var(--bg); overflow: hidden; }
.gl { width: 100vw; height: 100vh; display: block; }
.vignette { position: absolute; inset: 0; pointer-events: none;
  background: radial-gradient(ellipse at 50% 42%, transparent 46%, rgba(0,0,0,.55) 100%); }
.hud-top { position: absolute; top: 96rpx; left: 0; right: 0; text-align: center; pointer-events: none; }
.brand { font-size: 24rpx; color: var(--ink-lo); letter-spacing: 6rpx; }
.phase { font-size: 56rpx; color: var(--ink-hi); letter-spacing: 12rpx; margin-top: 16rpx; }
.scene-copy { font-size: 24rpx; color: var(--ink-lo); margin-top: 12rpx; }
.warn-vertical { position: absolute; right: 24rpx; top: 200rpx; pointer-events: none;
  writing-mode: vertical-rl; font-size: 20rpx; color: var(--warn); letter-spacing: 8rpx; opacity: .8; }
.status { position: absolute; left: 60rpx; right: 60rpx; bottom: 220rpx; pointer-events: none; }
.bar { height: 4rpx; background: rgba(255,255,255,.12); border-radius: 2rpx; overflow: hidden; }
.bar-fill { height: 100%; background: linear-gradient(90deg, var(--fire), var(--gold)); transition: width .6s ease; }
.status-row { display: flex; justify-content: space-between; font-size: 22rpx; color: var(--ink-lo); margin-top: 10rpx; }
.hud-bottom { position: absolute; left: 0; right: 0; bottom: 80rpx; text-align: center; pointer-events: none; }
.hint { color: var(--gold); font-size: 28rpx; letter-spacing: 2rpx; white-space: pre-line; animation: breath 3s ease-in-out infinite; }
@keyframes breath { 0%,100% { opacity: .75; } 50% { opacity: 1; } }
```

- [ ] **Step 3: ritual.ts 加节流同步**。`data` 增加 `phaseLabel: ''`、`smoking: false`、`burnPct: 0`、`puffs: 0`、`ashPct: 0`；`onPhase` 里按映射设 `phaseLabel`（PICK 备火 / STRIKE 搓火 / LIGHT 点烟 / SMOKE 吸一口 / STUB 掐灭 / ARCHIVE 熄灯）；engine 循环内每 500ms 一次（`hudAcc` 累加 dt）`this.setData` 上述数值（`burnPct = Math.round(cig.burn*100)`、`ashPct` 同理由 `cig.ashSegments/spec.ashSegments`）。**严禁每帧 setData**。

- [ ] **Step 4: Verify**：截图两张——STRIKE 阶段（`07-hud-strike.png`）与 SMOKE 阶段（`07-hud-smoke.png`）。验收：品牌区/衬线大字/竖排警示/状态条齐备且不挡手势（全链脚本必须原样通过——HUD 全部 pointer-events:none 是硬约束）。

- [ ] **Step 5: Commit** `git commit -am "feat(ritual): cinematic HUD — brand header, burn bar, vertical warning, breathing hints"`

---

## Task 8: index 页重做（今晚的这根烟）

**Files:**
- Modify: `miniprogram/pages/index/index.json`（加 `"navigationStyle": "custom"`，注意是页面级配置不是 app.json）
- Rewrite: `miniprogram/pages/index/index.wxml`、`index.wxss`（ts 加 `statusBarH` 与 `filterColor` data：`filterColor` 取 `cigById(activeCigId).filterColor`，换烟后 setData 同步）

- [ ] **Step 1: 结构**（信息架构不变：年龄门/配额/选择/CTA，只是换了皮）：顶部状态行（今日配额数字·烟票·连忍，细字排开）→ Hero 产品卡（大标题"白桥"衬线 + CSS 拟物烟支横条：滤嘴色块+金圈+纸身，`spec.filterColor` 驱动）→ 选烟/取火两行卡 → 金描边 CTA"点上这一根" → 底部小字链接 + 健康警示。

- [ ] **Step 2: 拟物烟支（纯 WXSS，零图片）**：

```css
.cig-art { display: flex; align-items: center; height: 44rpx; margin: 24rpx auto; width: 70%; transform: rotate(-90deg); }
.cig-filter { width: 56rpx; height: 44rpx; border-radius: 6rpx 0 0 6rpx; background: {{filterColor}}; }
.cig-band { width: 8rpx; height: 44rpx; background: linear-gradient(180deg, #E8C87A, #B08A3E); }
.cig-paper { flex: 1; height: 40rpx; border-radius: 0 6rpx 6rpx 0;
  background: linear-gradient(90deg, #EFE6D0, #DCD2BA); box-shadow: inset 0 -8rpx 12rpx rgba(0,0,0,.12); }
```

- [ ] **Step 3: Verify**：截图 `08-index.png`。验收：无系统导航栏、状态行细字、hero 卡有产品感、CTA 金描边。年龄门弹出与确认流程回归正常。

- [ ] **Step 4: Commit** `git commit -am "feat(index): immersive product-card hero with CSS cigarette art"`

---

## Task 9: locker 陈列室重做

**Files:**
- Rewrite: `miniprogram/pages/locker/locker.wxml`、`locker.wxss`

- [ ] **Step 1: 结构**：头部（仓库·烟票）保留 → 分组标题"烟支 / 打火机"改为金线小节标 → 每件藏品一张陈列卡：左侧稀有度色条（common 灰/rare 烟青/epic 金，`catalog.rarity` 已有）+ 名称衬线 + blurb + 库存/状态细字；右侧操作按钮组沿用现有逻辑（使用中/选它/去搞票/再拿一个/加油，**绑定事件名一律不变**）。

- [ ] **Step 2: 稀有度 tokens**（加进 tokens.wxss）：

```css
.rarity-common { background: #4A4640; } .rarity-rare { background: #5A6A8A; } .rarity-epic { background: var(--gold); }
```

- [ ] **Step 3: Verify**：截图 `09-locker.png`。验收：陈列卡有收藏感、按钮文案与之前逐字一致、选烟/加油/换打火机操作回归正常（automator 或手动各点一次）。

- [ ] **Step 4: Commit** `git commit -am "feat(locker): display-room cards with rarity spine"`

---

## Task 10: ashtray 烟蒂时间线重做

**Files:**
- Rewrite: `miniprogram/pages/ashtray/ashtray.wxml`、`ashtray.wxss`

- [ ] **Step 1: 结构**：头部 → 左侧竖线时间线（`border-left: 1rpx solid var(--line)`），每个烟蒂一个节点：节点圆点（余烬色）+ 时间 + 场景名 + "第 N 口 · M 秒" + （未来）赠烟留言占位。空态文案保留。

- [ ] **Step 2: Verify**：截图 `10-ashtray.png`（先跑一次仪式链归档一条记录，保证有数据可截）。验收：时间线可读、有"墓志铭"气质。

- [ ] **Step 3: Commit** `git commit -am "feat(ashtray): butt-timeline with ember nodes"`

---

## Task 11: 终验收 + 回归

- [ ] **Step 1: 全链回归**：`node scripts/automator-ritual-chain.js` 一次通过，console 无 error、无 'lighter anchor missing' 告警。
- [ ] **Step 2: jest 全量**：`npx jest` 全绿（domain/game 未动，防误伤）。
- [ ] **Step 3: 包体检查**：`du -sh miniprogram --exclude=node_modules` 对照 P0 基线（全部程序化纹理，应几乎无增长；`three-platformize` 产物不变）。
- [ ] **Step 4: 视觉终审**：把 `docs/screenshots/ui-revamp/` 全部 before/after 交给 image-reader 逐张判读（竞品 smoke.jpg 一并对照），输出差距清单；未达标项回炉对应 Task。
- [ ] **Step 5: Commit** 截图与文档，`git commit -m "docs(ui): overhaul acceptance evidence"`。

---

## 验收闭环与工具说明

- **每任务截图**：automator `page.screenshot()` 不渲染 HUD 文字层（已知限制，见 playbook）——判 3D 画面用它即可；判 HUD 需用 wechatide Skills 的 `automation_viewport_action --action screenshot`（本机未装 wechatide，**替代方案**：DevTools 手动截图，或用户升级 DevTools 至 Nightly 2.02.2607032+ 后接入；HUD 的 WXML 结构可用 automator `page.$('.status')` 存在性断言兜底）。
- **3D 截图判读**：image-reader 子代理读本地 PNG（computer-use 在本环境不可用）。
- **自动化入口**（见 memory playbook）：`"D:/programming/微信web开发者工具/cli.bat" auto --project "D:/Zcode workspace/smoke-miniprogram/miniprogram" --auto-port 9420`（正斜杠），脚本 `scripts/automator-verify.js` / `automator-ritual-chain.js`。
- **真机预览**：渲染质感最终以真机为准（模拟器 WebGL1 与真机有差），每 2~3 个 Task 请用户真机预览一次。

## 风险与回退

| 风险 | 概率 | 回退 |
|---|---|---|
| three-platformize WebGL1 下 `scene.environment`/equirect 不生效 | 中 | Task 2 内置三级 fallback（材质 envMap → PMREM → 加强灯光），每级截图对比 |
| 透明壳排序错误（内胆被壳遮死） | 中 | shell `depthWrite:false` + `renderOrder` 已内置；仍错则改双层几何（壳只画外表面 `side: FrontSide`） |
| 粒子自转导致低端机掉帧 | 低 | gl_PointCoord 旋转是片元级，成本极低；预算峰值 800 粒不变 |
| HUD 挡手势 | 低 | 全覆盖层 `pointer-events:none` 为硬约束，回归脚本兜底 |
| 自定义导航栏安全区适配 | 低 | statusBarHeight 动态取，胶囊对齐留白 ±8rpx |
