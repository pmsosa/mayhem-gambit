// Sound: short effects and a shuffled music playlist (generated with fal.ai, see tools/gen-audio.sh). Missing files stay silent.
const TRACKS = ['music', 'music2', 'music3', 'music4', 'music5'];
const TRACK_SECONDS = 180; // each song loops for about this long before the next one comes in
const NAMES = ['die', 'promote', 'fuse', 'boom', 'slam', 'raise', 'whoosh', 'land', 'poof', 'jump', 'step', 'rumble', 'ghost', 'hit', 'dash', 'slash', 'charge', 'zap', 'cannon', 'check', 'mate', 'select', 'click', 'start', 'win', 'lose'];

export class Sfx {
  constructor() { this.buf = {}; this.muted = false; try { this.muted = localStorage.getItem('mg-mute') === '1'; } catch (e) { /* private mode */ } this.ctx = null; this.music = null; }
  async unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    this.ctx = new AC(); this.master = this.ctx.createGain(); this.master.gain.value = this.muted ? 0 : 1; this.master.connect(this.ctx.destination);
    NAMES.forEach((n) => this._load(n));
    this.nextTrack();
  }
  async _load(n) {
    try { const r = await fetch(`assets/sfx/${n}.mp3`); if (!r.ok) return; this.buf[n] = await this.ctx.decodeAudioData(await r.arrayBuffer()); } catch (e) { /* silent */ }
  }
  // Play another track, never the same one twice in a row; tracks load the first time they are needed.
  // A track loops a whole number of times (about TRACK_SECONDS in all), then hands over.
  async nextTrack() {
    if (!this.ctx || this.switching) return; this.switching = true;
    const pool = TRACKS.filter((t) => t !== this.track && !(this.bad || []).includes(t));
    // the opener is always the first track (the most aggressive one); after that it is random
    const name = !this.track && pool.includes(TRACKS[0]) ? TRACKS[0] : pool[Math.floor(Math.random() * pool.length)];
    if (name && !this.buf[name]) await this._load(name);
    this.switching = false;
    if (!name) return;
    if (!this.buf[name]) { (this.bad = this.bad || []).push(name); return this.nextTrack(); }
    const now = this.ctx.currentTime;
    clearTimeout(this.timer);
    if (this.music) { const old = this.music; old.gain.gain.setValueAtTime(old.gain.gain.value, now); old.gain.gain.linearRampToValueAtTime(0, now + 0.8); old.src.stop(now + 0.85); }
    const src = this.ctx.createBufferSource(), gain = this.ctx.createGain(); src.buffer = this.buf[name];
    gain.gain.setValueAtTime(0, now); gain.gain.linearRampToValueAtTime(0.28, now + 1.2); src.loop = true; src.connect(gain).connect(this.master); src.start();
    const loops = Math.max(1, Math.round(TRACK_SECONDS / src.buffer.duration));
    this.timer = setTimeout(() => this.nextTrack(), (loops * src.buffer.duration - 0.8) * 1000);
    this.music = { src, gain }; this.track = name;
  }
  play(name, { vol = 1, rate = 1 } = {}) {
    if (!this.ctx || !this.buf[name] || this.muted) return;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = this.buf[name]; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g).connect(this.master); s.start();
  }
  toggle() { this.muted = !this.muted; try { localStorage.setItem('mg-mute', this.muted ? '1' : '0'); } catch (e) { /* ignore */ } if (this.master) this.master.gain.value = this.muted ? 0 : 1; return this.muted; }
}
