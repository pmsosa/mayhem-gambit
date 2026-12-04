// Mayhem Gambit rules engine. Pure logic, no DOM: used by the page, the AI worker and the tests.
// Squares are 0..63, sq = rank*8 + file, rank 0 is White's home rank. White moves "up" (+8).
// Board cells: 0 empty, +type for White, -type for Black.

export const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
export const WHITE = 1, BLACK = -1;

// Move kinds
export const NORMAL = 0, DOUBLE = 1, EP = 2, CASTLE_K = 3, CASTLE_Q = 4, SHOOT = 5, LEAP = 6;

// Variant indexes per piece type (0 is always the classic piece).
export const V = {
  SPRINTER: 1, BOMBER: 2,      // pawn
  OUTRIDER: 1, STOMPER: 2,     // knight
  PHANTOM: 1, DRIFTER: 2,      // bishop
  IRONCLAD: 1, MORTAR: 2,      // rook
  VALKYRIE: 1, REAPER: 2,      // queen
  TRICKSTER: 1, JUGGERNAUT: 2, // king
};

const KN = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const ALL8 = ORTH.concat(DIAG);

export function defaultLoadout() { return [0, 0, 0, 0, 0, 0, 0]; }

// Game modes and starting layouts
export const MODE = { CLASSIC: 0, DEATH: 1, HILL: 2 };       // DEATH: no check, wipe out every piece. HILL: also win by walking your king to the centre.
export const LAYOUT = { CLASSIC: 0, REMIX: 1, KAOS: 2 };     // REMIX: back ranks shuffled (mirrored). KAOS: everything anywhere.
export const HILL_HOLD = 3; // turns in a row a king must end on the hill to win
export const onHill = (sq) => sq === 27 || sq === 28 || sq === 35 || sq === 36;

export function newGame(loW = defaultLoadout(), loB = defaultLoadout(), opts = {}) {
  const s = { b: new Int8Array(64), turn: WHITE, castle: 0, ep: -1, leap: 0, half: 0, lw: loW, lb: loB, mode: opts.mode | 0, hw: 0, hb: 0 };
  const rnd = opts.rng || Math.random, layout = opts.layout | 0, b = s.b;
  const back = [R, N, B, Q, K, B, N, R];
  if (layout === LAYOUT.KAOS) {
    for (let tries = 0; tries < 500; tries++) {
      b.fill(0);
      for (const side of [1, -1]) for (const t of [K, Q, R, R, B, B, N, N, P, P, P, P, P, P, P, P]) {
        for (;;) { const q = Math.floor(rnd() * 64), r = q >> 3; if (b[q] !== 0) continue; if (t === P && (r === 0 || r === 7)) continue; if (t === K && onHill(q)) continue; b[q] = side * t; break; }
      }
      // nobody starts in check (or, to the death, with the king already hanging), and White can move
      if (!inCheck(s, WHITE) && !inCheck(s, BLACK) && legalMoves(s).length) break;
    }
  } else {
    if (layout === LAYOUT.REMIX) for (let i = 7; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [back[i], back[j]] = [back[j], back[i]]; }
    for (let f = 0; f < 8; f++) { b[f] = back[f]; b[8 + f] = P; b[56 + f] = -back[f]; b[48 + f] = -P; }
  }
  // castling only where king and rook happen to stand on their classic squares
  if (b[4] === K) { if (b[7] === R) s.castle |= 1; if (b[0] === R) s.castle |= 2; }
  if (b[60] === -K) { if (b[63] === -R) s.castle |= 4; if (b[56] === -R) s.castle |= 8; }
  return s;
}

export function clone(s) {
  return { b: s.b.slice(), turn: s.turn, castle: s.castle, ep: s.ep, leap: s.leap, half: s.half, lw: s.lw, lb: s.lb, mode: s.mode, hw: s.hw, hb: s.hb };
}

export const variantOf = (s, piece) => (piece > 0 ? s.lw : s.lb)[piece > 0 ? piece : -piece];

