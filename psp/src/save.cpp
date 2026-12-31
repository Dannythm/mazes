#include "save.hpp"
#include <algorithm>
#include <cctype>
#include <cmath>
#include <cstdio>
#include <fstream>
#include <sstream>

// --- maze_config.hpp label helpers ---
const char* shapeKey(MazeShape s) {
    switch (s) {
        case MazeShape::Square:    return "square";
        case MazeShape::Rectangle: return "rectangle";
        case MazeShape::Hexagon:   return "hexagon";
        case MazeShape::Triangle:  return "triangle";
        case MazeShape::Circle:    return "circle";
        case MazeShape::Star:      return "star";
    }
    return "square";
}

const char* shapeLabel(MazeShape s) {
    switch (s) {
        case MazeShape::Square:    return "Square";
        case MazeShape::Rectangle: return "Rectangle";
        case MazeShape::Hexagon:   return "Hexagon";
        case MazeShape::Triangle:  return "Triangle";
        case MazeShape::Circle:    return "Circle";
        case MazeShape::Star:      return "Star";
    }
    return "Square";
}

MazeShape shapeFromKey(const std::string& k) {
    if (k == "rectangle") return MazeShape::Rectangle;
    if (k == "hexagon")   return MazeShape::Hexagon;
    if (k == "triangle")  return MazeShape::Triangle;
    if (k == "circle")    return MazeShape::Circle;
    if (k == "star")      return MazeShape::Star;
    return MazeShape::Square;
}

const char* meshLabel(MazeMesh m) {
    switch (m) {
        case MazeMesh::Auto:     return "Auto";
        case MazeMesh::Square:   return "Square";
        case MazeMesh::Hexagon:  return "Hexagon";
        case MazeMesh::Triangle: return "Triangle";
        case MazeMesh::Radial:   return "Radial";
    }
    return "Auto";
}

const char* styleLabel(MazeStyle s) {
    switch (s) {
        case MazeStyle::Balanced: return "Balanced";
        case MazeStyle::Winding:  return "Winding";
        case MazeStyle::Branchy:  return "Branchy";
    }
    return "Balanced";
}

const char* wallStyleLabel(WallStyle w) {
    switch (w) {
        case WallStyle::Round:  return "Round";
        case WallStyle::Crisp:  return "Crisp";
        case WallStyle::Neon:   return "Neon Glow";
        case WallStyle::Double: return "Double";
    }
    return "Round";
}

const char* traceLabel(TraceMode t) {
    switch (t) {
        case TraceMode::Off:    return "Off";
        case TraceMode::Last15: return "Last 15";
        case TraceMode::Full:   return "Full";
    }
    return "Off";
}

const char* invisLabel(InvisibleMode m) {
    switch (m) {
        case InvisibleMode::Reveal: return "Reveal";
        case InvisibleMode::Pulse:  return "Pulse";
        case InvisibleMode::Pure:   return "Pure";
    }
    return "Reveal";
}

const char* slideAxisLabel(SlideAxis a) {
    switch (a) {
        case SlideAxis::Horiz:   return "Horizontal";
        case SlideAxis::Vert:    return "Vertical";
        case SlideAxis::Hex0:    return "Hex 0 deg";
        case SlideAxis::Hex1:    return "Hex 60 deg";
        case SlideAxis::Hex2:    return "Hex 120 deg";
        case SlideAxis::Tri0:    return "Tri 0 deg";
        case SlideAxis::Tri1:    return "Tri 60 deg";
        case SlideAxis::RingAlt: return "Ring Alt";
    }
    return "Horizontal";
}

int MazeConfig::estimatedDifficultyPct() const {
    double score = 10.0 + (size - 6) * 1.45 + challenge * 0.42;
    if (shape == MazeShape::Hexagon || shape == MazeShape::Triangle) score += 5.0;
    if (shape == MazeShape::Circle || shape == MazeShape::Star) score += 7.0;
    if (loops) score += 4.0;
    if (weave) score += 7.0;
    if (collectibles) score += (collectibleOrder == CollectibleOrder::Ordered ? 10.0 : 6.0);
    if (fog) {
        score += (fogTrace == TraceMode::Off ? 14.0 : (fogTrace == TraceMode::Last15 ? 9.0 : 5.0));
    }
    if (invisible) {
        double inv = (invisibleMode == InvisibleMode::Pure ? 18.0 : (invisibleMode == InvisibleMode::Pulse ? 13.0 : 9.0));
        if (invisibleTrace == TraceMode::Full) inv -= 4.0;
        else if (invisibleTrace == TraceMode::Last15) inv -= 2.0;
        score += inv;
    }
    if (turnstiles) score += 7.0;
    if (rotating) score += 5.0;
    if (catMouse) score += 10.0;
    if (snake) score += (challenge > 85 ? 18.0 : 11.0);
    if (shifting) score += 3.0;
    if (sliding || slitherWalls) score += 2.0;
    return std::clamp(static_cast<int>(std::round(score)), 5, 99);
}

