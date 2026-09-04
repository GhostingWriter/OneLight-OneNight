// 便利店一次性打火机 v2：透明蓝壳双层 + 白色内胆 + 金属头组（防风罩/搓轮/火焰孔）
// 结构命名契约：wheel（火石轮）、wick（火焰锚点）、guard（防风罩）——LighterMesh 按名解析
import * as THREE from 'three-platformize';
import { roundedBoxGeometry, makeKnurlTexture } from '../geo';

export function createBluebox(): THREE.Group {
  const g = new THREE.Group();

  // 内胆：白色塑料（压暗让蓝壳主导配色），顶端橙色内衬（透明壳下隐约可见——一次性打火机的灵魂细节）
  const core = new THREE.Mesh(
    roundedBoxGeometry(0.30, 0.98, 0.16, 0.05),
    new THREE.MeshStandardMaterial({ color: 0xC9C3B6, roughness: 0.65 })
  );
  core.position.y = -0.06;
  const coreTop = new THREE.Mesh(
    roundedBoxGeometry(0.26, 0.22, 0.13, 0.04),
    new THREE.MeshStandardMaterial({ color: 0xE0562A, roughness: 0.7 })
  );
  coreTop.position.y = 0.42;

  // 外壳：半透明蓝聚酯——透明度 + 微蓝自发光（拟半透材质的透光感），暖橙主光下保住"蓝盒"身份
  const shell = new THREE.Mesh(
    roundedBoxGeometry(0.40, 1.08, 0.22, 0.06),
    new THREE.MeshStandardMaterial({
      color: 0x24509E, roughness: 0.22, metalness: 0.0,
      emissive: 0x0D2A66, emissiveIntensity: 0.35,
      transparent: true, opacity: 0.72, depthWrite: false,
    })
  );
  shell.name = 'body';
  // 透明壳靠 depthWrite:false 不写深度防半透明自遮挡；内胆为不透明物走 opaque pass，自然深度排序即可

  // 金属头组整体微前倾（真实一次性打火机火口前倾 ~8°）
  const head = new THREE.Group();
  head.position.y = 0.60; head.rotation.x = 0.14;

  const guard = new THREE.Mesh(   // 防风罩：浅弧防风片——144° 材料弧居 -Z，216° 开口朝 +Z 露出火焰
    new THREE.CylinderGeometry(0.085, 0.085, 0.22, 14, 1, true, Math.PI * 0.6, Math.PI * 0.8),
    new THREE.MeshStandardMaterial({ color: 0x9AA0A8, metalness: 0.9, roughness: 0.35, side: THREE.DoubleSide })
  );
  guard.position.y = 0.14; guard.name = 'guard';

  const nozzle = new THREE.Mesh(  // 出火口
    new THREE.CylinderGeometry(0.022, 0.028, 0.09, 10),
    new THREE.MeshStandardMaterial({ color: 0x3A3D42, metalness: 0.85, roughness: 0.4 })
  );
  nozzle.position.set(0, 0.12, 0.062); nozzle.name = 'wick';

  const lever = new THREE.Mesh(   // 压火杆
    new THREE.BoxGeometry(0.05, 0.16, 0.05),
    new THREE.MeshStandardMaterial({ color: 0xC8CDD4, metalness: 0.9, roughness: 0.3 })
  );
  lever.position.set(0, 0.10, -0.075); lever.rotation.x = -0.18;

  const wheel = new THREE.Mesh(   // 搓轮：滚花 bump
    new THREE.CylinderGeometry(0.07, 0.07, 0.06, 18),
    new THREE.MeshStandardMaterial({
      color: 0x777D86, metalness: 0.95, roughness: 0.4,
      bumpMap: makeKnurlTexture(), bumpScale: 0.6,
    })
  );
  wheel.rotation.z = Math.PI / 2; wheel.position.set(0.075, 0.02, 0); wheel.name = 'wheel';

  head.add(guard, nozzle, lever, wheel);
  g.add(core, coreTop, shell, head);
  return g;
}
