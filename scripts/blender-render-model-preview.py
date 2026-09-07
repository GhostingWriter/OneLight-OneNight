"""Render transparent catalog previews from source GLB files with Blender 5.x.

Usage:
  blender --factory-startup --background --python scripts/blender-render-model-preview.py -- \
    --input glb/lighter1.glb --output preview.png --kind lighter

Canonical poster sources (docs/assets/model-posters, silver-classic pose —
body leans toward screen left and into the scene, user-picked 2026-09-07):
  lighter1: --upright-pca --yaw -12 --lean-x -6 --lean-y -18
  lighter4: --upright-pca --yaw -60 --lean-x -6 --lean-y -18

The source file is imported read-only.  Framing is derived from its world-space
bounds, so the script also works after the runtime mesh has been simplified.
"""

import argparse
import os
import sys

import bpy
from mathutils import Vector


def args_after_separator():
    argv = sys.argv
    return argv[argv.index("--") + 1 :] if "--" in argv else []


def parse_args():
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--kind", choices=("lighter", "ashtray"), default="lighter")
    parser.add_argument("--size", type=int, default=768)
    # Some source scans lie on their side in raw GLTF space.  The runtime fixes
    # them via LIGHTER_MODEL_CONFIGS z-turns; a gltf-space Z rotation equals a
    # Blender-space Y rotation of the negated angle, so posters can stand the
    # model up the same way before framing.
    parser.add_argument("--pre-rot-x", type=float, default=0.0, help="degrees about Blender X, applied before framing")
    parser.add_argument("--pre-rot-y", type=float, default=0.0, help="degrees about Blender Y, applied before framing")
    parser.add_argument("--pre-rot-z", type=float, default=0.0, help="degrees about Blender Z, applied before framing")
    parser.add_argument("--upright-pca", action="store_true", help="align the longest vertex principal axis to world Z (fixes scans whose long axis is tilted off the coordinate axis)")
    parser.add_argument("--flip180", action="store_true", help="180-degree turn about the world X axis after standing (head down -> head up)")
    parser.add_argument("--lean-x", type=float, default=0.0, help="degrees about world X applied after standing; negative tips the top away from the camera (inward)")
    parser.add_argument("--lean-y", type=float, default=0.0, help="degrees about world Y applied after standing; negative tips the top toward screen left")
    parser.add_argument("--yaw", type=float, default=0.0, help="degrees about the world-vertical Z axis, applied after the pre-rotation")
    return parser.parse_args(args_after_separator())