// --- Theme / Avatar helpers ---
const char* themeKey(ThemeId t) {
    switch (t) {
        case ThemeId::Space:  return "space";
        case ThemeId::Magic:  return "magic";
        case ThemeId::Forest: return "forest";
        case ThemeId::Sunset: return "sunset";
    }
    return "space";
}

const char* themeDisplayName(ThemeId t) {
    switch (t) {
        case ThemeId::Space:  return "Space Dark";
        case ThemeId::Magic:  return "Magic Pink";
        case ThemeId::Forest: return "Forest Mint";
        case ThemeId::Sunset: return "Sunset Neon";
    }
    return "Space Dark";
}

ThemeId themeFromKey(const std::string& k) {
    if (k == "magic" || k == "pink") return ThemeId::Magic;
    if (k == "forest") return ThemeId::Forest;
    if (k == "sunset") return ThemeId::Sunset;
    return ThemeId::Space;
}

const char* avatarKey(AvatarId a) {
    switch (a) {
        case AvatarId::Unicorn: return "unicorn";
        case AvatarId::Fairy:   return "fairy";
        case AvatarId::Wand:    return "magic_wand";
        case AvatarId::Rocket:  return "rocket";
        case AvatarId::Dino:    return "dino";
        case AvatarId::Car:     return "car";
    }
    return "dino";
}

const char* avatarDisplayName(AvatarId a) {
    switch (a) {
        case AvatarId::Unicorn: return "Unicorn";
        case AvatarId::Fairy:   return "Fairy";
        case AvatarId::Wand:    return "Wand";
        case AvatarId::Rocket:  return "Rocket";
        case AvatarId::Dino:    return "Dino";
        case AvatarId::Car:     return "Race Car";
    }
    return "Dino";
}

AvatarId avatarFromKey(const std::string& k) {
    if (k == "unicorn")    return AvatarId::Unicorn;
    if (k == "fairy")      return AvatarId::Fairy;
    if (k == "magic_wand") return AvatarId::Wand;
    if (k == "rocket")     return AvatarId::Rocket;
    if (k == "car")        return AvatarId::Car;
    return AvatarId::Dino;
}

// --- PlayerProfile methods ---
int PlayerProfile::getLevelStars(int worldId, int level) const {
    char buf[32];
    std::snprintf(buf, sizeof(buf), "ch%d_lvl%d", worldId, level);
    auto it = storyStars.find(buf);
    return (it != storyStars.end()) ? it->second : 0;
}

void PlayerProfile::setLevelStars(int worldId, int level, int stars) {
    char buf[32];
    std::snprintf(buf, sizeof(buf), "ch%d_lvl%d", worldId, level);
    int cur = getLevelStars(worldId, level);
    if (stars > cur) {
        storyStars[buf] = std::clamp(stars, 0, 3);
    }
}

int PlayerProfile::totalStoryStars() const {
    int sum = 0;
    for (const auto& kv : storyStars) sum += kv.second;
    return sum;
}

int PlayerProfile::worldStars(int worldId, int levelCount) const {
    int sum = 0;
    for (int l = 1; l <= levelCount; ++l) sum += getLevelStars(worldId, l);
    return sum;
}

int PlayerProfile::highestUnlockedLevel(int worldId, int levelCount) const {
    int unlocked = 1;
    for (int l = 1; l < levelCount; ++l) {
        if (getLevelStars(worldId, l) > 0) unlocked = l + 1;
    }
    return unlocked;
}

