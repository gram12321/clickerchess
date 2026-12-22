import { useEffect, useMemo, useRef, useState } from 'react';
import type { AnalysisLine, AnalysisResult } from '../ai/analysis.ts';
import type { Game } from '../game/types.ts';
import { startAnalysis, type AnalysisOptions } from '../ai/analysisWorker.ts';
import { addEntry, addPartialLines, bestEntry, gameKey, hasSufficientEntry, makeEntry, partialForLine } from '../ai/analysisCache.ts';

export function useAnalysis(game: Game, enabled: boolean, options: AnalysisOptions): { status: 'pending' } | { status: 'error' } | { status: 'ready'; result: AnalysisResult; searching: boolean; partialLines: ({ depth: number; line: AnalysisLine } | undefined)[]; notice?: string } {
  const key = useMemo(() => gameKey(game), [game]);
  // Line count affects the search itself, so a change can require a new worker.
  const request = JSON.stringify([key, options.maxDepth, options.maxTimeMs, options.continueAfterTime, options.maxLines]);
  const active = useRef<{ request: string; stop: () => void } | null>(null);
  const [run, setRun] = useState<{ request: string; searching: boolean; error?: boolean; notice?: string }>({ request: '', searching: false });
  useEffect(() => () => {
    active.current?.stop();
    active.current = null;
  }, [enabled, request]);
  useEffect(() => {
    if (!enabled) return;
    if (active.current?.request === request) return;
    if (hasSufficientEntry(key, options)) {
      setRun({ request, searching: false });
      return;
    }
    setRun({ request, searching: true });
    const cached = bestEntry(key, options.maxLines);
    const startDepth = cached && cached.lines >= options.maxLines ? cached.result.depth + 1 : 1;
    const search = { request, stop: () => {} };
    active.current = search;
    search.stop = startAnalysis(game, { ...options, startDepth, preferredActions: cached?.result.lines.map(line => line.action) }, () => new Worker(new URL('../ai/analysis.worker.ts', import.meta.url), { type: 'module' }), value => {
      if (value.status === 'error') {
        if (active.current === search) active.current = null;
        setRun({ request, searching: false, error: true });
        return;
      }
      const { children, partialLines, ...result } = value.result;
      if (partialLines) addPartialLines(key, partialLines);
      if (result.depth > 0 || result.status === 'terminal' || !value.searching) addEntry(key, makeEntry(result, options.maxLines, { ...options }, !value.searching));
      for (const child of children ?? []) addEntry(gameKey(child.game), makeEntry(child.result, 1));
      if (!value.searching && active.current === search) active.current = null;
      setRun({ request, searching: value.searching, notice: !value.searching && !result.depth && result.status === 'limited' ? 'The latest search reached its limit before completing another depth.' : undefined });
    });
  }, [enabled, key, request, options.maxLines]);
  if (!enabled) return { status: 'pending' };
  const entry = bestEntry(key, options.maxLines);
  if (entry) {
    const lines = entry.result.lines.slice(0, options.maxLines);
    return { status: 'ready', result: { ...entry.result, lines }, partialLines: lines.map(line => partialForLine(key, line.action, entry.result.depth, options.maxDepth)), searching: run.request !== request || run.searching, notice: run.request === request ? (run.error ? 'The latest search stopped unexpectedly.' : run.notice) : undefined };
  }
  return run.request === request && run.error ? { status: 'error' } : { status: 'pending' };
}
