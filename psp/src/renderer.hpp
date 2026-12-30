#pragma once
#include <SDL.h>
#include <vector>
#include "grid.hpp"
#include "maze_config.hpp"
#include "mechanics.hpp"
#include "save.hpp"
#include "ui_gfx.hpp"

struct BumpFlash {
    int cellId = -1;
    int edgeIdx = -1;
    uint32_t expireMs = 0;
};

struct SparkParticle {
    float wx, wy; // world space
    float vx, vy;
    float life, maxLife;
    SDL_Color col;
};

struct PlayRenderState {
    const Grid* grid = nullptr;
    const MazeConfig* cfg = nullptr;
    const PlayerProfile* profile = nullptr;
    const LiveMechanics* live = nullptr;
    int playerCell = 0;
    float visualX = 0.0f;
    float visualY = 0.0f;
    const std::vector<int>* trail = nullptr;
    int moves = 0;
    float elapsedSec = 0.0f;
    int itemsCollected = 0;
    int nextOrderItem = 1;
    bool goalUnlocked = true;
    bool won = false;
    bool followZoom = false;
    uint32_t nowMs = 0;
    float shakeAmt = 0.0f;
    BumpFlash bumpFlash;
    const std::vector<SparkParticle>* sparks = nullptr;
};

class MazeRenderer {
public:
    static constexpr int SCREEN_W = 480;
    static constexpr int SCREEN_H = 272;
    static constexpr int HUD_H = 28;

    MazeRenderer() = default;
    ~MazeRenderer();

    bool init(SDL_Renderer* sdlRenderer, UiGfx* gfx);
    void shutdown();

    void renderGameplay(const PlayRenderState& st);

private:
    void buildFogTexture();
    void batchStyledPolyline(const std::vector<Vec2>& screenPts, float thick,
                             SDL_Color col, WallStyle style, bool isOuter, bool drawShadow,
                             const ThemePalette& pal);
    void drawPaintSwirl(int bx, int by, int bw, int bh, float phase);
    void renderFogMask(int px, int py, int radiusPx, const SDL_Rect& clip);

    SDL_Renderer* r_ = nullptr;
    UiGfx* gfx_ = nullptr;
    SDL_Texture* fogTex_ = nullptr;
    UiGfx::BeamBatch batchUnder_;
    UiGfx::BeamBatch batchUnderAdd_;
    UiGfx::BeamBatch batchMain_;
    UiGfx::BeamBatch batchOver_;
    UiGfx::BeamBatch batchOverAdd_;
    float camOffX_ = 0.0f;
    float camOffY_ = 0.0f;
    bool camInitialized_ = false;
};
