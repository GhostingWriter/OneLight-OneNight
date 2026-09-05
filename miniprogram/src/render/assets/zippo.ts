// 镀铬竹影（zippo 式煤油机）v3：拉丝钢壳 + 左棱铰链翻盖 + 冲压内胆（防风孔烟囱/火石轮/黄铜火石管）
// 参照用户实拍：闭盖=整机拉丝铬钢、竹枝蚀刻跨盖缝连续分布、缝线清晰；
// 开盖=内胆升起、盖绕左棱铰链逆时针翻开立于机身左上方（铰链销在左窄边可见）
// 结构命名契约：wheel（火石轮）、wick（火焰锚点）、lid（翻盖组）、insert（内胆组）——LighterMesh 按名解析
// 坐标系：组原点=机底中心，Y 向上，+Z 朝镜头（正面）。闭盖总高 1.32（身 0.84 + 盖 0.48）
import * as THREE from 'three-platformize';
import { roundedBoxGeometry, makeKnurlTexture } from '../geo';
import { makeEnvTexture } from '../env';

const CASE_W = 0.80;     // 机宽（X）
const CASE_T = 0.28;     // 机厚（Z）：侧边圆角半径 0.125≈半厚，截面近"圆背矩形"
const CASE_R = 0.125;
const BEVEL = 0.022;     // 盖/底缘倒角
const BODY_H = 0.84;     // 下壳高（缝线位）
const LID_H = 0.48;      // 上盖高
const RISE = 0.24;       // 开盖时内胆升出量（闭盖态烟囱整体藏进下壳，避免穿模）

// 圆角矩形轮廓路径（XY 平面、居中、逆时针）
function roundedRectPath(p: any, w: number, h: number, r: number) {
  const hw = w / 2, hh = h / 2;
  p.moveTo(-hw + r, -hh);
  p.lineTo(hw - r, -hh);
  p.absarc(hw - r, -hh + r, r, -Math.PI / 2, 0, false);
  p.lineTo(hw, hh - r);
  p.absarc(hw - r, hh - r, r, 0, Math.PI / 2, false);
  p.lineTo(-hw + r, hh);
  p.absarc(-hw + r, hh - r, r, Math.PI / 2, Math.PI, false);
  p.lineTo(-hw, -hh + r);
  p.absarc(-hw + r, -hh + r, r, Math.PI, Math.PI * 1.5, false);
}

// 立式壳体几何：圆角矩形截面（宽×厚）沿 Y 挤出。Extrude 中段会被 bevelSize 向外扩，
// 预收缩 bs 后中段恰为名义截面；rotateX(-π/2) 把挤出向转为 +Y，底面落在 y=0
function caseGeometry(w: number, t: number, height: number): THREE.ExtrudeGeometry {
  const bs = BEVEL;
  const shape = new THREE.Shape();
  roundedRectPath(shape, w - 2 * bs, t - 2 * bs, Math.max(0.01, CASE_R - bs));
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height - 2 * bs,
    bevelEnabled: true, bevelThickness: bs, bevelSize: bs, bevelSegments: 3, curveSegments: 10,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, bs, 0);
  return geo;
}

// 拉丝铬钢：竖细纹（roughnessMap；材质唯一贴图，r133 单 uvTransform 走它自己）
// 铬面贴图：竖向明度渐变（下暗上亮，棚拍金属的标志性 falloff）+ 微弱竖拉丝，一张图搞定。
// r133 单 uvTransform：map 与 roughnessMap 共用变换，合并进一张免去互相打架；
// 壳体 UV 为世界单位（v∈[0,1.32]），repeat.y=1/1.32 让下壳取渐变底部、上盖取顶部，闭盖时明度连续
function makeSteelFaceTexture(): THREE.Texture {
  const c = wx.createOffscreenCanvas({ type: '2d', width: 128, height: 256 } as any);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 256, 0, 0);
  g.addColorStop(0, '#6E737C');
  g.addColorStop(0.45, '#B4B9C1');
  g.addColorStop(0.8, '#DEE1E6');
  g.addColorStop(1, '#EFF1F4');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 256);
  ctx.globalAlpha = 0.07;
  for (let x = 0; x < 128; x += 2) {
    ctx.fillStyle = x % 4 === 0 ? '#ffffff' : '#000000';
    ctx.fillRect(x, 0, 1, 256);
  }
  ctx.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c as any);
  t.encoding = (THREE as any).sRGBEncoding;   // 颜色贴图：值即屏幕色
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, 1 / 1.32);
  return t;
}

