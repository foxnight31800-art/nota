// Vue "notes qui tombent" façon tutoriel piano
import { noteName } from '../engine/theory.js';

const isBlack = (m) => [1, 3, 6, 8, 10].includes(m % 12);

export class Falling {
  constructor(canvas, player) {
    this.cv = canvas; this.g = canvas.getContext('2d'); this.player = player;
    this.notes = []; this.split = 60; this.showL = true; this.showR = true; this.labels = true; this.fr = true;
    this.full = false; this.win = 3.2; this.bars = []; this.sparks = []; this.lit = new Map(); this.on = false;
    this.maxDur = 0;
    new ResizeObserver(() => this.layout()).observe(canvas);
    let drag = null;
    canvas.addEventListener('pointerdown', (e) => { drag = { y: e.clientY, t: player.time(), play: player.playing }; if (player.playing) player.pause(); canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const pps = (this.kbTop || 1) / this.win;
      player.seek(drag.t + (e.clientY - drag.y) / pps);
      this.onSeek?.();
    });
    const up = () => { if (drag?.play) player.play(); drag = null; };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  }
  setNotes(evts, bars = []) {
    this.notes = [...evts].sort((a, b) => a.t - b.t);
    this.maxDur = this.notes.reduce((m, n) => Math.max(m, n.d), 0);
    this.bars = bars;
    this.layout();
  }
  layout() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5), r = this.cv.getBoundingClientRect();
    if (!r.width) return;
    this.cv.width = r.width * dpr; this.cv.height = r.height * dpr; this.dpr = dpr;
    this.W = r.width; this.H = r.height;
    let lo = 21, hi = 108;
    if (!this.full && this.notes.length) {
      lo = Math.min(...this.notes.map((n) => n.p)); hi = Math.max(...this.notes.map((n) => n.p));
      lo = Math.max(21, lo - (lo % 12) - 0); hi = Math.min(108, hi + (11 - (hi % 12)));
      while (hi - lo < 35) { if (lo > 21) lo = Math.max(21, lo - 12); if (hi - lo < 35 && hi < 108) hi = Math.min(108, hi + 12); if (lo === 21 && hi === 108) break; }
    }
    this.lo = lo; this.hi = hi;
    const whites = []; for (let m = lo; m <= hi; m++) if (!isBlack(m)) whites.push(m);
    const ww = this.W / whites.length; this.ww = ww;
    this.keyX = {}; let wi = 0;
    for (let m = lo; m <= hi; m++) {
      if (isBlack(m)) this.keyX[m] = { x: wi * ww - ww * 0.31, w: ww * 0.62, b: true };
      else { this.keyX[m] = { x: wi * ww, w: ww, b: false }; wi++; }
    }
    this.kbH = Math.min(this.H * 0.24, ww * 5.2, 150); this.kbTop = this.H - this.kbH;
  }
  start() { if (this.on) return; this.on = true; const loop = () => { if (!this.on) return; this.draw(); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
  stop() { this.on = false; }
  isR(n) { return n.h ? n.h === 'R' : n.p >= this.split; }
  visible(n) { return this.isR(n) ? this.showR : this.showL; }
  draw() {
    const g = this.g, { W, H, kbTop } = this; if (!W) return;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const t = this.player.time(), pps = kbTop / this.win;
    const bg = g.createLinearGradient(0, 0, 0, kbTop);
    bg.addColorStop(0, '#07080a'); bg.addColorStop(1, '#14161a');
    g.fillStyle = bg; g.fillRect(0, 0, W, kbTop);
    // couloirs
    g.fillStyle = 'rgba(255,255,255,0.025)';
    for (let m = this.lo; m <= this.hi; m++) if (!isBlack(m) && (m % 12 === 0 || m % 12 === 5)) g.fillRect(this.keyX[m].x, 0, 1, kbTop);
    // mesures
    g.strokeStyle = 'rgba(200,206,214,0.09)'; g.lineWidth = 1;
    for (const b of this.bars) {
      const y = kbTop - (b - t) * pps; if (y < 0 || y > kbTop) continue;
      g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(W, y + 0.5); g.stroke();
    }
    // notes
    this.lit.clear();
    const t0 = t - this.maxDur - 0.1, t1 = t + this.win;
    let lo = 0, hi = this.notes.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (this.notes[m].t < t0) lo = m + 1; else hi = m; }
    g.font = `600 ${Math.max(9, Math.min(13, this.ww * 0.5))}px system-ui, sans-serif`; g.textAlign = 'center';
    for (let i = lo; i < this.notes.length && this.notes[i].t <= t1; i++) {
      const n = this.notes[i]; if (!this.visible(n)) continue;
      const k = this.keyX[n.p]; if (!k) continue;
      const yb = kbTop - (n.t - t) * pps, yt = yb - n.d * pps;
      if (yb < 0 || yt > kbTop) continue;
      const active = n.t <= t && t < n.t + n.d;
      const right = this.isR(n);
      if (active) {
        this.lit.set(n.p, right);
        if (!n._sp || n._sp < t - n.d - 0.2) { n._sp = t; this.spark(k.x + k.w / 2, kbTop, right); }
      }
      const pad = k.b ? 0.5 : 1.5, x = k.x + pad, w = k.w - pad * 2, y = Math.max(yt, -4), h = Math.min(yb, kbTop) - y;
      if (h <= 0) continue;
      const gr = g.createLinearGradient(x, 0, x + w, 0);
      if (right) { gr.addColorStop(0, k.b ? '#9aa3ae' : '#d9dee5'); gr.addColorStop(1, k.b ? '#6c7480' : '#a9b1bc'); }
      else { gr.addColorStop(0, k.b ? '#5d86c9' : '#8fb8ff'); gr.addColorStop(1, k.b ? '#3c5c93' : '#5f86c4'); }
      if (active) { g.shadowColor = right ? '#ffffff' : '#9cc3ff'; g.shadowBlur = 18; }
      g.fillStyle = gr; this.rr(x, y, w, h, Math.min(5, w / 3)); g.fill();
      g.shadowBlur = 0;
      g.strokeStyle = active ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.18)'; g.lineWidth = 1; g.stroke();
      if (this.labels && h > 16 && w > 12) {
        g.fillStyle = right ? '#1a1d22' : '#0c1626';
        g.fillText(noteName(n.p, this.fr, false).replace('♯', '#'), x + w / 2, Math.min(yb, kbTop) - 5);
      }
    }
    // étincelles
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i]; s.x += s.vx; s.y += s.vy; s.vy += 0.12; s.l -= 0.03;
      if (s.l <= 0) { this.sparks.splice(i, 1); continue; }
      g.fillStyle = s.c.replace('A', s.l.toFixed(2)); g.fillRect(s.x, s.y, 2, 2);
    }
    // ligne d'impact
    const ln = g.createLinearGradient(0, 0, W, 0);
    ln.addColorStop(0, 'rgba(200,206,214,0.2)'); ln.addColorStop(0.5, 'rgba(240,243,247,0.95)'); ln.addColorStop(1, 'rgba(200,206,214,0.2)');
    g.fillStyle = ln; g.fillRect(0, kbTop - 2, W, 2);
    this.keyboard();
  }
  spark(x, y, right) {
    for (let i = 0; i < 10; i++) this.sparks.push({ x, y, vx: (Math.random() - 0.5) * 3, vy: -Math.random() * 3.5, l: 1, c: right ? 'rgba(240,244,250,A)' : 'rgba(150,195,255,A)' });
    if (this.sparks.length > 300) this.sparks.splice(0, this.sparks.length - 300);
  }
  rr(x, y, w, h, r) { const g = this.g; g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  keyboard() {
    const g = this.g, { kbTop, kbH } = this;
    g.fillStyle = '#050506'; g.fillRect(0, kbTop, this.W, kbH);
    for (let m = this.lo; m <= this.hi; m++) {
      const k = this.keyX[m]; if (k.b) continue;
      const on = this.lit.has(m), right = on ? this.lit.get(m) : m >= this.split;
      const gr = g.createLinearGradient(0, kbTop, 0, kbTop + kbH);
      if (on) { gr.addColorStop(0, right ? '#ffffff' : '#bcd6ff'); gr.addColorStop(1, right ? '#b9c0ca' : '#6f97d6'); }
      else { gr.addColorStop(0, '#e9ecef'); gr.addColorStop(0.85, '#d3d7dc'); gr.addColorStop(1, '#aeb4bb'); }
      g.fillStyle = gr; this.rr(k.x + 0.6, kbTop + 1, k.w - 1.2, kbH - 2, 3); g.fill();
      if (m % 12 === 0 && k.w > 14) { g.fillStyle = '#7d848d'; g.font = `500 ${Math.min(11, k.w * 0.42)}px system-ui`; g.textAlign = 'center'; g.fillText(noteName(m, this.fr), k.x + k.w / 2, kbTop + kbH - 6); }
    }
    for (let m = this.lo; m <= this.hi; m++) {
      const k = this.keyX[m]; if (!k.b) continue;
      const on = this.lit.has(m), right = on ? this.lit.get(m) : m >= this.split;
      const gr = g.createLinearGradient(0, kbTop, 0, kbTop + kbH * 0.62);
      if (on) { gr.addColorStop(0, right ? '#c9ced6' : '#6f97d6'); gr.addColorStop(1, right ? '#7b838e' : '#355a96'); }
      else { gr.addColorStop(0, '#2a2d33'); gr.addColorStop(1, '#0d0e10'); }
      g.fillStyle = gr; this.rr(k.x, kbTop, k.w, kbH * 0.62, 2.5); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(k.x + 2, kbTop + 2, k.w - 4, 2);
    }
  }
}
