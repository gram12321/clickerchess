# Clicker Chess architecture cleanup

Scope: preserve gameplay, appearance, controls and accessibility. Compare against
`3b900f4`. No new dependencies, game features, commits or version-log edits.

| Task | Owner | Status |
| --- | --- | --- |
| Review architecture, instructions and baseline | Parent | Done: typecheck and all 17 original rules/cursor checks passed |
| Split rules, share square helpers, type event payloads and avoid full-board queries | Rules agent | Implemented; 15 rules checks passed, integration review pending |
| Separate React mounting, scene updates and pointer handling | Scene agent | Implemented; integration and browser verification pending |
| Extract the accessible board and history panels; preserve labels and controls | UI agent | Done: integrated and type-checked; browser checks below |
| Share one destination index across previews and input, simplify the battle hook | Parent | Done: 4 targeting/cursor checks and integrated typecheck passed |
| Review event consumers, rendering work, setup and type boundaries | Parent | In progress: reuse all piece types, not only pawns |
| Compare old and new rules and targeting on seeded games | Parent | Pending |
| Run production build, Node checks and browser smoke tests | Parent | Pending |
| Check documentation, local links and final diff | Parent | Pending |

The parent owns integration and final verification. See the [relationship map](../VariableRelationshipMap.md)
for state ownership and [testing and tools](../testing-and-tools.md) for repeatable checks.
