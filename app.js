const NOTE_NAMES_SHARP = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const NOTE_NAMES_FLAT  = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
let accidentalMode = 'flat';
// Declared early because render() (called during init) reads them
let playbackState = 'stopped'; // 'stopped' | 'playing' | 'paused'
let voiceLeadingEnabled = false;
let quizActive = false;
let quizSelectedModes; // initialized after COLLECTIONS is defined
let selectedPosition = null;  // null = show all, or 1..N for a specific position
let chordProgression = [];    // { slots: [{ beat, chordName, root, noteCount, collectionKey, degreeIndex, useFlat }] } per bar
let focusedBar = null;        // 1..N bar the user clicked to preview, null = none
let focusedSlot = 0;          // slot index within the focused bar
let isPlaybackChange = false; // true while dropdowns are updated programmatically
let fineBar = null;           // bar number with Fine marker (from import), null = none
let dacapoBar = null;         // bar number with D.C. marker, null = none
let isPlayingDaCapo = false;  // true during the D.C. repeat pass
let toCodaBar = null;         // bar with the "To Coda" sign (jump-from on the coda pass)
let codaBar = null;           // bar with the "Coda" sign (jump-to target)
let codaArmed = false;        // true after a D.C. al Coda jump-back; enables the To Coda jump
let repeatStartBar = null;    // bar number with forward repeat marker
let repeatEndBar = null;      // bar number with backward repeat marker
let firstEndingBars = new Set();   // bar numbers in the 1st ending bracket
let secondEndingBars = new Set();  // bar numbers in the 2nd ending bracket
let endingPass = 1;           // 1 = first time through (1st ending), 2 = second time (2nd ending)
const INTERVAL_NAMES = ['1', '♭2', '2', '♭3', '3', '4', '♭5', '5', '♭6', '6', '♭7', '7'];
const TOTAL_FRETS = 22;

// Frets that get dot markers (standard guitar inlays)
const SINGLE_DOT_FRETS = [3, 5, 7, 9, 15, 17, 19, 21];
const DOUBLE_DOT_FRETS = [12];

const PRESETS = {
  guitar_7: { name: '7-String Guitar', tuning: [11, 4, 9, 2, 7, 11, 4] },
  guitar_6: { name: '6-String Guitar', tuning: [4, 9, 2, 7, 11, 4] },
  bass_5:   { name: '5-String Bass',   tuning: [11, 4, 9, 2, 7] },
  bass_4:   { name: '4-String Bass',   tuning: [4, 9, 2, 7] },
};

let currentTunings = [...PRESETS.guitar_6.tuning]; // default 6-string

// --- Three-level scale system ---
// Level 1: Note count (cardinality)
// Level 2: Pitch collection (specific set of pitch classes)
// Level 3: Mode/inversion (rotation of the same pitch set)

const NOTE_COUNTS = [
  { key: 'chromatic', label: 'Chromatic' },
  { key: 'triad',     label: 'Tritonic' },
  { key: 'tetra',     label: 'Tetratonic' },
  { key: 'penta',     label: 'Pentatonic' },
  { key: 'hexa',      label: 'Hexatonic' },
  { key: 'hepta',     label: 'Heptatonic' },
  { key: 'octa',      label: 'Octatonic' },
];

// Each collection: { key, noteCount, label, intervals (root-position), modes[] }
// modes[i].label = display name; index = degree index for getModeIntervals()
// Only musically distinct modes are listed (symmetric duplicates omitted)
const COLLECTIONS = [
  // Chromatic
  {
    key: 'chromatic', noteCount: 'chromatic', label: 'Chromatic',
    intervals: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    modes: [{ label: 'Chromatic' }],
  },

  // Triads
  {
    key: 'triad_major', noteCount: 'triad', label: 'Major',
    intervals: [0, 4, 7],
    modes: [{ label: '1-3-5' }, { label: '1-♭3-♭6' }, { label: '1-4-6' }],
  },
  {
    key: 'triad_minor', noteCount: 'triad', label: 'Minor',
    intervals: [0, 3, 7],
    modes: [{ label: '1-♭3-5' }, { label: '1-3-6' }, { label: '1-4-♭6' }],
  },
  {
    key: 'triad_dim', noteCount: 'triad', label: 'Diminished',
    intervals: [0, 3, 6],
    modes: [{ label: '1-♭3-♭5' }, { label: '1-♭3-6' }, { label: '1-♭5-6' }],
  },
  {
    key: 'triad_aug', noteCount: 'triad', label: 'Augmented',
    intervals: [0, 4, 8],
    modes: [{ label: '1-3-♯5' }], // all inversions identical due to symmetry
  },
  {
    key: 'triad_sus', noteCount: 'triad', label: 'Sus',
    intervals: [0, 2, 7],
    modes: [{ label: '1-2-5' }, { label: '1-4-♭7' }, { label: '1-4-5' }],
  },

  // Tetratonic
  {
    key: 'tetra_maj7add4', noteCount: 'tetra', group: 'Quartal', label: '027-Maj7add4',
    intervals: [0, 4, 5, 11],
    modes: [{ label: '1-3-4-7' }, { label: '1-♭2-5-♭6' }, { label: '1-♭5-5-7' }, { label: '1-♭2-4-♭5' }],
  },
  {
    key: 'tetra_mmaj7add4', noteCount: 'tetra', group: 'Quartal', label: '028-mMaj7add4',
    intervals: [0, 3, 5, 11],
    modes: [{ label: '1-♭3-4-7' }, { label: '1-2-♭6-6' }, { label: '1-♭5-5-♭7' }, { label: '1-♭2-3-♭5' }],
  },
  {
    key: 'tetra_7s9', noteCount: 'tetra', group: 'Quartal', label: '029-7♯9',
    intervals: [0, 3, 4, 10],
    modes: [{ label: '1-♯2-3-♭7' }, { label: '1-♭2-5-6' }, { label: '1-♭5-♭6-7' }, { label: '1-2-4-♭5' }],
  },
  {
    key: 'tetra_maj7susb5', noteCount: 'tetra', group: 'Quartal', label: '030-Maj7sus♭5',
    intervals: [0, 5, 6, 11],
    modes: [{ label: '1-4-♭5-7' }, { label: '1-♭2-♭5-5' }], // symmetric: only 2 distinct
  },
  {
    key: 'tetra_maj7s11', noteCount: 'tetra', group: 'Quartal', label: '031-Maj7♯11',
    intervals: [0, 4, 6, 11],
    modes: [{ label: '1-3-♯4-7' }, { label: '1-2-5-♭6' }, { label: '1-4-♭5-♭7' }, { label: '1-♭2-4-5' }],
  },
  {
    key: 'tetra_dom11', noteCount: 'tetra', group: 'Quartal', label: '032-Dom11',
    intervals: [0, 4, 5, 10],
    modes: [{ label: '1-3-4-♭7' }, { label: '1-♭2-♭5-♭6' }, { label: '1-4-5-7' }, { label: '1-2-♭5-5' }],
  },
  {
    key: 'tetra_m11', noteCount: 'tetra', group: 'Quartal', label: '033-m11',
    intervals: [0, 3, 5, 10],
    modes: [{ label: '1-♭3-4-♭7' }, { label: '1-2-5-6' }, { label: '1-4-5-♭7' }, { label: '1-2-4-5' }],
  },
  {
    key: 'tetra_dom7s11', noteCount: 'tetra', group: 'Quartal', label: '034-Dom7♯11',
    intervals: [0, 4, 6, 10],
    modes: [{ label: '1-3-♯4-♭7' }, { label: '1-2-♭5-♭6' }], // symmetric: only 2 distinct
  },
  {
    key: 'tetra_maj7', noteCount: 'tetra', group: '7th', label: '035-Maj7',
    intervals: [0, 4, 7, 11],
    modes: [{ label: '1-3-5-7' }, { label: '1-♭3-5-♭6' }, { label: '1-3-4-6' }, { label: '1-♭2-4-♭6' }],
  },
  {
    key: 'tetra_maj7s5', noteCount: 'tetra', group: '7th', label: '036-Maj7(♯5)',
    intervals: [0, 4, 8, 11],
    modes: [{ label: '1-3-♯5-7' }, { label: '1-3-5-♭6' }, { label: '1-♭3-♭4-♭6' }, { label: '1-♭2-4-6' }],
  },
  {
    key: 'tetra_dom7', noteCount: 'tetra', group: '7th', label: '037-Dom7',
    intervals: [0, 4, 7, 10],
    modes: [{ label: '1-3-5-♭7' }, { label: '1-♭3-♭5-♭6' }, { label: '1-♭3-4-6' }, { label: '1-2-♭5-6' }],
  },
  {
    key: 'tetra_dom7s5', noteCount: 'tetra', group: '7th', label: '038-Dom7♯5',
    intervals: [0, 4, 8, 10],
    modes: [{ label: '1-3-♯5-♭7' }, { label: '1-3-♯4-♯5' }, { label: '1-2-3-♯5' }, { label: '1-2-♯4-♭7' }],
  },
  {
    key: 'tetra_min7', noteCount: 'tetra', group: '7th', label: '039-Minor7',
    intervals: [0, 3, 7, 10],
    modes: [{ label: '1-♭3-5-♭7' }, { label: '1-3-5-6' }, { label: '1-♭3-4-♭6' }, { label: '1-2-4-6' }],
  },
  {
    key: 'tetra_mmaj7', noteCount: 'tetra', group: '7th', label: '040-mMaj7',
    intervals: [0, 3, 7, 11],
    modes: [{ label: '1-♭3-5-7' }, { label: '1-3-♯5-6' }, { label: '1-3-4-♯5' }, { label: '1-♭2-3-♭6' }],
  },
  {
    key: 'tetra_m7b5', noteCount: 'tetra', group: '7th', label: '041-m7(♭5)',
    intervals: [0, 3, 6, 10],
    modes: [{ label: '1-♭3-♭5-♭7' }, { label: '1-♭3-5-6' }, { label: '1-3-♭5-6' }, { label: '1-2-4-♭6' }],
  },
  {
    key: 'tetra_dim7', noteCount: 'tetra', group: '7th', label: '042-Dim7',
    intervals: [0, 3, 6, 9],
    modes: [{ label: '1-♭3-♭5-6' }], // all inversions identical due to symmetry
  },
  {
    key: 'tetra_dimmaj7', noteCount: 'tetra', group: '7th', label: '043-DimMaj7',
    intervals: [0, 3, 6, 11],
    modes: [{ label: '1-♭3-♭5-7' }, { label: '1-♭3-♭6-°7' }, { label: '1-4-♭5-6' }, { label: '1-♭2-3-5' }],
  },

  // Pentatonic
  {
    key: 'penta_major', noteCount: 'penta', label: 'Major',
    intervals: [0, 2, 4, 7, 9],
    modes: [
      { label: 'Major Pentatonic' },
      { label: 'Mode 2' },
      { label: 'Mode 3' },
      { label: 'Mode 4' },
      { label: 'Minor Pentatonic' },
    ],
  },

  // Hexatonic
  {
    key: 'hexa_blues', noteCount: 'hexa', label: 'Blues',
    intervals: [0, 3, 5, 6, 7, 10],
    modes: [
      { label: 'Minor Blues' },
      { label: 'Major Blues' },
      { label: 'Mode 3' },
      { label: 'Mode 4' },
      { label: 'Mode 5' },
      { label: 'Mode 6' },
    ],
  },

  // Heptatonic
  {
    key: 'hepta_major', noteCount: 'hepta', label: 'Major',
    intervals: [0, 2, 4, 5, 7, 9, 11],
    modes: [
      { label: 'Ionian (Major)' },
      { label: 'Dorian' },
      { label: 'Phrygian' },
      { label: 'Lydian' },
      { label: 'Mixolydian' },
      { label: 'Aeolian (Natural Minor)' },
      { label: 'Locrian' },
    ],
  },
  {
    key: 'hepta_harm_min', noteCount: 'hepta', label: 'Harmonic Minor',
    intervals: [0, 2, 3, 5, 7, 8, 11],
    modes: [
      { label: 'Harmonic Minor' },
      { label: 'Locrian ♮6' },
      { label: 'Ionian ♯5' },
      { label: 'Dorian ♯4' },
      { label: 'Phrygian Dominant' },
      { label: 'Lydian ♯9' },
      { label: 'Ultralocrian' },
    ],
  },
  {
    key: 'hepta_mel_min', noteCount: 'hepta', label: 'Melodic Minor',
    intervals: [0, 2, 3, 5, 7, 9, 11],
    modes: [
      { label: 'Melodic Minor' },
      { label: 'Phrygian ♮6 / Dorian ♭2' },
      { label: 'Lydian Augmented' },
      { label: 'Lydian Dominant' },
      { label: 'Mixolydian ♭6/Aeolian-Major' },
      { label: 'Locrian ♮2' },
      { label: 'Altered/Super-Locrian' },
    ],
  },
  {
    key: 'hepta_harm_maj', noteCount: 'hepta', label: 'Harmonic Major',
    intervals: [0, 2, 4, 5, 7, 8, 11],
    modes: [
      { label: 'Harmonic Major' },
      { label: 'Dorian ♭5' },
      { label: 'Altered ♮5/Phrygian ♭4' },
      { label: 'Lydian ♭3' },
      { label: 'Mixolydian ♭2' },
      { label: 'Lydian Augmented ♯2' },
      { label: 'Locrian ♭♭7' },
    ],
  },

  // Octatonic
  {
    key: 'octa_dim', noteCount: 'octa', label: 'Diminished',
    intervals: [0, 1, 3, 4, 6, 7, 9, 10],
    modes: [{ label: 'Half-Whole' }, { label: 'Whole-Half' }], // only 2 distinct
  },
];

