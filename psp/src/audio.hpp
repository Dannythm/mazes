#pragma once
#include <SDL.h>
#include <cstdint>
#include <vector>

// Pure C++ real-time PCM synthesizer for PSP & Desktop (no external WAV files needed!).
class SoundEngine {
public:
    SoundEngine() = default;
    ~SoundEngine();

    bool init();
    void shutdown();

    void setMuted(bool m) { muted_ = m; }
    bool isMuted() const { return muted_; }

    void playStep();
    void playWallBump();
    void playItem(int orderIdx = 0);
    void playGoalUnlock();
    void playVictory();
    void playReset();
    void playSelect();

private:
    struct Voice {
        float freqStart = 440.0f;
        float freqEnd = 440.0f;
        float duration = 0.1f;
        float delay = 0.0f;
        float elapsed = 0.0f;
        float phase = 0.0f;
        float volume = 0.25f;
        int waveType = 0; // 0 = sine, 1 = triangle, 2 = square
    };

    void addVoice(const Voice& v);
    static void audioCallback(void* userdata, Uint8* stream, int len);
    void mix(int16_t* out, int sampleCount);

    SDL_AudioDeviceID devId_ = 0;
    int sampleRate_ = 22050;
    bool muted_ = false;
    std::vector<Voice> voices_;
};
