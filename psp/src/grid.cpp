#include "grid.hpp"
#include <algorithm>
#include <cmath>
#include <map>
#include <queue>

namespace {

constexpr float kPi = 3.14159265359f;
constexpr float kTwoPi = 6.28318530718f;

// Exact 1:1 port of web/js/engine/renderer2d.js getStarRadius(angle, outerR)
float starRadius(float angle, float outerR) {
    const float innerR = outerR * 0.58f;
    const float alpha = kPi / 5.0f;      // 36 deg
    const float sectorAngle = kTwoPi / 5.0f; // 72 deg

    float normA = std::fmod(std::fmod(angle, kTwoPi) + kTwoPi, kTwoPi);
    float shifted = std::fmod(normA + kPi * 0.5f, kTwoPi);
    float local = std::fmod(shifted, sectorAngle);
    float phi = (local <= alpha) ? local : (sectorAngle - local);

    float num = outerR * innerR * std::sin(alpha);
    float den = innerR * std::sin(alpha - phi) + outerR * std::sin(phi);
    if (std::fabs(den) < 1e-6f) return outerR;
    return num / den;
}

// Exact 1:1 port of web/js/engine/renderer2d.js getStarContourAngles
std::vector<float> starContourAngles(float a0, float a1) {
    const float step = kPi / 5.0f;
    const float base = -kPi * 0.5f;
    float lo = std::min(a0, a1);
    float hi = std::max(a0, a1);
    const float eps = 1e-5f;
    int kStart = static_cast<int>(std::ceil((lo - base + eps) / step));
    int kEnd   = static_cast<int>(std::floor((hi - base - eps) / step));

    std::vector<float> mid;
    for (int k = kStart; k <= kEnd; ++k) mid.push_back(base + k * step);
    if (a1 < a0) std::reverse(mid.begin(), mid.end());

    std::vector<float> out;
    out.push_back(a0);
    for (float a : mid) out.push_back(a);
    out.push_back(a1);
    return out;
}

std::vector<Vec2> buildArcPoints(float rFrac, float a0, float a1, bool isStar, float outerR) {
    std::vector<Vec2> pts;
    if (isStar) {
        auto angs = starContourAngles(a0, a1);
        for (float a : angs) {
            float rad = rFrac * starRadius(a, outerR);
            pts.push_back({rad * std::cos(a), rad * std::sin(a)});
        }
    } else {
        float span = std::fabs(a1 - a0);
        int segs = std::max(2, static_cast<int>(std::ceil(span / 0.17f))); // ~10 deg smooth arcs!
        float rad = rFrac * outerR;
        for (int i = 0; i <= segs; ++i) {
            float t = static_cast<float>(i) / static_cast<float>(segs);
            float a = a0 + (a1 - a0) * t;
            pts.push_back({rad * std::cos(a), rad * std::sin(a)});
        }
    }
    return pts;
}

float polyRadius(float angle, float outerR, int sides, float angleOff) {
    const float sectorA = kTwoPi / static_cast<float>(sides);
    const float halfA = sectorA * 0.5f;
    float local = std::fmod(std::fmod(angle - angleOff, sectorA) + sectorA, sectorA);
    float denom = std::cos(local - halfA);
    if (std::fabs(denom) < 1e-6f) return outerR;
    return (outerR * std::cos(halfA)) / denom;
}

std::vector<float> polyContourAngles(float a0, float a1, int sides, float angleOff) {
    const float step = kTwoPi / static_cast<float>(sides);
    float lo = std::min(a0, a1);
    float hi = std::max(a0, a1);
    const float eps = 1e-5f;
    int kStart = static_cast<int>(std::ceil((lo - angleOff + eps) / step));
    int kEnd   = static_cast<int>(std::floor((hi - angleOff - eps) / step));

    std::vector<float> mid;
    for (int k = kStart; k <= kEnd; ++k) mid.push_back(angleOff + k * step);
    if (a1 < a0) std::reverse(mid.begin(), mid.end());

    std::vector<float> out;
    out.push_back(a0);
    for (float a : mid) out.push_back(a);
    out.push_back(a1);
    return out;
}

std::vector<Vec2> buildPolyArcPoints(float rFrac, float a0, float a1, int sides, float angleOff, float outerR, float aspectX) {
    std::vector<Vec2> pts;
    auto angs = polyContourAngles(a0, a1, sides, angleOff);
    pts.reserve(angs.size());
    for (float a : angs) {
        float rad = rFrac * polyRadius(a, outerR, sides, angleOff);
        pts.push_back({rad * std::cos(a) * aspectX, rad * std::sin(a)});
    }
    return pts;
}

bool pointInMask(MazeShape shape, float nx, float ny) {
    if (shape == MazeShape::Square || shape == MazeShape::Rectangle) {
        return std::fabs(nx) <= 1.001f && std::fabs(ny) <= 1.001f;
    }
    if (shape == MazeShape::Circle) {
        return (nx * nx + ny * ny) <= 0.99f;
    }
    if (shape == MazeShape::Hexagon) {
        float ax = std::fabs(nx), ay = std::fabs(ny);
        return (ay <= 0.87f) && (ax * 0.866025f + ay * 0.5f <= 0.87f);
    }
    if (shape == MazeShape::Triangle) {
        if (ny < -0.98f || ny > 0.98f) return false;
        float halfSpan = (ny + 1.0f) * 0.5f;
        return std::fabs(nx) <= halfSpan;
    }
    if (shape == MazeShape::Star) {
        float ang = std::atan2(ny, nx);
        return std::hypot(nx, ny) <= starRadius(ang, 1.0f) * 0.99f;
    }
    return true;
}

} // namespace

