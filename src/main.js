import './style.css';
import { OpenSheetMusicDisplay } from 'opensheetmusicdisplay';
import { Capacitor } from '@capacitor/core';
import { assignHands, removeGhosts, detectInstrument, familyOf, PROFILES, INSTRUMENTS, getInst, detectKey, keyInfo, estimateTempo, toMono, quantize, noteName, fmtTime, TPQ, KEY_NAMES_FR, KEY_NAMES_MIN_FR } from './engine/theory.js';
import { decodeAudio, extractNotes } from './engine/transcribe.js';
import { estimateTuning } from './engine/tuning.js';

// ---------- calculs en arrière-plan ----------
let worker = null;
async function computeInline(type, pcm, onProgress) { // repli si les Web Workers sont indisponibles
  if (type === 'bp') { const { runModel } = await import('./engine/transcribe.js'); return runModel(pcm, (p) => onProgress(p, 'notes')); }
  const { loadPiano, transcribePiano } = await import('./engine/transkun.js');
  const m = await loadPiano((p) => onProgress(p * 0.1, 'model'));
  return transcribePiano(pcm, m, (p) => onProgress(0.1 + 0.9 * p, 'notes'));
}
let workerOK = true;
async function compute(type, pcm, onProgress) {
  if (!workerOK) return computeInline(type, pcm, onProgress);
  const copy = pcm.slice(0);
  try { return await computeWorker(type, pcm, onProgress); }
  catch (e) { if (!/worker|Worker|script/i.test(e.message)) throw e; workerOK = false; return computeInline(type, copy, onProgress); }
}
function computeWorker(type, pcm, onProgress) {
  try { worker ||= new Worker(new URL('./engine/worker.js', import.meta.url), { type: 'module' }); }
  catch (e) { return Promise.reject(new Error('Worker indisponible')); }
  return new Promise((res, rej) => {
    worker.onmessage = (e) => { const d = e.data; if (d.progress != null) onProgress(d.progress, d.stage); else if (d.error) rej(new Error(d.error)); else res(d.done); };
    worker.onerror = (e) => { worker = null; rej(new Error('Worker : ' + (e.message || 'erreur'))); };
    worker.postMessage({ type, pcm, base: document.baseURI }, [pcm.buffer]);
  });
}
import { buildMusicXML } from './engine/musicxml.js';
import { Player, SOUNDS } from './engine/synth.js';
import { Falling } from './ui/falling.js';
import { enhanceSelects, refreshPicks } from './ui/picker.js';
import * as store from './engine/store.js';
import { exportXML, exportMIDI, exportPDF, saveFile } from './engine/export.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const player = new Player();
const falling = new Falling($('#fall'), player);
const DEFAULTS = { trebleBoost: 1, sens: 0.5, repeats: 'merge', mode: 'auto', onsetThresh: 0.6, frameThresh: 0.3, minMs: 40, minPitch: 21, maxPitch: 108, melodia: false, bpm: null, ts: '4/4', grid: 4, shift: 0, key: 'auto', transpose: 0, fold: true, split: 60, qplay: true };
let P = null, tab = 'score', osmd = null, zoom = +(localStorage.zoom || 0.8);
const vel = (a) => Math.max(0.3, Math.min(1, 0.35 + a * 0.9));

// ---------- utilitaires UI ----------
let tt;
function toast(m, ms = 2600) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), ms); }
let oFxOn = false, oP = 0;
function oFx() { // animation : spectre circulaire vivant + notes qui s'envolent
  if (!oFxOn) return;
  // avancée continue : rattrape la cible et progresse doucement entre deux mises à jour, sans jamais la dépasser de beaucoup
  oP += (oTarget - oP) * 0.08 + (oP < oTarget + 0.12 && oP < 0.985 ? 0.0003 : 0);
  $('#oPct').textContent = Math.round(oP * 100) + '%';
  $('#oArc').style.strokeDashoffset = 276.5 * (1 - oP);
  const cv = $('#oFx'), d = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight;
  if (cv.width !== w * d) { cv.width = w * d; cv.height = h * d; }
  const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
  const t = performance.now() / 1000, cx = w / 2, cy = h / 2, r0 = Math.min(w, h) * 0.3, n = 120;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2, done = i / n < oP;
    const v = 0.35 + 0.65 * Math.abs(Math.sin(i * 0.37 + t * 3.1) * Math.sin(i * 0.11 - t * 1.7));
    const r2 = r0 + 6 + v * (done ? 34 : 18);
    g.strokeStyle = done ? `rgba(240,243,247,${0.45 + v * 0.55})` : `rgba(140,148,160,${0.15 + v * 0.25})`;
    g.lineWidth = 2; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); g.stroke();
  }
  for (let k = 0; k < 6; k++) { // notes
    const u = (t * 0.35 + k / 6) % 1, a = k * 1.9 + t * 0.4, rr = r0 + 40 + u * 70;
    const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr - u * 20, al = Math.sin(Math.PI * u) * 0.8;
    g.fillStyle = `rgba(235,239,244,${al})`; g.beginPath(); g.ellipse(x, y, 5, 3.8, -0.35, 0, 7); g.fill(); g.fillRect(x + 3.8, y - 16, 1.5, 15);
  }
  requestAnimationFrame(oFx);
}
let oTarget = 0;
function overlay(on, step, p = 0, sub = '') {
  $('#overlay').classList.toggle('hidden', !on);
  if (!on) { oFxOn = false; return; }
  if (!oFxOn) { oFxOn = true; oP = 0; oTarget = 0; requestAnimationFrame(oFx); }
  oTarget = Math.max(oTarget, Math.max(0, Math.min(1, p)));
  $('#oStep').textContent = step; $('#oSub').textContent = sub;
}
const debounce = (fn, ms) => { let h; return (...a) => { clearTimeout(h); h = setTimeout(() => fn(...a), ms); }; };

