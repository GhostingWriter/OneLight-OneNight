# 扫描资产碎片清理（安全子集）：删除"小且远离一切其他几何"的悬浮连通域
# 判定：组件面数 < 200 且 其全部顶点到"除自身外其他组件"的最近顶点距离 > 2cm → 删。
# 距离基准是全体其他组件（而非主组件）——碎片化壳体的相邻补丁天然贴邻不会被误删
# （首版只对主组件测距，误删了盖子边角补丁造成破洞，已改）。
# 运行：blender.exe --background --python scripts/blender-clean-debris.py
import bpy, bmesh, json
from mathutils import kdtree

SRC = r"D:\Zcode workspace\smoke-miniprogram\lighter-open.glb"
DST = r"D:\Zcode workspace\smoke-miniprogram\miniprogram\pkg-ritual\assets\lighter-open.glb"
MIN_FACES = 200
MIN_DIST = 0.02

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)

report = {}
mesh_names = [ob.name for ob in bpy.data.objects if ob.type == 'MESH']

for name in mesh_names:
    ob = bpy.data.objects[name]
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.faces.ensure_lookup_table()
    bm.verts.ensure_lookup_table()

    # 连通域标号（面邻接）
    comp_of = {}
    comps = []
    for f in bm.faces:
        if f.index in comp_of:
            continue
        cid = len(comps)
        stack = [f]
        comp_of[f.index] = cid
        faces = []
        while stack:
            cur = stack.pop()
            faces.append(cur)
            for e in cur.edges:
                for of in e.link_faces:
                    if of.index not in comp_of:
                        comp_of[of.index] = cid
                        stack.append(of)
        comps.append(faces)

    if len(comps) <= 1:
        report[name] = {'components': 1, 'deleted_faces': 0}
        bm.free()
        continue

    # 顶点→组件映射 + 全体顶点 KD-tree（世界系）
    mw = ob.matrix_world
    vert_comp = {}
    for ci, faces in enumerate(comps):
        for f in faces:
            for v in f.verts:
                vert_comp[v.index] = ci
    kd = kdtree.KDTree(len(bm.verts))
    for v in bm.verts:
        kd.insert(mw @ v.co, v.index)
    kd.balance()

    # 判定：候选（<MIN_FACES 面）组件的每个顶点，找"其他组件"的最近顶点——
    # 整组到任何其他组件都超 MIN_DIST 才是真悬浮屑
    to_delete = []
    for ci, faces in enumerate(comps):
        if ci == 0 and faces is comps[0]:
            continue   # 主组件（面数最大）永不删
        if len(faces) >= MIN_FACES:
            continue
        far = True
        for f in faces:
            for v in f.verts:
                w = mw @ v.co
                _co, idx, dist = kd.find(w, filter=lambda i: vert_comp[i] != ci)
                if idx is not None and dist <= MIN_DIST:
                    far = False
                    break
            if not far:
                break
        if far:
            to_delete.extend(faces)

    bmesh.ops.delete(bm, geom=to_delete, context='FACES')
    bm.to_mesh(ob.data)   # 写回网格（漏掉这步删除不生效）
    ob.data.update()
    report[name] = {'components': len(comps), 'deleted_faces': len(to_delete)}
    bm.free()

# 重导出（JPEG 贴图控体积；Y-up 往返一致）
bpy.ops.export_scene.gltf(
    filepath=DST,
    export_format='GLB',
    export_image_format='JPEG',
    export_apply=False,
    export_yup=True,
)
print('CLEAN_REPORT:' + json.dumps(report))
