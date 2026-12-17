import type { Action } from '../game/rpg';

export type ActionMode = 'auto' | 'move' | 'ranged';
export type Targets = ReadonlyMap<string, readonly Action[]>;

export function actionMark(kind: Action['kind']) {
  switch (kind) {
    case 'melee':
    case 'enPassant': return 'melee';
    case 'ranged': return 'ranged';
    case 'castle':
    case 'move': return 'move';
  }
}

const autoPriority = { melee: 3, ranged: 2, move: 1 };

/** Index one unit's legal actions for both input and previews. Equal priorities
 * stay together in rules order so promotion choices are never collapsed. */
export function groupTargets(actions: readonly Action[], mode: ActionMode): Targets {
  const targets = new Map<string, Action[]>();
  for (const action of actions) {
    const mark = actionMark(action.kind);
    if (mode === 'ranged' && mark !== 'ranged') continue;
    if (mode === 'move' && mark === 'ranged') continue;

    const choices = targets.get(action.to);
    if (!choices) {
      targets.set(action.to, [action]);
      continue;
    }
    if (mode === 'auto') {
      const current = autoPriority[actionMark(choices[0].kind)];
      if (autoPriority[mark] < current) continue;
      if (autoPriority[mark] > current) choices.length = 0;
    }
    choices.push(action);
  }
  return targets;
}
