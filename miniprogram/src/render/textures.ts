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

// 烟团：多个错位半透明模糊圆叠出絮状内部结构（sideStream/exhale 共用）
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

// 卷烟纸：纸白 + 极淡横向罗纹（纸底色从 0xE8DFC8 微调向冷白 0xEDE7DA：白桥滤嘴 #e8d9b8
// 与原纸色色相几乎重合，暖橙 keyLight 下会糊成一段，冷白拉开色相——keyLight 本身不动）
export function makePaperTexture(): THREE.Texture {
  const c = wx.createOffscreenCanvas({ type: '2d', width: 64, height: 64 } as any);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#EDE7DA'; ctx.fillRect(0, 0, 64, 64);
  ctx.globalAlpha = 0.10;
  for (let y = 0; y < 64; y += 3) { ctx.fillStyle = '#000'; ctx.fillRect(0, y, 64, 1); }
  const t = new THREE.CanvasTexture(c as any);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 6);
  return t;
}
