#include <SDL.h>
#ifdef __PSP__
#include <pspdisplay.h>
#include <psppower.h>
#endif
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <ctime>
#include <fstream>
#include <sstream>
#include <string>
#include <utility>
#include <vector>

#include "audio.hpp"
#include "campaign.hpp"
#include "generator.hpp"
#include "grid.hpp"
#include "maze_config.hpp"
#include "mechanics.hpp"
#include "renderer.hpp"
#include "save.hpp"
#include "ui_gfx.hpp"

namespace {

enum PspButton {
    PSP_BTN_TRIANGLE = 0,
    PSP_BTN_CIRCLE   = 1,
    PSP_BTN_CROSS    = 2,
    PSP_BTN_SQUARE   = 3,
    PSP_BTN_L        = 4,
    PSP_BTN_R        = 5,
    PSP_BTN_DOWN     = 6,
    PSP_BTN_LEFT     = 7,
    PSP_BTN_UP       = 8,
    PSP_BTN_RIGHT    = 9,
    PSP_BTN_SELECT   = 10,
    PSP_BTN_START    = 11
};

enum class Screen {
    ProfileSelect,
    ProfileEditor,
    HubMenu,
    StoryMap,
    StoryLevels,
    CustomSetup,
    Achievements,
    Stats,
    Settings,
    Playing,
    Paused,
    Victory,
    GameOver
};

struct InputState {
    bool up = false, down = false, left = false, right = false;
    bool prevUp = false, prevDown = false, prevLeft = false, prevRight = false;
    float stickX = 0.0f, stickY = 0.0f;
    bool confirm = false, back = false, reset = false, zoom = false;
    bool pause = false, select = false, shoulderL = false, shoulderR = false;

    bool hasHeldVec = false;
    float lastVecX = 0.0f, lastVecY = 0.0f;
    uint32_t nextRepeatMs = 0;
    bool heldL = false, heldR = false;

    void clearEdges() {
        confirm = back = reset = zoom = pause = select = shoulderL = shoulderR = false;
    }
    bool upPressed() const { return up && !prevUp; }
    bool downPressed() const { return down && !prevDown; }
    bool leftPressed() const { return left && !prevLeft; }
    bool rightPressed() const { return right && !prevRight; }
};

struct VictoryResult {
    int stars = 3;
    int percentile = 95;
    int moves = 0;
    int idealSteps = 1;
    float elapsedSec = 0.0f;
    bool newRecord = false;
    std::string worldUnlockBanner;
    std::vector<std::string> newMedals;
};

struct ConfettiParticle {
    float x, y, vx, vy;
    SDL_Color col;
    int size;
};

std::string randomSeedString() {
    return std::to_string(100000 + (std::rand() % 899999));
}

VictoryResult evaluateVictory(const Grid& g, const MazeConfig& cfg, int moves, float elapsedSec) {
    VictoryResult res;
    res.moves = moves;
    res.idealSteps = std::max(1, g.idealSteps);
    res.elapsedSec = elapsedSec;

    float stepRatio = static_cast<float>(res.idealSteps) / static_cast<float>(std::max(1, moves));
    int stepPct = std::clamp(static_cast<int>(std::round(stepRatio * 100.0f)), 5, 99);

    float secPerStep = 0.42f;
    if (cfg.fog) secPerStep += 0.25f;
    if (cfg.invisible) secPerStep += 0.45f;
    if (cfg.collectibles) secPerStep += 0.12f;
    if (cfg.catMouse || cfg.snake) secPerStep += 0.18f;
    if (cfg.turnstiles || cfg.rotating || cfg.sliding || cfg.slitherWalls) secPerStep += 0.15f;

    float idealTime = std::max(3.5f, static_cast<float>(res.idealSteps) * secPerStep + 1.8f);
    float timeRatio = idealTime / std::max(0.5f, elapsedSec);
    int timePct = std::clamp(static_cast<int>(std::round(std::min(1.0f, timeRatio) * 100.0f)), 5, 99);

    res.percentile = std::clamp(static_cast<int>(std::round(stepPct * 0.65f + timePct * 0.35f)), 5, 99);
    int threeStarCutoff = cfg.isStory ? cfg.threeStarPct : 88;
    if (res.percentile >= threeStarCutoff) res.stars = 3;
    else if (res.percentile >= 50)         res.stars = 2;
    else                                   res.stars = 1;
    return res;
}

static constexpr const char* OSK_ROWS[3] = {
    "ABCDEFGHIJ",
    "KLMNOPQRST",
    "UVWXYZ0123"
};

SDL_Color tierColor(AchTier t) {
    switch (t) {
        case AchTier::Normal: return {92, 224, 184, 255};
        case AchTier::Hard:   return {116, 185, 255, 255};
        case AchTier::Brutal: return {255, 132, 92, 255};
        case AchTier::Mythic: return {255, 214, 68, 255};
    }
    return {200, 220, 235, 255};
}

class MazeApp {
public:
    bool init() {
#ifdef __PSP__
        // Unlock full Sony PSP 333 MHz CPU / 166 MHz Bus (retail PSP standard vs 222 MHz default!)
        scePowerSetClockFrequency(333, 333, 166);
#endif
        std::srand(static_cast<unsigned int>(std::time(nullptr)));
        if (SDL_Init(SDL_INIT_VIDEO | SDL_INIT_AUDIO | SDL_INIT_JOYSTICK) != 0) return false;
        if (SDL_NumJoysticks() > 0) joy_ = SDL_JoystickOpen(0);

        Uint32 winFlags = SDL_WINDOW_SHOWN;
#ifdef __PSP__
        winFlags |= SDL_WINDOW_FULLSCREEN;
#endif
        window_ = SDL_CreateWindow("Maze Explorer",
                                   SDL_WINDOWPOS_CENTERED, SDL_WINDOWPOS_CENTERED,
                                   UiGfx::SCREEN_W, UiGfx::SCREEN_H, winFlags);
        if (!window_) return false;

        sdlRenderer_ = SDL_CreateRenderer(window_, -1,
                                          SDL_RENDERER_ACCELERATED | SDL_RENDERER_PRESENTVSYNC);
        if (!sdlRenderer_) sdlRenderer_ = SDL_CreateRenderer(window_, -1, SDL_RENDERER_SOFTWARE);
        if (!sdlRenderer_) return false;

        SDL_RenderSetLogicalSize(sdlRenderer_, UiGfx::SCREEN_W, UiGfx::SCREEN_H);
        if (!gfx_.init(sdlRenderer_)) return false;
        renderer_.init(sdlRenderer_, &gfx_);
        sound_.init();
        SaveManager::load(save_);
        sound_.setMuted(save_.settings.soundMuted);
        sound_.setMusicMuted(save_.settings.musicMuted);

        profileCursor_ = save_.activeIndex;
        customCfg_.wallStyle = save_.settings.defaultWallStyle;
        customCfg_.seed = randomSeedString();
        transProgress_ = 0.0f;
        transDir_ = 1;
        syncMusic();

        // Optional Dev Mode file trigger (drop empty devmode.txt beside EBOOT.PBP)
        {
            std::ifstream df("devmode.txt");
            if (df.good()) devMode_ = true;
        }
        // Optional automated PPSSPP screenshot test harness (only runs if autotest.txt exists!)
        loadAutoTestQueue();
        return true;
    }

    void shutdown() {
        save_.settings.soundMuted = sound_.isMuted();
        save_.settings.musicMuted = sound_.isMusicMuted();
        SaveManager::save(save_);
        renderer_.shutdown();
        gfx_.shutdown();
        sound_.shutdown();
        if (joy_) { SDL_JoystickClose(joy_); joy_ = nullptr; }
        if (sdlRenderer_) { SDL_DestroyRenderer(sdlRenderer_); sdlRenderer_ = nullptr; }
        if (window_) { SDL_DestroyWindow(window_); window_ = nullptr; }
        SDL_Quit();
    }

    void run() {
        uint32_t lastMs = SDL_GetTicks();
        while (running_) {
            uint32_t nowMs = SDL_GetTicks();
            float dt = std::min(0.05f, static_cast<float>(nowMs - lastMs) / 1000.0f);
            lastMs = nowMs;

            pollInput();
            update(dt, nowMs);
            render(nowMs);
#ifndef __PSP__
            SDL_Delay(1);
#endif
        }
    }

private:
    // Fluid PSP-style screen transition helper (cubic ease-out slide + crisp fade!)
    void switchScreen(Screen next, int slideDir = 1) {
        screen_ = next;
        transProgress_ = 0.0f;
        transDir_ = slideDir;
        syncMusic();
    }

    // Automatically routes all 24 soundtracks across Menus, Map, Story Worlds, Custom Mode & Overlays
    void syncMusic() {
        if (screen_ == Screen::Paused || screen_ == Screen::Victory || screen_ == Screen::GameOver) {
            sound_.setMusicDucked(true);
            sound_.resetMusicIntensity(false);
            sound_.setRhythmCues(0, 0);
            prevDangerLevel_ = 0.0f;
            return;
        }
        sound_.setMusicDucked(false);
        if (screen_ == Screen::Playing) {
            int trackId = activeCfg_.isStory
                ? worldMusicTrackId(activeCfg_.storyWorld)
                : std::clamp(activeCfg_.musicTrack, 0, MUSIC_TRACK_COUNT - 1);
            sound_.playTrack(trackId);
            int tBeats = (activeCfg_.turnstiles && !activeCfg_.sliding) ? LiveMechanics::turnstileBeatPeriod(activeCfg_.challenge) : 0;
            int sBeats = activeCfg_.shifting ? LiveMechanics::shiftingBeatPeriod(activeCfg_.challenge) : 0;
            sound_.setRhythmCues(tBeats, sBeats);
            return;
        }
        sound_.resetMusicIntensity(true);
        sound_.setRhythmCues(0, 0);
        prevDangerLevel_ = 0.0f;
        if (screen_ == Screen::StoryMap) {
            sound_.playTrack(MUSIC_TRACK_MAP);
        } else if (screen_ == Screen::StoryLevels) {
            sound_.playTrack(worldMusicTrackId(selectedWorld_));
        } else if (screen_ == Screen::CustomSetup) {
            ProfileUnlocks u = campaign::computeUnlocks(save_.active(), devMode_);
            if (customCfg_.musicTrack < 0 || customCfg_.musicTrack >= MUSIC_TRACK_COUNT || !u.musicTracks[customCfg_.musicTrack]) {
                customCfg_.musicTrack = MUSIC_TRACK_CUSTOM;
            }
            sound_.playTrack(customCfg_.musicTrack);
        } else {
            sound_.playTrack(MUSIC_TRACK_MENU);
        }
    }

    // Dynamic proximity sound design for Snake (heartbeat/bass/hats/hiss) and Cat & Mouse (sparkle/groove/squeak)
    void updateDynamicAudio(uint32_t nowMs, bool mouseJustMoved = false, bool snakeJustMoved = false) {
        if (screen_ != Screen::Playing || won_ || grid_.count() <= 0) {
            sound_.resetMusicIntensity(false);
            prevDangerLevel_ = 0.0f;
            return;
        }

        float danger = 0.0f;
        float chase = 0.0f;

        // 1. Snake Threat Proximity
        if (activeCfg_.snake && live_.snakeActive && !live_.snakeBody.empty()) {
            int head = live_.snakeBody.front();
            int distToSnake = grid_.shortestDistance(playerCell_, head, false, 12);
            if (activeCfg_.challenge > 85) {
                int rawDist = grid_.shortestDistance(playerCell_, head, true, 10);
                if (rawDist >= 0 && (distToSnake < 0 || rawDist + 1 < distToSnake)) {
                    distToSnake = rawDist + 1;
                }
            }
            if (distToSnake >= 0 && distToSnake < 10) {
                danger = (distToSnake <= 1) ? 1.0f : std::pow(1.0f - static_cast<float>(distToSnake - 1) / 9.0f, 1.45f);
            }

            // Combined Cat & Mouse + Hunting Snake (>50%): feel the race as Snake approaches Mouse!
            if (activeCfg_.catMouse && activeCfg_.challenge > 50 && goalUnlocked_ && live_.mouseActive && live_.mouseCell >= 0) {
                int s2m = grid_.shortestDistance(head, live_.mouseCell, activeCfg_.challenge > 85, 8);
                if (s2m >= 0 && s2m <= 6) {
                    float raceD = (s2m <= 1) ? 0.92f : std::pow(1.0f - static_cast<float>(s2m - 1) / 5.5f, 1.4f) * 0.85f;
                    if (raceD > danger) danger = raceD;
                }
            }

            bool crossedCritical = (danger >= 0.70f && prevDangerLevel_ < 0.70f);
            bool sustainedClose  = (snakeJustMoved && danger >= 0.82f && (nowMs - lastSnakeHissMs_ > 2800));
            if ((crossedCritical && (nowMs - lastSnakeHissMs_ > 1600)) || sustainedClose) {
                lastSnakeHissMs_ = nowMs;
                sound_.playSnakeHiss(danger);
            }
        }

        // 2. Cat & Mouse Pursuit Proximity
        if (activeCfg_.catMouse && goalUnlocked_ && live_.mouseActive && live_.mouseCell >= 0) {
            int distToMouse = grid_.shortestDistance(playerCell_, live_.mouseCell, false, 12);
            if (distToMouse >= 0 && distToMouse < 10) {
                chase = (distToMouse <= 1) ? 1.0f : std::pow(1.0f - static_cast<float>(distToMouse - 1) / 9.0f, 1.35f);
            }
            if (mouseJustMoved && distToMouse >= 0 && distToMouse <= 3 && (nowMs - lastMouseSqueakMs_ > 1800)) {
                lastMouseSqueakMs_ = nowMs;
                sound_.playMouseSqueak(std::max(0.55f, chase));
            }
        }

        // 3. Subtle final-stretch lift on the last Star Hunt collectible
        if (activeCfg_.collectibles && grid_.totalItems > 1 && itemsCollected_ == grid_.totalItems - 1) {
            if (chase < 0.24f) chase = 0.24f;
        }

        prevDangerLevel_ = danger;
        sound_.setMusicIntensity(danger, chase);
    }

    int slideOffsetX() const {
        if (transProgress_ >= 1.0f) return 0;
        float inv = 1.0f - transProgress_;
        float ease = inv * inv * inv; // cubic ease-out!
        return static_cast<int>(std::round(ease * 28.0f * static_cast<float>(transDir_)));
    }

    ThemeId currentUiTheme() const {
        if (screen_ == Screen::ProfileEditor) return editDraft_.theme;
        if (screen_ == Screen::ProfileSelect &&
            profileCursor_ >= 0 && profileCursor_ < static_cast<int>(save_.profiles.size())) {
            return save_.profiles[profileCursor_].theme;
        }
        return save_.active().theme;
    }

    void showToast(const std::string& msg, uint32_t nowMs) {
        toastText_ = msg;
        toastExpireMs_ = nowMs + 2200;
    }

    void spawnSparks(float wx, float wy, SDL_Color col, int count = 12) {
        for (int i = 0; i < count; ++i) {
            float ang = (static_cast<float>(std::rand()) / RAND_MAX) * 6.28318f;
            float spd = (1.1f + (static_cast<float>(std::rand()) / RAND_MAX) * 2.6f) * grid_.avgCellSpan;
            float life = 0.28f + (static_cast<float>(std::rand()) / RAND_MAX) * 0.28f;
            sparks_.push_back({wx, wy, std::cos(ang) * spd, std::sin(ang) * spd, life, life, col});
        }
    }

