#include "audio.hpp"
#include <algorithm>
#include <cmath>
#include <cstring>
#include <sstream>
#include <string>

namespace {
constexpr float kTwoPi = 6.28318530718f;
constexpr float kInvTwoPi = 1.0f / kTwoPi;
float kSinLut[256];
float kMidiFreqLut[128];
bool kLutsInit = false;

void initLuts() {
    if (kLutsInit) return;
    for (int i = 0; i < 256; ++i) {
        kSinLut[i] = std::sin(static_cast<float>(i) * (kTwoPi / 256.0f));
    }
    for (int m = 0; m < 128; ++m) {
        kMidiFreqLut[m] = 440.0f * std::pow(2.0f, static_cast<float>(m - 69) / 12.0f);
    }
    kLutsInit = true;
}

inline float fastSin(float phase) {
    uint8_t idx = static_cast<uint8_t>(phase * (256.0f * kInvTwoPi));
    return kSinLut[idx];
}

inline float fastTri(float phase) {
    float norm = phase * kInvTwoPi;
    return 4.0f * std::fabs(norm - 0.5f) - 1.0f;
}

inline float fastSaw(float phase) {
    return (phase * kInvTwoPi) * 2.0f - 1.0f;
}

inline float fastSquare(float phase) {
    return (phase < kTwoPi * 0.5f) ? 0.72f : -0.72f;
}

inline float wrapPhase(float p) {
    if (p >= kTwoPi) {
        p -= kTwoPi;
        if (p >= kTwoPi) p = std::fmod(p, kTwoPi);
    }
    return p;
}

int parseMidiToken(const std::string& tok) {
    if (tok.empty() || tok == "." || tok == "-") return -1;
    char noteCh = tok[0];
    int semi = 0;
    switch (noteCh) {
        case 'C': case 'c': semi = 0; break;
        case 'D': case 'd': semi = 2; break;
        case 'E': case 'e': semi = 4; break;
        case 'F': case 'f': semi = 5; break;
        case 'G': case 'g': semi = 7; break;
        case 'A': case 'a': semi = 9; break;
        case 'B': case 'b': semi = 11; break;
        default: return -1;
    }
    size_t idx = 1;
    if (idx < tok.size() && (tok[idx] == '#' || tok[idx] == 'b')) {
        if (tok[idx] == '#') semi += 1;
        else semi -= 1;
        ++idx;
    }
    if (idx >= tok.size()) return -1;
    int oct = std::stoi(tok.substr(idx));
    int midi = (oct + 1) * 12 + semi;
    return std::clamp(midi, 0, 127);
}

struct TrackDef {
    const char* label;
    int reqWorld;
    float bpm;
    int stepDiv;
    float gain;
    int leadInst;
    int arpInst;
    int bassInst;
    const char* lead;
    const char* arp;
    const char* bass;
    const char* drums;
};

// InstType enum indices:
// 0=Flute, 1=Harp, 2=Marimba, 3=Celesta, 4=Bell, 5=Harpsichord,
// 6=Lute, 7=Organ, 8=Piano, 9=Chip, 10=SynthLead, 11=Pad
const TrackDef kTrackDefs[MUSIC_TRACK_COUNT] = {
    // 0: Custom Workshop default
    {
        "Workshop Studio", 0, 104.0f, 2, 0.88f, 2, 3, 1,
        "F4 A4 C5 . | D5 C5 A4 . | G4 Bb4 D5 C5 | A4 - . . | Bb4 D5 F5 . | E5 C5 G4 . | A4 C5 G4 E4 | F4 - - .",
        "F4 C5 A4 C5 | D4 A4 F4 A4 | G4 D5 Bb4 D5 | C4 G4 E4 G4 | Bb4 F5 D5 F5 | C5 G5 E5 C5 | F4 C5 G4 E4 | F4 A4 C5 A4",
        "F2 - C3 . | D3 - A2 . | G2 - D3 . | C3 - G2 . | Bb2 - F3 . | C3 - G2 . | F2 . C3 . | F2 - - .",
        "k...h.t.k..h.t..k...h.t.k..hs..."
    },
    // 1: Main Menu / Title
    {
        "Sky Citadel (Title)", 0, 108.0f, 2, 0.92f, 0, 1, 11,
        "G4 - C5 E5 | G5 - - E5 | F5 - E5 D5 | E5 - - . | A4 - D5 F5 | G5 - F5 E5 | D5 - C5 B4 | C5 - - .",
        "C4 E4 G4 C5 | E4 G4 C5 G4 | F4 A4 C5 A4 | E4 G4 C5 G4 | D4 F4 A4 D5 | G4 B4 D5 B4 | G4 B4 D5 G4 | C4 E4 G4 C5",
        "C3 - - - | E3 - - - | F3 - - - | C3 - - - | D3 - - - | G3 - - - | G2 - - - | C3 - - -",
        "k...h...k..hh...k...h...k..hh..."
    },
    // 2: Story World Map
    {
        "Explorer Atlas (Map)", 0, 116.0f, 2, 0.90f, 2, 1, 6,
        "G4 B4 D5 G5 | F#5 D5 B4 . | C5 E5 G5 E5 | D5 - - . | E5 G5 B5 G5 | F#5 D5 A4 . | B4 D5 A4 F#4 | G4 - - .",
        "G3 B3 D4 G4 | D4 F#4 A4 D4 | C4 E4 G4 C4 | G3 B3 D4 G3 | E4 G4 B4 E4 | D4 F#4 A4 D4 | C4 E4 D4 F#4 | G3 B3 D4 B3",
        "G2 . G2 . | D3 . D3 . | C3 . C3 . | G2 . D3 . | E3 . E3 . | D3 . D3 . | C3 . D3 . | G2 - - .",
        "k.h.s.h.k.h.s.hhk.h.s.h.k.h.s.h."
    },
    // 3: W1 Magic Forest
    {
        "W1 Magic Forest", 1, 118.0f, 2, 0.90f, 0, 2, 6,
        "G4 A4 B4 D5 | E5 D5 B4 . | C5 B4 A4 G4 | A4 - - . | B4 D5 G5 F#5 | E5 D5 B4 G4 | A4 C5 B4 A4 | G4 - - .",
        "G3 D4 B3 D4 | E3 B3 G3 B3 | C4 G4 E4 G4 | D4 A4 F#4 A4 | G3 D4 B3 D4 | E3 B3 G3 B3 | C4 E4 D4 F#4 | G3 B3 D4 B3",
        "G2 - D3 . | E2 - B2 . | C3 - G2 . | D3 - A2 . | G2 - D3 . | E2 - B2 . | C3 . D3 . | G2 - - .",
        "k..hs..hk..hs.h.k..hs..hk.h.s.h."
    },
    // 4: W2 Honeycomb Meadow (6/8 jig)
    {
        "W2 Honeycomb Meadow", 2, 124.0f, 2, 0.88f, 5, 3, 6,
        "D5 F#5 A5 G5 F#5 E5 | F#5 D5 A4 D5 . . | G5 B5 A5 G5 F#5 E5 | E5 - . A4 . . | D5 F#5 A5 B5 A5 G5 | F#5 E5 D5 E5 F#5 G5 | A5 F#5 D5 E5 C#5 A4 | D5 - - - . .",
        "D4 A4 F#4 D4 A4 F#4 | D4 A4 F#4 D4 A4 F#4 | G4 D5 B4 G4 D5 B4 | A4 E5 C#5 A4 E5 C#5 | D4 A4 F#4 G4 D5 B4 | D4 A4 F#4 E4 B4 G4 | A4 E5 C#5 A4 G4 E4 | D4 F#4 A4 D5 . .",
        "D3 . . A2 . . | D3 . . A2 . . | G2 . . D3 . . | A2 . . E3 . . | D3 . . G2 . . | D3 . . E3 . . | A2 . . A2 . . | D3 - - . . .",
        "k.ht.hk.ht.hk.ht.hk.ht.hk.ht.hk.ht.hk.ht.hk.hs.."
    },
    // 5: W3 Starlight Ring
    {
        "W3 Starlight Ring", 3, 98.0f, 2, 0.90f, 3, 1, 11,
        "A4 - C#5 E5 | A5 - G#5 E5 | F#5 - E5 C#5 | B4 - - . | D5 - F#5 A5 | G#5 - E5 B4 | C#5 - B4 G#4 | A4 - - .",
        "A4 E5 C#5 E5 | A4 E5 B4 E5 | F#4 C#5 A4 C#5 | E4 B4 G#4 B4 | D4 A4 F#4 A4 | E4 B4 G#4 B4 | D4 F#4 E4 G#4 | A4 C#5 E5 A5",
        "A2 - - - | A2 - G#2 - | F#2 - - - | E2 - - - | D2 - - - | E2 - - - | D2 - E2 - | A2 - - -",
        "k...h...t...h...k...h...t...h..."
    },
    // 6: W4 Starlight Harvest
    {
        "W4 Starlight Harvest", 4, 132.0f, 2, 0.86f, 9, 3, 9,
        "C5 E5 G5 C6 | B5 G5 E5 . | F5 A5 G5 F5 | E5 C5 G4 . | A4 C5 F5 A5 | G5 E5 C5 E5 | D5 F5 B4 D5 | C5 - - .",
        "C4 G4 E4 G4 | C4 G4 E4 G4 | F4 C5 A4 C5 | C4 G4 E4 G4 | F4 A4 C5 A4 | E4 G4 C5 G4 | G4 B4 D5 B4 | C4 E4 G4 C5",
        "C3 . G2 . | C3 . E3 . | F3 . C3 . | C3 . G2 . | F2 . A2 . | C3 . G2 . | G2 . B2 . | C3 . G2 .",
        "k.h.s.h.k.hhs.h.k.h.s.h.k.h.s.hh"
    },
    // 7: W5 Winding Bridges
    {
        "W5 Winding Bridges", 5, 118.0f, 2, 0.90f, 6, 0, 6,
        "F4 - A4 C5 | F5 - E5 D5 | C5 A4 Bb4 G4 | A4 - . . | Bb4 - D5 F5 | E5 C5 A4 F4 | G4 Bb4 A4 G4 | F4 - - .",
        "F4 C5 A4 C5 | D4 A4 F4 A4 | Bb3 F4 D4 F4 | C4 G4 E4 G4 | Bb3 F4 D4 F4 | A3 F4 C4 F4 | G3 D4 C4 E4 | F3 C4 A3 C4",
        "F2 - C3 . | D3 - A2 . | Bb2 - F2 . | C3 - G2 . | Bb2 - F2 . | A2 - F2 . | G2 . C3 . | F2 - - .",
        "k..ks.h.k..ks.h.k..ks.h.k.h.s.s."
    },
    // 8: W6 Lantern Mist
    {
        "W6 Lantern Mist", 6, 86.0f, 2, 0.90f, 3, 4, 11,
        "D5 - F5 A5 | G5 - F5 E5 | F5 - D5 A4 | C5 - . . | Bb4 - D5 F5 | E5 - C#5 A4 | D5 - A4 F4 | D4 - - .",
        "D4 A4 F4 . | C4 G4 E4 . | Bb3 F4 D4 . | A3 E4 C4 . | Bb3 F4 D4 . | A3 E4 C#4 . | D4 A4 F4 . | D4 F4 A4 .",
        "D2 - - - | C2 - - - | Bb1 - - - | A1 - - - | Bb1 - - - | A1 - - - | D2 - - - | D2 - - -",
        "k.......t.......k.......t...h..."
    },
    // 9: W7 Swirling Canvas (3/4 waltz)
    {
        "W7 Swirling Canvas", 7, 116.0f, 2, 0.90f, 0, 1, 1,
        "Eb5 - G5 Bb5 - G5 | Ab5 - G5 F5 - . | G5 - Bb5 Eb6 - Bb5 | Bb5 - - . . . | C6 - Bb5 Ab5 - G5 | F5 - G5 Ab5 - F5 | G5 - Eb5 F5 - D5 | Eb5 - - - . .",
        "Eb4 G4 Bb4 G4 Bb4 G4 | Ab4 C5 Eb5 C5 Eb5 C5 | Eb4 G4 Bb4 G4 Bb4 G4 | Bb3 D4 F4 D4 F4 D4 | C4 Eb4 Ab4 Eb4 Ab4 Eb4 | F4 Ab4 C5 Ab4 C5 Ab4 | Eb4 G4 Bb4 D4 F4 Bb4 | Eb4 G4 Bb4 Eb5 . .",
        "Eb3 . . Eb3 . . | Ab2 . . Ab2 . . | Eb3 . . Eb3 . . | Bb2 . . Bb2 . . | Ab2 . . Ab2 . . | F2 . . F2 . . | Bb2 . . Bb2 . . | Eb3 - - . . .",
        "k..h.hk..h.hk..h.hk..h.hk..h.hk..h.hk..h.hk..h.."
    },
    // 10: W8 Shifting Tides
    {
        "W8 Shifting Tides", 8, 112.0f, 2, 0.88f, 2, 1, 11,
        "E5 G5 B5 A5 | G5 E5 D5 . | C5 E5 G5 F#5 | E5 B4 - . | A4 C5 E5 G5 | F#5 D5 B4 . | G4 B4 F#5 D5 | E5 - - .",
        "E4 B4 G4 B4 | D4 A4 F#4 A4 | C4 G4 E4 G4 | B3 F#4 D4 F#4 | A3 E4 C4 E4 | B3 F#4 D4 F#4 | C4 G4 B3 F#4 | E4 G4 B4 G4",
        "E2 - B2 . | D2 - A2 . | C2 - G2 . | B1 - F#2 . | A1 - E2 . | B1 - F#2 . | C2 . B1 . | E2 - - .",
        "k..hh.s.k.h.h.s.k..hh.s.k.hhs.h."
    },
    // 11: W9 Clockwork Vault (Steampunk)
    {
        "W9 Clockwork Vault", 9, 122.0f, 2, 0.88f, 5, 5, 7,
        "C5 Eb5 G5 F#5 | G5 Eb5 C5 . | Ab4 C5 Eb5 D5 | B4 G4 - . | C5 G5 F5 Eb5 | D5 F5 Ab5 G5 | F5 Eb5 D5 B4 | C5 - - .",
        "C4 G4 Eb4 G4 | C4 G4 Eb4 G4 | Ab3 Eb4 C4 Eb4 | G3 D4 B3 D4 | C4 G4 Eb4 G4 | F3 C4 Ab3 C4 | G3 D4 B3 D4 | C4 Eb4 G4 C5",
        "C2 . G2 . | C2 . Eb2 . | Ab1 . Eb2 . | G1 . D2 . | C2 . G2 . | F1 . C2 . | G1 . B1 . | C2 - - .",
        "k.t.s.t.k.t.s.ttk.t.s.t.k.tts.t."
    },
    // 12: W10 Conveyor Citadel
    {
        "W10 Conveyor Citadel", 10, 128.0f, 2, 0.86f, 9, 2, 9,
        "A4 C5 E5 A5 | G5 E5 D5 C5 | D5 F5 A5 G5 | E5 - - . | A4 E5 G5 E5 | F5 D5 C5 B4 | C5 E5 B4 G#4 | A4 - - .",
        "A3 E4 C4 E4 | G3 D4 B3 D4 | F3 C4 A3 C4 | E3 B3 G#3 B3 | A3 E4 C4 E4 | D3 A3 F3 A3 | E3 B3 G#3 B3 | A3 C4 E4 A4",
        "A2 . A2 E2 | G2 . G2 D2 | F2 . F2 C2 | E2 . E2 B1 | A2 . A2 E2 | D2 . D2 A1 | E2 . G#2 . | A2 . E2 .",
        "k.h.s.hk.kh.s.h.k.h.s.hk.kh.s.tt"
    },
    // 13: W11 Cat & Mouse Chase
    {
        "W11 Cat & Mouse", 11, 138.0f, 2, 0.88f, 2, 5, 6,
        "G4 Bb4 C5 C#5 | D5 Bb4 G4 . | C5 Eb5 D5 C5 | D5 - . . | G5 F5 Eb5 D5 | C5 Bb4 A4 F#4 | G4 Bb4 D5 F#5 | G5 - . .",
        "G3 D4 Bb3 D4 | G3 D4 Bb3 D4 | C4 G4 Eb4 G4 | D4 A4 F#4 A4 | G3 D4 Bb3 D4 | C4 Eb4 A3 F#4 | G3 D4 D4 F#4 | G3 Bb3 D4 G4",
        "G2 . D3 . | G2 . Bb2 . | C3 . G2 . | D3 . A2 . | G2 . F2 . | Eb2 . D2 . | G2 . D2 . | G2 - . .",
        "k.h.s.hkk.h.s.h.k.h.s.hkk.hhs.s."
    },
    // 14: W12 Serpent Sanctum (Desert Phrygian Dominant)
    {
        "W12 Serpent Sanctum", 12, 118.0f, 2, 0.88f, 0, 6, 11,
        "D5 Eb5 F#5 G5 | A5 G5 F#5 Eb5 | D5 - Eb5 C5 | D5 - . . | A5 Bb5 A5 G5 | F#5 G5 F#5 Eb5 | D5 F#5 Eb5 C5 | D5 - - .",
        "D4 A4 F#4 A4 | Eb4 Bb4 G4 Bb4 | D4 A4 C4 G4 | D4 F#4 A4 F#4 | D4 A4 F#4 A4 | Eb4 Bb4 G4 Bb4 | C4 G4 Eb4 G4 | D4 F#4 A4 D5",
        "D2 - A2 . | Eb2 - Bb2 . | D2 - C2 . | D2 - A1 . | D2 - A2 . | Eb2 - G2 . | C2 - Eb2 . | D2 - - .",
        "k.t.t.k.t.k.t.t.k.t.t.k.t.k.ts.."
    },
    // 15: W13 Slither Spire
    {
        "W13 Slither Spire", 13, 126.0f, 2, 0.86f, 10, 9, 9,
        "F#4 A4 C#5 F#5 | E5 C#5 B4 A4 | B4 D5 F#5 E5 | C#5 - . . | F#5 E5 D5 C#5 | B4 A4 G#4 F#4 | G#4 B4 C#5 E#5 | F#5 - - .",
        "F#3 C#4 A3 C#4 | E3 B3 G#3 B3 | D3 A3 F#3 A3 | C#3 G#3 E#3 G#3 | F#3 C#4 A3 C#4 | B2 F#3 D3 F#3 | C#3 G#3 E#3 G#3 | F#3 A3 C#4 F#4",
        "F#2 . F#2 . | E2 . E2 . | D2 . D2 . | C#2 . C#2 . | F#2 . A2 . | B1 . D2 . | C#2 . E#2 . | F#2 - . .",
        "k.hh.sh.k.hh.sh.k.hh.sh.k.hhs.sh"
    },
    // 16: W14 Shadow Harvest
    {
        "W14 Shadow Harvest", 14, 96.0f, 2, 0.90f, 7, 4, 7,
        "B4 - D5 F#5 | G5 - F#5 D5 | E5 - C#5 A#4 | B4 - - . | D5 - F#5 B5 | A5 - G5 F#5 | E5 - D5 C#5 | B4 - - .",
        "B3 F#4 D4 . | G3 D4 B3 . | F#3 C#4 A#3 . | B3 D4 F#4 . | B3 F#4 D4 . | G3 D4 B3 . | E3 B3 F#3 C#4 | B3 D4 F#4 .",
        "B1 - - - | G1 - - - | F#1 - - - | B1 - - - | B1 - - - | G1 - - - | E1 - F#1 - | B1 - - -",
        "k...h...s...h...k...h...s...h..."
    },
    // 17: W15 Clockwork Drift (3/4 steampunk waltz)
    {
        "W15 Clockwork Drift", 15, 122.0f, 2, 0.88f, 5, 3, 7,
        "G4 - Bb4 D5 - G5 | F#5 - D5 A4 - . | Eb5 - D5 C5 - Bb4 | A4 - - . . . | G5 - F#5 G5 - D5 | Eb5 - C5 Bb4 - A4 | G4 - Bb4 A4 - F#4 | G4 - - - . .",
        "G3 D4 Bb3 G3 D4 Bb3 | D4 A4 F#4 D4 A4 F#4 | Eb4 Bb4 G4 C4 G4 Eb4 | D4 A4 F#4 D4 A4 F#4 | G3 D4 Bb3 G3 D4 Bb3 | C4 G4 Eb4 C4 G4 Eb4 | G3 D4 Bb3 D4 A4 F#4 | G3 Bb3 D4 G4 . .",
        "G2 . . G2 . . | D2 . . D2 . . | Eb2 . . C2 . . | D2 . . D2 . . | G2 . . G2 . . | C2 . . C2 . . | D2 . . D2 . . | G2 - - . . .",
        "k.tt.tk.tt.tk.tt.tk.tt.tk.tt.tk.tt.tk.tt.tk.ts.."
    },
    // 18: W16 Cryptex Chase
    {
        "W16 Cryptex Chase", 16, 134.0f, 2, 0.86f, 10, 5, 9,
        "E4 G4 B4 Bb4 | A4 G4 E4 . | E4 G4 B4 D5 | C#5 B4 - . | E5 D5 C5 B4 | A4 G4 F#4 D#4 | E4 G4 B4 F#4 | E4 - - .",
        "E3 B3 G3 B3 | E3 B3 G3 B3 | A3 E4 C4 E4 | B3 F#4 D#4 F#4 | E3 B3 G3 B3 | C4 G4 A3 E4 | B3 F#4 D#4 F#4 | E3 G3 B3 E4",
        "E2 . G2 . | B2 . Bb2 . | A2 . G2 . | F#2 . B1 . | E2 . G2 . | A2 . C3 . | B2 . D#2 . | E2 - . .",
        "k.h.s.h.kkh.s.h.k.h.s.h.kkh.s.s."
    },
    // 19: W17 Viper's Hunt
    {
        "W17 Viper's Hunt", 17, 144.0f, 2, 0.85f, 10, 9, 10,
        "C#5 E5 G#5 C#6 | B5 G#5 F#5 E5 | F#5 A5 G#5 F#5 | G#5 - - . | C#6 B5 A5 G#5 | F#5 E5 D#5 C#5 | D#5 F#5 G#5 B#4 | C#5 - - .",
        "C#4 G#4 E4 G#4 | B3 F#4 D#4 F#4 | A3 E4 C#4 E4 | G#3 D#4 B#3 D#4 | C#4 G#4 E4 G#4 | F#3 C#4 A3 C#4 | G#3 D#4 B#3 D#4 | C#4 E4 G#4 C#5",
        "C#2 C#2 G#2 C#2 | B1 B1 F#2 B1 | A1 A1 E2 A1 | G#1 G#1 D#2 G#1 | C#2 C#2 G#2 C#2 | F#1 F#1 C#2 F#1 | G#1 G#1 B#1 G#1 | C#2 - . .",
        "k.hhs.h.kkhhs.h.k.hhs.h.kkhhs.ss"
    },
    // 20: W18 Living Eclipse
    {
        "W18 Living Eclipse", 18, 106.0f, 2, 0.88f, 4, 3, 11,
        "Bb4 - Db5 F5 | Gb5 - F5 Db5 | Eb5 - C5 A4 | Bb4 - - . | F5 - Gb5 Ab5 | Gb5 - F5 Eb5 | Db5 - C5 A4 | Bb4 - - .",
        "Bb3 F4 Db4 F4 | Gb3 Db4 Bb3 Db4 | Eb3 Bb3 Gb3 Bb3 | F3 C4 A3 C4 | Bb3 F4 Db4 F4 | Gb3 Db4 Eb3 Bb3 | F3 C4 A3 C4 | Bb3 Db4 F4 Db4",
        "Bb1 - - - | Gb1 - - - | Eb1 - - - | F1 - - - | Bb1 - - - | Gb1 - Eb1 - | F1 - - - | Bb1 - - -",
        "k..h..s.k..h..s.k..h..s.k.hh.s.."
    },
    // 21: W19 Nightmare Labyrinth
    {
        "W19 Nightmare Lab.", 19, 148.0f, 2, 0.85f, 7, 5, 10,
        "D5 F5 A5 Bb5 | A5 G5 F5 E5 | F5 A5 G5 F5 | E5 C#5 A4 . | D5 A5 C6 Bb5 | A5 G5 F5 D5 | E5 G5 F5 C#5 | D5 - - .",
        "D4 A4 F4 A4 | Bb3 F4 D4 F4 | G3 D4 Bb3 D4 | A3 E4 C#4 E4 | D4 A4 F4 A4 | G3 D4 Bb3 D4 | A3 E4 C#4 E4 | D4 F4 A4 D5",
        "D2 D2 A2 D2 | Bb1 Bb1 F2 Bb1 | G1 G1 D2 G1 | A1 A1 E2 A1 | D2 D2 A2 D2 | G1 G1 D2 G1 | A1 A1 C#2 A1 | D2 - . .",
        "k.hks.h.kkhks.h.k.hks.h.kkhks.ss"
    },
    // 22: W20 Apex Pantheon
    {
        "W20 Apex Pantheon", 20, 132.0f, 2, 0.90f, 7, 10, 7,
        "C5 - G5 F5 | Eb5 D5 C5 Bb4 | Ab4 - C5 Eb5 | G5 - - . | Eb5 - G5 Bb5 | C6 - Bb5 G5 | Ab5 G5 F5 D5 | C5 - - .",
        "C4 G4 Eb4 G4 | Bb3 F4 D4 F4 | Ab3 Eb4 C4 Eb4 | G3 D4 B3 D4 | Eb4 Bb4 G4 Bb4 | C4 G4 Eb4 G4 | F4 C5 G4 D5 | C4 Eb4 G4 C5",
        "C2 - G2 . | Bb1 - F2 . | Ab1 - Eb2 . | G1 - D2 . | Eb2 - Bb2 . | C2 - G2 . | F1 . G1 . | C2 - - .",
        "k.h.s.hkk.h.s.h.k.h.s.hkk.hhs.ss"
    },
    // 23: W21 The Invisible Paths (Souls-like haunting piano)
    {
        "W21 Invisible Paths", 21, 74.0f, 2, 0.92f, 8, 4, 11,
        "A4 - . E5 | F5 - E5 . | D5 - . C5 | B4 - . . | A4 - . C5 | E5 - G#5 . | A5 - E5 . | A4 - - .",
        "A3 . E4 . | F3 . C4 . | D3 . A3 . | E3 . B3 . | A3 . E4 . | E3 . G#3 . | F3 . E3 . | A3 . . .",
        "A1 - - - | F1 - - - | D1 - - - | E1 - - - | A1 - - - | E1 - - - | F1 - E1 - | A1 - - -",
        "................t..............."
    }
};

} // namespace