// Compute mode intervals by rotating a collection's pitch set
function getModeIntervals(collectionIntervals, degreeIndex) {
  return collectionIntervals
    .map(i => (i - collectionIntervals[degreeIndex] + 12) % 12)
    .sort((a, b) => a - b);
}

// Read current state from the 3 dropdowns
function getCurrentSelection() {
  const collectionKey = document.getElementById('collection').value;
  const degreeIndex = parseInt(document.getElementById('mode').value) || 0;
  const collection = COLLECTIONS.find(c => c.key === collectionKey);
  return { collection, degreeIndex };
}

// --- Populate dropdowns ---

function getNoteNames() {
  return accidentalMode === 'sharp' ? NOTE_NAMES_SHARP : NOTE_NAMES_FLAT;
}

function populateSelect(sel, options) {
  options.forEach(([value, label]) => {
    const opt = document.createElement('option');
    opt.value = value;
    opt.textContent = label;
    sel.appendChild(opt);
  });
}

function populateNoteDropdowns() {
  const names = getNoteNames();
  const sel = document.getElementById('root');
  const current = sel.value;
  sel.innerHTML = '';
  populateSelect(sel, names.map((n, i) => [i, n]));
  sel.value = current;

  buildTuningControls();
}

function populatePresetSelect() {
  const sel = document.getElementById('preset');
  Object.entries(PRESETS).forEach(([key, preset]) => {
    const opt = document.createElement('option');
    opt.value = key;
    opt.textContent = preset.name;
    sel.appendChild(opt);
  });
  sel.value = 'guitar_6';
}

// --- Per-string tuning controls ---

function buildTuningControls() {
  const container = document.getElementById('tuning-controls');
  container.innerHTML = '';
  const names = getNoteNames();

  // Remove string button
  const removeBtn = document.createElement('button');
  removeBtn.className = 'string-btn';
  removeBtn.textContent = '−';
  removeBtn.title = 'Remove string';
  removeBtn.disabled = currentTunings.length <= 1;
  removeBtn.addEventListener('click', () => {
    if (currentTunings.length > 1) {
      currentTunings.pop();
      clearPresetIfMismatch();
      buildTuningControls();
      render();
    }
  });
  container.appendChild(removeBtn);

  // Per-string selects, numbered low-to-high (String 6/lowest = first in array)
  for (let i = 0; i < currentTunings.length; i++) {
    const stringNum = currentTunings.length - i;
    const label = document.createElement('label');
    label.innerHTML = `<span>String ${stringNum}</span>`;
    const sel = document.createElement('select');
    populateSelect(sel, names.map((n, idx) => [idx, n]));
    sel.value = currentTunings[i];
    sel.addEventListener('change', () => {
      currentTunings[i] = parseInt(sel.value);
      clearPresetIfMismatch();
      render();
    });
    label.appendChild(sel);
    container.appendChild(label);
  }

  // Add string button
  const addBtn = document.createElement('button');
  addBtn.className = 'string-btn';
  addBtn.textContent = '+';
  addBtn.title = 'Add string';
  addBtn.disabled = currentTunings.length >= 8;
  addBtn.addEventListener('click', () => {
    if (currentTunings.length < 8) {
      currentTunings.unshift(4); // default new low string to E
      clearPresetIfMismatch();
      buildTuningControls();
      render();
    }
  });
  container.appendChild(addBtn);
}

function clearPresetIfMismatch() {
  const presetSel = document.getElementById('preset');
  const key = presetSel.value;
  if (key && PRESETS[key]) {
    const preset = PRESETS[key];
    if (preset.tuning.length !== currentTunings.length ||
        !preset.tuning.every((v, i) => v === currentTunings[i])) {
      presetSel.value = '';
    }
  }
}

function onPresetChange() {
  const key = document.getElementById('preset').value;
  if (key && PRESETS[key]) {
    currentTunings = [...PRESETS[key].tuning];
    buildTuningControls();
    render();
  }
}

// --- Three-level dropdown cascade ---

function populateNoteCountSelect() {
  const sel = document.getElementById('note-count');
  sel.innerHTML = '';
  NOTE_COUNTS.forEach(nc => {
    const opt = document.createElement('option');
    opt.value = nc.key;
    opt.textContent = nc.label;
    sel.appendChild(opt);
  });
}

function populateCollectionSelect() {
  const noteCountKey = document.getElementById('note-count').value;
  const sel = document.getElementById('collection');
  sel.innerHTML = '';
  let currentGroup = null;
  let groupEl = null;
  COLLECTIONS
    .filter(c => c.noteCount === noteCountKey)
    .forEach(c => {
      if (c.group && c.group !== currentGroup) {
        currentGroup = c.group;
        groupEl = document.createElement('optgroup');
        groupEl.label = currentGroup;
        sel.appendChild(groupEl);
      }
      const opt = document.createElement('option');
      opt.value = c.key;
      opt.textContent = c.label;
      (c.group ? groupEl : sel).appendChild(opt);
    });
  populateModeSelect();
}

function populateModeSelect() {
  const collectionKey = document.getElementById('collection').value;
  const collection = COLLECTIONS.find(c => c.key === collectionKey);
  const sel = document.getElementById('mode');
  sel.innerHTML = '';
  if (collection) {
    collection.modes.forEach((m, idx) => {
      const opt = document.createElement('option');
      opt.value = idx;
      opt.textContent = m.label;
      sel.appendChild(opt);
    });
  }
  render();
}

// --- Initialize dropdowns ---

populateNoteDropdowns(); // builds root select + tuning controls
populatePresetSelect();
populateNoteCountSelect();

document.getElementById('note-count').addEventListener('change', () => { populateCollectionSelect(); saveFocusedBar(); });
document.getElementById('collection').addEventListener('change', () => { populateModeSelect(); saveFocusedBar(); });

// Defaults: Heptatonic → Major → Ionian, Root = C, Display = Letter Names
document.getElementById('root').value = 0;
document.getElementById('note-count').value = 'hepta';
populateCollectionSelect();
document.getElementById('collection').value = 'hepta_major';
populateModeSelect();
document.getElementById('mode').value = '0';
document.getElementById('display').value = 'letters';

// --- Position system ---

function getParentScaleInfo(collection, degreeIndex, root) {
  if (collection.noteCount === 'chromatic') return null;
  const parentRoot = (root - collection.intervals[degreeIndex] + 12) % 12;
  return { parentRoot, parentIntervals: collection.intervals, degreeIndex };
}