    void pollInput() {
        input_.prevUp = input_.up;
        input_.prevDown = input_.down;
        input_.prevLeft = input_.left;
        input_.prevRight = input_.right;
        input_.clearEdges();

        SDL_Event e;
        while (SDL_PollEvent(&e)) {
            if (e.type == SDL_QUIT) {
                running_ = false;
            } else if (e.type == SDL_KEYDOWN && !e.key.repeat) {
                switch (e.key.keysym.sym) {
                    case SDLK_RETURN: case SDLK_SPACE: case SDLK_x: input_.confirm = true; break;
                    case SDLK_ESCAPE: case SDLK_BACKSPACE: case SDLK_c: input_.back = true; break;
                    case SDLK_r: case SDLK_t: input_.reset = true; break;
                    case SDLK_z: case SDLK_TAB: input_.zoom = true; break;
                    case SDLK_p: input_.pause = true; break;
                    case SDLK_DELETE: input_.select = true; break;
                    case SDLK_q: input_.shoulderL = true; break;
                    case SDLK_e: input_.shoulderR = true; break;
                    case SDLK_m:
                        sound_.setMuted(!sound_.isMuted());
                        save_.settings.soundMuted = sound_.isMuted();
                        break;
                    default: break;
                }
            } else if (e.type == SDL_JOYBUTTONDOWN) {
                switch (e.jbutton.button) {
                    case PSP_BTN_CROSS:    input_.confirm = true; break;
                    case PSP_BTN_CIRCLE:   input_.back = true; break;
                    case PSP_BTN_TRIANGLE: input_.reset = true; break;
                    case PSP_BTN_SQUARE:   input_.zoom = true; break;
                    case PSP_BTN_START:    input_.pause = true; break;
                    case PSP_BTN_SELECT:   input_.select = true; break;
                    case PSP_BTN_L:        input_.shoulderL = true; break;
                    case PSP_BTN_R:        input_.shoulderR = true; break;
                    default: break;
                }
            }
        }

        const Uint8* keys = SDL_GetKeyboardState(nullptr);
        bool up    = keys[SDL_SCANCODE_UP]    || keys[SDL_SCANCODE_W];
        bool down  = keys[SDL_SCANCODE_DOWN]  || keys[SDL_SCANCODE_S];
        bool left  = keys[SDL_SCANCODE_LEFT]  || keys[SDL_SCANCODE_A];
        bool right = keys[SDL_SCANCODE_RIGHT] || keys[SDL_SCANCODE_D];

        float sx = (right ? 1.0f : 0.0f) - (left ? 1.0f : 0.0f);
        float sy = (down ? 1.0f : 0.0f)  - (up ? 1.0f : 0.0f);

        if (joy_) {
            if (SDL_JoystickGetButton(joy_, PSP_BTN_UP))    { up = true;    sy = -1.0f; }
            if (SDL_JoystickGetButton(joy_, PSP_BTN_DOWN))  { down = true;  sy =  1.0f; }
            if (SDL_JoystickGetButton(joy_, PSP_BTN_LEFT))  { left = true;  sx = -1.0f; }
            if (SDL_JoystickGetButton(joy_, PSP_BTN_RIGHT)) { right = true; sx =  1.0f; }

            static constexpr int DEADZONES[3] = {15000, 11000, 7500};
            int dz = DEADZONES[std::clamp(save_.settings.analogSensitivity, 0, 2)];
            Sint16 ax = SDL_JoystickGetAxis(joy_, 0);
            Sint16 ay = SDL_JoystickGetAxis(joy_, 1);
            if (std::abs(ax) > dz || std::abs(ay) > dz) {
                sx = static_cast<float>(ax) / 32767.0f;
                sy = static_cast<float>(ay) / 32767.0f;
                if (std::abs(ax) > std::abs(ay)) {
                    if (ax < -dz) left = true; else if (ax > dz) right = true;
                } else {
                    if (ay < -dz) up = true;   else if (ay > dz) down = true;
                }
            }
        }

        input_.up = up; input_.down = down; input_.left = left; input_.right = right;
        input_.stickX = sx; input_.stickY = sy;
        input_.heldL = keys[SDL_SCANCODE_Q] || (joy_ && SDL_JoystickGetButton(joy_, PSP_BTN_L));
        input_.heldR = keys[SDL_SCANCODE_E] || (joy_ && SDL_JoystickGetButton(joy_, PSP_BTN_R));
    }

    void cycleTheme(ThemeId& t, int dir) {
        t = static_cast<ThemeId>((static_cast<int>(t) + THEME_COUNT + dir) % THEME_COUNT);
    }

    void openProfileEditor(int editIdx) {
        editingProfileIdx_ = editIdx;
        if (editIdx >= 0 && editIdx < static_cast<int>(save_.profiles.size())) {
            editDraft_ = save_.profiles[editIdx];
        } else {
            editDraft_ = PlayerProfile{};
            editDraft_.id = "p" + std::to_string(save_.profiles.size() + 1) + "_" + std::to_string(std::rand() % 999);
            editDraft_.name = "Player" + std::to_string(save_.profiles.size() + 1);
            editDraft_.avatar = static_cast<AvatarId>(save_.profiles.size() % AVATAR_COUNT);
            editDraft_.theme = static_cast<ThemeId>(save_.profiles.size() % THEME_COUNT);
        }
        editSection_ = 0; oskRow_ = 0; oskCol_ = 0;
        switchScreen(Screen::ProfileEditor, 1);
    }

    void commitProfileDraft() {
        if (editDraft_.name.empty()) editDraft_.name = "Explorer";
        if (editingProfileIdx_ >= 0 && editingProfileIdx_ < static_cast<int>(save_.profiles.size())) {
            save_.profiles[editingProfileIdx_] = editDraft_;
            profileCursor_ = editingProfileIdx_;
        } else if (static_cast<int>(save_.profiles.size()) < MAX_PROFILES) {
            save_.profiles.push_back(editDraft_);
            profileCursor_ = static_cast<int>(save_.profiles.size()) - 1;
            save_.activeIndex = profileCursor_;
        }
        SaveManager::save(save_);
        sound_.playGoalUnlock();
        switchScreen(Screen::ProfileSelect, -1);
    }

    void sanitizeCustomCfgForUnlocks() {
        ProfileUnlocks u = campaign::computeUnlocks(save_.active(), devMode_);
        if (!u.shapes[static_cast<int>(customCfg_.shape)]) customCfg_.shape = MazeShape::Square;
        if (!u.meshes[static_cast<int>(customCfg_.mesh)]) customCfg_.mesh = MazeMesh::Auto;
        if (!u.wallStyles[static_cast<int>(customCfg_.wallStyle)]) customCfg_.wallStyle = WallStyle::Round;
        if (!u.styles[static_cast<int>(customCfg_.style)]) customCfg_.style = MazeStyle::Balanced;
        if (!u.collectibles) customCfg_.collectibles = false;
        if (!u.loops)        customCfg_.loops = false;
        if (!u.weave)        customCfg_.weave = false;
        if (!u.fog)          customCfg_.fog = false;
        if (!u.paintSwirl)   customCfg_.paintSwirl = false;
        if (!u.rotating)     customCfg_.rotating = false;
        if (!u.shifting)     customCfg_.shifting = false;
        if (!u.turnstiles)   customCfg_.turnstiles = false;
        if (!u.sliding)      customCfg_.sliding = false;
        if (!u.catMouse)     customCfg_.catMouse = false;
        if (!u.snake)        customCfg_.snake = false;
        if (!u.slitherWalls) customCfg_.slitherWalls = false;
        if (!u.invisible)    customCfg_.invisible = false;
    }

    void spawnVictoryConfetti() {
        confetti_.clear();
        static constexpr SDL_Color COLS[6] = {
            {255, 214, 68, 255}, {85, 239, 196, 255}, {253, 121, 168, 255},
            {116, 185, 255, 255}, {255, 159, 67, 255}, {162, 155, 254, 255}
        };
        for (int i = 0; i < 48; ++i) {
            float ang = (static_cast<float>(std::rand()) / RAND_MAX) * 6.28318f;
            float spd = 55.0f + (static_cast<float>(std::rand()) / RAND_MAX) * 150.0f;
            confetti_.push_back({240.0f + (std::rand() % 60 - 30), 76.0f + (std::rand() % 28 - 14),
                                 std::cos(ang) * spd, std::sin(ang) * spd - 70.0f, COLS[i % 6], 3 + (i % 3)});
        }
    }

    void startStoryLevel(int worldId, int levelNum) {
        activeCfg_ = campaign::getStoryLevelConfig(worldId, levelNum);
        beginCurrentMaze();
    }

    void startCustomMaze(const MazeConfig& cfg) {
        activeCfg_ = cfg;
        activeCfg_.isStory = false;
        beginCurrentMaze();
    }

    void beginCurrentMaze() {
        MazeGenerator::generate(grid_, activeCfg_);
        resetsThisRun_ = 0;
        resetPlayerState(false);
        followZoom_ = save_.settings.autoZoomLarge && (activeCfg_.size >= 18);
        switchScreen(Screen::Playing, 1);
    }

    void resetPlayerState(bool countAsReset) {
        if (countAsReset) ++resetsThisRun_;
        grid_.resetItemsAndReveals();
        live_.init(grid_, activeCfg_);
        playerCell_ = grid_.startId;
        prevPlayerCell_ = -1;
        visualX_ = grid_.at(playerCell_).cx;
        visualY_ = grid_.at(playerCell_).cy;
        trail_.clear();
        trail_.push_back(playerCell_);
        sparks_.clear();
        moves_ = 0;
        elapsedSec_ = 0.0f;
        itemsCollected_ = 0;
        nextOrderItem_ = 1;
        goalUnlocked_ = (grid_.totalItems == 0);
        won_ = false;
        shakeAmt_ = 0.0f;
        bumpFlash_ = BumpFlash{};
        prevDangerLevel_ = 0.0f;
        sound_.resetMusicIntensity(true);
        revealAdjacentWalls(playerCell_);
    }

    void revealAdjacentWalls(int cellId) {
        if (!activeCfg_.invisible || activeCfg_.invisibleMode != InvisibleMode::Reveal) return;
        Cell& c = grid_.at(cellId);
        for (auto& e : c.edges) {
            if (e.wall) {
                e.revealed = true;
                if (e.neighbor >= 0) {
                    int rev = grid_.findEdgeTo(e.neighbor, cellId);
                    if (rev >= 0) grid_.at(e.neighbor).edges[rev].revealed = true;
                }
            }
        }
    }

    void attemptMoveVector(float dx, float dy, uint32_t nowMs) {
        if (won_) return;
        if (activeCfg_.rotating) {
            float c = std::cos(-live_.boardAngleRad);
            float s = std::sin(-live_.boardAngleRad);
            float rx = dx * c - dy * s;
            float ry = dx * s + dy * c;
            dx = rx; dy = ry;
        }

        int openEdge = grid_.bestEdgeInDir(playerCell_, dx, dy, true, 0.25f, prevPlayerCell_);

        // Enforce 3D Weave Over/Under bridge rules!
        const Cell& cur = grid_.at(playerCell_);
        if (openEdge >= 0 && cur.isBridge && prevPlayerCell_ >= 0) {
            int candNb = cur.edges[openEdge].neighbor;
            bool enteredOver  = (prevPlayerCell_ == cur.overA || prevPlayerCell_ == cur.overB);
            bool enteredUnder = (prevPlayerCell_ == cur.underA || prevPlayerCell_ == cur.underB);
            if (enteredOver && candNb != cur.overA && candNb != cur.overB) openEdge = -1;
            else if (enteredUnder && candNb != cur.underA && candNb != cur.underB) openEdge = -1;
        }

        if (openEdge < 0) {
            int wallEdge = grid_.bestEdgeInDir(playerCell_, dx, dy, false, 0.24f);
            sound_.playWallBump();
            shakeAmt_ = 0.65f;
            if (activeCfg_.invisible && wallEdge >= 0) {
                Cell& mc = grid_.at(playerCell_);
                mc.edges[wallEdge].revealed = true;
                int nb = mc.edges[wallEdge].neighbor;
                if (nb >= 0) {
                    int rev = grid_.findEdgeTo(nb, playerCell_);
                    if (rev >= 0) grid_.at(nb).edges[rev].revealed = true;
                }
                bumpFlash_ = {playerCell_, wallEdge, nowMs + 420};
            }
            return;
        }

        int nextId = cur.edges[openEdge].neighbor;
        prevPlayerCell_ = playerCell_;
        playerCell_ = nextId;
        ++moves_;

        if (trail_.size() >= 2 && trail_[trail_.size() - 2] == nextId) trail_.pop_back();
        else trail_.push_back(nextId);

        sound_.playStep();
        revealAdjacentWalls(nextId);

        LiveEvent ev;
        live_.onPlayerStep(grid_, activeCfg_, playerCell_, ev);
        if (ev.turnstileClicked) sound_.playSelect();
        if (ev.gameOver) {
            triggerGameOver(ev.gameOverReason);
            return;
        }

        Cell& nc = grid_.at(nextId);
        if (nc.hasItem) {
            bool canCollect = (activeCfg_.collectibleOrder == CollectibleOrder::AnyOrder)
                           || (nc.itemOrder == nextOrderItem_);
            if (canCollect) {
                nc.hasItem = false;
                ++itemsCollected_;
                spawnSparks(nc.cx, nc.cy, {255, 214, 68, 255}, 14);
                if (activeCfg_.collectibleOrder == CollectibleOrder::Ordered) ++nextOrderItem_;
                if (itemsCollected_ >= grid_.totalItems && !goalUnlocked_) {
                    goalUnlocked_ = true;
                    const Cell& gc = grid_.at(grid_.goalId);
                    spawnSparks(gc.cx, gc.cy, {85, 239, 196, 255}, 18);
                    sound_.playGoalUnlock();
                } else {
                    sound_.playItem(itemsCollected_);
                }
            }
        }

        int goalTarget = live_.mouseActive ? live_.mouseCell : grid_.goalId;
        if (nextId == goalTarget && goalUnlocked_) {
            spawnSparks(nc.cx, nc.cy, {255, 224, 96, 255}, 20);
            handleVictory();
            return;
        }
        updateDynamicAudio(nowMs, false, false);
    }

    void triggerGameOver(const std::string& reason) {
        gameOverReason_ = reason;
        gameOverCursor_ = 0;
        shakeAmt_ = 1.0f;
        sound_.playReset();
        screen_ = Screen::GameOver;
        syncMusic();
    }

    void handleVictory() {
        won_ = true;
        PlayerProfile& p = save_.active();
        auto beforeAch = campaign::computeAchievements(p);

        victory_ = evaluateVictory(grid_, activeCfg_, moves_, elapsedSec_);
        p.totalSolved += 1;
        p.totalMoves += moves_;
        p.totalTimeSec += static_cast<int>(std::round(elapsedSec_));
        if (activeCfg_.catMouse) p.totalMiceCaught += 1;
        if (activeCfg_.snake)    p.totalSnakesBeat += 1;

        if (activeCfg_.isStory) {
            int w = activeCfg_.storyWorld, lv = activeCfg_.storyLevel;
            int prevBest = p.getLevelStars(w, lv);
            bool wasMastered = p.getLevelStars(w, campaign::getWorldLevelCount(w)) > 0;
            if (victory_.stars > prevBest) {
                p.setLevelStars(w, lv, victory_.stars);
                victory_.newRecord = true;
            }
            bool nowMastered = p.getLevelStars(w, campaign::getWorldLevelCount(w)) > 0;
            if (!wasMastered && nowMastered) {
                victory_.worldUnlockBanner = std::string("UNLOCKED: ") + campaign::getWorld(w).unlockLabel + " + Music!";
            }
        } else {
            std::string key = std::string(shapeKey(activeCfg_.shape)) + "_" + std::to_string(activeCfg_.size)
                            + "_" + std::to_string(activeCfg_.challenge) + "_" + activeCfg_.seed;
            auto it = std::find_if(p.customRecords.begin(), p.customRecords.end(),
                                   [&](const CustomRecord& r) { return r.key == key; });
            if (it != p.customRecords.end()) {
                if (victory_.stars > it->bestStars || victory_.percentile > it->bestPercentile) {
                    it->bestStars = std::max(it->bestStars, victory_.stars);
                    it->bestMoves = std::min(it->bestMoves, moves_);
                    it->bestTimeSec = std::min(it->bestTimeSec, elapsedSec_);
                    it->bestPercentile = std::max(it->bestPercentile, victory_.percentile);
                    victory_.newRecord = true;
                }
            } else {
                CustomRecord cr{key, activeCfg_.shape, activeCfg_.size, activeCfg_.challenge,
                                activeCfg_.seed, victory_.stars, moves_, elapsedSec_, victory_.percentile};
                p.customRecords.insert(p.customRecords.begin(), cr);
                if (p.customRecords.size() > 30) p.customRecords.pop_back();
                victory_.newRecord = true;
            }
        }

        CustomSolveRunStats rs;
        rs.moves = moves_; rs.timeSec = elapsedSec_; rs.resets = resetsThisRun_;
        rs.stars = victory_.stars; rs.percentile = victory_.percentile;
        rs.idealSteps = grid_.idealSteps; rs.difficultyScore = activeCfg_.estimatedDifficultyPct();
        rs.itemsTotal = grid_.totalItems;
        victory_.newMedals = campaign::evaluateAndRecordSolveFeats(p, activeCfg_, rs, beforeAch.earnedIds);

        SaveManager::save(save_);
        sound_.playVictory();
        spawnVictoryConfetti();
        victoryCursor_ = 0;
        screen_ = Screen::Victory;
        syncMusic();
    }

