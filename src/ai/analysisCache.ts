import type { AnalysisLine, AnalysisResult } from './analysis.ts';
import type { Action, Game } from '../game/types.ts';
import type { AnalysisOptions } from './analysisWorker.ts';

export type Entry = { result: AnalysisResult; lines: number; options?: AnalysisOptions; finished: boolean };
const cache = new Map<string, Entry[]>();
const partialCache = new Map<string, Map<string, { depth: number; line: AnalysisLine }>>();
const CACHE_LIMIT = 100;

const actionKey = (action: Action) => JSON.stringify([action.kind, action.from, action.to, action.promotion ?? null]);

/** Partial lines are independent estimates, never a completed position ranking. */
export function addPartialLines(key: string, partial: { depth: number; lines: AnalysisLine[] }) {
  const lines = partialCache.get(key) ?? new Map<string, { depth: number; line: AnalysisLine }>();
  for (const line of partial.lines) {
    const action = actionKey(line.action);
    if ((lines.get(action)?.depth ?? 0) <= partial.depth) lines.set(action, { depth: partial.depth, line });
  }
  partialCache.delete(key);
  partialCache.set(key, lines);
  if (partialCache.size > CACHE_LIMIT) partialCache.delete(partialCache.keys().next().value!);
}

export function partialForLine(key: string, action: Action, completeDepth: number, maxDepth: number) {
  const partial = partialCache.get(key)?.get(actionKey(action));
  return partial && partial.depth > completeDepth && partial.depth <= maxDepth ? partial : undefined;
}

/** Record only the number of ranked lines the search was asked to establish. */
export function makeEntry(result: AnalysisResult, requestedLines: number, options?: AnalysisOptions, finished = true): Entry {
  const { rankedLines, partialLines: _partialLines, ...rest } = result;
  return {
    result: rankedLines ? { ...rest, lines: rankedLines } : rest,
    lines: requestedLines,
    options,
    finished,
  };
}

// Repetition counts are part of the position: the same board may have a
// different result if an earlier occurrence is one move away from a draw.
function stable(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => [key, stable(item)]));
  return value;
}
export function gameKey(game: Game): string {
  const { history: _history, ...position } = game;
  return JSON.stringify(stable(position));
}
export function addEntry(key: string, entry: Entry) {
  const entries = cache.get(key) ?? [];
  const signature = JSON.stringify(entry.options ?? null);
  const previous = entries.findIndex(item => item.lines === entry.lines && JSON.stringify(item.options ?? null) === signature);
  if (previous >= 0) {
    const old = entries[previous];
    if (old.result.depth > entry.result.depth) entry = { ...old, finished: old.finished || entry.finished };
    entries.splice(previous, 1);
  }
  entries.push(entry);
  cache.delete(key);
  cache.set(key, entries.slice(-12));
  if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value!);
}
export function bestEntry(key: string, lines: number): Entry | undefined {
  const entries = cache.get(key) ?? [];
  return [...entries].sort((a, b) => Number(b.result.depth > 0) - Number(a.result.depth > 0) || Number(b.lines >= lines) - Number(a.lines >= lines) || b.result.depth - a.result.depth)[0];
}
export function hasSufficientEntry(key: string, options: AnalysisOptions): boolean {
  return (cache.get(key) ?? []).some(entry => satisfies(entry, options));
}
export function satisfies(entry: Entry, options: AnalysisOptions): boolean {
  if (entry.result.status === 'terminal') return true;
  if (entry.lines < options.maxLines) return false;
  if (entry.result.depth >= options.maxDepth) return true;
  const previous = entry.options;
  return !!previous && entry.finished && previous.maxDepth >= options.maxDepth &&
    (previous.continueAfterTime || (!options.continueAfterTime && previous.maxTimeMs >= options.maxTimeMs));
}

