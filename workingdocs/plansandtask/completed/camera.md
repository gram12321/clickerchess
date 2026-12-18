# Battlefield camera controls

Camera controls are implemented in [battlefieldCamera.ts](../../../src/battlefield/battlefieldCamera.ts) and integrated by [battlefieldScene.ts](../../../src/battlefield/battlefieldScene.ts). They affect only the view, not chess state.

| Work | Responsible | Status |
|---|---|---|
| Orbit, tilt, zoom limits, reset, keyboard controls, and listener cleanup | camera | Implemented |
| Coordinate camera gestures with board drag gestures | integration | Implemented; Ctrl + left-drag orbits, ordinary drag remains a piece gesture |
| Browser checks after view rotation and responsive resize | camera | Previously reported complete; repeat against current integrated scene |
| Mobile touch ergonomics and keyboard-only controls | unassigned | Follow-up QA |

Mouse wheel zoom is scoped to the battlefield canvas. HTML camera buttons provide
rotate, tilt, zoom, and reset actions. `prefers-reduced-motion` is respected by
the battlefield animations; camera movement is user-triggered.

See [gameflow.md](../../gameflow.md) for player-facing controls and
[battlefield.md](../battlefield.md) for scene and asset follow-ups.
