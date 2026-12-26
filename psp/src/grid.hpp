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
    Vec2 p1{};
    Vec2 p2{};
    bool wall = true;
    bool isOuter = true;
    bool revealed = false;
    bool isTurnstile = false;
};

struct Cell {
    int id = -1;
    int row = 0;
    int col = 0;
    float cx = 0.0f;
    float cy = 0.0f;
    std::vector<Vec2> poly;
    std::vector<CellEdge> edges;
    bool visited = false;

    // Star Hunt collectible state
    bool hasItem = false;
    int itemOrder = 0; // 0 = any order, 1..N = ordered
    bool origHasItem = false;
    int origItemOrder = 0;

    // 3D Weave Over/Under bridge metadata
    bool isBridge = false;
    int overA = -1, overB = -1;
    int underA = -1, underB = -1;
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

    // Link / unlink by edge index on cell `a` (automatically mirrors reciprocal edge on neighbor)
    void setWall(int a, int edgeIdx, bool walled);
    void linkCells(int a, int b);
    void unlinkCells(int a, int b);
    int findEdgeTo(int a, int b) const;
    bool areLinked(int a, int b) const;

    // Navigation helper: best open or walled edge matching unit direction (dx, dy)
    int bestEdgeInDir(int cellId, float dx, float dy, bool openOnly, float minDot = 0.32f) const;

    // Graph queries
    std::vector<int> bfsDistances(int startId) const;
    std::vector<int> shortestPath(int startId, int targetId) const;
    int optimalSteps(int startId, int targetId) const;
    bool isReachable(int startId, int targetId) const;

    void randomizeStartAndGoal(SeededRandom& rng, int challenge);
    void resetItemsAndReveals();

    // Bounds & average cell size in world units
    float minX = 0.0f, maxX = 1.0f, minY = 0.0f, maxY = 1.0f;
    float avgCellSpan = 1.0f;
    void computeBounds();

    int startId = 0;
    int goalId = 0;
    int idealSteps = 1;
    int totalItems = 0;
    MazeShape builtShape = MazeShape::Square;
    MazeMesh builtMesh = MazeMesh::Auto;

private:
    void buildSquareGrid(int rows, int cols, MazeShape maskShape);
    void buildHexGrid(int size, MazeShape maskShape);
    void buildTriGrid(int size, MazeShape maskShape);
    void buildPolarCircle(int rings);
    void pruneToLargestComponent();

    int logicalRows_ = 0;
    int logicalCols_ = 0;
    std::vector<Cell> cells_;
};
