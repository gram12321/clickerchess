import { useEffect, useRef, useState } from 'react';
import { defaultSetup, type Setup } from '../game/rpg';
import type { AiOptions, GameMode, HumanColor } from '../game-ui/SetupScreen';
import { NPCS, type MatchResult, type MatchStart } from '../ranking/domain';
import { abandonRankedMatch, beginRankedMatch, finishRankedMatch, loadRanking, type RankingData } from '../ranking/rankingStorage';
import { createPlayer, loadPlayers, signInPlayer, signOutPlayer, type PlayerData } from '../player/playerStorage';
import { AppHeader } from './AppHeader';
import type { AppPage } from './routes';
import { BattlefieldPage } from '../pages/BattlefieldPage';
import { PlayerPage } from '../pages/PlayerPage';
import { RankingPage } from '../pages/RankingPage';
import { SetupPage } from '../pages/SetupPage';
import '../App.css';
import '../animation.css';

type BattleConfig = { setup: Setup; mode: GameMode; humanColor: HumanColor; aiOptions: AiOptions; match?: MatchStart; opponent?: string };
type SaveState = { status: 'idle' | 'saving' | 'saved' | 'error'; message: string };
const messageFor = (error: unknown) => error instanceof Error ? error.message : 'Local game storage is unavailable.';

export function AppRouter() {
  const [page, setPage] = useState<AppPage>('players');
  const [battleKey, setBattleKey] = useState(0);
  const [battle, setBattle] = useState<BattleConfig>({ setup: defaultSetup(), mode: 'two-player', humanColor: 'white', aiOptions: { maxDepth: 3, maxTimeMs: 3000 } });
  const [ranking, setRanking] = useState<RankingData | null>(null);
  const [players, setPlayers] = useState<PlayerData | null>(null);
  const [appError, setAppError] = useState('');
  const [starting, setStarting] = useState(false);
  const [playerBusy, setPlayerBusy] = useState(false);
  const [playersReady, setPlayersReady] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>({ status: 'idle', message: '' });
  const resultRef = useRef<MatchResult | null>(null);
  const savingRef = useRef(false);
  const startingRef = useRef(false);

  useEffect(() => {
    void Promise.all([loadPlayers(), loadRanking()]).then(([playerData, rankingData]) => {
      setPlayers(playerData);
      setRanking(rankingData);
      if (playerData.activePlayerId) setPage('battlefield');
    }).catch(error => setAppError(messageFor(error))).finally(() => setPlayersReady(true));
  }, []);

  const playerName = players?.players.find(player => player.id === players.activePlayerId)?.name;

  async function activatePlayer(action: () => Promise<PlayerData>) {
    if (playerBusy || !playersReady) return;
    setPlayerBusy(true);
    setAppError('');
    try { setPlayers(await action()); setPage('newgame'); }
    catch (error) { setAppError(messageFor(error)); }
    finally { setPlayerBusy(false); }
  }

  async function logout() {
    try { setPlayers(await signOutPlayer()); setPage('players'); }
    catch (error) { setAppError(messageFor(error)); }
  }

  async function start(setup: Setup, mode: GameMode, humanColor: HumanColor, aiOptions: AiOptions, npcId: string) {
    if (startingRef.current) return;
    startingRef.current = true;
    setStarting(true);
    setAppError('');
    try {
      if (battle.match && saveState.status !== 'saved') await abandonRankedMatch(battle.match.id);
      const npc = NPCS.find(item => item.id === npcId);
      if (mode === 'ranked' && !npc) throw new Error('The selected opponent is unavailable.');
      const player = players?.players.find(item => item.id === players.activePlayerId);
      if (mode === 'ranked' && !player) throw new Error('Sign in as a player before starting a ranked match.');
      const match = mode === 'ranked' ? await beginRankedMatch(npcId, humanColor, { id: player!.id, name: player!.name }) : undefined;
      setSaveState({ status: 'idle', message: '' });
      resultRef.current = null;
      setBattle({ setup, mode, humanColor, aiOptions: mode === 'ranked' ? npc!.aiOptions : aiOptions, match, opponent: npc?.name });
      setBattleKey(value => value + 1);
      setPage('battlefield');
    } catch (error) { setAppError(messageFor(error)); }
    finally { startingRef.current = false; setStarting(false); }
  }

  async function saveResult(result: MatchResult) {
    if (!battle.match || savingRef.current) return;
    resultRef.current = result;
    savingRef.current = true;
    setSaveState({ status: 'saving', message: 'Saving ranked result…' });
    try {
      const record = await finishRankedMatch(battle.match.id, result);
      const whiteChange = `${record.whiteDelta >= 0 ? '+' : ''}${record.whiteDelta}`;
      const blackChange = `${record.blackDelta >= 0 ? '+' : ''}${record.blackDelta}`;
      setSaveState({ status: 'saved', message: `Result saved: ${record.white.name} ${whiteChange} (${record.whiteRatingAfter}), ${record.black.name} ${blackChange} (${record.blackRatingAfter}).` });
      try { setRanking(await loadRanking()); } catch (error) { setAppError(messageFor(error)); }
    } catch (error) { setSaveState({ status: 'error', message: `Result not saved: ${messageFor(error)}` }); }
    finally { savingRef.current = false; }
  }

  async function showNewGame() {
    setPage('newgame');
    try { setRanking(await loadRanking()); setAppError(''); } catch (error) { setAppError(messageFor(error)); }
  }

  return <>
    <AppHeader page={page} playerName={playerName} onNavigate={setPage} onNewGame={() => void showNewGame()} onLogout={() => void logout()} />
    <PlayerPage hidden={page !== 'players'} players={players?.players ?? []} busy={playerBusy || !playersReady} loading={!playersReady} error={appError}
      onCreate={name => void activatePlayer(() => createPlayer(name))}
      onSignIn={id => void activatePlayer(() => signInPlayer(id))} />
    <SetupPage hidden={page !== 'newgame'} onStart={start} participants={ranking?.participants ?? null} matches={ranking?.matches ?? []}
      rankingError={appError} starting={starting} playerName={playerName} />
    <BattlefieldPage hidden={page !== 'battlefield'} battleKey={battleKey} setup={battle.setup} mode={battle.mode}
      humanColor={battle.humanColor} aiOptions={battle.aiOptions} match={battle.match} opponent={battle.opponent} saveState={saveState}
      onResult={saveResult} onRetry={() => { if (resultRef.current) void saveResult(resultRef.current); }} />
    <RankingPage hidden={page !== 'ranking'} participants={ranking?.participants ?? null} matches={ranking?.matches ?? []}
      currentPlayerId={players?.activePlayerId} error={appError} />
  </>;
}
