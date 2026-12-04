import { bestMove } from './engine.js';
self.onmessage = (e) => { const { state, level, id } = e.data; self.postMessage({ id, move: bestMove(state, level) }); };
