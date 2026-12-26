#include "grid.hpp"
#include <algorithm>
#include <cmath>
#include <queue>
#include <unordered_map>

namespace {

constexpr float kPi = 3.14159265359f;

// Signed distance / inside check in normalized [-1, 1] x [-1, 1] space
bool pointInMask(MazeShape shape, float nx, float ny) {
    if (shape == MazeShape::Square || shape == MazeShape::Rectangle) {
        return std::fabs(nx) <= 1.001f && std::fabs(ny) <= 1.001f;
    }
    if (shape == MazeShape::Circle) {
        return (nx * nx + ny * ny) <= 0.98f;
    }
    if (shape == MazeShape::Hexagon) {
        // Pointy/flat regular hexagon inside unit radius
        float ax = std::fabs(nx);
        float ay = std::fabs(ny);
        return (ay <= 0.87f) && (ax * 0.866025f + ay * 0.5f <= 0.87f);
    }
    if (shape == MazeShape::Triangle) {
        // Equilateral-ish upright triangle with apex at (0, -0.96), base at y = +0.92
        if (ny < -0.96f || ny > 0.92f) return false;
        float t = (ny + 0.96f) / 1.88f; // 0 at apex, 1 at base
        return std::fabs(nx) <= (t * 0.98f + 0.04f);
    }
    if (shape == MazeShape::Star) {
        // Crisp 5-point star polygon (generous inner radius 0.48 so corridors stay wide & playable!)
        float r = std::hypot(nx, ny);
        if (r < 0.001f) return true;
        float ang = std::atan2(ny, nx) + kPi * 0.5f; // apex straight up
        if (ang < 0.0f) ang += 2.0f * kPi;
        float sector = 2.0f * kPi / 5.0f;
        float local = std::fmod(ang, sector);
        if (local > sector * 0.5f) local = sector - local; // [0 .. pi/5]
        float frac = local / (sector * 0.5f); // 0 = outer tip, 1 = inner valley
        // Straight polygon edge between (r=1.0, ang=0) and (r=0.47, ang=pi/5)
        float rOut = 1.00f;
        float rIn  = 0.47f;
        float halfSec = sector * 0.5f;
        float xA = rOut, yA = 0.0f;
        float xB = rIn * std::cos(halfSec), yB = rIn * std::sin(halfSec);
        float dx = std::cos(local), dy = std::sin(local);
        // Ray-segment intersection radius
        float num = xA * yB - yA * xB;
        float den = dx * (yB - yA) - dy * (xB - xA);
        float maxR = (std::fabs(den) > 1e-5f) ? std::fabs(num / den) : (rOut * (1.0f - frac) + rIn * frac);
        return r <= maxR * 0.98f;
    }
    return true;
}

} // namespace

void Grid::buildGeometry(MazeShape shape, MazeMesh mesh, int size) {
    cells_.clear();
    builtShape = shape;
    builtMesh = mesh;
    size = std::clamp(size, 5, 40);

    MazeMesh effMesh = mesh;
    if (effMesh == MazeMesh::Auto) {
        if (shape == MazeShape::Hexagon)      effMesh = MazeMesh::Hexagon;
        else if (shape == MazeShape::Triangle) effMesh = MazeMesh::Triangle;
        else if (shape == MazeShape::Circle) {
            buildPolarCircle(std::clamp(size / 2 + 2, 4, 15));
            computeBounds();
            return;
        } else if (shape == MazeShape::Star) {
            // Clean uniform square/hex corridors clipped to crisp 5-point star!
            effMesh = MazeMesh::Square;
        } else {
            effMesh = MazeMesh::Square;
        }
    }

    if (effMesh == MazeMesh::Hexagon) {
        buildHexGrid(size, shape);
    } else if (effMesh == MazeMesh::Triangle) {
        buildTriGrid(size, shape);
    } else {
        int rows = size;
        int cols = (shape == MazeShape::Rectangle)
            ? std::clamp(static_cast<int>(std::round(rows * 1.45)), rows + 2, 44)
            : rows;
        if (shape == MazeShape::Star) {
            rows = std::clamp(size + 3, 9, 34);
            cols = rows;
        }
        buildSquareGrid(rows, cols, shape);
    }

    pruneToLargestComponent();
    computeBounds();
}

