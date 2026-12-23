// Run with a Node version that supports TypeScript type stripping: node --test test/rpg-checks.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyAction,
  createInitialGame,
  defaultSetup,
  getCheckThreats,
  getLegalActions,
  getPseudoLegalActions,
} from '../src/game/rpg.ts';
import { hasLegalAction } from '../src/game/actions.ts';

const initial = createInitialGame();
const unit = (square, changes = {}) => ({ ...initial.board[square], ...changes });
const game = (board, changes = {}) => ({ ...createInitialGame(), board, positionCounts: {}, ...changes });
const act = (state, kind, from, to, extra = {}, random = () => 0.5) => applyAction(state, { kind, from, to, ...extra }, random);
const has = (state, kind, from, to) => getLegalActions(state, from).some(action => action.kind === kind && action.to === to);
const kings = () => ({ e1: unit('e1'), e8: unit('e8') });
const referenceCheckThreats = (state, color = state.turn) => {
  const kingSquare = Object.keys(state.board).find(square =>
    state.board[square]?.color === color && state.board[square]?.type === 'king');
  if (!kingSquare) return [];
  const king = state.board[kingSquare];
  const opponent = color === 'white' ? 'black' : 'white';
  const threats = [];
  for (const [from, attacker] of Object.entries(state.board)) {
    if (!attacker || attacker.color !== opponent) continue;
    // The historical threat scan called collectActions directly, bypassing its public status guard.
    for (const action of getPseudoLegalActions({ ...state, status: 'playing', turn: attacker.color }, from)) {
      if (action.to !== kingSquare || (action.kind !== 'melee' && action.kind !== 'ranged')) continue;
      const damage = action.kind === 'ranged' ? attacker.rangedDamage : attacker.damage;
      threats.push({
        id: attacker.id,
        square: from,
        kind: action.kind,
        damage,
        lethal: damage >= king.hp && !(action.kind === 'ranged' && king.evade),
      });
    }
  }
  return threats;
};

test('check threats match pseudo-action reference across special geometry and actions', () => {
  const promotion = game({
    e1: unit('e1'),
    g7: unit('a2', { moved: true }),
    h8: unit('e8', { hp: 100, maxHp: 100 }),
  }, { turn: 'black' });
  const rangedEvade = game({
    e4: unit('e1', { hp: 100, maxHp: 100, evade: true }),
    e8: unit('a8', { ranged: true, range: 4, rangedDamage: 100 }),
  });
  const ordered = game({
    e4: unit('e1'),
    e8: unit('a8', { ranged: true, range: 4, rangedDamage: 100 }),
    b7: unit('c8'),
    f5: unit('a7'),
    h8: unit('e8'),
  });
  const terminalThreat = game({
    e1: unit('e1'),
    e8: unit('a8'),
    h8: unit('e8'),
  }, { status: 'won' });
  const positions = [
    game({ e4: unit('e1'), d5: unit('a7') }),
    game({ e4: unit('e1'), f6: unit('b8', { doubleDamage: true }) }),
    game({ e4: unit('e1'), b7: unit('c8') }),
    game({ e4: unit('e1'), e8: unit('a8') }),
    game({ e4: unit('e1'), h7: unit('d8') }),
    game({ e4: unit('e1'), e5: unit('e8') }),
    rangedEvade,
    ordered,
    game({ e4: unit('e1'), e8: unit('a8', { ranged: true, range: 4 }), e6: unit('a7') }),
    promotion,
    terminalThreat,
    { ...terminalThreat, status: 'draw' },
    game({ e1: unit('e1'), e5: unit('e2', { moved: true }), d5: unit('d7', { moved: true }) }, {
      enPassant: { target: 'd6', pawn: 'd5' },
    }),
    game({ e1: unit('e1'), e8: unit('e8'), h8: unit('h8') }),
    { ...game({ e1: unit('e1'), a8: unit('a8') }), status: 'won' },
  ];

  assert.equal(referenceCheckThreats(promotion, 'black').length, 4);
  assert.equal(getCheckThreats(promotion, 'black').length, 4);
  assert.equal(referenceCheckThreats(terminalThreat).length, 1);
  assert.deepEqual(getCheckThreats(terminalThreat), referenceCheckThreats(terminalThreat));
  assert.deepEqual(getCheckThreats({ ...terminalThreat, status: 'draw' }), referenceCheckThreats({ ...terminalThreat, status: 'draw' }));
  assert.deepEqual(getCheckThreats(ordered).map(({ square, kind }) => `${square}:${kind}`), [
    'e8:melee',
    'e8:ranged',
    'b7:melee',
    'f5:melee',
  ]);
  assert.deepEqual(getCheckThreats(rangedEvade), [
    { id: rangedEvade.board.e8.id, square: 'e8', kind: 'melee', damage: 200, lethal: true },
    { id: rangedEvade.board.e8.id, square: 'e8', kind: 'ranged', damage: 100, lethal: false },
  ]);
  for (const state of positions) {
    for (const color of ['white', 'black']) {
      assert.deepEqual(getCheckThreats(state, color), referenceCheckThreats(state, color));
    }
  }
  for (const origin of ['a7', 'b8', 'c8', 'a8', 'd8', 'e8']) {
    const piece = initial.board[origin];
    const ranged = piece.type === 'bishop' || piece.type === 'rook' || piece.type === 'queen';
    for (const file of 'abcdefgh') {
      for (const rank of '12345678') {
        const from = `${file}${rank}`;
        if (from === 'e4') continue;
        const attacker = { ...piece, ranged, range: 7, rangedDamage: 120 };
        const state = { ...initial, board: { e4: unit('e1'), [from]: attacker } };
        assert.deepEqual(
          getCheckThreats(state, 'white'),
          referenceCheckThreats(state, 'white'),
          `${piece.type} at ${from}`,
        );
      }
    }
  }
});

