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
  // CanvasTexture 构造器已置 needsUpdate，无需重复设置
  const tex = new THREE.CanvasTexture(c as any);
  return tex;
}

// 火焰焰芯贴图（128px 高清）：亮核紧凑、边缘快速衰减——普通柔光贴图放大后是糊团，
// 用户反馈"火焰做清晰一点、分辨率太低"的根因即 64px 柔光被拉到大尺寸
export function makeFlameCoreTexture(): THREE.Texture {
  const c = wx.createOffscreenCanvas({ type: '2d', width: 128, height: 128 } as any);
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.18, 'rgba(255,244,214,0.92)');
  grad.addColorStop(0.38, 'rgba(255,196,110,0.42)');
  grad.addColorStop(0.62, 'rgba(255,140,50,0.12)');
  grad.addColorStop(1, 'rgba(255,120,40,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c as any);
}

// 水松纸（滤嘴包纸）：tint 底 + 细密微孔点纹；repeat 横向 3 圈
// size 可传 128 换高清版（首页道具特写用），仪式页默认 64 不变
export function makeCorkTexture(tint: string, size?: number): THREE.Texture {
  const s = size || 64;
  const c = wx.createOffscreenCanvas({ type: '2d', width: s, height: s } as any);
  const ctx = c.getContext('2d');
  if (s > 64) {
    ctx.scale(s / 64, s / 64);   // 高清版按原 64 坐标系绘制，斑点密度×(s/64)²
    ctx.fillStyle = tint; ctx.fillRect(0, 0, 64, 64);
    ctx.globalAlpha = 0.18;
    for (let i = 0; i < 260 * (s / 64) * (s / 64); i++) {
      ctx.fillStyle = Math.random() > 0.5 ? '#fff' : '#000';
      ctx.fillRect(Math.random() * 64, Math.random() * 64, 1, 1);
    }
  } else {
    ctx.fillStyle = tint; ctx.fillRect(0, 0, 64, 64);
    ctx.globalAlpha = 0.18;
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? '#fff' : '#000';
      ctx.fillRect(Math.random() * 64, Math.random() * 64, 1, 1);
    }
  }
  const t = new THREE.CanvasTexture(c as any);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 1);
  return t;
}

// 烟团：多个错位半透明模糊圆叠出絮状内部结构（sideStream/exhale 共用）。
// 最外圈先铺一层大半径极淡晕边：粒子在 max 点尺寸时圆盘外缘软过渡，不读作"实心圆"
export function makeSmokePuffTexture(): THREE.Texture {
  const c = wx.createOffscreenCanvas({ type: '2d', width: 128, height: 128 } as any);
  const ctx = c.getContext('2d');
  const blob = (x: number, y: number, r: number, a: number) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(255,255,255,${a})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill();
  };
  blob(64, 64, 63, 0.14);   // 外晕边：盖住内部絮团的硬边缘
  blob(64, 64, 60, 0.30); blob(46, 58, 34, 0.34); blob(80, 52, 30, 0.30); blob(62, 84, 28, 0.26);
  const tex = new THREE.CanvasTexture(c as any);
  return tex;
}

// 卷烟纸：所有烟支统一纯白纸身（差异化留给滤嘴色，用户定调）+ 极淡横向罗纹
// size 可传 256 换高清版（首页道具特写用），仪式页默认 64 不变
export function makePaperTexture(size?: number): THREE.Texture {
  const s = size || 64;
  const c = wx.createOffscreenCanvas({ type: '2d', width: s, height: s } as any);
  const ctx = c.getContext('2d');
  ctx.scale(s / 64, s / 64);
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, 64, 64);
  ctx.globalAlpha = s > 64 ? 0.06 : 0.10;   // 高清版罗纹更淡：避免小圆柱上出摩尔纹
  for (let y = 0; y < 64; y += 3) { ctx.fillStyle = '#000'; ctx.fillRect(0, y, 64, 1); }
  const t = new THREE.CanvasTexture(c as any);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 6);
  return t;
}

