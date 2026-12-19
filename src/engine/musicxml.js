// Génération MusicXML 4.0 (grand staff, liaisons, triolets, instruments transpositeurs)
import { TPQ, spell, normFifths } from './theory.js';

const VALUES = [
  { t: 96, type: 'whole' }, { t: 72, type: 'half', dot: 1 }, { t: 48, type: 'half' },
  { t: 36, type: 'quarter', dot: 1 }, { t: 24, type: 'quarter' }, { t: 18, type: 'eighth', dot: 1 },
  { t: 16, type: 'quarter', tup: 1 }, { t: 12, type: 'eighth' }, { t: 9, type: '16th', dot: 1 },
  { t: 8, type: 'eighth', tup: 1 }, { t: 6, type: '16th' }, { t: 4, type: '16th', tup: 1 }, { t: 3, type: '32nd' },
];
const esc = (s) => String(s).replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]));

function decompose(pos, len, beat) {
  const out = [];
  while (len > 0) {
    let v = VALUES.find((x) => x.t <= len && pos % Math.min(x.t, beat) === 0 &&
      (!x.tup || Math.floor(pos / TPQ) === Math.floor((pos + x.t - 1) / TPQ)));
    if (!v) v = VALUES.find((x) => x.t <= len) || { t: len, type: '32nd' };
    out.push({ pos, ...v });
    pos += v.t; len -= v.t;
  }
  return out;
}

function slicesFor(notes, total, measureTicks) {
  const b = new Set([0, total]);
  for (let m = measureTicks; m < total; m += measureTicks) b.add(m);
  for (const n of notes) { b.add(n.start); b.add(Math.min(n.end, total)); }
  const bounds = [...b].sort((x, y) => x - y);
  const sorted = [...notes].sort((a, b2) => a.start - b2.start);
  const out = [];
  let ptr = 0; const active = [];
  for (let i = 0; i < bounds.length - 1; i++) {
    const a = bounds[i], z = bounds[i + 1];
    while (ptr < sorted.length && sorted[ptr].start <= a) active.push(sorted[ptr++]);
    for (let k = active.length - 1; k >= 0; k--) if (active[k].end <= a) active.splice(k, 1);
    const map = new Map();
    for (const n of active) if (n.start <= a && n.end >= z) {
      const onset = n.start === a;
      if (!map.has(n.pitch) || onset) map.set(n.pitch, { p: n.pitch, onset });
    }
    out.push({ a, z, ps: [...map.values()].sort((x, y) => x.p - y.p) });
  }
  // liaisons vers la note suivante
  for (let i = 0; i < out.length; i++) {
    const nx = out[i + 1];
    for (const p of out[i].ps) p.tieNext = !!(nx && nx.a === out[i].z && nx.ps.some((q) => q.p === p.p && !q.onset));
  }
  return out;
}

