// 图生3D 拆件资产（pkg-ritual/assets/lighter-open.glb，与仪式页同分包）异步加载 + 按契约名装配
// 契约：节点 body / lid / insert / wheel / wick（Blender 拆件定名，LighterMesh 按名解析）。
// 资产为扫描爆炸展示态：盖子平移飞在机体右侧、内胆悬空——装配按源空间包围盒常量刚体回位。
// 【重要】全部用下方 S 常量手工推导，禁止改回运行时 Box3/matrixWorld 读框：真机/模拟器的
// 矩阵帧刷新时机不可靠，实测曾把"重定心前"的旧帧值算进位移（wheel 锚点常量定位则分毫不差）。
// 装配五件事：
//   ① 整模 rotateY(-π/2)：导出坐标宽在 Z（相机拍正面时 X 是厚度），舞台契约要宽∥X、正面+Z，
//      火轮端落 -X 左侧（对齐 procedural zippo 的铰链/轮左置取景）；
//   ② body 平移 (C,-bodyMinY,0)：组原点=机底中心（对齐 procedural 取景常数 bMinY=0/bHalfW）；
//   ③ 内胆+轮柱随宽对中、底缘没入口沿 0.04（读作从壳口升出的相连件而非悬空碎件）；
//   ④ 盖回闭盖位（右棱对齐）后绕右棱 +112° 向右下翻开、贴住机身右侧（资产盖比口沿短 ~15%，
//      小开角会横穿全宽烟囱；负角立起则脱离机身悬浮——参考图定稿为搭右式翻开）；
//   ⑤ wick 锚到烟囱口上 + wheel 语义锚点（轮柱入壳后网格不可见，火星发射位用空物体）。
import * as THREE from 'three-platformize';
import { GLTFLoader } from '../GLTFLoader';

const MODEL_PATH = 'pkg-ritual/assets/lighter-open.glb';

// 源空间包围盒实测（scripts/glb-info.js，资产更换时须重测本表）
const S = {
  bodyMinY: 0.013, bodyMaxY: 0.635,
  bodyMinZ: 0.256, bodyMaxZ: 0.979,          // 宽（导出时宽在 Z）
  insMinY: 0.915, insMaxY: 1.24, insMinZ: 0.254, insMaxZ: 1.066,
  lidMinY: 0.683, lidMinZ: -1.141, lidMaxZ: -0.532,
};
const OPEN_ANGLE = 1.658;                     // 盖绕右棱 +95°：闭盖板从口沿右棱向下翻成竖直垂挂、贴住机身右侧
                                              // （用户参考图定稿姿势。Blender 目验定角度，但脚本起始位=铰链外侧，
                                              //  与运行时闭盖位不同，故按运行时起始位换算：板向 -x 伸、转到 -y 需 +90°附近。
                                              //  +132° 会甩过头成斜插翼板；负角向上掀成悬浮薄板，均已被用户否）

// F = 装配系（组原点=机底中心）：x_F = -z_src + C，y_F = y_src - bodyMinY，z_F = x_src
const C = (S.bodyMinZ + S.bodyMaxZ) / 2;
const MOUTH_Y = S.bodyMaxY - S.bodyMinY;                  // 口沿高 ≈0.622
const HINGE_X = (S.bodyMaxZ - S.bodyMinZ) / 2;            // 右棱 ≈+0.3615
// 内胆回位世界位移：随宽对中 + 底缘没入口沿 0.04
const SEAT_DX = (S.insMinZ + S.insMaxZ) / 2 - C;
const SEAT_DY = MOUTH_Y - 0.04 - (S.insMinY - S.bodyMinY);

// 模块级缓存：会话内只加载解析一次（1.7MB/4.2 万三角面，重复进仪式页不重读）
let cache: Promise<THREE.Group> | null = null;

