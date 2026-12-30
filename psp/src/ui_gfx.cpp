#include "ui_gfx.hpp"
#include "embedded_assets.hpp"
#include <SDL_image.h>
#include <algorithm>
#include <cmath>
#include <cstdio>

UiGfx::~UiGfx() {
    shutdown();
}

SDL_Texture* UiGfx::createTextureABGR8888(SDL_Surface* surf, bool linear) {
    if (!surf) return nullptr;
    // CRITICAL PSP FIX: SDL_render_psp.c lists {BGR565, ABGR1555, ABGR4444, ABGR8888}.
    // TTF_RenderUTF8_Blended produces ARGB8888, which SDL_CreateTextureFromSurface silently
    // downgrades to 1-bit alpha ABGR1555 on PSP! Converting to native ABGR8888 (GU_PSM_8888)
    // preserves full 256-level hardware alpha anti-aliasing!
    SDL_Surface* conv = (surf->format->format == SDL_PIXELFORMAT_ABGR8888)
        ? surf
        : SDL_ConvertSurfaceFormat(surf, SDL_PIXELFORMAT_ABGR8888, 0);
    if (!conv) return nullptr;

    int tw = std::min(conv->w, PSP_MAX_TEX_DIM);
    int th = std::min(conv->h, PSP_MAX_TEX_DIM);
    SDL_SetHint(SDL_HINT_RENDER_SCALE_QUALITY, linear ? "1" : "0");
    SDL_Texture* tex = SDL_CreateTexture(r_, SDL_PIXELFORMAT_ABGR8888,
                                         SDL_TEXTUREACCESS_STATIC, tw, th);
    if (tex) {
        SDL_UpdateTexture(tex, nullptr, conv->pixels, conv->pitch);
        SDL_SetTextureBlendMode(tex, SDL_BLENDMODE_BLEND);
    }
    if (conv != surf) SDL_FreeSurface(conv);
    return tex;
}

UiGfx::TiledTex UiGfx::createTiledABGR8888(SDL_Surface* surf, bool linear) {
    TiledTex res;
    if (!surf || surf->w <= 0 || surf->h <= 0) return res;
    SDL_Surface* conv = (surf->format->format == SDL_PIXELFORMAT_ABGR8888)
        ? surf
        : SDL_ConvertSurfaceFormat(surf, SDL_PIXELFORMAT_ABGR8888, 0);
    if (!conv) return res;

    int th = std::min(conv->h, PSP_MAX_TEX_DIM);
    res.h = th;
    SDL_SetHint(SDL_HINT_RENDER_SCALE_QUALITY, linear ? "1" : "0");

    if (conv->w <= PSP_MAX_TEX_DIM) {
        res.wL = conv->w;
        res.left = SDL_CreateTexture(r_, SDL_PIXELFORMAT_ABGR8888, SDL_TEXTUREACCESS_STATIC, res.wL, th);
        if (res.left) {
            SDL_UpdateTexture(res.left, nullptr, conv->pixels, conv->pitch);
            SDL_SetTextureBlendMode(res.left, SDL_BLENDMODE_BLEND);
        }
    } else {
        // Split wide 2x HD string across two <=512px PSP GU textures!
        res.wL = PSP_MAX_TEX_DIM;
        res.wR = std::min(conv->w - PSP_MAX_TEX_DIM, PSP_MAX_TEX_DIM);
        res.left = SDL_CreateTexture(r_, SDL_PIXELFORMAT_ABGR8888, SDL_TEXTUREACCESS_STATIC, res.wL, th);
        if (res.left) {
            SDL_UpdateTexture(res.left, nullptr, conv->pixels, conv->pitch);
            SDL_SetTextureBlendMode(res.left, SDL_BLENDMODE_BLEND);
        }
        if (res.wR > 0) {
            res.right = SDL_CreateTexture(r_, SDL_PIXELFORMAT_ABGR8888, SDL_TEXTUREACCESS_STATIC, res.wR, th);
            if (res.right) {
                const uint8_t* rightPtr = static_cast<const uint8_t*>(conv->pixels) + PSP_MAX_TEX_DIM * 4;
                SDL_UpdateTexture(res.right, nullptr, rightPtr, conv->pitch);
                SDL_SetTextureBlendMode(res.right, SDL_BLENDMODE_BLEND);
            }
        }
    }

    if (conv != surf) SDL_FreeSurface(conv);
    return res;
}

void UiGfx::drawTiled(const TiledTex& t, float x, float y, float scale, SDL_Color mod, uint8_t alpha) {
    if (!t.left) return;
    SDL_SetTextureColorMod(t.left, mod.r, mod.g, mod.b);
    SDL_SetTextureAlphaMod(t.left, alpha);
    SDL_FRect dstL{x, y, static_cast<float>(t.wL) * scale, static_cast<float>(t.h) * scale};
    SDL_RenderCopyF(r_, t.left, nullptr, &dstL);
    SDL_SetTextureColorMod(t.left, 255, 255, 255);
    SDL_SetTextureAlphaMod(t.left, 255);

    if (t.right && t.wR > 0) {
        SDL_SetTextureColorMod(t.right, mod.r, mod.g, mod.b);
        SDL_SetTextureAlphaMod(t.right, alpha);
        SDL_FRect dstR{x + static_cast<float>(t.wL) * scale, y, static_cast<float>(t.wR) * scale, static_cast<float>(t.h) * scale};
        SDL_RenderCopyF(r_, t.right, nullptr, &dstR);
        SDL_SetTextureColorMod(t.right, 255, 255, 255);
        SDL_SetTextureAlphaMod(t.right, 255);
    }
}

SDL_Texture* UiGfx::loadEmbeddedTexture(const unsigned char* data, unsigned int len, bool linear) {
    SDL_RWops* rw = SDL_RWFromConstMem(data, static_cast<int>(len));
    if (!rw) return nullptr;
    SDL_Surface* surf = IMG_Load_RW(rw, 1);
    if (!surf) return nullptr;
    SDL_Texture* tex = createTextureABGR8888(surf, linear);
    SDL_FreeSurface(surf);
    return tex;
}