export function key(s) {
  return s.b.join('') + '|' + s.turn + '|' + s.castle + '|' + s.ep + '|' + s.leap + '|' + s.hw + s.hb;
}

function mv(f, t, k, x, p) { return { f, t, k, x, p: p || 0 }; }

// Pseudo-legal moves for `side`. `x` on a move is the square of the piece it captures (-1 if none).
export function gen(s, side, capsOnly = false) {
  const b = s.b, out = [];
  const lo = side > 0 ? s.lw : s.lb, elo = side > 0 ? s.lb : s.lw;
  for (let f = 0; f < 64; f++) {
    const pc = b[f];
    if (pc === 0 || (pc > 0) !== (side > 0)) continue;
    const t = pc > 0 ? pc : -pc, r = f >> 3, c = f & 7, v = lo[t];
    switch (t) {
      case P: {
        const dir = side * 8, last = side > 0 ? 7 : 0, home = side > 0 ? 1 : 6;
        const one = f + dir;
        if (!capsOnly && one >= 0 && one < 64 && b[one] === 0) {
          pushPawn(out, f, one, NORMAL, -1, last);
          const two = one + dir;
          if (two >= 0 && two < 64 && b[two] === 0 && (r === home || v === V.SPRINTER)) pushPawn(out, f, two, DOUBLE, -1, last);
        }
        for (const dc of [-1, 1]) {
          const cc = c + dc;
          if (cc < 0 || cc > 7) continue;
          const to = one + dc;
          if (to < 0 || to > 63) continue;
          const tp = b[to];
          if (tp !== 0 && (tp > 0) !== (side > 0)) {
            if ((tp === R || tp === -R) && elo[R] === V.IRONCLAD) continue; // pawns bounce off plating
            pushPawn(out, f, to, NORMAL, to, last);
          } else if (to === s.ep && tp === 0) {
            const vic = to - dir;
            if (b[vic] === -side * P) out.push(mv(f, to, EP, vic));
          }
        }
        break;
      }
      case N: {
        for (const [dr, dc] of KN) step(b, out, side, f, r + dr, c + dc, capsOnly, true);
        if (v === V.OUTRIDER && !capsOnly) for (const [dr, dc] of ORTH) step(b, out, side, f, r + dr, c + dc, false, false);
        break;
      }
      case B: {
        slide(b, out, side, f, r, c, DIAG, 8, capsOnly, v === V.PHANTOM);
        if (v === V.DRIFTER && !capsOnly) for (const [dr, dc] of ORTH) step(b, out, side, f, r + dr, c + dc, false, false);
        break;
      }
      case R: {
        if (v === V.MORTAR) mortar(b, out, side, f, r, c, capsOnly);
        else slide(b, out, side, f, r, c, ORTH, v === V.IRONCLAD ? 5 : 8, capsOnly, false);
        break;
      }
      case Q: {
        slide(b, out, side, f, r, c, ALL8, v === V.REAPER ? 4 : 8, capsOnly, false);
        if (v === V.VALKYRIE && !capsOnly) for (const [dr, dc] of KN) step(b, out, side, f, r + dr, c + dc, false, false);
        break;
      }
      case K: {
        if (v === V.JUGGERNAUT) slide(b, out, side, f, r, c, ALL8, 2, capsOnly, false);
        else for (const [dr, dc] of ALL8) step(b, out, side, f, r + dr, c + dc, capsOnly, true);
        if (!capsOnly) {
          if (v === V.TRICKSTER && !(s.leap & (side > 0 ? 1 : 2))) {
            for (const [dr, dc] of KN) {
              const rr = r + dr, cc = c + dc;
              if (rr < 0 || rr > 7 || cc < 0 || cc > 7) continue;
              if (b[rr * 8 + cc] === 0) out.push(mv(f, rr * 8 + cc, LEAP, -1));
            }
          }
          if (v !== V.JUGGERNAUT) castles(s, out, side, f);
        }
        break;
      }
    }
  }
  return out;
}

