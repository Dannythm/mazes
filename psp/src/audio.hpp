#pragma once
#include <SDL.h>
#include <cstdint>
#include <vector>

inline constexpr int MUSIC_TRACK_COUNT = 24;
// Track IDs:
// 0 = Workshop Studio (Custom default)
// 1 = Sky Citadel (Title / Menus)
// 2 = Explorer Atlas (Story Map / Level Select)
// 3..23 = World 1..21 Biome Themes (worldTrackId(w) = 2 + w)
inline constexpr int MUSIC_TRACK_CUSTOM = 0;
inline constexpr int MUSIC_TRACK_MENU   = 1;
inline constexpr int MUSIC_TRACK_MAP    = 2;
inline constexpr int worldMusicTrackId(int worldId) {
    return (worldId >= 1 && worldId <= 21) ? (2 + worldId) : MUSIC_TRACK_MENU;
}

const char* musicTrackLabel(int trackId);
int musicTrackRequiredWorld(int trackId);

// Pure C++ real-time 22.05kHz PCM SFX + 24-Track Polyphonic Adaptive Music Synthesizer
// Zero external audio files, zero audio-thread heap allocations, MIPS FPU friendly!
class SoundEngine {
public:
    SoundEngine() = default;
    ~SoundEngine();

    bool init();
    void shutdown();

    // Independent SFX & Background Music mute controls
    void setMuted(bool m) { muted_ = m; }
    bool isMuted() const { return muted_; }

    void setMusicMuted(bool m);
    bool isMusicMuted() const { return musicMuted_; }

    // Soundtrack playback & adaptive intensity controls
    void playTrack(int trackId);
    int currentTrack() const { return currentTrackId_; }
    void setMusicDucked(bool ducked);
    void setMusicIntensity(float danger, float chase);
    void resetMusicIntensity(bool immediate = false);
    void setRhythmCues(int turnstileBeats, int shiftingBeats);
    uint32_t getBeatCount() const;

    // Sound effects
    void playStep();
    void playWallBump();
    void playItem(int orderIdx = 0);
    void playGoalUnlock();
    void playVictory();
    void playReset();
    void playSelect();
    void playTurnstile();
    void playShiftPulse();
    void playSnakeHiss(float intensity = 0.7f);
    void playMouseSqueak(float intensity = 0.7f);

private:
    enum class InstType : uint8_t {
        Flute = 0, Harp, Marimba, Celesta, Bell, Harpsichord,
        Lute, Organ, Piano, Chip, SynthLead, Pad
    };

    struct SfxVoice {
        float freqStart = 440.0f;
        float freqEnd = 440.0f;
        float duration = 0.1f;
        float delay = 0.0f;
        float elapsed = 0.0f;
        float phase = 0.0f;
        float volume = 0.25f;
        uint8_t waveType = 0; // 0=sine, 1=triangle, 2=square, 3=filtered-noise hiss
        float filterState = 0.0f;
        float filterAlpha = 0.35f;
    };

    struct MusicVoice {
        bool active = false;
        InstType inst = InstType::Flute;
        float freq = 440.0f;
        float freqEnd = 440.0f;
        float phase1 = 0.0f;
        float phase2 = 0.0f;
        float elapsed = 0.0f;
        float duration = 0.2f;
        float delay = 0.0f;
        float volume = 0.2f;
        uint8_t kind = 0; // 0=melodic inst, 1=kick/heartbeat, 2=snare, 3=hihat, 4=tick, 5=tensionPing
        float lp = 0.0f;
    };

    struct NoteStep {
        int8_t midi = -1; // -1 = rest
        uint8_t dur = 1;
    };

    struct CompiledTrack {
        float bpm = 110.0f;
        int stepDiv = 2;
        float gain = 0.9f;
        InstType leadInst = InstType::Flute;
        InstType arpInst  = InstType::Harp;
        InstType bassInst = InstType::Pad;
        int length = 32;
        std::vector<NoteStep> lead;
        std::vector<NoteStep> arp;
        std::vector<NoteStep> bass;
        std::vector<char> drums;
    };

    static constexpr int MAX_SFX_VOICES = 20;
    static constexpr int MAX_MUSIC_VOICES = 28;
    static constexpr int DELAY_SAMPLES = 4608; // ~209ms warm console echo @ 22050Hz (~18KB RAM)

    void compileAllTracks();
    void addSfx(const SfxVoice& v);
    void spawnMusicVoice(const MusicVoice& v);
    void spawnInstrument(InstType inst, float freq, float durSec, float amp, float delaySec = 0.0f);
    void spawnDrum(char kind, float gainScale = 1.0f, float delaySec = 0.0f);
    void spawnHeartbeat(float strength, bool isDub, float delaySec = 0.0f);
    void spawnTensionPing(float freq, float durSec, float amp, float delaySec = 0.0f);
    void advanceMusicStep();

    static void audioCallback(void* userdata, Uint8* stream, int len);
    void mix(int16_t* out, int sampleCount);
    inline float nextNoise();

    SDL_AudioDeviceID devId_ = 0;
    int sampleRate_ = 22050;
    bool muted_ = false;
    bool musicMuted_ = false;

    // Fixed pools (zero heap allocation inside SDL audio callback)
    SfxVoice sfxVoices_[MAX_SFX_VOICES]{};
    int sfxCount_ = 0;
    MusicVoice musicVoices_[MAX_MUSIC_VOICES]{};

    std::vector<CompiledTrack> tracks_;
    int currentTrackId_ = MUSIC_TRACK_MENU;
    int stepIdx_ = 0;
    float stepAccumSec_ = 0.0f;
    uint32_t beatCount_ = 0;
    int turnstileBeats_ = 0;
    int shiftingBeats_ = 0;
    int lastBassMidi_ = -1;
    int lastArpMidi_ = -1;

    // Smooth gain, ducking & dynamic intensity state
    float musicGainCur_ = 0.0f;
    float musicGainTarget_ = 0.24f;
    bool musicDucked_ = false;

    float danger_ = 0.0f;
    float targetDanger_ = 0.0f;
    float chase_ = 0.0f;
    float targetChase_ = 0.0f;

    // Master warm low-pass & subtle echo state
    float masterLp_ = 0.0f;
    float delayBuf_[DELAY_SAMPLES]{};
    int delayPos_ = 0;
    uint32_t rngState_ = 0x13579BDFu;
};
