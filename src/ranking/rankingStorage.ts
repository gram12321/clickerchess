import { createMatchRecord, HUMAN_ID, initialParticipants, NPCS, type MatchRecord, type MatchStart, type Participant, type ParticipantSnapshot } from './domain';
import { readLegacyRankingData, updateGameData } from '../storage/indexedDb';
/** Local standings, match history and active ranked match data. */
export type RankingData = {
  version: 2;
  participants: Participant[];
  matches: MatchRecord[];
  active?: MatchStart;
};

const PROFILE_KEY = 'ranking';
const LOCK_NAME = 'clickerchess-ranked-match';
let ownedMatch: { id: string; release: () => Promise<void> } | undefined;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function isText(value: unknown): value is string { return typeof value === 'string' && value.length > 0; }
function isRating(value: unknown): value is number { return Number.isSafeInteger(value); }
function isSnapshot(value: unknown): boolean {
  return isObject(value) && isText(value.id) && isText(value.name) && isRating(value.rating);
}
function isStart(value: unknown): boolean {
  return isObject(value) && isText(value.id) && isSnapshot(value.white) && isSnapshot(value.black)
    && (value.white as { id: string }).id !== (value.black as { id: string }).id;
}
function isMatch(value: unknown, participantIds: Set<string>, matchIds: Set<string>): value is MatchRecord {
  if (!isObject(value) || !isStart(value) || (value.result !== 'white' && value.result !== 'black' && value.result !== 'draw')
    || !isText(value.completedAt) || !isRating(value.whiteDelta) || !isRating(value.blackDelta)
    || !isRating(value.whiteRatingAfter) || !isRating(value.blackRatingAfter)
    || value.whiteDelta !== -value.blackDelta
    || value.whiteRatingAfter !== (value.white as { rating: number }).rating + value.whiteDelta
    || value.blackRatingAfter !== (value.black as { rating: number }).rating + value.blackDelta
    || !participantIds.has((value.white as { id: string }).id) || !participantIds.has((value.black as { id: string }).id)
    || matchIds.has(value.id as string)) return false;
  matchIds.add(value.id as string);
  return true;
}

function validateProfile(value: unknown): RankingData {
  if (!isObject(value) || value.version !== 2 || !Array.isArray(value.participants)
    || !Array.isArray(value.matches) || (value.active !== undefined && !isStart(value.active))) {
    throw new Error('Game data is invalid or from an unsupported version. Existing data was not changed.');
  }
  const participantIds = new Set<string>();
  for (const participant of value.participants) {
    if (!isObject(participant) || !isText(participant.id) || !isText(participant.name)
      || (participant.kind !== 'human' && participant.kind !== 'npc') || !isRating(participant.rating) || participantIds.has(participant.id)
      || (NPCS.some(npc => npc.id === participant.id) && participant.kind !== 'npc')) {
      throw new Error('Ranking participants are invalid. Existing data was not changed.');
    }
    participantIds.add(participant.id);
  }
  if (NPCS.some(npc => !participantIds.has(npc.id))) throw new Error('Ranking opponents are unavailable. Existing data was not changed.');
  const matchIds = new Set<string>();
  if (value.matches.some(match => !isMatch(match, participantIds, matchIds))) {
    throw new Error('Ranking match history is invalid. Existing data was not changed.');
  }
  if (value.active !== undefined) {
    const active = value.active as MatchStart;
    const hasHuman = NPCS.some(npc => npc.id === active.white.id) !== NPCS.some(npc => npc.id === active.black.id);
    const hasNpc = NPCS.some(npc => npc.id === active.white.id || npc.id === active.black.id);
    if (matchIds.has(active.id) || !hasHuman || !hasNpc) throw new Error('The active ranking match is invalid. Existing data was not changed.');
  }
  return value as RankingData;
}

function defaultProfile(): RankingData {
  return { version: 2, participants: initialParticipants().filter(item => item.kind === 'npc'), matches: [] };
}

/** Preserve historical anonymous-player results when importing the previous ranking database. */
function migrateLegacy(value: unknown): RankingData {
  if (!isObject(value) || value.version !== 1 || !Array.isArray(value.participants) || !Array.isArray(value.matches)) return defaultProfile();
  const legacyParticipants = value.participants.filter((item): item is Participant => isObject(item)
    && isText(item.id) && isText(item.name) && isRating(item.rating) && (item.kind === 'human' || item.kind === 'npc'));
  const oldMatches = value.matches.filter((match): match is MatchRecord => isObject(match) && isStart(match)
    && (match.result === 'white' || match.result === 'black' || match.result === 'draw') && isText(match.completedAt)
    && isRating(match.whiteDelta) && isRating(match.blackDelta) && isRating(match.whiteRatingAfter) && isRating(match.blackRatingAfter));
  const hasLegacyHumanHistory = oldMatches.some(match => match.white.id === HUMAN_ID || match.black.id === HUMAN_ID);
  const participants = legacyParticipants.filter(item => item.kind === 'npc' || (hasLegacyHumanHistory && item.id === HUMAN_ID));
  for (const seed of NPCS) if (!participants.some(item => item.id === seed.id)) {
    participants.push({ id: seed.id, kind: 'npc', name: seed.name, rating: seed.initialRating });
  }
  const retainedIds = new Set(participants.map(item => item.id));
  const matches = oldMatches.filter(match => retainedIds.has(match.white.id) && retainedIds.has(match.black.id));
  return {
    version: 2,
    participants,
    matches,
  };
}

