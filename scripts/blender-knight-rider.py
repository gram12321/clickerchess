"""Build a textured, animated mounted knight using the pawn guard as its rider.

Run from the repository root with Blender 5.3.1:
  blender --background --factory-startup --python-exit-code 1 --python scripts/blender-knight-rider.py
The horse is authored as a separate base mesh; the high-detail guard rig, textures,
Idle and March clips are retained. The output is isolated in models/blender-poc/knight-rider.
"""

import argparse
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_OUTPUT = ROOT / 'models' / 'blender-poc' / 'knight-rider'
SOURCES = {'Sun': ROOT / 'models' / 'blender-poc' / 'Sun-Guard-lookdev.glb',
           'Dusk': ROOT / 'models' / 'blender-poc' / 'Dusk-Guard-lookdev.glb'}


def new_material(name, color, metallic=0.0, roughness=.76):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*color, 1)
    shader.inputs['Metallic'].default_value = metallic
    shader.inputs['Roughness'].default_value = roughness
    return mat


def place(obj, collection, parent=None):
    for old in list(obj.users_collection):
        old.objects.unlink(obj)
    collection.objects.link(obj)
    if parent:
        world = obj.matrix_world.copy()
        obj.parent = parent
        obj.matrix_world = world
    return obj


def sphere(name, center, size, mat, collection, parent, segments=20, rings=12):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, location=center)
    obj = place(bpy.context.object, collection, parent)
    obj.name = name
    obj.scale = size
    obj.data.materials.append(mat)
    for face in obj.data.polygons:
        face.use_smooth = True
    return obj


def box(name, center, dimensions, mat, collection, parent, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=center)
    obj = place(bpy.context.object, collection, parent)
    obj.name = name
    obj.dimensions = dimensions
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    if bevel:
        modifier = obj.modifiers.new('Barding bevel', 'BEVEL')
        modifier.width = bevel
        modifier.segments = 2
        obj.modifiers.new('Weighted barding normals', 'WEIGHTED_NORMAL')
    return obj


def cylinder(name, center, radius, depth, mat, collection, parent, segments=14, top_radius=None):
    top = radius if top_radius is None else top_radius
    bpy.ops.mesh.primitive_cone_add(vertices=segments, radius1=radius, radius2=top, depth=depth, location=center)
    obj = place(bpy.context.object, collection, parent)
    obj.name = name
    obj.data.materials.append(mat)
    for face in obj.data.polygons:
        face.use_smooth = len(face.vertices) > 4
    return obj


def link(name, start, end, radius, mat, collection, parent, segments=12):
    a, b = Vector(start), Vector(end)
    direction = b - a
    bpy.ops.mesh.primitive_cylinder_add(vertices=segments, radius=radius, depth=direction.length, location=(a + b) * .5)
    obj = place(bpy.context.object, collection, parent)
    obj.name = name
    obj.rotation_euler = direction.to_track_quat('Z', 'Y').to_euler()
    obj.data.materials.append(mat)
    for face in obj.data.polygons:
        face.use_smooth = len(face.vertices) > 4
    return obj


