#pragma once
#include <deque>
#include <string>
#include <vector>
#include "grid.hpp"
#include "maze_config.hpp"

struct LiveEvent {
    bool gameOver = false;
    std::string gameOverReason;
    bool turnstileClicked = false;
    bool wallShifted = false;
    bool mouseMoved = false;
    bool snakeMoved = false;
};

struct SlitherChain {
    int headCell = -1;
    int headEdge = -1;
    std::deque<std::pair<int, int>> segments; // (cellId, edgeIdx)
};

class LiveMechanics {
public:
    static int turnstileBeatPeriod(int challenge) {
        if (challenge >= 80) return 2;
        if (challenge >= 55) return 4;
        if (challenge >= 25) return 6;
        return 8;
    }
    static int shiftingBeatPeriod(int challenge) {
        if (challenge >= 80) return 2;
        if (challenge >= 55) return 3;
        if (challenge >= 25) return 4;
        return 6;
    }

    void init(Grid& grid, const MazeConfig& cfg);
    void onPlayerStep(Grid& grid, const MazeConfig& cfg, int playerCell, LiveEvent& ev);
    void update(float dt, Grid& grid, const MazeConfig& cfg, int playerCell, bool playerMovedOnce, uint32_t beatCount, LiveEvent& ev);

    // Exposed live state for renderer
    float boardAngleRad = 0.0f;
    float swirlPhase = 0.0f;

    // Beat-synced Turnstiles & Shifting countdowns
    std::vector<int> turnstileCells;
    int turnstileBeatsLeft = 0;
    int shiftingBeatsLeft = 0;

    // Cat & Mouse
    bool mouseActive = false;
    int mouseCell = -1;
    float mouseVisX = 0.0f, mouseVisY = 0.0f;

    // Maze Snake
    bool snakeActive = false;
    std::deque<int> snakeBody; // front() = head
    float snakeVisX = 0.0f, snakeVisY = 0.0f;

private:
    void stepTurnstiles(Grid& grid, const MazeConfig& cfg, int playerCell, LiveEvent& ev);
    void stepShiftingWave(Grid& grid, const MazeConfig& cfg, int playerCell);
    void stepSlidingLane(Grid& grid, const MazeConfig& cfg, int playerCell);
    void stepSlitherWalls(Grid& grid, const MazeConfig& cfg, int playerCell);
    void stepMouseAI(Grid& grid, const MazeConfig& cfg, int playerCell);
    void stepSnakeAI(Grid& grid, const MazeConfig& cfg, int playerCell, LiveEvent& ev);

    bool beatInitialized_ = false;
    uint32_t lastBeatCount_ = 0;
    float shiftTimer_ = 0.0f;
    float slideTimer_ = 0.0f;
    float slitherTimer_ = 0.0f;
    float mouseTimer_ = 0.0f;
    float snakeTimer_ = 0.0f;
    int waveCursor_ = 0;
    int slideStep_ = 0;
    int snakeCarveCooldown_ = 0;
    std::vector<SlitherChain> slitherChains_;
    SeededRandom rng_{"live_mech"};
};
