# Battlefield camera controls

Camera work is separate from the concurrent pawn asset pass in [battlefield.md](battlefield.md).

| Work | Responsible agent | Status |
| --- | --- | --- |
| Inspect existing camera and interaction risks | camera_review | Done; no edits |
| Implement orbit, zoom, accessible controls and cleanup | lead | Done |
| Browser and build verification | lead | Done: build, mouse and keyboard camera controls, click and drag moves after rotation, and narrow/wide layouts |

Mouse orbit uses Ctrl + left-drag and wheel zoom is limited to the canvas.
Camera controls are independent of the concurrent character asset work.