def build_horse(faction):
    scene = bpy.context.scene
    collection = bpy.data.collections.new('COL_' + faction + '_KnightHorse')
    scene.collection.children.link(collection)
    root = bpy.data.objects.new('KnightHorse_' + faction, None)
    collection.objects.link(root)
    coat = new_material('MAT_' + faction + '_HorseCoat', (.19, .12, .09) if faction == 'Sun' else (.075, .06, .07), 0, .84)
    mane = new_material('MAT_' + faction + '_Mane', (.08, .055, .045) if faction == 'Sun' else (.035, .032, .04), .1, .77)
    leather = new_material('MAT_' + faction + '_HorseLeather', (.20, .10, .055), .02, .78)
    steel = new_material('MAT_' + faction + '_HorseSteel', (.64, .72, .76) if faction == 'Sun' else (.30, .34, .38), .72, .38)
    gold = new_material('MAT_' + faction + '_HorseBrass', (.72, .48, .17), .68, .34)
    cloth = new_material('MAT_' + faction + '_HorseBlanket', (.10, .27, .50) if faction == 'Sun' else (.52, .13, .13), .04, .76)
    dark = new_material('MAT_' + faction + '_HorseShadow', (.07, .08, .09), .25, .65)

    sphere('HorseBarrel', (0, 0, .66), (.275, .47, .29), coat, collection, root, 24, 16)
    sphere('HorseShoulder', (0, .25, .70), (.23, .28, .31), coat, collection, root, 20, 14)
    link('HorseNeck', (0, .24, .69), (0, .49, 1.04), .14, coat, collection, root, 16)
    sphere('HorseJaw', (0, .50, .98), (.14, .18, .19), coat, collection, root, 18, 12)
    sphere('HorseMuzzle', (0, .68, .96), (.11, .13, .09), coat, collection, root, 18, 12)
    sphere('HorseNosePlate', (0, .745, .94), (.105, .055, .065), steel, collection, root, 16, 10)
    for side in (-1, 1):
        sphere('HorseNostril', (side * .065, .765, .955), (.012, .008, .015), dark, collection, root, 10, 8)
        sphere('HorseEyeSocket', (side * .128, .59, 1.075), (.016, .018, .023), dark, collection, root, 12, 8)
        sphere('HorseEyeStone', (side * .132, .602, 1.078), (.008, .008, .009), gold, collection, root, 10, 8)
        box('HorseEar', (side * .09, .49, 1.225), (.05, .07, .14), coat, collection, root, .012)
        link('BridleCheekStrap', (side * .13, .58, 1.06), (side * .15, .41, .82), .014, leather, collection, root, 8)
        link('BridleNoseband', (side * .14, .62, 1.00), (side * .14, .75, .94), .012, gold, collection, root, 8)
        box('BridleBuckle', (side * .14, .65, .99), (.035, .025, .04), gold, collection, root, .004)
    sphere('ForeheadChamfron', (0, .57, 1.115), (.15, .065, .12), steel, collection, root, 18, 12)
    for index in range(6):
        sphere('ManeLock', (0, .43 + index * .045, 1.07 - index * .055), (.05, .075, .095), mane, collection, root, 12, 8)
    sphere('HorseTail', (0, -.45, .70), (.065, .16, .15), mane, collection, root, 14, 10)
    for side in (-1, 1):
        link('TailPlait', (side * .02, -.53, .64), (side * .05, -.68, .49), .025, coat, collection, root, 8)

    for front in (True, False):
        for side in (-1, 1):
            y = .31 if front else -.31
            x = side * (.18 if front else .19)
            knee_y = y + (-.03 if front else .03)
            hip_z = .54 if front else .53
            knee_z = .29 if front else .31
            link('HorseUpperLeg', (x, y, hip_z), (x, knee_y, knee_z), .065, coat, collection, root, 12)
            link('HorseCannon', (x, knee_y, knee_z), (x, knee_y + .02, .095), .04, coat, collection, root, 10)
            box('HorseHoof', (x, knee_y + .045, .06), (.13, .16, .08), dark, collection, root, .012)
            box('HoofBrassBand', (x, knee_y + .03, .14), (.09, .10, .03), gold, collection, root, .006)
            sphere('KneeBoss', (x, knee_y + .02, knee_z), (.065, .055, .06), gold, collection, root, 12, 8)

    box('SaddlePad', (0, -.03, .91), (.46, .48, .12), leather, collection, root, .035)
    box('QuiltedSaddleBlanket', (0, -.06, .84), (.54, .52, .14), cloth, collection, root, .045)
    box('SaddleClothHem', (0, -.06, .765), (.55, .53, .035), gold, collection, root, .01)
    box('RearBarding', (0, -.42, .72), (.44, .16, .36), cloth, collection, root, .03)
    box('RearBardingTrim', (0, -.42, .535), (.46, .17, .035), gold, collection, root, .008)
    for side in (-1, 1):
        sphere('FlankPlate', (side * .25, -.20, .68), (.06, .25, .23), steel, collection, root, 16, 12)
        link('FlankPlateFrontRim', (side * .30, .08, .51), (side * .30, .08, .83), .012, gold, collection, root, 8)
        link('FlankPlateBackRim', (side * .30, -.30, .51), (side * .30, -.30, .83), .012, gold, collection, root, 8)
        for index in range(4):
            sphere('FlankRivet', (side * .306, -.20 + index * .045, .63), (.015, .015, .015), gold, collection, root, 8, 6)
        box('StirrupStrap', (side * .15, -.10, .65), (.035, .035, .42), leather, collection, root)
        box('StirrupIron', (side * .15, -.10, .47), (.11, .12, .035), steel, collection, root, .008)
    return root


def clear_scene():
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for collection in list(bpy.data.collections):
        bpy.data.collections.remove(collection, do_unlink=True)
    for action in list(bpy.data.actions):
        bpy.data.actions.remove(action)