function allPitchClassesCovered(startFret, width, scaleIntervals, root, tunings) {
  const degreeIndexByInterval = new Map();
  scaleIntervals.forEach((interval, idx) => degreeIndexByInterval.set(interval, idx));

  const covered = new Set();
  for (const tuning of tunings) {
    for (let f = startFret; f < startFret + width; f++) {
      const pitch = (tuning + f) % 12;
      const interval = (pitch - root + 12) % 12;
      if (scaleIntervals.includes(interval)) covered.add(interval);
    }
  }
  if (covered.size !== scaleIntervals.length) return false;

  let prevLastDegree = null;
  for (let s = 0; s < tunings.length; s++) {
    const tuning = tunings[s];
    const degreesOnString = [];
    for (let f = startFret; f < startFret + width; f++) {
      const pitch = (tuning + f) % 12;
      const interval = (pitch - root + 12) % 12;
      if (degreeIndexByInterval.has(interval)) {
        degreesOnString.push(degreeIndexByInterval.get(interval));
      }
    }

    if (degreesOnString.length === 0) return false;
    const firstDegree = degreesOnString[0];
    const lastDegree = degreesOnString[degreesOnString.length - 1];

    if (prevLastDegree !== null) {
      const nextDegree = (prevLastDegree + 1) % scaleIntervals.length;
      if (firstDegree !== prevLastDegree && firstDegree !== nextDegree) return false;
    }

    prevLastDegree = lastDegree;
  }

  return true;
}

function computePositions(collection, degreeIndex, root, tunings) {
  const info = getParentScaleInfo(collection, degreeIndex, root);
  if (!info) return [];

  const { parentRoot, parentIntervals } = info;
  const scaleIntervals = getModeIntervals(collection.intervals, degreeIndex);
  const refTuning = tunings[0]; // lowest-pitched string
  const positions = [];

  const getPositionWindows = (anchorFret, width) => {
    const windows = [];
    let start = anchorFret;
    while (start < 0) start += 12;
    for (; start + width - 1 <= TOTAL_FRETS; start += 12) {
      windows.push({ start, end: start + width - 1 });
    }
    return windows;
  };

  for (let d = 0; d < parentIntervals.length; d++) {
    const anchorPitch = (parentRoot + parentIntervals[d]) % 12;
    const anchorFret = (anchorPitch - refTuning + 12) % 12;

    let width = 4;
    if (!allPitchClassesCovered(anchorFret, 4, scaleIntervals, root, tunings)) {
      width = 5;
    }

    const windows = getPositionWindows(anchorFret, width);
    if (windows.length === 0) continue;
    positions.push({ degree: d + 1, anchorFret, width, windows });
  }

  return positions;
}

function isNoteInPosition(fret, position) {
  if (position.windows) {
    return position.windows.some(w => fret >= w.start && fret <= w.end);
  }
  return ((fret - position.anchorFret + 12) % 12) < position.width;
}

// --- Position dropdown ---

function populatePositionSelect() {
  const sel = document.getElementById('position');
  const { collection, degreeIndex } = getCurrentSelection();
  const root = parseInt(document.getElementById('root').value);
  const prevValue = sel.value;

  sel.innerHTML = '';
  const allOpt = document.createElement('option');
  allOpt.value = '';
  allOpt.textContent = 'All';
  sel.appendChild(allOpt);

  if (!collection || collection.noteCount === 'chromatic') {
    sel.disabled = true;
    selectedPosition = null;
    return;
  }

  sel.disabled = quizActive;
  const positions = computePositions(collection, degreeIndex, root, currentTunings);
  const names = getNoteNames();
  const info = getParentScaleInfo(collection, degreeIndex, root);

  positions.forEach(pos => {
    const anchorPitch = (info.parentRoot + info.parentIntervals[pos.degree - 1]) % 12;
    const opt = document.createElement('option');
    opt.value = pos.degree;
    opt.textContent = `Position ${pos.degree} (${names[anchorPitch]})`;
    sel.appendChild(opt);
  });

  // Preserve selection if still valid
  if (prevValue && sel.querySelector(`option[value="${prevValue}"]`)) {
    sel.value = prevValue;
  } else {
    sel.value = '';
    selectedPosition = null;
  }
}

// --- Rendering ---

// Build one fretboard grid (single scale) into the given element.
// vlOpts (optional): { compareSet, otherClass } — notes shared with compareSet get
// 'vl-common' (blue), the rest get otherClass ('vl-leave' red / 'vl-come' green); no root accent.
function buildBoard(fretboard, root, collection, degreeIndex, displayMode, activePos, vlOpts) {
  const scaleIntervals = getModeIntervals(collection.intervals, degreeIndex);
  const names = getNoteNames();

  // Build interval label map from mode label (e.g. "1-3-♯5-7" → {0:'1', 4:'3', 8:'♯5', 11:'7'})
  const modeLabel = collection.modes[degreeIndex]?.label || '';
  const modeLabelParts = modeLabel.split('-');
  const intervalLabelMap = {};
  if (modeLabelParts.length === scaleIntervals.length) {
    scaleIntervals.forEach((iv, idx) => { intervalLabelMap[iv] = modeLabelParts[idx]; });
  }

  fretboard.innerHTML = '';
  const cols = TOTAL_FRETS + 1; // 0 through 22
  fretboard.style.gridTemplateColumns = `repeat(${cols}, 52px)`;

  // Row 1: Fret numbers
  for (let fret = 0; fret <= TOTAL_FRETS; fret++) {
    const div = document.createElement('div');
    div.className = 'fret-number';
    div.textContent = fret === 0 ? 'Open' : fret;
    fretboard.appendChild(div);
  }

  // String rows: iterate high-to-low (highest string at top)
  for (let s = currentTunings.length - 1; s >= 0; s--) {
    const tuning = currentTunings[s];
    for (let fret = 0; fret <= TOTAL_FRETS; fret++) {
      const pitch = (tuning + fret) % 12;
      const interval = (pitch - root + 12) % 12;
      const inScale = scaleIntervals.includes(interval);
      const isRoot = interval === 0;

      const label = displayMode === 'letters'
        ? names[pitch]
        : displayMode === 'intervals'
        ? (intervalLabelMap[interval] || INTERVAL_NAMES[interval])
        : '';

      const cellDiv = document.createElement('div');
      cellDiv.className = 'fret-cell';
      if (fret === 0) cellDiv.classList.add('nut');

      const noteDiv = document.createElement('div');
      noteDiv.className = 'note';

      if (vlOpts) {
        // Voice-leading: common notes blue, changed notes colored; no root accent
        if (inScale) {
          noteDiv.classList.add(vlOpts.compareSet.has(pitch) ? 'vl-common' : vlOpts.otherClass);
        } else if (collection.noteCount !== 'chromatic') {
          noteDiv.classList.add('hidden');
        }
      } else {
        // Position filtering
        const inPosition = !activePos || isNoteInPosition(fret, activePos);
        const outOfPosition = activePos && (isRoot || inScale) && !inPosition;
        if (activePos && !inPosition) {
          cellDiv.classList.add('out-of-position-cell');
        }

        if (isRoot) {
          noteDiv.classList.add('is-root');
          if (outOfPosition) noteDiv.classList.add('out-of-position');
        } else if (inScale) {
          noteDiv.classList.add('in-scale');
          if (outOfPosition) noteDiv.classList.add('out-of-position');
        } else if (collection.noteCount !== 'chromatic') {
          noteDiv.classList.add('hidden');
        }
      }

      noteDiv.textContent = label;
      cellDiv.appendChild(noteDiv);
      fretboard.appendChild(cellDiv);
    }
  }

  // Last row: Dot markers
  for (let fret = 0; fret <= TOTAL_FRETS; fret++) {
    const markerDiv = document.createElement('div');
    markerDiv.className = 'fret-marker';
    const dotCount = DOUBLE_DOT_FRETS.includes(fret) ? 2
      : SINGLE_DOT_FRETS.includes(fret) ? 1 : 0;
    for (let d = 0; d < dotCount; d++) {
      const dot = document.createElement('div');
      dot.className = 'dot';
      markerDiv.appendChild(dot);
    }
    fretboard.appendChild(markerDiv);
  }
}

function render() {
  const { collection, degreeIndex } = getCurrentSelection();
  if (!collection) return;

  const root = parseInt(document.getElementById('root').value);
  const displayMode = document.getElementById('display').value;

  populatePositionSelect();

  // Voice-leading: show the current scale and the next scale on two separate boards
  const vlActive = voiceLeadingEnabled && playbackState === 'playing';

  // Position focus only applies to the single-board (non-VL) view
  let activePos = null;
  if (!vlActive && selectedPosition !== null && collection.noteCount !== 'chromatic') {
    const positions = computePositions(collection, degreeIndex, root, currentTunings);
    activePos = positions.find(p => p.degree === selectedPosition) || null;
  }

  // Compute current/next pitch-class sets for voice-leading comparison
  document.body.classList.toggle('vl-two-boards', vlActive);
  let curSet = null, nextSlot = null, nextColl = null, nextSet = null;
  if (vlActive) {
    curSet = new Set(getModeIntervals(collection.intervals, degreeIndex).map(iv => (root + iv) % 12));
    nextSlot = getNextSlot();
    nextColl = nextSlot ? COLLECTIONS.find(c => c.key === nextSlot.collectionKey) : null;
    nextSet = nextColl ? slotPitchSet(nextSlot) : curSet;
  }

  const topEl = document.getElementById('fretboard');
  const bottomEl = document.getElementById('fretboard-next');
  const topWrap = document.querySelector('.fretboard-wrapper');
  const bottomWrap = document.getElementById('fretboard-next-wrapper');
  const topLabel = document.getElementById('board-label-current');
  const bottomLabel = document.getElementById('board-label-next');

  if (!vlActive) {
    // Single-board view
    topWrap.classList.toggle('position-focus', Boolean(activePos));
    topWrap.classList.remove('vl-current');
    bottomWrap.classList.remove('vl-current');
    topLabel.classList.remove('vl-now-label');
    bottomLabel.classList.remove('vl-now-label');
    buildBoard(topEl, root, collection, degreeIndex, displayMode, activePos, null);
    return;
  }

  // Two-board view: current scale stays on whichever board it's on; only the highlight moves
  topWrap.classList.remove('position-focus');
  const curTop = vlCurrentBoard === 'top';
  const curEl = curTop ? topEl : bottomEl;
  const nxtEl = curTop ? bottomEl : topEl;
  const curWrap = curTop ? topWrap : bottomWrap;
  const nxtWrap = curTop ? bottomWrap : topWrap;
  const curLabel = curTop ? topLabel : bottomLabel;
  const nxtLabel = curTop ? bottomLabel : topLabel;

  // Current scale: shared notes blue, leaving notes red
  buildBoard(curEl, root, collection, degreeIndex, displayMode, null,
    { compareSet: nextSet, otherClass: 'vl-leave' });
  curWrap.classList.add('vl-current');
  nxtWrap.classList.remove('vl-current');
  curLabel.classList.add('vl-now-label');
  nxtLabel.classList.remove('vl-now-label');
  const curSlot = getActiveSlot();
  if (curSlot) curLabel.textContent = `▶ NOW — ${getScaleName(curSlot)}`;

  // Next scale: shared notes blue, coming notes green
  if (nextColl) {
    buildBoard(nxtEl, nextSlot.root, nextColl, nextSlot.degreeIndex, displayMode, null,
      { compareSet: curSet, otherClass: 'vl-come' });
    nxtLabel.textContent = `Next — ${getScaleName(nextSlot)}`;
  } else {
    nxtLabel.textContent = '';
  }
}

