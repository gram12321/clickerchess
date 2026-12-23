"""Create a board-scale pawn variant from an imported guard blend.

Example (from the repository root):
  blender --background models/blender-poc/Sun-Guard-improved.blend --python-exit-code 1 --python scripts/blender-pawn-lookdev.py
Outputs are separate from the source and are never overwritten.
"""
import argparse
import sys
from collections import defaultdict
from pathlib import Path

import bpy
from mathutils import Vector


parser = argparse.ArgumentParser()
parser.add_argument('--output-dir', type=Path, default=Path(__file__).resolve().parent.parent / 'models' / 'blender-poc')
parser.add_argument('--reference-glb', type=Path, help='Optional unbatched export for verification')
args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
scene = bpy.context.scene
rigs = [o for o in scene.objects if o.type == 'ARMATURE' and o.name in {'Sun Guard', 'Dusk Guard'}]
if len(rigs) != 1:
    raise SystemExit('Open one imported Sun Guard or Dusk Guard blend before running this script')
rig = rigs[0]
sun = rig.name == 'Sun Guard'
name = 'Sun-Guard' if sun else 'Dusk-Guard'
out = args.output_dir.resolve()
outputs = {kind: out / f'{name}-lookdev{suffix}' for kind, suffix in {
    'blend': '.blend', 'glb': '.glb', 'front': '-front.png', 'back': '-back.png',
}.items()}
source_blend = Path(bpy.data.filepath).resolve() if bpy.data.filepath else None
reference = args.reference_glb.resolve() if args.reference_glb else None
if source_blend and source_blend in [*outputs.values(), reference]:
    raise SystemExit('Refusing to overwrite the input Blender file')
if reference and reference.suffix.lower() != '.glb':
    raise SystemExit('The optional reference must be a .glb file')
if reference in outputs.values():
    raise SystemExit('The optional reference must be separate from the lookdev outputs')
if any(path.exists() for path in [*outputs.values(), *([reference] if reference else [])]):
    raise SystemExit('Refusing to overwrite an existing output; choose a fresh output directory')
if reference and not reference.parent.is_dir():
    raise SystemExit('The optional reference output directory must already exist')
out.mkdir(parents=True, exist_ok=True)
if scene.render.fps != 120 or not {'Idle', 'March'} <= set(bpy.data.actions.keys()):
    raise SystemExit('Expected the 120 fps imported guard with Idle and March actions')
scene.frame_set(0)
bpy.context.view_layer.update()


def reshape(obj, scale, pivot, offset=(0, 0, 0)):
    obj.data = obj.data.copy()
    for vertex in obj.data.vertices:
        for axis in range(3):
            vertex.co[axis] = pivot[axis] + (vertex.co[axis] - pivot[axis]) * scale[axis] + offset[axis]
    obj.data.update()


def midpoint(mesh, axis):
    values = [vertex.co[axis] for vertex in mesh.vertices]
    return (min(values) + max(values)) / 2


# Emphasize the shapes visible from the battlefield's elevated rear camera.
emblem = bpy.data.objects['Sunburst' if sun else 'Diamond star']
emblem_pivot = tuple(midpoint(emblem.data, axis) for axis in range(3))
reshape(emblem, (1.18, 1, 1.12), emblem_pivot, (0, -0.002, 0))
pennon = bpy.data.objects['Pennon']
flags = [child for child in pennon.children if child.type == 'MESH']
if len(flags) != 1:
    raise SystemExit('Expected one pennon mesh')
flag = flags[0]
flag_top = max(vertex.co.z for vertex in flag.data.vertices)
reshape(flag, (1.28, 1, 1.12), (0, 0, flag_top))
if sun:
    crest = bpy.data.objects['Swept crest']
    crest_pivot = (midpoint(crest.data, 0), midpoint(crest.data, 1), min(v.co.z for v in crest.data.vertices))
    reshape(crest, (1.30, 1, 1.16), crest_pivot)