// ---------- navigation ----------
function show(v) {
  $$('.view').forEach((e) => e.classList.toggle('on', e.id === 'v-' + v));
  if (v !== 'project') { player.pause(); falling.stop(); setPlayIcon(); document.body.classList.remove('immersive'); $('#hint').classList.add('hidden'); }
  if (v !== 'record') stopRec(true);
  if (v === 'home') renderList();
  if (v === 'project') setTab(tab);
}
function go(v) { if (location.hash.slice(1) !== v) location.hash = v; else show(v); }
function route() { const h = location.hash.slice(1) || 'home'; if (h === 'project' && !P) return go('home'); show(h); }
window.addEventListener('hashchange', route);
document.addEventListener('click', (e) => { const g = e.target.closest('[data-go]'); if (g) go(g.dataset.go); });

// ---------- confirmation intégrée (les boîtes système sont bloquées dans certains contextes) ----------
function askConfirm(title, msg) {
  return new Promise((res) => {
    $('#cfT').textContent = title; $('#cfM').textContent = msg; $('#confirm').classList.remove('hidden');
    $('#confirm').onclick = (e) => { const b = e.target.closest('[data-cf]'); if (!b && e.target !== $('#confirm')) return; $('#confirm').classList.add('hidden'); res(b?.dataset.cf === '1'); };
  });
}

function showHint(text, btn, fn) {
  $('#hintT').textContent = text; $('#hintGo').textContent = btn; $('#hint').classList.remove('hidden');
  $('#hintGo').onclick = () => { $('#hint').classList.add('hidden'); fn(); };
  $('#hintX').onclick = () => $('#hint').classList.add('hidden');
  clearTimeout(showHint.t); showHint.t = setTimeout(() => $('#hint').classList.add('hidden'), 12000);
}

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
    el.querySelector('.del').onclick = async () => { if (await askConfirm('Supprimer la partition ?', `« ${m.name} » sera définitivement effacée de ce téléphone.`)) { await store.deleteProject(m.id); toast('Partition supprimée'); renderList(); } };
    box.appendChild(el);
  }
}

// ---------- transcription ----------
async function processAudio(blob, name, source, meta = {}) {
  overlay(true, 'Décodage de l\'audio…', 0.01);
  try {
    const ab = await blob.arrayBuffer();
    let { pcm, duration } = await decodeAudio(ab);
    if (duration < 0.4) throw new Error('audio trop court');
    overlay(true, 'Vérification de l\'accordage…', 0.02);
    const cents = estimateTuning(pcm, 22050), rate = Math.abs(cents) >= 8 ? 2 ** (-cents / 1200) : 1;
    if (rate !== 1) ({ pcm } = await decodeAudio(ab, 22050, rate));
    overlay(true, 'Chargement du modèle IA…', 0.03);
    const raw = await compute('bp', pcm, (p, st) => st === 'model' ? overlay(true, 'Chargement du modèle IA…', 0.04) : overlay(true, 'Reconnaissance des notes…', 0.05 + 0.9 * p, `${fmtTime(duration)} d'audio analysées sur l'appareil`));
    overlay(true, 'Écriture de la partition…', 0.97);
    const id = 'p' + Date.now().toString(36);
    const settings = { ...DEFAULTS, bpm: meta.bpm || null, trebleBoost: source === 'mic' ? 0.75 : 1 };
    const guess = detectInstrument(extractNotes(raw, settings));
    if (rate !== 1) setTimeout(() => toast(`Accordage corrigé : instrument ${cents < 0 ? 'trop bas' : 'trop haut'} de ${Math.abs(cents)} cents`, 3500), 2700);
    await store.saveData({ id, audio: blob, raw, settings, metro: meta.bpm || null, tune: { cents, rate } });
    await store.saveMeta({ id, name, created: Date.now(), duration, source, instrument: guess.id, noteCount: 0 });
    await openProject(id);
    toast('Détecté : ' + getInst(guess.id).name, 2500);
    if (guess.id === 'piano') setTimeout(() => showHint('Piano détecté : le moteur Piano HD est bien plus précis.', 'Essayer', async () => { if (await runPianoHD()) { P.data.settings.engine = 'tk'; P.cache.exKey = null; syncControls(); recompute(); saveLater(); } }), 2800);
  } catch (e) {
    console.error(e); toast('Impossible de traiter cet audio (' + (e.message || 'format non supporté') + ')', 4000);
  } finally { overlay(false); }
}

$('#file').addEventListener('change', (e) => {
  const f = e.target.files[0]; e.target.value = '';
  if (f) processAudio(f, f.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim(), 'file');
});

