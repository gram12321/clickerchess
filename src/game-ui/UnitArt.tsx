import { useId } from 'react';
import type { Piece } from '../game/pieceTypes';
import { DisplayIcon } from './DisplayIcon';

/** Heraldic portraits. The adjacent unit name supplies the accessible label. */
export function UnitArt({ type, color }: Piece) {
  const id = useId();
  const blue = color === 'white';
  const gold = `url(#${id}-gold)`;
  const steel = `url(#${id}-steel)`;
  const silk = `url(#${id}-silk)`;
  const gem = blue ? '#7ceaff' : '#ff9272';
  const ink = '#201719';
  const shine = '#fff3ba';

  function portrait() {
    switch (type) {
      case 'pawn': return <>
        <path fill={silk} d="M22 75Q27 64 42 61H58Q73 64 78 75Q50 99 22 75Z" />
        <path fill={steel} d="M28 52Q26 26 50 23Q74 26 72 52L67 71L51 78L33 71Z" />
        <path fill={ink} d="M31 49L50 51L69 49L63 62L50 71L37 62Z" />
        <path fill={gold} d="M46 23L50 17L54 23V45L76 46L78 52H54L52 65L48 67L46 52H22L24 46L46 45Z" />
        <path fill="none" stroke="#fff" d="M34 40Q35 33 42 30" />
        <path fill={gem} stroke="none" d="M33 53L45 55V58L36 57ZM67 53L55 55V58L64 57Z" />
      </>;
      case 'knight': return <>
        <path fill={silk} d="M42 25Q75 16 84 54L76 50L82 68L68 62L70 78H38Z" />
        <path fill={steel} d="M31 77Q35 67 46 58L48 49L31 59L20 55L18 47L36 30L34 18L47 24L56 17L55 27Q72 37 69 57L75 76Z" />
        <path fill={gold} d="M30 37L41 28L57 29L45 36L29 58L24 56ZM28 81L32 73L70 68L76 77L60 84H39Z" />
        <path fill={silk} d="M55 38Q68 48 61 63L45 67Q56 54 55 38Z" />
        <path fill={ink} d="M36 40L46 36L40 42Z" />
        <circle cx="24" cy="49" r="2" fill={ink} />
      </>;
      case 'rook': return <>
        <path fill={steel} d="M20 26H32V36H43V26H57V36H68V26H80V46L69 53L72 71L78 76L74 80H26L22 76L28 71L31 53L20 46Z" />
        <path fill={gold} d="M21 43H79L72 51H28ZM29 69H71L75 75H25Z" />
        <path fill={silk} d="M37 49H63V67L50 77L37 67Z" />
        <path fill={shine} stroke="none" d="M50 52L56 61L50 71L44 61Z" />
      </>;
      case 'bishop': return <>
        <path fill={gold} d="M23 77L33 65L26 43Q29 31 50 14Q71 31 74 43L67 65L77 77L50 84Z" />
        <path fill={silk} d="M38 61L32 43Q36 34 50 22Q64 34 68 43L62 61Z" />
        <path fill={gold} d="M46 31H54V40H62V47H54V61H46V47H38V40H46Z" />
        <path fill={steel} d="M32 63H68L71 71H29Z" />
        <path fill={gem} d="M50 57L58 66L50 76L42 66Z" />
      </>;
      case 'queen': return <>
        <path fill={silk} d="M24 39L39 26L50 37L61 26L76 39L67 68H33Z" />
        <path fill={gold} d="M15 36L37 51L50 19L63 51L85 36L71 69Q50 64 29 69Z" />
        {[17, 50, 83].map(x => <circle key={x} cx={x} cy={x === 50 ? 20 : 36} r="5" fill={shine} />)}
        <path fill={gold} d="M27 67Q50 59 73 67L71 77Q50 70 29 77Z" />
        <path fill={silk} d="M50 38L59 53L50 66L41 53Z" />
        <path fill={gem} stroke="none" d="M50 41V54L44 53Z" />
      </>;
      case 'king': return <>
        <path fill={gold} d="M46 14H54V22H62V30H54V43H46V30H38V22H46Z" />
        <path fill={silk} d="M29 70L19 49Q19 30 50 37Q81 30 81 49L71 70Z" />
        <path fill={gold} d="M46 34H54V58L80 47L72 71H28L20 47L46 58Z" />
        <path fill={steel} d="M26 65Q50 57 74 65L71 78Q50 71 29 78Z" />
        <circle cx="50" cy="65" r="10" fill={gold} />
        <circle cx="50" cy="65" r="6" fill={gem} />
      </>;
    }
  }

  return <DisplayIcon name={type} className="unit-art">
    <svg viewBox="0 0 100 100" aria-hidden="true">
    <defs>
      <linearGradient id={`${id}-gold`} x2="35%" y2="100%">
        <stop stopColor="#985421" /><stop offset=".27" stopColor={shine} />
        <stop offset=".53" stopColor="#edb34c" /><stop offset=".78" stopColor="#995122" />
        <stop offset="1" stopColor="#ffe39b" />
      </linearGradient>
      <linearGradient id={`${id}-steel`} x2="100%" y2="25%">
        <stop stopColor="#889aa7" /><stop offset=".36" stopColor="#fffdf3" />
        <stop offset=".74" stopColor="#92a5ba" /><stop offset="1" stopColor="#485266" />
      </linearGradient>
      <linearGradient id={`${id}-silk`} x2="25%" y2="100%">
        <stop stopColor={blue ? '#4ebdff' : '#ff6646'} />
        <stop offset="1" stopColor={blue ? '#153a85' : '#890f20'} />
      </linearGradient>
    </defs>
    <circle cx="50" cy="50" r="49" fill={gold} stroke={ink} strokeWidth="2" />
    <circle cx="50" cy="50" r="44" fill={silk} stroke={ink} strokeWidth="2" />
    <circle cx="50" cy="50" r="39" fill={blue ? '#101e36' : '#351414'} stroke={gold} strokeWidth="2" />
    <g stroke={ink} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round">{portrait()}</g>
    </svg>
  </DisplayIcon>;
}