void Grid::buildGeometry(MazeShape shape, MazeMesh mesh, int size) {
    cells_.clear();
    builtShape = shape;
    builtMesh = mesh;
    size = std::clamp(size, 5, 40);

    if (mesh == MazeMesh::Radial) {
        if (shape == MazeShape::Circle) {
            buildPolarGrid(size, false);
        } else if (shape == MazeShape::Star) {
            buildPolarGrid(size, true);
        } else if (shape == MazeShape::Hexagon) {
            buildRadialPolyGrid(size, 6, 1.0f, -kPi * 0.5f);
        } else if (shape == MazeShape::Triangle) {
            buildRadialPolyGrid(size, 3, 1.0f, -kPi * 0.5f);
        } else {
            float ax = (shape == MazeShape::Rectangle) ? 1.42f : 1.0f;
            buildRadialPolyGrid(size, 4, ax, -kPi * 0.25f);
        }
        pruneToLargestComponent();
        computeBounds();
        return;
    }

    bool useNative = (mesh == MazeMesh::Auto)
        || ((shape == MazeShape::Square || shape == MazeShape::Rectangle) && mesh == MazeMesh::Square)
        || (shape == MazeShape::Hexagon && mesh == MazeMesh::Hexagon)
        || (shape == MazeShape::Triangle && mesh == MazeMesh::Triangle);

    if (useNative) {
        switch (shape) {
            case MazeShape::Square:
                buildSquareGrid(size, size, MazeShape::Square);
                break;
            case MazeShape::Rectangle: {
                int cols = std::clamp(static_cast<int>(std::round(size * 1.48)), size + 2, 44);
                buildSquareGrid(size, cols, MazeShape::Rectangle);
                break;
            }
            case MazeShape::Triangle:
                buildTrueTriangleGrid(size);
                break;
            case MazeShape::Hexagon:
                buildTrueHexagonGrid(size);
                break;
            case MazeShape::Circle:
                buildPolarGrid(size, false);
                break;
            case MazeShape::Star:
                buildPolarGrid(size, true);
                break;
        }
    } else {
        if (mesh == MazeMesh::Hexagon) {
            buildMaskedHexGrid(size, shape);
        } else if (mesh == MazeMesh::Triangle) {
            buildMaskedTriGrid(size, shape);
        } else {
            int rows = std::max(6, size);
            int cols = (shape == MazeShape::Rectangle) ? static_cast<int>(rows * 1.48) : rows;
            buildSquareGrid(rows, cols, shape);
        }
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
            cell.id = id; cell.row = r; cell.col = c;
            cell.cx = c + 0.5f; cell.cy = r + 0.5f;
            Vec2 tl{static_cast<float>(c),     static_cast<float>(r)};
            Vec2 tr{static_cast<float>(c + 1), static_cast<float>(r)};
            Vec2 br{static_cast<float>(c + 1), static_cast<float>(r + 1)};
            Vec2 bl{static_cast<float>(c),     static_cast<float>(r + 1)};
            cell.poly = {tl, tr, br, bl};
            cells_.push_back(std::move(cell));
        }
    }

    static constexpr int DR[4] = {-1, 0, 1, 0};
    static constexpr int DC[4] = {0, 1, 0, -1};
    for (auto& cell : cells_) {
        cell.edges.reserve(4);
        for (int d = 0; d < 4; ++d) {
            int nr = cell.row + DR[d], nc = cell.col + DC[d];
            int nb = (nr >= 0 && nr < rows && nc >= 0 && nc < cols) ? idMap[nr * cols + nc] : -1;
            CellEdge e;
            e.neighbor = nb;
            e.pts = {cell.poly[d], cell.poly[(d + 1) & 3]};
            e.wall = true;
            e.isOuter = (nb < 0);
            cell.edges.push_back(std::move(e));
        }
    }
    avgCellSpan = 1.0f;
}