    // --- UPDATE ---

    void update(float dt, uint32_t nowMs) {
        if (transProgress_ < 1.0f) {
            transProgress_ = std::min(1.0f, transProgress_ + dt * 4.8f); // ~210ms fluid PSP slide!
        }
        if (shakeAmt_ > 0.0f) {
            shakeAmt_ = std::max(0.0f, shakeAmt_ - dt * 5.2f);
        }
        for (size_t i = 0; i < sparks_.size(); ) {
            sparks_[i].wx += sparks_[i].vx * dt;
            sparks_[i].wy += sparks_[i].vy * dt;
            sparks_[i].life -= dt;
            if (sparks_[i].life <= 0.0f) { sparks_[i] = sparks_.back(); sparks_.pop_back(); }
            else ++i;
        }

        switch (screen_) {
            case Screen::ProfileSelect: updateProfileSelect(); break;
            case Screen::ProfileEditor: updateProfileEditor(); break;
            case Screen::HubMenu:       updateHubMenu(); break;
            case Screen::StoryMap:      updateStoryMap(dt, nowMs); break;
            case Screen::StoryLevels:   updateStoryLevels(); break;
            case Screen::CustomSetup:   updateCustomMenu(nowMs); break;
            case Screen::Achievements:  updateAchievements(); break;
            case Screen::Stats:         updateStats(); break;
            case Screen::Settings:      updateSettings(nowMs); break;
            case Screen::Playing:       updateGameplay(dt, nowMs); break;
            case Screen::Paused:        updatePauseMenu(); break;
            case Screen::Victory:       updateVictoryMenu(dt); break;
            case Screen::GameOver:      updateGameOverMenu(); break;
        }
    }

    void updateProfileSelect() {
        int count = static_cast<int>(save_.profiles.size());
        bool canAdd = (count < MAX_PROFILES);
        int totalSlots = count + (canAdd ? 1 : 0);
        if (profileCursor_ >= totalSlots) profileCursor_ = totalSlots - 1;

        if (input_.leftPressed()) { profileCursor_ = (profileCursor_ + totalSlots - 1) % totalSlots; sound_.playSelect(); }
        else if (input_.rightPressed()) { profileCursor_ = (profileCursor_ + 1) % totalSlots; sound_.playSelect(); }
        else if (input_.upPressed() && totalSlots > 3) { profileCursor_ = (profileCursor_ + totalSlots - 3) % totalSlots; sound_.playSelect(); }
        else if (input_.downPressed() && totalSlots > 3) { profileCursor_ = (profileCursor_ + 3) % totalSlots; sound_.playSelect(); }

        if ((input_.shoulderL || input_.shoulderR) && profileCursor_ < count) {
            cycleTheme(save_.profiles[profileCursor_].theme, input_.shoulderR ? 1 : -1);
            SaveManager::save(save_);
            sound_.playSelect();
        }
        if (input_.zoom) {
            sound_.setMuted(!sound_.isMuted());
            save_.settings.soundMuted = sound_.isMuted();
            SaveManager::save(save_);
            sound_.playSelect();
        }
        if (input_.reset && profileCursor_ < count) {
            sound_.playSelect();
            openProfileEditor(profileCursor_);
            return;
        }
        if (input_.select && profileCursor_ < count && count > 1) {
            save_.profiles.erase(save_.profiles.begin() + profileCursor_);
            if (save_.activeIndex >= static_cast<int>(save_.profiles.size())) save_.activeIndex = 0;
            if (profileCursor_ >= static_cast<int>(save_.profiles.size())) profileCursor_ = static_cast<int>(save_.profiles.size()) - 1;
            SaveManager::save(save_);
            sound_.playReset();
            return;
        }
        if (input_.confirm) {
            sound_.playSelect();
            if (profileCursor_ < count) {
                save_.activeIndex = profileCursor_;
                SaveManager::save(save_);
                hubCursor_ = 0;
                switchScreen(Screen::HubMenu, 1);
            } else {
                openProfileEditor(-1);
            }
        }
    }

    void updateProfileEditor() {
        if (input_.back) { sound_.playSelect(); switchScreen(Screen::ProfileSelect, -1); return; }
        if (input_.pause) { commitProfileDraft(); return; }
        if (input_.zoom && !editDraft_.name.empty()) { editDraft_.name.pop_back(); sound_.playReset(); }
        if (input_.shoulderL) { editSection_ = (editSection_ + 3) % 4; sound_.playSelect(); }
        if (input_.shoulderR) { editSection_ = (editSection_ + 1) % 4; sound_.playSelect(); }

        if (editSection_ == 0) {
            if (input_.leftPressed()) { editDraft_.avatar = static_cast<AvatarId>((static_cast<int>(editDraft_.avatar) + AVATAR_COUNT - 1) % AVATAR_COUNT); sound_.playSelect(); }
            else if (input_.rightPressed()) { editDraft_.avatar = static_cast<AvatarId>((static_cast<int>(editDraft_.avatar) + 1) % AVATAR_COUNT); sound_.playSelect(); }
            else if (input_.downPressed() || input_.confirm) { editSection_ = 1; sound_.playSelect(); }
            else if (input_.upPressed()) { editSection_ = 3; sound_.playSelect(); }
        } else if (editSection_ == 1) {
            if (input_.leftPressed()) { cycleTheme(editDraft_.theme, -1); sound_.playSelect(); }
            else if (input_.rightPressed()) { cycleTheme(editDraft_.theme, 1); sound_.playSelect(); }
            else if (input_.upPressed()) { editSection_ = 0; sound_.playSelect(); }
            else if (input_.downPressed() || input_.confirm) { editSection_ = 2; sound_.playSelect(); }
        } else if (editSection_ == 2) {
            if (input_.leftPressed()) { oskCol_ = (oskCol_ + 9) % 10; sound_.playSelect(); }
            else if (input_.rightPressed()) { oskCol_ = (oskCol_ + 1) % 10; sound_.playSelect(); }
            else if (input_.upPressed()) { if (oskRow_ == 0) editSection_ = 1; else --oskRow_; sound_.playSelect(); }
            else if (input_.downPressed()) { if (oskRow_ == 2) editSection_ = 3; else ++oskRow_; sound_.playSelect(); }
            else if (input_.confirm) {
                if (editDraft_.name.size() < 12) {
                    char ch = OSK_ROWS[oskRow_][oskCol_];
                    if (!editDraft_.name.empty() && ch >= 'A' && ch <= 'Z') ch = static_cast<char>(ch - 'A' + 'a');
                    editDraft_.name.push_back(ch);
                    sound_.playStep();
                } else sound_.playWallBump();
            }
        } else {
            if (input_.upPressed()) { editSection_ = 2; oskRow_ = 2; sound_.playSelect(); }
            else if (input_.downPressed()) { editSection_ = 0; sound_.playSelect(); }
            else if (input_.confirm) commitProfileDraft();
        }
    }

    void updateHubMenu() {
        if (input_.back) {
            sound_.playSelect();
            profileCursor_ = save_.activeIndex;
            switchScreen(Screen::ProfileSelect, -1);
            return;
        }
        if (input_.leftPressed() || input_.rightPressed()) { hubCursor_ ^= 1; sound_.playSelect(); }
        else if (input_.upPressed()) { hubCursor_ = (hubCursor_ + 4) % 6; sound_.playSelect(); }
        else if (input_.downPressed()) { hubCursor_ = (hubCursor_ + 2) % 6; sound_.playSelect(); }

        if (input_.shoulderL || input_.shoulderR) {
            cycleTheme(save_.active().theme, input_.shoulderR ? 1 : -1);
            SaveManager::save(save_);
            sound_.playSelect();
        }
        if (input_.zoom) {
            sound_.setMuted(!sound_.isMuted());
            save_.settings.soundMuted = sound_.isMuted();
            SaveManager::save(save_);
            sound_.playSelect();
        }
        if (input_.reset) { sound_.playSelect(); openProfileEditor(save_.activeIndex); return; }

        if (input_.confirm) {
            sound_.playSelect();
            if (hubCursor_ == 0) {
                int topW = 1;
                for (int w = 1; w <= STORY_MAX_WORLDS; ++w) if (campaign::isWorldUnlocked(save_.active(), w, devMode_)) topW = w;
                if (devMode_) topW = 1;
                mapWorldCursor_ = topW;
                mapScrollTarget_ = static_cast<float>(topW - 1);
                mapScrollCur_ = mapScrollTarget_;
                switchScreen(Screen::StoryMap, 1);
            } else if (hubCursor_ == 1) {
                sanitizeCustomCfgForUnlocks();
                customCursor_ = 0; customScroll_ = 0;
                switchScreen(Screen::CustomSetup, 1);
            } else if (hubCursor_ == 2) {
                achFilter_ = 0; achCursor_ = 0; achScroll_ = 0;
                achCache_ = campaign::computeAchievements(save_.active());
                switchScreen(Screen::Achievements, 1);
            } else if (hubCursor_ == 3) {
                statsTab_ = 0; statsCursor_ = 0; statsScroll_ = 0;
                achCache_ = campaign::computeAchievements(save_.active());
                switchScreen(Screen::Stats, 1);
            } else if (hubCursor_ == 4) {
                settingsCursor_ = 0; resetConfirmArm_ = false;
                switchScreen(Screen::Settings, 1);
            } else {
                profileCursor_ = save_.activeIndex;
                switchScreen(Screen::ProfileSelect, -1);
            }
        }
    }

    void updateStoryMap(float dt, uint32_t nowMs) {
        if (input_.back) { sound_.playSelect(); switchScreen(Screen::HubMenu, -1); return; }
        if (input_.upPressed() || input_.rightPressed()) {
            if (mapWorldCursor_ < STORY_MAX_WORLDS) { ++mapWorldCursor_; sound_.playSelect(); }
        } else if (input_.downPressed() || input_.leftPressed()) {
            if (mapWorldCursor_ > 1) { --mapWorldCursor_; sound_.playSelect(); }
        } else if (input_.shoulderR) {
            mapWorldCursor_ = std::min(STORY_MAX_WORLDS, mapWorldCursor_ + 5); sound_.playSelect();
        } else if (input_.shoulderL) {
            mapWorldCursor_ = std::max(1, mapWorldCursor_ - 5); sound_.playSelect();
        }

        mapScrollTarget_ = static_cast<float>(mapWorldCursor_ - 1);
        mapScrollCur_ += (mapScrollTarget_ - mapScrollCur_) * std::min(1.0f, dt * 11.0f);

        if (input_.confirm) {
            if (campaign::isWorldUnlocked(save_.active(), mapWorldCursor_, devMode_)) {
                sound_.playSelect();
                selectedWorld_ = mapWorldCursor_;
                int lc = campaign::getWorldLevelCount(selectedWorld_);
                int hi = devMode_ ? 1 : save_.active().highestUnlockedLevel(selectedWorld_, lc);
                levelCursor_ = std::clamp(hi - 1, 0, lc - 1);
                levelScrollRow_ = std::max(0, (levelCursor_ / 5) - 1);
                switchScreen(Screen::StoryLevels, 1);
            } else {
                sound_.playWallBump();
                int req = campaign::getRequiredStarsForWorld(mapWorldCursor_);
                int prevW = (mapWorldCursor_ == 21) ? 15 : (mapWorldCursor_ - 1);
                showToast("Need " + std::to_string(req) + " Stars & Master World " + std::to_string(prevW), nowMs);
            }
        }
    }

    void updateStoryLevels() {
        const auto& w = campaign::getWorld(selectedWorld_);
        int lc = w.levelCount;
        int maxUnl = devMode_ ? lc : save_.active().highestUnlockedLevel(selectedWorld_, lc);

        if (input_.back) { sound_.playSelect(); switchScreen(Screen::StoryMap, -1); return; }
        if (input_.leftPressed() && levelCursor_ > 0)            { --levelCursor_; sound_.playSelect(); }
        else if (input_.rightPressed() && levelCursor_ + 1 < lc) { ++levelCursor_; sound_.playSelect(); }
        else if (input_.upPressed() && levelCursor_ >= 5)        { levelCursor_ -= 5; sound_.playSelect(); }
        else if (input_.downPressed() && levelCursor_ + 5 < lc)  { levelCursor_ += 5; sound_.playSelect(); }
        else if (input_.shoulderL) { levelCursor_ = std::max(0, levelCursor_ - 15); sound_.playSelect(); }
        else if (input_.shoulderR) { levelCursor_ = std::min(lc - 1, levelCursor_ + 15); sound_.playSelect(); }

        int curRow = levelCursor_ / 5;
        if (curRow < levelScrollRow_) levelScrollRow_ = curRow;
        if (curRow >= levelScrollRow_ + 3) levelScrollRow_ = curRow - 2;

        if (input_.confirm) {
            if (levelCursor_ + 1 <= maxUnl) {
                sound_.playSelect();
                startStoryLevel(selectedWorld_, levelCursor_ + 1);
            } else sound_.playWallBump();
        }
    }

