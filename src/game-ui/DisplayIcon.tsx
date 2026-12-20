import type { ReactNode } from 'react';
import { Tooltip } from './Tooltip';

export type DisplayIconName =
  | 'target' | 'damage' | 'critical' | 'hp' | 'range' | 'melee' | 'ranged' | 'evade' | 'move' | 'defeat' | 'promotion' | 'jump'
  | 'king' | 'queen' | 'rook' | 'bishop' | 'knight' | 'pawn'
  | 'attack' | 'hit' | 'castle' | 'auto' | 'history' | 'inspect' | 'ability' | 'newGame';

const iconNames: Record<DisplayIconName, string> = {
  target: 'Target', damage: 'Damage', critical: 'Critical strike', hp: 'HP', range: 'Range', melee: 'Melee',
  ranged: 'Ranged', evade: 'Evasion', move: 'Move', defeat: 'Defeat',
  promotion: 'Promotion', jump: 'Jump',
  king: 'King', queen: 'Queen', rook: 'Rook', bishop: 'Bishop', knight: 'Knight', pawn: 'Pawn',
  attack: 'Attack', hit: 'Hit', castle: 'Castle', auto: 'Auto', history: 'History',
  inspect: 'Inspect', ability: 'Ability', newGame: 'New game',
};

/** Adds the shared desktop hover/focus tooltip to a display-only icon. */
export function DisplayIcon({ name, children, className, focusable }: {
  name: DisplayIconName;
  className?: string;
  focusable?: boolean;
  children: ReactNode;
}) {
  return <Tooltip className={className ? `display-icon ${className}` : 'display-icon'} content={iconNames[name]} focusable={focusable}>
    {children}
  </Tooltip>;
}
