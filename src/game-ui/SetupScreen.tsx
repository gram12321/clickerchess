import { ActionArt } from './ActionArt';
import { UnitArt } from './UnitArt';
import { useState } from 'react';
import { colors, type PieceType } from '../game/pieceTypes';
import { defaultSetup, type Color, type Setup } from '../game/rpg';
import { SETUP_UPGRADES, PIECE_STATS, RANGED_DAMAGE, RANGED_RANGE, MAX_STAT, STAT_STEP, formatStat, type UpgradeKey } from '../game/rules';
import './statUpgrades.css';
import { NpcSelection } from './Ranking';
import { NPCS, type Participant, type MatchRecord } from '../ranking/domain';

const pieceTypes: PieceType[] = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
type StatKey = 'hp' | 'melee' | 'ranged' | 'range';
const statLabels: Record<StatKey, string> = { hp: 'Max HP', melee: 'Melee damage', ranged: 'Ranged damage', range: 'Range' };

const upgradeIcons = { bishopRanged: 'ranged', rookRanged: 'ranged', kingEvade: 'evade', knightDoubleDamage: 'hit' } as const;

export type GameMode = 'two-player' | 'computer' | 'ranked';
export type HumanColor = 'white' | 'black';
export type AiOptions = { maxDepth: number; maxTimeMs: number };

type AiDifficulty = 'easy' | 'medium' | 'hard' | 'custom';
const AI_DIFFICULTIES: Record<Exclude<AiDifficulty, 'custom'>, { label: string; description: string; options: AiOptions }> = {
  easy: { label: 'Easy', description: 'Search up to 2 moves · 1 second per turn', options: { maxDepth: 2, maxTimeMs: 1000 } },
  medium: { label: 'Medium', description: 'Search up to 3 moves · 3 seconds per turn', options: { maxDepth: 3, maxTimeMs: 3000 } },
  hard: { label: 'Hard', description: 'Search up to 5 moves · 5 seconds per turn', options: { maxDepth: 5, maxTimeMs: 5000 } },
};

