// Multi-Voice Real-Time Procedural Web Audio Soundtrack Engine (Zero External Audio Files!)
// 24 Handcrafted Looping Themes: Main Menu, Story Map, Custom Workshop + All 21 Story Worlds!

const NOTE_MAP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

function parseMidi(tok) {
  if (tok === null || tok === undefined || tok === '.' || tok === '-' || tok === '') return null;
  if (typeof tok === 'number') return tok;
  const m = /^([A-Ga-g])([#b]?)(-?\d)$/.exec(String(tok).trim());
  if (!m) return null;
  let semi = NOTE_MAP[m[1].toUpperCase()];
  if (m[2] === '#') semi += 1;
  else if (m[2] === 'b') semi -= 1;
  const oct = parseInt(m[3], 10);
  return (oct + 1) * 12 + semi;
}

function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Parses compact pattern string ("C4 . E4 G4 | A4 - G4 .") into [{ midi, durSteps } | null]
function parsePattern(str) {
  const tokens = String(str).replace(/\|/g, ' ').trim().split(/\s+/).filter(Boolean);
  const steps = new Array(tokens.length).fill(null);
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t === '.' || t === '-') continue;
    const midi = parseMidi(t);
    if (midi === null) continue;
    let dur = 1;
    while (i + dur < tokens.length && tokens[i + dur] === '-') {
      dur++;
    }
    steps[i] = { midi, dur };
  }
  return steps;
}

function parseDrumPattern(str) {
  return String(str).replace(/\|/g, '').replace(/\s+/g, '').split('');
}

