import type { AnalysisResult } from '../ai/analysis.ts';
import type { Game } from '../game/types.ts';
import type { SearchOptions } from '../ai/search.ts';

export type CompletedAnalysis = { status: 'ready'; result: AnalysisResult; searching: boolean } | { status: 'error' };

/** Start one isolated search; cleanup prevents an obsolete result from publishing. */
export function startAnalysis(game: Game, options: Required<Pick<SearchOptions, 'maxDepth' | 'maxTimeMs'>> & { continueAfterTime: boolean; maxLines: number }, createWorker: () => Worker, onComplete: (result: CompletedAnalysis) => void): () => void {
  let active = true;
  let worker: Worker | undefined;
  const stop = () => {
    if (!active) return false;
    active = false;
    worker?.terminate();
    return true;
  };
  const finish = (result: CompletedAnalysis) => { if (stop()) onComplete(result); };
  try {
    worker = createWorker();
    worker.onmessage = (event: MessageEvent<AnalysisResult & { progress?: boolean }>) => {
      if (!active) return;
      onComplete({ status: 'ready', result: event.data, searching: event.data.progress ?? false });
      if (!event.data.progress) stop();
    };
    worker.onerror = event => { event.preventDefault(); finish({ status: 'error' }); };
    worker.onmessageerror = () => finish({ status: 'error' });
    worker.postMessage({ game, ...options });
  } catch {
    finish({ status: 'error' });
  }
  return () => { stop(); };
}
