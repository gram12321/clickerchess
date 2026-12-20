# Lightweight Alpha-Beta engine handoff

## Purpose and status

Create the first computer-player engine for Clicker Chess without adopting
Fairy-Stockfish, OpenSpiel or another external chess engine. The engine should
search the existing Clicker Chess rules rather than reimplement chess movement
or combat logic.

This handoff guided the first implementation. The domain search engine is
implemented under [`src/ai/`](../../src/ai/), with focused coverage in
[`ai-checks.mjs`](../../test/ai-checks.mjs). A later slice presents its analysis in
the game UI; see [`gameflow.md`](../gameflow.md) for current behavior and
limits. An AI player remains unimplemented.

At completion of the initial engine slice, the focused and existing game/scene
checks passed (30 tests total); their current paths are
`test/ai-checks.mjs`, `test/rpg-checks.mjs`, `test/action-cursor-checks.mjs`
and `test/battlefield-checks.mjs`. `pnpm build` and `git diff --check` also passed. Vite
reported its existing greater-than-500-kB chunk advisory.

The current game is a two-sided, turn-based RPG chess game with custom actions,
HP, damage, ranged attacks, evasion, setup upgrades and King-defeat victory.
Verified runtime behavior remains in [`gameflow.md`](../gameflow.md).

## Agreed direction

- Two players.
- Turn-based play.
- Perfect information for the initial AI slice.
- Deterministic search for the initial AI slice.
- The first AI slice does not support positions containing a live
  evade-enabled unit; it reports the position as unsupported instead of
  approximating the random outcome.
- Alpha-Beta or Negamax with Alpha-Beta pruning as the first search method.
- MCTS remains a future option and must not be structurally prevented.
- No Fairy-Stockfish.
- No OpenSpiel for the initial implementation.
- No cards or hidden information are required for this slice.
- No React, Three.js, backend, persistence or AI package is required for the
  first engine slice.

## Important randomness boundary

The current rules include a random King evasion result for ranged attacks. A
game can have perfect information and still contain random outcomes, but plain
Alpha-Beta assumes deterministic transitions.

For the first engine, use a deterministic rules scope. Search rejects any
position containing a live unit whose `evade` flag is enabled, and supplies a
fail-fast random source to transitions as a guard against accidental random
outcomes. This does not change gameplay rules; default games remain supported.
Do not silently treat an evadable ranged attack as guaranteed to hit. A later
stochastic-search slice can add expectiminimax or MCTS when evasion or other
random effects need to be modeled.

## Existing seams to use

The AI must use the current rules as its source of truth:

- [`getLegalActions`](../../src/game/actions.ts) lists legal actions.
- [`applyAction`](../../src/game/rpg.ts) produces the next game state.
- [`Action`](../../src/game/types.ts) describes move, melee, ranged, castling
  and en-passant actions.
- [`Game`](../../src/game/types.ts) contains board state, turn, status, setup,
  history and position counts.

Do not duplicate movement, combat, promotion, draw or victory rules in the AI
module.

## Initial engine responsibilities

The first engine must:

1. List legal actions for the side to move.
2. Simulate actions without mutating the original game.
3. Recognize the existing terminal outcomes:
   - King defeat is a win.
   - No legal action is a draw under the current rules.
   - Existing repetition handling remains authoritative.
4. Evaluate non-terminal positions.
5. Search actions to a configurable depth or resource limit.
6. Return the best action and basic search metadata.

The implemented result includes:

- Selected action.
- Evaluation score.
- Completed search depth.
- Positions examined.
- Elapsed search time.
- Optional principal variation for debugging.

## Proposed module boundary

The pure domain module is under `src/ai/`, with no UI or renderer dependencies.
Search and evaluation are separate modules, with a domain-level export.

Conceptually, the engine should depend on this model:

```text
Game state
  -> legal actions
  -> apply action
  -> terminal result
  -> evaluation
  -> optional stable state key
```

The search implementation should be replaceable later:

```text
Game/search model
  +-- Alpha-Beta search (initial)
  +-- MCTS (future)
  `-- Expectiminimax or stochastic MCTS (future)