test('hasLegalAction matches full action existence across response tiers and previews', () => {
  const attackFallback = game({
    a1: unit('e1', { hp: 8 }),
    h8: unit('e8'),
    a2: unit('a2'),
    b1: unit('b2'),
    b2: unit('c2'),
    b3: unit('b8'),
    d2: unit('b1'),
  });
  const ordinaryFallback = game({
    a1: unit('e1', { hp: 8 }),
    h8: unit('e8'),
    a2: unit('a2'),
    b1: unit('a1'),
    b2: unit('b2'),
    c2: unit('b8'),
  });
  const positions = [
    createInitialGame(),
    game({ e1: unit('e1') }, { turn: 'black' }),
    game(kings(), { status: 'won' }),
    game({ e1: unit('e1'), a8: unit('e8'), d2: unit('d7'), e3: unit('a8'), e2: unit('a2') }),
    game({ e1: unit('e1'), h8: unit('e8'), d2: unit('d7'), f2: unit('f7'), d1: unit('d1') }),
    attackFallback,
    ordinaryFallback,
    game({
      e4: unit('e1'),
      e5: unit('e2', { moved: true }),
      d5: unit('a7', { moved: true }),
      h8: unit('e8'),
    }, { enPassant: { target: 'd6', pawn: 'd5' } }),
    game({ e2: unit('e1'), h8: unit('e8'), d3: unit('d8', { hp: 400 }), b2: unit('b1', { doubleDamage: true }) }),
    game({ e1: unit('e1'), h8: unit('e8'), a7: unit('a2', { moved: true }) }),
    game({
      e1: unit('e1', { hp: 100, evade: true }),
      h8: unit('e8'),
      e4: unit('a8', { ranged: true, range: 4, rangedDamage: 100 }),
    }),
    game({ e1: unit('e1'), h1: unit('h1'), e8: unit('e8') }),
    game({ e1: unit('e1'), e2: unit('e8') }),
  ];

  for (const state of positions) {
    assert.equal(hasLegalAction(state), getLegalActions(state).length > 0);
  }
});