// EXACT 1:1 port of web buildTrueTriangleGrid: razor-straight 3-sided equilateral triangle!
void Grid::buildTrueTriangleGrid(int size) {
    int numRows = std::clamp(static_cast<int>(std::floor(size * 0.9)), 4, 22);
    logicalRows_ = numRows;
    logicalCols_ = 2 * numRows - 1;

    const float side = 1.0f;
    const float halfS = side * 0.5f;
    const float triH = side * 0.8660254f;

    std::vector<std::vector<int>> gridIds(numRows);
    for (int r = 0; r < numRows; ++r) {
        int numCols = 2 * r + 1;
        gridIds[r].resize(numCols, -1);
        float rowLeft = -static_cast<float>(r + 1) * halfS;
        float yTop = r * triH;
        float yBot = (r + 1) * triH;

        for (int c = 0; c < numCols; ++c) {
            bool up = (c % 2 == 0);
            int id = static_cast<int>(cells_.size());
            gridIds[r][c] = id;

            Cell cell;
            cell.id = id; cell.row = r; cell.col = c;
            if (up) {
                Vec2 apex{rowLeft + (c + 1) * halfS, yTop};
                Vec2 br  {rowLeft + (c + 2) * halfS, yBot};
                Vec2 bl  {rowLeft + c * halfS,       yBot};
                cell.cx = apex.x;
                cell.cy = yTop + triH * 0.6666f;
                cell.poly = {apex, br, bl};
            } else {
                Vec2 tl  {rowLeft + c * halfS,       yTop};
                Vec2 tr  {rowLeft + (c + 2) * halfS, yTop};
                Vec2 bot {rowLeft + (c + 1) * halfS, yBot};
                cell.cx = bot.x;
                cell.cy = yTop + triH * 0.3333f;
                cell.poly = {tl, tr, bot};
            }
            cells_.push_back(std::move(cell));
        }
    }

    for (int r = 0; r < numRows; ++r) {
        int numCols = 2 * r + 1;
        for (int c = 0; c < numCols; ++c) {
            int id = gridIds[r][c];
            Cell& cell = cells_[id];
            bool up = (c % 2 == 0);
            int nbs[3];
            if (up) {
                // Edge 0 (apex->BR): right (r, c+1)
                // Edge 1 (BR->BL):   down  (r+1, c+1)
                // Edge 2 (BL->apex): left  (r, c-1)
                nbs[0] = (c + 1 < numCols) ? gridIds[r][c + 1] : -1;
                nbs[1] = (r + 1 < numRows) ? gridIds[r + 1][c + 1] : -1;
                nbs[2] = (c > 0)           ? gridIds[r][c - 1] : -1;
            } else {
                // Edge 0 (TL->TR):   up    (r-1, c-1)
                // Edge 1 (TR->bot):  right (r, c+1)
                // Edge 2 (bot->TL):  left  (r, c-1)
                nbs[0] = (r > 0 && c - 1 >= 0 && c - 1 < 2 * (r - 1) + 1) ? gridIds[r - 1][c - 1] : -1;
                nbs[1] = (c + 1 < numCols) ? gridIds[r][c + 1] : -1;
                nbs[2] = (c > 0)           ? gridIds[r][c - 1] : -1;
            }
            cell.edges.reserve(3);
            for (int k = 0; k < 3; ++k) {
                CellEdge e;
                e.neighbor = nbs[k];
                e.pts = {cell.poly[k], cell.poly[(k + 1) % 3]};
                e.wall = true;
                e.isOuter = (nbs[k] < 0);
                cell.edges.push_back(std::move(e));
            }
        }
    }
    avgCellSpan = side * 0.85f;
}

// EXACT 1:1 port of web buildTrueHexagonGrid: symmetric axial (q, r) regular hexagon!
void Grid::buildTrueHexagonGrid(int size) {
    int radius = std::clamp(size / 3, 2, 10);
    logicalRows_ = radius * 2 + 1;
    logicalCols_ = radius * 2 + 1;

    const float R = 1.0f;
    const float sq3 = 1.7320508f;

    std::map<std::pair<int, int>, int> idMap;
    for (int q = -radius; q <= radius; ++q) {
        int r1 = std::max(-radius, -q - radius);
        int r2 = std::min(radius, -q + radius);
        for (int r = r1; r <= r2; ++r) {
            int id = static_cast<int>(cells_.size());
            idMap[{q, r}] = id;

            float cx = sq3 * (q + r * 0.5f);
            float cy = 1.5f * r;

            Cell cell;
            cell.id = id;
            cell.row = r + radius;
            cell.col = q + radius;
            cell.cx = cx;
            cell.cy = cy;
            cell.poly.resize(6);
            for (int k = 0; k < 6; ++k) {
                float ang = (-90.0f + k * 60.0f) * (kPi / 180.0f);
                cell.poly[k] = {cx + R * std::cos(ang), cy + R * std::sin(ang)};
            }
            cells_.push_back(std::move(cell));
        }
    }

    // Exact axial neighbor directions aligned with pointy-top edges k -> (k+1)%6
    static constexpr int DQ[6] = { 1, 1, 0, -1, -1,  0};
    static constexpr int DR[6] = {-1, 0, 1,  1,  0, -1};

    for (auto& cell : cells_) {
        int q = cell.col - radius;
        int r = cell.row - radius;
        cell.edges.reserve(6);
        for (int k = 0; k < 6; ++k) {
            auto it = idMap.find({q + DQ[k], r + DR[k]});
            int nb = (it != idMap.end()) ? it->second : -1;
            CellEdge e;
            e.neighbor = nb;
            e.pts = {cell.poly[k], cell.poly[(k + 1) % 6]};
            e.wall = true;
            e.isOuter = (nb < 0);
            cell.edges.push_back(std::move(e));
        }
    }
    avgCellSpan = sq3 * R;
}

