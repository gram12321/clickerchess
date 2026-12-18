# Clicker Chess architecture cleanup

Scope: preserve gameplay, appearance, controls and accessibility. Compare against
`3b900f4`. No new dependencies, game features, commits or version-log edits.

| Task | Owner | Status |
| --- | --- | --- |
| Review architecture, instructions and baseline | Parent | Done: typecheck and all 17 original rules/cursor checks passed |
| Split rules, share square helpers, type event payloads and avoid full-board queries | Rules agent | Done; 17 rules checks and seeded comparison passed |
| Separate React mounting, scene updates and pointer handling | Scene agent | Done; integrated and browser-smoke-tested |
| Extract the accessible board and history panels; preserve labels and controls | UI agent | Done; integrated and browser-smoke-tested |
| Share one destination index across previews and input, simplify the battle hook | Parent | Done: 4 targeting/cursor checks and integrated typecheck passed |
| Review event consumers, rendering work, setup and type boundaries | Parent | Done; scene-local model reuse and ownership checks added |
| Compare old and new rules and targeting on seeded games | Parent | Done; 1,453 actions across 10 games matched baseline |
| Run production build, Node checks and browser smoke tests | Parent | Done; build, 23 checks and pawn checks passed; desktop and narrow browser flows exercised |
| Check documentation, local links and final diff | Parent | Done; see verification notes below |
| Centralize gameplay constants and setup-upgrade metadata | Parent | Done; TypeScript check passed |

Browser smoke covered selection, dragging, keyboard capture, ranged mode,
promotion and cancellation, reset, camera controls, reduced motion and a narrow
viewport. It does not replace broad browser, touch or GPU compatibility testing.
The production build reports a bundle-size warning.

The parent owns integration and final verification. See the [relationship map](../VariableRelationshipMap.md)
for state ownership and [testing and tools](../testing-and-tools.md) for repeatable checks.
