import { access, mkdir, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { cpus, platform, arch } from 'node:os';
import { dirname, extname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import inspector from 'node:inspector';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const valueFlags = new Set([
  '--search-depth', '--search-nodes', '--analysis-depth', '--analysis-nodes', '--analysis-lines',
  '--sim-plies', '--sim-nodes', '--seed', '--repeats', '--output', '--profile-output',
]);
const options = new Map();
for (let index = 0; index < args.length; index += 1) {
  const name = args[index];
  if (name === '--help' || name === '--profile') {
    if (options.has(name)) throw new Error(`Use ${name} only once.`);
    options.set(name, true);
  } else if (valueFlags.has(name)) {
    if (options.has(name)) throw new Error(`Use ${name} only once.`);
    const value = args[index + 1];
    if (!value || value.startsWith('--')) throw new Error(`${name} requires a value.`);
    options.set(name, value);
    index += 1;
  } else {
    throw new Error(`Unknown option: ${name}`);
  }
}
if (options.has('--help')) {
  console.log('Usage: node .\\scripts\\benchmark-search.mjs [options]');
  console.log('  --search-depth N --search-nodes N --analysis-depth N --analysis-nodes N --analysis-lines N');
  console.log('  --sim-plies N --sim-nodes N --seed N --repeats N --profile [--output FILE | --profile-output PREFIX]');
  console.log('Defaults: depth 3 / 192 nodes, analysis depth 2 / 300 nodes / top 3, simulation 4 plies / 64 nodes, one warm-up, three measured runs.');
  console.log('No files are written by default. --output writes snapshots to a new file; existing paths are refused.');
  console.log('--profile --output FILE also writes <file-base>-profile.cpuprofile and <file-base>-profile-calltree.txt beside FILE.');
  console.log('--profile-output PREFIX writes PREFIX.cpuprofile and PREFIX-calltree.txt; --profile alone prints the profile summary only.');
  console.log('Snapshots omit elapsedMs.');
  process.exit(0);
}
function integerOption(name, fallback, minimum = 0, maximum = Number.MAX_SAFE_INTEGER) {
  const raw = options.get(name);
  if (raw === undefined) return fallback;
  if (!/^-?\d+$/.test(raw)) throw new Error(`${name} must be an integer.`);
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < minimum || value > maximum) {
    throw new Error(`${name} must be a safe integer from ${minimum} to ${maximum}.`);
  }
  return value;
}
const profileEnabled = options.has('--profile');
if (options.has('--profile-output') && !profileEnabled) throw new Error('--profile-output requires --profile.');
const searchOptions = { maxDepth: integerOption('--search-depth', 3, 1, 8), maxNodes: integerOption('--search-nodes', 192, 0, 100000) };
const analysisOptions = { maxDepth: integerOption('--analysis-depth', 2, 1, 8), maxNodes: integerOption('--analysis-nodes', 300, 0, 100000), maxLines: integerOption('--analysis-lines', 3, 1, 20), continueAfterTime: true };
const simulationBudget = { maxPlies: integerOption('--sim-plies', 4, 0, 80), maxNodes: integerOption('--sim-nodes', 64, 0, 100000), openingPlies: 0 };
const seed = integerOption('--seed', 20261223, -Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER);
const warmups = 1;
const repeats = integerOption('--repeats', 3, 1, 10);
const outputPath = options.has('--output') ? resolve(process.cwd(), options.get('--output')) : undefined;
const outputBase = outputPath ? outputPath.slice(0, outputPath.length - extname(outputPath).length) : undefined;
const profilePrefix = !profileEnabled ? undefined
  : options.has('--profile-output') ? resolve(process.cwd(), options.get('--profile-output'))
    : outputBase ? `${outputBase}-profile` : undefined;
const cpuProfilePath = profilePrefix ? `${profilePrefix}.cpuprofile` : undefined;
const callTreePath = profilePrefix ? `${profilePrefix}-calltree.txt` : undefined;
const plannedOutputs = [outputPath, cpuProfilePath, callTreePath].filter(Boolean);
if (new Set(plannedOutputs).size !== plannedOutputs.length) throw new Error('Output paths must be distinct.');
async function ensureNewOutputs(paths) {
  for (const path of paths) {
    try {
      await access(path);
      throw new Error(`Refusing to overwrite existing output: ${path}`);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
}
await ensureNewOutputs(plannedOutputs);

const load = (...parts) => import(pathToFileURL(resolve(repoRoot, ...parts)).href);
const [setupModule, actionsModule, rpgModule, positionModule, searchModule, analysisModule, simulationModule] = await Promise.all([
  load('src', 'game', 'setup.ts'), load('src', 'game', 'actions.ts'), load('src', 'game', 'rpg.ts'),
  load('src', 'game', 'position.ts'), load('src', 'ai', 'search.ts'), load('src', 'ai', 'analysis.ts'),
  load('src', 'simulation', 'match.ts'),
]);
const { defaultSetup, createInitialGame, makeUnit } = setupModule;
const { getLegalActions } = actionsModule;
const { applyAction } = rpgModule;
const { positionKey } = positionModule;
const { findBestAction } = searchModule;
const { findTopActions } = analysisModule;
const { runMatch } = simulationModule;

function git(...command) {
  try { return execFileSync('git', ['-C', repoRoot, ...command], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); }
  catch { return null; }
}
function makeAbilitySetup() {
  const setup = defaultSetup();
  for (const color of ['white', 'black']) {
    const side = setup[color];
    side.bishopRanged = true;
    side.rookRanged = true;
    side.kingEvade = true;
    side.knightDoubleDamage = true;
    side.stats.bishop.ranged = 2;
    side.stats.bishop.range = 2;
    side.stats.rook.ranged = 2;
    side.stats.rook.range = 2;
    side.stats.knight.melee = 1;
    side.stats.king.hp = 1;
    side.stats.queen.range = 1;
  }
  return setup;
}
const midgameSequence = [
  ['move', 'd2', 'd4'], ['move', 'd7', 'd5'], ['move', 'c2', 'c4'], ['move', 'e7', 'e6'],
  ['move', 'b1', 'c3'], ['move', 'g8', 'f6'], ['move', 'c1', 'g5'], ['move', 'f8', 'e7'],
  ['move', 'e2', 'e3'], ['castle', 'e8', 'g8'], ['move', 'g1', 'f3'], ['move', 'h7', 'h6'],
  ['move', 'g5', 'h4'], ['move', 'b7', 'b6'], ['move', 'f1', 'd3'], ['move', 'c8', 'b7'],
  ['castle', 'e1', 'g1'], ['move', 'b8', 'c6'], ['melee', 'c4', 'd5'], ['melee', 'e6', 'd5'],
];
function makeMidgame() {
  let game = createInitialGame(defaultSetup());
  for (const [kind, from, to] of midgameSequence) {
    const action = getLegalActions(game).find(item => item.kind === kind && item.from === from && item.to === to);
    if (!action) throw new Error(`Invalid midgame fixture action at ply ${game.history.length}: ${kind} ${from}-${to}.`);
    game = applyAction(game, action, () => 0.5);
  }
  return game;
}
const abilitySetup = makeAbilitySetup();
const abilityPieces = [
  ['a1', 'white', 'king'], ['d4', 'white', 'queen'], ['a4', 'white', 'rook'], ['c4', 'white', 'bishop'], ['f3', 'white', 'knight'], ['c3', 'white', 'pawn'],
  ['h8', 'black', 'king'], ['e5', 'black', 'queen'], ['h5', 'black', 'rook'], ['f8', 'black', 'bishop'], ['c6', 'black', 'knight'], ['f7', 'black', 'pawn'],
];
function makeAbilityPosition() {
  const board = {};
  for (const [square, color, type] of abilityPieces) board[square] = makeUnit(type, color, `${color}-${square}`, abilitySetup, true);
  const game = { board, turn: 'white', status: 'playing', history: [], setup: abilitySetup, positionCounts: {} };
  game.positionCounts[positionKey(game)] = 1;
  return game;
}
const positions = [
  { id: 'starting', label: 'Starting position, default setup', game: createInitialGame(defaultSetup()), construction: 'createInitialGame(defaultSetup())' },
  { id: 'midgame', label: "20-ply deterministic castled Queen's Gambit Declined with two pawn captures", game: makeMidgame(), construction: midgameSequence.map(([kind, from, to]) => `${kind} ${from}-${to}`) },
  { id: 'ability-heavy', label: '12-unit synthetic ability position; both sides enabled bishop/rook ranged, king evade, knight double-damage, and modest stat upgrades', game: makeAbilityPosition(), construction: { placements: abilityPieces, bothSides: { bishopRanged: true, rookRanged: true, kingEvade: true, knightDoubleDamage: true, bishopRangedDamageLevels: 2, bishopRangeLevels: 2, rookRangedDamageLevels: 2, rookRangeLevels: 2, knightMeleeLevels: 1, kingHpLevels: 1, queenRangeLevels: 1 } } },
];
const simulationWorkloads = [
  { id: 'simulation-starting', description: 'Seeded NPC match, normal start, default setup.', spec: { whiteNpcId: 'sir-blundersworth', blackNpcId: 'bishop-bashful', setup: defaultSetup(), seed, ...simulationBudget, scenario: 'starting-position' } },
  { id: 'simulation-bishop-pressure', description: 'Seeded NPC match on the existing bishop-pressure fixture with both sides upgraded.', spec: { whiteNpcId: 'sir-blundersworth', blackNpcId: 'bishop-bashful', setup: abilitySetup, seed, ...simulationBudget, scenario: 'bishop-pressure' } },
];
function positionInfo(game) {
  return {
    sha256: createHash('sha256').update(positionKey(game)).digest('hex'),
    turn: game.turn,
    historyPlies: game.history.length,
    pieces: Object.values(game.board).filter(Boolean).length,
    legalActions: getLegalActions(game).length,
  };
}
function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).filter(([key]) => key !== 'elapsedMs')
      .sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => [key, canonicalize(item)]));
  }
  return value;
}
const stableJson = value => JSON.stringify(canonicalize(value));
function assertStable(label, expected, actual) {
  if (stableJson(expected) !== stableJson(actual)) throw new Error(`${label} result changed across fixed-budget repetitions.`);
}
function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}
const actionText = action => `${action.kind} ${action.from}-${action.to}${action.promotion ? `=${action.promotion}` : ''}`;
function makeAnalysisSnapshot(result) {
  const { status, depth, nodes, lines, rankedLines, partialLines, limitReason } = result;
  return canonicalize({ status, depth, nodes, lines, rankedLines, partialLines, limitReason });
}
function createProfiler() {
  const session = new inspector.Session();
  session.connect();
  const post = (method, params = {}) => new Promise((resolve, reject) => session.post(method, params, (error, value) => error ? reject(error) : resolve(value)));
  return { session, post };
}
function summarizeProfile(profile) {
  const nodes = new Map(profile.nodes.map(node => [node.id, node]));
  const parents = new Map();
  for (const node of profile.nodes) for (const child of node.children ?? []) parents.set(child, node.id);
  const self = new Map(), inclusive = new Map(), stackWeights = new Map();
  let totalUs = 0;
  for (let index = 0; index < profile.samples.length; index += 1) {
    const leaf = profile.samples[index];
    const weight = profile.timeDeltas?.[index] ?? 1000;
    totalUs += weight;
    self.set(leaf, (self.get(leaf) ?? 0) + weight);
    const stack = [];
    for (let id = leaf; id !== undefined && nodes.has(id); id = parents.get(id)) {
      inclusive.set(id, (inclusive.get(id) ?? 0) + weight);
      stack.push(id);
    }
    const labels = stack.reverse().map(id => {
      const frame = nodes.get(id).callFrame;
      const url = (frame.url || '[native]').replaceAll(repoRoot.replaceAll('\\', '/'), 'repo').replaceAll(repoRoot, 'repo');
      return `${frame.functionName || '(anonymous)'} @ ${url}:${frame.lineNumber + 1}`;
    }).filter(label => !label.startsWith('(root)')).slice(-10);
    const key = labels.join(' > ');
    stackWeights.set(key, (stackWeights.get(key) ?? 0) + weight);
  }
  const byFrame = new Map();
  for (const node of profile.nodes) {
    const frame = node.callFrame;
    const label = `${frame.functionName || '(anonymous)'} @ ${frame.url || '[native]'}:${frame.lineNumber + 1}`;
    const item = byFrame.get(label) ?? { selfUs: 0, inclusiveUs: 0 };
    item.selfUs += self.get(node.id) ?? 0;
    item.inclusiveUs += inclusive.get(node.id) ?? 0;
    byFrame.set(label, item);
  }
  const lines = [`V8 CPU profile: ${profile.samples.length} samples; ${(totalUs / 1000).toFixed(1)} ms sampled CPU; 1,000 us sampling interval.`,
    '', 'Top self-time functions (self ms | inclusive ms):'];
  for (const [label, value] of [...byFrame.entries()].sort((a, b) => b[1].selfUs - a[1].selfUs).slice(0, 20)) {
    if (value.selfUs) lines.push(`${(value.selfUs / 1000).toFixed(1).padStart(7)} | ${(value.inclusiveUs / 1000).toFixed(1).padStart(8)} | ${label}`);
  }
  lines.push('', 'Top sampled call paths (sampled us; leafward stack):');
  for (const [stack, weight] of [...stackWeights.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12)) lines.push(`${String(weight).padStart(9)} | ${stack}`);
  return lines.join('\n') + '\n';
}
function summarize(data) {
  const lines = [];
  for (const item of data.searches) {
    const result = item.snapshot;
    lines.push(`search ${item.id}: ${result.status}, depth=${result.depth}, nodes=${result.nodes}, score=${result.score}, action=${result.action ? actionText(result.action) : 'none'}, PV=${result.principalVariation.map(actionText).join(' / ') || 'none'}, median=${median(item.timingsMs).toFixed(2)} ms`);
  }
  for (const item of data.analyses) {
    const result = item.snapshot;
    const linesText = result.lines.map(line => `${actionText(line.action)} (${line.score})`).join('; ');
    lines.push(`analysis ${item.id}: ${result.status}, depth=${result.depth}, nodes=${result.nodes}, top=${linesText || 'none'}, median=${median(item.timingsMs).toFixed(2)} ms`);
  }
  for (const item of data.simulations) {
    const result = item.snapshot;
    lines.push(`${item.id}: ${result.result}/${result.termination}, plies=${result.game.history.length}, searchCalls=${result.search.calls}, nodes=${result.search.nodes}, completedDepthTotal=${result.search.completedDepthTotal}, limitedTurns=${result.search.limitedTurns}, median=${median(item.timingsMs).toFixed(2)} ms`);
  }
  return lines.join('\n');
}
async function writeNew(path, contents) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, contents, { encoding: 'utf8', flag: 'wx' });
}

