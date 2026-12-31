#include "mechanics.hpp"
#include <algorithm>
#include <cmath>

void LiveMechanics::init(Grid& grid, const MazeConfig& cfg) {
    rng_ = SeededRandom(cfg.seed + "_live");
    boardAngleRad = 0.0f;
    swirlPhase = 0.0f;
    turnstileCells.clear();
    turnstileBeatsLeft = turnstileBeatPeriod(cfg.challenge);
    shiftingBeatsLeft = shiftingBeatPeriod(cfg.challenge);
    beatInitialized_ = false;
    lastBeatCount_ = 0;
    slitherChains_.clear();
    shiftTimer_ = slideTimer_ = slitherTimer_ = mouseTimer_ = snakeTimer_ = 0.0f;
    waveCursor_ = 0;
    slideStep_ = 0;
    snakeCarveCooldown_ = 0;

    // 1. Turnstile Brass Doors (2..6 interior hubs with >=4 edges)
    if (cfg.turnstiles && !cfg.sliding) {
        int want = std::clamp(2 + grid.count() / 45, 2, 6);
        for (int attempt = 0; attempt < 80 && static_cast<int>(turnstileCells.size()) < want; ++attempt) {
            int id = rng_.nextInt(0, grid.count());
            if (id == grid.startId || id == grid.goalId || grid.at(id).isBridge) continue;
            if (grid.at(id).edges.size() < 4) continue;
            if (std::find(turnstileCells.begin(), turnstileCells.end(), id) != turnstileCells.end()) continue;
            // Ensure all edges have valid neighbors
            bool interior = true;
            for (const auto& e : grid.at(id).edges) if (e.neighbor < 0) interior = false;
            if (!interior) continue;
            turnstileCells.push_back(id);
            for (auto& e : grid.at(id).edges) e.isTurnstile = true;
        }
    }

    // 2. Slither Wall Chains
    if (cfg.slitherWalls && !cfg.sliding) {
        int chains = std::clamp(2 + grid.count() / 55, 2, 7);
        for (int k = 0; k < chains; ++k) {
            for (int tries = 0; tries < 25; ++tries) {
                int id = rng_.nextInt(0, grid.count());
                const auto& edges = grid.at(id).edges;
                int pick = -1;
                for (int e = 0; e < static_cast<int>(edges.size()); ++e) {
                    if (edges[e].wall && edges[e].neighbor >= 0) { pick = e; break; }
                }
                if (pick >= 0) {
                    SlitherChain sc;
                    sc.headCell = id;
                    sc.headEdge = pick;
                    sc.segments.push_back({id, pick});
                    slitherChains_.push_back(std::move(sc));
                    break;
                }
            }
        }
    }

    // 3. Cat & Mouse (Goal becomes the fleeing Mouse!)
    mouseActive = cfg.catMouse;
    mouseCell = cfg.catMouse ? grid.goalId : -1;
    if (mouseActive && mouseCell >= 0) {
        mouseVisX = grid.at(mouseCell).cx;
        mouseVisY = grid.at(mouseCell).cy;
    }

    // 4. Maze Snake (spawns far from player, near midpoint/goal)
    snakeActive = cfg.snake;
    snakeBody.clear();
    if (snakeActive && grid.count() > 4) {
        auto dStart = grid.bfsDistances(grid.startId);
        int spawn = grid.goalId;
        int bestD = -1;
        for (int i = 0; i < grid.count(); ++i) {
            if (i == grid.startId || i == grid.goalId) continue;
            if (dStart[i] > bestD) { bestD = dStart[i]; spawn = i; }
        }
        snakeBody.push_back(spawn);
        // Grow initial body (4 segments)
        int cur = spawn;
        for (int s = 0; s < 3; ++s) {
            for (const auto& e : grid.at(cur).edges) {
                if (!e.wall && e.neighbor >= 0 &&
                    std::find(snakeBody.begin(), snakeBody.end(), e.neighbor) == snakeBody.end()) {
                    snakeBody.push_back(e.neighbor);
                    cur = e.neighbor;
                    break;
                }
            }
        }
        snakeVisX = grid.at(snakeBody.front()).cx;
        snakeVisY = grid.at(snakeBody.front()).cy;
    }
}

void LiveMechanics::stepTurnstiles(Grid& grid, const MazeConfig& cfg, int playerCell, LiveEvent& ev) {
    (void)cfg;
    if (turnstileCells.empty()) return;
    for (int tid : turnstileCells) {
        if (tid == playerCell) continue; // Don't crush player inside a door
        Cell& c = grid.at(tid);
        int m = static_cast<int>(c.edges.size());
        if (m < 4) continue;
        std::vector<bool> oldW(m);
        for (int i = 0; i < m; ++i) oldW[i] = c.edges[i].wall;
        // Rotate wall pattern clockwise by 1 edge
        for (int i = 0; i < m; ++i) {
            grid.setWall(tid, i, oldW[(i + m - 1) % m]);
        }
        // Guarantee solvability: if rotating severed player->goal, revert that hub
        int target = mouseActive ? mouseCell : grid.goalId;
        if (!grid.isReachable(playerCell, target)) {
            for (int i = 0; i < m; ++i) grid.setWall(tid, i, oldW[i]);
        }
    }
    ev.turnstileClicked = true;
}

