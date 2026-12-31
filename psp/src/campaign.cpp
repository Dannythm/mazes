#include "campaign.hpp"
#include <algorithm>
#include <cmath>
#include <cstdio>

namespace campaign {

namespace {

static const StoryWorldInfo WORLDS[STORY_MAX_WORLDS] = {
    {1, 1, false, 10, "Magic Forest", "Classic square & rectangle paths",
     "Square & Rect", "Guide your explorer to the Trophy!",
     "Rect Shape, Winding/Branchy & Neon/Double Walls", WallStyle::Round,
     {{14,34,26,255},{85,239,196,255},{0,184,148,255},{255,234,167,255},{39,174,96,255}},
     {{242,251,245,255},{46,139,87,255},{30,107,67,255},{243,156,18,255},{39,174,96,255}}},

    {2, 1, false, 12, "Honeycomb Meadow", "Hexagon & triangle geometry",
     "Hex & Triangle", "Watch 6-way honeycomb corners and triangle slopes!",
     "Hexagon & Triangle Shapes", WallStyle::Crisp,
     {{38,27,18,255},{253,203,110,255},{225,112,85,255},{116,185,255,255},{230,126,34,255}},
     {{255,250,240,255},{211,84,0,255},{179,71,0,255},{142,68,173,255},{230,126,34,255}}},

    {3, 1, false, 15, "Starlight Ring", "Orbits, 5-point stars & radial hexagons",
     "Circle, Star & Radial Hex", "Follow concentric rings & logo-style Radial Hexagons!",
     "Circle, Star & Radial Mesh", WallStyle::Round,
     {{16,29,46,255},{116,185,255,255},{9,132,227,255},{253,121,168,255},{41,128,185,255}},
     {{240,247,255,255},{41,128,185,255},{26,82,118,255},{232,67,147,255},{41,128,185,255}}},

    {4, 1, false, 15, "Starlight Harvest", "Pac-Man stars & 1->2->3 hunts",
     "Star Hunt", "Collect every golden star to unlock the Trophy!",
     "Star Hunt Mode (Any Order & 1->2->3)", WallStyle::Crisp,
     {{36,32,18,255},{246,229,141,255},{249,202,36,255},{0,206,201,255},{243,156,18,255}},
     {{255,253,242,255},{183,121,31,255},{151,90,22,255},{0,168,168,255},{243,156,18,255}}},

    {5, 1, false, 18, "Winding Bridges", "Trap loops & 3D over-under bridges",
     "Weave & Loops", "Cross OVER bridges and dive UNDER tunnels!",
     "Trap Loops & 3D Weave Bridges", WallStyle::Double,
     {{29,20,41,255},{195,155,211,255},{165,105,189,255},{85,239,196,255},{142,68,173,255}},
     {{248,242,255,255},{125,60,152,255},{91,44,111,255},{22,160,133,255},{142,68,173,255}}},

    {6, 2, false, 15, "Lantern Mist", "Flashlight exploration in the dark",
     "Fog Mode", "Only corridors near your lantern are visible!",
     "Fog Mode (+ Ghost Trace Maps)", WallStyle::Neon,
     {{13,21,30,255},{129,236,236,255},{0,206,201,255},{253,203,110,255},{52,152,219,255}},
     {{238,243,248,255},{52,73,94,255},{44,62,80,255},{230,126,34,255},{52,73,94,255}}},

    {7, 2, false, 16, "Swirling Canvas", "Liquid paint marbling & spinning boards",
     "Swirl & Rotate", "The walls shimmer like mixing paints and slowly spin!",
     "Paint Swirl & Rotating Mazes", WallStyle::Round,
     {{38,17,33,255},{253,121,168,255},{232,67,147,255},{0,206,201,255},{232,67,147,255}},
     {{255,240,246,255},{194,24,91,255},{136,14,79,255},{0,151,230,255},{232,67,147,255}}},

    {8, 2, false, 18, "Shifting Tides", "Living waves & custom masked meshes",
     "Shifting & Meshes", "Corridor walls ripple open and shut to the musical beat!",
     "Shifting Waves & Custom Sq/Hex/Tri Meshes", WallStyle::Neon,
     {{12,34,51,255},{72,219,251,255},{0,168,255,255},{255,159,243,255},{0,168,255,255}},
     {{237,250,255,255},{0,119,182,255},{2,62,138,255},{255,107,107,255},{0,168,255,255}}},

    {9, 2, false, 20, "Clockwork Vault", "Beat-synced rotating brass turnstiles",
     "Turnstiles", "Listen to the tick-tock! Brass doors rotate on the beat!",
     "Clockwork Turnstile Doors", WallStyle::Double,
     {{33,25,18,255},{221,184,146,255},{176,137,104,255},{85,239,196,255},{184,134,11,255}},
     {{251,246,236,255},{127,85,57,255},{88,47,14,255},{42,157,143,255},{184,134,11,255}}},

    {10, 2, false, 20, "Conveyor Citadel", "Multi-axis sliding lanes & rings",
     "Sliding Lanes", "Entire lanes slide in opposite directions — time your move!",
     "Multi-Axis Sliding Lanes", WallStyle::Crisp,
     {{13,38,34,255},{85,239,196,255},{0,184,148,255},{250,177,160,255},{0,184,148,255}},
     {{237,253,249,255},{0,137,107,255},{0,95,75,255},{225,112,85,255},{0,184,148,255}}},

    {11, 3, false, 20, "Cat & Mouse Chase", "Outsmart the runaway mouse",
     "Cat & Mouse", "The Goal Mouse flees into safe loops! Corner it!",
     "Cat & Mouse Chase Mode", WallStyle::Round,
     {{41,21,20,255},{255,118,117,255},{214,48,49,255},{116,185,255,255},{225,112,85,255}},
     {{255,245,242,255},{192,57,43,255},{146,43,33,255},{9,132,227,255},{225,112,85,255}}},

    {12, 3, false, 22, "Serpent Sanctum", "Outrun the corridor-hunting snake",
     "Maze Snake", "A living snake stalks the maze! Use loops to dodge it!",
     "Maze Snake Hunter Mode", WallStyle::Neon,
     {{14,36,22,255},{46,204,113,255},{39,174,96,255},{253,203,110,255},{46,204,113,255}},
     {{239,252,242,255},{30,132,73,255},{20,90,50,255},{211,84,0,255},{46,204,113,255}}},

    {13, 3, false, 24, "Slither Spire", "Every wall crawls like a snake",
     "Slither Walls", "Internal walls crawl continuously — read the gaps ahead!",
     "Slither Walls Mode", WallStyle::Crisp,
     {{27,16,38,255},{162,155,254,255},{108,92,231,255},{85,239,196,255},{155,89,182,255}},
     {{247,240,255,255},{108,52,131,255},{74,35,90,255},{0,184,148,255},{155,89,182,255}}},

    {14, 3, false, 24, "Shadow Harvest", "Fog + Numbered Stars + 3D Bridges",
     "Fog + 1->2->3 + Weave", "Map darkened bridges to hunt numbered stars in order!",
     "Invisible Walls Mode (Reveal, Pulse & Pure!)", WallStyle::Double,
     {{18,15,36,255},{156,136,255,255},{95,39,205,255},{255,234,167,255},{95,39,205,255}},
     {{241,239,252,255},{52,31,151,255},{34,19,107,255},{243,156,18,255},{95,39,205,255}}},

    {15, 3, false, 26, "Clockwork Drift", "Turnstiles + Swirl + Custom Meshes",
     "Doors + Rotate + Swirl", "Time your dash to the beat through spinning brass doors!",
     "Title: Clockwork Architect", WallStyle::Double,
     {{36,22,13,255},{240,147,43,255},{230,126,34,255},{116,185,255,255},{230,126,34,255}},
     {{253,244,235,255},{160,64,0,255},{110,44,0,255},{41,128,185,255},{230,126,34,255}}},

    {16, 4, false, 28, "Cryptex Chase", "Multi-axis Sliding + Stars + Mouse",
     "Slide + Stars + Mouse", "Ride conveyors to gather stars, then ambush the Mouse!",
     "Title: Cryptex Hunter (+ Unlocks Bonus DLC W21!)", WallStyle::Neon,
     {{12,23,43,255},{0,210,211,255},{1,163,164,255},{255,107,107,255},{0,151,230,255}},
     {{238,247,255,255},{25,42,86,255},{12,24,54,255},{232,65,24,255},{0,151,230,255}}},

    {17, 4, false, 30, "Viper's Hunt", "Beat the hunting Snake to the Mouse!",
     "Snake vs. Mouse", "Race the Snake to the Mouse — if it eats it first, Game Over!",
     "Title: Apex Predator", WallStyle::Neon,
     {{36,15,18,255},{255,82,82,255},{179,57,57,255},{51,217,178,255},{214,48,49,255}},
     {{255,240,240,255},{179,57,57,255},{124,29,29,255},{34,112,147,255},{214,48,49,255}}},

    {18, 4, false, 32, "Living Eclipse", "Slither Walls + Shifting + Fog",
     "Slither + Shift + Fog", "Every corridor shifts and slithers inside the mist!",
     "Title: Eclipse Walker", WallStyle::Neon,
     {{16,14,36,255},{126,214,223,255},{72,52,212,255},{255,190,118,255},{108,92,231,255}},
     {{242,240,250,255},{72,52,212,255},{48,51,107,255},{235,77,75,255},{108,92,231,255}}},

    {19, 4, false, 35, "Nightmare Labyrinth", "Wall-carving Snake + Rotating + 1->2->3",
     "Nightmare Snake (>85%)", "The Nightmare Snake carves straight through walls!",
     "Title: Nightmare Conqueror", WallStyle::Double,
     {{36,15,10,255},{255,121,63,255},{194,54,22,255},{112,161,255,255},{232,65,24,255}},
     {{255,243,237,255},{194,54,22,255},{127,29,11,255},{0,151,230,255},{232,65,24,255}}},

    {20, 4, false, 100, "Apex Pantheon", "100-Level Grand Master Pantheon!",
     "100-Level Finale", "10 Gauntlet Tiers combining every shape, mesh & mode!",
     "Title: Grand Master Explorer", WallStyle::Neon,
     {{30,26,13,255},{255,211,42,255},{255,168,1,255},{255,107,129,255},{241,196,15,255}},
     {{255,253,240,255},{154,125,10,255},{125,102,8,255},{142,68,173,255},{241,196,15,255}}},

    {21, 5, true, 150, "The Invisible Paths", "150 Brutal Invisible Labyrinths!",
     "Bonus DLC (150 Stages)", "Reveal (1-25) -> Pulse (26-50) -> Pure -> Void Darkness (101-150)!",
     "Title: Lord of the Unseen", WallStyle::Neon,
     {{11,8,24,255},{162,155,254,255},{108,92,231,255},{0,206,201,255},{155,89,182,255}},
     {{244,240,255,255},{95,39,205,255},{52,31,151,255},{0,168,168,255},{155,89,182,255}}}
};

SlideAxis pickSlideAxis(MazeShape shape, MazeMesh mesh, int lv) {
    if (mesh == MazeMesh::Radial || (mesh == MazeMesh::Auto && (shape == MazeShape::Circle || shape == MazeShape::Star))) {
        return SlideAxis::RingAlt;
    }
    if (mesh == MazeMesh::Hexagon || (mesh == MazeMesh::Auto && shape == MazeShape::Hexagon)) {
        static constexpr SlideAxis H[3] = {SlideAxis::Hex0, SlideAxis::Hex1, SlideAxis::Hex2};
        return H[(lv - 1) % 3];
    }
    if (mesh == MazeMesh::Triangle || (mesh == MazeMesh::Auto && shape == MazeShape::Triangle)) {
        return (lv % 2 == 0) ? SlideAxis::Tri1 : SlideAxis::Tri0;
    }
    return (lv % 2 == 0) ? SlideAxis::Vert : SlideAxis::Horiz;
}

MazeShape pickAvailShape(int worldId, int idx) {
    if (worldId == 1) {
        static constexpr MazeShape S[2] = {MazeShape::Square, MazeShape::Rectangle};
        return S[idx % 2];
    }
    if (worldId == 2) {
        static constexpr MazeShape S[3] = {MazeShape::Hexagon, MazeShape::Triangle, MazeShape::Square};
        return S[idx % 3];
    }
    if (worldId == 3) {
        static constexpr MazeShape S[3] = {MazeShape::Circle, MazeShape::Star, MazeShape::Hexagon};
        return S[idx % 3];
    }
    static constexpr MazeShape S[6] = {
        MazeShape::Square, MazeShape::Rectangle, MazeShape::Hexagon,
        MazeShape::Triangle, MazeShape::Circle, MazeShape::Star
    };
    return S[idx % 6];
}

} // namespace

const StoryWorldInfo& getWorld(int worldId) {
    int idx = std::clamp(worldId, 1, STORY_MAX_WORLDS) - 1;
    return WORLDS[idx];
}

int getWorldLevelCount(int worldId) {
    return getWorld(worldId).levelCount;
}

int getRequiredStarsForWorld(int worldId) {
    if (worldId <= 1) return 0;
    int target = (worldId == 21) ? 16 : std::clamp(worldId, 1, STORY_MAIN_WORLDS);
    int cumLevels = 0;
    for (int w = 1; w < target; ++w) {
        cumLevels += WORLDS[w - 1].levelCount;
    }
    return (cumLevels * 3) / 2;
}

bool isWorldUnlocked(const PlayerProfile& p, int worldId, bool devMode) {
    if (devMode || worldId <= 1) return true;
    int req = getRequiredStarsForWorld(worldId);
    if (p.totalStoryStars() < req) return false;
    // World 21 unlocks right alongside World 16 (Act IV)!
    int prevWorld = (worldId == 21) ? 15 : (worldId - 1);
    return p.getLevelStars(prevWorld, getWorldLevelCount(prevWorld)) > 0;
}

std::string getActLabel(int act) {
    switch (act) {
        case 1: return "Act I - Foundations";
        case 2: return "Act II - Living Mazes";
        case 3: return "Act III - Hunters & Chaos";
        case 4: return "Act IV - Grand Mastery";
        case 5: return "Act V - Bonus DLC";
    }
    return "Act I";
}

std::string getWorld21TierLabel(int lv) {
    if (lv <= 25)  return "Tier 1: Reveal Invisible (1-25)";
    if (lv <= 50)  return "Tier 2: Pulse Echo Invisible (26-50)";
    if (lv <= 75)  return "Tier 3: Pure Invisible + Full Trace (51-75)";
    if (lv <= 100) return "Tier 4: Pure Invisible + Last 15 (76-100)";
    return "Tier 5: Pure Darkness - No Walls, No Trail (101-150)";
}

std::string getWorld20TierLabel(int lv) {
    int tier = (lv - 1) / 10;
    static constexpr const char* NAMES[10] = {
        "Tier 1: Geometric Giants (1-10)",
        "Tier 2: 3D Weave & Multi-Path (11-20)",
        "Tier 3: Pure Fog & Invisible (21-30)",
        "Tier 4: Ordered Star Tours (31-40)",
        "Tier 5: Clockwork & Turnstiles (41-50)",
        "Tier 6: Sliding Cryptex (51-60)",
        "Tier 7: Cat & Mouse Arenas (61-70)",
        "Tier 8: Slither & Shifting Chaos (71-80)",
        "Tier 9: Nightmare Snake Trials (81-90)",
        "Tier 10: THE PANTHEON FINALE (91-100)"
    };
    return NAMES[std::clamp(tier, 0, 9)];
}

MazeConfig getStoryLevelConfig(int chapter, int level) {
    int ch = std::clamp(chapter, 1, STORY_MAX_WORLDS);
    const StoryWorldInfo& world = getWorld(ch);
    int levelCount = world.levelCount;
    int lv = std::clamp(level, 1, levelCount);
    double t = (levelCount > 1) ? static_cast<double>(lv - 1) / static_cast<double>(levelCount - 1) : 1.0;

    int actIdx = std::clamp(world.act - 1, 0, 3);
    static constexpr int actSizeStart[4] = {6, 8, 10, 12};
    static constexpr int actSizeSpan[4]  = {10, 11, 13, 15};
    int worldInAct = (ch - 1) % 5;
    int sawSize = static_cast<int>(std::round(
        actSizeStart[actIdx] + worldInAct * 1.1 +
        (lv == 1 ? 0.0 : (lv == 2 ? 1.0 : (1.0 + t * actSizeSpan[actIdx])))));
    int size = std::clamp(sawSize, 6, 32);

    static constexpr int actChalStart[4] = {14, 24, 38, 52};
    static constexpr int actChalPeak[4]  = {76, 84, 92, 97};
    double chalStart = std::min(actChalPeak[actIdx] - 14.0, actChalStart[actIdx] + worldInAct * 2.5);
    double chalPeak  = std::min(98.0, actChalPeak[actIdx] + worldInAct * 1.2);
    int sawChal = static_cast<int>(std::round(
        lv == 1 ? std::max(8.0, chalStart - 4.0)
                : (lv == 2 ? chalStart + 2.0 : chalStart + std::pow(t, 0.92) * (chalPeak - chalStart))));
    int challenge = std::clamp(sawChal, 8, 98);

    MazeConfig cfg;
    cfg.isStory = true;
    cfg.storyWorld = ch;
    cfg.storyLevel = lv;
    cfg.seed = "story_v1_w" + std::to_string(ch) + "_l" + std::to_string(lv);
    cfg.wallStyle = world.wallStyle;
    cfg.size = size;
    cfg.challenge = challenge;
    cfg.threeStarPct = (world.act == 1) ? (t <= 0.45 ? 75 : 78)
                     : (world.act == 2 ? 83 : (world.act == 3 ? 87 : 90));

    static constexpr MazeStyle STYLES[3] = {MazeStyle::Balanced, MazeStyle::Winding, MazeStyle::Branchy};
    cfg.style = (lv <= 2) ? MazeStyle::Balanced : STYLES[(ch + lv) % 3];
    bool isBoss = (lv == levelCount);

    if (ch == 1) {
        static constexpr MazeShape SH[10] = {
            MazeShape::Square, MazeShape::Square, MazeShape::Rectangle, MazeShape::Square, MazeShape::Rectangle,
            MazeShape::Square, MazeShape::Rectangle, MazeShape::Square, MazeShape::Rectangle, MazeShape::Square
        };
        static constexpr int SZ[10] = {6,8,8,10,10,12,12,14,14,16};
        static constexpr int CH[10] = {10,18,26,34,42,48,54,60,66,72};
        static constexpr MazeStyle ST[10] = {
            MazeStyle::Balanced, MazeStyle::Balanced, MazeStyle::Balanced, MazeStyle::Winding, MazeStyle::Winding,
            MazeStyle::Branchy, MazeStyle::Winding, MazeStyle::Branchy, MazeStyle::Balanced, MazeStyle::Branchy
        };
        cfg.shape = SH[lv-1]; cfg.size = SZ[lv-1]; cfg.challenge = CH[lv-1]; cfg.style = ST[lv-1];
    } else if (ch == 2) {
        static constexpr int SZ[12] = {6,7,8,9,10,11,12,13,14,15,16,17};
        static constexpr int CH[12] = {14,20,26,33,40,46,52,57,62,67,72,76};
        cfg.shape = (lv % 2 == 1 || isBoss) ? MazeShape::Hexagon : MazeShape::Triangle;
        cfg.size = SZ[lv-1]; cfg.challenge = CH[lv-1];
    } else if (ch == 3) {
        if (lv == 4 || lv == 7 || lv == 10 || lv == 13) {
            cfg.shape = MazeShape::Hexagon;
            cfg.mesh = MazeMesh::Radial;
        } else {
            cfg.shape = (lv <= 2 || lv % 2 == 0) ? MazeShape::Circle : MazeShape::Star;
        }
        cfg.size = std::min(18, static_cast<int>(std::round(6 + t * 12)));
        cfg.challenge = static_cast<int>(std::round(16 + t * 62));
    } else if (ch == 4) {
        cfg.shape = (lv <= 2) ? MazeShape::Square : pickAvailShape(ch, lv + 1);
        if (lv == 6 || lv == 12) { cfg.shape = MazeShape::Hexagon; cfg.mesh = MazeMesh::Radial; }
        cfg.collectibles = true;
        cfg.collectibleOrder = (t >= 0.50) ? CollectibleOrder::Ordered : CollectibleOrder::AnyOrder;
        cfg.collectibleCount = (lv <= 2) ? 3 : (t < 0.45 ? 4 : (t < 0.78 ? 5 : (isBoss ? 7 : 6)));
    } else if (ch == 5) {
        cfg.shape = (lv <= 2) ? MazeShape::Square : pickAvailShape(ch, lv);
        if (lv == 8 || lv == 14) { cfg.shape = MazeShape::Hexagon; cfg.mesh = MazeMesh::Radial; }
        cfg.weave = true;
        cfg.loops = lv >= 4;
        if (lv >= 7 && (lv % 3 == 1 || t >= 0.75)) {
            cfg.collectibles = true;
            cfg.collectibleOrder = (t >= 0.72) ? CollectibleOrder::Ordered : CollectibleOrder::AnyOrder;
            cfg.collectibleCount = isBoss ? 6 : (t >= 0.72 ? 5 : 3);
        }
    } else if (ch == 6) {
        cfg.shape = (lv <= 2) ? MazeShape::Square : pickAvailShape(ch, lv + 2);
        cfg.fog = true;
        cfg.fogTrace = (t < 0.28) ? TraceMode::Full : (t < 0.68 ? TraceMode::Last15 : TraceMode::Off);
        if (lv >= 5 && (lv % 3 == 2 || isBoss)) {
            cfg.collectibles = true;
            cfg.collectibleOrder = (t >= 0.72) ? CollectibleOrder::Ordered : CollectibleOrder::AnyOrder;
            cfg.collectibleCount = isBoss ? 5 : (t >= 0.65 ? 4 : 3);
        }
        if (lv >= 6 && (lv % 3 == 0 || isBoss)) { cfg.weave = true; cfg.loops = t >= 0.55; }
    } else if (ch == 7) {
        cfg.shape = (lv <= 2) ? MazeShape::Circle : pickAvailShape(ch, lv + 3);
        if (lv == 9) { cfg.shape = MazeShape::Hexagon; cfg.mesh = MazeMesh::Radial; }
        cfg.paintSwirl = (lv <= 4 || lv % 2 == 1 || isBoss);
        cfg.rotating = lv >= 3;
        if (lv >= 4 && (lv % 3 == 1 || isBoss)) {
            cfg.collectibles = true;
            cfg.collectibleOrder = (t >= 0.68) ? CollectibleOrder::Ordered : CollectibleOrder::AnyOrder;
            cfg.collectibleCount = isBoss ? 5 : 4;
        }
        if (lv >= 6 && lv % 4 == 2) { cfg.weave = true; cfg.loops = t >= 0.6; }
        if (t >= 0.68) { cfg.fog = true; cfg.fogTrace = isBoss ? TraceMode::Off : TraceMode::Last15; }
    } else if (ch == 8) {
        cfg.shape = (lv <= 2) ? MazeShape::Square : pickAvailShape(ch, lv + 1);
        static constexpr MazeMesh M[4] = {MazeMesh::Square, MazeMesh::Hexagon, MazeMesh::Triangle, MazeMesh::Radial};
        cfg.mesh = (lv <= 2) ? MazeMesh::Auto : M[(lv - 3) % 4];
        cfg.shifting = true;
        if (lv >= 5 && (lv % 3 == 2 || isBoss)) {
            cfg.collectibles = true;
            cfg.collectibleOrder = (t >= 0.68) ? CollectibleOrder::Ordered : CollectibleOrder::AnyOrder;
            cfg.collectibleCount = isBoss ? 6 : 4;
        }
        if (lv >= 6 && lv % 4 == 2) cfg.paintSwirl = true;
        if (lv >= 9 && lv % 3 == 0) cfg.rotating = true;
        if (t >= 0.72) { cfg.fog = true; cfg.fogTrace = isBoss ? TraceMode::Off : TraceMode::Last15; }
        if (isBoss) { cfg.rotating = true; cfg.paintSwirl = true; }
    } else if (ch == 9) {
        cfg.shape = (lv <= 2) ? MazeShape::Square : pickAvailShape(ch, lv);
        if (lv >= 6 && lv % 4 == 2) cfg.mesh = (lv % 8 == 2 ? MazeMesh::Hexagon : MazeMesh::Square);
        if (lv == 12) { cfg.shape = MazeShape::Hexagon; cfg.mesh = MazeMesh::Radial; }
        cfg.turnstiles = true;
        if (lv >= 4 && (lv % 3 == 1 || isBoss)) {
            cfg.collectibles = true;
            cfg.collectibleOrder = (t >= 0.55) ? CollectibleOrder::Ordered : CollectibleOrder::AnyOrder;
            cfg.collectibleCount = isBoss ? 6 : 4;
        }
        if (lv >= 5 && (lv % 4 == 1 || isBoss)) { cfg.weave = true; cfg.loops = t >= 0.5; }
        if (lv >= 10 && (lv % 3 == 0 || isBoss)) cfg.rotating = true;
        if (t >= 0.70) { cfg.fog = true; cfg.fogTrace = (t >= 0.88) ? TraceMode::Off : TraceMode::Last15; }
    } else if (ch == 10) {
        cfg.shape = (lv == 1) ? MazeShape::Square : (lv == 2 ? MazeShape::Rectangle : pickAvailShape(ch, lv + 1));
        if (lv == 8 || lv == 14) { cfg.shape = MazeShape::Circle; cfg.mesh = MazeMesh::Square; }
        if (lv == 9 || lv == 16) { cfg.shape = MazeShape::Hexagon; cfg.mesh = MazeMesh::Radial; }
        if (lv == 11 || lv == 17) { cfg.shape = MazeShape::Square; cfg.mesh = MazeMesh::Hexagon; }
        if (lv == 15) { cfg.shape = MazeShape::Hexagon; cfg.mesh = MazeMesh::Triangle; }
        cfg.sliding = true;
        cfg.slideAxis = pickSlideAxis(cfg.shape, cfg.mesh, lv);
        if (lv >= 4 && (lv % 3 == 1 || isBoss)) {
            cfg.collectibles = true;
            cfg.collectibleOrder = (t >= 0.60) ? CollectibleOrder::Ordered : CollectibleOrder::AnyOrder;
            cfg.collectibleCount = isBoss ? 6 : 4;
        }
        if (lv >= 6 && lv % 4 == 2) cfg.paintSwirl = true;
        if (lv >= 12 && (lv % 4 == 0 || isBoss)) cfg.shifting = true;
        if (t >= 0.72) { cfg.fog = true; cfg.fogTrace = isBoss ? TraceMode::Off : TraceMode::Last15; }
    } else if (ch == 11) {
        cfg.shape = (lv <= 2) ? MazeShape::Square : pickAvailShape(ch, lv + 2);
        if (lv >= 9 && lv % 5 == 4) cfg.mesh = (lv % 2 == 0 ? MazeMesh::Hexagon : MazeMesh::Square);
        cfg.catMouse = true;
        cfg.loops = true;
        if (lv >= 4 && (lv % 3 == 1 || isBoss)) {
            cfg.collectibles = true;
            cfg.collectibleOrder = (t >= 0.65) ? CollectibleOrder::Ordered : CollectibleOrder::AnyOrder;
            cfg.collectibleCount = isBoss ? 5 : 4;
        }
        if (lv >= 5 && lv % 4 == 1) cfg.weave = true;
        if (lv >= 7 && lv % 4 == 3) cfg.shifting = true;
        if (lv >= 11 && (lv % 4 == 0 || isBoss)) cfg.turnstiles = true;
        if (t >= 0.72) { cfg.fog = true; cfg.fogTrace = isBoss ? TraceMode::Off : TraceMode::Last15; }
    } else if (ch == 12) {
        cfg.shape = (lv <= 2) ? MazeShape::Square : pickAvailShape(ch, lv);
        cfg.snake = true;
        cfg.loops = true;
        cfg.challenge = (lv <= 3) ? (36 + (lv - 1) * 5)
            : std::min(84, static_cast<int>(std::round(52 + (static_cast<double>(lv - 4) / std::max(1, levelCount - 4)) * 32)));
        if (lv >= 5 && (lv % 3 == 2 || isBoss)) {
            cfg.collectibles = true;
            cfg.collectibleOrder = (t >= 0.58) ? CollectibleOrder::Ordered : CollectibleOrder::AnyOrder;
            cfg.collectibleCount = isBoss ? 6 : 4;
        }
        if (lv >= 6 && (lv % 4 == 2 || isBoss)) cfg.turnstiles = true;
        if (lv >= 8 && lv % 5 == 3) cfg.weave = true;
        if (lv >= 10 && lv % 4 == 0) cfg.paintSwirl = true;
        if (t >= 0.72) { cfg.fog = true; cfg.fogTrace = isBoss ? TraceMode::Off : TraceMode::Last15; }
    } else if (ch == 13) {
        cfg.shape = (lv <= 2) ? MazeShape::Square : pickAvailShape(ch, lv + 1);
        if (lv >= 7 && lv % 6 == 1) { cfg.shape = MazeShape::Circle; cfg.mesh = MazeMesh::Hexagon; }
        cfg.slitherWalls = true;
        if (lv >= 4 && (lv % 3 == 1 || isBoss)) {
            cfg.collectibles = true;
            cfg.collectibleOrder = (t >= 0.55) ? CollectibleOrder::Ordered : CollectibleOrder::AnyOrder;
            cfg.collectibleCount = isBoss ? 6 : 4;
        }
        if (lv >= 6 && (lv % 3 == 0 || isBoss)) cfg.rotating = true;
        if (lv >= 8 && (lv % 4 == 0 || isBoss)) cfg.paintSwirl = true;
        if (lv >= 12 && lv % 4 == 2) cfg.turnstiles = true;
        if (t >= 0.66) { cfg.fog = true; cfg.fogTrace = (t >= 0.86) ? TraceMode::Off : TraceMode::Last15; }
    } else if (ch == 14) {
        cfg.shape = pickAvailShape(ch, lv + 3);
        if (lv % 5 == 0) cfg.mesh = (lv % 10 == 0 ? MazeMesh::Triangle : MazeMesh::Hexagon);
        cfg.fog = true;
        cfg.fogTrace = (t < 0.35) ? TraceMode::Last15 : TraceMode::Off;
        cfg.collectibles = true;
        cfg.collectibleOrder = (t >= 0.25) ? CollectibleOrder::Ordered : CollectibleOrder::AnyOrder;
        cfg.collectibleCount = std::min(8, 4 + static_cast<int>(t * 4));
        cfg.weave = (lv % 3 != 0);
        cfg.loops = lv >= 4;
        if (lv >= 9 && (lv % 2 == 1 || isBoss)) cfg.turnstiles = true;
        if (lv >= 14 && (lv % 3 == 0 || isBoss)) cfg.rotating = true;
    } else if (ch == 15) {
        cfg.shape = pickAvailShape(ch, lv + 2);
        static constexpr MazeMesh M15[5] = {MazeMesh::Auto, MazeMesh::Square, MazeMesh::Hexagon, MazeMesh::Triangle, MazeMesh::Radial};
        cfg.mesh = M15[lv % 5];
        cfg.turnstiles = true;
        cfg.rotating = lv >= 2;
        cfg.paintSwirl = lv >= 4;
        if (lv >= 5 && (lv % 2 == 1 || isBoss)) {
            cfg.collectibles = true;
            cfg.collectibleOrder = (t >= 0.50) ? CollectibleOrder::Ordered : CollectibleOrder::AnyOrder;
            cfg.collectibleCount = isBoss ? 7 : (t >= 0.65 ? 5 : 4);
        }
        if (lv >= 10 && lv % 3 == 1) { cfg.weave = true; cfg.loops = true; }
        if (t >= 0.65) { cfg.fog = true; cfg.fogTrace = (t >= 0.85) ? TraceMode::Off : TraceMode::Last15; }
    } else if (ch == 16) {
        cfg.shape = pickAvailShape(ch, lv);
        if (lv % 6 == 4) { cfg.shape = MazeShape::Star; cfg.mesh = MazeMesh::Square; }
        if (lv % 6 == 0) { cfg.shape = MazeShape::Circle; cfg.mesh = MazeMesh::Hexagon; }
        cfg.sliding = true;
        cfg.slideAxis = pickSlideAxis(cfg.shape, cfg.mesh, lv + 1);
        cfg.catMouse = lv >= 2;
        cfg.loops = true;
        cfg.collectibles = (lv >= 4 && (lv % 2 == 0 || t >= 0.7));
        cfg.collectibleOrder = (t >= 0.55) ? CollectibleOrder::Ordered : CollectibleOrder::AnyOrder;
        cfg.collectibleCount = isBoss ? 6 : (t >= 0.65 ? 5 : 4);
        if (t >= 0.45) cfg.shifting = true;
        if (t >= 0.65) { cfg.fog = true; cfg.fogTrace = (t >= 0.85) ? TraceMode::Off : TraceMode::Last15; }
        if (t >= 0.78) cfg.rotating = true;
    } else if (ch == 17) {
        cfg.shape = pickAvailShape(ch, lv + 1);
        if (lv % 7 == 0) cfg.mesh = (lv % 14 == 0 ? MazeMesh::Triangle : MazeMesh::Hexagon);
        cfg.catMouse = true;
        cfg.snake = true;
        cfg.loops = true;
        cfg.challenge = std::min(84, static_cast<int>(std::round(58 + t * 26)));
        if (lv >= 5 && (lv % 2 == 1 || isBoss)) {
            cfg.collectibles = true;
            cfg.collectibleOrder = (t >= 0.55) ? CollectibleOrder::Ordered : CollectibleOrder::AnyOrder;
            cfg.collectibleCount = isBoss ? 6 : 4;
        }
        if (lv % 3 == 2) cfg.weave = true;
        if (lv >= 8 && (lv % 3 == 0 || isBoss)) cfg.turnstiles = true;
        if (t >= 0.60 && lv % 2 == 0) cfg.rotating = true;
        if (t >= 0.70) { cfg.fog = true; cfg.fogTrace = (t >= 0.88) ? TraceMode::Off : TraceMode::Last15; }
    } else if (ch == 18) {
        cfg.shape = pickAvailShape(ch, lv + 4);
        if (lv % 5 == 0) cfg.mesh = (lv % 10 == 0 ? MazeMesh::Triangle : MazeMesh::Hexagon);
        cfg.slitherWalls = true;
        cfg.shifting = lv >= 2;
        cfg.fog = lv >= 4;
        cfg.fogTrace = (t < 0.48) ? TraceMode::Last15 : TraceMode::Off;
        if (lv >= 5 && (lv % 2 == 1 || isBoss)) {
            cfg.collectibles = true;
            cfg.collectibleOrder = (t >= 0.55) ? CollectibleOrder::Ordered : CollectibleOrder::AnyOrder;
            cfg.collectibleCount = isBoss ? 7 : (t >= 0.7 ? 6 : 4);
        }
        if (t >= 0.40) cfg.paintSwirl = true;
        if (t >= 0.62) cfg.rotating = true;
        if (t >= 0.78 && (lv % 2 == 0 || isBoss)) cfg.turnstiles = true;
    } else if (ch == 19) {
        cfg.shape = pickAvailShape(ch, lv + 2);
        if (lv % 6 == 0) cfg.mesh = (lv % 12 == 0 ? MazeMesh::Hexagon : MazeMesh::Square);
        cfg.snake = true;
        cfg.loops = true;
        cfg.challenge = std::min(98, static_cast<int>(std::round(86 + t * 12)));
        cfg.collectibles = (lv >= 3 && (lv % 2 == 1 || t >= 0.75));
        cfg.collectibleOrder = (t >= 0.45) ? CollectibleOrder::Ordered : CollectibleOrder::AnyOrder;
        cfg.collectibleCount = std::min(8, 4 + static_cast<int>(t * 4));
        if (t >= 0.30) cfg.rotating = true;
        if (lv % 3 == 0) cfg.turnstiles = true;
        if (lv % 4 == 3) cfg.slitherWalls = true;
        if (t >= 0.55) { cfg.fog = true; cfg.fogTrace = (t >= 0.78) ? TraceMode::Off : TraceMode::Last15; }
        if (t >= 0.75 || isBoss) cfg.catMouse = true;
    } else if (ch == 20) {
        int tier = (lv - 1) / 10;
        int sub = (lv - 1) % 10;
        double subT = sub / 9.0;
        static constexpr MazeMesh M20[5] = {MazeMesh::Auto, MazeMesh::Square, MazeMesh::Hexagon, MazeMesh::Triangle, MazeMesh::Radial};
        cfg.shape = pickAvailShape(20, tier * 2 + sub);
        cfg.mesh = (sub % 3 == 2) ? M20[(tier + sub) % 5] : MazeMesh::Auto;
        cfg.style = STYLES[(tier + sub) % 3];
        cfg.size = std::min(30, static_cast<int>(std::round(16 + tier * 1.0 + subT * 7)));
        cfg.challenge = std::min(98, static_cast<int>(std::round(76 + tier * 2.0 + subT * 6)));

        if (tier == 0) {
            cfg.size = std::min(30, 18 + static_cast<int>(std::round(subT * 10)));
            cfg.loops = sub >= 3; cfg.paintSwirl = sub >= 7;
        } else if (tier == 1) {
            cfg.weave = true; cfg.loops = sub >= 2; cfg.collectibles = sub >= 5;
            cfg.collectibleOrder = (sub >= 8) ? CollectibleOrder::Ordered : CollectibleOrder::AnyOrder;
            cfg.collectibleCount = 4 + sub / 3; cfg.rotating = sub >= 7;
        } else if (tier == 2) {
            cfg.fog = sub < 7; cfg.fogTrace = (sub < 2) ? TraceMode::Last15 : TraceMode::Off;
            cfg.invisible = sub >= 5;
            cfg.invisibleMode = (sub >= 8) ? InvisibleMode::Pure : (sub >= 6 ? InvisibleMode::Pulse : InvisibleMode::Reveal);
            cfg.weave = (sub % 2 == 1); cfg.loops = sub >= 3; cfg.turnstiles = sub >= 6;
            cfg.collectibles = sub >= 4;
            cfg.collectibleOrder = (sub >= 7) ? CollectibleOrder::Ordered : CollectibleOrder::AnyOrder;
            cfg.collectibleCount = 4 + sub / 3;
        } else if (tier == 3) {
            cfg.collectibles = true; cfg.collectibleOrder = CollectibleOrder::Ordered;
            cfg.collectibleCount = std::min(9, 5 + sub / 2);
            cfg.weave = (sub % 3 != 0); cfg.loops = true; cfg.shifting = sub >= 5;
            cfg.fog = sub >= 6; cfg.fogTrace = (sub >= 8) ? TraceMode::Off : TraceMode::Last15;
        } else if (tier == 4) {
            cfg.turnstiles = true; cfg.rotating = true; cfg.paintSwirl = sub >= 2;
            cfg.weave = (sub % 2 == 0); cfg.collectibles = sub >= 4;
            cfg.collectibleOrder = (sub >= 6) ? CollectibleOrder::Ordered : CollectibleOrder::AnyOrder;
            cfg.collectibleCount = 5; cfg.fog = sub >= 7; cfg.fogTrace = (sub == 9) ? TraceMode::Off : TraceMode::Last15;
        } else if (tier == 5) {
            cfg.sliding = true; cfg.slideAxis = pickSlideAxis(cfg.shape, cfg.mesh, lv);
            cfg.shifting = sub >= 3; cfg.collectibles = sub >= 2;
            cfg.collectibleOrder = (sub >= 6) ? CollectibleOrder::Ordered : CollectibleOrder::AnyOrder;
            cfg.collectibleCount = 4 + sub / 3; cfg.catMouse = sub >= 5; cfg.loops = true;
            cfg.fog = sub >= 7; cfg.fogTrace = (sub == 9) ? TraceMode::Off : TraceMode::Last15; cfg.rotating = sub >= 8;
        } else if (tier == 6) {
            cfg.catMouse = true; cfg.loops = true; cfg.weave = (sub % 2 == 0);
            cfg.turnstiles = sub >= 3; cfg.shifting = sub >= 5; cfg.collectibles = sub >= 4;
            cfg.collectibleOrder = (sub >= 7) ? CollectibleOrder::Ordered : CollectibleOrder::AnyOrder;
            cfg.collectibleCount = 5; cfg.snake = sub >= 6;
            if (sub >= 6) cfg.challenge = std::min(84, 72 + sub * 2);
            cfg.fog = sub >= 8; cfg.fogTrace = TraceMode::Last15;
        } else if (tier == 7) {
            cfg.slitherWalls = true; cfg.shifting = true; cfg.paintSwirl = sub >= 2;
            cfg.rotating = sub >= 3; cfg.turnstiles = sub >= 5; cfg.fog = sub >= 4;
            cfg.fogTrace = (sub >= 7) ? TraceMode::Off : TraceMode::Last15; cfg.collectibles = sub >= 5;
            cfg.collectibleOrder = (sub >= 8) ? CollectibleOrder::Ordered : CollectibleOrder::AnyOrder;
            cfg.collectibleCount = 5 + sub / 4;
        } else if (tier == 8) {
            cfg.snake = true; cfg.loops = true; cfg.challenge = std::min(98, 86 + sub + 2);
            cfg.catMouse = sub >= 4; cfg.turnstiles = (sub % 2 == 1);
            cfg.slitherWalls = (sub >= 6 && sub % 2 == 0); cfg.rotating = sub >= 5;
            cfg.collectibles = sub >= 3;
            cfg.collectibleOrder = (sub >= 6) ? CollectibleOrder::Ordered : CollectibleOrder::AnyOrder;
            cfg.collectibleCount = 5 + sub / 3; cfg.fog = sub >= 7; cfg.fogTrace = (sub >= 9) ? TraceMode::Off : TraceMode::Last15;
        } else {
            cfg.challenge = std::min(98, 90 + sub);
            cfg.size = std::min(28, 20 + static_cast<int>(sub * 0.8));
            cfg.loops = true; cfg.snake = true; cfg.catMouse = sub >= 2;
            cfg.rotating = sub >= 1; cfg.paintSwirl = sub >= 3; cfg.shifting = sub >= 4;
            cfg.turnstiles = (sub % 2 == 0 || sub == 9);
            cfg.slitherWalls = (sub % 2 == 1 && sub < 9);
            cfg.collectibles = true; cfg.collectibleOrder = CollectibleOrder::Ordered;
            cfg.collectibleCount = std::min(8, 5 + sub / 3);
            cfg.fog = sub >= 5; cfg.fogTrace = (sub >= 7) ? TraceMode::Off : TraceMode::Last15;
            if (lv == 100) {
                cfg.shape = MazeShape::Star; cfg.mesh = MazeMesh::Hexagon; cfg.size = 26;
                cfg.challenge = 98; cfg.collectibleCount = 8; cfg.fog = true; cfg.fogTrace = TraceMode::Off;
            }
        }
    } else {
        // World 21 Bonus DLC: 150 Invisible Paths!
        static constexpr MazeMesh M21[5] = {MazeMesh::Auto, MazeMesh::Square, MazeMesh::Hexagon, MazeMesh::Triangle, MazeMesh::Radial};
        cfg.invisible = true;
        cfg.shape = pickAvailShape(21, lv - 1 + (lv - 1) / 25);
        cfg.mesh = (lv % 5 == 0) ? M21[(lv / 5) % 5] : MazeMesh::Auto;
        cfg.style = STYLES[(lv + lv / 5) % 3];

        if (lv <= 25) {
            double p = (lv - 1) / 24.0;
            cfg.invisibleMode = InvisibleMode::Reveal; cfg.invisibleTrace = TraceMode::Full;
            cfg.size = static_cast<int>(std::round(10 + p * 10));
            cfg.challenge = static_cast<int>(std::round(55 + p * 23));
            cfg.collectibles = (lv >= 5 && (lv % 3 == 2 || lv == 25));
            cfg.collectibleOrder = (lv >= 16) ? CollectibleOrder::Ordered : CollectibleOrder::AnyOrder;
            cfg.collectibleCount = (lv == 25) ? 6 : (lv >= 14 ? 4 : 3);
            cfg.loops = (lv >= 8 && lv % 2 == 0); cfg.weave = (lv >= 11 && lv % 3 == 0);
            cfg.paintSwirl = (lv >= 15 && lv % 4 == 0); cfg.rotating = (lv >= 19 && (lv % 3 == 1 || lv == 25));
        } else if (lv <= 50) {
            int sub = lv - 25; double p = (sub - 1) / 24.0;
            cfg.invisibleMode = InvisibleMode::Pulse;
            cfg.invisibleTrace = (sub <= 13) ? TraceMode::Full : TraceMode::Last15;
            cfg.size = static_cast<int>(std::round(11 + p * 11));
            cfg.challenge = static_cast<int>(std::round(62 + p * 20));
            cfg.loops = (sub >= 3 && sub % 2 == 1); cfg.weave = (sub >= 4 && sub % 3 == 1);
            cfg.shifting = (sub >= 7 && sub % 4 == 3); cfg.turnstiles = (sub >= 10 && sub % 4 == 2);
            cfg.sliding = (sub >= 13 && sub % 5 == 3);
            if (cfg.sliding) cfg.slideAxis = pickSlideAxis(cfg.shape, cfg.mesh, lv);
            cfg.rotating = (sub >= 15 && sub % 3 == 0); cfg.paintSwirl = (sub >= 12 && sub % 4 == 0);
            cfg.collectibles = (sub >= 5 && (sub % 3 == 2 || sub == 25));
            cfg.collectibleOrder = (sub >= 14) ? CollectibleOrder::Ordered : CollectibleOrder::AnyOrder;
            cfg.collectibleCount = (sub == 25) ? 6 : 4;
        } else if (lv <= 75) {
            int sub = lv - 50; double p = (sub - 1) / 24.0;
            cfg.invisibleMode = InvisibleMode::Pure; cfg.invisibleTrace = TraceMode::Full;
            cfg.size = static_cast<int>(std::round(12 + p * 11));
            cfg.challenge = static_cast<int>(std::round(68 + p * 18));
            cfg.loops = (sub >= 2 && sub % 2 == 0); cfg.weave = (sub >= 4 && sub % 3 == 1);
            cfg.turnstiles = (sub >= 6 && sub % 3 == 0); cfg.shifting = (sub >= 9 && sub % 4 == 1);
            cfg.sliding = (sub >= 12 && sub % 5 == 2);
            if (cfg.sliding) cfg.slideAxis = pickSlideAxis(cfg.shape, cfg.mesh, lv);
            cfg.catMouse = (sub >= 14 && (sub % 4 == 2 || sub == 25));
            if (cfg.catMouse) cfg.loops = true;
            cfg.rotating = (sub >= 11 && sub % 3 == 2); cfg.paintSwirl = (sub >= 16 && sub % 4 == 0);
            cfg.collectibles = (sub >= 4 && (sub % 3 == 1 || sub == 25));
            cfg.collectibleOrder = (sub >= 13) ? CollectibleOrder::Ordered : CollectibleOrder::AnyOrder;
            cfg.collectibleCount = (sub == 25) ? 6 : (sub >= 15 ? 5 : 4);
        } else if (lv <= 100) {
            int sub = lv - 75; double p = (sub - 1) / 24.0;
            cfg.invisibleMode = InvisibleMode::Pure; cfg.invisibleTrace = TraceMode::Last15;
            cfg.size = static_cast<int>(std::round(13 + p * 11));
            cfg.challenge = static_cast<int>(std::round(74 + p * 16));
            cfg.loops = (sub % 2 == 1); cfg.weave = (sub % 3 == 1);
            cfg.turnstiles = (sub >= 4 && sub % 3 == 0); cfg.shifting = (sub >= 6 && sub % 4 == 2);
            cfg.slitherWalls = (sub >= 9 && sub % 4 == 1);
            cfg.sliding = (sub >= 12 && sub % 6 == 0);
            if (cfg.sliding) cfg.slideAxis = pickSlideAxis(cfg.shape, cfg.mesh, lv);
            cfg.catMouse = (sub >= 8 && sub % 3 == 2);
            cfg.snake = (sub >= 13 && (sub % 4 == 1 || sub == 25));
            if (cfg.catMouse || cfg.snake) cfg.loops = true;
            cfg.rotating = (sub >= 10 && sub % 3 == 0); cfg.paintSwirl = (sub >= 15 && sub % 4 == 3);
            cfg.collectibles = (sub >= 5 && (sub % 3 == 2 || sub == 25));
            cfg.collectibleOrder = (sub >= 12) ? CollectibleOrder::Ordered : CollectibleOrder::AnyOrder;
            cfg.collectibleCount = (sub == 25) ? 7 : 5;
        } else {
            int sub = lv - 100; double p = (sub - 1) / 49.0;
            cfg.invisibleMode = InvisibleMode::Pure; cfg.invisibleTrace = TraceMode::Off;
            cfg.size = static_cast<int>(std::round(14 + p * 12));
            cfg.challenge = std::min(98, static_cast<int>(std::round(78 + p * 20)));
            if (sub <= 10) {
                cfg.loops = sub >= 3; cfg.weave = (sub >= 5 && sub % 2 == 1); cfg.paintSwirl = sub >= 7;
                cfg.collectibles = sub >= 6;
                cfg.collectibleOrder = (sub >= 9) ? CollectibleOrder::Ordered : CollectibleOrder::AnyOrder;
                cfg.collectibleCount = 4 + sub / 4;
            } else if (sub <= 20) {
                cfg.turnstiles = true; cfg.rotating = sub >= 13; cfg.paintSwirl = sub >= 15;
                cfg.weave = (sub % 2 == 0); cfg.loops = true; cfg.collectibles = true;
                cfg.collectibleOrder = CollectibleOrder::Ordered; cfg.collectibleCount = 5 + (sub - 11) / 4;
            } else if (sub <= 30) {
                bool useSlide = (sub % 2 == 1);
                cfg.sliding = useSlide;
                if (useSlide) cfg.slideAxis = pickSlideAxis(cfg.shape, cfg.mesh, lv);
                cfg.slitherWalls = !useSlide; cfg.shifting = sub >= 24; cfg.rotating = sub >= 26;
                cfg.collectibles = (sub >= 23 && sub % 2 == 1);
                cfg.collectibleOrder = (sub >= 27) ? CollectibleOrder::Ordered : CollectibleOrder::AnyOrder;
                cfg.collectibleCount = 5;
            } else if (sub <= 40) {
                cfg.catMouse = (sub <= 36 || sub >= 38); cfg.snake = sub >= 34; cfg.loops = true;
                cfg.weave = (sub % 3 == 1); cfg.turnstiles = (sub % 3 == 0);
                cfg.shifting = sub >= 36; cfg.rotating = sub >= 38;
                cfg.collectibles = (sub % 2 == 0); cfg.collectibleOrder = CollectibleOrder::Ordered;
                cfg.collectibleCount = 5 + (sub - 31) / 4;
            } else {
                cfg.challenge = std::min(98, 89 + (sub - 41));
                cfg.loops = true; cfg.snake = true; cfg.catMouse = sub >= 43;
                cfg.rotating = sub >= 42; cfg.paintSwirl = sub >= 44; cfg.shifting = sub >= 45;
                cfg.turnstiles = (sub % 2 == 0 || sub == 50);
                cfg.slitherWalls = (sub % 2 == 1 && sub < 50);
                cfg.collectibles = true; cfg.collectibleOrder = CollectibleOrder::Ordered;
                cfg.collectibleCount = std::min(8, 5 + (sub - 41) / 3);
                if (sub >= 46) { cfg.fog = true; cfg.fogTrace = (sub >= 49) ? TraceMode::Off : TraceMode::Last15; }
                if (lv == 150) {
                    cfg.shape = MazeShape::Star; cfg.mesh = MazeMesh::Hexagon; cfg.size = 24;
                    cfg.challenge = 98; cfg.fog = true; cfg.fogTrace = TraceMode::Off; cfg.collectibleCount = 7;
                }
            }
        }
    }

    if (cfg.sliding) {
        cfg.weave = false;
        cfg.slitherWalls = false;
        cfg.turnstiles = false;
    }
    return cfg;
}

std::vector<std::string> getLevelBadges(const MazeConfig& cfg) {
    std::vector<std::string> b;
    b.push_back(shapeLabel(cfg.shape));
    if (cfg.mesh != MazeMesh::Auto) b.push_back(std::string(meshLabel(cfg.mesh)) + " Mesh");
    b.push_back(std::to_string(cfg.size) + "x" + std::to_string(cfg.size));
    if (cfg.collectibles) {
        b.push_back(cfg.collectibleOrder == CollectibleOrder::Ordered
            ? (std::to_string(cfg.collectibleCount) + " Stars 1->N")
            : (std::to_string(cfg.collectibleCount) + " Stars"));
    }
    if (cfg.weave) b.push_back("Weave");
    if (cfg.loops) b.push_back("Loops");
    if (cfg.fog) b.push_back(cfg.fogTrace == TraceMode::Off ? "Pure Fog" : "Fog");
    if (cfg.invisible) {
        b.push_back(cfg.invisibleMode == InvisibleMode::Pure
            ? (cfg.invisibleTrace == TraceMode::Off ? "Pure Darkness" : "Pure Inv")
            : (cfg.invisibleMode == InvisibleMode::Pulse ? "Pulse Inv" : "Reveal Inv"));
    }
    if (cfg.paintSwirl) b.push_back("Swirl");
    if (cfg.rotating) b.push_back("Rotating");
    if (cfg.shifting) b.push_back("Shifting");
    if (cfg.turnstiles) b.push_back("Turnstiles");
    if (cfg.sliding) b.push_back("Sliding");
    if (cfg.catMouse) b.push_back("Cat&Mouse");
    if (cfg.snake) b.push_back(cfg.challenge > 85 ? "Nightmare Snake" : "Snake");
    if (cfg.slitherWalls) b.push_back("Slither");
    return b;
}

// --- Real Progression Unlocks (NO dev mode!) ---
ProfileUnlocks computeUnlocks(const PlayerProfile& p, bool devMode) {
    ProfileUnlocks u;
    for (int w = 1; w <= STORY_MAX_WORLDS; ++w) {
        if (devMode || p.getLevelStars(w, getWorldLevelCount(w)) > 0) {
            u.worldsMastered.insert(w);
        }
    }
    auto mastered = [&](int w) { return devMode || u.worldsMastered.count(w) > 0; };

    u.shapes[static_cast<int>(MazeShape::Square)]    = true;
    u.shapes[static_cast<int>(MazeShape::Rectangle)] = mastered(1);
    u.shapes[static_cast<int>(MazeShape::Hexagon)]   = mastered(2);
    u.shapes[static_cast<int>(MazeShape::Triangle)]  = mastered(2);
    u.shapes[static_cast<int>(MazeShape::Circle)]    = mastered(3);
    u.shapes[static_cast<int>(MazeShape::Star)]      = mastered(3);

    u.meshes[static_cast<int>(MazeMesh::Auto)]     = true;
    u.meshes[static_cast<int>(MazeMesh::Square)]   = mastered(8);
    u.meshes[static_cast<int>(MazeMesh::Hexagon)]  = mastered(8);
    u.meshes[static_cast<int>(MazeMesh::Triangle)] = mastered(8);
    u.meshes[static_cast<int>(MazeMesh::Radial)]   = mastered(3);

    u.wallStyles[static_cast<int>(WallStyle::Round)]  = true;
    u.wallStyles[static_cast<int>(WallStyle::Crisp)]  = true;
    u.wallStyles[static_cast<int>(WallStyle::Neon)]   = mastered(1);
    u.wallStyles[static_cast<int>(WallStyle::Double)] = mastered(1);

    u.styles[static_cast<int>(MazeStyle::Balanced)] = true;
    u.styles[static_cast<int>(MazeStyle::Winding)]  = mastered(1);
    u.styles[static_cast<int>(MazeStyle::Branchy)]  = mastered(1);

    u.collectibles = mastered(4);
    u.loops        = mastered(5);
    u.weave        = mastered(5);
    u.fog          = mastered(6);
    u.paintSwirl   = mastered(7);
    u.rotating     = mastered(7);
    u.shifting     = mastered(8);
    u.turnstiles   = mastered(9);
    u.sliding      = mastered(10);
    u.catMouse     = mastered(11);
    u.snake        = mastered(12);
    u.slitherWalls = mastered(13);
    u.invisible    = mastered(14);

    // Background Music Tracks: 0..2 always unlocked, 3..23 unlock when mastering Worlds 1..21!
    u.musicTracks[0] = true;
    u.musicTracks[1] = true;
    u.musicTracks[2] = true;
    for (int w = 1; w <= STORY_MAX_WORLDS; ++w) {
        u.musicTracks[2 + w] = mastered(w);
    }
    return u;
}

} // namespace campaign

