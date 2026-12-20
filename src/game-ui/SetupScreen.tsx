import { ActionArt } from './ActionArt';
import { UnitArt } from './UnitArt';
import { useState } from 'react';
import { colors } from '../game/pieceTypes';
import { defaultSetup, type Color, type Setup } from '../game/rpg';
import { SETUP_UPGRADES, type UpgradeKey } from '../game/rules';

const upgradeIcons = { bishopRanged: 'ranged', rookRanged: 'ranged', kingEvade: 'evade', knightDoubleDamage: 'hit' } as const;

export type GameMode = 'two-player' | 'computer';
export type HumanColor = 'white' | 'black';
export type AiOptions = { maxDepth: number; maxTimeMs: number };

export function SetupScreen({ onStart }: { onStart: (setup: Setup, mode: GameMode, humanColor: HumanColor, aiOptions: AiOptions) => void }) {
  const [setup, setSetup] = useState<Setup>(defaultSetup);
  const [mode, setMode] = useState<GameMode>('two-player');
  const [humanColor, setHumanColor] = useState<HumanColor>('white');
  const [aiOptions, setAiOptions] = useState<AiOptions>({ maxDepth: 3, maxTimeMs: 3000 });
  function updateUpgrade(color: Color, key: UpgradeKey, checked: boolean) {
    setSetup(previous => ({ ...previous, [color]: { ...previous[color], [key]: checked } }));
  }
  return <main className="app">
    <header className="page-header"><p className="eyebrow">ClickerChess</p><h1>Chess battlefield</h1><p className="subtitle" aria-live="polite">Choose upgrades before the battle</p></header>
    <section className="game-panel setup-panel" aria-labelledby="setup-heading">
      <h2 id="setup-heading"><ActionArt name="ability" /> Battle setup</h2>
      <fieldset className="setup-mode">
        <legend>Opponent</legend>
        <label><input type="radio" name="game-mode" checked={mode === 'two-player'} onChange={() => setMode('two-player')} /> Two players</label>
        <label><input type="radio" name="game-mode" checked={mode === 'computer'} onChange={() => setMode('computer')} /> Play against computer</label>
      </fieldset>
      {mode === 'computer' && <fieldset className="setup-mode">
        <legend>Your side</legend>
        <label><input type="radio" name="human-color" checked={humanColor === 'white'} onChange={() => setHumanColor('white')} /> White</label>
        <label><input type="radio" name="human-color" checked={humanColor === 'black'} onChange={() => setHumanColor('black')} /> Black</label>
      </fieldset>}
      {mode === 'computer' && <fieldset className="setup-mode search-options">
        <legend>Computer search</legend>
        <label>Maximum depth
          <select value={aiOptions.maxDepth} onChange={event => setAiOptions(value => ({ ...value, maxDepth: Number(event.target.value) }))}>
            {[2, 3, 4, 5, 6].map(depth => <option key={depth} value={depth}>{depth} moves</option>)}
          </select>
        </label>
        <label>Time per move
          <select value={aiOptions.maxTimeMs} onChange={event => setAiOptions(value => ({ ...value, maxTimeMs: Number(event.target.value) }))}>
            {[1000, 2000, 3000, 5000, 10000].map(time => <option key={time} value={time}>{time / 1000} seconds</option>)}
          </select>
        </label>
        <p>Search stops at the first limit reached and uses the last completed depth.</p>
      </fieldset>}
      <p className="instructions">Choose upgrades for each side. Upgrades apply to every matching unit. The Queen already has a ranged attack.</p>
      <div className="setup-sides">{colors.map(color => <fieldset key={color}>
        <legend>{color === 'white' ? 'White' : 'Black'} upgrades</legend>
        {SETUP_UPGRADES.map(({ key, piece, label }) => <label key={key}>
          <input type="checkbox" checked={setup[color][key]} onChange={event => updateUpgrade(color, key, event.target.checked)} /> <UnitArt type={piece} color={color} /><span>{label}</span><ActionArt name={upgradeIcons[key]} />
        </label>)}
      </fieldset>)}</div>
      <button className="action-button start-button" type="button" onClick={() => onStart(setup, mode, humanColor, aiOptions)}><ActionArt name="attack" />Start game</button>
    </section>
  </main>;
}

