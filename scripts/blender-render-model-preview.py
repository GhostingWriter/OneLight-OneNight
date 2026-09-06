"""Render transparent catalog previews from source GLB files with Blender 5.x.

Usage:
  blender --factory-startup --background --python scripts/blender-render-model-preview.py -- \
    --input glb/lighter1.glb --output preview.png --kind lighter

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

    meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    if not meshes:
        raise RuntimeError(f"No renderable mesh in {source}")

    low, high = world_bounds(meshes)
    center = (low + high) * 0.5
    dimensions = high - low
    root = bpy.data.objects.new("preview-root", None)
    bpy.context.scene.collection.objects.link(root)
    top_level = [obj for obj in bpy.context.scene.objects if obj != root and obj.parent is None]
    for obj in top_level:
        obj.parent = root
    root.location = -center

    largest = max(dimensions)
    root.scale = Vector((2.0 / largest,) * 3)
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
