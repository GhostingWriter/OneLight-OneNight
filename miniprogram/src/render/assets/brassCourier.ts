// 黄铜信使 v2：圆角黄铜体 + 铰链上盖 + 防风烟囱 + 侧油窗 + 滚花火石轮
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

  const chimney = new THREE.Mesh(   // 防风烟囱：无孔圆筒，孔阵留 P1 贴图方案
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
