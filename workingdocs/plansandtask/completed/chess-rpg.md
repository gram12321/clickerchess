# Chess-first RPG integration plan

## Purpose and status

Make the game feel primarily like chess with RPG modifications, keeping the
chessboard, grid and six normal pieces. There will be one RPG-modified game,
not a selectable standard-chess mode. The first slice is implemented; see
[gameflow](../gameflow.md) for verified behavior. Other agents are working on 3D;
coordinate integration and file ownership with them.

## Decided starting rules

| Class | Base HP | Base damage |
| --- | ---: | ---: |
| Pawn | 1 | 1 |
| Officer | 3 | 2 |
| Royalty | 5 | 3 |

| Piece | Class | Starting HP | Ability |
| --- | --- | ---: | --- |
| Pawn | Pawn | 1 | Normal pawn movement. |
| Knight | Officer | 3 | Jump over friendly and enemy units as in chess. |
| Bishop | Officer | 5 | +2 HP; ranged attack through upgrade. |
| Rook | Officer | 6 | +3 HP; ranged attack through upgrade. |
| Queen | Royalty | 5 | Ranged attack by default. |
| King | Royalty | 8 | +3 HP; upgrade grants passive 10% chance to evade a ranged attack. |

HP bonuses add to class base HP. A melee kill moves the attacker onto the
defender's square. When a defender survives a melee attack by a unit with a
movement range greater than one square, the attacker takes the square directly
opposite the defender; see the recommended interpretation below. The defender
remains in position when it survives a ranged attack.

Ranged attacks follow the unit's movement directions: Rooks fire in straight
lines and Bishops diagonally. Default range is two squares, line of sight is
required, and friendly and enemy units block it. Ranged damage defaults to 1
and **overrides**, rather than adds to, class damage. The attacker remains in
place, and the attack consumes its player's turn. Range upgrades and firing over
units at reduced damage are possible future ideas, not initial rules.

Killing the opposing King wins, replacing normal checkmate. Keep the special
chess rules for now, adapting their interactions with HP. Upgrades are applied
between games, in a setup phase before play; both players have access to all
currently available upgrades through buttons. Long-term progression, inventory,
currency and unlocks are outside the current scope. The 2D board may be removed
or left stale; the eventual visual direction is 3D only.

## Accepted decisions for initial edge cases

The user accepted the recommendations below for implementation. The exact
no-progress draw threshold remains deferred; future balance may change rules.

| Question | Accepted decision | Rationale / follow-up |
| --- | --- | --- |
| What does "directly opposite" mean on a surviving melee attack? | For a sliding Rook, Bishop or Queen, stop on the square immediately **before** the defender along the attack path: Rook a1 attacks a surviving unit on a4 and ends on a3. If already adjacent, it stays. | This preserves the defender's occupied square and the direction of a normal chess capture. The far-side interpretation (a5) would cross the defender. |
| Knight, Pawn and King melee survival | Knight, Pawn and King stay on their starting square when the defender survives; a successful kill still moves onto the target. | A Knight has no straight attack path and Pawn and King do not have ordinary sliding range. |
| Melee damage and turn | Use class damage for melee; a valid melee attack consumes a turn whether or not the target survives. Attack only enemy units in the piece's normal capture pattern. | Makes class damage useful and prevents free repeated attacks. |
| Ranged targets and distance | Target an enemy unit only, along the piece's capture directions; Queen uses straight and diagonal lines. Count a diagonal step as one square; maximum two steps includes the target square. Any intermediate unit blocks. | A unit on the target square is the target, not an obstruction behind itself. |
| Evade timing | King's upgraded evade affects enemy ranged attacks only. Roll once per attack; on success deal no damage, attacker stays put and its turn is spent. Inject randomness so outcomes can be tested and reproduced. | Passive means no King action or extra turn. The upgrade remains optional as specified above. |
| Check and king safety | Do not enforce check, checkmate or self-check; King death ends the game. | This matches the new victory condition and permits a King to survive hits. |
| Castling | Keep normal King/Rook starting-square, movement-history and empty-path requirements; drop attacked-square restrictions. | Self-check is not enforced. |
| En passant | Preserve its ordinary immediate-reply window after a two-square pawn move; deal melee damage to the eligible pawn. On lethal damage move to the usual destination; on survival leave both pawns in place. Any action ends the opportunity. | Needs explicit handling because the defender is not on the destination square. |
| Promotion | Promote only when a Pawn actually reaches the last rank, including by a lethal capture. Choose the usual promotion type; replace it with a fresh unit of that type using the player's selected setup upgrades and its full starting HP. | Surviving attacks do not trigger promotion. |
| Draws and stalls | Keep an agreed repetition rule using the complete RPG position, including HP and abilities; add a no-progress draw rule after playtesting. No legal action is a draw. | FEN-only repetition and standard insufficient-material assumptions are insufficient with damage and abilities. Exact thresholds remain to be chosen. |
| Setup upgrades | Each player independently toggles any number of available upgrades for applicable piece types before starting; apply selections to all matching units for that side, including promotions. Lock setup at start and reset choices when creating a new game. | No cost or progression is required. |
| UI and accessibility | Retire the 2D board when practical, but retain keyboard/semantic access through controls alongside or within 3D, plus a clear WebGL failure path. | The visual goal is 3D-only; accessible interaction need not depend on retaining the old 2D board. |