function pushPawn(out, f, to, k, x, last) {
  if ((to >> 3) === last) { for (const p of [Q, N, R, B]) out.push(mv(f, to, k === DOUBLE ? NORMAL : k, x, p)); }
  else out.push(mv(f, to, k, x));
}

// single step / leap. canCap=false means "move only to empty squares".
function step(b, out, side, f, rr, cc, capsOnly, canCap) {
  if (rr < 0 || rr > 7 || cc < 0 || cc > 7) return;
  const to = rr * 8 + cc, tp = b[to];
  if (tp === 0) { if (!capsOnly) out.push(mv(f, to, NORMAL, -1)); }
  else if (canCap && (tp > 0) !== (side > 0)) out.push(mv(f, to, NORMAL, to));
}

function slide(b, out, side, f, r, c, dirs, range, capsOnly, phase) {
  for (const [dr, dc] of dirs) {
    let rr = r + dr, cc = c + dc, n = 0, ghosted = !phase;
    while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && n < range) {
      const to = rr * 8 + cc, tp = b[to];
      if (tp === 0) { if (!capsOnly) out.push(mv(f, to, NORMAL, -1)); }
      else if ((tp > 0) !== (side > 0)) { out.push(mv(f, to, NORMAL, to)); break; }
      else if (!ghosted) ghosted = true; // Phantom: slip through one friend
      else break;
      rr += dr; cc += dc; n++;
    }
  }
}

function mortar(b, out, side, f, r, c, capsOnly) {
  for (const [dr, dc] of ORTH) {
    let rr = r + dr, cc = c + dc, n = 0;
    while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
      const to = rr * 8 + cc, tp = b[to];
      if (tp === 0) { if (!capsOnly && n < 3) out.push(mv(f, to, NORMAL, -1)); }
      else { if ((tp > 0) !== (side > 0)) out.push(mv(f, to, SHOOT, to)); break; }
      rr += dr; cc += dc; n++;
    }
  }
}

function castles(s, out, side, f) {
  const b = s.b, home = side > 0 ? 4 : 60;
  if (f !== home) return;
  const kBit = side > 0 ? 1 : 4, qBit = side > 0 ? 2 : 8;
  if (!(s.castle & (kBit | qBit))) return;
  const rook = side * R;
  if ((s.castle & kBit) && b[home + 3] === rook && b[home + 1] === 0 && b[home + 2] === 0 &&
    !attacked(s, home, -side) && !attacked(s, home + 1, -side) && !attacked(s, home + 2, -side)) out.push(mv(f, home + 2, CASTLE_K, -1));
  if ((s.castle & qBit) && b[home - 4] === rook && b[home - 1] === 0 && b[home - 2] === 0 && b[home - 3] === 0 &&
    !attacked(s, home, -side) && !attacked(s, home - 1, -side) && !attacked(s, home - 2, -side)) out.push(mv(f, home - 2, CASTLE_Q, -1));
}

// Could `by` capture a king standing on `sq`?
export function attacked(s, sq, by) {
  const b = s.b, keep = b[sq];
  b[sq] = -by * K;
  const caps = gen(s, by, true);
  b[sq] = keep;
  for (let i = 0; i < caps.length; i++) if (caps[i].x === sq) return true;
  return false;
}

export function kingSq(s, side) {
  const k = side * K, b = s.b;
  for (let i = 0; i < 64; i++) if (b[i] === k) return i;
  return -1;
}

export function inCheck(s, side) {
  const k = kingSq(s, side);
  if (k < 0) return true;
  const caps = gen(s, -side, true);
  for (let i = 0; i < caps.length; i++) if (caps[i].x === k) return true;
  return false;
}