const char* musicTrackLabel(int trackId) {
    if (trackId < 0 || trackId >= MUSIC_TRACK_COUNT) return kTrackDefs[0].label;
    return kTrackDefs[trackId].label;
}

int musicTrackRequiredWorld(int trackId) {
    if (trackId < 0 || trackId >= MUSIC_TRACK_COUNT) return 0;
    return kTrackDefs[trackId].reqWorld;
}

SoundEngine::~SoundEngine() {
    shutdown();
}

void SoundEngine::compileAllTracks() {
    tracks_.clear();
    tracks_.resize(MUSIC_TRACK_COUNT);

    auto parseNotes = [](const char* pattern) {
        std::vector<std::string> tokens;
        std::string s(pattern ? pattern : "");
        for (char& c : s) if (c == '|') c = ' ';
        std::istringstream iss(s);
        std::string tok;
        while (iss >> tok) tokens.push_back(tok);

        std::vector<NoteStep> out(tokens.size());
        for (size_t i = 0; i < tokens.size(); ++i) {
            if (tokens[i] == "." || tokens[i] == "-") continue;
            int midi = parseMidiToken(tokens[i]);
            if (midi < 0) continue;
            uint8_t dur = 1;
            while (i + dur < tokens.size() && tokens[i + dur] == "-" && dur < 16) {
                ++dur;
            }
            out[i] = {static_cast<int8_t>(midi), dur};
        }
        return out;
    };

    auto parseDrums = [](const char* pattern) {
        std::vector<char> out;
        if (!pattern) return out;
        for (const char* p = pattern; *p; ++p) {
            if (*p != '|' && *p != ' ' && *p != '\t') out.push_back(*p);
        }
        return out;
    };

    for (int i = 0; i < MUSIC_TRACK_COUNT; ++i) {
        const auto& def = kTrackDefs[i];
        CompiledTrack ct;
        ct.bpm = def.bpm;
        ct.stepDiv = def.stepDiv;
        ct.gain = def.gain;
        ct.leadInst = static_cast<InstType>(def.leadInst);
        ct.arpInst  = static_cast<InstType>(def.arpInst);
        ct.bassInst = static_cast<InstType>(def.bassInst);
        ct.lead = parseNotes(def.lead);
        ct.arp  = parseNotes(def.arp);
        ct.bass = parseNotes(def.bass);
        ct.drums = parseDrums(def.drums);
        ct.length = std::max<int>({16, static_cast<int>(ct.lead.size()),
                                   static_cast<int>(ct.arp.size()),
                                   static_cast<int>(ct.bass.size())});
        tracks_[i] = std::move(ct);
    }
}

