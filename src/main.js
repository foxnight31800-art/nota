import './style.css';
import { OpenSheetMusicDisplay } from 'opensheetmusicdisplay';
import { Capacitor } from '@capacitor/core';
import { INSTRUMENTS, getInst, detectKey, keyInfo, estimateTempo, toMono, quantize, noteName, fmtTime, TPQ, KEY_NAMES_FR, KEY_NAMES_MIN_FR } from './engine/theory.js';
import { decodeAudio, runModel, extractNotes, getModel } from './engine/transcribe.js';
import { buildMusicXML } from './engine/musicxml.js';
import { Player } from './engine/synth.js';
import { Falling } from './ui/falling.js';
import * as store from './engine/store.js';
import { exportXML, exportMIDI, exportPDF } from './engine/export.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const player = new Player();
const falling = new Falling($('#fall'), player);
const DEFAULTS = { mode: 'auto', onsetThresh: 0.5, frameThresh: 0.3, minMs: 80, minPitch: 21, maxPitch: 108, melodia: true, bpm: null, ts: '4/4', grid: 4, shift: 0, key: 'auto', transpose: 0, fold: true, split: 60, qplay: true };
let P = null, tab = 'score', osmd = null, zoom = +(localStorage.zoom || 0.8);
const vel = (a) => Math.max(0.3, Math.min(1, 0.35 + a * 0.9));

// ---------- utilitaires UI ----------
let tt;
function toast(m, ms = 2600) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), ms); }
function overlay(on, step, p = 0, sub = '') {
  $('#overlay').classList.toggle('hidden', !on); if (!on) return;
  $('#oStep').textContent = step; $('#oSub').textContent = sub;
  p = Math.max(0, Math.min(1, p));
  $('#oPct').textContent = Math.round(p * 100) + '%';
  $('#oArc').style.strokeDashoffset = 276.5 * (1 - p);
}
const debounce = (fn, ms) => { let h; return (...a) => { clearTimeout(h); h = setTimeout(() => fn(...a), ms); }; };

// ---------- navigation ----------
function show(v) {
  $$('.view').forEach((e) => e.classList.toggle('on', e.id === 'v-' + v));
  if (v !== 'project') { player.pause(); falling.stop(); setPlayIcon(); }
  if (v !== 'record') stopRec(true);
  if (v === 'home') renderList();
  if (v === 'project') setTab(tab);
}
function go(v) { if (location.hash.slice(1) !== v) location.hash = v; else show(v); }
function route() { const h = location.hash.slice(1) || 'home'; if (h === 'project' && !P) return go('home'); show(h); }
window.addEventListener('hashchange', route);
document.addEventListener('click', (e) => { const g = e.target.closest('[data-go]'); if (g) go(g.dataset.go); });

// ---------- bibliothèque ----------
async function renderList() {
  const list = await store.listProjects().catch(() => []);
  $('#pcount').textContent = list.length ? list.length + ' projet' + (list.length > 1 ? 's' : '') : '';
  const box = $('#projects');
  if (!list.length) { box.innerHTML = '<div class="empty">Aucune partition pour l\'instant.<br>Importe un fichier ou enregistre-toi.</div>'; return; }
  box.innerHTML = '';
  for (const m of list) {
    const el = document.createElement('div'); el.className = 'pitem';
    el.innerHTML = `<span class="badge"><svg><use href="#${m.source === 'mic' ? 'i-mic' : 'i-upload'}"/></svg></span>
      <button class="pi"><b></b><small>${new Date(m.created).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })} · ${fmtTime(m.duration)} · ${getInst(m.instrument).name}${m.noteCount ? ' · ' + m.noteCount + ' notes' : ''}</small></button>
      <button class="del" aria-label="Supprimer"><svg><use href="#i-trash"/></svg></button>`;
    el.querySelector('b').textContent = m.name;
    el.querySelector('.pi').onclick = () => openProject(m.id);
    el.querySelector('.del').onclick = async () => { if (confirm(`Supprimer « ${m.name} » ?`)) { await store.deleteProject(m.id); renderList(); } };
    box.appendChild(el);
  }
}

