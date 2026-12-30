# Kid Maze Explorer — PSP Homebrew Edition (v1.0.0-PSP)

Full single-player C++17 + SDL2 (`SDL2_ttf` + `SDL2_image` + `SDL2_gfx`) port of **Kid Maze Explorer** for **Sony PSP-2000** (and PSP-1000 / 3000 / Go / Vita Adrenaline / PPSSPP) running Custom Firmware (PRO-C2 / ARK-4).

## Full-Parity Features (Single Standalone `EBOOT.PBP`)
- **Profile Selection Main Screen & Per-Profile Themes**: Up to **6 saved explorers** with **6 glossy illustrated Avatars** (`Unicorn`, `Fairy`, `Magic Wand`, `Rocket`, `Dino`, `Race Car`), **4 Themes** (`Space Dark`, `Magic Pink`, `Forest Mint`, `Sunset Neon`) switchable live with `L`/`R`, and a built-in **PSP On-Screen Keyboard**.
- **Full 21-World Story Mode (650 Stages / 1,950★)**:
  - **Upward-scrolling World Map** (`World 1` at bottom → climbs upward through **Acts I–IV** (`Worlds 1–20`) + **Act V Bonus DLC: World 21 — The Invisible Paths (150 Stages)**).
  - Embedded illustrated artwork for all **21 Worlds**, I Love Hue biome palettes, Star Gates, and **real Story progression unlocks** for Custom Mode (no dev mode!).
- **All 6 Shapes, 4 Meshes, 4 Wall Styles & 13 Modifiers**:
  - Shapes: `Square`, `Rectangle`, `Hexagon`, `Triangle`, `Circle` (Polar), `Star` (5-point) + Custom Masked Meshes (`Auto`, `Square`, `Hexagon`, `Triangle`).
  - Wall Styles: `Round`, `Crisp`, `Neon Glow`, `Double`.
  - Modifiers: `Star Hunt` (`Any Order` & `1→2→3`), `Trap Loops` (+ deceptive multi-paths), `3D Weave Bridges`, `Fog of War` (`Full` / `Last 15` / `Off`), `Paint Swirl`, `Rotating Maze`, `Shifting Waves`, `Turnstile Doors`, `Sliding Lanes`, `Cat & Mouse`, `Maze Snake` (Kids / Solver / Nightmare), `Slither Walls`, and `Invisible Walls` (`Reveal` / `Pulse` / `Pure`).
- **Achievements (154 Medals), Statistics & Records, Configuration**:
  - Full **154-Medal Achievements Gallery** with category filters (`All`, `Earned`, `Locked`, `Milestones`, `Story`, `Mechanics`, `Custom`) + live post-victory Unlock Pop-up Banners.
  - **Statistics & Replayable Custom Records** (press `×` on any saved Custom record to replay that exact seed!).
  - **Configuration UI** (Theme, Sound Mute, Auto-Zoom Large Mazes, Analog Nub Sensitivity, Default Wall Style, 2-step Profile Reset).
- **Persistent Saves**: Automatically stored in `profiles.json` beside `EBOOT.PBP`.

---

## Controls

| PSP Button | Desktop Keyboard | Action |
|---|---|---|
| **D-Pad / Analog Nub** | Arrow Keys / WASD | Move explorer / Climb World Map / Navigate menus & OSK |
| **× (Cross)** | Enter / Space | Confirm / Select / Type letter / Replay Record |
| **○ (Circle)** | Esc / Backspace | Back |
| **△ (Triangle)** | R / T | Edit Explorer (menus) / Reset maze path (in game) |
| **□ (Square)** | Z / Tab | Toggle Sound (menus) / Backspace (editor) / Camera Zoom `FIT↔ZOOM` (in game) |
| **L / R Triggers** | Q / E | Live Theme Selector / Filter Tabs / Jump Act / Randomize Seed |
| **SELECT** | Delete | Delete Explorer (Profile Select, when >1 profile exists) |
| **START** | P | Save Explorer (editor) / Pause / Quick-start Custom Maze |

---

## Building `EBOOT.PBP` (One Command via Docker)

1. Make sure **Docker Desktop** is running (and close the previous `EBOOT.PBP` in PPSSPP so `dist\` can be overwritten).
2. From PowerShell in the repo root:
   ```powershell
   .\psp\build_psp.ps1
   ```
3. Output binary:
   ```
   psp\dist\MazeExplorer\EBOOT.PBP
   ```

## Running on PPSSPP or Real PSP-2000

- **PPSSPP**: `File → Load...` → open `psp\dist\MazeExplorer\EBOOT.PBP`.
- **PSP-2000 (CFW)**: Copy the entire `psp\dist\MazeExplorer\` folder to `ms0:/PSP/GAME/MazeExplorer/`, then launch **Kid Maze Explorer** from `Game → Memory Stick` on the XMB!
- **Hidden Developer Mode (Unlock All 21 Worlds & Custom Tools)**:
  - **In-game secret combo**: Open **Configuration**, hold **`L + R`**, and press **`SELECT`** (`Q + E + Delete` on keyboard) to toggle `DEV` mode live without affecting kids' normal progression.
  - **Or file trigger**: Place an empty `devmode.txt` beside `EBOOT.PBP`.
- **Automated PPSSPP Visual QA**: Run `.\psp\tools\test_ppsspp.ps1` to launch PPSSPP, capture pixel-exact `480×272` VRAM screenshots into `psp\build-psp\shots\`, and exit automatically.
