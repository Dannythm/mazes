#include "generator.hpp"
#include <algorithm>
#include <cmath>
#include <vector>

namespace {

// Geometric opposing-edge finder: works natively on Square, Rect, Hexagon, Circle (CW<->CCW, In<->Out) & Star!
// Returns the edge index on cell `id` directly opposite `edgeIdx` (dot <= -0.72), or -1 if none.
int findOppositeEdge(const Grid& grid, int id, int edgeIdx) {
    const Cell& c = grid.at(id);
    int nE = static_cast<int>(c.edges.size());
    if (edgeIdx < 0 || edgeIdx >= nE) return -1;
    // Polar transition / split rings (5 edges or mismatched inward/outward sector counts) shouldn't host bridges
    bool isPolar = (grid.builtMesh == MazeMesh::Radial) ||
                   (grid.builtMesh == MazeMesh::Auto && (grid.builtShape == MazeShape::Circle || grid.builtShape == MazeShape::Star));
    if (isPolar) {
        if (nE != 4 || c.row < 2) return -1;
        for (int k = 0; k < nE; ++k) {
            int nb = c.edges[k].neighbor;
            if (nb < 0 || grid.at(nb).numSectors != c.numSectors) return -1;
        }
    }

    auto edgeDir = [&](int idx, float& dx, float& dy) -> bool {
        const CellEdge& e = c.edges[idx];
        if (e.neighbor >= 0) {
            dx = grid.at(e.neighbor).cx - c.cx;
            dy = grid.at(e.neighbor).cy - c.cy;
        } else {
            Vec2 m = e.midpoint();
            dx = m.x - c.cx;
            dy = m.y - c.cy;
        }
        float len = std::hypot(dx, dy);
        if (len < 1e-5f) return false;
        dx /= len; dy /= len;
        return true;
    };

    float ax = 0.0f, ay = 0.0f;
    if (!edgeDir(edgeIdx, ax, ay)) return -1;

    int bestOpp = -1;
    float bestDot = -0.72f;
    for (int j = 0; j < nE; ++j) {
        if (j == edgeIdx) continue;
        float bx = 0.0f, by = 0.0f;
        if (!edgeDir(j, bx, by)) continue;
        float dot = ax * bx + ay * by;
        if (dot < bestDot) {
            bestDot = dot;
            bestOpp = j;
        }
    }
    return bestOpp;
}

// Check if cell `mid` is a clean straight corridor (exactly 2 open opposing edges) suitable for an Overpass!
bool findStraightOpenPair(const Grid& grid, int mid, int& outOverA, int& outOverB) {
    const Cell& m = grid.at(mid);
    if (m.isOver || m.isUnder || m.edges.size() < 4) return false;
    int openIdx[16];
    int openCnt = 0;
    for (int i = 0; i < static_cast<int>(m.edges.size()) && openCnt < 16; ++i) {
        if (!m.edges[i].wall && m.edges[i].neighbor >= 0) openIdx[openCnt++] = i;
    }
    if (openCnt != 2) return false;
    if (findOppositeEdge(grid, mid, openIdx[0]) != openIdx[1]) return false;
    outOverA = openIdx[0];
    outOverB = openIdx[1];
    return true;
}

} // namespace

