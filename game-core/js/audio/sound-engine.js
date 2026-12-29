// Âm thanh tổng hợp bằng Web Audio (0 KB file âm thanh). Có bật/tắt SFX & nhạc nền.
export class SoundEngine {
  constructor() {
    this.ctx = null; this.sfxOn = true; this.musicOn = true;
    this.master = null; this.musicTimer = null; this.step = 0;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain(); this.master.gain.value = 0.55;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    if (this.musicOn) this.startMusic();
  }

  setSfx(on) { this.sfxOn = !!on; }
  setMusic(on) { this.musicOn = !!on; if (on) this.startMusic(); else this.stopMusic(); }

  tone(freq, dur = 0.12, type = 'sine', vol = 0.25, slideTo = null, delay = 0, bus = null) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(bus || this.master);
    o.start(t); o.stop(t + dur + 0.03);
  }

  noise(dur = 0.2, vol = 0.3, hp = 300) {
    if (!this.ctx) return;
    const n = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = this.ctx.createBufferSource(); s.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp;
    const g = this.ctx.createGain(); g.gain.value = vol;
    s.connect(f); f.connect(g); g.connect(this.master); s.start();
  }

  play(name, data = {}) {
    if (!this.sfxOn || !this.ctx) return;
    switch (name) {
      case 'shoot': {
        const c = data.cannon || 'wooden';
        if (c === 'tesla') { this.tone(900, 0.14, 'sawtooth', 0.12, 180); this.noise(0.08, 0.2, 2500); }
        else if (c === 'magma' || c === 'inferno') { this.tone(150, 0.2, 'square', 0.16, 55); this.noise(0.2, 0.28, 180); }
        else if (c === 'emerald' || c === 'frostfang') { this.tone(760, 0.16, 'triangle', 0.2, 1400); this.tone(1500, 0.1, 'sine', 0.08, 720, 0.03); }
        else if (c === 'obsidian') { this.tone(120, 0.18, 'sawtooth', 0.18, 45); this.tone(240, 0.12, 'triangle', 0.14, 90); }
        else if (c === 'plasma') { this.tone(1400, 0.14, 'sine', 0.16, 320); this.tone(2000, 0.1, 'sawtooth', 0.07, 450); }
        else if (c === 'dragonlord') { this.tone(220, 0.22, 'sawtooth', 0.16, 80); this.tone(660, 0.16, 'triangle', 0.16, 1320, 0.03); }
        else if (c === 'bone') { this.tone(300, 0.1, 'square', 0.14, 120); this.tone(200, 0.1, 'triangle', 0.2, 90); }
        else { this.tone(420, 0.12, 'triangle', 0.22, 160); }
        break;
      }
      case 'bounce': this.tone(520, 0.06, 'square', 0.08, 380); break;
      case 'land': this.tone(180, 0.06, 'sine', 0.2, 120); break;
      case 'pop': {
        const lvl = Math.min(8, data.combo || 1);
        const base = 440 * Math.pow(1.0595, lvl * 2);
        this.tone(base, 0.12, 'sine', 0.25, base * 1.5);
        this.tone(base * 1.5, 0.1, 'triangle', 0.12, null, 0.05);
        break;
      }
      case 'fall': this.tone(900, 0.4, 'sine', 0.1, 200); break;
      case 'basket': case 'coin': case 'gold': this.tone(1200, 0.08, 'square', 0.1); this.tone(1700, 0.12, 'square', 0.1, null, 0.07); break;
      case 'bomb': this.noise(0.5, 0.5, 80); this.tone(110, 0.4, 'sawtooth', 0.3, 40); break;
      case 'freeze': [1200, 1500, 1900].forEach((f, i) => this.tone(f, 0.25, 'sine', 0.12, null, i * 0.07)); break;
      case 'laser': this.tone(1500, 0.3, 'sawtooth', 0.08, 600); break;
      case 'click': case 'swap': this.tone(660, 0.05, 'square', 0.1); break;
      case 'buy': this.tone(880, 0.08, 'triangle', 0.2); this.tone(1320, 0.14, 'triangle', 0.2, null, 0.08); break;
      case 'win': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.28, 'triangle', 0.22, null, i * 0.13)); break;
      case 'lose': [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.3, 'sawtooth', 0.12, null, i * 0.16)); break;
      case 'drop': this.tone(120, 0.25, 'square', 0.15, 70); break;
      default: break;
    }
  }

  startMusic() {
    if (!this.ctx || this.musicTimer) return;
    const notes = [261.6, 293.7, 329.6, 392, 440, 523.3];
    const pattern = [0, 2, 4, 2, 1, 3, 5, 3, 0, 2, 4, 5, 4, 2, 1, 0];
    this.musicTimer = setInterval(() => {
      if (!this.musicOn || !this.ctx || this.ctx.state !== 'running') return;
      const i = pattern[this.step % pattern.length];
      this.tone(notes[i], 0.32, 'triangle', 0.05);
      if (this.step % 4 === 0) this.tone(notes[i] / 2, 0.5, 'sine', 0.06);
      this.step++;
    }, 260);
  }
  stopMusic() { if (this.musicTimer) { clearInterval(this.musicTimer); this.musicTimer = null; } }
}