test('initial classes, health, damage and independent setup upgrades', () => {
  const setup = defaultSetup();
  setup.white.rookRanged = true;
  setup.black.kingEvade = true;
  const state = createInitialGame(setup);
  assert.deepEqual(['a2', 'b1', 'c1', 'a1', 'd1', 'e1'].map(s => [state.board[s].class, state.board[s].hp, state.board[s].damage]),
    [['Pawn', 100, 100], ['Officer', 300, 200], ['Officer', 500, 200], ['Officer', 600, 200], ['Royalty', 500, 300], ['Royalty', 800, 300]]);
  assert.equal(state.board.a1.ranged, true);
  assert.equal(state.board.a8.ranged, false);
  assert.equal(state.board.e8.evade, true);
  assert.equal(state.board.e1.evade, false);
});

test('knight jumps over pieces and survives in place after nonlethal melee', () => {
  const state = game({ ...kings(), b1: unit('b1'), b2: unit('b2'), c2: unit('c2', { color: 'black' }), c3: unit('a8') });
  assert.equal(has(state, 'melee', 'b1', 'c3'), true);
  const next = act(state, 'melee', 'b1', 'c3');
  assert.equal(next.board.b1.type, 'knight');
  assert.equal(next.board.c3.hp, 400);
  assert.equal(next.turn, 'black');
});

test('sliding melee stops before a survivor and occupies square on a kill', () => {
  const state = game({ ...kings(), a1: unit('a1'), a4: unit('a8') });
  const next = act(state, 'melee', 'a1', 'a4');
  assert.equal(next.board.a3.type, 'rook');
  assert.equal(next.board.a4.hp, 400);
  const lethal = act(game({ ...kings(), a1: unit('a1'), a4: unit('a7') }), 'melee', 'a1', 'a4');
  assert.equal(lethal.board.a4.color, 'white');
  assert.equal(lethal.board.a1, undefined);
});

test('ranged directions, two-square range and either color blocks', () => {
  const rook = unit('a1', { ranged: true });
  const target = unit('a8');
  let state = game({ ...kings(), a1: rook, a3: target, c3: target });
  assert.equal(has(state, 'ranged', 'a1', 'a3'), true);
  assert.equal(has(state, 'ranged', 'a1', 'c3'), false);
  state = game({ ...kings(), a1: rook, a2: unit('a2'), a3: target });
  assert.equal(has(state, 'ranged', 'a1', 'a3'), false);
  state = game({ ...kings(), a1: rook, a2: unit('a7'), a3: target });
  assert.equal(has(state, 'ranged', 'a1', 'a3'), false);
  assert.equal(has(state, 'ranged', 'a1', 'a2'), true);
  state = game({ ...kings(), a1: rook, a4: target });
  assert.equal(has(state, 'ranged', 'a1', 'a4'), false);
  state = game({ ...kings(), c1: unit('c1', { ranged: true }), e3: unit('a7') });
  assert.equal(has(state, 'ranged', 'c1', 'e3'), true);
});

test('check requires a reply and prevents exposing a more damaging attacker', () => {
  const state = game({ e1: unit('e1'), a8: unit('e8'), d2: unit('d7'), e3: unit('a8'), e2: unit('a2') });
  assert.equal(has(state, 'move', 'e2', 'e4'), false);
  assert.equal(has(state, 'move', 'e1', 'f1'), true);
  const escalation = game({ e1: unit('e1'), h8: unit('e8'), d2: unit('d7'), a1: unit('d8'), d1: unit('a1') });
  assert.equal(has(escalation, 'melee', 'd1', 'd2'), false);
});

test('King cannot move from a nonlethal melee check into an equally severe check', () => {
  const state = game({
    e1: unit('e1'),
    h8: unit('e8'),
    d2: unit('d7'),
    g2: unit('a7'),
  });
  assert.equal(has(state, 'move', 'e1', 'f1'), false);
  assert.equal(has(state, 'move', 'e1', 'd1'), true);
});