bool SoundEngine::init() {
    if (devId_ != 0) return true;
    initLuts();
    compileAllTracks();
    std::memset(delayBuf_, 0, sizeof(delayBuf_));

    SDL_AudioSpec want{}, have{};
    want.freq = 22050;
    want.format = AUDIO_S16SYS;
    want.channels = 1;
    want.samples = 512;
    want.callback = &SoundEngine::audioCallback;
    want.userdata = this;

    devId_ = SDL_OpenAudioDevice(nullptr, 0, &want, &have, 0);
    if (devId_ == 0) {
        return false;
    }
    sampleRate_ = have.freq > 0 ? have.freq : 22050;
    SDL_PauseAudioDevice(devId_, 0);
    return true;
}

void SoundEngine::shutdown() {
    if (devId_ != 0) {
        SDL_CloseAudioDevice(devId_);
        devId_ = 0;
    }
    sfxCount_ = 0;
    for (auto& mv : musicVoices_) mv.active = false;
}

void SoundEngine::setMusicMuted(bool m) {
    if (devId_ == 0) {
        musicMuted_ = m;
        return;
    }
    SDL_LockAudioDevice(devId_);
    musicMuted_ = m;
    if (m) {
        musicGainTarget_ = 0.0f;
    } else {
        const float trGain = (currentTrackId_ >= 0 && currentTrackId_ < static_cast<int>(tracks_.size()))
            ? tracks_[currentTrackId_].gain : 0.9f;
        musicGainTarget_ = 0.25f * trGain * (musicDucked_ ? 0.28f : 1.0f);
    }
    SDL_UnlockAudioDevice(devId_);
}

