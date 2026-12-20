import type { AnalysisResult } from '../ai/analysis.ts';
import type { Game } from '../game/types.ts';

export type CompletedAnalysis = { status: 'ready'; result: AnalysisResult } | { status: 'error' };

/** Start one isolated search; cleanup prevents an obsolete result from publishing. */
export function startAnalysis(game: Game, createWorker: () => Worker, onComplete: (result: CompletedAnalysis) => void): () => void {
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
    worker.onmessage = (event: MessageEvent<AnalysisResult>) => finish({ status: 'ready', result: event.data });
    worker.onerror = event => { event.preventDefault(); finish({ status: 'error' }); };
    worker.onmessageerror = () => finish({ status: 'error' });
    worker.postMessage(game);
  } catch {
    finish({ status: 'error' });
  }
  return () => { stop(); };
}