void Grid::buildSquareGrid(int rows, int cols, MazeShape maskShape) {
    logicalRows_ = rows;
    logicalCols_ = cols;

    std::vector<int> idMap(rows * cols, -1);
    for (int r = 0; r < rows; ++r) {
        for (int c = 0; c < cols; ++c) {
            float nx = ((c + 0.5f) / static_cast<float>(cols)) * 2.0f - 1.0f;
            float ny = ((r + 0.5f) / static_cast<float>(rows)) * 2.0f - 1.0f;
            if (!pointInMask(maskShape, nx, ny)) continue;

            int id = static_cast<int>(cells_.size());
            idMap[r * cols + c] = id;

            Cell cell;
            cell.id = id;
            cell.row = r;
            cell.col = c;
            cell.cx = c + 0.5f;
            cell.cy = r + 0.5f;
            Vec2 tl{static_cast<float>(c),     static_cast<float>(r)};
            Vec2 tr{static_cast<float>(c + 1), static_cast<float>(r)};
            Vec2 br{static_cast<float>(c + 1), static_cast<float>(r + 1)};
            Vec2 bl{static_cast<float>(c),     static_cast<float>(r + 1)};
            cell.poly = {tl, tr, br, bl};
            cells_.push_back(std::move(cell));
        }
    }

    // Wire N, E, S, W edges
    static constexpr int DR[4] = {-1, 0, 1, 0};
    static constexpr int DC[4] = {0, 1, 0, -1};
    for (auto& cell : cells_) {
        cell.edges.reserve(4);
        for (int d = 0; d < 4; ++d) {
            int nr = cell.row + DR[d];
            int nc = cell.col + DC[d];
            int nb = (nr >= 0 && nr < rows && nc >= 0 && nc < cols) ? idMap[nr * cols + nc] : -1;
            CellEdge e;
            e.neighbor = nb;
            e.p1 = cell.poly[d];
            e.p2 = cell.poly[(d + 1) & 3];
            e.wall = true;
            e.isOuter = (nb < 0);
            cell.edges.push_back(e);
        }
    }
    avgCellSpan = 1.0f;
}

void Grid::buildHexGrid(int size, MazeShape maskShape) {
    // Pointy-top hexagons with unit circumradius R = 1
    const float R = 1.0f;
    const float W = std::sqrt(3.0f) * R;
    const float H = 1.5f * R;

    int rows = std::clamp(size, 6, 26);
    int cols = (maskShape == MazeShape::Rectangle) ? static_cast<int>(std::round(rows * 1.4)) : rows;
    logicalRows_ = rows;
    logicalCols_ = cols;

    float totalW = cols * W + W * 0.5f;
    float totalH = rows * H + R * 0.5f;

    std::vector<int> idMap(rows * cols, -1);
    for (int r = 0; r < rows; ++r) {
        for (int c = 0; c < cols; ++c) {
            float cx = c * W + ((r & 1) ? W * 0.5f : 0.0f) + W * 0.5f;
            float cy = r * H + R;
            float nx = (cx / totalW) * 2.0f - 1.0f;
            float ny = (cy / totalH) * 2.0f - 1.0f;
            if (!pointInMask(maskShape, nx, ny)) continue;

            int id = static_cast<int>(cells_.size());
            idMap[r * cols + c] = id;

            Cell cell;
            cell.id = id;
            cell.row = r;
            cell.col = c;
            cell.cx = cx;
            cell.cy = cy;
            cell.poly.resize(6);
            for (int k = 0; k < 6; ++k) {
                // Vertex 0 at top (-90 deg), going clockwise
                float ang = (-90.0f + k * 60.0f) * (kPi / 180.0f);
                cell.poly[k] = {cx + R * std::cos(ang), cy + R * std::sin(ang)};
            }
            cells_.push_back(std::move(cell));
        }
    }

    // Pointy-top odd-r offset neighbor table aligned with edges k -> (k+1)%6:
    // k=0: NE, k=1: E, k=2: SE, k=3: SW, k=4: W, k=5: NW
    static constexpr int EVEN_DR[6] = {-1, 0, 1, 1, 0, -1};
    static constexpr int EVEN_DC[6] = { 0, 1, 0,-1,-1, -1};
    static constexpr int ODD_DR[6]  = {-1, 0, 1, 1, 0, -1};
    static constexpr int ODD_DC[6]  = { 1, 1, 1, 0,-1,  0};

    for (auto& cell : cells_) {
        bool odd = (cell.row & 1) != 0;
        cell.edges.reserve(6);
        for (int k = 0; k < 6; ++k) {
            int nr = cell.row + (odd ? ODD_DR[k] : EVEN_DR[k]);
            int nc = cell.col + (odd ? ODD_DC[k] : EVEN_DC[k]);
            int nb = (nr >= 0 && nr < rows && nc >= 0 && nc < cols) ? idMap[nr * cols + nc] : -1;
            CellEdge e;
            e.neighbor = nb;
            e.p1 = cell.poly[k];
            e.p2 = cell.poly[(k + 1) % 6];
            e.wall = true;
            e.isOuter = (nb < 0);
            cell.edges.push_back(e);
        }
    }
    avgCellSpan = W;
}