// ---------- transcription ----------
async function processAudio(blob, name, source, meta = {}) {
  overlay(true, 'Décodage de l\'audio…', 0.01);
  try {
    const { pcm, duration } = await decodeAudio(await blob.arrayBuffer());
    if (duration < 0.4) throw new Error('audio trop court');
    overlay(true, 'Chargement du modèle IA…', 0.03);
    await getModel();
    const raw = await runModel(pcm, (p) => overlay(true, 'Reconnaissance des notes…', 0.05 + 0.9 * p, `${fmtTime(duration)} d'audio analysées sur l'appareil`));
    overlay(true, 'Écriture de la partition…', 0.97);
    const id = 'p' + Date.now().toString(36);
    const settings = { ...DEFAULTS, bpm: meta.bpm || null };
    await store.saveData({ id, audio: blob, raw, settings, metro: meta.bpm || null });
    await store.saveMeta({ id, name, created: Date.now(), duration, source, instrument: source === 'mic' ? 'voice' : 'piano', noteCount: 0 });
    await openProject(id);
  } catch (e) {
    console.error(e); toast('Impossible de traiter cet audio (' + (e.message || 'format non supporté') + ')', 4000);
  } finally { overlay(false); }
}

$('#file').addEventListener('change', (e) => {
  const f = e.target.files[0]; e.target.value = '';
  if (f) processAudio(f, f.name.replace(/\.[^.]+$/, ''), 'file');
});

// ---------- projet ----------
async function openProject(id) {
  const [meta, data] = await Promise.all([store.getMeta(id), store.getData(id)]);
  if (!meta || !data) return toast('Projet introuvable');
  data.settings = { ...DEFAULTS, ...data.settings };
  player.pause(); player.pos = 0;
  P = { meta, data, cache: {} };
  try { const c = player.ensure(); P.audioBuf = await c.decodeAudioData(await data.audio.arrayBuffer()); } catch { P.audioBuf = null; }
  player.audioBuf = P.audioBuf;
  $('#pName').value = meta.name;
  $('#instSel').value = meta.instrument;
  syncControls();
  recompute();
  tab = 'score';
  go('project');
}

const saveLater = debounce(() => { if (!P) return; store.saveMeta(P.meta); store.saveData(P.data); }, 600);

function recompute() {
  const s = P.data.settings, inst = getInst(P.meta.instrument);
  const exKey = [s.onsetThresh, s.frameThresh, s.minMs, s.minPitch, s.maxPitch, s.melodia].join();
  if (P.cache.exKey !== exKey) { P.cache.raw = extractNotes(P.data.raw, s); P.cache.exKey = exKey; }
  let notes = P.cache.raw.map((n) => ({ ...n }));
  const mode = s.mode === 'auto' ? (inst.mono ? 'mono' : 'poly') : s.mode;
  if (mode === 'mono') notes = toMono(notes);
  const autoKey = detectKey(P.cache.raw.length ? P.cache.raw : notes);
  const tempo = estimateTempo(notes, s.bpm);
  const [lo, hi] = inst.range;
  notes = notes.map((n) => {
    let p = n.pitch + s.transpose;
    if (s.fold) { while (p < lo) p += 12; while (p > hi) p -= 12; }
    return { ...n, pitch: p };
  });
  const k0 = s.key === 'auto' ? autoKey : keyInfo(+s.key.split(':')[0], s.key.endsWith('m'));
  const key = keyInfo((k0.tonic + s.transpose + 120) % 12, k0.minor);
  const [num, den] = s.ts.split('/').map(Number);
  const q = quantize(notes, { bpm: tempo.bpm, phase: tempo.phase, grid: s.grid, shiftBeats: s.shift });
  const tickToSec = (tk) => q.origin + ((tk - q.shift) / TPQ) * q.spb;
  const evQ = q.notes.map((n) => ({ p: n.pitch, t: tickToSec(n.start), d: ((n.end - n.start) / TPQ) * q.spb * 0.98, v: vel(n.amp) }));
  const evR = notes.map((n) => ({ p: n.pitch, t: n.start, d: n.dur, v: vel(n.amp) }));
  const events = s.qplay ? evQ : evR;
  const mt = num * (4 / den) * TPQ, end = q.notes.reduce((m, n) => Math.max(m, n.end), 0);
  const bars = []; for (let t = 0; t <= end + mt; t += mt) bars.push(tickToSec(t));
  const xml = buildMusicXML(q.notes, { inst, title: P.meta.name, bpm: tempo.bpm, num, den, fifths: key.fifths, split: s.split });
  P.res = { notes, q, evQ, events, bpm: tempo.bpm, key, autoKey, mode, tickToSec, xml };
  player.timbre = inst.timbre;
  player.setEvents(events, P.meta.duration);
  falling.split = s.split; falling.setNotes(events, bars);
  $('#cKey').textContent = key.name;
  $('#cBpm').textContent = Math.round(tempo.bpm) + ' BPM' + (s.bpm ? '' : ' · auto');
  $('#cNotes').textContent = q.notes.length + ' notes · ' + (mode === 'mono' ? 'mélodie' : 'accords');
  if (!s.bpm) $('#sBpm').value = tempo.bpm;
  P.meta.noteCount = q.notes.length;
  P.scoreDirty = true;
  if (tab === 'score' && $('#v-project').classList.contains('on')) renderScore();
  updateTime(true);
}
const recomputeLater = debounce(() => { if (P) { recompute(); saveLater(); } }, 220);