// --- 24 HANDCRAFTED LOOPING COMPOSITIONS (Menu, Map, Custom + All 21 Unique World Biomes!) ---
export const MUSIC_TRACKS = {
  // === GLOBAL / MENU THEMES ===
  menu: {
    id: 'menu', label: '🏰 Sky Citadel (Title)', worldId: 0,
    bpm: 108, stepDiv: 2, gain: 0.92,
    leadInst: 'flute', arpInst: 'harp', bassInst: 'pad',
    lead: 'G4 - C5 E5 | G5 - - E5 | F5 - E5 D5 | E5 - - . | A4 - D5 F5 | G5 - F5 E5 | D5 - C5 B4 | C5 - - .',
    arp:  'C4 E4 G4 C5 | E4 G4 C5 G4 | F4 A4 C5 A4 | E4 G4 C5 G4 | D4 F4 A4 D5 | G4 B4 D5 B4 | G4 B4 D5 G4 | C4 E4 G4 C5',
    bass: 'C3 - - - | E3 - - - | F3 - - - | C3 - - - | D3 - - - | G3 - - - | G2 - - - | C3 - - -',
    drums: 'k...h...k..hh...k...h...k..hh...'
  },
  map: {
    id: 'map', label: '🗺️ Explorer Atlas (Map)', worldId: 0,
    bpm: 116, stepDiv: 2, gain: 0.90,
    leadInst: 'marimba', arpInst: 'harp', bassInst: 'lute',
    lead: 'G4 B4 D5 G5 | F#5 D5 B4 . | C5 E5 G5 E5 | D5 - - . | E5 G5 B5 G5 | F#5 D5 A4 . | B4 D5 A4 F#4 | G4 - - .',
    arp:  'G3 B3 D4 G4 | D4 F#4 A4 D4 | C4 E4 G4 C4 | G3 B3 D4 G3 | E4 G4 B4 E4 | D4 F#4 A4 D4 | C4 E4 D4 F#4 | G3 B3 D4 B3',
    bass: 'G2 . G2 . | D3 . D3 . | C3 . C3 . | G2 . D3 . | E3 . E3 . | D3 . D3 . | C3 . D3 . | G2 - - .',
    drums: 'k.h.s.h.k.h.s.hhk.h.s.h.k.h.s.h.'
  },
  custom: {
    id: 'custom', label: '🎨 Workshop Studio (Custom)', worldId: 0,
    bpm: 104, stepDiv: 2, gain: 0.88,
    leadInst: 'marimba', arpInst: 'celesta', bassInst: 'harp',
    lead: 'F4 A4 C5 . | D5 C5 A4 . | G4 Bb4 D5 C5 | A4 - . . | Bb4 D5 F5 . | E5 C5 G4 . | A4 C5 G4 E4 | F4 - - .',
    arp:  'F4 C5 A4 C5 | D4 A4 F4 A4 | G4 D5 Bb4 D5 | C4 G4 E4 G4 | Bb4 F5 D5 F5 | C5 G5 E5 C5 | F4 C5 G4 E4 | F4 A4 C5 A4',
    bass: 'F2 - C3 . | D3 - A2 . | G2 - D3 . | C3 - G2 . | Bb2 - F3 . | C3 - G2 . | F2 . C3 . | F2 - - .',
    drums: 'k...h.t.k..h.t..k...h.t.k..hs...'
  },

  // === ACT I: FOUNDATIONS ===
  w1: {
    id: 'w1', label: '🌲 W1 · Magic Forest', worldId: 1,
    bpm: 118, stepDiv: 2, gain: 0.90,
    leadInst: 'flute', arpInst: 'marimba', bassInst: 'lute',
    lead: 'G4 A4 B4 D5 | E5 D5 B4 . | C5 B4 A4 G4 | A4 - - . | B4 D5 G5 F#5 | E5 D5 B4 G4 | A4 C5 B4 A4 | G4 - - .',
    arp:  'G3 D4 B3 D4 | E3 B3 G3 B3 | C4 G4 E4 G4 | D4 A4 F#4 A4 | G3 D4 B3 D4 | E3 B3 G3 B3 | C4 E4 D4 F#4 | G3 B3 D4 B3',
    bass: 'G2 - D3 . | E2 - B2 . | C3 - G2 . | D3 - A2 . | G2 - D3 . | E2 - B2 . | C3 . D3 . | G2 - - .',
    drums: 'k..hs..hk..hs.h.k..hs..hk.h.s.h.'
  },
  w2: {
    id: 'w2', label: '🐝 W2 · Honeycomb Meadow', worldId: 2,
    bpm: 124, stepDiv: 2, gain: 0.88,
    leadInst: 'harpsichord', arpInst: 'celesta', bassInst: 'lute',
    // Playful 6/8 meadow jig (24 steps = 4 bars of 6)
    lead: 'D5 F#5 A5 G5 F#5 E5 | F#5 D5 A4 D5 . . | G5 B5 A5 G5 F#5 E5 | E5 - . A4 . . | D5 F#5 A5 B5 A5 G5 | F#5 E5 D5 E5 F#5 G5 | A5 F#5 D5 E5 C#5 A4 | D5 - - - . .',
    arp:  'D4 A4 F#4 D4 A4 F#4 | D4 A4 F#4 D4 A4 F#4 | G4 D5 B4 G4 D5 B4 | A4 E5 C#5 A4 E5 C#5 | D4 A4 F#4 G4 D5 B4 | D4 A4 F#4 E4 B4 G4 | A4 E5 C#5 A4 G4 E4 | D4 F#4 A4 D5 . .',
    bass: 'D3 . . A2 . . | D3 . . A2 . . | G2 . . D3 . . | A2 . . E3 . . | D3 . . G2 . . | D3 . . E3 . . | A2 . . A2 . . | D3 - - . . .',
    drums: 'k.ht.hk.ht.hk.ht.hk.ht.hk.ht.hk.ht.hk.ht.hk.hs..'
  },
  w3: {
    id: 'w3', label: '🌟 W3 · Starlight Ring', worldId: 3,
    bpm: 98, stepDiv: 2, gain: 0.90,
    leadInst: 'celesta', arpInst: 'harp', bassInst: 'pad',
    lead: 'A4 - C#5 E5 | A5 - G#5 E5 | F#5 - E5 C#5 | B4 - - . | D5 - F#5 A5 | G#5 - E5 B4 | C#5 - B4 G#4 | A4 - - .',
    arp:  'A4 E5 C#5 E5 | A4 E5 B4 E5 | F#4 C#5 A4 C#5 | E4 B4 G#4 B4 | D4 A4 F#4 A4 | E4 B4 G#4 B4 | D4 F#4 E4 G#4 | A4 C#5 E5 A5',
    bass: 'A2 - - - | A2 - G#2 - | F#2 - - - | E2 - - - | D2 - - - | E2 - - - | D2 - E2 - | A2 - - -',
    drums: 'k...h...t...h...k...h...t...h...'
  },
  w4: {
    id: 'w4', label: '⭐ W4 · Starlight Harvest', worldId: 4,
    bpm: 132, stepDiv: 2, gain: 0.86,
    leadInst: 'chip', arpInst: 'celesta', bassInst: 'chip',
    lead: 'C5 E5 G5 C6 | B5 G5 E5 . | F5 A5 G5 F5 | E5 C5 G4 . | A4 C5 F5 A5 | G5 E5 C5 E5 | D5 F5 B4 D5 | C5 - - .',
    arp:  'C4 G4 E4 G4 | C4 G4 E4 G4 | F4 C5 A4 C5 | C4 G4 E4 G4 | F4 A4 C5 A4 | E4 G4 C5 G4 | G4 B4 D5 B4 | C4 E4 G4 C5',
    bass: 'C3 . G2 . | C3 . E3 . | F3 . C3 . | C3 . G2 . | F2 . A2 . | C3 . G2 . | G2 . B2 . | C3 . G2 .',
    drums: 'k.h.s.h.k.hhs.h.k.h.s.h.k.h.s.hh'
  },
  w5: {
    id: 'w5', label: '🌉 W5 · Winding Bridges', worldId: 5,
    bpm: 118, stepDiv: 2, gain: 0.90,
    leadInst: 'lute', arpInst: 'flute', bassInst: 'lute',
    lead: 'F4 - A4 C5 | F5 - E5 D5 | C5 A4 Bb4 G4 | A4 - . . | Bb4 - D5 F5 | E5 C5 A4 F4 | G4 Bb4 A4 G4 | F4 - - .',
    arp:  'F4 C5 A4 C5 | D4 A4 F4 A4 | Bb3 F4 D4 F4 | C4 G4 E4 G4 | Bb3 F4 D4 F4 | A3 F4 C4 F4 | G3 D4 C4 E4 | F3 C4 A3 C4',
    bass: 'F2 - C3 . | D3 - A2 . | Bb2 - F2 . | C3 - G2 . | Bb2 - F2 . | A2 - F2 . | G2 . C3 . | F2 - - .',
    drums: 'k..ks.h.k..ks.h.k..ks.h.k.h.s.s.'
  },

  // === ACT II: LIVING MAZES ===
  w6: {
    id: 'w6', label: '🔦 W6 · Lantern Mist', worldId: 6,
    bpm: 86, stepDiv: 2, gain: 0.90,
    leadInst: 'celesta', arpInst: 'bell', bassInst: 'pad',
    lead: 'D5 - F5 A5 | G5 - F5 E5 | F5 - D5 A4 | C5 - . . | Bb4 - D5 F5 | E5 - C#5 A4 | D5 - A4 F4 | D4 - - .',
    arp:  'D4 A4 F4 . | C4 G4 E4 . | Bb3 F4 D4 . | A3 E4 C4 . | Bb3 F4 D4 . | A3 E4 C#4 . | D4 A4 F4 . | D4 F4 A4 .',
    bass: 'D2 - - - | C2 - - - | Bb1 - - - | A1 - - - | Bb1 - - - | A1 - - - | D2 - - - | D2 - - -',
    drums: 'k.......t.......k.......t...h...'
  },
  w7: {
    id: 'w7', label: '🎨 W7 · Swirling Canvas (Waltz)', worldId: 7,
    bpm: 116, stepDiv: 2, gain: 0.90,
    leadInst: 'flute', arpInst: 'harp', bassInst: 'harp',
    // Dreamy 3/4 watercolor waltz (24 steps = 4 bars x 6 eighth-notes)
    lead: 'Eb5 - G5 Bb5 - G5 | Ab5 - G5 F5 - . | G5 - Bb5 Eb6 - Bb5 | Bb5 - - . . . | C6 - Bb5 Ab5 - G5 | F5 - G5 Ab5 - F5 | G5 - Eb5 F5 - D5 | Eb5 - - - . .',
    arp:  'Eb4 G4 Bb4 G4 Bb4 G4 | Ab4 C5 Eb5 C5 Eb5 C5 | Eb4 G4 Bb4 G4 Bb4 G4 | Bb3 D4 F4 D4 F4 D4 | C4 Eb4 Ab4 Eb4 Ab4 Eb4 | F4 Ab4 C5 Ab4 C5 Ab4 | Eb4 G4 Bb4 D4 F4 Bb4 | Eb4 G4 Bb4 Eb5 . .',
    bass: 'Eb3 . . Eb3 . . | Ab2 . . Ab2 . . | Eb3 . . Eb3 . . | Bb2 . . Bb2 . . | Ab2 . . Ab2 . . | F2 . . F2 . . | Bb2 . . Bb2 . . | Eb3 - - . . .',
    drums: 'k..h.hk..h.hk..h.hk..h.hk..h.hk..h.hk..h.hk..h..'
  },
  w8: {
    id: 'w8', label: '🌀 W8 · Shifting Tides', worldId: 8,
    bpm: 112, stepDiv: 2, gain: 0.88,
    leadInst: 'marimba', arpInst: 'harp', bassInst: 'pad',
    lead: 'E5 G5 B5 A5 | G5 E5 D5 . | C5 E5 G5 F#5 | E5 B4 - . | A4 C5 E5 G5 | F#5 D5 B4 . | G4 B4 F#5 D5 | E5 - - .',
    arp:  'E4 B4 G4 B4 | D4 A4 F#4 A4 | C4 G4 E4 G4 | B3 F#4 D4 F#4 | A3 E4 C4 E4 | B3 F#4 D4 F#4 | C4 G4 B3 F#4 | E4 G4 B4 G4',
    bass: 'E2 - B2 . | D2 - A2 . | C2 - G2 . | B1 - F#2 . | A1 - E2 . | B1 - F#2 . | C2 . B1 . | E2 - - .',
    drums: 'k..hh.s.k.h.h.s.k..hh.s.k.hhs.h.'
  },
  w9: {
    id: 'w9', label: '🚪 W9 · Clockwork Vault', worldId: 9,
    bpm: 122, stepDiv: 2, gain: 0.88,
    leadInst: 'harpsichord', arpInst: 'harpsichord', bassInst: 'organ',
    // Crisp steampunk harpsichord + mechanical tick-tock gears!
    lead: 'C5 Eb5 G5 F#5 | G5 Eb5 C5 . | Ab4 C5 Eb5 D5 | B4 G4 - . | C5 G5 F5 Eb5 | D5 F5 Ab5 G5 | F5 Eb5 D5 B4 | C5 - - .',
    arp:  'C4 G4 Eb4 G4 | C4 G4 Eb4 G4 | Ab3 Eb4 C4 Eb4 | G3 D4 B3 D4 | C4 G4 Eb4 G4 | F3 C4 Ab3 C4 | G3 D4 B3 D4 | C4 Eb4 G4 C5',
    bass: 'C2 . G2 . | C2 . Eb2 . | Ab1 . Eb2 . | G1 . D2 . | C2 . G2 . | F1 . C2 . | G1 . B1 . | C2 - - .',
    drums: 'k.t.s.t.k.t.s.ttk.t.s.t.k.tts.t.'
  },
  w10: {
    id: 'w10', label: '🔀 W10 · Conveyor Citadel', worldId: 10,
    bpm: 128, stepDiv: 2, gain: 0.86,
    leadInst: 'chip', arpInst: 'marimba', bassInst: 'chip',
    lead: 'A4 C5 E5 A5 | G5 E5 D5 C5 | D5 F5 A5 G5 | E5 - - . | A4 E5 G5 E5 | F5 D5 C5 B4 | C5 E5 B4 G#4 | A4 - - .',
    arp:  'A3 E4 C4 E4 | G3 D4 B3 D4 | F3 C4 A3 C4 | E3 B3 G#3 B3 | A3 E4 C4 E4 | D3 A3 F3 A3 | E3 B3 G#3 B3 | A3 C4 E4 A4',
    bass: 'A2 . A2 E2 | G2 . G2 D2 | F2 . F2 C2 | E2 . E2 B1 | A2 . A2 E2 | D2 . D2 A1 | E2 . G#2 . | A2 . E2 .',
    drums: 'k.h.s.hk.kh.s.h.k.h.s.hk.kh.s.tt'
  },

  // === ACT III: HUNTERS & CHAOS ===
  w11: {
    id: 'w11', label: '🐭 W11 · Cat & Mouse Chase', worldId: 11,
    bpm: 138, stepDiv: 2, gain: 0.88,
    leadInst: 'marimba', arpInst: 'harpsichord', bassInst: 'lute',
    // Snappy sneaky jazz/ragtime chase!
    lead: 'G4 Bb4 C5 C#5 | D5 Bb4 G4 . | C5 Eb5 D5 C5 | D5 - . . | G5 F5 Eb5 D5 | C5 Bb4 A4 F#4 | G4 Bb4 D5 F#5 | G5 - . .',
    arp:  'G3 D4 Bb3 D4 | G3 D4 Bb3 D4 | C4 G4 Eb4 G4 | D4 A4 F#4 A4 | G3 D4 Bb3 D4 | C4 Eb4 A3 F#4 | G3 D4 D4 F#4 | G3 Bb3 D4 G4',
    bass: 'G2 . D3 . | G2 . Bb2 . | C3 . G2 . | D3 . A2 . | G2 . F2 . | Eb2 . D2 . | G2 . D2 . | G2 - . .',
    drums: 'k.h.s.hkk.h.s.h.k.h.s.hkk.hhs.s.'
  },
  w12: {
    id: 'w12', label: '🐍 W12 · Serpent Sanctum', worldId: 12,
    bpm: 118, stepDiv: 2, gain: 0.88,
    leadInst: 'flute', arpInst: 'lute', bassInst: 'pad',
    // Exotic D Phrygian Dominant / Harmonic Minor desert snake-charmer!
    lead: 'D5 Eb5 F#5 G5 | A5 G5 F#5 Eb5 | D5 - Eb5 C5 | D5 - . . | A5 Bb5 A5 G5 | F#5 G5 F#5 Eb5 | D5 F#5 Eb5 C5 | D5 - - .',
    arp:  'D4 A4 F#4 A4 | Eb4 Bb4 G4 Bb4 | D4 A4 C4 G4 | D4 F#4 A4 F#4 | D4 A4 F#4 A4 | Eb4 Bb4 G4 Bb4 | C4 G4 Eb4 G4 | D4 F#4 A4 D5',
    bass: 'D2 - A2 . | Eb2 - Bb2 . | D2 - C2 . | D2 - A1 . | D2 - A2 . | Eb2 - G2 . | C2 - Eb2 . | D2 - - .',
    drums: 'k.t.t.k.t.k.t.t.k.t.t.k.t.k.ts..'
  },
  w13: {
    id: 'w13', label: '〰️ W13 · Slither Spire', worldId: 13,
    bpm: 126, stepDiv: 2, gain: 0.86,
    leadInst: 'synthLead', arpInst: 'chip', bassInst: 'chip',
    lead: 'F#4 A4 C#5 F#5 | E5 C#5 B4 A4 | B4 D5 F#5 E5 | C#5 - . . | F#5 E5 D5 C#5 | B4 A4 G#4 F#4 | G#4 B4 C#5 E#5 | F#5 - - .',
    arp:  'F#3 C#4 A3 C#4 | E3 B3 G#3 B3 | D3 A3 F#3 A3 | C#3 G#3 E#3 G#3 | F#3 C#4 A3 C#4 | B2 F#3 D3 F#3 | C#3 G#3 E#3 G#3 | F#3 A3 C#4 F#4',
    bass: 'F#2 . F#2 . | E2 . E2 . | D2 . D2 . | C#2 . C#2 . | F#2 . A2 . | B1 . D2 . | C#2 . E#2 . | F#2 - . .',
    drums: 'k.hh.sh.k.hh.sh.k.hh.sh.k.hhs.sh'
  },
  w14: {
    id: 'w14', label: '🌘 W14 · Shadow Harvest', worldId: 14,
    bpm: 96, stepDiv: 2, gain: 0.90,
    leadInst: 'organ', arpInst: 'bell', bassInst: 'organ',
    lead: 'B4 - D5 F#5 | G5 - F#5 D5 | E5 - C#5 A#4 | B4 - - . | D5 - F#5 B5 | A5 - G5 F#5 | E5 - D5 C#5 | B4 - - .',
    arp:  'B3 F#4 D4 . | G3 D4 B3 . | F#3 C#4 A#3 . | B3 D4 F#4 . | B3 F#4 D4 . | G3 D4 B3 . | E3 B3 F#3 C#4 | B3 D4 F#4 .',
    bass: 'B1 - - - | G1 - - - | F#1 - - - | B1 - - - | B1 - - - | G1 - - - | E1 - F#1 - | B1 - - -',
    drums: 'k...h...s...h...k...h...s...h...'
  },
  w15: {
    id: 'w15', label: '⚙️ W15 · Clockwork Drift (Waltz)', worldId: 15,
    bpm: 122, stepDiv: 2, gain: 0.88,
    leadInst: 'harpsichord', arpInst: 'celesta', bassInst: 'organ',
    // Swirling 3/4 steampunk waltz (24 steps)
    lead: 'G4 - Bb4 D5 - G5 | F#5 - D5 A4 - . | Eb5 - D5 C5 - Bb4 | A4 - - . . . | G5 - F#5 G5 - D5 | Eb5 - C5 Bb4 - A4 | G4 - Bb4 A4 - F#4 | G4 - - - . .',
    arp:  'G3 D4 Bb3 G3 D4 Bb3 | D4 A4 F#4 D4 A4 F#4 | Eb4 Bb4 G4 C4 G4 Eb4 | D4 A4 F#4 D4 A4 F#4 | G3 D4 Bb3 G3 D4 Bb3 | C4 G4 Eb4 C4 G4 Eb4 | G3 D4 Bb3 D4 A4 F#4 | G3 Bb3 D4 G4 . .',
    bass: 'G2 . . G2 . . | D2 . . D2 . . | Eb2 . . C2 . . | D2 . . D2 . . | G2 . . G2 . . | C2 . . C2 . . | D2 . . D2 . . | G2 - - . . .',
    drums: 'k.tt.tk.tt.tk.tt.tk.tt.tk.tt.tk.tt.tk.tt.tk.ts..'
  },

  // === ACT IV: GRAND MASTERY ===
  w16: {
    id: 'w16', label: '🧭 W16 · Cryptex Chase', worldId: 16,
    bpm: 134, stepDiv: 2, gain: 0.86,
    leadInst: 'synthLead', arpInst: 'harpsichord', bassInst: 'chip',
    lead: 'E4 G4 B4 Bb4 | A4 G4 E4 . | E4 G4 B4 D5 | C#5 B4 - . | E5 D5 C5 B4 | A4 G4 F#4 D#4 | E4 G4 B4 F#4 | E4 - - .',
    arp:  'E3 B3 G3 B3 | E3 B3 G3 B3 | A3 E4 C4 E4 | B3 F#4 D#4 F#4 | E3 B3 G3 B3 | C4 G4 A3 E4 | B3 F#4 D#4 F#4 | E3 G3 B3 E4',
    bass: 'E2 . G2 . | B2 . Bb2 . | A2 . G2 . | F#2 . B1 . | E2 . G2 . | A2 . C3 . | B2 . D#2 . | E2 - . .',
    drums: 'k.h.s.h.kkh.s.h.k.h.s.h.kkh.s.s.'
  },
  w17: {
    id: 'w17', label: "⚡ W17 · Viper's Hunt", worldId: 17,
    bpm: 144, stepDiv: 2, gain: 0.85,
    leadInst: 'synthLead', arpInst: 'chip', bassInst: 'synthLead',
    lead: 'C#5 E5 G#5 C#6 | B5 G#5 F#5 E5 | F#5 A5 G#5 F#5 | G#5 - - . | C#6 B5 A5 G#5 | F#5 E5 D#5 C#5 | D#5 F#5 G#5 B#4 | C#5 - - .',
    arp:  'C#4 G#4 E4 G#4 | B3 F#4 D#4 F#4 | A3 E4 C#4 E4 | G#3 D#4 B#3 D#4 | C#4 G#4 E4 G#4 | F#3 C#4 A3 C#4 | G#3 D#4 B#3 D#4 | C#4 E4 G#4 C#5',
    bass: 'C#2 C#2 G#2 C#2 | B1 B1 F#2 B1 | A1 A1 E2 A1 | G#1 G#1 D#2 G#1 | C#2 C#2 G#2 C#2 | F#1 F#1 C#2 F#1 | G#1 G#1 B#1 G#1 | C#2 - . .',
    drums: 'k.hhs.h.kkhhs.h.k.hhs.h.kkhhs.ss'
  },
  w18: {
    id: 'w18', label: '🌑 W18 · Living Eclipse', worldId: 18,
    bpm: 106, stepDiv: 2, gain: 0.88,
    leadInst: 'bell', arpInst: 'celesta', bassInst: 'pad',
    lead: 'Bb4 - Db5 F5 | Gb5 - F5 Db5 | Eb5 - C5 A4 | Bb4 - - . | F5 - Gb5 Ab5 | Gb5 - F5 Eb5 | Db5 - C5 A4 | Bb4 - - .',
    arp:  'Bb3 F4 Db4 F4 | Gb3 Db4 Bb3 Db4 | Eb3 Bb3 Gb3 Bb3 | F3 C4 A3 C4 | Bb3 F4 Db4 F4 | Gb3 Db4 Eb3 Bb3 | F3 C4 A3 C4 | Bb3 Db4 F4 Db4',
    bass: 'Bb1 - - - | Gb1 - - - | Eb1 - - - | F1 - - - | Bb1 - - - | Gb1 - Eb1 - | F1 - - - | Bb1 - - -',
    drums: 'k..h..s.k..h..s.k..h..s.k.hh.s..'
  },
  w19: {
    id: 'w19', label: '🔥 W19 · Nightmare Labyrinth', worldId: 19,
    bpm: 148, stepDiv: 2, gain: 0.85,
    leadInst: 'organ', arpInst: 'harpsichord', bassInst: 'synthLead',
    lead: 'D5 F5 A5 Bb5 | A5 G5 F5 E5 | F5 A5 G5 F5 | E5 C#5 A4 . | D5 A5 C6 Bb5 | A5 G5 F5 D5 | E5 G5 F5 C#5 | D5 - - .',
    arp:  'D4 A4 F4 A4 | Bb3 F4 D4 F4 | G3 D4 Bb3 D4 | A3 E4 C#4 E4 | D4 A4 F4 A4 | G3 D4 Bb3 D4 | A3 E4 C#4 E4 | D4 F4 A4 D5',
    bass: 'D2 D2 A2 D2 | Bb1 Bb1 F2 Bb1 | G1 G1 D2 G1 | A1 A1 E2 A1 | D2 D2 A2 D2 | G1 G1 D2 G1 | A1 A1 C#2 A1 | D2 - . .',
    drums: 'k.hks.h.kkhks.h.k.hks.h.kkhks.ss'
  },
  w20: {
    id: 'w20', label: '👑 W20 · Apex Pantheon', worldId: 20,
    bpm: 132, stepDiv: 2, gain: 0.90,
    leadInst: 'organ', arpInst: 'synthLead', bassInst: 'organ',
    lead: 'C5 - G5 F5 | Eb5 D5 C5 Bb4 | Ab4 - C5 Eb5 | G5 - - . | Eb5 - G5 Bb5 | C6 - Bb5 G5 | Ab5 G5 F5 D5 | C5 - - .',
    arp:  'C4 G4 Eb4 G4 | Bb3 F4 D4 F4 | Ab3 Eb4 C4 Eb4 | G3 D4 B3 D4 | Eb4 Bb4 G4 Bb4 | C4 G4 Eb4 G4 | F4 C5 G4 D5 | C4 Eb4 G4 C5',
    bass: 'C2 - G2 . | Bb1 - F2 . | Ab1 - Eb2 . | G1 - D2 . | Eb2 - Bb2 . | C2 - G2 . | F1 . G1 . | C2 - - .',
    drums: 'k.h.s.hkk.h.s.h.k.h.s.hkk.hhs.ss'
  },

  // === ACT V BONUS DLC: MIYAZAKI INVISIBLE PATHS ===
  w21: {
    id: 'w21', label: '👻 W21 · The Invisible Paths', worldId: 21,
    bpm: 74, stepDiv: 2, gain: 0.92,
    leadInst: 'piano', arpInst: 'bell', bassInst: 'pad',
    // Minimalist haunting Souls-like piano + sparse ghostly chimes
    lead: 'A4 - . E5 | F5 - E5 . | D5 - . C5 | B4 - . . | A4 - . C5 | E5 - G#5 . | A5 - E5 . | A4 - - .',
    arp:  'A3 . E4 . | F3 . C4 . | D3 . A3 . | E3 . B3 . | A3 . E4 . | E3 . G#3 . | F3 . E3 . | A3 . . .',
    bass: 'A1 - - - | F1 - - - | D1 - - - | E1 - - - | A1 - - - | E1 - - - | F1 - E1 - | A1 - - -',
    drums: '................t...............'
  }
};

