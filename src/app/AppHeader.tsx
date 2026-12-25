import type { AppPage } from './routes';

export function AppHeader({ page, playerName, onNavigate, onNewGame, onLogout }: {
  page: AppPage;
  playerName?: string;
  onNavigate: (page: AppPage) => void;
  onNewGame: () => void;
  onLogout: () => void;
}) {
  const heading = page === 'players' ? 'Choose a player' : page === 'newgame' ? 'New game setup' : page === 'ranking' ? 'Rankings' : page === 'simulation' ? 'Simulation Lab' : page === 'atelier' ? 'Unit Atelier' : 'Chess battlefield';
  return <header className="app-topbar">
    <a className="topbar-brand" href="#battlefield" onClick={event => { event.preventDefault(); onNavigate('battlefield'); }}>ClickerChess</a>
    {page !== 'simulation' && <h1 className="visually-hidden">{heading}</h1>}
    <nav aria-label="Main navigation" className="topbar-nav">
      <button type="button" className="topbar-link" aria-current={page === 'newgame' ? 'page' : undefined} onClick={onNewGame}>New game</button>
      <button type="button" className="topbar-link" aria-current={page === 'battlefield' ? 'page' : undefined} onClick={() => onNavigate('battlefield')}>Battlefield</button>
      <button type="button" className="topbar-link" aria-current={page === 'ranking' ? 'page' : undefined} onClick={() => onNavigate('ranking')}>Ranking</button>
      <button type="button" className="topbar-link" aria-current={page === 'simulation' ? 'page' : undefined} onClick={() => onNavigate('simulation')}>Simulation Lab</button>
      <button type="button" className="topbar-link" aria-current={page === 'atelier' ? 'page' : undefined} onClick={() => onNavigate('atelier')}>Unit Atelier</button>
    </nav>
    <div className="player-session">
      {playerName ? <><span>Player: {playerName}</span><button type="button" className="topbar-link" onClick={onLogout}>Logout</button></>
        : <button type="button" className="topbar-link" onClick={() => onNavigate('players')}>Choose player</button>}
    </div>
  </header>;
}
