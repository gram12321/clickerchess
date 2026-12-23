# Testing and tools

## Current status

The app uses pnpm 12.29.0. Local verification used Node.js 26.15.0. The
manifest pins the package-manager version and declares React 19.3.1, TypeScript
7.0.2, Vite 8.4.4, and Three.js 0.187.x for the experimental battlefield. No test runner, linter, or browser automation is
configured; no supported-browser matrix has been established.

## Configured commands

| Command | Purpose | Verification |
|---|---|---|
| `pnpm dev` | Start the Vite development server | Verified; the browser rendered the 3D battlefield and 2D board |
| `pnpm start` | Start the Vite development server, allowing another instance | Verified with an occupied port |
| `pnpm typecheck` | Run the TypeScript compiler without emitting files | Verified successfully |
| `pnpm build` | Type-check and create the production browser bundle | Verified successfully |
| `pnpm preview` | Serve the built production bundle locally | Configured; not run in this task |

## Simulation Lab persistence

The Simulation Lab saves completed experiment and sweep reports in the game-wide
IndexedDB database. Use the lab's **Saved simulation runs** section to reopen or
delete reports, or select two reports for a side-by-side comparison. This is
browser-local storage; it is not used by the headless simulator and does not
change live rankings. Active workers and partial reports are discarded when the
lab is left or reloaded.

Run the development server from the repository root. Script definitions and
dependency ranges are maintained in [package.json](../package.json), with
resolved versions in [pnpm-lock.yaml](../pnpm-lock.yaml).
`pnpm start` bypasses Vite's duplicate-process lock and tries the next port
when the preferred port is occupied; use the URL printed in the terminal.

## Game and scene checks

With Node.js 26.15.0, run `node --test test/ai-checks.mjs test/ai-turn-checks.mjs test/analysis-checks.mjs test/analysis-worker-checks.mjs test/analysis-cache-checks.mjs test/analysis-progress-checks.mjs test/rpg-checks.mjs test/action-cursor-checks.mjs test/battlefield-checks.mjs`
from the repository root to check AI search and turn handling, game
rules, shared targeting and scene-local model reuse. These checks do not
replace browser or WebGL interaction testing.

## NPC simulation and balance checks

The headless simulator uses the same TypeScript rules and AI as the Simulation
Lab. With Node.js 26.15.1 (which supports direct TypeScript type stripping),
run the focused checks from the repository root:

```powershell
node --test test\simulation-match-checks.mjs test\simulation-experiment-checks.mjs test\simulation-integration-checks.mjs
```

Generate an editable UTF-8 experiment or sweep configuration, then run it:

```powershell
node .\scripts\simulate.mjs --example-config --output experiment.json
node .\scripts\simulate.mjs --config experiment.json --output report.json
node .\scripts\simulate.mjs --example-sweep --output sweep.json
node .\scripts\simulate.mjs --sweep sweep.json --output sweep-report.json
```

