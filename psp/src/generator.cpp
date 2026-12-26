#include "generator.hpp"
#include <algorithm>
#include <cmath>
#include <vector>

void MazeGenerator::carveGrowingTree(Grid& grid, SeededRandom& rng, MazeStyle style, int challenge) {
    int n = grid.count();
    if (n <= 1) return;

    double newestProb = 0.55;
    if (style == MazeStyle::Winding)      newestProb = 0.88;
    else if (style == MazeStyle::Branchy) newestProb = 0.22;
    if (challenge >= 60 && style == MazeStyle::Balanced) newestProb = 0.42;

    std::vector<int> active;
    active.reserve(n);
    int start = rng.nextInt(0, n);
    grid.at(start).visited = true;
    active.push_back(start);

    while (!active.empty()) {
        int pickIdx = static_cast<int>(active.size()) - 1;
        if (rng.nextFloat() > newestProb) {
            pickIdx = rng.nextInt(0, static_cast<int>(active.size()));
        }
        int curId = active[pickIdx];
        const Cell& cur = grid.at(curId);

        std::vector<int> unvisitedEdges;
        for (int i = 0; i < static_cast<int>(cur.edges.size()); ++i) {
            int nb = cur.edges[i].neighbor;
            if (nb >= 0 && !grid.at(nb).visited) unvisitedEdges.push_back(i);
        }

        if (!unvisitedEdges.empty()) {
            int eIdx = unvisitedEdges[rng.nextInt(0, static_cast<int>(unvisitedEdges.size()))];
            int nb = cur.edges[eIdx].neighbor;
            grid.setWall(curId, eIdx, false);
            grid.at(nb).visited = true;
            active.push_back(nb);
        } else {
            active[pickIdx] = active.back();
            active.pop_back();
        }
    }
}

void MazeGenerator::carveWilsons(Grid& grid, SeededRandom& rng) {
    int n = grid.count();
    if (n <= 1) return;

    std::vector<bool> inTree(n, false);
    int root = rng.nextInt(0, n);
    inTree[root] = true;
    int remaining = n - 1;
    std::vector<int> nextEdge(n, -1);

    for (int start = 0; start < n && remaining > 0; ++start) {
        if (inTree[start]) continue;
        int cur = start;
        int guard = 0;
        while (!inTree[cur] && guard < n * 25) {
            ++guard;
            const auto& edges = grid.at(cur).edges;
            std::vector<int> valid;
            for (int i = 0; i < static_cast<int>(edges.size()); ++i) {
                if (edges[i].neighbor >= 0) valid.push_back(i);
            }
            if (valid.empty()) break;
            int eIdx = valid[rng.nextInt(0, static_cast<int>(valid.size()))];
            nextEdge[cur] = eIdx;
            cur = edges[eIdx].neighbor;
        }
        cur = start;
        while (!inTree[cur] && nextEdge[cur] >= 0) {
            inTree[cur] = true;
            --remaining;
            int eIdx = nextEdge[cur];
            int nb = grid.at(cur).edges[eIdx].neighbor;
            grid.setWall(cur, eIdx, false);
            cur = nb;
        }
    }
}

double MazeGenerator::evaluateCognitiveDifficulty(const Grid& grid, int challenge) {
    auto path = grid.shortestPath(grid.startId, grid.goalId);
    if (path.size() < 2) return 0.0;

    int turns = 0, forks = 0;
    float prevDx = 0.0f, prevDy = 0.0f;
    bool approachedGoalEarly = false;
    const Cell& goal = grid.at(grid.goalId);
    int halfPath = static_cast<int>(path.size()) / 2;

    for (size_t i = 0; i < path.size(); ++i) {
        const Cell& c = grid.at(path[i]);
        int openDeg = 0;
        for (const auto& e : c.edges) if (!e.wall && e.neighbor >= 0) ++openDeg;
        if (openDeg >= 3) ++forks;

        if (i > 0) {
            const Cell& p = grid.at(path[i - 1]);
            float dx = c.cx - p.cx, dy = c.cy - p.cy;
            float len = std::hypot(dx, dy);
            if (len > 1e-4f) {
                dx /= len; dy /= len;
                if (i > 1 && (dx * prevDx + dy * prevDy) < 0.72f) ++turns;
                prevDx = dx; prevDy = dy;
            }
        }
        if (static_cast<int>(i) < halfPath && static_cast<int>(i) > 2) {
            float gd = std::hypot(c.cx - goal.cx, c.cy - goal.cy);
            if (gd <= grid.avgCellSpan * 2.5f && (path.size() - i) >= 8) approachedGoalEarly = true;
        }
    }

    double score = static_cast<double>(path.size()) * 1.15
                 + static_cast<double>(forks) * 2.4
                 + static_cast<double>(turns) * 0.65;
    if (approachedGoalEarly && challenge >= 50) score *= 1.25;
    return score;
}