    void updateCustomMenu(uint32_t nowMs) {
        constexpr int TOTAL_ROWS = 22;
        constexpr int VISIBLE_ROWS = 9;
        ProfileUnlocks u = campaign::computeUnlocks(save_.active(), devMode_);

        if (input_.back) { sound_.playSelect(); switchScreen(Screen::HubMenu, -1); return; }
        if (input_.upPressed()) { customCursor_ = (customCursor_ + TOTAL_ROWS - 1) % TOTAL_ROWS; sound_.playSelect(); }
        else if (input_.downPressed()) { customCursor_ = (customCursor_ + 1) % TOTAL_ROWS; sound_.playSelect(); }
        if (customCursor_ < customScroll_) customScroll_ = customCursor_;
        if (customCursor_ >= customScroll_ + VISIBLE_ROWS) customScroll_ = customCursor_ - VISIBLE_ROWS + 1;

        if (input_.shoulderL || input_.shoulderR) { customCfg_.seed = randomSeedString(); sound_.playSelect(); }

        int delta = 0;
        if (input_.leftPressed()) delta = -1;
        if (input_.rightPressed()) delta = 1;
        if (input_.confirm && customCursor_ < TOTAL_ROWS - 1) delta = 1;

        auto lockHint = [&](int reqWorld) {
            sound_.playWallBump();
            showToast("Master World " + std::to_string(reqWorld) + ": " + campaign::getWorld(reqWorld).name + " to unlock!", nowMs);
        };

        if (delta != 0) {
            switch (customCursor_) {
                case 0: {
                    int next = (static_cast<int>(customCfg_.shape) + SHAPE_COUNT + delta) % SHAPE_COUNT;
                    if (u.shapes[next]) { customCfg_.shape = static_cast<MazeShape>(next); sound_.playSelect(); }
                    else lockHint(ProfileUnlocks::requiredWorldForShape(static_cast<MazeShape>(next)));
                    break;
                }
                case 1: {
                    int found = -1;
                    int firstLocked = -1;
                    for (int step = 1; step <= MESH_COUNT; ++step) {
                        int cand = (static_cast<int>(customCfg_.mesh) + MESH_COUNT + delta * step) % MESH_COUNT;
                        if (u.meshes[cand]) { found = cand; break; }
                        if (firstLocked < 0) firstLocked = cand;
                    }
                    if (found >= 0 && found != static_cast<int>(customCfg_.mesh)) {
                        customCfg_.mesh = static_cast<MazeMesh>(found);
                        if (customCfg_.mesh == MazeMesh::Radial) customCfg_.slideAxis = SlideAxis::RingAlt;
                        sound_.playSelect();
                    } else if (firstLocked >= 0) {
                        lockHint(ProfileUnlocks::requiredWorldForMesh(static_cast<MazeMesh>(firstLocked)));
                    }
                    break;
                }
                case 2: {
                    int next = (static_cast<int>(customCfg_.wallStyle) + WALL_STYLE_COUNT + delta) % WALL_STYLE_COUNT;
                    if (u.wallStyles[next]) { customCfg_.wallStyle = static_cast<WallStyle>(next); sound_.playSelect(); }
                    else lockHint(ProfileUnlocks::requiredWorldForWallStyle(static_cast<WallStyle>(next)));
                    break;
                }
                case 3: {
                    int next = (static_cast<int>(customCfg_.style) + 3 + delta) % 3;
                    if (u.styles[next]) { customCfg_.style = static_cast<MazeStyle>(next); sound_.playSelect(); }
                    else lockHint(ProfileUnlocks::requiredWorldForStyle(static_cast<MazeStyle>(next)));
                    break;
                }
                case 4: customCfg_.size = std::clamp(customCfg_.size + delta * 2, 6, 40); sound_.playSelect(); break;
                case 5: customCfg_.challenge = std::clamp(customCfg_.challenge + delta * 5, 5, 95); sound_.playSelect(); break;
                case 6: if (!u.collectibles) lockHint(4); else { customCfg_.collectibles = !customCfg_.collectibles; sound_.playSelect(); } break;
                case 7:
                    if (!u.collectibles) lockHint(4);
                    else {
                        int st = (customCfg_.collectibleOrder == CollectibleOrder::Ordered) ? 2 : (customCfg_.collectibleCount >= 5 ? 1 : 0);
                        st = (st + 3 + delta) % 3;
                        if (st == 0) { customCfg_.collectibleOrder = CollectibleOrder::AnyOrder; customCfg_.collectibleCount = 3; }
                        else if (st == 1) { customCfg_.collectibleOrder = CollectibleOrder::AnyOrder; customCfg_.collectibleCount = 5; }
                        else { customCfg_.collectibleOrder = CollectibleOrder::Ordered; customCfg_.collectibleCount = 5; }
                        sound_.playSelect();
                    }
                    break;
                case 8:  if (!u.loops) lockHint(5); else { customCfg_.loops = !customCfg_.loops; sound_.playSelect(); } break;
                case 9:  if (!u.weave) lockHint(5); else { customCfg_.weave = !customCfg_.weave; if (customCfg_.weave) customCfg_.sliding = false; sound_.playSelect(); } break;
                case 10: if (!u.fog) lockHint(6); else { customCfg_.fog = !customCfg_.fog; sound_.playSelect(); } break;
                case 11: if (!u.fog) lockHint(6); else { customCfg_.fogTrace = static_cast<TraceMode>((static_cast<int>(customCfg_.fogTrace) + 3 + delta) % 3); sound_.playSelect(); } break;
                case 12: if (!u.paintSwirl) lockHint(7); else { customCfg_.paintSwirl = !customCfg_.paintSwirl; sound_.playSelect(); } break;
                case 13: if (!u.rotating) lockHint(7); else { customCfg_.rotating = !customCfg_.rotating; sound_.playSelect(); } break;
                case 14: if (!u.shifting) lockHint(8); else { customCfg_.shifting = !customCfg_.shifting; sound_.playSelect(); } break;
                case 15: if (!u.turnstiles) lockHint(9); else { customCfg_.turnstiles = !customCfg_.turnstiles; if (customCfg_.turnstiles) customCfg_.sliding = false; sound_.playSelect(); } break;
                case 16:
                    if (!u.sliding) lockHint(10);
                    else {
                        customCfg_.sliding = !customCfg_.sliding;
                        if (customCfg_.sliding) { customCfg_.slitherWalls = false; customCfg_.weave = false; customCfg_.turnstiles = false; }
                        sound_.playSelect();
                    }
                    break;
                case 17: if (!u.catMouse) lockHint(11); else { customCfg_.catMouse = !customCfg_.catMouse; sound_.playSelect(); } break;
                case 18: if (!u.snake) lockHint(12); else { customCfg_.snake = !customCfg_.snake; sound_.playSelect(); } break;
                case 19:
                    if (!u.slitherWalls && !u.invisible) lockHint(13);
                    else {
                        int mode = customCfg_.slitherWalls ? 1 : (customCfg_.invisible ? (2 + static_cast<int>(customCfg_.invisibleMode)) : 0);
                        mode = (mode + 5 + delta) % 5;
                        if (mode == 1 && !u.slitherWalls) { lockHint(13); break; }
                        if (mode >= 2 && !u.invisible) { lockHint(14); break; }
                        customCfg_.slitherWalls = (mode == 1);
                        customCfg_.invisible = (mode >= 2);
                        if (customCfg_.slitherWalls) customCfg_.sliding = false;
                        if (mode >= 2) customCfg_.invisibleMode = static_cast<InvisibleMode>(mode - 2);
                        sound_.playSelect();
                    }
                    break;
                case 20: {
                    int found = -1;
                    for (int step = 1; step <= MUSIC_TRACK_COUNT; ++step) {
                        int cand = (customCfg_.musicTrack + MUSIC_TRACK_COUNT + delta * step) % MUSIC_TRACK_COUNT;
                        if (u.musicTracks[cand]) { found = cand; break; }
                    }
                    if (found >= 0) {
                        customCfg_.musicTrack = found;
                        sound_.playSelect();
                        sound_.playTrack(customCfg_.musicTrack);
                        if (u.worldsMastered.empty() && !devMode_ && found == MUSIC_TRACK_CUSTOM) {
                            showToast("Master Story Worlds to unlock all 21 World themes!", nowMs);
                        }
                    }
                    break;
                }
                case 21: break;
            }
        }
        if ((input_.confirm && customCursor_ == TOTAL_ROWS - 1) || input_.pause) {
            sound_.playSelect();
            startCustomMaze(customCfg_);
        }
    }

    std::vector<const AchievementEntry*> filteredAchievements() const {
        std::vector<const AchievementEntry*> out;
        for (const auto& a : achCache_.all) {
            if (achFilter_ == 1 && !a.unlocked) continue;
            if (achFilter_ == 2 && a.unlocked) continue;
            if (achFilter_ == 3 && a.category != AchCategory::Milestone) continue;
            if (achFilter_ == 4 && a.category != AchCategory::Story) continue;
            if (achFilter_ == 5 && a.category != AchCategory::Mechanic) continue;
            if (achFilter_ == 6 && a.category != AchCategory::Custom) continue;
            out.push_back(&a);
        }
        return out;
    }

    void updateAchievements() {
        if (input_.back) { sound_.playSelect(); switchScreen(Screen::HubMenu, -1); return; }
        if (input_.shoulderL || input_.leftPressed()) { achFilter_ = (achFilter_ + 6) % 7; achCursor_ = 0; achScroll_ = 0; sound_.playSelect(); }
        else if (input_.shoulderR || input_.rightPressed()) { achFilter_ = (achFilter_ + 1) % 7; achCursor_ = 0; achScroll_ = 0; sound_.playSelect(); }
        auto list = filteredAchievements();
        int n = static_cast<int>(list.size());
        if (n == 0) return;
        if (input_.upPressed() && achCursor_ > 0) { --achCursor_; sound_.playSelect(); }
        else if (input_.downPressed() && achCursor_ + 1 < n) { ++achCursor_; sound_.playSelect(); }
        if (achCursor_ < achScroll_) achScroll_ = achCursor_;
        if (achCursor_ >= achScroll_ + 5) achScroll_ = achCursor_ - 4;
    }

    void updateStats() {
        if (input_.back) { sound_.playSelect(); switchScreen(Screen::HubMenu, -1); return; }
        if (input_.shoulderL || input_.shoulderR || input_.leftPressed() || input_.rightPressed()) {
            statsTab_ = 1 - statsTab_; statsCursor_ = 0; statsScroll_ = 0; sound_.playSelect();
        }
        if (statsTab_ == 1) {
            const auto& recs = save_.active().customRecords;
            int n = static_cast<int>(recs.size());
            if (n > 0) {
                if (input_.upPressed() && statsCursor_ > 0) { --statsCursor_; sound_.playSelect(); }
                else if (input_.downPressed() && statsCursor_ + 1 < n) { ++statsCursor_; sound_.playSelect(); }
                if (statsCursor_ < statsScroll_) statsScroll_ = statsCursor_;
                if (statsCursor_ >= statsScroll_ + 5) statsScroll_ = statsCursor_ - 4;
                if (input_.confirm) {
                    const auto& cr = recs[statsCursor_];
                    MazeConfig replay;
                    replay.shape = cr.shape; replay.size = cr.size;
                    replay.challenge = cr.challenge; replay.seed = cr.seed;
                    replay.wallStyle = save_.settings.defaultWallStyle;
                    sound_.playSelect();
                    startCustomMaze(replay);
                }
            }
        }
    }

    void updateSettings(uint32_t nowMs) {
        constexpr int ROWS = 7;
        // Secret kid-safe Developer Mode toggle: hold L + R and press SELECT in Configuration!
        if (input_.heldL && input_.heldR && input_.select) {
            devMode_ = !devMode_;
            sound_.playGoalUnlock();
            showToast(devMode_ ? "DEV MODE ON: All 21 Worlds & Modes Unlocked!"
                               : "DEV MODE OFF: Normal Story Progression", nowMs);
            return;
        }
        if (input_.back) { SaveManager::save(save_); sound_.playSelect(); switchScreen(Screen::HubMenu, -1); return; }
        if (input_.upPressed()) { settingsCursor_ = (settingsCursor_ + ROWS - 1) % ROWS; resetConfirmArm_ = false; sound_.playSelect(); }
        else if (input_.downPressed()) { settingsCursor_ = (settingsCursor_ + 1) % ROWS; resetConfirmArm_ = false; sound_.playSelect(); }

        int delta = 0;
        if (input_.leftPressed()) delta = -1;
        if (input_.rightPressed() || input_.confirm) delta = 1;

        if (delta != 0) {
            switch (settingsCursor_) {
                case 0: cycleTheme(save_.active().theme, delta); sound_.playSelect(); break;
                case 1: sound_.setMuted(!sound_.isMuted()); save_.settings.soundMuted = sound_.isMuted(); sound_.playSelect(); break;
                case 2: sound_.setMusicMuted(!sound_.isMusicMuted()); save_.settings.musicMuted = sound_.isMusicMuted(); if (!sound_.isMusicMuted()) syncMusic(); sound_.playSelect(); break;
                case 3: save_.settings.autoZoomLarge = !save_.settings.autoZoomLarge; sound_.playSelect(); break;
                case 4: save_.settings.analogSensitivity = (save_.settings.analogSensitivity + 3 + delta) % 3; sound_.playSelect(); break;
                case 5: save_.settings.defaultWallStyle = static_cast<WallStyle>((static_cast<int>(save_.settings.defaultWallStyle) + WALL_STYLE_COUNT + delta) % WALL_STYLE_COUNT); sound_.playSelect(); break;
                case 6:
                    if (input_.confirm) {
                        if (!resetConfirmArm_) {
                            resetConfirmArm_ = true; sound_.playWallBump();
                            showToast("Press Cross again to permanently reset " + save_.active().name + "'s progress!", nowMs);
                        } else {
                            PlayerProfile& p = save_.active();
                            p.totalSolved = p.totalMoves = p.totalTimeSec = p.totalMiceCaught = p.totalSnakesBeat = 0;
                            p.storyStars.clear(); p.earnedAchievements.clear(); p.customRecords.clear();
                            resetConfirmArm_ = false; SaveManager::save(save_); sound_.playReset();
                            showToast("Profile progress cleared.", nowMs);
                        }
                    }
                    break;
            }
        }
    }

    void updateGameplay(float dt, uint32_t nowMs) {
        if (!won_) elapsedSec_ += dt;
        const Cell& pc = grid_.at(playerCell_);
        float lerpSpeed = std::min(1.0f, dt * 22.0f);
        visualX_ += (pc.cx - visualX_) * lerpSpeed;
        visualY_ += (pc.cy - visualY_) * lerpSpeed;

        LiveEvent ev;
        live_.update(dt, grid_, activeCfg_, playerCell_, moves_ > 0, sound_.getBeatCount(), ev);
        if (ev.turnstileClicked) sound_.playTurnstile();
        if (ev.wallShifted && activeCfg_.shifting) sound_.playShiftPulse();
        if (ev.gameOver) { triggerGameOver(ev.gameOverReason); return; }
        if (ev.mouseMoved || ev.snakeMoved) {
            updateDynamicAudio(nowMs, ev.mouseMoved, ev.snakeMoved);
        }

        if (input_.pause) { sound_.playSelect(); pauseCursor_ = 0; screen_ = Screen::Paused; syncMusic(); return; }
        if (input_.reset) { sound_.playReset(); resetPlayerState(true); return; }
        if (input_.zoom)  { followZoom_ = !followZoom_; sound_.playSelect(); }

        float mag = std::hypot(input_.stickX, input_.stickY);
        if (mag < 0.25f) {
            input_.hasHeldVec = false;
        } else {
            float vx = input_.stickX / mag, vy = input_.stickY / mag;
            bool changedDir = !input_.hasHeldVec || (vx * input_.lastVecX + vy * input_.lastVecY < 0.70f);
            if (changedDir) {
                input_.hasHeldVec = true; input_.lastVecX = vx; input_.lastVecY = vy;
                attemptMoveVector(vx, vy, nowMs);
                input_.nextRepeatMs = nowMs + 165;
            } else if (nowMs >= input_.nextRepeatMs) {
                attemptMoveVector(vx, vy, nowMs);
                input_.nextRepeatMs = nowMs + 95;
            }
        }
    }

    void updatePauseMenu() {
        constexpr int ITEMS = 6;
        if (input_.pause || input_.back) { sound_.playSelect(); screen_ = Screen::Playing; syncMusic(); return; }
        if (input_.upPressed()) { pauseCursor_ = (pauseCursor_ + ITEMS - 1) % ITEMS; sound_.playSelect(); }
        else if (input_.downPressed()) { pauseCursor_ = (pauseCursor_ + 1) % ITEMS; sound_.playSelect(); }
        else if (input_.confirm) {
            sound_.playSelect();
            if (pauseCursor_ == 0) { screen_ = Screen::Playing; syncMusic(); }
            else if (pauseCursor_ == 1) { resetPlayerState(true); screen_ = Screen::Playing; syncMusic(); }
            else if (pauseCursor_ == 2) { cycleTheme(save_.active().theme, 1); SaveManager::save(save_); }
            else if (pauseCursor_ == 3) { sound_.setMuted(!sound_.isMuted()); save_.settings.soundMuted = sound_.isMuted(); SaveManager::save(save_); }
            else if (pauseCursor_ == 4) { sound_.setMusicMuted(!sound_.isMusicMuted()); save_.settings.musicMuted = sound_.isMusicMuted(); SaveManager::save(save_); }
            else switchScreen(activeCfg_.isStory ? Screen::StoryLevels : Screen::CustomSetup, -1);
        }
    }

