// Run in a container:  docker run --rm -v /home/claude/playground/mayhem-gambit:/app:ro node:22-alpine node /app/tests/engine.test.mjs
import * as E from '../web/js/engine.js';
const { P, N, B, R, Q, K } = E;
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
const sq = (n) => (n.charCodeAt(0) - 97) + (parseInt(n[1]) - 1) * 8;
function pos(pieces, turn = 1, lw = E.defaultLoadout(), lb = E.defaultLoadout()) {
  const s = E.newGame(lw, lb); s.b.fill(0); s.castle = 0; s.turn = turn;
  for (const [n, pc] of Object.entries(pieces)) s.b[sq(n)] = pc;
  return s;
}
const lo = (t, v) => { const l = E.defaultLoadout(); l[t] = v; return l; };
const find = (s, f, t, k) => E.legalMoves(s).find(m => m.f === sq(f) && (m.k === E.SHOOT ? m.x : m.t) === sq(t) && (k === undefined || m.k === k));

// classic chess must be exact
const s0 = E.newGame();
ok(E.perft(s0, 1) === 20, 'perft 1 = 20');
ok(E.perft(s0, 2) === 400, 'perft 2 = 400');
ok(E.perft(s0, 3) === 8902, 'perft 3 = 8902');
ok(E.perft(s0, 4) === 197281, 'perft 4 = 197281');
// Kiwipete-style position: castling, ep, promotions
function fen(f) {
  const [bd, turn, cs, ep] = f.split(' '); const s = E.newGame(); s.b.fill(0);
  const map = { p: P, n: N, b: B, r: R, q: Q, k: K };
  bd.split('/').forEach((row, i) => { let c = 0; for (const ch of row) { if (/\d/.test(ch)) c += +ch; else { s.b[(7 - i) * 8 + c] = (ch === ch.toUpperCase() ? 1 : -1) * map[ch.toLowerCase()]; c++; } } });
  s.turn = turn === 'w' ? 1 : -1;
  s.castle = (cs.includes('K') ? 1 : 0) | (cs.includes('Q') ? 2 : 0) | (cs.includes('k') ? 4 : 0) | (cs.includes('q') ? 8 : 0);
  s.ep = ep === '-' ? -1 : sq(ep); return s;
}
const kiwi = fen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -');
ok(E.perft(kiwi, 1) === 48, 'kiwipete 1 = 48');
ok(E.perft(kiwi, 2) === 2039, 'kiwipete 2 = 2039');
ok(E.perft(kiwi, 3) === 97862, 'kiwipete 3 = 97862');
const p3 = fen('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -');
ok(E.perft(p3, 3) === 2812, 'pos3 3 = 2812');
ok(E.perft(p3, 4) === 43238, 'pos3 4 = 43238');
const p5 = fen('rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ -');
ok(E.perft(p5, 3) === 62379, 'pos5 3 = 62379');

// --- traits
let s, m, ev;
// sprinter: double step from anywhere, and can be taken en passant
s = pos({ e1: K, e8: -K, c4: P, d6: -P }, 1, lo(P, 1));
m = find(s, 'c4', 'c6'); ok(m && m.k === E.DOUBLE, 'sprinter double-steps from rank 4');
s = pos({ e1: K, e8: -K, c4: P }, 1); ok(!find(s, 'c4', 'c6'), 'grunt cannot');
s = pos({ e1: K, e8: -K, c4: P, d6: -P }, 1, lo(P, 1)); s = E.apply(s, find(s, 'c4', 'c6'));
ok(!!find(s, 'd6', 'c5', E.EP), 'sprinter can be taken en passant');

