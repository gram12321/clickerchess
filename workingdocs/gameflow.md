# ClickerChess gameflow

The browser app opens a local two-player battlefield with default upgrades. The
top bar routes between **New game** setup, the active **Battlefield**, and
**Ranking** standings and match histories. Moving between pages keeps an
in-progress battlefield in memory; starting a game from setup replaces it.
**New game** opens setup, where players can choose an unranked two-player game, an
unranked computer game, or a ranked NPC opponent. In either computer mode the
human may choose White or Black. Unranked setup allows each side to independently
enable Bishop and Rook ranged attacks, the King's 10% ranged-evade ability,
and a Knight 20% double-melee-damage upgrade. Choices apply to all matching
units for that side, including promoted units, and reset when a new setup opens.
Each side can also set stat upgrade levels per piece type: each level adds 0.1
maximum HP, melee damage or ranged damage, or one square of ranged attack range.
Maximum HP and damage stats are capped at 99; range is limited in practice by
the board and blocking. All matching units benefit, and promoted units receive
their destination type's upgrades at full health. Ranged stat upgrades do not
grant the ranged ability; disabling that ability retains its configured levels
during setup. Ranked matches use default upgrades on both sides and the selected
NPC's search settings. A game starts in the normal chess position with White to
act. There is no separate standard-chess mode.

## Local players and rankings

Players create a local profile by providing a name. There is no password or
security check. The selected player remains signed in across reloads until they
log out. After logout, the player chooser offers previously created local
players or creation of another one. Casual two-player and computer games remain
available without signing in; ranked NPC matches require a selected player.

Ranked play matches the signed-in human against a named NPC. A human appears in
the standings only after completing their first ranked match; their initial
rating is 1000. Each NPC has a seeded starting rating and search limits. The
leaderboard and per-participant histories show wins, losses and draws.
Completed ranked games update both ratings using an Elo-style, zero-sum transfer
based on pre-match ratings; draws are included. Match histories retain each
opponent's name and rating at the start of that game, rather than substituting
their current rating.
Two-human games and the custom computer mode do not change rankings. Choosing an
NPC does not change the separate Engine analysis controls.

Player profiles, rankings and completed match histories are stored in the
game-wide local IndexedDB database. Existing ranking data is migrated from the
previous ranking database without dropping completed history. A
ranked match also requires Web Locks to prevent concurrent ranked games across
tabs; the interface reports storage and save errors. An unfinished game is held
in memory: starting a new game or reloading abandons it without a rated result.
A completed result is recorded once; a failed save can be retried while the
battle remains open. Browser data deletion removes locally stored progress.

## Simulation Lab

The top-bar **Simulation Lab** runs NPC-versus-NPC comparisons in a background
worker without changing ranked games or local leaderboard data. Select existing
NPCs and either the normal starting position or a synthetic bishop-pressure or
pawn-race position. Baseline and variant setups use the existing per-side
abilities and stat upgrades. A one-stat sweep compares multiple upgrade levels
against the same baseline. Starting positions, node and ply limits, seeds,
opening plies and the number of games are configurable; large experiments can
be slow and can be cancelled. Capped games are unfinished, not draws. Leaving
the lab cancels a running experiment and discards its unsaved configuration and
partial results; completed reports are saved automatically in the game-wide
IndexedDB database until deleted. The saved-runs list can reopen a report after
navigation or reload, and two saved reports can be selected for a side-by-side
comparison. Export completed reports when a portable copy is needed.

Results include paired outcomes and action changes, color and NPC matchup
records, per-piece activity, search-limit diagnostics, provisional offline
ratings, and individual move histories. JSON export and saved reports include
the configuration, match histories, NPC profiles and selected rule constants.
The offline ratings start from seeded NPC ratings, depend on match order and are
not calibrated against humans. They do not automatically alter the live
rankings. Synthetic scenario ratings should not be compared directly to
normal-start ratings.

Fixed-node simulations do not reproduce the live NPCs' time-limited searches
exactly. Search and action choices are deterministic, so repeated seeds without
random openings or chance events may repeat the same game; optional seeded
opening actions add variety but are not NPC decisions. Baseline and variant use
matched seeds, but different legal moves and paths can lead to different random
events. Upgrades belong to White or Black and do not follow an NPC when colors
swap. Snapshots do not contain the full engine logic, so exact replay requires
the same code revision.

