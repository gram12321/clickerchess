import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { defaultSetup } from '../src/game/setup.ts';
import { NPCS } from '../src/ranking/domain.ts';

function createExampleConfig() {
  const baseline = defaultSetup();
  const variant = defaultSetup();
  variant.white.knightDoubleDamage = true;
  variant.black.knightDoubleDamage = true;
  return {
    npcIds: NPCS.slice(0, 2).map(npc => npc.id),
    gamesPerColor: 1,
    includeSelfPlay: false,
    seed: 1,
    maxPlies: 8,
    maxNodes: 32,
    openingPlies: 2,
    scenario: 'starting-position',
    baseline,
    variant,
  };
}

function createExampleSweep() {
  return {
    experiment: createExampleConfig(),
    target: {
      side: 'both',
      piece: 'knight',
      stat: 'hp',
      levels: [0, 5, 10],
    },
  };
}

function usage() {
  return `ClickerChess headless simulation

Usage:
  node .\\scripts\\simulate.mjs [--config FILE | --sweep FILE] [--output FILE]
  node .\\scripts\\simulate.mjs --example-config [--output FILE]
  node .\\scripts\\simulate.mjs --example-sweep [--output FILE]
  node .\\scripts\\simulate.mjs --help

Options:
  --config FILE       Read an ExperimentConfig JSON file. Relative paths use the current directory.
  --sweep FILE        Read a SweepConfig JSON file. Relative paths use the current directory.
  --output FILE       Write JSON to FILE (relative paths use the current directory).
                      Without it, write JSON to stdout. Files are UTF-8 without a BOM.
  --example-config    Write an editable ExperimentConfig JSON example to stdout or --output.
  --example-sweep     Write an editable SweepConfig JSON example to stdout or --output.
  -h, --help          Show this help.

Examples:
  node .\\scripts\\simulate.mjs --example-config --output experiment.json
  node .\\scripts\\simulate.mjs --example-sweep --output sweep.json
  node .\\scripts\\simulate.mjs --config experiment.json --output report.json
  node .\\scripts\\simulate.mjs --sweep sweep.json --output sweep-report.json
  node .\\scripts\\simulate.mjs

The default run is deliberately bounded: two NPCs, one game per color, 8 plies,
32 search nodes per turn, and 2 seeded opening plies. Edit the example config
to change NPCs, node/ply limits, or existing per-side upgrades and stat levels.
Setup is color-based, not NPC-based: baseline.white and variant.white stay with
White even when the NPC identities swap colors. Every match exports its full
resolved setup in match.spec.setup. The short default may end before a rated result.

ExperimentConfig has npcIds, gamesPerColor, includeSelfPlay, seed, maxPlies,
maxNodes, openingPlies, optional scenario (starting-position, bishop-pressure,
or pawn-race), baseline, and variant.

SweepConfig input shape:
{"experiment": <ExperimentConfig>, "target": {"side": "white"|"black"|"both",
"piece": <PieceType>, "stat": "hp"|"melee"|"ranged"|"range", "levels": <number[]>}}.
Each level changes only the selected stat in experiment.variant; baseline,
schedule, and seeds stay fixed. SweepReport serialization shape:
{"formatVersion": 1, "config": <normalized SweepConfig>, "results":
[{"level": <number>, "report": <ExperimentReport>}, ...]}. Results preserve
the requested level order, and each nested report retains full match histories.
Both example modes can write their JSON files directly with --output, including
on Windows PowerShell; config inputs may include a UTF-8 BOM.

Very small node budgets can return fallback actions before search completes a
depth. Fixed-node runs are reproducible, but they do not exactly represent the
live NPCs' wall-clock time-limited searches. Live time limits are recorded only
as metadata and are not applied by this runner. A shared seed pairs baseline
and variant inputs and is reused for reverse colors, but does not guarantee
identical random events after legal choices or paths diverge. Action comparisons
use only kind/from/to/promotion; event outcomes and descriptions are ignored.
Matches stopped at maxPlies are unfinished, not draws or rated results. Outcome
counts in JSON remain raw, while win-rate/completed-result denominators exclude
unfinished games. Actions and piece totals include their played history,
including unfinished matches. damageDealt sums internal fixed-point amounts
unchanged (100 units = 1.0). Search diagnostics separately count incomplete
resignation checks: a node budget can stop that check even after the requested
depth completes, preventing resignation without changing the selected action.
Average match length uses completed games, including self-play; the paired
average ply difference is variant minus baseline for completed pairs.

Offline Elo-style ratings start from each NPC's initial flavor rating and update sequentially in scheduled match order;
self-play and unfinished games are not rated. Curated-position ratings are not directly comparable
to normal-start ratings. Offline
ratings are provisional and not human-calibrated; reports make no
statistical-significance claim. Full match histories are retained, so large
configs can take time and use substantial memory.

Fixed-node bot choices are deterministic. With zero random opening plies and no
chance events, different seeds can produce identical games, so repeated games
are not independent strength evidence. Seeded random openings add diversity,
but are not NPC decisions.

Reports snapshot selected NPC profiles and current rule constants, but this is
not a full engine version; replay still requires the same code revision.
`;
}

