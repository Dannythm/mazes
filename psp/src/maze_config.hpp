#pragma once
#include <SDL.h>
#include <string>

enum class MazeShape { Square = 0, Rectangle = 1, Hexagon = 2, Triangle = 3, Circle = 4, Star = 5 };
enum class MazeMesh  { Auto = 0, Square = 1, Hexagon = 2, Triangle = 3, Radial = 4 };
enum class MazeStyle { Balanced = 0, Winding = 1, Branchy = 2 };
enum class WallStyle { Round = 0, Crisp = 1, Neon = 2, Double = 3 };
enum class TraceMode { Off = 0, Last15 = 1, Full = 2 };
enum class InvisibleMode { Reveal = 0, Pulse = 1, Pure = 2 };
enum class CollectibleOrder { AnyOrder = 0, Ordered = 1 };
enum class SlideAxis { Horiz = 0, Vert = 1, Hex0 = 2, Hex1 = 3, Hex2 = 4, Tri0 = 5, Tri1 = 6, RingAlt = 7 };

inline constexpr int SHAPE_COUNT = 6;
inline constexpr int MESH_COUNT = 5;
inline constexpr int WALL_STYLE_COUNT = 4;

const char* shapeKey(MazeShape s);
const char* shapeLabel(MazeShape s);
MazeShape shapeFromKey(const std::string& k);
const char* meshLabel(MazeMesh m);
const char* styleLabel(MazeStyle s);
const char* wallStyleLabel(WallStyle w);
const char* traceLabel(TraceMode t);
const char* invisLabel(InvisibleMode m);
const char* slideAxisLabel(SlideAxis a);

struct MazeConfig {
    MazeShape shape = MazeShape::Square;
    MazeMesh mesh = MazeMesh::Auto;
    MazeStyle style = MazeStyle::Balanced;
    WallStyle wallStyle = WallStyle::Round;
    int size = 10;           // 6..40
    int challenge = 35;      // 5..98

    // All 13 Gameplay Modifiers!
    bool loops = false;
    bool weave = false;
    bool fog = false;
    TraceMode fogTrace = TraceMode::Last15;
    bool invisible = false;
    InvisibleMode invisibleMode = InvisibleMode::Reveal;
    TraceMode invisibleTrace = TraceMode::Full;
    bool collectibles = false;
    CollectibleOrder collectibleOrder = CollectibleOrder::AnyOrder;
    int collectibleCount = 3;
    bool paintSwirl = false;
    bool rotating = false;
    bool shifting = false;
    bool turnstiles = false;
    bool sliding = false;
    SlideAxis slideAxis = SlideAxis::Horiz;
    bool slitherWalls = false;
    bool catMouse = false;
    bool snake = false;

    int musicTrack = 0;      // 0=Custom Workshop, 1=Menu, 2=Map, 3..23=W1..W21
    std::string seed = "1266974";

    // Story metadata
    bool isStory = false;
    int storyWorld = 1;
    int storyLevel = 1;
    int threeStarPct = 78;

    int activeModifierCount() const {
        return (loops ? 1 : 0) + (weave ? 1 : 0) + (fog ? 1 : 0) + (invisible ? 1 : 0)
             + (collectibles ? 1 : 0) + (paintSwirl ? 1 : 0) + (rotating ? 1 : 0)
             + (shifting ? 1 : 0) + (turnstiles ? 1 : 0) + (sliding ? 1 : 0)
             + (slitherWalls ? 1 : 0) + (catMouse ? 1 : 0) + (snake ? 1 : 0);
    }

    int estimatedDifficultyPct() const;
};
