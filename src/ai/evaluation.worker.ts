/// <reference lib="webworker" />

import { findBestAction } from './search.ts';
import type { Game } from '../game/types.ts';

// Search is bounded and runs away from the render thread. A replacement
// position terminates this worker rather than waiting for its search to finish.
const worker = self as unknown as DedicatedWorkerGlobalScope;

worker.onmessage = (event: MessageEvent<Game | { game: Game; maxDepth: number; maxTimeMs: number }>) => {
  const request = event.data;
  const game = 'game' in request ? request.game : request;
  const maxDepth = 'game' in request ? request.maxDepth : 3;
  const maxTimeMs = 'game' in request ? request.maxTimeMs : 3000;
  worker.postMessage(findBestAction(game, { maxDepth, maxTimeMs, maxNodes: 100_000 }));
};
