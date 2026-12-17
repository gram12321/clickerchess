# ClickerChess version log

## Guide for updates

The user owns this log and commits. Do not add or revise log entries during
routine work; update them only on the user's explicit request. A request to
update the log does not authorize a commit, and a request to commit does not
authorize a log update.

- Record meaningful features, fixes, architecture or tooling changes, and
  substantial documentation changes; omit routine noise.
- Write entries after the relevant commits exist. Inspect each included
  commit and its diff; do not infer changes from commit messages alone. If
  evidence is unavailable, report the gap rather than inventing details.
- Group commits only when they form one logical change. Identify the exact
  commits and dates, summarize what changed and why it matters, and include
  relevant limitations or migration notes. Do not invent version numbers,
  releases, statistics, or implementation claims.
- Put the newest entry first, below this guide. Keep detail proportional to
  the change and refer to specific affected paths when useful.

## Entries

## Version 0.00042 - UI improvements
**Date:** 2026-12-17 | **Commit(s):** 121e68a60aadf5d260c5b7a1985a6d6ca7717532, babd595e091f64ab509789d70371f074f1dbdbbf | **Stats:** +2,923 / -421 (sum of individual text patches, including merge patch)

### Summary
- Improved battlefield visuals and combat presentation with health meters, impact and defeat choreography, graveyard staging, and unit/action artwork.
- Refined camera controls, promotion selection, and contextual unit inspection.

### Changes
- `src/battlefield/Battlefield3D.tsx`, `src/battlefield/actionCursor.ts`, `src/battlefield/battlefieldCamera.ts`, `src/game-ui/BattleScreen.tsx`, and `src/App.css` - refine action selection, battlefield feedback, camera interaction, and battle UI.
- **NEW FILE:** `src/battlefield/combatMotion.ts` (255 lines), `src/battlefield/healthBars.ts` (160 lines), `src/battlefield/boardFinish.ts` (132 lines), `src/battlefield/courtyard.ts` (127 lines), and `src/battlefield/graveyard.ts` (53 lines) - implement combat motion, health display, and battlefield staging.
- **NEW FILE:** `src/game-ui/ActionArt.tsx` (119 lines) and `src/game-ui/UnitArt.tsx` (86 lines) - add action and unit illustrations to the interface.

### Notes
- Commit subjects: `0.00042 UI improvements`; `Merge branch 'agents/chess-rpg-integration-ideas'`.
- The merge integrates the versioned UI change into `main`.

## Version 0.00041 - Ui improvement rpg
**Date:** 2026-12-17 | **Commit(s):** 89b7acaaace31a198d01e8d15c1119168d12a829 | **Stats:** +305 / -51

### Summary
- Added contextual action cursors and clearer melee/ranged target feedback in the 3D battlefield.
- Improved battle controls, action history, and unit inspection.

### Changes
- **NEW FILE:** `src/battlefield/actionCursor.ts` (51 lines) - selects a cursor based on the battlefield action context.
- `src/battlefield/Battlefield3D.tsx`, `src/game-ui/BattleScreen.tsx`, `src/game-ui/useBattle.ts`, and `workingdocs/gameflow.md` - connect and document the revised interaction and feedback.

### Notes
- Commit subject: `0.00041 Ui improvement rpg`.

## Version 0.0004 - rpg alpha
**Date:** 2026-12-17 | **Commit(s):** e6e63eb843661073e555ec375b0a6146858ea3b0, 37d34b8bca513f702e803472dc7b3ee78b2781b9 | **Stats:** +1,444 / -657 (sum of individual text patches, including merge patch)

### Summary
- Added a local RPG rules engine and setup/battle flow, with unit classes, statistics, abilities, upgrades, and action/combat histories.
- Reorganized the application source into game, game-UI, board, character, atelier, and battlefield areas.

### Changes
- **NEW FILE:** `src/game/rpg.ts` (187 lines), `src/game-ui/BattleScreen.tsx` (41 lines), `src/game-ui/SetupScreen.tsx` (23 lines), and `src/game-ui/useBattle.ts` (62 lines) - implement the RPG rules and setup/battle screens.
- **NEW FILE:** `workingdocs/plansandtask/chess-rpg.md` (131 lines) - records the integration plan and follow-up work; `rpg-checks.mjs` (151 lines) adds focused RPG checks.
- `workingdocs/gameflow.md`, `workingdocs/PROJECT_INFO.md`, and related working documents - describe the implemented flow, boundaries, and open limitations.

### Notes
- Commit subjects: `0.0004 rpg alpha`; `Merge branch 'agents/chess-rpg-integration-ideas'`.
- The merge integrates the versioned RPG change into `main`; the game remains local and two-sided, with no AI opponent or persistence.

## Version x.0001 - docs
**Date:** 2026-12-17 | **Commit(s):** c034471ebc8dfeebe5f622594c31e7a4bc6bd9ee | **Stats:** +90 / -88

