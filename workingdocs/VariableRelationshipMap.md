# ClickerChess variable relationship map

| Area | Source state or input | Derived/changed state | Trigger or dependency |
| --- | --- | --- | --- |
| Setup | Per-side Bishop and Rook ranged and King evade selections | Initial unit abilities; promoted unit abilities | Start game or promotion |
| RPG rules | Board, unit HP and abilities, turn, special-move history and position counts | Legal actions, events, new board, turn and outcome | Valid move, melee, ranged attack or special action |
| Board interaction | Selected square, action mode and legal actions | Highlighted destinations and promotion choices | Player selection and action mode |
| Presentation | Match state and action events | 3D models, 2D board, unit details and battle log | Selection or completed action |
| Match outcome | King defeat, RPG position repetition, legal actions | Win or draw status | Completed action |

See [gameflow.md](gameflow.md) for player-facing behavior and limitations.
