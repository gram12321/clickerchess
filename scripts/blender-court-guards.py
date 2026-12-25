"""Build textured, rigged Blender court roles from the approved pawn-guard assets.

Run from the repository root with Blender 5.3.1:
  blender --background --factory-startup --python-exit-code 1 --python scripts/blender-court-guards.py
The original guard GLBs are imported as a common high-detail base, then the
four court roles get distinctive, bone-parented crown/mitre/tower gear. Outputs
are isolated under models/blender-poc/court-guards. Pass --overwrite to replace.
"""

import argparse
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_OUTPUT = ROOT / 'models' / 'blender-poc' / 'court-guards'
SOURCES = {
    'Sun': ROOT / 'models' / 'blender-poc' / 'Sun-Guard-lookdev.glb',
    'Dusk': ROOT / 'models' / 'blender-poc' / 'Dusk-Guard-lookdev.glb',
}
ROLES = ('Rook', 'Bishop', 'Queen', 'King')
FACTIONS = ('Sun', 'Dusk')


def material(name, color, metallic=.65, roughness=.38):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*color, 1)
    shader.inputs['Metallic'].default_value = metallic
    shader.inputs['Roughness'].default_value = roughness
    return mat


def attach_to_bone(obj, rig, bone):
    obj['clickerchess_anchor_bone'] = bone
    return obj


def sphere(name, location, scale, mat, rig, bone, segments=20, rings=12):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    obj.data.materials.append(mat)
    for face in obj.data.polygons:
        face.use_smooth = True
    return attach_to_bone(obj, rig, bone)


def box(name, location, dimensions, mat, rig, bone, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = dimensions
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    if bevel:
        modifier = obj.modifiers.new('Soft forged edges', 'BEVEL')
        modifier.width = bevel
        modifier.segments = 2
        obj.modifiers.new('Weighted corner normals', 'WEIGHTED_NORMAL')
    return attach_to_bone(obj, rig, bone)


def cylinder(name, location, radius, depth, mat, rig, bone, vertices=16, top_radius=None):
    top = radius if top_radius is None else top_radius
    bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=radius, radius2=top, depth=depth, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(mat)
    for face in obj.data.polygons:
        face.use_smooth = len(face.vertices) > 4
    return attach_to_bone(obj, rig, bone)


def link(name, start, end, radius, mat, rig, bone, vertices=10):
    a, b = Vector(start), Vector(end)
    direction = b - a
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=direction.length, location=(a + b) * .5)
    obj = bpy.context.object
    obj.name = name
    obj.rotation_euler = direction.to_track_quat('Z', 'Y').to_euler()
    obj.data.materials.append(mat)
    return attach_to_bone(obj, rig, bone)


def torus(name, location, major, minor, mat, rig, bone, vertical=False):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, major_segments=24,
                                     minor_segments=8, location=location)
    obj = bpy.context.object
    obj.name = name
    if vertical:
        obj.rotation_euler.x = math.pi / 2
    obj.data.materials.append(mat)
    for face in obj.data.polygons:
        face.use_smooth = True
    return attach_to_bone(obj, rig, bone)


def shield_panel(name, location, width, height, thickness, mat, rig, bone, crenellated=False):
    x, y, z = location
    outline = [(-.50, .40), (-.34, .40), (-.34, .50), (-.12, .50), (-.12, .40),
               (.12, .40), (.12, .50), (.34, .50), (.34, .40), (.50, .40),
               (.50, -.12), (.34, -.36), (0, -.54), (-.34, -.36), (-.50, -.12)] if crenellated else [
        (-.48, .40), (.48, .40), (.48, -.12), (.30, -.40), (0, -.56), (-.30, -.40), (-.48, -.12)]
    count = len(outline)
    vertices = [(x + px * width, y + depth, z + pz * height)
                for depth in (-thickness / 2, thickness / 2) for px, pz in outline]
    faces = [tuple(reversed(range(count))), tuple(range(count, 2 * count))]
    faces.extend((index, (index + 1) % count, (index + 1) % count + count, index + count)
                 for index in range(count))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bevel = obj.modifiers.new('Enamelled edge bevel', 'BEVEL')
    bevel.width = .008
    bevel.segments = 2
    obj.modifiers.new('Weighted shield normals', 'WEIGHTED_NORMAL')
    return attach_to_bone(obj, rig, bone)


def hide_existing_plume(scene):
    for obj in scene.objects:
        if obj.name == 'Swept crest' or obj.name == 'Pennon' or obj.name == 'Mesh_58':
            obj.hide_render = True
            obj.hide_set(True)


