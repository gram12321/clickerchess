# 3D battlefield prototype

This task explores the character-based chess battlefield shown in the user
references. Three.js is currently used for an experimental implementation; this
does not settle the final rendering or asset pipeline. Player-facing behavior
is maintained in [gameflow.md](../gameflow.md), and current open choices in
[design.md](../design.md).

| Work | Responsible | Status |
|---|---|---|
| Courtyard, perspective board, lighting, picking and target markers | scene | Implemented in [battlefieldScene.ts](../../src/battlefield/battlefieldScene.ts) and [battlefieldPointer.ts](../../src/battlefield/battlefieldPointer.ts) |
| Procedural character roles and two factions | characters | Detailed role-specific Three.js models are integrated for knight, rook, bishop, queen and king; first art pass, not production-approved |
| Detailed articulated pawn guard, textures, rig and march cycle | pawn-art agents | Integrated; generated in code, not production/scanned assets |
| Blender court-role models | asset prototypes | Guard-derived, textured Sun/Dusk knight, rook, bishop, queen and king exports; previewed in Three.js, not yet integrated into gameplay |
| Pawn animation, facing, and reuse across moves | animation/integration | Implemented; detailed choreography remains open |
| 3D drag-and-drop and obscured-square targeting | interaction | Implemented; needs recurring regression checks |
| Camera orbit/tilt/zoom and accessible buttons | camera | Implemented; see [camera.md](camera.md) |
| Semantic 2D board fallback and shared game state | integration | Implemented in [App.tsx](../../src/App.tsx) |
| Integrated build and browser smoke checks | orchestrator | Build, a pointer move, and narrow viewport checked; see follow-ups |

## Current asset and animation scope

The pawn guards use a more detailed procedural humanoid model with armor,
textured surfaces, a skinned mantle, and an articulated march cycle. All
non-pawn roles now have distinct higher-detail procedural Three.js silhouettes;
Blender guard-derived exports add matching role gear while preserving the guard
textures and Idle/March rig. The knight also has a separately modelled barded
horse. These Blender exports remain prototypes in the asset preview, not live
battlefield replacements. The environment is assembled from simple Three.js
geometry. Movement animates pieces; captures use a simple fall/fade effect.
This is not yet a full battle game with combat choreography, cinematics, or
production-ready character/environment assets.

## Follow-ups

- Review the current render with the user against the supplied screenshots;
  tune battlefield scale, camera framing, factions, and visual fidelity.
- Develop authored or sourced production character and environment assets and
  choreographed capture sequences after selecting an asset pipeline.
- Recheck promotion, castling, en passant, rapid moves/reset, touch, reduced
  motion, keyboard controls, responsive layouts, and WebGL failure behavior.
- Profile representative devices and assess GPU/resource costs before treating
  the prototype as production-ready.