    void updateVictoryMenu(float dt) {
        for (auto& cp : confetti_) { cp.x += cp.vx * dt; cp.y += cp.vy * dt; cp.vy += 195.0f * dt; }
        constexpr int ITEMS = 3;
        if (input_.upPressed()) { victoryCursor_ = (victoryCursor_ + ITEMS - 1) % ITEMS; sound_.playSelect(); }
        else if (input_.downPressed()) { victoryCursor_ = (victoryCursor_ + 1) % ITEMS; sound_.playSelect(); }
        else if (input_.back) { sound_.playSelect(); switchScreen(activeCfg_.isStory ? Screen::StoryLevels : Screen::CustomSetup, -1); }
        else if (input_.confirm) {
            sound_.playSelect();
            if (victoryCursor_ == 0) {
                if (activeCfg_.isStory) {
                    int maxLv = campaign::getWorldLevelCount(activeCfg_.storyWorld);
                    if (activeCfg_.storyLevel < maxLv) startStoryLevel(activeCfg_.storyWorld, activeCfg_.storyLevel + 1);
                    else switchScreen(Screen::StoryMap, -1);
                } else {
                    customCfg_.seed = randomSeedString();
                    startCustomMaze(customCfg_);
                }
            } else if (victoryCursor_ == 1) {
                resetPlayerState(true); screen_ = Screen::Playing; syncMusic();
            } else {
                switchScreen(activeCfg_.isStory ? Screen::StoryLevels : Screen::CustomSetup, -1);
            }
        }
    }

    void updateGameOverMenu() {
        if (input_.upPressed() || input_.downPressed()) { gameOverCursor_ = 1 - gameOverCursor_; sound_.playSelect(); }
        else if (input_.back) { sound_.playSelect(); switchScreen(activeCfg_.isStory ? Screen::StoryLevels : Screen::CustomSetup, -1); }
        else if (input_.confirm) {
            sound_.playSelect();
            if (gameOverCursor_ == 0) { resetPlayerState(true); screen_ = Screen::Playing; syncMusic(); }
            else switchScreen(activeCfg_.isStory ? Screen::StoryLevels : Screen::CustomSetup, -1);
        }
    }

    // --- RENDER ---

    void render(uint32_t nowMs) {
        switch (screen_) {
            case Screen::ProfileSelect: renderProfileSelect(nowMs); break;
            case Screen::ProfileEditor: renderProfileEditor(nowMs); break;
            case Screen::HubMenu:       renderHubMenu(nowMs); break;
            case Screen::StoryMap:      renderStoryMap(nowMs); break;
            case Screen::StoryLevels:   renderStoryLevels(nowMs); break;
            case Screen::CustomSetup:   renderCustomMenu(nowMs); break;
            case Screen::Achievements:  renderAchievements(nowMs); break;
            case Screen::Stats:         renderStats(nowMs); break;
            case Screen::Settings:      renderSettings(nowMs); break;
            case Screen::Playing:
            case Screen::Paused:
            case Screen::Victory:
            case Screen::GameOver: {
                PlayRenderState st;
                st.grid = &grid_; st.cfg = &activeCfg_; st.profile = &save_.active(); st.live = &live_;
                st.playerCell = playerCell_; st.visualX = visualX_; st.visualY = visualY_;
                st.trail = &trail_; st.moves = moves_; st.elapsedSec = elapsedSec_;
                st.itemsCollected = itemsCollected_; st.nextOrderItem = nextOrderItem_;
                st.goalUnlocked = goalUnlocked_; st.won = won_; st.followZoom = followZoom_;
                st.nowMs = nowMs; st.shakeAmt = shakeAmt_; st.bumpFlash = bumpFlash_; st.sparks = &sparks_;
                renderer_.renderGameplay(st);

                if (screen_ == Screen::Paused)         renderPauseOverlay(nowMs);
                else if (screen_ == Screen::Victory)   renderVictoryOverlay(nowMs);
                else if (screen_ == Screen::GameOver)  renderGameOverOverlay(nowMs);
                break;
            }
        }

        // Smooth cinematic PSP screen fade-in curtain!
        if (transProgress_ < 1.0f) {
            float fade = (1.0f - transProgress_) * (1.0f - transProgress_);
            gfx_.drawFadeOverlay(static_cast<uint8_t>(std::clamp(fade * 145.0f, 0.0f, 255.0f)));
        }

        // Toast banner
        if (!toastText_.empty() && nowMs < toastExpireMs_) {
            ThemePalette pal = UiGfx::paletteFor(currentUiTheme());
            int tw = std::min(454, gfx_.measureTextWidth(toastText_, FontSize::Small) + 28);
            gfx_.drawGlassCard(240 - tw / 2, 214, tw, 24, 10, pal.cardSelected, pal.starGold, true, pal.starGold, nowMs);
            gfx_.drawTextCentered(240, 220, toastText_, FontSize::Small, pal.textPrimary, !pal.isLight);
        }

        // Subtle DEV badge tucked cleanly in open space (never overlapping [SQ] Fit, Stars, or Titles!)
        if (devMode_ && autoTestQueue_.empty()) {
            bool inGame = (screen_ == Screen::Playing || screen_ == Screen::Paused);
            int dx = inGame ? 384 : 438;
            int dy = inGame ? 6 : 250;
            gfx_.drawGlassCard(dx, dy, 34, 16, 6, {214, 48, 49, 225}, {255, 214, 68, 240}, false);
            gfx_.drawTextCentered(dx + 17, dy + 1, "DEV", FontSize::Small, {255, 248, 220, 255}, false);
        }

        SDL_RenderPresent(sdlRenderer_);
        stepAutoTestAfterPresent();
    }

    void loadAutoTestQueue() {
        std::ifstream f("autotest.txt");
        if (!f.good()) return;
        std::string line;
        while (std::getline(f, line)) {
            while (!line.empty() && (line.back() == '\r' || line.back() == '\n' || line.back() == ' ')) line.pop_back();
            if (!line.empty() && line[0] != '#') autoTestQueue_.push_back(line);
        }
        if (!autoTestQueue_.empty()) {
            devMode_ = true;
            autoTestIdx_ = 0;
            autoTestWaitFrames_ = 0;
            applyAutoTestCommand(autoTestQueue_[0]);
        }
    }

    void applyAutoTestCommand(const std::string& cmd) {
        transProgress_ = 1.0f;
        autoTestWaitFrames_ = 3;
        if (cmd == "profile") {
            screen_ = Screen::ProfileSelect;
        } else if (cmd == "hub") {
            screen_ = Screen::HubMenu;
        } else if (cmd == "map" || cmd.rfind("map:", 0) == 0) {
            int w = (cmd.size() > 4) ? std::clamp(std::atoi(cmd.c_str() + 4), 1, STORY_MAX_WORLDS) : 1;
            mapWorldCursor_ = w;
            mapScrollTarget_ = mapScrollCur_ = static_cast<float>(w - 1);
            screen_ = Screen::StoryMap;
        } else if (cmd.rfind("levels:", 0) == 0) {
            selectedWorld_ = std::clamp(std::atoi(cmd.c_str() + 7), 1, STORY_MAX_WORLDS);
            levelCursor_ = 0; levelScrollRow_ = 0;
            screen_ = Screen::StoryLevels;
        } else if (cmd.rfind("story:", 0) == 0) {
            int w = 1, lv = 1;
            std::sscanf(cmd.c_str() + 6, "%d:%d", &w, &lv);
            startStoryLevel(w, lv);
            // Populate half the optimal path into trail_ during autotest so we can visually inspect trail curves!
            auto sol = grid_.shortestPath(grid_.startId, grid_.goalId);
            if (sol.size() >= 4) {
                trail_.clear();
                size_t showN = std::max<size_t>(3, sol.size() * 2 / 3);
                for (size_t i = 0; i < showN; ++i) trail_.push_back(sol[i]);
                playerCell_ = trail_.back();
                visualX_ = grid_.at(playerCell_).cx;
                visualY_ = grid_.at(playerCell_).cy;
            }
            transProgress_ = 1.0f;
        } else if (cmd == "custom") {
            customCursor_ = 0; customScroll_ = 0;
            screen_ = Screen::CustomSetup;
        } else if (cmd == "custom_music") {
            customCursor_ = 20; customScroll_ = 13;
            customCfg_.musicTrack = worldMusicTrackId(9); // Clockwork Vault preview
            screen_ = Screen::CustomSetup;
        } else if (cmd == "settings") {
            settingsCursor_ = 2;
            screen_ = Screen::Settings;
        } else if (cmd == "pause") {
            startStoryLevel(11, 1);
            pauseCursor_ = 4;
            screen_ = Screen::Paused;
            transProgress_ = 1.0f;
        } else if (cmd.rfind("shape:", 0) == 0) {
            std::string sh = cmd.substr(6);
            MazeConfig cfg;
            cfg.shape = shapeFromKey(sh);
            cfg.size = 10; cfg.challenge = 50; cfg.wallStyle = WallStyle::Neon;
            cfg.seed = "test_777";
            startCustomMaze(cfg);
            transProgress_ = 1.0f;
        }
    }

    void stepAutoTestAfterPresent() {
        if (autoTestQueue_.empty()) return;
        if (autoTestWaitFrames_ > 0) {
            --autoTestWaitFrames_;
            return;
        }
        std::string safeName = autoTestQueue_[autoTestIdx_];
        for (char& ch : safeName) if (ch == ':' || ch == '/' || ch == ' ') ch = '_';
        char fname[96];
        std::snprintf(fname, sizeof(fname), "shot_%02d_%s.bmp", autoTestIdx_ + 1, safeName.c_str());

        SDL_Surface* surf = SDL_CreateRGBSurfaceWithFormat(0, UiGfx::SCREEN_W, UiGfx::SCREEN_H, 32, SDL_PIXELFORMAT_ARGB8888);
        if (surf) {
            bool captured = false;
#ifdef __PSP__
            void* fb = nullptr;
            int bw = 0, pfmt = 0;
            sceDisplayWaitVblankStart();
            if (sceDisplayGetFrameBuf(&fb, &bw, &pfmt, PSP_DISPLAY_SETBUF_IMMEDIATE) == 0 && fb && bw >= UiGfx::SCREEN_W) {
                uintptr_t raw = reinterpret_cast<uintptr_t>(fb) | 0x40000000u; // uncached VRAM pointer
                auto* dstPixels = static_cast<uint32_t*>(surf->pixels);
                int dstStride = surf->pitch / 4;
                if (pfmt == PSP_DISPLAY_PIXEL_FORMAT_8888) {
                    const auto* src = reinterpret_cast<const uint32_t*>(raw);
                    for (int y = 0; y < UiGfx::SCREEN_H; ++y) {
                        for (int x = 0; x < UiGfx::SCREEN_W; ++x) {
                            uint32_t px = src[y * bw + x]; // PSP ABGR8888 -> R=low byte
                            uint8_t r = static_cast<uint8_t>(px & 0xFFu);
                            uint8_t g = static_cast<uint8_t>((px >> 8) & 0xFFu);
                            uint8_t b = static_cast<uint8_t>((px >> 16) & 0xFFu);
                            dstPixels[y * dstStride + x] = 0xFF000000u | (r << 16) | (g << 8) | b;
                        }
                    }
                    captured = true;
                } else if (pfmt == PSP_DISPLAY_PIXEL_FORMAT_565) {
                    const auto* src = reinterpret_cast<const uint16_t*>(raw);
                    for (int y = 0; y < UiGfx::SCREEN_H; ++y) {
                        for (int x = 0; x < UiGfx::SCREEN_W; ++x) {
                            uint16_t px = src[y * bw + x];
                            uint8_t r = static_cast<uint8_t>((px & 0x1Fu) << 3);
                            uint8_t g = static_cast<uint8_t>(((px >> 5) & 0x3Fu) << 2);
                            uint8_t b = static_cast<uint8_t>(((px >> 11) & 0x1Fu) << 3);
                            dstPixels[y * dstStride + x] = 0xFF000000u | (r << 16) | (g << 8) | b;
                        }
                    }
                    captured = true;
                } else if (pfmt == PSP_DISPLAY_PIXEL_FORMAT_5551) {
                    const auto* src = reinterpret_cast<const uint16_t*>(raw);
                    for (int y = 0; y < UiGfx::SCREEN_H; ++y) {
                        for (int x = 0; x < UiGfx::SCREEN_W; ++x) {
                            uint16_t px = src[y * bw + x];
                            uint8_t r = static_cast<uint8_t>((px & 0x1Fu) << 3);
                            uint8_t g = static_cast<uint8_t>(((px >> 5) & 0x1Fu) << 3);
                            uint8_t b = static_cast<uint8_t>(((px >> 10) & 0x1Fu) << 3);
                            dstPixels[y * dstStride + x] = 0xFF000000u | (r << 16) | (g << 8) | b;
                        }
                    }
                    captured = true;
                }
            }
#else
            captured = (SDL_RenderReadPixels(sdlRenderer_, nullptr, SDL_PIXELFORMAT_ARGB8888, surf->pixels, surf->pitch) == 0);
#endif
            if (captured) {
                SDL_SaveBMP(surf, fname);
            } else {
                std::ofstream log("autotest_err.txt", std::ios::app);
                log << fname << ": framebuffer capture failed\n";
            }
            SDL_FreeSurface(surf);
        }

        ++autoTestIdx_;
        if (autoTestIdx_ >= static_cast<int>(autoTestQueue_.size())) {
            std::ofstream done("autotest_done.txt");
            done << "ok\n";
            running_ = false;
        } else {
            applyAutoTestCommand(autoTestQueue_[autoTestIdx_]);
        }
    }

    void renderProfileSelect(uint32_t nowMs) {
        ThemeId uiTheme = currentUiTheme();
        ThemePalette pal = UiGfx::paletteFor(uiTheme);
        gfx_.drawBackdrop(uiTheme, 0, nowMs, true);
        int ox = slideOffsetX();

        gfx_.drawGlassCard(10 + ox, 8, 460, 42, 12, pal.cardFill, pal.cardBorder, false);
        gfx_.drawText(22 + ox, 12, "Maze Explorer", FontSize::Title, pal.accent, !pal.isLight);
        gfx_.drawText(24 + ox, 34, "Select your explorer to begin!", FontSize::Small, pal.textMuted, false);

        // Theme pill with real L/R shoulder icons!
        gfx_.drawGlassCard(314 + ox, 16, 146, 26, 12, pal.accent, {255, 255, 255, 230}, false);
        gfx_.drawPsButton(PsBtn::L, 326 + ox, 29, 14);
        gfx_.drawTextCentered(387 + ox, 22, themeDisplayName(uiTheme), FontSize::Small, pal.textOnAccent, false);
        gfx_.drawPsButton(PsBtn::R, 448 + ox, 29, 14);

        int count = static_cast<int>(save_.profiles.size());
        bool canAdd = (count < MAX_PROFILES);
        int totalSlots = count + (canAdd ? 1 : 0);
        int rows = (totalSlots > 3) ? 2 : 1;
        int cardW = 142, cardH = (rows == 1) ? 148 : 88, gapX = 14, gapY = 10;
        int startY = (rows == 1) ? 74 : 62;
        float bob = std::sin(nowMs * 0.005f) * 2.5f;

        for (int i = 0; i < totalSlots; ++i) {
            int r = i / 3, c = i % 3;
            int rowCount = (r == 0) ? std::min(3, totalSlots) : (totalSlots - 3);
            int rx = (UiGfx::SCREEN_W - (rowCount * cardW + (rowCount - 1) * gapX)) / 2;
            bool sel = (i == profileCursor_);
            int lift = sel ? -3 : 0;
            int x = rx + c * (cardW + gapX) + ox;
            int y = startY + r * (cardH + gapY) + lift;

            if (i < count) {
                const PlayerProfile& p = save_.profiles[i];
                ThemePalette pPal = UiGfx::paletteFor(p.theme);
                gfx_.drawGlassCard(x, y, cardW, cardH, 14, sel ? pal.cardSelected : pal.cardFill,
                                   sel ? pPal.accent : pal.cardBorder, sel, pPal.accent, sel ? nowMs : 0);
                if (rows == 1) {
                    if (sel) gfx_.drawGlow(static_cast<float>(x + cardW / 2), static_cast<float>(y + 46), 34.0f, pPal.accent, !pal.isLight);
                    gfx_.drawSprite(gfx_.avatarTex(p.avatar), x + cardW / 2, y + 46 + (sel ? static_cast<int>(bob) : 0), sel ? 62 : 54);
                    gfx_.drawTextCentered(x + cardW / 2, y + 83, p.name, FontSize::Heading, pal.textPrimary, !pal.isLight);
                    gfx_.drawSprite(gfx_.starOnTex(), x + 30, y + 109, 14);
                    char stBuf[40];
                    std::snprintf(stBuf, sizeof(stBuf), "%d  |  %d won", p.totalStoryStars(), p.totalSolved);
                    gfx_.drawText(x + 41, y + 103, stBuf, FontSize::Small, pal.textMuted, false);
                    gfx_.drawPill(x + 18, y + 121, cardW - 36, 19, themeDisplayName(p.theme), false, pPal, FontSize::Small);
                } else {
                    gfx_.drawSprite(gfx_.avatarTex(p.avatar), x + 30, y + cardH / 2 + (sel ? static_cast<int>(bob * 0.6f) : 0), sel ? 46 : 42);
                    gfx_.drawText(x + 56, y + 13, p.name, FontSize::Heading, pal.textPrimary, !pal.isLight);
                    gfx_.drawSprite(gfx_.starOnTex(), x + 63, y + 42, 12);
                    char stBuf[32];
                    std::snprintf(stBuf, sizeof(stBuf), "%d (%d won)", p.totalStoryStars(), p.totalSolved);
                    gfx_.drawText(x + 72, y + 36, stBuf, FontSize::Small, pal.textMuted, false);
                    gfx_.drawText(x + 56, y + 58, themeDisplayName(p.theme), FontSize::Small, pPal.accent, false);
                }
            } else {
                gfx_.drawGlassCard(x, y, cardW, cardH, 14, sel ? pal.cardSelected : pal.cardFill,
                                   sel ? pal.accentAlt : pal.cardBorder, sel, pal.accentAlt, sel ? nowMs : 0);
                int cy = y + cardH / 2;
                gfx_.drawGlow(static_cast<float>(x + cardW / 2), static_cast<float>(cy - 12), 24.0f, pal.accent, !pal.isLight);
                gfx_.drawTextCentered(x + cardW / 2, cy - 26, "+", FontSize::Title, pal.accent, !pal.isLight);
                gfx_.drawTextCentered(x + cardW / 2, cy + 12, "New Explorer", FontSize::Body, pal.textPrimary, !pal.isLight);
            }
        }

        gfx_.drawHintBar(244, {
            {PsBtn::Cross, "Play"},
            {PsBtn::Triangle, "Edit"},
            {PsBtn::L, "Theme"},
            {PsBtn::Square, sound_.isMuted() ? "Sound OFF" : "Sound ON"}
        }, pal);
    }