## Battle rules

The computer searches on its turn in a background worker; the player cannot
act until the reply is applied. Search models a ranged attack against an
evade-enabled King as two outcomes: 90% hit and 10% evade, with the resulting
position scores combined by probability. Search failures offer a retry.

Each side has Pawn units (1 HP, 1 melee damage), Officers (3 HP, 2 melee damage)
and Royalty (5 HP, 3 melee damage). Knights, Bishops and Rooks are Officers;
Bishops have 5 HP and Rooks 6 HP. Queens and Kings are Royalty; Kings have 8 HP.
Knights jump over units. Movement and melee targeting otherwise follow the
pieces' chess patterns. A melee attack consumes a turn and deals class damage.
On a kill, the attacker moves onto the defender's square. If the defender
survives, a Bishop, Rook or Queen moves to the square immediately before the
defender along the attack path, or stays if already adjacent; a Knight, Pawn or
King stays on its starting square.

Queens have ranged attacks by default; Bishops and Rooks have them if enabled
in setup. They target enemies along their respective movement lines, up to two
squares away before range upgrades, with either side's units blocking the line. Ranged attacks deal
1 base damage instead of class damage, plus any ranged damage upgrade, consume a turn and leave the attacker in place.
An upgraded King has a passive 10% chance to evade a ranged attack; evasion
still consumes the attacker's turn. An upgraded Knight has a 20% chance to
deal double damage in melee. Both effects are resolved as a single random roll
when the action is applied. A King defeated by either attack ends the game.
Direct unobstructed attacks threaten the King. Legal replies must remove at
least one existing threat, prioritizing guaranteed lethal attacks, then melee,
then ranged. They may not introduce a new lethal threat or increase the highest
threat category or replace a melee threat with a more damaging melee threat.
A King move must reduce the threat severity; it cannot move into an equal or
more severe threat. The King may melee-retaliate against a checking melee unit
even if that unit survives and continues to threaten it; this option is allowed
alongside other defenses. Normally a safe King may not be placed in check. Kings
may approach and attack each other in melee, but this exception does not excuse
other checks. A ranged attack against an evade-enabled King is not guaranteed
lethal. A defensive action must meet the rule for every possible random outcome.
If no defense or King retaliation exists, the player must attack a checking
piece if possible, even if it survives. If no checking piece can be attacked,
any otherwise valid action is allowed. These fallbacks apply to lethal and
nonlethal checks; the opposing player must still attack and defeat the King to
win. Check status and rejected destinations are reported in the battle interface.

Castling retains starting-position, unmoved-piece and empty-path requirements;
its resulting position must meet the King-safety rule, but the traversed square
is not separately checked. En passant is available on the immediate
reply to a two-square pawn move; a lethal attack moves the attacking Pawn to
the usual destination, while a surviving defender leaves both Pawns in place.
Promotion occurs when a Pawn actually reaches the last rank, to a chosen Queen,
Rook, Bishop or Knight at full starting HP with that side's setup upgrades.
Threefold repetition of the RPG position or no legal action ends in a draw.
A no-progress draw rule is deferred.

After a defeat animation, a miniature of the fallen unit joins its side's
graveyard in defeat order. From White's view, Black's fallen units stand on
the left and White's on the right. These figures are outside the playable grid.

On a human turn, the 3D battlefield allows selecting either side's character for inspection and
clicking a highlighted square, or dragging an active unit to one. Only units on
the side to act can perform actions. Auto targeting prefers a legal ranged
attack when available, except that a face-to-face melee attack takes
precedence over a ranged attack on the same target; otherwise it selects a
legal melee attack or move. Move / melee and Ranged controls override that
preference, and Auto is restored after an action. The pointer indicates
selection, movement, melee, ranged attacks or
camera manipulation as appropriate. Gold marks the selected square. Mint rings
mark moves, coral chevrons mark melee targets, and blue sights mark ranged
targets. Hover emphasizes the square under the pointer. Compact health meters
follow the units, showing exact HP on selection or hover and for wounded units
when space permits. Meters can hide when they overlap at shallow angles.

