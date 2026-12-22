/** Pure ranking data and calculations; persistence and the game UI live elsewhere. */
export type ParticipantKind = 'human' | 'npc';
export type Participant = { id: string; kind: ParticipantKind; name: string; rating: number };
export type NpcDefinition = { id: string; name: string; description: string; initialRating: number; aiOptions: { maxDepth: number; maxTimeMs: number } };
export type ParticipantSnapshot = { id: string; name: string; rating: number };
export type MatchStart = { id: string; white: ParticipantSnapshot; black: ParticipantSnapshot };
export type MatchResult = 'white' | 'black' | 'draw';
export type MatchRecord = MatchStart & { result: MatchResult; completedAt: string; whiteDelta: number; blackDelta: number; whiteRatingAfter: number; blackRatingAfter: number };
export type MatchScore = { wins: number; losses: number; draws: number };

export const HUMAN_ID = 'human-player';
export const NPCS: readonly NpcDefinition[] = [
  { id: 'sir-blundersworth', name: 'Sir Blundersworth', description: 'A brave knight whose plans often end at the next square.', initialRating: 800, aiOptions: { maxDepth: 2, maxTimeMs: 1000 } },
  { id: 'bishop-bashful', name: 'Bishop Bashful', description: 'A quiet devotee of diagonals, waiting for the perfect opening.', initialRating: 1000, aiOptions: { maxDepth: 3, maxTimeMs: 3000 } },
  { id: 'queens-gambit-goblin', name: "Queen's Gambit Goblin", description: 'A hoarder of tactical opportunities and suspiciously shiny crowns.', initialRating: 1200, aiOptions: { maxDepth: 5, maxTimeMs: 5000 } },
];

export function initialParticipants(): Participant[] {
  return [
    { id: HUMAN_ID, kind: 'human', name: 'Player', rating: 1000 },
    ...NPCS.map(npc => ({ id: npc.id, kind: 'npc' as const, name: npc.name, rating: npc.initialRating })),
  ];
}

/** Elo-style transfer using pre-match ratings; exact halves round away from zero. */
export function ratingDelta(rating: number, opponentRating: number, score: 0 | 0.5 | 1): number {
  const expected = 1 / (1 + 10 ** ((opponentRating - rating) / 400));
  const raw = 32 * (score - expected);
  return raw === 0 ? 0 : Math.sign(raw) * Math.round(Math.abs(raw)) || 0;
}

export function createMatchRecord(start: MatchStart, result: MatchResult, completedAt: string): MatchRecord {
  const whiteDelta = ratingDelta(start.white.rating, start.black.rating, result === 'white' ? 1 : result === 'black' ? 0 : 0.5);
  const blackDelta = whiteDelta === 0 ? 0 : -whiteDelta;
  return {
    id: start.id, white: { ...start.white }, black: { ...start.black }, result, completedAt,
    whiteDelta, blackDelta, whiteRatingAfter: start.white.rating + whiteDelta, blackRatingAfter: start.black.rating + blackDelta,
  };
}

export function getRecord(participantId: string, matches: readonly MatchRecord[]): MatchScore {
  return matches.reduce<MatchScore>((score, match) => {
    const side = match.white.id === participantId ? 'white' : match.black.id === participantId ? 'black' : undefined;
    if (!side) return score;
    if (match.result === 'draw') score.draws += 1;
    else if (match.result === side) score.wins += 1;
    else score.losses += 1;
    return score;
  }, { wins: 0, losses: 0, draws: 0 });
}
