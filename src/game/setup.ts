import type { Color, PieceType, Setup, Unit, Game } from './types.ts';
import { colors } from './pieceTypes.ts';
import { INITIAL_BACK_RANK, INITIAL_HOME_RANK, INITIAL_PAWN_RANK, PIECE_STATS, SETUP_UPGRADES, RANGED_DAMAGE, RANGED_RANGE, STAT_STEP, MAX_STAT } from './rules.ts';
import { files } from './squares.ts';
import { positionKey } from './position.ts';

export function defaultSetup(): Setup {
  const upgrades = Object.fromEntries(SETUP_UPGRADES.map(({ key, defaultValue }) => [key, defaultValue])) as Record<typeof SETUP_UPGRADES[number]['key'], boolean>;
  const side = () => ({ ...upgrades, stats: Object.fromEntries(
    Object.keys(PIECE_STATS).map(type => [type, { hp: 0, melee: 0, ranged: 0, range: 0 }]),
  ) as Setup['white']['stats'] });
  return { white: side(), black: side() };
}

export function makeUnit(type: PieceType, color: Color, id: string, setup: Setup, moved = false): Unit {
  const stats = PIECE_STATS[type];
  const upgrades = setup[color];
  const levels = upgrades.stats[type];
  const safeLevel = (n: number) => Number.isSafeInteger(n) && n > 0 ? n : 0;
  const plus = (base: number, level: number) => Math.min(MAX_STAT, base + safeLevel(level) * STAT_STEP);
  const maxHp = plus(stats.maxHp, levels.hp);
  return {
    id, color, type, moved,
    class: stats.unitClass,
    maxHp,
    damage: plus(stats.damage, levels.melee),
    hp: maxHp,
    rangedDamage: plus(RANGED_DAMAGE, levels.ranged),
    range: Math.min(Number.MAX_SAFE_INTEGER, RANGED_RANGE + safeLevel(levels.range)),
    ranged: type === 'queen' || (type === 'bishop' && upgrades.bishopRanged) || (type === 'rook' && upgrades.rookRanged),
    evade: type === 'king' && upgrades.kingEvade,
    doubleDamage: type === 'knight' && upgrades.knightDoubleDamage,
  };
}

export function createInitialGame(setup: Setup = defaultSetup()): Game {
  const board: Game['board'] = {};
  for (const color of colors) {
    for (const [x, file] of files.entries()) {
      const pawn = file + INITIAL_PAWN_RANK[color];
      const home = file + INITIAL_HOME_RANK[color];
      board[pawn] = makeUnit('pawn', color, `${color}-${pawn}`, setup);
      board[home] = makeUnit(INITIAL_BACK_RANK[x], color, `${color}-${home}`, setup);
    }
  }
  const game: Game = {
    board, turn: 'white', status: 'playing', history: [], positionCounts: {},
    setup: Object.fromEntries(colors.map(color => [color, {
      ...setup[color], stats: Object.fromEntries(Object.entries(setup[color].stats).map(([type, levels]) => [type, { ...levels }])),
    }])) as Setup,
  };
  game.positionCounts[positionKey(game)] = 1;
  return game;
}
