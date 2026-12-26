#include "renderer.hpp"
#include <SDL2_gfxPrimitives.h>
#include <algorithm>
#include <cmath>
#include <cstdio>

MazeRenderer::~MazeRenderer() {
    shutdown();
}

bool MazeRenderer::init(SDL_Renderer* sdlRenderer, UiGfx* gfx) {
    r_ = sdlRenderer;
    gfx_ = gfx;
    buildFogTexture();
    return r_ != nullptr && gfx_ != nullptr;
}

void MazeRenderer::shutdown() {
    if (fogTex_) { SDL_DestroyTexture(fogTex_); fogTex_ = nullptr; }
    r_ = nullptr;
    gfx_ = nullptr;
}

void MazeRenderer::buildFogTexture() {
    if (!r_) return;
    if (fogTex_) { SDL_DestroyTexture(fogTex_); fogTex_ = nullptr; }
    constexpr int S = 256;
    std::vector<uint32_t> pixels(S * S, 0);
    float half = S * 0.5f;
    for (int y = 0; y < S; ++y) {
        for (int x = 0; x < S; ++x) {
            float dx = (x + 0.5f - half) / half;
            float dy = (y + 0.5f - half) / half;
            float dist = std::sqrt(dx * dx + dy * dy);
            float t = std::clamp((dist - 0.36f) / 0.62f, 0.0f, 1.0f);
            float a = t * t * (3.0f - 2.0f * t);
            uint8_t alpha = static_cast<uint8_t>(std::clamp(a * 252.0f, 0.0f, 255.0f));
            pixels[y * S + x] = (static_cast<uint32_t>(6) << 24)
                              | (static_cast<uint32_t>(10) << 16)
                              | (static_cast<uint32_t>(18) << 8)
                              | static_cast<uint32_t>(alpha);
        }
    }
    fogTex_ = SDL_CreateTexture(r_, SDL_PIXELFORMAT_RGBA8888, SDL_TEXTUREACCESS_STATIC, S, S);
    if (fogTex_) {
        SDL_SetTextureBlendMode(fogTex_, SDL_BLENDMODE_BLEND);
        SDL_UpdateTexture(fogTex_, nullptr, pixels.data(), S * static_cast<int>(sizeof(uint32_t)));
    }
}

void MazeRenderer::drawStyledWall(float x1, float y1, float x2, float y2, int thick,
                                  SDL_Color col, WallStyle style, bool isOuter,
                                  const ThemePalette& pal) {
    if (style == WallStyle::Neon) {
        SDL_Color glow = col;
        glow.a = static_cast<uint8_t>(col.a / 4);
        gfx_->drawRoundedSegment(x1, y1, x2, y2, thick + 4, glow);
        gfx_->drawRoundedSegment(x1, y1, x2, y2, thick, col);
        SDL_Color core{255, 255, 255, static_cast<uint8_t>(col.a * 3 / 4)};
        gfx_->drawRoundedSegment(x1, y1, x2, y2, std::max(1, thick - 2), core);
    } else if (style == WallStyle::Double) {
        gfx_->drawRoundedSegment(x1, y1, x2, y2, thick + 2, col);
        SDL_Color inner = pal.mazeFloor;
        inner.a = col.a;
        gfx_->drawRoundedSegment(x1, y1, x2, y2, std::max(1, thick - 1), inner);
    } else if (style == WallStyle::Crisp) {
        thickLineRGBA(r_, static_cast<Sint16>(std::round(x1)), static_cast<Sint16>(std::round(y1)),
                      static_cast<Sint16>(std::round(x2)), static_cast<Sint16>(std::round(y2)),
                      static_cast<Uint8>(thick), col.r, col.g, col.b, col.a);
    } else {
        if (isOuter) {
            SDL_Color glow = col;
            glow.a = static_cast<uint8_t>(col.a / 5);
            gfx_->drawRoundedSegment(x1, y1, x2, y2, thick + 3, glow);
        }
        gfx_->drawRoundedSegment(x1, y1, x2, y2, thick, col);
    }
}

