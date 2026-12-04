// Tiny tween/timeline helper with a global time scale (hit-stop and slow motion).
export const time = { now: 0, dt: 0, real: 0, rdt: 0, slow: 1, stopUntil: 0, scale: 1 };
const tweens = new Set();

export const E = {
  lin: (t) => t,
  in2: (t) => t * t,
  in3: (t) => t * t * t,
  out2: (t) => 1 - (1 - t) * (1 - t),
  out3: (t) => 1 - Math.pow(1 - t, 3),
  out5: (t) => 1 - Math.pow(1 - t, 5),
  io: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  outBack: (t) => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2),
  inBack: (t) => 2.70158 * t * t * t - 1.70158 * t * t,
  outElastic: (t) => (t === 0 || t === 1 ? t : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (2 * Math.PI / 3)) + 1),
  outBounce: (t) => {
    const n = 7.5625, d = 2.75;
    if (t < 1 / d) return n * t * t;
    if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
    if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
    return n * (t -= 2.625 / d) * t + 0.984375;
  },
  // 0 -> 1 -> 0
  arc: (t) => 4 * t * (1 - t),
  pulse: (t) => Math.sin(t * Math.PI),
};

export function update(realDt) {
  time.rdt = realDt; time.real += realDt;
  time.scale = time.real < time.stopUntil ? 0.02 : time.slow;
  time.dt = realDt * time.scale; time.now += time.dt;
  for (const tw of tweens) {
    tw.t += (tw.real ? realDt : time.dt) / tw.dur;
    const t = tw.t >= 1 ? 1 : tw.t;
    try { tw.fn(tw.ease(t), t); } catch (e) { console.error(e); tw.t = 1; }
    if (tw.t >= 1) { tweens.delete(tw); tw.res(); }
  }
}

// fn(easedT, rawT). Resolves when done.
export function tween(dur, fn, ease = E.io, real = false) {
  if (dur <= 0) { fn(ease(1), 1); return Promise.resolve(); }
  return new Promise((res) => tweens.add({ t: 0, dur, fn, ease, res, real }));
}
export const wait = (d, real = false) => tween(d, () => {}, E.lin, real);
export const hitstop = (sec) => { time.stopUntil = Math.max(time.stopUntil, time.real + sec); };
export function slowmo(scale, sec) {
  time.slow = scale;
  return tween(sec, () => {}, E.lin, true).then(() => tween(0.25, (k) => { time.slow = scale + (1 - scale) * k; }, E.in2, true));
}
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
