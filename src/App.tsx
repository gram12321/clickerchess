import { useState } from 'react';
import { BattleScreen } from './game-ui/BattleScreen';
import { SetupScreen, type GameMode, type HumanColor } from './game-ui/SetupScreen';
import type { Setup } from './game/rpg';
import './App.css';
import './animation.css';

type Screen = { kind: 'setup' } | { kind: 'battle'; setup: Setup; mode: GameMode; humanColor: HumanColor };

export default function App() {
  const [screen, setScreen] = useState<Screen>({ kind: 'setup' });
  return screen.kind === 'setup'
    ? <SetupScreen onStart={(setup, mode, humanColor) => setScreen({ kind: 'battle', setup, mode, humanColor })} />
    : <BattleScreen setup={screen.setup} versusAI={screen.mode === 'computer'} humanColor={screen.humanColor} onNewGame={() => setScreen({ kind: 'setup' })} />;
}