## Proposed architecture

FEN alone cannot represent HP, failed captures or stationary attacks. The RPG
rules engine owns the single game's rules, while preserving chess movement and
the agreed adaptations of special moves. No separate standard mode is offered.

- **Definitions and setup:** define unit types, classes and upgrade options;
  apply each player's setup choices when initializing match units.
- **Match state:** board, unique unit IDs, owner, position, HP, abilities,
  turn, outcome, relevant special-move history and ruleset version.
- **Rules:** validate actions and produce state and ordered events (movement,
  damage, evade, defeat, promotion and turn changes). Keep random rolls
  injectable; invalid actions must not change state.
- **Presentation:** a renderer-neutral board/action projection and explicit
  events drive 3D interaction, animations, HP and combat feedback. The renderer
  does not decide the result. Coordinate with existing 3D agents and provide
  accessible controls and an initialization failure path.
- **Persistence and backend:** not prerequisites for this slice. Local storage
  remains the project's current direction if saving is later needed. A server
  and authoritative validation are future options only for concrete online or
  account requirements; no backend or dependency is selected here.

## Orchestration and task list

The orchestrator owns decisions, shared contracts, integration, conflict
resolution and final verification. Future agent names identify bounded roles,
not work already assigned. Run independent tasks in parallel after dependencies
and file ownership are agreed; coordinate 3D integration with graphics agents.

| Work and observable deliverable | Responsible agent | Dependency | Status |
| --- | --- | --- | --- |
| Review rules, architecture and documentation placement for initial plan | rules, architecture, doc-review | None | Done for planning |
| Record decisions and accept recommended edge-case rules | orchestrator + user | Initial plan | Done |
| Define state/action/event contract and six unit definitions | engine-impl | Agreed rules | Implemented |
| Implement movement, melee, King defeat and retained special rules | engine-impl | Contract and scenarios | Implemented |
| Implement ranged targeting, blockers, damage and King evade | engine-impl | Contract and agreed rules | Implemented |
| Implement setup, action selection, combat feedback and accessible controls | ui-impl | Contract | Implemented |
| Integrate 3D presentation with RPG state and unit-identity changes | orchestrator | Contract and graphics coordination | Implemented; further 3D work ongoing |
| Integrate and verify; update owning docs | orchestrator | Relevant work complete | Build and 13 domain tests passed; browser smoke covered setup, canvas initialization, accessible moves and Queen ranged attack |
| Playtest balance; test pointer, touch and broader 3D interaction | orchestrator | Integrated game | Interaction smoke checks below; balance and physical-device playtesting pending |

### 3D combat feedback and battle interface

| Work | Responsible agent | Status |
| --- | --- | --- |
| Initial health indicators and combat animations | combat-visuals | Superseded by the battlefield visual pass below |
| Split battle information into nearby inspection, action and separate move/combat log cards; default legal ranged attacks | battle-ui | Implemented |
| Pointer feedback for the actual move, melee, ranged or camera action | action-cursor | Implemented |
| Integrate action selection and 3D feedback; verify browser, accessibility and update documentation | orchestrator | Initial setup, automatic ranged combat and 3D initialization checks passed |

### Battlefield visual pass

| Work | Agent | Status |
| --- | --- | --- |
| Action-specific markers, hover, camera framing and board | orchestrator | Implemented |
| Movement, attack and reaction choreography | combat | Implemented |
| Compact health display | health | Implemented |
| Courtyard scenery | courtyard | Implemented |
| Integration and browser verification | orchestrator | Build and 16 rules/cursor checks passed. Chrome smoke covered click, drag, simulated touch, keyboard, reduced motion, rotation, melee capture, targeting overrides, ranged damage, controlled King evasion and reset. |

### Suggested delivery slices

1. Agree edge-case rules and contract; specify scenarios.
2. Implement chess-first melee combat, King defeat and retained special moves.
3. Add ranged attacks and both players' setup-phase upgrades, including evade.
4. Integrate and playtest the 3D experience and accessible controls.
5. Consider later: persistent progression, healing, fungal growth, regeneration,
   lifesteal, directional/multiple attacks and firing over units. These are
   ideas, not part of the current slice. Earlier suggestions such as loadout
   budgets and normalized competitive play are also not decided.

## Verification and playtesting

Use available tooling; do not assume a test runner or browser automation exists.
Verify class stats; jumps over both sides; melee kill and survivor positioning;
range boundaries, directions and friendly/enemy blockers; stationary ranged
damage; attack turn consumption; King death; and invalid actions. Test setup for
both sides and evade using controlled rolls, including success and failure.
Exercise retained castling, en passant and promotion according to agreed rules.
Check 3D state, combat feedback, keyboard/semantic controls and failure handling.
Retain regression checks for chess behavior that remains applicable, not a
separate standard mode. Playtest match length, first-player advantage, ranged
dominance, stalemates and clarity. Report checks run and pending checks.

### Graveyard integration

- [x] Main agent: display defeated units on side trays after combat and preserve click attacks.
- [x] Camera agent: include both trays in default framing and rotation.

### Shared icon set

- [x] Units agent: six gold medallions with side-specific colors.
- [x] Actions agent: seventeen unframed action, ability, and status icons.
- [x] Main agent: integrate setup, controls, inspection, promotion and logs; check build and browser rendering.
