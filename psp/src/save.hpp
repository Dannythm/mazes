#pragma once
#include <array>
#include <string>
#include <unordered_map>
#include <unordered_set>
#include <vector>
#include "maze_config.hpp"

enum class ThemeId {
    Space = 0,
    Magic = 1,
    Forest = 2,
    Sunset = 3
};

enum class AvatarId {
    Unicorn = 0,
    Fairy = 1,
    Wand = 2,
    Rocket = 3,
    Dino = 4,
    Car = 5
};

inline constexpr int THEME_COUNT = 4;
inline constexpr int AVATAR_COUNT = 6;
inline constexpr int MAX_PROFILES = 6;

const char* themeKey(ThemeId t);
const char* themeDisplayName(ThemeId t);
ThemeId themeFromKey(const std::string& k);

const char* avatarKey(AvatarId a);
const char* avatarDisplayName(AvatarId a);
AvatarId avatarFromKey(const std::string& k);

struct CustomRecord {
    std::string key; // e.g. "square_12_50_1266974"
    MazeShape shape = MazeShape::Square;
    int size = 10;
    int challenge = 50;
    std::string seed = "1266974";
    int bestStars = 0;
    int bestMoves = 0;
    float bestTimeSec = 0.0f;
    int bestPercentile = 0;
};

struct AppSettings {
    bool soundMuted = false;
    bool musicMuted = false;
    bool autoZoomLarge = true;
    int analogSensitivity = 1; // 0=Low, 1=Medium, 2=High
    WallStyle defaultWallStyle = WallStyle::Round;
};

struct PlayerProfile {
    std::string id = "p1";
    std::string name = "Explorer";
    AvatarId avatar = AvatarId::Dino;
    ThemeId theme = ThemeId::Space;

    int totalSolved = 0;
    int totalMoves = 0;
    int totalTimeSec = 0;
    int totalMiceCaught = 0;
    int totalSnakesBeat = 0;

    // All 650 Story Stages keyed as "ch<1..21>_lvl<1..150>" -> 1..3 stars
    std::unordered_map<std::string, int> storyStars;

    // Persisted feat & mechanic achievement IDs
    std::unordered_set<std::string> earnedAchievements;

    // Best custom maze records (up to 30 most notable, replayable!)
    std::vector<CustomRecord> customRecords;

    int getLevelStars(int worldId, int level) const;
    void setLevelStars(int worldId, int level, int stars);
    int totalStoryStars() const;
    int worldStars(int worldId, int levelCount) const;
    int highestUnlockedLevel(int worldId, int levelCount) const;
};

struct SaveData {
    std::vector<PlayerProfile> profiles;
    int activeIndex = 0;
    AppSettings settings;

    PlayerProfile& active() {
        if (profiles.empty()) {
            PlayerProfile p;
            profiles.push_back(p);
            activeIndex = 0;
        }
        if (activeIndex < 0 || activeIndex >= static_cast<int>(profiles.size())) {
            activeIndex = 0;
        }
        return profiles[activeIndex];
    }

    const PlayerProfile& active() const {
        return profiles[activeIndex];
    }
};

class SaveManager {
public:
    static std::string defaultSavePath();
    static void initDefaults(SaveData& data);
    static bool load(SaveData& out, const std::string& path = "");
    static bool save(const SaveData& data, const std::string& path = "");
};
