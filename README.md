# 🧩 Maze Explorer

A multi-platform 2D/3D-weave maze adventure built for **PC**, **iPad Safari (local Wi-Fi)**, and **Sony PSP Custom Firmware (`EBOOT.PBP`)** — scaling smoothly from kid-friendly first mazes all the way to brutal *Souls*-like invisible labyrinths, rhythmic clockwork hazards, and adaptive soundtracks.

---

## 🌿 Branches at a Glance

| Branch | Platform & Stack | What's Inside |
|---|---|---|
| **`main`** | Go + HTML5 Canvas | Stable `v3.0.0` web release (20-World / 500-level Story Mode, 46 achievements, multi-path mazes, `-dev` mode) + up-to-date project documentation. |
| **`3.1.0`** | Go + HTML5 Canvas (PC & iPad Safari) | **Latest Web Edition**: Concentric Radial Hexagon/Poly meshes, **21 Story Worlds (650 stages)** including Act V bonus DLC (*The Invisible Paths* — 150 invisible stages), **157 achievements**, custom illustrated World artwork & HD *Maze Explorer* logo, PSP-inspired glossy glass UI, **24-track procedural Web Audio soundtrack** with World-mastery unlocks, **dynamic Cat & Mouse / Snake proximity audio**, and **beat-synced Turnstiles & Shifting Waves**. |
| **`1.0.0-PSP`** | C++17 + SDL2 (`EBOOT.PBP`) | **Native Sony PSP Homebrew Edition** (PSP-2000 / 1000 / 3000 / Go / Vita Adrenaline / PPSSPP): single-player standalone `EBOOT.PBP` with full 21-World / 650-stage parity, embedded World artwork, Concentric Radial Hex/Poly & symmetric 3D polar Weave, **24-track 22.05 kHz real-time PCM adaptive synth**, beat-synced Turnstiles & Shifting Waves, **World music inside each Level Selector**, and authentic **XMB media (`ICON0.PNG`, `PIC0.PNG`, `PIC1.PNG`, and looping Sony ATRAC3 `SND0.AT3` title music)**. |

---

## ✨ Key Features (`3.1.0` & `1.0.0-PSP`)

- **🗺️ 21-World Story Mode (650 Stages / 1,950 ★)**:
  - Progresses across **Acts I–IV** (`Worlds 1–20`) plus **Act V Bonus DLC** (**World 21: *The Invisible Paths*** — 150 stages across Reveal, Pulse, Pure + Trace, and Pure Darkness).
  - Mastering each Story World unlocks its shapes, meshes, modifiers, and **biome soundtrack** for Custom Mode.
- **🔷 6 Shapes, 5 Meshes & 4 Wall Styles**:
  - **Shapes**: Square, Rectangle, Hexagon, Triangle, Circle (Polar), Star.
  - **Meshes**: Auto, Square, Hexagon, Triangle, and **Concentric Radial** (true radial hexagon & polygon grids).
  - **Wall Styles**: Round, Crisp, Neon Glow, Double.
- **⚡ 13 Live Gameplay Modifiers**:
  - *Star Hunt* (Any Order & Ordered `1→2→3`), *Trap Loops* (with deceptive multi-paths), *3D Weave Bridges*, *Fog of War* (Full / Last 15 / Off trace), *Paint Swirl*, *Rotating Maze*, *Shifting Waves* (**beat-synced**), *Turnstile Doors* (**beat-synced**), *Sliding Lanes* (multi-axis aligned to shape faces & rings), *Cat & Mouse Chase*, *Maze Snake* (Kids / Solver / Nightmare wall-carver), *Slither Walls*, and *Invisible Walls* (Reveal / Pulse / Pure).
- **🎵 24-Track Procedural & Adaptive Soundtrack (Zero External Audio Bloat)**:
  - Unique handcrafted themes for Main Menu (*Sky Citadel*), Story Map (*Explorer Atlas*), Custom Workshop, and **all 21 Story Worlds** — unlocked for the Custom Mode jukebox as you master each World.
  - **Dynamic Proximity Audio**: Real-time tempo lift, filter opening, synchronized heartbeat, in-key pulsing bass, urgent hi-hats & hiss as the **Snake** closes in; octave-higher sparkle arpeggios, chase percussion & squeaks as you close in on the **Mouse**.
  - **Rhythmic Beat Telegraphing**: Turnstile Doors (*tick… tock… CLANK!*) and Shifting Waves pulse directly on the musical beat with challenge-scaled intervals (works even when music is muted).
- **🏅 Profiles, Achievements & Replayable Records**:
  - Per-profile themes, avatars, lifetime stats, **157 medals** (Web) / **154 medals** (PSP), and replayable Custom Mode seed records.

---

## 🌐 Running the Web Edition (`3.1.0` or `main`)

