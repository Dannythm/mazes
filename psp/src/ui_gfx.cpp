#include "ui_gfx.hpp"
#include "embedded_assets.hpp"
#include <SDL_image.h>
#include <SDL2_gfxPrimitives.h>
#include <algorithm>
#include <cmath>
#include <cstdio>

UiGfx::~UiGfx() {
    shutdown();
}

SDL_Texture* UiGfx::loadEmbeddedTexture(const unsigned char* data, unsigned int len) {
    SDL_RWops* rw = SDL_RWFromConstMem(data, static_cast<int>(len));
    if (!rw) return nullptr;
    SDL_Texture* tex = IMG_LoadTexture_RW(r_, rw, 1);
    if (tex) SDL_SetTextureBlendMode(tex, SDL_BLENDMODE_BLEND);
    return tex;
}

bool UiGfx::init(SDL_Renderer* r) {
    r_ = r;
    if (!r_) return false;
    SDL_SetHint(SDL_HINT_RENDER_SCALE_QUALITY, "1");
    if (TTF_Init() != 0) return false;
    IMG_Init(IMG_INIT_PNG | IMG_INIT_JPG);

    static constexpr int FONT_PTS[4] = {20, 14, 11, 9};
    for (int i = 0; i < 4; ++i) {
        SDL_RWops* rw = SDL_RWFromConstMem(assets::ASSET_FONT_TTF,
                                           static_cast<int>(assets::ASSET_FONT_TTF_len));
        fonts_[i] = TTF_OpenFontRW(rw, 1, FONT_PTS[i]);
        if (!fonts_[i]) return false;
    }

    texBg_[0] = loadEmbeddedTexture(assets::ASSET_BG_SPACE,  assets::ASSET_BG_SPACE_len);
    texBg_[1] = loadEmbeddedTexture(assets::ASSET_BG_MAGIC,  assets::ASSET_BG_MAGIC_len);
    texBg_[2] = loadEmbeddedTexture(assets::ASSET_BG_FOREST, assets::ASSET_BG_FOREST_len);
    texBg_[3] = loadEmbeddedTexture(assets::ASSET_BG_SUNSET, assets::ASSET_BG_SUNSET_len);

    texAvatars_[0] = loadEmbeddedTexture(assets::ASSET_AVATAR_UNICORN, assets::ASSET_AVATAR_UNICORN_len);
    texAvatars_[1] = loadEmbeddedTexture(assets::ASSET_AVATAR_FAIRY,   assets::ASSET_AVATAR_FAIRY_len);
    texAvatars_[2] = loadEmbeddedTexture(assets::ASSET_AVATAR_WAND,    assets::ASSET_AVATAR_WAND_len);
    texAvatars_[3] = loadEmbeddedTexture(assets::ASSET_AVATAR_ROCKET,  assets::ASSET_AVATAR_ROCKET_len);
    texAvatars_[4] = loadEmbeddedTexture(assets::ASSET_AVATAR_DINO,    assets::ASSET_AVATAR_DINO_len);
    texAvatars_[5] = loadEmbeddedTexture(assets::ASSET_AVATAR_CAR,     assets::ASSET_AVATAR_CAR_len);

    texStarOn_  = loadEmbeddedTexture(assets::ASSET_ICON_STAR_ON,  assets::ASSET_ICON_STAR_ON_len);
    texStarOff_ = loadEmbeddedTexture(assets::ASSET_ICON_STAR_OFF, assets::ASSET_ICON_STAR_OFF_len);
    texTrophy_  = loadEmbeddedTexture(assets::ASSET_ICON_TROPHY,   assets::ASSET_ICON_TROPHY_len);
    texFlag_    = loadEmbeddedTexture(assets::ASSET_ICON_FLAG,     assets::ASSET_ICON_FLAG_len);
    texLock_    = loadEmbeddedTexture(assets::ASSET_ICON_LOCK,     assets::ASSET_ICON_LOCK_len);
    texMouse_   = loadEmbeddedTexture(assets::ASSET_ICON_MOUSE,    assets::ASSET_ICON_MOUSE_len);
    texSnake_   = loadEmbeddedTexture(assets::ASSET_ICON_SNAKE,    assets::ASSET_ICON_SNAKE_len);
    texMedal_   = loadEmbeddedTexture(assets::ASSET_ICON_MEDAL,    assets::ASSET_ICON_MEDAL_len);
    texWorlds_.fill(nullptr);
    return true;
}

