import type { Action, Game } from '../game/types.ts';
import { actionKey, createSearchCore, orderedActions, terminalScore, type NodeResult } from './searchCore.ts';
import type { SearchOptions } from './search.ts';

export type AnalysisLine = { action: Action; score: number; principalVariation: Action[] };
export type PartialAnalysis = { depth: number; lines: AnalysisLine[] };
export type AnalysisResult = {
  status: 'searched' | 'limited' | 'terminal';
  depth: number;
  nodes: number;
  elapsedMs: number;
  lines: AnalysisLine[];
  /** Exact requested top root actions at the completed depth. */
  rankedLines?: AnalysisLine[];
  /** Exact individual root searches, not a complete ranking at this depth. */
  partialLines?: PartialAnalysis;
  limitReason?: 'time' | 'nodes';
  children?: { game: Game; result: AnalysisResult }[];
};

class NodeLimitReached extends Error {}

/** Analyze distinct actions at the last completely searched depth. */
export function findTopActions(game: Game, options: SearchOptions & { continueAfterTime?: boolean; maxLines?: number; startDepth?: number; preferredActions?: Action[]; onPartial?: (partial: PartialAnalysis) => void } = {}): AnalysisResult {
  const startedAt = Date.now();
  const maxDepth = options.maxDepth ?? 3;
  const maxNodes = options.maxNodes ?? 20_000;
  const maxTimeMs = options.maxTimeMs ?? 5_000;
  const continueAfterTime = options.continueAfterTime ?? false;
  const maxLines = options.maxLines ?? 1;
  const startDepth = options.startDepth ?? 1;
  if (!Number.isInteger(maxDepth) || maxDepth < 1) throw new RangeError('maxDepth must be a positive integer.');
  if (!Number.isInteger(startDepth) || startDepth < 1 || startDepth > maxDepth) throw new RangeError('startDepth must be between 1 and maxDepth.');
  if (!Number.isInteger(maxNodes) || maxNodes < 0) throw new RangeError('maxNodes must be a non-negative integer.');
  if (!Number.isInteger(maxLines) || maxLines < 1) throw new RangeError('maxLines must be a positive integer.');
  const actions = orderedActions(game);
  if (terminalScore(game, game.turn, 0) !== undefined || !actions.length) {
    return { status: 'terminal', depth: 0, nodes: 0, elapsedMs: Date.now() - startedAt, lines: [] };
  }
  let nodes = 0;
  const countNode = () => {
    if (nodes >= maxNodes || (!continueAfterTime && Date.now() - startedAt >= maxTimeMs)) throw new NodeLimitReached();
    nodes += 1;
  };
  const perspective = game.turn;

  const { searchAction } = createSearchCore(perspective, countNode);

  let lines: AnalysisLine[] = [];
  let rankedLines: AnalysisLine[] = [];
  let children: NonNullable<AnalysisResult['children']> = [];
  let completedDepth = 0;
  let partialLines: PartialAnalysis | undefined;
  let preferredActions = options.preferredActions ?? [];
  let limited = false;
  let limitReason: AnalysisResult['limitReason'];
  for (let depth = startDepth; depth <= maxDepth; depth += 1) {
    if (!continueAfterTime && Date.now() - startedAt >= maxTimeMs) { limited = true; break; }
    try {
      countNode();
      // The kth exact score supplies an alpha bound for later root choices.
      // A fail-low result is an upper bound, not an exact score or PV.
      const iterationChildren: NonNullable<AnalysisResult['children']> = [];
      const priority = new Map(preferredActions.map((action, index) => [actionKey(action), index]));
      const rootActions = [...actions].sort((a, b) => (priority.get(actionKey(a)) ?? Number.MAX_SAFE_INTEGER) - (priority.get(actionKey(b)) ?? Number.MAX_SAFE_INTEGER));
      const iteration: AnalysisLine[] = [];
      const count = Math.min(20, maxLines);
      const compareLines = (a: AnalysisLine, b: AnalysisLine) => b.score - a.score || (actionKey(a.action) < actionKey(b.action) ? -1 : actionKey(a.action) > actionKey(b.action) ? 1 : 0);
      partialLines = { depth, lines: [] };
      for (const action of rootActions) {
        const kth = iteration.length >= count ? iteration[count - 1] : undefined;
        const threshold = kth?.score ?? -Infinity;
        let candidateChildren: NonNullable<AnalysisResult['children']> = [];
        const capture = (next: Game, child: NodeResult) => {
          const first = child.principalVariation[0];
          if (depth <= 1 || !first) return;
          // Win-distance scores depend on the search's starting ply.
          const sign = next.turn === perspective ? 1 : -1;
          candidateChildren.push({ game: next, result: { status: 'searched', depth: depth - 1, nodes: 0, elapsedMs: 0,
            lines: [{ action: first, score: sign * child.score, principalVariation: child.principalVariation }] } });
        };
        let searched = searchAction(game, action, depth - 1, threshold, Infinity, 1, capture);
        if (kth && searched.score <= threshold) {
          // At equality, a lexically earlier move could displace the kth move.
          // Re-search to distinguish a true tie from an upper bound.
          if (searched.score === threshold && actionKey(action) < actionKey(kth.action)) {
            candidateChildren = [];
            searched = searchAction(game, action, depth - 1, -Infinity, Infinity, 1, capture);
          } else continue;
        }
        const line = { action, ...searched };
        iteration.push(line);
        iteration.sort(compareLines);
        if (iteration.length > count) iteration.pop();
        iterationChildren.push(...candidateChildren);
        partialLines.lines.push(line);
        partialLines.lines.sort(compareLines);
        if (partialLines.lines.length > count) partialLines.lines.pop();
        options.onPartial?.({ depth, lines: [...partialLines.lines] });
      }
      rankedLines = iteration.map(({ action, score, principalVariation }) => ({ action, score, principalVariation }));
      lines = rankedLines;
      children = iterationChildren;
      completedDepth = depth;
      preferredActions = rankedLines.map(line => line.action);
      partialLines = undefined;
    } catch (error) {
      if (!(error instanceof NodeLimitReached)) throw error;
      limited = true;
      limitReason = !continueAfterTime && Date.now() - startedAt >= maxTimeMs ? 'time' : 'nodes';
      break;
    }
  }
  return { status: limited ? 'limited' : 'searched', depth: completedDepth, nodes, elapsedMs: Date.now() - startedAt, lines, ...(completedDepth ? { rankedLines } : {}), ...(partialLines?.lines.length ? { partialLines } : {}), children, ...(limitReason ? { limitReason } : {}) };
}