// 龟裂烟灰：亮灰底（暖光下也要读作"灰"而非烟身同色）+ 深色裂纹线 + 亮灰斑块，roughness 1 用
export function makeCrackedAshTexture(): THREE.Texture {
  const c = wx.createOffscreenCanvas({ type: '2d', width: 64, height: 64 } as any);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#D6D2C8'; ctx.fillRect(0, 0, 64, 64);
  ctx.globalAlpha = 0.35;
  for (let i = 0; i < 30; i++) {   // 亮灰斑块
    ctx.fillStyle = Math.random() > 0.5 ? '#ECE8DE' : '#B4B0A6';
    ctx.beginPath(); ctx.arc(Math.random() * 64, Math.random() * 64, 1 + Math.random() * 4, 0, 6.283); ctx.fill();
  }
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = '#6E6A62'; ctx.lineWidth = 1;
  for (let i = 0; i < 9; i++) {    // 龟裂纹：随机游走折线
    ctx.beginPath();
    let x = Math.random() * 64, y = Math.random() * 64;
    ctx.moveTo(x, y);
    for (let j = 0; j < 5; j++) { x += (Math.random() - 0.5) * 14; y += (Math.random() - 0.5) * 14; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c as any);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 1);
  // 灰帽下缘被火光烘暖的纵向渐变（flipY：canvas 底=圆柱底）：软分界——火光漫入灰帽、向上渐隐回灰
  const warm = ctx.createLinearGradient(0, 64, 0, 26);
  warm.addColorStop(0, 'rgba(255,110,20,0.60)');
  warm.addColorStop(0.55, 'rgba(255,110,20,0.22)');
  warm.addColorStop(1, 'rgba(255,110,20,0)');
  ctx.globalAlpha = 1;
  ctx.fillStyle = warm; ctx.fillRect(0, 26, 64, 38);
  t.needsUpdate = true;
  return t;
}

// 红黑阴燃层贴图：底部干纸棕（与光滑过渡带同色衔接，边界无缝）向上渐入暗红黑（纯渐变无斑驳）
export function makeCharTexture(): THREE.Texture {
  const c = wx.createOffscreenCanvas({ type: '2d', width: 64, height: 64 } as any);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 64, 0, 0);   // canvas 底=圆柱底：底部棕、顶部红黑
  g.addColorStop(0, '#7A5632');
  g.addColorStop(0.4, '#3A1A0C');
  g.addColorStop(1, '#1F0D08');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  // 固定分布的焦斑与纵向裂线，避免燃烧带仍像一圈光滑塑料。
  let seed = 173;
  const rand = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  ctx.globalAlpha = .48;
  for (let i = 0; i < 34; i++) {
    const x = rand() * 64, y = 8 + rand() * 48, r = .6 + rand() * 2.2;
    ctx.fillStyle = rand() > .28 ? '#080403' : '#9A3010';
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill();
  }
  ctx.globalAlpha = .58;
  ctx.strokeStyle = '#050201'; ctx.lineWidth = .7;
  for (let i = 0; i < 8; i++) {
    let x = rand() * 64, y = rand() * 18;
    ctx.beginPath(); ctx.moveTo(x, y);
    for (let j = 0; j < 4; j++) { x += (rand() - .5) * 8; y += 7 + rand() * 5; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  return new THREE.CanvasTexture(c as any);
}

// 红热炭芯：暗红基底上散布橙黄高温斑和黑色裂隙。纹理固定生成，避免每次进入页面随机换脸。
export function makeEmberTexture(): THREE.Texture {
  const c = wx.createOffscreenCanvas({ type: '2d', width: 128, height: 128 } as any);
  const ctx = c.getContext('2d');
  const base = ctx.createLinearGradient(0, 128, 0, 0);
  base.addColorStop(0, '#210705');
  base.addColorStop(.48, '#7A1709');
  base.addColorStop(1, '#2A0805');
  ctx.fillStyle = base; ctx.fillRect(0, 0, 128, 128);
  let seed = 911;
  const rand = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  for (let i = 0; i < 58; i++) {
    const x = rand() * 128, y = 12 + rand() * 102, r = 1 + rand() * 4.8;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 2.3);
    glow.addColorStop(0, rand() > .68 ? 'rgba(255,244,174,.98)' : 'rgba(255,132,24,.92)');
    glow.addColorStop(.42, 'rgba(238,55,8,.7)');
    glow.addColorStop(1, 'rgba(110,12,4,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, r * 2.3, 0, 6.283); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(8,2,1,.88)'; ctx.lineWidth = 2;
  for (let i = 0; i < 11; i++) {
    let x = rand() * 128, y = rand() * 24;
    ctx.beginPath(); ctx.moveTo(x, y);
    for (let j = 0; j < 5; j++) { x += (rand() - .5) * 14; y += 12 + rand() * 9; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c as any);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.2, 1);
  return tex;
}

// 光滑灰帽贴图（用户定调去锯齿去断口）：浅灰平滑渐变（顶略深）+ 底缘火光暖渗，顶缘平直
export function makeAshTipTexture(): THREE.Texture {
  const c = wx.createOffscreenCanvas({ type: '2d', width: 64, height: 64 } as any);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 64);   // canvas 顶=圆柱顶：顶部略深、底部略亮
  g.addColorStop(0, '#C9C4B8');
  g.addColorStop(0.5, '#DAD5CA');
  g.addColorStop(1, '#E2DDD2');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  const warm = ctx.createLinearGradient(0, 64, 0, 40);
  warm.addColorStop(0, 'rgba(255,110,20,0.45)');
  warm.addColorStop(1, 'rgba(255,110,20,0)');
  ctx.fillStyle = warm; ctx.fillRect(0, 40, 64, 24);
  const tex = new THREE.CanvasTexture(c as any);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(3, 1);
  return tex;
}

// 火光层 emissiveMap：纵向亮度渐变（flipY：canvas 顶=圆柱顶）——顶部最亮、底部渐暗（整体保持高位，燃烧段全段读作烧红）
export function makeGlowGradientTexture(): THREE.Texture {
  const c = wx.createOffscreenCanvas({ type: '2d', width: 4, height: 64 } as any);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, '#FFFFFF');
  g.addColorStop(0.55, '#C8C8C8');
  g.addColorStop(1, '#585858');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 4, 64);
  return new THREE.CanvasTexture(c as any);
}