void MazeRenderer::drawPaintSwirl(int bx, int by, int bw, int bh, float phase, const ThemePalette& pal) {
    // Lush animated mixing liquid paint ribbons inside the maze frame!
    static constexpr SDL_Color SWIRL_COLS[4] = {
        {253, 121, 168, 42}, {0, 206, 201, 42}, {162, 155, 254, 42}, {253, 203, 110, 38}
    };
    float cx = bx + bw * 0.5f;
    float cy = by + bh * 0.5f;
    float maxR = std::min(bw, bh) * 0.46f;
    for (int k = 0; k < 4; ++k) {
        float ang = phase * (0.65f + k * 0.22f) + k * 1.57f;
        float ox = cx + std::cos(ang) * maxR * 0.42f;
        float oy = cy + std::sin(ang * 1.3f) * maxR * 0.36f;
        int rad = static_cast<int>(maxR * (0.42f + 0.12f * std::sin(phase + k)));
        filledCircleRGBA(r_, static_cast<Sint16>(ox), static_cast<Sint16>(oy),
                         static_cast<Sint16>(rad),
                         SWIRL_COLS[k].r, SWIRL_COLS[k].g, SWIRL_COLS[k].b, SWIRL_COLS[k].a);
    }
    (void)pal;
}

void MazeRenderer::renderFogMask(int px, int py, int radiusPx) {
    int size = radiusPx * 2;
    SDL_Rect dst{px - radiusPx, py - radiusPx, size, size};

    SDL_SetRenderDrawBlendMode(r_, SDL_BLENDMODE_BLEND);
    SDL_SetRenderDrawColor(r_, 6, 10, 18, 252);
    if (dst.y > HUD_H) {
        SDL_Rect top{0, HUD_H, SCREEN_W, dst.y - HUD_H};
        SDL_RenderFillRect(r_, &top);
    }
    int botY = dst.y + dst.h;
    if (botY < SCREEN_H) {
        SDL_Rect bot{0, botY, SCREEN_W, SCREEN_H - botY};
        SDL_RenderFillRect(r_, &bot);
    }
    int midTop = std::max(HUD_H, dst.y);
    int midBot = std::min(SCREEN_H, botY);
    if (midBot > midTop && dst.x > 0) {
        SDL_Rect left{0, midTop, dst.x, midBot - midTop};
        SDL_RenderFillRect(r_, &left);
    }
    int rightX = dst.x + dst.w;
    if (midBot > midTop && rightX < SCREEN_W) {
        SDL_Rect right{rightX, midTop, SCREEN_W - rightX, midBot - midTop};
        SDL_RenderFillRect(r_, &right);
    }
    if (fogTex_) {
        SDL_Rect clip{0, HUD_H, SCREEN_W, SCREEN_H - HUD_H};
        SDL_RenderSetClipRect(r_, &clip);
        SDL_RenderCopy(r_, fogTex_, nullptr, &dst);
        SDL_RenderSetClipRect(r_, nullptr);
    }
}