SDL_Texture* UiGfx::loadOpaqueBackdrop(const unsigned char* data, unsigned int len) {
    // Opaque 480x272 JPEGs have no alpha -> native BGR565 halves RAM/VRAM usage (512 KB vs 1 MB)!
    // NOTE: Must still set SDL_BLENDMODE_BLEND so SDL_render_psp keeps GU_BLEND enabled for
    // subsequent untextured SDL_RenderGeometry passes (vignette & XMB silk waves)!
    SDL_SetHint(SDL_HINT_RENDER_SCALE_QUALITY, "1");
    SDL_RWops* rw = SDL_RWFromConstMem(data, static_cast<int>(len));
    if (!rw) return nullptr;
    SDL_Texture* tex = IMG_LoadTexture_RW(r_, rw, 1);
    if (tex) SDL_SetTextureBlendMode(tex, SDL_BLENDMODE_BLEND);
    return tex;
}

bool UiGfx::init(SDL_Renderer* r) {
    r_ = r;
    if (!r_) return false;

    if (TTF_Init() != 0) return false;
    IMG_Init(IMG_INIT_PNG | IMG_INIT_JPG);

    // 2x HD supersampled typography (Bold for Title/Heading/Body, Regular for crisp Small/subtitles!)
    static constexpr int FONT_PTS_2X[4] = {38, 29, 24, 22};
    static constexpr int OUTLINE_2X[4]  = {3, 2, 2, 0};
    for (int i = 0; i < 4; ++i) {
        const unsigned char* blob = (i == 3) ? assets::ASSET_FONT_REG_TTF : assets::ASSET_FONT_TTF;
        int blobLen = static_cast<int>((i == 3) ? assets::ASSET_FONT_REG_TTF_len : assets::ASSET_FONT_TTF_len);

        SDL_RWops* rw1 = SDL_RWFromConstMem(blob, blobLen);
        fonts_[i] = TTF_OpenFontRW(rw1, 1, FONT_PTS_2X[i]);
        if (!fonts_[i]) return false;
        TTF_SetFontHinting(fonts_[i], TTF_HINTING_LIGHT);

        if (OUTLINE_2X[i] > 0) {
            SDL_RWops* rw2 = SDL_RWFromConstMem(blob, blobLen);
            fontsOut_[i] = TTF_OpenFontRW(rw2, 1, FONT_PTS_2X[i]);
            if (!fontsOut_[i]) return false;
            TTF_SetFontHinting(fontsOut_[i], TTF_HINTING_LIGHT);
            TTF_SetFontOutline(fontsOut_[i], OUTLINE_2X[i]);
        } else {
            fontsOut_[i] = nullptr;
        }
    }

    // Backdrops are lazy-loaded on demand (keeps only active theme in RAM -> saves 3.5+ MB on PSP!)
    texBg_.fill(nullptr);

    texAvatars_[0] = loadEmbeddedTexture(assets::ASSET_AVATAR_UNICORN, assets::ASSET_AVATAR_UNICORN_len);
    texAvatars_[1] = loadEmbeddedTexture(assets::ASSET_AVATAR_FAIRY,   assets::ASSET_AVATAR_FAIRY_len);
    texAvatars_[2] = loadEmbeddedTexture(assets::ASSET_AVATAR_WAND,    assets::ASSET_AVATAR_WAND_len);
    texAvatars_[3] = loadEmbeddedTexture(assets::ASSET_AVATAR_ROCKET,  assets::ASSET_AVATAR_ROCKET_len);
    texAvatars_[4] = loadEmbeddedTexture(assets::ASSET_AVATAR_DINO,    assets::ASSET_AVATAR_DINO_len);
    texAvatars_[5] = loadEmbeddedTexture(assets::ASSET_AVATAR_CAR,     assets::ASSET_AVATAR_CAR_len);

    texBtns_[0] = loadEmbeddedTexture(assets::ASSET_BTN_CROSS,    assets::ASSET_BTN_CROSS_len);
    texBtns_[1] = loadEmbeddedTexture(assets::ASSET_BTN_CIRCLE,   assets::ASSET_BTN_CIRCLE_len);
    texBtns_[2] = loadEmbeddedTexture(assets::ASSET_BTN_TRIANGLE, assets::ASSET_BTN_TRIANGLE_len);
    texBtns_[3] = loadEmbeddedTexture(assets::ASSET_BTN_SQUARE,   assets::ASSET_BTN_SQUARE_len);
    texBtns_[4] = loadEmbeddedTexture(assets::ASSET_BTN_L,        assets::ASSET_BTN_L_len);
    texBtns_[5] = loadEmbeddedTexture(assets::ASSET_BTN_R,        assets::ASSET_BTN_R_len);

    texStarOn_  = loadEmbeddedTexture(assets::ASSET_ICON_STAR_ON,  assets::ASSET_ICON_STAR_ON_len);
    texStarOff_ = loadEmbeddedTexture(assets::ASSET_ICON_STAR_OFF, assets::ASSET_ICON_STAR_OFF_len);
    texTrophy_  = loadEmbeddedTexture(assets::ASSET_ICON_TROPHY,   assets::ASSET_ICON_TROPHY_len);
    texFlag_    = loadEmbeddedTexture(assets::ASSET_ICON_FLAG,     assets::ASSET_ICON_FLAG_len);
    texLock_    = loadEmbeddedTexture(assets::ASSET_ICON_LOCK,     assets::ASSET_ICON_LOCK_len);
    texMouse_   = loadEmbeddedTexture(assets::ASSET_ICON_MOUSE,    assets::ASSET_ICON_MOUSE_len);
    texSnake_   = loadEmbeddedTexture(assets::ASSET_ICON_SNAKE,    assets::ASSET_ICON_SNAKE_len);
    texMedal_   = loadEmbeddedTexture(assets::ASSET_ICON_MEDAL,    assets::ASSET_ICON_MEDAL_len);

    texCard_    = loadEmbeddedTexture(assets::ASSET_UI_CARD,   assets::ASSET_UI_CARD_len);
    texBorder_  = loadEmbeddedTexture(assets::ASSET_UI_BORDER, assets::ASSET_UI_BORDER_len);
    texBeam_    = loadEmbeddedTexture(assets::ASSET_BEAM,      assets::ASSET_BEAM_len);
    texGlow_    = loadEmbeddedTexture(assets::ASSET_GLOW,      assets::ASSET_GLOW_len);
    texWorldThumbs_ = loadOpaqueBackdrop(assets::ASSET_WORLD_THUMBS, assets::ASSET_WORLD_THUMBS_len);
    texWorldActive_ = nullptr;
    activeWorldId_ = 0;
    buildFastHudGlyphs();
    return true;
}

