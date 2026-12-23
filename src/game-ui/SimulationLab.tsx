import { useCallback, useEffect, useRef, useState, type Dispatch, type FormEvent, type SetStateAction } from 'react';
import { colors, type PieceType } from '../game/pieceTypes';
import {
  defaultSetup,
  type Color,
  type Setup,
} from '../game/rpg';
import {
  EVADE_CHANCE,
  formatStat,
  KNIGHT_DOUBLE_DAMAGE_CHANCE,
  MAX_STAT,
  PIECE_STATS,
  RANGED_DAMAGE,
  RANGED_RANGE,
  SETUP_UPGRADES,
  STAT_STEP,
  type UpgradeKey,
} from '../game/rules';
import { NPCS } from '../ranking/domain';
import { SCENARIOS } from '../simulation/scenarios';
import {
  deleteSimulationReport,
  loadSimulationReports,
  saveSimulationReport,
  type SavedSimulationReport,
  type SimulationReport,
} from '../simulation/simulationStorage';
import type {
  ExperimentConfig,
  ExperimentProgress,
  ExperimentReport,
  NpcStatistics,
  ScenarioId,
  SimulationMatch,
  SweepConfig,
  SweepReport,
  SweepTarget,
} from '../simulation/types';
import './simulation.css';

const pieceTypes: PieceType[] = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
const statLabels = {
  hp: 'Max HP',
  melee: 'Melee damage',
  ranged: 'Ranged damage',
  range: 'Range',
} as const;
type StatKey = keyof typeof statLabels;
type MatchRecord = { wins: number; losses: number; draws: number; unfinished: number };
type MatchupGroup = {
  key: string;
  firstNpcId: string;
  secondNpcId: string;
  firstRecord: MatchRecord;
  secondRecord: MatchRecord;
  matches: SimulationMatch[];
};
type WorkerRequest =
  | { type: 'experiment'; runId: number; config: ExperimentConfig }
  | { type: 'sweep'; runId: number; config: SweepConfig };
type WorkerResponse =
  | { type: 'progress'; runId: number; progress: ExperimentProgress }
  | { type: 'complete-experiment'; runId: number; report: ExperimentReport }
  | { type: 'complete-sweep'; runId: number; report: SweepReport }
  | { type: 'error'; runId: number; message: string };

const MAX_SEED = 2_147_483_647;
const MAX_NODE_BUDGET = 1_000_000;
const MAX_PLY_LIMIT = 2_000;
const MAX_GAMES_PER_COLOR = 1_000;
const MAX_OPENING_PLIES = 12;
const MAX_SWEEP_LEVELS = 100;

function colorName(color: Color) {
  return color === 'white' ? 'White' : 'Black';
}

function statKeysForPiece(piece: PieceType): StatKey[] {
  const keys: StatKey[] = ['hp', 'melee'];
  if (piece === 'queen' || piece === 'bishop' || piece === 'rook') keys.push('ranged', 'range');
  return keys;
}

function statBase(piece: PieceType, key: StatKey) {
  if (key === 'hp') return PIECE_STATS[piece].maxHp;
  if (key === 'melee') return PIECE_STATS[piece].damage;
  if (key === 'ranged') return RANGED_DAMAGE;
  return 0;
}

function statMaximum(piece: PieceType, key: StatKey) {
  if (key === 'range') return Number.MAX_SAFE_INTEGER - RANGED_RANGE;
  return Math.floor((MAX_STAT - statBase(piece, key)) / STAT_STEP);
}

function effectiveStat(piece: PieceType, key: StatKey, level: number) {
  if (key === 'range') return `${RANGED_RANGE + level} squares`;
  const unit = key === 'hp' ? 'HP' : 'damage';
  return `${formatStat(statBase(piece, key) + level * STAT_STEP)} ${unit}`;
}

function copySide(side: Setup[Color]): Setup[Color] {
  return {
    ...side,
    stats: {
      pawn: { ...side.stats.pawn },
      knight: { ...side.stats.knight },
      bishop: { ...side.stats.bishop },
      rook: { ...side.stats.rook },
      queen: { ...side.stats.queen },
      king: { ...side.stats.king },
    },
  };
}

function copySetup(setup: Setup): Setup {
  return { white: copySide(setup.white), black: copySide(setup.black) };
}

function updateUpgrade(setup: Setup, color: Color, key: UpgradeKey, checked: boolean): Setup {
  return { ...setup, [color]: { ...setup[color], [key]: checked } };
}

function updateStat(setup: Setup, color: Color, piece: PieceType, key: StatKey, rawValue: string): Setup {
  const value = Number(rawValue);
  if (!Number.isSafeInteger(value)) return setup;
  const nextValue = Math.max(0, Math.min(statMaximum(piece, key), value));
  return {
    ...setup,
    [color]: {
      ...setup[color],
      stats: {
        ...setup[color].stats,
        [piece]: { ...setup[color].stats[piece], [key]: nextValue },
      },
    },
  };
}

function SetupEditor({ title, setup, onChange, disabled, id }: {
  title: string;
  setup: Setup;
  onChange: Dispatch<SetStateAction<Setup>>;
  disabled: boolean;
  id: string;
}) {
  return <fieldset className="simulation-setup-editor" disabled={disabled} aria-labelledby={`${id}-heading`}>
    <legend id={`${id}-heading`}>{title}</legend>
    <p className="simulation-help">Each setting is applied to the selected side for every simulated match in this scenario.</p>
    <div className="simulation-sides">
      {colors.map(color => <fieldset className="simulation-side" key={color}>
        <legend>{colorName(color)} upgrades</legend>
        <div className="simulation-abilities">
          <h3>Abilities</h3>
          {SETUP_UPGRADES.map(({ key, label }) => <label className="simulation-ability" key={key}>
            <input
              type="checkbox"
              checked={setup[color][key]}
              aria-label={`${title}, ${colorName(color)}: ${label}`}
              onChange={event => {
                const checked = event.currentTarget.checked;
                onChange(previous => updateUpgrade(previous, color, key, checked));
              }}
            />
            <span>{label}</span>
          </label>)}
        </div>
        <div className="simulation-stat-upgrades">
          <h3>Unit stat upgrades</h3>
          <p className="simulation-help">Each level adds 0.1 HP or damage, or one square of range. HP and damage are capped at 99.</p>
          {pieceTypes.map(piece => <details className="simulation-piece-settings" key={piece}>
            <summary>{piece} stats</summary>
            <div className="simulation-stat-fields">
              {statKeysForPiece(piece).map(key => {
                const rangedEnabled = piece === 'queen' || (piece === 'bishop' && setup[color].bishopRanged) || (piece === 'rook' && setup[color].rookRanged);
                const value = setup[color].stats[piece][key];
                const disabledStat = (key === 'ranged' || key === 'range') && !rangedEnabled;
                const inputId = `${id}-${color}-${piece}-${key}`;
                return <label className="simulation-stat-control" htmlFor={inputId} key={key}>
                  <span>{statLabels[key]} level <span className="simulation-effective-stat">({effectiveStat(piece, key, value)})</span></span>
                  <input
                    id={inputId}
                    type="number"
                    min="0"
                    max={statMaximum(piece, key)}
                    step="1"
                    value={value}
                    disabled={disabledStat}
                    aria-label={`${title}, ${colorName(color)} ${piece} ${statLabels[key]} upgrade level`}
                    onChange={event => {
                      const rawValue = event.currentTarget.value;
                      onChange(previous => updateStat(previous, color, piece, key, rawValue));
                    }}
                  />
                </label>;
              })}
              {(piece === 'bishop' || piece === 'rook') && !setup[color][piece === 'bishop' ? 'bishopRanged' : 'rookRanged'] &&
                <p className="simulation-help">Enable this unit's ranged ability above to edit ranged damage and range. Current levels are retained.</p>}
            </div>
          </details>)}
        </div>
      </fieldset>)}
    </div>
  </fieldset>;
}

function settingsDifferences(baseline: Setup, variant: Setup) {
  const differences: string[] = [];
  for (const color of colors) {
    for (const upgrade of SETUP_UPGRADES) {
      if (baseline[color][upgrade.key] !== variant[color][upgrade.key]) {
        const from = baseline[color][upgrade.key] ? 'enabled' : 'disabled';
        const to = variant[color][upgrade.key] ? 'enabled' : 'disabled';
        differences.push(`${colorName(color)} ${upgrade.label}: ${from} → ${to}`);
      }
    }
    for (const piece of pieceTypes) {
      for (const key of statKeysForPiece(piece)) {
        const before = baseline[color].stats[piece][key];
        const after = variant[color].stats[piece][key];
        if (before !== after) {
          differences.push(`${colorName(color)} ${piece} ${statLabels[key]}: level ${before} (${effectiveStat(piece, key, before)}) → level ${after} (${effectiveStat(piece, key, after)})`);
        }
      }
    }
  }
  return differences;
}

function integerInputError(value: string, min: number, max: number) {
  const trimmed = value.trim();
  if (!trimmed) return 'Enter a whole number.';
  if (!/^-?\d+$/.test(trimmed)) return 'Enter a whole number.';
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed)) return 'Enter a safe integer.';
  if (parsed < min || parsed > max) return `Enter a value from ${formatCount(min)} to ${formatCount(max)}.`;
  return '';
}

function parseBoundedInteger(value: string, min: number, max: number): number | null {
  return integerInputError(value, min, max) ? null : Number(value.trim());
}

function parseSweepLevels(value: string, maximum: number): { levels: number[]; error: string } {
  const parts = value.split(',').map(part => part.trim());
  if (!value.trim() || parts.some(part => !part)) return { levels: [], error: 'Enter one or more comma-separated levels.' };
  if (parts.length > MAX_SWEEP_LEVELS) return { levels: [], error: `Use at most ${MAX_SWEEP_LEVELS} levels per sweep.` };
  const levels: number[] = [];
  const seen = new Set<number>();
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return { levels: [], error: 'Each level must be a nonnegative whole number.' };
    const level = Number(part);
    if (!Number.isSafeInteger(level)) return { levels: [], error: 'Each level must be a safe integer.' };
    if (level > maximum) return { levels: [], error: `Levels must be from 0 to ${formatCount(maximum)} for this stat.` };
    if (seen.has(level)) return { levels: [], error: 'Levels must be unique.' };
    seen.add(level);
    levels.push(level);
  }
  return { levels, error: '' };
}

