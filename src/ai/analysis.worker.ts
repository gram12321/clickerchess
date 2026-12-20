/// <reference lib="webworker" />
import { findTopActions } from './analysis.ts';
import type { Game } from '../game/types.ts';

const worker = self as unknown as DedicatedWorkerGlobalScope;
worker.onmessage = (event: MessageEvent<Game>) => {
  worker.postMessage(findTopActions(event.data, { maxDepth: 3, maxNodes: 20_000 }));
};
