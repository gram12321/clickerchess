# ClickerChess design direction

This page records unresolved product choices and deferred possibilities; it
does not define gameplay mechanics. For confirmed direction and current status,
see [PROJECT_INFO.md](PROJECT_INFO.md).

## Open decisions

| Decision | Options or current understanding | Status |
|---|---|---|
| Broader player loop | Chess-first RPG units with setup-phase upgrades; longer-term progression is deferred; see the [RPG plan](plansandtask/chess-rpg.md) | First slice implemented; progression open |
| Rendering direction | A character-based 3D battlefield is being prototyped alongside a 2D board; the intended eventual view is 3D only | Direction chosen; implementation and accessibility details open |
| Graphics library | Three.js is installed for the 3D prototype; PixiJS remains a candidate for 2D | Final architecture open |
| Browser persistence API | Local-only persistence is intended | Not selected |
| Hosting and deployment | Not established | Open |
| Accessibility and interaction details | To be designed with the application | Open |

Do not promote a candidate to an approved choice without an explicit decision.

## Gameplay boundary

The implemented game keeps chess movement at its core while adding unit
statistics, abilities and setup upgrades. The [RPG plan](plansandtask/chess-rpg.md)
records initial rules and follow-ups. Verified behavior and implementation
limits are in [gameflow.md](gameflow.md); long-term progression and a
no-progress draw threshold remain open.