void UiGfx::shutdown() {
    for (auto& kv : textCache_) if (kv.second.tex) SDL_DestroyTexture(kv.second.tex);
    textCache_.clear();

    for (auto& t : texBg_)      { if (t) { SDL_DestroyTexture(t); t = nullptr; } }
    for (auto& t : texAvatars_) { if (t) { SDL_DestroyTexture(t); t = nullptr; } }
    for (auto& t : texWorlds_)  { if (t) { SDL_DestroyTexture(t); t = nullptr; } }
    auto destroyOne = [](SDL_Texture*& t) { if (t) { SDL_DestroyTexture(t); t = nullptr; } };
    destroyOne(texStarOn_);
    destroyOne(texStarOff_);
    destroyOne(texTrophy_);
    destroyOne(texFlag_);
    destroyOne(texLock_);
    destroyOne(texMouse_);
    destroyOne(texSnake_);
    destroyOne(texMedal_);

    for (auto& f : fonts_) if (f) { TTF_CloseFont(f); f = nullptr; }
    IMG_Quit();
    TTF_Quit();
    r_ = nullptr;
}

SDL_Texture* UiGfx::worldTex(int worldId) {
    int idx = std::clamp(worldId, 1, STORY_MAX_WORLDS) - 1;
    if (texWorlds_[idx]) return texWorlds_[idx];

    struct Blob { const unsigned char* ptr; unsigned int len; };
    static const Blob WORLD_BLOBS[STORY_MAX_WORLDS] = {
        {assets::ASSET_WORLD_1,  assets::ASSET_WORLD_1_len},
        {assets::ASSET_WORLD_2,  assets::ASSET_WORLD_2_len},
        {assets::ASSET_WORLD_3,  assets::ASSET_WORLD_3_len},
        {assets::ASSET_WORLD_4,  assets::ASSET_WORLD_4_len},
        {assets::ASSET_WORLD_5,  assets::ASSET_WORLD_5_len},
        {assets::ASSET_WORLD_6,  assets::ASSET_WORLD_6_len},
        {assets::ASSET_WORLD_7,  assets::ASSET_WORLD_7_len},
        {assets::ASSET_WORLD_8,  assets::ASSET_WORLD_8_len},
        {assets::ASSET_WORLD_9,  assets::ASSET_WORLD_9_len},
        {assets::ASSET_WORLD_10, assets::ASSET_WORLD_10_len},
        {assets::ASSET_WORLD_11, assets::ASSET_WORLD_11_len},
        {assets::ASSET_WORLD_12, assets::ASSET_WORLD_12_len},
        {assets::ASSET_WORLD_13, assets::ASSET_WORLD_13_len},
        {assets::ASSET_WORLD_14, assets::ASSET_WORLD_14_len},
        {assets::ASSET_WORLD_15, assets::ASSET_WORLD_15_len},
        {assets::ASSET_WORLD_16, assets::ASSET_WORLD_16_len},
        {assets::ASSET_WORLD_17, assets::ASSET_WORLD_17_len},
        {assets::ASSET_WORLD_18, assets::ASSET_WORLD_18_len},
        {assets::ASSET_WORLD_19, assets::ASSET_WORLD_19_len},
        {assets::ASSET_WORLD_20, assets::ASSET_WORLD_20_len},
        {assets::ASSET_WORLD_21, assets::ASSET_WORLD_21_len},
    };
    texWorlds_[idx] = loadEmbeddedTexture(WORLD_BLOBS[idx].ptr, WORLD_BLOBS[idx].len);
    return texWorlds_[idx];
}