// ---------- projet ----------
async function openProject(id) {
  const [meta, data] = await Promise.all([store.getMeta(id), store.getData(id)]);
  if (!meta || !data) return toast('Projet introuvable');
  data.settings = { ...DEFAULTS, ...data.settings };
  player.pause(); player.pos = 0;
  P = { meta, data, cache: {}, peaks: null };
  try { const c = player.ensure(); P.audioBuf = await c.decodeAudioData(await data.audio.arrayBuffer()); } catch { P.audioBuf = null; }
  player.audioBuf = P.audioBuf;
  $('#pName').value = meta.name;
  $('#instSel').value = meta.instrument;
  syncControls();
  recompute();
  applySound(data.settings.sound || DEF_SOUND[meta.instrument] || 'grand');
  player.setMode('synth'); $$('#sSrc button').forEach((x) => x.classList.toggle('on', x.dataset.v === 'synth'));
  tab = 'score';
  go('project');
}

const saveLater = debounce(() => { if (!P) return; store.saveMeta(P.meta); store.saveData(P.data); }, 600);

function recompute() {
  const s = P.data.settings, inst = getInst(P.meta.instrument);
  const hd = s.engine === 'tk' && P.data.tkNotes;
  const exKey = hd ? 'tk' : [s.onsetThresh, s.frameThresh, s.minMs, s.minPitch, s.maxPitch, s.melodia, s.trebleBoost].join();
  if (P.cache.exKey !== exKey) {
    const r = P.data.tune?.rate || 1; // retour à la chronologie de l'audio original
    P.cache.raw = hd ? P.data.tkNotes.filter((n) => n.pitch >= s.minPitch && n.pitch <= s.maxPitch) : extractNotes(P.data.raw, s).map((n) => (r === 1 ? n : { ...n, start: n.start * r, dur: n.dur * r }));
    P.cache.exKey = exKey;
  }
  let notes = P.cache.raw.map((n) => ({ ...n }));
  if (!hd) notes = removeGhosts(notes, PROFILES[familyOf(inst)].ghost, s.repeats === 'keep', { oct: false, sub: false, bass: false, weak: false });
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
  notes = assignHands(notes, s.split);
  const k0 = s.key === 'auto' ? autoKey : keyInfo(+s.key.split(':')[0], s.key.endsWith('m'));
  const key = keyInfo((k0.tonic + s.transpose + 120) % 12, k0.minor);
  const [num, den] = s.ts.split('/').map(Number);
  const q = quantize(notes, { bpm: tempo.bpm, phase: tempo.phase, grid: s.grid, shiftBeats: s.shift });
  const tickToSec = (tk) => q.origin + ((tk - q.shift) / TPQ) * q.spb;
  const evQ = q.notes.map((n) => ({ p: n.pitch, h: n.hand, t: tickToSec(n.start), d: ((n.end - n.start) / TPQ) * q.spb * 0.98, v: vel(n.amp) }));
  const evR = notes.map((n) => ({ p: n.pitch, h: n.hand, t: n.start, d: n.dur, v: vel(n.amp) }));
  const events = s.qplay ? evQ : evR;
  const mt = num * (4 / den) * TPQ, end = q.notes.reduce((m, n) => Math.max(m, n.end), 0);
  const bars = []; for (let t = 0; t <= end + mt; t += mt) bars.push(tickToSec(t));
  const bt = mt / num, beats = []; for (let t = 0, k = 0; t <= end + mt; t += bt, k++) beats.push({ t: tickToSec(t), down: k % num === 0 });
  player.beats = beats; player.beatsPerBar = num; player.bars = bars; player.loop = null; $('#bLoop')?.classList.remove('on');
  const xml = buildMusicXML(q.notes, { inst, title: P.meta.name, bpm: tempo.bpm, num, den, fifths: key.fifths, split: s.split });
  P.res = { notes, q, evQ, events, bpm: tempo.bpm, key, autoKey, mode, tickToSec, xml };
  player.timbre = inst.timbre;
  player.setEvents(events, P.meta.duration);
  falling.split = s.split; falling.setNotes(events, bars);
  $('#cKey').textContent = key.name;
  $('#cBpm').textContent = Math.round(tempo.bpm) + ' BPM' + (s.bpm ? '' : ' · auto');
  $('#cNotes').textContent = q.notes.length + ' notes · ' + (mode === 'mono' ? 'mélodie' : 'accords');
  if (!s.bpm) $('#sBpm').value = tempo.bpm;
  refreshPicks();
  P.meta.noteCount = q.notes.length;
  P.scoreDirty = true;
  if (tab === 'score' && $('#v-project').classList.contains('on')) renderScore();
  updateTime(true);
}
const recomputeLater = debounce(() => { if (P) { recompute(); saveLater(); } }, 220);

