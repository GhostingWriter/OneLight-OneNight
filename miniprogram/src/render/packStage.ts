// 首页 3D 道具舞台 V3：不是“剩三支的普通烟盒”，而是专门容纳三支的夜间仪式盒。
// 视觉目标：高、窄、薄、利；结构/材质/光线负责高级感，正面印刷主动退后。
import * as THREE from 'three-platformize';
import { Engine } from './engine';
import { roundedBoxGeometry } from './geo';
import { makeCorkTexture, makePaperTexture } from './textures';
import { makeEnvTexture } from './env';
import { CigSpec } from '../domain/types';

interface PackSkin { body: string; accent: string; emblem: string; mark: string; text: string; tray: string }
const PACK_SKIN: Record<string, PackSkin> = {
  baiqiao: { body: '#D7CEBC', accent: '#9C8355', emblem: 'bridge', mark: '#725F44', text: '#625442', tray: '#BDB29D' },
  yehang: { body: '#202A3B', accent: '#7F8EAB', emblem: 'star', mark: '#B9C4D6', text: '#D1D8E3', tray: '#303A4B' },
  yuanshan: { body: '#243327', accent: '#8C7950', emblem: 'mountain', mark: '#B9A778', text: '#C5B78D', tray: '#344238' },
};
function skinOf(id: string): PackSkin { return PACK_SKIN[id] || PACK_SKIN.baiqiao; }

function spacedText(ctx: any, text: string, cx: number, y: number, gap: number) {
  const widths: number[] = [];
  let total = 0;
  for (let i = 0; i < text.length; i++) { const w = ctx.measureText(text[i]).width; widths.push(w); total += w; }
  total += Math.max(0, text.length - 1) * gap;
  let x = cx - total / 2;
  ctx.textAlign = 'left';
  for (let i = 0; i < text.length; i++) { ctx.fillText(text[i], x, y); x += widths[i] + gap; }
}

function drawQuietEmblem(ctx: any, skin: PackSkin, cx: number, cy: number) {
  ctx.strokeStyle = skin.mark; ctx.fillStyle = skin.mark; ctx.lineWidth = 3;
  if (skin.emblem === 'bridge') {
    ctx.beginPath(); ctx.arc(cx, cy + 7, 19, Math.PI, 0, false); ctx.stroke();
    ctx.fillRect(cx - 22, cy + 6, 44, 2);
  } else if (skin.emblem === 'star') {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 === 0 ? 15 : 6;
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      if (!i) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath(); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.moveTo(cx - 20, cy + 12); ctx.lineTo(cx, cy - 16); ctx.lineTo(cx + 20, cy + 12); ctx.stroke();
  }
}

// V3 正面：去掉腰封、重徽章和装饰线，只留同色系微标、名称与极小品牌句。
function makePackFaceTexture(spec: CigSpec, skin: PackSkin): THREE.Texture {
  const c = wx.createOffscreenCanvas({ type: '2d', width: 512, height: 512 } as any);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, skin.body); g.addColorStop(1, skin.body);
  ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 512);
  const light = ctx.createLinearGradient(0, 0, 512, 0);
  light.addColorStop(0, 'rgba(255,255,255,0.025)');
  light.addColorStop(.52, 'rgba(255,255,255,0.07)');
  light.addColorStop(1, 'rgba(0,0,0,0.05)');
  ctx.fillStyle = light; ctx.fillRect(0, 0, 512, 512);
  drawQuietEmblem(ctx, skin, 256, 176);
  ctx.fillStyle = skin.text; ctx.font = '42px serif'; ctx.textBaseline = 'middle';
  spacedText(ctx, spec.name, 256, 284, 18);
  ctx.globalAlpha = .62; ctx.font = '13px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('ONE LIGHT · ONE NIGHT', 256, 344);
  ctx.globalAlpha = 1;
  return new THREE.CanvasTexture(c as any);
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

