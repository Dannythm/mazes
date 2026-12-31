#include "renderer.hpp"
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
            // Native PSP ABGR8888 pixel layout (R=low byte, A=high byte) for smooth 256-level fog gradient!
            pixels[y * S + x] = (static_cast<uint32_t>(alpha) << 24)
                              | (static_cast<uint32_t>(18) << 16)
                              | (static_cast<uint32_t>(10) << 8)
                              | static_cast<uint32_t>(6);
        }
    }
    fogTex_ = SDL_CreateTexture(r_, SDL_PIXELFORMAT_ABGR8888, SDL_TEXTUREACCESS_STATIC, S, S);
    if (fogTex_) {
        SDL_SetTextureBlendMode(fogTex_, SDL_BLENDMODE_BLEND);
        SDL_UpdateTexture(fogTex_, nullptr, pixels.data(), S * static_cast<int>(sizeof(uint32_t)));
    }
}

void MazeRenderer::batchStyledPolyline(const std::vector<Vec2>& pts, float thick,
                                       SDL_Color col, WallStyle style, bool isOuter, bool drawShadow,
                                       const ThemePalette& pal) {
    if (pts.size() < 2) return;

    // 1. Optional additive neon bloom OR subtle 3D drop shadow underneath walls!
    if (style == WallStyle::Neon) {
        SDL_Color bloom = col;
        bloom.a = static_cast<uint8_t>(col.a / 3);
        for (size_t i = 1; i < pts.size(); ++i) {
            batchUnderAdd_.addBeam(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y, thick + 5.0f, bloom, true);
        }
    } else if (!pal.isLight && isOuter) {
        SDL_Color bloom = col;
        bloom.a = static_cast<uint8_t>(col.a / 4);
        for (size_t i = 1; i < pts.size(); ++i) {
            batchUnderAdd_.addBeam(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y, thick + 3.8f, bloom, true);
        }
    } else if (drawShadow) {
        SDL_Color sh{0, 0, 0, static_cast<uint8_t>(col.a / 4)};
        for (size_t i = 1; i < pts.size(); ++i) {
            batchUnder_.addBeam(pts[i - 1].x + 1.0f, pts[i - 1].y + 1.5f,
                                pts[i].x + 1.0f, pts[i].y + 1.5f, thick, sh, false);
        }
    }

    // 2. Main silky anti-aliased hardware beam
    float mainThick = (style == WallStyle::Double) ? (thick + 2.2f) : thick;
    for (size_t i = 1; i < pts.size(); ++i) {
        batchMain_.addBeam(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y, mainThick, col, false);
    }

    // 3. Inner highlight core (Neon white laser core OR Double architectural carved channel)
    if (style == WallStyle::Neon) {
        SDL_Color core{255, 255, 255, static_cast<uint8_t>(col.a * 4 / 5)};
        for (size_t i = 1; i < pts.size(); ++i) {
            batchOverAdd_.addBeam(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y, std::max(1.2f, thick * 0.42f), core, true);
        }
    } else if (style == WallStyle::Double) {
        SDL_Color inner = pal.mazeFloor;
        inner.a = col.a;
        for (size_t i = 1; i < pts.size(); ++i) {
            batchOver_.addBeam(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y, std::max(1.2f, thick * 0.55f), inner, false);
        }
    }
}

void MazeRenderer::drawPaintSwirl(int bx, int by, int bw, int bh, float phase) {
    static constexpr SDL_Color SWIRL_COLS[4] = {
        {253, 121, 168, 72}, {0, 206, 201, 72}, {162, 155, 254, 72}, {253, 203, 110, 62}
    };
    float cx = bx + bw * 0.5f;
    float cy = by + bh * 0.5f;
    float maxR = std::min(bw, bh) * 0.52f;
    for (int k = 0; k < 4; ++k) {
        float ang = phase * (0.65f + k * 0.22f) + k * 1.57f;
        float ox = cx + std::cos(ang) * maxR * 0.36f;
        float oy = cy + std::sin(ang * 1.3f) * maxR * 0.30f;
        float rad = maxR * (0.58f + 0.14f * std::sin(phase + k));
        gfx_->drawGlow(ox, oy, rad, SWIRL_COLS[k], true);
    }
}

void MazeRenderer::renderFogMask(int px, int py, int radiusPx, const SDL_Rect& clip) {
    int size = radiusPx * 2;
    SDL_Rect dst{px - radiusPx, py - radiusPx, size, size};

    SDL_RenderSetClipRect(r_, &clip);
    SDL_SetRenderDrawBlendMode(r_, SDL_BLENDMODE_BLEND);
    SDL_SetRenderDrawColor(r_, 6, 10, 18, 252);
    int clipBot = clip.y + clip.h;
    int clipRgt = clip.x + clip.w;
    if (dst.y > clip.y) {
        SDL_Rect top{clip.x, clip.y, clip.w, dst.y - clip.y};
        SDL_RenderFillRect(r_, &top);
    }
    int botY = dst.y + dst.h;
    if (botY < clipBot) {
        SDL_Rect bot{clip.x, botY, clip.w, clipBot - botY};
        SDL_RenderFillRect(r_, &bot);
    }
    int midTop = std::max(clip.y, dst.y);
    int midBot = std::min(clipBot, botY);
    if (midBot > midTop && dst.x > clip.x) {
        SDL_Rect left{clip.x, midTop, dst.x - clip.x, midBot - midTop};
        SDL_RenderFillRect(r_, &left);
    }
    int rightX = dst.x + dst.w;
    if (midBot > midTop && rightX < clipRgt) {
        SDL_Rect right{rightX, midTop, clipRgt - rightX, midBot - midTop};
        SDL_RenderFillRect(r_, &right);
    }
    if (fogTex_) {
        SDL_RenderCopy(r_, fogTex_, nullptr, &dst);
    }
}

