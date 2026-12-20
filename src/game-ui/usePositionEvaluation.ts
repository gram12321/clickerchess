import { useEffect, useState } from 'react';
import type { SearchResult } from '../ai/search.ts';
import type { Game } from '../game/types.ts';

export type PositionEvaluation =
  | { status: 'pending' }
  | { status: 'ready'; result: SearchResult }
  | { status: 'error' };

type CompletedEvaluation = Exclude<PositionEvaluation, { status: 'pending' }>;
type FinishedSearch = { game: Game; evaluation: CompletedEvaluation };

const pending: PositionEvaluation = { status: 'pending' };

/** Evaluate committed game states without blocking rendering or reusing stale results. */
export function usePositionEvaluation(game: Game): PositionEvaluation {
  const [finished, setFinished] = useState<FinishedSearch>();

  useEffect(() => {
    let active = true;
    let worker: Worker | undefined;

    const finish = (evaluation: CompletedEvaluation) => {
      if (!active) return;
      active = false;
      worker?.terminate();
      setFinished({ game, evaluation });
    };

    try {
      worker = new Worker(new URL('../ai/evaluation.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (event: MessageEvent<SearchResult>) => finish({ status: 'ready', result: event.data });
      worker.onerror = event => {
        event.preventDefault();
        finish({ status: 'error' });
      };
      worker.onmessageerror = () => finish({ status: 'error' });
      worker.postMessage(game);
    } catch {
      finish({ status: 'error' });
    }

    return () => {
      active = false;
      worker?.terminate();
    };
  }, [game]);

  // The new render can precede effect cleanup, so key the displayed result to
  // the exact state it evaluated instead of temporarily showing the old score.
  return finished?.game === game ? finished.evaluation : pending;
}