int MazeGenerator::carveGrowingTree(Grid& grid, SeededRandom& rng, MazeStyle style, int challenge, bool weave) {
    int n = grid.count();
    if (n <= 1) return 0;

    double newestProb = 0.55;
    if (style == MazeStyle::Winding)      newestProb = 0.88;
    else if (style == MazeStyle::Branchy) newestProb = 0.22;
    if (challenge >= 60 && style == MazeStyle::Balanced) newestProb = 0.42;

    int maxLiveBridges = weave ? std::clamp(n / 16 + challenge / 25, 3, 22) : 0;
    int liveBridges = 0;

    std::vector<int> active;
    active.reserve(n);
    int start = rng.nextInt(0, n);
    grid.at(start).visited = true;
    active.push_back(start);

    struct WeaveOpt { int mid, oA, oB, uA, uB, farId; };

    while (!active.empty()) {
        int pickIdx = static_cast<int>(active.size()) - 1;
        if (rng.nextFloat() > newestProb) {
            pickIdx = rng.nextInt(0, static_cast<int>(active.size()));
        }
        int curId = active[pickIdx];
        const Cell& cur = grid.at(curId);

        // Never branch sideways off an existing overpass bridge cell (keeps strict degree-2 crossings!)
        if (cur.isOver || cur.isUnder) {
            active[pickIdx] = active.back();
            active.pop_back();
            continue;
        }

        int unvisitedEdges[16];
        int unvisitedCount = 0;
        WeaveOpt weaveOpts[8];
        int weaveCount = 0;

        for (int i = 0; i < static_cast<int>(cur.edges.size()); ++i) {
            int nb = cur.edges[i].neighbor;
            if (nb < 0) continue;
            const Cell& nbCell = grid.at(nb);
            if (!nbCell.visited) {
                if (unvisitedCount < 16) unvisitedEdges[unvisitedCount++] = i;
            } else if (weave && liveBridges < maxLiveBridges && weaveCount < 8 && cur.edges[i].wall) {
                // Live Weave: dive underneath an already-carved straight corridor into an unvisited far cell!
                int oA = -1, oB = -1;
                if (findStraightOpenPair(grid, nb, oA, oB)) {
                    int entryEdge = grid.findEdgeTo(nb, curId);
                    int exitEdge = findOppositeEdge(grid, nb, entryEdge);
                    if (entryEdge >= 0 && exitEdge >= 0 &&
                        entryEdge != oA && entryEdge != oB &&
                        exitEdge != oA && exitEdge != oB &&
                        nbCell.edges[entryEdge].wall && nbCell.edges[exitEdge].wall) {
                        int farId = nbCell.edges[exitEdge].neighbor;
                        if (farId >= 0 && !grid.at(farId).visited && !grid.at(farId).isOver && !grid.at(farId).isUnder) {
                            weaveOpts[weaveCount++] = {nb, oA, oB, entryEdge, exitEdge, farId};
                        }
                    }
                }
            }
        }

        // Strongly favor live Weave crossings (scales with Challenge!) so the solution weaves over & under!
        if (weaveCount > 0 && (unvisitedCount == 0 || rng.nextFloat() < (0.45 + 0.35 * (challenge / 100.0)))) {
            const WeaveOpt& w = weaveOpts[rng.nextInt(0, weaveCount)];
            if (grid.createWeaveCrossing(w.mid, w.oA, w.oB, w.uA, w.uB)) {
                grid.at(w.farId).visited = true;
                active.push_back(w.farId);
                ++liveBridges;
                continue;
            }
        }

        if (unvisitedCount > 0) {
            int eIdx = unvisitedEdges[rng.nextInt(0, unvisitedCount)];
            int nb = cur.edges[eIdx].neighbor;
            grid.setWall(curId, eIdx, false);
            grid.at(nb).visited = true;
            active.push_back(nb);
        } else {
            active[pickIdx] = active.back();
            active.pop_back();
        }
    }

    // Safety sweep: ensure 100% connectivity if any perimeter cell was stranded behind a bridge wall
    if (weave) {
        for (int i = 0; i < n; ++i) {
            if (grid.at(i).visited || grid.at(i).isOver || grid.at(i).isUnder) continue;
            for (int e = 0; e < static_cast<int>(grid.at(i).edges.size()); ++e) {
                int nb = grid.at(i).edges[e].neighbor;
                if (nb >= 0 && grid.at(nb).visited && !grid.at(nb).isOver && !grid.at(nb).isUnder) {
                    grid.setWall(i, e, false);
                    grid.at(i).visited = true;
                    break;
                }
            }
        }
    }
    return liveBridges;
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
            int valid[16];
            int validCount = 0;
            for (int i = 0; i < static_cast<int>(edges.size()) && validCount < 16; ++i) {
                if (edges[i].neighbor >= 0) valid[validCount++] = i;
            }
            if (validCount == 0) break;
            int eIdx = valid[rng.nextInt(0, validCount)];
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
        if (grid.at(i).isOver || grid.at(i).isUnder) continue;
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
    for (int attempt = 0; attempt < 24 && added < extraRoutes; ++attempt) {
        int id = rng.nextInt(0, grid.count());
        if (grid.at(id).isOver || grid.at(id).isUnder) continue;
        const auto& edges = grid.at(id).edges;
        if (edges.empty()) continue;
        int eIdx = rng.nextInt(0, static_cast<int>(edges.size()));
        if (!edges[eIdx].wall || edges[eIdx].neighbor < 0) continue;
        int nb = edges[eIdx].neighbor;
        if (grid.at(nb).isOver || grid.at(nb).isUnder) continue;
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
    // Post-pass top-up using TRUE non-crossing Over/Under topology (only adds if live carving placed too few!)
    int baseN = grid.count();
    int maxBridges = std::clamp(2 + baseN / 36 + challenge / 30, 2, 12);
    std::vector<int> order(baseN);
    for (int i = 0; i < baseN; ++i) order[i] = i;
    for (int i = baseN - 1; i > 0; --i) std::swap(order[i], order[rng.nextInt(0, i + 1)]);

    int placed = 0;
    for (int id : order) {
        if (placed >= maxBridges) break;
        if (id == grid.startId || id == grid.goalId) continue;
        int oA = -1, oB = -1;
        if (!findStraightOpenPair(grid, id, oA, oB)) continue;

        const Cell& c = grid.at(id);
        int nE = static_cast<int>(c.edges.size());
        int uA = -1, uB = -1;
        for (int k = 0; k < nE; ++k) {
            if (k == oA || k == oB || !c.edges[k].wall || c.edges[k].neighbor < 0) continue;
            int opp = findOppositeEdge(grid, id, k);
            if (opp > k && opp != oA && opp != oB && c.edges[opp].wall && c.edges[opp].neighbor >= 0) {
                uA = k; uB = opp;
                break;
            }
        }
        if (uA >= 0 && uB >= 0) {
            if (grid.createWeaveCrossing(id, oA, oB, uA, uB)) {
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
        if (i == grid.startId || i == grid.goalId || grid.at(i).isOver || grid.at(i).isUnder) continue;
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
    bool useWeave = cfg.weave && !cfg.sliding;
    int candidates = (useWeave || (cfg.challenge >= 65 && cfg.size <= 22)) ? 3 : ((cfg.challenge >= 35 && cfg.size <= 26) ? 2 : 1);
    Grid bestGrid;
    double bestScore = -1e9;

    for (int c = 0; c < candidates; ++c) {
        SeededRandom rng(c == 0 ? cfg.seed : (cfg.seed + "_c" + std::to_string(c)));
        Grid g;
        g.buildGeometry(cfg.shape, cfg.mesh, cfg.size);

        int liveBridges = 0;
        if (useWeave) {
            liveBridges = carveGrowingTree(g, rng, cfg.style, cfg.challenge, true);
            if (liveBridges < 2) {
                applyWeaveBridges(g, rng, cfg.challenge);
            }
        } else if (cfg.challenge >= 70 && cfg.style != MazeStyle::Winding && g.count() <= 260) {
            carveWilsons(g, rng);
        } else {
            carveGrowingTree(g, rng, cfg.style, cfg.challenge, false);
        }

        g.randomizeStartAndGoal(rng, cfg.challenge);
        double score = evaluateCognitiveDifficulty(g, cfg.challenge);
        if (useWeave) score += liveBridges * 3.5;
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

    placeCollectibles(grid, postRng, cfg);

    // Defensive final connectivity safeguard: guarantees 100% reachability across all cells
    if (grid.count() > 1) {
        for (int guard = 0; guard < 48; ++guard) {
            auto d = grid.bfsDistances(grid.startId);
            bool anyMissing = false;
            bool bridged = false;
            for (int i = 0; i < grid.count(); ++i) {
                if (d[i] >= 0) continue;
                anyMissing = true;
                if (grid.at(i).isOver || grid.at(i).isUnder) continue;
                for (int e = 0; e < static_cast<int>(grid.at(i).edges.size()); ++e) {
                    int nb = grid.at(i).edges[e].neighbor;
                    if (nb >= 0 && d[nb] >= 0 && !grid.at(nb).isOver && !grid.at(nb).isUnder) {
                        grid.setWall(i, e, false);
                        bridged = true;
                        break;
                    }
                }
                if (bridged) break;
            }
            if (!anyMissing || !bridged) break;
        }
    }

    grid.idealSteps = computeIdealStepsWithItems(grid, cfg);
}