void UiGfx::buildFastHudGlyphs() {
    TTF_Font* fgFont  = fonts_[static_cast<int>(FontSize::Body)];
    TTF_Font* outFont = fontsOut_[static_cast<int>(FontSize::Body)];
    if (!fgFont) return;

    static constexpr const char* CHARSET = "0123456789./:s ";
    SDL_Color white{255, 255, 255, 255};
    for (const char* p = CHARSET; *p; ++p) {
        unsigned char ch = static_cast<unsigned char>(*p);
        char s[2] = {*p, '\0'};
        int tw = 0, th = 0;
        TTF_SizeUTF8(fgFont, s, &tw, &th);
        FastGlyph& g = hudGlyphs_[ch];
        g.adv = std::max(1, (tw + FONT_SUPERSAMPLE - 1) / FONT_SUPERSAMPLE);
        if (ch == ' ') continue;

        if (SDL_Surface* surf = TTF_RenderUTF8_Blended(fgFont, s, white)) {
            g.fg = createTextureABGR8888(surf, true);
            g.w = surf->w;
            g.h = surf->h;
            SDL_FreeSurface(surf);
        }
        if (outFont) {
            if (SDL_Surface* os = TTF_RenderUTF8_Blended(outFont, s, white)) {
                g.out = createTextureABGR8888(os, true);
                g.outW = os->w;
                g.outH = os->h;
                SDL_FreeSurface(os);
            }
        }
    }
}

int UiGfx::measureFastHudWidth(const char* text) const {
    if (!text) return 0;
    int total = 0;
    for (const char* p = text; *p; ++p) {
        unsigned char ch = static_cast<unsigned char>(*p);
        if (ch < 128 && hudGlyphs_[ch].adv > 0) total += hudGlyphs_[ch].adv;
    }
    return total;
}

void UiGfx::drawFastHudText(int x, int y, const char* text, SDL_Color col, bool outlined) {
    if (!text) return;
    const float invS = 1.0f / static_cast<float>(FONT_SUPERSAMPLE);
    float curX = static_cast<float>(x);
    for (const char* p = text; *p; ++p) {
        unsigned char ch = static_cast<unsigned char>(*p);
        if (ch >= 128) continue;
        const FastGlyph& g = hudGlyphs_[ch];
        if (g.fg) {
            float lw = static_cast<float>(g.w) * invS;
            float lh = static_cast<float>(g.h) * invS;
            if (outlined && g.out) {
                float ow = static_cast<float>(g.outW) * invS;
                float oh = static_cast<float>(g.outH) * invS;
                float padX = (ow - lw) * 0.5f;
                float padY = (oh - lh) * 0.5f;
                SDL_SetTextureColorMod(g.out, 8, 12, 22);
                SDL_SetTextureAlphaMod(g.out, static_cast<uint8_t>(col.a * 0.88f));
                SDL_FRect ol{curX - padX, static_cast<float>(y) - padY, ow, oh};
                SDL_RenderCopyF(r_, g.out, nullptr, &ol);
                SDL_SetTextureColorMod(g.out, 255, 255, 255);
                SDL_SetTextureAlphaMod(g.out, 255);
            }
            SDL_SetTextureColorMod(g.fg, col.r, col.g, col.b);
            SDL_SetTextureAlphaMod(g.fg, col.a);
            SDL_FRect dst{curX, static_cast<float>(y), lw, lh};
            SDL_RenderCopyF(r_, g.fg, nullptr, &dst);
            SDL_SetTextureColorMod(g.fg, 255, 255, 255);
            SDL_SetTextureAlphaMod(g.fg, 255);
        }
        curX += static_cast<float>(g.adv);
    }
}

void UiGfx::shutdown() {
    for (auto& kv : textCache_) {
        kv.second.fg.destroy();
        kv.second.out.destroy();
    }
    textCache_.clear();
    for (auto& g : hudGlyphs_) {
        if (g.fg)  { SDL_DestroyTexture(g.fg);  g.fg = nullptr; }
        if (g.out) { SDL_DestroyTexture(g.out); g.out = nullptr; }
        g.w = g.h = g.outW = g.outH = g.adv = 0;
    }

    auto destroyArr = [](auto& arr) { for (auto& t : arr) if (t) { SDL_DestroyTexture(t); t = nullptr; } };
    destroyArr(texBg_);
    destroyArr(texAvatars_);
    destroyArr(texBtns_);

    auto destroyOne = [](SDL_Texture*& t) { if (t) { SDL_DestroyTexture(t); t = nullptr; } };
    destroyOne(texWorldActive_); activeWorldId_ = 0;
    destroyOne(texWorldThumbs_);
    destroyOne(texStarOn_); destroyOne(texStarOff_); destroyOne(texTrophy_);
    destroyOne(texFlag_);   destroyOne(texLock_);    destroyOne(texMouse_);
    destroyOne(texSnake_);  destroyOne(texMedal_);
    destroyOne(texCard_);   destroyOne(texBorder_);  destroyOne(texBeam_); destroyOne(texGlow_);

    for (auto& f : fonts_)    if (f) { TTF_CloseFont(f); f = nullptr; }
    for (auto& f : fontsOut_) if (f) { TTF_CloseFont(f); f = nullptr; }
    IMG_Quit();
    TTF_Quit();
    r_ = nullptr;
}

void UiGfx::drawWorldThumb(int worldId, int x, int y, int w, int h, uint8_t alpha) {
    if (!texWorldThumbs_) return;
    int idx = std::clamp(worldId, 1, STORY_MAX_WORLDS) - 1;
    int col = idx % 6;
    int row = idx / 6;
    SDL_Rect src{col * 64, row * 36, 64, 36};
    SDL_Rect dst{x, y, w, h};
    SDL_SetTextureAlphaMod(texWorldThumbs_, alpha);
    SDL_RenderCopy(r_, texWorldThumbs_, &src, &dst);
    if (alpha != 255) SDL_SetTextureAlphaMod(texWorldThumbs_, 255);
}