async function updateProfile<T>(update: (profile: RankingData) => { profile: RankingData; result: T }): Promise<T> {
  const legacy = await readLegacyRankingData();
  return updateGameData<unknown, T>(PROFILE_KEY, current => {
    const profile = current === undefined ? migrateLegacy(legacy) : validateProfile(current);
    const next = update(profile);
    return { value: next.profile, result: next.result };
  });
}

export function loadRanking(): Promise<RankingData> {
  return updateProfile(profile => ({ profile, result: profile }));
}

/** The browser releases this lock when its tab closes or reloads. */
function acquireMatchLock(): Promise<() => Promise<void>> {
  if (!navigator.locks) return Promise.reject(new Error('Ranked play requires browser lock support to protect match records across tabs.'));
  return new Promise((resolve, reject) => {
    let obtained = false;
    const finished = navigator.locks.request(LOCK_NAME, { ifAvailable: true }, lock => {
      if (!lock) { reject(new Error('A ranked match is already active in another tab.')); return; }
      obtained = true;
      return new Promise<void>(release => resolve(async () => { release(); await finished; }));
    });
    void finished.catch(error => { if (!obtained) reject(error); });
  });
}

export async function beginRankedMatch(npcId: string, humanColor: 'white' | 'black', human: Pick<ParticipantSnapshot, 'id' | 'name'>): Promise<MatchStart> {
  if (ownedMatch) throw new Error('A ranked match is already active.');
  if (!NPCS.some(npc => npc.id === npcId)) throw new Error('The selected opponent is unavailable.');
  const release = await acquireMatchLock();
  try {
    const start = await updateProfile(profile => {
      const npc = profile.participants.find(participant => participant.id === npcId);
      if (!human.id || !human.name.trim() || !npc) throw new Error('Sign in as a player before starting a ranked match.');
      const rankedHuman = profile.participants.find(participant => participant.id === human.id);
      const humanSnapshot = { id: human.id, name: human.name, rating: rankedHuman?.rating ?? 1000 };
      const snapshot = (participant: Participant) => ({ id: participant.id, name: participant.name, rating: participant.rating });
      const match: MatchStart = { id: crypto.randomUUID(), white: humanColor === 'white' ? humanSnapshot : snapshot(npc), black: humanColor === 'black' ? humanSnapshot : snapshot(npc) };
      return { profile: { ...profile, active: match }, result: match };
    });
    ownedMatch = { id: start.id, release };
    return start;
  } catch (error) { await release(); throw error; }
}

export async function finishRankedMatch(matchId: string, result: 'white' | 'black' | 'draw'): Promise<MatchRecord> {
  const match = await updateProfile(profile => {
    const previous = profile.matches.find(item => item.id === matchId);
    if (previous) return { profile, result: previous };
    if (ownedMatch?.id !== matchId || profile.active?.id !== matchId) throw new Error('This ranked match is no longer active; no result was saved.');
    const start = profile.active;
    const white = profile.participants.find(participant => participant.id === start.white.id);
    const black = profile.participants.find(participant => participant.id === start.black.id);
    if ((white && white.rating !== start.white.rating) || (black && black.rating !== start.black.rating)) {
      throw new Error('Ratings changed since this match started; no result was saved.');
    }
    const record = createMatchRecord(start, result, new Date().toISOString());
    if (!isRating(record.whiteRatingAfter) || !isRating(record.blackRatingAfter)) {
      throw new Error('The resulting ratings are outside the supported range; no result was saved.');
    }
    const participants = [...profile.participants];
    for (const [snapshot, existing] of [[start.white, white], [start.black, black]] as const) {
      if (existing) participants.splice(participants.findIndex(item => item.id === existing.id), 1, { ...existing, rating: snapshot.rating + (snapshot.id === start.white.id ? record.whiteDelta : record.blackDelta) });
      else participants.push({ id: snapshot.id, kind: 'human', name: snapshot.name, rating: snapshot.rating + (snapshot.id === start.white.id ? record.whiteDelta : record.blackDelta) });
    }
    const { active: _active, ...rest } = profile;
    return { profile: { ...rest, participants, matches: [...profile.matches, record] }, result: record };
  });
  if (ownedMatch?.id === matchId) { const { release } = ownedMatch; ownedMatch = undefined; await release(); }
  return match;
}

export async function abandonRankedMatch(matchId: string): Promise<void> {
  if (ownedMatch?.id !== matchId) return;
  await updateProfile(profile => {
    if (profile.active?.id !== matchId) return { profile, result: undefined };
    const { active: _active, ...rest } = profile;
    return { profile: rest, result: undefined };
  });
  if (ownedMatch?.id === matchId) { const { release } = ownedMatch; ownedMatch = undefined; await release(); }
}