// ---------- vue d'ensemble de l'audio (forme d'onde + notes) ----------
function overviewPeaks() {
  const b = P?.audioBuf; if (!b) return null;
  const d = b.getChannelData(0), n = 600, step = Math.floor(d.length / n) || 1, pk = new Float32Array(n);
  for (let i = 0; i < n; i++) { let m = 0; for (let j = i * step; j < (i + 1) * step && j < d.length; j += 4) m = Math.max(m, Math.abs(d[j])); pk[i] = m; }
  return pk;
}
function drawOverview() {
  const wrap = $('#ovWrap'); if (!P) return;
  if (!P.peaks) P.peaks = overviewPeaks();
  const { g, w, h } = fitCanvas($('#ov')), dur = player.duration || P.meta.duration || 1, t = player.time();
  g.clearRect(0, 0, w, h);
  // notes (rouleau miniature)
  const ev = P.res?.events || [];
  if (ev.length) { let lo = 108, hi = 21; for (const e of ev) { lo = Math.min(lo, e.p); hi = Math.max(hi, e.p); }
    g.fillStyle = 'rgba(143,184,255,.55)';
    for (const e of ev) { const y = h - 4 - ((e.p - lo) / Math.max(1, hi - lo)) * (h - 8); g.fillRect((e.t / dur) * w, y - 1, Math.max(1.5, (e.d / dur) * w), 2); } }
  // forme d'onde
  if (P.peaks) { const pk = P.peaks, n = pk.length, mx = Math.max(...pk) || 1;
    for (let i = 0; i < n; i++) { const x = (i / n) * w, a = (pk[i] / mx) * (h * 0.42), played = (i / n) * dur < t;
      g.fillStyle = played ? 'rgba(240,243,247,.9)' : 'rgba(150,158,170,.35)'; g.fillRect(x, h / 2 - a, Math.max(1, w / n - 0.6), a * 2); } }
  const x = Math.max(0, Math.min(w, (t / dur) * w));
  g.fillStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 8; g.fillRect(x - 1, 0, 2, h); g.shadowBlur = 0;
}
$('#ovWrap').addEventListener('pointerdown', (e) => {
  const r = $('#ovWrap').getBoundingClientRect(), mv = (ev) => { player.seek(((ev.clientX - r.left) / r.width) * player.duration); updateTime(true); };
  mv(e); const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); };
  addEventListener('pointermove', mv); addEventListener('pointerup', up);
});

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
  $('#v-project').dataset.tab = t; $$('.pop').forEach((x) => x.classList.add('hidden'));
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
$('#soundSel').innerHTML = SOUNDS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
const DEF_SOUND = { piano: 'grand', organ: 'organ', guitar: 'nylon', bass: 'bass', ukulele: 'nylon', violin: 'violin', viola: 'violin', cello: 'cello', contrabass: 'cello', flute: 'flute', recorder: 'flute', oboe: 'clarinet', clarinet: 'clarinet', altosax: 'sax', tenorsax: 'sax', trumpet: 'trumpet', horn: 'horn', trombone: 'horn', voice: 'choir', voicelow: 'choir' };
async function applySound(id) {
  const was = player.playing; if (was) player.pause();
  $('#soundSel').value = id; refreshPicks();
  try { await player.setSound(id); } catch { toast('Son indisponible, synthé utilisé'); await player.setSound('synth'); }
  if (was) { await player.play(); setPlayIcon(); }
}
$('#soundSel').onchange = () => { if (P) { P.data.settings.sound = $('#soundSel').value; saveLater(); } applySound($('#soundSel').value); };
$$('#sSrc button').forEach((b) => b.onclick = () => {
  if (b.dataset.v !== 'synth' && !P?.audioBuf) return toast('Audio original indisponible');
  player.setMode(b.dataset.v); $$('#sSrc button').forEach((x) => x.classList.toggle('on', x === b));
});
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
(function loop() { if ($('#v-project').classList.contains('on')) { updateTime(); drawOverview(); if (!player.playing && $('#bPlay use').getAttribute('href') === '#i-pause') setPlayIcon(); } requestAnimationFrame(loop); })();
falling.onSeek = () => updateTime(true);
document.addEventListener('keydown', (e) => { if (e.code === 'Space' && $('#v-project').classList.contains('on') && e.target.tagName !== 'INPUT') { e.preventDefault(); togglePlay(); } });

// ---------- piano tuto ----------
function hands() { player.filter = (e) => falling.visible(e); }
hands();
$('#hL').onclick = () => { falling.showL = !falling.showL; $('#hL').classList.toggle('on', falling.showL); hands(); };
$('#hR').onclick = () => { falling.showR = !falling.showR; $('#hR').classList.toggle('on', falling.showR); hands(); };
$('#lbl').onclick = () => { falling.labels = !falling.labels; $('#lbl').classList.toggle('on', falling.labels); };
$('#k88').onclick = () => { falling.full = !falling.full; $('#k88').classList.toggle('on', falling.full); falling.layout(); };
$$('[data-win]').forEach((b) => b.onclick = () => { falling.win = Math.max(1, Math.min(8, falling.win + 0.6 * b.dataset.win)); toast(b.dataset.win > 0 ? 'Chute plus lente' : 'Chute plus rapide', 1200); });
// plein écran : mode « immersif » de l'appli (fonctionne partout, même là où le plein écran système est bloqué)
function setImmersive(on) {
  document.body.classList.toggle('immersive', on);
  $('#fs use').setAttribute('href', on ? '#i-exitfull' : '#i-full');
  if (on) { document.documentElement.requestFullscreen?.().then(() => screen.orientation?.lock?.('landscape')).catch(() => {}); }
  else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  setTimeout(() => falling.layout(), 200);
}
$('#fs').onclick = () => setImmersive(!document.body.classList.contains('immersive'));
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && document.body.classList.contains('immersive')) setImmersive(false); else setTimeout(() => falling.layout(), 200); });
addEventListener('resize', () => setTimeout(() => falling.layout(), 100));
// boucle d'entraînement : 4 mesures à partir de la position actuelle
$('#bLoop').onclick = () => {
  if (player.loop) { player.loop = null; $('#bLoop').classList.remove('on'); toast('Boucle désactivée', 1200); return; }
  const bars = player.bars || [], t = player.time();
  let i = bars.findIndex((b) => b > t + 0.05) - 1; if (i < 0) i = 0;
  const a = bars[i] ?? t, z = bars[Math.min(bars.length - 1, i + 4)] ?? a + 8;
  player.loop = [a, z]; $('#bLoop').classList.add('on');
  if (!player.playing) player.seek(a);
  toast('Boucle : mesures ' + (i + 1) + ' à ' + (i + 4), 1600);
};

