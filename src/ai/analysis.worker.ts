/// <reference lib="webworker" />
import { findTopActions, type AnalysisResult, type PartialAnalysis } from './analysis.ts';
import type { Action, Game } from '../game/types.ts';

const worker = self as unknown as DedicatedWorkerGlobalScope;
worker.onmessage = (event: MessageEvent<{ game: Game; maxDepth: number; maxTimeMs: number; continueAfterTime: boolean; maxLines: number; startDepth?: number; preferredActions?: Action[] }>) => {
  const { game, maxDepth, maxTimeMs, continueAfterTime } = event.data;
  const maxLines = event.data.maxLines ?? 1;
  const startedAt = Date.now();
  const startDepth = Math.max(1, Math.min(maxDepth, event.data.startDepth ?? 1));
  let latest: AnalysisResult = { status: 'searched', depth: 0, nodes: 0, elapsedMs: 0, lines: [] };
  const publishPartial = (partialLines: PartialAnalysis) => {
    const { children: _children, ...baseline } = latest;
    worker.postMessage({ ...baseline, partialLines, progress: true });
  };
  latest = findTopActions(game, { maxDepth: startDepth, startDepth, maxTimeMs, continueAfterTime, maxLines, maxNodes: continueAfterTime ? 1_000_000 : 250_000, preferredActions: event.data.preferredActions, onPartial: publishPartial });
  worker.postMessage({ ...latest, progress: true });
  const advance = (depth: number) => {
    setTimeout(() => {
      const remaining = continueAfterTime ? maxTimeMs : Math.max(50, maxTimeMs - (Date.now() - startedAt));
      const next = findTopActions(game, { maxDepth: depth, startDepth: depth, maxTimeMs: remaining, continueAfterTime, maxLines, maxNodes: continueAfterTime ? 1_000_000 : 250_000, preferredActions: latest.rankedLines?.map(line => line.action), onPartial: publishPartial });
      latest = next.depth ? next : { ...latest, status: 'limited', limitReason: next.limitReason, partialLines: next.partialLines };
      worker.postMessage({ ...latest, progress: true });
      if (depth < maxDepth && latest.depth === depth && (continueAfterTime || Date.now() - startedAt < maxTimeMs)) advance(depth + 1);
      else worker.postMessage({ ...latest, progress: false });
    }, 0);
  };
  if (latest.depth === startDepth && maxDepth > startDepth && (continueAfterTime || Date.now() - startedAt < maxTimeMs)) advance(startDepth + 1);
  else worker.postMessage({ ...latest, progress: false });
};
