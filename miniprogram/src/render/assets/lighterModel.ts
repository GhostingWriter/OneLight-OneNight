// 用户提供的扫描 GLB 在运行时只做减面、量化和贴图缩放；不拆件、不重排内部几何。
// 每款模型的坐标轴不同，因此朝向和火焰锚点集中配置在这一处。
import * as THREE from 'three-platformize';
import { GLTFLoader } from '../GLTFLoader';

export interface LighterModelConfig {
  path: string;
  rotation: [number, number, number];
  /** Extra in-screen straightening (radians about world Z) for scans whose long axis is tilted off the coordinate axis. */
  roll?: number;
  wheel: [number, number, number];
  wick: [number, number, number];
}

export const LIGHTER_MODEL_CONFIGS: Record<string, LighterModelConfig> = {
  brass: {
    path: 'pkg-model-brass/assets/lighter.glb',
    rotation: [0, -Math.PI / 2, 0], wheel: [.22, .82, .55], wick: [.24, .96, .55],
  },
  lighter1: {
    path: 'pkg-model-lighter1/assets/lighter.glb',
    // Raw long axis (-0.965, 0.257, 0.06) leans ~15° off the coordinate axis;
    // roll +15° after the -90° standing turn makes the world axis vertical.
    // The 263° Y-facing turn squares the astrolabe face to the screen (2° past
    // face-parallel compensates the camera ray to the lighter's off-center spot).
    rotation: [0, (263 * Math.PI) / 180, -Math.PI / 2], roll: 0.35, wheel: [.28, .84, .56], wick: [.82, .94, .56],
  },
  lighter2: {
    path: 'pkg-model-lighter2/assets/lighter.glb',
    rotation: [0, 0, 0], wheel: [.78, .82, .58], wick: [.70, .82, .58],
  },
  lighter3: {
    path: 'pkg-model-lighter3/assets/lighter.glb',
    rotation: [0, 0, 0], wheel: [.80, .80, .58], wick: [.71, .82, .58],
  },
  lighter4: {
    path: 'pkg-model-lighter4/assets/lighter.glb',
    rotation: [0, 0, Math.PI / 2], wheel: [.28, .82, .58], wick: [.22, .94, .58],
  },
  engraved: {
    path: 'pkg-model-engraved/assets/lighter.glb',
    rotation: [0, 0, 0], wheel: [.78, .82, .58], wick: [.73, .82, .58],
  },
};

const templateCache: Record<string, Promise<THREE.Group> | undefined> = {};

/** The selected package has already been entered by its asset bootstrap page. */
export async function loadLighterModel(id: string): Promise<THREE.Group> {
  const config = LIGHTER_MODEL_CONFIGS[id];
  if (!config) throw new Error('unknown lighter model: ' + id);
  if (!templateCache[id]) {
    templateCache[id] = loadTemplate(config).catch((error) => {
      delete templateCache[id];
      throw error;
    });
  }
  const template = await templateCache[id]!;
  return template.clone(true);
}

function loadTemplate(config: LighterModelConfig): Promise<THREE.Group> {
  return new Promise((resolve, reject) => {
    new GLTFLoader(undefined).load(config.path, (gltf: any) => {
      try {
        resolve(prepareReplica(gltf.scene, config));
      } catch (error) {
        reject(error);
      }
    }, undefined, (error: any) => reject(error));
  });
}

function prepareReplica(rawScene: THREE.Object3D, config: LighterModelConfig): THREE.Group {
  const group = new THREE.Group();
  group.name = 'lighterReplica';
  const oriented = new THREE.Group();
  oriented.name = 'orientedModel';

  // Split axis correction from the Y-facing turn. A single XYZ Euler makes
  // lighter4's 90° turns order-dependent and can normalize against its thin axis.
  rawScene.rotation.set(config.rotation[0], 0, config.rotation[2]);
  oriented.rotation.y = config.rotation[1];
  oriented.rotation.z = config.roll || 0;
  oriented.add(rawScene);
  oriented.updateMatrixWorld(true);
  let bounds = new THREE.Box3().setFromObject(oriented);
  if (bounds.isEmpty()) throw new Error('lighter glb has no renderable geometry');

  // All lighters share a one-unit oriented height. Stage sizing is therefore
  // stable even though the source scans use different units and axes.
  const sourceHeight = bounds.getSize(new THREE.Vector3()).y;
  if (sourceHeight <= 0) throw new Error('lighter glb has invalid height');
  oriented.scale.multiplyScalar(1 / sourceHeight);
  oriented.updateMatrixWorld(true);
  bounds = new THREE.Box3().setFromObject(oriented);
  const center = bounds.getCenter(new THREE.Vector3());
  oriented.position.x -= center.x;
  oriented.position.y -= bounds.min.y;
  oriented.position.z -= center.z;
  oriented.updateMatrixWorld(true);
  group.add(oriented);

  bounds = new THREE.Box3().setFromObject(group);
  const size = bounds.getSize(new THREE.Vector3());
  (group.userData as any).frameHalfW = size.x / 2;
  (group.userData as any).modelHeight = size.y;

  addAnchor(group, bounds, size, 'wheel', config.wheel);
  addAnchor(group, bounds, size, 'wick', config.wick);
  return group;
}

function addAnchor(group: THREE.Group, bounds: THREE.Box3, size: THREE.Vector3, name: string, ratio: [number, number, number]) {
  const anchor = new THREE.Object3D();
  anchor.name = name;
  anchor.position.set(
    bounds.min.x + size.x * ratio[0],
    bounds.min.y + size.y * ratio[1],
    bounds.min.z + size.z * ratio[2],
  );
  group.add(anchor);
}
