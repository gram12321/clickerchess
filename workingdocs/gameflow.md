# ClickerChess gameflow

The app starts a local two-sided game in the standard position, viewed from
White's side. The experimental 3D battlefield presents stylized character
miniatures; drag a character to a legal destination, or select a character and
click a highlighted destination marker. The markers remain visible when a
figure overlaps a destination. Open the 2D board and keyboard controls for
drag-and-drop or selection by click, arrow-key navigation, and Enter or Space.
Both views use the same game state. A pawn reaching the last rank offers a choice
of promotion piece.

In the 3D view, Ctrl + left-drag rotates the camera and scrolling over the board
zooms it. Camera buttons provide rotation, tilt, zoom, and reset by keyboard or
pointer without changing the chess position.

The battlefield animates movement and captures, including the rook in castling
and the captured pawn in en passant. Pawn guards breathe at rest and march using
an articulated rig; they turn toward diagonal movement and face forward on
arrival. Captures use a simple fall/fade effect, not choreographed combat.
Reduced-motion preferences suppress scene animation. The pawn guards are
procedurally modeled and textured; other roles and the courtyard remain
stylized prototype assets, not final production art. If WebGL initialization
fails, the expandable 2D board remains available.

Legal moves and standard algebraic notation are provided by chess.js, including
castling, en passant, promotion, check, checkmate, and stalemate. The move panel
lists numbered White and Black moves and can start a new game. Current-position
threefold repetition and fifty-move draws can be claimed; fivefold repetition,
the seventy-five-move rule, and detected insufficient material end the game.
Claims based on an intended future move are not supported, and the library's
insufficient-material detection does not cover every possible dead position.

The game is held in memory; reloading the page starts a new game. No opponent,
save system, or broader clicker loop is implemented.