function expectedTotalGames(npcCount: number, gamesPerColor: number, includeSelfPlay: boolean, sweepLevels = 1) {
  const colorAssignments = npcCount * (npcCount - 1) + (includeSelfPlay ? npcCount : 0);
  return colorAssignments * gamesPerColor * 2 * sweepLevels;
}

function BoundedNumberInput({ id, label, value, min, max, help, showValidation, onChange }: {
  id: string;
  label: string;
  value: string;
  min: number;
  max: number;
  help: string;
  showValidation: boolean;
  onChange: (value: string) => void;
}) {
  const [touched, setTouched] = useState(false);
  const error = integerInputError(value, min, max);
  const showError = Boolean(error) && (touched || showValidation);
  return <label className="simulation-control" htmlFor={id}>
    <span>{label}</span>
    <input
      id={id}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      value={value}
      aria-invalid={showError || undefined}
      aria-describedby={showError ? `${id}-help ${id}-error` : `${id}-help`}
      onBlur={() => setTouched(true)}
      onChange={event => onChange(event.currentTarget.value)}
    />
    <span className="simulation-help" id={`${id}-help`}>{help}</span>
    {showError && <span className="simulation-input-error" id={`${id}-error`} role="alert">{error}</span>}
  </label>;
}

function SweepLevelsInput({ value, maximum, showValidation, onChange }: {
  value: string;
  maximum: number;
  showValidation: boolean;
  onChange: (value: string) => void;
}) {
  const [touched, setTouched] = useState(false);
  const parsed = parseSweepLevels(value, maximum);
  const showError = Boolean(parsed.error) && (touched || showValidation);
  return <label className="simulation-control" htmlFor="simulation-sweep-levels">
    <span>Variant levels to compare</span>
    <input
      id="simulation-sweep-levels"
      type="text"
      inputMode="numeric"
      autoComplete="off"
      value={value}
      aria-invalid={showError || undefined}
      aria-describedby={showError ? 'simulation-sweep-levels-help simulation-sweep-levels-error' : 'simulation-sweep-levels-help'}
      onBlur={() => setTouched(true)}
      onChange={event => onChange(event.currentTarget.value)}
    />
    <span className="simulation-help" id="simulation-sweep-levels-help">
      Enter 1–{MAX_SWEEP_LEVELS} unique comma-separated nonnegative levels; this stat allows 0–{formatCount(maximum)}.
    </span>
    {showError && <span className="simulation-input-error" id="simulation-sweep-levels-error" role="alert">{parsed.error}</span>}
  </label>;
}

function missingSweepAbilities(setup: Setup, target: Pick<SweepTarget, 'side' | 'piece' | 'stat'>): Color[] {
  if ((target.stat !== 'ranged' && target.stat !== 'range') || (target.piece !== 'bishop' && target.piece !== 'rook')) return [];
  const ability: UpgradeKey = target.piece === 'bishop' ? 'bishopRanged' : 'rookRanged';
  const targetColors = target.side === 'both' ? colors : [target.side];
  return targetColors.filter(color => !setup[color][ability]);
}

function formatCount(value: number) {
  return value.toLocaleString();
}

function formatAverage(value: number | null, unit: string) {
  return value === null ? 'Not available' : `${value.toLocaleString(undefined, { maximumFractionDigits: 1 })} ${unit}`;
}

function formatSigned(value: number, format: (value: number) => string = formatCount) {
  return `${value > 0 ? '+' : ''}${format(value)}`;
}

function npcName(npcId: string) {
  return NPCS.find(npc => npc.id === npcId)?.name ?? npcId;
}

function npcOrder(npcId: string) {
  const index = NPCS.findIndex(npc => npc.id === npcId);
  return index < 0 ? Number.MAX_SAFE_INTEGER : index;
}

function compareNpcIds(firstNpcId: string, secondNpcId: string) {
  return npcOrder(firstNpcId) - npcOrder(secondNpcId) || firstNpcId.localeCompare(secondNpcId);
}

function emptyMatchRecord(): MatchRecord {
  return { wins: 0, losses: 0, draws: 0, unfinished: 0 };
}

function completedRate(wins: number, completed: number) {
  return completed
    ? `${((wins / completed) * 100).toFixed(1)}% (${formatCount(wins)}/${formatCount(completed)} completed)`
    : 'N/A (0 completed)';
}

function buildMatchups(matches: SimulationMatch[]): MatchupGroup[] {
  const groups = new Map<string, MatchupGroup>();
  for (const match of matches) {
    const whiteNpcId = match.spec.whiteNpcId;
    const blackNpcId = match.spec.blackNpcId;
    const [firstNpcId, secondNpcId] = compareNpcIds(whiteNpcId, blackNpcId) <= 0
      ? [whiteNpcId, blackNpcId]
      : [blackNpcId, whiteNpcId];
    const key = `${firstNpcId}|${secondNpcId}`;
    let group = groups.get(key);
    if (!group) {
      group = {
        key,
        firstNpcId,
        secondNpcId,
        firstRecord: emptyMatchRecord(),
        secondRecord: emptyMatchRecord(),
        matches: [],
      };
      groups.set(key, group);
    }
    group.matches.push(match);
    const isSelfPlay = firstNpcId === secondNpcId;
    if (match.result === 'draw') {
      group.firstRecord.draws += 1;
      group.secondRecord.draws += 1;
    } else if (match.result === 'unfinished') {
      group.firstRecord.unfinished += 1;
      group.secondRecord.unfinished += 1;
    } else if (isSelfPlay) {
      if (match.result === 'white') {
        group.firstRecord.wins += 1;
        group.secondRecord.losses += 1;
      } else {
        group.firstRecord.losses += 1;
        group.secondRecord.wins += 1;
      }
    } else {
      const winnerNpcId = match.result === 'white' ? whiteNpcId : blackNpcId;
      const firstWon = winnerNpcId === firstNpcId;
      if (firstWon) {
        group.firstRecord.wins += 1;
        group.secondRecord.losses += 1;
      } else {
        group.firstRecord.losses += 1;
        group.secondRecord.wins += 1;
      }
    }
  }
  return [...groups.values()].sort((first, second) =>
    compareNpcIds(first.firstNpcId, second.firstNpcId) || compareNpcIds(first.secondNpcId, second.secondNpcId),
  );
}

function formatMatchRecord(record: MatchRecord) {
  const completed = record.wins + record.losses + record.draws;
  return `W ${record.wins} · L ${record.losses} · D ${record.draws} · U ${record.unfinished} · Win rate ${completedRate(record.wins, completed)}`;
}

function matchupLabel(group: Pick<MatchupGroup, 'firstNpcId' | 'secondNpcId'>) {
  return group.firstNpcId === group.secondNpcId
    ? `${npcName(group.firstNpcId)} vs itself (self-play)`
    : `${npcName(group.firstNpcId)} vs ${npcName(group.secondNpcId)}`;
}

function matchOutcomeLabel(match: SimulationMatch) {
  if (match.result === 'white') return `${npcName(match.spec.whiteNpcId)} (White) wins`;
  if (match.result === 'black') return `${npcName(match.spec.blackNpcId)} (Black) wins`;
  if (match.result === 'draw') return 'Draw';
  return `Unfinished · ${terminationLabel(match)}`;
}

function terminationLabel(match: SimulationMatch) {
  if (match.termination === 'max-plies') return 'Maximum ply limit reached';
  if (match.termination === 'rules-draw') return 'Rules draw';
  if (match.termination === 'resignation') return 'Resignation';
  return 'King defeated';
}

function MatchupScenario({ title, group, scenarioKey, historyState }: {
  title: string;
  group: MatchupGroup | undefined;
  scenarioKey: string;
  historyState: [string | null, (value: string | null) => void];
}) {
  const [activeHistory, setActiveHistory] = historyState;
  if (!group) return <section className="simulation-matchup-scenario">
    <h5>{title}</h5>
    <p>No matches for this pairing.</p>
  </section>;

  const isSelfPlay = group.firstNpcId === group.secondNpcId;
  return <section className="simulation-matchup-scenario">
    <h5>{title}</h5>
    <dl className="simulation-records">
      <div>
        <dt>{isSelfPlay ? `${npcName(group.firstNpcId)} · White seat` : npcName(group.firstNpcId)}</dt>
        <dd>{formatMatchRecord(group.firstRecord)}</dd>
      </div>
      <div>
        <dt>{isSelfPlay ? `${npcName(group.secondNpcId)} · Black seat` : npcName(group.secondNpcId)}</dt>
        <dd>{formatMatchRecord(group.secondRecord)}</dd>
      </div>
    </dl>
    <ul className="simulation-individual-matches">
      {group.matches.map((match, index) => {
        const historyId = `simulation-history-${scenarioKey}-${group.firstNpcId}-${group.secondNpcId}-${index}`;
        const expanded = activeHistory === historyId;
        return <li key={`${match.spec.whiteNpcId}-${match.spec.blackNpcId}-${index}`}>
          <div className="simulation-match-meta">
            <span>{npcName(match.spec.whiteNpcId)} (White) vs {npcName(match.spec.blackNpcId)} (Black)</span>
            <span>{matchOutcomeLabel(match)} · {match.game.history.length} plies</span>
            <span>Seed {match.spec.seed} · {match.spec.openingPlies} seeded opening plies</span>
          </div>
          <button
            type="button"
            className="simulation-button simulation-history-button"
            aria-expanded={expanded}
            aria-controls={historyId}
            onClick={() => setActiveHistory(expanded ? null : historyId)}
          >
            {expanded ? 'Hide move history' : 'View move history'}
          </button>
          <div id={historyId} className="simulation-history" hidden={!expanded}>
            {expanded && <>
              <p>{terminationLabel(match)}. An unfinished match is not counted as a draw.</p>
              {match.game.history.length
                ? <ol>{match.game.history.map((action, actionIndex) =>
                  <li key={`${actionIndex}-${action.from}-${action.to}`}>
                    <span className="simulation-history-color">{colorName(action.color)}</span> {action.description}
                  </li>,
                )}</ol>
                : <p>No actions were recorded.</p>}
            </>}
          </div>
        </li>;
      })}
    </ul>
  </section>;
}