// --- Theme toggle ---

const toggleBtn = document.getElementById('theme-toggle');

function applyTheme(isLight) {
  document.body.classList.toggle('light', isLight);
  toggleBtn.textContent = isLight ? 'Light' : 'Dark';
}

toggleBtn.addEventListener('click', () => {
  const isLight = document.body.classList.toggle('light');
  toggleBtn.textContent = isLight ? 'Light' : 'Dark';
  localStorage.setItem('theme', isLight ? 'light' : 'dark');
});

// Restore saved preference
applyTheme(localStorage.getItem('theme') === 'light');

// --- Accidental toggle ---

const accidentalBtn = document.getElementById('accidental-toggle');
accidentalBtn.addEventListener('click', () => {
  accidentalMode = accidentalMode === 'sharp' ? 'flat' : 'sharp';
  accidentalBtn.textContent = accidentalMode === 'sharp' ? '♯' : '♭';
  populateNoteDropdowns();
  render();
});

// --- Event listeners ---

['root', 'mode', 'display'].forEach(id => {
  document.getElementById(id).addEventListener('change', () => {
    render();
    if (id !== 'display') saveFocusedBar();
  });
});

document.getElementById('position').addEventListener('change', () => {
  const val = document.getElementById('position').value;
  selectedPosition = val === '' ? null : parseInt(val);
  render();
});

document.getElementById('preset').addEventListener('change', onPresetChange);

// --- Quiz / Randomizer ---

function modeKey(collectionKey, modeIdx) {
  return `${collectionKey}::${modeIdx}`;
}

// Default: select all modes of Harmonic Major for quiz
quizSelectedModes = new Set();
const defaultColl = COLLECTIONS.find(c => c.key === 'hepta_harm_maj');
if (defaultColl) {
  defaultColl.modes.forEach((_, idx) => {
    quizSelectedModes.add(modeKey(defaultColl.key, idx));
  });
}

function buildQuizModeDropdown() {
  const container = document.getElementById('quiz-mode-dropdown');
  container.innerHTML = '';

  NOTE_COUNTS.forEach(nc => {
    if (nc.key === 'chromatic') return;

    const collectionsInGroup = COLLECTIONS.filter(c => c.noteCount === nc.key);
    if (collectionsInGroup.length === 0) return;

    // Note-count header row (acts as select-all toggle)
    const group = document.createElement('div');
    group.className = 'quiz-mode-group';
    const groupRow = document.createElement('div');
    groupRow.className = 'quiz-mode-family';

    const groupToggle = document.createElement('button');
    groupToggle.type = 'button';
    groupToggle.className = 'quiz-toggle';
    groupToggle.setAttribute('aria-expanded', 'true');
    groupToggle.setAttribute('aria-label', `Toggle ${nc.label}`);
    groupToggle.addEventListener('click', () => {
      const isCollapsed = group.classList.toggle('collapsed');
      groupToggle.setAttribute('aria-expanded', String(!isCollapsed));
    });

    const groupLbl = document.createElement('label');
    const groupCb = document.createElement('input');
    groupCb.type = 'checkbox';
    groupCb.dataset.noteCount = nc.key;
    groupLbl.appendChild(groupCb);
    groupLbl.appendChild(document.createTextNode(nc.label));
    groupRow.appendChild(groupToggle);
    groupRow.appendChild(groupLbl);

    const groupBody = document.createElement('div');
    groupBody.className = 'quiz-mode-group-body';

    group.appendChild(groupRow);
    group.appendChild(groupBody);
    container.appendChild(group);

    const groupModeCbs = [];
    const groupCollections = [];
    let groupHasSelection = false;

    collectionsInGroup.forEach(coll => {
      const collectionWrap = document.createElement('div');
      collectionWrap.className = 'quiz-mode-collection';

      const collRow = document.createElement('div');
      collRow.className = 'quiz-mode-item quiz-mode-collection-header';

      const collToggle = document.createElement('button');
      collToggle.type = 'button';
      collToggle.className = 'quiz-toggle';
      collToggle.setAttribute('aria-expanded', 'true');
      collToggle.setAttribute('aria-label', `Toggle ${coll.label} modes`);
      collToggle.addEventListener('click', () => {
        const isCollapsed = collectionWrap.classList.toggle('collapsed');
        collToggle.setAttribute('aria-expanded', String(!isCollapsed));
      });

      const collLbl = document.createElement('label');
      const collCb = document.createElement('input');
      collCb.type = 'checkbox';
      collCb.value = coll.key;

      const modeRows = document.createElement('div');
      modeRows.className = 'quiz-mode-modes';

      const modeCbs = [];
      coll.modes.forEach((m, modeIdx) => {
        const key = modeKey(coll.key, modeIdx);
        if (quizSelectedModes.has(key)) groupHasSelection = true;
        const modeRow = document.createElement('div');
        modeRow.className = 'quiz-mode-subitem';
        const modeLbl = document.createElement('label');
        const modeCb = document.createElement('input');
        modeCb.type = 'checkbox';
        modeCb.value = key;
        modeCb.checked = quizSelectedModes.has(key);
        modeCb.addEventListener('change', () => {
          if (modeCb.checked) quizSelectedModes.add(key);
          else quizSelectedModes.delete(key);
          updateCollectionCheckbox(collCb, modeCbs);
          updateGroupCheckbox(groupCb, groupModeCbs);
          updateQuizModeBtn();
        });
        modeLbl.appendChild(modeCb);
        modeLbl.appendChild(document.createTextNode(m.label));
        modeRow.appendChild(modeLbl);
        modeCbs.push(modeCb);
        groupModeCbs.push(modeCb);
        modeRows.appendChild(modeRow);
      });

      collCb.addEventListener('change', () => {
        const checked = collCb.checked;
        modeCbs.forEach(cb => {
          cb.checked = checked;
          if (checked) quizSelectedModes.add(cb.value);
          else quizSelectedModes.delete(cb.value);
        });
        collCb.indeterminate = false;
        updateGroupCheckbox(groupCb, groupModeCbs);
        updateQuizModeBtn();
      });

      collLbl.appendChild(collCb);
      collLbl.appendChild(document.createTextNode(coll.label));
      collRow.appendChild(collToggle);
      collRow.appendChild(collLbl);

      collectionWrap.appendChild(collRow);
      collectionWrap.appendChild(modeRows);
      groupBody.appendChild(collectionWrap);

      updateCollectionCheckbox(collCb, modeCbs);
      if (collCb.checked || collCb.indeterminate) {
        collectionWrap.classList.remove('collapsed');
        collToggle.setAttribute('aria-expanded', 'true');
      } else {
        collectionWrap.classList.add('collapsed');
        collToggle.setAttribute('aria-expanded', 'false');
      }

      groupCollections.push({ collCb, modeCbs, collectionWrap, collToggle });
    });

    // Group checkbox toggles all its modes
    groupCb.addEventListener('change', () => {
      const checked = groupCb.checked;
      groupModeCbs.forEach(cb => {
        cb.checked = checked;
        if (checked) quizSelectedModes.add(cb.value);
        else quizSelectedModes.delete(cb.value);
      });
      groupCollections.forEach(({ collCb, modeCbs, collectionWrap, collToggle }) => {
        updateCollectionCheckbox(collCb, modeCbs);
        if (collCb.checked || collCb.indeterminate) {
          collectionWrap.classList.remove('collapsed');
          collToggle.setAttribute('aria-expanded', 'true');
        } else {
          collectionWrap.classList.add('collapsed');
          collToggle.setAttribute('aria-expanded', 'false');
        }
      });
      groupCb.indeterminate = false;
      updateQuizModeBtn();
    });

    updateGroupCheckbox(groupCb, groupModeCbs);
    if (!groupHasSelection && !groupCb.checked && !groupCb.indeterminate) {
      group.classList.add('collapsed');
      groupToggle.setAttribute('aria-expanded', 'false');
    }
  });

  updateQuizModeBtn();
}

function updateCollectionCheckbox(collectionCb, modeCbs) {
  const checkedCount = modeCbs.filter(cb => cb.checked).length;
  collectionCb.checked = checkedCount === modeCbs.length;
  collectionCb.indeterminate = checkedCount > 0 && checkedCount < modeCbs.length;
}

function updateGroupCheckbox(groupCb, modeCbs) {
  const checkedCount = modeCbs.filter(cb => cb.checked).length;
  groupCb.checked = checkedCount === modeCbs.length;
  groupCb.indeterminate = checkedCount > 0 && checkedCount < modeCbs.length;
}

