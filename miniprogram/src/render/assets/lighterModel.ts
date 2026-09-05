// 图生3D 拆件资产（pkg-ritual/assets/lighter-open.glb，与仪式页同分包）异步加载 + 按契约名装配
// 契约：节点 body / lid / insert / wheel / wick（Blender 拆件定名，LighterMesh 按名解析）。
// 资产为开盖呈现态：生成的盖子比机身顶短 ~0.15，完全闭合不可达（上轮 Blender 结论）——
// 本季定稿"开盖呈现+搓轮打火"，lid/insert/wheel 静态，击打反馈走火星+音效（页层已有）。
// 装配三件事：
//   ① 整模 rotateY(-π/2)：导出坐标宽在 Z、厚在 X（相机拍正面时 X 是厚度），舞台契约要宽∥X、正面+Z，
//      火轮端（Z+）落 -X 近侧（对齐 procedural zippo 的铰链/轮左置取景）；
//   ② 以 body 闭盖足迹对中落地：组原点=机底中心（对齐 procedural 的取景常数 bMinY=0/bHalfW）；
//   ③ wick 锚点重定位到烟囱口上方（拆件空点是 eyeball 的高处悬浮点，火苗会飘）。
import * as THREE from 'three-platformize';
import { GLTFLoader } from '../GLTFLoader';

const MODEL_PATH = 'pkg-ritual/assets/lighter-open.glb';

// 模块级缓存：会话内只加载解析一次（1.7MB/4.2 万三角面，重复进仪式页不重读）
let cache: Promise<THREE.Group> | null = null;

export function loadLighterModel(): Promise<THREE.Group> {
  if (cache) return cache;
  cache = new Promise((resolve, reject) => {
    // FileLoader 走 WechatPlatform 的 XHR 包装：包内相对路径 → fs.readFile（分包需已预下载，
    // preloadRule 在首页进场即拉 pkg-assets）
    new GLTFLoader(undefined).load(MODEL_PATH, (gltf: any) => {   // manager 缺省 → DefaultLoadingManager（vendored 无默认值语法，显式 undefined）
      try {
        resolve(assemble(gltf.scene));
      } catch (e) {
        reject(e);
      }
    }, undefined, (err: any) => reject(err));
  });
  // 失败不缓存：下次进页重试（回落 procedural 由 LighterMesh.create 兜底）
  cache.catch(() => { cache = null; });
  return cache;
}

function assemble(rawScene: THREE.Object3D): THREE.Group {
  // 契名校验：缺件即抛（装配契约与资产双向锁死，回归立即可见）
  for (const n of ['body', 'lid', 'insert', 'wheel', 'wick']) {
    if (!rawScene.getObjectByName(n)) throw new Error('lighter glb missing node: ' + n);
  }

  const g = new THREE.Group();
  rawScene.rotation.y = -Math.PI / 2;   // 宽(Z)→-X：机宽对 X、正面(+X 厚面)对 +Z

  // body 落地对中（glTF Y-up 已就位：导出已归一总高 1.32，底部近 0）
  const bodyBox = new THREE.Box3().setFromObject(rawScene.getObjectByName('body')!);
  const cx = (bodyBox.min.x + bodyBox.max.x) / 2;
  const cz = (bodyBox.min.z + bodyBox.max.z) / 2;
  rawScene.position.set(-cx, -bodyBox.min.y, -cz);

  // 扫描碎壳非封闭面片：背面剔除会读作破洞，双面渲染兜底（单模型 4 万面，代价可忽略）
  rawScene.traverse((o: any) => {
    if (o.isMesh && o.material) o.material.side = THREE.DoubleSide;
  });

  g.add(rawScene);

  // wick 重锚：insert 包围盒顶面中心 + 0.03（烟囱口上方；原空点 y≈1.53 高悬会飘火）
  const insert = g.getObjectByName('insert');
  const wick = g.getObjectByName('wick');
  if (insert && wick && wick.parent) {
    g.updateMatrixWorld(true);
    const ib = new THREE.Box3().setFromObject(insert);
    const top = new THREE.Vector3((ib.min.x + ib.max.x) / 2, ib.max.y + 0.03, (ib.min.z + ib.max.z) / 2);
    wick.position.copy(wick.parent.worldToLocal(top));
  }
  return g;
}