// 深夜车内背景板（仪式页氛围层）：暖暗棕黑渐变 + 玻璃雨痕；下 1/3 仪表台剪影 + 台缘暖缘光。
// 色调对齐参考截图（暗棕氛围，非冷蓝非纯黑）。MeshBasicMaterial 使用（不受灯光影响，暗度可预测），
// 贴图必须标 sRGB：仪式页走 sRGB 输出管线，不标会被当线性色整体提亮（实拍踩过）。
export function makeNightDriveBackdropTexture(): THREE.Texture {
  const W = 512, H = 1024;
  const c = wx.createOffscreenCanvas({ type: '2d', width: W, height: H } as any);
  const ctx = c.getContext('2d');
  // 环境渐变：上暖暗棕 → 下沉入黑（整体压暗，靠主体后方光晕做明暗对比）
  const sky = ctx.createLinearGradient(0, 0, 0, H * 0.7);
  sky.addColorStop(0, '#1B130C');
  sky.addColorStop(0.55, '#120C07');
  sky.addColorStop(1, '#0A0705');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  // 主体后方柔光晕：烟支居屏幕中上，其身后一团暖棕光晕把主体从暗背景里"托"出来（棚拍余光的暗示）
  const halo = ctx.createRadialGradient(W * 0.5, H * 0.40, 0, W * 0.5, H * 0.40, W * 0.52);
  halo.addColorStop(0, 'rgba(150,108,62,0.20)');
  halo.addColorStop(0.55, 'rgba(120,85,48,0.10)');
  halo.addColorStop(1, 'rgba(120,85,48,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(W * 0.5, H * 0.40, W * 0.52, 0, 6.283); ctx.fill();
  // 玻璃雨痕：细竖微斜水路（暖灰，融入暗棕环境）
  ctx.globalAlpha = 0.08;
  ctx.strokeStyle = '#D7BEA5'; ctx.lineWidth = 1;
  for (let i = 0; i < 20; i++) {
    const x = Math.random() * W, y = Math.random() * H * 0.5;
    const len = 26 + Math.random() * 54, slant = (Math.random() - 0.5) * 6;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + slant, y + len); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // 仪表台剪影：近黑台面 + 台缘暖缘光（对齐参考截图的暖暗氛围）
  const dashTop = H * 0.685;
  const dash = ctx.createLinearGradient(0, dashTop, 0, H);
  dash.addColorStop(0, '#171008');
  dash.addColorStop(0.18, '#0C0805');
  dash.addColorStop(1, '#040302');
  ctx.fillStyle = dash; ctx.fillRect(0, dashTop, W, H - dashTop);
  const rim = ctx.createLinearGradient(0, dashTop - 14, 0, dashTop + 10);
  rim.addColorStop(0, 'rgba(255,170,90,0)');
  rim.addColorStop(0.5, 'rgba(255,170,90,0.24)');
  rim.addColorStop(1, 'rgba(255,170,90,0)');
  ctx.fillStyle = rim; ctx.fillRect(0, dashTop - 14, W, 24);
  const tex = new THREE.CanvasTexture(c as any);
  tex.encoding = (THREE as any).sRGBEncoding;   // 值即屏幕色：标 sRGB 防线性误读提亮
  return tex;
}