test('King may retaliate against a melee checker even when it survives, alongside a block', () => {
  const state = game({
    e1: unit('e1'),
    h8: unit('e8'),
    d2: unit('d7', { hp: 500, maxHp: 500 }),
  });
  assert.equal(has(state, 'move', 'e1', 'd1'), true);
  assert.equal(has(state, 'melee', 'e1', 'd2'), true);
  const next = act(state, 'melee', 'e1', 'd2');
  assert.equal(next.board.d2.hp, 200);
});

test('one of multiple checks may be removed, but a new lethal threat is forbidden', () => {
  const state = game({ e1: unit('e1'), h8: unit('e8'), d2: unit('d7'), f2: unit('f7'), d1: unit('d1') });
  assert.equal(has(state, 'melee', 'd1', 'd2'), true);
  assert.equal(has(state, 'move', 'd1', 'd3'), false);
});

test('Kings can approach and trade melee while other checks still require defense', () => {
  let state = game({ e1: unit('e1'), e3: unit('e8') });
  assert.equal(has(state, 'move', 'e1', 'e2'), true);
  state = game({ e2: unit('e1'), e3: unit('e8') });
  assert.equal(has(state, 'melee', 'e2', 'e3'), true);
  const next = act(state, 'melee', 'e2', 'e3');
  assert.equal(next.board.e3.hp, 500);
  state = game({ e2: unit('e1'), e3: unit('e8'), a2: unit('a8') });
  assert.equal(has(state, 'melee', 'e2', 'e3'), false);
});

test('one of two lethal checking pieces may remain, but unrelated play is illegal', () => {
  const state = game({ e1: unit('e1', { hp: 100 }), h8: unit('e8'), d2: unit('d7'), f2: unit('f7'), d1: unit('d1') });
  assert.equal(has(state, 'melee', 'd1', 'd2'), true);
  assert.equal(has(state, 'move', 'd1', 'd3'), false);
});

test('a probabilistic critical hit cannot be the only way a defensive action works', () => {
  const state = game({ e2: unit('e1'), h8: unit('e8'), d3: unit('d8', { hp: 400 }), b2: unit('b1', { doubleDamage: true }) });
  assert.equal(has(state, 'melee', 'b2', 'd3'), false);
});

test('when no defense exists, attacking a checking piece is required before unrelated actions', () => {
  for (const hp of [8, 1]) {
    const state = game({ a1: unit('e1', { hp }), h8: unit('e8'), a2: unit('a2'), b1: unit('b2'), b2: unit('c2'), b3: unit('b8'), d2: unit('b1') });
    assert.equal(has(state, 'melee', 'd2', 'b3'), true);
    assert.equal(has(state, 'move', 'a2', 'a3'), false);
    const next = act(state, 'melee', 'd2', 'b3');
    assert.equal(next.board.b3.hp, 100);
    assert.equal(next.turn, 'black');
    assert.deepEqual(getLegalActions(state, 'd2'), getLegalActions(state).filter(action => action.from === 'd2'));
  }
});

test('fallback attacks remain forbidden if any other piece can properly defend', () => {
  const state = game({ e1: unit('e1'), h8: unit('e8'), d2: unit('d7', { hp: 400, maxHp: 400 }), b1: unit('b1') });
  assert.equal(has(state, 'move', 'e1', 'f1'), true);
  assert.equal(has(state, 'melee', 'b1', 'd2'), false);
  assert.deepEqual(getLegalActions(state, 'b1'), getLegalActions(state).filter(action => action.from === 'b1'));
});