void Grid::buildTriGrid(int size, MazeShape maskShape) {
    // Equilateral up/down triangle mesh
    int rows = std::clamp(size, 6, 24);
    int cols = rows * 2 - 1;
    if (maskShape == MazeShape::Rectangle) cols = static_cast<int>(cols * 1.35f);
    logicalRows_ = rows;
    logicalCols_ = cols;

    const float side = 1.0f;
    const float halfS = side * 0.5f;
    const float triH = side * 0.8660254f;

    float totalW = (cols + 1) * halfS;
    float totalH = rows * triH;

    std::vector<int> idMap(rows * cols, -1);
    for (int r = 0; r < rows; ++r) {
        for (int c = 0; c < cols; ++c) {
            bool up = ((r + c) % 2 == 0);
            float baseX = (c + 1) * halfS;
            float topY = r * triH;
            float cx = baseX;
            float cy = up ? (topY + triH * 0.666f) : (topY + triH * 0.333f);

            float nx = (cx / totalW) * 2.0f - 1.0f;
            float ny = (cy / totalH) * 2.0f - 1.0f;
            if (!pointInMask(maskShape, nx, ny)) continue;

            int id = static_cast<int>(cells_.size());
            idMap[r * cols + c] = id;

            Cell cell;
            cell.id = id;
            cell.row = r;
            cell.col = c;
            cell.cx = cx;
            cell.cy = cy;
            if (up) {
                // 0: apex, 1: bottom-right, 2: bottom-left
                cell.poly = {{baseX, topY}, {baseX + halfS, topY + triH}, {baseX - halfS, topY + triH}};
            } else {
                // 0: top-left, 1: top-right, 2: bottom-apex
                cell.poly = {{baseX - halfS, topY}, {baseX + halfS, topY}, {baseX, topY + triH}};
            }
            cells_.push_back(std::move(cell));
        }
    }

    for (auto& cell : cells_) {
        bool up = ((cell.row + cell.col) % 2 == 0);
        cell.edges.reserve(3);
        int nbCoords[3][2];
        if (up) {
            // Edge 0 (apex->BR) = right nb (r, c+1)
            // Edge 1 (BR->BL)   = south nb (r+1, c)
            // Edge 2 (BL->apex) = left nb  (r, c-1)
            nbCoords[0][0] = cell.row;     nbCoords[0][1] = cell.col + 1;
            nbCoords[1][0] = cell.row + 1; nbCoords[1][1] = cell.col;
            nbCoords[2][0] = cell.row;     nbCoords[2][1] = cell.col - 1;
        } else {
            // Edge 0 (TL->TR)   = north nb (r-1, c)
            // Edge 1 (TR->bot)  = right nb (r, c+1)
            // Edge 2 (bot->TL)  = left nb  (r, c-1)
            nbCoords[0][0] = cell.row - 1; nbCoords[0][1] = cell.col;
            nbCoords[1][0] = cell.row;     nbCoords[1][1] = cell.col + 1;
            nbCoords[2][0] = cell.row;     nbCoords[2][1] = cell.col - 1;
        }
        for (int k = 0; k < 3; ++k) {
            int nr = nbCoords[k][0], nc = nbCoords[k][1];
            int nb = (nr >= 0 && nr < rows && nc >= 0 && nc < cols) ? idMap[nr * cols + nc] : -1;
            CellEdge e;
            e.neighbor = nb;
            e.p1 = cell.poly[k];
            e.p2 = cell.poly[(k + 1) % 3];
            e.wall = true;
            e.isOuter = (nb < 0);
            cell.edges.push_back(e);
        }
    }
    avgCellSpan = side * 0.85f;
}

