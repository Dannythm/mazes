#pragma once
#include <SDL.h>
#include <SDL_ttf.h>
#include <array>
#include <cstdint>
#include <string>
#include <unordered_map>
#include <utility>
#include <vector>
#include "campaign.hpp"
#include "grid.hpp"
#include "save.hpp"

enum class FontSize {
    Title = 0,   // 20px bold outlined
    Heading = 1, // 14px bold outlined
    Body = 2,    // 11px bold outlined
    Small = 3    // 10px bold outlined
};

enum class PsBtn {
    Cross = 0,
    Circle = 1,
    Triangle = 2,
    Square = 3,
    L = 4,
    R = 5
};

struct ThemePalette {
    SDL_Color bgTop;
    SDL_Color bgBot;
    SDL_Color cardFill;
    SDL_Color cardSelected;
    SDL_Color cardBorder;
    SDL_Color mazeFloor;
    SDL_Color wall;
    SDL_Color outerWall;
    SDL_Color trail;
    SDL_Color trailGlow;
    SDL_Color accent;
    SDL_Color accentAlt;
    SDL_Color starGold;
    SDL_Color textPrimary;
    SDL_Color textMuted;
    SDL_Color textOnAccent;
    bool isLight = false;
};

// Pure hardware-accelerated PSP rendering layer:
// - Native 480x272 World backdrops + PSP XMB silky SDL_RenderGeometry wave ribbons
// - 4x supersampled 9-slice glossy glass cards (zero jagged SDL2_gfx lines!)
// - Anti-aliased hardware-rotated textured beams & SDL_BLENDMODE_ADD radial bloom
// - Crisp pixel-aligned outlined TrueType typography + authentic PlayStation button icons!
class UiGfx {
public:
    static constexpr int SCREEN_W = 480;
    static constexpr int SCREEN_H = 272;

    UiGfx() = default;
    ~UiGfx();

    bool init(SDL_Renderer* r);
    void shutdown();

    static ThemePalette paletteFor(ThemeId theme, int storyWorldId = 0);

    // Crisp pixel-aligned outlined TrueType text (LRU cached for locked 60 FPS!)
    void drawText(int x, int y, const std::string& text, FontSize sz,
                  SDL_Color col, bool outlined = true);
    void drawTextCentered(int cx, int y, const std::string& text, FontSize sz,
                          SDL_Color col, bool outlined = true);
    void drawTextRight(int rx, int y, const std::string& text, FontSize sz,
                       SDL_Color col, bool outlined = true);
    int measureTextWidth(const std::string& text, FontSize sz);

    // Zero-allocation pre-baked glyph renderer for 10Hz live gameplay HUD counters!
    void drawFastHudText(int x, int y, const char* text, SDL_Color col, bool outlined = true);
    int measureFastHudWidth(const char* text) const;

    // Native 480x272 illustrated backdrops + PSP XMB silk wave ribbons + additive bokeh
    void drawBackdrop(ThemeId theme, int storyWorldId, uint32_t nowMs, bool showWaves = true);
    void drawXmbWaves(SDL_Color accent, SDL_Color accentAlt, uint32_t nowMs, bool isLight);

    // Hardware 9-slice glossy glass cards & pills (smooth anti-aliased corners + optional sheen sweep!)
    void drawGlassCard(int x, int y, int w, int h, int radius,
                       SDL_Color fill, SDL_Color border,
                       bool highlighted = false, SDL_Color glowCol = {255, 255, 255, 255},
                       uint32_t animMs = 0);
    void drawPill(int x, int y, int w, int h, const std::string& label,
                  bool active, const ThemePalette& pal, FontSize sz = FontSize::Body,
                  uint32_t animMs = 0);

    // Hardware-accelerated anti-aliased beam segments & additive bloom halos
    struct BeamBatch {
        std::vector<SDL_Vertex> verts;
        std::vector<int> indices;
        void clear() { verts.clear(); indices.clear(); }
        void reserveQuads(size_t n) { verts.reserve(n * 4); indices.reserve(n * 6); }
        void addBeam(float x1, float y1, float x2, float y2, float thickness,
                     SDL_Color col, bool additive = false);
    };
    void flushBeams(const BeamBatch& batch, bool additive = false);
    void drawBeam(float x1, float y1, float x2, float y2, float thickness,
                  SDL_Color col, bool additive = false);
    void fillPoly(const std::vector<Vec2>& pts, SDL_Color col);
    void drawGlow(float cx, float cy, float radius, SDL_Color col, bool additive = true);
    void drawProgressBar(int x, int y, int w, int h, float frac, SDL_Color fillCol, SDL_Color bgCol);

    // Authentic PlayStation button icons & centered footer hint bar!
    void drawPsButton(PsBtn btn, int cx, int cy, int size = 14);
    void drawHintBar(int y, const std::vector<std::pair<PsBtn, std::string>>& hints,
                     const ThemePalette& pal);

