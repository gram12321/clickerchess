import { useState } from 'react';
import type { PlayerProfile } from '../player/playerStorage';
import './player.css';

export function PlayerScreen({ players, busy, loading, error, onCreate, onSignIn }: {
  players: PlayerProfile[];
  busy: boolean;
  loading: boolean;
  error: string;
  onCreate: (name: string) => void;
  onSignIn: (id: string) => void;
}) {
  const [name, setName] = useState('');
  return <main className="app player-page">
    <section className="game-panel player-panel" aria-labelledby="player-heading">
      <h2 id="player-heading">Choose a player</h2>
      <p className="instructions">Players are saved in this browser. Sign in with a saved name or create a new player to play ranked matches.</p>
      {loading && <p role="status">Loading saved players…</p>}
      {players.length > 0 && <fieldset className="saved-players">
        <legend>Previously created players</legend>
        {players.map(player => <button className="action-button" type="button" key={player.id} disabled={busy} onClick={() => onSignIn(player.id)}>
          Sign in as {player.name}
        </button>)}
      </fieldset>}
      <form className="create-player" onSubmit={event => { event.preventDefault(); onCreate(name); }}>
        <label htmlFor="player-name">Create a new player</label>
        <input id="player-name" name="player-name" autoComplete="off" maxLength={40} value={name} onChange={event => setName(event.target.value)} />
        <button className="action-button" type="submit" disabled={busy || !name.trim()}>{loading ? 'Loading…' : busy ? 'Saving…' : 'Create player'}</button>
      </form>
      {error && <p role="alert">{error}</p>}
    </section>
  </main>;
}