def add_role_details(role, faction, rig):
    prefix = f'SM_{faction}_{role}'
    gold = material(f'MAT_{faction}_{role}_Brass', (.72, .48, .17), .72, .32)
    steel = material(f'MAT_{faction}_{role}_Steel', (.69, .76, .79) if faction == 'Sun' else (.36, .39, .42), .76, .34)
    dark = material(f'MAT_{faction}_{role}_Gunmetal', (.13, .17, .20), .68, .42)
    cloth_color = (.10, .27, .50) if faction == 'Sun' else (.52, .13, .13)
    cloth = material(f'MAT_{faction}_{role}_Heraldry', cloth_color, .06, .72)
    hide_existing_plume(bpy.context.scene)
    rig['clickerchess_role'] = role.lower()
    rig['clickerchess_faction'] = faction.lower()
    rig['clickerchess_visual'] = 'textured pawn-guard body with bone-parented role silhouette and armor details'

    if role == 'Rook':
        # A stepped castle visor, reinforced shoulders and tall, battlemented tower shield.
        for side in (-1, 1):
            sphere(prefix + '_TowerPauldron', (side * .205, .015, .96), (.145, .15, .12), steel, rig, 'Torso')
            link(prefix + '_PauldronRim', (side * .30, .055, .92), (side * .30, .055, 1.02), .012, gold, rig, 'Torso')
        for x in (-.105, -.035, .035, .105):
            box(prefix + '_CrenellatedHelm', (x, .045, 1.27), (.05, .09, .12), steel, rig, 'Head', .008)
        cylinder(prefix + '_HelmCrownBand', (0, .025, 1.245), .135, .045, gold, rig, 'Head', 20)
        shield_panel(prefix + '_TowerShieldFrame', (-.17, .385, .72), .34, .45, .05, gold, rig, 'Hand.L', True)
        shield_panel(prefix + '_TowerShieldEnamel', (-.17, .418, .72), .29, .40, .025, cloth, rig, 'Hand.L', True)
        box(prefix + '_ArrowSlit', (-.17, .435, .73), (.035, .015, .20), dark, rig, 'Hand.L')
        for x in (-.27, -.17, -.07):
            sphere(prefix + '_ShieldRivet', (x, .44, .87), (.012, .012, .012), gold, rig, 'Hand.L', 10, 8)
        box(prefix + '_MaceHead', (.29, .085, 1.27), (.18, .16, .17), steel, rig, 'Hand.R', .025)
        box(prefix + '_MaceCap', (.29, .18, 1.27), (.21, .03, .19), gold, rig, 'Hand.R', .008)
        box(prefix + '_MaceBand', (.29, .082, 1.27), (.025, .18, .19), gold, rig, 'Hand.R')
    elif role == 'Bishop':
        # Tall mitre replaces the pawn plume; the existing pole becomes a ceremonial crozier.
        points = [(-.145, 1.22), (.145, 1.22), (.13, 1.43), (0, 1.61), (-.13, 1.43)]
        vertices = [(x, y, z) for y in (.075, .14) for x, z in points]
        count = len(points)
        faces = [tuple(reversed(range(count))), tuple(range(count, 2 * count))]
        faces.extend((i, (i + 1) % count, (i + 1) % count + count, i + count) for i in range(count))
        mesh = bpy.data.meshes.new(prefix + '_Mitre')
        mesh.from_pydata(vertices, [], faces)
        mesh.materials.append(cloth)
        mitre = bpy.data.objects.new(prefix + '_Mitre', mesh)
        bpy.context.collection.objects.link(mitre)
        bevel = mitre.modifiers.new('Padded mitre edge', 'BEVEL')
        bevel.width = .012
        bevel.segments = 2
        mitre.modifiers.new('Weighted mitre normals', 'WEIGHTED_NORMAL')
        attach_to_bone(mitre, rig, 'Head')
        box(prefix + '_MitreGoldBand', (0, .15, 1.25), (.25, .035, .04), gold, rig, 'Head')
        box(prefix + '_MitreCrossStem', (0, .16, 1.40), (.035, .026, .26), gold, rig, 'Head')
        box(prefix + '_MitreCrossbar', (0, .16, 1.42), (.14, .026, .035), gold, rig, 'Head')
        torus(prefix + '_CrosierLoop', (.28, .105, 1.38), .073, .014, gold, rig, 'Hand.R', True)
        sphere(prefix + '_CrosierJewel', (.28, .11, 1.38), (.04, .035, .04), steel, rig, 'Hand.R', 14, 10)
        cylinder(prefix + '_CrosierFerrule', (.28, .07, .72), .032, .055, gold, rig, 'Hand.R', 12)
        sphere(prefix + '_PectoralGem', (0, .19, .94), (.055, .025, .065), gold, rig, 'Torso', 16, 10)
    elif role == 'Queen':
        # Jewelled diadem, broad mantle trim and a spherical royal sceptre.
        torus(prefix + '_Diadem', (0, .025, 1.255), .132, .018, gold, rig, 'Head')
        for index in range(7):
            angle = index * math.tau / 7
            x, y = math.cos(angle) * .13, .025 + math.sin(angle) * .13
            link(prefix + '_DiademPoint', (x, y, 1.255), (x * 1.13, y, 1.34 + (index % 2) * .035), .014, gold, rig, 'Head', 8)
            sphere(prefix + '_DiademPearl', (x * 1.13, y, 1.34 + (index % 2) * .035), (.024, .024, .024), steel, rig, 'Head', 12, 8)
        sphere(prefix + '_CrownJewel', (0, .155, 1.29), (.045, .028, .05), gold, rig, 'Head', 16, 10)
        for side in (-1, 1):
            link(prefix + '_MantleBorder', (side * .14, .23, .95), (side * .22, .18, .68), .012, gold, rig, 'Torso')
        sphere(prefix + '_RoyalMedallion', (0, .18, .82), (.075, .035, .075), gold, rig, 'Torso', 16, 10)
        sphere(prefix + '_MedallionStone', (0, .215, .82), (.038, .018, .038), steel, rig, 'Torso', 14, 10)
        cylinder(prefix + '_SceptreOrb', (.28, .09, 1.29), .055, .11, gold, rig, 'Hand.R', 16)
        sphere(prefix + '_SceptreStone', (.28, .09, 1.35), (.04, .04, .04), steel, rig, 'Hand.R', 14, 10)
    elif role == 'King':
        # A wider royal circlet with a cross finial and raised shoulder bosses.
        torus(prefix + '_CrownBand', (0, .025, 1.25), .14, .02, gold, rig, 'Head')
        for index in range(8):
            angle = index * math.tau / 8
            x, y = math.cos(angle) * .135, .025 + math.sin(angle) * .135
            link(prefix + '_CrownPoint', (x, y, 1.25), (x * 1.15, y, 1.37 + (index % 2) * .045), .018, gold, rig, 'Head', 8)
            sphere(prefix + '_CrownPearl', (x * 1.15, y, 1.37 + (index % 2) * .045), (.026, .026, .026), steel, rig, 'Head', 12, 8)
        box(prefix + '_CrownCrossStem', (0, .18, 1.48), (.035, .035, .15), gold, rig, 'Head')
        box(prefix + '_CrownCrossbar', (0, .18, 1.49), (.12, .035, .035), gold, rig, 'Head')
        for side in (-1, 1):
            sphere(prefix + '_RoyalPauldronBoss', (side * .22, .11, .96), (.05, .035, .055), gold, rig, 'Torso', 14, 10)
        sphere(prefix + '_KingBreastJewel', (0, .19, .91), (.048, .025, .048), gold, rig, 'Torso', 14, 10)


