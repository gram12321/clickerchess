import { ActionArt } from './ActionArt';
import { UnitArt } from './UnitArt';
import { useState } from 'react';
import { defaultSetup, type Color, type Setup } from '../game/rpg';

export function SetupScreen({ onStart }: { onStart: (setup: Setup) => void }) {
  const [setup, setSetup] = useState<Setup>(defaultSetup);
  function updateUpgrade(color: Color, key: 'bishopRanged' | 'rookRanged' | 'kingEvade', checked: boolean) {
    setSetup(previous => ({ ...previous, [color]: { ...previous[color], [key]: checked } }));
  }
  return <main className="app">
    <header className="page-header"><p className="eyebrow">ClickerChess</p><h1>Chess battlefield</h1><p className="subtitle" aria-live="polite">Choose upgrades before the battle</p></header>
    <section className="game-panel setup-panel" aria-labelledby="setup-heading">
      <h2 id="setup-heading"><ActionArt name="ability" /> Battle setup</h2>
      <p className="instructions">Choose upgrades for each side. All upgrades are available, and apply to every matching unit. The Queen already has a ranged attack.</p>
      <div className="setup-sides">{(['white', 'black'] as Color[]).map(color => <fieldset key={color}>
        <legend>{color === 'white' ? 'White' : 'Black'} upgrades</legend>
        <label><input type="checkbox" checked={setup[color].bishopRanged} onChange={event => updateUpgrade(color, 'bishopRanged', event.target.checked)} /> <UnitArt type="bishop" color={color} /><span>Bishop ranged attack</span><ActionArt name="ranged" /></label>
        <label><input type="checkbox" checked={setup[color].rookRanged} onChange={event => updateUpgrade(color, 'rookRanged', event.target.checked)} /> <UnitArt type="rook" color={color} /><span>Rook ranged attack</span><ActionArt name="ranged" /></label>
        <label><input type="checkbox" checked={setup[color].kingEvade} onChange={event => updateUpgrade(color, 'kingEvade', event.target.checked)} /> <UnitArt type="king" color={color} /><span>King ranged evade (10%)</span><ActionArt name="evade" /></label>
      </fieldset>)}</div>
      <button className="action-button start-button" type="button" onClick={() => onStart(setup)}><ActionArt name="attack" />Start game</button>
    </section>
  </main>;
}