export function buildMusicXML(qnotes, o) {
  const { inst, title, bpm, num, den, fifths, split = 60 } = o;
  const wf = normFifths(fifths + inst.keyShift);
  const shortTitle = title.length > 26 ? title.slice(0, 25).trim() + '…' : title;
  const measureTicks = Math.round(num * (4 / den) * TPQ);
  const beat = den === 8 && num % 3 === 0 ? TPQ * 1.5 : TPQ * (4 / den);
  const staves = inst.clefs.length;
  const written = qnotes.map((n) => ({ ...n, pitch: n.pitch + inst.transpose }));
  const byStaff = staves === 2
    ? [written.filter((n) => (n.hand ? n.hand === 'R' : n.pitch - inst.transpose >= split)), written.filter((n) => (n.hand ? n.hand === 'L' : n.pitch - inst.transpose < split))]
    : [written];
  const end = qnotes.reduce((m, n) => Math.max(m, n.end), 0);
  const nM = Math.max(1, Math.ceil(end / measureTicks));
  const total = nM * measureTicks;
  const staffSlices = byStaff.map((ns) => slicesFor(ns, total, measureTicks));

  let x = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="4.0"><work><work-title>${esc(shortTitle)}</work-title></work>
<identification><creator type="composer">Transcription Nota</creator><encoding><software>Nota</software></encoding></identification>
<part-list><score-part id="P1"><part-name>${esc(inst.name)}</part-name><score-instrument id="P1-I1"><instrument-name>${esc(inst.name)}</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>${inst.program + 1}</midi-program></midi-instrument></score-part></part-list>
<part id="P1">`;

  for (let m = 0; m < nM; m++) {
    const m0 = m * measureTicks, m1 = m0 + measureTicks;
    x += `<measure number="${m + 1}">`;
    if (m === 0) {
      x += `<attributes><divisions>${TPQ}</divisions><key><fifths>${wf}</fifths></key><time><beats>${num}</beats><beat-type>${den}</beat-type></time>`;
      if (staves > 1) x += `<staves>${staves}</staves>`;
      inst.clefs.forEach((c, i) => {
        x += `<clef number="${i + 1}"><sign>${c.sign}</sign><line>${c.line}</line>${c.oct ? `<clef-octave-change>${c.oct}</clef-octave-change>` : ''}</clef>`;
      });
      if (inst.xt) x += `<transpose><diatonic>${inst.xt.d}</diatonic><chromatic>${inst.xt.c}</chromatic>${inst.xt.o ? `<octave-change>${inst.xt.o}</octave-change>` : ''}</transpose>`;
      x += `</attributes><direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${Math.round(bpm)}</per-minute></metronome></direction-type><sound tempo="${Math.round(bpm)}"/></direction>`;
    }
    staffSlices.forEach((sl, si) => {
      const staff = si + 1, voice = si === 0 ? 1 : 5;
      if (si > 0) x += `<backup><duration>${measureTicks}</duration></backup>`;
      const inM = sl.filter((s) => s.a >= m0 && s.z <= m1);
      if (inM.every((s) => !s.ps.length)) {
        x += `<note><rest measure="yes"/><duration>${measureTicks}</duration><voice>${voice}</voice><staff>${staff}</staff></note>`;
        return;
      }
      const evs = [];
      for (const s of inM) {
        const parts = decompose(s.a - m0, s.z - s.a, beat);
        parts.forEach((pv, pi) => evs.push({ pv, s, first: pi === 0, last: pi === parts.length - 1 }));
      }
      // groupes de triolets par temps
      const tupIdx = evs.map((e, i) => (e.pv.tup ? i : -1)).filter((i) => i >= 0);
      const tupStart = new Set(), tupStop = new Set();
      for (const i of tupIdx) {
        const bt = Math.floor(evs[i].pv.pos / TPQ);
        const grp = tupIdx.filter((j) => Math.floor(evs[j].pv.pos / TPQ) === bt);
        tupStart.add(grp[0]); tupStop.add(grp[grp.length - 1]);
      }
      evs.forEach((e, i) => {
        const { pv, s } = e;
        const tail = `<voice>${voice}</voice><type>${pv.type}</type>${pv.dot ? '<dot/>' : ''}${pv.tup ? '<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>' : ''}<staff>${staff}</staff>`;
        const tupN = (tupStart.has(i) ? '<tuplet type="start" bracket="yes"/>' : '') + (tupStop.has(i) ? '<tuplet type="stop"/>' : '');
        if (!s.ps.length) {
          x += `<note><rest/><duration>${pv.t}</duration>${tail}${tupN ? `<notations>${tupN}</notations>` : ''}</note>`;
          return;
        }
        s.ps.forEach((p, k) => {
          const sp = spell(p.p, wf);
          const tStop = e.first ? !p.onset : true;
          const tStart = e.last ? p.tieNext : true;
          const ties = (tStop ? '<tie type="stop"/>' : '') + (tStart ? '<tie type="start"/>' : '');
          const nots = (tStop ? '<tied type="stop"/>' : '') + (tStart ? '<tied type="start"/>' : '') + (k === 0 ? tupN : '');
          x += `<note>${k ? '<chord/>' : ''}<pitch><step>${sp.step}</step>${sp.alter ? `<alter>${sp.alter}</alter>` : ''}<octave>${sp.octave}</octave></pitch><duration>${pv.t}</duration>${ties}${tail}${nots ? `<notations>${nots}</notations>` : ''}</note>`;
        });
      });
    });
    if (m === nM - 1) x += `<barline location="right"><bar-style>light-heavy</bar-style></barline>`;
    x += `</measure>`;
  }
  return x + `</part></score-partwise>`;
}