// --- Lightweight dependency-free JSON serialization ---
namespace {

int parseIntField(const std::string& json, const std::string& key, int fallback) {
    std::string needle = "\"" + key + "\"";
    size_t pos = json.find(needle);
    if (pos == std::string::npos) return fallback;
    pos = json.find(':', pos + needle.size());
    if (pos == std::string::npos) return fallback;
    ++pos;
    while (pos < json.size() && std::isspace(static_cast<unsigned char>(json[pos]))) ++pos;
    bool neg = false;
    if (pos < json.size() && json[pos] == '-') { neg = true; ++pos; }
    if (pos >= json.size() || !std::isdigit(static_cast<unsigned char>(json[pos]))) return fallback;
    int val = 0;
    while (pos < json.size() && std::isdigit(static_cast<unsigned char>(json[pos]))) {
        val = val * 10 + (json[pos] - '0');
        ++pos;
    }
    return neg ? -val : val;
}

float parseFloatField(const std::string& json, const std::string& key, float fallback) {
    std::string needle = "\"" + key + "\"";
    size_t pos = json.find(needle);
    if (pos == std::string::npos) return fallback;
    pos = json.find(':', pos + needle.size());
    if (pos == std::string::npos) return fallback;
    ++pos;
    while (pos < json.size() && std::isspace(static_cast<unsigned char>(json[pos]))) ++pos;
    char* endp = nullptr;
    float v = std::strtof(json.c_str() + pos, &endp);
    return (endp != json.c_str() + pos) ? v : fallback;
}

std::string parseStringField(const std::string& json, const std::string& key, const std::string& fallback) {
    std::string needle = "\"" + key + "\"";
    size_t pos = json.find(needle);
    if (pos == std::string::npos) return fallback;
    pos = json.find(':', pos + needle.size());
    if (pos == std::string::npos) return fallback;
    pos = json.find('"', pos + 1);
    if (pos == std::string::npos) return fallback;
    size_t end = json.find('"', pos + 1);
    if (end == std::string::npos) return fallback;
    return json.substr(pos + 1, end - pos - 1);
}

std::string extractBracedBlock(const std::string& json, const std::string& key, char openCh, char closeCh) {
    std::string needle = "\"" + key + "\"";
    size_t pos = json.find(needle);
    if (pos == std::string::npos) return "";
    size_t start = json.find(openCh, pos + needle.size());
    if (start == std::string::npos) return "";
    int depth = 0;
    bool inStr = false;
    for (size_t i = start; i < json.size(); ++i) {
        char c = json[i];
        if (c == '"') inStr = !inStr;
        if (inStr) continue;
        if (c == openCh) ++depth;
        else if (c == closeCh) {
            --depth;
            if (depth == 0) return json.substr(start, i - start + 1);
        }
    }
    return "";
}

std::string escapeJson(const std::string& s) {
    std::string out;
    out.reserve(s.size());
    for (char c : s) {
        if (c == '"' || c == '\\') out.push_back('_');
        else if (static_cast<unsigned char>(c) >= 32) out.push_back(c);
    }
    return out;
}

PlayerProfile parseProfileObject(const std::string& obj, int fallbackIdx) {
    PlayerProfile p;
    p.id = parseStringField(obj, "id", "p" + std::to_string(fallbackIdx + 1));
    p.name = parseStringField(obj, "name", "Explorer");
    if (p.name.empty()) p.name = "Explorer";
    p.avatar = avatarFromKey(parseStringField(obj, "avatar", "dino"));
    p.theme = themeFromKey(parseStringField(obj, "theme", "space"));
    p.totalSolved = std::max(0, parseIntField(obj, "total_solved", 0));
    p.totalMoves = std::max(0, parseIntField(obj, "total_moves", 0));
    p.totalTimeSec = std::max(0, parseIntField(obj, "total_time_sec", 0));
    p.totalMiceCaught = std::max(0, parseIntField(obj, "total_mice_caught", 0));
    p.totalSnakesBeat = std::max(0, parseIntField(obj, "total_snakes_beat", 0));

    // Parse story_stars map ("chX_lvlY": N)
    std::string starsBlock = extractBracedBlock(obj, "story_stars", '{', '}');
    size_t pos = 0;
    while (pos < starsBlock.size()) {
        size_t q1 = starsBlock.find('"', pos);
        if (q1 == std::string::npos) break;
        size_t q2 = starsBlock.find('"', q1 + 1);
        if (q2 == std::string::npos) break;
        std::string k = starsBlock.substr(q1 + 1, q2 - q1 - 1);
        size_t col = starsBlock.find(':', q2 + 1);
        if (col == std::string::npos) break;
        size_t vpos = col + 1;
        while (vpos < starsBlock.size() && std::isspace(static_cast<unsigned char>(starsBlock[vpos]))) ++vpos;
        int v = 0;
        while (vpos < starsBlock.size() && std::isdigit(static_cast<unsigned char>(starsBlock[vpos]))) {
            v = v * 10 + (starsBlock[vpos] - '0');
            ++vpos;
        }
        if (v > 0) p.storyStars[k] = std::clamp(v, 1, 3);
        pos = vpos;
    }

    // Parse earned_achievements string array
    std::string achBlock = extractBracedBlock(obj, "earned_achievements", '[', ']');
    pos = 0;
    while (pos < achBlock.size()) {
        size_t q1 = achBlock.find('"', pos);
        if (q1 == std::string::npos) break;
        size_t q2 = achBlock.find('"', q1 + 1);
        if (q2 == std::string::npos) break;
        p.earnedAchievements.insert(achBlock.substr(q1 + 1, q2 - q1 - 1));
        pos = q2 + 1;
    }

    // Parse custom_records array
    std::string recBlock = extractBracedBlock(obj, "custom_records", '[', ']');
    pos = 0;
    while (pos < recBlock.size() && p.customRecords.size() < 30) {
        size_t start = recBlock.find('{', pos);
        if (start == std::string::npos) break;
        size_t end = recBlock.find('}', start);
        if (end == std::string::npos) break;
        std::string item = recBlock.substr(start, end - start + 1);
        CustomRecord cr;
        cr.key = parseStringField(item, "key", "");
        cr.shape = shapeFromKey(parseStringField(item, "shape", "square"));
        cr.size = std::clamp(parseIntField(item, "size", 10), 6, 40);
        cr.challenge = std::clamp(parseIntField(item, "challenge", 50), 5, 98);
        cr.seed = parseStringField(item, "seed", "1266974");
        cr.bestStars = std::clamp(parseIntField(item, "stars", 0), 0, 3);
        cr.bestMoves = std::max(0, parseIntField(item, "moves", 0));
        cr.bestTimeSec = std::max(0.0f, parseFloatField(item, "time", 0.0f));
        cr.bestPercentile = std::clamp(parseIntField(item, "pct", 0), 0, 99);
        if (!cr.seed.empty()) p.customRecords.push_back(cr);
        pos = end + 1;
    }
    return p;
}

} // namespace