// 防风孔 alphaMap：每格 2×2 白圆（白=透孔）。烟囱 UV 为世界单位，repeat 定孔阵密度
function makeHolesTexture(): THREE.Texture {
  const c = wx.createOffscreenCanvas({ type: '2d', width: 128, height: 128 } as any);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#fff';
  const spots = [32, 96];
  for (let i = 0; i < spots.length; i++) {
    for (let j = 0; j < spots.length; j++) {
      ctx.beginPath(); ctx.arc(spots[i], spots[j], 5, 0, 6.283); ctx.fill();
    }
  }
  const t = new THREE.CanvasTexture(c as any);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(7, 10);
  return t;
}

// 竹枝蚀刻贴花：共用一套 512 高坐标系（底 311px=下壳幅、顶 180px=上盖幅、缝线处 21px 留空），
// 分别直接画进两张画布——不走 canvas→canvas drawImage（真机 2d 实现兼容性存疑，IDE 里测不出）
// 闭盖时两段竹枝在缝线处视觉连续，开盖随盖分开（同实拍）；px/world=409.6（256px=0.625 世界宽）
function makeBambooTextures(): { bodyTex: THREE.Texture; lidTex: THREE.Texture } {
  const W = 256, FULL_H = 512, BODY_H = 311, LID_H = 180;

  const ink = 'rgba(38,41,46,0.78)';
  const shine = 'rgba(238,242,246,0.16)';

  const leaf = (ctx: any, x: number, y: number, len: number, ang: number) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.5, -len * 0.15, len, 0);
    ctx.quadraticCurveTo(len * 0.5, len * 0.15, 0, 0);
    ctx.fill();
    ctx.restore();
  };

  // 竹竿：分段圆头窄条 + 节环，lean 为整体微倾（canvas y 向下，自底向上画）
  const stalk = (ctx: any, x: number, yBase: number, yTop: number, w: number, lean: number) => {
    ctx.save(); ctx.translate(x, yBase); ctx.rotate(lean);
    const segs = Math.max(3, Math.round((yBase - yTop) / 62));
    const segH = (yBase - yTop) / segs;
    for (let i = 0; i < segs; i++) {
      const bot = -i * segH - 2;
      const top = -(i + 1) * segH + 5;
      ctx.beginPath();
      ctx.moveTo(-w / 2, bot); ctx.lineTo(-w / 2, top + w / 2);
      ctx.arc(0, top + w / 2, w / 2, Math.PI, 0, false);
      ctx.lineTo(w / 2, bot); ctx.arc(0, bot, w / 2, 0, Math.PI, false);
      ctx.fill();
      ctx.fillRect(-w / 2 - 2, bot, w + 4, 3.5);   // 节环略宽出竿身
    }
    ctx.restore();
  };

  // 叶簇：绕节点扇形展开的披针叶（角度向下垂坠）
  const cluster = (ctx: any, x: number, y: number, baseAng: number, n: number, len: number) => {
    for (let i = 0; i < n; i++) {
      const ang = baseAng + (i - (n - 1) / 2) * 0.42;
      leaf(ctx, x, y, len * (0.72 + 0.28 * ((i * 7) % 4) / 3), ang);
    }
  };

  const paint = (ctx: any, color: string, dx: number, dy: number) => {
    ctx.fillStyle = color;
    ctx.save(); ctx.translate(dx, dy);
    // 主竿（左，贯穿全幅）+ 次竿（右，半高）
    stalk(ctx, 64, 506, 56, 13, 0.045);
    stalk(ctx, 138, 506, 168, 10, -0.05);
    // 节上分枝与叶簇（坐标对齐竿身节点，手工布点保证构图）
    cluster(ctx, 70, 448, 2.75, 3, 52);    // 主竿下部右伸叶
    cluster(ctx, 58, 386, 0.45, 3, 46);    // 左伸微垂
    cluster(ctx, 76, 318, 2.9, 4, 56);
    cluster(ctx, 64, 250, 0.3, 3, 44);
    cluster(ctx, 84, 190, 2.7, 3, 50);
    cluster(ctx, 142, 380, 2.8, 3, 48);    // 次竿叶
    cluster(ctx, 132, 262, 0.35, 3, 42);
    cluster(ctx, 146, 200, 2.9, 2, 40);
    // 竿顶几片立叶
    cluster(ctx, 60, 66, 4.1, 3, 44);
    cluster(ctx, 150, 176, 3.9, 2, 38);
    ctx.restore();
  };

  const paintOn = (target: any, offsetY: number) => {
    const ctx = target.getContext('2d');
    ctx.save(); ctx.translate(0, offsetY);
    paint(ctx, shine, 1.6, 1.6);   // 刻痕受光边高光（先偏移白、再叠深灰=蚀刻立体感）
    paint(ctx, ink, 0, 0);
    ctx.restore();
  };

  const bodyC = wx.createOffscreenCanvas({ type: '2d', width: W, height: BODY_H } as any);
  paintOn(bodyC, -(FULL_H - BODY_H));   // 取整幅坐标系底部 311px
  const lidC = wx.createOffscreenCanvas({ type: '2d', width: W, height: LID_H } as any);
  paintOn(lidC, 0);                     // 取整幅坐标系顶部 180px

  const mk = (cc: any): THREE.Texture => {
    const t = new THREE.CanvasTexture(cc as any);
    t.encoding = (THREE as any).sRGBEncoding;   // 颜色贴图：值即屏幕色，不标会被线性误读
    // 画布 256×311/256×180 非 2 次幂：贴花无需 mip，声明线性过滤免 WebGL1 NPOT 警告
    t.minFilter = THREE.LinearFilter;
    return t;
  };
  return { bodyTex: mk(bodyC), lidTex: mk(lidC) };
}