void Grid::buildPolarCircle(int rings) {
    rings = std::clamp(rings, 4, 15);
    logicalRows_ = rings;
    logicalCols_ = rings;

    std::vector<int> ringCounts(rings, 1);
    ringCounts[0] = 1;
    for (int r = 1; r < rings; ++r) {
        if (r == 1) {
            ringCounts[r] = 6;
        } else {
            int prev = ringCounts[r - 1];
            float circum = 2.0f * kPi * static_cast<float>(r);
            float cellW = circum / static_cast<float>(prev);
            ringCounts[r] = (cellW >= 1.85f && prev < 48) ? (prev * 2) : prev;
        }
    }

    std::vector<std::vector<int>> ringIds(rings);
    // Center cell (ring 0)
    {
        Cell c;
        c.id = 0; c.row = 0; c.col = 0; c.cx = 0.0f; c.cy = 0.0f;
        for (int k = 0; k < 6; ++k) {
            float a = k * (2.0f * kPi / 6.0f);
            c.poly.push_back({std::cos(a), std::sin(a)});
        }
        cells_.push_back(std::move(c));
        ringIds[0].push_back(0);
    }

    // Outer rings 1..rings-1
    for (int r = 1; r < rings; ++r) {
        int cnt = ringCounts[r];
        float rIn = static_cast<float>(r);
        float rOut = static_cast<float>(r + 1);
        float dTheta = (2.0f * kPi) / static_cast<float>(cnt);
        ringIds[r].resize(cnt);
        for (int s = 0; s < cnt; ++s) {
            int id = static_cast<int>(cells_.size());
            ringIds[r][s] = id;
            float a0 = s * dTheta;
            float a1 = (s + 1) * dTheta;
            float am = 0.5f * (a0 + a1);
            float rm = 0.5f * (rIn + rOut);

            Cell c;
            c.id = id;
            c.row = r;
            c.col = s;
            c.cx = rm * std::cos(am);
            c.cy = rm * std::sin(am);
            c.poly = {
                {rIn * std::cos(a0), rIn * std::sin(a0)},
                {rOut * std::cos(a0), rOut * std::sin(a0)},
                {rOut * std::cos(a1), rOut * std::sin(a1)},
                {rIn * std::cos(a1), rIn * std::sin(a1)}
            };
            cells_.push_back(std::move(c));
        }
    }

    // Wire edges cleanly between center, rings, and adjacent sectors
    // Center <-> ring 1 (6 sectors)
    for (int s = 0; s < ringCounts[1]; ++s) {
        int nb = ringIds[1][s];
        float a0 = s * (2.0f * kPi / 6.0f);
        float a1 = (s + 1) * (2.0f * kPi / 6.0f);
        Vec2 p1{std::cos(a0), std::sin(a0)};
        Vec2 p2{std::cos(a1), std::sin(a1)};
        cells_[0].edges.push_back({nb, p1, p2, true, false, false, false});
        cells_[nb].edges.push_back({0, p1, p2, true, false, false, false});
    }

    for (int r = 1; r < rings; ++r) {
        int cnt = ringCounts[r];
        float rIn = static_cast<float>(r);
        float rOut = static_cast<float>(r + 1);
        float dTheta = (2.0f * kPi) / static_cast<float>(cnt);

        for (int s = 0; s < cnt; ++s) {
            int id = ringIds[r][s];
            int cwNb = ringIds[r][(s + 1) % cnt];
            int ccwNb = ringIds[r][(s + cnt - 1) % cnt];
            float a0 = s * dTheta;
            float a1 = (s + 1) * dTheta;

            // CW wall (at a1) & CCW wall (at a0)
            Vec2 cw1{rIn * std::cos(a1), rIn * std::sin(a1)};
            Vec2 cw2{rOut * std::cos(a1), rOut * std::sin(a1)};
            Vec2 ccw1{rIn * std::cos(a0), rIn * std::sin(a0)};
            Vec2 ccw2{rOut * std::cos(a0), rOut * std::sin(a0)};
            cells_[id].edges.push_back({cwNb, cw1, cw2, true, false, false, false});
            cells_[id].edges.push_back({ccwNb, ccw1, ccw2, true, false, false, false});

            // Outer ring neighbors or outer circle wall
            if (r == rings - 1) {
                Vec2 o1{rOut * std::cos(a0), rOut * std::sin(a0)};
                Vec2 o2{rOut * std::cos(a1), rOut * std::sin(a1)};
                cells_[id].edges.push_back({-1, o1, o2, true, true, false, false});
            } else {
                int nextCnt = ringCounts[r + 1];
                int ratio = nextCnt / cnt; // 1 or 2
                for (int k = 0; k < ratio; ++k) {
                    int os = s * ratio + k;
                    int outNb = ringIds[r + 1][os];
                    float oa0 = os * (2.0f * kPi / nextCnt);
                    float oa1 = (os + 1) * (2.0f * kPi / nextCnt);
                    Vec2 p1{rOut * std::cos(oa0), rOut * std::sin(oa0)};
                    Vec2 p2{rOut * std::cos(oa1), rOut * std::sin(oa1)};
                    cells_[id].edges.push_back({outNb, p1, p2, true, false, false, false});
                    cells_[outNb].edges.push_back({id, p1, p2, true, false, false, false});
                }
            }
        }
    }
    avgCellSpan = 1.05f;
}