SDL_Texture* UiGfx::worldTex(int worldId) {
    int clamped = std::clamp(worldId, 1, STORY_MAX_WORLDS);
    if (texWorldActive_ && activeWorldId_ == clamped) return texWorldActive_;

    if (texWorldActive_) {
        SDL_DestroyTexture(texWorldActive_);
        texWorldActive_ = nullptr;
        activeWorldId_ = 0;
    }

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
    texWorldActive_ = loadOpaqueBackdrop(WORLD_BLOBS[clamped - 1].ptr, WORLD_BLOBS[clamped - 1].len);
    if (texWorldActive_) activeWorldId_ = clamped;
    return texWorldActive_;
}

ThemePalette UiGfx::paletteFor(ThemeId theme, int storyWorldId) {
    ThemePalette base;
    switch (theme) {
        case ThemeId::Magic:
            base = {
                {248, 196, 232, 255}, {178, 194, 242, 255},
                {255, 248, 253, 224}, {255, 232, 248, 244},
                {194, 108, 218, 235}, {255, 250, 254, 235},
                {155, 72, 186, 255},  {122, 46, 156, 255},
                {238, 72, 154, 255},  {255, 118, 188, 95},
                {168, 76, 198, 255},  {238, 72, 154, 255},
                {245, 182, 24, 255},  {52, 22, 72, 255},
                {116, 72, 140, 255},  {255, 255, 255, 255}, true
            };
            break;
        case ThemeId::Forest:
            base = {
                {14, 38, 30, 255},   {10, 24, 20, 255},
                {16, 44, 36, 212},   {28, 76, 58, 238},
                {85, 239, 196, 215}, {14, 34, 26, 228},
                {88, 238, 194, 255}, {0, 188, 148, 255},
                {255, 220, 102, 255},{255, 200, 62, 92},
                {64, 228, 174, 255}, {255, 214, 82, 255},
                {255, 214, 64, 255}, {242, 255, 249, 255},
                {166, 220, 200, 255},{12, 28, 22, 255}, false
            };
            break;
        case ThemeId::Sunset:
            base = {
                {36, 16, 48, 255},   {62, 22, 42, 255},
                {42, 18, 52, 214},   {78, 32, 68, 238},
                {255, 138, 101, 225},{28, 14, 38, 228},
                {255, 154, 118, 255},{255, 98, 134, 255},
                {116, 232, 255, 255},{78, 204, 255, 92},
                {255, 132, 92, 255}, {255, 204, 92, 255},
                {255, 214, 68, 255}, {255, 248, 244, 255},
                {230, 178, 192, 255},{28, 12, 32, 255}, false
            };
            break;
        case ThemeId::Space:
        default:
            base = {
                {12, 22, 34, 255},   {16, 30, 46, 255},
                {14, 28, 44, 210},   {24, 52, 76, 238},
                {0, 214, 218, 210},  {14, 24, 36, 230},
                {102, 242, 236, 255},{0, 214, 216, 255},
                {0, 228, 218, 255},  {0, 214, 216, 95},
                {0, 224, 222, 255},  {253, 203, 110, 255},
                {255, 214, 68, 255}, {242, 251, 255, 255},
                {164, 196, 218, 255},{10, 22, 32, 255}, false
            };
            break;
    }

    if (storyWorldId >= 1 && storyWorldId <= STORY_MAX_WORLDS) {
        const auto& w = campaign::getWorld(storyWorldId);
        const auto& b = base.isLight ? w.lightBiome : w.darkBiome;
        base.mazeFloor  = {b.bg.r, b.bg.g, b.bg.b, 228};
        base.wall       = b.wall;
        base.outerWall  = b.outer;
        base.trail      = b.trail;
        base.trailGlow  = {b.trail.r, b.trail.g, b.trail.b, 96};
        base.accent     = b.accent;
        base.cardBorder = {b.wall.r, b.wall.g, b.wall.b, 215};
    }
    return base;
}

const UiGfx::CachedText* UiGfx::getOrRenderText(const std::string& text, FontSize sz, bool needOutline) {
    if (text.empty()) return nullptr;
    int idx = static_cast<int>(sz);
    if (!fonts_[idx]) return nullptr;

    char keyBuf[16];
    std::snprintf(keyBuf, sizeof(keyBuf), "%d|", idx);
    std::string key = std::string(keyBuf) + text;

    auto it = textCache_.find(key);
    if (it != textCache_.end()) {
        it->second.lastUseFrame = frameCounter_;
        if (needOutline && !it->second.out.valid() && fontsOut_[idx]) {
            SDL_Color white{255, 255, 255, 255};
            if (SDL_Surface* os = TTF_RenderUTF8_Blended(fontsOut_[idx], text.c_str(), white)) {
                it->second.out = createTiledABGR8888(os, true);
                SDL_FreeSurface(os);
            }
        }
        return &it->second;
    }

    if (textCache_.size() >= 64) {
        auto oldest = textCache_.begin();
        for (auto iter = textCache_.begin(); iter != textCache_.end(); ++iter) {
            if (iter->second.lastUseFrame < oldest->second.lastUseFrame) oldest = iter;
        }
        oldest->second.fg.destroy();
        oldest->second.out.destroy();
        textCache_.erase(oldest);
    }

    SDL_Color white{255, 255, 255, 255};
    SDL_Surface* surf = TTF_RenderUTF8_Blended(fonts_[idx], text.c_str(), white);
    if (!surf) return nullptr;

    TiledTex fg = createTiledABGR8888(surf, true);
    SDL_FreeSurface(surf);
    if (!fg.valid()) return nullptr;

    TiledTex out;
    if (needOutline && fontsOut_[idx]) {
        if (SDL_Surface* os = TTF_RenderUTF8_Blended(fontsOut_[idx], text.c_str(), white)) {
            out = createTiledABGR8888(os, true);
            SDL_FreeSurface(os);
        }
    }

    auto inserted = textCache_.emplace(key, CachedText{fg, out, frameCounter_});
    return &inserted.first->second;
}