void SoundEngine::playTrack(int trackId) {
    int id = (trackId >= 0 && trackId < MUSIC_TRACK_COUNT) ? trackId : MUSIC_TRACK_MENU;
    if (devId_ == 0) {
        currentTrackId_ = id;
        return;
    }
    SDL_LockAudioDevice(devId_);
    if (currentTrackId_ != id) {
        currentTrackId_ = id;
        stepIdx_ = 0;
        stepAccumSec_ = 0.0f;
        lastBassMidi_ = -1;
        lastArpMidi_ = -1;
        for (auto& mv : musicVoices_) mv.active = false;
        musicGainCur_ *= 0.25f; // gentle crossfade-in on new track
    }
    const float trGain = (id < static_cast<int>(tracks_.size())) ? tracks_[id].gain : 0.9f;
    musicGainTarget_ = musicMuted_ ? 0.0f : (0.25f * trGain * (musicDucked_ ? 0.28f : 1.0f));
    SDL_UnlockAudioDevice(devId_);
}

void SoundEngine::setMusicDucked(bool ducked) {
    if (devId_ == 0) {
        musicDucked_ = ducked;
        return;
    }
    SDL_LockAudioDevice(devId_);
    musicDucked_ = ducked;
    const float trGain = (currentTrackId_ >= 0 && currentTrackId_ < static_cast<int>(tracks_.size()))
        ? tracks_[currentTrackId_].gain : 0.9f;
    musicGainTarget_ = musicMuted_ ? 0.0f : (0.25f * trGain * (musicDucked_ ? 0.28f : 1.0f));
    SDL_UnlockAudioDevice(devId_);
}