    void renderProfileEditor(uint32_t nowMs) {
        ThemePalette pal = UiGfx::paletteFor(editDraft_.theme);
        gfx_.drawBackdrop(editDraft_.theme, 0, nowMs, true);
        int ox = slideOffsetX();

        gfx_.drawGlassCard(12 + ox, 8, 456, 232, 14, pal.cardFill, pal.cardBorder, false);
        gfx_.drawText(24 + ox, 15, (editingProfileIdx_ >= 0) ? "Edit Explorer" : "New Explorer", FontSize::Heading, pal.accent, !pal.isLight);

        gfx_.drawGlassCard(188 + ox, 12, 186, 24, 8, pal.mazeFloor, pal.accent, editSection_ == 2, pal.accent, nowMs);
        gfx_.drawText(198 + ox, 17, editDraft_.name + (((nowMs / 450) % 2 == 0) ? "_" : ""), FontSize::Body, pal.textPrimary, !pal.isLight);
        gfx_.drawSprite(gfx_.avatarTex(editDraft_.avatar), 400 + ox, 24, 26);

        gfx_.drawText(24 + ox, 44, "Icon:", FontSize::Small, editSection_ == 0 ? pal.accent : pal.textMuted, false);
        for (int i = 0; i < AVATAR_COUNT; ++i) {
            int ax = 82 + i * 64 + ox, ay = 62;
            bool picked = (static_cast<int>(editDraft_.avatar) == i);
            if (picked) gfx_.drawGlassCard(ax - 24, ay - 20, 48, 40, 12, pal.cardSelected, pal.accent, editSection_ == 0, pal.accent, nowMs);
            gfx_.drawSprite(gfx_.avatarTex(static_cast<AvatarId>(i)), ax, ay, picked ? 36 : 28, picked ? 255 : 195);
        }

        gfx_.drawText(24 + ox, 95, "Theme:", FontSize::Small, editSection_ == 1 ? pal.accent : pal.textMuted, false);
        for (int i = 0; i < THEME_COUNT; ++i) {
            ThemeId tid = static_cast<ThemeId>(i);
            ThemePalette tp = UiGfx::paletteFor(tid);
            int tx = 74 + i * 96 + ox;
            bool picked = (editDraft_.theme == tid);
            gfx_.drawPill(tx, 90, 90, 22, themeDisplayName(tid), picked, picked ? tp : pal, FontSize::Small, (editSection_ == 1 && picked) ? nowMs : 0);
        }

        gfx_.drawText(24 + ox, 120, "Name:", FontSize::Small, editSection_ == 2 ? pal.accent : pal.textMuted, false);
        for (int r = 0; r < 3; ++r) {
            for (int c = 0; c < 10; ++c) {
                int kx = 68 + c * 39 + ox, ky = 119 + r * 28;
                bool sel = (editSection_ == 2 && oskRow_ == r && oskCol_ == c);
                gfx_.drawGlassCard(kx, ky, 34, 24, 6, sel ? pal.accent : pal.mazeFloor,
                                   sel ? SDL_Color{255, 255, 255, 240} : pal.cardBorder, sel, pal.accent);
                gfx_.drawTextCentered(kx + 17, ky + 5, std::string(1, OSK_ROWS[r][c]), FontSize::Body,
                                      sel ? pal.textOnAccent : pal.textPrimary, false);
            }
        }

        gfx_.drawPill(150 + ox, 208, 180, 26, "Save Explorer", editSection_ == 3, pal, FontSize::Body, nowMs);

        gfx_.drawHintBar(244, {
            {PsBtn::Cross, "Type / Pick"},
            {PsBtn::Square, "Backspace"},
            {PsBtn::Circle, "Cancel"}
        }, pal);
    }

    void renderHubMenu(uint32_t nowMs) {
        const PlayerProfile& p = save_.active();
        ThemePalette pal = UiGfx::paletteFor(p.theme);
        gfx_.drawBackdrop(p.theme, 0, nowMs, true);
        int ox = slideOffsetX();

        // Top Explorer Profile Bar
        gfx_.drawGlassCard(10 + ox, 6, 460, 40, 12, pal.cardFill, pal.cardBorder, false);
        gfx_.drawSprite(gfx_.avatarTex(p.avatar), 32 + ox, 26, 30);
        gfx_.drawText(54 + ox, 9, p.name, FontSize::Heading, pal.textPrimary, !pal.isLight);
        gfx_.drawSprite(gfx_.starOnTex(), 60 + ox, 34, 12);
        char stBuf[72];
        std::snprintf(stBuf, sizeof(stBuf), "%d / %d Stars  |  %d Solved", p.totalStoryStars(), STORY_MAX_STARS, p.totalSolved);
        gfx_.drawText(70 + ox, 28, stBuf, FontSize::Small, pal.textMuted, false);

        gfx_.drawGlassCard(324 + ox, 14, 136, 24, 11, pal.accent, {255, 255, 255, 230}, false);
        gfx_.drawPsButton(PsBtn::L, 336 + ox, 26, 13);
        gfx_.drawTextCentered(392 + ox, 19, themeDisplayName(p.theme), FontSize::Small, pal.textOnAccent, false);
        gfx_.drawPsButton(PsBtn::R, 448 + ox, 26, 13);

        int topWorld = 1;
        for (int w = 1; w <= STORY_MAX_WORLDS; ++w) if (campaign::isWorldUnlocked(p, w, devMode_)) topWorld = w;
        ProfileUnlocks u = campaign::computeUnlocks(p, devMode_);
        auto ach = campaign::computeAchievements(p);

        struct CardDesc { std::string title, sub; SDL_Texture* icon; SDL_Color glow; };
        char storySub[48], achSub[48], statSub[48], custSub[48];
        std::snprintf(storySub, sizeof(storySub), "21 Worlds (650) - At W%d", topWorld);
        std::snprintf(custSub,  sizeof(custSub),  "%d/21 Worlds Mastered", static_cast<int>(u.worldsMastered.size()));
        std::snprintf(achSub,   sizeof(achSub),   "%d / %d Medals Earned", ach.earnedCount, ach.totalCount);
        std::snprintf(statSub,  sizeof(statSub),  "%d Won | %d Records", p.totalSolved, static_cast<int>(p.customRecords.size()));

        const CardDesc cards[6] = {
            {"Story Mode",      storySub, gfx_.worldTex(topWorld), pal.starGold},
            {"Custom Mazes",    custSub,  gfx_.avatarTex(p.avatar), pal.accent},
            {"Achievements",    achSub,   gfx_.medalTex(), pal.starGold},
            {"Stats & Records", statSub,  gfx_.trophyTex(), pal.accent},
            {"Configuration",   "Theme, Sound & Zoom", gfx_.flagTex(), pal.accentAlt},
            {"Switch Explorer", "Profiles, Avatars & Themes", gfx_.starOnTex(), pal.accentAlt}
        };

        for (int i = 0; i < 6; ++i) {
            int row = i / 2, col = i % 2;
            bool sel = (i == hubCursor_);
            int x = 14 + col * 230 + ox;
            int y = 54 + row * 61 + (sel ? -2 : 0);
            int w = 222, h = 54;

            gfx_.drawGlassCard(x, y, w, h, 12, sel ? pal.cardSelected : pal.cardFill,
                               sel ? cards[i].glow : pal.cardBorder, sel, cards[i].glow, sel ? nowMs : 0);

            if (i == 0 && cards[i].icon) {
                gfx_.drawSpriteRect(cards[i].icon, x + 7, y + 7, 56, 40, 245);
                gfx_.drawText(x + 70, y + 10, cards[i].title, FontSize::Heading, pal.starGold, !pal.isLight);
                gfx_.drawText(x + 70, y + 30, cards[i].sub, FontSize::Small, pal.textMuted, false);
            } else {
                if (sel) gfx_.drawGlow(static_cast<float>(x + 30), static_cast<float>(y + 27), 20.0f, cards[i].glow, !pal.isLight);
                gfx_.drawSprite(cards[i].icon, x + 30, y + 27, sel ? 36 : 32);
                gfx_.drawText(x + 56, y + 10, cards[i].title, FontSize::Heading,
                              sel ? cards[i].glow : pal.textPrimary, !pal.isLight);
                gfx_.drawText(x + 56, y + 30, cards[i].sub, FontSize::Small, pal.textMuted, false);
            }
        }

        gfx_.drawHintBar(244, {
            {PsBtn::Cross, "Open"},
            {PsBtn::Triangle, "Edit Profile"},
            {PsBtn::L, "Theme"},
            {PsBtn::Square, "Sound"},
            {PsBtn::Circle, "Switch"}
        }, pal);
    }

    void renderStoryMap(uint32_t nowMs) {
        const PlayerProfile& p = save_.active();
        const auto& focusedW = campaign::getWorld(mapWorldCursor_);
        ThemePalette pal = UiGfx::paletteFor(p.theme, mapWorldCursor_);
        gfx_.drawBackdrop(p.theme, mapWorldCursor_, nowMs, true);
        int ox = slideOffsetX();

        // Top HUD bar
        gfx_.drawGlassCard(8 + ox, 6, 464, 30, 10, pal.cardFill, pal.cardBorder, false);
        gfx_.drawText(18 + ox, 13, "Story World Map  (" + campaign::getActLabel(focusedW.act) + ")", FontSize::Body, pal.accent, !pal.isLight);
        char totBuf[48];
        std::snprintf(totBuf, sizeof(totBuf), "%d / %d Stars", p.totalStoryStars(), STORY_MAX_STARS);
        gfx_.drawSprite(gfx_.starOnTex(), 360 + ox, 21, 14);
        gfx_.drawText(370 + ox, 15, totBuf, FontSize::Small, pal.starGold, !pal.isLight);

        // LEFT HALF: Upward-scrolling illuminated ribbon path (World 1 -> World 21!)
        SDL_Rect mapClip{8, 40, 242, 200};
        SDL_RenderSetClipRect(sdlRenderer_, &mapClip);

        const float centerY = 146.0f;
        const float nodeSpacing = 54.0f;
        auto nodePos = [&](int worldId) -> Vec2 {
            float idx = static_cast<float>(worldId - 1);
            float y = centerY - (idx - mapScrollCur_) * nodeSpacing;
            float x = 132.0f + std::sin(idx * 0.92f) * 44.0f + ox;
            return {x, y};
        };

        // Glowing hardware-accelerated winding path connectors!
        for (int w = 1; w < STORY_MAX_WORLDS; ++w) {
            Vec2 a = nodePos(w), b = nodePos(w + 1);
            if ((a.y < 14 && b.y < 14) || (a.y > 266 && b.y > 266)) continue;
            bool nextUnl = campaign::isWorldUnlocked(p, w + 1, devMode_);
            SDL_Color pathCol = nextUnl ? pal.starGold : SDL_Color{110, 126, 148, 135};
            if (nextUnl) gfx_.drawBeam(a.x, a.y, b.x, b.y, 7.5f, {255, 214, 68, 70}, true);
            gfx_.drawBeam(a.x, a.y, b.x, b.y, nextUnl ? 3.2f : 2.0f, pathCol, false);
        }

        float pulse = 0.85f + 0.15f * std::sin(nowMs * 0.006f);
        for (int w = 1; w <= STORY_MAX_WORLDS; ++w) {
            Vec2 pos = nodePos(w);
            if (pos.y < 10 || pos.y > 268) continue;
            const auto& wi = campaign::getWorld(w);
            bool unl = campaign::isWorldUnlocked(p, w, devMode_);
            bool sel = (w == mapWorldCursor_);
            bool mastered = p.getLevelStars(w, wi.levelCount) > 0;

            char sTag[24];
            std::snprintf(sTag, sizeof(sTag), "%d/%d", p.worldStars(w, wi.levelCount), wi.levelCount * 3);
            int sTextW = unl ? gfx_.measureTextWidth(sTag, FontSize::Small) : 0;

            int nw = std::max(sel ? 104 : 92, 58 + sTextW);
            int nh = sel ? 42 : 36;
            int nx = static_cast<int>(pos.x) - nw / 2;
            int ny = static_cast<int>(pos.y) - nh / 2;

            SDL_Color rim = sel ? pal.starGold : (mastered ? SDL_Color{85, 239, 196, 235} : (unl ? wi.darkBiome.accent : SDL_Color{90, 102, 118, 190}));
            gfx_.drawGlassCard(nx, ny, nw, nh, 10,
                               unl ? (sel ? pal.cardSelected : pal.cardFill) : SDL_Color{22, 28, 36, 210},
                               rim, sel, rim, sel ? nowMs : 0);

            gfx_.drawWorldThumb(w, nx + 5, ny + 5, 30, nh - 10, unl ? 245 : 95);
            char wTag[16];
            std::snprintf(wTag, sizeof(wTag), w == 21 ? "DLC" : "W%d", w);
            gfx_.drawText(nx + 39, ny + (sel ? 5 : 3), wTag, FontSize::Body, unl ? pal.textPrimary : pal.textMuted, !pal.isLight);

            if (unl) {
                gfx_.drawSprite(gfx_.starOnTex(), nx + 44, ny + (sel ? 29 : 25), 10);
                gfx_.drawText(nx + 51, ny + (sel ? 22 : 18), sTag, FontSize::Small, pal.starGold, false);
            } else {
                gfx_.drawSprite(gfx_.lockTex(), nx + nw - 14, ny + nh / 2, 16, 220);
            }
            if (sel) {
                gfx_.drawGlow(static_cast<float>(nx - 12), pos.y, 16.0f, pal.accent, !pal.isLight);
                gfx_.drawSprite(gfx_.avatarTex(p.avatar), nx - 12, static_cast<int>(pos.y - pulse * 2.0f), 26);
            }
        }
        SDL_RenderSetClipRect(sdlRenderer_, nullptr);

        // RIGHT HALF: Crisp Native Illustrated World Briefing Card!
        bool fUnl = campaign::isWorldUnlocked(p, mapWorldCursor_, devMode_);
        int fStars = p.worldStars(mapWorldCursor_, focusedW.levelCount);
        int fMax = focusedW.levelCount * 3;
        int fReq = campaign::getRequiredStarsForWorld(mapWorldCursor_);

        gfx_.drawGlassCard(254 + ox, 42, 218, 198, 14, pal.cardFill, fUnl ? focusedW.darkBiome.accent : pal.cardBorder, fUnl, focusedW.darkBiome.accent, fUnl ? nowMs : 0);

        if (SDL_Texture* wt = gfx_.worldTex(mapWorldCursor_)) {
            gfx_.drawSpriteRect(wt, 262 + ox, 50, 202, 86, fUnl ? 255 : 115);
        }
        if (!fUnl) gfx_.drawSprite(gfx_.lockTex(), 363 + ox, 93, 36, 235);

        char titleBuf[64];
        std::snprintf(titleBuf, sizeof(titleBuf), "W%d: %s", focusedW.id, focusedW.name);
        gfx_.drawTextCentered(363 + ox, 140, titleBuf, FontSize::Body, pal.textPrimary, !pal.isLight);
        gfx_.drawTextCentered(363 + ox, 155, focusedW.debutTag, FontSize::Small, pal.accent, false);

        char progBuf[64];
        if (fUnl) {
            std::snprintf(progBuf, sizeof(progBuf), "%d Stages  |  %d / %d Stars", focusedW.levelCount, fStars, fMax);
            gfx_.drawTextCentered(363 + ox, 170, progBuf, FontSize::Small, pal.starGold, false);
        } else {
            std::snprintf(progBuf, sizeof(progBuf), "Need %d Stars + Clear W%d", fReq, (mapWorldCursor_ == 21 ? 15 : mapWorldCursor_ - 1));
            gfx_.drawTextCentered(363 + ox, 170, progBuf, FontSize::Small, {255, 132, 112, 255}, false);
        }

        std::string unlShort = focusedW.unlockLabel;
        if (unlShort.size() > 29) unlShort = unlShort.substr(0, 27) + "...";
        gfx_.drawTextCentered(363 + ox, 186, unlShort, FontSize::Small, pal.textMuted, false);

        gfx_.drawPill(278 + ox, 204, 170, 26, fUnl ? "Enter World" : "Locked", fUnl, pal, FontSize::Body, fUnl ? nowMs : 0);

        gfx_.drawHintBar(244, {
            {PsBtn::Cross, "Enter World"},
            {PsBtn::L, "Prev Act"},
            {PsBtn::R, "Next Act"},
            {PsBtn::Circle, "Hub"}
        }, pal);
    }

