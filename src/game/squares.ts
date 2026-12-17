export const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
export const ranks = ['1', '2', '3', '4', '5', '6', '7', '8'] as const;
export type Square = `${typeof files[number]}${typeof ranks[number]}`;
export const isSquare = (value: string): value is Square => /^[a-h][1-8]$/.test(value);
export const coordinate = (square: Square): [number, number] => [
  files.findIndex(file => file === square[0]),
  ranks.findIndex(rank => rank === square[1]),
];
export const squareAt = (x: number, y: number): Square | undefined => {
  const file = files[x];
  const rank = ranks[y];
  return file && rank ? `${file}${rank}` : undefined;
};

