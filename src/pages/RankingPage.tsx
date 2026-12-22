import { RankingBoard } from '../game-ui/Ranking';
import type { MatchRecord, Participant } from '../ranking/domain';

export function RankingPage({ hidden, participants, matches, currentPlayerId, error }: {
  hidden: boolean;
  participants: Participant[] | null;
  matches: MatchRecord[];
  currentPlayerId?: string | null;
  error: string;
}) {
  return <div hidden={hidden} className="routed-page">
    <main className="app ranking-page">{participants
      ? <RankingBoard participants={participants} matches={matches} currentPlayerId={currentPlayerId} />
      : <p role="status">{error || 'Loading rankings…'}</p>}</main>
  </div>;
}
