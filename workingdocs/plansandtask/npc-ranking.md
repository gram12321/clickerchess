# NPC opponents and local rankings — implementation plan

## Goal and scope

**Status: implemented; see verification and limits below.** Introduce a roster of named, described chess/RPG-themed NPC opponents with initial ratings and AI search settings. A human player starts at 1000, can play a ranked match against an NPC, and sees a local leaderboard and match histories. Record each participant's opponent and that opponent's pre-match rating. Track wins, losses and draws for both the player and each NPC. Only human-versus-NPC matches are played in this slice; design records for two participants without assuming one must be human.

See [project information](../PROJECT_INFO.md), [design direction](../design.md) and [gameflow](../gameflow.md) for current direction and behavior. Rankings here mean numerical ratings, distinct from leaderboard positions (ordinal ranks).

Initial research found that the application opens a two-player battle, setup passes computer search options separately from analysis, and draws occur by threefold repetition or no legal action; a no-progress threshold is not implemented. Ranking progression is now persisted, while an active battle is not.

## Product decisions and proposed defaults

The user selected the recommended defaults below. They are the implemented choices for this slice:

- The roster has stable IDs, names, descriptions, initial ratings and bounded `maxDepth` / `maxTimeMs`: Sir Blundersworth (800, depth 2 / 1s), Bishop Bashful (1000, depth 3 / 3s), and Queen's Gambit Goblin (1200, depth 5 / 5s). These ratings are initial flavor values, not measured strength. Depth counts individual actions, not full chess turns; time and the existing node safety cap may stop search sooner, so deeper limits do not guarantee stronger play.
- Use a simple Elo-style zero-sum update: from pre-match ratings A and B, `expectedA = 1 / (1 + 10 ** ((B - A) / 400))`; `deltaA = round(32 * (scoreA - expectedA))`, where score is 1, 0.5 or 0 for win, draw or loss. Round to the nearest integer, with exact half-point ties away from zero; set `deltaB = -deltaA`, calculated once rather than rounding both separately. Equal-rated opponents transfer 16 points for a decisive result and 0 for a draw; a 1000-rated player beating 1200 gains 24 and that NPC loses 24, while losing transfers 8 the other way. A draw between unequal opponents transfers a smaller amount toward the lower-rated participant. No rating floor is proposed; a floor could break zero-sum symmetry unless both deltas are adjusted together.
- Ranked play uses the chosen NPC's published settings. Custom computer search and two-human games remain unranked, ranked games use default upgrades on both sides, and either human color is allowed. Existing customization remains available in unranked play. Analysis settings remain independent.
- Completed wins, losses and existing draws count once. Starting a new game, reload, worker error or abandoned/incomplete game must not produce a result; do not infer a resignation. Decide later whether explicit resignation deserves a rated outcome.
- A versioned IndexedDB profile retains all recorded matches locally, without a retention cap; no server or account is involved. Invalid or unsupported data is rejected without replacing it. Clearing browser data removes local history.

## Data and lifecycle contract

- Separate immutable NPC definitions (stable ID, display name, description, initial rating and AI options) from mutable participant records (current rating and results). Use a stable human ID and a participant kind so later NPC-versus-NPC records need no redesign. Seed missing NPCs without overwriting existing ratings or duplicating them after reload or roster updates.
- Create a unique match ID at match start and capture both participant IDs, names as needed for readable history, sides, and each pre-match rating. On a terminal outcome, record result from an unambiguous participant perspective, pre/post ratings and signed deltas, completion time, and optionally the settings needed to explain the match. Both histories must reference the same immutable match record; an opponent's historical rating must never be read from its current rating. Derive W/L/D from completed records or ensure counts and records are committed atomically, avoiding divergent totals.
- Apply rating updates and append the match as a single logical transaction, idempotent by match ID. React re-renders, Strict Mode, repeated terminal observations, retries and reloads must not count twice; stale AI worker results from replaced matches must not be recorded. In-progress games are not persisted; reload discards them without a result.
- One active ranked match per local profile is protected with Web Locks and transactional conflict detection. If ratings change before a result is committed, the result remains unsaved and the error is surfaced; it is not recomputed against different ratings. A reload abandons the in-memory match; the next lock holder replaces its orphaned active record without a result.
- Store a versioned validated local payload. Missing roster members are seeded without resetting progress; invalid or unsupported versions are reported without replacement. Storage and write failures are surfaced, and failed result saves can be retried. Future migrations and reset/export behavior are separate work.
- Keep rating calculation and match-record creation pure and separate from React, renderer, AI search and storage. Compute from captured pre-match ratings once, independent of which side wins. Keep the existing two-player flow and engine analysis behavior unchanged.

