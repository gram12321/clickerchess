/// <reference lib="webworker" />

import { findBestAction } from './search.ts';
import type { Game } from '../game/types.ts';

// Search is bounded and runs away from the render thread. A replacement
// position terminates this worker rather than waiting for its search to finish.
const worker = self as unknown as DedicatedWorkerGlobalScope;

worker.onmessage = (event: MessageEvent<Game>) => {
  worker.postMessage(findBestAction(event.data, { maxDepth: 3, maxNodes: 20_000 }));
};
