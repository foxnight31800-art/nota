// Lecteur : synthèse WebAudio multi-timbres + audio original, ordonnanceur précis
const TIMBRES = {
  piano: { h: (n) => 1 / n ** 1.6 * (n === 1 ? 1 : 0.9), det: [-3, 3], a: 0.004, perc: true, tau: 1.6, rel: 0.18, b0: 9, b1: 2.2, ft: 0.5, vol: 1 },
  pluck: { h: (n) => 1 / n ** 1.2, det: [-4, 4], a: 0.003, perc: true, tau: 0.9, rel: 0.12, b0: 12, b1: 1.6, ft: 0.25, vol: 0.9 },
  organ: { h: (n) => ([1, 2, 3, 4, 6, 8].includes(n) ? 1 / n ** 0.8 : 0), det: [0, 5], a: 0.02, sus: 0.85, rel: 0.12, b0: 10, b1: 8, ft: 1, vol: 0.55 },
  string: { h: (n) => 1 / n, det: [-6, 6], a: 0.08, sus: 0.8, rel: 0.25, b0: 6, b1: 4.5, ft: 0.6, vol: 0.55 },
  flute: { h: (n) => (n === 1 ? 1 : n === 2 ? 0.25 : n === 3 ? 0.08 : 0.02 / n), det: [0], a: 0.05, sus: 0.9, rel: 0.12, b0: 8, b1: 6, ft: 1, vol: 0.8 },
  reed: { h: (n) => (n % 2 ? 1 / n : 0.35 / n), det: [-3, 3], a: 0.03, sus: 0.85, rel: 0.1, b0: 7, b1: 4, ft: 0.5, vol: 0.6 },
  brass: { h: (n) => 1 / n ** 0.9, det: [-4, 4], a: 0.04, sus: 0.85, rel: 0.12, b0: 2.5, b1: 6, ft: 0.08, vol: 0.55 },
  voice: { h: (n) => (n === 1 ? 1 : n === 2 ? 0.5 : n === 3 ? 0.35 : n < 7 ? 0.12 : 0.02), det: [-5, 5], a: 0.06, sus: 0.85, rel: 0.15, b0: 6, b1: 4, ft: 1, vol: 0.7 },
};