function NpcMatchupComparison({ baseline, variant }: {
  baseline: ExperimentReport['baseline'];
  variant: ExperimentReport['variant'];
}) {
  const baselineGroups = buildMatchups(baseline.matches);
  const variantGroups = buildMatchups(variant.matches);
  const combined = new Map<string, { firstNpcId: string; secondNpcId: string; baseline?: MatchupGroup; variant?: MatchupGroup }>();
  for (const group of baselineGroups) combined.set(group.key, { firstNpcId: group.firstNpcId, secondNpcId: group.secondNpcId, baseline: group });
  for (const group of variantGroups) {
    const existing = combined.get(group.key);
    if (existing) existing.variant = group;
    else combined.set(group.key, { firstNpcId: group.firstNpcId, secondNpcId: group.secondNpcId, variant: group });
  }
  const matchups = [...combined.values()].sort((first, second) =>
    compareNpcIds(first.firstNpcId, second.firstNpcId) || compareNpcIds(first.secondNpcId, second.secondNpcId),
  );
  const [activeHistory, setActiveHistory] = useState<string | null>(null);

  return <section className="simulation-card" aria-labelledby="simulation-matchups-heading">
    <h3 id="simulation-matchups-heading">Per-NPC matchup results</h3>
    <p className="simulation-help">W/L/D/U is from each named NPC's seat. Win percentage is wins ÷ (wins + losses + draws), with unfinished games excluded; self-play is counted as separate White and Black seats. Open a matchup to inspect individual games and their move histories.</p>
    {matchups.length
      ? <div className="simulation-matchups">
        {matchups.map(item => {
          const label = matchupLabel(item);
          const historyState: [string | null, (value: string | null) => void] = [activeHistory, setActiveHistory];
          return <details className="simulation-matchup" key={item.firstNpcId + item.secondNpcId}>
            <summary>
              <span>{label}</span>
              <span>Baseline: {item.baseline?.matches.length ?? 0} games · Variant: {item.variant?.matches.length ?? 0} games</span>
            </summary>
            <div className="simulation-matchup-grid">
              <MatchupScenario title="Baseline" group={item.baseline} scenarioKey="baseline" historyState={historyState} />
              <MatchupScenario title="Variant" group={item.variant} scenarioKey="variant" historyState={historyState} />
            </div>
          </details>;
        })}
      </div>
      : <p>No matches were returned. Select at least two NPCs or include self-play.</p>}
  </section>;
}

function actionCounts(matches: SimulationMatch[]) {
  const counts = { move: 0, castle: 0, melee: 0, ranged: 0, enPassant: 0 };
  for (const match of matches) {
    for (const action of match.game.history) counts[action.kind] += 1;
  }
  return counts;
}

function chanceAbilityUsage(matches: SimulationMatch[]) {
  let evadeAttempts = 0;
  let observedEvades = 0;
  let knightEligibleHits = 0;
  let observedDoubleHits = 0;
  for (const match of matches) {
    for (const action of match.game.history) {
      if (action.kind === 'ranged') {
        for (const event of action.events) {
          if ((event.type === 'damage' || event.type === 'evade') && event.unit.evade) {
            evadeAttempts += 1;
            if (event.type === 'evade') observedEvades += 1;
          }
        }
      }
      const sideSetup = match.game.setup[action.color];
      if (action.actor === 'knight' && action.kind === 'melee' && sideSetup.knightDoubleDamage) {
        const damage = action.events.find(event => event.type === 'damage');
        if (damage?.type === 'damage') {
          knightEligibleHits += 1;
          const singleDamage = PIECE_STATS.knight.damage + sideSetup.stats.knight.melee * STAT_STEP;
          if (damage.amount > singleDamage) observedDoubleHits += 1;
        }
      }
    }
  }
  return { evadeAttempts, observedEvades, knightEligibleHits, observedDoubleHits };
}

function SearchDiagnostics({ matches, maxNodes }: { matches: SimulationMatch[]; maxNodes: number }) {
  const totals = matches.reduce((summary, match) => ({
    calls: summary.calls + match.search.calls,
    nodes: summary.nodes + match.search.nodes,
    completedDepthTotal: summary.completedDepthTotal + match.search.completedDepthTotal,
    limitedTurns: summary.limitedTurns + match.search.limitedTurns,
    resignationCheckLimitedTurns: summary.resignationCheckLimitedTurns + match.search.resignationCheckLimitedTurns,
    fallbackTurns: summary.fallbackTurns + match.search.fallbackTurns,
  }), { calls: 0, nodes: 0, completedDepthTotal: 0, limitedTurns: 0, resignationCheckLimitedTurns: 0, fallbackTurns: 0 });
  const averageDepth = totals.calls ? (totals.completedDepthTotal / totals.calls).toLocaleString(undefined, { maximumFractionDigits: 2 }) : 'Not available';
  const averageNodes = totals.calls ? (totals.nodes / totals.calls).toLocaleString(undefined, { maximumFractionDigits: 1 }) : 'Not available';
  return <section className="simulation-subsection">
    <h4>Search-limit diagnostics</h4>
    <dl className="simulation-diagnostics">
      <div><dt>Node budget per AI search</dt><dd>{formatCount(maxNodes)} nodes</dd></div>
      <div><dt>Search calls</dt><dd>{formatCount(totals.calls)}</dd></div>
      <div><dt>Total visited nodes</dt><dd>{formatCount(totals.nodes)}</dd></div>
      <div><dt>Average nodes per search</dt><dd>{averageNodes}</dd></div>
      <div><dt>Average completed search depth</dt><dd>{averageDepth}</dd></div>
      <div><dt>Interrupted search iterations</dt><dd>{formatCount(totals.limitedTurns)}</dd></div>
      <div><dt>Incomplete resignation checks</dt><dd>{formatCount(totals.resignationCheckLimitedTurns)}</dd></div>
      <div><dt>Fallback turns (depth 0)</dt><dd>{formatCount(totals.fallbackTurns)}</dd></div>
    </dl>
    <p className="simulation-help">A budget can interrupt the separate resignation check even after the requested search depth completes. An incomplete check never causes the bot to resign.</p>
  </section>;
}

function totalNpcStatistics(npc: NpcStatistics) {
  const totals = { actions: 0, damageDealt: 0, kills: 0, deaths: 0 };
  for (const piece of pieceTypes) {
    const stats = npc.pieces[piece];
    totals.actions += stats.actions;
    totals.damageDealt += stats.damageDealt;
    totals.kills += stats.kills;
    totals.deaths += stats.deaths;
  }
  return totals;
}

function NpcDiagnostics({ title, npcs }: { title: string; npcs: NpcStatistics[] }) {
  return <section className="simulation-subsection">
    <h4>Per-NPC behavior diagnostics</h4>
    <p className="simulation-help">Self-play contributes two seats to the same NPC. Seeded opening actions are random and count in action/piece totals, but not search calls; average depth and fallback counts summarize only NPC searches.</p>
    {npcs.length
      ? <>
        <div className="simulation-table-scroll">
          <table className="simulation-table simulation-npc-table">
            <caption>{title} NPC totals and search diagnostics</caption>
            <thead><tr>
              <th scope="col">NPC</th>
              <th scope="col">Seats</th>
              <th scope="col">Actions</th>
              <th scope="col">Damage (HP)</th>
              <th scope="col">Kills</th>
              <th scope="col">Deaths</th>
              <th scope="col">Average search depth</th>
              <th scope="col">Fallback turns</th>
              <th scope="col">Interrupted searches</th>
              <th scope="col">Incomplete resignation checks</th>
            </tr></thead>
            <tbody>{npcs.map(npc => {
              const totals = totalNpcStatistics(npc);
              const averageDepth = npc.search.calls
                ? (npc.search.completedDepthTotal / npc.search.calls).toLocaleString(undefined, { maximumFractionDigits: 2 })
                : 'N/A';
              return <tr key={npc.npcId}>
                <th scope="row">{npcName(npc.npcId)}</th>
                <td>{formatCount(npc.seats)}</td>
                <td>{formatCount(totals.actions)}</td>
                <td>{formatStat(totals.damageDealt)}</td>
                <td>{formatCount(totals.kills)}</td>
                <td>{formatCount(totals.deaths)}</td>
                <td>{averageDepth}</td>
                <td>{formatCount(npc.search.fallbackTurns)}</td>
                <td>{formatCount(npc.search.limitedTurns)}</td>
                <td>{formatCount(npc.search.resignationCheckLimitedTurns)}</td>
              </tr>;
            })}</tbody>
          </table>
        </div>
        <div className="simulation-npc-breakdowns">
          {npcs.map(npc => <details className="simulation-npc-breakdown" key={npc.npcId}>
            <summary>{npcName(npc.npcId)} piece breakdown</summary>
            <div className="simulation-table-scroll">
              <table className="simulation-table">
                <caption>{title} — {npcName(npc.npcId)} pieces</caption>
                <thead><tr>
                  <th scope="col">Piece</th>
                  <th scope="col">Actions</th>
                  <th scope="col">Moves</th>
                  <th scope="col">Melee</th>
                  <th scope="col">Ranged</th>
                  <th scope="col">Damage (HP)</th>
                  <th scope="col">Kills</th>
                  <th scope="col">Deaths</th>
                  <th scope="col">Promotions</th>
                </tr></thead>
                <tbody>{pieceTypes.map(piece => {
                  const stats = npc.pieces[piece];
                  return <tr key={piece}>
                    <th scope="row">{piece}</th>
                    <td>{formatCount(stats.actions)}</td>
                    <td>{formatCount(stats.moves)}</td>
                    <td>{formatCount(stats.meleeAttacks)}</td>
                    <td>{formatCount(stats.rangedAttacks)}</td>
                    <td>{formatStat(stats.damageDealt)}</td>
                    <td>{formatCount(stats.kills)}</td>
                    <td>{formatCount(stats.deaths)}</td>
                    <td>{formatCount(stats.promotions)}</td>
                  </tr>;
                })}</tbody>
              </table>
            </div>
          </details>)}
        </div>
      </>
      : <p>No per-NPC diagnostics were returned.</p>}
  </section>;
}