void Grid::buildMaskedHexGrid(int size, MazeShape maskShape) {
    int radius = std::clamp(static_cast<int>(std::round(size * 0.42)), 3, 12);
    logicalRows_ = radius * 2 + 1;
    logicalCols_ = radius * 2 + 1;
    const float R = 1.0f;
    const float sq3 = 1.7320508f;

    int qLim = (maskShape == MazeShape::Rectangle) ? static_cast<int>(std::ceil(radius * 1.7)) : static_cast<int>(std::ceil(radius * 1.35));
    int rLim = static_cast<int>(std::ceil(radius * 1.35));
    float scaleX = (maskShape == MazeShape::Rectangle) ? (radius * 1.5f) : static_cast<float>(radius);
    float scaleY = static_cast<float>(radius);

    std::map<std::pair<int, int>, int> idMap;
    for (int r = -rLim; r <= rLim; ++r) {
        for (int q = -qLim; q <= qLim; ++q) {
            float cx = sq3 * (q + r * 0.5f);
            float cy = 1.5f * r;
            float nx = cx / (scaleX * sq3);
            float ny = cy / (scaleY * 1.5f);
            if (!pointInMask(maskShape, nx, ny)) continue;

            int id = static_cast<int>(cells_.size());
            idMap[{q, r}] = id;
            Cell cell;
            cell.id = id; cell.row = r + rLim; cell.col = q + qLim;
            cell.cx = cx; cell.cy = cy;
            cell.poly.resize(6);
            for (int k = 0; k < 6; ++k) {
                float ang = (-90.0f + k * 60.0f) * (kPi / 180.0f);
                cell.poly[k] = {cx + R * std::cos(ang), cy + R * std::sin(ang)};
            }
            cells_.push_back(std::move(cell));
        }
    }

    static constexpr int DQ[6] = { 1, 1, 0, -1, -1,  0};
    static constexpr int DR[6] = {-1, 0, 1,  1,  0, -1};
    for (auto& cell : cells_) {
        int q = cell.col - qLim, r = cell.row - rLim;
        cell.edges.reserve(6);
        for (int k = 0; k < 6; ++k) {
            auto it = idMap.find({q + DQ[k], r + DR[k]});
            int nb = (it != idMap.end()) ? it->second : -1;
            CellEdge e;
            e.neighbor = nb;
            e.pts = {cell.poly[k], cell.poly[(k + 1) % 6]};
            e.wall = true; e.isOuter = (nb < 0);
            cell.edges.push_back(std::move(e));
        }
    }
    avgCellSpan = sq3 * R;
}

void Grid::buildMaskedTriGrid(int size, MazeShape maskShape) {
    int rows = std::clamp(static_cast<int>(std::floor(size * 0.85)), 5, 20);
    int cols = (maskShape == MazeShape::Rectangle) ? static_cast<int>(rows * 2.5) : static_cast<int>(rows * 1.9);
    if (cols % 2 == 1) ++cols;
    logicalRows_ = rows; logicalCols_ = cols;

    const float side = 1.0f, halfS = 0.5f, triH = 0.8660254f;
    float midCol = (cols - 1) * 0.5f;

    std::vector<int> idMap(rows * cols, -1);
    for (int r = 0; r < rows; ++r) {
        for (int c = 0; c < cols; ++c) {
            float nx = (c - midCol) / std::max(1.0f, midCol);
            float ny = ((r + 0.5f) / static_cast<float>(rows)) * 2.0f - 1.0f;
            if (!pointInMask(maskShape, nx, ny)) continue;

            bool up = ((r + c) % 2 == 0);
            float baseX = (c + 1) * halfS, topY = r * triH;
            int id = static_cast<int>(cells_.size());
            idMap[r * cols + c] = id;

            Cell cell;
            cell.id = id; cell.row = r; cell.col = c;
            cell.cx = baseX;
            cell.cy = up ? (topY + triH * 0.666f) : (topY + triH * 0.333f);
            if (up) cell.poly = {{baseX, topY}, {baseX + halfS, topY + triH}, {baseX - halfS, topY + triH}};
            else    cell.poly = {{baseX - halfS, topY}, {baseX + halfS, topY}, {baseX, topY + triH}};
            cells_.push_back(std::move(cell));
        }
    }

    for (auto& cell : cells_) {
        bool up = ((cell.row + cell.col) % 2 == 0);
        int nbC[3][2];
        if (up) {
            nbC[0][0] = cell.row;     nbC[0][1] = cell.col + 1;
            nbC[1][0] = cell.row + 1; nbC[1][1] = cell.col;
            nbC[2][0] = cell.row;     nbC[2][1] = cell.col - 1;
        } else {
            nbC[0][0] = cell.row - 1; nbC[0][1] = cell.col;
            nbC[1][0] = cell.row;     nbC[1][1] = cell.col + 1;
            nbC[2][0] = cell.row;     nbC[2][1] = cell.col - 1;
        }
        for (int k = 0; k < 3; ++k) {
            int nr = nbC[k][0], nc = nbC[k][1];
            int nb = (nr >= 0 && nr < rows && nc >= 0 && nc < cols) ? idMap[nr * cols + nc] : -1;
            CellEdge e;
            e.neighbor = nb;
            e.pts = {cell.poly[k], cell.poly[(k + 1) % 3]};
            e.wall = true; e.isOuter = (nb < 0);
            cell.edges.push_back(std::move(e));
        }
    }
    avgCellSpan = side * 0.85f;
}