void LiveMechanics::onPlayerStep(Grid& grid, const MazeConfig& cfg, int playerCell, LiveEvent& ev) {
    (void)grid;
    (void)cfg;
    // Immediate collision check with Snake
    if (snakeActive && !snakeBody.empty()) {
        for (int seg : snakeBody) {
            if (seg == playerCell) {
                ev.gameOver = true;
                ev.gameOverReason = "Caught by the Maze Snake!";
                return;
            }
        }
    }
}

void LiveMechanics::update(float dt, Grid& grid, const MazeConfig& cfg,
                           int playerCell, bool playerMovedOnce, uint32_t beatCount, LiveEvent& ev) {
    if (cfg.paintSwirl) {
        swirlPhase += dt * (1.2f + cfg.challenge * 0.012f);
    }
    if (cfg.rotating) {
        float dir = ((cfg.storyLevel % 2 == 0) ? 1.0f : -1.0f);
        float speed = 0.16f + (cfg.challenge / 100.0f) * 0.34f;
        boardAngleRad += dir * speed * dt;
    }

    // Smoothly interpolate Mouse & Snake visual positions
    float lerp = std::min(1.0f, dt * 14.0f);
    if (mouseActive && mouseCell >= 0) {
        mouseVisX += (grid.at(mouseCell).cx - mouseVisX) * lerp;
        mouseVisY += (grid.at(mouseCell).cy - mouseVisY) * lerp;
    }
    if (snakeActive && !snakeBody.empty()) {
        int head = snakeBody.front();
        snakeVisX += (grid.at(head).cx - snakeVisX) * lerp;
        snakeVisY += (grid.at(head).cy - snakeVisY) * lerp;
    }

    // Beat-Synced Clockwork Turnstiles & Shifting Waves (run continuously on the musical beat!)
    if (!beatInitialized_) {
        beatInitialized_ = true;
        lastBeatCount_ = beatCount;
    }
    if (beatCount != lastBeatCount_) {
        lastBeatCount_ = beatCount;

        if (cfg.turnstiles && !turnstileCells.empty()) {
            int tPeriod = turnstileBeatPeriod(cfg.challenge);
            int mod = static_cast<int>(beatCount % static_cast<uint32_t>(tPeriod));
            turnstileBeatsLeft = (mod == 0) ? tPeriod : (tPeriod - mod);
            if (mod == 0) {
                stepTurnstiles(grid, cfg, playerCell, ev);
            }
        }

        if (cfg.shifting) {
            int sPeriod = shiftingBeatPeriod(cfg.challenge);
            int mod = static_cast<int>(beatCount % static_cast<uint32_t>(sPeriod));
            shiftingBeatsLeft = (mod == 0) ? sPeriod : (sPeriod - mod);
            if (mod == 0) {
                stepShiftingWave(grid, cfg, playerCell);
                ev.wallShifted = true;
            }
        }
    }

    if (!playerMovedOnce) return; // Give player a calm moment before chasing AI / slither start!

    // 2. Sliding Lanes
    if (cfg.sliding) {
        float interval = std::max(1.65f, 3.6f - cfg.challenge * 0.018f);
        slideTimer_ += dt;
        if (slideTimer_ >= interval) {
            slideTimer_ = 0.0f;
            stepSlidingLane(grid, cfg, playerCell);
            ev.wallShifted = true;
        }
    }

    // 3. Slither Walls
    if (cfg.slitherWalls && !cfg.sliding) {
        float interval = std::max(0.55f, 1.35f - cfg.challenge * 0.007f);
        slitherTimer_ += dt;
        if (slitherTimer_ >= interval) {
            slitherTimer_ = 0.0f;
            stepSlitherWalls(grid, cfg, playerCell);
        }
    }

    // 4. Cat & Mouse AI
    if (mouseActive) {
        float interval = std::max(0.65f, 1.55f - cfg.challenge * 0.008f);
        mouseTimer_ += dt;
        if (mouseTimer_ >= interval) {
            mouseTimer_ = 0.0f;
            int prevM = mouseCell;
            stepMouseAI(grid, cfg, playerCell);
            if (mouseCell != prevM) ev.mouseMoved = true;
        }
    }

    // 5. Maze Snake AI
    if (snakeActive && !snakeBody.empty()) {
        // Tuned fairly on Nightmare (>85%) so 8x8..26x26 remain thrilling & beatable!
        float interval = (cfg.challenge > 85)
            ? std::max(0.52f, 0.85f - (cfg.challenge - 85) * 0.020f)
            : std::max(0.62f, 1.45f - cfg.challenge * 0.0085f);
        snakeTimer_ += dt;
        if (snakeTimer_ >= interval) {
            snakeTimer_ = 0.0f;
            int prevHead = snakeBody.front();
            stepSnakeAI(grid, cfg, playerCell, ev);
            if (!snakeBody.empty() && snakeBody.front() != prevHead) ev.snakeMoved = true;
        }
    }
}

