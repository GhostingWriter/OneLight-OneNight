import * as THREE from 'three-platformize';

/** Deterministic tiny PRNG so every entry keeps the same night skyline. */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Runtime-painted rainy-window backdrop inspired by the approved V3 preview.
 * No downloaded image asset is required, so it works inside the mini-program
 * package and stays stable across devices.
 */
export function makeRitualV3BackdropTexture(): THREE.Texture {
  const W = 768, H = 1365;
  const c = wx.createOffscreenCanvas({ type: '2d', width: W, height: H } as any);
  const ctx = c.getContext('2d');
  const rand = seeded(130913);

  // Deep warm-black night base.
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#16110d');
  sky.addColorStop(.48, '#0e0a07');
  sky.addColorStop(1, '#050403');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // A soft city glow behind the action area, not a flat brown wash.
  const ambience = ctx.createRadialGradient(W * .48, H * .42, 0, W * .48, H * .42, W * .72);
  ambience.addColorStop(0, 'rgba(113,67,34,.23)');
  ambience.addColorStop(.52, 'rgba(66,37,20,.10)');
  ambience.addColorStop(1, 'rgba(24,14,9,0)');
  ctx.fillStyle = ambience;
  ctx.fillRect(0, 0, W, H);

  const orb = (x: number, y: number, r: number, rgb: string, a: number) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb},${a})`);
    g.addColorStop(.18, `rgba(${rgb},${a * .78})`);
    g.addColorStop(.55, `rgba(${rgb},${a * .20})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  };

  // Blurred riverside / road lamps. Keep the center relatively open for props.
  for (let i = 0; i < 52; i++) {
    const x = rand() * W;
    const y = H * (.16 + rand() * .46);
    const r = 10 + rand() * 29;
    const warm = rand() > .20;
    orb(x, y, r, warm ? '235,151,72' : '190,205,215', warm ? .26 + rand() * .22 : .12 + rand() * .12);
  }

  // Distant vertical tower on the right, deliberately blurred into light beads.
  const towerX = W * .84;
  ctx.globalAlpha = .28;
  ctx.fillStyle = '#090909';
  ctx.fillRect(towerX - 28, H * .16, 56, H * .37);
  ctx.globalAlpha = 1;
  for (let i = 0; i < 11; i++) {
    orb(towerX + (rand() - .5) * 18, H * (.18 + i * .026), 10 + rand() * 8, '232,171,83', .22);
  }

  // Long wet reflections below city lights.
  ctx.globalAlpha = .18;
  for (let i = 0; i < 20; i++) {
    const x = rand() * W;
    const y = H * (.52 + rand() * .17);
    const g = ctx.createLinearGradient(x, y, x, y + 110 + rand() * 180);
    const amber = rand() > .22;
    g.addColorStop(0, amber ? 'rgba(235,144,58,.5)' : 'rgba(197,211,220,.32)');
    g.addColorStop(1, 'rgba(120,80,40,0)');
    ctx.strokeStyle = g;
    ctx.lineWidth = 2 + rand() * 5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - .5) * 9, y + 100 + rand() * 190);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Rain on the glass: droplets + thin downward trails. Brighter on the left
  // like the approved reference, quieter behind the central action.
  for (let i = 0; i < 116; i++) {
    const x = rand() * W;
    const y = rand() * H * .74;
    const leftBias = 1 - x / W;
    const a = .045 + leftBias * .11 + rand() * .04;
    ctx.strokeStyle = `rgba(221,205,185,${a})`;
    ctx.lineWidth = .7 + rand() * 1.2;
    const trail = 9 + rand() * 70;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + (rand() - .5) * 3, y + trail * .35, x + (rand() - .5) * 5, y + trail * .72, x + (rand() - .5) * 6, y + trail);
    ctx.stroke();
    if (rand() > .45) {
      ctx.fillStyle = `rgba(225,211,195,${a * .85})`;
      ctx.beginPath(); ctx.ellipse(x, y, 1 + rand() * 2.2, 1.5 + rand() * 4, 0, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Dark window mullion at far left gives the image photographic depth.
  const mullion = ctx.createLinearGradient(0, 0, 70, 0);
  mullion.addColorStop(0, 'rgba(0,0,0,.76)');
  mullion.addColorStop(.62, 'rgba(0,0,0,.36)');
  mullion.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = mullion;
  ctx.fillRect(0, 0, 90, H);

  // Wet sill / tabletop in the lower quarter with restrained amber reflections.
  const sillTop = H * .72;
  const sill = ctx.createLinearGradient(0, sillTop, 0, H);
  sill.addColorStop(0, '#0c0907');
  sill.addColorStop(.16, '#070504');
  sill.addColorStop(1, '#030202');
  ctx.fillStyle = sill;
  ctx.fillRect(0, sillTop, W, H - sillTop);
  const edge = ctx.createLinearGradient(0, sillTop - 14, 0, sillTop + 15);
  edge.addColorStop(0, 'rgba(232,148,74,0)');
  edge.addColorStop(.45, 'rgba(232,148,74,.16)');
  edge.addColorStop(1, 'rgba(232,148,74,0)');
  ctx.fillStyle = edge;
  ctx.fillRect(0, sillTop - 14, W, 30);

  for (let i = 0; i < 28; i++) {
    const x = rand() * W;
    const y = sillTop + rand() * (H - sillTop);
    const g = ctx.createRadialGradient(x, y, 0, x, y, 5 + rand() * 22);
    g.addColorStop(0, `rgba(232,143,59,${.05 + rand() * .08})`);
    g.addColorStop(1, 'rgba(232,143,59,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, 8 + rand() * 20, 0, Math.PI * 2); ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c as any);
  tex.encoding = (THREE as any).sRGBEncoding;
  return tex;
}