def look_at(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()


def world_bounds(objects):
    points = [obj.matrix_world @ Vector(corner) for obj in objects for corner in obj.bound_box]
    low = Vector((min(p.x for p in points), min(p.y for p in points), min(p.z for p in points)))
    high = Vector((max(p.x for p in points), max(p.y for p in points), max(p.z for p in points)))
    return low, high


def add_area_light(name, location, energy, size, color):
    data = bpy.data.lights.new(name=name, type="AREA")
    data.energy = energy
    data.shape = "DISK"
    data.size = size
    data.color = color
    light = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(light)
    light.location = location
    look_at(light, (0, 0, 0))
    return light


def main():
    opts = parse_args()
    source = os.path.abspath(opts.input)
    output = os.path.abspath(opts.output)
    os.makedirs(os.path.dirname(output), exist_ok=True)

    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    bpy.ops.import_scene.gltf(filepath=source)

    root = bpy.data.objects.new("preview-root", None)
    bpy.context.scene.collection.objects.link(root)
    top_level = [obj for obj in bpy.context.scene.objects if obj != root and obj.parent is None]
    for obj in top_level:
        obj.parent = root
    import math

    from mathutils import Quaternion, Vector

    total = Quaternion((1, 0, 0), math.radians(opts.lean_x)) @ Quaternion((0, 1, 0), math.radians(opts.lean_y))
    total @= Quaternion((0, 0, 1), math.radians(opts.yaw + opts.pre_rot_z))
    if opts.flip180:
        total @= Quaternion((1, 0, 0), math.pi)
    if opts.upright_pca:
        import numpy as np

        pts = []
        for obj in bpy.context.scene.objects:
            if obj.type != "MESH":
                continue
            for vertex in obj.data.vertices:
                pts.append(obj.matrix_world @ vertex.co)
        cloud = np.array([tuple(p) for p in pts])
        cloud -= cloud.mean(axis=0)
        values, vectors = np.linalg.eigh((cloud.T @ cloud) / len(cloud))
        long_axis = Vector(vectors[:, int(np.argmax(values))]).normalized()
        if long_axis.z < 0:
            long_axis = -long_axis
        print("PCA_LONG_AXIS", tuple(round(v, 4) for v in long_axis))
        total @= long_axis.rotation_difference(Vector((0, 0, 1)))
    total @= Quaternion((0, 1, 0), math.radians(opts.pre_rot_y))
    total @= Quaternion((1, 0, 0), math.radians(opts.pre_rot_x))
    root.rotation_euler = total.to_euler()
    bpy.context.view_layer.update()

    meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    if not meshes:
        raise RuntimeError(f"No renderable mesh in {source}")
    low, high = world_bounds(meshes)
    center = (low + high) * 0.5
    dimensions = high - low

    largest = max(dimensions)
    root.scale = Vector((2.0 / largest,) * 3)
    root.location = -center
    bpy.context.view_layer.update()

    camera_data = bpy.data.cameras.new("Camera")
    camera = bpy.data.objects.new("Camera", camera_data)
    bpy.context.scene.collection.objects.link(camera)
    bpy.context.scene.camera = camera
    camera_data.type = "ORTHO"
    camera_data.lens = 52
    if opts.kind == "ashtray":
        camera.location = (3.8, -5.2, 4.2)
        camera_data.ortho_scale = 2.8
    else:
        camera.location = (3.6, -6.5, 2.4)
        # Portrait objects need a little more breathing room around the lid.
        camera_data.ortho_scale = 2.55
    look_at(camera, (0, 0, 0))

    add_area_light("Key", (4.5, -4.0, 6.0), 950, 4.0, (1.0, 0.84, 0.66))
    add_area_light("Fill", (-4.0, -2.0, 2.8), 600, 5.0, (0.62, 0.74, 1.0))
    add_area_light("Rim", (1.0, 4.0, 5.0), 800, 3.0, (1.0, 0.58, 0.30))

    scene = bpy.context.scene
    # Blender 5.2 LTS currently exposes the Eevee engine enum without the
    # historical "_NEXT" suffix.  Fall back for older 4.x builds.
    try:
        scene.render.engine = "BLENDER_EEVEE"
    except TypeError:
        scene.render.engine = "BLENDER_EEVEE_NEXT"
    scene.render.resolution_x = opts.size
    scene.render.resolution_y = opts.size
    scene.render.resolution_percentage = 100
    extension = os.path.splitext(output)[1].lower()
    scene.render.image_settings.file_format = "WEBP" if extension == ".webp" else "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.quality = 88
    scene.render.film_transparent = True
    scene.render.filepath = output
    scene.render.resolution_percentage = 100
    scene.render.image_settings.color_depth = "8"
    scene.render.film_transparent = True
    scene.world.color = (0.012, 0.009, 0.007)
    scene.view_settings.look = "AgX - Medium High Contrast"

    for obj in meshes:
        obj.select_set(True)
        for slot in obj.material_slots:
            if slot.material:
                slot.material.diffuse_color[3] = 1.0

    bpy.ops.render.render(write_still=True)
    print(
        "PREVIEW",
        os.path.basename(source),
        "bounds",
        tuple(round(v, 5) for v in dimensions),
        "->",
        output,
    )


if __name__ == "__main__":
    main()
