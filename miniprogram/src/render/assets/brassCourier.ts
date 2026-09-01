// 程序化黄铜煤油打火机（风格化写实兜底资产）
// 结构：body(下半壳) + lid(上盖,绕铰链开合) + chimney(防风罩) + wheel(火石轮) + wick(灯芯)
import * as THREE from 'three-platformize';

export function createBrassCourier(): THREE.Group {
  const g = new THREE.Group();
  const brass = new THREE.MeshStandardMaterial({ color: 0xb98a3e, metalness: 0.65, roughness: 0.32 });
  const brassDark = new THREE.MeshStandardMaterial({ color: 0x6e5426, metalness: 0.7, roughness: 0.5 });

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
  wick.position.y = 0.80; // 高于防风罩顶(0.77)，灯芯尖端外露约 0.08，兼作火焰锚点
  g.add(wick);

  const wheel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.09, 0.08, 16),
    new THREE.MeshStandardMaterial({ color: 0x4a4a4f, metalness: 0.95, roughness: 0.4 })
  );
  wheel.rotation.z = Math.PI / 2;
  wheel.position.set(0.54, 0.5, 0); // 半嵌出 +X 侧面（body x∈[-0.5,0.5]），经典火石轮侧装
  wheel.name = 'wheel';

  // 击打缺口：轮缘在轮体本地 XZ 面（本地 Y 为轴）→ 置于本地 +X（Rz(π/2) 后即父系顶缘），随 rotation.x 绕轮轴公转可见
  const notch = new THREE.Mesh(
    new THREE.BoxGeometry(0.02, 0.095, 0.015),
    new THREE.MeshStandardMaterial({ color: 0x3a3d44, metalness: 0.9, roughness: 0.5 })
  );
  notch.position.x = 0.0975; // 半径 0.09 + 0.0075：径向跨 0.0875~0.1075 骑在轮缘上；Y 向 0.095 略长于轮厚 0.08 两面外露
  notch.name = 'notch';
  wheel.add(notch);
  g.add(wheel);

  return g;
}
