#!/usr/bin/env python3
"""
Renders Maze Explorer's 'Sky Citadel (Main Theme)' as a crisp 44.1kHz Stereo WAV
ready to encode into Sony PSP XMB ATRAC3 (SND0.AT3).
Uses the exact same composition & instrument timbres as audio.cpp / music.js!
"""
import math
import random
import struct
import sys
import wave

SR = 44100
TWO_PI = 2.0 * math.pi
NOTE_MAP = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}

BPM = 108.0
STEP_DIV = 2
LEAD_PAT  = "G4 - C5 E5 | G5 - - E5 | F5 - E5 D5 | E5 - - . | A4 - D5 F5 | G5 - F5 E5 | D5 - C5 B4 | C5 - - ."
ARP_PAT   = "C4 E4 G4 C5 | E4 G4 C5 G4 | F4 A4 C5 A4 | E4 G4 C5 G4 | D4 F4 A4 D5 | G4 B4 D5 B4 | G4 B4 D5 G4 | C4 E4 G4 C5"
BASS_PAT  = "C3 - - - | E3 - - - | F3 - - - | C3 - - - | D3 - - - | G3 - - - | G2 - - - | C3 - - -"
DRUM_PAT  = "k...h...k..hh...k...h...k..hh..."


def parse_midi(tok):
    if not tok or tok in ('.', '-'):
        return None
    semi = NOTE_MAP[tok[0].upper()]
    idx = 1
    if idx < len(tok) and tok[idx] in ('#', 'b'):
        semi += 1 if tok[idx] == '#' else -1
        idx += 1
    octv = int(tok[idx:])
    return (octv + 1) * 12 + semi


def parse_pattern(pat):
    toks = [t for t in pat.replace('|', ' ').split() if t]
    out = [None] * len(toks)
    for i, t in enumerate(toks):
        if t in ('.', '-'):
            continue
        m = parse_midi(t)
        dur = 1
        while i + dur < len(toks) and toks[i + dur] == '-':
            dur += 1
        out[i] = (m, dur)
    return out


def midi_freq(m):
    return 440.0 * (2.0 ** ((m - 69) / 12.0))


def tri(phase):
    norm = (phase / TWO_PI) % 1.0
    return 4.0 * abs(norm - 0.5) - 1.0