export function loadLighterModel(): Promise<THREE.Group> {
  if (cache) return cache;
  cache = new Promise((resolve, reject) => {
    // FileLoader 走 WechatPlatform 的 XHR 包装：包内相对路径 → fs.readFile（分包随页面/预下载就位）
    new GLTFLoader(undefined).load(MODEL_PATH, (gltf: any) => {   // manager 缺省（vendored 无默认值语法，显式 undefined）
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
  const Y_UP = new THREE.Vector3(0, 1, 0);

  // ①② 整模 upright+落地：rawScene 矩阵 = T(C,-bodyMinY,0)·Ry(-π/2)，body 落到 F 系原点
  rawScene.rotation.y = -Math.PI / 2;
  rawScene.position.set(C, -S.bodyMinY, 0);
  const C_MAT = new THREE.Matrix4().makeRotationY(-Math.PI / 2);
  C_MAT.setPosition(C, -S.bodyMinY, 0);

  // ③ 内胆+轮柱：世界位移 D=(SEAT_DX,SEAT_DY,0) → 节点局部位 = R⁻¹·D（R=rawScene 旋转；
  //    子件原生 transform 均为单位阵，纯平移节点局部即 R⁻¹·D，四元数保持单位）
  const seatLocal = new THREE.Vector3(SEAT_DX, SEAT_DY, 0).applyAxisAngle(Y_UP, Math.PI / 2);
  const insert = rawScene.getObjectByName('insert')!;
  const wheel = rawScene.getObjectByName('wheel')!;
  insert.position.copy(seatLocal);
  wheel.position.copy(seatLocal);

  // ④ 盖：F 系闭盖位平移 + 绕右棱转 OPEN_ANGLE + 面法向外移，共轭回节点局部（local = C⁻¹·M_F·C）。
  //    +95° 后盖板中面斜穿右棱面（背缘 +0.02 外/口缘 −0.03 内），外移把它整体抬到面外贴合不陷入：
  //    0.062 → 背缘 +0.08、口缘 +0.03 外浮；再大会在盖与机身间留出可见暗缝（0.112 实测过）
  const lid = rawScene.getObjectByName('lid')!;
  const closedT = new THREE.Matrix4().makeTranslation(
    HINGE_X - (-S.lidMinZ + C),               // 盖 F 右缘 (-lidMinZ+C) 对齐右棱（lidMinZ 是更负端→F 大值）
    MOUTH_Y - (S.lidMinY - S.bodyMinY),       // 盖底贴口沿
    0,                                        // 随厚对中（源 x 居中，F z 无需动）
  );
  const tilt = OPEN_ANGLE - Math.PI / 2;      // 面板偏离竖直的角
  const M_F = new THREE.Matrix4().makeTranslation(0.062 * Math.cos(tilt), 0.062 * Math.sin(tilt), 0)
    .multiply(new THREE.Matrix4().makeTranslation(HINGE_X, MOUTH_Y, 0))
    .multiply(new THREE.Matrix4().makeRotationZ(OPEN_ANGLE))
    .multiply(new THREE.Matrix4().makeTranslation(-HINGE_X, -MOUTH_Y, 0))
    .multiply(closedT);
  const M_node = new THREE.Matrix4().copy(C_MAT).invert().multiply(M_F).multiply(C_MAT);
  M_node.decompose(lid.position, lid.quaternion, lid.scale);

  g.add(rawScene);

  // ⑤a 搓轮锚点：对准可见火石轮盘（内胆网格自带的轮盘凸起，烟囱板左上、口沿上方；
  //     轮柱本体随胆入壳后不可见）。网格改名 wheelMesh 让位给锚点空物体；扫描模式
  //     update() 全静态，锚点不参与自转动画。坐标为渲染目验校准值。
  wheel.name = 'wheelMesh';
  const wheelAnchor = new THREE.Object3D();
  wheelAnchor.name = 'wheel';
  wheelAnchor.position.set(-0.24, 0.92, 0);
  g.add(wheelAnchor);

  // ⑤b wick 重锚：火苗坐烟囱口上（insert 顶 +0.03 的 F 点 → insert 局部系）
  const wick = rawScene.getObjectByName('wick')!;
  if (wick.parent !== insert) insert.add(wick);   // 挂定父级，局部推导才有确定基准
  const wickF = new THREE.Vector3(0, (S.insMaxY - S.bodyMinY) + SEAT_DY + 0.03, 0);
  const insOriginF = new THREE.Vector3(SEAT_DX, SEAT_DY, 0)
    .applyAxisAngle(Y_UP, -Math.PI / 2)
    .add(new THREE.Vector3(C, -S.bodyMinY, 0));            // insert 原点的 F 坐标
  wick.position.copy(
    new THREE.Vector3(wickF.x - insOriginF.x, wickF.y - insOriginF.y, wickF.z - insOriginF.z)
      .applyAxisAngle(Y_UP, Math.PI / 2),
  );

  // 扫描碎壳非封闭面片：背面剔除会读作破洞，双面渲染兜底（单模型 4 万面，代价可忽略）
  rawScene.traverse((o: any) => {
    if (o.isMesh && o.material) o.material.side = THREE.DoubleSide;
  });

  return g;
}
