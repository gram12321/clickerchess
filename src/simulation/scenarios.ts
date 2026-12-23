import { positionKey } from '../game/position.ts';
import { createInitialGame, makeUnit } from '../game/setup.ts';
import type { Color, Game, PieceType, Setup } from '../game/types.ts';
import type { ScenarioId } from './types.ts';

type ScenarioMetadata = { id: ScenarioId; label: string; description: string };
type ScenarioPiece = { color: Color; type: PieceType; square: string; moved: boolean };

export const SCENARIOS = [
  {
    id: 'starting-position',
    label: 'Starting position',
    description: 'The full initial position created by the existing game engine.',
  },
  {
    id: 'bishop-pressure',
    label: 'Bishop pressure',
    description: 'Synthetic position: a White bishop on c4 faces a Black rook on e6; the existing bishop-ranged upgrade enables the two-square target.',
  },
  {
    id: 'pawn-race',
    label: 'Pawn race',
    description: 'Synthetic position: advanced pawns race to promote, with White able to promote from a7 to a8 immediately.',
  },
] as const satisfies readonly ScenarioMetadata[];

function cloneSetup(setup: Setup): Setup {
  const cloneSide = (color: Color): Setup['white'] => ({
    ...setup[color],
    stats: Object.fromEntries(
      Object.entries(setup[color].stats).map(([piece, levels]) => [piece, { ...levels }]),
    ) as Setup['white']['stats'],
  });
  return { white: cloneSide('white'), black: cloneSide('black') };
}

function createSyntheticPosition(setup: Setup, pieces: readonly ScenarioPiece[]): Game {
  const gameSetup = cloneSetup(setup);
  const board: Game['board'] = {};
  for (const { color, type, square, moved } of pieces) {
    if (Object.hasOwn(board, square)) throw new Error(`Scenario contains more than one unit on ${square}.`);
    board[square] = makeUnit(type, color, `${color}-${square}`, gameSetup, moved);
  }

  const game: Game = {
    board,
    turn: 'white',
    status: 'playing',
    history: [],
    setup: gameSetup,
    positionCounts: {},
  };
  game.positionCounts[positionKey(game)] = 1;
  return game;
}

export function createScenario(id: ScenarioId, setup: Setup): Game {
  switch (id) {
    case 'starting-position':
      return createInitialGame(setup);
    case 'bishop-pressure':
      return createSyntheticPosition(setup, [
        { color: 'white', type: 'king', square: 'a1', moved: true },
        { color: 'white', type: 'bishop', square: 'c4', moved: true },
        { color: 'black', type: 'rook', square: 'e6', moved: true },
        { color: 'black', type: 'king', square: 'h8', moved: true },
      ]);
    case 'pawn-race':
      return createSyntheticPosition(setup, [
        { color: 'white', type: 'king', square: 'e1', moved: true },
        { color: 'white', type: 'pawn', square: 'a7', moved: true },
        { color: 'black', type: 'pawn', square: 'h2', moved: true },
        { color: 'black', type: 'king', square: 'h6', moved: true },
      ]);
    default:
      throw new RangeError(`Unknown simulation scenario: ${String(id)}.`);
  }
}
