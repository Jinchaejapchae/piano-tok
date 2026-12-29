# PianoTok (피아노톡) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build **피아노톡 (PianoTok)** — an offline-capable beginner-to-intermediate piano practice app for a 3rd-grade girl with a central music staff, bottom multi-touch piano keyboard, 4-stage curriculum (4 interactive lessons + 26 copyright-safe songs), private local song studio (MIDI + Korean solfege), packaged from one core into Apple PWA, Android `.apk`, and Windows Tauri v2 `.exe`.

**Architecture:** A single Vite + TypeScript web core (`web/`) renders HiDPI Canvas 2D music notation (`SheetRenderer`), handles multi-touch/keyboard/Web MIDI input (`PianoKeyboard`), synthesizes low-latency polyphonic audio (`WebAudioPianoSynth`), and compiles into a self-contained static bundle (`web/dist/`). That exact bundle ships as an offline HTTPS Apple PWA, gets embedded into an Android Gradle WebView APK (`android/` via `WebViewAssetLoader`), and serves as the frontend for a Tauri v2 Windows `.exe` (`src-tauri/` + GitHub Actions).

**Tech Stack:** TypeScript 5, Vite 6, Vitest 3, HTML5 Canvas 2D, Web Audio API, Web MIDI API (progressive enhancement), Service Worker PWA, Android Gradle 8.8 / OpenJDK 21 / Android SDK 34–35, Tauri v2 (Rust 1.100 / WebView2).