ThemePalette UiGfx::paletteFor(ThemeId theme, int storyWorldId) {
    ThemePalette base;
    switch (theme) {
        case ThemeId::Magic:
            base = {
                {248, 196, 232, 255}, {178, 194, 242, 255},
                {255, 246, 252, 228}, {255, 226, 245, 246},
                {194, 108, 218, 235}, {255, 249, 253, 238},
                {155, 72, 186, 255},  {122, 46, 156, 255},
                {238, 72, 154, 255},  {255, 118, 188, 92},
                {168, 76, 198, 255},  {238, 72, 154, 255},
                {245, 182, 24, 255},  {58, 26, 78, 255},
                {124, 78, 146, 255},  {255, 255, 255, 255}, true
            };
            break;
        case ThemeId::Forest:
            base = {
                {14, 38, 30, 255},   {10, 24, 20, 255},
                {18, 48, 38, 218},   {32, 82, 62, 238},
                {85, 239, 196, 215}, {15, 36, 28, 232},
                {88, 238, 194, 255}, {0, 188, 148, 255},
                {255, 220, 102, 255},{255, 200, 62, 85},
                {64, 228, 174, 255}, {255, 214, 82, 255},
                {255, 214, 64, 255}, {240, 255, 248, 255},
                {156, 212, 192, 255},{12, 28, 22, 255}, false
            };
            break;
        case ThemeId::Sunset:
            base = {
                {36, 16, 48, 255},   {62, 22, 42, 255},
                {46, 20, 56, 218},   {82, 34, 72, 238},
                {255, 138, 101, 225},{30, 16, 40, 232},
                {255, 154, 118, 255},{255, 98, 134, 255},
                {116, 232, 255, 255},{78, 204, 255, 88},
                {255, 132, 92, 255}, {255, 204, 92, 255},
                {255, 214, 68, 255}, {255, 246, 242, 255},
                {226, 172, 186, 255},{28, 12, 32, 255}, false
            };
            break;
        case ThemeId::Space:
        default:
            base = {
                {12, 22, 34, 255},   {16, 30, 46, 255},
                {18, 32, 48, 216},   {26, 56, 78, 238},
                {0, 212, 212, 210},  {16, 26, 38, 234},
                {102, 242, 236, 255},{0, 214, 216, 255},
                {0, 228, 218, 255},  {0, 214, 216, 88},
                {0, 222, 220, 255},  {253, 203, 110, 255},
                {255, 214, 68, 255}, {240, 250, 255, 255},
                {154, 188, 210, 255},{10, 22, 32, 255}, false
            };
            break;
    }

    // Apply each Story World's signature I Love Hue biome palette!
    if (storyWorldId >= 1 && storyWorldId <= STORY_MAX_WORLDS) {
        const auto& w = campaign::getWorld(storyWorldId);
        const auto& b = base.isLight ? w.lightBiome : w.darkBiome;
        base.mazeFloor = {b.bg.r, b.bg.g, b.bg.b, 236};
        base.wall = b.wall;
        base.outerWall = b.outer;
        base.trail = b.trail;
        base.trailGlow = {b.trail.r, b.trail.g, b.trail.b, 86};
        base.accent = b.accent;
        base.cardBorder = {b.wall.r, b.wall.g, b.wall.b, 210};
    }
    return base;
}

const UiGfx::CachedText* UiGfx::getOrRenderText(const std::string& text, FontSize sz, SDL_Color col) {
    if (text.empty()) return nullptr;
    int idx = static_cast<int>(sz);
    if (!fonts_[idx]) return nullptr;

    char keyBuf[48];
    std::snprintf(keyBuf, sizeof(keyBuf), "%d_%02x%02x%02x%02x|", idx, col.r, col.g, col.b, col.a);
    std::string key = std::string(keyBuf) + text;

    auto it = textCache_.find(key);
    if (it != textCache_.end()) {
        it->second.lastUseFrame = frameCounter_;
        return &it->second;
    }

    if (textCache_.size() >= 150) {
        auto oldest = textCache_.begin();
        for (auto iter = textCache_.begin(); iter != textCache_.end(); ++iter) {
            if (iter->second.lastUseFrame < oldest->second.lastUseFrame) oldest = iter;
        }
        if (oldest->second.tex) SDL_DestroyTexture(oldest->second.tex);
        textCache_.erase(oldest);
    }

    SDL_Surface* surf = TTF_RenderUTF8_Blended(fonts_[idx], text.c_str(), col);
    if (!surf) return nullptr;
    SDL_Texture* tex = SDL_CreateTextureFromSurface(r_, surf);
    int w = surf->w, h = surf->h;
    SDL_FreeSurface(surf);
    if (!tex) return nullptr;

    SDL_SetTextureBlendMode(tex, SDL_BLENDMODE_BLEND);
    auto inserted = textCache_.emplace(key, CachedText{tex, w, h, frameCounter_});
    return &inserted.first->second;
}

