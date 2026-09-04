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

// 灰帽专用薄灰壳：龟裂灰底 + 底部火光暖渐变 + 顶部粗锯齿（每 3px 一组，比细密版粗疏）
// + 2 处全高"断点"缺口（整列清透，直接透出下方火光/红黑层——灰不是整圈都有）。
// 配合 alphaTest 0.5 使用。flipY：canvas 顶=圆柱顶缘。
export function makeAshCapTexture(): THREE.Texture {
  const c = wx.createOffscreenCanvas({ type: '2d', width: 64, height: 64 } as any);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#D6D2C8'; ctx.fillRect(0, 0, 64, 64);
  ctx.globalAlpha = 0.35;
  for (let i = 0; i < 26; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? '#ECE8DE' : '#B4B0A6';
    ctx.beginPath(); ctx.arc(Math.random() * 64, Math.random() * 64, 1 + Math.random() * 4, 0, 6.283); ctx.fill();
  }
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = '#6E6A62'; ctx.lineWidth = 1;
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    let x = Math.random() * 64, y = 18 + Math.random() * 40;
    ctx.moveTo(x, y);
    for (let j = 0; j < 4; j++) { x += (Math.random() - 0.5) * 12; y += (Math.random() - 0.5) * 12; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const warm = ctx.createLinearGradient(0, 64, 0, 34);
  warm.addColorStop(0, 'rgba(255,110,20,0.60)');
  warm.addColorStop(1, 'rgba(255,110,20,0)');
  ctx.fillStyle = warm; ctx.fillRect(0, 34, 64, 30);
  for (let x = 0; x < 64; x += 3) {   // 顶部粗锯齿：每 3px 一组、h∈[0, 0.32*64]——粗而不密
    const h = Math.random() * 0.32 * 64;
    ctx.clearRect(x, 0, 3, h);
  }
  for (let g = 0; g < 2; g++) {       // 断点缺口：整列清透到 72% 高，露下方层
    const gx = Math.floor(Math.random() * 56);
    ctx.clearRect(gx, 0, 7 + Math.floor(Math.random() * 4), 46);
  }
  const t = new THREE.CanvasTexture(c as any);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 1);
  return t;
}

// 红黑阴燃层贴图：底部干纸棕（与剥落层同色衔接，边界无缝）向上渐入暗红黑
export function makeCharTexture(): THREE.Texture {
  const c = wx.createOffscreenCanvas({ type: '2d', width: 64, height: 64 } as any);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 64, 0, 0);   // canvas 底=圆柱底：底部棕、顶部红黑
  g.addColorStop(0, '#7A5632');
  g.addColorStop(0.4, '#3A1A0C');
  g.addColorStop(1, '#1F0D08');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  ctx.globalAlpha = 0.25;
  for (let i = 0; i < 24; i++) {   // 炭化斑驳
    ctx.fillStyle = Math.random() > 0.5 ? '#000' : '#57280F';
    ctx.fillRect(Math.random() * 64, Math.random() * 64, 2 + Math.random() * 3, 1 + Math.random() * 3);
  }
  const t = new THREE.CanvasTexture(c as any);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 1);
  return t;
}

// 火光层 emissiveMap：纵向亮度渐变（flipY：canvas 顶=圆柱顶）——顶部最亮、底部最暗
export function makeGlowGradientTexture(): THREE.Texture {
  const c = wx.createOffscreenCanvas({ type: '2d', width: 4, height: 64 } as any);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, '#FFFFFF');
  g.addColorStop(0.55, '#9A9A9A');
  g.addColorStop(1, '#2E2E2E');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 4, 64);
  return new THREE.CanvasTexture(c as any);
}

// 剥落层（撕纸边缘）：干纸棕（明显浅于红黑阴燃层，与参考图一致）不透明底 + 顶部按列随机清透明——
// alphaTest 0.5 discard 掉透明像素，圆柱上缘呈不规则锯齿撕纸状。CanvasTexture flipY 默认 true：
// canvas 顶对应圆柱顶缘，锯齿撕在上缘。
export function makeFlakeTexture(): THREE.Texture {
  const c = wx.createOffscreenCanvas({ type: '2d', width: 64, height: 64 } as any);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#7A5632';
  ctx.fillRect(0, 0, 64, 64);
  ctx.globalAlpha = 0.3;   // 纤维斑驳
  for (let i = 0; i < 20; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? '#9A7248' : '#5C3F22';
    ctx.fillRect(Math.random() * 64, Math.random() * 64, 2 + Math.random() * 4, 1 + Math.random() * 2);
  }
  ctx.globalAlpha = 1;
  for (let x = 0; x < 64; x++) {   // 每 x 列自顶向下随机清除 h∈[0, 0.45*64]，形成撕纸锯齿
    const h = Math.random() * 0.45 * 64;
    ctx.clearRect(x, 0, 1, h);
  }
  const t = new THREE.CanvasTexture(c as any);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 1);
  return t;
}