def render_sky_citadel_wav(out_path, loops=2):
    lead = parse_pattern(LEAD_PAT)
    arp = parse_pattern(ARP_PAT)
    bass = parse_pattern(BASS_PAT)
    drums = list(DRUM_PAT.replace('|', '').replace(' ', ''))

    step_sec = 60.0 / (BPM * STEP_DIV)
    loop_steps = len(lead)  # 32 steps = 8.8889s per loop
    total_steps = loop_steps * loops
    total_samples = int(round(total_steps * step_sec * SR))

    # Render extra warm tail that wraps cleanly back onto sample 0 for a seamless XMB loop!
    buf_l = [0.0] * total_samples
    buf_r = [0.0] * total_samples
    rng = random.Random(1082026)

    def add_voice(start_s, dur_s, fn, amp, pan=0.0):
        # pan: -1.0 (left) .. +1.0 (right)
        gl = amp * math.sqrt(0.5 * (1.0 - pan))
        gr = amp * math.sqrt(0.5 * (1.0 + pan))
        i0 = int(round(start_s * SR))
        n = max(1, int(round(dur_s * SR)))
        for k in range(n):
            t = k / float(n)
            s = fn(k, t, dur_s)
            idx = (i0 + k) % total_samples
            buf_l[idx] += s * gl
            buf_r[idx] += s * gr

    for step in range(total_steps):
        t0 = step * step_sec
        idx = step % loop_steps

        # 1. Lead Flute (warm breathy sine + 2nd harmonic triangle + subtle vibrato, centered)
        ln = lead[idx]
        if ln is not None:
            f = midi_freq(ln[0])
            dur = ln[1] * step_sec + 0.08
            def flute_fn(k, t, d, f=f):
                sec = k / float(SR)
                vib = 1.0 + 0.003 * math.sin(TWO_PI * 5.2 * sec) * min(1.0, t * 4.0)
                ph = TWO_PI * f * vib * sec
                rem = 1.0 - t
                env = (t / 0.08) if t < 0.08 else (rem * (0.35 + 0.65 * rem))
                return (math.sin(ph) + 0.16 * tri(ph * 2.0)) * env
            add_voice(t0, dur, flute_fn, 0.34, pan=-0.06)

        # 2. Harp Arpeggio (gentle stereo shimmer panning)
        an = arp[idx]
        if an is not None:
            f = midi_freq(an[0])
            dur = min(1.1, an[1] * step_sec + 0.34)
            pan = -0.28 + 0.56 * ((idx % 4) / 3.0)
            def harp_fn(k, t, d, f=f):
                sec = k / float(SR)
                ph = TWO_PI * f * sec
                rem = 1.0 - t
                env = (t / 0.025) if t < 0.025 else (rem * rem)
                return (tri(ph) + 0.24 * math.sin(ph * 2.0)) * env
            add_voice(t0, dur, harp_fn, 0.18, pan=pan)

        # 3. Warm Bass Pad (wide lush foundation)
        bn = bass[idx]
        if bn is not None:
            f = midi_freq(bn[0])
            dur = bn[1] * step_sec + 0.24
            def pad_fn(k, t, d, f=f):
                sec = k / float(SR)
                ph1 = TWO_PI * f * sec
                ph2 = TWO_PI * (f * 1.003) * sec
                rem = 1.0 - t
                if t < 0.18:
                    env = t / 0.18
                elif t < 0.78:
                    env = 0.90
                else:
                    env = 0.90 * (rem / 0.22)
                return (0.78 * math.sin(ph1) + 0.28 * tri(ph2)) * env
            add_voice(t0, dur, pad_fn, 0.26, pan=0.04)

        # 4. Gentle Drums (kick + crisp hi-hat)
        dc = drums[idx % len(drums)]
        if dc == 'k':
            def kick_fn(k, t, d):
                sec = k / float(SR)
                # Integral of linear chirp 125 -> 42 Hz
                ph = TWO_PI * (125.0 * sec - 0.5 * (83.0 / d) * sec * sec)
                rem = 1.0 - t
                env = (t / 0.05) if t < 0.05 else (rem * rem)
                return math.sin(ph) * env
            add_voice(t0, 0.12, kick_fn, 0.28, pan=0.0)
        elif dc == 'h':
            # Pre-generate short high-passed burst
            nh = int(round(0.038 * SR))
            prev = 0.0
            burst = []
            for k in range(nh):
                n = rng.uniform(-1.0, 1.0)
                hp = n - prev
                prev += (n - prev) * 0.65
                rem = 1.0 - k / float(nh)
                burst.append(hp * rem * rem)
            i0 = int(round(t0 * SR))
            for k, val in enumerate(burst):
                ii = (i0 + k) % total_samples
                buf_l[ii] += val * 0.055
                buf_r[ii] += val * 0.072

    # Warm stereo ping-pong console echo + gentle lowpass (circular wrap for seamless loop!)
    dl = int(round(0.21 * SR))
    dr = int(round(0.26 * SR))
    out_l = [0.0] * total_samples
    out_r = [0.0] * total_samples
    lp_l = 0.0
    lp_r = 0.0
    alpha = 0.42  # warm ~4.2kHz lowpass at 44.1kHz
    for i in range(total_samples):
        lp_l += (buf_l[i] - lp_l) * alpha
        lp_r += (buf_r[i] - lp_r) * alpha
        out_l[i] = lp_l
        out_r[i] = lp_r

    # Add subtle wrapped stereo echo
    wet_l = [out_l[i] + 0.18 * out_r[(i - dl) % total_samples] + 0.06 * out_l[(i - dl - dr) % total_samples] for i in range(total_samples)]
    wet_r = [out_r[i] + 0.18 * out_l[(i - dr) % total_samples] + 0.06 * out_r[(i - dl - dr) % total_samples] for i in range(total_samples)]

    # Normalize cleanly to -1.5 dBFS (strong, clear PSP XMB volume without clipping!)
    peak = max(max(abs(x) for x in wet_l), max(abs(x) for x in wet_r), 1e-6)
    scale = 0.84 / peak

    frames = bytearray(total_samples * 4)
    for i in range(total_samples):
        sl = max(-32767, min(32767, int(round(wet_l[i] * scale * 32767.0))))
        sr = max(-32767, min(32767, int(round(wet_r[i] * scale * 32767.0))))
        struct.pack_into('<hh', frames, i * 4, sl, sr)

    with wave.open(out_path, 'wb') as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(frames)
    print(f"Rendered {out_path}: {total_samples/SR:.2f}s stereo 44.1kHz WAV ({len(frames)} bytes PCM)")


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else 'sky_citadel_xmb.wav'
    render_sky_citadel_wav(out, loops=2)
