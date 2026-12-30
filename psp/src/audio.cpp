#include "audio.hpp"
#include <algorithm>
#include <cmath>

namespace {
constexpr float kTwoPi = 6.28318530718f;
float kSinLut[256];
bool kSinLutInit = false;

void initSinLut() {
    if (kSinLutInit) return;
    for (int i = 0; i < 256; ++i) {
        kSinLut[i] = std::sin(static_cast<float>(i) * (kTwoPi / 256.0f));
    }
    kSinLutInit = true;
}
}

SoundEngine::~SoundEngine() {
    shutdown();
}

bool SoundEngine::init() {
    if (devId_ != 0) return true;
    initSinLut();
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
    voices_.clear();
}

void SoundEngine::addVoice(const Voice& v) {
    if (devId_ == 0 || muted_) return;
    SDL_LockAudioDevice(devId_);
    if (voices_.size() < 24) {
        voices_.push_back(v);
    }
    SDL_UnlockAudioDevice(devId_);
}

void SoundEngine::audioCallback(void* userdata, Uint8* stream, int len) {
    auto* self = static_cast<SoundEngine*>(userdata);
    auto* out = reinterpret_cast<int16_t*>(stream);
    int samples = len / static_cast<int>(sizeof(int16_t));
    self->mix(out, samples);
}

void SoundEngine::mix(int16_t* out, int sampleCount) {
    float dt = 1.0f / static_cast<float>(sampleRate_);
    for (int i = 0; i < sampleCount; ++i) {
        float acc = 0.0f;
        for (size_t vIdx = 0; vIdx < voices_.size(); ) {
            Voice& v = voices_[vIdx];
            if (v.delay > 0.0f) {
                v.delay -= dt;
                ++vIdx;
                continue;
            }
            if (v.elapsed >= v.duration) {
                voices_[vIdx] = voices_.back();
                voices_.pop_back();
                continue;
            }
            float t = v.elapsed / v.duration;
            float freq = v.freqStart + (v.freqEnd - v.freqStart) * t;
            v.phase += kTwoPi * freq * dt;
            if (v.phase >= kTwoPi) v.phase -= kTwoPi;

            float s = 0.0f;
            if (v.waveType == 0) {
                uint8_t idx = static_cast<uint8_t>(v.phase * (256.0f / kTwoPi));
                s = kSinLut[idx];
            } else if (v.waveType == 1) {
                float norm = v.phase * (1.0f / kTwoPi);
                s = 4.0f * std::fabs(norm - 0.5f) - 1.0f;
            } else {
                s = (v.phase < kTwoPi * 0.5f) ? 0.7f : -0.7f;
            }

            // Smooth attack + fast hardware-float quadratic release (zero software powf on MIPS!)
            float rem = 1.0f - t;
            float env = (t < 0.08f) ? (t * 12.5f) : (rem * rem);
            acc += s * env * v.volume;
            v.elapsed += dt;
            ++vIdx;
        }
        acc = std::clamp(acc, -0.95f, 0.95f);
        out[i] = static_cast<int16_t>(acc * 28000.0f);
    }
}

void SoundEngine::playStep() {
    Voice v;
    v.freqStart = 420.0f;
    v.freqEnd = 560.0f;
    v.duration = 0.045f;
    v.volume = 0.16f;
    v.waveType = 1;
    addVoice(v);
}

void SoundEngine::playWallBump() {
    Voice v;
    v.freqStart = 155.0f;
    v.freqEnd = 92.0f;
    v.duration = 0.095f;
    v.volume = 0.28f;
    v.waveType = 2;
    addVoice(v);
}

void SoundEngine::playItem(int orderIdx) {
    float base = 587.33f + static_cast<float>(orderIdx % 6) * 55.0f;
    Voice v1{base, base * 1.18f, 0.12f, 0.0f, 0.0f, 0.0f, 0.24f, 0};
    Voice v2{base * 1.5f, base * 1.5f, 0.14f, 0.06f, 0.0f, 0.0f, 0.20f, 1};
    addVoice(v1);
    addVoice(v2);
}

void SoundEngine::playGoalUnlock() {
    const float notes[3] = {523.25f, 659.25f, 1046.5f};
    for (int i = 0; i < 3; ++i) {
        Voice v{notes[i], notes[i], 0.15f, i * 0.06f, 0.0f, 0.0f, 0.24f, 1};
        addVoice(v);
    }
}

void SoundEngine::playVictory() {
    const float notes[4] = {523.25f, 659.25f, 783.99f, 1046.50f};
    for (int i = 0; i < 4; ++i) {
        Voice v{notes[i], notes[i], 0.22f + (i == 3 ? 0.25f : 0.0f),
                i * 0.085f, 0.0f, 0.0f, 0.26f, 1};
        addVoice(v);
    }
}

void SoundEngine::playReset() {
    Voice v{380.0f, 220.0f, 0.12f, 0.0f, 0.0f, 0.0f, 0.20f, 0};
    addVoice(v);
}

void SoundEngine::playSelect() {
    Voice v{660.0f, 780.0f, 0.055f, 0.0f, 0.0f, 0.0f, 0.18f, 1};
    addVoice(v);
}
