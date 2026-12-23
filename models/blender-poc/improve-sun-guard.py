"""Create a separately saved Sun Guard variant, GLB and studio preview.

Run: blender --background models/blender-poc/Sun-Guard.blend --python models/blender-poc/improve-sun-guard.py
The input is never saved; all additions are parented to existing rig bones.
"""
from pathlib import Path

import bpy
from mathutils import Vector

root = Path(__file__).resolve().parent
scene = bpy.context.scene
rig = bpy.data.objects['Sun Guard']
assert rig.type == 'ARMATURE' and {'Head', 'Torso'} <= set(rig.data.bones.keys())

gold = bpy.data.materials.new('MAT_SunGuard_AccentGold')
gold.diffuse_color = (0.68, 0.39, 0.09, 1)
gold.use_nodes = True
shader = gold.node_tree.nodes.get('Principled BSDF')
shader.inputs['Base Color'].default_value = gold.diffuse_color
shader.inputs['Metallic'].default_value = 0.75
shader.inputs['Roughness'].default_value = 0.3


def stud(name, location, scale, bone):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(gold)
    for face in obj.data.polygons:
        face.use_smooth = True
    world = obj.matrix_world.copy()
    obj.parent = rig
    obj.parent_type = 'BONE'
    obj.parent_bone = bone
    obj.matrix_world = world
    return obj


# Small metallic fasteners reinforce the existing gold-on-steel visual language.
for index, x in enumerate((-0.105, -0.065, 0.065, 0.105)):
    stud('SM_BeltRivet_%02d' % index, (x, 0.151 - abs(x) * 0.18, 0.735), (0.009, 0.006, 0.009), 'Torso')
for index, x in enumerate((-0.05, -0.025, 0.0, 0.025, 0.05)):
    stud('SM_HelmRivet_%02d' % index, (x + 0.035, 0.126 - abs(x) * 0.18, 1.165), (0.005, 0.004, 0.005), 'Head')

# Save the authored asset before adding the temporary presentation rig.
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(root / 'Sun-Guard-improved.blend'))

# Preserve both original rigs, bone parenting and actions in the glTF export.
bpy.ops.object.select_all(action='DESELECT')
for obj in scene.objects:
    if obj.type in {'MESH', 'ARMATURE', 'EMPTY'} and obj.visible_get() and not obj.hide_render:
        obj.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(root / 'Sun-Guard-improved.glb'), export_format='GLB', use_selection=True, export_animations=True, export_reset_pose_bones=False)

# Temporary, in-memory-only studio setup; never saved into the improved asset.
for obj in scene.objects:
    if obj.type in {'LIGHT', 'CAMERA'}:
        obj.hide_render = True
scene.render.engine = 'CYCLES'
scene.cycles.samples = 32
scene.cycles.use_denoising = True
scene.render.resolution_x = scene.render.resolution_y = 800
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.filepath = str(root / 'Sun-Guard-improved-preview.png')
scene.world = bpy.data.worlds.new('Preview world')
scene.world.use_nodes = True
background = scene.world.node_tree.nodes.get('Background')
background.inputs['Color'].default_value = (0.12, 0.15, 0.20, 1)
background.inputs['Strength'].default_value = 0.6
camera_data = bpy.data.cameras.new('Preview camera')
camera = bpy.data.objects.new('Preview camera', camera_data)
scene.collection.objects.link(camera)
camera.location = (2.0, 4.5, 2.4)
target = Vector((0, 0, 0.7))
camera.rotation_euler = (target - camera.location).to_track_quat('-Z', 'Y').to_euler()
camera_data.type = 'ORTHO'
camera_data.ortho_scale = 1.8
scene.camera = camera
for name, location, energy, size in [('Key', (0, 3, 4), 450, 4), ('Fill', (-3, 1, 2), 250, 3), ('Rim', (1, -3, 3), 400, 3)]:
    data = bpy.data.lights.new(name, 'AREA')
    data.energy = energy
    data.shape = 'DISK'
    data.size = size
    light = bpy.data.objects.new(name, data)
    scene.collection.objects.link(light)
    light.location = location
    light.rotation_euler = (target - light.location).to_track_quat('-Z', 'Y').to_euler()
bpy.ops.render.render(write_still=True)
