#pragma once
#include <cstdint>
#include <string>

// Exact 1:1 port of the web app's SeededRandom (FNV-1a 32-bit hash + Mulberry32)
// so identical seed strings generate identical mazes on PC/iPad and PSP!
class SeededRandom {
public:
    explicit SeededRandom(const std::string& seedStr = "1266974") {
        state_ = hashSeed(seedStr);
    }

    static uint32_t hashSeed(const std::string& str) {
        uint32_t h = 2166136261u;
        for (unsigned char c : str) {
            h ^= static_cast<uint32_t>(c);
            h *= 16777619u;
        }
        return h ? h : 1266974u;
    }

    double nextFloat() {
        state_ += 0x6D2B79F5u;
        uint32_t t = state_;
        t = (t ^ (t >> 15)) * (t | 1u);
        t ^= t + ((t ^ (t >> 7)) * (t | 61u));
        return static_cast<double>(t ^ (t >> 14)) / 4294967296.0;
    }

    int nextInt(int minVal, int maxVal) {
        if (maxVal <= minVal) return minVal;
        return static_cast<int>(nextFloat() * static_cast<double>(maxVal - minVal)) + minVal;
    }

private:
    uint32_t state_;
};
