import { useEffect, useState } from 'react';
import type { Game } from '../game/types.ts';
import { startAnalysis, type CompletedAnalysis } from './analysisWorker.ts';

export type AnalysisOptions = { maxDepth: number; maxTimeMs: number; continueAfterTime: boolean; maxLines: number };

export function useAnalysis(game: Game, enabled: boolean, options: AnalysisOptions & { maxLines: number }): CompletedAnalysis | { status: 'pending' } {
  const [finished, setFinished] = useState<{ game: Game; value: CompletedAnalysis } | null>(null);
  useEffect(() => {
    if (!enabled) return;
    return startAnalysis(
      game,
      options,
      () => new Worker(new URL('../ai/analysis.worker.ts', import.meta.url), { type: 'module' }),
      value => setFinished({ game, value }),
    );
  }, [game, enabled, options]);
  return enabled && finished?.game === game ? finished.value : { status: 'pending' };
}
