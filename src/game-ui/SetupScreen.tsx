import { ActionArt } from './ActionArt';
import { UnitArt } from './UnitArt';
import { useState } from 'react';
import { colors } from '../game/pieceTypes';
import { defaultSetup, EVADE_CHANCE, type Color, type Setup } from '../game/rpg';

const upgrades = [
  { key: 'bishopRanged', piece: 'bishop', label: 'Bishop ranged attack', icon: 'ranged' },
  { key: 'rookRanged', piece: 'rook', label: 'Rook ranged attack', icon: 'ranged' },
  { key: 'kingEvade', piece: 'king', label: `King ranged evade (${EVADE_CHANCE * 100}%)`, icon: 'evade' },
] as const;

export function SetupScreen({ onStart }: { onStart: (setup: Setup) => void }) {
  const [setup, setSetup] = useState<Setup>(defaultSetup);
  function updateUpgrade(color: Color, key: keyof Setup[Color], checked: boolean) {
    setSetup(previous => ({ ...previous, [color]: { ...previous[color], [key]: checked } }));
  }
  return <main className="app">
    <header className="page-header"><p className="eyebrow">ClickerChess</p><h1>Chess battlefield</h1><p className="subtitle" aria-live="polite">Choose upgrades before the battle</p></header>
    <section className="game-panel setup-panel" aria-labelledby="setup-heading">
      <h2 id="setup-heading"><ActionArt name="ability" /> Battle setup</h2>
      <p className="instructions">Choose upgrades for each side. All upgrades are available, and apply to every matching unit. The Queen already has a ranged attack.</p>
      <div className="setup-sides">{colors.map(color => <fieldset key={color}>
        <legend>{color === 'white' ? 'White' : 'Black'} upgrades</legend>
        {upgrades.map(({ key, piece, label, icon }) => <label key={key}>
          <input type="checkbox" checked={setup[color][key]} onChange={event => updateUpgrade(color, key, event.target.checked)} /> <UnitArt type={piece} color={color} /><span>{label}</span><ActionArt name={icon} />
        </label>)}
      </fieldset>)}</div>
      <button className="action-button start-button" type="button" onClick={() => onStart(setup)}><ActionArt name="attack" />Start game</button>
    </section>
  </main>;
}