int UiGfx::measureTextWidth(const std::string& text, FontSize sz) {
    int idx = static_cast<int>(sz);
    if (!fonts_[idx] || text.empty()) return 0;
    int w = 0, h = 0;
    TTF_SizeUTF8(fonts_[idx], text.c_str(), &w, &h);
    return w;
}

void UiGfx::drawText(int x, int y, const std::string& text, FontSize sz, SDL_Color col, bool shadow) {
    if (shadow) {
        SDL_Color sh{0, 0, 0, static_cast<uint8_t>(col.a * 2 / 3)};
        if (const CachedText* st = getOrRenderText(text, sz, sh)) {
            SDL_Rect dst{x + 1, y + 1, st->w, st->h};
            SDL_RenderCopy(r_, st->tex, nullptr, &dst);
        }
    }
    if (const CachedText* ct = getOrRenderText(text, sz, col)) {
        SDL_Rect dst{x, y, ct->w, ct->h};
        SDL_RenderCopy(r_, ct->tex, nullptr, &dst);
    }
}

void UiGfx::drawTextCentered(int cx, int y, const std::string& text, FontSize sz, SDL_Color col, bool shadow) {
    drawText(cx - measureTextWidth(text, sz) / 2, y, text, sz, col, shadow);
}

void UiGfx::drawTextRight(int rx, int y, const std::string& text, FontSize sz, SDL_Color col, bool shadow) {
    drawText(rx - measureTextWidth(text, sz), y, text, sz, col, shadow);
}

SDL_Texture* UiGfx::avatarTex(AvatarId a) const {
    return texAvatars_[std::clamp(static_cast<int>(a), 0, AVATAR_COUNT - 1)];
}

SDL_Texture* UiGfx::backdropTex(ThemeId t) const {
    return texBg_[std::clamp(static_cast<int>(t), 0, THEME_COUNT - 1)];
}

void UiGfx::drawBackdrop(ThemeId theme, int storyWorldId, uint32_t nowMs) {
    ++frameCounter_;
    SDL_Texture* bg = nullptr;
    if (storyWorldId >= 1 && storyWorldId <= STORY_MAX_WORLDS) {
        bg = worldTex(storyWorldId);
    }
    if (!bg) bg = backdropTex(theme);

    if (bg) {
        SDL_Rect full{0, 0, SCREEN_W, SCREEN_H};
        SDL_RenderCopy(r_, bg, nullptr, &full);
        // Subtle atmospheric veil so UI & maze pop crisply over detailed world artwork
        if (storyWorldId >= 1) {
            ThemePalette pal = paletteFor(theme, storyWorldId);
            SDL_SetRenderDrawBlendMode(r_, SDL_BLENDMODE_BLEND);
            SDL_SetRenderDrawColor(r_, pal.isLight ? 248 : 8, pal.isLight ? 242 : 12, pal.isLight ? 252 : 20,
                                   pal.isLight ? 150 : 145);
            SDL_RenderFillRect(r_, &full);
        }
    } else {
        ThemePalette pal = paletteFor(theme, storyWorldId);
        SDL_SetRenderDrawColor(r_, pal.bgTop.r, pal.bgTop.g, pal.bgTop.b, 255);
        SDL_RenderClear(r_);
    }

    ThemePalette pal = paletteFor(theme, storyWorldId);
    float t = nowMs * 0.001f;
    for (int i = 0; i < 12; ++i) {
        float seed = static_cast<float>(i) * 1.73f;
        float x = std::fmod((i * 44.0f + t * (5.0f + (i % 4) * 2.0f)), static_cast<float>(SCREEN_W + 20)) - 10.0f;
        float y = 24.0f + std::fmod(i * 57.0f, 224.0f) + std::sin(t * 1.4f + seed) * 8.0f;
        int rad = 2 + (i % 3);
        uint8_t a = static_cast<uint8_t>(24 + 20 * (0.5f + 0.5f * std::sin(t * 2.1f + seed)));
        filledCircleRGBA(r_, static_cast<Sint16>(x), static_cast<Sint16>(y),
                         static_cast<Sint16>(rad), pal.accent.r, pal.accent.g, pal.accent.b, a);
    }
}