export class Player {
  constructor() {
    this.ctx = null; this.events = []; this.rate = 1; this.playing = false; this.pos = 0;
    this.voices = new Set(); this.mode = 'synth'; this.timbre = 'piano'; this.audioBuf = null;
    this.duration = 0; this.filter = () => true; this.onEnd = null; this.synthVol = 1; this.origVol = 0.9;
  }
  ensure() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    const c = (this.ctx = new AC({ latencyHint: 'interactive' }));
    this.master = c.createGain(); this.master.gain.value = 0.9;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4;
    this.synthBus = c.createGain(); this.origBus = c.createGain();
    const rev = c.createConvolver(); rev.buffer = this.impulse(2.2);
    const wet = c.createGain(); wet.gain.value = 0.22;
    this.synthBus.connect(comp); this.synthBus.connect(rev); rev.connect(wet); wet.connect(comp);
    comp.connect(this.master); this.origBus.connect(this.master); this.master.connect(c.destination);
    this.waves = {};
    for (const [k, t] of Object.entries(TIMBRES)) {
      const N = 32, re = new Float32Array(N), im = new Float32Array(N);
      for (let n = 1; n < N; n++) im[n] = t.h(n);
      this.waves[k] = c.createPeriodicWave(re, im);
    }
    return c;
  }
  impulse(sec) {
    const c = this.ctx, len = Math.floor(c.sampleRate * sec), b = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.2;
    }
    return b;
  }
  setEvents(evts, duration) {
    this.events = [...evts].sort((a, b) => a.t - b.t);
    this.duration = Math.max(duration || 0, ...this.events.map((e) => e.t + e.d), 0);
    if (this.playing) this.seek(this.time());
  }
  time() { return this.playing ? this.pos0 + (this.ctx.currentTime - this.ctx0) * this.rate : this.pos; }
  async play() {
    const c = this.ensure();
    if (c.state !== 'running') await c.resume();
    this.ctx0 = c.currentTime + 0.06; this.pos0 = this.pos; this.playing = true;
    this.idx = this.lower(this.pos);
    this.synthBus.gain.value = this.mode === 'orig' ? 0 : this.synthVol;
    this.origBus.gain.value = this.mode === 'synth' ? 0 : this.origVol;
    if (this.audioBuf && this.mode !== 'synth') {
      const s = (this.src = c.createBufferSource());
      s.buffer = this.audioBuf; s.playbackRate.value = this.rate; s.connect(this.origBus);
      const off = this.pos;
      if (off >= 0) s.start(this.ctx0, off); else s.start(this.ctx0 - off / this.rate, 0);
    }
    clearInterval(this.timer);
    this.timer = setInterval(() => this.tick(), 25);
    this.tick();
  }
  lower(t) { let lo = 0, hi = this.events.length; while (lo < hi) { const m = (lo + hi) >> 1; if (this.events[m].t < t - 0.001) lo = m + 1; else hi = m; } return lo; }
  tick() {
    const now = this.time(), until = now + 0.2 * this.rate;
    while (this.idx < this.events.length && this.events[this.idx].t < until) {
      const e = this.events[this.idx++];
      if (this.filter(e)) this.note(e.p, this.ctx0 + (e.t - this.pos0) / this.rate, e.d / this.rate, e.v ?? 0.8);
    }
    if (now > this.duration + 0.4) { this.pause(); this.pos = 0; this.onEnd?.(); }
  }
  note(p, when, dur, vel, timbre = this.timbre, bus = this.synthBus) {
    const c = this.ctx, T = TIMBRES[timbre] || TIMBRES.piano;
    if (this.voices.size > 64) return;
    when = Math.max(when, c.currentTime);
    const f = 440 * 2 ** ((p - 69) / 12);
    const g = c.createGain(), lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 0.6;
    lp.frequency.setValueAtTime(Math.min(18000, f * T.b0), when);
    lp.frequency.setTargetAtTime(Math.min(18000, Math.max(200, f * T.b1)), when + T.a, T.ft);
    const pk = 0.16 * T.vol * (0.35 + 0.65 * vel) / Math.sqrt(T.det.length);
    const end = when + Math.max(dur, T.a + 0.02);
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(pk, when + T.a);
    if (T.perc) g.gain.setTargetAtTime(0, when + T.a, T.tau * (261 / f) ** 0.45);
    else g.gain.setTargetAtTime(pk * T.sus, when + T.a, 0.15);
    g.gain.setTargetAtTime(0, end, T.rel);
    const oscs = T.det.map((d) => {
      const o = c.createOscillator(); o.setPeriodicWave(this.waves[timbre] || this.waves.piano);
      o.frequency.value = f; o.detune.value = d; o.connect(lp); o.start(when); o.stop(end + T.rel * 6); return o;
    });
    lp.connect(g); g.connect(bus);
    const v = { oscs, g };
    this.voices.add(v);
    oscs[0].onended = () => { this.voices.delete(v); g.disconnect(); };
  }
  stopVoices() {
    const now = this.ctx?.currentTime || 0;
    for (const v of this.voices) {
      try { v.g.gain.cancelScheduledValues(now); v.g.gain.setTargetAtTime(0, now, 0.02); v.oscs.forEach((o) => o.stop(now + 0.15)); } catch {}
    }
    this.voices.clear();
  }
  pause() {
    if (!this.playing) return;
    this.pos = this.time(); this.playing = false; clearInterval(this.timer); this.stopVoices();
    try { this.src?.stop(); } catch {} this.src = null;
  }
  seek(t) {
    const was = this.playing; if (was) this.pause();
    this.pos = Math.max(-0.5, Math.min(t, this.duration)); if (was) this.play();
  }
  setRate(r) { const was = this.playing; if (was) this.pause(); this.rate = r; if (was) this.play(); }
  setMode(m) { const was = this.playing; if (was) this.pause(); this.mode = m; if (was) this.play(); }
  preview(p) { this.ensure(); this.ctx.resume(); this.note(p, this.ctx.currentTime, 0.5, 0.8); }
  click(when, accent) {
    const c = this.ensure(), o = c.createOscillator(), g = c.createGain();
    o.frequency.value = accent ? 1760 : 1180; g.gain.setValueAtTime(0.5, when); g.gain.exponentialRampToValueAtTime(0.001, when + 0.05);
    o.connect(g); g.connect(this.master); o.start(when); o.stop(when + 0.06);
  }
}
