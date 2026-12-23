"""Import a pawn to Blender and export a separate, rerunnable proof of concept.

Run: blender --background --factory-startup --python-exit-code 1 --python scripts/blender-pawn-poc.py
Set CLICKERCHESS_POC_SOURCE to select another GLB; output names follow its filename.
Use --overwrite to replace existing POC outputs.
"""
import argparse
import os
from pathlib import Path
import shutil
import sys
import tempfile


def parse_arguments(arguments):
    parser = argparse.ArgumentParser(description='Import a pawn GLB and export an isolated Blender POC.')
    parser.add_argument('--source', type=Path, help='Input GLB (defaults to the Sun Guard source)')
    parser.add_argument('--output-dir', '--output', dest='output_dir', type=Path,
                        help='Directory for the generated .blend and .glb')
    parser.add_argument('--overwrite', action='store_true', help='Replace existing outputs after staging succeeds')
    return parser.parse_args(arguments)


def resolve_poc_paths(root, source_override=None, output_override=None):
    root = Path(root).resolve()
    source = Path(source_override) if source_override else root / 'models' / 'Sun-Guard.glb'
    out = Path(output_override) if output_override else root / 'models' / 'blender-poc'
    source = source.resolve()
    out = out.resolve()
    blend = out / f'{source.stem}.blend'
    glb = out / f'{source.stem}.glb'

    for target in (blend, glb):
        if target.resolve() == source or (
            target.exists() and source.exists() and os.path.samefile(target, source)
        ):
            raise ValueError(f'Refusing to overwrite source asset: {source}')
        if target.is_symlink():
            raise ValueError(f'Refusing to replace symlink output: {target}')
    return source, out, blend, glb


def ensure_outputs_available(outputs, overwrite=False):
    outputs = [Path(output) for output in outputs]
    for output in outputs:
        if output.is_symlink():
            raise ValueError(f'Refusing to replace symlink output: {output}')
    existing = [output for output in outputs if output.exists()]
    if existing and not overwrite:
        paths = ', '.join(str(output) for output in existing)
        raise FileExistsError(f'Refusing to overwrite existing proof-of-concept output(s): {paths}; pass --overwrite')


def publish_outputs(staged_outputs, staging_dir, overwrite=False):
    staged_outputs = [(Path(staged), Path(target)) for staged, target in staged_outputs]
    staging_dir = Path(staging_dir)
    ensure_outputs_available((target for _, target in staged_outputs), overwrite)
    for staged, target in staged_outputs:
        if not staged.is_file() or staged.stat().st_size == 0:
            raise RuntimeError(f'Missing or empty staged output: {staged}')

    backups = {}
    installed = []
    try:
        if overwrite:
            for _, target in staged_outputs:
                if target.exists():
                    backup = staging_dir / f'{target.name}.backup'
                    shutil.copy2(target, backup)
                    backups[target] = backup
        for staged, target in staged_outputs:
            try:
                if overwrite:
                    os.replace(staged, target)
                elif os.name == 'nt':
                    os.rename(staged, target)
                else:
                    os.link(staged, target)
                installed.append(target)
                if not overwrite and os.name != 'nt':
                    staged.unlink()
            except FileExistsError as error:
                raise FileExistsError(f'Refusing to overwrite existing output {target}; pass --overwrite') from error
    except BaseException as error:
        rollback_errors = []
        for target in reversed(installed):
            try:
                target.unlink(missing_ok=True)
                backup = backups.get(target)
                if backup is not None:
                    os.replace(backup, target)
            except BaseException as rollback_error:
                rollback_errors.append((target, rollback_error))
        if rollback_errors:
            target, rollback_error = rollback_errors[0]
            raise RuntimeError(f'Publishing failed and rollback could not restore {target}: {rollback_error}') from error
        raise


def main():
    import bpy

    root = Path(__file__).resolve().parent.parent
    arguments = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    options = parse_arguments(arguments)
    source, out, blend, glb = resolve_poc_paths(
        root,
        options.source or os.environ.get('CLICKERCHESS_POC_SOURCE'),
        options.output_dir or os.environ.get('CLICKERCHESS_POC_OUTPUT'),
    )
    if not source.is_file():
        raise SystemExit(f'Missing source asset: {source}')
    ensure_outputs_available((blend, glb), options.overwrite)
    out.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory(prefix='.blender-pawn-poc-', dir=out) as staging_path:
        staging_dir = Path(staging_path)
        staged_blend = staging_dir / blend.name
        staged_glb = staging_dir / glb.name

        bpy.ops.object.select_all(action='SELECT')
        bpy.ops.object.delete(use_global=False)
        # Sample baked clips densely enough to preserve fast motion between source keys.
        bpy.context.scene.render.fps = 120
        bpy.ops.import_scene.gltf(filepath=str(source))
        meshes = [obj for obj in bpy.context.scene.objects if obj.type == 'MESH']
        actions = list(bpy.data.actions)
        triangles = sum(sum(len(poly.vertices) - 2 for poly in obj.data.polygons) for obj in meshes)
        if not meshes or not actions:
            raise RuntimeError('Imported pawn must contain meshes and animation actions')
        print(f'Imported {len(meshes)} meshes, {triangles} triangles; actions: {[a.name for a in actions]}')
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str(staged_blend))
        # Resetting pose bones discards non-unit rest-pose scales from later clips such as March.
        bpy.ops.export_scene.gltf(filepath=str(staged_glb), export_format='GLB', export_animations=True,
                                  export_reset_pose_bones=False)
        publish_outputs(((staged_blend, blend), (staged_glb, glb)), staging_dir, overwrite=options.overwrite)

    print(f'Saved Blender source: {blend}\nExported proof of concept: {glb}')


if __name__ == '__main__':
    main()