void LiveMechanics::stepShiftingWave(Grid& grid, const MazeConfig& cfg, int playerCell) {
    int target = mouseActive ? mouseCell : grid.goalId;
    int flips = std::clamp(2 + cfg.challenge / 30, 2, 5);
    int n = grid.count();
    if (n < 4) return;

    for (int f = 0; f < flips; ++f) {
        int id = (waveCursor_ + f * 7) % n;
        const auto& edges = grid.at(id).edges;
        if (edges.empty() || grid.at(id).isBridge) continue;
        int eIdx = rng_.nextInt(0, static_cast<int>(edges.size()));
        if (edges[eIdx].neighbor < 0) continue;

        bool wasWalled = edges[eIdx].wall;
        grid.setWall(id, eIdx, !wasWalled);
        // Never allow shifting to make maze unsolvable!
        if (!wasWalled && !grid.isReachable(playerCell, target)) {
            grid.setWall(id, eIdx, false);
        }
    }
    waveCursor_ = (waveCursor_ + std::max(3, n / 7)) % n;
}

void LiveMechanics::stepSlidingLane(Grid& grid, const MazeConfig& cfg, int playerCell) {
    // Shift interior wall states along an alternating stripe of cells along the slide axis
    int target = mouseActive ? mouseCell : grid.goalId;
    bool horiz = (cfg.slideAxis == SlideAxis::Horiz || cfg.slideAxis == SlideAxis::Hex0 || cfg.slideAxis == SlideAxis::Tri0);
    int laneIdx = (slideStep_ * 2 + 1) % std::max(2, horiz ? grid.logicalRows() : grid.logicalCols());
    ++slideStep_;

    std::vector<int> lane;
    for (int i = 0; i < grid.count(); ++i) {
        const Cell& c = grid.at(i);
        if ((horiz ? c.row : c.col) == laneIdx && !c.isBridge) lane.push_back(i);
    }
    if (lane.size() < 3) return;

    // Snapshot interior walls of lane cells
    std::vector<std::vector<bool>> snap(lane.size());
    for (size_t i = 0; i < lane.size(); ++i) {
        const auto& edges = grid.at(lane[i]).edges;
        snap[i].resize(edges.size());
        for (size_t e = 0; e < edges.size(); ++e) snap[i][e] = edges[e].wall;
    }

    int dir = (laneIdx % 2 == 0) ? 1 : -1;
    int m = static_cast<int>(lane.size());
    for (int i = 0; i < m; ++i) {
        int src = (i - dir + m) % m;
        Cell& dstCell = grid.at(lane[i]);
        for (size_t e = 0; e < dstCell.edges.size() && e < snap[src].size(); ++e) {
            if (dstCell.edges[e].neighbor >= 0) {
                grid.setWall(lane[i], static_cast<int>(e), snap[src][e]);
            }
        }
    }

    // Safety guarantee: ensure player can still reach goal after lane shift!
    if (!grid.isReachable(playerCell, target)) {
        for (int i = 0; i < m; ++i) {
            for (size_t e = 0; e < snap[i].size(); ++e) {
                if (grid.at(lane[i]).edges[e].neighbor >= 0) {
                    grid.setWall(lane[i], static_cast<int>(e), snap[i][e]);
                }
            }
        }
    }
}

void LiveMechanics::stepSlitherWalls(Grid& grid, const MazeConfig& cfg, int playerCell) {
    (void)cfg;
    int target = mouseActive ? mouseCell : grid.goalId;
    for (auto& chain : slitherChains_) {
        if (chain.headCell < 0 || chain.headCell >= grid.count()) continue;
        // Advance wall head to an adjacent open interior edge & release tail edge
        const Cell& hc = grid.at(chain.headCell);
        int nextCell = -1, nextEdge = -1;
        for (const auto& e : hc.edges) {
            if (e.neighbor < 0 || grid.at(e.neighbor).isBridge) continue;
            const Cell& nc = grid.at(e.neighbor);
            for (int k = 0; k < static_cast<int>(nc.edges.size()); ++k) {
                if (!nc.edges[k].wall && nc.edges[k].neighbor >= 0 && nc.edges[k].neighbor != chain.headCell) {
                    nextCell = e.neighbor;
                    nextEdge = k;
                    break;
                }
            }
            if (nextCell >= 0) break;
        }
        if (nextCell >= 0 && nextEdge >= 0) {
            grid.setWall(nextCell, nextEdge, true);
            if (!grid.isReachable(playerCell, target)) {
                grid.setWall(nextCell, nextEdge, false);
            } else {
                chain.headCell = nextCell;
                chain.headEdge = nextEdge;
                chain.segments.push_front({nextCell, nextEdge});
                if (chain.segments.size() > 4) {
                    auto tail = chain.segments.back();
                    chain.segments.pop_back();
                    grid.setWall(tail.first, tail.second, false);
                }
            }
        }
    }
}