const positionWorkloads = positions.map(({ id, label, game, construction }) => ({ id, label, construction, root: positionInfo(game) }));
for (const position of positions) if (position.game.status !== 'playing' || !getLegalActions(position.game).length) throw new Error(`${position.id} fixture is not searchable.`);
const start = Date.now();
for (let run = 0; run < warmups; run += 1) {
  for (const position of positions) {
    findBestAction(position.game, searchOptions);
    findTopActions(position.game, analysisOptions);
  }
  for (const workload of simulationWorkloads) runMatch(workload.spec);
}
let profiler;
if (profileEnabled) {
  profiler = createProfiler();
  await profiler.post('Profiler.enable');
  await profiler.post('Profiler.setSamplingInterval', { interval: 1000 });
  await profiler.post('Profiler.start');
}
const searches = [];
for (const position of positions) {
  let snapshot;
  const timingsMs = [];
  for (let run = 0; run < repeats; run += 1) {
    const before = performance.now();
    const result = findBestAction(position.game, searchOptions);
    timingsMs.push(performance.now() - before);
    const current = canonicalize(result);
    if (snapshot === undefined) snapshot = current;
    else assertStable(`search ${position.id}`, snapshot, current);
  }
  searches.push({ id: position.id, timingsMs, snapshot });
}
const analyses = [];
for (const position of positions) {
  let snapshot;
  const timingsMs = [];
  for (let run = 0; run < repeats; run += 1) {
    const before = performance.now();
    const result = findTopActions(position.game, analysisOptions);
    timingsMs.push(performance.now() - before);
    const current = makeAnalysisSnapshot(result);
    if (snapshot === undefined) snapshot = current;
    else assertStable(`analysis ${position.id}`, snapshot, current);
  }
  analyses.push({ id: position.id, timingsMs, snapshot });
}
const simulations = [];
for (const workload of simulationWorkloads) {
  let snapshot;
  const timingsMs = [];
  for (let run = 0; run < repeats; run += 1) {
    const before = performance.now();
    const result = runMatch(workload.spec);
    timingsMs.push(performance.now() - before);
    const current = canonicalize(result);
    if (snapshot === undefined) snapshot = current;
    else assertStable(workload.id, snapshot, current);
  }
  simulations.push({ id: workload.id, description: workload.description, timingsMs, snapshot });
}
let profileSummary;
let profileFiles;
if (profileEnabled) {
  const { profile } = await profiler.post('Profiler.stop');
  profiler.session.disconnect();
  profileSummary = summarizeProfile(profile);
  if (cpuProfilePath) {
    await writeNew(cpuProfilePath, JSON.stringify(profile));
    await writeNew(callTreePath, profileSummary);
    profileFiles = { cpuProfile: cpuProfilePath, callTree: callTreePath };
  }
}
const status = git('status', '--short');
const data = {
  metadata: {
    capturedAt: new Date().toISOString(), repositoryRoot: repoRoot, gitHead: git('rev-parse', 'HEAD'),
    gitStatusShort: status ? status.split(/\r?\n/) : [], runtime: process.version, platform: platform(), arch: arch(),
    cpu: cpus()[0]?.model ?? 'unknown', logicalCpus: cpus().length, warmups, measuredRepeats: repeats, seed,
    setupTiming: 'Positions and setup are built before timed searches. Simulation timing wraps runMatch (including its validation and scenario setup). Imports, warm-up, and report writing are excluded.',
    timeLimitPolicy: 'Search and analysis use fixed node/depth budgets with wall-clock stopping disabled. Simulation uses fixed per-turn node limits and NPC depth; its ply cap is fixed.',
    elapsedMsPolicy: 'Snapshots recursively omit elapsedMs; timings are external performance.now intervals.',
    profileSamplingIntervalUs: profileEnabled ? 1000 : undefined,
  },
  benchmarkOptions: { search: searchOptions, analysis: analysisOptions, simulation: simulationBudget },
  workloads: {
    positions: positionWorkloads,
    simulations: simulationWorkloads.map(({ id, description, spec }) => ({ id, description, spec: canonicalize(spec) })),
  },
  searches, analyses, simulations,
  ...(profileFiles ? { profileFiles } : {}),
};
console.log('ClickerChess deterministic search benchmark');
console.log(JSON.stringify({ runtime: data.metadata.runtime, cpu: data.metadata.cpu, logicalCpus: data.metadata.logicalCpus, warmups, repeats, seed, options: data.benchmarkOptions, positions: positionWorkloads, simulations: data.workloads.simulations }, null, 2));
console.log('Results (external elapsed time; setup/import/warm-up excluded):');
console.log(summarize(data));
if (profileSummary) console.log(`\n${profileSummary}`);
if (outputPath) {
  await writeNew(outputPath, JSON.stringify(data, null, 2) + '\n');
  console.log(`Full snapshots written to ${outputPath}`);
}
if (profileFiles) console.log(`CPU profile written to ${profileFiles.cpuProfile}\nCall tree written to ${profileFiles.callTree}`);
console.log(`Total benchmark wall time including warm-up: ${((Date.now() - start) / 1000).toFixed(1)} s`);