int ProfileUnlocks::requiredWorldForShape(MazeShape s) {
    switch (s) {
        case MazeShape::Square:    return 0;
        case MazeShape::Rectangle: return 1;
        case MazeShape::Hexagon:
        case MazeShape::Triangle:  return 2;
        case MazeShape::Circle:
        case MazeShape::Star:      return 3;
    }
    return 0;
}

int ProfileUnlocks::requiredWorldForMesh(MazeMesh m) {
    if (m == MazeMesh::Auto) return 0;
    if (m == MazeMesh::Radial) return 3;
    return 8;
}

int ProfileUnlocks::requiredWorldForWallStyle(WallStyle w) {
    return (w == WallStyle::Round || w == WallStyle::Crisp) ? 0 : 1;
}

int ProfileUnlocks::requiredWorldForMusic(int trackId) {
    return (trackId >= 3 && trackId < 24) ? (trackId - 2) : 0;
}

int ProfileUnlocks::requiredWorldForStyle(MazeStyle s) {
    return (s == MazeStyle::Balanced) ? 0 : 1;
}

int ProfileUnlocks::requiredWorldForModifier(const std::string& k) {
    if (k == "collectibles") return 4;
    if (k == "loops" || k == "weave") return 5;
    if (k == "fog") return 6;
    if (k == "paintSwirl" || k == "rotating") return 7;
    if (k == "shifting") return 8;
    if (k == "turnstiles") return 9;
    if (k == "sliding") return 10;
    if (k == "catMouse") return 11;
    if (k == "snake") return 12;
    if (k == "slitherWalls") return 13;
    if (k == "invisible") return 14;
    return 0;
}