// ---------- réglages ----------
const SET = [
  ['sOn', 'onsetThresh', Number, (v) => v.toFixed(2), 'vOn'],
  ['sFr', 'frameThresh', Number, (v) => v.toFixed(2), 'vFr'],
  ['sMin', 'minMs', Number, (v) => v + ' ms', 'vMin'],
  ['sLo', 'minPitch', Number, (v) => noteName(v), 'vLo'],
  ['sHi', 'maxPitch', Number, (v) => noteName(v), 'vHi'],
  ['sTreb', 'trebleBoost', (v) => +(1.6 - +v).toFixed(2), (v) => Math.round((1.6 - v) * 100 - 60) + ' %', 'vTreb'],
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
  $('#sSens').addEventListener('input', () => {
    const s = P.data.settings, v = +$('#sSens').value;
    s.sens = v; s.onsetThresh = +(0.85 - 0.5 * v).toFixed(2); s.frameThresh = +(0.38 - 0.16 * v).toFixed(2);
    syncControls(); recomputeLater();
  });
  $$('.subtabs button').forEach((b) => b.onclick = () => {
    $$('.subtabs button').forEach((x) => x.classList.toggle('on', x === b));
    $$('.spage').forEach((pg) => pg.classList.toggle('on', pg.dataset.sp === b.dataset.sp));
  });
  $('#pMetro').onchange = () => { player.metro = $('#pMetro').checked; localStorage.metro = player.metro ? 1 : 0; };
  $('#pCount').onchange = () => { player.countIn = $('#pCount').checked; localStorage.countIn = player.countIn ? 1 : 0; };
  $('#pMetro').checked = player.metro = localStorage.metro === '1';
  $('#pCount').checked = player.countIn = localStorage.countIn === '1';
  $$('#sRep button').forEach((b) => b.onclick = () => { P.data.settings.repeats = b.dataset.v; syncControls(); recomputeLater(); });
  $$('#sEngine button').forEach((b) => b.onclick = async () => {
    const v = b.dataset.v;
    if (v === 'tk' && !P.data.tkNotes) { if (!(await runPianoHD())) return; }
    P.data.settings.engine = v; P.cache.exKey = null; syncControls(); recompute(); saveLater();
  });
  $$('[data-tb]').forEach((b) => b.onclick = () => {
    const s = P.data.settings, cur = s.bpm || P.res.bpm, a = b.dataset.tb;
    s.bpm = a === 'half' ? cur / 2 : a === 'double' ? cur * 2 : cur + +a;
    s.bpm = Math.max(30, Math.min(260, Math.round(s.bpm * 2) / 2)); $('#sBpm').value = s.bpm; recomputeLater();
  });
  $('#sBpm').onchange = () => { const v = +$('#sBpm').value; if (v >= 30 && v <= 260) { P.data.settings.bpm = v; recomputeLater(); } };
  $('#bReana').onclick = () => reanalyse();
  $('#bAuto').onclick = () => { P.data.settings.bpm = null; recomputeLater(); toast('Tempo détecté automatiquement'); };
  $('#bReset').onclick = () => { P.data.settings = { ...DEFAULTS, bpm: P.data.metro || null }; syncControls(); recomputeLater(); };
  $('#instSel').onchange = () => { P.meta.instrument = $('#instSel').value; P.data.settings.sound = null; applySound(DEF_SOUND[P.meta.instrument] || 'grand'); recomputeLater(); };
  $('#pName').onchange = () => { P.meta.name = $('#pName').value.trim() || 'Sans titre'; recomputeLater(); };
})();
function syncControls() {
  const s = P.data.settings;
  for (const [id, key, , fmt, out] of SET) { $('#' + id).value = id === 'sTreb' ? +(1.6 - (s[key] ?? 1)).toFixed(2) : s[key]; if (fmt) $('#' + out).textContent = fmt(s[key] ?? 1); }
  for (const [id, key] of CHECKS) $('#' + id).checked = !!s[key];
  $$('#sMode button').forEach((b) => b.classList.toggle('on', b.dataset.v === s.mode));
  $('#sSens').value = s.sens ?? 0.5; $('#vSens').textContent = Math.round((s.sens ?? 0.5) * 100) + ' %';
  $$('#sRep button').forEach((b) => b.classList.toggle('on', b.dataset.v === (s.repeats || 'merge')));
  const t = P.data.tune;
  $('#tuneInfo').textContent = !t ? 'Projet ancien : relance l\'analyse pour vérifier l\'accordage.' : t.rate === 1 ? 'Instrument juste (' + (t.cents > 0 ? '+' : '') + t.cents + ' cents) — aucune correction nécessaire.' : 'Instrument ' + (t.cents < 0 ? 'trop bas' : 'trop haut') + ' de ' + Math.abs(t.cents) + ' cents — corrigé automatiquement.';
  const eng = s.engine === 'tk' && P.data.tkNotes ? 'tk' : 'bp';
  $$('#sEngine button').forEach((b) => b.classList.toggle('on', b.dataset.v === eng));
  $('#engHint').textContent = eng === 'tk' ? 'Piano HD : modèle spécialisé piano (Transkun), très précis sur un son propre (fichier, bon micro). Les seuils ne s\'appliquent pas.' : 'Universel : tous instruments, rapide, tolère les enregistrements de téléphone.';
  for (const id of ['sOn', 'sFr', 'sMin', 'sMel', 'sSens', 'sTreb']) $('#' + id).closest('.field, .tog').classList.toggle('dim', eng === 'tk');
  if (s.bpm) $('#sBpm').value = s.bpm;
  refreshPicks(); fillRanges();
}
function fillRanges() { for (const r of $$('input[type=range]')) r.style.setProperty('--p', ((r.value - r.min) / (r.max - r.min)) * 100 + '%'); }
document.addEventListener('input', (e) => { if (e.target.type === 'range') fillRanges(); });