void MazeGenerator::applyTrapLoops(Grid& grid, SeededRandom& rng, int challenge) {
    double braidFrac = 0.14 + 0.34 * (static_cast<double>(challenge) / 100.0);
    std::vector<int> deadEnds;
    for (int i = 0; i < grid.count(); ++i) {
        int deg = 0;
        for (const auto& e : grid.at(i).edges) if (!e.wall && e.neighbor >= 0) ++deg;
        if (deg == 1) deadEnds.push_back(i);
    }
    for (int i = static_cast<int>(deadEnds.size()) - 1; i > 0; --i) {
        std::swap(deadEnds[i], deadEnds[rng.nextInt(0, i + 1)]);
    }
    int target = std::max(1, static_cast<int>(deadEnds.size() * braidFrac));
    int opened = 0;
    for (int id : deadEnds) {
        if (opened >= target) break;
        const auto& edges = grid.at(id).edges;
        std::vector<int> closed;
        for (int e = 0; e < static_cast<int>(edges.size()); ++e) {
            if (edges[e].wall && edges[e].neighbor >= 0) closed.push_back(e);
        }
        if (!closed.empty()) {
            grid.setWall(id, closed[rng.nextInt(0, static_cast<int>(closed.size()))], false);
            ++opened;
        }
    }
}

void MazeGenerator::applyDeceptiveMultiPaths(Grid& grid, SeededRandom& rng, int challenge) {
    if (challenge <= 55 || grid.count() < 80) return;
    int baseLen = grid.optimalSteps(grid.startId, grid.goalId);
    if (baseLen < 12) return;

    int extraRoutes = std::min(3, 1 + grid.count() / 220);
    int added = 0;
    for (int attempt = 0; attempt < 55 && added < extraRoutes; ++attempt) {
        int id = rng.nextInt(0, grid.count());
        const auto& edges = grid.at(id).edges;
        if (edges.empty()) continue;
        int eIdx = rng.nextInt(0, static_cast<int>(edges.size()));
        if (!edges[eIdx].wall || edges[eIdx].neighbor < 0) continue;
        int nb = edges[eIdx].neighbor;
        if (grid.optimalSteps(id, nb) < 8) continue;

        grid.setWall(id, eIdx, false);
        int newLen = grid.optimalSteps(grid.startId, grid.goalId);
        if (newLen < static_cast<int>(baseLen * 0.85)) {
            grid.setWall(id, eIdx, true);
        } else {
            ++added;
        }
    }
}

void MazeGenerator::applyWeaveBridges(Grid& grid, SeededRandom& rng, int challenge) {
    // Turn interior straight-corridor cells that have opposing walled neighbors into 3D Over/Under bridges!
    int maxBridges = std::clamp(2 + grid.count() / 28 + challenge / 25, 2, 18);
    std::vector<int> order(grid.count());
    for (int i = 0; i < grid.count(); ++i) order[i] = i;
    for (int i = grid.count() - 1; i > 0; --i) std::swap(order[i], order[rng.nextInt(0, i + 1)]);

    int placed = 0;
    for (int id : order) {
        if (placed >= maxBridges) break;
        if (id == grid.startId || id == grid.goalId) continue;
        Cell& c = grid.at(id);
        if (c.isBridge || c.edges.size() < 4) continue;

        // Avoid adjacent bridges
        bool adjBridge = false;
        for (const auto& e : c.edges) {
            if (e.neighbor >= 0 && grid.at(e.neighbor).isBridge) { adjBridge = true; break; }
        }
        if (adjBridge) continue;

        // Find two open opposite edges (the OVER bridge) and two closed opposite edges (the UNDER tunnel)
        int nE = static_cast<int>(c.edges.size());
        if (nE == 4 || nE == 6) {
            int half = nE / 2;
            int openPair = -1;
            int closedPair = -1;
            for (int k = 0; k < half; ++k) {
                const auto& e1 = c.edges[k];
                const auto& e2 = c.edges[k + half];
                if (e1.neighbor < 0 || e2.neighbor < 0) continue;
                if (!e1.wall && !e2.wall && openPair < 0) openPair = k;
                if (e1.wall && e2.wall && closedPair < 0) closedPair = k;
            }
            if (openPair >= 0 && closedPair >= 0) {
                int oA = c.edges[openPair].neighbor;
                int oB = c.edges[openPair + half].neighbor;
                int uA = c.edges[closedPair].neighbor;
                int uB = c.edges[closedPair + half].neighbor;
                // Open the under-tunnel edges so the player can cross underneath!
                grid.setWall(id, closedPair, false);
                grid.setWall(id, closedPair + half, false);
                c.isBridge = true;
                c.overA = oA; c.overB = oB;
                c.underA = uA; c.underB = uB;
                ++placed;
            }
        }
    }
}

