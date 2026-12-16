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
The guards use articulated rigid armor and a skinned cloak, not a fully
skinned humanoid. The board reuses guards between moves within a scene.
The lead checked 501 samples per faction and move distance (one square,
diagonal, two squares) for planted ankle height and pelvis continuity.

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