// Apply a move, returning a new state. If `ev` is an array it receives the things that happened, in order,
// for the renderer: move / shoot / capture / explode / stomp / spawn / castle / promote.
export function apply(s, m, ev) {
  const n = clone(s), b = n.b;
  const pc = b[m.f], side = pc > 0 ? 1 : -1, t = pc > 0 ? pc : -pc;
  const lo = side > 0 ? s.lw : s.lb, elo = side > 0 ? s.lb : s.lw;
  n.ep = -1; n.half++; n.turn = -s.turn;
  const victim = m.x >= 0 ? b[m.x] : 0, vt = victim > 0 ? victim : -victim;

  if (m.k === SHOOT) {
    if (ev) ev.push({ k: 'shoot', from: m.f, to: m.x, piece: pc });
    b[m.x] = 0; n.half = 0;
    if (ev) ev.push({ k: 'capture', sq: m.x, piece: victim, by: m.f, ranged: true });
  } else {
    if (victim) { b[m.x] = 0; n.half = 0; }
    b[m.f] = 0; b[m.t] = m.p ? side * m.p : pc;
    if (ev) {
      ev.push({ k: 'move', from: m.f, to: m.t, piece: pc, kind: m.k, hit: m.x });
      if (victim) ev.push({ k: 'capture', sq: m.x, piece: victim, by: m.t, ep: m.k === EP });
    }
    if (t === P) { n.half = 0; if (m.k === DOUBLE) n.ep = m.f + side * 8; }
    if (m.k === CASTLE_K) { b[m.t - 1] = b[m.t + 1]; b[m.t + 1] = 0; if (ev) ev.push({ k: 'castle', from: m.t + 1, to: m.t - 1, piece: side * R }); }
    if (m.k === CASTLE_Q) { b[m.t + 1] = b[m.t - 2]; b[m.t - 2] = 0; if (ev) ev.push({ k: 'castle', from: m.t - 2, to: m.t + 1, piece: side * R }); }
    if (m.k === LEAP) n.leap |= side > 0 ? 1 : 2;
    if (m.p && ev) ev.push({ k: 'promote', sq: m.t, piece: side * m.p });

    if (victim) {
      if (vt === P && elo[P] === V.BOMBER && t !== K) {
        // Bomber: takes the killer along. Kings shrug it off.
        b[m.t] = 0;
        if (ev) ev.push({ k: 'explode', sq: m.t, at: m.x, piece: m.p ? side * m.p : pc });
      } else {
        if (t === N && lo[N] === V.STOMPER) {
          const hit = [], r = m.t >> 3, c = m.t & 7;
          for (const [dr, dc] of ORTH) {
            const rr = r + dr, cc = c + dc;
            if (rr < 0 || rr > 7 || cc < 0 || cc > 7) continue;
            const q = rr * 8 + cc;
            if (b[q] === -side * P) { b[q] = 0; hit.push(q); }
          }
          if (ev) ev.push({ k: 'stomp', sq: m.t, victims: hit, piece: -side * P });
        }
        if (t === Q && lo[Q] === V.REAPER) {
          const r = m.f >> 3;
          if (r > 0 && r < 7) { b[m.f] = side * P; if (ev) ev.push({ k: 'spawn', sq: m.f, piece: side * P, by: m.t }); }
        }
      }
    }
  }

  // King of the Hill: count the mover's turns in a row that end with the king on the hill
  if (s.mode === MODE.HILL) { const held = onHill(kingSq(n, side)); if (side > 0) n.hw = held ? s.hw + 1 : 0; else n.hb = held ? s.hb + 1 : 0; }

  // castling rights
  if (t === K && m.k !== SHOOT) n.castle &= side > 0 ? ~3 : ~12;
  if (n.castle) {
    if (b[7] !== R) n.castle &= ~1;
    if (b[0] !== R) n.castle &= ~2;
    if (b[63] !== -R) n.castle &= ~4;
    if (b[56] !== -R) n.castle &= ~8;
    if (m.k !== SHOOT) { // a rook that left its corner and another rook arriving must not restore rights
      if (m.f === 7 || m.t === 7) n.castle &= ~1;
      if (m.f === 0 || m.t === 0) n.castle &= ~2;
      if (m.f === 63 || m.t === 63) n.castle &= ~4;
      if (m.f === 56 || m.t === 56) n.castle &= ~8;
    }
  }
  return n;
}