## Player flow and interfaces

1. In New game setup, select an NPC, see name, description, rating, W/L/D and its search strength. Preserve a clear route to existing two-player play and decide the treatment of custom computer games.
2. Start the battle with the selected NPC's own search limits. Carry match identity and the starting ratings through the battle; display opponent identity and match status without replacing existing battle controls.
3. On a finished rated match, show result and both rating changes, with a save/error status where relevant. Starting another game must not update the result again.
4. Provide a leaderboard sorted by current rating with deterministic tie handling and player/NPC distinction, plus accessible histories for the human and each NPC. Each entry displays opponent identity, opponent rating at the start, outcome and rating change. Display draws in the record (for example W-L-D) even before the first draw.

## Delivery tracker and suggested delegation

| Work | Suggested owner | Status / observable result |
| --- | --- | --- |
| Inspect current setup, outcome lifecycle, AI workers and persistence | Research agent | Complete; findings above; recheck before implementation |
| Settle ranked eligibility, roster values, rating formula and storage/error policy | Orchestrator | Chosen: recommended roster and Elo, default upgrades, custom games unranked, IndexedDB with Web Locks |
| Define participant, match and rating contracts | Domain agent | Complete; pure symmetric calculation and snapshot rules |
| Implement versioned local storage and atomic/idempotent result recording | Persistence agent | Complete; IndexedDB transactions and Web Locks |
| Build NPC selection, leaderboard and history presentation | UI agent | Complete; standalone components integrated |
| Connect match lifecycle and selected NPC AI settings | Orchestrator | Complete; two-player and independent analysis preserved |
| Review, verify, and update canonical documentation | Orchestrator | Complete; checks and remaining limits below |

Dependencies: settle contracts and ranked eligibility before parallel storage/UI work; integrate lifecycle after storage and presentation contracts agree. Agents should own non-overlapping files and identify shared-file changes to the orchestrator.

## Acceptance and verification

- A fresh local profile starts the human at 1000 and seeds each NPC once with its initial rating and settings. The selected NPC's search limits reach the AI turn worker; changing an analysis depth or time does not affect it, nor does NPC selection alter analysis controls.
- Verify equal and unequal ratings, both winners, draws, rounding and zero-sum deltas with focused domain checks. Verify each participant sees the same match with the correct opponent's pre-game rating after later rating changes and reloads; W/L/D totals agree with history.
- Exercise completed game, repeated terminal handling, Strict Mode/re-render, duplicate record attempts, concurrent tabs and stale rating conflicts, new game and stale worker responses, plus abandoned games, AI errors, unavailable/malformed storage and write failure. No duplicate or accidental rated result is recorded. Confirm seeded definitions can evolve without clobbering progress.
- Check the selected NPC, leaderboard and histories with keyboard and at narrow widths; check two-human and custom/unranked flows as decided. Run relevant existing checks and configured typecheck/build, and browser flow checks where available. Report actual results and unverified cases. Update [gameflow](../gameflow.md), [project information](../PROJECT_INFO.md) and other canonical owners only after implementation is verified.

## Deferred and open choices

NPC-versus-NPC matches, simulated ladders, faction preferences, piece or melee/ranged preferences, AI behavior beyond current search limits, matchmaking, accounts, remote leaderboards, anti-cheat, explicit resignation and recovery/export tools for invalid data are deferred. This slice does not claim rated strength has been calibrated.

## Verification

The ranking-domain, AI-turn and RPG checks passed (31 tests), and the production build passed with Vite's large-chunk advisory. Browser checks covered selecting a ranked NPC, starting as Black, an NPC opening move, and abandoning the match. Isolated browser storage checks covered seeding, win/draw transfers, snapshots, duplicate finalization, reload, abandonment and cross-tab exclusion; an independent Chrome probe also covered malformed data and owner-tab closure. A complete ranked game was not played to its terminal state through the UI, and narrow-screen and keyboard-only flows were not fully exercised.
