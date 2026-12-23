import { BattleScreen } from '../game-ui/BattleScreen';
import type { AiOptions, GameMode, HumanColor } from '../app/battleConfig';
import type { MatchResult, MatchStart } from '../ranking/domain';
import type { Setup } from '../game/rpg';

export function BattlefieldPage({ hidden, battleKey, setup, mode, humanColor, aiOptions, match, opponent, saveState, onResult, onRetry }: {
  hidden: boolean;
  battleKey: number;
  setup: Setup;
  mode: GameMode;
  humanColor: HumanColor;
  aiOptions: AiOptions;
  match?: MatchStart;
  opponent?: string;
  saveState: { status: 'idle' | 'saving' | 'saved' | 'error'; message: string };
  onResult: (result: MatchResult) => void;
  onRetry: () => void;
}) {
  return <div hidden={hidden} className="routed-page">
    <BattleScreen key={battleKey} setup={setup} versusAI={mode !== 'two-player'} humanColor={humanColor} aiOptions={aiOptions}
      ranked={match && opponent ? { opponent } : undefined} active={!hidden} onResult={onResult} saveState={saveState} onRetry={onRetry} />
  </div>;
}