// 深夜车窗背景板（仪式页氛围层）：上 2/3 车窗——冷蓝夜色 + 远处路灯 bokeh 光斑 + 玻璃雨痕；
// 下 1/3 仪表台剪影 + 台缘一线暖橙缘光。MeshBasicMaterial 使用（不受灯光影响，暗度可预测），
// 光斑漂移由舞台平移整块面片实现（振幅远小于面片出画余量）。
// 贴图必须标 sRGB：仪式页走 sRGB 输出管线，不标会被当线性色整体提亮成"蓝傍晚"（实拍踩过）
export function makeNightDriveBackdropTexture(): THREE.Texture {
  const W = 512, H = 1024;
  const c = wx.createOffscreenCanvas({ type: '2d', width: W, height: H } as any);
  const ctx = c.getContext('2d');
  // 车窗夜色：顶冷蓝 → 地平线沉暗（第一版过暗到肉眼读不出"蓝"，这组值在近黑环境里仍可辨冷蓝）
  const sky = ctx.createLinearGradient(0, 0, 0, H * 0.7);
  sky.addColorStop(0, '#17243E');
  sky.addColorStop(0.55, '#101B31');
  sky.addColorStop(1, '#0A1224');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  // 对焦外的城市光斑：贴地平线一排（远处路灯），暖橙为主 + 一粒冷白
  const bokeh: Array<[number, number, number, string, number]> = [
    [0.16, 0.60, 0.030, '255,150,70', 0.24],
    [0.34, 0.63, 0.022, '255,170,90', 0.19],
    [0.52, 0.59, 0.038, '255,140,60', 0.22],
    [0.71, 0.62, 0.024, '255,160,80', 0.18],
    [0.88, 0.58, 0.045, '255,145,65', 0.21],
    [0.63, 0.50, 0.018, '170,195,240', 0.17],
  ];
  for (let i = 0; i < bokeh.length; i++) {
    const b = bokeh[i];
    const g = ctx.createRadialGradient(b[0] * W, b[1] * H, 0, b[0] * W, b[1] * H, b[2] * W);
    g.addColorStop(0, 'rgba(' + b[3] + ',' + b[4] + ')');
    g.addColorStop(0.55, 'rgba(' + b[3] + ',' + b[4] * 0.45 + ')');
    g.addColorStop(1, 'rgba(' + b[3] + ',0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(b[0] * W, b[1] * H, b[2] * W, 0, 6.283); ctx.fill();
  }
  // 玻璃雨痕：细竖微斜水路（0.12 alpha：近黑环境里可辨但不抢戏）
  ctx.globalAlpha = 0.12;
  ctx.strokeStyle = '#93ABDB'; ctx.lineWidth = 1;
  for (let i = 0; i < 20; i++) {
    const x = Math.random() * W, y = Math.random() * H * 0.5;
    const len = 26 + Math.random() * 54, slant = (Math.random() - 0.5) * 6;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + slant, y + len); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // 仪表台剪影：近黑台面 + 台缘暖橙缘光（主光方向的整体暗示）
  const dashTop = H * 0.685;
  const dash = ctx.createLinearGradient(0, dashTop, 0, H);
  dash.addColorStop(0, '#120C06');
  dash.addColorStop(0.18, '#090604');
  dash.addColorStop(1, '#030201');
  ctx.fillStyle = dash; ctx.fillRect(0, dashTop, W, H - dashTop);
  const rim = ctx.createLinearGradient(0, dashTop - 14, 0, dashTop + 10);
  rim.addColorStop(0, 'rgba(255,150,70,0)');
  rim.addColorStop(0.5, 'rgba(255,150,70,0.26)');
  rim.addColorStop(1, 'rgba(255,150,70,0)');
  ctx.fillStyle = rim; ctx.fillRect(0, dashTop - 14, W, 24);
  const tex = new THREE.CanvasTexture(c as any);
  tex.encoding = (THREE as any).sRGBEncoding;   // 值即屏幕色：标 sRGB 防线性误读提亮
  return tex;
}

// 打火机落地光池（透明面片，立在道具身后）：中心暗接触影 + 外圈暖橙光池（主光在台面上的暗示）
export function makeGroundGlowTexture(): THREE.Texture {
  const c = wx.createOffscreenCanvas({ type: '2d', width: 128, height: 128 } as any);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(0,0,0,0.50)');
  g.addColorStop(0.38, 'rgba(8,4,2,0.28)');
  g.addColorStop(0.68, 'rgba(255,140,60,0.07)');
  g.addColorStop(1, 'rgba(255,140,60,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c as any);
  tex.encoding = (THREE as any).sRGBEncoding;
  return tex;
}

// 水松纸凹凸（配套 makeCorkTexture 的颗粒分布）：中灰底 + 明暗斑点，repeat 与彩色版一致（3×1）
export function makeCorkBumpTexture(size?: number): THREE.Texture {
  const s = size || 64;
  const c = wx.createOffscreenCanvas({ type: '2d', width: s, height: s } as any);
  const ctx = c.getContext('2d');
  ctx.scale(s / 64, s / 64);
  ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, 64, 64);
  ctx.globalAlpha = 0.5;
  const dots = 260 * (s / 64) * (s / 64);
  for (let i = 0; i < dots; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? '#B0B0B0' : '#404040';
    ctx.fillRect(Math.random() * 64, Math.random() * 64, 1, 1);
  }
  const t = new THREE.CanvasTexture(c as any);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 1);
  return t;
}

// 烟纸罗纹凹凸（配套 makePaperTexture 的横向罗纹）：明暗成对的横细纹，repeat 同步（1×6）。
// 对比度压低（#909090/#707070）：特写+SSAA 下高对比 1px 纹会出斜向摩尔纹（实拍踩过）
export function makePaperBumpTexture(size?: number): THREE.Texture {
  const s = size || 64;
  const c = wx.createOffscreenCanvas({ type: '2d', width: s, height: s } as any);
  const ctx = c.getContext('2d');
  ctx.scale(s / 64, s / 64);
  ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 3) {
    ctx.fillStyle = '#909090'; ctx.fillRect(0, y, 64, 1);
    ctx.fillStyle = '#707070'; ctx.fillRect(0, y + 1, 64, 1);
  }
  const t = new THREE.CanvasTexture(c as any);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 6);
  return t;
}