// ---------- partition ----------
async function renderScore() {
  if (!P?.res) return;
  P.scoreDirty = false;
  const dark = !$('#paper').checked;
  $('#osmdWrap').classList.toggle('light', !dark);
  if (!osmd || osmd._dark !== dark) {
    $('#osmd').innerHTML = '';
    osmd = new OpenSheetMusicDisplay($('#osmd'), {
      autoResize: true, backend: 'svg', drawTitle: true, drawComposer: true, drawPartNames: true, autoBeam: true, darkMode: dark,
      followCursor: false, pageBackgroundColor: dark ? '#111317' : '#fdfdfc',
      cursorsOptions: [{ type: 0, color: '#8fb8ff', alpha: 0.45, follow: false }],
    });
    osmd._dark = dark;
  }
  try {
    await osmd.load(P.res.xml);
    osmd.zoom = zoom;
    osmd.render();
    buildCursorMap();
  } catch (e) { console.error(e); toast('Erreur d\'affichage de la partition'); }
}
function buildCursorMap() {
  const c = osmd?.cursor; if (!c) return;
  c.show(); c.reset();
  const pos = []; let guard = 0;
  while (!c.Iterator.EndReached && guard++ < 30000) { pos.push(c.Iterator.currentTimeStamp.RealValue * 4 * TPQ); c.next(); }
  c.reset(); P.cpos = pos; P.cidx = 0;
}
function syncCursor(t) {
  const c = osmd?.cursor; if (!c || !P.cpos?.length) return;
  const tick = ((t - P.res.q.origin) / P.res.q.spb) * TPQ + P.res.q.shift;
  let lo = 0, hi = P.cpos.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (P.cpos[m] <= tick + 1) lo = m; else hi = m - 1; }
  if (lo === P.cidx) return;
  if (lo < P.cidx) { c.reset(); P.cidx = 0; }
  while (P.cidx < lo) { c.next(); P.cidx++; }
  if ($('#follow').checked && c.cursorElement) {
    const w = $('#osmdWrap'), el = c.cursorElement, top = el.offsetTop;
    if (top < w.scrollTop + 30 || top + el.offsetHeight > w.scrollTop + w.clientHeight - 30) w.scrollTo({ top: Math.max(0, top - 50), behavior: 'smooth' });
  }
}
$$('[data-zoom]').forEach((b) => b.onclick = () => {
  zoom = Math.max(0.4, Math.min(1.6, +(zoom + 0.1 * b.dataset.zoom).toFixed(2))); localStorage.zoom = zoom;
  $('#zv').textContent = Math.round(zoom * 100) + '%';
  if (osmd) { osmd.zoom = zoom; osmd.render(); buildCursorMap(); }
});
$('#zv').textContent = Math.round(zoom * 100) + '%';
$('#paper').checked = localStorage.paper === '1';
$('#paper').onchange = () => { localStorage.paper = $('#paper').checked ? '1' : '0'; renderScore(); };

