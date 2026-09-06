// ashtray.glb 的小程序运行时副本：保留源模型材质与比例，只统一外径和原点。
import * as THREE from 'three-platformize';
import { GLTFLoader } from '../GLTFLoader';

const MODEL_PATH = 'pkg-ritual/assets/ashtray.glb';
let cache: Promise<THREE.Group> | null = null;

export function loadAshtrayModel(): Promise<THREE.Group> {
  if (!cache) {
    cache = new Promise((resolve, reject) => {
      new GLTFLoader(undefined).load(MODEL_PATH, (gltf: any) => {
        try { resolve(prepareReplica(gltf.scene)); }
        catch (error) { reject(error); }
      }, undefined, (error: any) => reject(error));
    });
    cache.catch(() => { cache = null; });
  }
  return cache.then((template) => template.clone(true));
}

function prepareReplica(rawScene: THREE.Object3D): THREE.Group {
  const group = new THREE.Group();
  group.name = 'ashtrayReplica';
  rawScene.updateMatrixWorld(true);
  let bounds = new THREE.Box3().setFromObject(rawScene);
  if (bounds.isEmpty()) throw new Error('ashtray glb has no renderable geometry');

  const initialSize = bounds.getSize(new THREE.Vector3());
  const diameter = Math.max(initialSize.x, initialSize.z);
  if (diameter <= 0) throw new Error('ashtray glb has invalid diameter');
  rawScene.scale.multiplyScalar(1 / diameter);
  rawScene.updateMatrixWorld(true);
  bounds = new THREE.Box3().setFromObject(rawScene);
  const center = bounds.getCenter(new THREE.Vector3());
  rawScene.position.x -= center.x;
  rawScene.position.y -= bounds.min.y;
  rawScene.position.z -= center.z;
  rawScene.updateMatrixWorld(true);
  group.add(rawScene);

  bounds = new THREE.Box3().setFromObject(group);
  const size = bounds.getSize(new THREE.Vector3());
  const stub = new THREE.Object3D();
  stub.name = 'stub';
  stub.position.set(0, bounds.min.y + size.y * .62, 0);
  group.add(stub);
  (group.userData as any).modelHeight = size.y;
  return group;
}