    void renderStoryLevels(uint32_t nowMs) {
        const PlayerProfile& p = save_.active();
        const auto& w = campaign::getWorld(selectedWorld_);
        ThemePalette pal = UiGfx::paletteFor(p.theme, selectedWorld_);
        gfx_.drawBackdrop(p.theme, selectedWorld_, nowMs, true);
        int ox = slideOffsetX();

        gfx_.drawGlassCard(8 + ox, 6, 464, 36, 10, pal.cardFill, pal.cardBorder, false);
        char hdr[72];
        std::snprintf(hdr, sizeof(hdr), "World %d: %s  (%d/%d Stars)",
                      w.id, w.name, p.worldStars(w.id, w.levelCount), w.levelCount * 3);
        gfx_.drawText(18 + ox, 9, hdr, FontSize::Body, pal.accent, !pal.isLight);
        std::string subLine = (w.id == 21) ? campaign::getWorld21TierLabel(levelCursor_ + 1)
                            : (w.id == 20 ? campaign::getWorld20TierLabel(levelCursor_ + 1) : std::string(w.subtitle));
        gfx_.drawText(18 + ox, 25, subLine, FontSize::Small, pal.textMuted, false);

        int maxUnl = devMode_ ? w.levelCount : p.highestUnlockedLevel(selectedWorld_, w.levelCount);
        for (int visR = 0; visR < 3; ++visR) {
            int row = levelScrollRow_ + visR;
            for (int col = 0; col < 5; ++col) {
                int idx = row * 5 + col;
                if (idx >= w.levelCount) continue;
                bool sel = (idx == levelCursor_);
                bool unl = (idx + 1 <= maxUnl);
                int bx = 18 + col * 90 + ox;
                int by = 48 + visR * 48 + (sel ? -2 : 0);

                gfx_.drawGlassCard(bx, by, 82, 42, 9,
                                   unl ? (sel ? pal.cardSelected : pal.cardFill) : SDL_Color{22, 28, 34, 195},
                                   sel ? pal.starGold : (unl ? pal.cardBorder : SDL_Color{80, 92, 108, 175}),
                                   sel, pal.starGold, sel ? nowMs : 0);

                char lbl[16];
                std::snprintf(lbl, sizeof(lbl), "%d - %d", w.id, idx + 1);
                gfx_.drawTextCentered(bx + 41, by + 5, lbl, FontSize::Body, unl ? pal.textPrimary : pal.textMuted, !pal.isLight);

                if (unl) {
                    int earned = p.getLevelStars(selectedWorld_, idx + 1);
                    for (int s = 0; s < 3; ++s) {
                        gfx_.drawSprite(s < earned ? gfx_.starOnTex() : gfx_.starOffTex(), bx + 22 + s * 19, by + 29, 14);
                    }
                } else {
                    gfx_.drawSprite(gfx_.lockTex(), bx + 41, by + 28, 16, 200);
                }
            }
        }

        MazeConfig cfg = campaign::getStoryLevelConfig(selectedWorld_, levelCursor_ + 1);
        auto badges = campaign::getLevelBadges(cfg);
        std::string badgeStr;
        for (size_t i = 0; i < badges.size() && i < 6; ++i) {
            if (i > 0) badgeStr += "  |  ";
            badgeStr += badges[i];
        }
        gfx_.drawGlassCard(10 + ox, 196, 460, 42, 10, pal.cardFill, pal.cardBorder, false);
        char stHdr[72];
        std::snprintf(stHdr, sizeof(stHdr), "Stage %d / %d   -   Challenge %d%%  (%s)",
                      levelCursor_ + 1, w.levelCount, cfg.challenge, styleLabel(cfg.style));
        gfx_.drawText(20 + ox, 201, stHdr, FontSize::Body, pal.starGold, !pal.isLight);
        gfx_.drawText(20 + ox, 219, badgeStr, FontSize::Small, pal.textPrimary, false);

        gfx_.drawHintBar(244, {
            {PsBtn::Cross, "Play Stage"},
            {PsBtn::L, "-15"},
            {PsBtn::R, "+15"},
            {PsBtn::Circle, "World Map"}
        }, pal);
    }

    void renderCustomMenu(uint32_t nowMs) {
        const PlayerProfile& p = save_.active();
        ThemePalette pal = UiGfx::paletteFor(p.theme);
        ProfileUnlocks u = campaign::computeUnlocks(p, devMode_);
        gfx_.drawBackdrop(p.theme, 0, nowMs, true);
        int ox = slideOffsetX();

        gfx_.drawGlassCard(8 + ox, 6, 464, 234, 14, pal.cardFill, pal.cardBorder, false);
        gfx_.drawText(20 + ox, 11, "Custom Maze Explorer", FontSize::Heading, pal.accent, !pal.isLight);

        int diff = customCfg_.estimatedDifficultyPct();
        char diffBuf[48];
        std::snprintf(diffBuf, sizeof(diffBuf), "Difficulty: %d%%  |  Seed #%s", diff, customCfg_.seed.c_str());
        gfx_.drawTextRight(458 + ox, 14, diffBuf, FontSize::Small, diff >= 80 ? SDL_Color{255, 118, 92, 255} : pal.starGold, false);

        struct RowDef { std::string label, val; bool locked; };
        std::string starOrd = (customCfg_.collectibleOrder == CollectibleOrder::Ordered)
            ? ("1->2->3 (" + std::to_string(customCfg_.collectibleCount) + ")")
            : ("Any (" + std::to_string(customCfg_.collectibleCount) + ")");
        std::string dynExtra = customCfg_.slitherWalls ? "Slither Walls"
                             : (customCfg_.invisible ? (std::string("Invisible (") + invisLabel(customCfg_.invisibleMode) + ")") : "OFF");

        int unlockedWorldTracks = 0;
        for (int w = 1; w <= STORY_MAX_WORLDS; ++w) {
            if (u.musicTracks[2 + w]) ++unlockedWorldTracks;
        }
        std::string musicVal = std::string(musicTrackLabel(customCfg_.musicTrack))
            + " (" + std::to_string(unlockedWorldTracks) + "/21)";

        const RowDef rows[22] = {
            {"Shape",           shapeLabel(customCfg_.shape), false},
            {"Grid Mesh",       meshLabel(customCfg_.mesh), !(u.meshes[1] || u.meshes[2] || u.meshes[3] || u.meshes[4]) && customCfg_.mesh == MazeMesh::Auto},
            {"Wall Style",      wallStyleLabel(customCfg_.wallStyle), false},
            {"Personality",     styleLabel(customCfg_.style), false},
            {"Maze Size",       std::to_string(customCfg_.size) + " x " + std::to_string(customCfg_.size), false},
            {"Challenge",       std::to_string(customCfg_.challenge) + "%", false},
            {"Star Hunt",       u.collectibles ? (customCfg_.collectibles ? "ON" : "OFF") : "LOCKED (W4)", !u.collectibles},
            {"Star Order",      u.collectibles ? starOrd : "LOCKED (W4)", !u.collectibles},
            {"Trap Loops",      u.loops ? (customCfg_.loops ? "ON" : "OFF") : "LOCKED (W5)", !u.loops},
            {"3D Weave Bridges",u.weave ? (customCfg_.weave ? "ON" : "OFF") : "LOCKED (W5)", !u.weave},
            {"Fog of War",      u.fog ? (customCfg_.fog ? "ON" : "OFF") : "LOCKED (W6)", !u.fog},
            {"Fog Trace",       u.fog ? traceLabel(customCfg_.fogTrace) : "LOCKED (W6)", !u.fog},
            {"Paint Swirl",     u.paintSwirl ? (customCfg_.paintSwirl ? "ON" : "OFF") : "LOCKED (W7)", !u.paintSwirl},
            {"Rotating Maze",   u.rotating ? (customCfg_.rotating ? "ON" : "OFF") : "LOCKED (W7)", !u.rotating},
            {"Shifting Waves",  u.shifting ? (customCfg_.shifting ? "ON" : "OFF") : "LOCKED (W8)", !u.shifting},
            {"Turnstile Doors", u.turnstiles ? (customCfg_.turnstiles ? "ON" : "OFF") : "LOCKED (W9)", !u.turnstiles},
            {"Sliding Lanes",   u.sliding ? (customCfg_.sliding ? "ON" : "OFF") : "LOCKED (W10)", !u.sliding},
            {"Cat & Mouse",     u.catMouse ? (customCfg_.catMouse ? "ON" : "OFF") : "LOCKED (W11)", !u.catMouse},
            {"Maze Snake",      u.snake ? (customCfg_.snake ? "ON" : "OFF") : "LOCKED (W12)", !u.snake},
            {"Slither / Invis", (u.slitherWalls || u.invisible) ? dynExtra : "LOCKED (W13/14)", !u.slitherWalls && !u.invisible},
            {"Music Track",     musicVal, false},
            {"Launch Custom Maze!", "PLAY", false}
        };

        for (int v = 0; v < 9; ++v) {
            int i = customScroll_ + v;
            if (i >= 22) break;
            int y = 35 + v * 22;
            bool sel = (i == customCursor_);
            if (i == 21) {
                gfx_.drawPill(110 + ox, y, 260, 21, "Launch Custom Maze!", sel, pal, FontSize::Body, sel ? nowMs : 0);
            } else {
                SDL_Color fill = sel ? pal.accent : (rows[i].locked ? SDL_Color{20, 26, 34, 185} : pal.mazeFloor);
                gfx_.drawGlassCard(20 + ox, y, 440, 19, 7, fill, sel ? SDL_Color{255, 255, 255, 235} : pal.cardBorder, sel, pal.accent, sel ? nowMs : 0);
                gfx_.drawText(30 + ox, y + 3, rows[i].label, FontSize::Small,
                              sel ? pal.textOnAccent : (rows[i].locked ? pal.textMuted : pal.textPrimary), false);
                if (rows[i].locked) gfx_.drawSprite(gfx_.lockTex(), 335 + ox, y + 9, 13, 210);
                std::string val = rows[i].locked ? rows[i].val : ("<  " + rows[i].val + "  >");
                gfx_.drawTextRight(450 + ox, y + 3, val, FontSize::Small,
                                   sel ? pal.textOnAccent : (rows[i].locked ? pal.textMuted : pal.accent), false);
            }
        }

        gfx_.drawHintBar(244, {
            {PsBtn::Cross, "Change"},
            {PsBtn::L, "New Seed"},
            {PsBtn::Circle, "Back"}
        }, pal);
    }

    void renderAchievements(uint32_t nowMs) {
        const PlayerProfile& p = save_.active();
        ThemePalette pal = UiGfx::paletteFor(p.theme);
        gfx_.drawBackdrop(p.theme, 0, nowMs, true);
        int ox = slideOffsetX();

        gfx_.drawGlassCard(8 + ox, 6, 464, 234, 14, pal.cardFill, pal.cardBorder, false);
        gfx_.drawSprite(gfx_.medalTex(), 26 + ox, 22, 22);
        char hdr[64];
        std::snprintf(hdr, sizeof(hdr), "Achievements  (%d / %d Medals)", achCache_.earnedCount, achCache_.totalCount);
        gfx_.drawText(42 + ox, 13, hdr, FontSize::Heading, pal.starGold, !pal.isLight);

        static constexpr const char* TABS[7] = {"All", "Earned", "Locked", "Miles", "Story", "Mech", "Custom"};
        for (int i = 0; i < 7; ++i) {
            gfx_.drawPill(16 + i * 64 + ox, 36, 60, 18, TABS[i], i == achFilter_, pal, FontSize::Small);
        }

        auto list = filteredAchievements();
        if (list.empty()) {
            gfx_.drawTextCentered(240 + ox, 130, "No medals in this filter yet - keep exploring!", FontSize::Body, pal.textMuted, false);
        } else {
            for (int v = 0; v < 5; ++v) {
                int idx = achScroll_ + v;
                if (idx >= static_cast<int>(list.size())) break;
                const AchievementEntry* a = list[idx];
                int y = 60 + v * 35;
                bool sel = (idx == achCursor_);
                SDL_Color tc = tierColor(a->tier);
                gfx_.drawGlassCard(18 + ox, y, 444, 31, 8,
                                   sel ? pal.cardSelected : (a->unlocked ? pal.mazeFloor : SDL_Color{18, 24, 32, 190}),
                                   sel ? tc : (a->unlocked ? tc : pal.cardBorder), sel, tc, sel ? nowMs : 0);
                gfx_.drawSprite(a->unlocked ? gfx_.medalTex() : gfx_.lockTex(), 36 + ox, y + 15, 22, a->unlocked ? 255 : 170);
                gfx_.drawText(54 + ox, y + 3, a->name, FontSize::Body, a->unlocked ? tc : pal.textMuted, !pal.isLight);
                gfx_.drawText(54 + ox, y + 17, a->desc, FontSize::Small, pal.textMuted, false);
                gfx_.drawTextRight(452 + ox, y + 9, a->unlocked ? "EARNED" : "LOCKED", FontSize::Small,
                                   a->unlocked ? pal.starGold : pal.textMuted, false);
            }
        }
        gfx_.drawHintBar(244, {{PsBtn::L, "Prev Tab"}, {PsBtn::R, "Next Tab"}, {PsBtn::Circle, "Back"}}, pal);
    }

