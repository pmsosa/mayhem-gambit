// The crews: three variants for each of the six chess pieces. Variant 0 always plays by classic rules.
// `yaw` turns the generated model so its front faces +Z; `h` is its height on a 1-unit tile.
export const TYPES = ['', 'p', 'n', 'b', 'r', 'q', 'k'];
export const TYPE_NAME = ['', 'Pawn', 'Knight', 'Bishop', 'Rook', 'Queen', 'King'];
export const GLYPH = ['', '♟', '♞', '♝', '♜', '♛', '♚'];

export const ROSTER = {
  1: [
    { id: 'p0', name: 'Grunt', tag: 'No tricks. Just numbers.', trait: 'Plays like a classic pawn.', h: 0.73 },
    { id: 'p1', name: 'Sprinter', tag: 'Never stops running.', trait: 'Can double-step from any rank, not just the first move.', h: 0.76 },
    { id: 'p2', name: 'Bomber', tag: 'Go on. Take him.', trait: 'When captured, blows up whoever took it. Kings and Mortars are immune.', h: 0.71 },
  ],
  2: [
    { id: 'n0', name: 'Raider', tag: 'Old reliable.', trait: 'Plays like a classic knight.', h: 0.94 },
    { id: 'n1', name: 'Outrider', tag: 'Always has an exit.', trait: 'Knight moves, plus a one-square sidestep up, down, left or right (no capture).', h: 0.97 },
    { id: 'n2', name: 'Stomper', tag: 'Lands like a wrecking ball.', trait: 'When it captures, enemy pawns right next to the landing square (not diagonal) are flattened too.', h: 0.99 },
  ],
  3: [
    { id: 'b0', name: 'Sniper', tag: 'Clean lines only.', trait: 'Plays like a classic bishop.', h: 1.12 },
    { id: 'b1', name: 'Phantom', tag: 'Walls are a suggestion.', trait: 'Slides straight through one friendly piece per move.', h: 1.13 },
    { id: 'b2', name: 'Drifter', tag: 'Goes where he likes.', trait: 'Bishop moves, plus a one-square sidestep up, down, left or right (no capture). Changes square colour at will.', h: 1.13 },
  ],
  4: [
    { id: 'r0', name: 'Bulwark', tag: 'A wall with opinions.', trait: 'Plays like a classic rook.', h: 0.87 },
    { id: 'r1', name: 'Ironclad', tag: 'Pawns bounce off.', trait: 'Pawns cannot capture it. Slides at most 5 squares.', h: 0.90 },
    { id: 'r2', name: 'Mortar', tag: 'Why walk?', trait: 'Captures by shelling: destroys the first enemy in line without moving. Rolls at most 3 squares. Safe from Bomber blasts.', h: 0.94 },
  ],
  5: [
    { id: 'q0', name: 'Matriarch', tag: 'Runs this dump.', trait: 'Plays like a classic queen.', h: 1.23 },
    { id: 'q1', name: 'Valkyrie', tag: 'Death from above.', trait: 'Queen moves, plus knight leaps (leaps cannot capture).', h: 1.23 },
    { id: 'q2', name: 'Reaper', tag: 'Every kill is a recruit.', trait: 'Each capture raises a pawn where she stood. Slides at most 4 squares.', h: 1.25, yaw: Math.PI / 2 },
  ],
  6: [
    { id: 'k0', name: 'Warlord', tag: 'Sits. Scowls. Wins.', trait: 'Plays like a classic king.', h: 1.30 },
    { id: 'k1', name: 'Trickster', tag: 'One card up the sleeve.', trait: 'Once per game, escapes with a knight leap (no capture).', h: 1.30 },
    { id: 'k2', name: 'Juggernaut', tag: 'Too big to hide.', trait: 'Strides up to 2 squares in any straight line. Cannot castle.', h: 1.32 },
  ],
};

export const TEAMS = {
  1: { name: 'SCORCH', hi: 0xffd84a, lo: 0xff5a1f, glow: 0xffa726, css: '#ffb52e', ink: '#ff5a1f' },
  '-1': { name: 'VENOM', hi: 0x8dfff0, lo: 0x4f7bff, glow: 0x35e0ff, css: '#35e0ff', ink: '#7a3cff' },
};

export const info = (type, variant) => ROSTER[type][variant];
export const randomLoadout = () => [0, 1, 2, 3, 4, 5, 6].map((t) => (t ? Math.floor(Math.random() * 3) : 0));
