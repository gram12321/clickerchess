# 3D battlefield prototype

This task explores the character-based chess battlefield direction shown in the
user-provided references. The prototype is not a commitment to final assets,
rendering architecture, or cinematic quality. See [gameflow](../gameflow.md)
for verified behavior and [design](../design.md) for open choices.

| Work | Responsible agent | Status |
| --- | --- | --- |
| Battlefield scene and interaction | scene | Implemented; basic pointer move verified |
| Procedural character miniatures | characters | Implemented; art direction review pending |
| Integration and verification | orchestrator | Basic build, pointer and layout checks done |
| Documentation and integration review | review3d | Done; browser checks remain with orchestrator |
| Refined pawn character and animation | pawn | Implemented; procedural prototype |
| 3D drag-and-drop and obscured-square targeting | interaction | Implemented |
| Prior-work and interaction review | review | Done; deselection finding addressed |
| Integration, documentation, and browser verification | orchestrator | Done; remaining checks listed below |

## Pawn asset pass

| Work | Responsible agent | Status |
| --- | --- | --- |
| Articulated guards, viewer and GLB export | helm, mantle, lead | First pass complete; both files reloaded |
| Distinct helmet and shoulder silhouettes | silhouette (6.2 Sol) | Implemented; geometry checks passed |
| Folded cloak and secondary motion | cloth (6.2 Sol) | Skinned mantle integrated; deformation and GLB checks passed |
| Surface wear and chainmail | surface (6.2 Sol) | Implemented; color, geometry and export checks passed |
| Torso, posing, integration, exports and checks | lead | Integrated; front, rear and march reviewed in Chrome; foot placement and GLB reload checked |

See the [asset workflow](../testing-and-tools.md#pawn-asset-workflow) and
[front](../../models/preview.png) and [rear](../../models/rear.png) views.
This earlier pass articulated rigid armor and skinned the cloak. The board
reuses guards between moves within a scene.

## Humanoid pawn pass

| Work | Responsible agent | Status |
| --- | --- | --- |
| Weighted body and recessed faces beneath the helms | anatomy (6.1 Terra) | Integrated; revised face after visual review |
| Woven fabric, leather and metal texture maps | textiles (6.1 Terra) | Integrated; Node export and reload passed |
| Loop-safe animation baking and rig checks | motion (6.1 Terra) | Passed for both factions |
| Skeleton, asset export, integration, previews and verification | lead | Done; inspected front, rear and marching poses, reloaded both GLBs and checked a diagonal capture in Chrome |

Both guards now have a 15-bone padded body beneath rigid plates, a separately
skinned cloak and a modeled face inside the visor. The meshes and textures
are generated in code, not hand-sculpted production assets. The
[rig check](../../check-pawns.mjs) samples 1,001 poses at each of three move
distances per faction. In Chrome, after 1. e4 d5 2. exd5, the white pawn
turned 45 degrees during travel and faced forward again on d5.

## Follow-ups

- Review the refined pawn and battlefield with the user against the supplied
  visual references; the remaining roles still use earlier placeholder models.
- Explore production-quality characters, environments, and choreographed combat
  animations once the desired art direction and asset pipeline are chosen.
- Verify special-move visuals, promotion interaction, touch and narrow layouts
  in a real browser. Basic 3D dragging, click selection, capture, invalid and
  outside drops, keyboard play, reduced-motion idle and WebGL fallback were
  checked during this iteration.
- Profile the 3D renderer on representative devices and assess model/resource
  reuse before treating prototype performance as production-ready.

