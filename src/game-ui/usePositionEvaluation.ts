import { useEffect, useState } from 'react';
import type { SearchResult } from '../ai/search.ts';
import type { Game } from '../game/types.ts';

export type PositionEvaluation =
  | { status: 'pending' }
  | { status: 'ready'; result: SearchResult }
  | { status: 'error' };

type CompletedEvaluation = Exclude<PositionEvaluation, { status: 'pending' }>;
const pending: PositionEvaluation = { status: 'pending' };

/** Evaluate current and earlier positions without blocking the render thread. */
export function usePositionEvaluations(positions: readonly Game[]): PositionEvaluation[] {
  const [finished, setFinished] = useState<ReadonlyMap<Game, CompletedEvaluation>>(() => new Map());

  // Search the current position first, then backfill any positions interrupted
  // by a faster action. Game identity pairs each result with its exact state.
  let next: Game | undefined;
  for (let index = positions.length - 1; index >= 0; index -= 1) {
    if (!finished.has(positions[index])) {
      next = positions[index];
      break;
    }
  }

  useEffect(() => {
    if (!next) return;
    let active = true;
    let worker: Worker | undefined;

    const finish = (evaluation: CompletedEvaluation) => {
      if (!active) return;
      active = false;
      worker?.terminate();
      setFinished(previous => new Map(previous).set(next, evaluation));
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
      active = false;
      worker?.terminate();
    };
  }, [next]);

  return positions.map(position => finished.get(position) ?? pending);
}