async function reanalyse() {
  overlay(true, 'Vérification de l\'accordage…', 0.02);
  try {
    const ab = await P.data.audio.arrayBuffer();
    let { pcm } = await decodeAudio(ab);
    const cents = estimateTuning(pcm, 22050), rate = Math.abs(cents) >= 8 ? 2 ** (-cents / 1200) : 1;
    if (rate !== 1) ({ pcm } = await decodeAudio(ab, 22050, rate));
    P.data.raw = await compute('bp', pcm, (p) => overlay(true, 'Nouvelle analyse…', 0.05 + 0.95 * p));
    P.data.tune = { cents, rate }; P.data.tkNotes = null;
    P.data.settings = { ...DEFAULTS, bpm: P.data.metro || null, sound: P.data.settings.sound };
    P.cache.exKey = null; syncControls(); recompute(); saveLater();
    toast(rate !== 1 ? `Accordage corrigé (${cents > 0 ? '+' : ''}${cents} cents)` : 'Analyse mise à jour');
  } catch (e) { console.error(e); toast('Échec de la nouvelle analyse'); }
  finally { overlay(false); }
}
async function runPianoHD() {
  overlay(true, 'Chargement du modèle piano HD…', 0.01, '≈ 60 Mo, une seule fois par session');
  try {
    const rate = P.data.tune?.rate || 1;
    const { pcm, duration } = await decodeAudio(await P.data.audio.arrayBuffer(), 44100, rate);
    const t0 = performance.now();
    P.data.tkNotes = (await compute('tk', pcm, (p, st) => {
      if (st === 'model') return overlay(true, 'Chargement du modèle piano HD…', p, '≈ 60 Mo, une seule fois par session');
      const el = (performance.now() - t0) / 1000, left = p > 0.02 ? el / p - el : 0;
      overlay(true, 'Analyse piano haute précision…', 0.1 + 0.9 * p, left ? 'Reste environ ' + fmtTime(left) : fmtTime(duration) + ' d\'audio');
    })).map((n) => {
      // nuance de chaque note estimée depuis l'analyse universelle (pour une lecture vivante)
      const raw = P.data.raw, fps = 22050 / 256, f0 = Math.round((n.start / 1) * fps), c = n.pitch - 21;
      let a = 0; if (raw && c >= 0 && c < 88) for (let f = Math.max(0, f0 - 2); f < Math.min(raw.nFrames, f0 + 4); f++) a = Math.max(a, raw.frames[f * 88 + c]);
      const amp = a ? Math.min(1, 0.25 + a) : 0.7;
      return rate === 1 ? { ...n, amp } : { ...n, amp, start: n.start * rate, dur: n.dur * rate };
    });
    toast(P.data.tkNotes.length + ' notes détectées (Piano HD)');
    return true;
  } catch (e) { console.error(e); toast('Piano HD indisponible : ' + (e.message || e), 4000); return false; }
  finally { overlay(false); }
}