```

## Initial evaluation function

The first evaluator uses a deliberately small, explainable heuristic from a
fixed player perspective. V0 scores unit value scaled by remaining HP and adds
a small mobility difference; immediate-threat, King-safety, and attack terms
remain later tuning opportunities.

Suggested priority order:

1. Terminal win/loss/draw result.
2. Unit value by piece type, scaled by remaining HP.
3. Number of legal actions and mobility.
4. Immediate threats, King safety, and attack opportunities (future tuning).

Keep all weights in one evaluation module. Do not attempt balance perfection in
the first slice. Later evaluation terms may include abilities, cooldowns,
spells, class synergies, board control and damage modifiers.

## Search approach

The initial implementation uses deterministic Minimax with Alpha-Beta pruning.
It includes:

- Configurable maximum depth.
- A cumulative node budget.
- Iterative deepening, returning the last fully completed depth (or a stable
  legal fallback at depth zero if no iteration completes).
- Stable move ordering for reproducible results.
- No transposition table in v0: repetition history and setup are not represented
  by the existing position key, so it is not a complete cache key.

The search must not assume chess checkmate. Terminal scoring must follow the
Clicker Chess rules, where King defeat determines victory.

## Future-proofing for spells and abilities

Future actions should be represented as actions in the same search model. A
spell or ability should eventually be handled as:

```text
legal action -> apply action -> resulting Game state -> evaluate/search
```

The search code should not special-case only `move` and `melee`. The rules layer
should decide which actions exist and how they change the state.

When cards or hidden information are introduced, reassess the assumptions:

- Known cards and deterministic effects can continue using Alpha-Beta.
- Random effects need chance-node handling or MCTS.
- Hidden hands require an information-set approach and are outside this plan.

## Orchestration and delivery slices

The coding orchestrator should keep ownership of shared contracts, integration,
verification and final scope. Agents may work in parallel only where file
ownership is clear.

| Work and observable deliverable | Responsible role | Dependency | Status |
| --- | --- | --- | --- |
| Confirm current rules, state and action seams | Orchestrator | None | Complete |
| Decide deterministic handling of ranged evasion | Orchestrator + user | Rules review | Complete: evade-enabled positions are unsupported by v0 |
| Define AI result, search options and evaluation contracts | Orchestrator | Deterministic boundary | Complete |
| Implement position evaluation v0 | Orchestrator | Evaluation contract | Complete |
| Implement deterministic Alpha-Beta search | Orchestrator | Rules and evaluation contracts | Complete |
| Add focused engine tests and deterministic fixtures | Test agent | Search implementation | Complete: seven focused engine checks |
| Integrate only the domain-level engine export | Orchestrator | Engine and tests | Complete |
| Run available checks and review scope | Orchestrator | Integration | Complete: 30 checks, production build and diff check passed; Vite's greater-than-500-kB chunk advisory remains |

## Acceptance criteria

The first slice is complete when:

- The engine uses the existing legal-action and state-transition functions.
- It never returns an illegal action.
- It recognizes an immediate winning action when one exists.
- It avoids an immediately losing action when a safe alternative exists, when
  the search completes at least two plies with enough budget; a shallower or
  budget-interrupted result makes no such guarantee.
- Terminal scores distinguish win, loss and draw.
- Evaluation is symmetric between the two players.
- Searching does not mutate the supplied game.
- Repeating the same deterministic search returns the same result.
- Search respects its configured limit.
- No React, renderer, backend or external chess-engine dependency is added.
- Tests cover legal actions, terminal positions, evaluation symmetry, state
  immutability, forced wins and deterministic repeated searches.

## Explicit non-goals

Do not include in the first implementation:

- Fairy-Stockfish or another chess engine.
- OpenSpiel.
- MCTS or neural-network training.
- Cards, hidden information or random spell outcomes.
- AI UI controls or difficulty menus.
- Web Worker integration, unless the initial search demonstrably blocks the UI.
- Rewriting the existing rules engine.
- Backend or online multiplayer support.

## Later extensions

After the deterministic Alpha-Beta baseline is verified, consider the following
in separate slices:

1. Time-based thinking and worker execution for a computer player.
2. Better evaluation and AI-versus-AI balance tests.
3. MCTS for large action spaces or weaker evaluation certainty.
4. Explicit chance nodes for evasion and random spells.
5. Hidden-information search if cards eventually become secret.
6. Self-play tooling for tuning evaluation weights.