**Spec:** [2026-12-29-pianotok-design.md](file:///home/antigravity/Jinchaejapchae/piano-tok/docs/superpowers/specs/2026-12-29-pianotok-design.md)

## Global Constraints

- Brand name: **피아노톡 (PianoTok)**; Korean UI throughout.
- Offline bundled fonts (OFL `.woff2` inside `web/public/fonts/`, zero external CDN dependency at runtime): `Jua` (headings/buttons/badges) and `Gowun Dodum` (body/solfege/finger numbers).
- Palette: background `#FFFDF8`, card `#F7F4FF`, RH/accent `#FF7A90`, LH `#56B4E9`, star `#FFD166`, text `#3A2E39`; rainbow solfege colors: 도 `#FF6B7B`, 레 `#FF9E57`, 미 `#F2C94C`, 파 `#4CC38A`, 솔 `#4DA6FF`, 라 `#9B7BFF`, 시 `#E972B9`.
- Copyright isolation: built-in songs must only have `license: 'public-domain' | 'original'`. `private-songs/` must be in `.gitignore` and excluded from default `web/dist/` builds unless `PIANOTOK_INCLUDE_PRIVATE=1` is explicitly set.
- Anti-punitive child UX: wrong notes produce soft shake + target key glow (no buzzer/red X/fail screen); completing any song awards at least 1 star (85%+ = 3★, 65%+ = 2★, else 1★).
- Responsive touch floor: Stage 3–4 built-in songs primarily fit `C3~C5` (15 white keys); when viewport width forces white key width `< 38px` on two-hand songs, offer dual-row keyboard (`RH C4~C5` top, `LH C3~B3` bottom).
- CWD-independent scripts: all shell/batch scripts resolve paths from their own script location (`dirname "$0"` / `%~dp0`).
- Never push, create GitHub repos, or publish without explicit user approval ("올려").

## Review Focus

1. **iOS Safari suspended `AudioContext` & stuck multi-touch notes:** First pointer interaction must unlock `AudioContext`, and `pointercancel`/`pointerleave` must always release the active voice for that `pointerId` without dropping other held fingers. *(Pinned in Task 4 & Task 6 tests)*
2. **Staggered child chord presses in Wait Mode:** A 9-year-old pressing a 2- or 3-note chord 200ms apart must get credit within the 350ms chord window without prematurely advancing or marking the first key wrong. *(Pinned in Task 5 tests)*
3. **Accidental leakage of `private-songs/` into public PWA builds:** Even when `private-songs/sample.json` exists locally on disk, a default build (`PIANOTOK_INCLUDE_PRIVATE` unset) must yield 0 private songs in the compiled bundle. *(Pinned in Task 2 tests)*
4. **Malformed `.mid` files or invalid Korean solfege text in My Songs Studio:** Empty files, non-SMF headers, truncated tracks, or unknown Korean tokens must return structured Korean error messages instead of throwing uncaught exceptions or corrupting storage. *(Pinned in Task 3 tests)*
5. **Measure-scoped accidentals and naturals (`♮`) under key signatures:** In G major (`F#`), an `F` natural inside measure 1 must render `♮`, and an `F#` in measure 2 must reset to the key signature cleanly (with optional muted helper `#` when hints are ON). *(Pinned in Task 1 tests)*

---

## File Structure Overview

- `piano-tok/.gitignore` — ignores `node_modules/`, `web/dist/`, `private-songs/`, `dist-packages/`, Android & Rust build outputs.
- `web/` — single TypeScript + Vite + Vitest core app (`src/types/`, `src/theory/`, `src/data/`, `src/parsers/`, `src/audio/`, `src/engine/`, `src/notation/`, `src/input/`, `src/storage/`, `src/ui/`, `src/styles/`, `public/fonts/`, `public/icons/`, `public/manifest.webmanifest`, `public/sw.js`, `tests/`).
- `private-songs/README.md` (tracked example only via `!.gitignore` exception? No — keep `private-songs/` fully ignored and put template doc in `docs/private-songs-guide.md`).
- `android/` — Gradle 8.8 Kotlin Android app wrapping `web/dist/` via `WebViewAssetLoader`.
- `src-tauri/` — Tauri v2 Rust Windows app pointing `frontendDist` to `../web/dist`.
- `scripts/` — `build-android.sh`, `build-windows.bat`, `sync-web.mjs`.
- `.github/workflows/build-release.yml` — CI building PWA bundle, Android `.apk`, and Windows `.exe`.

---

### Task 1: Project Scaffold, Offline Fonts & Music Theory/Pitch Engine

**Files:**
- Create: `piano-tok/.gitignore`
- Create: `piano-tok/web/package.json`, `piano-tok/web/tsconfig.json`, `piano-tok/web/vite.config.ts`, `piano-tok/web/index.html`
- Create: `piano-tok/web/public/fonts/Jua-Regular.woff2`, `piano-tok/web/public/fonts/GowunDodum-Regular.woff2`
- Create: `piano-tok/web/src/types/music.ts`, `piano-tok/web/src/types/progress.ts`
- Create: `piano-tok/web/src/theory/pitch.ts`
- Test: `piano-tok/web/tests/pitch.test.ts`

**Interfaces:**
- Consumes: none
- Produces:
  - `types/music.ts`: `KeySignature = 'C' | 'G' | 'F'`, `NoteSpelling` (`'C'|'C#'|'Db'|'D'|'D#'|'Eb'|'E'|'F'|'F#'|'Gb'|'G'|'G#'|'Ab'|'A'|'A#'|'Bb'|'B'`), `Hand = 'R' | 'L'`, `Finger = 1 | 2 | 3 | 4 | 5`, `ClefMode = 'treble' | 'grand'`, `SongLicense = 'public-domain' | 'original' | 'user-private'`, `NoteEvent`, `Song`, `LessonStep`, `InteractiveLesson`.
  - `types/progress.ts`: `PracticeMode = 'wait' | 'rhythm' | 'listen'`, `HandMode = 'both' | 'R' | 'L'`, `VoicePreset = 'piano' | 'musicbox' | 'epiano'`, `AppSettings`, `SongProgress`, `StampRecord`.
  - `theory/pitch.ts`:
    - `midiToFrequency(midi: number): number`
    - `resolvePitchDisplay(midi: number, keySig: KeySignature, explicitSpelling?: NoteSpelling): { letter: 'C'|'D'|'E'|'F'|'G'|'A'|'B'; accidental: '#' | 'b' | ''; octave: number; diatonicStep: number; koreanName: string; colorHex: string }`
    - `computeMeasureAccidentals(notes: NoteEvent[], keySig: KeySignature, beatsPerMeasure: number, hintsOn: boolean): Map<string, { symbol: '#' | 'b' | '♮' | ''; isHelper: boolean }>`
    - `midiToKoreanSolfege(midi: number, spelling?: NoteSpelling): string`

- [ ] **Step 1: Initialize git repo, `.gitignore`, Vite/TS/Vitest config, and download offline OFL `.woff2` fonts (`Jua` and `Gowun Dodum`)**
  - Run `git init` in `/home/antigravity/Jinchaejapchae/piano-tok`.
  - Install dev dependencies in `web/`: `vite`, `typescript`, `vitest`, `jsdom`.
  - Download `Jua` and `Gowun Dodum` `.woff2` (full Korean subset or Google Fonts Korean subset `.woff2`) into `web/public/fonts/` and verify non-empty valid WOFF2 magic bytes (`wOF2`).
- [ ] **Step 2: Create `web/src/types/music.ts` and `web/src/types/progress.ts`**
  - Define exact interfaces matching spec §5.4 (`NoteEvent`, `Song`, `LessonStep`, `InteractiveLesson`, `AppSettings`, `SongProgress`, `StampRecord`).
- [ ] **Step 3: Write failing tests in `web/tests/pitch.test.ts`**
  ```ts
  // Assertions to include:
  // 1. midiToFrequency(69) === 440, midiToFrequency(60) ≈ 261.6256
  // 2. resolvePitchDisplay(63, 'C', 'D#') -> letter 'D', accidental '#', octave 4, koreanName '레#'
  // 3. resolvePitchDisplay(63, 'F', 'Eb') -> letter 'E', accidental 'b', octave 4, koreanName '미b'
  // 4. resolvePitchDisplay(60, 'C') -> diatonicStep 0 (C4 reference), koreanName '도', colorHex '#FF6B7B'
  // 5. [Review Focus #5] computeMeasureAccidentals in key 'G' (4/4):
  //    - Measure 1 beat 0: F#4 (midi 66) -> hintsOn=false: symbol '' (implied by key); hintsOn=true: symbol '#', isHelper: true
  //    - Measure 1 beat 1: F4 (midi 65) -> symbol '♮', isHelper: false
  //    - Measure 2 beat 4: F#4 (midi 66) -> hintsOn=false: symbol '' (key signature restored after barline)
  ```
- [ ] **Step 4: Run `npm test -- pitch` in `web/` and confirm FAIL**
- [ ] **Step 5: Implement `web/src/theory/pitch.ts`**
  - Implement 12-TET frequency, diatonic step calculation (`(octave - 4) * 7 + letterIndex`), default spelling by `KeySignature` (`F` prefers flats, `C`/`G` prefer sharps unless `explicitSpelling` overrides), and measure-scoped accidental state machine.
- [ ] **Step 6: Run `npm test -- pitch` and `npm run typecheck` — verify PASS**
- [ ] **Step 7: Commit** (`feat: scaffold PianoTok web core, offline fonts, and pitch theory`)

---

### Task 2: 4-Stage Curriculum (4 Interactive Lessons + 26 Copyright-Safe Songs) & Private-Song Build Isolation

**Files:**
- Create: `piano-tok/web/src/data/lessons.ts`
- Create: `piano-tok/web/src/data/songs.ts`
- Create: `piano-tok/web/src/data/privateLoader.ts`
- Modify: `piano-tok/web/vite.config.ts` (add `virtual:pianotok-private-songs` plugin gated strictly on `process.env.PIANOTOK_INCLUDE_PRIVATE === '1'`)
- Create: `piano-tok/docs/private-songs-guide.md`
- Test: `piano-tok/web/tests/curriculum.test.ts`

**Interfaces:**
- Consumes: `types/music.ts`, `theory/pitch.ts`
- Produces:
  - `data/lessons.ts`: `BUILTIN_LESSONS: InteractiveLesson[]` (4 lessons, stages 1–4, each with 3–4 guided `LessonStep` cards + interactive target-key drill + short follow-up practice song ID)
  - `data/songs.ts`: `BUILTIN_SONGS: Song[]` (26 songs across stages 1–4; every song `license: 'public-domain' | 'original'`)
  - `data/privateLoader.ts`: `loadBundledPrivateSongs(): Song[]` (reads `virtual:pianotok-private-songs`; returns `[]` on default build)

- [ ] **Step 1: Write failing tests in `web/tests/curriculum.test.ts`**
  ```ts
  // Assertions to include:
  // 1. BUILTIN_LESSONS has exactly 4 lessons covering stages 1, 2, 3, 4; each has 3..4 steps and at least 1 interactive key-drill step.
  // 2. BUILTIN_SONGS has >= 24 songs, with >= 5 songs in every stage (1..4), all unique IDs.
  // 3. Every built-in song has license 'public-domain' | 'original' (never 'user-private').
  // 4. Every note has valid MIDI (36..96), duration > 0, finger in 1..5 when set, non-decreasing beats, and lies within song.keyboardRange.
  // 5. Stage 4 songs have clefMode === 'grand' and contain both 'R' and 'L' notes; built-in Stage 3-4 songs stay within C3..C5 (48..72) except where explicitly widened.
  // 6. Key-signature spelling checks: 'fur-elise' uses D# (spelling 'D#') and G# (spelling 'G#'); 'bach-minuet-g' uses keySignature 'G'.
  // 7. [Review Focus #3] Private build plugin with env unset returns 'export default [];' even if a temporary file exists in private-songs/.
  ```
- [ ] **Step 2: Run `npm test -- curriculum` and confirm FAIL**
- [ ] **Step 3: Implement `web/src/data/lessons.ts`, `web/src/data/songs.ts`, `web/src/data/privateLoader.ts`, and Vite virtual module plugin in `web/vite.config.ts`**
  - Author all 4 interactive lessons and all 26 songs (Stage 1: 5-finger stair drill, 비행기, 나비야, 뻐꾸기, 작은 별 기초, 주먹 쥐고 리듬; Stage 2: 한 옥타브 계단, 런던 다리, 거미가 줄을 타고, 올드 맥도날드, 생일 축하 노래, 아리랑, 징글벨; Stage 3: C장조 음계·검은건반, 도라지 타령, 젓가락 행진곡, 즐거운 나의 집, 성자들의 행진, 반짝 4코드 팝 멜로디, 팝 싱코페이션 챌린지; Stage 4: 왼손 기본 화음 연습, 환희의 송가 양손, 작은 별 알베르티 변주, 바흐 미뉴에트 G장조 양손, 파헬벨 캐논 양손, 엘리제를 위하여 주제 양손, 나만의 4코드 팝 피아노 양손).
  - Document private song JSON format in `docs/private-songs-guide.md`.
- [ ] **Step 4: Run `npm test -- curriculum` and verify PASS**
- [ ] **Step 5: Commit** (`feat: add 4-stage curriculum, 26 copyright-safe songs, and private-song build isolation`)

---

### Task 3: Parsers — Standard MIDI File (`.mid`), Korean Solfege Text & `.pianotok.json`

**Files:**
- Create: `piano-tok/web/src/parsers/midiParser.ts`
- Create: `piano-tok/web/src/parsers/solfegeParser.ts`
- Create: `piano-tok/web/src/parsers/songJson.ts`
- Test: `piano-tok/web/tests/parsers.test.ts`

**Interfaces:**
- Consumes: `types/music.ts`, `theory/pitch.ts`
- Produces:
  - `parsers/midiParser.ts`:
    - `inspectMidi(buffer: ArrayBuffer): { ok: true; format: number; ticksPerBeat: number; bpm: number; tracks: { index: number; name: string; noteCount: number; minMidi: number; maxMidi: number }[] } | { ok: false; error: string }`
    - `parseMidiToSong(buffer: ArrayBuffer, options: { title: string; splitMidi?: number; selectedTracks?: number[]; quantize?: 0.25 | 0.5 }): { ok: true; song: Song } | { ok: false; error: string }`
  - `parsers/solfegeParser.ts`:
    - `parseSolfegeToSong(input: { title: string; rightHand: string; leftHand?: string; bpm?: number; timeSignature?: '4/4' | '3/4' | '2/4'; keySignature?: KeySignature }): { ok: true; song: Song } | { ok: false; error: string; line?: number; token?: string }`
  - `parsers/songJson.ts`:
    - `exportSongsToJson(songs: Song[]): string`
    - `importSongsFromJson(raw: string): { ok: true; songs: Song[] } | { ok: false; error: string }`

- [ ] **Step 1: Write failing tests in `web/tests/parsers.test.ts`**
  ```ts
  // Assertions to include:
  // 1. parseMidiToSong on a synthetically constructed SMF Type 0 binary (C4-E4-G4 chord + C5 melody, 120 BPM) produces exact beats, MIDI notes, RH/LH split at splitMidi=60, finger estimates 1..5, license='user-private'.
  // 2. parseMidiToSong on SMF Type 1 with 2 tracks allows filtering selectedTracks.
  // 3. [Review Focus #4] parseMidiToSong on empty buffer, wrong magic bytes ('NOTM'), truncated track returns { ok: false, error: <non-empty Korean message> } without throwing.
  // 4. parseSolfegeToSong parses '솔 미 미 - | 파 레 레 - | 도 레 미 파 | 솔 솔 솔 -' -> 14 notes, beat 2 has duration 2, G4=67, E4=64.
  // 5. parseSolfegeToSong parses octaves/accidentals/rests/eighth-pairs: '도5 파# 시b 쉼 (도레)' -> C5(72), F#4(66), Bb4(70), rest beat, two 0.5-beat notes; also combines optional leftHand ('도3 - 솔3 -').
  // 6. [Review Focus #4] parseSolfegeToSong on empty string or unknown token '도 뷁 미' returns { ok: false, token: '뷁' } without throwing.
  // 7. exportSongsToJson / importSongsFromJson round-trips cleanly and rejects invalid JSON or malformed note entries gracefully.
  ```
- [ ] **Step 2: Run `npm test -- parsers` and confirm FAIL**
- [ ] **Step 3: Implement `midiParser.ts`, `solfegeParser.ts`, and `songJson.ts`**
  - Pure TypeScript SMF binary reader (MThd/MTrk, VLQ, running status, Tempo meta `0x51`, Track Name `0x03`, Note On/Off pairing, quantization, heuristic finger numbering).
  - Korean solfege tokenizer supporting `도 레 미 파 솔 라 시`, `#`/`♯`/`b`/`♭`, octave digit `2`–`6`, `-` tie/extend, `.` half-beat, `(도레)` eighth-note group, `쉼`/`r`, `|` barlines.
- [ ] **Step 4: Run `npm test -- parsers` and verify PASS**
- [ ] **Step 5: Commit** (`feat: implement SMF MIDI parser, Korean solfege parser, and JSON import/export`)

---

### Task 4: Low-Latency Audio Engine (`AudioBackend` + `WebAudioPianoSynth`)

**Files:**
- Create: `piano-tok/web/src/audio/types.ts`
- Create: `piano-tok/web/src/audio/webAudioSynth.ts`
- Test: `piano-tok/web/tests/audio.test.ts`

**Interfaces:**
- Consumes: `types/progress.ts`, `theory/pitch.ts`
- Produces:
  - `audio/types.ts`: `AudioBackend` interface (`unlock(): Promise<void>`, `noteOn(midi: number, velocity?: number, voiceId?: string): void`, `noteOff(midi: number, voiceId?: string): void`, `stopAll(): void`, `setPreset(preset: VoicePreset): void`, `getPreset(): VoicePreset`, `playMetronome(accent: boolean): void`, `playFeedback(kind: 'sparkle' | 'complete'): void`)
  - `audio/webAudioSynth.ts`: `class WebAudioPianoSynth implements AudioBackend` (constructor accepts optional `AudioContext` factory for testing; defaults to `new AudioContext({ latencyHint: 'interactive' })`; max 16 simultaneous voices with oldest-voice stealing)

- [ ] **Step 1: Write failing tests in `web/tests/audio.test.ts`**
  ```ts
  // Using a lightweight mock AudioContext:
  // 1. [Review Focus #1] unlock() calls resume() when state === 'suspended', and noteOn() safely auto-attempts unlock without throwing.
  // 2. noteOn(60) schedules oscillators at 261.63Hz fundamental + harmonics routed through a DynamicsCompressorNode; noteOff(60) ramps gain smoothly and releases voice.
  // 3. Pressing 20 notes concurrently caps active voices at 16 (steals oldest voice cleanly so audio never glitches).
  // 4. setPreset('musicbox' | 'epiano' | 'piano') switches harmonic profile; playMetronome(true/false) fires distinct accent/weak frequencies.
  // 5. stopAll() releases all active voices immediately.
  ```
- [ ] **Step 2: Run `npm test -- audio` and confirm FAIL**
- [ ] **Step 3: Implement `web/src/audio/types.ts` and `web/src/audio/webAudioSynth.ts`**
  - Implement 3 distinct presets (`piano`: 1x/2x/3x/4x harmonics + short bandpass hammer burst + warm lowpass; `musicbox`: clear bell-like harmonics + quick chime decay; `epiano`: warm sine+triangle Rhodes-style sustain) plus soft chime feedback for star completion.
- [ ] **Step 4: Run `npm test -- audio` and verify PASS**
- [ ] **Step 5: Commit** (`feat: add low-latency WebAudioPianoSynth with 3 presets and voice pooling`)

---

### Task 5: Practice Engine, Interactive Lesson Runner & Local Storage/Stamp Board

**Files:**
- Create: `piano-tok/web/src/engine/practiceEngine.ts`
- Create: `piano-tok/web/src/engine/lessonRunner.ts`
- Create: `piano-tok/web/src/storage/store.ts`
- Test: `piano-tok/web/tests/practiceEngine.test.ts`
- Test: `piano-tok/web/tests/lessonRunner.test.ts`
- Test: `piano-tok/web/tests/store.test.ts`

**Interfaces:**
- Consumes: `types/music.ts`, `types/progress.ts`, `audio/types.ts`
- Produces:
  - `engine/practiceEngine.ts`:
    - `groupNotesIntoSteps(notes: NoteEvent[]): PracticeStep[]`
    - `class PracticeEngine`: `loadSong(song: Song, opts: { mode: PracticeMode; handMode: HandMode; tempoScale: number })`, `start()`, `pause()`, `reset()`, `handleNoteOn(midi: number, nowMs?: number): JudgmentResult`, `tick(nowMs: number): EngineSnapshot`, `getSnapshot(): EngineSnapshot`
  - `engine/lessonRunner.ts`:
    - `class LessonRunner`: `load(lesson: InteractiveLesson)`, `next()`, `prev()`, `handleKeyPress(midi: number): { accepted: boolean; completedStep: boolean; progress: number; total: number }`, `getState(): LessonState`
  - `storage/store.ts`:
    - `class PianoTokStore`: `getSettings()`, `saveSettings()`, `recordSongResult(songId, stars, accuracy, dateKey?)`, `getAllProgress()`, `getStamps()`, `getStreak(todayKey?)`, `getCustomSongs()`, `saveCustomSong(song)`, `deleteCustomSong(songId)` (uses `localStorage` with schema validation and graceful fallback on quota/parse error)

- [ ] **Step 1: Write failing tests in `practiceEngine.test.ts`, `lessonRunner.test.ts`, and `store.test.ts`**
  ```ts
  // practiceEngine.test.ts:
  // 1. Wait Mode single note: wrong key returns outcome='wrong' (no step advance), right key returns outcome='hit' and advances step.
  // 2. [Review Focus #2] Wait Mode 2-note chord (C4+E4): pressing C4 at t=1000 returns 'partial' (not wrong), pressing E4 at t=1200 (within 350ms) returns 'hit' and advances; if >350ms elapses before E4, first note expires cleanly without crashing.
  // 3. Wait Mode split-hand (handMode='R'): matching RH note triggers companion LH backing notes at 0.6 velocity via AudioBackend.
  // 4. Rhythm Mode: 4-beat count-in plays metronome, note-on within ±220ms -> 'perfect', ±400ms -> 'good', missed note scrolls past without pausing; song finishes with stars >= 1 (85%+ -> 3, 65%+ -> 2, else 1).
  // 5. Listen Mode: tick() auto-plays notes at beat schedule with tempoScale applied.
  // lessonRunner.test.ts:
  // 6. LessonRunner advances info steps via next(), requires exact target MIDI presses on drill steps (e.g., 3 presses of C4), and emits ready-to-play practice song on completion.
  // store.test.ts:
  // 7. Recording song result keeps best star count, stamps today's date once, computes consecutive streak across days, and CRUDs custom songs safely even if stored JSON was corrupted.
  ```
- [ ] **Step 2: Run `npm test -- practiceEngine lessonRunner store` and confirm FAIL**
- [ ] **Step 3: Implement `practiceEngine.ts`, `lessonRunner.ts`, and `store.ts`**
- [ ] **Step 4: Run `npm test -- practiceEngine lessonRunner store` and verify PASS**
- [ ] **Step 5: Commit** (`feat: add PracticeEngine, LessonRunner, and local storage/stamp board`)

---

### Task 6: HiDPI Canvas 2D Sheet Renderer & Responsive Multi-Touch Piano Keyboard (+ PC Keyboard + Web MIDI)

**Files:**
- Create: `piano-tok/web/src/notation/sheetLayout.ts` (pure geometry/layout math for testable staff coordinates)
- Create: `piano-tok/web/src/notation/sheetRenderer.ts` (Canvas 2D renderer with clefs, key signatures, accidentals, ledger lines, rainbow solfege, finger badges, smooth scroll, star particles, gentle shake)
- Create: `piano-tok/web/src/input/keyboardLayout.ts` (pure key geometry + 38px dual-row threshold decision + PC key map)
- Create: `piano-tok/web/src/input/pianoKeyboard.ts` (`PointerEvent` `pointerId` multi-touch component with `touch-action: none`, single/dual-row rendering, RH `#FF7A90` / LH `#56B4E9` guidance, finger badges)
- Create: `piano-tok/web/src/input/keyboardMidi.ts` (PC keyboard handler + progressive Web MIDI connector)
- Test: `piano-tok/web/tests/layout.test.ts`

**Interfaces:**
- Consumes: `types/music.ts`, `types/progress.ts`, `theory/pitch.ts`, `engine/practiceEngine.ts`
- Produces:
  - `notation/sheetLayout.ts`: `noteYOffset(diatonicStep: number, clef: 'treble' | 'bass', lineSpacing: number): number`, `getLedgerLineSteps(diatonicStep: number, clef: 'treble' | 'bass'): number[]`
  - `notation/sheetRenderer.ts`: `class SheetRenderer` (`mount(canvas)`, `setSong(song)`, `render(snapshot, options, nowMs)`, `triggerHitSparkle(noteIds)`, `triggerWrongShake()`, `destroy()`)
  - `input/keyboardLayout.ts`: `chooseKeyboardMode(range: { startMidi: number; endMidi: number }, viewportWidthPx: number, twoHandSong: boolean, userOverride?: 'auto'|'single'|'dual'): 'single' | 'dual'`, `buildKeys(startMidi: number, endMidi: number): KeySpec[]`, `PC_KEY_MAP`
  - `input/pianoKeyboard.ts`: `class PianoKeyboard` (`mount(container)`, `configure(opts)`, `setGuidance(targets)`, `setPressed(midi, active)`, `destroy()`)
  - `input/keyboardMidi.ts`: `attachPcKeyboard(opts)`, `attachWebMidi(opts): Promise<{ supported: boolean; connectedNames: string[]; disconnect(): void }>`

- [ ] **Step 1: Write failing tests in `web/tests/layout.test.ts`**
  ```ts
  // Assertions to include:
  // 1. C4 (diatonicStep 0) on treble clef needs 1 ledger line below staff (step 0); E4 (step 2) needs 0 ledger lines; A5 (step 12) needs 1 ledger line above.
  // 2. C4 (diatonicStep 0) on bass clef needs 1 ledger line above staff; F3 (step -4) sits on 4th line with 0 ledger lines.
  // 3. chooseKeyboardMode({startMidi:48, endMidi:72}, 520, true) -> 'dual' (15 white keys = 34.6px < 38px); at viewportWidthPx=900 -> 'single' (60px >= 38px).
  // 4. [Review Focus #1] Simulated PianoKeyboard pointer lifecycle in jsdom: pointerdown(id=1, C4) + pointerdown(id=2, E4) triggers both noteOn callbacks; pointercancel(id=1) triggers noteOff(C4) while keeping E4 held until pointerup(id=2).
  // 5. attachWebMidi returns { supported: false } gracefully when navigator.requestMIDIAccess is undefined (Safari/WebView).
  ```
- [ ] **Step 2: Run `npm test -- layout` and confirm FAIL**
- [ ] **Step 3: Implement `sheetLayout.ts`, `sheetRenderer.ts`, `keyboardLayout.ts`, `pianoKeyboard.ts`, and `keyboardMidi.ts`**
- [ ] **Step 4: Run `npm test -- layout` and verify PASS**
- [ ] **Step 5: Commit** (`feat: implement HiDPI SheetRenderer, responsive multi-touch PianoKeyboard, and Web MIDI`)

---

### Task 7: Complete PianoTok UI, All 4 Tabs, Offline PWA & End-to-End Verification

**Files:**
- Create: `piano-tok/web/src/styles/theme.css` (pastel cream studio styling, `@font-face` for `Jua` & `Gowun Dodum`, landscape practice layout: 11% top bar / 44% staff / 45% keyboard, portrait rotate hint banner)
- Create: `piano-tok/web/src/ui/homeView.ts` (4-stage map, continue card, today's stamp badge, stage song cards with stars)
- Create: `piano-tok/web/src/ui/practiceView.ts` (top bar controls, central `SheetRenderer`, bottom `PianoKeyboard`, interactive `LessonRunner` overlay, completion celebration modal with stars & encouragement)
- Create: `piano-tok/web/src/ui/freePlayView.ts` (free piano + simple record/playback + 3 voice presets + octave selector)
- Create: `piano-tok/web/src/ui/quizView.ts` (10-question flashing note quiz across Stage 1/2/4 ranges)
- Create: `piano-tok/web/src/ui/stampView.ts` (monthly calendar stamp board + practice streak + cute SVG stickers)
- Create: `piano-tok/web/src/ui/mySongsView.ts` (MIDI `.mid` drag-and-drop/file import with track selector & live preview + Korean solfege editor with live playback/staff preview + `.pianotok.json` export/import)
- Create: `piano-tok/web/src/main.ts` (app router, service worker registration, audio unlock on first pointer event)
- Create: `piano-tok/web/public/icons/icon.svg`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`
- Create: `piano-tok/web/public/manifest.webmanifest`, `piano-tok/web/public/sw.js`

**Interfaces:**
- Consumes: all modules from Tasks 1–6
- Produces: complete working PWA bundle in `web/dist/`

- [ ] **Step 1: Create `theme.css` with offline `@font-face` (`Jua`, `Gowun Dodum`), pastel design tokens, and landscape/portrait responsive rules**
- [ ] **Step 2: Generate crisp PianoTok pastel SVG + PNG PWA icons (`192x192`, `512x512`, `180x180` apple-touch-icon) and write `manifest.webmanifest` + offline `sw.js`**
- [ ] **Step 3: Implement `homeView.ts`, `practiceView.ts`, `freePlayView.ts`, `quizView.ts`, `stampView.ts`, `mySongsView.ts`, and `main.ts`**
- [ ] **Step 4: Run full deterministic checks in `web/`**
  - Run: `npm run typecheck && npm test && npm run build`
  - Expected: zero TypeScript errors, all Vitest suites PASS, clean `web/dist/` containing `fonts/Jua-Regular.woff2`, `fonts/GowunDodum-Regular.woff2`, `manifest.webmanifest`, `sw.js`.
- [ ] **Step 5: Verify rendered app in headless browser (zero console errors, staff + keyboard visible, interactive key press & MIDI/solfege flow working)**
- [ ] **Step 6: Commit** (`feat: complete PianoTok UI, quiz, stamp board, My Songs studio, and offline PWA`)

---

### Task 8: Android Native APK (`android/`), Windows Tauri v2 (`src-tauri/`), Build Scripts & CI Workflow

**Files:**
- Create: `piano-tok/scripts/sync-web.mjs` (CWD-independent script copying `web/dist/` → `android/app/src/main/assets/www/`)
- Create: `piano-tok/scripts/build-android.sh` (CWD-independent script: builds `web/` with optional `PIANOTOK_INCLUDE_PRIVATE=1`, runs `sync-web.mjs`, builds APK via Gradle, copies output to `dist-packages/PianoTok-android.apk`)
- Create: `piano-tok/android/settings.gradle.kts`, `piano-tok/android/build.gradle.kts`, `piano-tok/android/gradle.properties`
- Create: `piano-tok/android/app/build.gradle.kts`, `piano-tok/android/app/src/main/AndroidManifest.xml`, `piano-tok/android/app/src/main/java/com/pianotok/app/MainActivity.kt`, `piano-tok/android/app/src/main/res/...` (using `androidx.webkit.WebViewAssetLoader`, `mediaPlaybackRequiresUserGesture = false`, landscape sensor default, immersive fullscreen, hardware acceleration)
- Create: `piano-tok/src-tauri/Cargo.toml`, `piano-tok/src-tauri/build.rs`, `piano-tok/src-tauri/tauri.conf.json`, `piano-tok/src-tauri/src/main.rs`, `piano-tok/src-tauri/src/lib.rs`, `piano-tok/src-tauri/icons/...` (Tauri v2 Windows app, 1280×760 default window, `frontendDist: "../web/dist"`)
- Create: `piano-tok/scripts/build-windows.bat` (ASCII-only Windows 1-click builder, respecting team lesson #6)
- Create: `piano-tok/.github/workflows/build-release.yml` (builds PWA artifact, Android `.apk`, and Windows `.exe`/NSIS installer on `windows-latest`)
- Create: `piano-tok/README.md` (Korean guide for Apple PWA, Android APK, Windows EXE, and local private-song setup)

**Interfaces:**
- Consumes: `web/dist/` built in Task 7
- Produces: verified `dist-packages/PianoTok-android.apk`, valid Tauri v2 Windows project (`src-tauri/`), and CI workflow.

- [ ] **Step 1: Create `scripts/sync-web.mjs`, `scripts/build-android.sh`, and Android Gradle Kotlin WebView project (`android/`)**
- [ ] **Step 2: Run `./scripts/build-android.sh` from a neutral directory (`/tmp`) to verify CWD-independence and real APK generation**
  - Expected: `dist-packages/PianoTok-android.apk` exists and passes `aapt2 dump badging` (or zip structure check showing `assets/www/index.html` and `assets/www/fonts/`).
- [ ] **Step 3: Create Tauri v2 project (`src-tauri/`), icons, `scripts/build-windows.bat`, `.github/workflows/build-release.yml`, and `README.md`**
  - Verify `tauri.conf.json` JSON validity, `Cargo.toml` syntax, and (if Linux GTK/WebKit dev libs are absent for full Linux compile) explicitly note Windows `.exe` builds via `scripts/build-windows.bat` or GitHub Actions `windows-latest`.
- [ ] **Step 4: Run final repo-wide verification (`web` typecheck + tests + build, Android APK build, `git status` confirming `private-songs/` is ignored)**
- [ ] **Step 5: Commit** (`feat: add Android APK wrapper, Windows Tauri v2 config, and release CI`)