function updateQuizModeBtn() {
  const btn = document.getElementById('quiz-mode-btn');
  btn.textContent = `Modes (${quizSelectedModes.size} selected)`;
  document.getElementById('quiz-randomize').disabled = quizSelectedModes.size === 0;
}

function toggleQuizDropdown() {
  document.getElementById('quiz-mode-dropdown').classList.toggle('open');
}

function closeQuizDropdown(e) {
  const picker = document.getElementById('quiz-mode-picker');
  if (!picker.contains(e.target)) {
    document.getElementById('quiz-mode-dropdown').classList.remove('open');
  }
}

function randomizeQuiz() {
  // Build pool: only selected modes
  const pool = [];
  COLLECTIONS.forEach(coll => {
    coll.modes.forEach((m, modeIdx) => {
      if (quizSelectedModes.has(modeKey(coll.key, modeIdx))) {
        pool.push({ collectionKey: coll.key, noteCount: coll.noteCount, modeIdx });
      }
    });
  });
  if (pool.length === 0) return;

  // Pick random root and mode
  const rootVal = Math.floor(Math.random() * 12);
  const pick = pool[Math.floor(Math.random() * pool.length)];
  const collection = COLLECTIONS.find(c => c.key === pick.collectionKey);

  // Set dropdown values via cascade
  document.getElementById('root').value = rootVal;
  document.getElementById('note-count').value = pick.noteCount;
  populateCollectionSelect();
  document.getElementById('collection').value = pick.collectionKey;
  populateModeSelect();
  document.getElementById('mode').value = pick.modeIdx;

  // Randomize position
  const positions = computePositions(collection, pick.modeIdx, rootVal, currentTunings);
  if (positions.length > 0) {
    const chosen = positions[Math.floor(Math.random() * positions.length)];
    document.getElementById('position').value = chosen.degree;
    selectedPosition = chosen.degree;
  } else {
    document.getElementById('position').value = '';
    selectedPosition = null;
  }

  render();

  quizActive = true;
  applyQuizState();
}

function showQuizAnswer() {
  quizActive = false;
  applyQuizState();
}

function applyQuizState() {
  const wrapper = document.querySelector('.fretboard-wrapper');
  wrapper.classList.toggle('quiz-hidden', quizActive);

  document.getElementById('quiz-show').disabled = !quizActive;

  // Disable/enable dropdowns to prevent peeking
  ['root', 'note-count', 'collection', 'mode', 'display', 'position'].forEach(id => {
    document.getElementById(id).disabled = quizActive;
  });
}

buildQuizModeDropdown();

document.getElementById('quiz-mode-btn').addEventListener('click', toggleQuizDropdown);
document.addEventListener('click', closeQuizDropdown);
document.getElementById('quiz-randomize').addEventListener('click', randomizeQuiz);
document.getElementById('quiz-show').addEventListener('click', showQuizAnswer);

// --- Playback engine ---

let currentBar = 1;            // displayed position (driven by the draw loop)
let currentBeat = 1;
let bpm = 120;
let timeSigNum = 4;
let timeSigDen = 4;
let totalBars = 4;

// Web Audio look-ahead scheduler state
let audioCtx = null;
let schedulerTimer = null;     // setInterval id for the look-ahead loop
let drawRAF = null;            // requestAnimationFrame id for the visual loop
let nextNoteTime = 0;          // audioCtx time (sec) of the next beat to schedule
let schedBar = 1;              // scheduling cursor — runs ahead of the display
let schedBeat = 1;
let notesInQueue = [];         // [{ bar, beat, time }] pending visual updates
const SCHED_INTERVAL = 25;     // ms between look-ahead passes
const SCHED_LOOKAHEAD = 0.1;   // sec to schedule audio ahead of time
let metronomeVolume = 0.5;     // 0..1
let metronomeMode = 'two-four'; // 'every' | 'first' | 'two-four'

// Voice-leading transition view
let currentNav = { endingPass: 1, isPlayingDaCapo: false, codaArmed: false }; // nav snapshot at the displayed beat
let lastSlotKey = null;        // "bar:beat" of the last rendered slot (render only on slot change)
let vlCurrentBoard = 'top';    // which physical board holds the current scale; flips each slot
let lastScrolledBar = null;    // last bar the timeline auto-scrolled to
let timelineExpanded = false;  // false = fixed-height scroll area, true = show all bars

function msPerBeat() {
  return 60000 / bpm;
}

// Advance the SCHEDULING cursor (schedBar/schedBeat) by one beat, applying
// repeat/ending/D.C. navigation. The displayed position is updated separately
// by the draw loop, so visuals stay in sync with the audio clock.
// Pure navigation: given a finished bar and the nav-state snapshot, return the
// next bar to play and the updated nav state (repeats, endings, D.C., Coda).
// Used both by the live scheduler and by the voice-leading lookahead.
function navAdvanceBar(bar, nav) {
  let { endingPass, isPlayingDaCapo, codaArmed } = nav;
  let next;

  if (endingPass === 1 && repeatEndBar !== null && bar === repeatEndBar) {
    next = repeatStartBar || 1;
    endingPass = 2;
  } else if (codaArmed && toCodaBar !== null && bar === toCodaBar) {
    next = codaBar;
    codaArmed = false;
  } else {
    next = bar + 1;

    if (isPlayingDaCapo && fineBar !== null && next > fineBar) {
      next = 1; isPlayingDaCapo = false; endingPass = 1;
    }
    if (!isPlayingDaCapo && dacapoBar !== null && next > dacapoBar) {
      next = 1; isPlayingDaCapo = true; endingPass = 1;
      if (codaBar !== null) codaArmed = true;
    } else if (next > totalBars) {
      next = 1; isPlayingDaCapo = false; endingPass = 1;
    }
  }

  // Skip ending bars not active on this pass
  let guard = 0;
  while (guard++ <= totalBars + 1) {
    if (endingPass === 1 && secondEndingBars.has(next)) { next++; continue; }
    if (endingPass === 2 && firstEndingBars.has(next)) { next++; continue; }
    break;
  }
  if (next > totalBars) { next = 1; endingPass = 1; isPlayingDaCapo = false; }

  return { bar: next, nav: { endingPass, isPlayingDaCapo, codaArmed } };
}

function advanceScheduleCursor() {
  schedBeat++;
  if (schedBeat > timeSigNum) {
    schedBeat = 1;
    const r = navAdvanceBar(schedBar, { endingPass, isPlayingDaCapo, codaArmed });
    schedBar = r.bar;
    endingPass = r.nav.endingPass;
    isPlayingDaCapo = r.nav.isPlayingDaCapo;
    codaArmed = r.nav.codaArmed;
  }
}

// Advance the scheduling cursor past ending bars not active on this pass
function skipInactiveEndings() {
  let guard = 0;
  while (guard++ <= totalBars + 1) {
    if (endingPass === 1 && secondEndingBars.has(schedBar)) { schedBar++; continue; }
    if (endingPass === 2 && firstEndingBars.has(schedBar)) { schedBar++; continue; }
    break;
  }
  if (schedBar > totalBars) { schedBar = 1; endingPass = 1; isPlayingDaCapo = false; }
}

// --- Metronome audio ---

function ensureAudio() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume();
}

function shouldClick(beat) {
  if (metronomeMode === 'first') return beat === 1;
  if (metronomeMode === 'two-four') return beat === 2 || beat === 4;
  return true; // 'every'
}

let noiseBuffer = null;
function getNoiseBuffer() {
  if (noiseBuffer) return noiseBuffer;
  const len = Math.floor(audioCtx.sampleRate * 0.2);
  noiseBuffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return noiseBuffer;
}

function scheduleClick(time, beat) {
  if (metronomeVolume <= 0 || !shouldClick(beat)) return;
  const isDown = beat === 1;

  // Closed/foot hi-hat: a short burst of high-pass filtered white noise
  const src = audioCtx.createBufferSource();
  src.buffer = getNoiseBuffer();

  const hp = audioCtx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = isDown ? 3000 : 4500; // lower = less piercing

  const lp = audioCtx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = isDown ? 8000 : 9000; // roll off the harsh top end

  const gain = audioCtx.createGain();
  const peak = metronomeVolume * (isDown ? 0.9 : 0.55); // accent the downbeat
  const attack = 0.008;                                 // soft ramp removes the click "burst"
  const decay = isDown ? 0.05 : 0.035;
  gain.gain.setValueAtTime(0, time);
  gain.gain.linearRampToValueAtTime(peak, time + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + attack + decay);

  src.connect(hp).connect(lp).connect(gain).connect(audioCtx.destination);
  src.start(time);
  src.stop(time + attack + decay + 0.02);
}

// Look-ahead loop: schedule any beats falling within the next SCHED_LOOKAHEAD
function scheduler() {
  while (nextNoteTime < audioCtx.currentTime + SCHED_LOOKAHEAD) {
    notesInQueue.push({
      bar: schedBar, beat: schedBeat, time: nextNoteTime,
      nav: { endingPass, isPlayingDaCapo, codaArmed },
    });
    scheduleClick(nextNoteTime, schedBeat);
    nextNoteTime += msPerBeat() / 1000;
    advanceScheduleCursor();
  }
}

// Visual loop: promote queued beats to the display as their audio time arrives
function draw() {
  if (audioCtx) {
    const now = audioCtx.currentTime;
    while (notesInQueue.length && notesInQueue[0].time <= now) {
      const note = notesInQueue.shift();
      currentBar = note.bar;
      currentBeat = note.beat;
      if (note.nav) currentNav = note.nav;
      onSlotChange();
      updatePlayhead();
    }
  }
  if (playbackState === 'playing') drawRAF = requestAnimationFrame(draw);
}

function getCurrentDropdownState() {
  return {
    beat: 1,
    chordName: '',
    root: parseInt(document.getElementById('root').value),
    noteCount: document.getElementById('note-count').value,
    collectionKey: document.getElementById('collection').value,
    degreeIndex: parseInt(document.getElementById('mode').value) || 0,
  };
}

