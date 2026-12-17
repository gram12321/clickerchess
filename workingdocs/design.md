# ClickerChess design direction

This page records unresolved product choices and deferred possibilities; it
does not define gameplay mechanics. For confirmed direction and current status,
see [PROJECT_INFO.md](PROJECT_INFO.md).

## Open decisions

| Decision | Options or current understanding | Status |
|---|---|---|
| Broader player loop | Standard chess movement and notation are implemented; the wider game loop is not defined | Open |
| Rendering direction | A character-based 3D battlefield is being prototyped alongside a 2D board | Prototype; final direction open |
| Graphics library | Three.js is installed for the 3D prototype; PixiJS remains a candidate for 2D | Final architecture open |
| Browser persistence API | Local-only persistence is intended | Not selected |
| Hosting and deployment | Not established | Open |
| Battlefield visual direction and production assets | Character-based 3D battlefield is prototyped; pawn guards are more detailed than the other procedural roles | Open |
| Accessibility and interaction details | 3D pointer interactions coexist with an expandable semantic 2D board and camera buttons | Further design and testing open |

Do not promote a candidate to an approved choice without an explicit decision.

## Gameplay boundary

Standard chess movement and notation are the current direction. Record verified
behavior and implementation limits in [gameflow.md](gameflow.md); other game
mechanics remain open.