int UiGfx::measureTextWidth(const std::string& text, FontSize sz) {
    int idx = static_cast<int>(sz);
    if (!fonts_[idx] || text.empty()) return 0;
    // O(1) cache lookup first -> avoids 600+ FreeType shaping calls/sec on menus!
    char keyBuf[16];
    std::snprintf(keyBuf, sizeof(keyBuf), "%d|", idx);
    auto it = textCache_.find(std::string(keyBuf) + text);
    if (it != textCache_.end()) {
        return (it->second.fg.totalW() + FONT_SUPERSAMPLE - 1) / FONT_SUPERSAMPLE;
    }
    int w = 0, h = 0;
    TTF_SizeUTF8(fonts_[idx], text.c_str(), &w, &h);
    return (w + FONT_SUPERSAMPLE - 1) / FONT_SUPERSAMPLE;
}

void UiGfx::drawText(int x, int y, const std::string& text, FontSize sz,
                     SDL_Color col, bool outlined) {
    if (const CachedText* ct = getOrRenderText(text, sz, outlined)) {
        const float invS = 1.0f / static_cast<float>(FONT_SUPERSAMPLE);
        const float lw = static_cast<float>(ct->fg.totalW()) * invS;
        const float lh = static_cast<float>(ct->fg.h) * invS;

        if (outlined && ct->out.valid()) {
            const float ow = static_cast<float>(ct->out.totalW()) * invS;
            const float oh = static_cast<float>(ct->out.h) * invS;
            const float padX = (ow - lw) * 0.5f;
            const float padY = (oh - lh) * 0.5f;

            // Soft drop-shadow + DBZ-style crisp 32-bit anti-aliased ink outline
            drawTiled(ct->out, static_cast<float>(x) - padX + 0.8f, static_cast<float>(y) - padY + 1.1f,
                      invS, {4, 8, 16, 255}, static_cast<uint8_t>(col.a * 0.45f));
            drawTiled(ct->out, static_cast<float>(x) - padX, static_cast<float>(y) - padY,
                      invS, {8, 12, 22, 255}, static_cast<uint8_t>(col.a * 0.88f));
        } else if (outlined) {
            // Clean crisp GPU drop-shadow for Small Regular text (keeps counters wide & airy!)
            drawTiled(ct->fg, static_cast<float>(x) + 1.0f, static_cast<float>(y) + 1.0f,
                      invS, {4, 8, 16, 255}, static_cast<uint8_t>(col.a * 0.72f));
        }

        drawTiled(ct->fg, static_cast<float>(x), static_cast<float>(y), invS, col, col.a);
    }
}

void UiGfx::drawTextCentered(int cx, int y, const std::string& text, FontSize sz,
                             SDL_Color col, bool outlined) {
    if (const CachedText* ct = getOrRenderText(text, sz, outlined)) {
        int lw = (ct->fg.totalW() + FONT_SUPERSAMPLE - 1) / FONT_SUPERSAMPLE;
        drawText(cx - lw / 2, y, text, sz, col, outlined);
    }
}

void UiGfx::drawTextRight(int rx, int y, const std::string& text, FontSize sz,
                          SDL_Color col, bool outlined) {
    if (const CachedText* ct = getOrRenderText(text, sz, outlined)) {
        int lw = (ct->fg.totalW() + FONT_SUPERSAMPLE - 1) / FONT_SUPERSAMPLE;
        drawText(rx - lw, y, text, sz, col, outlined);
    }
}

SDL_Texture* UiGfx::avatarTex(AvatarId a) const {
    return texAvatars_[std::clamp(static_cast<int>(a), 0, AVATAR_COUNT - 1)];
}

SDL_Texture* UiGfx::backdropTex(ThemeId t) {
    int idx = std::clamp(static_cast<int>(t), 0, THEME_COUNT - 1);
    if (texBg_[idx]) return texBg_[idx];
    for (int i = 0; i < THEME_COUNT; ++i) {
        if (texBg_[i]) { SDL_DestroyTexture(texBg_[i]); texBg_[i] = nullptr; }
    }
    struct Blob { const unsigned char* ptr; unsigned int len; };
    static const Blob BG_BLOBS[THEME_COUNT] = {
        {assets::ASSET_BG_SPACE,  assets::ASSET_BG_SPACE_len},
        {assets::ASSET_BG_MAGIC,  assets::ASSET_BG_MAGIC_len},
        {assets::ASSET_BG_FOREST, assets::ASSET_BG_FOREST_len},
        {assets::ASSET_BG_SUNSET, assets::ASSET_BG_SUNSET_len},
    };
    texBg_[idx] = loadOpaqueBackdrop(BG_BLOBS[idx].ptr, BG_BLOBS[idx].len);
    return texBg_[idx];
}