void SoundEngine::setMusicIntensity(float danger, float chase) {
    float d = std::clamp(danger, 0.0f, 1.0f);
    float c = std::clamp(chase, 0.0f, 1.0f);
    if (devId_ == 0) {
        targetDanger_ = d;
        targetChase_ = c;
        return;
    }
    SDL_LockAudioDevice(devId_);
    targetDanger_ = d;
    targetChase_ = c;
    SDL_UnlockAudioDevice(devId_);
}

void SoundEngine::resetMusicIntensity(bool immediate) {
    if (devId_ == 0) {
        targetDanger_ = targetChase_ = 0.0f;
        if (immediate) danger_ = chase_ = 0.0f;
        return;
    }
    SDL_LockAudioDevice(devId_);
    targetDanger_ = 0.0f;
    targetChase_ = 0.0f;
    if (immediate) {
        danger_ = 0.0f;
        chase_ = 0.0f;
    }
    SDL_UnlockAudioDevice(devId_);
}

void SoundEngine::setRhythmCues(int turnstileBeats, int shiftingBeats) {
    int tb = std::max(0, turnstileBeats);
    int sb = std::max(0, shiftingBeats);
    if (devId_ == 0) {
        turnstileBeats_ = tb;
        shiftingBeats_ = sb;
        return;
    }
    SDL_LockAudioDevice(devId_);
    turnstileBeats_ = tb;
    shiftingBeats_ = sb;
    SDL_UnlockAudioDevice(devId_);
}

uint32_t SoundEngine::getBeatCount() const {
    return beatCount_;
}

void SoundEngine::addSfx(const SfxVoice& v) {
    if (devId_ == 0 || muted_) return;
    SDL_LockAudioDevice(devId_);
    if (sfxCount_ < MAX_SFX_VOICES) {
        sfxVoices_[sfxCount_++] = v;
    }
    SDL_UnlockAudioDevice(devId_);
}

void SoundEngine::spawnMusicVoice(const MusicVoice& v) {
    // Reuse inactive slot, or steal oldest voice if full
    int slot = -1;
    float maxElapsed = -1.0f;
    int oldestSlot = 0;
    for (int i = 0; i < MAX_MUSIC_VOICES; ++i) {
        if (!musicVoices_[i].active) {
            slot = i;
            break;
        }
        if (musicVoices_[i].elapsed > maxElapsed) {
            maxElapsed = musicVoices_[i].elapsed;
            oldestSlot = i;
        }
    }
    if (slot < 0) slot = oldestSlot;
    musicVoices_[slot] = v;
    musicVoices_[slot].active = true;
}

void SoundEngine::spawnInstrument(InstType inst, float freq, float durSec, float amp, float delaySec) {
    MusicVoice mv;
    mv.kind = 0;
    mv.inst = inst;
    mv.freq = freq;
    mv.freqEnd = freq;
    mv.duration = std::clamp(durSec, 0.06f, 2.2f);
    mv.delay = delaySec;
    mv.volume = amp;
    spawnMusicVoice(mv);
}

void SoundEngine::spawnDrum(char kind, float gainScale, float delaySec) {
    MusicVoice mv;
    mv.delay = delaySec;
    float sc = std::clamp(gainScale, 0.25f, 1.75f);
    if (kind == 'k') {
        mv.kind = 1;
        mv.freq = 128.0f;
        mv.freqEnd = 42.0f;
        mv.duration = 0.11f;
        mv.volume = 0.30f * sc;
    } else if (kind == 's') {
        mv.kind = 2;
        mv.duration = 0.085f;
        mv.volume = 0.15f * sc;
    } else if (kind == 'h') {
        mv.kind = 3;
        mv.duration = 0.036f;
        mv.volume = 0.068f * sc;
    } else if (kind == 't') {
        mv.kind = 4;
        mv.freq = 760.0f;
        mv.freqEnd = 340.0f;
        mv.duration = 0.045f;
        mv.volume = 0.13f * sc;
    } else {
        return;
    }
    spawnMusicVoice(mv);
}

void SoundEngine::spawnHeartbeat(float strength, bool isDub, float delaySec) {
    MusicVoice mv;
    mv.kind = 1;
    mv.freq = isDub ? 88.0f : 104.0f;
    mv.freqEnd = isDub ? 36.0f : 40.0f;
    mv.duration = 0.145f;
    mv.delay = delaySec;
    mv.volume = std::clamp(0.42f * strength, 0.02f, 0.48f);
    spawnMusicVoice(mv);
}

void SoundEngine::spawnTensionPing(float freq, float durSec, float amp, float delaySec) {
    MusicVoice mv;
    mv.kind = 5;
    mv.freq = freq;
    mv.freqEnd = freq * 0.985f;
    mv.duration = std::max(0.08f, durSec);
    mv.delay = delaySec;
    mv.volume = std::clamp(amp, 0.005f, 0.16f);
    spawnMusicVoice(mv);
}

