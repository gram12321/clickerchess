import type { Color, Game, PieceType, Setup, StatLevels, UnitClass } from '../game/types.ts';

export type ScenarioId = 'starting-position' | 'bishop-pressure' | 'pawn-race';
export type SearchDiagnostics = {
  calls: number;
  nodes: number;
  completedDepthTotal: number;
  limitedTurns: number;
  resignationCheckLimitedTurns: number;
  fallbackTurns: number;
};

export type MatchSpec = {
  whiteNpcId: string;
  blackNpcId: string;
  setup: Setup;
  seed: number;
  maxPlies: number;
  maxNodes: number;
  openingPlies: number;
  scenario?: ScenarioId;
};

export type SimulationMatch = {
  spec: MatchSpec;
  result: 'white' | 'black' | 'draw' | 'unfinished';
  termination: 'king-defeated' | 'resignation' | 'rules-draw' | 'max-plies';
  game: Game;
  search: SearchDiagnostics & { byColor: Record<Color, SearchDiagnostics> };
};

export type ExperimentConfig = {
  npcIds: string[];
  gamesPerColor: number;
  includeSelfPlay: boolean;
  seed: number;
  maxPlies: number;
  maxNodes: number;
  openingPlies: number;
  scenario?: ScenarioId;
  baseline: Setup;
  variant: Setup;
};

export type PieceStatistics = {
  actions: number;
  moves: number;
  meleeAttacks: number;
  rangedAttacks: number;
  damageDealt: number;
  kills: number;
  deaths: number;
  promotions: number;
};

export type SimulationRating = {
  npcId: string;
  initialRating: number;
  rating: number;
  games: number;
  wins: number;
  losses: number;
  draws: number;
};

export type NpcStatistics = {
  npcId: string;
  seats: number;
  pieces: Record<PieceType, PieceStatistics>;
  search: SearchDiagnostics;
};

export type ScenarioReport = {
  whiteWins: number;
  blackWins: number;
  draws: number;
  unfinished: number;
  averagePlies: number | null;
  pieces: Record<'white' | 'black', Record<PieceType, PieceStatistics>>;
  npcs: NpcStatistics[];
  ratings: SimulationRating[];
  matches: SimulationMatch[];
};

export type SimulationMetadata = {
  npcProfiles: { npcId: string; name: string; initialRating: number; maxDepth: number; liveMaxTimeMs: number }[];
  ruleParameters: {
    pieceStats: Record<PieceType, { unitClass: UnitClass; maxHp: number; damage: number }>;
    statScale: number;
    statStep: number;
    maxStat: number;
    rangedDamage: number;
    rangedRange: number;
    evadeChance: number;
    knightDoubleDamageChance: number;
    repetitionDrawCount: number;
  };
};

export type ExperimentReport = {
  formatVersion: 1;
  metadata: SimulationMetadata;
  config: ExperimentConfig;
  baseline: ScenarioReport;
  variant: ScenarioReport;
  comparison: {
    pairedMatches: number;
    completedPairs: number;
    outcomeChanges: number;
    firstActionChanges: number;
    anyActionChanges: number;
    averagePlyDifference: number | null;
  };
};

export type SweepTarget = {
  side: Color | 'both';
  piece: PieceType;
  stat: keyof StatLevels;
  levels: number[];
};

export type SweepConfig = { experiment: ExperimentConfig; target: SweepTarget };
export type SweepReport = {
  formatVersion: 1;
  config: SweepConfig;
  results: { level: number; report: ExperimentReport }[];
};

export type ExperimentProgress = { completed: number; total: number };
