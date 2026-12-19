// Exports : MusicXML, MIDI, PDF (+ partage natif sous Android)
import { Midi } from '@tonejs/midi';
import { Capacitor } from '@capacitor/core';
import { zipSync } from 'fflate';
import { OpenSheetMusicDisplay } from 'opensheetmusicdisplay';

const safe = (s) => (s || 'partition').replace(/[^\p{L}\p{N} _.-]+/gu, '').trim().slice(0, 60) || 'partition';

export async function saveFile(name, blob, share = false) {
  if (Capacitor.isNativePlatform()) {
    const { Filesystem, Directory } = await import('@capacitor/filesystem');
    const { Share } = await import('@capacitor/share');
    const b64 = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(',')[1]); fr.readAsDataURL(blob); });
    const w = await Filesystem.writeFile({ path: name, data: b64, directory: Directory.Cache });
    try { await Filesystem.writeFile({ path: 'Nota/' + name, data: b64, directory: Directory.Documents, recursive: true }); } catch {}
    await Share.share({ title: name, files: [w.uri] });
    return 'shared';
  }
  if (window.claude?.use) {
    const dl = await window.claude.use('downloads');
    if (dl) {
      let fname = name, data = blob;
      if (!/\.(pdf|zip|txt|json|mp3|wav|webm|mp4|m4a)$/i.test(name)) { // .musicxml / .mid → zip autorisé
        data = new Blob([zipSync({ [name]: new Uint8Array(await blob.arrayBuffer()) })]);
        fname = name.replace(/\.[^.]+$/, '') + '.zip';
      }
      await dl.save({ filename: fname, data });
      return 'downloaded';
    }
  }
  const file = new File([blob], name, { type: blob.type });
  if (share && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: name }); return 'shared'; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  return 'downloaded';
}

export const exportXML = (title, xml, share) =>
  saveFile(safe(title) + '.musicxml', new Blob([xml], { type: 'application/vnd.recordare.musicxml+xml' }), share);

export function exportMIDI(title, events, bpm, program, share) {
  const midi = new Midi();
  midi.header.setTempo(bpm); midi.header.name = title;
  const tr = midi.addTrack(); tr.instrument.number = program; tr.name = title;
  const t0 = Math.min(0, ...events.map((e) => e.t));
  for (const e of events) tr.addNote({ midi: e.p, time: e.t - t0, duration: Math.max(0.03, e.d), velocity: e.v ?? 0.8 });
  return saveFile(safe(title) + '.mid', new Blob([midi.toArray()], { type: 'audio/midi' }), share);
}

export async function exportPDF(title, xml, share) {
  const { jsPDF } = await import('jspdf');
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-10000px;top:0;width:1000px;background:#fff';
  document.body.appendChild(host);
  try {
    const osmd = new OpenSheetMusicDisplay(host, { autoResize: false, backend: 'svg', pageFormat: 'A4_P', drawTitle: true, autoBeam: true, pageBackgroundColor: '#FFFFFF' });
    await osmd.load(xml); osmd.render();
    const svgs = [...host.querySelectorAll('svg')];
    const pdf = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });
    for (let i = 0; i < svgs.length; i++) {
      const svg = svgs[i];
      svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      const w = svg.width.baseVal.value || svg.getBoundingClientRect().width, h = svg.height.baseVal.value || svg.getBoundingClientRect().height;
      const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }));
      const img = await new Promise((r, j) => { const im = new Image(); im.onload = () => r(im); im.onerror = j; im.src = url; });
      const cv = document.createElement('canvas'), sc = 2.4;
      cv.width = w * sc; cv.height = h * sc;
      const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(url);
      if (i) pdf.addPage();
      const ph = Math.min(297, (210 * h) / w);
      pdf.addImage(cv.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 210, ph);
    }
    return saveFile(safe(title) + '.pdf', pdf.output('blob'), share);
  } finally { host.remove(); }
}
