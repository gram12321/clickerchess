import { HUMAN_ID } from '../ranking/domain';
import { readGameData, readLegacyRankingData, updateGameData } from '../storage/indexedDb';

export type PlayerProfile = { id: string; name: string };
export type PlayerData = { version: 1; players: PlayerProfile[]; activePlayerId: string | null };

const PLAYER_KEY = 'players';
const LEGACY_RANKING_KEY = 'ranking';

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function isText(value: unknown): value is string { return typeof value === 'string' && value.length > 0; }

function validatePlayers(value: unknown): PlayerData {
  if (!isObject(value) || value.version !== 1 || !Array.isArray(value.players)
    || (value.activePlayerId !== null && !isText(value.activePlayerId))) {
    throw new Error('Saved player data is invalid or from an unsupported version. Existing data was not changed.');
  }
  const ids = new Set<string>();
  for (const player of value.players) {
    if (!isObject(player) || !isText(player.id) || !isText(player.name) || player.name.trim() !== player.name || ids.has(player.id)) {
      throw new Error('Saved players are invalid. Existing data was not changed.');
    }
    ids.add(player.id);
  }
  if (value.activePlayerId !== null && !ids.has(value.activePlayerId)) {
    throw new Error('The saved active player is unavailable. Existing data was not changed.');
  }
  return value as PlayerData;
}

function legacyPlayers(previousRanking: unknown, oldRanking: unknown): PlayerData {
  if (isObject(previousRanking) && previousRanking.version === 2 && Array.isArray(previousRanking.players)) {
    return validatePlayers({ version: 1, players: previousRanking.players, activePlayerId: previousRanking.activePlayerId ?? null });
  }
  if (isObject(oldRanking) && oldRanking.version === 1 && Array.isArray(oldRanking.participants) && Array.isArray(oldRanking.matches)) {
    const human = oldRanking.participants.find(participant => isObject(participant) && participant.id === HUMAN_ID && isText(participant.name));
    const hasCompletedRankedMatch = oldRanking.matches.some(match => isObject(match)
      && ((isObject(match.white) && match.white.id === HUMAN_ID) || (isObject(match.black) && match.black.id === HUMAN_ID)));
    if (human && hasCompletedRankedMatch) {
      const player = human as { id: string; name: string };
      return { version: 1, players: [{ id: player.id, name: player.name.trim() }], activePlayerId: player.id };
    }
  }
  return { version: 1, players: [], activePlayerId: null };
}

async function updatePlayers<T>(update: (players: PlayerData) => { players: PlayerData; result: T }): Promise<T> {
  const [previousRanking, oldRanking] = await Promise.all([
    readGameData<unknown>(LEGACY_RANKING_KEY),
    readLegacyRankingData(),
  ]);
  return updateGameData<unknown, T>(PLAYER_KEY, current => {
    const players = current === undefined ? legacyPlayers(previousRanking, oldRanking) : validatePlayers(current);
    const next = update(players);
    return { value: next.players, result: next.result };
  });
}

export function loadPlayers(): Promise<PlayerData> {
  return updatePlayers(players => ({ players, result: players }));
}

export function createPlayer(name: string): Promise<PlayerData> {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 40) return Promise.reject(new Error('Enter a player name between 1 and 40 characters.'));
  return updatePlayers(players => {
    const player = { id: crypto.randomUUID(), name: trimmed };
    const next = { ...players, players: [...players.players, player], activePlayerId: player.id };
    return { players: next, result: next };
  });
}

export function signInPlayer(playerId: string): Promise<PlayerData> {
  return updatePlayers(players => {
    if (!players.players.some(player => player.id === playerId)) throw new Error('That player is no longer available.');
    const next = { ...players, activePlayerId: playerId };
    return { players: next, result: next };
  });
}

export function signOutPlayer(): Promise<PlayerData> {
  return updatePlayers(players => {
    const next = { ...players, activePlayerId: null };
    return { players: next, result: next };
  });
}
