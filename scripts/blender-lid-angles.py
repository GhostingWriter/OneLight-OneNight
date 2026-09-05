# 盖子开合角候选渲染：同一相机渲染 4 个候选角，与用户参考图并排目验选型
# 运行：blender.exe --background --python scripts/blender-lid-angles.py
import bpy, math, json
from mathutils import Vector, Matrix

SRC = r"D:\Zcode workspace\smoke-miniprogram\lighter-open.glb"
OUT = r"D:\Zcode workspace\smoke-miniprogram\scripts\lid-angle-{}.png"
ANGLES = [-112, -118, -124]   # 度：负角域=盖板翻下竖垂（参考图姿势）；正角域=立起后仰（已否）
HINGE_OFFSET = (0.112 * math.sin(math.radians(58)), 0.112 * math.cos(math.radians(58)))  # (Δy, Δz) 内面搭壁角

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)

objs = {ob.name.split('.')[0]: ob for ob in bpy.data.objects if ob.type in ('MESH', 'EMPTY')}
body, lid, insert, wheel, wick = (objs.get(n) for n in ['body', 'lid', 'insert', 'wheel', 'wick'])

# 剔除导出自带的相机灯（若有）
for ob in list(bpy.data.objects):
    if ob.type in ('CAMERA', 'LIGHT'):
        bpy.data.objects.remove(ob, do_unlink=True)

# 闭盖位平移量（Blender 系）：盖在 +y_b 侧（y 0.532~1.141），其 -y 边（0.532）对齐口沿右棱
# y=-0.256 → LID_DY = -0.788；盖底 z 贴口沿 → LID_DZ = 0.623-0.683 = -0.060
LID_DY = -0.256 - 0.532   # -0.788
LID_DZ = 0.623 - 0.683    # -0.060

# 内胆+轮柱落座（目验近似：降 0.32、对中）
for n in ('insert', 'wheel'):
    objs[n].location.z -= 0.32
insert.location.y += 0.0
# wick 放烟囱口
wick.location = (0.0, 0.0, 0.937)

# 相机：前左上 3/4 位（TRACK_TO 约束保证瞄准模型中心）
cam_data = bpy.data.cameras.new('Cam')
cam = bpy.data.objects.new('Cam', cam_data)
bpy.context.collection.objects.link(cam)
cam.location = (1.4, 2.0, 1.5)
target = bpy.data.objects.new('CamTarget', None)
bpy.context.collection.objects.link(target)
target.location = (0.1, -0.55, 0.5)
con = cam.constraints.new('TRACK_TO')
con.target = target
bpy.context.scene.camera = cam

sun = bpy.data.lights.new('Sun', 'SUN')
sun.energy = 3
sun_ob = bpy.data.objects.new('Sun', sun)
bpy.context.collection.objects.link(sun_ob)
sun_ob.rotation_euler = (math.radians(45), 0, math.radians(-30))

bpy.context.scene.render.engine = 'BLENDER_WORKBENCH'
bpy.context.scene.display.shading.light = 'STUDIO'
bpy.context.scene.render.resolution_x = 640
bpy.context.scene.render.resolution_y = 640

hinge = Vector((0.0, -0.256, 0.623))   # 口沿右棱（x_b 向铰链线）

lid_loc0 = Vector(lid.location)
lid_base = lid.matrix_world.copy()     # 原始世界矩阵（恒等+原点）
T = Matrix.Translation
for deg in ANGLES:
    th = math.radians(deg)
    lid.matrix_world = (
        T(hinge)
        @ Matrix.Rotation(th, 4, 'X')
        @ T(Vector((0.0, LID_DY, LID_DZ)) - hinge)
        @ lid_base
    )
    lid.matrix_world = T(Vector((0.0, HINGE_OFFSET[0], HINGE_OFFSET[1]))) @ lid.matrix_world
    bpy.context.scene.render.filepath = OUT.format(deg)
    bpy.ops.render.render(write_still=True)
    print('rendered', deg, 'lid_origin', tuple(round(x, 3) for x in lid.matrix_world.to_translation()))

print('ALL_DONE')