export function legalMoves(s) {
  const side = s.turn, out = [];
  if (s.mode === MODE.DEATH) return gen(s, side, false); // no check to the death: the king is just another body
  for (const m of gen(s, side, false)) {
    const n = apply(s, m);
    if (!inCheck(n, side)) out.push(m);
  }
  return out;
}

// 'play', or how it ended. checkmate / wiped / stuck / hill: the side that just moved wins.
// points: 50 quiet moves to the death, most material left wins (see material()). The rest are draws.
export function status(s, legal) {
  legal = legal || legalMoves(s);
  if (s.mode === MODE.DEATH) {
    let mine = 0; for (let i = 0; i < 64; i++) if (s.b[i] * s.turn > 0) mine++;
    if (!mine) return 'wiped';
    if (legal.length === 0) return 'stuck';
    return s.half >= 100 ? 'points' : 'play';
  }
  if (s.mode === MODE.HILL && (s.turn > 0 ? s.hb : s.hw) >= HILL_HOLD) return 'hill';
  if (legal.length === 0) return inCheck(s, s.turn) ? 'checkmate' : 'stalemate';
  if (s.half >= 100) return 'draw50';
  let others = 0;
  for (let i = 0; i < 64; i++) { const p = s.b[i]; if (p !== 0 && p !== K && p !== -K) others++; }
  if (others === 0) return 'material';
  return 'play';
}
// White's material minus Black's (kings count as pieces here)
export function material(s) {
  let sc = 0;
  for (let i = 0; i < 64; i++) { const pc = s.b[i]; if (!pc) continue; const side = pc > 0 ? 1 : -1, t = pc * side; sc += side * (t === K ? 400 : VAL[t][(side > 0 ? s.lw : s.lb)[t]]); }
  return sc;
}

export const sqName = (sq) => 'abcdefgh'[sq & 7] + ((sq >> 3) + 1);

export function perft(s, d) {
  if (d === 0) return 1;
  let n = 0;
  for (const m of legalMoves(s)) n += perft(apply(s, m), d - 1);
  return n;
}

// ---------------------------------------------------------------- AI
const VAL = [
  null,
  [100, 118, 135],   // pawn: grunt, sprinter, bomber
  [320, 350, 380],   // knight: raider, outrider, stomper
  [330, 365, 370],   // bishop: sniper, phantom, drifter
  [500, 500, 520],   // rook: bulwark, ironclad, mortar
  [900, 1000, 880],  // queen: matriarch, valkyrie, reaper
  [0, 0, 0],
];
const CENTER = new Int8Array(64);
for (let i = 0; i < 64; i++) { const r = i >> 3, c = i & 7; CENTER[i] = 6 - Math.round(Math.abs(3.5 - r) + Math.abs(3.5 - c)); }
export const MATE = 100000;

export function evaluate(s) {
  const b = s.b, death = s.mode === MODE.DEATH, hill = s.mode === MODE.HILL; let sc = 0, wk = false, bk = false, wn = 0, bn = 0;
  for (let i = 0; i < 64; i++) {
    const pc = b[i]; if (pc === 0) continue;
    const side = pc > 0 ? 1 : -1, t = pc * side;
    if (side > 0) wn++; else bn++;
    if (t === K) {
      if (side > 0) wk = true; else bk = true;
      sc += death ? side * 400 : hill ? side * CENTER[i] * 28 : -side * CENTER[i] * 4;
      continue;
    }
    let v = VAL[t][(side > 0 ? s.lw : s.lb)[t]];
    if (t === P) { const adv = side > 0 ? (i >> 3) - 1 : 6 - (i >> 3); v += adv * adv * 2 + CENTER[i] * 2; }
    else v += CENTER[i] * (t === N || t === B ? 5 : 2);
    sc += side * v;
  }
  if (hill) sc += (s.hw - s.hb) * 220;
  if (death) { if (!wn) return -MATE * s.turn; if (!bn) return MATE * s.turn; }
  else { if (!wk) return -MATE * s.turn; if (!bk) return MATE * s.turn; }
  return sc * s.turn;
}

