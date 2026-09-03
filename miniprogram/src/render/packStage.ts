// 首页 3D 道具舞台：翻盖打开的烟盒——盒身四壁 + 内衬锡箔 + 盒内三支烟（滤嘴朝上错落）
// 整体斜放（偏航+侧倾）+ 待机慢摆；透明画布叠在 CSS 展示柜光晕上（不设 scene.background）
// 复用仪式页管线：roundedBox 倒角 / makeCorkTexture 水松纸（吃品牌滤嘴色）/ equirect env 金属反光
// 初始化失败由页面侧降级回 CSS 拟物（data.pack3d = false）
import * as THREE from 'three-platformize';
import { Engine } from './engine';
import { roundedBoxGeometry } from './geo';
import { makeCorkTexture } from './textures';
import { makeEnvTexture } from './env';
import { CigSpec } from '../domain/types';

// 品牌皮肤映射（域目录管玩法不管视觉；与 art.wxss 三变体同源取色）
interface PackSkin { body: string; band: string; emblem: string; emblemColor: string; nameColor: string }
const PACK_SKIN: Record<string, PackSkin> = {
  baiqiao: { body: '#C6B795', band: '#A8823C', emblem: 'bridge', emblemColor: '#B23A2E', nameColor: '#4A3420' },
  yehang: { body: '#1D2639', band: '#8A96B4', emblem: 'star', emblemColor: '#EDF1FA', nameColor: '#D8DEEA' },
  yuanshan: { body: '#1B2F23', band: '#9A7B3C', emblem: 'mountain', emblemColor: '#D4B06A', nameColor: '#D4B06A' },
};
function skinOf(id: string): PackSkin { return PACK_SKIN[id] || PACK_SKIN.baiqiao; }

// 盒面印刷贴图：底色渐变 + 烫金箔线 + 徽记 + 腰封盒名 + 透明纸斜高光（256×286 对应前脸比例）
function makePackFaceTexture(spec: CigSpec, skin: PackSkin): THREE.Texture {
  const c = wx.createOffscreenCanvas({ type: '2d', width: 256, height: 286 } as any);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 286);
  g.addColorStop(0, skin.body);
  g.addColorStop(1, skin.body);
  ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 286);
  ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fillRect(0, 0, 256, 42);   // 上部受光
  ctx.fillStyle = 'rgba(0,0,0,0.10)'; ctx.fillRect(0, 240, 256, 46);       // 下部沉暗
  ctx.fillStyle = skin.band; ctx.fillRect(30, 20, 196, 3);                 // 盖缝下烫金箔线
  drawEmblem(ctx, skin, 128, 102);
  ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.fillRect(0, 212, 256, 74);       // 腰封带
  drawSpacedName(ctx, spec.name, skin.nameColor, 128, 252);
  const sheen = ctx.createLinearGradient(0, 0, 256, 286);                  // 透明纸斜高光
  sheen.addColorStop(0.42, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0.10)');
  sheen.addColorStop(0.58, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen; ctx.fillRect(0, 0, 256, 286);
  return new THREE.CanvasTexture(c as any);
}

// 徽记三变体（桥拱/五角星/山形），与 CSS 版徽记同构
function drawEmblem(ctx: any, skin: PackSkin, cx: number, cy: number) {
  ctx.fillStyle = skin.emblemColor;
  ctx.strokeStyle = skin.emblemColor;
  if (skin.emblem === 'bridge') {
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(cx, cy + 16, 34, Math.PI, 0, false);
    ctx.stroke();
    ctx.fillRect(cx - 40, cy + 14, 80, 6);   // 桥面
  } else if (skin.emblem === 'star') {
    ctx.shadowColor = skin.emblemColor;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const ang = -Math.PI / 2 + (i * Math.PI) / 5;
      const rad = i % 2 === 0 ? 30 : 13;
      const px = cx + Math.cos(ang) * rad;
      const py = cy + Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
  } else {
    ctx.beginPath();                          // 山形：等腰三角
    ctx.moveTo(cx - 32, cy + 22);
    ctx.lineTo(cx + 32, cy + 22);
    ctx.lineTo(cx, cy - 30);
    ctx.closePath();
    ctx.fill();
  }
}

