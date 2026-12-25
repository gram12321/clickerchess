# ClickerChess design direction

This page records unresolved product choices and deferred possibilities; it
does not define gameplay mechanics. For confirmed direction and current status,
see [PROJECT_INFO.md](PROJECT_INFO.md).

## Open decisions

| Decision | Options or current understanding | Status |
|---|---|---|
| Broader player loop | Chess-first RPG units with setup-phase upgrades and local NPC ratings; longer-term progression is deferred; see the [RPG plan](plansandtask/completed/chess-rpg.md) | First slice implemented; progression open |
| Rendering direction | A character-based 3D battlefield is being prototyped alongside a 2D board; the intended eventual view is 3D only | Direction chosen; implementation and accessibility details open |
| 3D asset workflow | Blender is intended for authoring 3D assets; Three.js renders and integrates them in the browser | Production assets and export pipeline open |
| Graphics library | Three.js is installed for the 3D prototype; PixiJS remains a candidate for 2D | Final architecture open |
| Broader persistence | Local player names, selected player, ranked NPC ratings and histories, and completed Simulation Lab reports use IndexedDB; see [gameflow](gameflow.md) | In-progress battle saves and future migration strategy remain open |
| Hosting and deployment | Not established | Open |
| Battlefield visual direction and production assets | Character-based 3D battlefield is prototyped; pawn guard styling now extends to distinct court roles and mounted cavalry | First role-specific prototype pass exists; production art direction, asset integration, accessibility and performance remain open |
| Accessibility and interaction details | 3D pointer interactions coexist with an expandable semantic 2D board; camera rotation and zoom use mouse gestures | Further design and testing open |

Do not promote a candidate to an approved choice without an explicit decision.

## Gameplay boundary

The implemented game keeps chess movement at its core while adding unit
statistics, abilities and setup upgrades. The [RPG plan](plansandtask/completed/chess-rpg.md)
records initial rules and follow-ups. Verified behavior and implementation
limits are in [gameflow.md](gameflow.md); long-term progression and a
no-progress draw threshold remain open.