// Sony PSP XMB / Gran Turismo style undulating silk wave ribbons via hardware SDL_RenderGeometry!
void UiGfx::drawXmbWaves(SDL_Color accent, SDL_Color accentAlt, uint32_t nowMs, bool isLight) {
    float t = nowMs * 0.00085f;
    constexpr int SEGS = 28;
    SDL_Vertex verts[(SEGS + 1) * 2];
    int indices[SEGS * 6];

    for (int wave = 0; wave < 2; ++wave) {
        SDL_Color c = (wave == 0) ? accent : accentAlt;
        uint8_t topA = isLight ? 42 : 34;
        float baseY = (wave == 0) ? 148.0f : 186.0f;
        float amp1  = (wave == 0) ? 24.0f  : 18.0f;
        float amp2  = (wave == 0) ? 11.0f  : 14.0f;
        float thick = (wave == 0) ? 58.0f  : 46.0f;
        float phase = (wave == 0) ? t      : -t * 1.18f + 1.7f;

        for (int i = 0; i <= SEGS; ++i) {
            float u = static_cast<float>(i) / static_cast<float>(SEGS);
            float x = u * SCREEN_W;
            float y = baseY + std::sin(u * 5.2f + phase) * amp1
                            + std::cos(u * 9.1f - phase * 0.7f) * amp2;
            float w = thick * (0.65f + 0.35f * std::sin(u * 3.14159f + phase * 0.5f));

            verts[i * 2 + 0].position = {x, y - w * 0.5f};
            verts[i * 2 + 0].color    = {c.r, c.g, c.b, topA};
            verts[i * 2 + 0].tex_coord = {0.0f, 0.0f};

            verts[i * 2 + 1].position = {x, y + w * 0.5f};
            verts[i * 2 + 1].color    = {c.r, c.g, c.b, 0};
            verts[i * 2 + 1].tex_coord = {0.0f, 1.0f};
        }
        for (int i = 0; i < SEGS; ++i) {
            int base = i * 2;
            indices[i * 6 + 0] = base;
            indices[i * 6 + 1] = base + 1;
            indices[i * 6 + 2] = base + 2;
            indices[i * 6 + 3] = base + 1;
            indices[i * 6 + 4] = base + 3;
            indices[i * 6 + 5] = base + 2;
        }
        SDL_SetRenderDrawBlendMode(r_, isLight ? SDL_BLENDMODE_BLEND : SDL_BLENDMODE_ADD);
        SDL_RenderGeometry(r_, nullptr, verts, (SEGS + 1) * 2, indices, SEGS * 6);
    }
    SDL_SetRenderDrawBlendMode(r_, SDL_BLENDMODE_BLEND);
}

void UiGfx::drawBackdrop(ThemeId theme, int storyWorldId, uint32_t nowMs, bool showWaves) {
    ++frameCounter_;
    SDL_Texture* bg = (storyWorldId >= 1 && storyWorldId <= STORY_MAX_WORLDS)
        ? worldTex(storyWorldId) : backdropTex(theme);
    if (!bg) bg = backdropTex(theme);

    ThemePalette pal = paletteFor(theme, storyWorldId);
    SDL_Rect full{0, 0, SCREEN_W, SCREEN_H};

    if (bg) {
        SDL_RenderCopy(r_, bg, nullptr, &full);
        // Smooth vertical atmospheric vignette via hardware SDL_RenderGeometry (no harsh banding!)
        uint8_t topA = (storyWorldId >= 1) ? (pal.isLight ? 95 : 108) : (pal.isLight ? 35 : 55);
        uint8_t botA = (storyWorldId >= 1) ? (pal.isLight ? 135 : 165) : (pal.isLight ? 60 : 120);
        SDL_Color vc = pal.isLight ? SDL_Color{252, 244, 255, 255} : SDL_Color{6, 12, 22, 255};
        SDL_Vertex v[4] = {
            {{0.0f, 0.0f},                                          {vc.r, vc.g, vc.b, topA}, {0.0f, 0.0f}},
            {{static_cast<float>(SCREEN_W), 0.0f},                  {vc.r, vc.g, vc.b, topA}, {1.0f, 0.0f}},
            {{static_cast<float>(SCREEN_W), static_cast<float>(SCREEN_H)}, {vc.r, vc.g, vc.b, botA}, {1.0f, 1.0f}},
            {{0.0f, static_cast<float>(SCREEN_H)},                  {vc.r, vc.g, vc.b, botA}, {0.0f, 1.0f}}
        };
        int idx[6] = {0, 1, 2, 0, 2, 3};
        SDL_SetRenderDrawBlendMode(r_, SDL_BLENDMODE_BLEND);
        SDL_RenderGeometry(r_, nullptr, v, 4, idx, 6);
    } else {
        SDL_SetRenderDrawColor(r_, pal.bgTop.r, pal.bgTop.g, pal.bgTop.b, 255);
        SDL_RenderClear(r_);
    }

    (void)showWaves;

    // Soft glowing floating bokeh light motes via hardware additive glow sprite!
    float t = nowMs * 0.001f;
    for (int i = 0; i < 10; ++i) {
        float seed = static_cast<float>(i) * 1.91f;
        float x = std::fmod((i * 53.0f + t * (6.0f + (i % 3) * 2.5f)), static_cast<float>(SCREEN_W + 24)) - 12.0f;
        float y = 26.0f + std::fmod(i * 61.0f, 220.0f) + std::sin(t * 1.3f + seed) * 10.0f;
        float rad = 6.0f + (i % 4) * 3.0f;
        uint8_t a = static_cast<uint8_t>(38 + 30 * (0.5f + 0.5f * std::sin(t * 2.0f + seed)));
        SDL_Color gc = (i % 2 == 0) ? pal.accent : pal.accentAlt;
        gc.a = a;
        drawGlow(x, y, rad, gc, !pal.isLight);
    }
}

void UiGfx::draw9Slice(SDL_Texture* tex, int x, int y, int w, int h,
                       int cSrc, int cDst, SDL_Color mod) {
    if (!tex || w <= 0 || h <= 0) return;
    int tw = 64, th = 64;
    cDst = std::min({cDst, w / 2, h / 2});
    cSrc = std::min({cSrc, tw / 2, th / 2});

    SDL_SetTextureColorMod(tex, mod.r, mod.g, mod.b);
    SDL_SetTextureAlphaMod(tex, mod.a);

    int sx[4] = {0, cSrc, tw - cSrc, tw};
    int sy[4] = {0, cSrc, th - cSrc, th};
    int dx[4] = {x, x + cDst, x + w - cDst, x + w};
    int dy[4] = {y, y + cDst, y + h - cDst, y + h};

    for (int row = 0; row < 3; ++row) {
        int dh = dy[row + 1] - dy[row];
        int sh = sy[row + 1] - sy[row];
        if (dh <= 0 || sh <= 0) continue;
        for (int col = 0; col < 3; ++col) {
            int dw = dx[col + 1] - dx[col];
            int sw = sx[col + 1] - sx[col];
            if (dw <= 0 || sw <= 0) continue;
            SDL_Rect src{sx[col], sy[row], sw, sh};
            SDL_Rect dst{dx[col], dy[row], dw, dh};
            SDL_RenderCopy(r_, tex, &src, &dst);
        }
    }
    SDL_SetTextureColorMod(tex, 255, 255, 255);
    SDL_SetTextureAlphaMod(tex, 255);
}

