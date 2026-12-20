/// <reference lib="webworker" />
import { findTopActions } from './analysis.ts';
import type { Game } from '../game/types.ts';

const worker = self as unknown as DedicatedWorkerGlobalScope;
worker.onmessage = (event: MessageEvent<{ game: Game; maxDepth: number; maxTimeMs: number; continueAfterTime: boolean; maxLines: number }>) => {
  const { game, maxDepth, maxTimeMs, continueAfterTime } = event.data;
  const maxLines = event.data.maxLines ?? 3;
  const startedAt = Date.now();
  let latest = findTopActions(game, { maxDepth: 1, maxTimeMs, continueAfterTime, maxLines, maxNodes: 250_000 });
  worker.postMessage({ ...latest, progress: true });
  const advance = (depth: number) => {
    setTimeout(() => {
      const remaining = continueAfterTime ? maxTimeMs : Math.max(50, maxTimeMs - (Date.now() - startedAt));
      latest = findTopActions(game, { maxDepth: depth, maxTimeMs: remaining, continueAfterTime, maxLines, maxNodes: continueAfterTime ? 1_000_000 : 250_000 });
      worker.postMessage({ ...latest, progress: true });
      if (depth < maxDepth && latest.depth === depth && (continueAfterTime || Date.now() - startedAt < maxTimeMs)) advance(depth + 1);
      else worker.postMessage({ ...latest, progress: false });
    }, 0);
  };
  if (maxDepth > 1 && (continueAfterTime || Date.now() - startedAt < maxTimeMs)) advance(2);
  else worker.postMessage({ ...latest, progress: false });
};
