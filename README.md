# Nota — Audio → Partition (Android)

Transcription audio/voix → partition multi-instruments + tuto piano « notes qui tombent ».
Moteur : Basic Pitch (Spotify, réseau neuronal polyphonique) exécuté sur l'appareil via TensorFlow.js.

## Obtenir l'APK (sans rien installer)
1. Crée un dépôt GitHub (privé possible) et pousse ce dossier sur la branche `main`.
2. Onglet **Actions** → workflow « Build Android APK » se lance tout seul (~6 min).
3. Télécharge l'artefact **Nota-APK** → `app-debug.apk` → installe-le sur ton téléphone
   (autoriser « sources inconnues »).

## En local
```
npm install
npm run dev          # version web sur http://localhost:5173
npm run build && npx cap add android && npx cap sync android && npx cap open android
```
(Ajoute `RECORD_AUDIO` et `MODIFY_AUDIO_SETTINGS` dans `android/app/src/main/AndroidManifest.xml`.)

## Structure
- `src/engine/transcribe.js` — décodage, IA Basic Pitch, extraction de notes optimisée
- `src/engine/theory.js` — instruments, tonalité, tempo, mélodie, quantification
- `src/engine/musicxml.js` — génération MusicXML (grand staff, liaisons, triolets, transpositeurs)
- `src/engine/synth.js` — lecteur (synthé multi-timbres + audio original)
- `src/ui/falling.js` — tuto piano animé
- `src/engine/export.js` — PDF, MusicXML, MIDI, partage Android
