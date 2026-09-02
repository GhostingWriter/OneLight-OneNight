// 圆角盒：圆角矩形剖面沿 Z 挤出 + 双面 bevel。所有硬边倒角是"塑料感→工业感"的分水岭。
import * as THREE from 'three-platformize';

export function roundedBoxGeometry(w: number, h: number, d: number, r: number, seg = 2): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  // 剖面按 bevel 量预收缩：Extrude 的中段会被 bevelSize 向外扩，预收缩后实际 XY 尺寸恰好闭合到名义 w/h
  //（Z 轴无需收缩：depth = d - 2r 加两端 bevelThickness = r 本已闭合到 d）
  const bs = r * 0.9;
  const hw = w / 2 - bs - r, hh = h / 2 - bs - r;
  // aClockwise 显式传 false：本仓库 @types/three 该参数无默认值（three 运行时默认即 false）
  shape.absarc(hw, hh, r, 0, Math.PI / 2, false);
  shape.absarc(-hw, hh, r, Math.PI / 2, Math.PI, false);
  shape.absarc(-hw, -hh, r, Math.PI, Math.PI * 1.5, false);
  shape.absarc(hw, -hh, r, Math.PI * 1.5, Math.PI * 2, false);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: d - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: bs,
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
