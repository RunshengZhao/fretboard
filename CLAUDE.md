# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Running

No build tools or dependencies. Open `index.html` directly in a browser.

## Architecture

Three files — `index.html`, `app.js`, `style.css` — with no build step. All logic lives in `app.js`.

### Data Flow

All state derives from: `currentTunings` (array of pitch-class integers 0–11, indexed low-to-high), the root note dropdown, three cascading scale dropdowns (note count → collection → mode), and the display mode. Every user interaction calls `render()`, which tears down and rebuilds the entire CSS grid. During playback, `render()` runs **once per slot** (chord), not per beat — `onSlotChange()` bails early when the active slot is unchanged.

On top of the scale editor sits a **playback layer**: a bar/chord timeline, a Web-Audio metronome, MusicXML import, and a voice-leading view. See the Playback sections below.

### Fretboard Grid Structure

The grid has `TOTAL_FRETS + 1` columns (frets 0–22). Rows from top to bottom:
1. Fret number labels
2. One row per string (iterated high-to-low so highest-pitched string renders at top)
3. Dot markers (inlays at frets 3, 5, 7, 9, 12, 15, 17, 19, 21)

Each cell computes `pitch = (openTuning + fret) % 12`, then `interval = (pitch - root + 12) % 12` to determine scale membership and styling class (`is-root`, `in-scale`, or `hidden`).

### Scale System (3-level hierarchy)

Three separate dimensions, each with its own dropdown:

1. **Note Count** (`NOTE_COUNTS`): Cardinality — Chromatic, Triad, Pentatonic, Hexatonic, Heptatonic, Octatonic. Drives `#note-count` dropdown.
2. **Pitch Collection** (`COLLECTIONS`): A specific fixed set of pitch classes (e.g., Major triad `[0,4,7]`). Each entry has `{ key, noteCount, label, intervals, modes[] }`. Drives `#collection` dropdown, filtered by selected note count.
3. **Mode/Inversion** (`modes[]` within each collection): Rotations of the same pitch set. Index = degree index. Only musically distinct modes are listed (symmetric duplicates omitted, e.g., augmented triad has 1 mode, diminished octatonic has 2). Drives `#mode` dropdown.

`getModeIntervals(collectionIntervals, degreeIndex)` computes mode intervals dynamically by rotating the collection's pitch set. `getCurrentSelection()` reads all 3 dropdowns and returns `{ collection, degreeIndex }`.

Cascade: `#note-count` change → `populateCollectionSelect()` → `populateModeSelect()` → `render()`.

When adding a new scale: add it to `COLLECTIONS` with the correct `noteCount` key and list its modes. If the note count is new, also add to `NOTE_COUNTS`.

**Music theory constraints for scale data:**
- Modes MUST be rotations of the SAME pitch-class set. Different interval structures (e.g., major triad `[0,4,7]` vs minor triad `[0,3,7]`) are separate collections, not modes of each other.
- Symmetric scales have fewer distinct modes — omit duplicates (e.g., augmented triad has 1 mode, diminished 7th has 1, diminished octatonic has 2).
- Sus2 and Sus4 are inversions of the same pitch set `[0,2,7]`, so they belong to one collection.
- Minor Pentatonic is mode 5 of Major Pentatonic; Major Blues is mode 2 of Minor Blues.

**Interval label display:** When display mode is "Intervals", the mode's label string (e.g., `"1-3-♯5-7"`) is split on `-` and mapped to scale intervals to produce custom degree labels. This means mode labels double as interval display data — they must use `-` delimited degree notation with the correct number of parts matching the collection's interval count.

### Key Global State

- `currentTunings` — array of pitch-class integers (0–11), indexed low-to-high string
- `accidentalMode` — `'sharp'` or `'flat'` (defaults to `'flat'`)
- `quizActive` — boolean, controls fretboard visibility and dropdown locking
- `quizSelectedModes` — `Set` of `"collectionKey::modeIdx"` strings (constructed via `modeKey()`)
- `selectedPosition` — `null` (show all) or integer (1..N) for active position
- `playbackState` — `'stopped' | 'playing' | 'paused'`
- `chordProgression` — array of bars, each `{ slots: [{ beat, chordName, root, noteCount, collectionKey, degreeIndex, useFlat }] }`
- `voiceLeadingEnabled` — boolean; when on and playing, shows two stacked boards
- Declared early (before init `render()`): `playbackState`, `voiceLeadingEnabled` are read by `render()` which runs during dropdown init, so they must not be in the temporal dead zone.

### Tuning Controls

`buildTuningControls()` dynamically creates per-string `<select>` elements plus +/− buttons. String numbering is player-convention (String 1 = highest pitch = last array index). `clearPresetIfMismatch()` auto-deselects the preset when manual edits diverge. `currentTunings[0]` is the lowest-pitched string.

### Position System

Positions divide the fretboard into playable regions (typically 4–5 fret spans). `getParentScaleInfo(collection, degreeIndex, root)` is trivial — the collection IS the parent, so `parentRoot = (root - collection.intervals[degreeIndex] + 12) % 12`. `computePositions(collection, degreeIndex, root, tunings)` generates one position per scale degree, anchored to where that degree falls on the lowest string. `allPitchClassesCovered()` validates that a window covers all scale tones with proper voice-leading between adjacent strings. Notes outside the active position get `out-of-position` class (dimmed) and cells get `out-of-position-cell` (blurred).

### Quiz Mode