void UiGfx::drawGlassCard(int x, int y, int w, int h, int radius,
                          SDL_Color fill, SDL_Color border,
                          bool highlighted, SDL_Color glowCol) {
    Sint16 x1 = static_cast<Sint16>(x), y1 = static_cast<Sint16>(y);
    Sint16 x2 = static_cast<Sint16>(x + w), y2 = static_cast<Sint16>(y + h);
    Sint16 rad = static_cast<Sint16>(std::min({radius, w / 2, h / 2}));

    roundedBoxRGBA(r_, x1 + 2, y1 + 3, x2 + 2, y2 + 3, rad, 0, 0, 0, 70);
    if (highlighted) {
        roundedBoxRGBA(r_, x1 - 2, y1 - 2, x2 + 2, y2 + 2, rad + 2,
                       glowCol.r, glowCol.g, glowCol.b, 88);
    }
    roundedBoxRGBA(r_, x1, y1, x2, y2, rad, fill.r, fill.g, fill.b, fill.a);
    int sheenH = std::max(4, h / 3);
    if (sheenH >= 4 && w > 12) {
        roundedBoxRGBA(r_, x1 + 2, y1 + 2, x2 - 2, y1 + sheenH,
                       static_cast<Sint16>(std::max(2, rad - 1)),
                       255, 255, 255, highlighted ? 36 : 20);
    }
    roundedRectangleRGBA(r_, x1, y1, x2, y2, rad, border.r, border.g, border.b, border.a);
    if (highlighted) {
        roundedRectangleRGBA(r_, x1 + 1, y1 + 1, x2 - 1, y2 - 1,
                             static_cast<Sint16>(std::max(1, rad - 1)),
                             glowCol.r, glowCol.g, glowCol.b, 232);
    }
}

void UiGfx::drawPill(int x, int y, int w, int h, const std::string& label,
                     bool active, const ThemePalette& pal, FontSize sz) {
    SDL_Color fill = active ? pal.accent : pal.cardFill;
    SDL_Color border = active ? SDL_Color{255, 255, 255, 235} : pal.cardBorder;
    SDL_Color txt = active ? pal.textOnAccent : pal.textPrimary;
    drawGlassCard(x, y, w, h, h / 2, fill, border, active, pal.accent);
    int textH = (sz == FontSize::Heading) ? 16 : ((sz == FontSize::Body) ? 13 : 11);
    drawTextCentered(x + w / 2, y + (h - textH) / 2, label, sz, txt, !active && !pal.isLight);
}

void UiGfx::drawRoundedSegment(float x1, float y1, float x2, float y2, int thickness, SDL_Color col) {
    Sint16 sx1 = static_cast<Sint16>(std::round(x1));
    Sint16 sy1 = static_cast<Sint16>(std::round(y1));
    Sint16 sx2 = static_cast<Sint16>(std::round(x2));
    Sint16 sy2 = static_cast<Sint16>(std::round(y2));
    Uint8 w = static_cast<Uint8>(std::clamp(thickness, 1, 20));
    thickLineRGBA(r_, sx1, sy1, sx2, sy2, w, col.r, col.g, col.b, col.a);
    if (thickness >= 3) {
        Sint16 cap = static_cast<Sint16>(thickness / 2);
        filledCircleRGBA(r_, sx1, sy1, cap, col.r, col.g, col.b, col.a);
        filledCircleRGBA(r_, sx2, sy2, cap, col.r, col.g, col.b, col.a);
    }
}

void UiGfx::drawSoftCircle(int cx, int cy, int rad, SDL_Color col) {
    if (rad <= 0) return;
    filledCircleRGBA(r_, static_cast<Sint16>(cx), static_cast<Sint16>(cy),
                     static_cast<Sint16>(rad), col.r, col.g, col.b, col.a);
}

void UiGfx::drawSprite(SDL_Texture* tex, int cx, int cy, int size, uint8_t alpha) {
    if (!tex || size <= 0) return;
    SDL_SetTextureAlphaMod(tex, alpha);
    SDL_Rect dst{cx - size / 2, cy - size / 2, size, size};
    SDL_RenderCopy(r_, tex, nullptr, &dst);
    if (alpha != 255) SDL_SetTextureAlphaMod(tex, 255);
}

void UiGfx::drawSpriteRect(SDL_Texture* tex, int x, int y, int w, int h, uint8_t alpha) {
    if (!tex) return;
    SDL_SetTextureAlphaMod(tex, alpha);
    SDL_Rect dst{x, y, w, h};
    SDL_RenderCopy(r_, tex, nullptr, &dst);
    if (alpha != 255) SDL_SetTextureAlphaMod(tex, 255);
}