### Summary
- Reconciled project status and working documentation with the prototypes and their verified limits.

### Changes
- `workingdocs/plansandtask/battlefield.md`, `camera.md`, and `chess-movement.md` - reorganize completed work and open tasks; update camera and chess-movement planning.
- `workingdocs/PROJECT_INFO.md`, `design.md`, `gameflow.md`, and `testing-and-tools.md` - align project facts, behavior, and tooling notes.

### Notes
- Commit subject: `x.0001 docs`.

## Version 0.00032 - 3D Models improvements
**Date:** 2026-12-16 | **Commit(s):** e70342a17e11920874514740d7df2d994c0cba52 | **Stats:** +680 / -102 (binary assets excluded)

### Summary
- Refined the procedural guard models with more detailed faces and skin textures, and improved their animation.

### Changes
- **NEW FILE:** `src/guardFace.ts` (92 lines), `src/guardSkin.ts` (112 lines), `src/guardTextures.ts` (77 lines), `check-pawns.mjs` (105 lines), and `node-pawn-images.mjs` (58 lines) - add model detailing and asset inspection helpers.
- `src/Battlefield3D.tsx`, `src/pawn.ts`, `src/pawnClips.ts`, and character model modules - apply the model and animation refinements.

### Notes
- Commit subject: `0.00032 3d Models improvements`.
- Binary model and preview assets were updated in this commit; the 3D view remains an experiment alongside the accessible 2D board.

## Version 0.00031 - camara
**Date:** 2026-12-16 | **Commit(s):** 67176a3828ab4250f46c8ae7af78aa75464fcc89 | **Stats:** +5 / -2

### Summary
- Updated the camera plan to reflect the prototype's current behavior and remaining work.

### Changes
- `workingdocs/plansandtask/camera.md` - revise camera implementation notes.

### Notes
- Commit subject: `0.00031 camara`.

## Version 0.0003 - 3d models
**Date:** 2026-12-16 | **Commit(s):** a5100d3779d86de9e3a749720368aa92f05061ed | **Stats:** +2,001 / -109 (binary assets excluded)

### Summary
- Added an experimental Three.js battlefield with procedural pawn/guard characters, exported models, and camera controls.

### Changes
- **NEW FILE:** `src/Battlefield3D.tsx` (327 lines), `src/battlefieldCamera.ts` (77 lines), `src/characters3d.ts` (119 lines), and procedural character model modules - render the experimental 3D chess battlefield.
- **NEW FILE:** `models/Dusk-Guard.glb`, `models/Sun-Guard.glb`, `models/preview.png`, and `models/rear.png` (binary assets) - add exported models and previews.
- `workingdocs/gameflow.md`, `workingdocs/plansandtask/battlefield.md`, `workingdocs/plansandtask/camera.md`, and `workingdocs/testing-and-tools.md` - document the prototype and its tooling.

### Notes
- Commit subject: `0.0003 3d models`.
- This is an experimental 3D view alongside the accessible 2D board, not a completed production visual system.

## Version 0.0002 - Chessboard and movement
**Date:** 2026-12-16 | **Commit(s):** fa273e1d42876408d5f49322d4e648d53a917b22 | **Stats:** +1,632 / -83

### Summary
- Added the React/TypeScript/Vite browser application and a chess.js-backed local chess flow.
- Added board selection and dragging, keyboard navigation, promotion, move history, and draw handling.

### Changes
- **NEW FILE:** `src/chess.ts` (102 lines) and `src/App.tsx` (240 lines) - implement chess state/rules integration and the playable board UI.
- `package.json`, `pnpm-lock.yaml`, `index.html`, `tsconfig.json`, and `vite.config.ts` - configure the browser application and its dependencies.
- `workingdocs/` - document the first implemented chess flow and verified setup/build guidance.

### Notes
- Commit subject: `0.0002 Chessboard and movement`.
- The game was in memory only, with no opponent or broader clicker loop.

## Version 0.0001 - Init docs
**Date:** 2026-12-16 | **Commit(s):** 65657aa225cf462a1d435a883f4409a5c3d91b51 | **Stats:** +603 / -0

### Summary
- Established contributor guidance, project skills, and the working-document structure.

### Changes
- `AGENTS.md` and `skills/` - define project boundaries and task-specific contributor guidance.
- **NEW FILE:** `workingdocs/PROJECT_INFO.md` (41 lines), `workingdocs/design.md` (23 lines), `workingdocs/gameflow.md` (17 lines), `workingdocs/documentation-workflow.md` (55 lines), and `workingdocs/testing-and-tools.md` (55 lines) - create canonical pages for project facts, design, behavior, documentation ownership, and tooling.
- `workingdocs/` also establishes shared terminology, state relationships, known issues, task tracking, and session-start guidance.

### Notes
- Commit subject: `0.0001 Init docs`.
