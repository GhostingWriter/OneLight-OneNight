# 图生3D 资产"去手"手术脚本（Blender 5.x，配 blend-ai MCP 或 --python 直跑）
# 用法：先导入 GLB 并选中目标 mesh 为 active，然后运行本脚本。
# 原理：Tripo 类图生3D 的手与机身没有拓扑融合（互相穿插的独立壳），
#       按 baseColor 烘焙贴图采样肤色判定壳归属，删除皮肤壳。
# 注意：若源照片手指大面积包住机身，生成器会用皮肤面顶替机身面，
#       删手后机身会大面积缺失——这是素材问题，脚本会打印删减统计供判断。
import bpy
import numpy as np
from mathutils import Vector

# 肤色判定阈值（baseColor 采样均值）：暖色调且饱和度低于黄铜（防误删火石管）
R_B_MIN = 0.06     # r-b 下限：肤色暖
R_MIN = 0.12       # r 下限：排除黑色铬面
G_B_RATIO = 0.6    # (g-b)/(r-b) 上限：肤色 ~0.33，黄铜 ~0.7


def sample_table(img):
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    return px.reshape(h, w, 4)


def main():
    obj = bpy.context.view_layer.objects.active
    assert obj and obj.type == 'MESH', '先选中目标 mesh'
    img = next(n.image for n in obj.data.materials[0].node_tree.nodes
               if n.type == 'TEX_IMAGE' and n.image and 'normal' not in n.image.name.lower())
    px = sample_table(img)
    h, w = px.shape[:2]

    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.separate(type='LOOSE')
    bpy.ops.object.mode_set(mode='OBJECT')

    skins = []
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    for ob in meshes:
        me = ob.data
        if not me.uv_layers:
            continue
        uvl = me.uv_layers.active.data
        n = min(8, len(uvl))
        r = g = b = 0.0
        for i in range(n):
            uv = uvl[i].uv
            c = px[min(h - 1, int(uv[1] * h)), min(w - 1, int(uv[0] * w)), :3]
            r += float(c[0]); g += float(c[1]); b += float(c[2])
        r /= n; g /= n; b /= n
        if (r - b) > R_B_MIN and r > R_MIN and (g - b) < G_B_RATIO * (r - b):
            skins.append(ob)

    total = sum(len(o.data.polygons) for o in meshes)
    for ob in skins:
        bpy.data.objects.remove(ob, do_unlink=True)
    left = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    print(f'[remove-hand] 壳总数 {len(meshes)} | 判定皮肤 {len(skins)} 壳 '
          f'{sum(len(o.data.polygons) for o in skins)} 面 | 保留 {len(left)} 壳；'
          f'面数 {total} -> {sum(len(o.data.polygons) for o in left)}')
    print('[remove-hand] 皮肤占比过高（>50%）说明源图手遮挡了机身，建议换无手原图重生成')


main()
