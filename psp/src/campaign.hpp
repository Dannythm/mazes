#pragma once
#include <SDL.h>
#include <array>
#include <string>
#include <unordered_set>
#include <vector>
#include "maze_config.hpp"
#include "save.hpp"

inline constexpr int STORY_MAIN_WORLDS = 20;
inline constexpr int STORY_MAX_WORLDS  = 21;
inline constexpr int STORY_TOTAL_LEVELS = 650;
inline constexpr int STORY_MAX_STARS    = 1950;

struct WorldBiomeColors {
    SDL_Color bg;
    SDL_Color wall;
    SDL_Color outer;
    SDL_Color trail;
    SDL_Color accent;
};

struct StoryWorldInfo {
    int id;         // 1..21
    int act;        // 1..5
    bool isBonus;   // true for World 21 (unlocks with World 16 / Act IV)
    int levelCount; // 10..150
    const char* name;
    const char* subtitle;
    const char* debutTag;
    const char* debutTip;
    const char* unlockLabel;
    WallStyle wallStyle;
    WorldBiomeColors darkBiome;
    WorldBiomeColors lightBiome;
};

struct ProfileUnlocks {
    std::unordered_set<int> worldsMastered;
    std::array<bool, SHAPE_COUNT> shapes{};
    std::array<bool, MESH_COUNT> meshes{};
    std::array<bool, WALL_STYLE_COUNT> wallStyles{};
    std::array<bool, 3> styles{};
    std::array<bool, 24> musicTracks{};

    // 13 Modifiers
    bool loops = false;
    bool weave = false;
    bool fog = false;
    bool invisible = false;
    bool collectibles = false;
    bool paintSwirl = false;
    bool rotating = false;
    bool shifting = false;
    bool turnstiles = false;
    bool sliding = false;
    bool slitherWalls = false;
    bool catMouse = false;
    bool snake = false;

    static int requiredWorldForShape(MazeShape s);
    static int requiredWorldForMesh(MazeMesh m);
    static int requiredWorldForWallStyle(WallStyle w);
    static int requiredWorldForStyle(MazeStyle s);
    static int requiredWorldForModifier(const std::string& modKey);
    static int requiredWorldForMusic(int trackId);
};

enum class AchCategory { Milestone = 0, Story = 1, Mechanic = 2, Custom = 3 };
enum class AchTier     { Normal = 0, Hard = 1, Brutal = 2, Mythic = 3 };

struct AchievementEntry {
    std::string id;
    AchCategory category;
    AchTier tier;
    std::string name;
    std::string desc;
    bool unlocked = false;
};

struct AchievementReport {
    std::vector<AchievementEntry> all;
    int earnedCount = 0;
    int totalCount = 0;
    std::unordered_set<std::string> earnedIds;
};

struct CustomSolveRunStats {
    int moves = 0;
    float timeSec = 0.0f;
    int resets = 0;
    int stars = 0;
    int percentile = 0;
    int idealSteps = 0;
    int difficultyScore = 0;
    int itemsTotal = 0;
};

namespace campaign {

const StoryWorldInfo& getWorld(int worldId);
int getWorldLevelCount(int worldId);
int getRequiredStarsForWorld(int worldId);
bool isWorldUnlocked(const PlayerProfile& p, int worldId, bool devMode = false);
std::string getActLabel(int act);
std::string getWorld21TierLabel(int level);
std::string getWorld20TierLabel(int level);

MazeConfig getStoryLevelConfig(int worldId, int level);
std::vector<std::string> getLevelBadges(const MazeConfig& cfg);

ProfileUnlocks computeUnlocks(const PlayerProfile& p, bool devMode = false);

// Evaluates all 154 achievements (matching web storyCampaign.js 1:1!)
AchievementReport computeAchievements(const PlayerProfile& p);

// Awards persisted mechanic + custom feat achievements on solve and returns newly unlocked titles!
std::vector<std::string> evaluateAndRecordSolveFeats(
    PlayerProfile& p, const MazeConfig& cfg, const CustomSolveRunStats& stats,
    const std::unordered_set<std::string>& beforeIds);

} // namespace campaign
