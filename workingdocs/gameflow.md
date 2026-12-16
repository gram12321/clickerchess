# ClickerChess gameflow

The app starts a local two-sided game in the standard position, viewed from
White's side. Drag a piece to a highlighted legal destination, or select a
piece and click its destination; players alternate turns. The board also
supports arrow-key navigation and Enter or Space to select. A pawn reaching the
last rank offers a choice of promotion piece.

Legal moves and standard algebraic notation are provided by chess.js, including
castling, en passant, promotion, check, checkmate, and stalemate. The move panel
lists numbered White and Black moves and can start a new game. Current-position
threefold repetition and fifty-move draws can be claimed; fivefold repetition,
the seventy-five-move rule, and detected insufficient material end the game.
Claims based on an intended future move are not supported, and the library's
insufficient-material detection does not cover every possible dead position.

The game is held in memory; reloading the page starts a new game. No opponent,
save system, or broader clicker loop is implemented.
