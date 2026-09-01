// 便利店一次性打火机：半透明蓝壳 + 搓轮 + 出火口
import * as THREE from 'three-platformize';

export function createBluebox(): THREE.Group {
  const g = new THREE.Group();
  const shell = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 1.1, 0.24),
    new THREE.MeshStandardMaterial({ color: 0x2a4d8f, roughness: 0.35, metalness: 0.1, transparent: true, opacity: 0.92 })
  );
  shell.name = 'body';
  const guard = new THREE.Mesh(
    new THREE.TorusGeometry(0.09, 0.016, 8, 16),
    new THREE.MeshStandardMaterial({ color: 0x9aa0a8, metalness: 0.9, roughness: 0.4 })
  );
  guard.position.y = 0.62; guard.name = 'guard';
  const wheel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.07, 0.06, 16),
    new THREE.MeshStandardMaterial({ color: 0x5a5f66, metalness: 0.95, roughness: 0.45 })
  );
  // 轮轴沿 X（rotation.z=π/2）：x 0.19 使轮体（x∈0.16~0.22）骑在壳顶 +X 棱上半外露，
  // 原计划 x 0.09 会整轮陷入半透明壳内（x∈[-0.21,0.21]）不可见——与 S2 嵌轮同款缺陷
  wheel.rotation.z = Math.PI / 2; wheel.position.set(0.19, 0.62, 0); wheel.name = 'wheel';
  // 击打缺口：轮缘在轮体本地 XZ 面（本地 Y 为轴）→ 置于本地 +X（Rz(π/2) 后即父系顶缘），随 rotation.x 绕轮轴公转可见
  const notch = new THREE.Mesh(
    new THREE.BoxGeometry(0.02, 0.075, 0.015),
    new THREE.MeshStandardMaterial({ color: 0x2f333a, metalness: 0.9, roughness: 0.5 })
  );
  notch.position.x = 0.075; // 半径 0.07 + 0.0075：径向跨 0.065~0.085 骑在轮缘上；Y 向 0.075 略长于轮厚 0.06 两面外露
  notch.name = 'notch';
  wheel.add(notch);
  const nozzle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.02, 0.06, 10),
    new THREE.MeshStandardMaterial({ color: 0x333, metalness: 0.8, roughness: 0.5 })
  );
  nozzle.position.y = 0.58; nozzle.name = 'wick';   // 火焰发射点
  g.add(shell, guard, wheel, nozzle);
  return g;
}