function abbreviateModeName(label) {
  // Remove parenthetical qualifiers e.g. "(Major)", "(Natural Minor)"
  let s = label.replace(/\s*\([^)]*\)/g, '').trim();
  // Take only the part before " / " e.g. "Phrygian ♮6 / Dorian ♭2" → "Phrygian ♮6"
  s = s.split(/\s*\/\s*/)[0].trim();
  return s.split(/\s+/).map(tok => {
    if (!tok) return '';
    // Symbol tokens (♭2, ♯5, ♮6, ♭♭7) or very short tokens → keep as-is
    if (/^[♭♯♮°]/.test(tok) || tok.length <= 2) return tok;
    // Hyphenated tokens: interval labels like "1-3-♯5" → keep; word compounds like "Half-Whole" → "H-W"
    if (tok.includes('-')) {
      return /^[\d♭♯♮]/.test(tok) ? tok : tok.split('-').map(p => p[0]?.toUpperCase() || '').join('-');
    }
    return tok.slice(0, 3) + '.';
  }).filter(Boolean).join(' ')
    .replace(/\.(?=\s+[♭♯♮°\d])/g, '') // no dot before symbol/number tokens
    .replace(/\.$/, '');                  // no trailing dot
}

function getScaleName(slot) {
  const names = slot.useFlat ? NOTE_NAMES_FLAT : getNoteNames();
  const coll = COLLECTIONS.find(c => c.key === slot.collectionKey);
  if (!coll) return '';
  const modeName = coll.modes[slot.degreeIndex]?.label || coll.label;
  return `${names[slot.root]} ${abbreviateModeName(modeName)}`;
}

function saveFocusedBar() {
  if (focusedBar === null || isPlaybackChange) return;
  const bar = chordProgression[focusedBar - 1];
  if (!bar) return;
  const slot = bar.slots[focusedSlot];
  if (!slot) return;
  slot.root = parseInt(document.getElementById('root').value);
  slot.noteCount = document.getElementById('note-count').value;
  slot.collectionKey = document.getElementById('collection').value;
  slot.degreeIndex = parseInt(document.getElementById('mode').value) || 0;
  slot.useFlat = undefined;
  const cell = document.querySelector(`.bar-cell[data-bar="${focusedBar}"]`);
  if (cell) {
    const slotEls = cell.querySelectorAll(':scope > .bar-slots-row > .bar-slot');
    const lbl = slotEls[focusedSlot]?.querySelector('.bar-scale-label');
    if (lbl) lbl.textContent = getScaleName(slot);
  }
}

function focusBarSlot(barIndex, slotIndex) {
  if (playbackState === 'playing') return;
  focusedBar = barIndex;
  focusedSlot = slotIndex;
  document.querySelectorAll('.bar-cell').forEach(cell => {
    cell.classList.toggle('bar-focused', parseInt(cell.dataset.bar) === barIndex);
  });
  document.querySelectorAll('.bar-slot').forEach(el => el.classList.remove('slot-focused'));
  const focusedCell = document.querySelector(`.bar-cell[data-bar="${barIndex}"]`);
  if (focusedCell) {
    const slotEls = focusedCell.querySelectorAll(':scope > .bar-slots-row > .bar-slot');
    if (slotEls[slotIndex]) slotEls[slotIndex].classList.add('slot-focused');
  }
  const bar = chordProgression[barIndex - 1];
  const slot = bar?.slots[slotIndex];
  if (!slot) return;
  isPlaybackChange = true;
  document.getElementById('root').value = slot.root;
  document.getElementById('note-count').value = slot.noteCount;
  populateCollectionSelect();
  document.getElementById('collection').value = slot.collectionKey;
  populateModeSelect();
  document.getElementById('mode').value = slot.degreeIndex;
  isPlaybackChange = false;
  render();
}

function getActiveSlot() {
  const bar = chordProgression[currentBar - 1];
  if (!bar || bar.slots.length === 0) return null;
  let active = bar.slots[0];
  for (const slot of bar.slots) {
    if (slot.beat <= currentBeat) active = slot;
    else break;
  }
  return active;
}

function onSlotChange() {
  const slot = getActiveSlot();
  if (!slot) return;
  // The scale only changes at slot boundaries — re-render once per slot, not per beat.
  const key = `${currentBar}:${slot.beat}`;
  if (key === lastSlotKey) return;
  lastSlotKey = key;
  // Alternate which board holds the current scale so the eye stays put
  vlCurrentBoard = vlCurrentBoard === 'top' ? 'bottom' : 'top';

  isPlaybackChange = true;
  document.getElementById('root').value = slot.root;
  document.getElementById('note-count').value = slot.noteCount;
  populateCollectionSelect();
  document.getElementById('collection').value = slot.collectionKey;
  populateModeSelect();
  document.getElementById('mode').value = slot.degreeIndex;
  isPlaybackChange = false;
  render();
}

// Pitch-class set (absolute 0-11) of a chord slot's scale
function slotPitchSet(slot) {
  const coll = COLLECTIONS.find(c => c.key === slot.collectionKey);
  if (!coll) return new Set();
  const intervals = getModeIntervals(coll.intervals, slot.degreeIndex);
  return new Set(intervals.map(iv => (slot.root + iv) % 12));
}

// The slot that plays immediately after the current one (next slot in the bar,
// otherwise the first slot of the next bar following navigation).
function getNextSlot() {
  const bar = chordProgression[currentBar - 1];
  if (!bar) return null;
  const active = getActiveSlot();
  const idx = bar.slots.indexOf(active);
  if (idx >= 0 && idx + 1 < bar.slots.length) return bar.slots[idx + 1];
  const r = navAdvanceBar(currentBar, currentNav);
  const nextBar = chordProgression[r.bar - 1];
  return nextBar && nextBar.slots.length ? nextBar.slots[0] : null;
}

// Duration (ms) of the current slot — the voice-leading animation window
function currentSlotDurationMs() {
  const bar = chordProgression[currentBar - 1];
  const active = getActiveSlot();
  if (!bar || !active) return msPerBeat() * timeSigNum;
  const idx = bar.slots.indexOf(active);
  const endBeat = (idx + 1 < bar.slots.length) ? bar.slots[idx + 1].beat : timeSigNum + 1;
  return (endBeat - active.beat) * msPerBeat();
}

function startPlayback() {
  ensureAudio();

  if (playbackState === 'stopped') {
    currentBar = 1;
    currentBeat = 1;
    endingPass = 1;
    isPlayingDaCapo = false;
    codaArmed = false;
    schedBar = 1;
    schedBeat = 1;
    skipInactiveEndings();
    currentBar = schedBar;
    currentNav = { endingPass, isPlayingDaCapo, codaArmed };
    lastSlotKey = null;
    lastScrolledBar = null;
    vlCurrentBoard = 'bottom'; // first slot flips this to 'top'
    if (timelineExpanded) { timelineExpanded = false; applyTimelineExpanded(); } // collapse so auto-scroll follows
  } else if (playbackState === 'paused') {
    // resume from the displayed position
    schedBar = currentBar;
    schedBeat = currentBeat;
  }

  focusedBar = null;
  focusedSlot = 0;
  document.querySelectorAll('.bar-cell').forEach(cell => cell.classList.remove('bar-focused'));
  document.querySelectorAll('.bar-slot').forEach(el => el.classList.remove('slot-focused'));

  playbackState = 'playing';
  notesInQueue = [];
  nextNoteTime = audioCtx.currentTime + 0.05;
  updatePlayhead();
  updateTransportUI();

  schedulerTimer = setInterval(scheduler, SCHED_INTERVAL);
  drawRAF = requestAnimationFrame(draw);
}

function stopScheduler() {
  clearInterval(schedulerTimer);
  schedulerTimer = null;
  if (drawRAF) cancelAnimationFrame(drawRAF);
  drawRAF = null;
  notesInQueue = [];
}

function pausePlayback() {
  stopScheduler();
  playbackState = 'paused';
  if (audioCtx) audioCtx.suspend();
  updateTransportUI();
}

function stopPlayback() {
  stopScheduler();
  playbackState = 'stopped';
  currentBar = 1;
  currentBeat = 1;
  isPlayingDaCapo = false;
  codaArmed = false;
  endingPass = 1;
  lastSlotKey = null;
  lastScrolledBar = null;
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  if (voiceLeadingEnabled) render(); // clear any in-flight transition
  updatePlayhead();
  updateTransportUI();
}

function updatePlayhead() {
  const isRunning = playbackState !== 'stopped';
  document.querySelectorAll('.bar-cell').forEach(cell => {
    const isActive = isRunning && parseInt(cell.dataset.bar) === currentBar;
    cell.classList.toggle('bar-active', isActive);
    cell.querySelectorAll(':scope > .beat-row > .beat-dot').forEach((dot, j) => {
      dot.classList.toggle('beat-active', isActive && j + 1 === currentBeat);
    });
  });

  // Auto-scroll the timeline to keep the playing bar centered
  if (isRunning && currentBar !== lastScrolledBar) {
    lastScrolledBar = currentBar;
    scrollActiveBarIntoView();
  }
}

function applyTimelineExpanded() {
  const timeline = document.getElementById('progression-timeline');
  const btn = document.getElementById('timeline-toggle');
  timeline.classList.toggle('expanded', timelineExpanded);
  btn.textContent = timelineExpanded ? '−' : '+';
  btn.title = timelineExpanded ? 'Collapse bars' : 'Expand to see all bars';
}

// Scroll only the timeline container (not the page) so the active bar is centered
function scrollActiveBarIntoView() {
  const container = document.getElementById('progression-timeline');
  const cell = container.querySelector(`.bar-cell[data-bar="${currentBar}"]`);
  if (!cell || container.scrollHeight <= container.clientHeight) return;
  const target = cell.offsetTop - (container.clientHeight - cell.offsetHeight) / 2;
  container.scrollTo({ top: Math.max(0, target), behavior: 'smooth' });
}

