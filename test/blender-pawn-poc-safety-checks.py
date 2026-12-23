import importlib.util
import os
from pathlib import Path
import shutil
import sys
import unittest
from unittest.mock import patch
from uuid import uuid4


sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / 'scripts' / 'blender-pawn-poc.py'
SPEC = importlib.util.spec_from_file_location('blender_pawn_poc', SCRIPT)
POC = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(POC)


class BlenderPawnPocSafetyChecks(unittest.TestCase):
    def setUp(self):
        self.workspace = Path(__file__).resolve().parent / f'.poc-output-check-{uuid4().hex}'
        self.workspace.mkdir()

    def tearDown(self):
        shutil.rmtree(self.workspace, ignore_errors=True)

    def write_staged_outputs(self, name, generation):
        staging = self.workspace / f'staging-{generation}'
        staging.mkdir()
        blend = staging / f'{name}.blend'
        glb = staging / f'{name}.glb'
        blend.write_bytes(f'{generation} blend'.encode())
        glb.write_bytes(f'{generation} glb'.encode())
        return staging, blend, glb

    def test_existing_outputs_require_explicit_overwrite(self):
        output = self.workspace / 'outputs'
        output.mkdir()
        blend = output / 'Sun-Guard.blend'
        glb = output / 'Sun-Guard.glb'
        other = output / 'keep.txt'
        blend.write_bytes(b'old blend')
        glb.write_bytes(b'old glb')
        other.write_bytes(b'unmanaged')

        first, first_blend, first_glb = self.write_staged_outputs('Sun-Guard', 'first')
        with self.assertRaisesRegex(FileExistsError, '--overwrite'):
            POC.publish_outputs(((first_blend, blend), (first_glb, glb)), first)
        self.assertEqual(blend.read_bytes(), b'old blend')
        self.assertEqual(glb.read_bytes(), b'old glb')
        POC.publish_outputs(((first_blend, blend), (first_glb, glb)), first, overwrite=True)

        second, second_blend, second_glb = self.write_staged_outputs('Sun-Guard', 'second')
        with self.assertRaisesRegex(FileExistsError, '--overwrite'):
            POC.publish_outputs(((second_blend, blend), (second_glb, glb)), second)
        self.assertEqual(blend.read_bytes(), b'first blend')
        self.assertEqual(glb.read_bytes(), b'first glb')
        POC.publish_outputs(((second_blend, blend), (second_glb, glb)), second, overwrite=True)

        self.assertEqual(blend.read_bytes(), b'second blend')
        self.assertEqual(glb.read_bytes(), b'second glb')
        self.assertEqual(other.read_bytes(), b'unmanaged')

    def test_preflight_refuses_existing_user_outputs(self):
        output = self.workspace / 'outputs'
        output.mkdir()
        blend = output / 'Sun-Guard.blend'
        glb = output / 'Sun-Guard.glb'
        blend.write_bytes(b'edited blend')

        with self.assertRaisesRegex(FileExistsError, '--overwrite'):
            POC.ensure_outputs_available((blend, glb))

        self.assertEqual(blend.read_bytes(), b'edited blend')
        self.assertFalse(glb.exists())

    def test_failed_second_replace_restores_existing_outputs(self):
        output = self.workspace / 'outputs'
        output.mkdir()
        blend = output / 'Sun-Guard.blend'
        glb = output / 'Sun-Guard.glb'
        blend.write_bytes(b'old blend')
        glb.write_bytes(b'old glb')
        staging, staged_blend, staged_glb = self.write_staged_outputs('Sun-Guard', 'new')
        real_replace = os.replace
        failed = False

        def fail_glb_once(source, target):
            nonlocal failed
            if Path(target) == glb and not failed:
                failed = True
                raise OSError('simulated second output failure')
            return real_replace(source, target)

        with patch.object(POC.os, 'replace', side_effect=fail_glb_once):
            with self.assertRaisesRegex(OSError, 'simulated second output failure'):
                POC.publish_outputs(((staged_blend, blend), (staged_glb, glb)), staging, overwrite=True)

        self.assertEqual(blend.read_bytes(), b'old blend')
        self.assertEqual(glb.read_bytes(), b'old glb')

    def test_dusk_source_resolves_to_distinct_poc_outputs(self):
        source = ROOT / 'models' / 'Dusk-Guard.glb'
        self.assertTrue(source.is_file())
        original_metadata = (source.stat().st_size, source.stat().st_mtime_ns)
        output_dir = self.workspace / 'dusk-roundtrip'
        options = POC.parse_arguments(['--source', str(source), '--output-dir', str(output_dir)])
        resolved_source, output, blend, glb = POC.resolve_poc_paths(ROOT, options.source, options.output_dir)

        self.assertEqual(resolved_source, source.resolve())
        self.assertEqual(output, output_dir.resolve())
        self.assertEqual(blend.name, 'Dusk-Guard.blend')
        self.assertEqual(glb.name, 'Dusk-Guard.glb')
        self.assertNotEqual(glb, resolved_source)
        self.assertFalse(output.exists())
        self.assertEqual((source.stat().st_size, source.stat().st_mtime_ns), original_metadata)

    def test_documented_sun_defaults_are_unchanged(self):
        options = POC.parse_arguments([])
        source, output, blend, glb = POC.resolve_poc_paths(ROOT, options.source, options.output_dir)

        self.assertEqual(source, (ROOT / 'models' / 'Sun-Guard.glb').resolve())
        self.assertEqual(output, (ROOT / 'models' / 'blender-poc').resolve())
        self.assertEqual(blend.name, 'Sun-Guard.blend')
        self.assertEqual(glb.name, 'Sun-Guard.glb')
        self.assertFalse(options.overwrite)
        self.assertTrue(POC.parse_arguments(['--overwrite']).overwrite)

    def test_source_collision_is_rejected(self):
        source = ROOT / 'models' / 'Sun-Guard.glb'
        with self.assertRaisesRegex(ValueError, 'Refusing to overwrite source asset'):
            POC.resolve_poc_paths(ROOT, source, source.parent)


if __name__ == '__main__':
    result = unittest.TextTestRunner(verbosity=2).run(
        unittest.defaultTestLoader.loadTestsFromTestCase(BlenderPawnPocSafetyChecks)
    )
    if not result.wasSuccessful():
        raise SystemExit(1)