test('when neither defense nor an attack on a checker exists, ordinary actions are allowed', () => {
  for (const hp of [8, 1]) {
    const state = game({ a1: unit('e1', { hp }), h8: unit('e8'), a2: unit('a2'), b1: unit('a1'), b2: unit('b2'), c2: unit('b8') });
    assert.equal(has(state, 'move', 'b2', 'b3'), true);
    assert.equal(act(state, 'move', 'b2', 'b3').status, 'playing');
    assert.deepEqual(getLegalActions(state, 'b2'), getLegalActions(state).filter(action => action.from === 'b2'));
  }
});

test('ranged deals one damage, never moves attacker and spends turn', () => {
  const state = game({ ...kings(), d1: unit('d1'), d3: unit('a8') });
  const next = act(state, 'ranged', 'd1', 'd3');
  assert.equal(next.board.d1.type, 'queen');
  assert.equal(next.board.d3.hp, 500);
  assert.equal(next.turn, 'black');
  const lethal = act(game({ ...kings(), d1: unit('d1'), d3: unit('a7') }), 'ranged', 'd1', 'd3');
  assert.equal(lethal.board.d3, undefined);
  assert.equal(lethal.board.d1.type, 'queen');
});

test('upgraded king evasion uses controlled rolls, consumes turn and is ranged only', () => {
  const state = game({ e1: unit('e1'), e3: unit('e8', { evade: true }), d1: unit('d1') });
  const evaded = act(state, 'ranged', 'd1', 'e3', {}, () => 0.01);
  // d1 to e3 is not a queen ray; verify invalid action cannot change state.
  assert.equal(evaded, state);
  const ray = game({ e1: unit('e1'), e3: unit('e8', { evade: true }), e2: unit('d1') });
  const miss = act(ray, 'ranged', 'e2', 'e3', {}, () => 0.01);
  assert.equal(miss.board.e3.hp, 800);
  assert.equal(miss.turn, 'black');
  assert.equal(miss.history.at(-1).events.some(e => e.type === 'evade'), true);
  const hit = act(ray, 'ranged', 'e2', 'e3', {}, () => 0.1);
  assert.equal(hit.board.e3.hp, 700);
  const melee = act(ray, 'melee', 'e2', 'e3', {}, () => 0);
  assert.equal(melee.board.e3.hp, 500);
});

test('defeating the king wins and rejects further actions', () => {
  const state = game({ e1: unit('e1'), e3: unit('e8', { hp: 100 }), e2: unit('d1') });
  const next = act(state, 'ranged', 'e2', 'e3');
  assert.equal(next.status, 'won');
  assert.equal(next.winner, 'white');
  assert.equal(getLegalActions(next).length, 0);
});

test('castling moves both pieces; attacked squares do not prohibit it', () => {
  const state = game({ e1: unit('e1'), h1: unit('h1'), e8: unit('e8'), f8: unit('a8') });
  const next = act(state, 'castle', 'e1', 'g1');
  assert.equal(next.board.g1.type, 'king');
  assert.equal(next.board.f1.type, 'rook');
});

test('en passant is available immediately and expires after another action', () => {
  const state = game({ ...kings(), e5: unit('e2', { moved: true }), d7: unit('d7') }, { turn: 'black' });
  const advance = act(state, 'move', 'd7', 'd5');
  assert.equal(has(advance, 'enPassant', 'e5', 'd6'), true);
  const capture = act(advance, 'enPassant', 'e5', 'd6');
  assert.equal(capture.board.d5, undefined);
  assert.equal(capture.board.d6.color, 'white');
  const declined = act(advance, 'move', 'e1', 'f1');
  assert.equal(declined.enPassant, undefined);
});

test('promotion applies the selected type upgrade and full health', () => {
  const setup = defaultSetup();
  setup.white.rookRanged = true;
  const state = game({ ...kings(), a7: unit('a2', { moved: true }) }, { setup });
  const next = act(state, 'move', 'a7', 'a8', { promotion: 'rook' });
  assert.equal(next.board.a8.type, 'rook');
  assert.equal(next.board.a8.hp, 600);
  assert.equal(next.board.a8.ranged, true);
});