function order(s, moves) {
  const b = s.b;
  for (const m of moves) {
    let sc = 0;
    if (m.x >= 0) { const v = b[m.x], a = b[m.f]; sc = 1000 + (v > 0 ? v : -v) * 10 - (a > 0 ? a : -a); }
    if (m.p) sc += 800 + m.p;
    m.o = sc;
  }
  moves.sort((a, c) => c.o - a.o);
  return moves;
}

class Timeout extends Error {}

// Negamax on pseudo-legal moves; capturing the king ends the line.
function search(s, d, alpha, beta, ply, ctx) {
  if ((++ctx.nodes & 1023) === 0 && performance.now() > ctx.deadline) throw new Timeout();
  const me = s.turn, death = s.mode === MODE.DEATH;
  if (s.mode === MODE.HILL && (me > 0 ? s.hb : s.hw) >= HILL_HOLD) return -(MATE - ply); // they held the hill long enough
  const caps = d <= 0;
  if (caps) {
    const stand = evaluate(s);
    if (ply >= ctx.maxPly || stand >= beta) return stand;
    if (stand > alpha) alpha = stand;
  }
  const moves = order(s, gen(s, me, caps));
  const ek = -me * K;
  if (!death) for (const m of moves) if (m.x >= 0 && s.b[m.x] === ek) return MATE - ply;
  if (!caps && moves.length === 0) return death ? -(MATE - ply) : 0;
  let best = caps ? alpha : -Infinity;
  for (const m of moves) {
    const n = apply(s, m);
    if (!death && kingSq(n, me) < 0) continue; // blew up our own king somehow: not allowed
    const v = -search(n, d - 1, -beta, -alpha, ply + 1, ctx);
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}

// level: 0 easy, 1 normal, 2 hard, 3 baby
export function bestMove(s, level = 1) {
  const legal = order(s, legalMoves(s));
  if (legal.length === 0) return null;
  if (level === 3) {
    // Baby: wanders about. Mostly quiet random moves, now and then a random capture; it never looks ahead,
    // so it walks into forks, hangs pieces and misses mates.
    const quiet = legal.filter((m) => m.x < 0), caps = legal.filter((m) => m.x >= 0);
    const pool = caps.length && (quiet.length === 0 || Math.random() < 0.2) ? caps : quiet;
    return pool[Math.floor(Math.random() * pool.length)];
  }
  const cfg = [{ depth: 1, ms: 300, noise: 90 }, { depth: 3, ms: 1200, noise: 12 }, { depth: 5, ms: 3500, noise: 0 }][level];
  const ctx = { nodes: 0, deadline: performance.now() + cfg.ms, maxPly: 0 };
  let best = legal[0], scores = null;
  try {
    for (let d = 1; d <= cfg.depth; d++) {
      ctx.maxPly = d + 4;
      const cur = [];
      let alpha = -Infinity, top = null;
      for (const m of legal) {
        const v = -search(apply(s, m), d - 1, -Infinity, -alpha + 1 + cfg.noise, 1, ctx);
        cur.push([m, v]);
        if (v > alpha) { alpha = v; top = m; }
      }
      scores = cur; best = top;
      // search the previous best first next time
      legal.sort((a, c) => (c === best) - (a === best));
      if (alpha > MATE - 50) break;
    }
  } catch (e) { if (!(e instanceof Timeout)) throw e; }
  if (cfg.noise && scores) {
    let top = -Infinity, pick = best;
    for (const [m, v] of scores) { const j = v + Math.random() * cfg.noise; if (j > top) { top = j; pick = m; } }
    best = pick;
  }
  return best;
}
