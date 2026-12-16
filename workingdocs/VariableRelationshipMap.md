# ClickerChess variable relationship map

| Area | Source state or input | Derived/changed state | Trigger or dependency |
| --- | --- | --- | --- |
| Chess game | Position, move history, and repetition counts | Board, turn, legal moves, status, and draw claims | A legal move or draw claim through the chess.js adapter |
| Board interaction | Selected square and legal moves | Highlighted destinations and promotion choices | Player selection |
| Move log | Move history | Numbered White/Black notation rows | A completed move |

See [gameflow.md](gameflow.md) for player-facing behavior and limitations.