// ---------- onglets ----------
function setTab(t) {
  tab = t;
  $$('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
  $$('.pane').forEach((p) => p.classList.toggle('on', p.id === 't-' + t));
  if (t === 'piano') { requestAnimationFrame(() => { falling.layout(); falling.start(); }); } else falling.stop();
  if (t === 'score' && (P?.scoreDirty || !osmd)) requestAnimationFrame(renderScore);
}
$$('.tabs button').forEach((b) => b.onclick = () => setTab(b.dataset.tab));

// ---------- transport ----------
let seeking = false, wake = null;
function setPlayIcon() { $('#bPlay use').setAttribute('href', player.playing ? '#i-pause' : '#i-play'); }
async function togglePlay() {
  if (player.playing) { player.pause(); wake?.release?.(); wake = null; }
  else { if (player.pos >= player.duration - 0.05) player.pos = 0; await player.play(); try { wake = await navigator.wakeLock?.request('screen'); } catch {} }
  setPlayIcon();
}
player.onEnd = () => { setPlayIcon(); if (P?.cpos) { osmd?.cursor?.reset(); P.cidx = 0; } };
$('#bPlay').onclick = togglePlay;
$('#bStart').onclick = () => { player.seek(Math.max(0, (player.events[0]?.t ?? 0) - 0.6)); updateTime(true); };
$('#seek').addEventListener('input', () => { seeking = true; player.seek(($('#seek').value / 1000) * player.duration); updateTime(true); });
$('#seek').addEventListener('change', () => { seeking = false; });
$('#speed').onchange = () => player.setRate(+$('#speed').value);
$('#srcSel').onchange = () => {
  if ($('#srcSel').value !== 'synth' && !P?.audioBuf) { toast('Audio original indisponible'); $('#srcSel').value = 'synth'; return; }
  player.setMode($('#srcSel').value);
};
$('#vSyn').oninput = () => { player.synthVol = +$('#vSyn').value; if (player.playing && player.mode !== 'orig') player.synthBus.gain.value = player.synthVol; };
$('#vOrig').oninput = () => { player.origVol = +$('#vOrig').value; if (player.playing && player.mode !== 'synth') player.origBus.gain.value = player.origVol; };
let lastT = -1;
function updateTime(force) {
  const t = player.time();
  if (!force && Math.abs(t - lastT) < 0.03) return; lastT = t;
  $('#tCur').textContent = fmtTime(t); $('#tTot').textContent = fmtTime(player.duration);
  if (!seeking) $('#seek').value = player.duration ? (Math.max(0, t) / player.duration) * 1000 : 0;
  if (tab === 'score' && osmd && P?.res) syncCursor(t);
}
(function loop() { if ($('#v-project').classList.contains('on')) { updateTime(); if (!player.playing && $('#bPlay use').getAttribute('href') === '#i-pause') setPlayIcon(); } requestAnimationFrame(loop); })();
falling.onSeek = () => updateTime(true);
document.addEventListener('keydown', (e) => { if (e.code === 'Space' && $('#v-project').classList.contains('on') && e.target.tagName !== 'INPUT') { e.preventDefault(); togglePlay(); } });

// ---------- piano tuto ----------
function hands() { player.filter = (e) => (e.p >= falling.split ? falling.showR : falling.showL); }
hands();
$('#hL').onclick = () => { falling.showL = !falling.showL; $('#hL').classList.toggle('on', falling.showL); hands(); };
$('#hR').onclick = () => { falling.showR = !falling.showR; $('#hR').classList.toggle('on', falling.showR); hands(); };
$('#lbl').onclick = () => { falling.labels = !falling.labels; $('#lbl').classList.toggle('on', falling.labels); };
$('#k88').onclick = () => { falling.full = !falling.full; $('#k88').classList.toggle('on', falling.full); falling.layout(); };
$$('[data-win]').forEach((b) => b.onclick = () => { falling.win = Math.max(1, Math.min(8, falling.win + 0.6 * b.dataset.win)); });
$('#fs').onclick = async () => {
  const el = $('#t-piano');
  if (document.fullscreenElement) return document.exitFullscreen();
  try { await el.requestFullscreen(); await screen.orientation?.lock?.('landscape'); } catch {}
};
document.addEventListener('fullscreenchange', () => setTimeout(() => falling.layout(), 150));

// ---------- réglages ----------
const SET = [
  ['sOn', 'onsetThresh', Number, (v) => v.toFixed(2), 'vOn'],
  ['sFr', 'frameThresh', Number, (v) => v.toFixed(2), 'vFr'],
  ['sMin', 'minMs', Number, (v) => v + ' ms', 'vMin'],
  ['sLo', 'minPitch', Number, (v) => noteName(v), 'vLo'],
  ['sHi', 'maxPitch', Number, (v) => noteName(v), 'vHi'],
  ['sShift', 'shift', Number, (v) => (v > 0 ? '+' : '') + v + ' temps', 'vShift'],
  ['sTr', 'transpose', Number, (v) => (v > 0 ? '+' : '') + v + ' demi-ton' + (Math.abs(v) > 1 ? 's' : ''), 'vTr'],
  ['sSplit', 'split', Number, (v) => noteName(v), 'vSplit'],
  ['sTs', 'ts', String], ['sGrid', 'grid', Number], ['sKey', 'key', String],
];
const CHECKS = [['sMel', 'melodia'], ['sFold', 'fold'], ['sQplay', 'qplay']];
(function initControls() {
  const groups = {};
  for (const i of INSTRUMENTS) (groups[i.group] ||= []).push(i);
  $('#instSel').innerHTML = Object.entries(groups).map(([g, l]) => `<optgroup label="${g}">${l.map((i) => `<option value="${i.id}">${i.name}</option>`).join('')}</optgroup>`).join('');
  let ko = '<option value="auto">Automatique</option>';
  for (let t = 0; t < 12; t++) ko += `<option value="${t}:M">${KEY_NAMES_FR[t]} majeur</option>`;
  for (let t = 0; t < 12; t++) ko += `<option value="${t}:m">${KEY_NAMES_MIN_FR[t]} mineur</option>`;
  $('#sKey').innerHTML = ko;
  for (const [id, key, cast, fmt, out] of SET) {
    $('#' + id).addEventListener('input', () => {
      const v = cast($('#' + id).value);
      if (key === 'minPitch' && v > P.data.settings.maxPitch) return;
      if (key === 'maxPitch' && v < P.data.settings.minPitch) return;
      P.data.settings[key] = v; if (fmt) $('#' + out).textContent = fmt(v);
      recomputeLater();
    });
  }
  for (const [id, key] of CHECKS) $('#' + id).onchange = () => { P.data.settings[key] = $('#' + id).checked; recomputeLater(); };
  $$('#sMode button').forEach((b) => b.onclick = () => { P.data.settings.mode = b.dataset.v; syncControls(); recomputeLater(); });
  $$('[data-tb]').forEach((b) => b.onclick = () => {
    const s = P.data.settings, cur = s.bpm || P.res.bpm, a = b.dataset.tb;
    s.bpm = a === 'half' ? cur / 2 : a === 'double' ? cur * 2 : cur + +a;
    s.bpm = Math.max(30, Math.min(260, Math.round(s.bpm * 2) / 2)); $('#sBpm').value = s.bpm; recomputeLater();
  });
  $('#sBpm').onchange = () => { const v = +$('#sBpm').value; if (v >= 30 && v <= 260) { P.data.settings.bpm = v; recomputeLater(); } };
  $('#bAuto').onclick = () => { P.data.settings.bpm = null; recomputeLater(); toast('Tempo détecté automatiquement'); };
  $('#bReset').onclick = () => { P.data.settings = { ...DEFAULTS, bpm: P.data.metro || null }; syncControls(); recomputeLater(); };
  $('#instSel').onchange = () => { P.meta.instrument = $('#instSel').value; recomputeLater(); toast(getInst(P.meta.instrument).name); };
  $('#pName').onchange = () => { P.meta.name = $('#pName').value.trim() || 'Sans titre'; recomputeLater(); };
})();
function syncControls() {
  const s = P.data.settings;
  for (const [id, key, , fmt, out] of SET) { $('#' + id).value = s[key]; if (fmt) $('#' + out).textContent = fmt(s[key]); }
  for (const [id, key] of CHECKS) $('#' + id).checked = !!s[key];
  $$('#sMode button').forEach((b) => b.classList.toggle('on', b.dataset.v === s.mode));
  if (s.bpm) $('#sBpm').value = s.bpm;
}

// ---------- export ----------
$('#bExport').onclick = () => $('#sheet').classList.remove('hidden');
$('#sheet').addEventListener('click', async (e) => {
  if (e.target === $('#sheet') || e.target.closest('[data-close]')) return $('#sheet').classList.add('hidden');
  const b = e.target.closest('[data-ex]'); if (!b || !P) return;
  const share = $('#exShare').checked, title = P.meta.name, inst = getInst(P.meta.instrument);
  $('#sheet').classList.add('hidden');
  try {
    if (b.dataset.ex === 'xml') await exportXML(title, P.res.xml, share);
    if (b.dataset.ex === 'mid') { const t0 = P.res.tickToSec(0); await exportMIDI(title, P.res.evQ.map((e) => ({ ...e, t: e.t - t0 })), P.res.bpm, inst.program, share); }
    if (b.dataset.ex === 'pdf') { overlay(true, 'Mise en page PDF…', 0.5); await exportPDF(title, P.res.xml, share); }
    toast('Export terminé ✓');
  } catch (err) { if (err?.name !== 'AbortError') { console.error(err); toast('Échec de l\'export'); } }
  finally { overlay(false); }
});

// ---------- enregistrement ----------
let rec = null, pending = null, metro = null;
const mBpm = () => Math.max(40, Math.min(220, +$('#mBpm').value || 90));
$$('[data-bpm]').forEach((b) => b.onclick = () => { $('#mBpm').value = mBpm() + +b.dataset.bpm; });
function startMetro(bpm) {
  const c = player.ensure(); let next = c.currentTime + 0.1, beat = 0;
  metro = setInterval(() => { while (next < c.currentTime + 0.15) { player.click(next, beat % 4 === 0); next += 60 / bpm; beat++; } }, 25);
}
function stopMetro() { clearInterval(metro); metro = null; }
function yin(buf, sr) {
  let rms = 0; for (let i = 0; i < buf.length; i++) rms += buf[i] * buf[i];
  if (Math.sqrt(rms / buf.length) < 0.012) return 0;
  const minL = Math.floor(sr / 1400), maxL = Math.floor(sr / 65), W = buf.length - maxL;
  const d = new Float32Array(maxL + 1); let run = 0, tau = -1;
  for (let l = 1; l <= maxL; l++) {
    let s = 0; for (let i = 0; i < W; i++) { const x = buf[i] - buf[i + l]; s += x * x; }
    run += s; d[l] = (s * l) / (run || 1);
    if (l > minL && d[l] < 0.12 && tau < 0) tau = l;
    if (tau > 0 && l > tau && d[l] > d[l - 1]) { tau = l - 1; break; }
  }
  if (tau < 0) return 0;
  const a = d[tau - 1], b = d[tau], c = d[tau + 1] ?? b, den = a - 2 * b + c;
  return sr / (tau + (den ? (0.5 * (a - c)) / den : 0));
}
async function startRec() {
  if (!navigator.mediaDevices?.getUserMedia) return toast('Micro non disponible dans ce navigateur');
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } });
    const c = player.ensure(); await c.resume();
    const src = c.createMediaStreamSource(stream), an = c.createAnalyser(); an.fftSize = 4096; src.connect(an);
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'].find((m) => window.MediaRecorder?.isTypeSupported?.(m)) || '';
    const mr = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 160000 } : undefined);
    const chunks = [];
    mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const useMetro = $('#mOn').checked, bpm = mBpm();
    mr.onstop = () => { pending = { blob: new Blob(chunks, { type: mr.mimeType || 'audio/webm' }), bpm: useMetro ? bpm : null }; showDone(); };
    rec = { stream, src, an, mr, t0: performance.now(), buf: new Float32Array(an.fftSize), n: 0 };
    if (useMetro) startMetro(bpm);
    mr.start(250);
    $('#rBtn').classList.add('on'); $('#rDone').classList.add('hidden');
    $('#rHint').textContent = useMetro ? 'Enregistrement… (écouteurs conseillés avec le métronome)' : 'Enregistrement… appuie pour arrêter';
    recLoop();
  } catch (e) { console.error(e); toast('Accès au micro refusé : autorise-le dans les réglages', 4000); }
}
function recLoop() {
  if (!rec) return;
  const { an, buf } = rec, cv = $('#rWave'), g = cv.getContext('2d'), dpr = devicePixelRatio || 1;
  const w = cv.clientWidth, h = cv.clientHeight;
  if (cv.width !== w * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  an.getFloatTimeDomainData(buf);
  let pk = 0; for (const v of buf) pk = Math.max(pk, Math.abs(v));
  const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#6d7580'); gr.addColorStop(0.5, '#f3f5f8'); gr.addColorStop(1, '#6d7580');
  g.strokeStyle = gr; g.lineWidth = 2; g.beginPath();
  const step = Math.max(1, Math.floor(buf.length / w));
  for (let x = 0; x < w; x++) { const y = h / 2 + buf[x * step] * h * 0.45 * Math.min(4, 0.5 / Math.max(pk, 0.05)); x ? g.lineTo(x, y) : g.moveTo(x, y); }
  g.stroke();
  g.fillStyle = pk > 0.95 ? '#ff4d55' : '#c9ced6'; g.fillRect(0, h - 4, w * Math.min(1, pk), 4);
  $('#rTimer').textContent = fmtTime((performance.now() - rec.t0) / 1000);
  if (rec.n++ % 3 === 0) {
    const f = yin(buf.subarray(0, 2048), an.context.sampleRate);
    if (f > 0) {
      const m = 69 + 12 * Math.log2(f / 440), r = Math.round(m), cents = Math.round((m - r) * 100);
      $('#rNote').innerHTML = `<span>${noteName(r)}</span><small>${f.toFixed(1)} Hz · ${cents >= 0 ? '+' : ''}${cents} cents</small>`;
    }
  }
  rec.raf = requestAnimationFrame(recLoop);
}
function stopRec(silent) {
  if (!rec) return;
  const r = rec; rec = null;
  cancelAnimationFrame(r.raf); stopMetro();
  if (silent) r.mr.onstop = null;
  if (r.mr.state !== 'inactive') r.mr.stop();
  r.stream.getTracks().forEach((t) => t.stop()); r.src.disconnect();
  $('#rBtn').classList.remove('on');
  $('#rHint').textContent = 'Appuie pour enregistrer. Place le téléphone près de la source, sans bruit de fond.';
}
function showDone() {
  $('#rAudio').src = URL.createObjectURL(pending.blob);
  $('#rDone').classList.remove('hidden');
  $('#rHint').textContent = 'Écoute ton enregistrement puis lance la transcription.';
}
$('#rBtn').onclick = () => (rec ? stopRec() : startRec());
$('#rRetry').onclick = () => { pending = null; $('#rDone').classList.add('hidden'); $('#rTimer').textContent = '0:00'; };
$('#rGo').onclick = () => {
  if (!pending) return;
  const d = new Date(), name = `Enregistrement ${d.toLocaleDateString('fr-FR')} ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
  const p = pending; pending = null; $('#rDone').classList.add('hidden'); $('#rTimer').textContent = '0:00';
  processAudio(p.blob, name, 'mic', { bpm: p.bpm });
};

// ---------- démarrage ----------
if ('serviceWorker' in navigator && !Capacitor.isNativePlatform() && location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
history.replaceState(null, '', '#home');
route();
setTimeout(() => getModel().catch(() => {}), 1500); // pré-chargement du modèle
