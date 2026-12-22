import type { SearchResult } from '../ai/search.ts';
import { applyAction, resignGame } from '../game/rpg.ts';
import type { Game } from '../game/types.ts';
import type { SearchOptions } from '../ai/search.ts';

/** Run one search. The returned cleanup prevents obsolete workers publishing. */
export function startAiTurn(
  game: Game,
  createWorker: () => Worker,
  onSuccess: (next: Game) => void,
  onFailure: (status: 'error' | 'unsupported') => void,
  options: Required<Pick<SearchOptions, 'maxDepth' | 'maxTimeMs'>> = { maxDepth: 3, maxTimeMs: 3000 },
): () => void {
  let active = true;
  let worker: Worker | undefined;
  const stop = () => {
    if (!active) return false;
    active = false;
    worker?.terminate();
    return true;
  };
  const fail = (status: 'error' | 'unsupported') => {
    if (stop()) onFailure(status);
  };
  try {
    worker = createWorker();
    worker.onmessage = (event: MessageEvent<SearchResult>) => {
      if (!active) return;
      let next: Game;
      try {
        const result = event.data;
        if (result?.status === 'unsupported') return fail('unsupported');
        if (result.status !== 'searched' && result.status !== 'limited') return fail('error');
        if (result.resign) next = resignGame(game, game.turn);
        else if (result.action) next = applyAction(game, result.action);
        else return fail('error');
        if (next === game) return fail('error');
      } catch {
        return fail('error');
      }
      if (stop()) onSuccess(next);
    };
    worker.onerror = event => { event.preventDefault(); fail('error'); };
    worker.onmessageerror = () => fail('error');
      worker.postMessage({ game, ...options });
  } catch {
    fail('error');
  }
  return () => { stop(); };
}