### Prerequisites
- [Go 1.21+](https://go.dev/dl/)

### Start the Server on PC
1. Checkout the latest web branch:
   ```bash
   git checkout 3.1.0
   ```
2. Run the server from the repo root:
   ```bash
   go run ./cmd/server/main.go
   ```
   *(Optional)* Enable **Developer Mode** for a specific profile (unlocks all 21 Worlds, Custom Mode modifiers, all 24 soundtracks, and profile reset tools):
   ```bash
   go run ./cmd/server/main.go -dev <ProfileName>
   ```
3. The server automatically binds port `80` (falling back to `8080` if port `80` is busy) and prints your local URLs:
   - **Host PC**: `http://localhost/maze` (or `http://localhost:8080/maze`)
   - **iPad / LAN**: `http://<YOUR-PC-IP>/maze` (or `:8080/maze`)

### Playing on iPad (Safari)
1. Connect your iPad to the same Wi-Fi network as your PC.
2. Open Safari and visit the LAN URL printed in the terminal.
3. Tap **Share → Add to Home Screen** for a full-screen, app-like experience with touch drag controls and first-tap Web Audio unlock.

---

## 🎮 Building & Running the Sony PSP Edition (`1.0.0-PSP`)

The PSP edition compiles into a single self-contained **`EBOOT.PBP`** (with embedded fonts, world artwork, avatars, real-time 24-track PCM synthesizer, and XMB `ICON0`/`PIC0`/`PIC1`/`SND0.AT3`).

### 1. Switch to the PSP Branch
```bash
git checkout 1.0.0-PSP
```

### 2. Build `EBOOT.PBP` via Docker (Recommended — Zero Local SDK Setup)
Make sure **Docker Desktop** is running (and close `EBOOT.PBP` in PPSSPP if it's currently open).

- **Windows (PowerShell)**:
  ```powershell
  .\psp\build_psp.ps1
  ```
  *(Pass `-Clean` for a fresh build directory: `.\psp\build_psp.ps1 -Clean`)*

- **macOS / Linux**:
  ```bash
  docker run --rm -v "$(pwd):/src" -w /src/psp pspdev/pspdev:latest bash -c \
    "psp-cmake -DCMAKE_BUILD_TYPE=Release -DBUILD_PRX=1 -S /src/psp -B /src/psp/build-psp && cmake --build /src/psp/build-psp -j"
  mkdir -p psp/dist/MazeExplorer
  cp psp/build-psp/EBOOT.PBP psp/dist/MazeExplorer/EBOOT.PBP
  ```

The ready-to-play binary is written to:
```text
psp/dist/MazeExplorer/EBOOT.PBP
```

### 3. Test in PPSSPP or Install on a Real PSP
- **PPSSPP Emulator**: Open PPSSPP → `File → Load...` → select `psp/dist/MazeExplorer/EBOOT.PBP`.
- **Real PSP-1000 / 2000 / 3000 / Go (CFW: PRO-C2 / ARK-4) or PS Vita (Adrenaline)**:
  1. Copy the folder `psp/dist/MazeExplorer/` to `ms0:/PSP/GAME/MazeExplorer/`.
  2. On the PSP XMB, go to **Game → Memory Stick** — highlighting **Maze Explorer** displays the custom XMB art and plays the looping *Sky Citadel* (`SND0.AT3`) theme!
  3. Profile saves are stored automatically in `profiles.json` next to `EBOOT.PBP`.

### 4. PSP Controls

| PSP Button | PPSSPP Keyboard | Action |
|---|---|---|
| **D-Pad / Analog Nub** | Arrow Keys / WASD | Move explorer / Navigate menus & World Map |
| **× (Cross)** | Enter / Space | Confirm / Select / Change option / Replay record |
| **○ (Circle)** | Esc / Backspace | Back |
| **△ (Triangle)** | R / T | Edit profile (menus) / Reset maze path (in game) |
| **□ (Square)** | Z / Tab | Toggle SFX (menus) / Camera Zoom `FIT ↔ ZOOM` (in game) |
| **L / R Triggers** | Q / E | Cycle Theme / Switch tabs / Jump Act / Randomize seed |
| **START** | P | Pause (SFX & Music toggles) / Quick-launch Custom Maze |
| **SELECT** | Delete | Delete profile (Profile Select) |

### 5. PSP Developer Mode & Tools
- **Unlock All 21 Worlds, Modifiers & 24 Soundtracks (Dev Mode)**:
  - Open **Configuration**, hold **`L + R`**, and press **`SELECT`** to toggle `DEV` mode live; **or** place an empty `devmode.txt` file beside `EBOOT.PBP`.
- **Automated PPSSPP Visual QA**:
  - Edit the PPSSPP path if needed and run `.\psp\tools\test_ppsspp.ps1` to capture pixel-exact `480×272` screenshots into `psp/build-psp/shots/`.
- **Regenerating XMB `SND0.AT3` Music**:
  - Run `python psp/tools/gen_xmb_snd0.py sky_citadel.wav` to render the seamless 44.1 kHz stereo *Sky Citadel* loop, then encode with `openat3 -e -br 132 -wholeloop sky_citadel.wav psp/assets/SND0.AT3` (Sony ATRAC3 LP2 with native 8-byte `fact` + `smpl` loop chunks) and rebuild `EBOOT.PBP`.