void SoundEngine::advanceMusicStep() {
    if (tracks_.empty() || currentTrackId_ < 0 || currentTrackId_ >= static_cast<int>(tracks_.size())) return;
    const CompiledTrack& tr = tracks_[currentTrackId_];

    // Smooth intensity glide (fast rise for urgency, gentler release)
    float riseD = (targetDanger_ > danger_) ? 0.24f : 0.12f;
    float riseC = (targetChase_ > chase_) ? 0.22f : 0.11f;
    danger_ += (targetDanger_ - danger_) * riseD;
    chase_  += (targetChase_ - chase_) * riseC;
    if (std::fabs(danger_ - targetDanger_) < 0.005f) danger_ = targetDanger_;
    if (std::fabs(chase_ - targetChase_) < 0.005f) chase_ = targetChase_;

    float tempoBoost = std::min(0.20f, danger_ * 0.14f + chase_ * 0.16f);
    float effBpm = tr.bpm * (1.0f + tempoBoost);
    float stepSec = 60.0f / (effBpm * static_cast<float>(tr.stepDiv));

    int idx = stepIdx_;
    bool isQuarterBeat = (tr.stepDiv <= 1) || ((idx % tr.stepDiv) == 0);
    if (isQuarterBeat) {
        ++beatCount_;
    }

    // Even when music is muted, we keep the beat clock ticking so Turnstiles & Shifting never freeze!
    if (musicMuted_) {
        stepIdx_ = (stepIdx_ + 1) % tr.length;
        return;
    }

    if (!tr.lead.empty()) {
        const NoteStep& ns = tr.lead[idx % tr.lead.size()];
        if (ns.midi >= 0) {
            float leadBoost = 1.0f + chase_ * 0.14f + danger_ * 0.08f;
            spawnInstrument(tr.leadInst, kMidiFreqLut[ns.midi], ns.dur * stepSec, 0.30f * leadBoost);
        }
    }
    if (!tr.arp.empty()) {
        const NoteStep& ns = tr.arp[idx % tr.arp.size()];
        if (ns.midi >= 0) {
            lastArpMidi_ = ns.midi;
            spawnInstrument(tr.arpInst, kMidiFreqLut[ns.midi], ns.dur * stepSec, 0.14f * (1.0f + chase_ * 0.18f));
            // Cat & Mouse pursuit: playful octave-higher celesta sparkle counter-arp (100% in key!)
            if (chase_ > 0.36f && (idx % 2 == 0 || chase_ > 0.68f)) {
                int sparkMidi = std::min(96, ns.midi + 12);
                float sparkAmp = (chase_ - 0.32f) * 0.16f;
                float sparkDelay = (chase_ > 0.68f) ? (stepSec * 0.5f) : 0.0f;
                spawnInstrument(InstType::Celesta, kMidiFreqLut[sparkMidi], stepSec * 0.55f, sparkAmp, sparkDelay);
            }
        }
    }
    if (!tr.bass.empty()) {
        const NoteStep& ns = tr.bass[idx % tr.bass.size()];
        if (ns.midi >= 0) {
            lastBassMidi_ = ns.midi;
            spawnInstrument(tr.bassInst, kMidiFreqLut[ns.midi], ns.dur * stepSec, 0.22f * (1.0f + danger_ * 0.22f));
        }
    }

    // Snake dread: in-key pulsing sub-bass ostinato on off-beats
    if (danger_ > 0.48f && lastBassMidi_ >= 0 && (idx % 2 == 1 || danger_ > 0.78f)) {
        int pulseMidi = (lastBassMidi_ <= 48) ? lastBassMidi_ : (lastBassMidi_ - 12);
        pulseMidi = std::clamp(pulseMidi, 24, 60);
        float pulseAmp = (danger_ - 0.42f) * 0.22f;
        spawnInstrument(InstType::SynthLead, kMidiFreqLut[pulseMidi], stepSec * 0.42f, pulseAmp);
    }

    char baseDrum = '.';
    if (!tr.drums.empty()) {
        baseDrum = tr.drums[idx % tr.drums.size()];
        if (baseDrum != '.') {
            spawnDrum(baseDrum, 1.0f + std::max(danger_, chase_) * 0.18f);
        }
    }

    // Dynamic Layer 1: Snake Heartbeat ("lub-dub") synced to downbeats
    if (danger_ > 0.22f && (idx % 4 == 0 || (danger_ > 0.74f && idx % 2 == 0))) {
        float hbStr = std::min(1.0f, (danger_ - 0.18f) / 0.82f);
        spawnHeartbeat(hbStr, false, 0.0f);
        if (danger_ > 0.56f) {
            float dubOff = stepSec * (0.58f - danger_ * 0.14f);
            spawnHeartbeat(hbStr * 0.78f, true, dubOff);
        }
    }

    // Dynamic Layer 2: Snake Urgent Tension Hats + Critical High Shimmer
    if (danger_ > 0.40f) {
        float hiStr = std::min(1.0f, (danger_ - 0.35f) / 0.65f);
        if (idx % 2 == 1 && baseDrum != 'h') {
            spawnDrum('h', 0.75f + hiStr * 0.75f);
        }
        if (danger_ > 0.68f) {
            spawnDrum('h', 0.55f + hiStr * 0.65f, stepSec * 0.5f);
        }
        if (danger_ > 0.76f && idx % 4 == 2 && lastArpMidi_ >= 0) {
            int pingMidi = std::min(96, lastArpMidi_ + 12);
            spawnTensionPing(kMidiFreqLut[pingMidi], stepSec * 0.6f, (danger_ - 0.72f) * 0.22f);
        }
    }

    // Dynamic Layer 3: Cat & Mouse Energetic Pursuit Percussion
    if (chase_ > 0.34f) {
        float chStr = std::min(1.0f, (chase_ - 0.30f) / 0.70f);
        if (idx % 2 == 1 && baseDrum != 't' && baseDrum != 's') {
            spawnDrum('t', 0.50f + chStr * 0.55f);
        }
        if (chase_ > 0.66f) {
            spawnDrum((idx % 4 == 3) ? 's' : 'h', 0.45f + chStr * 0.60f, stepSec * 0.5f);
        }
    }

    // Dynamic Layer 4: Musical Beat Telegraphing for Turnstile Doors & Shifting Waves!
    if (isQuarterBeat && !musicDucked_) {
        if (turnstileBeats_ > 0) {
            int mod = static_cast<int>(beatCount_ % static_cast<uint32_t>(turnstileBeats_));
            int rem = (mod == 0) ? 0 : (turnstileBeats_ - mod);
            if (rem == 2 && turnstileBeats_ >= 4) {
                // "Tick..." warm brass pre-cue (2 beats before door rotation)
                MusicVoice mv;
                mv.kind = 4;
                mv.freq = 620.0f;
                mv.freqEnd = 300.0f;
                mv.duration = 0.055f;
                mv.volume = 0.22f;
                spawnMusicVoice(mv);
            } else if (rem == 1) {
                // "Tock!" brighter high brass cue (1 beat before door rotation)
                MusicVoice mv;
                mv.kind = 4;
                mv.freq = 940.0f;
                mv.freqEnd = 460.0f;
                mv.duration = 0.060f;
                mv.volume = 0.28f;
                spawnMusicVoice(mv);
            }
        }
        if (shiftingBeats_ > 0) {
            int mod = static_cast<int>(beatCount_ % static_cast<uint32_t>(shiftingBeats_));
            int rem = (mod == 0) ? 0 : (shiftingBeats_ - mod);
            if (rem == 1) {
                // Soft in-key shimmering tide swell right before the wave shifts
                int cueMidi = (lastArpMidi_ >= 0) ? std::min(96, lastArpMidi_ + 12) : 76;
                spawnTensionPing(kMidiFreqLut[cueMidi], stepSec * 0.85f, 0.14f);
            }
        }
    }

    stepIdx_ = (stepIdx_ + 1) % tr.length;
}