void MazeRenderer::renderGameplay(const PlayRenderState& st) {
    if (!r_ || !gfx_ || !st.grid || !st.cfg || !st.profile) return;
    const Grid& g = *st.grid;
    const MazeConfig& cfg = *st.cfg;
    int worldId = cfg.isStory ? cfg.storyWorld : 0;
    ThemePalette pal = UiGfx::paletteFor(st.profile->theme, worldId);

    // 1. Illustrated PSP backdrop
    gfx_->drawBackdrop(st.profile->theme, worldId, st.nowMs);

    const int playTop = HUD_H + 8;
    const int playH = SCREEN_H - playTop - 8;
    const int playW = SCREEN_W - 22;

    float worldW = std::max(0.1f, g.maxX - g.minX);
    float worldH = std::max(0.1f, g.maxY - g.minY);
    float midX = 0.5f * (g.minX + g.maxX);
    float midY = 0.5f * (g.minY + g.maxY);

    // Leave tiny margin when rotating so corners stay visible
    float rotMargin = cfg.rotating ? 0.84f : 1.0f;
    float fitScale = std::min(playW / worldW, playH / worldH) * rotMargin;
    float scale = st.followZoom ? std::max(fitScale, 25.0f / std::max(0.1f, g.avgCellSpan)) : fitScale;
    float cellPx = g.avgCellSpan * scale;

    float angle = (st.live && cfg.rotating) ? st.live->boardAngleRad : 0.0f;
    float cosA = std::cos(angle);
    float sinA = std::sin(angle);

    float screenCx = SCREEN_W * 0.5f;
    float screenCy = playTop + playH * 0.5f;

    // Smooth camera offset when followZoom is enabled
    auto rotateLocal = [&](float wx, float wy) -> Vec2 {
        float lx = (wx - midX) * scale;
        float ly = (wy - midY) * scale;
        return {lx * cosA - ly * sinA, lx * sinA + ly * cosA};
    };

    if (st.followZoom) {
        Vec2 pRot = rotateLocal(st.visualX, st.visualY);
        float wantX = -pRot.x;
        float wantY = -pRot.y;
        if (!camInitialized_) {
            camOffX_ = wantX; camOffY_ = wantY; camInitialized_ = true;
        } else {
            camOffX_ += (wantX - camOffX_) * 0.22f;
            camOffY_ += (wantY - camOffY_) * 0.22f;
        }
    } else {
        camOffX_ = 0.0f;
        camOffY_ = 0.0f;
        camInitialized_ = false;
    }

    auto toScreen = [&](float wx, float wy) -> Vec2 {
        Vec2 rot = rotateLocal(wx, wy);
        return {screenCx + camOffX_ + rot.x, screenCy + camOffY_ + rot.y};
    };

    SDL_Rect playClip{0, HUD_H, SCREEN_W, SCREEN_H - HUD_H};
    SDL_RenderSetClipRect(r_, &playClip);

    // 2. Frosted-glass Maze Board Frame
    int boardW = std::min(SCREEN_W - 12, static_cast<int>(worldW * scale) + 18);
    int boardH = std::min(SCREEN_H - HUD_H - 8, static_cast<int>(worldH * scale) + 16);
    if (cfg.rotating) {
        int diag = static_cast<int>(std::hypot(worldW, worldH) * scale) + 12;
        boardW = std::min(SCREEN_W - 12, diag);
        boardH = std::min(SCREEN_H - HUD_H - 8, diag);
    }
    int bx = static_cast<int>(screenCx - boardW * 0.5f);
    int by = static_cast<int>(screenCy - boardH * 0.5f);
    gfx_->drawGlassCard(bx, by, boardW, boardH, 10, pal.mazeFloor, pal.cardBorder, false);

    // Optional Paint Swirl liquid effect behind maze corridors!
    if (cfg.paintSwirl && st.live) {
        SDL_Rect swirlClip{bx + 2, by + 2, boardW - 4, boardH - 4};
        SDL_RenderSetClipRect(r_, &swirlClip);
        drawPaintSwirl(bx, by, boardW, boardH, st.live->swirlPhase, pal);
        SDL_RenderSetClipRect(r_, &playClip);
    }

    // Subtle spatial center dots in Invisible Mode so player feels the grid spacing
    if (cfg.invisible && cellPx >= 10.0f) {
        for (int i = 0; i < g.count(); ++i) {
            Vec2 sp = toScreen(g.at(i).cx, g.at(i).cy);
            filledCircleRGBA(r_, static_cast<Sint16>(sp.x), static_cast<Sint16>(sp.y),
                             1, pal.wall.r, pal.wall.g, pal.wall.b, 48);
        }
    }

    // 3. Glowing Felt-Tip Player Trail
    if (st.trail && st.trail->size() >= 2) {
        TraceMode activeTrace = TraceMode::Full;
        if (cfg.invisible) activeTrace = cfg.invisibleTrace;
        else if (cfg.fog)  activeTrace = cfg.fogTrace;
        if (st.won) activeTrace = TraceMode::Full;

        if (activeTrace != TraceMode::Off) {
            size_t total = st.trail->size();
            size_t startIdx = (activeTrace == TraceMode::Last15 && total > 16) ? (total - 16) : 0;
            int trailThick = std::clamp(static_cast<int>(cellPx * 0.24f), 2, 7);
            for (size_t i = startIdx + 1; i < total; ++i) {
                const Cell& a = g.at((*st.trail)[i - 1]);
                const Cell& b = g.at((*st.trail)[i]);
                Vec2 sa = toScreen(a.cx, a.cy);
                Vec2 sb = toScreen(b.cx, b.cy);
                float fade = 1.0f;
                if (activeTrace == TraceMode::Last15) {
                    fade = 0.22f + 0.78f * static_cast<float>(i - startIdx) / static_cast<float>(total - startIdx);
                }
                SDL_Color glow = pal.trailGlow;
                glow.a = static_cast<uint8_t>(glow.a * fade);
                gfx_->drawRoundedSegment(sa.x, sa.y, sb.x, sb.y, trailThick + 4, glow);
                SDL_Color core = pal.trail;
                core.a = static_cast<uint8_t>(std::clamp(fade * 225.0f, 35.0f, 235.0f));
                gfx_->drawRoundedSegment(sa.x, sa.y, sb.x, sb.y, trailThick, core);
            }
        }
    }

    // 4. 3D Weave Bridge Decks (dark tunnel shadow + raised overpass rails!)
    for (int i = 0; i < g.count(); ++i) {
        const Cell& c = g.at(i);
        if (!c.isBridge || c.overA < 0 || c.overB < 0) continue;
        Vec2 sc = toScreen(c.cx, c.cy);
        Vec2 sA = toScreen(g.at(c.overA).cx, g.at(c.overA).cy);
        Vec2 sB = toScreen(g.at(c.overB).cx, g.at(c.overB).cy);
        Vec2 p1{(sc.x + sA.x) * 0.5f, (sc.y + sA.y) * 0.5f};
        Vec2 p2{(sc.x + sB.x) * 0.5f, (sc.y + sB.y) * 0.5f};
        int deckW = std::clamp(static_cast<int>(cellPx * 0.62f), 5, 16);
        // Dark tunnel shadow underneath
        gfx_->drawSoftCircle(static_cast<int>(sc.x), static_cast<int>(sc.y), deckW / 2 + 2, {6, 10, 18, 175});
        // Elevated bridge deck
        SDL_Color deckCol = pal.isLight ? SDL_Color{226, 238, 248, 235} : SDL_Color{32, 62, 78, 240};
        gfx_->drawRoundedSegment(p1.x, p1.y, p2.x, p2.y, deckW, deckCol);
        // Bright bridge rails on sides
        float dx = p2.x - p1.x, dy = p2.y - p1.y;
        float len = std::hypot(dx, dy);
        if (len > 1.0f) {
            float nx = -dy / len * (deckW * 0.45f);
            float ny =  dx / len * (deckW * 0.45f);
            gfx_->drawRoundedSegment(p1.x + nx, p1.y + ny, p2.x + nx, p2.y + ny, 2, pal.accent);
            gfx_->drawRoundedSegment(p1.x - nx, p1.y - ny, p2.x - nx, p2.y - ny, 2, pal.accent);
        }
    }

    // 5. Clockwork Turnstile Brass Hubs
    if (st.live && cfg.turnstiles) {
        for (int tid : st.live->turnstileCells) {
            Vec2 sp = toScreen(g.at(tid).cx, g.at(tid).cy);
            int rad = std::clamp(static_cast<int>(cellPx * 0.28f), 3, 8);
            gfx_->drawSoftCircle(static_cast<int>(sp.x), static_cast<int>(sp.y), rad + 2, {255, 200, 72, 95});
            gfx_->drawSoftCircle(static_cast<int>(sp.x), static_cast<int>(sp.y), rad, {245, 182, 42, 235});
        }
    }

    // 6. Start Flag Sprite
    {
        const Cell& sc = g.at(g.startId);
        Vec2 sp = toScreen(sc.cx, sc.cy);
        int sz = std::clamp(static_cast<int>(cellPx * 0.72f), 9, 26);
        gfx_->drawSprite(gfx_->flagTex(), static_cast<int>(sp.x), static_cast<int>(sp.y), sz, 210);
    }

    // 7. Star Hunt Collectibles
    float bob = std::sin(st.nowMs * 0.0055f) * 1.3f;
    for (int i = 0; i < g.count(); ++i) {
        const Cell& c = g.at(i);
        if (!c.hasItem) continue;
        Vec2 sp = toScreen(c.cx, c.cy);
        bool isNext = (cfg.collectibleOrder == CollectibleOrder::AnyOrder) || (c.itemOrder == st.nextOrderItem);
        int sz = std::clamp(static_cast<int>(cellPx * 0.78f), 10, 26);
        gfx_->drawSprite(isNext ? gfx_->starOnTex() : gfx_->starOffTex(),
                         static_cast<int>(sp.x), static_cast<int>(sp.y + bob), sz, isNext ? 255 : 205);
        if (cfg.collectibleOrder == CollectibleOrder::Ordered && cellPx >= 12.0f) {
            gfx_->drawTextCentered(static_cast<int>(sp.x), static_cast<int>(sp.y + bob) - 6,
                                   std::to_string(c.itemOrder), FontSize::Small,
                                   isNext ? SDL_Color{30, 18, 8, 255} : SDL_Color{235, 242, 255, 255}, false);
        }
    }

    // 8. Goal Trophy OR Runaway Mouse Sprite!
    {
        Vec2 gp;
        if (st.live && st.live->mouseActive) {
            gp = toScreen(st.live->mouseVisX, st.live->mouseVisY);
        } else {
            gp = toScreen(g.at(g.goalId).cx, g.at(g.goalId).cy);
        }
        int sz = std::clamp(static_cast<int>(cellPx * 0.86f), 11, 30);
        if (st.goalUnlocked) {
            float pulse = 0.85f + 0.15f * std::sin(st.nowMs * 0.007f);
            SDL_Color aura = (st.live && st.live->mouseActive) ? SDL_Color{255, 132, 168, 85} : pal.starGold;
            aura.a = static_cast<uint8_t>(75 * pulse);
            gfx_->drawSoftCircle(static_cast<int>(gp.x), static_cast<int>(gp.y), sz / 2 + 2, aura);
            SDL_Texture* gTex = (st.live && st.live->mouseActive) ? gfx_->mouseTex() : gfx_->trophyTex();
            gfx_->drawSprite(gTex, static_cast<int>(gp.x), static_cast<int>(gp.y - bob * 0.5f), sz);
        } else {
            gfx_->drawSprite(gfx_->lockTex(), static_cast<int>(gp.x), static_cast<int>(gp.y), sz - 2, 215);
        }
    }

    // 9. Maze Walls (all 6 shapes + 4 wall styles + Invisible Walls!)
    int wallThick = (cellPx >= 19.0f) ? 3 : 2;
    float pulseAlpha = 0.0f;
    if (cfg.invisible && cfg.invisibleMode == InvisibleMode::Pulse && !st.won) {
        float phase = std::fmod(st.nowMs * 0.001f, 3.5f);
        if (phase < 0.95f) pulseAlpha = std::sin((phase / 0.95f) * 3.1415926f);
    }

    for (int i = 0; i < g.count(); ++i) {
        const Cell& c = g.at(i);
        for (int eIdx = 0; eIdx < static_cast<int>(c.edges.size()); ++eIdx) {
            const CellEdge& e = c.edges[eIdx];
            if (!e.wall) continue;
            // Draw each shared interior wall exactly once (where cell id < neighbor id)
            if (!e.isOuter && e.neighbor >= 0 && i > e.neighbor) continue;

            Vec2 s1 = toScreen(e.p1.x, e.p1.y);
            Vec2 s2 = toScreen(e.p2.x, e.p2.y);

            if (!cfg.invisible || st.won || e.isOuter) {
                SDL_Color wc = e.isOuter ? pal.outerWall : (e.isTurnstile ? SDL_Color{255, 198, 72, 255} : pal.wall);
                drawStyledWall(s1.x, s1.y, s2.x, s2.y, e.isOuter ? wallThick + 1 : wallThick,
                               wc, cfg.wallStyle, e.isOuter, pal);
            } else {
                bool rev = e.revealed;
                if (!rev && e.neighbor >= 0) {
                    int revIdx = g.findEdgeTo(e.neighbor, i);
                    if (revIdx >= 0) rev = g.at(e.neighbor).edges[revIdx].revealed;
                }
                if (cfg.invisibleMode == InvisibleMode::Reveal && rev) {
                    SDL_Color wc = pal.wall; wc.a = 215;
                    drawStyledWall(s1.x, s1.y, s2.x, s2.y, wallThick, wc, cfg.wallStyle, false, pal);
                } else if (cfg.invisibleMode == InvisibleMode::Pulse && pulseAlpha > 0.04f) {
                    SDL_Color wc = pal.wall;
                    wc.a = static_cast<uint8_t>(std::clamp(pulseAlpha * 190.0f, 0.0f, 220.0f));
                    drawStyledWall(s1.x, s1.y, s2.x, s2.y, wallThick, wc, cfg.wallStyle, false, pal);
                }
            }
        }
    }

    // Active Invisible Wall Bump Shimmer (420ms red-amber glow)
    if (cfg.invisible && !st.won && st.bumpFlash.cellId >= 0 && st.nowMs < st.bumpFlash.expireMs) {
        const Cell& bc = g.at(st.bumpFlash.cellId);
        if (st.bumpFlash.edgeIdx >= 0 && st.bumpFlash.edgeIdx < static_cast<int>(bc.edges.size())) {
            const CellEdge& be = bc.edges[st.bumpFlash.edgeIdx];
            Vec2 s1 = toScreen(be.p1.x, be.p1.y);
            Vec2 s2 = toScreen(be.p2.x, be.p2.y);
            float rem = static_cast<float>(st.bumpFlash.expireMs - st.nowMs) / 420.0f;
            SDL_Color flash{255, 112, 88, static_cast<uint8_t>(std::clamp(rem * 255.0f, 0.0f, 255.0f))};
            gfx_->drawRoundedSegment(s1.x, s1.y, s2.x, s2.y, wallThick + 3, flash);
        }
    }

    // 10. Living Maze Snake (glowing multi-segment body + Viper Head sprite!)
    if (st.live && st.live->snakeActive && !st.live->snakeBody.empty()) {
        bool nightmare = (cfg.challenge > 85);
        SDL_Color bodyCol = nightmare ? SDL_Color{255, 76, 66, 235} : SDL_Color{46, 214, 112, 235};
        int segThick = std::clamp(static_cast<int>(cellPx * 0.44f), 4, 12);
        for (size_t i = 1; i < st.live->snakeBody.size(); ++i) {
            Vec2 sa = (i == 1) ? toScreen(st.live->snakeVisX, st.live->snakeVisY)
                               : toScreen(g.at(st.live->snakeBody[i - 1]).cx, g.at(st.live->snakeBody[i - 1]).cy);
            Vec2 sb = toScreen(g.at(st.live->snakeBody[i]).cx, g.at(st.live->snakeBody[i]).cy);
            int w = std::max(2, segThick - static_cast<int>(i));
            gfx_->drawRoundedSegment(sa.x, sa.y, sb.x, sb.y, w, bodyCol);
        }
        Vec2 sh = toScreen(st.live->snakeVisX, st.live->snakeVisY);
        int headSz = std::clamp(static_cast<int>(cellPx * 0.88f), 11, 28);
        if (nightmare) {
            gfx_->drawSoftCircle(static_cast<int>(sh.x), static_cast<int>(sh.y), headSz / 2 + 2, {255, 62, 52, 115});
        }
        gfx_->drawSprite(gfx_->snakeTex(), static_cast<int>(sh.x), static_cast<int>(sh.y), headSz);
    }

    // 11. Player Explorer Avatar Sprite
    Vec2 sp = toScreen(st.visualX, st.visualY);
    {
        int avSz = std::clamp(static_cast<int>(cellPx * 0.90f), 11, 32);
        SDL_Color halo = pal.accent; halo.a = 72;
        gfx_->drawSoftCircle(static_cast<int>(sp.x), static_cast<int>(sp.y), avSz / 2 + 2, halo);
        gfx_->drawSprite(gfx_->avatarTex(st.profile->avatar),
                         static_cast<int>(sp.x), static_cast<int>(sp.y + bob * 0.7f), avSz);
    }

    // 12. Fog of War Radial Lantern Mask
    if (cfg.fog && !st.won) {
        int fogRadius = std::max(46, static_cast<int>(cellPx * 3.1f));
        renderFogMask(static_cast<int>(sp.x), static_cast<int>(sp.y), fogRadius);
        if (cfg.fogTrace != TraceMode::Off && st.trail && st.trail->size() >= 2) {
            size_t total = st.trail->size();
            size_t startIdx = (cfg.fogTrace == TraceMode::Last15 && total > 16) ? (total - 16) : 0;
            int tThick = std::max(2, static_cast<int>(cellPx * 0.16f));
            for (size_t i = startIdx + 1; i < total; ++i) {
                Vec2 sa = toScreen(g.at((*st.trail)[i - 1]).cx, g.at((*st.trail)[i - 1]).cy);
                Vec2 sb = toScreen(g.at((*st.trail)[i]).cx, g.at((*st.trail)[i]).cy);
                SDL_Color ghost = pal.trail; ghost.a = 105;
                gfx_->drawRoundedSegment(sa.x, sa.y, sb.x, sb.y, tThick, ghost);
            }
        }
    }

    SDL_RenderSetClipRect(r_, nullptr);

    // 13. Translucent Top PSP HUD Bar
    gfx_->drawGlassCard(4, 2, SCREEN_W - 8, HUD_H - 4, 8, pal.cardFill, pal.cardBorder, false);
    gfx_->drawSprite(gfx_->avatarTex(st.profile->avatar), 18, HUD_H / 2, 18);

    char leftBuf[48];
    if (cfg.isStory) {
        std::snprintf(leftBuf, sizeof(leftBuf), "%s  W%d-%d", st.profile->name.c_str(), cfg.storyWorld, cfg.storyLevel);
    } else {
        std::snprintf(leftBuf, sizeof(leftBuf), "%s  %s", st.profile->name.c_str(), shapeLabel(cfg.shape));
    }
    gfx_->drawText(31, 8, leftBuf, FontSize::Small, pal.textPrimary, !pal.isLight);

    char midBuf[88];
    if (cfg.collectibles && g.totalItems > 0) {
        std::snprintf(midBuf, sizeof(midBuf), "M:%d   %.1fs   Stars:%d/%d",
                      st.moves, st.elapsedSec, st.itemsCollected, g.totalItems);
    } else {
        std::snprintf(midBuf, sizeof(midBuf), "Moves: %d    Time: %.1fs",
                      st.moves, st.elapsedSec);
    }
    gfx_->drawTextCentered(SCREEN_W / 2 + 12, 7, midBuf, FontSize::Body, pal.accent, !pal.isLight);

    gfx_->drawTextRight(SCREEN_W - 12, 8, st.followZoom ? "[SQ] Zoom" : "[SQ] Fit",
                        FontSize::Small, pal.textMuted, false);
}