export function SetupScreen({ onStart, participants, matches, rankingError, starting, playerName }: { onStart: (setup: Setup, mode: GameMode, humanColor: HumanColor, aiOptions: AiOptions, npcId: string) => void; participants: Participant[] | null; matches: MatchRecord[]; rankingError: string; starting: boolean; playerName?: string }) {
  const [setup, setSetup] = useState<Setup>(defaultSetup);
  const [mode, setMode] = useState<GameMode>('two-player');
  const [humanColor, setHumanColor] = useState<HumanColor>('white');
  const [npcId, setNpcId] = useState(NPCS[0].id);
  const [difficulty, setDifficulty] = useState<AiDifficulty>('medium');
  const [aiOptions, setAiOptions] = useState<AiOptions>(AI_DIFFICULTIES.medium.options);
  function updateUpgrade(color: Color, key: UpgradeKey, checked: boolean) {
    setSetup(previous => ({ ...previous, [color]: { ...previous[color], [key]: checked } }));
  }
  function updateStat(color: Color, piece: PieceType, key: StatKey, raw: string, maximum: number) {
    const parsed = Number(raw);
    if (!Number.isSafeInteger(parsed)) return;
    const value = Math.max(0, Math.min(maximum, parsed));
    setSetup(previous => ({ ...previous, [color]: { ...previous[color], stats: {
      ...previous[color].stats, [piece]: { ...previous[color].stats[piece], [key]: value },
    } } }));
  }
  return <main className="app">
    <section className="game-panel setup-panel" aria-labelledby="setup-heading">
      <h2 id="setup-heading"><ActionArt name="ability" /> Battle setup</h2>
      <fieldset className="setup-mode">
        <legend>Opponent</legend>
        <label><input type="radio" name="game-mode" checked={mode === 'two-player'} onChange={() => setMode('two-player')} /> Two players</label>
        <label><input type="radio" name="game-mode" checked={mode === 'computer'} onChange={() => setMode('computer')} /> Play against computer</label>
        <label><input type="radio" name="game-mode" checked={mode === 'ranked'} disabled={!playerName} onChange={() => setMode('ranked')} /> Ranked NPC</label>
      </fieldset>
      {!playerName && <p className="instructions">Sign in or create a player from the top bar to unlock ranked matches.</p>}
      {mode !== 'two-player' && <fieldset className="setup-mode">
        <legend>Your side</legend>
        <label><input type="radio" name="human-color" checked={humanColor === 'white'} onChange={() => setHumanColor('white')} /> White</label>
        <label><input type="radio" name="human-color" checked={humanColor === 'black'} onChange={() => setHumanColor('black')} /> Black</label>
      </fieldset>}
      {mode === 'ranked' && <>
        <p className="instructions">Ranked matches use the selected opponent's search settings and default upgrades for both sides.</p>
        {participants ? <NpcSelection participants={participants} matches={matches} selectedId={npcId} onSelect={setNpcId} /> : <p role="status">{rankingError || 'Loading rankings…'}</p>}
      </>}
      {mode === 'computer' && <section className="ai-difficulty" aria-labelledby="ai-difficulty-heading">
        <h3 id="ai-difficulty-heading">AI difficulty</h3>
        <div className="difficulty-options" role="group" aria-label="AI difficulty">
          {(Object.keys(AI_DIFFICULTIES) as Array<Exclude<AiDifficulty, 'custom'>>).map(level => {
            const option = AI_DIFFICULTIES[level];
            return <button className="action-button difficulty-option" type="button" key={level} aria-pressed={difficulty === level}
              onClick={() => { setDifficulty(level); setAiOptions(option.options); }}>
              <strong>{option.label}</strong><span>{option.description}</span>
            </button>;
          })}
        </div>
        {difficulty === 'custom' && <p className="custom-difficulty-note">Custom search limits</p>}
        <details className="advanced-ai-settings">
          <summary>Advanced settings</summary>
          <fieldset className="setup-mode search-options">
            <legend>Computer search limits</legend>
            <label>Maximum depth
              <select value={aiOptions.maxDepth} onChange={event => { setDifficulty('custom'); setAiOptions(value => ({ ...value, maxDepth: Number(event.target.value) })); }}>
                {[2, 3, 4, 5, 6].map(depth => <option key={depth} value={depth}>{depth} moves</option>)}
              </select>
            </label>
            <label>Time per move
              <select value={aiOptions.maxTimeMs} onChange={event => { setDifficulty('custom'); setAiOptions(value => ({ ...value, maxTimeMs: Number(event.target.value) })); }}>
                {[1000, 2000, 3000, 5000, 10000].map(time => <option key={time} value={time}>{time / 1000} seconds</option>)}
              </select>
            </label>
            <p>Search stops at the first limit reached and uses the last completed depth.</p>
          </fieldset>
        </details>
      </section>}
      {mode !== 'ranked' && <><p className="instructions">Choose upgrades for each side. Upgrades apply to every matching unit. The Queen already has a ranged attack.</p>
      <div className="setup-sides">{colors.map(color => <fieldset key={color}>
        <legend>{color === 'white' ? 'White' : 'Black'} upgrades</legend>
        {SETUP_UPGRADES.map(({ key, piece, label }) => <label key={key}>
          <input type="checkbox" checked={setup[color][key]} onChange={event => updateUpgrade(color, key, event.target.checked)} /> <UnitArt type={piece} color={color} /><span>{label}</span><ActionArt name={upgradeIcons[key]} />
        </label>)}
        <div className="stat-upgrades">
          <h3>Unit stat upgrades</h3>
          <p>Levels add 0.1 HP or damage, or one square of range. HP and damage are capped at 99.</p>
          {pieceTypes.map(piece => {
            const rangedEnabled = piece === 'queen' || (piece === 'bishop' && setup[color].bishopRanged) || (piece === 'rook' && setup[color].rookRanged);
            const stats = setup[color].stats[piece];
            return <details key={piece} className="stat-piece">
              <summary><UnitArt type={piece} color={color} /> {piece}</summary>
              {(['hp', 'melee', ...(piece === 'queen' || piece === 'bishop' || piece === 'rook' ? ['ranged', 'range'] : [])] as StatKey[]).map(key => {
                const base = key === 'hp' ? PIECE_STATS[piece].maxHp : key === 'melee' ? PIECE_STATS[piece].damage : RANGED_DAMAGE;
                const maximum = key === 'range' ? Number.MAX_SAFE_INTEGER - RANGED_RANGE : Math.floor((MAX_STAT - base) / STAT_STEP);
                const effective = key === 'range' ? `${RANGED_RANGE + stats.range} squares` : formatStat(base + stats[key] * STAT_STEP);
                return <label key={key}>
                  <span>{statLabels[key]} level <span className="stat-effective">({effective})</span></span>
                  <input aria-label={`${color} ${piece} ${statLabels[key]} upgrade level`} type="number" min="0" max={maximum} step="1" value={stats[key]}
                    disabled={(key === 'ranged' || key === 'range') && !rangedEnabled}
                    onChange={event => updateStat(color, piece, key, event.target.value, maximum)} />
                </label>;
              })}
              {!rangedEnabled && (piece === 'bishop' || piece === 'rook') && <p>Enable the ranged ability to adjust ranged upgrades. Existing levels are retained.</p>}
            </details>;
          })}
        </div>
      </fieldset>)}</div></>}
      {rankingError && participants && <p role="alert">{rankingError}</p>}
      <button className="action-button start-button" type="button" disabled={starting || (mode === 'ranked' && (!participants || !playerName))} onClick={() => onStart(mode === 'ranked' ? defaultSetup() : setup, mode, humanColor, aiOptions, npcId)}><ActionArt name="attack" />{starting ? 'Starting…' : 'Start game'}</button>
    </section>
  </main>;
}