function updateTransportUI() {
  const isPlaying = playbackState === 'playing';
  const isStopped = playbackState === 'stopped';
  document.getElementById('transport-play').disabled = isPlaying;
  document.getElementById('transport-play').textContent = playbackState === 'paused' ? 'Resume' : 'Play';
  document.getElementById('transport-pause').disabled = !isPlaying;
  document.getElementById('transport-stop').disabled = isStopped;
}

function buildBarCell(b) {
  const bar = chordProgression[b - 1];
  const cell = document.createElement('div');
  cell.className = 'bar-cell';
  if (b === focusedBar) cell.classList.add('bar-focused');
  cell.dataset.bar = b;

  // Horizontal slots row
  const slotsRow = document.createElement('div');
  slotsRow.className = 'bar-slots-row';

  bar.slots.forEach((slot, si) => {
    if (si > 0) {
      const divider = document.createElement('div');
      divider.className = 'slot-divider';
      slotsRow.appendChild(divider);
    }

    const slotEl = document.createElement('div');
    slotEl.className = 'bar-slot';
    if (b === focusedBar && si === focusedSlot) slotEl.classList.add('slot-focused');

    const chordInput = document.createElement('input');
    chordInput.type = 'text';
    chordInput.className = 'bar-chord-input';
    chordInput.placeholder = 'Chord';
    chordInput.value = slot.chordName || '';
    chordInput.addEventListener('input', () => { slot.chordName = chordInput.value; });
    chordInput.addEventListener('focus', () => focusBarSlot(b, si));
    chordInput.addEventListener('blur', () => {
      autoMapChord(slot);
      const lbl = slotEl.querySelector('.bar-scale-label');
      if (lbl) lbl.textContent = getScaleName(slot);
      if (focusedBar === b && focusedSlot === si) {
        isPlaybackChange = true;
        document.getElementById('root').value = slot.root;
        document.getElementById('note-count').value = slot.noteCount;
        populateCollectionSelect();
        document.getElementById('collection').value = slot.collectionKey;
        populateModeSelect();
        document.getElementById('mode').value = slot.degreeIndex;
        isPlaybackChange = false;
        render();
      }
    });

    const scaleLabel = document.createElement('div');
    scaleLabel.className = 'bar-scale-label';
    scaleLabel.textContent = getScaleName(slot);

    slotEl.appendChild(chordInput);
    slotEl.appendChild(scaleLabel);
    slotsRow.appendChild(slotEl);
  });

  cell.appendChild(slotsRow);

  // Beat dots — clickable to add chord changes
  const beatRow = document.createElement('div');
  beatRow.className = 'beat-row';
  for (let beat = 1; beat <= timeSigNum; beat++) {
    const dot = document.createElement('div');
    const existingIndex = bar.slots.findIndex(s => s.beat === beat);
    const hasSlot = existingIndex >= 0;
    dot.className = 'beat-dot' + (hasSlot ? ' beat-has-chord' : '');
    dot.addEventListener('click', () => {
      if (hasSlot) {
        focusBarSlot(b, existingIndex);
      } else if (beat > 1) {
        const newSlot = { ...getCurrentDropdownState(), beat, chordName: '' };
        const insertAt = bar.slots.findIndex(s => s.beat > beat);
        if (insertAt === -1) bar.slots.push(newSlot);
        else bar.slots.splice(insertAt, 0, newSlot);
        buildTimeline();
        focusBarSlot(b, bar.slots.findIndex(s => s.beat === beat));
      }
    });
    if (beat > 1 && hasSlot) {
      dot.addEventListener('dblclick', () => {
        bar.slots.splice(existingIndex, 1);
        if (focusedBar === b) {
          focusedSlot = Math.min(focusedSlot, bar.slots.length - 1);
          buildTimeline();
          focusBarSlot(b, focusedSlot);
        } else {
          buildTimeline();
        }
      });
    }
    beatRow.appendChild(dot);
  }
  cell.appendChild(beatRow);

  if (b === fineBar) {
    const tag = document.createElement('div');
    tag.className = 'bar-nav-tag';
    tag.textContent = 'Fine';
    cell.appendChild(tag);
  }
  if (b === toCodaBar) {
    const tag = document.createElement('div');
    tag.className = 'bar-nav-tag';
    tag.textContent = '⊕ To Coda';
    cell.appendChild(tag);
  }
  if (b === codaBar) {
    const tag = document.createElement('div');
    tag.className = 'bar-nav-tag';
    tag.textContent = '⊕ Coda';
    cell.appendChild(tag);
  }
  if (b === dacapoBar) {
    const tag = document.createElement('div');
    tag.className = 'bar-nav-tag bar-nav-dc';
    tag.textContent = codaBar !== null ? 'D.C. al Coda' : 'D.C. al Fine';
    cell.appendChild(tag);
  }

  cell.addEventListener('click', e => {
    if (!e.target.classList.contains('bar-chord-input') && !e.target.classList.contains('beat-dot'))
      focusBarSlot(b, 0);
  });

  return cell;
}

function buildTimeline() {
  const defaultSlot = getCurrentDropdownState();
  while (chordProgression.length < totalBars) {
    chordProgression.push({ slots: [{ ...defaultSlot }] });
  }
  chordProgression.length = totalBars;
  if (focusedBar !== null && focusedBar > totalBars) { focusedBar = null; focusedSlot = 0; }

  const container = document.getElementById('progression-timeline');
  container.innerHTML = '';

  // Pair the i-th first-ending bar with the i-th second-ending bar so the 2nd
  // ending stacks under the 1st rather than taking its own grid column.
  const firstArr  = [...firstEndingBars].sort((a, z) => a - z);
  const secondArr = [...secondEndingBars].sort((a, z) => a - z);
  const pairMap = new Map();
  firstArr.forEach((fb, i) => { if (secondArr[i] !== undefined) pairMap.set(fb, secondArr[i]); });
  const firstStart  = firstArr[0];
  const secondStart = secondArr[0];

  for (let b = 1; b <= totalBars; b++) {
    if (secondEndingBars.has(b)) continue; // rendered nested under its 1st ending

    const cell = buildBarCell(b);

    if (firstEndingBars.has(b)) {
      cell.classList.add('ending-cell');
      // Always reserve the tag line (placeholder when not the start bar) so the
      // dividing dash lines up across every column of the ending.
      const tag = document.createElement('div');
      tag.className = 'ending-tag';
      tag.textContent = b === firstStart ? '1.' : ' ';
      cell.insertBefore(tag, cell.firstChild);

      const secondBar = pairMap.get(b);
      if (secondBar !== undefined) {
        const secondCell = buildBarCell(secondBar);
        secondCell.classList.add('ending-cell', 'ending-2-cell');
        secondCell.addEventListener('click', e => e.stopPropagation());
        const tag2 = document.createElement('div');
        tag2.className = 'ending-tag';
        tag2.textContent = secondBar === secondStart ? '2.' : ' ';
        secondCell.insertBefore(tag2, secondCell.firstChild);
        cell.appendChild(secondCell);
      }
    }

    container.appendChild(cell);
  }

  updatePlayhead();
}

// Transport event listeners
document.getElementById('transport-play').addEventListener('click', startPlayback);
document.getElementById('transport-pause').addEventListener('click', pausePlayback);
document.getElementById('transport-stop').addEventListener('click', stopPlayback);

document.getElementById('timeline-toggle').addEventListener('click', () => {
  timelineExpanded = !timelineExpanded;
  applyTimelineExpanded();
});

// Spacebar = play / pause / resume. Only hijack it (and cancel the page scroll)
// when the user isn't typing in a form field, so inputs keep normal behavior.
document.addEventListener('keydown', e => {
  if (e.code !== 'Space' && e.key !== ' ') return;
  const el = document.activeElement;
  const tag = el ? el.tagName : '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (el && el.isContentEditable)) return;
  e.preventDefault(); // stop the default page scroll
  if (playbackState === 'playing') pausePlayback();
  else startPlayback();
});

document.getElementById('bpm').addEventListener('change', () => {
  bpm = Math.max(20, Math.min(300, parseInt(document.getElementById('bpm').value) || 120));
  document.getElementById('bpm').value = bpm;
  // The look-ahead scheduler reads msPerBeat() each pass, so tempo updates live.
});

document.getElementById('metronome-mode').addEventListener('change', e => {
  metronomeMode = e.target.value;
});

document.getElementById('metronome-volume').addEventListener('input', e => {
  metronomeVolume = parseInt(e.target.value) / 100;
});

document.getElementById('voice-leading').addEventListener('change', e => {
  voiceLeadingEnabled = e.target.checked;
  render(); // apply/clear the transition view immediately
});

document.getElementById('time-sig-num').addEventListener('change', () => {
  timeSigNum = parseInt(document.getElementById('time-sig-num').value);
  buildTimeline();
});

document.getElementById('time-sig-den').addEventListener('change', () => {
  timeSigDen = parseInt(document.getElementById('time-sig-den').value);
});

document.getElementById('bar-count').addEventListener('change', () => {
  totalBars = Math.max(1, Math.min(32, parseInt(document.getElementById('bar-count').value) || 4));
  document.getElementById('bar-count').value = totalBars;
  if (currentBar > totalBars) {
    currentBar = 1;
    currentBeat = 1;
  }
  buildTimeline();
});

(function initTransportDropdowns() {
  const numSel = document.getElementById('time-sig-num');
  [2, 3, 4, 5, 6, 7, 9, 12].forEach(n => {
    const opt = document.createElement('option');
    opt.value = n;
    opt.textContent = n;
    numSel.appendChild(opt);
  });
  numSel.value = 4;

  const denSel = document.getElementById('time-sig-den');
  [4, 8].forEach(n => {
    const opt = document.createElement('option');
    opt.value = n;
    opt.textContent = n;
    denSel.appendChild(opt);
  });
  denSel.value = 4;
})();

function parseChordRoot(text) {
  if (!text) return null;
  const noteMap = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const letter = text[0].toUpperCase();
  if (!(letter in noteMap)) return null;
  let pc = noteMap[letter];
  const mod = text[1];
  if (mod === '#' || mod === '♯') pc = (pc + 1) % 12;
  else if (mod === 'b' || mod === '♭') pc = (pc - 1 + 12) % 12;
  return pc;
}

