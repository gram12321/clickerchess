import { PlayerScreen } from '../game-ui/PlayerScreen';
import type { PlayerProfile } from '../player/playerStorage';

export function PlayerPage({ hidden, players, busy, loading, error, onCreate, onSignIn }: {
  hidden: boolean;
  players: PlayerProfile[];
  busy: boolean;
  loading: boolean;
  error: string;
  onCreate: (name: string) => void;
  onSignIn: (id: string) => void;
}) {
  return <div hidden={hidden} className="routed-page">
    <PlayerScreen players={players} busy={busy} loading={loading} error={error} onCreate={onCreate} onSignIn={onSignIn} />
  </div>;
}
