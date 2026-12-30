#pragma once
#include "grid.hpp"
#include "maze_config.hpp"
#include "rng.hpp"

class MazeGenerator {
public:
    static void generate(Grid& grid, const MazeConfig& cfg);

private:
    static int carveGrowingTree(Grid& grid, SeededRandom& rng, MazeStyle style, int challenge, bool weave);
    static void carveWilsons(Grid& grid, SeededRandom& rng);
    static double evaluateCognitiveDifficulty(const Grid& grid, int challenge);
    static void applyTrapLoops(Grid& grid, SeededRandom& rng, int challenge);
    static void applyDeceptiveMultiPaths(Grid& grid, SeededRandom& rng, int challenge);
    static void applyWeaveBridges(Grid& grid, SeededRandom& rng, int challenge);
    static void placeCollectibles(Grid& grid, SeededRandom& rng, const MazeConfig& cfg);
    static int computeIdealStepsWithItems(const Grid& grid, const MazeConfig& cfg);
};
