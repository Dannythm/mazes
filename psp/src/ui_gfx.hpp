#pragma once
#include <SDL.h>
#include <SDL_ttf.h>
#include <array>
#include <cstdint>
#include <string>
#include <unordered_map>
#include "campaign.hpp"
#include "save.hpp"

enum class FontSize {
    Title = 0,   // 20px bold
    Heading = 1, // 14px bold
    Body = 2,    // 11px bold
    Small = 3    // 9px bold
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

class UiGfx {
public:
    static constexpr int SCREEN_W = 480;
    static constexpr int SCREEN_H = 272;

    UiGfx() = default;
    ~UiGfx();

    bool init(SDL_Renderer* r);
    void shutdown();

    static ThemePalette paletteFor(ThemeId theme, int storyWorldId = 0);

    void drawText(int x, int y, const std::string& text, FontSize sz,
                  SDL_Color col, bool shadow = true);
    void drawTextCentered(int cx, int y, const std::string& text, FontSize sz,
                          SDL_Color col, bool shadow = true);
    void drawTextRight(int rx, int y, const std::string& text, FontSize sz,
                       SDL_Color col, bool shadow = true);
    int measureTextWidth(const std::string& text, FontSize sz);

    void drawBackdrop(ThemeId theme, int storyWorldId, uint32_t nowMs);

    void drawGlassCard(int x, int y, int w, int h, int radius,
                       SDL_Color fill, SDL_Color border,
                       bool highlighted = false, SDL_Color glowCol = {255, 255, 255, 255});
    void drawPill(int x, int y, int w, int h, const std::string& label,
                  bool active, const ThemePalette& pal, FontSize sz = FontSize::Body);

    void drawRoundedSegment(float x1, float y1, float x2, float y2, int thickness, SDL_Color col);
    void drawSoftCircle(int cx, int cy, int r, SDL_Color col);

    SDL_Texture* avatarTex(AvatarId a) const;
    SDL_Texture* starOnTex() const { return texStarOn_; }
    SDL_Texture* starOffTex() const { return texStarOff_; }
    SDL_Texture* trophyTex() const { return texTrophy_; }
    SDL_Texture* flagTex() const { return texFlag_; }
    SDL_Texture* lockTex() const { return texLock_; }
    SDL_Texture* mouseTex() const { return texMouse_; }
    SDL_Texture* snakeTex() const { return texSnake_; }
    SDL_Texture* medalTex() const { return texMedal_; }
    SDL_Texture* backdropTex(ThemeId t) const;
    SDL_Texture* worldTex(int worldId); // Lazy-loaded & cached for all 21 Worlds!

    void drawSprite(SDL_Texture* tex, int cx, int cy, int size, uint8_t alpha = 255);
    void drawSpriteRect(SDL_Texture* tex, int x, int y, int w, int h, uint8_t alpha = 255);

private:
    struct CachedText {
        SDL_Texture* tex = nullptr;
        int w = 0;
        int h = 0;
        uint32_t lastUseFrame = 0;
    };

    const CachedText* getOrRenderText(const std::string& text, FontSize sz, SDL_Color col);
    SDL_Texture* loadEmbeddedTexture(const unsigned char* data, unsigned int len);

    SDL_Renderer* r_ = nullptr;
    std::array<TTF_Font*, 4> fonts_{nullptr, nullptr, nullptr, nullptr};
    std::array<SDL_Texture*, THEME_COUNT> texBg_{nullptr, nullptr, nullptr, nullptr};
    std::array<SDL_Texture*, AVATAR_COUNT> texAvatars_{nullptr, nullptr, nullptr, nullptr, nullptr, nullptr};
    std::array<SDL_Texture*, STORY_MAX_WORLDS> texWorlds_{};

    SDL_Texture* texStarOn_ = nullptr;
    SDL_Texture* texStarOff_ = nullptr;
    SDL_Texture* texTrophy_ = nullptr;
    SDL_Texture* texFlag_ = nullptr;
    SDL_Texture* texLock_ = nullptr;
    SDL_Texture* texMouse_ = nullptr;
    SDL_Texture* texSnake_ = nullptr;
    SDL_Texture* texMedal_ = nullptr;

    std::unordered_map<std::string, CachedText> textCache_;
    uint32_t frameCounter_ = 0;
};
