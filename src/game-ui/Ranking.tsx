import { NPCS, getRecord, type MatchRecord, type Participant } from '../ranking/domain';
import './ranking.css';

type RankingData = { participants: Participant[]; matches: MatchRecord[] };

function recordText(id: string, matches: MatchRecord[]): string {
  const { wins, losses, draws } = getRecord(id, matches);
  return `${wins}–${losses}–${draws}`;
}

/** Controlled selection; the enclosing setup chooses when a game is ranked. */
export function NpcSelection({ participants, matches, selectedId, onSelect }: RankingData & {
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  return <fieldset className="npc-selection">
    <legend>Choose your ranked opponent</legend>
    <p>Ranked matches use the opponent’s search limits and default upgrades for both sides.</p>
    <div className="npc-list">{NPCS.map(npc => {
      const participant = participants.find(candidate => candidate.id === npc.id);
      if (!participant) return null;
      return <label className="npc-option" key={npc.id}>
        <input type="radio" name="ranked-opponent" checked={selectedId === npc.id} onChange={() => onSelect(npc.id)} />
        <span className="npc-option-content">
          <span className="npc-option-title"><strong>{npc.name}</strong><span>{participant.rating} rating</span></span>
          <span>{npc.description}</span>
          <span className="ranking-muted">W–L–D {recordText(npc.id, matches)} · Up to {npc.aiOptions.maxDepth} actions / {npc.aiOptions.maxTimeMs / 1000}s per turn</span>
        </span>
      </label>;
    })}</div>
  </fieldset>;
}

function MatchHistory({ participant, matches }: { participant: Participant; matches: MatchRecord[] }) {
  const history = matches.filter(match => match.white.id === participant.id || match.black.id === participant.id)
    .slice().sort((a, b) => b.completedAt.localeCompare(a.completedAt) || b.id.localeCompare(a.id));
  if (!history.length) return <p className="ranking-muted">No completed ranked matches yet.</p>;
  return <ol className="ranking-history" aria-label={`${participant.name} match history`}>
    {history.map(match => {
      const isWhite = match.white.id === participant.id;
      const opponent = isWhite ? match.black : match.white;
      const result = match.result === 'draw' ? 'Draw' : match.result === (isWhite ? 'white' : 'black') ? 'Win' : 'Loss';
      const delta = isWhite ? match.whiteDelta : match.blackDelta;
      return <li key={match.id}>
        <strong>{result}</strong> vs {opponent.name} <span className="ranking-muted">(opponent rating {opponent.rating} before match)</span>
        <span className="ranking-change">{delta > 0 ? '+' : ''}{delta} rating</span>
        <time dateTime={match.completedAt}>{new Date(match.completedAt).toLocaleDateString()}</time>
      </li>;
    })}
  </ol>;
}

export function RankingBoard({ participants, matches, currentPlayerId }: RankingData & { currentPlayerId?: string | null }) {
  const sorted = participants.filter(participant => participant.kind === 'npc' || matches.some(match => match.white.id === participant.id || match.black.id === participant.id))
    .slice().sort((a, b) => b.rating - a.rating || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  return <section className="ranking-board" aria-labelledby="ranking-heading">
    <h2 id="ranking-heading">Rankings</h2>
    <p className="ranking-muted">Local standings · W–L–D</p>
    <div className="ranking-table-wrap"><table className="ranking-table">
      <thead><tr><th scope="col">Place</th><th scope="col">Player</th><th scope="col">Rating</th><th scope="col">W–L–D</th></tr></thead>
      <tbody>{sorted.map((participant, index) => <tr key={participant.id}>
        <td>{index + 1}</td><th scope="row">{participant.name}{participant.id === currentPlayerId && ' (You)'}</th>
        <td>{participant.rating}</td><td>{recordText(participant.id, matches)}</td>
      </tr>)}</tbody>
    </table></div>
    <h3>Match histories</h3>
    <div className="ranking-histories">{sorted.map(participant => <details className="ranking-person" key={participant.id}>
      <summary>{participant.name}{participant.id === currentPlayerId && ' (You)'} · {recordText(participant.id, matches)}</summary>
      <MatchHistory participant={participant} matches={matches} />
    </details>)}</div>
  </section>;
}