def create_knight(faction, source, output):
    scene = bpy.context.scene
    bpy.ops.import_scene.gltf(filepath=str(source))
    rig = next((obj for obj in scene.objects if obj.type == 'ARMATURE' and obj.name in {'Sun Guard', 'Dusk Guard'}), None)
    if rig is None or not {'Idle', 'March'} <= set(bpy.data.actions.keys()):
        raise RuntimeError(f'{source}: expected guard armature and Idle/March animations')
    horse = build_horse(faction)
    rider = bpy.data.objects.new('KnightRider_' + faction, None)
    scene.collection.objects.link(rider)
    imported = list(scene.objects)
    for obj in imported:
        if obj == horse or obj == rider or obj.parent is not None:
            continue
        if obj.name in {'Cube'} or obj.hide_render or not obj.visible_get():
            continue
        world = obj.matrix_world.copy()
        obj.parent = rider
        obj.matrix_world = world
    rider.location.z = .68
    rider.scale = (.72, .72, .72)
    rig['clickerchess_role'] = 'knight'
    rig['clickerchess_faction'] = faction.lower()
    rig['clickerchess_visual'] = 'detailed animated guard mounted on a separately modelled barded horse'
    horse['clickerchess_role'] = 'knight_horse'
    horse['clickerchess_faction'] = faction.lower()
    scene['clickerchess_asset_set'] = 'Mounted detailed ' + faction + ' Knight'
    bpy.context.view_layer.update()
    for obj in scene.objects:
        obj.select_set(False)
    selected = [obj for obj in scene.objects if obj.type in {'MESH', 'ARMATURE', 'EMPTY'}
                and obj.visible_get() and not obj.hide_render]
    for obj in selected:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.export_scene.gltf(filepath=str(output), export_format='GLB', use_selection=True,
                              export_animations=True, export_reset_pose_bones=False)
    if not output.is_file() or output.stat().st_size == 0:
        raise RuntimeError('No mounted knight GLB was written to ' + str(output))


def build_assets(output_dir=DEFAULT_OUTPUT, overwrite=False):
    output_dir = Path(output_dir).resolve()
    output_dir.mkdir(parents=True, exist_ok=True)
    for source in SOURCES.values():
        if not source.is_file():
            raise FileNotFoundError('Missing detailed rider source: ' + str(source))
    blend_path, preview_path = output_dir / 'Knight-Rider.blend', output_dir / 'Knight-Rider-preview.png'
    exports = {faction: output_dir / f'{faction}-Knight.glb' for faction in SOURCES}
    outputs = [blend_path, preview_path, *exports.values()]
    existing = [path for path in outputs if path.exists()]
    if existing and not overwrite:
        raise FileExistsError('Refusing to overwrite mounted-knight outputs: ' + ', '.join(map(str, existing)))

    for faction, source in SOURCES.items():
        clear_scene()
        create_knight(faction, source, exports[faction])

    clear_scene()
    scene = bpy.context.scene
    preview_collection = bpy.data.collections.new('COL_KnightRider_Presentation')
    scene.collection.children.link(preview_collection)
    for index, faction in enumerate(SOURCES):
        before = set(scene.objects)
        bpy.ops.import_scene.gltf(filepath=str(exports[faction]))
        imported = [obj for obj in scene.objects if obj not in before]
        preview_root = bpy.data.objects.new('Preview_' + faction + '_Knight', None)
        preview_collection.objects.link(preview_root)
        for obj in imported:
            if obj.parent is None and obj.name != 'Cube':
                world = obj.matrix_world.copy()
                obj.parent = preview_root
                obj.matrix_world = world
        preview_root.location.x = (-.68, .68)[index]

    world = bpy.data.worlds.new('World_KnightRiderStudio')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (.08, .11, .15, 1)
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = .7
    scene.world = world
    camera_data = bpy.data.cameras.new('CAM_KnightRiderStudio')
    camera = bpy.data.objects.new('CAM_KnightRiderStudio', camera_data)
    preview_collection.objects.link(camera)
    camera.location = (0, 5.6, 2.4)
    target = Vector((0, .05, .90))
    camera.rotation_euler = (target - camera.location).to_track_quat('-Z', 'Y').to_euler()
    camera.data.type = 'ORTHO'
    camera.data.ortho_scale = 3.5
    scene.camera = camera
    for name, location, energy, size in [('Key', (-3, 3, 4), 620, 3.5), ('Fill', (3, 2, 2.4), 360, 3), ('Rim', (0, -3, 3.6), 520, 2.6)]:
        data = bpy.data.lights.new('LGT_KnightRider_' + name, 'AREA')
        data.energy, data.shape, data.size = energy, 'DISK', size
        light = bpy.data.objects.new('LGT_KnightRider_' + name, data)
        preview_collection.objects.link(light)
        light.location = location
        light.rotation_euler = (target - light.location).to_track_quat('-Z', 'Y').to_euler()
    floor = new_material('MAT_KnightRider_StudioFloor', (.055, .075, .10), 0, .86)
    bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, -.015))
    ground = place(bpy.context.object, preview_collection)
    ground.name = 'KnightRiderStudioFloor'
    ground.data.materials.append(floor)
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_x, scene.render.resolution_y, scene.render.resolution_percentage = 1100, 820, 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = str(preview_path)
    scene.view_settings.view_transform = 'AgX'
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))
    bpy.ops.render.render(write_still=True)
    print('Mounted knight outputs:')
    for path in outputs:
        print(f'  {path.name}: {path.stat().st_size:,} bytes')


def main():
    parser = argparse.ArgumentParser(description='Build animated, guard-derived mounted knights.')
    parser.add_argument('--output-dir', type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument('--overwrite', action='store_true')
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
    build_assets(args.output_dir, args.overwrite)


if __name__ == '__main__':
    main()