def clear_scene():
    scene = bpy.context.scene
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for collection in list(bpy.data.collections):
        bpy.data.collections.remove(collection, do_unlink=True)
    for action in list(bpy.data.actions):
        bpy.data.actions.remove(action)
    return scene


def import_guard(source, role, faction):
    scene = bpy.context.scene
    bpy.ops.import_scene.gltf(filepath=str(source))
    rigs = [obj for obj in scene.objects if obj.type == 'ARMATURE' and obj.name in {'Sun Guard', 'Dusk Guard'}]
    if len(rigs) != 1:
        raise RuntimeError(f'{source}: expected exactly one guard armature, found {len(rigs)}')
    rig = rigs[0]
    required_bones = {'Head', 'Torso', 'Hand.L', 'Hand.R'}
    missing = required_bones - set(rig.data.bones.keys())
    if missing:
        raise RuntimeError(f'{rig.name}: missing bones {sorted(missing)}')
    if not {'Idle', 'March'} <= set(bpy.data.actions.keys()):
        raise RuntimeError(f'{source}: missing required Idle and March animations')
    scene.frame_set(0)
    bpy.context.view_layer.update()
    add_role_details(role, faction, rig)
    return rig


def export_role(rig, path):
    scene = bpy.context.scene
    for obj in scene.objects:
        obj.select_set(False)
    selected = [obj for obj in scene.objects if obj.type in {'MESH', 'ARMATURE', 'EMPTY'}
                and obj.visible_get() and not obj.hide_render]
    for obj in selected:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', use_selection=True,
                              export_animations=True, export_reset_pose_bones=False)
    if not path.is_file() or path.stat().st_size == 0:
        raise RuntimeError('No enriched court GLB was written to ' + str(path))