function ScenarioSummary({ title, scenario, maxNodes, id }: {
  title: string;
  scenario: ExperimentReport['baseline'];
  maxNodes: number;
  id: string;
}) {
  const actions = actionCounts(scenario.matches);
  const chanceUsage = chanceAbilityUsage(scenario.matches);
  const completedGames = scenario.whiteWins + scenario.blackWins + scenario.draws;
  return <section className="simulation-scenario" aria-labelledby={`${id}-heading`}>
    <h3 id={`${id}-heading`}>{title}</h3>
    <dl className="simulation-outcomes">
      <div><dt>White wins</dt><dd>{formatCount(scenario.whiteWins)} · {completedRate(scenario.whiteWins, completedGames)}</dd></div>
      <div><dt>Black wins</dt><dd>{formatCount(scenario.blackWins)} · {completedRate(scenario.blackWins, completedGames)}</dd></div>
      <div><dt>Draws</dt><dd>{formatCount(scenario.draws)} · {completedRate(scenario.draws, completedGames)}</dd></div>
      <div><dt>Unfinished</dt><dd>{formatCount(scenario.unfinished)}</dd></div>
      <div><dt>Average match length</dt><dd>{formatAverage(scenario.averagePlies, 'plies')}</dd></div>
    </dl>
    <p className="simulation-help">Outcome percentages use completed games only (White wins + Black wins + draws); unfinished games are excluded. Piece and action totals include played histories from unfinished matches. Average length uses completed games only.</p>
    <section className="simulation-subsection">
      <h4>Action breakdown</h4>
      <dl className="simulation-action-counts">
        <div><dt>Move actions</dt><dd>{formatCount(actions.move)}</dd></div>
        <div><dt>Castles</dt><dd>{formatCount(actions.castle)}</dd></div>
        <div><dt>Melee attacks</dt><dd>{formatCount(actions.melee)}</dd></div>
        <div><dt>Ranged attacks</dt><dd>{formatCount(actions.ranged)}</dd></div>
        <div><dt>En passant attacks</dt><dd>{formatCount(actions.enPassant)}</dd></div>
      </dl>
    </section>
    <section className="simulation-subsection">
      <h4>Chance-based ability events</h4>
      <ul className="simulation-chance-stats">
        <li>King ranged evasion ({EVADE_CHANCE * 100}% chance): {chanceUsage.observedEvades} observed evades from {chanceUsage.evadeAttempts} ranged attacks against evade-enabled targets.</li>
        <li>Knight double damage ({KNIGHT_DOUBLE_DAMAGE_CHANCE * 100}% chance): {chanceUsage.observedDoubleHits} visible doubled hits from {chanceUsage.knightEligibleHits} eligible knight melee hits. Hits capped by the target's remaining HP may hide a proc.</li>
      </ul>
    </section>
    {colors.map(color => <section className="simulation-subsection" key={color}>
      <h4>{colorName(color)} piece statistics</h4>
      <div className="simulation-table-scroll">
        <table className="simulation-table">
          <caption>{title} — {colorName(color)} pieces</caption>
          <thead><tr>
            <th scope="col">Piece</th>
            <th scope="col">Actions</th>
            <th scope="col">Moves</th>
            <th scope="col">Melee</th>
            <th scope="col">Ranged</th>
            <th scope="col">Damage (HP)</th>
            <th scope="col">Kills</th>
            <th scope="col">Deaths</th>
            <th scope="col">Promotions</th>
          </tr></thead>
          <tbody>{pieceTypes.map(piece => {
            const stats = scenario.pieces[color][piece];
            return <tr key={piece}>
              <th scope="row">{piece}</th>
              <td>{formatCount(stats.actions)}</td>
              <td>{formatCount(stats.moves)}</td>
              <td>{formatCount(stats.meleeAttacks)}</td>
              <td>{formatCount(stats.rangedAttacks)}</td>
              <td>{formatStat(stats.damageDealt)}</td>
              <td>{formatCount(stats.kills)}</td>
              <td>{formatCount(stats.deaths)}</td>
              <td>{formatCount(stats.promotions)}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>
    </section>)}
    <SearchDiagnostics matches={scenario.matches} maxNodes={maxNodes} />
    <NpcDiagnostics title={title} npcs={scenario.npcs} />
    <RatingsTable title={title} ratings={scenario.ratings} />
  </section>;
}

function RatingsTable({ title, ratings }: {
  title: string;
  ratings: ExperimentReport['baseline']['ratings'];
}) {
  return <section className="simulation-subsection">
    <h4>{title} provisional offline ratings</h4>
    <p className="simulation-warning">Uncalibrated estimates from this experiment only. Sequential Elo depends on NPC initial ratings and match order. Live NPC play uses time-based AI settings; fixed-node simulations do not reproduce live strength exactly. Sample games include rated completed non-self-play matches only; unfinished and self-play matches are excluded. Ratings from curated positions are not comparable with starting-position ratings, and these results never change live rankings.</p>
    {ratings.length
      ? <div className="simulation-table-scroll">
        <table className="simulation-table">
          <caption>{title} provisional ratings and sample sizes</caption>
          <thead><tr>
            <th scope="col">NPC</th>
            <th scope="col">Initial → offline</th>
            <th scope="col">Sample games</th>
            <th scope="col">W–L–D</th>
          </tr></thead>
          <tbody>{ratings.map(rating => <tr key={rating.npcId}>
            <th scope="row">{npcName(rating.npcId)}</th>
            <td>{formatCount(rating.initialRating)} → {formatCount(rating.rating)}</td>
            <td>{formatCount(rating.games)}</td>
            <td>{rating.wins}–{rating.losses}–{rating.draws}</td>
          </tr>)}</tbody>
        </table>
      </div>
      : <p>No provisional ratings were returned.</p>}
  </section>;
}

function PieceStatComparison({ report }: { report: ExperimentReport }) {
  function comparison(before: number, after: number, format: (value: number) => string = formatCount) {
    return `${format(before)} → ${format(after)} (Δ ${formatSigned(after - before, format)})`;
  }
  return <section className="simulation-card" aria-labelledby="simulation-piece-comparison-heading">
    <h3 id="simulation-piece-comparison-heading">Piece-stat comparison</h3>
    <p className="simulation-help">Each cell shows baseline → variant, then the variant-minus-baseline change. Damage is shown in HP units.</p>
    {colors.map(color => <div className="simulation-subsection" key={color}>
      <h4>{colorName(color)}</h4>
      <div className="simulation-table-scroll">
        <table className="simulation-table simulation-comparison-table">
          <caption>{colorName(color)} piece-stat comparison</caption>
          <thead><tr>
            <th scope="col">Piece</th>
            <th scope="col">Actions</th>
            <th scope="col">Moves</th>
            <th scope="col">Melee</th>
            <th scope="col">Ranged</th>
            <th scope="col">Damage (HP)</th>
            <th scope="col">Kills</th>
            <th scope="col">Deaths</th>
            <th scope="col">Promotions</th>
          </tr></thead>
          <tbody>{pieceTypes.map(piece => {
            const baselineStats = report.baseline.pieces[color][piece];
            const variantStats = report.variant.pieces[color][piece];
            return <tr key={piece}>
              <th scope="row">{piece}</th>
              <td>{comparison(baselineStats.actions, variantStats.actions)}</td>
              <td>{comparison(baselineStats.moves, variantStats.moves)}</td>
              <td>{comparison(baselineStats.meleeAttacks, variantStats.meleeAttacks)}</td>
              <td>{comparison(baselineStats.rangedAttacks, variantStats.rangedAttacks)}</td>
              <td>{comparison(baselineStats.damageDealt, variantStats.damageDealt, formatStat)}</td>
              <td>{comparison(baselineStats.kills, variantStats.kills)}</td>
              <td>{comparison(baselineStats.deaths, variantStats.deaths)}</td>
              <td>{comparison(baselineStats.promotions, variantStats.promotions)}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>
    </div>)}
  </section>;
}

function ComparisonSummary({ report }: { report: ExperimentReport }) {
  const { comparison } = report;
  const averagePlyDifference = comparison.averagePlyDifference === null
    ? 'Not available'
    : `${formatSigned(comparison.averagePlyDifference, value => value.toLocaleString(undefined, { maximumFractionDigits: 1 }))} plies`;
  return <section className="simulation-card" aria-labelledby="simulation-comparison-heading">
    <h3 id="simulation-comparison-heading">Paired outcome and action changes</h3>
    <dl className="simulation-comparison-counts">
      <div><dt>Paired matches</dt><dd>{formatCount(comparison.pairedMatches)}</dd></div>
      <div><dt>Completed pairs</dt><dd>{formatCount(comparison.completedPairs)}</dd></div>
      <div><dt>Outcome changes (completed pairs)</dt><dd>{formatCount(comparison.outcomeChanges)}</dd></div>
      <div><dt>First-action changes</dt><dd>{formatCount(comparison.firstActionChanges)}</dd></div>
      <div><dt>Any-action changes</dt><dd>{formatCount(comparison.anyActionChanges)}</dd></div>
      <div><dt>Average ply-count difference (variant − baseline)</dt><dd>{averagePlyDifference}</dd></div>
    </dl>
    <p className="simulation-help">Action differences compare move kind, squares, and promotion. They can include seeded opening moves and the divergent legal move sets that follow, not necessarily different bot decisions. Seeds are reused across baseline/variant and reverse-color pairings, but different paths or legal sets can lead to different later random events. The experiment runner controls pairing.</p>
  </section>;
}

function scenarioLabel(id: ScenarioId) {
  return SCENARIOS.find(scenario => scenario.id === id)?.label ?? id;
}

function ReproducibilityDetails({ report }: { report: ExperimentReport }) {
  const { metadata } = report;
  const rules = metadata.ruleParameters;
  return <details className="simulation-reproducibility">
    <summary>Reproducibility snapshots and limitations</summary>
    <p>The JSON export includes the selected NPC depth/live-time settings and current rule-parameter snapshots shown here, plus the seed, setup, scenario, limits, and full match histories. Replaying or comparing results also requires the same code revision; no Git revision is captured automatically.</p>
    <h4>NPC settings at run time</h4>
    <div className="simulation-table-scroll">
      <table className="simulation-table">
        <caption>Selected NPC settings snapshot</caption>
        <thead><tr>
          <th scope="col">NPC</th>
          <th scope="col">Initial rating</th>
          <th scope="col">Maximum search depth</th>
          <th scope="col">Live time limit</th>
        </tr></thead>
        <tbody>{metadata.npcProfiles.map(npc => <tr key={npc.npcId}>
          <th scope="row">{npc.name}</th>
          <td>{formatCount(npc.initialRating)}</td>
          <td>{formatCount(npc.maxDepth)}</td>
          <td>{formatCount(npc.liveMaxTimeMs)} ms</td>
        </tr>)}</tbody>
      </table>
    </div>
    <h4>Rule parameters at run time</h4>
    <dl className="simulation-metadata-values">
      <div><dt>Stat scale</dt><dd>{formatCount(rules.statScale)} internal units per point</dd></div>
      <div><dt>Stat step</dt><dd>{formatCount(rules.statStep)} internal units per upgrade level</dd></div>
      <div><dt>HP/damage cap</dt><dd>{formatStat(rules.maxStat)}</dd></div>
      <div><dt>Ranged base damage</dt><dd>{formatStat(rules.rangedDamage)}</dd></div>
      <div><dt>Ranged attack range</dt><dd>{formatCount(rules.rangedRange)} squares</dd></div>
      <div><dt>King evasion chance</dt><dd>{rules.evadeChance * 100}%</dd></div>
      <div><dt>Knight double-damage chance</dt><dd>{rules.knightDoubleDamageChance * 100}%</dd></div>
      <div><dt>Repetition draw count</dt><dd>{formatCount(rules.repetitionDrawCount)}</dd></div>
    </dl>
    <div className="simulation-table-scroll">
      <table className="simulation-table">
        <caption>Base piece-stat snapshot</caption>
        <thead><tr>
          <th scope="col">Piece</th>
          <th scope="col">Unit class</th>
          <th scope="col">Base max HP</th>
          <th scope="col">Base damage</th>
        </tr></thead>
        <tbody>{pieceTypes.map(piece => <tr key={piece}>
          <th scope="row">{piece}</th>
          <td>{rules.pieceStats[piece].unitClass}</td>
          <td>{formatStat(rules.pieceStats[piece].maxHp)}</td>
          <td>{formatStat(rules.pieceStats[piece].damage)}</td>
        </tr>)}</tbody>
      </table>
    </div>
  </details>;
}

function ExperimentResults({ report, showExport = true, heading = 'Experiment results' }: {
  report: ExperimentReport;
  showExport?: boolean;
  heading?: string;
}) {
  const selectedScenario = report.config.scenario ?? 'starting-position';
  const baselineChanges = settingsDifferences(defaultSetup(), report.config.baseline);
  const variantChanges = settingsDifferences(report.config.baseline, report.config.variant);
  return <section className="simulation-results" aria-labelledby="simulation-results-heading">
    <div className="simulation-results-header">
      <div>
        <h2 id="simulation-results-heading">{heading} — {scenarioLabel(selectedScenario)}</h2>
        <p>Seed {report.config.seed} · {report.config.maxNodes} nodes/search · {report.config.maxPlies} plies/match · {report.config.openingPlies} seeded opening plies</p>
      </div>
      {showExport && <button type="button" className="simulation-button" onClick={() => downloadExperimentReport(report)}>Download JSON with full move histories</button>}
    </div>
    <p className="simulation-warning">Unfinished matches stopped at the ply cap are reported separately and are not draws. Fixed-node choices are deterministic: without randomized openings or eligible chance events, repeated games can be identical, so a large count alone is not diverse evidence. Randomized opening plies add variation but are not NPC decisions. The JSON export includes complete match configurations, event-bearing histories, and reproducibility snapshots.</p>
    <p className="simulation-help">These results reflect the settings captured when the experiment ran; changes to the controls above do not update this report. Use Saved run comparison above to compare it with another completed report.</p>
    <details className="simulation-reproducibility">
      <summary>Setup changes in this report</summary>
      <h4>Baseline changes from defaults</h4>
      {baselineChanges.length ? <ul>{baselineChanges.map(change => <li key={change}>{change}</li>)}</ul> : <p>Baseline used default upgrades.</p>}
      <h4>Variant changes from baseline</h4>
      {variantChanges.length ? <ul>{variantChanges.map(change => <li key={change}>{change}</li>)}</ul> : <p>Variant matched baseline.</p>}
    </details>
    <p className="simulation-help">Setup upgrades stay with White or Black when colors are swapped; they do not follow an NPC identity. Read the matchup records by named NPC and seat.</p>
    <ReproducibilityDetails report={report} />
    <ComparisonSummary report={report} />
    <NpcMatchupComparison baseline={report.baseline} variant={report.variant} />
    <PieceStatComparison report={report} />
    <div className="simulation-scenarios">
      <ScenarioSummary id="baseline-results" title="Baseline" scenario={report.baseline} maxNodes={report.config.maxNodes} />
      <ScenarioSummary id="variant-results" title="Variant" scenario={report.variant} maxNodes={report.config.maxNodes} />
    </div>
  </section>;
}

type OutcomeCounts = Pick<ExperimentReport['baseline'], 'whiteWins' | 'blackWins' | 'draws' | 'unfinished'>;

function conciseOutcomes(scenario: OutcomeCounts) {
  const completed = scenario.whiteWins + scenario.blackWins + scenario.draws;
  return `W ${scenario.whiteWins} (${completedRate(scenario.whiteWins, completed)}) · B ${scenario.blackWins} (${completedRate(scenario.blackWins, completed)}) · D ${scenario.draws} (${completedRate(scenario.draws, completed)}) · U ${scenario.unfinished}`;
}

function SweepResults({ report, selectedLevel, onSelectLevel }: {
  report: SweepReport;
  selectedLevel: number | null;
  onSelectLevel: (index: number | null) => void;
}) {
  const selected = selectedLevel === null ? undefined : report.results[selectedLevel];
  return <section className="simulation-results" aria-labelledby="simulation-sweep-results-heading">
    <div className="simulation-results-header">
      <div>
        <h2 id="simulation-sweep-results-heading">Sweep results — {scenarioLabel(report.config.experiment.scenario ?? 'starting-position')}</h2>
        <p>{report.config.target.side === 'both' ? 'White and Black' : colorName(report.config.target.side)} {report.config.target.piece} {statLabels[report.config.target.stat]} levels: {report.config.target.levels.join(', ')}</p>
      </div>
      <button type="button" className="simulation-button" onClick={() => downloadSweepReport(report)}>Download whole sweep JSON</button>
    </div>
    <p className="simulation-warning">The sweep holds baseline fixed and changes only the selected variant stat at each level; other variant settings stay fixed. Unfinished games are not draws. Fixed-node play can repeat identical games when no randomized opening or eligible chance event occurs, so a large count alone is not diverse evidence. Randomized opening plies are not NPC decisions. The whole-sweep export includes every level report, histories, and metadata snapshots.</p>
    <p className="simulation-help">These results reflect the settings captured when the sweep ran; changes to the controls above do not update this report. Use Saved run comparison above to compare it with another completed report.</p>
    <p className="simulation-help">Win percentages below use completed games only (White wins + Black wins + draws); unfinished games are excluded. Open a row for its complete NPC, piece-stat, search, rating, and move-history report.</p>
    <div className="simulation-table-scroll">
      <table className="simulation-table simulation-sweep-table">
        <caption>Baseline versus variant results per sweep level</caption>
        <thead><tr>
          <th scope="col">Variant stat level</th>
          <th scope="col">Baseline W/B/D/U</th>
          <th scope="col">Variant W/B/D/U</th>
          <th scope="col">Outcome changes</th>
          <th scope="col">Open level report</th>
        </tr></thead>
        <tbody>{report.results.map((item, index) => {
          const expanded = selectedLevel === index;
          return <tr key={`${item.level}-${index}`}>
            <th scope="row">{item.level}</th>
            <td>{conciseOutcomes(item.report.baseline)}</td>
            <td>{conciseOutcomes(item.report.variant)}</td>
            <td>{formatCount(item.report.comparison.outcomeChanges)} / {formatCount(item.report.comparison.completedPairs)} completed pairs</td>
            <td>
              <button
                type="button"
                className="simulation-button"
                aria-expanded={expanded}
                aria-controls="simulation-sweep-level-report"
                onClick={() => onSelectLevel(expanded ? null : index)}
              >
                {expanded ? 'Close report' : 'Open report'}
              </button>
            </td>
          </tr>;
        })}</tbody>
      </table>
    </div>
    <div id="simulation-sweep-level-report" className="simulation-sweep-level-report" hidden={!selected}>
      {selected && <ExperimentResults report={selected.report} showExport={false} heading={`Level ${selected.level} report`} />}
    </div>
  </section>;
}

function saveJson(payload: unknown, fileName: string) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

function downloadExperimentReport(report: ExperimentReport) {
  const payload = {
    format: 'clickerchess-simulation-lab',
    formatVersion: 1,
    exportedAt: new Date().toISOString(),
    reproducibility: report.config,
    metadata: report.metadata,
    report,
  };
  saveJson(payload, `clickerchess-simulation-seed-${report.config.seed}.json`);
}

function downloadSweepReport(report: SweepReport) {
  const payload = {
    format: 'clickerchess-simulation-sweep',
    formatVersion: 1,
    exportedAt: new Date().toISOString(),
    reproducibility: report.config,
    report,
  };
  saveJson(payload, `clickerchess-sweep-seed-${report.config.experiment.seed}.json`);
}

type SavedRunComparisonRow = { label: string; first: string; second: string };

function savedReportTypeLabel(type: SavedSimulationReport['type']) {
  return type === 'experiment' ? 'Experiment' : 'One-stat sweep';
}

function savedReportScenario(record: SavedSimulationReport) {
  return scenarioLabel(record.type === 'experiment' ? record.report.config.scenario ?? 'starting-position' : record.report.config.experiment.scenario ?? 'starting-position');
}

function savedReportSummary(record: SavedSimulationReport) {
  if (record.type === 'experiment') {
    return `${savedReportScenario(record)} · seed ${record.report.config.seed} · ${record.report.baseline.matches.length + record.report.variant.matches.length} match runs`;
  }
  return `${savedReportScenario(record)} · seed ${record.report.config.experiment.seed} · ${record.report.results.length} sweep levels`;
}

function savedReportNpcNames(record: SavedSimulationReport) {
  const ids = record.type === 'experiment' ? record.report.config.npcIds : record.report.config.experiment.npcIds;
  return ids.map(npcName).join(', ');
}

function sumSweepOutcomes(report: SweepReport, scenario: 'baseline' | 'variant'): OutcomeCounts {
  return report.results.reduce((total, item) => ({
    whiteWins: total.whiteWins + item.report[scenario].whiteWins,
    blackWins: total.blackWins + item.report[scenario].blackWins,
    draws: total.draws + item.report[scenario].draws,
    unfinished: total.unfinished + item.report[scenario].unfinished,
  }), { whiteWins: 0, blackWins: 0, draws: 0, unfinished: 0 });
}

function savedRunComparisonRows(first: SavedSimulationReport, second: SavedSimulationReport): SavedRunComparisonRow[] {
  const rows: SavedRunComparisonRow[] = [
    { label: 'Report type', first: savedReportTypeLabel(first.type), second: savedReportTypeLabel(second.type) },
    { label: 'Scenario', first: savedReportScenario(first), second: savedReportScenario(second) },
    { label: 'Seed', first: formatCount(first.type === 'experiment' ? first.report.config.seed : first.report.config.experiment.seed), second: formatCount(second.type === 'experiment' ? second.report.config.seed : second.report.config.experiment.seed) },
    { label: 'NPCs', first: savedReportNpcNames(first), second: savedReportNpcNames(second) },
  ];
  if (first.type === 'experiment' && second.type === 'experiment') {
    rows.push(
      { label: 'Baseline W/B/D/U', first: conciseOutcomes(first.report.baseline), second: conciseOutcomes(second.report.baseline) },
      { label: 'Variant W/B/D/U', first: conciseOutcomes(first.report.variant), second: conciseOutcomes(second.report.variant) },
      { label: 'Paired matches', first: formatCount(first.report.comparison.pairedMatches), second: formatCount(second.report.comparison.pairedMatches) },
      { label: 'Completed pairs', first: formatCount(first.report.comparison.completedPairs), second: formatCount(second.report.comparison.completedPairs) },
      { label: 'Outcome changes', first: formatCount(first.report.comparison.outcomeChanges), second: formatCount(second.report.comparison.outcomeChanges) },
      { label: 'First-action changes', first: formatCount(first.report.comparison.firstActionChanges), second: formatCount(second.report.comparison.firstActionChanges) },
      { label: 'Any-action changes', first: formatCount(first.report.comparison.anyActionChanges), second: formatCount(second.report.comparison.anyActionChanges) },
    );
  } else if (first.type === 'sweep' && second.type === 'sweep') {
    const firstBaseline = sumSweepOutcomes(first.report, 'baseline');
    const secondBaseline = sumSweepOutcomes(second.report, 'baseline');
    const firstVariant = sumSweepOutcomes(first.report, 'variant');
    const secondVariant = sumSweepOutcomes(second.report, 'variant');
    rows.push(
      { label: 'Sweep target', first: `${first.report.config.target.side} ${first.report.config.target.piece} ${statLabels[first.report.config.target.stat]}`, second: `${second.report.config.target.side} ${second.report.config.target.piece} ${statLabels[second.report.config.target.stat]}` },
      { label: 'Levels', first: first.report.config.target.levels.join(', '), second: second.report.config.target.levels.join(', ') },
      { label: 'Baseline W/B/D/U across levels', first: conciseOutcomes(firstBaseline), second: conciseOutcomes(secondBaseline) },
      { label: 'Variant W/B/D/U across levels', first: conciseOutcomes(firstVariant), second: conciseOutcomes(secondVariant) },
      { label: 'Level reports', first: formatCount(first.report.results.length), second: formatCount(second.report.results.length) },
    );
  } else {
    rows.push({ label: 'Type-specific metrics', first: 'Open the full report', second: 'Open the full report' });
  }
  return rows;
}

function savedRunDate(record: SavedSimulationReport) {
  return new Date(record.createdAt).toLocaleString();
}

function SavedRunsSection({ records, selectedIds, loading, error, disabled, onToggle, onOpen, onDelete }: {
  records: SavedSimulationReport[];
  selectedIds: string[];
  loading: boolean;
  error: string;
  disabled: boolean;
  onToggle: (id: string) => void;
  onOpen: (record: SavedSimulationReport) => void;
  onDelete: (id: string) => void;
}) {
  return <section className="simulation-saved-runs-section" aria-labelledby="simulation-saved-runs-heading">
    <div className="simulation-results-header">
      <div>
        <h2 id="simulation-saved-runs-heading">Saved simulation runs</h2>
        <p>Completed experiments and sweeps are saved automatically in this browser. Select two saved runs to compare their captured settings and results.</p>
      </div>
      {selectedIds.length > 0 && <p className="simulation-help">{selectedIds.length} of 2 comparison slots selected.</p>}
    </div>
    {loading && <p className="simulation-status" role="status">Loading saved simulation runs…</p>}
    {error && <p className="simulation-error" role="alert">{error}</p>}
    {!loading && !records.length && <p className="simulation-help">No completed simulation runs have been saved on this device yet.</p>}
    {records.length > 0 && <ul className="simulation-saved-runs">
      {records.map(record => {
        const selected = selectedIds.includes(record.id);
        const selectionFull = selectedIds.length >= 2 && !selected;
        return <li className="simulation-saved-run" key={record.id}>
          <label className="simulation-saved-run-select">
            <input
              type="checkbox"
              checked={selected}
              disabled={disabled || selectionFull}
              onChange={() => onToggle(record.id)}
              aria-label={`Select ${savedReportTypeLabel(record.type)} from ${savedRunDate(record)} for comparison`}
            />
            <span>
              <strong>{savedReportTypeLabel(record.type)} · {savedReportScenario(record)}</strong>
              <small>{savedReportSummary(record)} · saved {savedRunDate(record)}</small>
            </span>
          </label>
          <div className="simulation-saved-run-actions">
            <button type="button" className="simulation-button" disabled={disabled} onClick={() => onOpen(record)}>Open</button>
            <button type="button" className="simulation-button simulation-delete" disabled={disabled} onClick={() => onDelete(record.id)}>Delete</button>
          </div>
        </li>;
      })}
    </ul>}
  </section>;
}

function SavedRunComparison({ first, second, onOpen, onClear }: {
  first: SavedSimulationReport;
  second: SavedSimulationReport;
  onOpen: (record: SavedSimulationReport) => void;
  onClear: () => void;
}) {
  const rows = savedRunComparisonRows(first, second);
  return <section className="simulation-saved-comparison" aria-labelledby="simulation-saved-comparison-heading">
    <div className="simulation-results-header">
      <div>
        <h2 id="simulation-saved-comparison-heading">Saved run comparison</h2>
        <p>These reports were run separately. Their values are shown side by side; equal seeds do not make different configurations statistically independent.</p>
      </div>
      <button type="button" className="simulation-button" onClick={onClear}>Clear comparison</button>
    </div>
    <div className="simulation-saved-comparison-grid">
      {[first, second].map((record, index) => <article className="simulation-saved-run-card" key={record.id}>
        <h3>{index === 0 ? 'First saved run' : 'Second saved run'}</h3>
        <p><strong>{savedReportTypeLabel(record.type)} · {savedReportScenario(record)}</strong></p>
        <p className="simulation-help">{savedReportSummary(record)} · saved {savedRunDate(record)}</p>
        <p className="simulation-help">NPCs: {savedReportNpcNames(record)}</p>
        <button type="button" className="simulation-button" onClick={() => onOpen(record)}>Open full report</button>
      </article>)}
    </div>
    {rows.length
      ? <div className="simulation-table-scroll">
        <table className="simulation-table simulation-saved-comparison-table">
          <caption>Saved report metrics side by side</caption>
          <thead><tr><th scope="col">Metric</th><th scope="col">First saved run</th><th scope="col">Second saved run</th></tr></thead>
          <tbody>{rows.map(row => <tr key={row.label}><th scope="row">{row.label}</th><td>{row.first}</td><td>{row.second}</td></tr>)}</tbody>
        </table>
      </div>
      : <p className="simulation-help">These saved runs use different report types. Open either full report for the detailed type-specific comparison.</p>}
  </section>;
}

export function SimulationLab({ active = true }: { active?: boolean }) {
  const [npcIds, setNpcIds] = useState<string[]>(() => NPCS.slice(0, 2).map(npc => npc.id));
  const [includeSelfPlay, setIncludeSelfPlay] = useState(false);
  const [runMode, setRunMode] = useState<'experiment' | 'sweep'>('experiment');
  const [gamesPerColor, setGamesPerColor] = useState('1');
  const [maxNodes, setMaxNodes] = useState('50');
  const [maxPlies, setMaxPlies] = useState('60');
  const [seed, setSeed] = useState('1');
  const [openingPlies, setOpeningPlies] = useState('0');
  const [scenarioId, setScenarioId] = useState<ScenarioId>('starting-position');
  const [sweepPiece, setSweepPiece] = useState<PieceType>('pawn');
  const [sweepStat, setSweepStat] = useState<StatKey>('hp');
  const [sweepSide, setSweepSide] = useState<SweepTarget['side']>('white');
  const [sweepLevelsText, setSweepLevelsText] = useState('0, 1, 2');
  const [baselineSetup, setBaselineSetup] = useState<Setup>(() => defaultSetup());
  const [variantSetup, setVariantSetup] = useState<Setup>(() => defaultSetup());
  const [runState, setRunState] = useState<'idle' | 'running' | 'complete' | 'cancelled' | 'error'>('idle');
  const [showValidation, setShowValidation] = useState(false);
  const [progress, setProgress] = useState<ExperimentProgress | null>(null);
  const [report, setReport] = useState<ExperimentReport | null>(null);
  const [sweepReport, setSweepReport] = useState<SweepReport | null>(null);
  const [selectedSweepLevel, setSelectedSweepLevel] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [savedReports, setSavedReports] = useState<SavedSimulationReport[]>([]);
  const [savedReportsLoading, setSavedReportsLoading] = useState(true);
  const [savedReportsError, setSavedReportsError] = useState('');
  const [selectedSavedIds, setSelectedSavedIds] = useState<string[]>([]);
  const workerRef = useRef<Worker | null>(null);
  const runIdRef = useRef(0);
  const isRunning = runState === 'running';
  const canStart = npcIds.length >= 2 || (npcIds.length >= 1 && includeSelfPlay);
  const differences = settingsDifferences(baselineSetup, variantSetup);
  const maximumSweepLevel = statMaximum(sweepPiece, sweepStat);
  const sweepLevels = parseSweepLevels(sweepLevelsText, maximumSweepLevel);
  const sweepTarget = { side: sweepSide, piece: sweepPiece, stat: sweepStat };
  const missingAbilities = missingSweepAbilities(variantSetup, sweepTarget);

  const parsedGamesPerColor = parseBoundedInteger(gamesPerColor, 1, MAX_GAMES_PER_COLOR);
  const parsedMaxNodes = parseBoundedInteger(maxNodes, 1, MAX_NODE_BUDGET);
  const parsedMaxPlies = parseBoundedInteger(maxPlies, 10, MAX_PLY_LIMIT);
  const parsedSeed = parseBoundedInteger(seed, 0, MAX_SEED);
  const openingMaximum = Math.min(MAX_OPENING_PLIES, parsedMaxPlies ?? MAX_PLY_LIMIT);
  const parsedOpeningPlies = parseBoundedInteger(openingPlies, 0, openingMaximum);
  const numericSettingsValid = parsedGamesPerColor !== null
    && parsedMaxNodes !== null
    && parsedMaxPlies !== null
    && parsedSeed !== null
    && parsedOpeningPlies !== null;
  const levelCount = runMode === 'sweep' ? sweepLevels.levels.length : 1;
  const scheduleReady = numericSettingsValid
    && (runMode !== 'sweep' || (!sweepLevels.error && sweepLevels.levels.length > 0 && missingAbilities.length === 0));
  const scheduledGames = scheduleReady && parsedGamesPerColor !== null
    ? expectedTotalGames(npcIds.length, parsedGamesPerColor, includeSelfPlay, levelCount)
    : null;
  const selectedSavedReports = selectedSavedIds
    .map(id => savedReports.find(record => record.id === id))
    .filter((record): record is SavedSimulationReport => record !== undefined);

  useEffect(() => {
    let cancelled = false;
    setSavedReportsLoading(true);
    void loadSimulationReports().then(records => {
      if (cancelled) return;
      setSavedReports(current => {
        const storedIds = new Set(records.map(record => record.id));
        return [...records, ...current.filter(record => !storedIds.has(record.id))]
          .sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt));
      });
      setSavedReportsLoading(false);
      setSavedReportsError('');
    }).catch(error => {
      if (cancelled) return;
      setSavedReportsLoading(false);
      setSavedReportsError(error instanceof Error ? error.message : 'Saved simulation reports could not be loaded.');
    });
    return () => { cancelled = true; };
  }, []);

  const cancelRun = useCallback(() => {
    const worker = workerRef.current;
    if (!worker) return;
    workerRef.current = null;
    runIdRef.current += 1;
    worker.terminate();
    setProgress(null);
    setRunState('cancelled');
    setErrorMessage('');
  }, []);

  useEffect(() => {
    if (!active) cancelRun();
  }, [active, cancelRun]);

  useEffect(() => () => {
    runIdRef.current += 1;
    workerRef.current?.terminate();
    workerRef.current = null;
  }, []);

  function toggleNpc(npcId: string, checked: boolean) {
    setNpcIds(current => {
      const selected = new Set(current);
      if (checked) selected.add(npcId);
      else selected.delete(npcId);
      return NPCS.filter(npc => selected.has(npc.id)).map(npc => npc.id);
    });
  }

  async function persistCompletedReport(nextReport: SimulationReport) {
    try {
      const saved = await saveSimulationReport(nextReport);
      setSavedReports(current => [saved, ...current]);
      setSavedReportsError('');
    } catch (error) {
      setSavedReportsError(error instanceof Error ? `Report completed, but it was not saved locally: ${error.message}` : 'Report completed, but it was not saved locally.');
    }
  }

  function openSavedReport(saved: SavedSimulationReport) {
    if (isRunning) return;
    if (saved.type === 'experiment') {
      setReport(saved.report);
      setSweepReport(null);
    } else {
      setSweepReport(saved.report);
      setReport(null);
    }
    setSelectedSweepLevel(null);
    setErrorMessage('');
    setRunState('complete');
  }

  function toggleSavedComparison(id: string) {
    setSelectedSavedIds(current => current.includes(id)
      ? current.filter(selectedId => selectedId !== id)
      : current.length < 2 ? [...current, id] : current);
  }

  function clearSavedComparison() {
    setSelectedSavedIds([]);
  }

  function removeSavedReport(id: string) {
    void deleteSimulationReport(id).then(() => {
      setSavedReports(current => current.filter(record => record.id !== id));
      setSelectedSavedIds(current => current.filter(selectedId => selectedId !== id));
      setSavedReportsError('');
    }).catch(error => {
      setSavedReportsError(error instanceof Error ? error.message : 'The saved simulation report could not be deleted.');
    });
  }

  function runSimulation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setShowValidation(true);
    if (isRunning || workerRef.current || !canStart) return;
    if (
      parsedGamesPerColor === null
      || parsedMaxNodes === null
      || parsedMaxPlies === null
      || parsedSeed === null
      || parsedOpeningPlies === null
      || (runMode === 'sweep' && (!sweepLevels.levels.length || sweepLevels.error || missingAbilities.length))
    ) return;

    const experiment: ExperimentConfig = {
      npcIds: [...npcIds],
      gamesPerColor: parsedGamesPerColor,
      includeSelfPlay,
      seed: parsedSeed,
      maxPlies: parsedMaxPlies,
      maxNodes: parsedMaxNodes,
      openingPlies: parsedOpeningPlies,
      scenario: scenarioId,
      baseline: copySetup(baselineSetup),
      variant: copySetup(variantSetup),
    };
    const runId = runIdRef.current + 1;
    runIdRef.current = runId;
    setReport(null);
    setSweepReport(null);
    setSelectedSweepLevel(null);
    setProgress({ completed: 0, total: scheduledGames ?? 0 });
    setErrorMessage('');
    setRunState('running');

    if (typeof Worker === 'undefined') {
      runIdRef.current += 1;
      setProgress(null);
      setRunState('error');
      setErrorMessage('Web Workers are unavailable in this browser. No simulation was started.');
      return;
    }

    let request: WorkerRequest;
    if (runMode === 'sweep') {
      request = {
        type: 'sweep',
        runId,
        config: {
          experiment,
          target: {
            ...sweepTarget,
            levels: [...sweepLevels.levels],
          },
        },
      };
    } else {
      request = { type: 'experiment', runId, config: experiment };
    }

    let worker: Worker | null = null;
    try {
      worker = new Worker(new URL('../simulation/simulation.worker.ts', import.meta.url), { type: 'module' });
      workerRef.current = worker;
      const fail = (message: string) => {
        if (runIdRef.current !== runId || !worker || workerRef.current !== worker) return;
        worker.terminate();
        workerRef.current = null;
        runIdRef.current += 1;
        setProgress(null);
        setRunState('error');
        setErrorMessage(message);
      };
      worker.onmessage = (messageEvent: MessageEvent<WorkerResponse>) => {
        const message = messageEvent.data;
        if (message.runId !== runId || runIdRef.current !== runId || workerRef.current !== worker) return;
        if (message.type === 'progress') {
          setProgress(message.progress);
          return;
        }
        if (message.type === 'error') {
          fail(message.message);
          return;
        }
        worker?.terminate();
        workerRef.current = null;
        setProgress(null);
        if (message.type === 'complete-experiment') {
          setReport(message.report);
          setSweepReport(null);
          void persistCompletedReport(message.report);
        } else {
          setSweepReport(message.report);
          setReport(null);
          void persistCompletedReport(message.report);
        }
        setRunState('complete');
      };
      worker.onerror = errorEvent => {
        errorEvent.preventDefault();
        fail(errorEvent.message || 'The simulation worker failed.');
      };
      worker.onmessageerror = () => fail('The simulation worker returned data that could not be read.');
      worker.postMessage(request);
    } catch (error) {
      worker?.terminate();
      if (workerRef.current === worker) workerRef.current = null;
      runIdRef.current += 1;
      setProgress(null);
      setRunState('error');
      setErrorMessage(error instanceof Error ? error.message : 'The simulation worker could not be started.');
    }
  }

  const selectedScenario = SCENARIOS.find(option => option.id === scenarioId);
  const missingAbilityText = missingAbilities.length
    ? `Enable the ${sweepPiece} ranged ability for ${missingAbilities.map(colorName).join(' and ')} in the variant setup before sweeping ${statLabels[sweepStat].toLowerCase()}.`
    : '';

  return <main className="app simulation-app" aria-labelledby="simulation-lab-heading">
    <section className="simulation-panel">
      <header className="simulation-header">
        <p className="eyebrow">Offline analysis</p>
        <h1 id="simulation-lab-heading">Simulation Lab</h1>
        <p>Compare the same NPC matchups with baseline and variant upgrades. Simulated ratings stay in each report and never affect live rankings.</p>
        <p className="simulation-help">Leaving this page cancels a running experiment. Completed reports are saved in this browser until you delete them, so you can reopen and compare them after returning.</p>
        <p className="simulation-help">Fixed-node NPC choices are deterministic. If no random opening or eligible chance-ability event occurs, repeated games can be identical; a large game count alone is not diverse evidence. Randomized openings can add variation, but those opening moves are not NPC decisions.</p>
      </header>
      <SavedRunsSection
        records={savedReports}
        selectedIds={selectedSavedIds}
        loading={savedReportsLoading}
        error={savedReportsError}
        disabled={isRunning}
        onToggle={toggleSavedComparison}
        onOpen={openSavedReport}
        onDelete={removeSavedReport}
      />
      {selectedSavedReports.length === 2 && <SavedRunComparison
        first={selectedSavedReports[0]}
        second={selectedSavedReports[1]}
        onOpen={openSavedReport}
        onClear={clearSavedComparison}
      />}
      <form noValidate onSubmit={runSimulation}>
        <fieldset className="simulation-configuration" disabled={isRunning}>
          <legend>Experiment controls</legend>
          <fieldset className="simulation-mode-options">
            <legend>Run mode</legend>
            <label>
              <input type="radio" name="simulation-run-mode" value="experiment" checked={runMode === 'experiment'} onChange={() => setRunMode('experiment')} />
              <span>Single baseline vs variant</span>
            </label>
            <label>
              <input type="radio" name="simulation-run-mode" value="sweep" checked={runMode === 'sweep'} onChange={() => setRunMode('sweep')} />
              <span>One-stat sweep</span>
            </label>
          </fieldset>
          <div className="simulation-config-grid">
            <fieldset className="simulation-npc-select">
              <legend>NPCs in the experiment</legend>
              {NPCS.map(npc => <label className="simulation-npc-choice" key={npc.id}>
                <input type="checkbox" checked={npcIds.includes(npc.id)} onChange={event => toggleNpc(npc.id, event.currentTarget.checked)} />
                <span><strong>{npc.name}</strong><small>{npc.description}</small></span>
              </label>)}
            </fieldset>
            <div className="simulation-other-controls">
              <label className="simulation-self-play">
                <input type="checkbox" checked={includeSelfPlay} onChange={event => setIncludeSelfPlay(event.currentTarget.checked)} />
                <span><strong>Include self-play</strong><small>Also match each selected NPC against itself; results are reported by White and Black seat.</small></span>
              </label>
              <BoundedNumberInput
                id="simulation-games-per-color"
                label="Games per color, per matchup"
                value={gamesPerColor}
                min={1}
                max={MAX_GAMES_PER_COLOR}
                help={`Choose 1–${formatCount(MAX_GAMES_PER_COLOR)} games for each color assignment.`}
                showValidation={showValidation}
                onChange={setGamesPerColor}
              />
              <BoundedNumberInput
                id="simulation-node-budget"
                label="Maximum search nodes per AI turn"
                value={maxNodes}
                min={1}
                max={MAX_NODE_BUDGET}
                help={`1–${formatCount(MAX_NODE_BUDGET)} nodes. Larger budgets and tournaments may take a long time; low budgets may produce depth-0 fallback moves and unrepresentative play.`}
                showValidation={showValidation}
                onChange={setMaxNodes}
              />
              <BoundedNumberInput
                id="simulation-ply-limit"
                label="Maximum plies per match"
                value={maxPlies}
                min={10}
                max={MAX_PLY_LIMIT}
                help={`10–${formatCount(MAX_PLY_LIMIT)} plies. Matches reaching this cap are unfinished, not draws.`}
                showValidation={showValidation}
                onChange={setMaxPlies}
              />
              <BoundedNumberInput
                id="simulation-seed"
                label="Reproducibility seed"
                value={seed}
                min={0}
                max={MAX_SEED}
                help={`Integer seed from 0 to ${formatCount(MAX_SEED)} used by the experiment runner.`}
                showValidation={showValidation}
                onChange={setSeed}
              />
              <BoundedNumberInput
                id="simulation-opening-plies"
                label="Seeded random opening plies (0 = none)"
                value={openingPlies}
                min={0}
                max={openingMaximum}
                help={`0–${openingMaximum} initial plies; opening choices use the experiment seed and are not NPC decisions.`}
                showValidation={showValidation}
                onChange={setOpeningPlies}
              />
              <label className="simulation-control" htmlFor="simulation-scenario">
                <span>Curated scenario</span>
                <select id="simulation-scenario" value={scenarioId} onChange={event => setScenarioId(event.currentTarget.value as ScenarioId)}>
                  {SCENARIOS.map(option => <option value={option.id} key={option.id}>{option.label}</option>)}
                </select>
                <span className="simulation-help">{selectedScenario?.description}</span>
              </label>
              <p className="simulation-help simulation-scenario-note">Starting position uses the normal initial board; Bishop pressure and Pawn race are synthetic curated positions created with the current rules and active setup. They change the test position, not rules or NPC personalities.</p>
            </div>
          </div>
          {!canStart && <p className="simulation-warning">Select at least two NPCs, or select one or more NPCs and enable self-play.</p>}
          <p className="simulation-help">Starting values are bounded convenience defaults, not calibrated strength. This lab uses a fixed node budget, not the live NPCs' time-based search settings, so provisional offline ratings do not reproduce live NPC strength exactly.</p>

          {runMode === 'sweep' && <fieldset className="simulation-sweep-options">
            <legend>One-stat sweep target</legend>
            <p className="simulation-help">Each level clones the selected variant setup, changes only this one existing stat, and compares it with the unchanged baseline.</p>
            <div className="simulation-sweep-grid">
              <label className="simulation-control" htmlFor="simulation-sweep-piece">
                <span>Piece</span>
                <select
                  id="simulation-sweep-piece"
                  value={sweepPiece}
                  onChange={event => {
                    const nextPiece = event.currentTarget.value as PieceType;
                    setSweepPiece(nextPiece);
                    if (!statKeysForPiece(nextPiece).includes(sweepStat)) setSweepStat('hp');
                  }}
                >
                  {pieceTypes.map(piece => <option key={piece} value={piece}>{piece}</option>)}
                </select>
              </label>
              <label className="simulation-control" htmlFor="simulation-sweep-stat">
                <span>Stat</span>
                <select id="simulation-sweep-stat" value={sweepStat} onChange={event => setSweepStat(event.currentTarget.value as StatKey)}>
                  {statKeysForPiece(sweepPiece).map(key => <option key={key} value={key}>{statLabels[key]}</option>)}
                </select>
              </label>
              <label className="simulation-control" htmlFor="simulation-sweep-side">
                <span>Side</span>
                <select id="simulation-sweep-side" value={sweepSide} onChange={event => setSweepSide(event.currentTarget.value as SweepTarget['side'])}>
                  <option value="white">White</option>
                  <option value="black">Black</option>
                  <option value="both">Both</option>
                </select>
              </label>
              <SweepLevelsInput value={sweepLevelsText} maximum={maximumSweepLevel} showValidation={showValidation} onChange={setSweepLevelsText} />
            </div>
            {missingAbilityText && <p className="simulation-warning" role="alert">{missingAbilityText} Sweeps never enable abilities automatically.</p>}
            <p className="simulation-help">The total scheduled-game count includes every requested level and both baseline/variant runs. Keep in mind that identical deterministic games can repeat across levels when the changed stat does not affect play.</p>
          </fieldset>}
        </fieldset>

        <div className="simulation-setup-heading">
          <div>
            <h2>Compare setups</h2>
            <p className="simulation-help">Baseline and variant are independently editable for both colors, including existing abilities and supported stat upgrades.</p>
            <p className="simulation-help">Upgrades belong to the White/Black side, not an NPC. Color-swapped pairings keep these side settings, so an NPC can receive the upgraded side in one game and the other setup in another.</p>
          </div>
          <div className="simulation-copy-actions">
            <button type="button" className="simulation-button" disabled={isRunning} onClick={() => setVariantSetup(copySetup(baselineSetup))}>Copy baseline to variant</button>
            <button type="button" className="simulation-button" disabled={isRunning} onClick={() => setBaselineSetup(copySetup(variantSetup))}>Copy variant to baseline</button>
          </div>
        </div>
        <div className="simulation-setup-grid">
          <SetupEditor id="baseline" title="Baseline setup" setup={baselineSetup} onChange={setBaselineSetup} disabled={isRunning} />
          <SetupEditor id="variant" title="Variant setup" setup={variantSetup} onChange={setVariantSetup} disabled={isRunning} />
        </div>
        <section className="simulation-settings-diff" aria-labelledby="simulation-settings-diff-heading">
          <h3 id="simulation-settings-diff-heading">Settings being compared</h3>
          {differences.length
            ? <ul>{differences.map(difference => <li key={difference}>{difference}</li>)}</ul>
            : <p>Baseline and variant settings are identical.</p>}
        </section>
        <section className="simulation-workload" aria-labelledby="simulation-workload-heading">
          <h3 id="simulation-workload-heading">Scheduled work</h3>
          {scheduledGames === null
            ? <p>Enter valid settings to calculate the total scheduled games.</p>
            : <p><strong>{formatCount(scheduledGames)} game runs</strong> across the selected matchup/color assignments and {runMode === 'sweep' ? `${formatCount(sweepLevels.levels.length)} sweep levels (baseline + variant at each level)` : 'baseline + variant'}.</p>}
          <p className="simulation-help">Progress advances after each finished game. Searches and matches can take a long time; cancellation immediately terminates the worker and discards the partial run.</p>
        </section>
        <div className="simulation-run-actions">
          <button type="submit" className="simulation-button simulation-primary" disabled={isRunning || !canStart}>
            {isRunning ? 'Simulation running…' : runMode === 'sweep' ? 'Run one-stat sweep' : 'Run experiment'}
          </button>
          <button type="button" className="simulation-button simulation-cancel" disabled={!isRunning} onClick={cancelRun}>Cancel simulation</button>
        </div>
      </form>

      {isRunning && progress && <div className="simulation-progress" role="status" aria-live="polite">
        {progress.total > 0
          ? <>
            <progress value={progress.completed} max={progress.total} aria-label="Completed simulated games" />
            <span>Finished {formatCount(progress.completed)} of {formatCount(progress.total)} scheduled games. Progress updates after each game; cancellation is immediate.</span>
          </>
          : <span>Preparing the experiment…</span>}
      </div>}
      {runState === 'cancelled' && <p className="simulation-status" role="status">Simulation cancelled. The worker was terminated and no partial report was retained.</p>}
      {runState === 'error' && <p className="simulation-error" role="alert">{errorMessage}</p>}
      {report && <ExperimentResults report={report} />}
      {sweepReport && <SweepResults report={sweepReport} selectedLevel={selectedSweepLevel} onSelectLevel={setSelectedSweepLevel} />}
    </section>
  </main>;
}