void Grid::pruneToLargestComponent() {
    int n = count();
    if (n <= 1) return;
    std::vector<int> comp(n, -1);
    int bestComp = -1;
    int bestSize = 0;
    int compId = 0;

    for (int i = 0; i < n; ++i) {
        if (comp[i] >= 0) continue;
        std::queue<int> q;
        q.push(i);
        comp[i] = compId;
        int sz = 0;
        while (!q.empty()) {
            int cur = q.front(); q.pop(); ++sz;
            for (const auto& e : cells_[cur].edges) {
                if (e.neighbor >= 0 && comp[e.neighbor] < 0) {
                    comp[e.neighbor] = compId;
                    q.push(e.neighbor);
                }
            }
        }
        if (sz > bestSize) { bestSize = sz; bestComp = compId; }
        ++compId;
    }

    if (bestSize == n) return;

    std::vector<int> remap(n, -1);
    std::vector<Cell> kept;
    kept.reserve(bestSize);
    for (int i = 0; i < n; ++i) {
        if (comp[i] == bestComp) {
            remap[i] = static_cast<int>(kept.size());
            kept.push_back(std::move(cells_[i]));
        }
    }
    for (int i = 0; i < static_cast<int>(kept.size()); ++i) {
        kept[i].id = i;
        for (auto& e : kept[i].edges) {
            if (e.neighbor >= 0) {
                e.neighbor = remap[e.neighbor];
                e.isOuter = (e.neighbor < 0);
            }
        }
    }
    cells_ = std::move(kept);
}