# Slightly broader highlights preserve the steel forms without changing the palette.
for object_name in (('Kettle helm' if sun else 'Fluted sallet'), 'Fluted cuirass'):
    material = bpy.data.objects[object_name].data.materials[0]
    shader = material.node_tree.nodes.get('Principled BSDF')
    roughness = shader.inputs['Roughness']
    if roughness.is_linked:
        raise SystemExit(f'Expected an editable roughness input on {material.name}')
    roughness.default_value = min(1.0, roughness.default_value + 0.06)

scene['clickerchess_role'] = 'pawn'
scene['clickerchess_variant'] = 'board-scale lookdev'
scene['clickerchess_animation'] = 'Idle and March; in-place, with board travel supplied by the renderer'
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(outputs['blend']))


def export(path):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in scene.objects:
        if obj.type in {'MESH', 'ARMATURE', 'EMPTY'} and obj.visible_get() and not obj.hide_render:
            obj.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', use_selection=True,
                              export_animations=True, export_reset_pose_bones=False)
    if not path.is_file() or path.stat().st_size == 0:
        raise RuntimeError(f'No GLB was exported to {path}')


if reference:
    export(reference)
    scene.frame_set(0)
    bpy.context.view_layer.update()

# Only merge static meshes with identical transform ownership and attributes.
def compatible_groups():
    groups = defaultdict(list)
    for obj in scene.objects:
        if (obj.type != 'MESH' or not obj.parent or obj.hide_render or not obj.visible_get()
                or len(obj.data.materials) != 1 or not obj.data.materials[0]
                or len(obj.modifiers) or obj.data.shape_keys or len(obj.vertex_groups) or obj.animation_data):
            continue
        layers = (tuple(layer.name for layer in obj.data.uv_layers),
                  tuple((layer.name, layer.data_type, layer.domain) for layer in obj.data.color_attributes))
        groups[(obj.parent, obj.parent_type, obj.parent_bone, obj.data.materials[0], layers)].append(obj)
    return [objects for objects in groups.values() if len(objects) > 1]


def triangles():
    return sum(len(poly.vertices) - 2 for obj in scene.objects if obj.type == 'MESH'
               and not obj.hide_render and obj.visible_get() for poly in obj.data.polygons)


before = triangles()
merged = 0
for objects in compatible_groups():
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    merged += len(objects) - 1
if triangles() != before:
    raise RuntimeError('Rigid mesh batching changed the triangle count')

export(outputs['glb'])

# A neutral studio is temporary and is not included in the saved blend or GLB.
scene.render.engine = 'BLENDER_EEVEE'
scene.render.resolution_x = scene.render.resolution_y = 800
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
world = bpy.data.worlds.new('Lookdev world')
world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = (.12, .15, .20, 1)
world.node_tree.nodes['Background'].inputs['Strength'].default_value = .6
scene.world = world
target = Vector((0, 0, .7))
camera = bpy.data.objects.new('Lookdev camera', bpy.data.cameras.new('Lookdev camera'))
scene.collection.objects.link(camera)
camera.data.type = 'ORTHO'
camera.data.ortho_scale = 1.8
scene.camera = camera
lights = []
for light_name, energy, size in [('Key', 450, 4), ('Fill', 250, 3), ('Rim', 400, 3)]:
    data = bpy.data.lights.new(light_name, 'AREA')
    data.energy = energy
    data.shape = 'DISK'
    data.size = size
    obj = bpy.data.objects.new(light_name, data)
    scene.collection.objects.link(obj)
    lights.append(obj)
for side, sign in [('front', 1), ('back', -1)]:
    camera.location = (2, sign * 4.5, 2.4)
    camera.rotation_euler = (target - camera.location).to_track_quat('-Z', 'Y').to_euler()
    for light, location in zip(lights, [(0, sign * 3, 4), (-3, sign, 2), (1, -sign * 3, 3)]):
        light.location = location
        light.rotation_euler = (target - light.location).to_track_quat('-Z', 'Y').to_euler()
    scene.render.filepath = str(outputs[side])
    bpy.ops.render.render(write_still=True)

print(f'{name}: {before} triangles; batched {merged} rigid meshes; outputs: {outputs}')