inline float SoundEngine::nextNoise() {
    uint32_t x = rngState_;
    x ^= x << 13;
    x ^= x >> 17;
    x ^= x << 5;
    rngState_ = x;
    return static_cast<float>(static_cast<int32_t>(x)) * (1.0f / 2147483648.0f);
}

void SoundEngine::audioCallback(void* userdata, Uint8* stream, int len) {
    auto* self = static_cast<SoundEngine*>(userdata);
    auto* out = reinterpret_cast<int16_t*>(stream);
    int samples = len / static_cast<int>(sizeof(int16_t));
    self->mix(out, samples);
}

void SoundEngine::mix(int16_t* out, int sampleCount) {
    const float dt = 1.0f / static_cast<float>(sampleRate_);
    const bool hasTracks = !tracks_.empty();
    const bool renderMusic = hasTracks && (!musicMuted_ || musicGainCur_ > 0.0005f);

    float stepSec = 0.25f;
    if (hasTracks && currentTrackId_ >= 0 && currentTrackId_ < static_cast<int>(tracks_.size())) {
        const CompiledTrack& tr = tracks_[currentTrackId_];
        float tempoBoost = std::min(0.20f, danger_ * 0.14f + chase_ * 0.16f);
        stepSec = 60.0f / (tr.bpm * (1.0f + tempoBoost) * static_cast<float>(tr.stepDiv));
    }

    // Dynamic master low-pass alpha (warmer when calm, crisper/brighter when danger/chase rises)
    const float energy = std::max(danger_, chase_);
    const float lpAlpha = std::clamp(0.54f + danger_ * 0.24f + chase_ * 0.18f, 0.50f, 0.92f);
    const float echoWet = std::clamp(0.15f - energy * 0.07f, 0.06f, 0.16f);
    const float gainRampStep = dt * 1.4f;

    for (int i = 0; i < sampleCount; ++i) {
        // 1. Always advance beat/step sequencer (even if music is muted) so rhythm hazards stay locked!
        if (hasTracks) {
            if (stepAccumSec_ <= 0.0f) {
                advanceMusicStep();
                const CompiledTrack& tr = tracks_[currentTrackId_];
                float tempoBoost = std::min(0.20f, danger_ * 0.14f + chase_ * 0.16f);
                stepSec = 60.0f / (tr.bpm * (1.0f + tempoBoost) * static_cast<float>(tr.stepDiv));
                stepAccumSec_ += stepSec;
            }
            stepAccumSec_ -= dt;
        }

        float musicSample = 0.0f;
        if (renderMusic) {

            // Smooth music master gain (zero clicks on mute/duck/track-switch)
            if (musicGainCur_ < musicGainTarget_) {
                musicGainCur_ = std::min(musicGainTarget_, musicGainCur_ + gainRampStep);
            } else if (musicGainCur_ > musicGainTarget_) {
                musicGainCur_ = std::max(musicGainTarget_, musicGainCur_ - gainRampStep);
            }

            // Synthesize active music voices
            for (int m = 0; m < MAX_MUSIC_VOICES; ++m) {
                MusicVoice& v = musicVoices_[m];
                if (!v.active) continue;
                if (v.delay > 0.0f) {
                    v.delay -= dt;
                    continue;
                }
                if (v.elapsed >= v.duration) {
                    v.active = false;
                    continue;
                }

                const float t = v.elapsed / v.duration;
                const float rem = 1.0f - t;
                float s = 0.0f;
                float env = 0.0f;

                if (v.kind == 0) {
                    // Melodic instrument timbres (matching Web music.js!)
                    const float dp1 = kTwoPi * v.freq * dt;
                    v.phase1 = wrapPhase(v.phase1 + dp1);

                    switch (v.inst) {
                        case InstType::Flute: {
                            v.phase2 = wrapPhase(v.phase2 + dp1 * 2.0f);
                            s = fastSin(v.phase1) + 0.16f * fastTri(v.phase2);
                            env = (t < 0.10f) ? (t * 10.0f) : (rem * (0.35f + 0.65f * rem));
                            break;
                        }
                        case InstType::Harp: {
                            v.phase2 = wrapPhase(v.phase2 + dp1 * 2.0f);
                            s = fastTri(v.phase1) + 0.22f * fastSin(v.phase2);
                            env = (t < 0.03f) ? (t * 33.3f) : (rem * rem);
                            break;
                        }
                        case InstType::Marimba: {
                            v.phase2 = wrapPhase(v.phase2 + dp1 * 4.0f);
                            float over = (t < 0.20f) ? (0.18f * (1.0f - t * 5.0f)) : 0.0f;
                            s = fastSin(v.phase1) + over * fastSin(v.phase2);
                            env = (t < 0.025f) ? (t * 40.0f) : (rem * rem * rem);
                            break;
                        }
                        case InstType::Celesta:
                        case InstType::Bell: {
                            float mult = (v.inst == InstType::Bell) ? 2.004f : 3.0f;
                            v.phase2 = wrapPhase(v.phase2 + dp1 * mult);
                            float ov = (v.inst == InstType::Bell) ? 0.28f : 0.20f;
                            s = fastSin(v.phase1) + ov * rem * fastSin(v.phase2);
                            env = (t < 0.03f) ? (t * 33.3f) : (rem * rem);
                            break;
                        }
                        case InstType::Harpsichord: {
                            v.phase2 = wrapPhase(v.phase2 + dp1 * 2.0f);
                            s = 0.65f * (fastSaw(v.phase1) + 0.28f * fastTri(v.phase2));
                            env = (t < 0.025f) ? (t * 40.0f) : (rem * rem);
                            break;
                        }
                        case InstType::Lute: {
                            s = 0.85f * fastTri(v.phase1) + 0.18f * fastSaw(v.phase1);
                            env = (t < 0.03f) ? (t * 33.3f) : (rem * rem);
                            break;
                        }
                        case InstType::Organ: {
                            v.phase2 = wrapPhase(v.phase2 + dp1 * 2.0f);
                            s = 0.78f * fastTri(v.phase1) + 0.18f * fastSaw(v.phase2);
                            env = (t < 0.07f) ? (t * 14.3f) : (t < 0.82f ? 0.90f : (rem * 5.0f));
                            break;
                        }
                        case InstType::Piano: {
                            v.phase2 = wrapPhase(v.phase2 + dp1 * 2.0f);
                            s = fastTri(v.phase1) + 0.22f * rem * fastSin(v.phase2);
                            env = (t < 0.03f) ? (t * 33.3f) : (rem * rem);
                            break;
                        }
                        case InstType::Chip: {
                            s = 0.68f * fastSquare(v.phase1);
                            env = (t < 0.03f) ? (t * 33.3f) : (t < 0.70f ? 0.80f : (rem * 2.66f));
                            break;
                        }
                        case InstType::SynthLead: {
                            v.phase2 = wrapPhase(v.phase2 + dp1 * 1.004f);
                            s = 0.52f * (fastSaw(v.phase1) + 0.45f * fastSaw(v.phase2));
                            env = (t < 0.05f) ? (t * 20.0f) : (t < 0.75f ? 0.85f : (rem * 3.4f));
                            break;
                        }
                        case InstType::Pad:
                        default: {
                            v.phase2 = wrapPhase(v.phase2 + dp1 * 1.003f);
                            s = 0.78f * fastSin(v.phase1) + 0.28f * fastTri(v.phase2);
                            env = (t < 0.22f) ? (t * 4.54f) : (t < 0.78f ? 0.90f : (rem * 4.1f));
                            break;
                        }
                    }
                } else if (v.kind == 1) {
                    // Kick / Heartbeat pitch drop
                    float f = v.freq + (v.freqEnd - v.freq) * t;
                    v.phase1 = wrapPhase(v.phase1 + kTwoPi * f * dt);
                    s = fastSin(v.phase1);
                    env = (t < 0.06f) ? (t * 16.6f) : (rem * rem);
                } else if (v.kind == 2) {
                    // Snare (band-limited noise)
                    float n = nextNoise();
                    v.lp += (n - v.lp) * 0.42f;
                    s = v.lp;
                    env = rem * rem;
                } else if (v.kind == 3) {
                    // Crisp Hi-hat (high-passed noise)
                    float n = nextNoise();
                    float hp = n - v.lp;
                    v.lp += (n - v.lp) * 0.65f;
                    s = hp;
                    env = rem * rem;
                } else if (v.kind == 4) {
                    // Steampunk gear tick / woodblock
                    float f = v.freq + (v.freqEnd - v.freq) * t;
                    v.phase1 = wrapPhase(v.phase1 + kTwoPi * f * dt);
                    s = fastTri(v.phase1);
                    env = rem * rem;
                } else {
                    // Eerie high tension ping
                    float f = v.freq + (v.freqEnd - v.freq) * t;
                    v.phase1 = wrapPhase(v.phase1 + kTwoPi * f * dt);
                    s = fastSin(v.phase1);
                    env = (t < 0.08f) ? (t * 12.5f) : (rem * rem);
                }

                musicSample += s * env * v.volume;
                v.elapsed += dt;
            }

            // Warm low-pass + subtle feedback echo on the music bus
            masterLp_ += (musicSample - masterLp_) * lpAlpha;
            float delayed = delayBuf_[delayPos_];
            delayBuf_[delayPos_] = masterLp_ + delayed * 0.20f;
            if (++delayPos_ >= DELAY_SAMPLES) delayPos_ = 0;
            musicSample = (masterLp_ + delayed * echoWet) * musicGainCur_;
        }

        // 2. Mix SFX voices on top
        float sfxSample = 0.0f;
        for (int sIdx = 0; sIdx < sfxCount_; ) {
            SfxVoice& v = sfxVoices_[sIdx];
            if (v.delay > 0.0f) {
                v.delay -= dt;
                ++sIdx;
                continue;
            }
            if (v.elapsed >= v.duration) {
                sfxVoices_[sIdx] = sfxVoices_[--sfxCount_];
                continue;
            }
            float t = v.elapsed / v.duration;
            float rem = 1.0f - t;
            float s = 0.0f;
            if (v.waveType == 3) {
                // Sibilant bandpass-like filtered noise (Snake Hiss)
                float n = nextNoise();
                float alpha = std::clamp(v.filterAlpha * (1.0f - 0.35f * t), 0.12f, 0.85f);
                v.filterState += (n - v.filterState) * alpha;
                s = n - v.filterState; // crisp airy hiss band
            } else {
                float freq = v.freqStart + (v.freqEnd - v.freqStart) * t;
                v.phase = wrapPhase(v.phase + kTwoPi * freq * dt);
                if (v.waveType == 0) s = fastSin(v.phase);
                else if (v.waveType == 1) s = fastTri(v.phase);
                else s = fastSquare(v.phase);
            }
            float env = (t < 0.08f) ? (t * 12.5f) : (rem * rem);
            sfxSample += s * env * v.volume;
            v.elapsed += dt;
            ++sIdx;
        }

        float total = std::clamp(musicSample + sfxSample, -0.95f, 0.95f);
        out[i] = static_cast<int16_t>(total * 28000.0f);
    }
}

