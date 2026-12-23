# ClickerChess context

This glossary contains only terms needed to discuss the current project
direction. Add implementation-specific vocabulary when it appears in the
product or code.

| Term | Meaning |
|---|---|
| ClickerChess | The project name. A chess-first RPG game is implemented; longer-term progression remains open. |
| Local-only persistence | Data is kept on the player's device/browser in IndexedDB for the current direction; active battles remain in memory. |
| Renderer | The technology responsible for drawing the game. A 2D or 3D approach is still open. |
| Centipawn | An evaluation unit: 100 centipawns is the heuristic value assigned to a full-health pawn. A displayed score of +1.0 corresponds to +100 centipawns at display precision and favors White. It is not a win probability. |
| Candidate | An option under consideration, not an approved dependency or architecture decision. |
| Implemented behavior | Behavior verified in the current application code; see [gameflow.md](gameflow.md). |

For product direction and decision status, see [design.md](design.md).
For current project facts, see [PROJECT_INFO.md](PROJECT_INFO.md).
