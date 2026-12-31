#pragma once
#include <vector>
#include <string>
#include "maze_config.hpp"
#include "rng.hpp"

struct Vec2 {
    float x = 0.0f;
    float y = 0.0f;
};

struct CellEdge {
    int neighbor = -1; // target cell id, or -1 if outer boundary wall
    std::vector<Vec2> pts; // 2 points for straight walls, 3+ points for smooth Circle arcs & Star contours!
    bool wall = true;
    bool isOuter = true;
    bool revealed = false;
    bool isTurnstile = false;
    bool isGuardrail = false;

    Vec2 midpoint() const {
        if (pts.empty()) return {0.0f, 0.0f};
        if (pts.size() == 2) return {0.5f * (pts[0].x + pts[1].x), 0.5f * (pts[0].y + pts[1].y)};
        if (pts.size() % 2 == 0) {
            size_t m = pts.size() / 2;
            return {0.5f * (pts[m - 1].x + pts[m].x), 0.5f * (pts[m - 1].y + pts[m].y)};
        }
        return pts[pts.size() / 2];
    }
};

struct Cell {
    int id = -1;
    int row = 0;
    int col = 0;
    int numSectors = 1;
    float cx = 0.0f;
    float cy = 0.0f;
    std::vector<Vec2> poly;
    std::vector<CellEdge> edges;
    bool visited = false;

    // Star Hunt collectible state
    bool hasItem = false;
    int itemOrder = 0;
    bool origHasItem = false;
    int origItemOrder = 0;

    // True 3D Weave Over/Under bridge topology
    bool isBridge = false; // true on Overpass cell M
    bool isOver   = false; // true on Overpass cell M
    bool isUnder  = false; // true on dedicated Under-Tunnel cell U
    int partnerId = -1;    // M <-> U partner link
    int overA = -1, overB = -1;
    int underA = -1, underB = -1;
    int underEdgeA = -1, underEdgeB = -1;
};

class Grid {
public:
    Grid() = default;

    void buildGeometry(MazeShape shape, MazeMesh mesh, int size);

    int count() const { return static_cast<int>(cells_.size()); }
    int logicalRows() const { return logicalRows_; }
    int logicalCols() const { return logicalCols_; }
    Cell& at(int idx) { return cells_[idx]; }
    const Cell& at(int idx) const { return cells_[idx]; }

    void setWall(int a, int edgeIdx, bool walled);
    void linkCells(int a, int b);
    void unlinkCells(int a, int b);
    int findEdgeTo(int a, int b) const;
    bool areLinked(int a, int b) const;
    bool createWeaveCrossing(int bridgeId, int overEdgeA, int overEdgeB, int underEdgeA, int underEdgeB);

    int bestEdgeInDir(int cellId, float dx, float dy, bool openOnly, float minDot = 0.30f, int prevCellId = -1) const;

    std::vector<int> bfsDistances(int startId) const;
    std::vector<int> shortestPath(int startId, int targetId) const;
    int shortestDistance(int startId, int targetId, bool allowClosedWalls = false, int maxDist = 14) const;
    int optimalSteps(int startId, int targetId) const;
    bool isReachable(int startId, int targetId) const;

    void randomizeStartAndGoal(SeededRandom& rng, int challenge);
    void resetItemsAndReveals();

    float minX = 0.0f, maxX = 1.0f, minY = 0.0f, maxY = 1.0f;
    float avgCellSpan = 1.0f;
    void computeBounds();

    int startId = 0;
    int goalId = 0;
    int idealSteps = 1;
    int totalItems = 0;
    bool hasWeave = false;
    MazeShape builtShape = MazeShape::Square;
    MazeMesh builtMesh = MazeMesh::Auto;

private:
    void buildSquareGrid(int rows, int cols, MazeShape maskShape);
    void buildTrueTriangleGrid(int size);
    void buildTrueHexagonGrid(int size);
    void buildMaskedHexGrid(int size, MazeShape maskShape);
    void buildMaskedTriGrid(int size, MazeShape maskShape);
    void buildPolarGrid(int size, bool isStar);
    void buildRadialPolyGrid(int size, int sides, float aspectX, float angleOff);
    void pruneToLargestComponent();

    int logicalRows_ = 0;
    int logicalCols_ = 0;
    std::vector<Cell> cells_;
};
