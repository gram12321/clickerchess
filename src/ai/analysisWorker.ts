import type { AnalysisResult } from './analysis.ts';
import type { Action, Game } from '../game/types.ts';
export type AnalysisOptions = { maxDepth: number; maxTimeMs: number; continueAfterTime: boolean; maxLines: number };

export type CompletedAnalysis = { status: 'ready'; result: AnalysisResult; searching: boolean } | { status: 'error' };

/** Start one isolated search; cleanup prevents an obsolete result from publishing. */
export function startAnalysis(game: Game, options: AnalysisOptions & { startDepth?: number; preferredActions?: Action[] }, createWorker: () => Worker, onComplete: (result: CompletedAnalysis) => void): () => void {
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
