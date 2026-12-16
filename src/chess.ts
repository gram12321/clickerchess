import { Chess, SQUARES } from 'chess.js';
import type { Color as ChessColor, PieceSymbol, Square } from 'chess.js';

export type Color = 'white' | 'black';
export type PieceType = 'king' | 'queen' | 'rook' | 'bishop' | 'knight' | 'pawn';
export type Promotion = 'queen' | 'rook' | 'bishop' | 'knight';
export type Piece = { color: Color; type: PieceType };
export type Move = { from: string; to: string; promotion?: Promotion };
export type MoveRecord = Move & { san: string; color: Color };
export type Game = {
  board: Record<string, Piece | undefined>;
  turn: Color;
  history: MoveRecord[];
  status: 'playing' | 'checkmate' | 'stalemate' | 'draw';
  check: boolean;
  claimableDraws: ('threefold repetition' | 'fifty-move rule')[];
  drawReason?: string;
  fen: string;
  positionCounts: Record<string, number>;
};

const pieceNames: Record<PieceSymbol, PieceType> = {
  k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn',
};
const promotionSymbols: Record<Promotion, PieceSymbol> = { queen: 'q', rook: 'r', bishop: 'b', knight: 'n' };
const promotionNames: Partial<Record<PieceSymbol, Promotion>> = { q: 'queen', r: 'rook', b: 'bishop', n: 'knight' };
const colorName = (color: ChessColor): Color => color === 'w' ? 'white' : 'black';

// chess.js emits an en-passant field only if a legal en-passant capture exists.
// The first four FEN fields therefore identify equal positions for repetition.
function positionKey(chess: Chess): string {
  return chess.fen().split(' ').slice(0, 4).join(' ');
}

function boardFrom(chess: Chess): Game['board'] {
  const board: Game['board'] = {};
  for (const row of chess.board()) {
    for (const piece of row) {
      if (piece) board[piece.square] = { color: colorName(piece.color), type: pieceNames[piece.type] };
    }
  }
  return board;
}

export function createInitialGame(): Game {
  const chess = new Chess();
  return {
    board: boardFrom(chess), turn: 'white', history: [], status: 'playing', check: false,
    claimableDraws: [], fen: chess.fen(), positionCounts: { [positionKey(chess)]: 1 },
  };
}

function toMove(move: { from: Square; to: Square; promotion?: PieceSymbol }): Move {
  const promotion = move.promotion ? promotionNames[move.promotion] : undefined;
  return promotion ? { from: move.from, to: move.to, promotion } : { from: move.from, to: move.to };
}

export function getLegalMoves(game: Game, from?: string): Move[] {
  if (game.status !== 'playing') return [];
  const chess = new Chess(game.fen);
  if (from) {
    const square = SQUARES.find((candidate) => candidate === from);
    return square ? chess.moves({ square, verbose: true }).map(toMove) : [];
  }
  return chess.moves({ verbose: true }).map(toMove);
}

export function makeMove(game: Game, move: Move): Game {
  if (!getLegalMoves(game, move.from).some((candidate) =>
    candidate.to === move.to && candidate.promotion === move.promotion)) return game;

  const chess = new Chess(game.fen);
  const played = chess.move({ from: move.from, to: move.to, promotion: move.promotion ? promotionSymbols[move.promotion] : undefined });
  const positionCounts = { ...game.positionCounts };
  const key = positionKey(chess);
  const count = (positionCounts[key] ?? 0) + 1;
  positionCounts[key] = count;

  let status: Game['status'] = 'playing';
  let drawReason: string | undefined;
  const claimableDraws: Game['claimableDraws'] = [];
  const halfmoves = Number(chess.fen().split(' ')[4]);
  if (chess.isCheckmate()) status = 'checkmate';
  else if (chess.isStalemate()) status = 'stalemate';
  else if (chess.isInsufficientMaterial()) { status = 'draw'; drawReason = 'insufficient material'; }
  else if (count >= 5) { status = 'draw'; drawReason = 'fivefold repetition'; }
  else if (halfmoves >= 150) { status = 'draw'; drawReason = 'seventy-five-move rule'; }
  else {
    if (count >= 3) claimableDraws.push('threefold repetition');
    if (halfmoves >= 100) claimableDraws.push('fifty-move rule');
  }
  return {
    board: boardFrom(chess), turn: colorName(chess.turn()),
    history: [...game.history, { ...toMove(played), san: played.san, color: colorName(played.color) }],
    status, check: chess.isCheck(), claimableDraws, drawReason, fen: chess.fen(), positionCounts,
  };
}

export function claimDraw(game: Game): Game {
  if (game.status !== 'playing' || !game.claimableDraws.length) return game;
  return { ...game, status: 'draw', drawReason: game.claimableDraws[0], claimableDraws: [] };
}