    void renderStats(uint32_t nowMs) {
        const PlayerProfile& p = save_.active();
        ThemePalette pal = UiGfx::paletteFor(p.theme);
        gfx_.drawBackdrop(p.theme, 0, nowMs, true);
        int ox = slideOffsetX();

        gfx_.drawGlassCard(8 + ox, 6, 464, 234, 14, pal.cardFill, pal.cardBorder, false);
        gfx_.drawSprite(gfx_.avatarTex(p.avatar), 28 + ox, 24, 26);
        gfx_.drawText(46 + ox, 14, p.name + "'s Statistics & Records", FontSize::Heading, pal.accent, !pal.isLight);

        gfx_.drawPill(280 + ox, 13, 86, 20, "Overview", statsTab_ == 0, pal, FontSize::Small);
        gfx_.drawPill(372 + ox, 13, 86, 20, "Records",  statsTab_ == 1, pal, FontSize::Small);

        if (statsTab_ == 0) {
            ProfileUnlocks u = campaign::computeUnlocks(p);
            int mins = p.totalTimeSec / 60, secs = p.totalTimeSec % 60;
            char tBuf[32]; std::snprintf(tBuf, sizeof(tBuf), "%dm %02ds", mins, secs);

            const std::pair<std::string, std::string> stats[8] = {
                {"Story Stars",     std::to_string(p.totalStoryStars()) + " / " + std::to_string(STORY_MAX_STARS)},
                {"Medals Earned",   std::to_string(achCache_.earnedCount) + " / " + std::to_string(achCache_.totalCount)},
                {"Worlds Mastered", std::to_string(u.worldsMastered.size()) + " / " + std::to_string(STORY_MAX_WORLDS)},
                {"Mazes Solved",    std::to_string(p.totalSolved)},
                {"Total Moves",     std::to_string(p.totalMoves)},
                {"Total Play Time", tBuf},
                {"Mice Caught",     std::to_string(p.totalMiceCaught)},
                {"Snakes Beaten",   std::to_string(p.totalSnakesBeat)}
            };
            for (int i = 0; i < 8; ++i) {
                int col = i % 2, row = i / 2;
                int x = 20 + col * 224 + ox, y = 45 + row * 47;
                gfx_.drawGlassCard(x, y, 216, 40, 10, pal.mazeFloor, pal.cardBorder, false);
                gfx_.drawText(x + 12, y + 5, stats[i].first, FontSize::Small, pal.textMuted, false);
                gfx_.drawText(x + 12, y + 19, stats[i].second, FontSize::Heading, pal.accent, !pal.isLight);
            }
            gfx_.drawHintBar(244, {{PsBtn::L, "Records"}, {PsBtn::Circle, "Back"}}, pal);
        } else {
            const auto& recs = p.customRecords;
            if (recs.empty()) {
                gfx_.drawTextCentered(240 + ox, 130, "Solve Custom Mazes to save replayable seed records!", FontSize::Body, pal.textMuted, false);
            } else {
                for (int v = 0; v < 5; ++v) {
                    int idx = statsScroll_ + v;
                    if (idx >= static_cast<int>(recs.size())) break;
                    const auto& cr = recs[idx];
                    int y = 45 + v * 37;
                    bool sel = (idx == statsCursor_);
                    gfx_.drawGlassCard(18 + ox, y, 444, 33, 8, sel ? pal.cardSelected : pal.mazeFloor,
                                       sel ? pal.starGold : pal.cardBorder, sel, pal.starGold, sel ? nowMs : 0);
                    char line1[80];
                    std::snprintf(line1, sizeof(line1), "%s %dx%d (%d%%) - Seed #%s",
                                  shapeLabel(cr.shape), cr.size, cr.size, cr.challenge, cr.seed.c_str());
                    gfx_.drawText(28 + ox, y + 4, line1, FontSize::Body, pal.textPrimary, !pal.isLight);
                    char line2[80];
                    std::snprintf(line2, sizeof(line2), "Best: %d Moves | %.1fs | %dth pct",
                                  cr.bestMoves, cr.bestTimeSec, cr.bestPercentile);
                    gfx_.drawText(28 + ox, y + 19, line2, FontSize::Small, pal.textMuted, false);
                    for (int s = 0; s < 3; ++s) {
                        gfx_.drawSprite(s < cr.bestStars ? gfx_.starOnTex() : gfx_.starOffTex(), 406 + s * 18 + ox, y + 16, 15);
                    }
                }
            }
            gfx_.drawHintBar(244, {{PsBtn::Cross, "Replay Seed"}, {PsBtn::L, "Overview"}, {PsBtn::Circle, "Back"}}, pal);
        }
    }

    void renderSettings(uint32_t nowMs) {
        const PlayerProfile& p = save_.active();
        ThemePalette pal = UiGfx::paletteFor(p.theme);
        gfx_.drawBackdrop(p.theme, 0, nowMs, true);
        int ox = slideOffsetX();

        gfx_.drawGlassCard(10 + ox, 8, 460, 232, 14, pal.cardFill, pal.cardBorder, false);
        gfx_.drawText(24 + ox, 15, "Configuration", FontSize::Heading, pal.accent, !pal.isLight);
        gfx_.drawTextRight(456 + ox, 17, "Explorer: " + p.name, FontSize::Small, pal.textMuted, false);

        static constexpr const char* SENS[3] = {"Low (Wide Deadzone)", "Medium (Balanced)", "High (Responsive)"};
        const std::pair<std::string, std::string> rows[7] = {
            {"Profile Theme",       themeDisplayName(p.theme)},
            {"Sound Effects",       sound_.isMuted() ? "Muted (OFF)" : "Enabled (ON)"},
            {"Background Music",    sound_.isMusicMuted() ? "Muted (OFF)" : "Enabled (ON)"},
            {"Auto-Zoom Big Mazes", save_.settings.autoZoomLarge ? "ON (18x18+)" : "OFF"},
            {"Analog Sensitivity",  SENS[std::clamp(save_.settings.analogSensitivity, 0, 2)]},
            {"Default Wall Style",  wallStyleLabel(save_.settings.defaultWallStyle)},
            {"Reset Profile Data",  resetConfirmArm_ ? "PRESS CROSS TO CONFIRM!" : "Clear Stars & Stats"}
        };

        for (int i = 0; i < 7; ++i) {
            int y = 41 + i * 27;
            bool sel = (i == settingsCursor_);
            bool danger = (i == 6);
            SDL_Color fill = sel ? (danger ? SDL_Color{214, 48, 49, 235} : pal.accent) : pal.mazeFloor;
            gfx_.drawGlassCard(22 + ox, y, 436, 23, 8, fill, sel ? SDL_Color{255, 255, 255, 235} : pal.cardBorder, sel,
                               danger ? SDL_Color{255, 118, 117, 255} : pal.accent, sel ? nowMs : 0);
            gfx_.drawText(34 + ox, y + 5, rows[i].first, FontSize::Body,
                          sel ? (danger ? SDL_Color{255, 255, 255, 255} : pal.textOnAccent) : pal.textPrimary, false);
            gfx_.drawTextRight(446 + ox, y + 5, rows[i].second, FontSize::Body,
                               sel ? (danger ? SDL_Color{255, 234, 167, 255} : pal.textOnAccent) : pal.accent, false);
        }

        gfx_.drawHintBar(244, {{PsBtn::Cross, "Change"}, {PsBtn::Circle, "Save & Back"}}, pal);
    }

    void renderPauseOverlay(uint32_t nowMs) {
        ThemePalette pal = UiGfx::paletteFor(save_.active().theme, activeCfg_.isStory ? activeCfg_.storyWorld : 0);
        gfx_.drawFadeOverlay(165);

        gfx_.drawGlassCard(116, 26, 248, 220, 16, pal.cardFill, pal.accent, true, pal.accent, nowMs);
        gfx_.drawTextCentered(240, 35, "Paused", FontSize::Title, pal.accent, !pal.isLight);

        const std::string items[6] = {
            "Resume", "Restart Maze",
            std::string("Theme: ") + themeDisplayName(save_.active().theme),
            std::string("Sound: ") + (sound_.isMuted() ? "OFF" : "ON"),
            std::string("Music: ") + (sound_.isMusicMuted() ? "OFF" : "ON"),
            "Exit to Menu"
        };
        for (int i = 0; i < 6; ++i) {
            gfx_.drawPill(144, 68 + i * 27, 192, 23, items[i], i == pauseCursor_, pal, FontSize::Body, i == pauseCursor_ ? nowMs : 0);
        }
    }

    void renderVictoryOverlay(uint32_t nowMs) {
        ThemePalette pal = UiGfx::paletteFor(save_.active().theme, activeCfg_.isStory ? activeCfg_.storyWorld : 0);
        gfx_.drawFadeOverlay(165);

        for (const auto& cp : confetti_) {
            SDL_Rect cr{static_cast<int>(cp.x), static_cast<int>(cp.y), cp.size, cp.size};
            SDL_SetRenderDrawColor(sdlRenderer_, cp.col.r, cp.col.g, cp.col.b, 235);
            SDL_RenderFillRect(sdlRenderer_, &cr);
        }

        gfx_.drawGlassCard(68, 12, 344, 248, 16, pal.cardFill, pal.starGold, true, pal.starGold, nowMs);
        gfx_.drawTextCentered(240, 20, victory_.stars == 3 ? "Master Solve!" : "Maze Cleared!",
                              FontSize::Title, pal.starGold, !pal.isLight);

        for (int s = 0; s < 3; ++s) {
            int sz = (s == 1) ? 38 : 32;
            int sx = 192 + s * 48, sy = (s == 1) ? 62 : 66;
            if (s < victory_.stars) gfx_.drawGlow(static_cast<float>(sx), static_cast<float>(sy), 22.0f, pal.starGold, true);
            gfx_.drawSprite(s < victory_.stars ? gfx_.starOnTex() : gfx_.starOffTex(), sx, sy, sz);
        }

        char line1[80];
        std::snprintf(line1, sizeof(line1), "Moves: %d (Ideal %d)  |  %dth Pct  |  %.1fs",
                      victory_.moves, victory_.idealSteps, victory_.percentile, victory_.elapsedSec);
        gfx_.drawTextCentered(240, 88, line1, FontSize::Small, pal.textPrimary, !pal.isLight);

        if (!victory_.worldUnlockBanner.empty()) {
            gfx_.drawGlassCard(84, 104, 312, 20, 8, pal.cardSelected, pal.accent, true, pal.accent, nowMs);
            std::string ub = victory_.worldUnlockBanner;
            if (ub.size() > 45) ub = ub.substr(0, 43) + "..";
            gfx_.drawTextCentered(240, 108, ub, FontSize::Small, pal.accent, false);
        }
        if (!victory_.newMedals.empty()) {
            int my = victory_.worldUnlockBanner.empty() ? 108 : 126;
            std::string mText = "Medal Unlocked: " + victory_.newMedals[0];
            if (victory_.newMedals.size() > 1) mText += " (+" + std::to_string(victory_.newMedals.size() - 1) + " more!)";
            gfx_.drawGlassCard(84, my, 312, 19, 8, pal.cardSelected, pal.starGold, true, pal.starGold, nowMs);
            gfx_.drawSprite(gfx_.medalTex(), 96, my + 9, 15);
            gfx_.drawTextCentered(246, my + 4, mText, FontSize::Small, pal.starGold, false);
        }

        int maxLv = activeCfg_.isStory ? campaign::getWorldLevelCount(activeCfg_.storyWorld) : 0;
        std::string nextLabel = activeCfg_.isStory
            ? (activeCfg_.storyLevel < maxLv ? "Next Stage" : "World Complete! -> Map")
            : "Next Random Maze";
        const std::string items[3] = { nextLabel, "Play Again", "Back to Menu" };
        for (int i = 0; i < 3; ++i) {
            gfx_.drawPill(126, 150 + i * 32, 228, 25, items[i], i == victoryCursor_, pal, FontSize::Body, i == victoryCursor_ ? nowMs : 0);
        }
    }

    void renderGameOverOverlay(uint32_t nowMs) {
        ThemePalette pal = UiGfx::paletteFor(save_.active().theme);
        gfx_.drawFadeOverlay(185, {24, 6, 10, 255});

        SDL_Color red{255, 92, 92, 255};
        gfx_.drawGlassCard(96, 52, 288, 168, 16, pal.cardFill, red, true, red, nowMs);
        gfx_.drawGlow(240.0f, 82.0f, 24.0f, red, true);
        gfx_.drawSprite(gfx_.snakeTex(), 240, 82, 34);
        gfx_.drawTextCentered(240, 104, "Game Over!", FontSize::Title, red, !pal.isLight);
        gfx_.drawTextCentered(240, 128, gameOverReason_, FontSize::Body, pal.textPrimary, !pal.isLight);

        gfx_.drawPill(140, 152, 200, 24, "Try Again", gameOverCursor_ == 0, pal, FontSize::Body, gameOverCursor_ == 0 ? nowMs : 0);
        gfx_.drawPill(140, 182, 200, 24, "Back to Menu", gameOverCursor_ == 1, pal, FontSize::Body, gameOverCursor_ == 1 ? nowMs : 0);
    }

    SDL_Window* window_ = nullptr;
    SDL_Renderer* sdlRenderer_ = nullptr;
    SDL_Joystick* joy_ = nullptr;
    UiGfx gfx_;
    MazeRenderer renderer_;
    SoundEngine sound_;
    SaveData save_;

    Screen screen_ = Screen::ProfileSelect;
    bool running_ = true;
    InputState input_;

    // Fluid PSP screen transition & tactile juice
    float transProgress_ = 1.0f;
    int transDir_ = 1;
    float shakeAmt_ = 0.0f;
    std::vector<SparkParticle> sparks_;

    int profileCursor_ = 0;
    int editingProfileIdx_ = -1;
    PlayerProfile editDraft_;
    int editSection_ = 0, oskRow_ = 0, oskCol_ = 0;

    int hubCursor_ = 0;
    int mapWorldCursor_ = 1;
    float mapScrollTarget_ = 0.0f, mapScrollCur_ = 0.0f;
    int selectedWorld_ = 1;
    int levelCursor_ = 0, levelScrollRow_ = 0;

    int customCursor_ = 0, customScroll_ = 0;
    int achFilter_ = 0, achCursor_ = 0, achScroll_ = 0;
    AchievementReport achCache_;
    int statsTab_ = 0, statsCursor_ = 0, statsScroll_ = 0;
    int settingsCursor_ = 0;
    bool resetConfirmArm_ = false;

    std::string toastText_;
    uint32_t toastExpireMs_ = 0;

    MazeConfig customCfg_;
    MazeConfig activeCfg_;
    Grid grid_;
    LiveMechanics live_;

    int playerCell_ = 0, prevPlayerCell_ = -1;
    float visualX_ = 0.0f, visualY_ = 0.0f;
    std::vector<int> trail_;
    int moves_ = 0, resetsThisRun_ = 0;
    float elapsedSec_ = 0.0f;
    int itemsCollected_ = 0, nextOrderItem_ = 1;
    bool goalUnlocked_ = true, won_ = false, followZoom_ = false;
    BumpFlash bumpFlash_;

    int pauseCursor_ = 0, victoryCursor_ = 0, gameOverCursor_ = 0;
    float prevDangerLevel_ = 0.0f;
    uint32_t lastSnakeHissMs_ = 0, lastMouseSqueakMs_ = 0;
    VictoryResult victory_;
    std::string gameOverReason_;
    std::vector<ConfettiParticle> confetti_;

    // Hidden Dev Mode & automated PPSSPP visual test state
    bool devMode_ = false;
    std::vector<std::string> autoTestQueue_;
    int autoTestIdx_ = 0;
    int autoTestWaitFrames_ = 0;
};

} // namespace

int main(int argc, char* argv[]) {
    (void)argc; (void)argv;
    MazeApp app;
    if (!app.init()) return 1;
    app.run();
    app.shutdown();
    return 0;
}
