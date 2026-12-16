# ClickerChess design direction

This page records unresolved product choices and deferred possibilities; it
does not define gameplay mechanics. For confirmed direction and current status,
see [PROJECT_INFO.md](PROJECT_INFO.md).

## Open decisions

| Decision | Options or current understanding | Status |
|---|---|---|
| Broader player loop | Standard chess movement and notation are implemented; the wider game loop is not defined | Open |
| Rendering dimension | 2D or 3D | Open |
| Graphics library | PixiJS and Three.js are candidates | Not selected |
| Browser persistence API | Local-only persistence is intended | Not selected |
| Hosting and deployment | Not established | Open |
| Accessibility and interaction details | To be designed with the application | Open |

Do not promote a candidate to an approved choice without an explicit decision.

## Gameplay boundary

Standard chess movement and notation are the current direction. Record verified
behavior and implementation limits in [gameflow.md](gameflow.md); other game
mechanics remain open.
