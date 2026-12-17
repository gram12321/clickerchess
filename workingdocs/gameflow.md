# ClickerChess gameflow

The browser app begins with setup for a local, two-sided game. Each side can
independently enable Bishop ranged attacks, Rook ranged attacks, and the King's
10% ranged-evade ability. Choices apply to all matching units for that side,
including promoted units, and are reset when starting a new setup. The game
starts in the normal chess position with White to act. There is no separate
standard-chess mode.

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
squares away, with either side's units blocking the line. Ranged attacks deal
1 damage instead of class damage, consume a turn and leave the attacker in place.
An upgraded King has a passive 10% chance to evade a ranged attack; evasion
still consumes the attacker's turn. A King defeated by either attack ends the
game. Check, checkmate and self-check restrictions are not enforced.

Castling retains starting-position, unmoved-piece and empty-path requirements,
without attacked-square restrictions. En passant is available on the immediate
reply to a two-square pawn move; a lethal attack moves the attacking Pawn to
the usual destination, while a surviving defender leaves both Pawns in place.
Promotion occurs when a Pawn actually reaches the last rank, to a chosen Queen,
Rook, Bishop or Knight at full starting HP with that side's setup upgrades.
Threefold repetition of the RPG position or no legal action ends in a draw.
A no-progress draw rule is deferred.

The 3D battlefield allows selecting a character and clicking a highlighted
square, or dragging to one. Auto targeting chooses a ranged attack when legal
for the target; otherwise it selects a legal move or melee attack. Move / melee
and Ranged controls override that preference, and Auto is restored after an
action. The pointer indicates selection, movement, melee, ranged attacks or
camera manipulation as appropriate. Numbered, camera-facing health bars show
units' current and maximum HP.

Separate cards beside the battlefield provide controls, selected-unit details,
an action history and a combat log with damage and evasion results. Placeholder
combat animation includes attack motions, ranged projectiles, hit and evade
reactions, defeated units falling, and movement into the square after a melee
victory. The 2D board offers click selection and keyboard navigation with arrow
keys, Enter and Space; it displays unit HP and shares the same state and actions.
It remains available when 3D cannot initialize.

In the 3D view, Ctrl + left-drag rotates the camera and scrolling over the board
zooms it. Camera buttons provide rotation, tilt, zoom and reset by keyboard or
pointer. Models and animations are prototypes; reduced-motion preferences are
supported. The intended eventual visual direction is 3D-only, with an accessible
interaction and failure path still needed.

The game is held in memory; reloading returns to setup. No AI opponent, save
system, persistent progression or broader clicker loop is implemented.