test('a surviving promotion-rank defender does not trigger promotion or movement', () => {
  const state = game({ ...kings(), a7: unit('a2', { moved: true }), b8: unit('a8') });
  const next = act(state, 'melee', 'a7', 'b8');
  assert.equal(next.board.a7.type, 'pawn');
  assert.equal(next.board.b8.hp, 500);
  assert.equal(next.history.at(-1).events.some(e => e.type === 'promotion'), false);
});

test('an en passant defender surviving damage keeps both units in place', () => {
  const state = game({ ...kings(), e5: unit('e2', { moved: true }), d5: unit('d7', { hp: 300, maxHp: 300, moved: true }) }, { enPassant: { target: 'd6', pawn: 'd5' } });
  const next = act(state, 'enPassant', 'e5', 'd6');
  assert.equal(next.board.e5.type, 'pawn');
  assert.equal(next.board.d5.hp, 200);
  assert.equal(next.board.d6, undefined);
  assert.equal(next.enPassant, undefined);
});

test('repeating the same full position three times is a draw', () => {
  let state = game({ ...kings(), b1: unit('b1'), b8: unit('b8') });
  for (let cycle = 0; cycle < 3 && state.status === 'playing'; cycle++) {
    state = act(state, 'move', 'b1', 'c3');
    state = act(state, 'move', 'b8', 'c6');
    state = act(state, 'move', 'c3', 'b1');
    state = act(state, 'move', 'c6', 'b8');
  }
  assert.equal(state.status, 'draw');
});

test('single-origin actions retain their board-wide order and invalid origins are empty', () => {
  const state = game({ ...kings(), a1: unit('a1'), a3: unit('a7') });
  assert.deepEqual(getLegalActions(state, 'a1'), getLegalActions(state).filter(action => action.from === 'a1'));
  assert.deepEqual(getLegalActions(state, 'z9'), []);
  assert.deepEqual(getLegalActions(state, 'a8'), []);
});

test('combat and castling preserve event payloads and ordering', () => {
  const attack = game({ ...kings(), a1: unit('a1'), a3: unit('a7') });
  const events = act(attack, 'melee', 'a1', 'a3').history.at(-1).events;
  assert.deepEqual(events.map(event => event.type), ['damage', 'defeat', 'move']);
  assert.deepEqual(events[0], { type: 'damage', square: 'a3', amount: 100, unit: { ...attack.board.a3, hp: 0 } });
  assert.deepEqual(events[1], { type: 'defeat', square: 'a3', unit: attack.board.a3 });
  assert.deepEqual(events[2], { type: 'move', from: 'a1', to: 'a3', unit: { ...attack.board.a1, moved: true } });
  const castle = act(game({ ...kings(), h1: unit('h1') }), 'castle', 'e1', 'g1');
  assert.deepEqual(castle.history.at(-1).events.map(({ type, from, to }) => ({ type, from, to })), [
    { type: 'move', from: 'e1', to: 'g1' }, { type: 'move', from: 'h1', to: 'f1' },
  ]);
});

test('a blocked side draws when it has no legal reply', () => {
  const state = game({ a1: unit('a1'), h1: unit('h7', { moved: true }) });
  const next = act(state, 'move', 'a1', 'a2');
  assert.equal(next.status, 'draw');
  assert.equal(next.winner, undefined);
});

test('both black castling routes use the matching rook and require the whole path', () => {
  const state = game({ ...kings(), a8: unit('a8'), h8: unit('h8') }, { turn: 'black' });
  assert.deepEqual(getLegalActions(state, 'e8').filter(a => a.kind === 'castle').map(a => a.to), ['c8', 'g8']);
  assert.equal(act(state, 'castle', 'e8', 'c8').board.d8.id, state.board.a8.id);
  assert.equal(act(state, 'castle', 'e8', 'g8').board.f8.id, state.board.h8.id);
  state.board.b8 = unit('b8');
  assert.equal(has(state, 'castle', 'e8', 'c8'), false);
});
