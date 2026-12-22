import { SetupScreen } from '../game-ui/SetupScreen';
import type { AiOptions, GameMode, HumanColor } from '../app/battleConfig';
import type { Setup } from '../game/rpg';
import type { MatchRecord, Participant } from '../ranking/domain';

export function SetupPage({ hidden, onStart, participants, matches, rankingError, starting, playerName }: {
  hidden: boolean;
  onStart: (setup: Setup, mode: GameMode, humanColor: HumanColor, aiOptions: AiOptions, npcId: string) => void;
  participants: Participant[] | null;
  matches: MatchRecord[];
  rankingError: string;
  starting: boolean;
  playerName?: string;
}) {
  return <div hidden={hidden} className="routed-page">
    <SetupScreen onStart={onStart} participants={participants} matches={matches} rankingError={rankingError} starting={starting} playerName={playerName} />
  </div>;
}