function makeGroundShadowTexture(): THREE.Texture {
  const c = wx.createOffscreenCanvas({ type: '2d', width: 128, height: 128 } as any);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(0,0,0,0.52)');
  g.addColorStop(.48, 'rgba(0,0,0,0.20)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c as any);
}

export class PackStage {
  engine: Engine;
  group: THREE.Group;
  frames: number;
  sizeW: number;
  sizeH: number;
  private envTex: THREE.Texture;
  private faceTex: THREE.Texture | null;
  private corkTex: THREE.Texture | null;
  private paperTex: THREE.Texture | null;
  private shadowTex: THREE.Texture | null;
  private maxAniso: number;
  private specId: string;

  constructor(canvasNode: any, width: number, height: number, spec: CigSpec) {
    this.group = new THREE.Group();
    this.frames = 0; this.sizeW = width; this.sizeH = height;
    this.faceTex = null; this.corkTex = null; this.paperTex = null; this.shadowTex = null;
    this.maxAniso = 1; this.specId = '';
    this.engine = new Engine(canvasNode, width, height, 3);
    this.engine.renderer.setClearColor(0x000000, 0);
    this.maxAniso = this.engine.setupQualityPipeline(1.08);
    this.engine.renderer.setSize(width * 2, height * 2, false);
    this.engine.camera.position.set(0, .72, 1.52);
    this.engine.camera.lookAt(0, -.16, 0);
    this.envTex = makeEnvTexture(true);
    this.engine.scene.environment = this.envTex;
    this.engine.scene.add(new THREE.HemisphereLight(0xb8b1a5, 0x292724, .48));
    const key = new THREE.PointLight(0xfff8ec, .92, 10); key.position.set(1.35, 1.28, 2.35);
    const rim = new THREE.DirectionalLight(0x98a5bb, .20); rim.position.set(-1.5, 2.0, -2.0);
    this.engine.scene.add(key, rim);
    this.setSpec(spec);
  }

  setSpec(spec: CigSpec) {
    if (this.specId === spec.id) return;
    this.specId = spec.id;
    while (this.group.children.length) this.group.remove(this.group.children[0]);
    if (this.faceTex) this.faceTex.dispose();
    if (this.corkTex) this.corkTex.dispose();
    if (this.paperTex) this.paperTex.dispose();
    if (this.shadowTex) this.shadowTex.dispose();
    this.buildPack(spec);
    this.engine.scene.add(this.group);
  }

  /** 三支专用仪式盒：薄壳 + 浅内托 + 三个明确槽位。 */
  private buildPack(spec: CigSpec) {
    const skin = skinOf(spec.id);
    const W = .55, D = .235, t = .014, bodyH = .78, lidH = .21, r = .005;
    this.faceTex = makePackFaceTexture(spec, skin);
    this.corkTex = makeCorkTexture(spec.filterColor, 128);
    this.paperTex = makePaperTexture();
    this.faceTex.encoding = (THREE as any).sRGBEncoding;
    this.corkTex.encoding = (THREE as any).sRGBEncoding;
    this.paperTex.encoding = (THREE as any).sRGBEncoding;
    this.faceTex.anisotropy = this.maxAniso; this.corkTex.anisotropy = this.maxAniso; this.paperTex.anisotropy = this.maxAniso;

    const bodyCol = new THREE.Color(skin.body).convertSRGBToLinear();
    const trayCol = new THREE.Color(skin.tray).convertSRGBToLinear();
    const bodyMat = new THREE.MeshStandardMaterial({ color: bodyCol, roughness: .61, metalness: .02, envMapIntensity: .44 });
    const lidMat = new THREE.MeshStandardMaterial({ color: bodyCol, roughness: .63, metalness: .02, envMapIntensity: .42 });
    const faceMat = new THREE.MeshStandardMaterial({ map: this.faceTex, roughness: .58, metalness: .02, envMapIntensity: .48 });
    const trayMat = new THREE.MeshStandardMaterial({ color: trayCol, roughness: .76, metalness: .01, envMapIntensity: .30 });
    const grooveMat = new THREE.MeshStandardMaterial({ color: trayCol.clone().multiplyScalar(.72), roughness: .90, metalness: 0 });

    // 薄壳盒身。
    const front = new THREE.Mesh(roundedBoxGeometry(W, bodyH, t, r), bodyMat); front.position.set(0, -bodyH / 2, D / 2 - t / 2);
    const back = new THREE.Mesh(roundedBoxGeometry(W, bodyH, t, r), bodyMat); back.position.set(0, -bodyH / 2, -(D / 2 - t / 2));
    const left = new THREE.Mesh(roundedBoxGeometry(t, bodyH, D - 2 * t, r), bodyMat); left.position.set(-(W / 2 - t / 2), -bodyH / 2, 0);
    const right = new THREE.Mesh(roundedBoxGeometry(t, bodyH, D - 2 * t, r), bodyMat); right.position.set(W / 2 - t / 2, -bodyH / 2, 0);
    const bottom = new THREE.Mesh(roundedBoxGeometry(W - 2 * t, t, D - 2 * t, .003), bodyMat); bottom.position.set(0, -(bodyH - t / 2), 0);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(.50, .70), faceMat); face.position.set(0, -bodyH / 2, D / 2 + .0012);
    this.group.add(front, back, left, right, bottom, face);

    // 内托只有浅浅一层，不再用“0.42 高的实体锡箔块”填满盒腔。
    const tray = new THREE.Mesh(roundedBoxGeometry(W - .045, .065, D - .040, .006), trayMat);
    tray.position.set(0, -.135, -.002);
    this.group.add(tray);
    const slotXs = [-.145, 0, .145];
    for (let i = 0; i < slotXs.length; i++) {
      const socket = new THREE.Mesh(new THREE.CylinderGeometry(.050, .050, .008, 32), grooveMat);
      socket.position.set(slotXs[i], -.099, .012);
      this.group.add(socket);
    }

    // 接地影只负责重量，不再带冷白光池。
    const shadowTex = makeGroundShadowTexture();
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.00, .44), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.set(0, -(bodyH + .010), -.025);
    this.shadowTex = shadowTex; this.group.add(shadow);

    // 薄盖：壁厚与盒身接近，避免塑料收纳盒感。
    const lidGroup = new THREE.Group();
    lidGroup.position.set(0, 0, -D / 2);
    const W2 = W + .008, H2 = lidH, D2 = D + .006, tw = .012;
    const lidBack = new THREE.Mesh(roundedBoxGeometry(W2, H2 + .012, tw, r), lidMat); lidBack.position.set(0, H2 / 2 - .006, tw / 2);
    const lidFront = new THREE.Mesh(roundedBoxGeometry(W2, H2 + .012, tw, r), lidMat); lidFront.position.set(0, H2 / 2 - .006, D2 - tw / 2);
    const lidL = new THREE.Mesh(roundedBoxGeometry(tw, H2 + .012, D2 - 2 * tw, .004), lidMat); lidL.position.set(-(W2 / 2 - tw / 2), H2 / 2 - .006, D2 / 2);
    const lidR = new THREE.Mesh(roundedBoxGeometry(tw, H2 + .012, D2 - 2 * tw, .004), lidMat); lidR.position.set(W2 / 2 - tw / 2, H2 / 2 - .006, D2 / 2);
    const lidTop = new THREE.Mesh(roundedBoxGeometry(W2, tw, D2, .003), lidMat); lidTop.position.set(0, H2 - tw / 2, D2 / 2);
    const lidInset = new THREE.Mesh(new THREE.BoxGeometry(W2 - .036, .005, D2 - .036), trayMat); lidInset.position.set(0, H2 - tw - .004, D2 / 2);
    lidGroup.add(lidBack, lidFront, lidL, lidR, lidTop, lidInset);
    lidGroup.rotation.x = -1.34;
    this.group.add(lidGroup);

    // 三支烟是“配置”，不是“剩余量”：严格等距，只有中间一支略高 0.018。
    const corkMat = new THREE.MeshStandardMaterial({ map: this.corkTex, roughness: .78, envMapIntensity: .38 });
    const paperMat = new THREE.MeshStandardMaterial({ map: this.paperTex, roughness: .64, envMapIntensity: .36 });
    const bandMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(skin.accent).convertSRGBToLinear(), metalness: .55, roughness: .42, envMapIntensity: .62 });
    const FILTER = .135, PAPER_VISIBLE = .105, BAND = .009;
    const baseY = -.088;
    for (let i = 0; i < slotXs.length; i++) {
      const lift = i === 1 ? .018 : 0;
      const g = new THREE.Group();
      const paper = new THREE.Mesh(new THREE.CylinderGeometry(.034, .034, PAPER_VISIBLE, 24), paperMat);
      paper.position.y = PAPER_VISIBLE / 2;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(.0345, .0345, BAND, 24), bandMat);
      band.position.y = PAPER_VISIBLE + BAND / 2;
      const cork = new THREE.Mesh(new THREE.CylinderGeometry(.034, .034, FILTER, 24), corkMat);
      cork.position.y = PAPER_VISIBLE + BAND + FILTER / 2;
      g.add(paper, band, cork);
      g.position.set(slotXs[i], baseY + lift, .012);
      // 只有极小的真实装配误差，不做“剩烟随手插”的大角度错落。
      g.rotation.z = (i - 1) * .008;
      this.group.add(g);
    }

    // 展示姿态从“随手一放”改成更稳定的器物陈列：轻偏航、极小侧倾。
    this.group.rotation.set(0, .45, -.055);
    this.group.scale.setScalar(1.0);
    this.group.position.y = .07;
  }

  start() {
    this.engine.start((_dt, t) => {
      this.frames += 1;
      // V3 待机幅度收窄：更像有重量的静物，不像可旋转游戏道具。
      this.group.rotation.y = .45 + Math.sin(t / 3000) * .026;
      this.group.rotation.z = -.055 + Math.sin(t / 4200) * .006;
    });
  }

  pause() { this.engine.stop(); }

  dispose() {
    this.pause();
    if (this.faceTex) this.faceTex.dispose();
    if (this.corkTex) this.corkTex.dispose();
    if (this.paperTex) this.paperTex.dispose();
    if (this.shadowTex) this.shadowTex.dispose();
    this.envTex.dispose();
    if (!(THREE as any).$window) {
      (THREE as any).$window = { requestAnimationFrame: function () { return 0; }, cancelAnimationFrame: function () {}, AudioContext: function () {} };
    }
    this.engine.dispose();
  }
}