void MazeRenderer::renderGameplay(const PlayRenderState& st) {
    if (!r_ || !gfx_ || !st.grid || !st.cfg || !st.profile) return;
    const Grid& g = *st.grid;
    const MazeConfig& cfg = *st.cfg;
    int worldId = cfg.isStory ? cfg.storyWorld : 0;
    ThemePalette pal = UiGfx::paletteFor(st.profile->theme, worldId);

    // 1. Crisp native 480x272 illustrated PSP backdrop (waves subtle during gameplay)
    gfx_->drawBackdrop(st.profile->theme, worldId, st.nowMs, false);

    const int playTop = HUD_H + 8;
    const int playH = SCREEN_H - playTop - 8;
    const int playW = SCREEN_W - 22;

    float worldW = std::max(0.1f, g.maxX - g.minX);
    float worldH = std::max(0.1f, g.maxY - g.minY);
    float midX = 0.5f * (g.minX + g.maxX);
    float midY = 0.5f * (g.minY + g.maxY);

    float rotMargin = cfg.rotating ? 0.84f : 0.96f;
    float fitScale = std::min(playW / worldW, playH / worldH) * rotMargin;
    float scale = st.followZoom ? std::max(fitScale, 25.0f / std::max(0.1f, g.avgCellSpan)) : fitScale;
    float cellPx = g.avgCellSpan * scale;

    float angle = (st.live && cfg.rotating) ? st.live->boardAngleRad : 0.0f;
    float cosA = std::cos(angle);
    float sinA = std::sin(angle);

    // Micro camera shake on bump/hit for tactile PSP feedback!
    float shakeX = 0.0f, shakeY = 0.0f;
    if (st.shakeAmt > 0.05f) {
        shakeX = std::sin(st.nowMs * 0.09f) * st.shakeAmt * 3.5f;
        shakeY = std::cos(st.nowMs * 0.11f) * st.shakeAmt * 2.5f;
    }

    float screenCx = SCREEN_W * 0.5f + shakeX;
    float screenCy = playTop + playH * 0.5f + shakeY;

    auto rotateLocal = [&](float wx, float wy) -> Vec2 {
        float lx = (wx - midX) * scale;
        float ly = (wy - midY) * scale;
        return {lx * cosA - ly * sinA, lx * sinA + ly * cosA};
    };

    if (st.followZoom) {
        Vec2 pRot = rotateLocal(st.visualX, st.visualY);
        float wantX = -pRot.x, wantY = -pRot.y;
        if (!camInitialized_) { camOffX_ = wantX; camOffY_ = wantY; camInitialized_ = true; }
        else { camOffX_ += (wantX - camOffX_) * 0.22f; camOffY_ += (wantY - camOffY_) * 0.22f; }
    } else {
        camOffX_ = 0.0f; camOffY_ = 0.0f; camInitialized_ = false;
    }

    auto toScreen = [&](float wx, float wy) -> Vec2 {
        Vec2 rot = rotateLocal(wx, wy);
        return {screenCx + camOffX_ + rot.x, screenCy + camOffY_ + rot.y};
    };

    SDL_Rect playClip{0, HUD_H, SCREEN_W, SCREEN_H - HUD_H};
    SDL_RenderSetClipRect(r_, &playClip);

    // 2. Clean 9-slice frosted-glass Maze Mat (silky smooth corners, NO ugly top-third box bar!)
    int boardW = std::min(SCREEN_W - 12, static_cast<int>(worldW * scale) + 22);
    int boardH = std::min(SCREEN_H - HUD_H - 8, static_cast<int>(worldH * scale) + 18);
    if (cfg.rotating) {
        int diag = static_cast<int>(std::hypot(worldW, worldH) * scale) + 14;
        boardW = std::min(SCREEN_W - 12, diag);
        boardH = std::min(SCREEN_H - HUD_H - 8, diag);
    }
    int bx = static_cast<int>(screenCx - boardW * 0.5f);
    int by = static_cast<int>(screenCy - boardH * 0.5f);
    gfx_->drawGlassCard(bx, by, boardW, boardH, 12, pal.mazeFloor, pal.cardBorder, false);

    // Strictly clip ALL maze geometry, trails, markers, and fog inside the rounded glass maze frame!
    SDL_Rect boardClip{bx + 3, by + 3, std::max(1, boardW - 6), std::max(1, boardH - 6)};
    SDL_RenderSetClipRect(r_, &boardClip);

    // Paint Swirl liquid bloom waves
    if (cfg.paintSwirl && st.live) {
        drawPaintSwirl(bx, by, boardW, boardH, st.live->swirlPhase);
    }

    // Batched subtle spatial center dots in Invisible Mode (1 GPU call instead of up to 400 drawGlow calls!)
    if (cfg.invisible && cellPx >= 11.0f && g.count() <= 180) {
        SDL_Color dotCol = pal.wall; dotCol.a = 65;
        batchUnder_.clear();
        batchUnder_.reserveQuads(static_cast<size_t>(g.count()));
        for (int i = 0; i < g.count(); ++i) {
            Vec2 sp = toScreen(g.at(i).cx, g.at(i).cy);
            batchUnder_.addBeam(sp.x - 1.2f, sp.y, sp.x + 1.2f, sp.y, 2.4f, dotCol, false);
        }
        gfx_->flushBeams(batchUnder_, false);
    }

    // 3. Layer 1 Trail: Smooth Low-Pass + Quadratic Bezier Spline (Non-Overpass / Under-Tunnel segments!)
    float trailThick = std::clamp(cellPx * 0.25f, 2.4f, 6.2f);
    TraceMode activeTrace = TraceMode::Full;
    if (cfg.invisible) activeTrace = cfg.invisibleTrace;
    else if (cfg.fog)  activeTrace = cfg.fogTrace;
    if (st.won) activeTrace = TraceMode::Full;

    auto drawTrailRun = [&](const std::vector<Vec2>& runPts, float alphaStart, float alphaEnd) {
        if (runPts.size() < 2) return;
        bool isTriMesh = (cfg.mesh == MazeMesh::Triangle) ||
                         (cfg.mesh == MazeMesh::Auto && cfg.shape == MazeShape::Triangle);
        std::vector<Vec2> ctrl = runPts;
        if (isTriMesh && runPts.size() >= 3) {
            std::vector<Vec2> next = ctrl;
            for (size_t i = 1; i + 1 < ctrl.size(); ++i) {
                next[i].x = 0.25f * ctrl[i - 1].x + 0.50f * ctrl[i].x + 0.25f * ctrl[i + 1].x;
                next[i].y = 0.25f * ctrl[i - 1].y + 0.50f * ctrl[i].y + 0.25f * ctrl[i + 1].y;
            }
            ctrl = std::move(next);
        }

        std::vector<Vec2> spline;
        if (ctrl.size() == 2) {
            spline = ctrl;
        } else {
            const int steps = (ctrl.size() > 85) ? 1 : 2;
            spline.reserve(ctrl.size() * steps + 2);
            spline.push_back(ctrl[0]);
            Vec2 prev{(ctrl[0].x + ctrl[1].x) * 0.5f, (ctrl[0].y + ctrl[1].y) * 0.5f};
            if (std::hypot(prev.x - spline.back().x, prev.y - spline.back().y) >= 1.5f) {
                spline.push_back(prev);
            }
            for (size_t i = 1; i + 1 < ctrl.size(); ++i) {
                Vec2 cp = ctrl[i];
                Vec2 nxt{(ctrl[i].x + ctrl[i + 1].x) * 0.5f, (ctrl[i].y + ctrl[i + 1].y) * 0.5f};
                for (int s = 1; s <= steps; ++s) {
                    float t = static_cast<float>(s) / static_cast<float>(steps);
                    float u = 1.0f - t;
                    Vec2 pt{
                        u * u * prev.x + 2.0f * u * t * cp.x + t * t * nxt.x,
                        u * u * prev.y + 2.0f * u * t * cp.y + t * t * nxt.y
                    };
                    if (std::hypot(pt.x - spline.back().x, pt.y - spline.back().y) >= 1.8f) {
                        spline.push_back(pt);
                    }
                }
                prev = nxt;
            }
            if (std::hypot(ctrl.back().x - spline.back().x, ctrl.back().y - spline.back().y) >= 0.8f) {
                spline.push_back(ctrl.back());
            }
        }

        bool drawTrailGlow = (spline.size() <= 220);
        for (size_t i = 1; i < spline.size(); ++i) {
            float t = static_cast<float>(i) / static_cast<float>(std::max<size_t>(1, spline.size() - 1));
            float fade = alphaStart + (alphaEnd - alphaStart) * t;
            if (drawTrailGlow) {
                SDL_Color glow = pal.trailGlow;
                glow.a = static_cast<uint8_t>(glow.a * fade * 0.36f);
                batchUnder_.addBeam(spline[i - 1].x, spline[i - 1].y, spline[i].x, spline[i].y,
                                    trailThick + 3.6f, glow, false);
            }
            SDL_Color core = pal.trail;
            core.a = (activeTrace == TraceMode::Last15)
                ? static_cast<uint8_t>(std::clamp(fade * 255.0f, 44.0f, 255.0f))
                : 255;
            batchMain_.addBeam(spline[i - 1].x, spline[i - 1].y, spline[i].x, spline[i].y,
                               trailThick, core, false);
        }
    };

    if (st.trail && st.trail->size() >= 2 && activeTrace != TraceMode::Off) {
        size_t total = st.trail->size();
        size_t startIdx = (activeTrace == TraceMode::Last15 && total > 16) ? (total - 16) : 0;
        bool isPolarMesh = (cfg.mesh == MazeMesh::Radial) ||
                           (cfg.mesh == MazeMesh::Auto && (cfg.shape == MazeShape::Circle || cfg.shape == MazeShape::Star));
        auto pushDoorMidpoint = [&](std::vector<Vec2>& dst, int idA, int idB) {
            if (!isPolarMesh) return;
            int eIdx = g.findEdgeTo(idA, idB);
            if (eIdx >= 0) {
                Vec2 mid = g.at(idA).edges[eIdx].midpoint();
                dst.push_back(toScreen(mid.x, mid.y));
            }
        };
        batchUnder_.clear();
        batchMain_.clear();

        if (!g.hasWeave) {
            std::vector<Vec2> raw;
            raw.reserve((total - startIdx) * (isPolarMesh ? 2 : 1));
            for (size_t i = startIdx; i < total; ++i) {
                int curId = (*st.trail)[i];
                if (i > startIdx) pushDoorMidpoint(raw, (*st.trail)[i - 1], curId);
                raw.push_back(toScreen(g.at(curId).cx, g.at(curId).cy));
            }
            drawTrailRun(raw, activeTrace == TraceMode::Last15 ? 0.22f : 1.0f, 1.0f);
        } else {
            // Layer 1 Weave Trail: draw Under-Tunnel & regular floor segments BELOW overpass decks!
            std::vector<Vec2> run;
            size_t runStart = startIdx;
            auto flushRun = [&](size_t runEnd) {
                if (run.size() >= 2) {
                    float a0 = (activeTrace == TraceMode::Last15)
                        ? (0.22f + 0.78f * static_cast<float>(runStart - startIdx) / std::max<float>(1.0f, static_cast<float>(total - startIdx - 1)))
                        : 1.0f;
                    float a1 = (activeTrace == TraceMode::Last15)
                        ? (0.22f + 0.78f * static_cast<float>(runEnd - startIdx) / std::max<float>(1.0f, static_cast<float>(total - startIdx - 1)))
                        : 1.0f;
                    drawTrailRun(run, a0, a1);
                }
                run.clear();
            };
            for (size_t i = startIdx + 1; i < total; ++i) {
                int idA = (*st.trail)[i - 1];
                int idB = (*st.trail)[i];
                const Cell& ca = g.at(idA);
                const Cell& cb = g.at(idB);
                bool isOverSeg = (ca.isOver || cb.isOver) && !ca.isUnder && !cb.isUnder;
                if (!isOverSeg) {
                    if (run.empty()) {
                        runStart = i - 1;
                        run.push_back(toScreen(ca.cx, ca.cy));
                    }
                    pushDoorMidpoint(run, idA, idB);
                    run.push_back(toScreen(cb.cx, cb.cy));
                } else {
                    flushRun(i - 1);
                }
            }
            flushRun(total - 1);
        }
        gfx_->flushBeams(batchUnder_, false);
        gfx_->flushBeams(batchMain_, false);
    }

    // 5. Clockwork Turnstile Brass Hubs (pulse brighter on the final "tock" beat before rotating!)
    if (st.live && cfg.turnstiles) {
        bool aboutToTurn = (st.live->turnstileBeatsLeft == 1);
        float warnScale = aboutToTurn ? (1.28f + 0.14f * std::sin(st.nowMs * 0.025f)) : 1.0f;
        for (int tid : st.live->turnstileCells) {
            Vec2 sp = toScreen(g.at(tid).cx, g.at(tid).cy);
            float rad = std::clamp(cellPx * 0.34f, 4.0f, 10.0f) * warnScale;
            SDL_Color outer = aboutToTurn ? SDL_Color{255, 224, 110, 210} : SDL_Color{255, 198, 64, 150};
            SDL_Color inner = aboutToTurn ? SDL_Color{255, 252, 210, 255} : SDL_Color{255, 226, 128, 240};
            gfx_->drawGlow(sp.x, sp.y, rad * 1.4f, outer, true);
            gfx_->drawGlow(sp.x, sp.y, rad * 0.7f, inner, false);
        }
    }

    // 6. Start Flag Sprite
    {
        Vec2 sp = toScreen(g.at(g.startId).cx, g.at(g.startId).cy);
        int sz = std::clamp(static_cast<int>(cellPx * 0.72f), 9, 26);
        gfx_->drawSprite(gfx_->flagTex(), static_cast<int>(sp.x), static_cast<int>(sp.y), sz, 215);
    }

    // 7. Star Hunt Collectibles + additive golden aura
    float bob = std::sin(st.nowMs * 0.0055f) * 1.3f;
    for (int i = 0; i < g.count(); ++i) {
        const Cell& c = g.at(i);
        if (!c.hasItem) continue;
        Vec2 sp = toScreen(c.cx, c.cy);
        bool isNext = (cfg.collectibleOrder == CollectibleOrder::AnyOrder) || (c.itemOrder == st.nextOrderItem);
        int sz = std::clamp(static_cast<int>(cellPx * 0.80f), 10, 26);
        if (isNext) {
            gfx_->drawGlow(sp.x, sp.y + bob, sz * 0.75f, {255, 206, 52, 110}, true);
        }
        gfx_->drawSprite(isNext ? gfx_->starOnTex() : gfx_->starOffTex(),
                         static_cast<int>(sp.x), static_cast<int>(sp.y + bob), sz, isNext ? 255 : 205);
        if (cfg.collectibleOrder == CollectibleOrder::Ordered && cellPx >= 12.0f) {
            gfx_->drawTextCentered(static_cast<int>(sp.x), static_cast<int>(sp.y + bob) - 6,
                                   std::to_string(c.itemOrder), FontSize::Small,
                                   isNext ? SDL_Color{255, 255, 240, 255} : SDL_Color{210, 224, 242, 255}, true);
        }
    }

    // 8. Goal Trophy OR Runaway Mouse + radiant pulsing bloom!
    {
        Vec2 gp = (st.live && st.live->mouseActive)
            ? toScreen(st.live->mouseVisX, st.live->mouseVisY)
            : toScreen(g.at(g.goalId).cx, g.at(g.goalId).cy);
        int sz = std::clamp(static_cast<int>(cellPx * 0.86f), 11, 30);
        if (st.goalUnlocked) {
            float pulse = 0.85f + 0.15f * std::sin(st.nowMs * 0.007f);
            SDL_Color aura = (st.live && st.live->mouseActive) ? SDL_Color{255, 132, 168, 125} : SDL_Color{255, 214, 68, 130};
            aura.a = static_cast<uint8_t>(aura.a * pulse);
            gfx_->drawGlow(gp.x, gp.y, sz * 0.90f, aura, true);
            SDL_Texture* gTex = (st.live && st.live->mouseActive) ? gfx_->mouseTex() : gfx_->trophyTex();
            gfx_->drawSprite(gTex, static_cast<int>(gp.x), static_cast<int>(gp.y - bob * 0.5f), sz);
        } else {
            gfx_->drawSprite(gfx_->lockTex(), static_cast<int>(gp.x), static_cast<int>(gp.y), sz - 2, 215);
        }
    }

    // 9. Batched Hardware Anti-Aliased Maze Walls (2-4 GPU calls total -> zero PSP DisplayList overflow!)
    float wallThick = (cellPx >= 19.0f) ? 3.2f : 2.3f;
    float pulseAlpha = 0.0f;
    if (cfg.invisible && cfg.invisibleMode == InvisibleMode::Pulse && !st.won) {
        float phase = std::fmod(st.nowMs * 0.001f, 3.5f);
        if (phase < 0.95f) pulseAlpha = std::sin((phase / 0.95f) * 3.1415926f);
    }

    batchUnder_.clear();
    batchUnderAdd_.clear();
    batchMain_.clear();
    batchOver_.clear();
    batchOverAdd_.clear();
    bool drawWallShadow = (g.count() <= 130 && cellPx >= 14.0f);

    std::vector<Vec2> sPts;
    sPts.reserve(8);
    for (int i = 0; i < g.count(); ++i) {
        const Cell& c = g.at(i);
        if (c.isUnder) continue; // Under-tunnel passageways live cleanly below overpass decks!
        for (int eIdx = 0; eIdx < static_cast<int>(c.edges.size()); ++eIdx) {
            const CellEdge& e = c.edges[eIdx];
            if (!e.wall || e.pts.size() < 2) continue;
            if (e.isGuardrail) continue; // Drawn as raised bridge guardrails on top of roadbed in Layer 2!
            if (!e.isOuter && e.neighbor >= 0 && i > e.neighbor) continue;

            sPts.clear();
            for (const auto& pt : e.pts) sPts.push_back(toScreen(pt.x, pt.y));

            if (!cfg.invisible || st.won || e.isOuter) {
                SDL_Color wc = e.isOuter ? pal.outerWall
                             : (e.isTurnstile ? SDL_Color{255, 198, 72, 255} : pal.wall);
                batchStyledPolyline(sPts, e.isOuter ? wallThick + 1.0f : wallThick, wc, cfg.wallStyle, e.isOuter, drawWallShadow, pal);
            } else {
                bool rev = e.revealed;
                if (!rev && e.neighbor >= 0) {
                    int revIdx = g.findEdgeTo(e.neighbor, i);
                    if (revIdx >= 0) rev = g.at(e.neighbor).edges[revIdx].revealed;
                }
                if (cfg.invisibleMode == InvisibleMode::Reveal && rev) {
                    SDL_Color wc = pal.wall; wc.a = 215;
                    batchStyledPolyline(sPts, wallThick, wc, cfg.wallStyle, false, false, pal);
                } else if (cfg.invisibleMode == InvisibleMode::Pulse && pulseAlpha > 0.04f) {
                    SDL_Color wc = pal.wall;
                    wc.a = static_cast<uint8_t>(std::clamp(pulseAlpha * 195.0f, 0.0f, 225.0f));
                    batchStyledPolyline(sPts, wallThick, wc, cfg.wallStyle, false, false, pal);
                }
            }
        }
    }
    gfx_->flushBeams(batchUnder_, false);
    gfx_->flushBeams(batchUnderAdd_, true);
    gfx_->flushBeams(batchMain_, false);
    gfx_->flushBeams(batchOver_, false);
    gfx_->flushBeams(batchOverAdd_, true);

    // Active Invisible Wall Bump Shimmer (additive glowing red-amber beam!)
    if (cfg.invisible && !st.won && st.bumpFlash.cellId >= 0 && st.nowMs < st.bumpFlash.expireMs) {
        const Cell& bc = g.at(st.bumpFlash.cellId);
        if (st.bumpFlash.edgeIdx >= 0 && st.bumpFlash.edgeIdx < static_cast<int>(bc.edges.size())) {
            const CellEdge& be = bc.edges[st.bumpFlash.edgeIdx];
            if (be.pts.size() >= 2) {
                float rem = static_cast<float>(st.bumpFlash.expireMs - st.nowMs) / 420.0f;
                SDL_Color flash{255, 118, 86, static_cast<uint8_t>(std::clamp(rem * 255.0f, 0.0f, 255.0f))};
                sPts.clear();
                for (const auto& pt : be.pts) sPts.push_back(toScreen(pt.x, pt.y));
                for (size_t k = 1; k < sPts.size(); ++k) {
                    gfx_->drawBeam(sPts[k - 1].x, sPts[k - 1].y, sPts[k].x, sPts[k].y, wallThick + 4.5f, flash, true);
                }
            }
        }
    }

    // 10. Living Maze Snake (batched body segments -> 1 GPU call!)
    if (st.live && st.live->snakeActive && !st.live->snakeBody.empty()) {
        bool nightmare = (cfg.challenge > 85);
        SDL_Color bodyCol = nightmare ? SDL_Color{255, 76, 66, 240} : SDL_Color{46, 214, 112, 240};
        float segThick = std::clamp(cellPx * 0.44f, 4.0f, 11.5f);
        batchMain_.clear();
        for (size_t i = 1; i < st.live->snakeBody.size(); ++i) {
            Vec2 sa = (i == 1) ? toScreen(st.live->snakeVisX, st.live->snakeVisY)
                               : toScreen(g.at(st.live->snakeBody[i - 1]).cx, g.at(st.live->snakeBody[i - 1]).cy);
            Vec2 sb = toScreen(g.at(st.live->snakeBody[i]).cx, g.at(st.live->snakeBody[i]).cy);
            batchMain_.addBeam(sa.x, sa.y, sb.x, sb.y, std::max(2.5f, segThick - i * 1.1f), bodyCol, false);
        }
        gfx_->flushBeams(batchMain_, false);
        Vec2 sh = toScreen(st.live->snakeVisX, st.live->snakeVisY);
        int headSz = std::clamp(static_cast<int>(cellPx * 0.88f), 11, 28);
        gfx_->drawGlow(sh.x, sh.y, headSz * 0.78f, nightmare ? SDL_Color{255, 62, 52, 145} : SDL_Color{46, 214, 112, 110}, true);
        gfx_->drawSprite(gfx_->snakeTex(), static_cast<int>(sh.x), static_cast<int>(sh.y), headSz);
    }

    // 11. Live Sparkle Particle Bursts (on Star pickup & Goal unlock!)
    if (st.sparks) {
        for (const auto& spk : *st.sparks) {
            float alphaFrac = std::clamp(spk.life / std::max(0.01f, spk.maxLife), 0.0f, 1.0f);
            Vec2 ss = toScreen(spk.wx, spk.wy);
            SDL_Color c = spk.col;
            c.a = static_cast<uint8_t>(255 * alphaFrac);
            gfx_->drawGlow(ss.x, ss.y, 4.5f + 4.0f * (1.0f - alphaFrac), c, true);
        }
    }

    // 11.5 Dimmed Player Avatar when diving UNDER a 3D Weave Overpass!
    Vec2 sp = toScreen(st.visualX, st.visualY);
    bool playerUnder = (st.playerCell >= 0 && st.playerCell < g.count() && g.at(st.playerCell).isUnder);
    int avSz = std::clamp(static_cast<int>(cellPx * 0.90f), 11, 32);
    if (playerUnder) {
        gfx_->drawSprite(gfx_->avatarTex(st.profile->avatar),
                         static_cast<int>(sp.x), static_cast<int>(sp.y + bob * 0.7f), avSz, 115);
    }

    // 11.8 Layer 2: Shape-Native 3D Weave Overpass Decks (Shadows + Exact Cell Polygon Roadbed + Raised Guardrails!)
    if (g.hasWeave && (!cfg.invisible || st.won)) {
        SDL_Color shadowCol = pal.isLight ? SDL_Color{45, 25, 80, 72} : SDL_Color{4, 8, 16, 160};
        SDL_Color roadCol   = {pal.mazeFloor.r, pal.mazeFloor.g, pal.mazeFloor.b, 250};
        SDL_Color tintCol   = {pal.accent.r, pal.accent.g, pal.accent.b, static_cast<uint8_t>(pal.isLight ? 36 : 42)};
        SDL_Color railCol   = pal.isLight ? SDL_Color{142, 68, 173, 255} : SDL_Color{85, 239, 196, 255};
        float shDepth = std::clamp(cellPx * 0.28f, 3.0f, 8.5f);
        float railThick = std::max(2.8f, wallThick * 1.25f);

        batchUnder_.clear();
        batchUnderAdd_.clear();
        batchMain_.clear();
        batchOver_.clear();
        batchOverAdd_.clear();

        std::vector<Vec2> polyS;
        std::vector<Vec2> shQuad(4);
        for (int i = 0; i < g.count(); ++i) {
            const Cell& m = g.at(i);
            if (!m.isOver || m.poly.size() < 3) continue;

            Vec2 ctr = toScreen(m.cx, m.cy);

            // Pass 1: Outward drop shadows cast from both tunnel-side guardrail edges into the 2 under-tunnel cells
            for (const auto& e : m.edges) {
                if (!e.isGuardrail || e.pts.size() < 2) continue;
                for (size_t k = 1; k < e.pts.size(); ++k) {
                    Vec2 a = toScreen(e.pts[k - 1].x, e.pts[k - 1].y);
                    Vec2 b = toScreen(e.pts[k].x, e.pts[k].y);
                    float ex = b.x - a.x, ey = b.y - a.y;
                    float len = std::hypot(ex, ey);
                    if (len < 1.0f) continue;
                    float nx = -ey / len, ny = ex / len;
                    float mx = (a.x + b.x) * 0.5f, my = (a.y + b.y) * 0.5f;
                    if ((mx - ctr.x) * nx + (my - ctr.y) * ny < 0.0f) { nx = -nx; ny = -ny; }
                    shQuad[0] = a;
                    shQuad[1] = b;
                    shQuad[2] = {b.x + nx * shDepth, b.y + ny * shDepth};
                    shQuad[3] = {a.x + nx * shDepth, a.y + ny * shDepth};
                    gfx_->fillPoly(shQuad, shadowCol);
                }
            }

            // Pass 2: Exact cell-shape roadbed (Hexagon on Hex, Curved Sector on Circle/Star, Square on Square!)
            polyS.clear();
            polyS.reserve(m.poly.size());
            for (const auto& pt : m.poly) polyS.push_back(toScreen(pt.x, pt.y));
            gfx_->fillPoly(polyS, roadCol);
            gfx_->fillPoly(polyS, tintCol);

            // Pass 3 & 4: Re-stroke regular closed side walls + raised glowing bridge guardrails!
            for (const auto& e : m.edges) {
                if (!e.wall || e.pts.size() < 2) continue;
                sPts.clear();
                for (const auto& pt : e.pts) sPts.push_back(toScreen(pt.x, pt.y));
                if (e.isGuardrail) {
                    if (cfg.wallStyle == WallStyle::Neon) {
                        SDL_Color rBloom = railCol; rBloom.a = 95;
                        for (size_t k = 1; k < sPts.size(); ++k) {
                            batchUnderAdd_.addBeam(sPts[k - 1].x, sPts[k - 1].y, sPts[k].x, sPts[k].y, railThick + 4.2f, rBloom, true);
                        }
                    }
                    for (size_t k = 1; k < sPts.size(); ++k) {
                        batchOver_.addBeam(sPts[k - 1].x, sPts[k - 1].y, sPts[k].x, sPts[k].y, railThick, railCol, false);
                    }
                } else {
                    batchStyledPolyline(sPts, wallThick, pal.wall, cfg.wallStyle, false, false, pal);
                }
            }
        }
        gfx_->flushBeams(batchUnderAdd_, true);
        gfx_->flushBeams(batchMain_, false);
        gfx_->flushBeams(batchOver_, false);
        gfx_->flushBeams(batchOverAdd_, true);

        // Layer 3: Draw Over-Bridge trail segments cleanly ON TOP OF the overpass roadbeds!
        if (st.trail && st.trail->size() >= 2 && activeTrace != TraceMode::Off) {
            size_t total = st.trail->size();
            size_t startIdx = (activeTrace == TraceMode::Last15 && total > 16) ? (total - 16) : 0;
            batchUnder_.clear();
            batchMain_.clear();
            for (size_t i = startIdx + 1; i < total; ++i) {
                const Cell& ca = g.at((*st.trail)[i - 1]);
                const Cell& cb = g.at((*st.trail)[i]);
                if ((ca.isOver || cb.isOver) && !ca.isUnder && !cb.isUnder) {
                    Vec2 sa = toScreen(ca.cx, ca.cy);
                    Vec2 sb = toScreen(cb.cx, cb.cy);
                    SDL_Color glow = pal.trailGlow; glow.a = static_cast<uint8_t>(glow.a * 0.36f);
                    batchUnder_.addBeam(sa.x, sa.y, sb.x, sb.y, trailThick + 3.6f, glow, false);
                    SDL_Color core = pal.trail; core.a = 255;
                    batchMain_.addBeam(sa.x, sa.y, sb.x, sb.y, trailThick, core, false);
                }
            }
            gfx_->flushBeams(batchUnder_, false);
            gfx_->flushBeams(batchMain_, false);
        }
    }

    // 12. Full-Bright Player Explorer Avatar + Glowing Halo (drawn ON TOP when not diving under a bridge!)
    if (!playerUnder) {
        SDL_Color halo = pal.accent; halo.a = 120;
        gfx_->drawGlow(sp.x, sp.y, avSz * 0.78f, halo, !pal.isLight);
        gfx_->drawSprite(gfx_->avatarTex(st.profile->avatar),
                         static_cast<int>(sp.x), static_cast<int>(sp.y + bob * 0.7f), avSz);
    }

    // 13. Fog of War Radial Lantern Mask (batched ghost trail -> 1 GPU call!)
    if (cfg.fog && !st.won) {
        int fogRadius = std::max(46, static_cast<int>(cellPx * 3.1f));
        renderFogMask(static_cast<int>(sp.x), static_cast<int>(sp.y), fogRadius, boardClip);
        if (cfg.fogTrace != TraceMode::Off && st.trail && st.trail->size() >= 2) {
            size_t total = st.trail->size();
            size_t startIdx = (cfg.fogTrace == TraceMode::Last15 && total > 16) ? (total - 16) : 0;
            float tThick = std::max(2.0f, cellPx * 0.16f);
            SDL_Color ghost = pal.trail; ghost.a = 125;
            batchOverAdd_.clear();
            batchOverAdd_.reserveQuads(total - startIdx);
            for (size_t i = startIdx + 1; i < total; ++i) {
                Vec2 sa = toScreen(g.at((*st.trail)[i - 1]).cx, g.at((*st.trail)[i - 1]).cy);
                Vec2 sb = toScreen(g.at((*st.trail)[i]).cx, g.at((*st.trail)[i]).cy);
                batchOverAdd_.addBeam(sa.x, sa.y, sb.x, sb.y, tThick, ghost, true);
            }
            gfx_->flushBeams(batchOverAdd_, true);
        }
    }

    SDL_RenderSetClipRect(r_, nullptr);

    // 14. Sleek PSP Top HUD Bar (zero-allocation pre-baked HUD digits -> ZERO 10Hz FreeType/cache thrash!)
    gfx_->drawGlassCard(4, 2, SCREEN_W - 8, HUD_H - 4, 10, pal.cardFill, pal.cardBorder, false);
    gfx_->drawSprite(gfx_->avatarTex(st.profile->avatar), 18, HUD_H / 2, 18);

    char leftBuf[48];
    if (cfg.isStory) {
        std::snprintf(leftBuf, sizeof(leftBuf), "%s  W%d-%d", st.profile->name.c_str(), cfg.storyWorld, cfg.storyLevel);
    } else {
        std::snprintf(leftBuf, sizeof(leftBuf), "%s  %s", st.profile->name.c_str(), shapeLabel(cfg.shape));
    }
    gfx_->drawText(31, 7, leftBuf, FontSize::Small, pal.textPrimary, !pal.isLight);

    // Static cached labels + pre-baked 2x numeric glyph strip (zero texture creation during gameplay!)
    char mvNum[16], tmNum[20], stNum[20];
    std::snprintf(mvNum, sizeof(mvNum), "%d", st.moves);
    std::snprintf(tmNum, sizeof(tmNum), "%.1fs", st.elapsedSec);
    bool showStars = (cfg.collectibles && g.totalItems > 0);
    if (showStars) std::snprintf(stNum, sizeof(stNum), "%d/%d", st.itemsCollected, g.totalItems);

    const bool hudOut = !pal.isLight;
    const int wMvLbl = gfx_->measureTextWidth("Moves ", FontSize::Body);
    const int wMvNum = gfx_->measureFastHudWidth(mvNum);
    const int wTmLbl = showStars ? 0 : gfx_->measureTextWidth("Time ", FontSize::Body);
    const int wTmNum = gfx_->measureFastHudWidth(tmNum);
    const int wStLbl = showStars ? gfx_->measureTextWidth("Stars ", FontSize::Body) : 0;
    const int wStNum = showStars ? gfx_->measureFastHudWidth(stNum) : 0;
    const int gap = showStars ? 10 : 14;

    int totalMidW = wMvLbl + wMvNum + gap + wTmLbl + wTmNum + (showStars ? (gap + wStLbl + wStNum) : 0);
    int mx = (SCREEN_W / 2 + 6) - totalMidW / 2;

    gfx_->drawText(mx, 7, "Moves ", FontSize::Body, pal.accent, hudOut); mx += wMvLbl;
    gfx_->drawFastHudText(mx, 7, mvNum, pal.accent, hudOut); mx += wMvNum + gap;
    if (!showStars) {
        gfx_->drawText(mx, 7, "Time ", FontSize::Body, pal.accent, hudOut); mx += wTmLbl;
    }
    gfx_->drawFastHudText(mx, 7, tmNum, pal.accent, hudOut); mx += wTmNum;
    if (showStars) {
        mx += gap;
        gfx_->drawText(mx, 7, "Stars ", FontSize::Body, pal.accent, hudOut); mx += wStLbl;
        gfx_->drawFastHudText(mx, 7, stNum, pal.accent, hudOut);
    }

    gfx_->drawPsButton(PsBtn::Square, SCREEN_W - 44, HUD_H / 2, 13);
    gfx_->drawText(SCREEN_W - 35, 7, st.followZoom ? "Zoom" : "Fit", FontSize::Small, pal.textPrimary, !pal.isLight);
}