namespace campaign {

// --- All 154 Achievements (exact 1:1 parity with web v3.1.0!) ---
AchievementReport computeAchievements(const PlayerProfile& p) {
    AchievementReport rep;
    std::unordered_set<int> mastered;
    std::array<int, STORY_MAX_WORLDS + 1> wStars{};
    int threeStarStory = 0;
    int perfectWorlds = 0;
    int totalStoryStars = p.totalStoryStars();

    for (int w = 1; w <= STORY_MAX_WORLDS; ++w) {
        int lc = getWorldLevelCount(w);
        int sum = 0;
        for (int l = 1; l <= lc; ++l) {
            int s = p.getLevelStars(w, l);
            sum += s;
            if (s >= 3) ++threeStarStory;
        }
        wStars[w] = sum;
        if (p.getLevelStars(w, lc) > 0) mastered.insert(w);
        if (sum >= lc * 3) ++perfectWorlds;
    }

    std::unordered_set<int> customShapes;
    int customThreeStars = 0;
    for (const auto& cr : p.customRecords) {
        customShapes.insert(static_cast<int>(cr.shape));
        if (cr.bestStars >= 3) ++customThreeStars;
    }

    auto hasFeat = [&](const std::string& id) { return p.earnedAchievements.count(id) > 0; };
    auto add = [&](const std::string& id, AchCategory cat, AchTier tier,
                   const std::string& name, const std::string& desc, bool ok) {
        rep.all.push_back({id, cat, tier, name, desc, ok});
        if (ok) {
            ++rep.earnedCount;
            rep.earnedIds.insert(id);
        }
    };

    // 1. Solve Milestones (10)
    struct Mile { int n; AchTier t; const char* name; const char* desc; };
    static constexpr Mile SOLVES[10] = {
        {1, AchTier::Normal, "First Footsteps", "Solve your very first maze"},
        {10, AchTier::Normal, "Curious Explorer", "Solve 10 mazes total"},
        {25, AchTier::Normal, "Trailblazer", "Solve 25 mazes total"},
        {50, AchTier::Normal, "Seasoned Pathfinder", "Solve 50 mazes total"},
        {100, AchTier::Normal, "Centurion Solver", "Solve 100 mazes total"},
        {250, AchTier::Hard, "Labyrinth Veteran", "Solve 250 mazes total"},
        {500, AchTier::Hard, "Maze Grandmaster", "Solve 500 mazes total"},
        {1000, AchTier::Brutal, "Millennium Navigator", "Solve 1,000 mazes total"},
        {5000, AchTier::Mythic, "Eternal Pathfinder", "Solve 5,000 mazes total"},
        {10000, AchTier::Mythic, "God of the Labyrinth", "Solve 10,000 mazes total!"}
    };
    for (const auto& m : SOLVES) {
        std::string id = (m.n == 1) ? "first_solve" : ("solved_" + std::to_string(m.n));
        add(id, AchCategory::Milestone, m.t, m.name, m.desc, p.totalSolved >= m.n);
    }

    // 2. Mouse Milestones (10)
    static constexpr Mile MICE[10] = {
        {1, AchTier::Normal, "First Catch", "Catch your very first Mouse"},
        {10, AchTier::Normal, "Mouser", "Catch 10 Mice total"},
        {25, AchTier::Normal, "Alley Cat", "Catch 25 Mice total"},
        {50, AchTier::Normal, "Nimble Hunter", "Catch 50 Mice total"},
        {100, AchTier::Normal, "Master Trapper", "Catch 100 Mice total"},
        {250, AchTier::Hard, "Swift Predator", "Catch 250 Mice total"},
        {500, AchTier::Hard, "Apex Hunter", "Catch 500 Mice total"},
        {1000, AchTier::Brutal, "Grand Catcher", "Catch 1,000 Mice total"},
        {5000, AchTier::Mythic, "Feline Legend", "Catch 5,000 Mice total"},
        {10000, AchTier::Mythic, "Cat Deity", "Catch 10,000 Mice total!"}
    };
    for (const auto& m : MICE) {
        add("mice_" + std::to_string(m.n), AchCategory::Milestone, m.t, m.name, m.desc, p.totalMiceCaught >= m.n);
    }

    // 3. Snake Milestones (10)
    static constexpr Mile SNAKES[10] = {
        {1, AchTier::Normal, "Snake Charmer", "Beat your first Snake maze"},
        {10, AchTier::Normal, "Serpent Dodger", "Beat 10 Snake mazes total"},
        {25, AchTier::Normal, "Viper Outrunner", "Beat 25 Snake mazes total"},
        {50, AchTier::Normal, "Cobra Tamer", "Beat 50 Snake mazes total"},
        {100, AchTier::Normal, "Serpent Slayer", "Beat 100 Snake mazes total"},
        {250, AchTier::Hard, "Basilisk Bane", "Beat 250 Snake mazes total"},
        {500, AchTier::Hard, "Hydra Hunter", "Beat 500 Snake mazes total"},
        {1000, AchTier::Brutal, "Dragon Tamer", "Beat 1,000 Snake mazes total"},
        {5000, AchTier::Mythic, "Immortal Charmer", "Beat 5,000 Snake mazes total"},
        {10000, AchTier::Mythic, "Serpent Deity", "Beat 10,000 Snake mazes total!"}
    };
    for (const auto& m : SNAKES) {
        add("snakes_" + std::to_string(m.n), AchCategory::Milestone, m.t, m.name, m.desc, p.totalSnakesBeat >= m.n);
    }

    // 4. Story Star & Mastery Medals (35)
    add("first_3star", AchCategory::Story, AchTier::Normal, "Shining Star", "Earn a 3-Star rating on any Story level", threeStarStory >= 1);
    add("perfect_world", AchCategory::Story, AchTier::Hard, "Flawless World", "Earn 3 Stars on every level in any World", perfectWorlds >= 1);
    add("stars_50", AchCategory::Story, AchTier::Normal, "Star Collector", "Gather 50 Story Mode stars", totalStoryStars >= 50);
    add("stars_150", AchCategory::Story, AchTier::Normal, "Constellation Keeper", "Gather 150 Story Mode stars", totalStoryStars >= 150);
    add("stars_300", AchCategory::Story, AchTier::Hard, "Galaxy Voyager", "Gather 300 Story Mode stars", totalStoryStars >= 300);
    add("stars_500", AchCategory::Story, AchTier::Hard, "Master of Stars", "Gather 500 Story Mode stars", totalStoryStars >= 500);
    add("stars_1000", AchCategory::Story, AchTier::Brutal, "Galactic Sovereign", "Gather 1,000 Story Mode stars", totalStoryStars >= 1000);
    add("stars_1500", AchCategory::Story, AchTier::Mythic, "Solar Sovereign", "Gather 1,500 Story Mode stars!", totalStoryStars >= 1500);
    add("stars_all_dlc", AchCategory::Story, AchTier::Mythic, "Beyond All Limits", "Earn ALL 1,950 / 1,950 Story + DLC stars!", totalStoryStars >= STORY_MAX_STARS);

    static constexpr const char* WM_NAMES[14] = {
        "Forest Runner","Geometry Whiz","Orbital Pilot","Pac-Man Champion","Bridge Architect",
        "Lantern in the Dark","Vortex Artist","Wave Rider","Clockwork Master","Cryptex Slider",
        "Master Chaser","Serpent Tamer","Slither Survivor","Shadow Navigator"
    };
    for (int w = 1; w <= 14; ++w) {
        add("w" + std::to_string(w) + "_master", AchCategory::Story,
            w >= 11 ? AchTier::Hard : AchTier::Normal,
            WM_NAMES[w - 1], std::string("Master World ") + std::to_string(w) + ": " + getWorld(w).name,
            mastered.count(w) > 0);
    }
    auto allM = [&](int a, int b) {
        for (int w = a; w <= b; ++w) if (!mastered.count(w)) return false;
        return true;
    };
    add("act1_done", AchCategory::Story, AchTier::Normal, "Act I Champion", "Master all 5 Worlds of Act I", allM(1, 5));
    add("act2_done", AchCategory::Story, AchTier::Hard, "Act II Champion", "Master all 5 Worlds of Act II", allM(6, 10));
    add("act3_done", AchCategory::Story, AchTier::Hard, "Act III Champion", "Master all 5 Worlds of Act III", allM(11, 15));
    add("w19_master", AchCategory::Story, AchTier::Brutal, "Nightmare Survivor", "Master World 19: Nightmare Labyrinth", mastered.count(19) > 0);
    add("w20_master", AchCategory::Story, AchTier::Mythic, "Apex Grand Master", "Conquer World 20: Apex Pantheon!", mastered.count(20) > 0);

    // Act V Bonus DLC — World 21 (7)
    add("w21_enter", AchCategory::Story, AchTier::Hard, "Into the Unseen", "Clear Level 1 of Bonus World 21", p.getLevelStars(21, 1) > 0);
    add("w21_tier1", AchCategory::Story, AchTier::Hard, "Cartographer of Ghosts", "Clear W21 Maze 25 (Reveal)", p.getLevelStars(21, 25) > 0);
    add("w21_tier2", AchCategory::Story, AchTier::Hard, "Sonar Echolocation", "Clear W21 Maze 50 (Pulse)", p.getLevelStars(21, 50) > 0);
    add("w21_tier3", AchCategory::Story, AchTier::Brutal, "Footsteps in the Void", "Clear W21 Maze 75 (Pure+Full)", p.getLevelStars(21, 75) > 0);
    add("w21_tier4", AchCategory::Story, AchTier::Brutal, "Fading Memory", "Clear W21 Maze 100 (Pure+Last 15)", p.getLevelStars(21, 100) > 0);
    add("w21_tier5_mid", AchCategory::Story, AchTier::Brutal, "Abyss Walker", "Clear W21 Maze 125 (Pure Darkness)", p.getLevelStars(21, 125) > 0);
    add("w21_master", AchCategory::Story, AchTier::Mythic, "Lord of the Unseen", "Conquer all 150 Levels of W21!", mastered.count(21) > 0);

    // 5. Per-World 50% & 100% Stars (21 x 2 = 42 Medals!)
    for (int w = 1; w <= STORY_MAX_WORLDS; ++w) {
        const auto& wi = getWorld(w);
        int maxS = wi.levelCount * 3;
        int halfS = (maxS + 1) / 2;
        AchTier fullT = (w == 20 || w == 21) ? AchTier::Mythic
                      : (wi.act >= 4 ? AchTier::Brutal : (wi.act >= 2 ? AchTier::Hard : AchTier::Normal));
        add("w" + std::to_string(w) + "_half_stars", AchCategory::Story, AchTier::Normal,
            "W" + std::to_string(w) + " Rising Star",
            "Earn 50% stars (" + std::to_string(halfS) + "/" + std::to_string(maxS) + ") in " + wi.name,
            wStars[w] >= halfS);
        add("w" + std::to_string(w) + "_full_stars", AchCategory::Story, fullT,
            "W" + std::to_string(w) + " 100% Perfection",
            "Earn ALL " + std::to_string(maxS) + " stars in " + wi.name,
            wStars[w] >= maxS);
    }

    // 6. 14 Mechanics x 2 (Initiate & 3-Star Master = 28 Medals!)
    static constexpr std::pair<const char*, const char*> MECHS[14] = {
        {"collectibles","Star Hunt"}, {"loops","Trap Loops"}, {"weave","3D Weave"},
        {"fog","Fog Mode"}, {"paintSwirl","Paint Swirl"}, {"rotating","Rotating"},
        {"shifting","Shifting"}, {"turnstiles","Turnstiles"}, {"sliding","Sliding"},
        {"catMouse","Cat & Mouse"}, {"snake","Maze Snake"}, {"slitherWalls","Slither Walls"},
        {"invisible","Invisible Walls"}, {"radial","Radial Mesh"}
    };
    for (const auto& mc : MECHS) {
        std::string idC = std::string("mech_") + mc.first + "_clear";
        std::string id3 = std::string("mech_") + mc.first + "_3star";
        add(idC, AchCategory::Mechanic, AchTier::Normal,
            std::string(mc.second) + " Initiate",
            std::string("Complete a maze with ") + mc.second + " active", hasFeat(idC));
        add(id3, AchCategory::Mechanic, AchTier::Hard,
            std::string(mc.second) + " Master",
            std::string("Earn 3 Stars with ") + mc.second + " active", hasFeat(id3));
    }

    // 7. 21 Custom Mode Feat Medals!
    add("custom_all_shapes", AchCategory::Custom, AchTier::Normal, "Shape Shifter", "Solve Custom mazes on all 6 shapes", customShapes.size() >= 6 || hasFeat("custom_all_shapes"));
    add("custom_3star_5", AchCategory::Custom, AchTier::Normal, "Custom Ace", "Earn 3 Stars on 5 Custom mazes", customThreeStars >= 5 || hasFeat("custom_3star_5"));
    add("custom_speed_demon", AchCategory::Custom, AchTier::Normal, "Lightning Dash", "Custom size 12+ in <15s with 3 Stars", hasFeat("custom_speed_demon"));
    add("custom_perfectionist", AchCategory::Custom, AchTier::Hard, "Zero Detours", "Static Custom 14+ in ideal moves, 0 resets", hasFeat("custom_perfectionist"));
    add("custom_custom_mesh", AchCategory::Custom, AchTier::Normal, "Mesh Alchemist", "3 Stars on Custom Mesh at 60%+ Chal", hasFeat("custom_custom_mesh"));
    add("custom_radial_hex_master", AchCategory::Custom, AchTier::Hard, "Logo Sovereign", "3 Stars Radial Hexagon + Weave/Slide (16+, 70%+)", hasFeat("custom_radial_hex_master"));
    add("custom_giant", AchCategory::Custom, AchTier::Hard, "Colossus Architect", "Beat 32x32+ Custom maze, 0 resets", hasFeat("custom_giant"));
    add("custom_titan", AchCategory::Custom, AchTier::Brutal, "Mega Titan", "3 Stars on 40x40+ Custom maze", hasFeat("custom_titan"));
    add("custom_blind_pilot", AchCategory::Custom, AchTier::Hard, "Blindfolded", "Pure Fog, 18+, 70%+ Chal, 0 resets", hasFeat("custom_blind_pilot"));
    add("custom_pacman_god", AchCategory::Custom, AchTier::Hard, "Grand Collector", "3 Stars with 7+ Ordered Stars, 18+, 70%+", hasFeat("custom_pacman_god"));
    add("custom_weave_master", AchCategory::Custom, AchTier::Hard, "3D Overpass", "3 Stars non-Square Weave, 18+, 75%+", hasFeat("custom_weave_master"));
    add("custom_slide_ace", AchCategory::Custom, AchTier::Hard, "Conveyor Surfer", "Non-Square Sliding at 75%+, 0 resets", hasFeat("custom_slide_ace"));
    add("custom_clockwork", AchCategory::Custom, AchTier::Hard, "Swiss Watch", "Turnstiles + Rotating, 16+, 75%+, 0 resets", hasFeat("custom_clockwork"));
    add("custom_nightmare_snake", AchCategory::Custom, AchTier::Brutal, "Viper Slayer", "Beat Nightmare Snake (88%+), 14+, 0 resets", hasFeat("custom_nightmare_snake"));
    add("custom_apex_predator", AchCategory::Custom, AchTier::Brutal, "Apex Predator", "Cat & Mouse + Nightmare Snake (86%+), 12+", hasFeat("custom_apex_predator"));
    add("custom_living_chaos", AchCategory::Custom, AchTier::Brutal, "Tamer of Chaos", "Slither+Shift+Swirl+Rotate, 16+, 75%+", hasFeat("custom_living_chaos"));
    add("custom_blind_hunt", AchCategory::Custom, AchTier::Brutal, "Phantom Hunter", "Pure Fog + Cat&Mouse + 5+ Ordered Stars", hasFeat("custom_blind_hunt"));
    add("custom_extreme_95", AchCategory::Custom, AchTier::Brutal, "95th Pct Legend", "95th+ pct on 85%+ difficulty Custom, 0 resets", hasFeat("custom_extreme_95"));
    add("custom_ghost_walker", AchCategory::Custom, AchTier::Hard, "Sixth Sense", "Pulse/Pure Invisible Custom, 12+, 60%+, 0 resets", hasFeat("custom_ghost_walker"));
    add("custom_miyazaki", AchCategory::Custom, AchTier::Mythic, "Praise the Maze", "Pure Invisible Custom, 16+, 75%+, 0 resets", hasFeat("custom_miyazaki"));
    add("custom_void_darkness", AchCategory::Custom, AchTier::Mythic, "True Hollow", "Custom Pure Darkness, 14+, 75%+, 0 resets", hasFeat("custom_void_darkness"));
    add("custom_kitchen_sink", AchCategory::Custom, AchTier::Mythic, "Absolute Madness", "Custom 18+, 85%+ with 6+ modifiers active!", hasFeat("custom_kitchen_sink"));

    rep.totalCount = static_cast<int>(rep.all.size());
    return rep;
}

std::vector<std::string> evaluateAndRecordSolveFeats(
    PlayerProfile& p, const MazeConfig& cfg, const CustomSolveRunStats& st,
    const std::unordered_set<std::string>& beforeIds) {

    auto recordMech = [&](bool active, const char* key) {
        if (!active) return;
        p.earnedAchievements.insert(std::string("mech_") + key + "_clear");
        if (st.stars >= 3) p.earnedAchievements.insert(std::string("mech_") + key + "_3star");
    };
    recordMech(cfg.collectibles, "collectibles");
    recordMech(cfg.loops, "loops");
    recordMech(cfg.weave, "weave");
    recordMech(cfg.fog, "fog");
    recordMech(cfg.paintSwirl, "paintSwirl");
    recordMech(cfg.rotating, "rotating");
    recordMech(cfg.shifting, "shifting");
    recordMech(cfg.turnstiles, "turnstiles");
    recordMech(cfg.sliding, "sliding");
    recordMech(cfg.catMouse, "catMouse");
    recordMech(cfg.snake, "snake");
    recordMech(cfg.slitherWalls, "slitherWalls");
    recordMech(cfg.invisible, "invisible");
    recordMech(cfg.mesh == MazeMesh::Radial, "radial");

    if (!cfg.isStory) {
        bool isDyn = cfg.sliding || cfg.shifting || cfg.slitherWalls || cfg.catMouse || cfg.snake;
        bool pureFog = cfg.fog && cfg.fogTrace == TraceMode::Off;
        bool ordStars = cfg.collectibles && cfg.collectibleOrder == CollectibleOrder::Ordered;
        int starCnt = cfg.collectibles ? std::max(cfg.collectibleCount, st.itemsTotal) : 0;

        if (cfg.size >= 12 && st.timeSec > 0 && st.timeSec < 15.0f && st.stars >= 3) p.earnedAchievements.insert("custom_speed_demon");
        if (!isDyn && cfg.size >= 14 && st.resets == 0 && st.idealSteps > 0 && st.moves <= st.idealSteps) p.earnedAchievements.insert("custom_perfectionist");
        if (cfg.mesh != MazeMesh::Auto && cfg.challenge >= 60 && st.stars >= 3) p.earnedAchievements.insert("custom_custom_mesh");
        if (cfg.shape == MazeShape::Hexagon && cfg.mesh == MazeMesh::Radial && (cfg.weave || cfg.sliding) && cfg.size >= 16 && cfg.challenge >= 70 && st.stars >= 3) p.earnedAchievements.insert("custom_radial_hex_master");
        if (cfg.size >= 32 && st.resets == 0) p.earnedAchievements.insert("custom_giant");
        if (cfg.size >= 40 && st.stars >= 3) p.earnedAchievements.insert("custom_titan");
        if (pureFog && cfg.size >= 18 && cfg.challenge >= 70 && st.resets == 0) p.earnedAchievements.insert("custom_blind_pilot");
        if (ordStars && starCnt >= 7 && cfg.size >= 18 && cfg.challenge >= 70 && st.stars >= 3) p.earnedAchievements.insert("custom_pacman_god");
        if (cfg.weave && cfg.shape != MazeShape::Square && cfg.size >= 18 && cfg.challenge >= 75 && st.stars >= 3) p.earnedAchievements.insert("custom_weave_master");
        if (cfg.sliding && (cfg.shape == MazeShape::Circle || cfg.shape == MazeShape::Triangle || cfg.shape == MazeShape::Hexagon || cfg.shape == MazeShape::Star) && cfg.challenge >= 75 && st.resets == 0) p.earnedAchievements.insert("custom_slide_ace");
        if (cfg.turnstiles && cfg.rotating && cfg.size >= 16 && cfg.challenge >= 75 && st.resets == 0) p.earnedAchievements.insert("custom_clockwork");
        if (cfg.snake && cfg.challenge >= 88 && cfg.size >= 14 && st.resets == 0) p.earnedAchievements.insert("custom_nightmare_snake");
        if (cfg.catMouse && cfg.snake && cfg.challenge >= 86 && cfg.size >= 12) p.earnedAchievements.insert("custom_apex_predator");
        if (cfg.slitherWalls && cfg.shifting && cfg.paintSwirl && cfg.rotating && cfg.size >= 16 && cfg.challenge >= 75) p.earnedAchievements.insert("custom_living_chaos");
        if (pureFog && cfg.catMouse && ordStars && starCnt >= 5 && cfg.size >= 14 && cfg.challenge >= 70) p.earnedAchievements.insert("custom_blind_hunt");
        if (st.difficultyScore >= 85 && st.percentile >= 95 && st.resets == 0) p.earnedAchievements.insert("custom_extreme_95");
        if (cfg.invisible && (cfg.invisibleMode == InvisibleMode::Pulse || cfg.invisibleMode == InvisibleMode::Pure) && cfg.size >= 12 && cfg.challenge >= 60 && st.resets == 0) p.earnedAchievements.insert("custom_ghost_walker");
        if (cfg.invisible && cfg.invisibleMode == InvisibleMode::Pure && cfg.size >= 16 && cfg.challenge >= 75 && st.resets == 0) p.earnedAchievements.insert("custom_miyazaki");
        if (cfg.invisible && cfg.invisibleMode == InvisibleMode::Pure && cfg.invisibleTrace == TraceMode::Off && cfg.size >= 14 && cfg.challenge >= 75 && st.resets == 0) p.earnedAchievements.insert("custom_void_darkness");
        if (cfg.activeModifierCount() >= 6 && cfg.size >= 18 && cfg.challenge >= 85) p.earnedAchievements.insert("custom_kitchen_sink");
    }

    auto after = computeAchievements(p);
    std::vector<std::string> newlyUnlocked;
    for (const auto& a : after.all) {
        if (a.unlocked && beforeIds.count(a.id) == 0) {
            newlyUnlocked.push_back(a.name);
        }
    }
    return newlyUnlocked;
}

} // namespace campaign