Separate cards beside the battlefield provide controls, inspected-unit details,
and a combined position-evaluation and move-history panel. Units turn and march
or jump. Melee attackers close and strike; ranged attacks launch a bolt. At
impact, the battlefield shows damage or evasion, updates health and plays
recoil or a dodge. Defeated units fall before a victorious melee attacker
advances. Reduced motion skips the choreography and shows the result directly.
The 2D board offers click selection and keyboard navigation with arrow keys,
Enter and Space; it displays unit HP and shares the same state and actions. It
remains available when 3D cannot initialize.

In the 3D view, Ctrl + left-drag rotates the camera and scrolling over the board
zooms it. Mouse gestures are the camera controls; there are no separate camera
buttons.

The evaluation panel analyzes the current game in a background worker; a
vertical rail beside the 3D battlefield visualizes the same current-position
evaluation. The bounded Alpha-Beta search uses a White-relative heuristic:
positive scores favor White and negative scores favor Black. Its material heuristic accounts for upgraded HP, damage, useful ranged reach, optional abilities and remaining health; its weights are estimates, not direct conversions from combat stats. The queen's base value includes its built-in ranged ability. See
[centipawn](CONTEXT.md) for the score units. The rail is not a win probability,
and this RPG-specific estimate is not a Stockfish evaluation. The panel reports
search depth and, when applicable, that the node limit was reached or no search
depth completed. A winning line is a search prediction, not a finished game;
once the current result is ready, completed games show their actual outcome.
Computer move selection, position evaluation, and Engine analysis share the
same chance-aware search core and evaluator, but have separate depth and time
budgets. The rail shows its completed search depth. When Engine analysis has a
deeper completed result for the same position, the rail and move history use
that result; incomplete individual lines do not replace the ranked result.

The optional Engine analysis card searches the current position in a separate
background worker and ranks a selectable number of actions for the side to act
(one by default, with 2, 3, 5, 8, and 10 also available). Each
choice shows a White-relative estimate and the best continuation found, up to
the selected depth. The engine retains its ranking at the last fully completed
depth; the card reports a search limit if reached. Individual deeper continuations
can appear as soon as their root action is searched, and each line shows its
deepest available score. Displayed lines are sorted by those scores; this does not change the engine's completed-depth ranking. Probabilistic
attacks are scored using all possible outcomes and their probabilities, while the displayed continuation follows
the most likely outcome. Closing analysis or changing positions cancels its search.
Completed results are retained in a bounded in-memory cache during the page
session, including safely reusable continuations for reached positions. A
matching result remains visible while further analysis runs; deeper requests
skip completed depth iterations when enough lines are available. A search
retains its requested top lines; requesting more lines can require another
search, while requesting fewer can reuse the existing results. Results are
not saved across page reloads, and positions without a reusable result are
searched normally.
Depth and time limits are adjustable. The optional keep-searching setting lets
analysis continue beyond its time budget up to the selected depth or worker
safety cap. Computer search depth and time budget are selected during setup.
The analysis is informational and does not play moves or change the game.

Move history groups White and Black actions by turn, with the evaluation of the
position after each action. Expand an action's Details to see its recorded
movement, damage, evasion or promotion as applicable. Current-position analysis
is prioritized; earlier pending positions are evaluated in the background when
play continues faster than the worker can finish. Each position can show an
analyzing or unavailable state. During an ongoing game, positions with a live
evade-enabled unit are evaluated; ranged attacks against them use the
probability-weighted hit and evade outcomes. The history is informational:
selecting an earlier position and replay
are not implemented. In computer mode a separate search chooses the AI action.

In the 3D view, Ctrl + left-drag rotates the camera and scrolling over the board
zooms it. Camera buttons provide rotation, tilt, zoom and reset by keyboard or
pointer. At default zoom the camera adjusts its distance during rotation to
fit the coordinate rail. The intended eventual visual direction is 3D-only, with an accessible
interaction and failure path still needed.

The active battlefield is held in memory; reloading opens a fresh default two-player
battle. Rankings are persisted as described above; saving and resuming an
in-progress battle and a broader clicker loop are not implemented.