def build_assets(output_dir=DEFAULT_OUTPUT, overwrite=False):
    output_dir = Path(output_dir).resolve()
    output_dir.mkdir(parents=True, exist_ok=True)
    for source in SOURCES.values():
        if not source.is_file():
            raise FileNotFoundError('Missing detailed guard source: ' + str(source))
    blend_path, preview_path = output_dir / 'Court-Guards.blend', output_dir / 'Court-Guards-preview.png'
    exports = {f'{faction}-{role}': output_dir / f'{faction}-{role}.glb'
               for role in ROLES for faction in FACTIONS}
    outputs = [blend_path, preview_path, *exports.values()]
    existing = [path for path in outputs if path.exists()]
    if existing and not overwrite:
        raise FileExistsError('Refusing to overwrite court-guard outputs: ' + ', '.join(map(str, existing)))

    scene = bpy.context.scene
    for role in ROLES:
        for faction in FACTIONS:
            clear_scene()
            rig = import_guard(SOURCES[faction], role, faction)
            scene['clickerchess_asset_set'] = 'Detailed ' + role.lower() + ' guard; ' + faction.lower() + ' faction'
            bpy.context.preferences.filepaths.save_version = 0
            export_role(rig, exports[f'{faction}-{role}'])

    clear_scene()
    presentation = bpy.data.collections.new('COL_CourtGuard_Presentation')
    scene.collection.children.link(presentation)
    for index, role in enumerate(ROLES):
        for faction in FACTIONS:
            path = exports[f'{faction}-{role}']
            previous = set(scene.objects)
            bpy.ops.import_scene.gltf(filepath=str(path))
            imported = [obj for obj in scene.objects if obj not in previous]
            placement = bpy.data.objects.new(f'Preview_{faction}_{role}', None)
            presentation.objects.link(placement)
            for obj in imported:
                if obj.parent is None:
                    world_matrix = obj.matrix_world.copy()
                    obj.parent = placement
                    obj.matrix_world = world_matrix
            placement.location.x = (index * 2 + FACTIONS.index(faction) - 3.5) * 1.1

    world = bpy.data.worlds.new('World_CourtGuardStudio')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (.08, .11, .15, 1)
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = .7
    scene.world = world
    camera_data = bpy.data.cameras.new('CAM_CourtGuardStudio')
    camera = bpy.data.objects.new('CAM_CourtGuardStudio', camera_data)
    presentation.objects.link(camera)
    camera.location = (0, 7.5, 3.0)
    target = Vector((0, 0, .82))
    camera.rotation_euler = (target - camera.location).to_track_quat('-Z', 'Y').to_euler()
    camera.data.type = 'ORTHO'
    camera.data.ortho_scale = 10.3
    scene.camera = camera
    for name, location, energy, size in [('Key', (-3, 4, 5), 1100, 5), ('Fill', (3, 2, 3), 650, 4), ('Rim', (0, -4, 4), 850, 3.5)]:
        data = bpy.data.lights.new('LGT_CourtGuard_' + name, 'AREA')
        data.energy, data.shape, data.size = energy, 'DISK', size
        light = bpy.data.objects.new('LGT_CourtGuard_' + name, data)
        presentation.objects.link(light)
        light.location = location
        light.rotation_euler = (target - light.location).to_track_quat('-Z', 'Y').to_euler()
    floor = material('MAT_CourtGuard_StudioFloor', (.055, .075, .10), 0, .86)
    bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, -.015))
    ground = bpy.context.object
    for collection in list(ground.users_collection):
        collection.objects.unlink(ground)
    presentation.objects.link(ground)
    ground.name = 'CourtGuardStudioFloor'
    ground.data.materials.append(floor)
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_x, scene.render.resolution_y, scene.render.resolution_percentage = 1800, 1000, 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = str(preview_path)
    scene.view_settings.view_transform = 'AgX'
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))
    bpy.ops.render.render(write_still=True)
    print('Detailed court-guard outputs:')
    for path in outputs:
        print(f'  {path.name}: {path.stat().st_size:,} bytes')
    return {path.name: path.stat().st_size for path in outputs}


def main():
    parser = argparse.ArgumentParser(description='Build textured animated guard-derived court pieces.')
    parser.add_argument('--output-dir', type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument('--overwrite', action='store_true')
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
    build_assets(args.output_dir, args.overwrite)


if __name__ == '__main__':
    main()