// EXACT 1:1 port of web buildCircularGrid & buildStarGrid (tip-centered 5-point polar star for Stage 3-3!)
void Grid::buildPolarGrid(int size, bool isStar) {
    int rings = isStar
        ? std::clamp(static_cast<int>(std::round(size * 0.3)) + 2, 3, 10)
        : std::clamp(size / 2, 3, 12);
    logicalRows_ = rings;
    logicalCols_ = rings;

    static constexpr int CIRCLE_SECTORS[12] = {1, 6, 12, 12, 24, 24, 24, 24, 24, 24, 24, 24};
    static constexpr int STAR_SECTORS[10]   = {1, 5, 15, 15, 15, 15, 15, 30, 30, 30};

    std::vector<int> ringCounts(rings, 1);
    for (int r = 1; r < rings; ++r) {
        ringCounts[r] = isStar ? STAR_SECTORS[std::min(r, 9)] : CIRCLE_SECTORS[std::min(r, 11)];
    }

    const float outerR = static_cast<float>(rings);
    const float angleOff = isStar ? (-kPi * 0.5f - kPi / 5.0f) : (-kPi * 0.5f);

    std::vector<std::vector<int>> ringIds(rings);

    // Ring 0: Center Hub
    {
        Cell c;
        c.id = 0; c.row = 0; c.col = 0; c.cx = 0.0f; c.cy = 0.0f;
        int n1 = ringCounts[1];
        for (int s = 0; s < n1; ++s) {
            float a = angleOff + (static_cast<float>(s) / n1) * kTwoPi;
            float r1 = (1.0f / rings) * (isStar ? starRadius(a, outerR) : outerR);
            c.poly.push_back({r1 * std::cos(a), r1 * std::sin(a)});
        }
        cells_.push_back(std::move(c));
        ringIds[0].push_back(0);
    }

    // Rings 1..rings-1
    for (int r = 1; r < rings; ++r) {
        int cnt = ringCounts[r];
        float rInFrac  = static_cast<float>(r) / static_cast<float>(rings);
        float rOutFrac = static_cast<float>(r + 1) / static_cast<float>(rings);
        float rMidFrac = (static_cast<float>(r) + 0.5f) / static_cast<float>(rings);
        ringIds[r].resize(cnt);

        for (int s = 0; s < cnt; ++s) {
            int id = static_cast<int>(cells_.size());
            ringIds[r][s] = id;
            float a0 = angleOff + (static_cast<float>(s) / cnt) * kTwoPi;
            float a1 = angleOff + (static_cast<float>(s + 1) / cnt) * kTwoPi;
            float am = 0.5f * (a0 + a1);
            float rm = rMidFrac * (isStar ? starRadius(am, outerR) : outerR);

            Cell c;
            c.id = id; c.row = r; c.col = s; c.numSectors = cnt;
            c.cx = rm * std::cos(am);
            c.cy = rm * std::sin(am);

            // Exact curved polar/star perimeter polygon so Weave decks match Circle & Star arcs 1:1!
            auto inArc  = buildArcPoints(rInFrac,  a0, a1, isStar, outerR);
            auto outArc = buildArcPoints(rOutFrac, a1, a0, isStar, outerR);
            c.poly.clear();
            c.poly.reserve(inArc.size() + outArc.size());
            for (const auto& pt : inArc)  c.poly.push_back(pt);
            for (const auto& pt : outArc) c.poly.push_back(pt);
            cells_.push_back(std::move(c));
        }
    }

    // Wire Ring 0 <-> Ring 1
    {
        int cnt1 = ringCounts[1];
        float rFrac = 1.0f / static_cast<float>(rings);
        for (int s = 0; s < cnt1; ++s) {
            int nb = ringIds[1][s];
            float a0 = angleOff + (static_cast<float>(s) / cnt1) * kTwoPi;
            float a1 = angleOff + (static_cast<float>(s + 1) / cnt1) * kTwoPi;
            auto arc = buildArcPoints(rFrac, a0, a1, isStar, outerR);
            cells_[0].edges.push_back({nb, arc, true, false, false, false});
            cells_[nb].edges.push_back({0, arc, true, false, false, false});
        }
    }

    // Wire Ring r <-> Ring r (CW/CCW) and Ring r <-> Ring r+1 (or outer boundary!)
    for (int r = 1; r < rings; ++r) {
        int cnt = ringCounts[r];
        float rInFrac  = static_cast<float>(r) / static_cast<float>(rings);
        float rOutFrac = static_cast<float>(r + 1) / static_cast<float>(rings);

        for (int s = 0; s < cnt; ++s) {
            int id = ringIds[r][s];
            int cwNb  = ringIds[r][(s + 1) % cnt];
            int ccwNb = ringIds[r][(s + cnt - 1) % cnt];
            float a0 = angleOff + (static_cast<float>(s) / cnt) * kTwoPi;
            float a1 = angleOff + (static_cast<float>(s + 1) / cnt) * kTwoPi;

            // Radial CW wall (at a1) & CCW wall (at a0)
            float rIn1  = rInFrac  * (isStar ? starRadius(a1, outerR) : outerR);
            float rOut1 = rOutFrac * (isStar ? starRadius(a1, outerR) : outerR);
            float rIn0  = rInFrac  * (isStar ? starRadius(a0, outerR) : outerR);
            float rOut0 = rOutFrac * (isStar ? starRadius(a0, outerR) : outerR);

            cells_[id].edges.push_back({cwNb,  {{rIn1 * std::cos(a1), rIn1 * std::sin(a1)}, {rOut1 * std::cos(a1), rOut1 * std::sin(a1)}}, true, false, false, false});
            cells_[id].edges.push_back({ccwNb, {{rIn0 * std::cos(a0), rIn0 * std::sin(a0)}, {rOut0 * std::cos(a0), rOut0 * std::sin(a0)}}, true, false, false, false});

            if (r == rings - 1) {
                auto outerArc = buildArcPoints(rOutFrac, a0, a1, isStar, outerR);
                cells_[id].edges.push_back({-1, outerArc, true, true, false, false});
            } else {
                int nextCnt = ringCounts[r + 1];
                int ratio = nextCnt / cnt; // 1, 2, or 3
                for (int k = 0; k < ratio; ++k) {
                    int os = s * ratio + k;
                    int outNb = ringIds[r + 1][os];
                    float oa0 = angleOff + (static_cast<float>(os) / nextCnt) * kTwoPi;
                    float oa1 = angleOff + (static_cast<float>(os + 1) / nextCnt) * kTwoPi;
                    auto arc = buildArcPoints(rOutFrac, oa0, oa1, isStar, outerR);
                    cells_[id].edges.push_back({outNb, arc, true, false, false, false});
                    cells_[outNb].edges.push_back({id, arc, true, false, false, false});
                }
            }
        }
    }
    avgCellSpan = isStar ? 0.88f : 1.0f;
}

