# Chess movement and move log

This task tracks the shared chess rules and the 2D and 3D interaction paths.
The implementation lives in [chess.ts](../../src/chess.ts), [App.tsx](../../src/App.tsx), and [Battlefield3D.tsx](../../src/Battlefield3D.tsx).

| Work | Responsible | Status |
|---|---|---|
| Legal moves, game status, algebraic notation and draw rules via chess.js | rules | Implemented |
| Accessible 2D board, keyboard navigation, promotion, and move log | ui | Implemented; 2D board is expandable beneath the 3D scene |
| Click-select and destination targeting in 2D and 3D | integration | Implemented; both use the same React game state |
| 3D drag-and-drop, target markers, invalid/outside-drop handling | interaction | Implemented in current scene |
| Captures, en passant, castling, promotion and reset presentation | integration | Implemented in scene update path; detailed visual QA remains open |
| Intended-move draw claims and uncovered dead-position cases | unassigned | Open; current limits are in [gameflow.md](../gameflow.md) |

## Interaction contract

- `chess.js` owns legality and notation; renderers present state and send square
  selections or drag results back to the app.
- The 3D canvas is pointer-operable. The expandable semantic board retains
  keyboard and assistive-technology access; do not make canvas input the only
  way to play.
- Both views expose the same selection, legal destinations, turn, promotion,
  and move history.
- 3D capture and movement effects are presentation only. Reduced-motion mode
  suppresses ongoing/transition animation.

## Follow-up verification

Exercise promotion, castling, en passant, reset during animation, rapid moves,
touch dragging, reduced-motion changes, and WebGL initialization failure in a
real browser. Keep this task page aligned with [gameflow.md](../gameflow.md).
