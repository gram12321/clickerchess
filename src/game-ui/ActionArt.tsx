const gold = '#ffcb65';
const light = '#fff3ba';
const steel = '#daeff4';
const ink = '#261a19';

const sword = (
  <g>
    <path fill="#98502a" d="M2 27 11 18 14 21 5 30Z" />
    <path fill={steel} d="M8 19 23 4 30 2 28 9 13 24Z" />
    <path fill="#7fa3c0" stroke="none" d="M11 21 29 3 27 9 13 23Z" />
    <path fill={gold} d="m5 17 2-3 11 11-3 2-3-5-3-3Z" />
    <circle cx="4" cy="28" r="2.6" fill={gold} />
    <circle cx="11" cy="21" r="2" fill="#ed5b39" />
  </g>
);

const crown = (
  <g>
    <path fill={gold} d="M5 24 2 8l8 7 6-12 6 12 8-7-3 16Z" />
    <path fill="#c37328" stroke="none" d="m5 13 7 6 4-12 4 12 7-6-2 10H7Z" />
    <path fill="#ec4647" d="m16 12 4 5-4 5-4-5Z" />
    <path fill={gold} d="M5 23h22v5H5Z" />
    <path stroke={light} d="M7 24h18" />
  </g>
);

// Reuse immutable artwork in long logs without per-instance SVG paint IDs.
const artwork = {
  move: <>
    <path fill="#7de4bb" d="M2 11h15V4l14 12-14 12v-7H2l6-5Z" />
    <path stroke="none" fill="#319c87" d="M9 16h19l-9 8v-5H6Z" />
    <path stroke="#e1fff2" d="M7 13h12V9" />
  </>,
  melee: <><g transform="translate(32 0) scale(-1 1)">{sword}</g>{sword}</>,
  attack: sword,
  ranged: <>
    <path d="M3 5 7 26 28 29" stroke={steel} fill="none" />
    <path fill="#c87d35" d="M1 3Q13 2 22 10t7 21l-4-5Q23 10 6 7Z" />
    <path fill="none" stroke={gold} d="M4 4Q24 7 28 26" />
    <path stroke={ink} strokeWidth="4" d="M5 27 26 6" />
    <path stroke={light} strokeWidth="2" d="M5 27 26 6" />
    <path fill="#8ad5fc" d="m30 2-3 10-2-5-5-2ZM2 30l1-7 6-4-1 5 5-1-4 6Z" />
  </>,
  hit: <>
    <path fill="#f06432" d="m16 1 3 9 10-6-6 10 8 4-10 2 4 10-9-7-8 7 2-10-9-4 9-3-6-10 9 7Z" />
    <path stroke="none" fill="#ffda54" d="m16 7 2 7 6-4-4 6 5 2-7 1 1 5-4-4-4 4 2-6-6-2 6-1-3-6 5 5Z" />
    <circle cx="16" cy="16" r="3" fill="#fffada" stroke="none" />
  </>,
  hp: <>
    <path fill="#e33649" d="M16 29C11 24 1 18 1 11 1 3 11 1 16 8 21 1 31 3 31 11c0 7-10 13-15 18Z" />
    <path stroke="none" fill="#981f3e" d="M3 14Q16 28 29 10q0 6-13 17Z" />
    <path stroke="#ffb6a2" strokeWidth="3" fill="none" d="M5 12q0-5 5-5" />
  </>,
  damage: <>
    <path fill="#ff8836" d="M18 2h11L18 13h9L6 31l6-13H4Z" />
    <path fill="#ffec89" stroke="none" d="M19 4h6L14 15h7l-10 9 4-8H8Z" />
  </>,
  defeat: <>
    <path fill="#e9d4ac" d="M10 29v-5l-6-3 1-5Q0 3 16 2q16 1 11 14l1 5-6 3v5Z" />
    <path fill="#fff3d4" stroke="none" d="M6 12Q7 1 21 5 10 5 10 12Z" />
    <path fill={ink} d="M8 14l6 2q-1 5-5 3-2-1-1-5Zm16 0-6 2q1 5 5 3 2-1 1-5Zm-8 5-2 4h4Z" />
    <path d="M14 26v3m4-3v3" />
  </>,
  evade: <>
    <path fill="#96def5" d="M2 26Q8 10 30 4l-5 9-8 2 6 1-5 5h-7l4 2-8 4Z" />
    <path fill="#fffced" stroke="none" d="M5 22Q14 10 27 7L11 19Z" />
    <path fill="none" stroke="#73b8ed" strokeWidth="2" d="M2 15h4M5 10h6M10 5h8" />
  </>,
  castle: <>
    <path fill={steel} d="M4 3h6v5h3V3h6v5h3V3h6v11l-4 3 2 9H6l2-9-4-3Z" />
    <path fill="#7394ae" stroke="none" d="M5 12h22l-5 4 2 9h-5V16H9Z" />
    <path fill={ink} d="M13 26v-5a3 3 0 0 1 6 0v5Z" />
    <path fill={gold} d="M4 25h24v5H4Z" />
  </>,
  promotion: crown,
  auto: <>
    <circle cx="16" cy="16" r="10" stroke={gold} strokeWidth="3" fill="#423323" />
    <path fill={light} d="m16 1 3 12 12 3-12 3-3 12-3-12-12-3 12-3Z" />
    <circle cx="16" cy="16" r="3" fill="#41c8bc" />
  </>,
  history: <>
    <path fill="#c58948" d="M6 3h21q5 0 3 7H8Z" />
    <path fill="#ffe1a0" d="M3 7Q3 3 7 3h20q-4 1-4 5v17q0 4-4 4H5Z" />
    <path fill="#cb8a41" d="M1 23h15q0 5 4 6H5q-4 0-4-6Z" />
    <path stroke="#8a5129" strokeWidth="2" d="M8 9h11M8 14h10M9 19h6" />
  </>,
  inspect: <>
    <path fill="#ae6732" d="m17 21 4-4 10 10-4 4Z" />
    <circle cx="13" cy="13" r="11.5" fill={gold} />
    <circle cx="13" cy="13" r="8" fill="#3a8397" />
    <path stroke="#d4ffff" strokeWidth="2.5" fill="none" d="M8 13q0-5 5-5" />
  </>,
  ability: <>
    <path fill="#b192fc" d="m16 1 11 11-11 19L5 12Z" />
    <path fill="#7540bb" stroke="none" d="m16 4 9 8-9 16 4-15Z" />
    <path fill="#fbe1ff" stroke="none" d="m16 4-3 10 3 14-9-16Z" />
    <path fill={light} d="m25 1 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" />
  </>,
  newGame: <>
    <path fill="#b77237" d="M4 3h4v27H4Z" />
    <path fill="#db4a39" d="M7 4q6-4 12 0t12 0l-5 8 4 7q-6 4-12 0T7 19Z" />
    <path fill={light} stroke="none" d="m16 6 2 5 5 2-5 1-2 4-2-5-5-2 5-1Z" />
    <circle fill={gold} cx="6" cy="4" r="3" />
  </>,
  jump: <>
    <path fill="#88dfc7" d="M1 28Q10-6 25 12l5-5-1 16-15-3 6-4Q12 6 1 28Z" />
    <path fill="none" stroke="#e1fff2" d="M9 13q8-10 16 2l3-3" />
    <path stroke={gold} strokeWidth="2.5" d="M19 28h11" />
  </>,
};

import { DisplayIcon } from './DisplayIcon';

export type ActionName = keyof typeof artwork;

export function ActionArt({ name }: { name: ActionName }) {
  return <DisplayIcon name={name} className="action-art">
    <svg aria-hidden="true" viewBox="0 0 32 32" width="1em" height="1em"
    fill="none" stroke={ink} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round">
    {artwork[name]}
    </svg>
  </DisplayIcon>;
}