export const MUSIC_TRACK_LIST = [
  MUSIC_TRACKS.custom,
  MUSIC_TRACKS.menu,
  MUSIC_TRACKS.map,
  MUSIC_TRACKS.w1,  MUSIC_TRACKS.w2,  MUSIC_TRACKS.w3,  MUSIC_TRACKS.w4,  MUSIC_TRACKS.w5,
  MUSIC_TRACKS.w6,  MUSIC_TRACKS.w7,  MUSIC_TRACKS.w8,  MUSIC_TRACKS.w9,  MUSIC_TRACKS.w10,
  MUSIC_TRACKS.w11, MUSIC_TRACKS.w12, MUSIC_TRACKS.w13, MUSIC_TRACKS.w14, MUSIC_TRACKS.w15,
  MUSIC_TRACKS.w16, MUSIC_TRACKS.w17, MUSIC_TRACKS.w18, MUSIC_TRACKS.w19, MUSIC_TRACKS.w20,
  MUSIC_TRACKS.w21
];

// Pre-compile all track step arrays once at module load for zero GC during playback
const COMPILED_TRACKS = {};
for (const key of Object.keys(MUSIC_TRACKS)) {
  const t = MUSIC_TRACKS[key];
  const lead = parsePattern(t.lead);
  const arp  = parsePattern(t.arp);
  const bass = parsePattern(t.bass);
  const drums = parseDrumPattern(t.drums);
  const length = Math.max(lead.length, arp.length, bass.length, 16);
  COMPILED_TRACKS[key] = { ...t, leadSteps: lead, arpSteps: arp, bassSteps: bass, drumSteps: drums, length };
}

class MusicEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.filterNode = null;
    this.delayNode = null;
    this.delayWet = null;
    this.noiseBuf = null;

    this.enabled = true;
    try {
      const saved = localStorage.getItem('maze_explorer_music_enabled');
      if (saved === 'false') this.enabled = false;
    } catch (_) {}

    this.volume = 0.24;
    this.ducked = false;
    this.currentTrackId = null;
    this.pendingTrackId = null;
    this.stepIdx = 0;
    this.nextStepTime = 0;
    this.timerId = null;

    // Musical beat clock & rhythm telegraphing for Turnstile Doors & Shifting Waves
    this.beatCount = 0;
    this.turnstileBeats = 0;
    this.shiftingBeats = 0;
    this.fallbackBeatTime = 0;
    this.fallbackBeatAccum = 0;

    // Dynamic adaptive intensity (0..1):
    // - danger: Snake proximity dread (heartbeat, tense bass pulse, urgent hats, filter tension)
    // - chase:  Cat & Mouse pursuit excitement (tempo lift, octave sparkle arp, snappy chase groove)
    this.danger = 0;
    this.targetDanger = 0;
    this.chase = 0;
    this.targetChase = 0;
    this.lastBassMidi = null;
    this.lastArpMidi = null;
  }

  ensureContext(sharedCtx = null) {
    if (!this.ctx) {
      if (sharedCtx) {
        this.ctx = sharedCtx;
      } else {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return false;
        this.ctx = new AudioCtx();
      }

      // Warm console-style master chain: Lowpass -> Dry + subtle stereo-feel Echo -> Destination
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0001;

      this.filterNode = this.ctx.createBiquadFilter();
      this.filterNode.type = 'lowpass';
      this.filterNode.frequency.value = 4200;
      this.filterNode.Q.value = 0.65;

      this.delayNode = this.ctx.createDelay(0.5);
      this.delayNode.delayTime.value = 0.21;
      const feedback = this.ctx.createGain();
      feedback.gain.value = 0.20;
      this.delayWet = this.ctx.createGain();
      this.delayWet.gain.value = 0.16;

      this.filterNode.connect(this.masterGain);
      this.filterNode.connect(this.delayNode);
      this.delayNode.connect(feedback);
      feedback.connect(this.delayNode);
      this.delayNode.connect(this.delayWet);
      this.delayWet.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Pre-build 0.25s white noise buffer for snare/hi-hat/clock ticks
      const len = Math.floor(this.ctx.sampleRate * 0.25);
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    return true;
  }

  unlock(sharedCtx = null) {
    if (!this.ensureContext(sharedCtx)) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.enabled && (this.pendingTrackId || this.currentTrackId)) {
      const target = this.pendingTrackId || this.currentTrackId;
      this.pendingTrackId = null;
      if (!this.timerId) {
        this.startScheduler(target);
      } else {
        this.applyTargetGain(0.25);
      }
    }
  }

  isEnabled() {
    return this.enabled;
  }

  toggle(sharedCtx = null) {
    this.enabled = !this.enabled;
    try {
      localStorage.setItem('maze_explorer_music_enabled', String(this.enabled));
    } catch (_) {}
    if (this.enabled) {
      this.unlock(sharedCtx);
      const target = this.currentTrackId || this.pendingTrackId || 'menu';
      this.playTrack(target, sharedCtx);
    } else {
      this.stopScheduler(true);
    }
    return this.enabled;
  }

  setDucked(isDucked) {
    this.ducked = Boolean(isDucked);
    this.applyTargetGain(0.22);
  }

  setIntensity({ danger = 0, chase = 0 } = {}) {
    const clamp01 = (v) => {
      const n = Number(v);
      if (!Number.isFinite(n)) return 0;
      return Math.max(0, Math.min(1, n));
    };
    this.targetDanger = clamp01(danger);
    this.targetChase = clamp01(chase);
  }

  resetIntensity(immediate = false) {
    this.targetDanger = 0;
    this.targetChase = 0;
    if (immediate) {
      this.danger = 0;
      this.chase = 0;
      this.applyDynamicFilter(0.15);
    }
  }

  setRhythmCues({ turnstileBeats = 0, shiftingBeats = 0 } = {}) {
    this.turnstileBeats = Math.max(0, Math.floor(Number(turnstileBeats) || 0));
    this.shiftingBeats = Math.max(0, Math.floor(Number(shiftingBeats) || 0));
  }

  // Monotonic quarter-note beat counter (locked to Web Audio when music is active;
  // falls back seamlessly to performance.now() at the track's BPM when muted/suspended)
  getBeatCount() {
    const audioRunning = Boolean(this.enabled && this.timerId && this.ctx && this.ctx.state === 'running');
    const nowMs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    if (audioRunning) {
      this.fallbackBeatTime = nowMs;
      this.fallbackBeatAccum = 0;
      return this.beatCount;
    }
    const tr = COMPILED_TRACKS[this.currentTrackId] || COMPILED_TRACKS.custom;
    const tempoBoost = Math.min(0.20, this.danger * 0.14 + this.chase * 0.16);
    const beatSec = 60.0 / ((tr ? tr.bpm : 120) * (1 + tempoBoost));
    if (!this.fallbackBeatTime) {
      this.fallbackBeatTime = nowMs;
      return this.beatCount;
    }
    const dt = Math.min(0.25, Math.max(0, (nowMs - this.fallbackBeatTime) / 1000));
    this.fallbackBeatTime = nowMs;
    this.fallbackBeatAccum += dt;
    while (this.fallbackBeatAccum >= beatSec) {
      this.fallbackBeatAccum -= beatSec;
      this.beatCount++;
    }
    return this.beatCount;
  }

  applyDynamicFilter(rampSec = 0.12) {
    if (!this.ctx || !this.filterNode) return;
    const energy = Math.max(this.danger, this.chase);
    // Open filter brightness & focus resonance subtly as danger/chase builds
    const targetFreq = 4200 + this.danger * 2400 + this.chase * 1900;
    const targetQ = 0.65 + this.danger * 1.15 + this.chase * 0.45;
    const targetWet = Math.max(0.06, 0.16 - energy * 0.08);
    const now = this.ctx.currentTime;
    try {
      this.filterNode.frequency.cancelScheduledValues(now);
      this.filterNode.frequency.setValueAtTime(Math.max(200, this.filterNode.frequency.value), now);
      this.filterNode.frequency.linearRampToValueAtTime(Math.min(7600, targetFreq), now + rampSec);

      this.filterNode.Q.cancelScheduledValues(now);
      this.filterNode.Q.setValueAtTime(Math.max(0.1, this.filterNode.Q.value), now);
      this.filterNode.Q.linearRampToValueAtTime(Math.min(2.6, targetQ), now + rampSec);

      if (this.delayWet) {
        this.delayWet.gain.cancelScheduledValues(now);
        this.delayWet.gain.setValueAtTime(Math.max(0.001, this.delayWet.gain.value), now);
        this.delayWet.gain.linearRampToValueAtTime(targetWet, now + rampSec);
      }
    } catch (_) {
      this.filterNode.frequency.value = Math.min(7600, targetFreq);
      this.filterNode.Q.value = Math.min(2.6, targetQ);
    }
  }

  applyTargetGain(rampSec = 0.25) {
    if (!this.ctx || !this.masterGain) return;
    const tr = COMPILED_TRACKS[this.currentTrackId];
    const trackScale = tr ? (tr.gain || 0.9) : 0.9;
    const target = this.enabled ? Math.max(0.0001, this.volume * trackScale * (this.ducked ? 0.28 : 1.0)) : 0.0001;
    const now = this.ctx.currentTime;
    try {
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
      this.masterGain.gain.linearRampToValueAtTime(target, now + rampSec);
    } catch (_) {
      this.masterGain.gain.value = target;
    }
  }

  playTrack(trackId, sharedCtx = null) {
    const id = COMPILED_TRACKS[trackId] ? trackId : 'menu';
    if (this.currentTrackId === id && this.timerId && this.enabled) {
      this.applyTargetGain(0.2);
      return;
    }
    this.currentTrackId = id;
    if (!this.enabled) {
      this.pendingTrackId = id;
      return;
    }
    if (!this.ensureContext(sharedCtx)) {
      this.pendingTrackId = id;
      return;
    }
    if (this.ctx.state === 'suspended') {
      this.pendingTrackId = id;
      this.ctx.resume().then(() => {
        if (this.enabled && this.currentTrackId === id && !this.timerId) {
          this.startScheduler(id);
        }
      }).catch(() => {});
      return;
    }
    this.startScheduler(id);
  }

  startScheduler(trackId) {
    this.stopScheduler(false);
    this.currentTrackId = COMPILED_TRACKS[trackId] ? trackId : 'menu';
    this.stepIdx = 0;
    this.lastBassMidi = null;
    this.lastArpMidi = null;
    this.nextStepTime = this.ctx.currentTime + 0.06;
    this.applyTargetGain(0.35);
    this.applyDynamicFilter(0.2);

    this.timerId = setInterval(() => this.schedulerTick(), 50);
    this.schedulerTick();
  }

  stopScheduler(fadeOut = true) {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    if (fadeOut && this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      try {
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
        this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.2);
      } catch (_) {}
    }
  }

  schedulerTick() {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const tr = COMPILED_TRACKS[this.currentTrackId];
    if (!tr) return;

    // Smoothly glide live intensity toward target (faster rise for urgency, gentler release)
    const riseD = this.targetDanger > this.danger ? 0.24 : 0.12;
    const riseC = this.targetChase > this.chase ? 0.22 : 0.11;
    this.danger += (this.targetDanger - this.danger) * riseD;
    this.chase += (this.targetChase - this.chase) * riseC;
    if (Math.abs(this.danger - this.targetDanger) < 0.005) this.danger = this.targetDanger;
    if (Math.abs(this.chase - this.targetChase) < 0.005) this.chase = this.targetChase;

    this.applyDynamicFilter(0.08);

    // Subtle musical tempo surge (up to +14% for Snake danger, +16% for Mouse chase, capped at +20%)
    const tempoBoost = Math.min(0.20, this.danger * 0.14 + this.chase * 0.16);
    const effectiveBpm = tr.bpm * (1 + tempoBoost);
    const stepSec = 60.0 / (effectiveBpm * (tr.stepDiv || 2));
    const lookahead = 0.14;
    // Guard against tab-sleep catchup bursts
    if (this.nextStepTime < this.ctx.currentTime - 0.3) {
      this.nextStepTime = this.ctx.currentTime + 0.04;
    }

    while (this.nextStepTime < this.ctx.currentTime + lookahead) {
      this.scheduleStep(tr, this.stepIdx, this.nextStepTime, stepSec);
      this.nextStepTime += stepSec;
      this.stepIdx = (this.stepIdx + 1) % tr.length;
    }
  }

  scheduleStep(tr, idx, t, stepSec) {
    const danger = this.danger;
    const chase = this.chase;
    const stepDiv = tr.stepDiv || 2;
    const isQuarterBeat = (idx % stepDiv) === 0;
    if (isQuarterBeat) {
      this.beatCount++;
    }

    const lNote = tr.leadSteps[idx % tr.leadSteps.length];
    if (lNote) {
      const leadBoost = 1 + chase * 0.14 + danger * 0.08;
      this.playVoice(tr.leadInst, midiToFreq(lNote.midi), t, lNote.dur * stepSec, 0.30 * leadBoost);
    }

    const aNote = tr.arpSteps[idx % tr.arpSteps.length];
    if (aNote) {
      this.lastArpMidi = aNote.midi;
      this.playVoice(tr.arpInst, midiToFreq(aNote.midi), t, aNote.dur * stepSec, 0.14 * (1 + chase * 0.18));
      // Cat & Mouse pursuit: playful octave-higher sparkle counter-arp (always 100% in key!)
      if (chase > 0.36 && (idx % 2 === 0 || chase > 0.68)) {
        const sparkMidi = Math.min(96, aNote.midi + 12);
        const sparkAmp = (chase - 0.32) * 0.16;
        const sparkDelay = chase > 0.68 ? stepSec * 0.5 : 0;
        this.playVoice('celesta', midiToFreq(sparkMidi), t + sparkDelay, stepSec * 0.55, sparkAmp);
      }
    }

    const bNote = tr.bassSteps[idx % tr.bassSteps.length];
    if (bNote) {
      this.lastBassMidi = bNote.midi;
      this.playVoice(tr.bassInst, midiToFreq(bNote.midi), t, bNote.dur * stepSec, 0.22 * (1 + danger * 0.22));
    }

    // Snake dread: in-key pulsing sub-bass ostinato on off-beats when threat is close
    if (danger > 0.48 && this.lastBassMidi !== null && (idx % 2 === 1 || danger > 0.78)) {
      const pulseMidi = this.lastBassMidi <= 48 ? this.lastBassMidi : this.lastBassMidi - 12;
      const pulseAmp = (danger - 0.42) * 0.22;
      this.playVoice('synthLead', midiToFreq(pulseMidi), t, stepSec * 0.42, pulseAmp);
    }

    // Base track percussion
    const baseDrum = tr.drumSteps.length > 0 ? tr.drumSteps[idx % tr.drumSteps.length] : '.';
    if (baseDrum && baseDrum !== '.') {
      this.playDrum(baseDrum, t, 1 + Math.max(danger, chase) * 0.18);
    }

    // === DYNAMIC ADAPTIVE LAYERS ===
    // 1. Snake Heartbeat ("lub-dub") synced to the track's downbeats
    if (danger > 0.22 && (idx % 4 === 0 || (danger > 0.74 && idx % 2 === 0))) {
      const hbStrength = Math.min(1, (danger - 0.18) / 0.82);
      this.playHeartbeat(t, hbStrength, false);
      if (danger > 0.56) {
        // Second "dub" beat tightens slightly as snake gets closer
        const dubOffset = stepSec * (0.58 - danger * 0.14);
        this.playHeartbeat(t + dubOffset, hbStrength * 0.78, true);
      }
    }

    // 2. Snake Urgent Tension Percussion + Critical Shimmer
    if (danger > 0.40) {
      const hiStr = Math.min(1, (danger - 0.35) / 0.65);
      if (idx % 2 === 1 && baseDrum !== 'h') {
        this.playDrum('h', t, 0.75 + hiStr * 0.75);
      }
      if (danger > 0.68) {
        // Driving 16th hi-hat subdivisions between beats
        this.playDrum('h', t + stepSec * 0.5, 0.55 + hiStr * 0.65);
      }
      if (danger > 0.76 && idx % 4 === 2 && this.lastArpMidi !== null) {
        // Eerie high harmonic sting on off-beats when snake is 1-2 tiles away
        const stingFreq = midiToFreq(Math.min(96, this.lastArpMidi + 12));
        this.playTensionPing(stingFreq, t, stepSec * 0.6, (danger - 0.72) * 0.24);
      }
    }

    // 3. Cat & Mouse Energetic Pursuit Percussion
    if (chase > 0.34) {
      const chStr = Math.min(1, (chase - 0.30) / 0.70);
      if (idx % 2 === 1 && baseDrum !== 't' && baseDrum !== 's') {
        this.playDrum('t', t, 0.50 + chStr * 0.55);
      }
      if (chase > 0.66) {
        // Playful double-time chase shuffle on half-steps
        this.playDrum(idx % 4 === 3 ? 's' : 'h', t + stepSec * 0.5, 0.45 + chStr * 0.60);
      }
    }

    // 4. Musical Beat Telegraphing for Turnstile Doors & Shifting Waves
    if (isQuarterBeat && !this.ducked) {
      if (this.turnstileBeats > 0) {
        const mod = this.beatCount % this.turnstileBeats;
        const rem = mod === 0 ? 0 : (this.turnstileBeats - mod);
        if (rem === 2 && this.turnstileBeats >= 4) {
          this.playClockTick(t, false); // "Tick..."
        } else if (rem === 1) {
          this.playClockTick(t, true);  // "Tock!"
        }
      }
      if (this.shiftingBeats > 0) {
        const mod = this.beatCount % this.shiftingBeats;
        const rem = mod === 0 ? 0 : (this.shiftingBeats - mod);
        if (rem === 1) {
          const cueMidi = this.lastArpMidi !== null ? Math.min(96, this.lastArpMidi + 12) : 76;
          this.playTensionPing(midiToFreq(cueMidi), t, stepSec * 0.85, 0.12);
        }
      }
    }
  }

  playClockTick(t, isHigh = false) {
    const ctx = this.ctx;
    const out = this.filterNode;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    const f0 = isHigh ? 940 : 620;
    const f1 = isHigh ? 460 : 300;
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(f1, t + 0.048);
    const amp = isHigh ? 0.24 : 0.18;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(amp, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
    osc.connect(g);
    g.connect(out);
    osc.start(t);
    osc.stop(t + 0.06);
  }

  playVoice(inst, freq, t, durSec, amp) {
    const ctx = this.ctx;
    const out = this.filterNode;
    const d = Math.max(0.06, Math.min(2.6, durSec));

    const env = ctx.createGain();
    env.connect(out);

    const osc1 = ctx.createOscillator();
    let osc2 = null;
    let g2 = null;

    switch (inst) {
      case 'flute':
        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(freq, t);
        osc2 = ctx.createOscillator();
        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(freq * 2, t);
        g2 = ctx.createGain();
        g2.gain.setValueAtTime(0.16, t);
        osc2.connect(g2);
        g2.connect(env);
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(amp, t + 0.032);
        env.gain.setValueAtTime(amp * 0.85, t + Math.max(0.04, d * 0.72));
        env.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.06);
        break;

      case 'harp':
        osc1.type = 'triangle';
        osc1.frequency.setValueAtTime(freq, t);
        osc2 = ctx.createOscillator();
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(freq * 2, t);
        g2 = ctx.createGain();
        g2.gain.setValueAtTime(0.24, t);
        osc2.connect(g2);
        g2.connect(env);
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(amp * 1.05, t + 0.006);
        env.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(1.1, d + 0.32));
        break;

      case 'marimba':
        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(freq, t);
        osc2 = ctx.createOscillator();
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(freq * 4, t);
        g2 = ctx.createGain();
        g2.gain.setValueAtTime(0.18, t);
        g2.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
        osc2.connect(g2);
        g2.connect(env);
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(amp * 1.15, t + 0.005);
        env.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(0.45, d + 0.14));
        break;

      case 'celesta':
      case 'bell':
        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(freq, t);
        osc2 = ctx.createOscillator();
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(freq * (inst === 'bell' ? 2.004 : 3.0), t);
        g2 = ctx.createGain();
        g2.gain.setValueAtTime(inst === 'bell' ? 0.30 : 0.20, t);
        g2.gain.exponentialRampToValueAtTime(0.001, t + Math.min(0.9, d + 0.35));
        osc2.connect(g2);
        g2.connect(env);
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(amp * 0.95, t + 0.008);
        env.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(1.5, d + 0.55));
        break;

      case 'harpsichord':
        osc1.type = 'sawtooth';
        osc1.frequency.setValueAtTime(freq, t);
        osc2 = ctx.createOscillator();
        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(freq * 2, t);
        g2 = ctx.createGain();
        g2.gain.setValueAtTime(0.28, t);
        osc2.connect(g2);
        g2.connect(env);
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(amp * 0.72, t + 0.005);
        env.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(0.55, d + 0.10));
        break;

      case 'lute':
        osc1.type = 'triangle';
        osc1.frequency.setValueAtTime(freq, t);
        osc2 = ctx.createOscillator();
        osc2.type = 'sawtooth';
        osc2.frequency.setValueAtTime(freq, t);
        g2 = ctx.createGain();
        g2.gain.setValueAtTime(0.20, t);
        osc2.connect(g2);
        g2.connect(env);
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(amp * 0.95, t + 0.006);
        env.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(0.7, d + 0.16));
        break;

      case 'organ':
        osc1.type = 'triangle';
        osc1.frequency.setValueAtTime(freq, t);
        osc2 = ctx.createOscillator();
        osc2.type = 'sawtooth';
        osc2.frequency.setValueAtTime(freq * 2, t);
        g2 = ctx.createGain();
        g2.gain.setValueAtTime(0.18, t);
        osc2.connect(g2);
        g2.connect(env);
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(amp * 0.80, t + 0.022);
        env.gain.setValueAtTime(amp * 0.72, t + Math.max(0.04, d * 0.82));
        env.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.08);
        break;

      case 'piano':
        osc1.type = 'triangle';
        osc1.frequency.setValueAtTime(freq, t);
        osc2 = ctx.createOscillator();
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(freq * 2, t);
        g2 = ctx.createGain();
        g2.gain.setValueAtTime(0.22, t);
        g2.gain.exponentialRampToValueAtTime(0.001, t + Math.min(1.0, d + 0.35));
        osc2.connect(g2);
        g2.connect(env);
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(amp * 1.10, t + 0.010);
        env.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(1.8, d + 0.70));
        break;

      case 'chip':
        osc1.type = 'square';
        osc1.frequency.setValueAtTime(freq, t);
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(amp * 0.48, t + 0.006);
        env.gain.setValueAtTime(amp * 0.36, t + Math.max(0.02, d * 0.65));
        env.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.03);
        break;

      case 'synthLead':
        osc1.type = 'sawtooth';
        osc1.frequency.setValueAtTime(freq, t);
        osc2 = ctx.createOscillator();
        osc2.type = 'sawtooth';
        osc2.frequency.setValueAtTime(freq * 1.004, t);
        g2 = ctx.createGain();
        g2.gain.setValueAtTime(0.45, t);
        osc2.connect(g2);
        g2.connect(env);
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(amp * 0.56, t + 0.015);
        env.gain.setValueAtTime(amp * 0.46, t + Math.max(0.03, d * 0.75));
        env.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.06);
        break;

      case 'pad':
      default:
        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(freq, t);
        osc2 = ctx.createOscillator();
        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(freq * 1.003, t);
        g2 = ctx.createGain();
        g2.gain.setValueAtTime(0.35, t);
        osc2.connect(g2);
        g2.connect(env);
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(amp * 0.85, t + Math.min(0.18, d * 0.35));
        env.gain.setValueAtTime(amp * 0.75, t + Math.max(0.05, d * 0.80));
        env.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.25);
        break;
    }

    osc1.connect(env);
    const stopAt = t + d + 0.80;
    osc1.start(t);
    osc1.stop(stopAt);
    if (osc2) {
      osc2.start(t);
      osc2.stop(stopAt);
    }
  }

  playHeartbeat(t, strength = 0.5, isDub = false) {
    const ctx = this.ctx;
    const out = this.masterGain || this.filterNode;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    const startFreq = isDub ? 88 : 104;
    const endFreq = isDub ? 36 : 40;
    osc.frequency.setValueAtTime(startFreq, t);
    osc.frequency.exponentialRampToValueAtTime(endFreq, t + 0.11);

    const amp = Math.max(0.01, Math.min(0.45, 0.36 * strength));
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(amp, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);

    osc.connect(g);
    g.connect(out);
    osc.start(t);
    osc.stop(t + 0.16);
  }

  playTensionPing(freq, t, durSec, amp) {
    const ctx = this.ctx;
    const out = this.filterNode;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.985, t + Math.max(0.06, durSec));

    const safeAmp = Math.max(0.002, Math.min(0.14, amp));
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(safeAmp, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.08, durSec));

    osc.connect(g);
    g.connect(out);
    osc.start(t);
    osc.stop(t + Math.max(0.09, durSec) + 0.02);
  }

  playDrum(kind, t, gainScale = 1.0) {
    const ctx = this.ctx;
    const out = this.filterNode;
    const sc = Math.max(0.2, Math.min(1.8, gainScale));

    if (kind === 'k') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(125, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.09);
      g.gain.setValueAtTime(0.28 * sc, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.12);
    } else if (kind === 's' && this.noiseBuf) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1800;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.14 * sc, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);
      src.connect(bp);
      bp.connect(g);
      g.connect(out);
      src.start(t);
      src.stop(t + 0.09);
    } else if (kind === 'h' && this.noiseBuf) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 5500;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.055 * sc, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.032);
      src.connect(hp);
      hp.connect(g);
      g.connect(out);
      src.start(t);
      src.stop(t + 0.04);
    } else if (kind === 't') {
      // Crisp steampunk gear / woodblock tick-tock / tabla tap
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(760, t);
      osc.frequency.exponentialRampToValueAtTime(340, t + 0.035);
      g.gain.setValueAtTime(0.12 * sc, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.05);
    }
  }
}

export const music = new MusicEngine();