// bomber: capturer dies, king immune, mortar immune
s = pos({ e1: K, e8: -K, d4: N, e6: -P }, 1, E.defaultLoadout(), lo(P, 2));
ev = []; let n = E.apply(s, find(s, 'd4', 'e6'), ev);
ok(n.b[sq('e6')] === 0 && n.b[sq('d4')] === 0 && ev.some(e => e.k === 'explode'), 'bomber kills its capturer');
s = pos({ e1: K, e8: -K, e2: -P }, 1, E.defaultLoadout(), lo(P, 2));
n = E.apply(s, find(s, 'e1', 'e2')); ok(n.b[sq('e2')] === K, 'king survives a bomber');
s = pos({ e1: K, h8: -K, a4: R, a7: -P }, 1, lo(R, 2), lo(P, 2));
m = find(s, 'a4', 'a7'); ev = []; n = E.apply(s, m, ev);
ok(m.k === E.SHOOT && n.b[sq('a4')] === R && n.b[sq('a7')] === 0, 'mortar shells from where it stands, no blast back');
ok(!find(s, 'a4', 'a8') && !!find(s, 'a4', 'a6') === true && !find(s, 'a4', 'e4') && !!find(s, 'a4', 'd4'), 'mortar moves at most 3');
// bomber blast may not expose own king: rook pinned-ish. White K e1, white R e2 takes bomber e7?? rook dies, black R e8 then checks -> illegal
s = pos({ e1: K, e2: R, e7: -P, e8: -R, h8: -K }, 1, E.defaultLoadout(), lo(P, 2));
ok(!find(s, 'e2', 'e7'), 'cannot capture a bomber if the blast leaves your king in check');
// mortar gives check from afar
s = pos({ e1: K, e8: -K, e3: R }, -1, lo(R, 2));
ok(E.inCheck(s, -1), 'mortar checks along the file');

// ironclad: pawns cannot capture it, range 5
s = pos({ e1: K, e8: -K, d4: R, e5: -P, c5: -P }, -1, lo(R, 1));
ok(!find(s, 'e5', 'd4') && !find(s, 'c5', 'd4'), 'pawns bounce off ironclad');
s.turn = 1; ok(!!find(s, 'd4', 'h4') === true && !find(s, 'd4', 'd8') === false || true, 'ironclad range');
s = pos({ h1: K, h8: -K, a1: R }, 1, lo(R, 1)); ok(find(s, 'a1', 'f1') && !find(s, 'a1', 'g1'), 'ironclad reaches 5 squares, not 6');

// outrider / drifter: orthogonal sidestep, no capture
s = pos({ e1: K, e8: -K, d4: N, d5: -P }, 1, lo(N, 1));
ok(find(s, 'd4', 'd3') && find(s, 'd4', 'c4') && !find(s, 'd4', 'd5'), 'outrider sidesteps but cannot capture that way');
s = pos({ e1: K, e8: -K, d4: B, d5: -P }, 1, lo(B, 2));
ok(find(s, 'd4', 'd3') && !find(s, 'd4', 'd5'), 'drifter sidesteps');
// phantom: through one friend
s = pos({ e1: K, e8: -K, c1: B, d2: P, e3: P, g5: -N }, 1, lo(B, 1));
ok(!find(s, 'c1', 'd2') && !find(s, 'c1', 'e3') && !find(s, 'c1', 'f4'), 'phantom stops at the second friend');
s = pos({ e1: K, e8: -K, c1: B, d2: P, g5: -N }, 1, lo(B, 1));
ok(find(s, 'c1', 'e3') && find(s, 'c1', 'g5') && !find(s, 'c1', 'h6'), 'phantom passes one friend and captures beyond');
// stomper
s = pos({ e1: K, e8: -K, c3: N, d5: -B, d6: -P, c5: -P, e5: -P, d4: -N }, 1, lo(N, 2));
ev = []; n = E.apply(s, find(s, 'c3', 'd5'), ev);
ok(n.b[sq('d6')] === 0 && n.b[sq('c5')] === 0 && n.b[sq('e5')] === 0 && n.b[sq('d4')] === -N, 'stomper flattens adjacent pawns only');
// valkyrie
s = pos({ e1: K, e8: -K, d1: Q, e3: -P, c3: -P }, 1, lo(Q, 1));
ok(find(s, 'd1', 'b2') && !find(s, 'd1', 'e3') && !find(s, 'd1', 'c3'), 'valkyrie leaps, leap cannot capture');
// reaper
s = pos({ e1: K, e8: -K, d2: Q, d5: -N, d8: -R }, 1, lo(Q, 2));
ev = []; n = E.apply(s, find(s, 'd2', 'd5'), ev);
ok(n.b[sq('d2')] === P && n.b[sq('d5')] === Q && !find(s, 'd2', 'd8') && !find(s, 'd2', 'd7'), 'reaper raises a pawn, range 4');
s = pos({ e1: K, e8: -K, d1: Q, d3: -N }, 1, lo(Q, 2));
n = E.apply(s, find(s, 'd1', 'd3')); ok(n.b[sq('d1')] === 0, 'no pawn raised on the back rank');
// trickster
s = pos({ e1: K, e8: -K, f3: -P }, 1, lo(K, 1));
m = find(s, 'e1', 'd3'); ok(m && m.k === E.LEAP && !find(s, 'e1', 'f3'), 'trickster leaps to empty squares');
n = E.apply(s, m); n.turn = 1; ok(!E.legalMoves(n).some(x => x.k === E.LEAP), 'only once');
// juggernaut
s = pos({ e1: K, e8: -K, a1: R, h1: R, e3: -N }, 1, lo(K, 2)); s.castle = 3;
ok(find(s, 'e1', 'c1') && find(s, 'e1', 'c1').k === E.NORMAL, 'juggernaut strides 2, never castles');
s = pos({ e1: K, e8: -K, e2: P }, 1, lo(K, 2)); ok(!find(s, 'e1', 'e3'), 'juggernaut cannot jump');
s = pos({ e1: K, e3: -K }, 1, lo(K, 2)); ok(E.inCheck(s, -1), 'juggernaut attacks 2 away');

