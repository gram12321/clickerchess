import { useCallback, useEffect, useRef, useState } from 'react';
import type { AnalysisResult } from '../ai/analysis.ts';
import type { SearchResult } from '../ai/search.ts';
import type { Game } from '../game/types.ts';

export type PositionEvaluation =
  | { status: 'pending' }
  | { status: 'ready'; result: SearchResult }
  | { status: 'error' };

type CompletedEvaluation = Exclude<PositionEvaluation, { status: 'pending' }>;
const pending: PositionEvaluation = { status: 'pending' };

/** Evaluate current and earlier positions without blocking the render thread. */
export function usePositionEvaluations(positions: readonly Game[], active = true) {
  const [finished, setFinished] = useState<ReadonlyMap<Game, CompletedEvaluation>>(() => new Map());
  const [workerFinished, setWorkerFinished] = useState<ReadonlySet<Game>>(() => new Set());
  const positionsRef = useRef(positions);
  positionsRef.current = positions;

  // Only fully ranked results for this exact position are eligible.
  const acceptAnalysis = useCallback((game: Game, analysis: AnalysisResult) => {
    const best = analysis.lines[0];
    if (!best || analysis.depth < 1 || !positionsRef.current.includes(game)) return;
    const result: SearchResult = {
      status: analysis.status, score: best.score, action: best.action,
      principalVariation: best.principalVariation, depth: analysis.depth,
      nodes: analysis.nodes, elapsedMs: analysis.elapsedMs, limitReason: analysis.limitReason,
    };
    setFinished(previous => {
      const current = previous.get(game);
      if (current?.status === 'ready' && (current.result.depth > result.depth ||
        (current.result.depth === result.depth && current.result.score === result.score))) return previous;
      return new Map(previous).set(game, { status: 'ready', result });
    });
  }, []);

  // Search the current position first, then backfill any positions interrupted
  // by a faster action. Game identity pairs each result with its exact state.
  let next: Game | undefined;
  for (let index = positions.length - 1; index >= 0; index -= 1) {
    const position = positions[index];
    const value = finished.get(position);
    if (!workerFinished.has(position) && !(value?.status === 'ready' && value.result.depth >= 3)) {
      next = positions[index];
      break;
    }
  }

  useEffect(() => {
    if (!active || !next) return;
    let effectActive = true;
    let worker: Worker | undefined;

    const finish = (evaluation: CompletedEvaluation) => {
      if (!effectActive) return;
      effectActive = false;
      worker?.terminate();
      setWorkerFinished(previous => new Set(previous).add(next));
      setFinished(previous => {
        const existing = previous.get(next);
        if (existing?.status === 'ready' && (evaluation.status !== 'ready' || existing.result.depth >= evaluation.result.depth)) return previous;
        return new Map(previous).set(next, evaluation);
      });
    };

    try {
      worker = new Worker(new URL('../ai/evaluation.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (event: MessageEvent<SearchResult>) => finish({ status: 'ready', result: event.data });
      worker.onerror = event => {
        event.preventDefault();
        finish({ status: 'error' });
      };
      worker.onmessageerror = () => finish({ status: 'error' });
      worker.postMessage(next);
    } catch {
      finish({ status: 'error' });
    }

    // A newer position preempts this search. It remains pending for backfill;
    // an obsolete worker cannot publish after cleanup or Strict Mode unmount.
    return () => {
      effectActive = false;
      worker?.terminate();
    };
  }, [next, active]);

  return { evaluations: positions.map(position => finished.get(position) ?? pending), acceptAnalysis };
}