function mapChordQuality(text) {
  if (!text) return null;
  let i = 1;
  if (i < text.length && (text[i] === '#' || text[i] === '♯' || text[i] === 'b' || text[i] === '♭')) i++;
  const q = text.slice(i).trim();

  const rules = [
    [/13b9/,                                'octa_dim',       0], // Half-Whole Diminished
    [/(#11|#4).*b9|b9.*(#11|#4)/,          'octa_dim',       0], // dom b9 #11 → Half-Whole Diminished
    [/7b9b13/,                              'hepta_harm_min', 4], // Phrygian Dominant
    [/7b9/,                                 'hepta_harm_min', 4], // Phrygian Dominant
    [/7#9|7[+#]5|7b13|7alt(ered)?/i,       'hepta_mel_min',  6], // Altered
    [/^alt(ered)?$/i,                       'hepta_mel_min',  6], // Altered (standalone)
    [/[Mm]aj[0-9]*(#11|#4)|[△Δ](#11|#4)/, 'hepta_major',    3], // Lydian
    [/(7|9|13)(#11|#4)|#11|#4/,            'hepta_mel_min',  3], // Lydian Dominant
    [/[Mm]aj7?[+#]5|[△Δ][+#]5/,           'hepta_mel_min',  2], // Lydian Augmented
    [/^aug|^\+/,                            'hepta_mel_min',  2], // Aug → Lydian Augmented
    [/m[Mm]aj7?|m\(maj7?\)|-[△Δ]7?/,      'hepta_mel_min',  0], // Melodic Minor
    [/m(in)?7?b5|[øΦ]7?/,                  'hepta_harm_min', 1], // Locrian ♮6
    [/mb(6|13)|m\(b(6|13)\)/,              'hepta_major',    5], // Aeolian
    [/^dim7?|°7?|^o7?$/,                    'hepta_harm_min', 6], // Ultralocrian
    [/sus/i,                                'hepta_major',    4], // Mixolydian
    [/^-|^[mM]in|^m(?!aj)/,                'hepta_major',    1], // Dorian
    [/^[79]|^13/,                           'hepta_major',    4], // Mixolydian
    [/^[Mm]aj|^M(?!in)|^[△Δ]|^6$/,        'hepta_major',    0], // Ionian
  ];

  for (const [re, collectionKey, degreeIndex] of rules) {
    if (re.test(q)) return { collectionKey, degreeIndex };
  }
  return null;
}

function autoMapChord(slot) {
  if (!slot.chordName) return;
  const chordRoot = parseChordRoot(slot.chordName);
  if (chordRoot === null) return;

  // Always sync root and accidental preference from what the user typed
  slot.root = chordRoot;
  slot.useFlat = slot.chordName.length > 1 && (slot.chordName[1] === 'b' || slot.chordName[1] === '♭');

  // Update scale only if quality matches
  const result = mapChordQuality(slot.chordName);
  if (!result) return;
  const coll = COLLECTIONS.find(c => c.key === result.collectionKey);
  if (!coll) return;
  slot.noteCount = coll.noteCount;
  slot.collectionKey = result.collectionKey;
  slot.degreeIndex = result.degreeIndex;
}

// --- MusicXML importer ---

function parseMusicXML(xmlText) {
  const doc = new DOMParser().parseFromString(xmlText, 'text/xml');
  if (doc.querySelector('parsererror')) return null;

  const title = doc.querySelector('work-title')?.textContent || 'Untitled';
  const composer = doc.querySelector('creator[type="composer"]')?.textContent || '';

  let bpm = 120;
  const tempoEl = doc.querySelector('sound[tempo]');
  if (tempoEl) bpm = parseInt(tempoEl.getAttribute('tempo')) || 120;

  let divisions = 768;
  const bars = [];
  let parsedFineBar = null;
  let parsedDacapoBar = null;
  let parsedToCoda = null;
  let parsedCoda = null;
  let codaCount = 0;
  let parsedRepeatStart = null;
  let parsedRepeatEnd = null;
  let ending1Start = null; // first bar of the 1st ending bracket
  let ending2Start = null; // first bar of the 2nd ending bracket

  doc.querySelectorAll('measure').forEach(measure => {
    const divsEl = measure.querySelector('divisions');
    if (divsEl) divisions = parseInt(divsEl.textContent) || divisions;

    const barNum = bars.length + 1; // this measure's bar number (if it has chords)

    // Repeat barlines
    if (measure.querySelector('repeat[direction="forward"]'))  parsedRepeatStart = barNum;
    if (measure.querySelector('repeat[direction="backward"]')) parsedRepeatEnd   = barNum;

    // Ending bracket starts. iReal Pro only brackets the first bar of each ending,
    // so we record the start bar and infer the true span after the loop.
    const endStart = measure.querySelector('ending[type="start"]');
    if (endStart) {
      const num = parseInt(endStart.getAttribute('number'));
      if (num === 1 && ending1Start === null) ending1Start = barNum;
      if (num === 2 && ending2Start === null) ending2Start = barNum;
    }

    const slots = [];
    let offset = 0;

    for (const child of measure.children) {
      if (child.tagName === 'harmony') {
        const chord = parseMusicXMLHarmony(child);
        if (chord) {
          const beat = Math.floor(offset / divisions) + 1;
          slots.push({ beat, chordName: chord });
        }
      } else if (child.tagName === 'note') {
        if (!child.querySelector('chord')) {
          offset += parseInt(child.querySelector('duration')?.textContent) || 0;
        }
      } else if (child.tagName === 'direction') {
        if (child.querySelector('sound[fine]'))   parsedFineBar   = barNum;
        if (child.querySelector('sound[dacapo]')) parsedDacapoBar = barNum;
        // Two coda signs: first = "To Coda" jump point, second = "Coda" target
        if (child.querySelector('coda, sound[coda]')) {
          codaCount++;
          if (codaCount === 1) parsedToCoda = barNum;
          else if (codaCount === 2) parsedCoda = barNum;
        }
      }
    }

    if (slots.length > 0) bars.push(slots);
  });

  // Infer ending spans: the 1st ending runs from its start through the
  // backward-repeat barline; the 2nd ending mirrors that same length.
  const firstEnd = [];
  const secondEnd = [];
  if (ending1Start !== null) {
    const end1Last = (parsedRepeatEnd !== null && parsedRepeatEnd >= ending1Start)
      ? parsedRepeatEnd : ending1Start;
    for (let x = ending1Start; x <= end1Last; x++) firstEnd.push(x);

    if (ending2Start !== null) {
      const len1 = end1Last - ending1Start + 1;
      const end2Last = Math.min(ending2Start + len1 - 1, bars.length);
      for (let x = ending2Start; x <= end2Last; x++) secondEnd.push(x);
    }
  }

  return {
    title, composer, bpm, bars,
    fineBar: parsedFineBar, dacapoBar: parsedDacapoBar,
    toCodaBar: parsedToCoda, codaBar: parsedCoda,
    repeatStart: parsedRepeatStart, repeatEnd: parsedRepeatEnd,
    firstEnding: firstEnd, secondEnding: secondEnd,
  };
}

function parseMusicXMLHarmony(el) {
  const step = el.querySelector('root-step')?.textContent;
  if (!step) return null;

  const alter = el.querySelector('root-alter')?.textContent;
  const acc = alter === '-1' ? 'b' : alter === '1' ? '#' : '';

  const kindText = el.querySelector('kind')?.getAttribute('text') || '';

  // "alt" already implies the altered tensions; don't spell them out (e.g. 7altb5#9)
  const skipDegrees = /alt/i.test(kindText);

  let alts = '';
  if (!skipDegrees) el.querySelectorAll('degree').forEach(deg => {
    const val   = deg.querySelector('degree-value')?.textContent;
    const alter = parseFloat(deg.querySelector('degree-alter')?.textContent || '0');
    const type  = deg.querySelector('degree-type')?.textContent;
    if (val && (type === 'alter' || type === 'add')) {
      // A raised 7th is a major 7th — render "Maj7" (e.g. m + Maj7 = mMaj7) so it
      // reads correctly instead of the literal "#7".
      if (val === '7' && alter > 0) alts += 'Maj7';
      else alts += (alter < 0 ? 'b' : alter > 0 ? '#' : '') + val;
    }
  });

  return step + acc + kindText + alts;
}

function importMusicXML(data) {
  stopPlayback();

  if (data.bpm > 0) {
    bpm = data.bpm;
    document.getElementById('bpm').value = bpm;
  }

  fineBar    = data.fineBar    || null;
  dacapoBar  = data.dacapoBar  || null;
  toCodaBar  = data.toCodaBar  || null;
  codaBar    = data.codaBar    || null;
  repeatStartBar = data.repeatStart || null;
  repeatEndBar   = data.repeatEnd   || null;
  firstEndingBars  = new Set(data.firstEnding  || []);
  secondEndingBars = new Set(data.secondEnding || []);
  isPlayingDaCapo = false;
  codaArmed = false;
  endingPass = 1;

  totalBars = data.bars.length;
  document.getElementById('bar-count').value = totalBars;

  const defaultSlot = getCurrentDropdownState();
  chordProgression = data.bars.map(barSlots => ({
    slots: barSlots.map(s => {
      const slot = { ...defaultSlot, beat: s.beat, chordName: s.chordName };
      autoMapChord(slot);
      return slot;
    })
  }));

  focusedBar = null;
  focusedSlot = 0;
  buildTimeline();
  render();
}

document.getElementById('import-btn').addEventListener('click', () => {
  document.getElementById('import-file').click();
});

document.getElementById('import-file').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = evt => {
    const data = parseMusicXML(evt.target.result);
    if (data) {
      importMusicXML(data);
    } else {
      alert('Could not read MusicXML file. Make sure it is an uncompressed .xml or .musicxml file.');
    }
  };
  reader.readAsText(file);
  e.target.value = '';
});

buildTimeline();
updateTransportUI();

render();