void SoundEngine::playStep() {
    SfxVoice v;
    v.freqStart = 420.0f;
    v.freqEnd = 560.0f;
    v.duration = 0.045f;
    v.volume = 0.16f;
    v.waveType = 1;
    addSfx(v);
}

void SoundEngine::playWallBump() {
    SfxVoice v;
    v.freqStart = 155.0f;
    v.freqEnd = 92.0f;
    v.duration = 0.095f;
    v.volume = 0.28f;
    v.waveType = 2;
    addSfx(v);
}

void SoundEngine::playItem(int orderIdx) {
    float base = 587.33f + static_cast<float>(orderIdx % 6) * 55.0f;
    SfxVoice v1{base, base * 1.18f, 0.12f, 0.0f, 0.0f, 0.0f, 0.24f, 0};
    SfxVoice v2{base * 1.5f, base * 1.5f, 0.14f, 0.06f, 0.0f, 0.0f, 0.20f, 1};
    addSfx(v1);
    addSfx(v2);
}

void SoundEngine::playGoalUnlock() {
    const float notes[3] = {523.25f, 659.25f, 1046.5f};
    for (int i = 0; i < 3; ++i) {
        SfxVoice v{notes[i], notes[i], 0.15f, i * 0.06f, 0.0f, 0.0f, 0.24f, 1};
        addSfx(v);
    }
}

void SoundEngine::playVictory() {
    const float notes[4] = {523.25f, 659.25f, 783.99f, 1046.50f};
    for (int i = 0; i < 4; ++i) {
        SfxVoice v{notes[i], notes[i], 0.22f + (i == 3 ? 0.25f : 0.0f),
                   i * 0.085f, 0.0f, 0.0f, 0.26f, 1};
        addSfx(v);
    }
}

void SoundEngine::playReset() {
    SfxVoice v{380.0f, 220.0f, 0.12f, 0.0f, 0.0f, 0.0f, 0.20f, 0};
    addSfx(v);
}

void SoundEngine::playSelect() {
    SfxVoice v{660.0f, 780.0f, 0.055f, 0.0f, 0.0f, 0.0f, 0.18f, 1};
    addSfx(v);
}

void SoundEngine::playTurnstile() {
    // Crisp mechanical brass latch + swing click on the rotation beat!
    SfxVoice v1{240.0f, 430.0f, 0.055f, 0.0f, 0.0f, 0.0f, 0.19f, 1};
    SfxVoice v2{430.0f, 185.0f, 0.075f, 0.050f, 0.0f, 0.0f, 0.16f, 1};
    addSfx(v1);
    addSfx(v2);
}

void SoundEngine::playShiftPulse() {
    // Soft liquid tide whoosh/pulse synced to the shifting wave beat
    SfxVoice v{290.0f, 460.0f, 0.095f, 0.0f, 0.0f, 0.0f, 0.12f, 0};
    addSfx(v);
}

void SoundEngine::playSnakeHiss(float intensity) {
    float lvl = std::clamp(intensity, 0.25f, 1.0f);
    SfxVoice v;
    v.duration = 0.24f;
    v.volume = 0.14f * lvl;
    v.waveType = 3;
    v.filterAlpha = 0.48f + 0.18f * lvl;
    addSfx(v);
}

void SoundEngine::playMouseSqueak(float intensity) {
    float lvl = std::clamp(intensity, 0.25f, 1.0f);
    SfxVoice v1{1550.0f, 2200.0f, 0.050f, 0.00f, 0.0f, 0.0f, 0.11f * lvl, 0};
    SfxVoice v2{1820.0f, 2580.0f, 0.052f, 0.065f, 0.0f, 0.0f, 0.11f * lvl, 0};
    addSfx(v1);
    addSfx(v2);
}