// EXACT 1:1 port of web buildRadialPolyGrid (Logo-style pointy-top Radial Hexagon + Concentric Sq/Rect/Tri!)
void Grid::buildRadialPolyGrid(int size, int sides, float aspectX, float angleOff) {
    int nSides = (sides == 3) ? 3 : ((sides == 4) ? 4 : 6);
    int rings = std::clamp(size / 2, 3, 12);
    logicalRows_ = rings;
    logicalCols_ = rings;

    static constexpr int HEX_SECTORS[12] = {1, 6, 12, 12, 24, 24, 24, 24, 24, 24, 48, 48};
    static constexpr int SQ_SECTORS[12]  = {1, 4,  8,  8, 16, 16, 16, 16, 32, 32, 32, 32};
    static constexpr int TRI_SECTORS[12] = {1, 3,  6, 12, 12, 12, 24, 24, 24, 24, 24, 24};

    std::vector<int> ringCounts(rings, 1);
    for (int r = 1; r < rings; ++r) {
        int idx = std::min(r, 11);
        ringCounts[r] = (nSides == 6) ? HEX_SECTORS[idx] : ((nSides == 4) ? SQ_SECTORS[idx] : TRI_SECTORS[idx]);
    }

    const float outerR = static_cast<float>(rings);
    std::vector<std::vector<int>> ringIds(rings);

    // Ring 0: Center Concentric Polygon Hub
    {
        Cell c;
        c.id = 0; c.row = 0; c.col = 0; c.numSectors = 1; c.cx = 0.0f; c.cy = 0.0f;
        for (int k = 0; k < nSides; ++k) {
            float a = angleOff + (static_cast<float>(k) / nSides) * kTwoPi;
            float r1 = (1.0f / rings) * outerR;
            c.poly.push_back({r1 * std::cos(a) * aspectX, r1 * std::sin(a)});
        }
        cells_.push_back(std::move(c));
        ringIds[0].push_back(0);
    }

    // Rings 1..rings-1
    for (int r = 1; r < rings; ++r) {
        int cnt = ringCounts[r];
        float rInFrac  = static_cast<float>(r) / static_cast<float>(rings);
        float rOutFrac = static_cast<float>(r + 1) / static_cast<float>(rings);
        float rMidFrac = (static_cast<float>(r) + 0.5f) / static_cast<float>(rings);
        ringIds[r].resize(cnt);

        for (int s = 0; s < cnt; ++s) {
            int id = static_cast<int>(cells_.size());
            ringIds[r][s] = id;
            float a0 = angleOff + (static_cast<float>(s) / cnt) * kTwoPi;
            float a1 = angleOff + (static_cast<float>(s + 1) / cnt) * kTwoPi;
            float am = 0.5f * (a0 + a1);
            float rm = rMidFrac * polyRadius(am, outerR, nSides, angleOff);

            Cell c;
            c.id = id; c.row = r; c.col = s; c.numSectors = cnt;
            c.cx = rm * std::cos(am) * aspectX;
            c.cy = rm * std::sin(am);

            auto inArc  = buildPolyArcPoints(rInFrac,  a0, a1, nSides, angleOff, outerR, aspectX);
            auto outArc = buildPolyArcPoints(rOutFrac, a1, a0, nSides, angleOff, outerR, aspectX);
            c.poly.clear();
            c.poly.reserve(inArc.size() + outArc.size());
            for (const auto& pt : inArc)  c.poly.push_back(pt);
            for (const auto& pt : outArc) c.poly.push_back(pt);
            cells_.push_back(std::move(c));
        }
    }

    // Wire Ring 0 <-> Ring 1
    {
        int cnt1 = ringCounts[1];
        float rFrac = 1.0f / static_cast<float>(rings);
        for (int s = 0; s < cnt1; ++s) {
            int nb = ringIds[1][s];
            float a0 = angleOff + (static_cast<float>(s) / cnt1) * kTwoPi;
            float a1 = angleOff + (static_cast<float>(s + 1) / cnt1) * kTwoPi;
            auto seg = buildPolyArcPoints(rFrac, a0, a1, nSides, angleOff, outerR, aspectX);
            cells_[0].edges.push_back({nb, seg, true, false, false, false});
            cells_[nb].edges.push_back({0, seg, true, false, false, false});
        }
    }

    // Wire Ring r <-> Ring r (CW/CCW) and Ring r <-> Ring r+1 (or outer polygon frame!)
    for (int r = 1; r < rings; ++r) {
        int cnt = ringCounts[r];
        float rInFrac  = static_cast<float>(r) / static_cast<float>(rings);
        float rOutFrac = static_cast<float>(r + 1) / static_cast<float>(rings);

        for (int s = 0; s < cnt; ++s) {
            int id = ringIds[r][s];
            int cwNb  = ringIds[r][(s + 1) % cnt];
            int ccwNb = ringIds[r][(s + cnt - 1) % cnt];
            float a0 = angleOff + (static_cast<float>(s) / cnt) * kTwoPi;
            float a1 = angleOff + (static_cast<float>(s + 1) / cnt) * kTwoPi;

            float pR1 = polyRadius(a1, outerR, nSides, angleOff);
            float pR0 = polyRadius(a0, outerR, nSides, angleOff);
            Vec2 cwIn  = {rInFrac  * pR1 * std::cos(a1) * aspectX, rInFrac  * pR1 * std::sin(a1)};
            Vec2 cwOut = {rOutFrac * pR1 * std::cos(a1) * aspectX, rOutFrac * pR1 * std::sin(a1)};
            Vec2 ccIn  = {rInFrac  * pR0 * std::cos(a0) * aspectX, rInFrac  * pR0 * std::sin(a0)};
            Vec2 ccOut = {rOutFrac * pR0 * std::cos(a0) * aspectX, rOutFrac * pR0 * std::sin(a0)};

            cells_[id].edges.push_back({cwNb,  {cwIn, cwOut}, true, false, false, false});
            cells_[id].edges.push_back({ccwNb, {ccIn, ccOut}, true, false, false, false});

            if (r == rings - 1) {
                auto outerSeg = buildPolyArcPoints(rOutFrac, a0, a1, nSides, angleOff, outerR, aspectX);
                cells_[id].edges.push_back({-1, outerSeg, true, true, false, false});
            } else {
                int nextCnt = ringCounts[r + 1];
                int ratio = nextCnt / cnt;
                for (int k = 0; k < ratio; ++k) {
                    int os = s * ratio + k;
                    int outNb = ringIds[r + 1][os];
                    float oa0 = angleOff + (static_cast<float>(os) / nextCnt) * kTwoPi;
                    float oa1 = angleOff + (static_cast<float>(os + 1) / nextCnt) * kTwoPi;
                    auto seg = buildPolyArcPoints(rOutFrac, oa0, oa1, nSides, angleOff, outerR, aspectX);
                    cells_[id].edges.push_back({outNb, seg, true, false, false, false});
                    cells_[outNb].edges.push_back({id, seg, true, false, false, false});
                }
            }
        }
    }
    avgCellSpan = std::cos(kPi / static_cast<float>(nSides));
}