// 盒名逐字绘制带字距（offscreen canvas 无 letterSpacing，手动排）
function drawSpacedName(ctx: any, name: string, color: string, cx: number, cy: number) {
  ctx.font = 'bold 46px sans-serif';
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const gap = 16;
  const ws: number[] = [];
  let total = 0;
  for (let i = 0; i < name.length; i++) {
    const w = ctx.measureText(name[i]).width;
    ws.push(w);
    total += w;
  }
  total += gap * (name.length - 1);
  let x = cx - total / 2;
  for (let i = 0; i < name.length; i++) {
    ctx.fillText(name[i], x, cy);
    x += ws[i] + gap;
  }
}

export function acquireCanvas(page: any, selector: string): Promise<{ node: any; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    wx.createSelectorQuery().in(page)
      .select(selector).fields({ node: true, size: true })
      .exec((res: any) => {
        const r = res && res[0];
        if (r && r.node) resolve({ node: r.node, width: r.width, height: r.height });
        else reject(new Error('no webgl canvas: ' + JSON.stringify(res)));
      });
  });
}

// 落地接地晕贴图：中心暗接触影 + 外圈冷白光池（暗底上靠冷白边"托"住盒底，透明画布直接合成）
function makeGroundShadowTexture(): THREE.Texture {
  const c = wx.createOffscreenCanvas({ type: '2d', width: 128, height: 128 } as any);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(0,0,0,0.55)');
  g.addColorStop(0.42, 'rgba(0,0,0,0.20)');
  g.addColorStop(0.72, 'rgba(200,220,255,0.12)');
  g.addColorStop(1, 'rgba(200,220,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c as any);
}

export class PackStage {
  engine: Engine;
  group: THREE.Group;                 // 未初始化前为空组（构造即建）
  frames: number;                     // 诊断：渲染帧计数（页面 debugPack3d 读取）
  sizeW: number;
  sizeH: number;
  private envTex: THREE.Texture;
  private faceTex: THREE.Texture | null;
  private corkTex: THREE.Texture | null;
  private shadowTex: THREE.Texture | null;
  private specId: string;

  constructor(canvasNode: any, width: number, height: number, spec: CigSpec) {
    this.group = new THREE.Group();
    this.frames = 0;
    this.sizeW = width;
    this.sizeH = height;
    this.faceTex = null;
    this.corkTex = null;
    this.shadowTex = null;
    this.specId = '';
    this.engine = new Engine(canvasNode, width, height, 3);   // 小画布 DPR 上探 3：道具特写不吃糊
    // 透明画布：显式清成全透明黑（wx webgl 上下文对 alpha 属性支持不稳，必须显式压 clearAlpha）
    this.engine.renderer.setClearColor(0x000000, 0);
    // sRGB 输出管线：贴图标 sRGB、颜色转线性，出口编码回 sRGB——亮部不再线性发白发灰
    this.engine.renderer.outputEncoding = (THREE as any).sRGBEncoding;
    // 取景：略俯视看进盒口，视线目标压向盒身（pack 整体居中、盒底与接地晕完整入画不裁边）
    this.engine.camera.position.set(0, 0.62, 1.5);
    this.engine.camera.lookAt(0, -0.13, 0);
    // 透明场景（无 background）+ 中性冷调光（用户定调：不打暖光）+ 冷调 env 反光
    // 光强压在饱和以下，保住盒身底色的"色"（过曝即读作白盒）
    this.envTex = makeEnvTexture(true);
    this.engine.scene.environment = this.envTex;
    this.engine.scene.add(new THREE.HemisphereLight(0x9aa4c0, 0x2c2c30, 0.6));
    const key = new THREE.PointLight(0xffffff, 1.0, 10);
    key.position.set(1.4, 1.15, 2.4);
    const rim = new THREE.DirectionalLight(0x7a92c8, 0.9);
    rim.position.set(-1.5, 2.0, -2.0);
    this.engine.scene.add(key, rim);
    this.setSpec(spec);
  }

  /** 换烟规格（仓库切换后 onShow 同步）：同 id 跳过，异 id 重建并释放旧贴图 */
  setSpec(spec: CigSpec) {
    if (this.specId === spec.id) return;
    this.specId = spec.id;
    while (this.group.children.length) this.group.remove(this.group.children[0]);
    if (this.faceTex) this.faceTex.dispose();
    if (this.corkTex) this.corkTex.dispose();
    if (this.shadowTex) this.shadowTex.dispose();
    this.buildPack(spec);
    this.engine.scene.add(this.group);
  }

  /** 翻盖烟盒：四壁+底+锡箔内衬+铰链后盖+盒内三支烟（中后高、前两支低的真实错落） */
  private buildPack(spec: CigSpec) {
    const skin = skinOf(spec.id);
    const W = 0.60, D = 0.26, t = 0.032, bodyH = 0.66, lidH = 0.24, r = 0.01;
    this.faceTex = makePackFaceTexture(spec, skin);
    this.corkTex = makeCorkTexture(spec.filterColor);
    this.faceTex.encoding = (THREE as any).sRGBEncoding;      // canvas 贴图本是 sRGB，标对解码
    this.corkTex.encoding = (THREE as any).sRGBEncoding;
    const bodyCol = new THREE.Color(skin.body).convertSRGBToLinear();
    const bodyMat = new THREE.MeshStandardMaterial({ color: bodyCol, roughness: 0.52, metalness: 0.05, envMapIntensity: 0.75 });
    const lidMat = new THREE.MeshStandardMaterial({
      color: bodyCol.clone().lerp(new THREE.Color('#ffffff').convertSRGBToLinear(), 0.06),
      roughness: 0.52, metalness: 0.05, envMapIntensity: 0.75,
    });
    const faceMat = new THREE.MeshStandardMaterial({ map: this.faceTex, roughness: 0.5, metalness: 0.05, envMapIntensity: 0.75 });
    const foilMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0xC9CDD6).convertSRGBToLinear(), metalness: 0.85, roughness: 0.32, envMapIntensity: 0.9,
    });

    // 盒身四壁 + 底（开口硬盒）
    const front = new THREE.Mesh(roundedBoxGeometry(W, bodyH, t, r), bodyMat);
    front.position.set(0, -bodyH / 2, D / 2 - t / 2);
    const back = new THREE.Mesh(roundedBoxGeometry(W, bodyH, t, r), bodyMat);
    back.position.set(0, -bodyH / 2, -(D / 2 - t / 2));
    const left = new THREE.Mesh(roundedBoxGeometry(t, bodyH, D - 2 * t, r), bodyMat);
    left.position.set(-(W / 2 - t / 2), -bodyH / 2, 0);
    const right = new THREE.Mesh(roundedBoxGeometry(t, bodyH, D - 2 * t, r), bodyMat);
    right.position.set(W / 2 - t / 2, -bodyH / 2, 0);
    const bottom = new THREE.Mesh(roundedBoxGeometry(W - 2 * t, t, D - 2 * t, 0.005), bodyMat);
    bottom.position.set(0, -(bodyH - t / 2), 0);
    // 品牌印刷面：贴片盖在墙外避让 Extrude UV（留边像真实印刷留白）
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.58), faceMat);
    face.position.set(0, -bodyH / 2, D / 2 + 0.0015);
    // 锡箔内衬：顶面略低于盒口，烟支"穿箔"而出（与真实开盒一致）
    const liner = new THREE.Mesh(roundedBoxGeometry(W - 2 * t - 0.012, 0.42, D - 2 * t - 0.012, 0.008), foilMat);
    liner.position.set(0, -0.27, 0);
    this.group.add(front, back, left, right, bottom, face, liner);

    // 落地软阴影：透明面片平铺盒底（scene.add 于 group 内，随摆动同步；depthWrite 关避免与盒底排序冲突）
    // 平面纵深厚收窄：近端不探出取景下缘
    const shadowTex = makeGroundShadowTexture();
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 0.6),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(0, -(bodyH + 0.012), -0.03);
    this.shadowTex = shadowTex;
    this.group.add(shadow);

    // 翻盖：挖空薄壳（四壁 + 外顶面 + 盖内锡箔顶衬），绕盒背顶缘铰链后仰
    // 盖高 0.24 < 盒横截面深 0.26（用户定调：盖高不得超过横截面矩形的高）
    // 盖总厚收窄：外扩量 +0.004、壁厚 0.026（用户定调：略薄于盒身）
    // 壁体下延 0.02：倒角圆边埋进盒背顶缘体内，铰链缝视觉无缝
    const lidGroup = new THREE.Group();
    lidGroup.position.set(0, 0, -D / 2);
    const W2 = W + 0.014, H2 = lidH, D2 = D + 0.004, tw = 0.026;
    const lidBack = new THREE.Mesh(roundedBoxGeometry(W2, H2 + 0.02, tw, r), lidMat);
    lidBack.position.set(0, H2 / 2 - 0.01, tw / 2);
    const lidFront = new THREE.Mesh(roundedBoxGeometry(W2, H2 + 0.02, tw, r), lidMat);
    lidFront.position.set(0, H2 / 2 - 0.01, D2 - tw / 2);
    const lidL = new THREE.Mesh(roundedBoxGeometry(tw, H2 + 0.02, D2 - 2 * tw, 0.006), lidMat);
    lidL.position.set(-(W2 / 2 - tw / 2), H2 / 2 - 0.01, D2 / 2);
    const lidR = new THREE.Mesh(roundedBoxGeometry(tw, H2 + 0.02, D2 - 2 * tw, 0.006), lidMat);
    lidR.position.set(W2 / 2 - tw / 2, H2 / 2 - 0.01, D2 / 2);
    const lidTop = new THREE.Mesh(roundedBoxGeometry(W2, tw, D2, 0.005), lidMat);
    lidTop.position.set(0, H2 - tw / 2, D2 / 2);
    // 盖内锡箔顶衬：后仰打开时从盖口望进去的银箔面
    const lidFoil = new THREE.Mesh(new THREE.BoxGeometry(W2 - 0.055, 0.008, D2 - 0.055), foilMat);
    lidFoil.position.set(0, H2 - tw - 0.006, D2 / 2);
    lidGroup.add(lidBack, lidFront, lidL, lidR, lidTop, lidFoil);
    // 后仰约 82°（-1.43rad，加大后仍不过水平线）：铰链钉在盒背顶缘不动，盖子从铰链线向后仰开、盖口朝上；
    // 翻过水平线（>90°）盖子会坠到盒身背后被遮挡，看起来就像铰链悬空
    lidGroup.rotation.x = -1.43;
    this.group.add(lidGroup);

    // 盒内烟支：滤嘴朝上（水松纸贴图吃品牌滤嘴色），中后一支高、前两支低错落
    const cigGeo = new THREE.CylinderGeometry(0.033, 0.033, 0.36, 16);
    const corkMat = new THREE.MeshStandardMaterial({ map: this.corkTex, roughness: 0.88, envMapIntensity: 0.5 });
    const tops = [
      { x: 0, z: -0.05, top: 0.20, rx: 0.02, rz: -0.02 },
      { x: -0.145, z: 0.035, top: 0.145, rx: -0.03, rz: 0.02 },
      { x: 0.145, z: 0.035, top: 0.14, rx: 0.02, rz: 0.03 },
    ];
    for (let i = 0; i < tops.length; i++) {
      const cf = tops[i];
      const cig = new THREE.Mesh(cigGeo, corkMat);
      cig.position.set(cf.x, cf.top - 0.17, cf.z);
      cig.rotation.x = cf.rx;
      cig.rotation.z = cf.rz;
      this.group.add(cig);
    }

    // 斜放构图：偏航露侧棱，侧倾走"随手一放"的姿态（待机摆动围绕此基准）
    this.group.rotation.set(0, 0.52, -0.10);
  }

  /** 待机慢摆：基准姿态附近小幅偏航/侧倾呼吸 */
  start() {
    this.engine.start((_dt, t) => {
      this.frames += 1;
      this.group.rotation.y = 0.52 + Math.sin(t / 2300) * 0.055;
      this.group.rotation.z = -0.10 + Math.sin(t / 3100) * 0.012;
    });
  }

  pause() { this.engine.stop(); }

  dispose() {
    this.pause();
    if (this.faceTex) this.faceTex.dispose();
    if (this.corkTex) this.corkTex.dispose();
    if (this.shadowTex) this.shadowTex.dispose();
    this.envTex.dispose();
    // 仪式页 dispose 后 $window 为 null，此处兜底占位防 renderer.dispose 内部取消帧时炸空引用
    if (!(THREE as any).$window) {
      (THREE as any).$window = {
        requestAnimationFrame: function () { return 0; },
        cancelAnimationFrame: function () {},
        AudioContext: function () {},
      };
    }
    this.engine.dispose();
  }
}
