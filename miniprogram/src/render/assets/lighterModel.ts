// lighter.glb 的小程序运行时副本。
//
// 视觉唯一来源是仓库根目录的 lighter.glb。运行时资产只做面数/贴图体积优化；这里不拆件、
// 不重排盖子和内胆，也不重建材质，确保点烟页展示的仍是源文件里的完整姿态。
import * as THREE from 'three-platformize';
import { GLTFLoader } from '../GLTFLoader';

const MODEL_PATH = 'pkg-ritual/assets/lighter.glb';

// 源模型是一体扫描网格，没有可独立驱动的 wheel / wick 节点。锚点按模型包围盒比例放置，
// 只服务于火星和火苗特效，不会改动模型本身。
const WHEEL_ANCHOR = { x: 0.22, y: 0.82 };
const WICK_ANCHOR = { x: 0.24, y: 0.96 };

let cache: Promise<THREE.Group> | null = null;

export function loadLighterModel(): Promise<THREE.Group> {
  if (cache) return cache;
  cache = new Promise((resolve, reject) => {
    // FileLoader 由 WechatPlatform 映射为分包内 fs.readFile。
    new GLTFLoader(undefined).load(MODEL_PATH, (gltf: any) => {
      try {
        resolve(prepareReplica(gltf.scene));
      } catch (e) {
        reject(e);
      }
    }, undefined, (err: any) => reject(err));
  });
  // 失败不缓存，让下一次进入页面仍可重试；LighterMesh 负责 procedural fallback。
  cache.catch(() => { cache = null; });
  return cache;
}

function prepareReplica(rawScene: THREE.Object3D): THREE.Group {
  const group = new THREE.Group();
  group.name = 'lighterReplica';

  // 源文件宽度沿 Z；只把它正对相机，不改变源模型内部节点的任何相对变换。
  rawScene.rotation.y = -Math.PI / 2;
  rawScene.updateMatrixWorld(true);

  // 把舞台锚点归一到“模型底边中心”，尺寸仍保留源文件原始单位。
  const initialBounds = new THREE.Box3().setFromObject(rawScene);
  if (initialBounds.isEmpty()) throw new Error('lighter glb has no renderable geometry');
  const center = initialBounds.getCenter(new THREE.Vector3());
  rawScene.position.x -= center.x;
  rawScene.position.y -= initialBounds.min.y;
  rawScene.position.z -= center.z;
  rawScene.updateMatrixWorld(true);
  group.add(rawScene);

  const bounds = new THREE.Box3().setFromObject(group);
  const size = bounds.getSize(new THREE.Vector3());
  (group.userData as any).frameHalfW = size.x / 2;
  (group.userData as any).modelHeight = size.y;

  const wheel = new THREE.Object3D();
  wheel.name = 'wheel';
  wheel.position.set(bounds.min.x + size.x * WHEEL_ANCHOR.x, size.y * WHEEL_ANCHOR.y, 0);
  group.add(wheel);

  const wick = new THREE.Object3D();
  wick.name = 'wick';
  wick.position.set(bounds.min.x + size.x * WICK_ANCHOR.x, size.y * WICK_ANCHOR.y, 0);
  group.add(wick);

  return group;
}