`node .\scripts\simulate.mjs --help` documents the input and output contracts.
The sample settings are intentionally short smoke tests, not balance evidence:
most games may be unfinished and small node budgets may produce fallback moves.
Use more games, appropriate search budgets, varied opening seeds and a sensible
ply cap for exploratory analysis; substantial runs take time and retain full
histories in memory. Sample games without random openings or chance events can
repeat exactly. Win-rate denominators should exclude unfinished games, and
ratings are provisional, seeded and order-dependent. See
[gameflow.md](gameflow.md#simulation-lab) for pairing and interpretation limits.
JSON report files are user-generated and are not written to the ranking database.

## Search performance benchmark

With Node.js 26.15.1, run `node .\scripts\benchmark-search.mjs` from the
repository root to time fixed-budget search, analysis, and short seeded
simulations after a warm-up. The script prints fixture details, results and
median timings without writing files by default. Use `--help` for budget,
repeat, optional JSON output and CPU-profiling options; existing output files
are not overwritten. Compare the same fixtures, options and environment, and
keep profiled runs separate from timing runs. Results vary with position,
machine and load; node counts are not directly comparable to other engines.

The [search performance investigation](plansandtask/search-performance.md)
records the measured baseline, changes, results and remaining opportunities.

## Pawn asset workflow

Open [atelier.html](../atelier.html) at the Vite development server's
`/atelier.html` path to compare the guards, orbit, toggle marching, or export
either model. Without WebGL 2 the viewer shows a saved preview and downloads
the saved models. The viewer is a development entry, not part of the game build.

With Node.js 26.15.0, run `node export-pawns.mjs` from the repository root to
regenerate both GLBs in [models](../models/). The script loads each export
back into Three.js and reports clip names and track counts. The preview
images are separate browser captures, not generated by that command.

Run `node test/check-pawns.mjs` to check both guards' skin weights, deformation,
foot placement, pose restoration and exported animation loops. It exports
in memory and checks the reloaded skeleton and six embedded texture maps.
Both Node scripts use a [PNG adapter](../node-pawn-images.mjs) for the
generated RGBA textures. Use the atelier to inspect actual WebGL shading.

### Blender pawn experiment

The isolated [Blender pawn proof of concept](../models/blender-poc/) imports the
existing Sun Guard; it does not replace the game pawn. With Blender 5.3.1,
run the following from the repository root (adjust the executable path to your
installation). The import script refuses to overwrite its existing outputs:

```powershell
& 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' --background --factory-startup --python scripts\blender-pawn-poc.py
node test\blender-pawn-checks.mjs
```

The check loads the original and the Blender export with Three.js, verifies
embedded images and animation movement, and compares deformed geometry at seven
samples per clip. The corrected export closely matches the original at those
samples, but the unanimated initial pose differs; start Idle before displaying
it. Unsampled motion and browser rendering are not covered by this check. The
Blender export is experimental and has not been integrated into the battlefield.

The separate [refinement script](../models/blender-poc/improve-sun-guard.py)
adds small helmet and belt details to the imported Sun Guard and saves an
improved blend, GLB and studio preview beside it. To regenerate those files,
run the command below; **it overwrites the existing improved outputs**:

```powershell
& 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' --background models\blender-poc\Sun-Guard.blend --python models\blender-poc\improve-sun-guard.py
```

The improved GLB has been reimported into Blender, but its animation playback
and browser integration have not been independently verified.

## Future tooling

Add testing, linting, and browser automation only when they address concrete
application needs. Record new commands after checking the project configuration
and distinguish configured commands from checks actually run.

## Reference tooling reviewed

The following links are comparison material only. Their scripts are specific
to their own applications and are not ClickerChess commands:

| Reference | Relevant example | Not adopted |
|---|---|---|
| [industriClicker package manifest](https://github.com/gram12321/industriClicker/blob/f550434f4c341005c986c433287d83058fd1364e/package.json) and [Vitest configuration](https://github.com/gram12321/industriClicker/blob/f550434f4c341005c986c433287d83058fd1364e/vitest.config.mts) | TypeScript checking and Vitest scripts | Its economy report and Expo/React Native setup are project-specific |
| [callofports package manifest](https://github.com/gram12321/callofports/blob/73b34ff4c8360ce83bf201ac524957044a59d495/package.json) | TypeScript checking; map and route generation | Map/route generators and native packaging workflows are domain/platform-specific |
| [winemaker04 package manifest](https://github.com/gram12321/winemaker04/blob/3d596006ef6baaa426ea96f4c5eb9072297b0f1a/package.json) | TypeScript checks, Vitest, and Vite build scripts | Its application/server setup is not a ClickerChess decision |
| [Simulus01 package manifest](https://github.com/gram12321/Simulus01/blob/c39631701b0a1dcbb8ae0d13993747f5ca929336/package.json) | ESLint and Vite build scripts alongside TypeScript | Its dependencies and scripts are not ClickerChess decisions |
| [winemaker05 Playwright configuration](https://github.com/gram12321/winemaker05/blob/5e9d7af18de5fd3d6a82c2cf35dc75e2e8da654e/playwright.config.ts) | Example browser-test configuration | Reference example only; Playwright is not a ClickerChess dependency |

Playwright is only an optional browser-testing category to consider later;
the reference configuration does not establish that ClickerChess needs it.

Keep product behavior in [gameflow.md](gameflow.md) and current project facts
in [PROJECT_INFO.md](PROJECT_INFO.md).