void LiveMechanics::stepMouseAI(Grid& grid, const MazeConfig& cfg, int playerCell) {
    (void)cfg;
    if (mouseCell < 0 || mouseCell == playerCell) return;
    auto dPlayer = grid.bfsDistances(playerCell);
    std::vector<int> dSnake;
    if (snakeActive && !snakeBody.empty()) dSnake = grid.bfsDistances(snakeBody.front());

    const Cell& mc = grid.at(mouseCell);
    int bestNb = mouseCell;
    double bestScore = -1e9;

    for (const auto& e : mc.edges) {
        if (e.wall || e.neighbor < 0) continue;
        int nb = e.neighbor;
        if (nb == playerCell) continue;
        int dp = (dPlayer[nb] >= 0) ? dPlayer[nb] : 0;
        int ds = (!dSnake.empty() && dSnake[nb] >= 0) ? dSnake[nb] : 10;

        // Count escape exits (Voronoi loop awareness: avoid dead ends!)
        int exits = 0;
        for (const auto& ne : grid.at(nb).edges) if (!ne.wall && ne.neighbor >= 0) ++exits;

        double score = dp * 1.4 + std::min(ds, 8) * 0.8 + (exits >= 2 ? 2.5 : -2.0) + rng_.nextFloat() * 0.5;
        if (score > bestScore) { bestScore = score; bestNb = nb; }
    }

    mouseCell = bestNb;
    grid.goalId = mouseCell;
}

void LiveMechanics::stepSnakeAI(Grid& grid, const MazeConfig& cfg, int playerCell, LiveEvent& ev) {
    if (snakeBody.empty()) return;
    int head = snakeBody.front();

    // Target selection: at chal > 50% with Cat & Mouse, Snake hunts the Mouse!
    bool huntMouse = (mouseActive && mouseCell >= 0 && cfg.challenge > 50);
    int target = huntMouse ? mouseCell : playerCell;

    int nextCell = -1;
    if (cfg.challenge < 50) {
        // Kids mode (<50%): playful wandering snake
        std::vector<int> open;
        for (const auto& e : grid.at(head).edges) {
            if (!e.wall && e.neighbor >= 0 &&
                std::find(snakeBody.begin(), snakeBody.end(), e.neighbor) == snakeBody.end()) {
                open.push_back(e.neighbor);
            }
        }
        if (!open.empty()) nextCell = open[rng_.nextInt(0, static_cast<int>(open.size()))];
    } else {
        // Solver (50..85%) & Nightmare (>85%): BFS chase!
        auto path = grid.shortestPath(head, target);
        if (path.size() >= 2) {
            nextCell = path[1];
        }
        // Nightmare Wall-Carving (>85%): occasionally carves a wall directly toward target!
        if (cfg.challenge > 85) {
            --snakeCarveCooldown_;
            if (snakeCarveCooldown_ <= 0 && (nextCell < 0 || path.size() > 7)) {
                float dx = grid.at(target).cx - grid.at(head).cx;
                float dy = grid.at(target).cy - grid.at(head).cy;
                int eIdx = grid.bestEdgeInDir(head, dx, dy, false, 0.35f);
                if (eIdx >= 0 && grid.at(head).edges[eIdx].neighbor >= 0) {
                    if (grid.at(head).edges[eIdx].wall) {
                        grid.setWall(head, eIdx, false);
                        snakeCarveCooldown_ = 5;
                    }
                    nextCell = grid.at(head).edges[eIdx].neighbor;
                }
            }
        }
    }

    if (nextCell < 0) return;

    snakeBody.push_front(nextCell);
    int maxLen = std::clamp(4 + cfg.challenge / 25, 4, 7);
    while (static_cast<int>(snakeBody.size()) > maxLen) snakeBody.pop_back();

    // Check loss conditions!
    if (nextCell == playerCell) {
        ev.gameOver = true;
        ev.gameOverReason = "The Maze Snake caught you!";
        return;
    }
    if (huntMouse && nextCell == mouseCell) {
        ev.gameOver = true;
        ev.gameOverReason = "The Snake caught the Mouse first!";
        return;
    }
}