function parseArguments(args) {
  const options = { exampleConfig: false, exampleSweep: false };
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === '--example-config') {
      if (options.exampleConfig) throw new Error('Use --example-config only once.');
      options.exampleConfig = true;
    } else if (argument === '--example-sweep') {
      if (options.exampleSweep) throw new Error('Use --example-sweep only once.');
      options.exampleSweep = true;
    } else if (argument === '--config' || argument === '--sweep' || argument === '--output') {
      const key = argument === '--config' ? 'configPath'
        : argument === '--sweep' ? 'sweepPath' : 'outputPath';
      if (options[key] !== undefined) throw new Error(`Use ${argument} only once.`);
      const value = args[index + 1];
      if (!value || value.startsWith('--') || value === '-h') {
        throw new Error(`${argument} requires a file path.`);
      }
      options[key] = value;
      index += 1;
    } else {
      throw new Error(`Unknown option: ${argument}`);
    }
  }
  if (options.configPath && options.sweepPath) {
    throw new Error('--config and --sweep are mutually exclusive.');
  }
  if ((options.exampleConfig || options.exampleSweep) &&
      (options.exampleConfig && options.exampleSweep || options.configPath || options.sweepPath)) {
    throw new Error('Choose one example mode; it cannot be combined with --config or --sweep.');
  }
  return options;
}

async function writeJson(json, outputPath) {
  if (outputPath) {
    await writeFile(resolve(process.cwd(), outputPath), json, 'utf8');
  } else {
    process.stdout.write(json);
  }
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    process.stdout.write(usage());
    return;
  }

  const options = parseArguments(args);
  if (options.exampleConfig) {
    await writeJson(`${JSON.stringify(createExampleConfig(), null, 2)}\n`, options.outputPath);
    return;
  }
  if (options.exampleSweep) {
    await writeJson(`${JSON.stringify(createExampleSweep(), null, 2)}\n`, options.outputPath);
    return;
  }

  let config = createExampleConfig();
  let isSweep = false;
  if (options.configPath) {
    const configPath = resolve(process.cwd(), options.configPath);
    const contents = await readFile(configPath, 'utf8');
    try {
      config = JSON.parse(contents.replace(/^\uFEFF/, ''));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Could not parse config JSON at ${configPath}: ${message}`);
    }
  } else if (options.sweepPath) {
    const sweepPath = resolve(process.cwd(), options.sweepPath);
    const contents = await readFile(sweepPath, 'utf8');
    try {
      config = JSON.parse(contents.replace(/^\uFEFF/, ''));
      isSweep = true;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Could not parse sweep JSON at ${sweepPath}: ${message}`);
    }
  }

  const { runExperiment, runSweep } = await import('../src/simulation/experiment.ts');
  const report = isSweep ? runSweep(config) : runExperiment(config);
  await writeJson(`${JSON.stringify(report, null, 2)}\n`, options.outputPath);
}

main().catch(error => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`Simulation failed: ${message}\n`);
  process.exitCode = 1;
});
