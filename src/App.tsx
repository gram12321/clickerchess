import { useState } from 'react';
import { BattleScreen } from './game-ui/BattleScreen';
import { SetupScreen } from './game-ui/SetupScreen';
import type { Setup } from './game/rpg';
import './App.css';
import './animation.css';

type Screen = { kind: 'setup' } | { kind: 'battle'; setup: Setup };

export default function App() {
  const [screen, setScreen] = useState<Screen>({ kind: 'setup' });
  return screen.kind === 'setup'
    ? <SetupScreen onStart={(setup) => setScreen({ kind: 'battle', setup })} />
    : <BattleScreen setup={screen.setup} onNewGame={() => setScreen({ kind: 'setup' })} />;
}