void Grid::computeBounds() {
    if (cells_.empty()) {
        minX = minY = 0.0f;
        maxX = maxY = 1.0f;
        return;
    }
    minX = minY = 1e9f;
    maxX = maxY = -1e9f;
    for (const auto& c : cells_) {
        for (const auto& p : c.poly) {
            minX = std::min(minX, p.x);
            maxX = std::max(maxX, p.x);
            minY = std::min(minY, p.y);
            maxY = std::max(maxY, p.y);
        }
        for (const auto& e : c.edges) {
            minX = std::min({minX, e.p1.x, e.p2.x});
            maxX = std::max({maxX, e.p1.x, e.p2.x});
            minY = std::min({minY, e.p1.y, e.p2.y});
            maxY = std::max({maxY, e.p1.y, e.p2.y});
        }
    }
}

int Grid::findEdgeTo(int a, int b) const {
    if (a < 0 || a >= count() || b < 0) return -1;
    const auto& edges = cells_[a].edges;
    for (int i = 0; i < static_cast<int>(edges.size()); ++i) {
        if (edges[i].neighbor == b) return i;
    }
    return -1;
}

void Grid::setWall(int a, int edgeIdx, bool walled) {
    if (a < 0 || a >= count()) return;
    if (edgeIdx < 0 || edgeIdx >= static_cast<int>(cells_[a].edges.size())) return;
    CellEdge& e = cells_[a].edges[edgeIdx];
    if (e.neighbor < 0) { e.wall = true; return; }
    e.wall = walled;
    int rev = findEdgeTo(e.neighbor, a);
    if (rev >= 0) cells_[e.neighbor].edges[rev].wall = walled;
}

void Grid::linkCells(int a, int b) {
    int idx = findEdgeTo(a, b);
    if (idx >= 0) setWall(a, idx, false);
}

void Grid::unlinkCells(int a, int b) {
    int idx = findEdgeTo(a, b);
    if (idx >= 0) setWall(a, idx, true);
}

bool Grid::areLinked(int a, int b) const {
    int idx = findEdgeTo(a, b);
    return (idx >= 0 && !cells_[a].edges[idx].wall);
}

int Grid::bestEdgeInDir(int cellId, float dx, float dy, bool openOnly, float minDot) const {
    if (cellId < 0 || cellId >= count()) return -1;
    float len = std::hypot(dx, dy);
    if (len < 1e-4f) return -1;
    dx /= len;
    dy /= len;

    const Cell& c = cells_[cellId];
    int best = -1;
    float bestDot = minDot;

    for (int i = 0; i < static_cast<int>(c.edges.size()); ++i) {
        const CellEdge& e = c.edges[i];
        if (openOnly && (e.wall || e.neighbor < 0)) continue;

        float vx = 0.0f, vy = 0.0f;
        if (e.neighbor >= 0) {
            vx = cells_[e.neighbor].cx - c.cx;
            vy = cells_[e.neighbor].cy - c.cy;
        } else {
            // Direction from cell center to wall midpoint
            vx = 0.5f * (e.p1.x + e.p2.x) - c.cx;
            vy = 0.5f * (e.p1.y + e.p2.y) - c.cy;
        }
        float vlen = std::hypot(vx, vy);
        if (vlen < 1e-5f) continue;
        float dot = (vx / vlen) * dx + (vy / vlen) * dy;
        if (dot > bestDot) {
            bestDot = dot;
            best = i;
        }
    }
    return best;
}

std::vector<int> Grid::bfsDistances(int start) const {
    std::vector<int> dist(count(), -1);
    if (start < 0 || start >= count()) return dist;
    std::queue<int> q;
    dist[start] = 0;
    q.push(start);
    while (!q.empty()) {
        int cur = q.front(); q.pop();
        for (const auto& e : cells_[cur].edges) {
            if (!e.wall && e.neighbor >= 0 && dist[e.neighbor] < 0) {
                dist[e.neighbor] = dist[cur] + 1;
                q.push(e.neighbor);
            }
        }
    }
    return dist;
}

std::vector<int> Grid::shortestPath(int start, int target) const {
    std::vector<int> path;
    if (start < 0 || target < 0 || start >= count() || target >= count()) return path;
    std::vector<int> parent(count(), -1);
    std::vector<bool> seen(count(), false);
    std::queue<int> q;
    seen[start] = true;
    q.push(start);
    while (!q.empty()) {
        int cur = q.front(); q.pop();
        if (cur == target) break;
        for (const auto& e : cells_[cur].edges) {
            if (!e.wall && e.neighbor >= 0 && !seen[e.neighbor]) {
                seen[e.neighbor] = true;
                parent[e.neighbor] = cur;
                q.push(e.neighbor);
            }
        }
    }
    if (!seen[target]) return path;
    for (int cur = target; cur != -1; cur = parent[cur]) path.push_back(cur);
    std::reverse(path.begin(), path.end());
    return path;
}

