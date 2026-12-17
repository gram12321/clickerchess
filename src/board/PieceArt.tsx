import { useId } from 'react';
import type { Piece } from '../game/pieceTypes';

type PieceArtProps = { piece: Piece; className?: string };

/** Decorative, resolution-independent chess sculpture. The square supplies its accessible name. */
export function PieceArt({ piece, className }: PieceArtProps) {
  const id = useId().replace(/:/g, '');
  const ivory = piece.color === 'white';
  const outline = ivory ? '#5d4b37' : '#101b20';
  const highlight = ivory ? '#fff9e4' : '#a9bdba';
  const middle = ivory ? '#d9c6a0' : '#536d6b';
  const shadow = ivory ? '#90795a' : '#263c40';
  const gold = ivory ? '#b0884f' : '#c7a263';
  const body = `url(#${id}-body)`;
  const trim = `url(#${id}-trim)`;
  const common = { fill: body, stroke: outline, strokeWidth: 2, strokeLinejoin: 'round' as const };

  return (
    <svg className={className} viewBox="0 0 100 120" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}-body`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor={shadow} /><stop offset=".26" stopColor={highlight} />
          <stop offset=".53" stopColor={middle} /><stop offset=".78" stopColor={shadow} />
          <stop offset="1" stopColor={middle} />
        </linearGradient>
        <linearGradient id={`${id}-trim`} x1="0" x2="0" y1="0" y2="1">
          <stop stopColor={highlight} /><stop offset=".46" stopColor={gold} /><stop offset="1" stopColor={outline} />
        </linearGradient>
      </defs>
      <ellipse cx="50" cy="109" rx="34" ry="6" fill="#101919" opacity=".26" />
      {piece.type === 'pawn' && <g {...common}>
        <circle cx="50" cy="32" r="13" />
        <path d="M39 45 Q50 50 61 45 L59 54 Q60 72 69 84 L31 84 Q40 72 41 54Z" />
        <path d="M36 50 Q50 55 64 50 L64 56 Q50 61 36 56Z" fill={trim} />
      </g>}
      {piece.type === 'rook' && <g {...common}>
        <path d="M29 20 L29 10 L39 10 L39 17 L46 17 L46 10 L54 10 L54 17 L61 17 L61 10 L71 10 L71 20 L65 29 L62 70 L70 84 L30 84 L38 70 L35 29Z" />
        <path d="M31 22 Q50 28 69 22 L66 31 Q50 36 34 31Z" fill={trim} />
        <path d="M40 38 L60 38 M40 44 L60 44" fill="none" opacity=".45" />
      </g>}
      {piece.type === 'bishop' && <g {...common}>
        <path d="M50 10 C68 20 69 34 58 45 L57 53 Q59 70 70 84 L30 84 Q41 70 43 53 L42 45 C31 34 32 20 50 10Z" />
        <circle cx="50" cy="10" r="4" fill={trim} />
        <path d="M54 19 L44 31" fill="none" strokeWidth="3" />
        <path d="M37 48 Q50 53 63 48 L63 55 Q50 60 37 55Z" fill={trim} />
      </g>}
      {piece.type === 'queen' && <g {...common}>
        <path d="M30 27 L24 15 L37 23 L42 9 L50 22 L58 9 L63 23 L76 15 L70 27 L64 45 L61 51 Q60 69 71 84 L29 84 Q40 69 39 51 L36 45Z" />
        <path d="M32 30 Q50 37 68 30 L65 41 Q50 47 35 41Z" fill={trim} />
        <circle cx="24" cy="14" r="3" fill={trim} /><circle cx="42" cy="8" r="3" fill={trim} />
        <circle cx="58" cy="8" r="3" fill={trim} /><circle cx="76" cy="14" r="3" fill={trim} />
        <path d="M39 51 Q50 55 61 51" fill="none" stroke={highlight} opacity=".8" />
      </g>}
      {piece.type === 'king' && <g {...common}>
        <path d="M46 7 L46 1 L54 1 L54 7 L60 7 L60 14 L54 14 L54 20 L46 20 L46 14 L40 14 L40 7Z" fill={trim} />
        <path d="M37 23 Q50 17 63 23 L70 33 L63 46 L60 53 Q60 70 71 84 L29 84 Q40 70 40 53 L37 46 L30 33Z" />
        <path d="M31 33 Q50 40 69 33 L64 44 Q50 50 36 44Z" fill={trim} />
        <path d="M40 54 Q50 58 60 54" fill="none" stroke={highlight} opacity=".8" />
      </g>}
      {piece.type === 'knight' && <g {...common}>
        <path d="M31 84 Q35 71 37 60 L27 58 Q21 56 24 48 L31 39 L32 26 L41 29 Q45 15 57 13 L58 22 Q72 31 69 49 Q67 63 71 84Z" />
        <path d="M32 26 L36 16 L42 27 M58 22 Q72 30 68 45" fill="none" />
        <path d="M30 48 Q36 50 39 48 M45 35 L49 35" fill="none" strokeWidth="3" />
        <circle cx="47" cy="35" r="2" fill={outline} stroke="none" />
        <path d="M40 61 Q52 66 66 60 L67 67 Q52 72 39 68Z" fill={trim} />
        <path d="M58 25 Q65 32 63 42" fill="none" stroke={highlight} opacity=".7" />
      </g>}
      <g stroke={outline} strokeWidth="2" strokeLinejoin="round">
        <path d="M30 82 Q50 88 70 82 L74 89 Q50 96 26 89Z" fill={trim} />
        <path d="M26 89 Q50 96 74 89 L78 99 Q50 107 22 99Z" fill={body} />
        <path d="M22 99 Q50 106 78 99 L80 106 Q50 113 20 106Z" fill={trim} />
        <path d="M25 97 Q50 103 75 97" fill="none" stroke={highlight} opacity=".6" />
      </g>
    </svg>
  );
}
