import { memo } from 'react';
import type { ActionRecord, Game } from '../game/rpg';
import { ActionArt } from './ActionArt';
import { UnitArt } from './UnitArt';

function Actor({ record }: { record: ActionRecord }) {
  return <span className="log-actor"><UnitArt type={record.actor} color={record.color} /> {record.color} {record.actor}</span>;
}

function ActionEntry({ record }: { record: ActionRecord }) {
  const icon = record.kind === 'enPassant' ? 'melee' : record.kind === 'move' && record.actor === 'knight' ? 'jump' : record.kind;
  const verb = { ranged: 'fires at', melee: 'attacks', enPassant: 'attacks en passant', castle: 'castles', move: 'moves' }[record.kind];
  const promotion = record.events.find(event => event.type === 'promotion')?.unit;
  return <><Actor record={record} /> <ActionArt name={icon} /> {verb} <span className="route">{record.from} &rarr; {record.to}</span>
    {promotion && <> <ActionArt name="promotion" /> <UnitArt {...promotion} /> {promotion.type}</>}</>;
}

function CombatEntry({ record }: { record: ActionRecord }) {
  const target = record.events.find(event => event.type === 'damage' || event.type === 'evade');
  if (!target?.unit) return null;
  const kind = record.kind === 'ranged' ? 'ranged' : 'melee';
  const unit = target.unit;
  return <>
    <Actor record={record} /> <ActionArt name={kind} /> {kind} attack
    <div><UnitArt {...unit} /> {unit.color} {unit.type} on {target.square}</div>
    <div className="combat-result">{target.type === 'evade' ? <span><ActionArt name="evade" /> Evaded</span> : <>
      <span><ActionArt name="hit" /> {target.amount} damage</span>
      <span><ActionArt name="hp" /> {unit.hp}/{unit.maxHp} HP</span>
      {unit.hp === 0 && <span><ActionArt name="defeat" /> Defeated</span>}
    </>}</div>
  </>;
}

export const BattleLogs = memo(function BattleLogs({ history }: { history: Game['history'] }) {
  const combat = history.map((record, index) => ({ record, index }))
    .filter(({ record }) => record.kind === 'ranged' || record.kind === 'melee' || record.kind === 'enPassant');
  return <>
    <section className="battle-card" aria-labelledby="moves-heading"><h2 id="moves-heading"><ActionArt name="history" /> Action history</h2>{!history.length ? <p className="empty-history">Actions will appear here.</p> : <ol className="battle-log" aria-label="Action history">{history.map((record, index) => <li key={index}><ActionEntry record={record} /></li>)}</ol>}</section>
    <section className="battle-card" aria-labelledby="combat-heading"><h2 id="combat-heading"><ActionArt name="hit" /> Combat log</h2>{!combat.length ? <p className="empty-history">Attacks and damage will appear here.</p> : <ol className="battle-log" aria-label="Combat log">{combat.map(({record, index}) => <li key={index} value={index + 1}><CombatEntry record={record} /></li>)}</ol>}</section>
  </>;
});
