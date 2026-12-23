# ClickerChess project information

This page records the current verified project direction and implementation
status.

## Status

- Stage: a browser application supports local two-player and human-versus-AI chess-first RPG
  game with setup upgrades, a battle log, local ranked NPC matches and an offline NPC simulation lab. See [gameflow.md](gameflow.md) for
  implemented behavior and limits and [chess-rpg.md](plansandtask/completed/chess-rpg.md)
  for the integration plan.
- Target: a browser-based game using React and TypeScript.
- Persistence: local player names, the signed-in player choice, ranked ratings,
  match history, and completed Simulation Lab reports are stored in the game's
  IndexedDB database; active battles are not saved. Ranked play uses Web Locks
  for cross-tab exclusion.
- Accounts: local name-only player profiles have no security or remote identity.
- Backend: none currently. Supabase is only a possible future option if a
  concrete need for a database arises.
- NPC-versus-NPC balance simulation and offline rating estimates are available in the
  Simulation Lab and through a headless script; see [gameflow.md](gameflow.md#simulation-lab)
  for interpretation and [testing-and-tools.md](testing-and-tools.md#npc-simulation-and-balance-checks)
  for commands. Simulation reports are not live ranked results.
- Graphics: an experimental Three.js battlefield and a 2D board are implemented.
  Blender is the intended tool for authoring 3D assets; Three.js renders and
  integrates the battlefield in the browser. The intended eventual view is 3D
  only; production assets and the asset-export pipeline remain open.

## Confirmed technical direction

| Topic | Current direction | Not established |
|---|---|---|
| Runtime | Browser | Supported browser matrix and deployment |
| Application language | TypeScript 7.0.2 | Compiler configuration is in `tsconfig.json` |
| UI framework | React and React DOM 19.3.1 | Broader game loop remains open |
| Game rules | A local TypeScript RPG rules engine supplies actions and outcomes | See [gameflow.md](gameflow.md) for special and draw-rule limits |
| Build tooling | Vite 8.4.4 with `@vitejs/plugin-react` 6.3.1 | Deployment and supported browsers |
| Package manager | pnpm 12.29.0 | CI setup |
| Persistence | Local player names, selected player, NPC ratings, match histories, and completed Simulation Lab reports use the game IndexedDB database; Web Locks coordinate ranked matches | In-progress battle saves and future schema migrations |
| Rendering | Experimental 3D battlefield using Three.js, with a 2D board; eventual 3D-only view intended | Final assets and accessibility implementation |
| Server-side data | Not needed for the current direction | Whether a future database is needed |
| Accounts | Name-only local profiles are implemented without security or remote identity | Any future authentication design |

## Commands and verification

The application manifest and scripts are in [package.json](../package.json).
Verified development and build commands are recorded in
[testing-and-tools.md](testing-and-tools.md).

## Updating this page

Keep stable product choices here only when confirmed. Put open product choices
in [design.md](design.md), shared terms in [CONTEXT.md](CONTEXT.md), and
implementation facts in [gameflow.md](gameflow.md) after checking the code.
