// evaluated in the page: random games through the full choreography without drawing
async () => {
  const { G, E, stage } = MG; G.flip = false; let moves = 0, errs = [], kinds = {};
  const orig = console.error; console.error = (...a) => { errs.push(a.map(String).join(' ').slice(0, 300)); };
  for (let g = 0; g < 9; g++) {
    G.gmode = g % 3; G.layout = (g + 1) % 3; G.vs = '2p'; G.lo[1] = [0, ...Array.from({ length: 6 }, () => Math.floor(Math.random() * 3))]; G.lo[-1] = [0, ...Array.from({ length: 6 }, () => Math.floor(Math.random() * 3))];
    MG.start(); await MGframe(0.1, 40, false);
    for (let i = 0; i < 260 && G.mode === 'play'; i++) {
      const caps = G.legal.filter((m) => m.x >= 0), m = (caps.length && Math.random() < 0.7 ? caps : G.legal)[Math.floor(Math.random() * (caps.length && Math.random() < 0.7 ? caps.length : G.legal.length))] || G.legal[0];
      if (!m) break; const ev = []; const before = Array.from(G.state.b), lo = [G.state.lw.join(''), G.state.lb.join('')]; E.apply(G.state, m, ev); ev.forEach((e) => { kinds[e.k] = (kinds[e.k] || 0) + 1; });
      MG.doMove(m); let n = 0; while (G.busy && n++ < 400) await MGframe(0.05, 1, false); if (n >= 400) { errs.push('stuck on move ' + JSON.stringify(m) + ' ev ' + JSON.stringify(ev)); G.busy = false; break; }
      moves++;
      // board and actors must agree (not after the game ends: checkmate blows up the mated king's model on purpose)
      if (G.mode === 'play') for (let s = 0; s < 64; s++) { const a = stage.at[s], pc = G.state.b[s]; if ((!!a) !== (pc !== 0) || (a && (a.side * a.type !== pc))) { errs.push(`desync sq ${s} pc ${pc} actor ${a ? a.side * a.type : 0} after ${JSON.stringify(m)} mode ${G.gmode} layout ${G.layout} lo ${lo} ev ${JSON.stringify(ev)} before ${before.join(',')}`); i = 999; break; } }
    }
    await MGframe(0.1, 30, false); (window.__ends = window.__ends || []).push(`${g % 3}/${(g + 1) % 3}:${G.mode === 'end' ? document.getElementById('endA').textContent + ' ' + document.getElementById('endB').textContent : 'unfinished'}`);
  }
  console.error = orig;
  return { moves, kinds, ends: (window.__ends || []), errs: errs.slice(0, 8), actors: stage.actors.size };
}