int Grid::optimalSteps(int start, int target) const {
    auto d = bfsDistances(start);
    if (target < 0 || target >= count() || d[target] < 0) return 1;
    return std::max(1, d[target]);
}

bool Grid::isReachable(int start, int target) const {
    if (start < 0 || target < 0 || start >= count() || target >= count()) return false;
    if (start == target) return true;
    std::vector<bool> seen(count(), false);
    std::queue<int> q;
    seen[start] = true;
    q.push(start);
    while (!q.empty()) {
        int cur = q.front(); q.pop();
        for (const auto& e : cells_[cur].edges) {
            if (!e.wall && e.neighbor >= 0 && !seen[e.neighbor]) {
                if (e.neighbor == target) return true;
                seen[e.neighbor] = true;
                q.push(e.neighbor);
            }
        }
    }
    return false;
}

void Grid::randomizeStartAndGoal(SeededRandom& rng, int challenge) {
    int n = count();
    if (n <= 1) { startId = goalId = 0; return; }

    int seedCell = rng.nextInt(0, n);
    auto d0 = bfsDistances(seedCell);
    int endA = seedCell;
    for (int i = 0; i < n; ++i) if (d0[i] > d0[endA]) endA = i;
    auto dA = bfsDistances(endA);
    int endB = endA;
    for (int i = 0; i < n; ++i) if (dA[i] > dA[endB]) endB = i;
    int maxDiam = std::max(1, dA[endB]);

    if (challenge < 35) {
        startId = endA;
        int targetDist = std::max(2, static_cast<int>(maxDiam * (0.45 + 0.01 * challenge)));
        int best = endB, bestDiff = 1000000;
        for (int i = 0; i < n; ++i) {
            if (i == startId || dA[i] < 0) continue;
            int diff = std::abs(dA[i] - targetDist);
            if (diff < bestDiff) { bestDiff = diff; best = i; }
        }
        goalId = best;
        return;
    }

    if (challenge >= 55) {
        double bestScore = -1e9;
        int bestS = endA, bestG = endB;
        std::vector<int> starts = {endA, endB};
        for (int k = 0; k < std::min(10, n); ++k) starts.push_back(rng.nextInt(0, n));

        double maxGeom = std::hypot(static_cast<double>(maxX - minX), static_cast<double>(maxY - minY));
        for (int s : starts) {
            auto ds = bfsDistances(s);
            const Cell& cs = cells_[s];
            for (int g = 0; g < n; ++g) {
                if (g == s || ds[g] < maxDiam * 0.56) continue;
                const Cell& cg = cells_[g];
                double geom = std::hypot(static_cast<double>(cs.cx - cg.cx),
                                         static_cast<double>(cs.cy - cg.cy));
                double normPath = static_cast<double>(ds[g]) / static_cast<double>(maxDiam);
                double closeness = 1.0 - std::min(1.0, geom / std::max(1.0, maxGeom * 0.55));
                double detourRatio = static_cast<double>(ds[g]) / std::max(avgCellSpan * 1.1, geom);
                double score = normPath * 1.4 + closeness * 0.65 + std::min(6.0, detourRatio * 0.25);
                if (score > bestScore) { bestScore = score; bestS = s; bestG = g; }
            }
        }
        startId = bestS;
        goalId = bestG;
        return;
    }

    startId = endA;
    goalId = endB;
}

void Grid::resetItemsAndReveals() {
    totalItems = 0;
    for (auto& c : cells_) {
        c.hasItem = c.origHasItem;
        c.itemOrder = c.origItemOrder;
        if (c.hasItem) ++totalItems;
        for (auto& e : c.edges) e.revealed = false;
    }
}