// ---------- export ----------
$('#bMenu').onclick = () => { $('#pmenu').classList.remove('hidden'); };
$('#pmenu').addEventListener('click', (e) => { if (e.target === $('#pmenu') || e.target.closest('[data-close]')) $('#pmenu').classList.add('hidden'); });
$('#mExport').onclick = () => { $('#pmenu').classList.add('hidden'); $('#sheet').classList.remove('hidden'); };
$('#mDelete').onclick = async () => {
  $('#pmenu').classList.add('hidden');
  if (P && await askConfirm('Supprimer la partition ?', `« ${P.meta.name} » sera définitivement effacée de ce téléphone.`)) { const id = P.meta.id; player.pause(); P = null; await store.deleteProject(id); toast('Partition supprimée'); go('home'); }
};
// petites fenêtres d'options flottantes
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-pop]');
  if (b) { const pop = document.getElementById(b.dataset.pop), was = !pop.classList.contains('hidden'); $$('.pop').forEach((x) => x.classList.add('hidden')); if (!was) pop.classList.remove('hidden'); return; }
  if (!e.target.closest('.pop')) $$('.pop').forEach((x) => x.classList.add('hidden'));
});
$('#sheet').addEventListener('click', async (e) => {
  if (e.target === $('#sheet') || e.target.closest('[data-close]')) return $('#sheet').classList.add('hidden');
  const b = e.target.closest('[data-ex]'); if (!b || !P) return;
  const share = $('#exShare').checked, title = P.meta.name, inst = getInst(P.meta.instrument);
  $('#sheet').classList.add('hidden');
  try {
    if (b.dataset.ex === 'xml') await exportXML(title, P.res.xml, share);
    if (b.dataset.ex === 'audio') { const bl = P.data.audio, ext = (bl.type.split('/')[1] || 'wav').split(';')[0].replace('mpeg', 'mp3').replace('x-wav', 'wav'); await saveFile(title.replace(/[^\p{L}\p{N} _.-]+/gu, '').slice(0, 60) + '.' + ext, bl, share); }
    if (b.dataset.ex === 'mid') { const t0 = P.res.tickToSec(0); await exportMIDI(title, P.res.evQ.map((e) => ({ ...e, t: e.t - t0 })), P.res.bpm, inst.program, share); }
    if (b.dataset.ex === 'pdf') { overlay(true, 'Mise en page PDF…', 0.5); await exportPDF(title, P.res.xml, share); }
    toast('Export terminé ✓');
  } catch (err) { if (err?.name === 'AbortError' || err?.code === 'declined') return; console.error(err); toast(err?.code === 'host_unavailable' ? 'Enregistrement de fichier impossible ici : ouvre la page dans un navigateur' : 'Échec de l\'export'); }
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
const WK = "registerProcessor('cap',class extends AudioWorkletProcessor{process(i){const c=i[0]&&i[0][0];if(c)this.port.postMessage(c.slice(0));return true}})";
function wavBlob(chunks, sr) {
  const n = chunks.reduce((s, c) => s + c.length, 0), buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const w = (o, str) => { for (let i = 0; i < str.length; i++) v.setUint8(o + i, str.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  let o = 44; for (const c of chunks) for (let i = 0; i < c.length; i++, o += 2) v.setInt16(o, Math.max(-1, Math.min(1, c[i])) * 32767, true);
  return new Blob([buf], { type: 'audio/wav' });
}
async function startRec() {
  if (!navigator.mediaDevices?.getUserMedia) return toast('Micro non disponible dans ce navigateur');
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1, sampleRate: 48000 } });
    const c = player.ensure(); await c.resume();
    const src = c.createMediaStreamSource(stream), an = c.createAnalyser(); an.fftSize = 4096; an.smoothingTimeConstant = 0.5; src.connect(an);
    const useMetro = $('#mOn').checked, bpm = mBpm(), chunks = [];
    let node = null, mr = null;
    try { // capture sans perte (PCM brut → WAV)
      await c.audioWorklet.addModule(URL.createObjectURL(new Blob([WK], { type: 'application/javascript' })));
      node = new AudioWorkletNode(c, 'cap'); node.port.onmessage = (e) => chunks.push(e.data);
      const mute = c.createGain(); mute.gain.value = 0; src.connect(node); node.connect(mute); mute.connect(c.destination);
    } catch { // repli : enregistreur compressé
      const mime = ['audio/webm;codecs=opus', 'audio/mp4'].find((m) => window.MediaRecorder?.isTypeSupported?.(m)) || '';
      mr = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 256000 } : undefined);
      mr.ondataavailable = (e) => e.data.size && chunks.push(e.data); mr.start(250);
    }
    const finish = () => { pending = { blob: node ? wavBlob(chunks, c.sampleRate) : new Blob(chunks, { type: mr.mimeType }), bpm: useMetro ? bpm : null }; showDone(); };
    rec = { stream, src, an, node, mr, finish, t0: performance.now(), buf: new Float32Array(an.fftSize), fbuf: new Uint8Array(an.frequencyBinCount), n: 0, sr: c.sampleRate };
    document.querySelector('.qbadge').lastChild.textContent = node ? `WAV ${Math.round(c.sampleRate / 1000)} kHz · son brut sans traitement` : 'Compressé 256 kb/s';
    if (useMetro) startMetro(bpm);
    $('#rBtn').classList.add('on'); $('#rDone').classList.add('hidden');
    $('#rHint').textContent = useMetro ? 'Enregistrement… (écouteurs conseillés avec le métronome)' : 'Enregistrement… appuie pour arrêter';
    recLoop();
  } catch (e) {
    console.error(e);
    if (window.claude?.use) { $('#rHint').textContent = 'Dans Claude, le micro est bloqué. Enregistre avec l\'Enregistreur de ton téléphone, puis utilise « Importer un audio » sur l\'accueil (ou installe l\'APK Nota).'; toast('Micro indisponible dans Claude', 3000); }
    else toast('Accès au micro refusé : autorise-le dans les réglages', 4000);
  }
}
function fitCanvas(cv) { const d = Math.min(devicePixelRatio || 1, 2.5), w = cv.clientWidth, h = cv.clientHeight; if (cv.width !== Math.round(w * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); } const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); return { g, w, h }; }
function recLoop() {
  if (!rec) return;
  const { an, buf, fbuf } = rec;
  an.getFloatTimeDomainData(buf); an.getByteFrequencyData(fbuf);
  let pk = 0, rms = 0; for (const v of buf) { pk = Math.max(pk, Math.abs(v)); rms += v * v; } rms = Math.sqrt(rms / buf.length);
  // couronne de spectre autour du bouton
  { const { g, w, h } = fitCanvas($('#rRadial')); g.clearRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2, r0 = Math.min(w, h) * 0.33, n = 96;
    for (let i = 0; i < n; i++) {
      const bin = Math.floor(2 + (i / n) ** 1.8 * 400), v = fbuf[bin] / 255, a = (i / n) * Math.PI * 2 - Math.PI / 2;
      const r1 = r0 + 4, r2 = r1 + 6 + v * Math.min(w, h) * 0.16;
      g.strokeStyle = `rgba(${200 + v * 55},${205 + v * 30},${215 - v * 120},${0.25 + v * 0.75})`; g.lineWidth = 2.2; g.lineCap = 'round';
      g.beginPath(); g.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); g.stroke();
    } }
  // spectrogramme défilant
  { const cv = $('#rWave'), { g, w, h } = fitCanvas(cv);
    const img = g.getImageData(0, 0, cv.width, cv.height); g.putImageData(img, -2 * (cv.width / w), 0);
    const x = w - 2;
    for (let y = 0; y < h; y++) {
      const bin = Math.floor(1 + ((h - y) / h) ** 2.2 * 700), v = fbuf[bin] / 255;
      const l = Math.round(10 + v * v * 245); g.fillStyle = `rgb(${l},${Math.round(l * 1.02)},${Math.min(255, Math.round(l * 1.08 + v * 20))})`; g.fillRect(x, y, 2, 1);
    } }
  const db = 20 * Math.log10(Math.max(rms * 1.6, 1e-4));
  $('#rMeter').style.width = Math.max(0, Math.min(100, ((db + 48) / 48) * 100)) + '%';
  $('#rMeter').classList.toggle('hot', pk > 0.95);
  $('#rTimer').textContent = fmtTime((performance.now() - rec.t0) / 1000);
  if (rec.n++ % 3 === 0) {
    const f = yin(buf.subarray(0, 2048), rec.sr);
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
  if (r.mr) { if (!silent) r.mr.onstop = r.finish; if (r.mr.state !== 'inactive') r.mr.stop(); }
  else if (!silent) r.finish();
  r.node?.disconnect(); r.stream.getTracks().forEach((t) => t.stop()); r.src.disconnect();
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

// ---------- animation d'accueil ----------
(function hero() {
  const cv = $('#heroFx'); let t = 0;
  const frame = () => {
    if ($('#v-home').classList.contains('on')) {
      const { g, w, h } = fitCanvas(cv); g.clearRect(0, 0, w, h); t += 0.012;
      for (let k = 0; k < 5; k++) {
        const gr = g.createLinearGradient(0, 0, w, 0);
        gr.addColorStop(0, 'rgba(200,206,214,0)'); gr.addColorStop(0.5, `rgba(235,239,244,${0.5 - k * 0.08})`); gr.addColorStop(1, 'rgba(200,206,214,0)');
        g.strokeStyle = gr; g.lineWidth = k ? 1 : 1.8; g.beginPath();
        for (let x = 0; x <= w; x += 3) {
          const u = x / w, env = Math.sin(Math.PI * u) ** 1.5;
          const y = h / 2 + env * h * 0.34 * (Math.sin(u * 9 + t * (1.4 + k * 0.3) + k) * 0.6 + Math.sin(u * 23 - t * 2.1 + k * 2) * 0.25 + Math.sin(u * 51 + t * 3 + k) * 0.1);
          x ? g.lineTo(x, y) : g.moveTo(x, y);
        }
        g.stroke();
      }
      // notes qui émergent de l'onde
      for (let i = 0; i < 7; i++) { const u = ((i * 0.137 + t * 0.05) % 1), x = u * w, y = h * 0.5 - Math.sin(Math.PI * u) * h * 0.38 - 6;
        g.fillStyle = `rgba(240,243,247,${Math.sin(Math.PI * u) * 0.7})`; g.beginPath(); g.ellipse(x, y, 4.2, 3.2, -0.35, 0, 7); g.fill(); g.fillRect(x + 3.2, y - 14, 1.3, 13); }
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
})();

// ---------- démarrage ----------
if ('serviceWorker' in navigator && !Capacitor.isNativePlatform() && location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
enhanceSelects(); fillRanges();
history.replaceState(null, '', '#home');
route();