void MazeGenerator::placeCollectibles(Grid& grid, SeededRandom& rng, const MazeConfig& cfg) {
    grid.totalItems = 0;
    if (!cfg.collectibles || cfg.collectibleCount <= 0) return;

    auto dStart = grid.bfsDistances(grid.startId);
    auto dGoal  = grid.bfsDistances(grid.goalId);
    std::vector<int> candidates;
    for (int i = 0; i < grid.count(); ++i) {
        if (i == grid.startId || i == grid.goalId || grid.at(i).isBridge) continue;
        if (dStart[i] > 1 && dGoal[i] > 1) candidates.push_back(i);
    }
    if (candidates.empty()) return;

    int targetCount = std::min(cfg.collectibleCount, static_cast<int>(candidates.size()));
    std::vector<int> picked;
    picked.push_back(candidates[rng.nextInt(0, static_cast<int>(candidates.size()))]);

    while (static_cast<int>(picked.size()) < targetCount) {
        int bestCand = -1;
        double bestMinDist = -1.0;
        for (int cand : candidates) {
            if (std::find(picked.begin(), picked.end(), cand) != picked.end()) continue;
            const Cell& cc = grid.at(cand);
            double md = 1e9;
            for (int p : picked) {
                const Cell& cp = grid.at(p);
                double d = std::hypot(static_cast<double>(cc.cx - cp.cx),
                                      static_cast<double>(cc.cy - cp.cy));
                if (d < md) md = d;
            }
            md += rng.nextFloat() * 0.35 * grid.avgCellSpan;
            if (md > bestMinDist) { bestMinDist = md; bestCand = cand; }
        }
        if (bestCand < 0) break;
        picked.push_back(bestCand);
    }

    for (size_t i = 0; i < picked.size(); ++i) {
        Cell& c = grid.at(picked[i]);
        c.hasItem = true;
        c.origHasItem = true;
        c.itemOrder = (cfg.collectibleOrder == CollectibleOrder::Ordered) ? static_cast<int>(i + 1) : 0;
        c.origItemOrder = c.itemOrder;
    }
    grid.totalItems = static_cast<int>(picked.size());
}

int MazeGenerator::computeIdealStepsWithItems(const Grid& grid, const MazeConfig& cfg) {
    if (!cfg.collectibles || grid.totalItems == 0) {
        return grid.optimalSteps(grid.startId, grid.goalId);
    }
    std::vector<int> items;
    for (int i = 0; i < grid.count(); ++i) if (grid.at(i).hasItem) items.push_back(i);
    if (cfg.collectibleOrder == CollectibleOrder::Ordered) {
        std::sort(items.begin(), items.end(), [&](int a, int b) {
            return grid.at(a).itemOrder < grid.at(b).itemOrder;
        });
        int total = 0, cur = grid.startId;
        for (int it : items) { total += grid.optimalSteps(cur, it); cur = it; }
        total += grid.optimalSteps(cur, grid.goalId);
        return std::max(1, total);
    } else {
        int total = 0, cur = grid.startId;
        std::vector<bool> taken(items.size(), false);
        for (size_t k = 0; k < items.size(); ++k) {
            auto dists = grid.bfsDistances(cur);
            int bestIdx = -1, bestD = 1000000;
            for (size_t i = 0; i < items.size(); ++i) {
                if (!taken[i] && dists[items[i]] >= 0 && dists[items[i]] < bestD) {
                    bestD = dists[items[i]]; bestIdx = static_cast<int>(i);
                }
            }
            if (bestIdx < 0) break;
            taken[bestIdx] = true; total += bestD; cur = items[bestIdx];
        }
        total += grid.optimalSteps(cur, grid.goalId);
        return std::max(1, total);
    }
}

void MazeGenerator::generate(Grid& grid, const MazeConfig& cfg) {
    int candidates = (cfg.challenge >= 65 && cfg.size <= 22) ? 3 : ((cfg.challenge >= 35 && cfg.size <= 26) ? 2 : 1);
    Grid bestGrid;
    double bestScore = -1e9;

    for (int c = 0; c < candidates; ++c) {
        SeededRandom rng(c == 0 ? cfg.seed : (cfg.seed + "_c" + std::to_string(c)));
        Grid g;
        g.buildGeometry(cfg.shape, cfg.mesh, cfg.size);

        if (cfg.challenge >= 70 && cfg.style != MazeStyle::Winding && g.count() <= 420) {
            carveWilsons(g, rng);
        } else {
            carveGrowingTree(g, rng, cfg.style, cfg.challenge);
        }

        g.randomizeStartAndGoal(rng, cfg.challenge);
        double score = evaluateCognitiveDifficulty(g, cfg.challenge);
        if (c == 0 || score > bestScore) {
            bestScore = score;
            bestGrid = std::move(g);
        }
    }

    grid = std::move(bestGrid);

    SeededRandom postRng(cfg.seed + "_post");
    // Cat & Mouse or Snake automatically ensure Trap Loops for fair escape corridors!
    bool needLoops = cfg.loops || cfg.catMouse || cfg.snake;
    if (needLoops) {
        applyTrapLoops(grid, postRng, cfg.challenge);
        applyDeceptiveMultiPaths(grid, postRng, cfg.challenge);
    }
    if (cfg.weave && !cfg.sliding) {
        applyWeaveBridges(grid, postRng, cfg.challenge);
    }

    placeCollectibles(grid, postRng, cfg);
    grid.idealSteps = computeIdealStepsWithItems(grid, cfg);
}
