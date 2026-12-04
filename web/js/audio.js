// Sound: short effects and a music loop (generated with fal.ai, see tools/gen-audio.sh). Missing files stay silent.
const NAMES = ['die', 'promote', 'fuse', 'boom', 'slam', 'raise', 'whoosh', 'land', 'poof', 'jump', 'step', 'rumble', 'ghost', 'hit', 'dash', 'slash', 'charge', 'zap', 'cannon', 'check', 'mate', 'select', 'click', 'start', 'win', 'lose'];

export class Sfx {
  constructor() { this.buf = {}; this.muted = false; try { this.muted = localStorage.getItem('mg-mute') === '1'; } catch (e) { /* private mode */ } this.ctx = null; this.music = null; }
  async unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    this.ctx = new AC(); this.master = this.ctx.createGain(); this.master.gain.value = this.muted ? 0 : 1; this.master.connect(this.ctx.destination);
    NAMES.forEach((n) => this._load(n));
    this._load('music').then(() => this._music());
  }
  async _load(n) {
    try { const r = await fetch(`assets/sfx/${n}.mp3`); if (!r.ok) return; this.buf[n] = await this.ctx.decodeAudioData(await r.arrayBuffer()); } catch (e) { /* silent */ }
  }
  _music() {
    if (!this.buf.music || this.music) return;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = this.buf.music; s.loop = true; g.gain.value = 0.28; s.connect(g).connect(this.master); s.start(); this.music = s;
  }
  play(name, { vol = 1, rate = 1 } = {}) {
    if (!this.ctx || !this.buf[name] || this.muted) return;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = this.buf[name]; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g).connect(this.master); s.start();
  }
  toggle() { this.muted = !this.muted; try { localStorage.setItem('mg-mute', this.muted ? '1' : '0'); } catch (e) { /* ignore */ } if (this.master) this.master.gain.value = this.muted ? 0 : 1; return this.muted; }
}