void UiGfx::drawGlassCard(int x, int y, int w, int h, int radius,
                          SDL_Color fill, SDL_Color border,
                          bool highlighted, SDL_Color glowCol, uint32_t animMs) {
    int cDst = std::clamp(radius, 4, 16);

    // 1. Soft drop shadow via 9-slice card
    draw9Slice(texCard_, x + 2, y + 3, w, h, 16, cDst, {0, 0, 0, 92});

    // 2. Soft breathing outer glow halo when highlighted!
    if (highlighted) {
        float pulse = (animMs > 0) ? (0.82f + 0.18f * std::sin(animMs * 0.007f)) : 1.0f;
        SDL_Color gCol = glowCol;
        gCol.a = static_cast<uint8_t>(110 * pulse);
        draw9Slice(texCard_, x - 3, y - 3, w + 6, h + 6, 16, cDst + 2, gCol);
    }

    // 3. Smooth anti-aliased vertical-gradient glass card body (ZERO harsh 1/3 split bar!)
    draw9Slice(texCard_, x, y, w, h, 16, cDst, fill);

    // 4. Optional kinetic PSP glass glint sweep across focused card (preserving caller's clip rect!)
    if (highlighted && animMs > 0 && w >= 40) {
        float sweep = std::fmod(animMs * 0.00055f, 1.8f);
        if (sweep < 1.0f) {
            float gx = x + sweep * (w + 36) - 18.0f;
            bool hadClip = SDL_RenderIsClipEnabled(r_) == SDL_TRUE;
            SDL_Rect prevClip{};
            if (hadClip) SDL_RenderGetClipRect(r_, &prevClip);
            SDL_Rect clip{x + 2, y + 2, w - 4, h - 4};
            if (hadClip) SDL_IntersectRect(&prevClip, &clip, &clip);
            SDL_RenderSetClipRect(r_, &clip);
            SDL_Color sheen{255, 255, 255, 42};
            drawBeam(gx - 12.0f, static_cast<float>(y + h), gx + 12.0f, static_cast<float>(y), 14.0f, sheen, true);
            SDL_RenderSetClipRect(r_, hadClip ? &prevClip : nullptr);
        }
    }

    // 5. Anti-aliased crisp 9-slice rim border
    draw9Slice(texBorder_, x, y, w, h, 16, cDst, highlighted ? glowCol : border);
}

void UiGfx::drawPill(int x, int y, int w, int h, const std::string& label,
                     bool active, const ThemePalette& pal, FontSize sz, uint32_t animMs) {
    SDL_Color fill   = active ? pal.accent : pal.cardFill;
    SDL_Color border = active ? SDL_Color{255, 255, 255, 240} : pal.cardBorder;
    SDL_Color txt    = active ? pal.textOnAccent : pal.textPrimary;
    drawGlassCard(x, y, w, h, h / 2, fill, border, active, pal.accent, animMs);

    int textH = (sz == FontSize::Heading) ? 19 : ((sz == FontSize::Body) ? 16 : 15);
    if (const CachedText* ct = getOrRenderText(label, sz, !active && !pal.isLight)) {
        textH = (ct->fg.h + FONT_SUPERSAMPLE - 1) / FONT_SUPERSAMPLE;
    }
    drawTextCentered(x + w / 2, y + (h - textH) / 2, label, sz, txt, !active && !pal.isLight);
}

// Batched hardware-accelerated beams -> reduces 1,800+ GU draw calls to ~4 per frame!
void UiGfx::BeamBatch::addBeam(float x1, float y1, float x2, float y2, float thickness,
                               SDL_Color col, bool additive) {
    float dx = x2 - x1;
    float dy = y2 - y1;
    float len = std::hypot(dx, dy);
    if (len < 0.25f) return;

    float invLen = 1.0f / len;
    float nx = (-dy * invLen) * (thickness * 0.5f);
    float ny = ( dx * invLen) * (thickness * 0.5f);
    float ex = ( dx * invLen) * (thickness * (additive ? 0.12f : 0.28f));
    float ey = ( dy * invLen) * (thickness * (additive ? 0.12f : 0.28f));

    float ax = x1 - ex, ay = y1 - ey;
    float bx = x2 + ex, by = y2 + ey;

    int base = static_cast<int>(verts.size());
    verts.push_back({{ax + nx, ay + ny}, col, {0.0f, 0.0f}});
    verts.push_back({{bx + nx, by + ny}, col, {1.0f, 0.0f}});
    verts.push_back({{bx - nx, by - ny}, col, {1.0f, 1.0f}});
    verts.push_back({{ax - nx, ay - ny}, col, {0.0f, 1.0f}});

    indices.push_back(base + 0);
    indices.push_back(base + 1);
    indices.push_back(base + 2);
    indices.push_back(base + 0);
    indices.push_back(base + 2);
    indices.push_back(base + 3);
}

void UiGfx::flushBeams(const BeamBatch& batch, bool additive) {
    if (!texBeam_ || batch.indices.empty()) return;
    SDL_SetTextureBlendMode(texBeam_, additive ? SDL_BLENDMODE_ADD : SDL_BLENDMODE_BLEND);
    // Chunk indices at <= 6000 (1000 quads) per call to stay strictly safe under PSP GU's 16-bit vertex limit!
    constexpr int MAX_INDICES_PER_CALL = 6000;
    int totalIdx = static_cast<int>(batch.indices.size());
    int totalVerts = static_cast<int>(batch.verts.size());
    for (int off = 0; off < totalIdx; off += MAX_INDICES_PER_CALL) {
        int count = std::min(MAX_INDICES_PER_CALL, totalIdx - off);
        SDL_RenderGeometry(r_, texBeam_,
                           batch.verts.data(), totalVerts,
                           batch.indices.data() + off, count);
    }
    if (additive) SDL_SetTextureBlendMode(texBeam_, SDL_BLENDMODE_BLEND);
}