// 蚀刻贴花材质：深灰+降粗糙度（刻痕比铬面毛），抬 0.006 防共面闪烁，不写深度防透明排序毛刺
function makeDecalMaterial(tex: THREE.Texture): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    map: tex, transparent: true, depthWrite: false,
    roughness: 0.8, metalness: 0.4,
  });
}

export function createZippo(): THREE.Group {
  const g = new THREE.Group();

  // 钢材挂中性冷调 env：暖橙车内 env 会把 metalness=1 的镜面整体染成金铜（首版实测），
  // 冷调 env 反射读作铬钢、暖意由场景灯提供；黄铜件不挂，保留暖 env 的金色（黄铜信使的"芯"）
  const steelEnv = makeEnvTexture(true);

  const brushed = makeSteelFaceTexture();
  // 铬面：Physical 清漆层双瓣高光 + 竖向明度渐变贴图（下暗上亮）——"铬"读感的两层保障
  const chrome = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, metalness: 1.0, roughness: 0.26, map: brushed, envMap: steelEnv,
    envMapIntensity: 1.8, clearcoat: 0.6, clearcoatRoughness: 0.18,
  });
  const steel = new THREE.MeshStandardMaterial({
    color: 0xBFC3CA, metalness: 1.0, roughness: 0.40, envMap: steelEnv,
    envMapIntensity: 1.3,
  });
  const gunmetal = new THREE.MeshStandardMaterial({
    color: 0x33363B, metalness: 1.0, roughness: 0.36, envMap: steelEnv,
    bumpMap: makeKnurlTexture(), bumpScale: 0.5,
  });
  const brass = new THREE.MeshStandardMaterial({ color: 0xC0955A, metalness: 1.0, roughness: 0.4 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x24262A, metalness: 0.9, roughness: 0.55 });

  // —— 下壳 ——
  const body = new THREE.Mesh(caseGeometry(CASE_W, CASE_T, BODY_H), chrome);
  body.name = 'body';
  g.add(body);

  // 缝线：缝位一圈深色哑光细环，与壳体齐平内嵌（外扩会在开盖俯视时出露成"超出的深色边"）
  const seam = new THREE.Mesh(new THREE.BoxGeometry(CASE_W - 0.004, 0.010, CASE_T - 0.004),
    new THREE.MeshStandardMaterial({ color: 0x17181B, metalness: 0.4, roughness: 0.9 }));
  seam.position.y = BODY_H - 0.002;
  g.add(seam);

  // 口面板：开盖后露出的机身顶盖是暖主光的直射面，金属高光会把它染成棕褐色（读作"另一层板"，
  // 用户实拍反馈）。盖一块与机身同长宽的冷调铬面板（低金属度+冷 env，压掉暖光染色），烟囱/轮从中穿出
  const mouthPlate = new THREE.Mesh(new THREE.BoxGeometry(CASE_W - 0.004, 0.006, CASE_T - 0.004),
    new THREE.MeshStandardMaterial({
      color: 0xD9DEE4, metalness: 0.85, roughness: 0.32, envMap: steelEnv, envMapIntensity: 1.4,
    }));
  mouthPlate.position.y = BODY_H + 0.002;
  g.add(mouthPlate);

  // 铰链销：左侧棱上（缝位高度、轴向沿 Z 深度）——真实机铰链在左窄边，盖绕左棱逆时针翻开
  const hingePin = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.30, 10), steel);
  hingePin.rotation.x = Math.PI / 2;
  hingePin.position.set(-(CASE_W / 2) - 0.02, BODY_H, 0);
  g.add(hingePin);

  // —— 翻盖：组原点=左棱铰链（缝位、x=-0.40），壳体子件右移回机身中线，开盖绕 Z 轴逆时针翻开 ——
  const lid = new THREE.Group();
  lid.name = 'lid';
  lid.position.set(-(CASE_W / 2), BODY_H, 0);
  const lidShell = new THREE.Mesh(caseGeometry(CASE_W, CASE_T, LID_H), chrome);
  lidShell.position.set(CASE_W / 2, 0, 0);
  lid.add(lidShell);
  // 内盖衬板：开盖后盖底朝上正对俯视相机。厚度 0.032 且上移——连盖底与侧壁间的倒角环一起包进
  // 暗色里（平贴底面的薄板盖不住倒角环，暖光下铬色倒角露白条，用户实拍反馈）
  const lidInner = new THREE.Mesh(new THREE.BoxGeometry(0.802, 0.032, 0.282),
    new THREE.MeshStandardMaterial({ color: 0x17181B, metalness: 0.5, roughness: 0.9 }));
  lidInner.position.set(CASE_W / 2, 0.004, 0);
  lid.add(lidInner);
  g.add(lid);

  // —— 内胆组（开盖态坐标；闭盖整体下沉 RISE 藏进下壳）——
  const insert = new THREE.Group();
  insert.name = 'insert';

  // 内胆体：暗黄铜冲压件——顶面压到 0.78（低于壳口 0.84），俯视相机下被壳壁挡掉大半，
  // 只露烟囱周围一小圈（顶面一宽就会读作悬在盖与机身之间的"分层矩形"，用户实拍反馈）
  const brassDark = new THREE.MeshStandardMaterial({ color: 0x6E5528, metalness: 1.0, roughness: 0.7 });
  const plate = new THREE.Mesh(roundedBoxGeometry(0.50, 0.56, 0.15, 0.05), brassDark);
  plate.position.y = 0.50;
  insert.add(plate);

  // 防风烟囱：圆角矩形空筒（Extrude 带孔 Shape），alphaTest 真镂空孔阵，双面看穿
  const tubeShape = new THREE.Shape();
  roundedRectPath(tubeShape, 0.26, 0.13, 0.045);
  const tubeHole = new THREE.Path();
  roundedRectPath(tubeHole, 0.20, 0.075, 0.03);
  tubeShape.holes.push(tubeHole);
  const tubeGeo = new THREE.ExtrudeGeometry(tubeShape, {
    depth: 0.208, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006,
    bevelSegments: 2, curveSegments: 8,
  });
  tubeGeo.rotateX(-Math.PI / 2);
  tubeGeo.translate(0, 0.786, 0);   // 底部插入内胆顶面（内胆顶 0.78）
  const chimney = new THREE.Mesh(tubeGeo, new THREE.MeshStandardMaterial({
    color: 0xC9CDD4, metalness: 1.0, roughness: 0.40, envMap: steelEnv, envMapIntensity: 1.3,
    alphaMap: makeHolesTexture(), alphaTest: 0.5, side: THREE.DoubleSide,
  }));
  chimney.name = 'chimney';
  insert.add(chimney);

  // 筒内暗芯：孔阵透过看到的是暗影而非亮内壁；暖黑而非纯黑（纯黑会读作黑纸板）
  const coreShadow = new THREE.Mesh(
    new THREE.BoxGeometry(0.19, 0.20, 0.07),
    new THREE.MeshBasicMaterial({ color: 0x2A2723 })
  );
  coreShadow.position.y = 0.905;
  insert.add(coreShadow);

  // 烟囱顶板：收成与筒口齐平的"卷边"（仅比筒壁外扩一点、厚 0.012），不再读作叠上去的平板
  const cap = new THREE.Mesh(roundedBoxGeometry(0.27, 0.012, 0.135, 0.004), steel);
  cap.position.y = 1.012;
  insert.add(cap);

  // 火石轮：轮轴沿 X（rotation.z=π/2，strike 自旋契约同 bluebox），放在 -X 近侧
  // （取景偏航 +0.6 时 -X 朝镜头；+X 是被烟囱遮挡的远侧）
  const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.05, 20), gunmetal);
  wheel.rotation.z = Math.PI / 2;
  wheel.position.set(-0.16, 0.945, 0);
  wheel.name = 'wheel';
  insert.add(wheel);

  // 火石管（黄铜）+ 管顶火石螺丝帽：轮后方
  const flintTube = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.10, 10), brass);
  flintTube.position.set(-0.16, 0.87, -0.048);
  insert.add(flintTube);
  const flintCap = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.016, 8), brass);
  flintCap.position.set(-0.16, 0.925, -0.048);
  insert.add(flintCap);

  // 棉芯：烟囱中孔穿出（顶探出 ~0.09，火苗坐在筒口上沿，同实拍）；名字 wick = 火焰锚点
  const wick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.016, 0.016, 0.06, 8),
    new THREE.MeshStandardMaterial({ color: 0xE8E2D0, roughness: 0.95 })
  );
  wick.position.set(0, 1.08, 0);
  wick.name = 'wick';
  insert.add(wick);
  const wickTip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.016, 0.016, 0.01, 8),
    new THREE.MeshStandardMaterial({ color: 0x2A2118, roughness: 1 })
  );
  wickTip.position.set(0, 1.113, 0);
  insert.add(wickTip);

  // 打火杆（cam）：内胆面板前右侧的小钢片（轮在 -X 近侧后，cam 归 +X 远侧）
  const cam = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.028, 0.014), steel);
  cam.position.set(0.105, 0.815, 0.058);
  cam.rotation.z = -0.08;
  insert.add(cam);

  insert.position.y = -RISE;   // 构造即闭盖态：烟囱/轮/芯全藏进下壳
  g.add(insert);

  // —— 竹枝蚀刻贴花：下壳幅贴正面，上盖幅挂进 lid 组随盖开合 ——
  const bamboo = makeBambooTextures();
  const bodyDecal = new THREE.Mesh(new THREE.PlaneGeometry(0.625, 0.76), makeDecalMaterial(bamboo.bodyTex));
  bodyDecal.position.set(0, 0.435, CASE_T / 2 + 0.006);
  g.add(bodyDecal);
  const lidDecal = new THREE.Mesh(new THREE.PlaneGeometry(0.625, 0.44), makeDecalMaterial(bamboo.lidTex));
  lidDecal.position.set(CASE_W / 2, 0.25, CASE_T / 2 + 0.006);   // 盖正面（组内 x 右移回中线）壳面外 0.006
  lid.add(lidDecal);

  return g;
}