std::string SaveManager::defaultSavePath() {
    return "profiles.json";
}

void SaveManager::initDefaults(SaveData& data) {
    data.profiles.clear();

    PlayerProfile p1;
    p1.id = "p1";
    p1.name = "Dino";
    p1.avatar = AvatarId::Dino;
    p1.theme = ThemeId::Space;
    data.profiles.push_back(p1);

    PlayerProfile p2;
    p2.id = "p2";
    p2.name = "Star";
    p2.avatar = AvatarId::Unicorn;
    p2.theme = ThemeId::Magic;
    data.profiles.push_back(p2);

    data.activeIndex = 0;
    data.settings = AppSettings{};
}

bool SaveManager::load(SaveData& out, const std::string& path) {
    std::string filePath = path.empty() ? defaultSavePath() : path;
    auto tryLoadFile = [&](const std::string& p) -> bool {
        std::ifstream in(p);
        if (!in.is_open()) return false;
        std::ostringstream ss;
        ss << in.rdbuf();
        std::string data = ss.str();
        if (data.size() < 8) return false;

        out.profiles.clear();
        out.activeIndex = std::max(0, parseIntField(data, "active_index", 0));

        std::string setBlock = extractBracedBlock(data, "settings", '{', '}');
        if (!setBlock.empty()) {
            out.settings.soundMuted = (parseIntField(setBlock, "sound_muted", 0) != 0);
            out.settings.musicMuted = (parseIntField(setBlock, "music_muted", 0) != 0);
            out.settings.autoZoomLarge = (parseIntField(setBlock, "auto_zoom", 1) != 0);
            out.settings.analogSensitivity = std::clamp(parseIntField(setBlock, "analog_sens", 1), 0, 2);
            out.settings.defaultWallStyle = static_cast<WallStyle>(
                std::clamp(parseIntField(setBlock, "wall_style", 0), 0, WALL_STYLE_COUNT - 1));
        }

        std::string arr = extractBracedBlock(data, "profiles", '[', ']');
        if (!arr.empty()) {
            size_t pos = 1;
            int idx = 0;
            while (pos < arr.size() && static_cast<int>(out.profiles.size()) < MAX_PROFILES) {
                size_t start = arr.find('{', pos);
                if (start == std::string::npos) break;
                int depth = 0;
                bool inStr = false;
                size_t cur = start;
                for (; cur < arr.size(); ++cur) {
                    char ch = arr[cur];
                    if (ch == '"') inStr = !inStr;
                    if (inStr) continue;
                    if (ch == '{') ++depth;
                    else if (ch == '}') {
                        --depth;
                        if (depth == 0) break;
                    }
                }
                if (depth != 0) break;
                out.profiles.push_back(parseProfileObject(arr.substr(start, cur - start + 1), idx++));
                pos = cur + 1;
            }
        } else if (data.find("\"name\"") != std::string::npos) {
            out.profiles.push_back(parseProfileObject(data, 0));
        }
        return !out.profiles.empty();
    };

    // Crash-safe Memory Stick recovery: fall back to .bak if primary save was ever truncated!
    if (!tryLoadFile(filePath) && !tryLoadFile(filePath + ".bak")) {
        initDefaults(out);
        return false;
    }
    if (out.activeIndex >= static_cast<int>(out.profiles.size())) out.activeIndex = 0;
    return true;
}