// Hardware-accelerated anti-aliased rotated beam quad via SDL_RenderGeometry!
void UiGfx::drawBeam(float x1, float y1, float x2, float y2, float thickness,
                     SDL_Color col, bool additive) {
    if (!texBeam_) return;
    float dx = x2 - x1;
    float dy = y2 - y1;
    float len = std::hypot(dx, dy);
    if (len < 0.2f) {
        drawGlow(x1, y1, thickness * 0.65f, col, additive);
        return;
    }
    float nx = (-dy / len) * (thickness * 0.5f);
    float ny = ( dx / len) * (thickness * 0.5f);
    // Subtle cap extension so corners join cleanly without bright additive joint beads!
    float ex = (dx / len) * (thickness * (additive ? 0.12f : 0.30f));
    float ey = (dy / len) * (thickness * (additive ? 0.12f : 0.30f));

    float ax = x1 - ex, ay = y1 - ey;
    float bx = x2 + ex, by = y2 + ey;

    SDL_Vertex v[4] = {
        {{ax + nx, ay + ny}, col, {0.0f, 0.0f}},
        {{bx + nx, by + ny}, col, {1.0f, 0.0f}},
        {{bx - nx, by - ny}, col, {1.0f, 1.0f}},
        {{ax - nx, ay - ny}, col, {0.0f, 1.0f}}
    };
    int idx[6] = {0, 1, 2, 0, 2, 3};

    SDL_SetTextureBlendMode(texBeam_, additive ? SDL_BLENDMODE_ADD : SDL_BLENDMODE_BLEND);
    SDL_RenderGeometry(r_, texBeam_, v, 4, idx, 6);
    if (additive) SDL_SetTextureBlendMode(texBeam_, SDL_BLENDMODE_BLEND);
}

// Hardware-accelerated arbitrary convex/star/polar polygon fill via SDL_RenderGeometry!
void UiGfx::fillPoly(const std::vector<Vec2>& pts, SDL_Color col) {
    size_t n = pts.size();
    if (n < 3) return;
    float cx = 0.0f, cy = 0.0f;
    for (const auto& p : pts) { cx += p.x; cy += p.y; }
    cx /= static_cast<float>(n);
    cy /= static_cast<float>(n);

    std::vector<SDL_Vertex> verts;
    std::vector<int> indices;
    verts.reserve(n + 1);
    indices.reserve(n * 3);
    verts.push_back({{cx, cy}, col, {0.0f, 0.0f}});
    for (const auto& p : pts) {
        verts.push_back({{p.x, p.y}, col, {0.0f, 0.0f}});
    }
    for (size_t i = 0; i < n; ++i) {
        indices.push_back(0);
        indices.push_back(static_cast<int>(i + 1));
        indices.push_back(static_cast<int>((i + 1) % n + 1));
    }
    SDL_SetRenderDrawBlendMode(r_, SDL_BLENDMODE_BLEND);
    SDL_RenderGeometry(r_, nullptr, verts.data(), static_cast<int>(verts.size()),
                       indices.data(), static_cast<int>(indices.size()));
}

void UiGfx::drawGlow(float cx, float cy, float radius, SDL_Color col, bool additive) {
    if (!texGlow_ || radius <= 0.5f) return;
    SDL_SetTextureBlendMode(texGlow_, additive ? SDL_BLENDMODE_ADD : SDL_BLENDMODE_BLEND);
    SDL_SetTextureColorMod(texGlow_, col.r, col.g, col.b);
    SDL_SetTextureAlphaMod(texGlow_, col.a);
    SDL_Rect dst{
        static_cast<int>(std::round(cx - radius)),
        static_cast<int>(std::round(cy - radius)),
        static_cast<int>(std::round(radius * 2.0f)),
        static_cast<int>(std::round(radius * 2.0f))
    };
    SDL_RenderCopy(r_, texGlow_, nullptr, &dst);
    SDL_SetTextureColorMod(texGlow_, 255, 255, 255);
    SDL_SetTextureAlphaMod(texGlow_, 255);
    if (additive) SDL_SetTextureBlendMode(texGlow_, SDL_BLENDMODE_BLEND);
}

void UiGfx::drawProgressBar(int x, int y, int w, int h, float frac,
                            SDL_Color fillCol, SDL_Color bgCol) {
    frac = std::clamp(frac, 0.0f, 1.0f);
    draw9Slice(texCard_, x, y, w, h, 16, h / 2, bgCol);
    int fw = static_cast<int>(std::round(w * frac));
    if (fw >= 4) {
        draw9Slice(texCard_, x, y, fw, h, 16, std::min(h / 2, fw / 2), fillCol);
    }
}

void UiGfx::drawPsButton(PsBtn btn, int cx, int cy, int size) {
    SDL_Texture* t = texBtns_[std::clamp(static_cast<int>(btn), 0, 5)];
    drawSprite(t, cx, cy, size);
}

void UiGfx::drawHintBar(int y, const std::vector<std::pair<PsBtn, std::string>>& hints,
                        const ThemePalette& pal) {
    drawGlassCard(8, y, SCREEN_W - 16, 22, 9, pal.cardFill, pal.cardBorder, false);

    int totalW = 0;
    const int iconSz = 14;
    const int itemGap = 14;
    for (size_t i = 0; i < hints.size(); ++i) {
        totalW += iconSz + 4 + measureTextWidth(hints[i].second, FontSize::Small);
        if (i + 1 < hints.size()) totalW += itemGap;
    }

    int curX = (SCREEN_W - totalW) / 2;
    int cy = y + 11;
    for (size_t i = 0; i < hints.size(); ++i) {
        drawPsButton(hints[i].first, curX + iconSz / 2, cy, iconSz);
        curX += iconSz + 4;
        drawText(curX, y + 5, hints[i].second, FontSize::Small, pal.textPrimary, !pal.isLight);
        curX += measureTextWidth(hints[i].second, FontSize::Small) + itemGap;
    }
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

void UiGfx::drawFadeOverlay(uint8_t alpha, SDL_Color tint) {
    if (alpha == 0) return;
    SDL_SetRenderDrawBlendMode(r_, SDL_BLENDMODE_BLEND);
    SDL_SetRenderDrawColor(r_, tint.r, tint.g, tint.b, alpha);
    SDL_Rect full{0, 0, SCREEN_W, SCREEN_H};
    SDL_RenderFillRect(r_, &full);
}
