import type { Action } from '../game/rpg';

/** Shared by the battlefield and accessible controls so the preview matches the action performed. */
export type ActionMode = 'auto' | 'move' | 'ranged';
export type CursorKind = 'default' | 'select' | 'move' | 'melee' | 'ranged' | 'camera';

export function resolveTargetActions(actions: readonly Action[], target: string, mode: ActionMode): Action[] {
  const candidates = actions.filter(action => action.to === target);
  const ranged = candidates.filter(action => action.kind === 'ranged');
  const physical = candidates.filter(action => action.kind !== 'ranged');
  if (mode === 'ranged') return ranged;
  if (mode === 'move') return physical;
  // When the target occupies a melee-capturable square, Auto commits to the
  // physical attack; the shorter range must never reduce melee damage.
  return physical.some(action => action.kind === 'melee' || action.kind === 'enPassant')
    ? physical.filter(action => action.kind === 'melee' || action.kind === 'enPassant')
    : ranged.length ? ranged : physical;
}

const cursorDetails: Record<Exclude<CursorKind, 'default'>, { symbol: string; label: string; color: string }> = {
  select: { symbol: '◆', label: 'SELECT', color: '#e8d293' },
  move: { symbol: '➜', label: 'MOVE', color: '#e8d293' },
  melee: { symbol: '✕', label: 'MELEE', color: '#ffb17a' },
  ranged: { symbol: '◎', label: 'RANGED', color: '#a9dbef' },
  camera: { symbol: '✥', label: 'CAMERA', color: '#d9d4c6' },
};

function svgCursor(kind: Exclude<CursorKind, 'default'>): string {
  const { symbol, label, color } = cursorDetails[kind];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="84" height="42" viewBox="0 0 84 42"><path d="M2 2 L2 21 L7 16 L11 25 L15 23 L11 14 L18 14 Z" fill="#fff7de" stroke="#17231e" stroke-width="2"/><rect x="19" y="10" width="63" height="28" rx="6" fill="#182821" fill-opacity=".96" stroke="${color}"/><text x="25" y="29" fill="${color}" font-size="18" font-family="sans-serif">${symbol}</text><text x="45" y="27" fill="#fff7de" font-size="8" font-family="sans-serif" font-weight="bold">${label}</text></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 2 2, pointer`;
}

const cursorStyles = {
  default: 'default',
  select: svgCursor('select'),
  move: svgCursor('move'),
  melee: svgCursor('melee'),
  ranged: svgCursor('ranged'),
  camera: svgCursor('camera'),
} satisfies Record<CursorKind, string>;

/** Owns only the canvas cursor; caller supplies raycast results and cleans up on unmount. */
export function createActionCursor(canvas: HTMLCanvasElement) {
  const original = canvas.style.cursor;
  let current: CursorKind = 'default';
  return {
    set(kind: CursorKind) {
      if (current === kind) return;
      current = kind;
      canvas.style.cursor = cursorStyles[kind];
    },
    dispose() { canvas.style.cursor = original; },
  };
}