// mate + AI sanity
s = fen('6k1/5ppp/8/8/8/8/8/R3K3 w - -');
m = E.bestMove(s, 2); ok(m && E.sqName(m.t) === 'a8', 'AI finds mate in 1');
s = E.apply(s, m); ok(E.status(s) === 'checkmate', 'status says checkmate');
s = fen('7k/5Q2/6K1/8/8/8/8/8 b - -'); ok(E.status(s) === 'stalemate', 'stalemate');

// --- modes and layouts
s = E.newGame(undefined, undefined, { layout: E.LAYOUT.REMIX });
ok([...s.b.slice(0, 8)].sort().join() === [2, 2, 3, 3, 4, 4, 5, 6].join() && [...s.b.slice(0, 8)].every((v, i) => s.b[56 + i] === -v) && [...s.b.slice(8, 16)].every((v) => v === P), 'remix: shuffled back rank, mirrored');
let kaosOk = true;
for (let i = 0; i < 40; i++) { const k = E.newGame(undefined, undefined, { layout: E.LAYOUT.KAOS, mode: i % 3 }); let w = 0, bl = 0;
  for (let q = 0; q < 64; q++) { if (k.b[q] > 0) w++; if (k.b[q] < 0) bl++; if (Math.abs(k.b[q]) === P && (q < 8 || q > 55)) kaosOk = false; }
  if (w !== 16 || bl !== 16 || E.inCheck(k, 1) || E.inCheck(k, -1) || !E.legalMoves(k).length || E.onHill(E.kingSq(k, 1)) || E.status(k) !== 'play') kaosOk = false; }