bool SaveManager::save(const SaveData& data, const std::string& path) {
    std::string filePath = path.empty() ? defaultSavePath() : path;
    std::string tmpPath  = filePath + ".tmp";
    std::string bakPath  = filePath + ".bak";

    {
        std::ofstream out(tmpPath, std::ios::trunc);
        if (!out.is_open()) return false;

        out << "{\n";
        out << "  \"active_index\": " << data.activeIndex << ",\n";
        out << "  \"settings\": {\n";
        out << "    \"sound_muted\": " << (data.settings.soundMuted ? 1 : 0) << ",\n";
        out << "    \"music_muted\": " << (data.settings.musicMuted ? 1 : 0) << ",\n";
        out << "    \"auto_zoom\": " << (data.settings.autoZoomLarge ? 1 : 0) << ",\n";
        out << "    \"analog_sens\": " << data.settings.analogSensitivity << ",\n";
        out << "    \"wall_style\": " << static_cast<int>(data.settings.defaultWallStyle) << "\n";
        out << "  },\n";
        out << "  \"profiles\": [\n";
        for (size_t idx = 0; idx < data.profiles.size(); ++idx) {
            const PlayerProfile& p = data.profiles[idx];
            out << "    {\n";
            out << "      \"id\": \"" << escapeJson(p.id) << "\",\n";
            out << "      \"name\": \"" << escapeJson(p.name) << "\",\n";
            out << "      \"avatar\": \"" << avatarKey(p.avatar) << "\",\n";
            out << "      \"theme\": \"" << themeKey(p.theme) << "\",\n";
            out << "      \"total_solved\": " << p.totalSolved << ",\n";
            out << "      \"total_moves\": " << p.totalMoves << ",\n";
            out << "      \"total_time_sec\": " << p.totalTimeSec << ",\n";
            out << "      \"total_mice_caught\": " << p.totalMiceCaught << ",\n";
            out << "      \"total_snakes_beat\": " << p.totalSnakesBeat << ",\n";

            out << "      \"story_stars\": {";
            bool first = true;
            for (const auto& kv : p.storyStars) {
                if (kv.second <= 0) continue;
                if (!first) out << ",";
                out << "\"" << escapeJson(kv.first) << "\":" << kv.second;
                first = false;
            }
            out << "},\n";

            out << "      \"earned_achievements\": [";
            first = true;
            for (const auto& aid : p.earnedAchievements) {
                if (!first) out << ",";
                out << "\"" << escapeJson(aid) << "\"";
                first = false;
            }
            out << "],\n";

            out << "      \"custom_records\": [";
            for (size_t r = 0; r < p.customRecords.size(); ++r) {
                const CustomRecord& cr = p.customRecords[r];
                if (r > 0) out << ",";
                char tbuf[32];
                std::snprintf(tbuf, sizeof(tbuf), "%.1f", cr.bestTimeSec);
                out << "{\"key\":\"" << escapeJson(cr.key)
                    << "\",\"shape\":\"" << shapeKey(cr.shape)
                    << "\",\"size\":" << cr.size
                    << ",\"challenge\":" << cr.challenge
                    << ",\"seed\":\"" << escapeJson(cr.seed)
                    << "\",\"stars\":" << cr.bestStars
                    << ",\"moves\":" << cr.bestMoves
                    << ",\"time\":" << tbuf
                    << ",\"pct\":" << cr.bestPercentile << "}";
            }
            out << "]\n";
            out << "    }" << (idx + 1 < data.profiles.size() ? ",\n" : "\n");
        }
        out << "  ]\n";
        out << "}\n";
        out.flush();
        if (!out.good()) {
            out.close();
            std::remove(tmpPath.c_str());
            return false;
        }
    }

    // Atomic swap on Memory Stick: preserve previous valid save in .bak, then promote .tmp -> primary!
    std::remove(bakPath.c_str());
    std::rename(filePath.c_str(), bakPath.c_str());
    if (std::rename(tmpPath.c_str(), filePath.c_str()) != 0) {
        // Restore backup if rename failed
        std::rename(bakPath.c_str(), filePath.c_str());
        std::remove(tmpPath.c_str());
        return false;
    }
    return true;
}