    // Sprite accessors
    SDL_Texture* avatarTex(AvatarId a) const;
    SDL_Texture* starOnTex() const { return texStarOn_; }
    SDL_Texture* starOffTex() const { return texStarOff_; }
    SDL_Texture* trophyTex() const { return texTrophy_; }
    SDL_Texture* flagTex() const { return texFlag_; }
    SDL_Texture* lockTex() const { return texLock_; }
    SDL_Texture* mouseTex() const { return texMouse_; }
    SDL_Texture* snakeTex() const { return texSnake_; }
    SDL_Texture* medalTex() const { return texMedal_; }
    SDL_Texture* backdropTex(ThemeId t);
    SDL_Texture* worldTex(int worldId);
    void drawWorldThumb(int worldId, int x, int y, int w, int h, uint8_t alpha = 255);

    void drawSprite(SDL_Texture* tex, int cx, int cy, int size, uint8_t alpha = 255);
    void drawSpriteRect(SDL_Texture* tex, int x, int y, int w, int h, uint8_t alpha = 255);

    // Smooth transition dim / curtain overlay
    void drawFadeOverlay(uint8_t alpha, SDL_Color tint = {6, 10, 18, 255});

private:
    static constexpr int FONT_SUPERSAMPLE = 2; // 2x HD glyphs -> crisp in PPSSPP 2x/3x/4x & silky AA on PSP-2000!
    static constexpr int PSP_MAX_TEX_DIM  = 512; // Sony PSP GU hardware maximum texture width/height!

    // Automatically splits >512px wide 2x HD strings into left+right <=512px PSP GU tiles!
    struct TiledTex {
        SDL_Texture* left = nullptr;
        SDL_Texture* right = nullptr;
        int wL = 0;
        int wR = 0;
        int h = 0;
        void destroy() {
            if (left)  { SDL_DestroyTexture(left);  left = nullptr; }
            if (right) { SDL_DestroyTexture(right); right = nullptr; }
            wL = wR = h = 0;
        }
        int totalW() const { return wL + wR; }
        bool valid() const { return left != nullptr; }
    };

    struct CachedText {
        TiledTex fg;
        TiledTex out;
        uint32_t lastUseFrame = 0;
    };

    const CachedText* getOrRenderText(const std::string& text, FontSize sz, bool needOutline);
    TiledTex createTiledABGR8888(SDL_Surface* surf, bool linear = true);
    void drawTiled(const TiledTex& t, float x, float y, float scale, SDL_Color mod, uint8_t alpha);
    SDL_Texture* createTextureABGR8888(SDL_Surface* surf, bool linear = true);
    SDL_Texture* loadEmbeddedTexture(const unsigned char* data, unsigned int len, bool linear = true);
    SDL_Texture* loadOpaqueBackdrop(const unsigned char* data, unsigned int len);
    void draw9Slice(SDL_Texture* tex, int x, int y, int w, int h, int cornerSrc, int cornerDst, SDL_Color mod);

    SDL_Renderer* r_ = nullptr;
    std::array<TTF_Font*, 4> fonts_{nullptr, nullptr, nullptr, nullptr};
    std::array<TTF_Font*, 4> fontsOut_{nullptr, nullptr, nullptr, nullptr};
    std::array<SDL_Texture*, THEME_COUNT> texBg_{};
    std::array<SDL_Texture*, AVATAR_COUNT> texAvatars_{};
    SDL_Texture* texWorldActive_ = nullptr;
    int activeWorldId_ = 0;
    SDL_Texture* texWorldThumbs_ = nullptr;
    std::array<SDL_Texture*, 6> texBtns_{};

    SDL_Texture* texStarOn_ = nullptr;
    SDL_Texture* texStarOff_ = nullptr;
    SDL_Texture* texTrophy_ = nullptr;
    SDL_Texture* texFlag_ = nullptr;
    SDL_Texture* texLock_ = nullptr;
    SDL_Texture* texMouse_ = nullptr;
    SDL_Texture* texSnake_ = nullptr;
    SDL_Texture* texMedal_ = nullptr;

    SDL_Texture* texCard_ = nullptr;
    SDL_Texture* texBorder_ = nullptr;
    SDL_Texture* texBeam_ = nullptr;
    SDL_Texture* texGlow_ = nullptr;

    struct FastGlyph {
        SDL_Texture* fg = nullptr;
        SDL_Texture* out = nullptr;
        int w = 0, h = 0;
        int outW = 0, outH = 0;
        int adv = 0; // logical advance width
    };
    std::array<FastGlyph, 128> hudGlyphs_{};
    void buildFastHudGlyphs();

    std::unordered_map<std::string, CachedText> textCache_;
    uint32_t frameCounter_ = 0;
};