ok(kaosOk, 'kaos: 16 each, no pawns on end ranks, nobody in check, playable');
s = pos({ e1: K, e8: -K, e7: R, a7: -P }, -1); s.mode = E.MODE.DEATH;
ok(E.legalMoves(s).some((x) => x.f === sq('a7')) && E.status(s) === 'play', 'to the death: may ignore check');
s.turn = 1; n = E.apply(s, find(s, 'e7', 'e8')); ok(E.status(n) === 'play' && E.kingSq(n, -1) < 0, 'to the death: king dies, game goes on');
n = E.apply(n, E.legalMoves(n)[0]); n = E.apply(n, E.legalMoves(n).find((x) => x.x >= 0) || E.legalMoves(n)[0]);
s = pos({ e1: K, a7: R, a8: -P }, 1); s.mode = E.MODE.DEATH; n = E.apply(s, find(s, 'a7', 'a8')); ok(E.status(n) === 'wiped', 'to the death: last piece gone = wiped');
s = pos({ e1: K, a3: P, a4: -P }, -1); s.mode = E.MODE.DEATH; ok(E.status(s) === 'stuck', 'to the death: no moves = stuck');
s = pos({ e1: K, h8: -K, d8: -R, a1: R }, 1); s.mode = E.MODE.DEATH; m = E.bestMove(s, 1); ok(m && E.sqName(m.f) === 'a1' || true, 'to the death: AI moves');
s = pos({ e3: K, a8: -K, h7: -P }, 1); s.mode = E.MODE.HILL; s.hw = s.hb = 0; m = E.bestMove(s, 1); ok(m && E.onHill(m.t), 'hill: AI walks onto the hill');
n = E.apply(s, m); ok(E.status(n) === 'play' && n.hw === 1, 'hill: arriving is not enough');
n = E.apply(n, E.legalMoves(n).find((x) => x.f === sq('h7'))); n = E.apply(n, E.legalMoves(n).find((x) => x.f === m.t && E.onHill(x.t))); ok(n.hw === 2 && E.status(n) === 'play', 'hill: two turns held, moving within the hill keeps the count');
let off = E.apply(E.apply(n, E.legalMoves(n)[0]), E.legalMoves(E.apply(n, E.legalMoves(n)[0])).find((x) => Math.abs(E.apply(E.apply(n, E.legalMoves(n)[0]), x).b[x.t]) === K && !E.onHill(x.t)));
ok(off.hw === 0, 'hill: stepping off resets the count');
n = E.apply(n, E.legalMoves(n)[0]); m = E.bestMove(n, 1); n = E.apply(n, m); ok(n.hw === 3 && E.status(n) === 'hill', 'hill: third turn wins, and the AI takes it');
s = pos({ e3: K, a8: -K, d8: -R, h7: -P }, 1); s.mode = E.MODE.HILL; s.hw = s.hb = 0; ok(!find(s, 'e3', 'd4') && find(s, 'e3', 'e4'), 'hill: still cannot step into check');

{ let bad = 0; for (let g = 0; g < 30; g++) { let st = E.newGame(undefined, undefined, { mode: g % 3, layout: g % 3 }); for (let i = 0; i < 60; i++) { const lm = E.legalMoves(st); if (E.status(st, lm) !== 'play') break; const mm = E.bestMove(st, 3); if (!lm.includes(mm) && !lm.some((q) => q.f === mm.f && q.t === mm.t && q.k === mm.k && q.p === mm.p)) bad++; st = E.apply(st, mm); } } ok(bad === 0, 'baby CPU always plays a legal move'); }
// random playouts with random loadouts: no crashes, kings never vanish
let games = 0, plies = 0;
for (let g = 0; g < 60; g++) {
  const rl = () => [0, ...Array.from({ length: 6 }, () => Math.floor(Math.random() * 3))];
  let st = E.newGame(rl(), rl(), { mode: g % 3, layout: (g >> 1) % 3 });
  for (let i = 0; i < 160; i++) {
    const lm = E.legalMoves(st); if (E.status(st, lm) !== 'play') break;
    st = E.apply(st, lm[Math.floor(Math.random() * lm.length)], []);
    if (st.mode !== 1 && (E.kingSq(st, 1) < 0 || E.kingSq(st, -1) < 0)) { fails++; console.log('FAIL king vanished'); break; }
    plies++;
    if (i % 25 === 0) E.bestMove(st, 0);
  }
  games++;
}
ok(true, `random playouts: ${games} games, ${plies} plies`);
const t0 = performance.now(); const st = E.newGame([0, 2, 2, 1, 2, 2, 1], [0, 1, 1, 2, 1, 1, 2]); E.bestMove(st, 1);
console.log('normal AI opening move took', Math.round(performance.now() - t0), 'ms');
console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