Randomize picks a random root + mode from `quizSelectedModes` (a `Set` of `"collectionKey::modeIdx"` strings, constructed via `modeKey()`). While `quizActive`, the fretboard is CSS-hidden and all dropdowns are disabled. "Show Answer" reveals it. The quiz also randomizes a position. The quiz mode picker is a custom dropdown with 3-level checkboxes: note-count group headers → collection headers → individual mode checkboxes, all with indeterminate state propagation.

### Chord Progression Timeline

Below the fretboard, `buildTimeline()` renders one `.bar-cell` per bar into `#progression-timeline` (a 4-column grid, capped at `max-height` with a `+`/`−` expand toggle). Each bar holds a `slots` array — multiple chords per bar. Clicking a beat dot (other than beat 1) adds a chord slot at that beat; double-clicking a filled dot removes it. `buildBarCell(b)` builds one cell; `focusBarSlot(bar, slot)` loads a slot into the main dropdowns for editing. Chord names auto-map to scales via `autoMapChord()` → `mapChordQuality()` (regex rules over the chord-quality text, e.g. `m7b5` → Locrian ♮6) with `parseChordRoot()` for the root.

### Playback Engine (Web Audio look-ahead scheduler)

Timing uses the standard two-clock pattern, NOT `setInterval`-per-beat:
- `scheduler()` (setInterval, 25ms) schedules metronome clicks onto the audio clock up to `SCHED_LOOKAHEAD` ahead, advancing the **scheduling cursor** `schedBar`/`schedBeat` via `advanceScheduleCursor()`.
- `draw()` (rAF) promotes queued beats to the **displayed** position (`currentBar`/`currentBeat`) when their audio time arrives, then calls `onSlotChange()` + `updatePlayhead()`.
- The scheduling cursor runs ahead of the display; each queued note carries a `nav` snapshot so the display knows the navigation state at that beat.

Metronome clicks are synthesized (`scheduleClick()`): high-pass + low-pass filtered white-noise burst with a short attack/decay (hi-hat-like). Modes: `metronomeMode` ∈ `'every' | 'first' | 'two-four'` (default `'two-four'`); `metronomeVolume` 0–1. Spacebar toggles play/pause/resume (ignored when focus is in a form field).

### Song Navigation (repeats / endings / D.C. / Coda)

`navAdvanceBar(bar, nav)` is the **pure** navigation function (`nav = { endingPass, isPlayingDaCapo, codaArmed }`) returning the next bar + updated nav. Used by both the live scheduler and the voice-leading lookahead. Handles:
- Forward/backward repeats (`repeatStartBar`/`repeatEndBar`) with 1st/2nd endings (`firstEndingBars`/`secondEndingBars` sets); the 2nd ending stacks visually under the 1st via paired bar cells.
- D.C. al Fine (`dacapoBar`/`fineBar`) and D.C. al Coda (`toCodaBar`/`codaBar`, armed with `codaArmed`).

### MusicXML Import

`parseMusicXML()` (DOMParser) reads `<harmony>` per measure → chord names via `parseMusicXMLHarmony()` (root-step/alter + `<kind text>` + `<degree>` alterations; a raised 7th renders as `Maj7`, and `alt` qualities skip their spelled-out degrees). It also extracts BPM, time sig, repeats, endings, and Fine/Coda/D.C. markers (measure number = bar number since every measure has a chord). `importMusicXML()` loads the result into `chordProgression` and the navigation state.

### Voice Leading View

When `voiceLeadingEnabled` and playing, `render()` shows **two stacked boards** (`#fretboard` + `#fretboard-next`) built by the shared `buildBoard(el, root, collection, degreeIndex, displayMode, activePos, vlOpts)`. The boards **alternate roles** each slot (`vlCurrentBoard` flips) so the current scale stays physically in place; the `.vl-current` board gets a highlight ring. `vlOpts = { compareSet, otherClass }` colors notes: shared with the other scale → `vl-common` (blue); current-only → `vl-leave` (red); next-only → `vl-come` (green); no root accent. The "next" scale is found via `getNextSlot()` (next slot in bar, else first slot of `navAdvanceBar()`'s next bar).

### Timeline Auto-scroll

When collapsed, `scrollActiveBarIntoView()` scrolls only the timeline container (manual `scrollTop`, not `scrollIntoView`, to avoid moving the page) so the playing bar stays centered; runs on bar change only.

### Theming

CSS custom properties in `:root` (dark) and `body.light` (light). Theme preference persists via `localStorage`. Note colors: root = `--root-bg` (terracotta), in-scale = `--scale-bg` (muted blue), out-of-scale = `--note-bg` (dim).

### Display Modes

Three options: "None" (no labels), "Letter Names" (pitch classes via `NOTE_NAMES_SHARP`/`NOTE_NAMES_FLAT`), "Intervals" (relative to root via `INTERVAL_NAMES`). The `accidentalMode` toggle swaps sharp/flat names and rebuilds all note dropdowns.

### Key Rendering Functions

- `render()` — full grid rebuild; in VL mode draws two boards via `buildBoard()`
- `buildBoard()` — builds one fretboard grid (single scale) into a given element
- `buildTimeline()` / `buildBarCell()` — chord progression timeline
- `buildTuningControls()` — per-string tuning UI
- `populateNoteDropdowns()` — root select + tuning controls (on accidental toggle)
- `populateNoteCountSelect()` — note count dropdown (once at startup)
- `populateCollectionSelect()` — collection dropdown (on note count change)
- `populateModeSelect()` — mode dropdown (on collection change)
- `onPresetChange()` — applies preset tuning to `currentTunings`