void Grid::pruneToLargestComponent() {
    int n = count();
    if (n <= 1) return;
    std::vector<int> comp(n, -1);
    int bestComp = -1, bestSize = 0, compId = 0;

    for (int i = 0; i < n; ++i) {
        if (comp[i] >= 0) continue;
        std::queue<int> q;
        q.push(i); comp[i] = compId;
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
    if (cells_.empty()) { minX = minY = 0.0f; maxX = maxY = 1.0f; return; }
    minX = minY = 1e9f;
    maxX = maxY = -1e9f;
    for (const auto& c : cells_) {
        for (const auto& p : c.poly) {
            minX = std::min(minX, p.x); maxX = std::max(maxX, p.x);
            minY = std::min(minY, p.y); maxY = std::max(maxY, p.y);
        }
        for (const auto& e : c.edges) {
            for (const auto& p : e.pts) {
                minX = std::min(minX, p.x); maxX = std::max(maxX, p.x);
                minY = std::min(minY, p.y); maxY = std::max(maxY, p.y);
            }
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
    if (e.isGuardrail) return;
    if (e.neighbor < 0) { e.wall = true; return; }
    e.wall = walled;
    int rev = findEdgeTo(e.neighbor, a);
    if (rev >= 0) cells_[e.neighbor].edges[rev].wall = walled;
}

bool Grid::createWeaveCrossing(int bridgeId, int overEdgeA, int overEdgeB, int underEdgeA, int underEdgeB) {
    if (bridgeId < 0 || bridgeId >= count()) return false;
    const Cell& mConst = cells_[bridgeId];
    if (mConst.isOver || mConst.isUnder) return false;
    int nE = static_cast<int>(mConst.edges.size());
    if (overEdgeA < 0 || overEdgeA >= nE || overEdgeB < 0 || overEdgeB >= nE) return false;
    if (underEdgeA < 0 || underEdgeA >= nE || underEdgeB < 0 || underEdgeB >= nE) return false;
    if (overEdgeA == overEdgeB || underEdgeA == underEdgeB) return false;

    int oA = mConst.edges[overEdgeA].neighbor;
    int oB = mConst.edges[overEdgeB].neighbor;
    int uA = mConst.edges[underEdgeA].neighbor;
    int uB = mConst.edges[underEdgeB].neighbor;
    if (oA < 0 || oB < 0 || uA < 0 || uB < 0) return false;
    if (oA == oB || uA == uB || oA == uA || oA == uB || oB == uA || oB == uB) return false;

    // Strict spacing: never place two Weave crossings directly adjacent to each other!
    for (const auto& e : mConst.edges) {
        if (e.neighbor >= 0 && (cells_[e.neighbor].isOver || cells_[e.neighbor].isUnder)) {
            return false;
        }
    }
    int revA = findEdgeTo(uA, bridgeId);
    int revB = findEdgeTo(uB, bridgeId);
    if (revA < 0 || revB < 0) return false;

    // Spawn dedicated Under-Tunnel cell U (non-intersecting 3D topology: uA <-> U <-> uB!)
    int underId = static_cast<int>(cells_.size());
    Cell u;
    u.id = underId;
    u.row = mConst.row;
    u.col = mConst.col;
    u.cx = mConst.cx;
    u.cy = mConst.cy;
    u.visited = true;
    u.isUnder = true;
    u.partnerId = bridgeId;

    CellEdge euA;
    euA.neighbor = uA;
    euA.pts = mConst.edges[underEdgeA].pts;
    euA.wall = false;
    euA.isOuter = false;
    CellEdge euB;
    euB.neighbor = uB;
    euB.pts = mConst.edges[underEdgeB].pts;
    euB.wall = false;
    euB.isOuter = false;
    u.edges.push_back(std::move(euA));
    u.edges.push_back(std::move(euB));
    cells_.push_back(std::move(u));

    // Re-wire uA and uB to connect openly into U instead of M
    cells_[uA].edges[revA].neighbor = underId;
    cells_[uA].edges[revA].wall = false;
    cells_[uB].edges[revB].neighbor = underId;
    cells_[uB].edges[revB].wall = false;

    // Lock M's tunnel-side edges as raised bridge guardrails (impassable from overpass!)
    Cell& m = cells_[bridgeId];
    m.isBridge = true;
    m.isOver = true;
    m.partnerId = underId;
    m.overA = oA; m.overB = oB;
    m.underA = uA; m.underB = uB;
    m.underEdgeA = underEdgeA;
    m.underEdgeB = underEdgeB;

    m.edges[underEdgeA].wall = true;
    m.edges[underEdgeA].isOuter = false;
    m.edges[underEdgeA].isGuardrail = true;
    m.edges[underEdgeA].neighbor = -1;

    m.edges[underEdgeB].wall = true;
    m.edges[underEdgeB].isOuter = false;
    m.edges[underEdgeB].isGuardrail = true;
    m.edges[underEdgeB].neighbor = -1;

    hasWeave = true;
    return true;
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

int Grid::bestEdgeInDir(int cellId, float dx, float dy, bool openOnly, float minDot, int prevCellId) const {
    if (cellId < 0 || cellId >= count()) return -1;
    float len = std::hypot(dx, dy);
    if (len < 1e-4f) return -1;
    dx /= len; dy /= len;

    const Cell& c = cells_[cellId];
    bool angledMesh = (builtMesh != MazeMesh::Square) &&
                      !(builtMesh == MazeMesh::Auto && (builtShape == MazeShape::Square || builtShape == MazeShape::Rectangle));
    int best = -1;
    float bestScore = minDot;

    for (int i = 0; i < static_cast<int>(c.edges.size()); ++i) {
        const CellEdge& e = c.edges[i];
        if (openOnly && (e.wall || e.neighbor < 0)) continue;

        float vx = 0.0f, vy = 0.0f;
        if (e.neighbor >= 0) {
            vx = cells_[e.neighbor].cx - c.cx;
            vy = cells_[e.neighbor].cy - c.cy;
        } else {
            Vec2 m = e.midpoint();
            vx = m.x - c.cx;
            vy = m.y - c.cy;
        }
        float vlen = std::hypot(vx, vy);
        if (vlen < 1e-5f) continue;
        float dot = (vx / vlen) * dx + (vy / vlen) * dy;
        if (dot <= minDot) continue;
        // Gently deprioritize immediate backtracking on polar/hex/tri junctions when a forward door aligns
        float score = dot - ((openOnly && angledMesh && prevCellId >= 0 && e.neighbor == prevCellId && dot < 0.94f) ? 0.20f : 0.0f);
        if (score > bestScore) { bestScore = score; best = i; }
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

int Grid::shortestDistance(int start, int target, bool allowClosedWalls, int maxDist) const {
    if (start < 0 || target < 0 || start >= count() || target >= count()) return -1;
    if (start == target) return 0;
    std::vector<int> dist(count(), -1);
    std::queue<int> q;
    dist[start] = 0;
    q.push(start);
    while (!q.empty()) {
        int cur = q.front();
        q.pop();
        int d = dist[cur];
        if (d >= maxDist) continue;
        int nd = d + 1;
        for (const auto& e : cells_[cur].edges) {
            if (e.neighbor < 0 || dist[e.neighbor] >= 0) continue;
            if (!allowClosedWalls && e.wall) continue;
            if (e.neighbor == target) return nd;
            dist[e.neighbor] = nd;
            q.push(e.neighbor);
        }
    }
    return -1;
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

    int seedCell = 0;
    for (int tries = 0; tries < 24; ++tries) {
        int cand = rng.nextInt(0, n);
        if (!cells_[cand].isOver && !cells_[cand].isUnder) { seedCell = cand; break; }
    }
    auto d0 = bfsDistances(seedCell);
    int endA = seedCell;
    for (int i = 0; i < n; ++i) {
        if (!cells_[i].isOver && !cells_[i].isUnder && d0[i] > d0[endA]) endA = i;
    }
    auto dA = bfsDistances(endA);
    int endB = endA;
    for (int i = 0; i < n; ++i) {
        if (!cells_[i].isOver && !cells_[i].isUnder && dA[i] > dA[endB]) endB = i;
    }
    int maxDiam = std::max(1, dA[endB]);

    if (challenge < 35) {
        startId = endA;
        int targetDist = std::max(2, static_cast<int>(maxDiam * (0.45 + 0.01 * challenge)));
        int best = endB, bestDiff = 1000000;
        for (int i = 0; i < n; ++i) {
            if (i == startId || dA[i] < 0 || cells_[i].isOver || cells_[i].isUnder) continue;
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
        for (int k = 0; k < std::min(10, n); ++k) {
            int cand = rng.nextInt(0, n);
            if (!cells_[cand].isOver && !cells_[cand].isUnder) starts.push_back(cand);
        }
        double maxGeom = std::hypot(static_cast<double>(maxX - minX), static_cast<double>(maxY - minY));
        for (int s : starts) {
            auto ds = bfsDistances(s);
            const Cell& cs = cells_[s];
            for (int g = 0; g < n; ++g) {
                if (g == s || ds[g] < maxDiam * 0.56 || cells_[g].isOver || cells_[g].isUnder) continue;
                const Cell& cg = cells_[g];
                double geom = std::hypot(static_cast<double>(cs.cx - cg.cx), static_cast<double>(cs.cy - cg.cy));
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
