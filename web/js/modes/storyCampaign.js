// Story Mode v3.0.0 Campaign Engine:
// 20 Worlds x Variable Lengths (10 -> 12 -> 15 -> ... -> 100 in World 20 = 500 Stages!) across 4 Acts,
// cumulative sawtooth difficulty, I Love Hue biome palettes, Custom Mode mastery unlocks, and 46 Medals.

export const STORY_STARS_PER_WORLD_GATE = 15;
export const STORY_MAX_WORLDS = 20;
export const STORY_WORLD_LEVEL_COUNTS = [
  10, 12, 15, 15, 18, // Act I: 70 levels
  15, 16, 18, 20, 20, // Act II: 89 levels
  20, 22, 24, 24, 26, // Act III: 116 levels
  28, 30, 32, 35, 100 // Act IV: 225 levels (Total: 500!)
];
export const STORY_TOTAL_LEVELS = STORY_WORLD_LEVEL_COUNTS.reduce((a, b) => a + b, 0); // 500
export const STORY_MAX_STARS = STORY_TOTAL_LEVELS * 3; // 1500

export const STORY_ACTS = [
  { id: 1, name: 'Act I · Foundations', subtitle: 'Shapes, Stars & Bridges (Kid-Friendly)', badge: '🌱', worlds: [1, 2, 3, 4, 5] },
  { id: 2, name: 'Act II · Living Mazes', subtitle: 'Fog, Swirl, Waves, Doors & Sliding', badge: '🌊', worlds: [6, 7, 8, 9, 10] },
  { id: 3, name: 'Act III · Hunters & Chaos', subtitle: 'Chase AI, Snakes & First Synergies', badge: '⚡', worlds: [11, 12, 13, 14, 15] },
  { id: 4, name: 'Act IV · Grand Mastery', subtitle: 'Adult Multi-Mechanic Gauntlets', badge: '👑', worlds: [16, 17, 18, 19, 20] }
];

export const STORY_WORLDS = [
  // --- ACT I: FOUNDATIONS (Kids Zone, Ages 6-8) ---
  {
    id: 1, act: 1, name: 'Magic Forest', icon: '🌲', accent: '#27ae60',
    subtitle: 'Classic square & rectangle paths',
    wallStyle: 'round',
    debutTag: '🟦 Square & ▭ Rect',
    debutTip: 'Slide your finger or use arrow keys to guide your explorer to the Trophy!',
    palette: {
      light: { bg: '#f2fbf5', wall: '#2e8b57', outer: '#1e6b43', trail: '#f39c12', glow: 'rgba(243, 156, 18, 0.34)' },
      dark:  { bg: '#11261e', wall: '#55efc4', outer: '#00b894', trail: '#ffeaa7', glow: 'rgba(255, 234, 167, 0.34)' }
    },
    unlocks: {
      shapes: ['rectangle'],
      styles: ['winding', 'branchy'],
      wallStyles: ['neon', 'double'],
      label: '▭ Rect Shape, Winding/Branchy Styles & Neon/Double Walls'
    }
  },
  {
    id: 2, act: 1, name: 'Honeycomb Meadow', icon: '🐝', accent: '#e67e22',
    subtitle: 'Hexagon & triangle geometry',
    wallStyle: 'crisp',
    debutTag: '⬡ Hex & 🔺 Tri',
    debutTip: 'Watch the 6-way honeycomb corners and angled triangle slopes!',
    palette: {
      light: { bg: '#fffaf0', wall: '#d35400', outer: '#b34700', trail: '#8e44ad', glow: 'rgba(142, 68, 173, 0.32)' },
      dark:  { bg: '#261b12', wall: '#fdcb6e', outer: '#e17055', trail: '#74b9ff', glow: 'rgba(116, 185, 255, 0.34)' }
    },
    unlocks: {
      shapes: ['hexagon', 'triangle'],
      label: '⬡ Hexagon & 🔺 Triangle Shapes'
    }
  },
  {
    id: 3, act: 1, name: 'Starlight Ring', icon: '🌟', accent: '#2980b9',
    subtitle: 'Circular orbits & 5-point stars',
    wallStyle: 'round',
    debutTag: '⭕ Circle & ⭐ Star',
    debutTip: 'Follow concentric rings around the center and duck through radial doorways!',
    palette: {
      light: { bg: '#f0f7ff', wall: '#2980b9', outer: '#1a5276', trail: '#e84393', glow: 'rgba(232, 67, 147, 0.32)' },
      dark:  { bg: '#101d2e', wall: '#74b9ff', outer: '#0984e3', trail: '#fd79a8', glow: 'rgba(253, 121, 168, 0.35)' }
    },
    unlocks: {
      shapes: ['circle', 'star'],
      label: '⭕ Circle & ⭐ Star Shapes'
    }
  },
  {
    id: 4, act: 1, name: 'Starlight Harvest', icon: '⭐', accent: '#f39c12',
    subtitle: 'Pac-Man stars & 1→2→3 hunts',
    wallStyle: 'crisp',
    debutTag: '⭐ Star Hunt',
    debutTip: 'Collect every golden star to make the hidden Trophy appear! Watch for numbered 1→2→3 stars!',
    palette: {
      light: { bg: '#fffdf2', wall: '#b7791f', outer: '#975a16', trail: '#00a8a8', glow: 'rgba(0, 168, 168, 0.32)' },
      dark:  { bg: '#242012', wall: '#f6e58d', outer: '#f9ca24', trail: '#00cec9', glow: 'rgba(0, 206, 201, 0.34)' }
    },
    unlocks: {
      modifiers: ['collectibles'],
      label: '⭐ Star Hunt Mode (Any Order & 1→2→3)'
    }
  },
  {
    id: 5, act: 1, name: 'Winding Bridges', icon: '🌉', accent: '#8e44ad',
    subtitle: 'Trap loops & 3D over-under bridges',
    wallStyle: 'double',
    debutTag: '🌉 Weave & 🔁 Loops',
    debutTip: 'Cross OVER bridges and dive UNDER tunnels — watch out for trick loops that circle back!',
    palette: {
      light: { bg: '#f8f2ff', wall: '#7d3c98', outer: '#5b2c6f', trail: '#16a085', glow: 'rgba(22, 160, 133, 0.32)' },
      dark:  { bg: '#1d1429', wall: '#c39bd3', outer: '#a569bd', trail: '#55efc4', glow: 'rgba(85, 239, 196, 0.35)' }
    },
    unlocks: {
      modifiers: ['loops', 'weave'],
      label: '🔁 Trap Loops & 🌉 3D Weave Bridges'
    }
  },

  // --- ACT II: LIVING MAZES (Growing Explorers) ---
  {
    id: 6, act: 2, name: 'Lantern Mist', icon: '🔦', accent: '#34495e',
    subtitle: 'Flashlight exploration in the dark',
    wallStyle: 'neon',
    debutTag: '🔦 Fog Mode',
    debutTip: 'Only corridors near your lantern are visible! Start with Ghost Maps, then brave pure darkness!',
    palette: {
      light: { bg: '#eef3f8', wall: '#34495e', outer: '#2c3e50', trail: '#e67e22', glow: 'rgba(230, 126, 34, 0.34)' },
      dark:  { bg: '#0d151e', wall: '#81ecec', outer: '#00cec9', trail: '#fdcb6e', glow: 'rgba(253, 203, 110, 0.36)' }
    },
    unlocks: {
      modifiers: ['fog'],
      label: '🔦 Fog Mode (+ Ghost Trace Maps)'
    }
  },
  {
    id: 7, act: 2, name: 'Swirling Canvas', icon: '🎨', accent: '#e84393',
    subtitle: 'Liquid paint marbling & spinning boards',
    wallStyle: 'round',
    debutTag: '🎨 Swirl & 🎡 Rotate',
    debutTip: 'The walls shimmer like mixing paints and slowly spin — stay calm and follow the corridor flow!',
    palette: {
      light: { bg: '#fff0f6', wall: '#c2185b', outer: '#880e4f', trail: '#0097e6', glow: 'rgba(0, 151, 230, 0.32)' },
      dark:  { bg: '#261121', wall: '#fd79a8', outer: '#e84393', trail: '#00cec9', glow: 'rgba(0, 206, 201, 0.35)' }
    },
    unlocks: {
      modifiers: ['paintSwirl', 'rotating'],
      label: '🎨 Paint Swirl & 🎡 Rotating Mazes'
    }
  },
  {
    id: 8, act: 2, name: 'Shifting Tides', icon: '🌀', accent: '#00a8ff',
    subtitle: 'Living waves & custom masked meshes',
    wallStyle: 'neon',
    debutTag: '🌀 Shifting & Meshes',
    debutTip: 'Corridor walls ripple open and shut in waves — plus discover Hex & Tri grids inside new shapes!',
    palette: {
      light: { bg: '#edfaff', wall: '#0077b6', outer: '#023e8a', trail: '#ff6b6b', glow: 'rgba(255, 107, 107, 0.34)' },
      dark:  { bg: '#0c2233', wall: '#48dbfb', outer: '#00a8ff', trail: '#ff9ff3', glow: 'rgba(255, 159, 243, 0.34)' }
    },
    unlocks: {
      modifiers: ['shifting'],
      meshes: ['square', 'hexagon', 'triangle'],
      label: '🌀 Shifting Waves & Custom Sq/Hex/Tri Meshes'
    }
  },
  {
    id: 9, act: 2, name: 'Clockwork Vault', icon: '🚪', accent: '#b8860b',
    subtitle: 'Move-driven rotating brass turnstiles',
    wallStyle: 'double',
    debutTag: '🚪 Turnstiles',
    debutTip: 'Brass turnstile doors rotate every few steps YOU take — plan your moves ahead!',
    palette: {
      light: { bg: '#fbf6ec', wall: '#7f5539', outer: '#582f0e', trail: '#2a9d8f', glow: 'rgba(42, 157, 143, 0.34)' },
      dark:  { bg: '#211912', wall: '#ddb892', outer: '#b08968', trail: '#55efc4', glow: 'rgba(85, 239, 196, 0.34)' }
    },
    unlocks: {
      modifiers: ['turnstiles'],
      label: '🚪 Clockwork Turnstile Doors'
    }
  },
  {
    id: 10, act: 2, name: 'Conveyor Citadel', icon: '🔀', accent: '#00b894',
    subtitle: 'Multi-axis sliding lanes & cryptex rings',
    wallStyle: 'crisp',
    debutTag: '🔀 Sliding',
    debutTip: 'Entire lanes and rings slide in opposite directions — time your crossings as doorways line up!',
    palette: {
      light: { bg: '#edfdf9', wall: '#00896b', outer: '#005f4b', trail: '#e17055', glow: 'rgba(225, 112, 85, 0.34)' },
      dark:  { bg: '#0d2622', wall: '#55efc4', outer: '#00b894', trail: '#fab1a0', glow: 'rgba(250, 177, 160, 0.34)' }
    },
    unlocks: {
      modifiers: ['sliding'],
      label: '🔀 Multi-Axis Sliding Lanes & Cryptex Rings'
    }
  },

  // --- ACT III: HUNTERS & CHAOS (Teen & Adult Challenge) ---
  {
    id: 11, act: 3, name: 'Cat & Mouse Chase', icon: '🐭', accent: '#e17055',
    subtitle: 'Outsmart the runaway Voronoi mouse',
    wallStyle: 'round',
    debutTag: '🐭 Cat & Mouse',
    debutTip: 'The Goal Mouse flees into safe loops! Cut off its escape routes to corner it!',
    palette: {
      light: { bg: '#fff5f2', wall: '#c0392b', outer: '#922b21', trail: '#0984e3', glow: 'rgba(9, 132, 227, 0.34)' },
      dark:  { bg: '#291514', wall: '#ff7675', outer: '#d63031', trail: '#74b9ff', glow: 'rgba(116, 185, 255, 0.36)' }
    },
    unlocks: {
      modifiers: ['catMouse'],
      label: '🐭 Cat & Mouse Chase Mode'
    }
  },
  {
    id: 12, act: 3, name: 'Serpent Sanctum', icon: '🐍', accent: '#2ecc71',
    subtitle: 'Outrun the corridor-hunting maze snake',
    wallStyle: 'neon',
    debutTag: '🐍 Maze Snake',
    debutTip: 'A living snake stalks the maze! Use loops to juke past it before it catches you!',
    palette: {
      light: { bg: '#effcf2', wall: '#1e8449', outer: '#145a32', trail: '#d35400', glow: 'rgba(211, 84, 0, 0.34)' },
      dark:  { bg: '#0e2416', wall: '#2ecc71', outer: '#27ae60', trail: '#fdcb6e', glow: 'rgba(253, 203, 110, 0.36)' }
    },
    unlocks: {
      modifiers: ['snake'],
      label: '🐍 Maze Snake Hunter Mode'
    }
  },
  {
    id: 13, act: 3, name: 'Slither Spire', icon: '〰️', accent: '#9b59b6',
    subtitle: 'Every wall crawls like a Nokia snake',
    wallStyle: 'crisp',
    debutTag: '〰️ Slither Walls',
    debutTip: 'All internal walls crawl continuously around corners — read the moving openings ahead!',
    palette: {
      light: { bg: '#f7f0ff', wall: '#6c3483', outer: '#4a235a', trail: '#00b894', glow: 'rgba(0, 184, 148, 0.34)' },
      dark:  { bg: '#1b1026', wall: '#a29bfe', outer: '#6c5ce7', trail: '#55efc4', glow: 'rgba(85, 239, 196, 0.36)' }
    },
    unlocks: {
      modifiers: ['slitherWalls'],
      label: '〰️ Slither Walls Mode (Complete Toolkit!)'
    }
  },
  {
    id: 14, act: 3, name: 'Shadow Harvest', icon: '🌘', accent: '#5f27cd',
    subtitle: 'Fog + Numbered Stars + 3D Bridges',
    wallStyle: 'double',
    debutTag: '🌘 Fog + 1→2→3 + Weave',
    debutTip: 'Map the darkened bridges carefully to hunt numbered stars in exact 1→2→3 order!',
    palette: {
      light: { bg: '#f1effc', wall: '#341f97', outer: '#22136b', trail: '#f39c12', glow: 'rgba(243, 156, 18, 0.36)' },
      dark:  { bg: '#120f24', wall: '#9c88ff', outer: '#5f27cd', trail: '#ffeaa7', glow: 'rgba(255, 234, 167, 0.36)' }
    },
    unlocks: { title: '🌘 Shadow Navigator' }
  },
  {
    id: 15, act: 3, name: 'Clockwork Drift', icon: '⚙️', accent: '#e67e22',
    subtitle: 'Turnstiles + Spinning Swirl + Custom Meshes',
    wallStyle: 'double',
    debutTag: '⚙️ Doors + Rotate + Swirl',
    debutTip: 'Count your footsteps through rotating brass doors while the whole board spins!',
    palette: {
      light: { bg: '#fdf4eb', wall: '#a04000', outer: '#6e2c00', trail: '#2980b9', glow: 'rgba(41, 128, 185, 0.34)' },
      dark:  { bg: '#24160d', wall: '#f0932b', outer: '#e67e22', trail: '#74b9ff', glow: 'rgba(116, 185, 255, 0.36)' }
    },
    unlocks: { title: '⚙️ Clockwork Architect' }
  },

  // --- ACT IV: GRAND MASTERY (Adult Master) ---
  {
    id: 16, act: 4, name: 'Cryptex Chase', icon: '🧭', accent: '#0097e6',
    subtitle: 'Multi-axis Sliding + Star Hunt + Mouse',
    wallStyle: 'neon',
    debutTag: '🧭 Slide + Stars + Mouse',
    debutTip: 'Ride sliding conveyors to gather every star, then ambush the runaway Mouse!',
    palette: {
      light: { bg: '#eef7ff', wall: '#192a56', outer: '#0c1836', trail: '#e84118', glow: 'rgba(232, 65, 24, 0.34)' },
      dark:  { bg: '#0c172b', wall: '#00d2d3', outer: '#01a3a4', trail: '#ff6b6b', glow: 'rgba(255, 107, 107, 0.36)' }
    },
    unlocks: { title: '🧭 Cryptex Hunter' }
  },
  {
    id: 17, act: 4, name: "Viper's Hunt", icon: '⚡', accent: '#d63031',
    subtitle: 'Beat the hunting Snake to the Mouse!',
    wallStyle: 'neon',
    debutTag: '⚡ Snake vs. Mouse',
    debutTip: 'Race the Snake to the Mouse — if the Snake eats the Mouse first, it is Game Over!',
    palette: {
      light: { bg: '#fff0f0', wall: '#b33939', outer: '#7c1d1d', trail: '#227093', glow: 'rgba(34, 112, 147, 0.34)' },
      dark:  { bg: '#240f12', wall: '#ff5252', outer: '#b33939', trail: '#33d9b2', glow: 'rgba(51, 217, 178, 0.36)' }
    },
    unlocks: { title: '⚡ Apex Predator' }
  },
  {
    id: 18, act: 4, name: 'Living Eclipse', icon: '🌑', accent: '#6c5ce7',
    subtitle: 'Slither Walls + Shifting Waves + Fog',
    wallStyle: 'neon',
    debutTag: '🌑 Slither + Shift + Fog',
    debutTip: 'Every corridor shifts and slithers inside the mist — trust your instinct and keep moving!',
    palette: {
      light: { bg: '#f2f0fa', wall: '#4834d4', outer: '#30336b', trail: '#eb4d4b', glow: 'rgba(235, 77, 75, 0.34)' },
      dark:  { bg: '#100e24', wall: '#7ed6df', outer: '#4834d4', trail: '#ffbe76', glow: 'rgba(255, 190, 118, 0.36)' }
    },
    unlocks: { title: '🌑 Eclipse Walker' }
  },
  {
    id: 19, act: 4, name: 'Nightmare Labyrinth', icon: '🔥', accent: '#e84118',
    subtitle: 'Wall-carving Snake + Rotating + 1→2→3',
    wallStyle: 'double',
    debutTag: '🔥 Nightmare Snake (>85%)',
    debutTip: 'The Nightmare Snake carves straight through walls! Weave through numbered stars before it corners you!',
    palette: {
      light: { bg: '#fff3ed', wall: '#c23616', outer: '#7f1d0b', trail: '#0097e6', glow: 'rgba(0, 151, 230, 0.34)' },
      dark:  { bg: '#240f0a', wall: '#ff793f', outer: '#c23616', trail: '#70a1ff', glow: 'rgba(112, 161, 255, 0.36)' }
    },
    unlocks: { title: '🔥 Nightmare Conqueror' }
  },
  {
    id: 20, act: 4, name: 'Apex Pantheon', icon: '👑', accent: '#f1c40f',
    subtitle: '100-Level Grand Master Pantheon!',
    wallStyle: 'neon',
    debutTag: '👑 100-Level Finale',
    debutTip: '10 Gauntlet Tiers, 100 curated trials combining every shape, mesh, and mode — prove yourself an Apex Grand Master!',
    palette: {
      light: { bg: '#fffdf0', wall: '#9a7d0a', outer: '#7d6608', trail: '#8e44ad', glow: 'rgba(142, 68, 173, 0.34)' },
      dark:  { bg: '#1e1a0d', wall: '#ffd32a', outer: '#ffa801', trail: '#ff6b81', glow: 'rgba(255, 107, 129, 0.38)' }
    },
    unlocks: { title: '👑 Grand Master Explorer' }
  }
];

STORY_WORLDS.forEach((w, idx) => {
  w.levelCount = STORY_WORLD_LEVEL_COUNTS[idx] || 10;
});

export function getWorldLevelCount(chapter) {
  const idx = Math.max(1, Math.min(STORY_MAX_WORLDS, chapter || 1)) - 1;
  return STORY_WORLD_LEVEL_COUNTS[idx] || 10;
}

// Required cumulative stars to unlock `nextWorldId` (1.5★ average across all prior worlds, matching Go backend!)
export function getRequiredStarsForWorld(nextWorldId) {
  const prevWorlds = Math.max(0, Math.min(STORY_MAX_WORLDS, (nextWorldId || 1) - 1));
  let cumLevels = 0;
  for (let i = 0; i < prevWorlds; i++) {
    cumLevels += STORY_WORLD_LEVEL_COUNTS[i];
  }
  return Math.floor((cumLevels * 3) / 2);
}

export function getStoryWorld(chapter) {
  const idx = Math.max(1, Math.min(STORY_WORLDS.length, chapter || 1)) - 1;
  return STORY_WORLDS[idx];
}

// Helper: pick an effective slide axis for a shape + mesh + level variety
function pickSlideAxis(shape, mesh, level) {
  const effMesh = (mesh && mesh !== 'auto')
    ? mesh
    : (shape === 'circle' ? 'polar_circle' : (shape === 'star' ? 'polar_star' : (shape === 'hexagon' ? 'hexagon' : (shape === 'triangle' ? 'triangle' : 'square'))));
  if (effMesh === 'hexagon') {
    const hexAxes = ['hex_0', 'hex_1', 'hex_2', 'hex_3', 'hex_4', 'hex_5'];
    return hexAxes[(level - 1) % hexAxes.length];
  }
  if (effMesh === 'triangle') {
    const triAxes = ['tri_0', 'tri_1', 'tri_2'];
    return triAxes[(level - 1) % triAxes.length];
  }
  if (effMesh === 'polar_circle' || effMesh === 'polar_star') {
    const polAxes = ['ring_alt', 'ring_rev', 'ring_step'];
    return polAxes[(level - 1) % polAxes.length];
  }
  return (level % 2 === 0) ? 'vert' : 'horiz';
}

/**
 * Generates the exact deterministic configuration for any of the 500 Story Mode stages
 * (chapter 1..20, level 1..world.levelCount) following a cumulative sawtooth difficulty curve:
 * - Levels 1-2: Pure gentle intro to the World's signature mechanic (dip in size & challenge)
 * - Middle Levels (t = 0.15..0.85): Smooth ramp + rich creative combinations of unlocked mechanics
 * - Final Level (lv === levelCount): World Finale / Boss!
 */
export function getStoryLevelConfig(chapter = 1, level = 1) {
  const ch = Math.max(1, Math.min(STORY_MAX_WORLDS, chapter || 1));
  const world = getStoryWorld(ch);
  const levelCount = world.levelCount || getWorldLevelCount(ch);
  const lv = Math.max(1, Math.min(levelCount, level || 1));
  const t = levelCount > 1 ? (lv - 1) / (levelCount - 1) : 1; // Normalized 0.0 -> 1.0 within World

  // Sawtooth base size & challenge curves across the 4 Acts:
  // Gentle reset on L1-2 of each new World, distinct smooth climb across variable length to Boss peak!
  const actSizeStart = [6, 8, 10, 12][world.act - 1];
  const actSizeSpan = [10, 11, 13, 15][world.act - 1];
  const worldInAct = (ch - 1) % 5; // 0..4
  const sawSize = Math.round(
    actSizeStart +
    worldInAct * 1.1 +
    (lv === 1 ? 0 : (lv === 2 ? 1 : (1 + t * actSizeSpan)))
  );
  let size = Math.max(6, Math.min(34, sawSize));

  const actChalStart = [14, 24, 38, 52][world.act - 1];
  const actChalPeak = [76, 84, 92, 97][world.act - 1];
  const worldChalShift = worldInAct * 2.5;
  const chalStart = Math.min(actChalPeak - 14, actChalStart + worldChalShift);
  const chalPeak = Math.min(98, actChalPeak + worldInAct * 1.2);
  const sawChal = Math.round(
    lv === 1 ? Math.max(8, chalStart - 4) : (lv === 2 ? chalStart + 2 : chalStart + Math.pow(t, 0.92) * (chalPeak - chalStart))
  );
  let challenge = Math.max(8, Math.min(98, sawChal));

  // Progressive 3-star threshold: forgiving for kids in Act I (75-78%), strict Mastery in Act IV (90%)
  const threeStarPct = world.act === 1 ? (t <= 0.45 ? 75 : 78) : (world.act === 2 ? 83 : (world.act === 3 ? 87 : 90));

  const cfg = {
    chapter: ch,
    level: lv,
    levelCount,
    worldName: world.name,
    worldIcon: world.icon,
    act: world.act,
    seed: `story_v1_w${ch}_l${lv}`,
    shape: 'square',
    mesh: 'auto',
    wallStyle: world.wallStyle || 'crisp',
    style: 'balanced',
    size,
    challenge,
    threeStarPct,
    loops: false,
    weave: false,
    fog: false,
    fogTrace: 'none',
    shifting: false,
    catMouse: false,
    snake: false,
    sliding: false,
    slideAxis: 'horiz',
    slitherWalls: false,
    turnstiles: false,
    paintSwirl: false,
    rotating: false,
    collectibles: false,
    collectibleOrder: 'free',
    collectibleCount: 0,
    isIntro: lv <= 2,
    isBoss: lv === levelCount,
    debutTip: lv <= 2 ? world.debutTip : '',
    palette: world.palette
  };

  // Pool of shapes already discovered by this world
  const shapesByWorld = (w) => {
    if (w === 1) return ['square', 'rectangle'];
    if (w === 2) return ['hexagon', 'triangle', 'square'];
    if (w === 3) return ['circle', 'star', 'hexagon'];
    return ['square', 'rectangle', 'hexagon', 'triangle', 'circle', 'star'];
  };
  const availShapes = shapesByWorld(ch);

  // Pick shape & personality cleanly per world & level
  const pickShape = (idx) => availShapes[((idx % availShapes.length) + availShapes.length) % availShapes.length];
  const styles = ['balanced', 'winding', 'branchy'];
  cfg.style = lv <= 2 ? 'balanced' : styles[(ch + lv) % styles.length];
  const isBoss = lv === levelCount;

  // --- WORLD-SPECIFIC CORE MECHANIC & CUMULATIVE STACKING (500 STAGES!) ---
  if (ch === 1) {
    // W1 Magic Forest (10 levels): distinct step-by-step climb from tiny 6x6 warmup to tricky 16x16 Boss!
    const w1Plan = [
      { shape: 'square',    size: 6,  chal: 10, style: 'balanced' },
      { shape: 'square',    size: 8,  chal: 18, style: 'balanced' },
      { shape: 'rectangle', size: 8,  chal: 26, style: 'balanced' },
      { shape: 'square',    size: 10, chal: 34, style: 'winding'  },
      { shape: 'rectangle', size: 10, chal: 42, style: 'winding'  },
      { shape: 'square',    size: 12, chal: 48, style: 'branchy'  },
      { shape: 'rectangle', size: 12, chal: 54, style: 'winding'  },
      { shape: 'square',    size: 14, chal: 60, style: 'branchy'  },
      { shape: 'rectangle', size: 14, chal: 66, style: 'balanced' },
      { shape: 'square',    size: 16, chal: 72, style: 'branchy'  }
    ];
    const p1 = w1Plan[lv - 1];
    cfg.shape = p1.shape;
    cfg.size = p1.size;
    cfg.challenge = p1.chal;
    cfg.style = p1.style;
  } else if (ch === 2) {
    // W2 Honeycomb Meadow (12 levels): Hexagon & Triangle with strict per-level growth
    const w2Sizes = [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17];
    const w2Chals = [14, 20, 26, 33, 40, 46, 52, 57, 62, 67, 72, 76];
    cfg.shape = (lv % 2 === 1 || isBoss) ? 'hexagon' : 'triangle';
    cfg.size = w2Sizes[lv - 1];
    cfg.challenge = w2Chals[lv - 1];
  } else if (ch === 3) {
    // W3 Starlight Ring (15 levels): Circle & Star polar shapes with gradual ramp
    cfg.shape = (lv <= 2 || lv % 2 === 0) ? 'circle' : 'star';
    cfg.size = Math.min(18, Math.round(6 + t * 12));
    cfg.challenge = Math.round(16 + t * 62);
  } else if (ch === 4) {
    // W4 Starlight Harvest (15 levels): Pac-Man Any Order (first half) -> Numbered 1->2->3 (second half)
    cfg.shape = lv <= 2 ? 'square' : pickShape(lv + 1);
    cfg.collectibles = true;
    cfg.collectibleOrder = t >= 0.50 ? 'ordered' : 'free';
    cfg.collectibleCount = lv <= 2 ? 3 : (t < 0.45 ? 4 : (t < 0.78 ? 5 : (isBoss ? 7 : 6)));
  } else if (ch === 5) {
    // W5 Winding Bridges (18 levels): Trap Loops & 3D Weave across all shapes; multi-path unlocks >55% + Star Hunt!
    cfg.shape = lv <= 2 ? 'square' : pickShape(lv);
    cfg.weave = true;
    cfg.loops = lv >= 4;
    if (lv >= 7 && (lv % 3 === 1 || t >= 0.75)) {
      cfg.collectibles = true;
      cfg.collectibleOrder = t >= 0.72 ? 'ordered' : 'free';
      cfg.collectibleCount = isBoss ? 6 : (t >= 0.72 ? 5 : 3);
    }
  } else if (ch === 6) {
    // W6 Lantern Mist (15 levels): Fog Mode (Full map -> Ghost Last 15 -> Pure Fog) + Stars & Weave/Loops!
    cfg.shape = lv <= 2 ? 'square' : pickShape(lv + 2);
    cfg.fog = true;
    cfg.fogTrace = t < 0.28 ? 'full' : (t < 0.68 ? 'ghost' : 'none');
    if (lv >= 5 && (lv % 3 === 2 || isBoss)) {
      cfg.collectibles = true;
      cfg.collectibleOrder = t >= 0.72 ? 'ordered' : 'free';
      cfg.collectibleCount = isBoss ? 5 : (t >= 0.65 ? 4 : 3);
    }
    if (lv >= 6 && (lv % 3 === 0 || isBoss)) {
      cfg.weave = true;
      cfg.loops = t >= 0.55;
    }
  } else if (ch === 7) {
    // W7 Swirling Canvas (16 levels): Paint Swirl + Rotating + cumulative Stars, Weave & Fog!
    cfg.shape = lv <= 2 ? 'circle' : pickShape(lv + 3);
    cfg.paintSwirl = lv <= 4 || lv % 2 === 1 || isBoss;
    cfg.rotating = lv >= 3;
    if (lv >= 4 && (lv % 3 === 1 || isBoss)) {
      cfg.collectibles = true;
      cfg.collectibleOrder = t >= 0.68 ? 'ordered' : 'free';
      cfg.collectibleCount = isBoss ? 5 : 4;
    }
    if (lv >= 6 && lv % 4 === 2) { cfg.weave = true; cfg.loops = t >= 0.6; }
    if (t >= 0.68) {
      cfg.fog = true;
      cfg.fogTrace = isBoss ? 'none' : 'ghost';
    }
  } else if (ch === 8) {
    // W8 Shifting Tides (18 levels): Shifting waves + Custom Masked Meshes (Sq/Hex/Tri inside other shapes!)
    cfg.shape = lv <= 2 ? 'square' : pickShape(lv + 1);
    const customMeshes = ['square', 'hexagon', 'triangle'];
    cfg.mesh = lv <= 2 ? 'auto' : customMeshes[(lv - 3) % customMeshes.length];
    cfg.shifting = true;
    if (lv >= 5 && (lv % 3 === 2 || isBoss)) {
      cfg.collectibles = true;
      cfg.collectibleOrder = t >= 0.68 ? 'ordered' : 'free';
      cfg.collectibleCount = isBoss ? 6 : 4;
    }
    if (lv >= 6 && lv % 4 === 2) cfg.paintSwirl = true;
    if (lv >= 9 && lv % 3 === 0) cfg.rotating = true;
    if (t >= 0.72) {
      cfg.fog = true;
      cfg.fogTrace = isBoss ? 'none' : 'ghost';
    }
    if (isBoss) { cfg.rotating = true; cfg.paintSwirl = true; }
  } else if (ch === 9) {
    // W9 Clockwork Vault (20 levels): Move-driven Turnstiles + Weave/Loops, Meshes, Stars, Rotating & Fog!
    cfg.shape = lv <= 2 ? 'square' : pickShape(lv);
    if (lv >= 6 && lv % 4 === 2) cfg.mesh = (lv % 8 === 2 ? 'hexagon' : 'square');
    cfg.turnstiles = true;
    if (lv >= 4 && (lv % 3 === 1 || isBoss)) {
      cfg.collectibles = true;
      cfg.collectibleOrder = t >= 0.55 ? 'ordered' : 'free';
      cfg.collectibleCount = isBoss ? 6 : 4;
    }
    if (lv >= 5 && (lv % 4 === 1 || isBoss)) { cfg.weave = true; cfg.loops = t >= 0.5; }
    if (lv >= 10 && (lv % 3 === 0 || isBoss)) cfg.rotating = true;
    if (t >= 0.70) {
      cfg.fog = true;
      cfg.fogTrace = t >= 0.88 ? 'none' : 'ghost';
    }
  } else if (ch === 10) {
    // W10 Conveyor Citadel (20 levels): Multi-Axis Sliding across all shapes & custom meshes!
    cfg.shape = lv === 1 ? 'square' : (lv === 2 ? 'rectangle' : pickShape(lv + 1));
    if (lv === 8 || lv === 14) { cfg.shape = 'circle'; cfg.mesh = 'square'; }
    if (lv === 11 || lv === 17) { cfg.shape = 'square'; cfg.mesh = 'hexagon'; }
    if (lv === 15) { cfg.shape = 'hexagon'; cfg.mesh = 'triangle'; }
    cfg.sliding = true;
    cfg.slideAxis = pickSlideAxis(cfg.shape, cfg.mesh, lv);
    if (lv >= 4 && (lv % 3 === 1 || isBoss)) {
      cfg.collectibles = true;
      cfg.collectibleOrder = t >= 0.60 ? 'ordered' : 'free';
      cfg.collectibleCount = isBoss ? 6 : 4;
    }
    if (lv >= 6 && lv % 4 === 2) cfg.paintSwirl = true;
    if (lv >= 12 && (lv % 4 === 0 || isBoss)) cfg.shifting = true;
    if (t >= 0.72) {
      cfg.fog = true;
      cfg.fogTrace = isBoss ? 'none' : 'ghost';
    }
  } else if (ch === 11) {
    // W11 Cat & Mouse Chase (20 levels): Voronoi Mouse + Trap Loops + rich mechanic combos!
    cfg.shape = lv <= 2 ? 'square' : pickShape(lv + 2);
    if (lv >= 9 && lv % 5 === 4) cfg.mesh = (lv % 2 === 0 ? 'hexagon' : 'square');
    cfg.catMouse = true;
    cfg.loops = true;
    if (lv >= 4 && (lv % 3 === 1 || isBoss)) {
      cfg.collectibles = true;
      cfg.collectibleOrder = t >= 0.65 ? 'ordered' : 'free';
      cfg.collectibleCount = isBoss ? 5 : 4;
    }
    if (lv >= 5 && lv % 4 === 1) cfg.weave = true;
    if (lv >= 7 && lv % 4 === 3) cfg.shifting = true;
    if (lv >= 11 && (lv % 4 === 0 || isBoss)) cfg.turnstiles = true;
    if (t >= 0.72) {
      cfg.fog = true;
      cfg.fogTrace = isBoss ? 'none' : 'ghost';
    }
  } else if (ch === 12) {
    // W12 Serpent Sanctum (22 levels): Kids Snake (<50% on L1-3) -> Solver Snake (50-84% on L4-22)!
    cfg.shape = lv <= 2 ? 'square' : pickShape(lv);
    cfg.snake = true;
    cfg.loops = true;
    cfg.challenge = lv <= 3 ? 36 + (lv - 1) * 5 : Math.min(84, Math.round(52 + ((lv - 4) / Math.max(1, levelCount - 4)) * 32));
    if (lv >= 5 && (lv % 3 === 2 || isBoss)) {
      cfg.collectibles = true;
      cfg.collectibleOrder = t >= 0.58 ? 'ordered' : 'free';
      cfg.collectibleCount = isBoss ? 6 : 4;
    }
    if (lv >= 6 && (lv % 4 === 2 || isBoss)) cfg.turnstiles = true;
    if (lv >= 8 && lv % 5 === 3) cfg.weave = true;
    if (lv >= 10 && lv % 4 === 0) cfg.paintSwirl = true;
    if (t >= 0.72) {
      cfg.fog = true;
      cfg.fogTrace = isBoss ? 'none' : 'ghost';
    }
  } else if (ch === 13) {
    // W13 Slither Spire (24 levels): Living Nokia Wall-Snakes + full sandbox finale!
    cfg.shape = lv <= 2 ? 'square' : pickShape(lv + 1);
    if (lv >= 7 && lv % 6 === 1) { cfg.shape = 'circle'; cfg.mesh = 'hexagon'; }
    cfg.slitherWalls = true;
    if (lv >= 4 && (lv % 3 === 1 || isBoss)) {
      cfg.collectibles = true;
      cfg.collectibleOrder = t >= 0.55 ? 'ordered' : 'free';
      cfg.collectibleCount = isBoss ? 6 : 4;
    }
    if (lv >= 6 && (lv % 3 === 0 || isBoss)) cfg.rotating = true;
    if (lv >= 8 && (lv % 4 === 0 || isBoss)) cfg.paintSwirl = true;
    if (lv >= 12 && lv % 4 === 2) cfg.turnstiles = true;
    if (t >= 0.66) {
      cfg.fog = true;
      cfg.fogTrace = t >= 0.86 ? 'none' : 'ghost';
    }
  } else if (ch === 14) {
    // W14 Shadow Harvest (24 levels): Fog + Ordered Star Hunt + Weave/Loops + Turnstiles/Shifting
    cfg.shape = pickShape(lv + 3);
    if (lv % 5 === 0) cfg.mesh = (lv % 10 === 0 ? 'triangle' : 'hexagon');
    cfg.fog = true;
    cfg.fogTrace = t < 0.35 ? 'ghost' : 'none';
    cfg.collectibles = true;
    cfg.collectibleOrder = t >= 0.25 ? 'ordered' : 'free';
    cfg.collectibleCount = Math.min(8, 4 + Math.floor(t * 4));
    cfg.weave = (lv % 3 !== 0);
    cfg.loops = lv >= 4;
    if (lv >= 9 && (lv % 2 === 1 || isBoss)) cfg.turnstiles = true;
    if (lv >= 14 && (lv % 3 === 0 || isBoss)) cfg.rotating = true;
  } else if (ch === 15) {
    // W15 Clockwork Drift (26 levels): Turnstiles + Rotating + Paint Swirl + Custom Meshes + Fog + Stars
    cfg.shape = pickShape(lv + 2);
    const meshes15 = ['auto', 'square', 'hexagon', 'triangle'];
    cfg.mesh = meshes15[lv % meshes15.length];
    cfg.turnstiles = true;
    cfg.rotating = lv >= 2;
    cfg.paintSwirl = lv >= 4;
    if (lv >= 5 && (lv % 2 === 1 || isBoss)) {
      cfg.collectibles = true;
      cfg.collectibleOrder = t >= 0.50 ? 'ordered' : 'free';
      cfg.collectibleCount = isBoss ? 7 : (t >= 0.65 ? 5 : 4);
    }
    if (lv >= 10 && lv % 3 === 1) { cfg.weave = true; cfg.loops = true; }
    if (t >= 0.65) {
      cfg.fog = true;
      cfg.fogTrace = t >= 0.85 ? 'none' : 'ghost';
    }
  } else if (ch === 16) {
    // W16 Cryptex Chase (28 levels): Multi-Axis Sliding + Star Hunt + Cat & Mouse + Shifting + Fog/Rotating
    cfg.shape = pickShape(lv);
    if (lv % 6 === 4) { cfg.shape = 'star'; cfg.mesh = 'square'; }
    if (lv % 6 === 0) { cfg.shape = 'circle'; cfg.mesh = 'hexagon'; }
    cfg.sliding = true;
    cfg.slideAxis = pickSlideAxis(cfg.shape, cfg.mesh, lv + 1);
    cfg.catMouse = lv >= 2;
    cfg.loops = true;
    cfg.collectibles = lv >= 4 && (lv % 2 === 0 || t >= 0.7);
    cfg.collectibleOrder = t >= 0.55 ? 'ordered' : 'free';
    cfg.collectibleCount = isBoss ? 6 : (t >= 0.65 ? 5 : 4);
    if (t >= 0.45) cfg.shifting = true;
    if (t >= 0.65) {
      cfg.fog = true;
      cfg.fogTrace = t >= 0.85 ? 'none' : 'ghost';
    }
    if (t >= 0.78) cfg.rotating = true;
  } else if (ch === 17) {
    // W17 Viper's Hunt (30 levels): Solver Snake vs. Cat & Mouse Race! + Turnstiles / Weave / Fog / Stars
    cfg.shape = pickShape(lv + 1);
    if (lv % 7 === 0) cfg.mesh = (lv % 14 === 0 ? 'triangle' : 'hexagon');
    cfg.catMouse = true;
    cfg.snake = true;
    cfg.loops = true;
    cfg.challenge = Math.min(84, Math.round(58 + t * 26)); // Solver snake racing for mouse!
    if (lv >= 5 && (lv % 2 === 1 || isBoss)) {
      cfg.collectibles = true;
      cfg.collectibleOrder = t >= 0.55 ? 'ordered' : 'free';
      cfg.collectibleCount = isBoss ? 6 : 4;
    }
    if (lv % 3 === 2) cfg.weave = true;
    if (lv >= 8 && (lv % 3 === 0 || isBoss)) cfg.turnstiles = true;
    if (t >= 0.60 && lv % 2 === 0) cfg.rotating = true;
    if (t >= 0.70) {
      cfg.fog = true;
      cfg.fogTrace = t >= 0.88 ? 'none' : 'ghost';
    }
  } else if (ch === 18) {
    // W18 Living Eclipse (32 levels): Slither Walls + Shifting + Fog + Rotating + Swirl + Stars
    cfg.shape = pickShape(lv + 4);
    if (lv % 5 === 0) cfg.mesh = (lv % 10 === 0 ? 'triangle' : 'hexagon');
    cfg.slitherWalls = true;
    cfg.shifting = lv >= 2;
    cfg.fog = lv >= 4;
    cfg.fogTrace = t < 0.48 ? 'ghost' : 'none';
    if (lv >= 5 && (lv % 2 === 1 || isBoss)) {
      cfg.collectibles = true;
      cfg.collectibleOrder = t >= 0.55 ? 'ordered' : 'free';
      cfg.collectibleCount = isBoss ? 7 : (t >= 0.7 ? 6 : 4);
    }
    if (t >= 0.40) cfg.paintSwirl = true;
    if (t >= 0.62) cfg.rotating = true;
    if (t >= 0.78 && (lv % 2 === 0 || isBoss)) cfg.turnstiles = true;
  } else if (ch === 19) {
    // W19 Nightmare Labyrinth (35 levels): Wall-Carving Nightmare Snake (>85%) + full gauntlet!
    cfg.shape = pickShape(lv + 2);
    if (lv % 6 === 0) cfg.mesh = (lv % 12 === 0 ? 'hexagon' : 'square');
    cfg.snake = true;
    cfg.loops = true;
    cfg.challenge = Math.min(98, Math.round(86 + t * 12)); // Wall-carving Nightmare Snake!
    cfg.collectibles = lv >= 3 && (lv % 2 === 1 || t >= 0.75);
    cfg.collectibleOrder = t >= 0.45 ? 'ordered' : 'free';
    cfg.collectibleCount = Math.min(8, 4 + Math.floor(t * 4));
    if (t >= 0.30) cfg.rotating = true;
    if (lv % 3 === 0) cfg.turnstiles = true;
    if (lv % 4 === 3) cfg.slitherWalls = true;
    if (t >= 0.55) {
      cfg.fog = true;
      cfg.fogTrace = t >= 0.78 ? 'none' : 'ghost';
    }
    if (t >= 0.75 || isBoss) cfg.catMouse = true;
  } else {
    // W20 Apex Pantheon: 100-LEVEL GRAND MASTER GAUNTLET (10 Thematic 10-Level Tiers!)
    // Tier 0 (L1-10):  Pure Geometric & Custom-Mesh Giants
    // Tier 1 (L11-20): 3D Weave & Multi-Path Branching Labyrinths
    // Tier 2 (L21-30): Blindfolded Pure Fog Navigation
    // Tier 3 (L31-40): Pac-Man Ordered Star Tours (5-8 Stars)
    // Tier 4 (L41-50): Clockwork Swirl, Rotating & Turnstiles
    // Tier 5 (L51-60): Multi-Axis Sliding Cryptex Trials
    // Tier 6 (L61-70): Cat & Mouse Predator Arenas
    // Tier 7 (L71-80): Living Slither Walls & Shifting Chaos
    // Tier 8 (L81-90): Nightmare Wall-Carving Snake Trials
    // Tier 9 (L91-100): THE PANTHEON FINALE (5..8 stacked modifiers -> L100 Apex Boss!)
    const tier = Math.floor((lv - 1) / 10); // 0..9
    const sub = (lv - 1) % 10;             // 0..9
    const subT = sub / 9;
    const allShapes = ['square', 'rectangle', 'hexagon', 'triangle', 'circle', 'star'];
    const allMeshes = ['auto', 'square', 'hexagon', 'triangle'];
    const tierStyles = ['balanced', 'winding', 'branchy'];

    cfg.shape = allShapes[(tier * 2 + sub) % allShapes.length];
    cfg.mesh = (sub % 3 === 2) ? allMeshes[(tier + sub) % allMeshes.length] : 'auto';
    cfg.style = tierStyles[(tier + sub) % tierStyles.length];
    cfg.size = Math.min(34, Math.round(16 + tier * 1.1 + subT * 8));
    cfg.challenge = Math.min(98, Math.round(76 + tier * 2.0 + subT * 6));

    if (tier === 0) {
      // Pure Geometric Giants (big sizes, loops/multi-path on upper half)
      cfg.size = Math.min(34, 18 + Math.round(subT * 14));
      cfg.loops = sub >= 3;
      cfg.paintSwirl = sub >= 7;
    } else if (tier === 1) {
      // 3D Weave & Deceptive Multi-Path
      cfg.weave = true;
      cfg.loops = sub >= 2;
      cfg.collectibles = sub >= 5;
      cfg.collectibleOrder = sub >= 8 ? 'ordered' : 'free';
      cfg.collectibleCount = 4 + Math.floor(sub / 3);
      cfg.rotating = sub >= 7;
    } else if (tier === 2) {
      // Blindfolded Pure Fog
      cfg.fog = true;
      cfg.fogTrace = sub < 2 ? 'ghost' : 'none';
      cfg.weave = sub % 2 === 1;
      cfg.loops = sub >= 3;
      cfg.turnstiles = sub >= 6;
      cfg.collectibles = sub >= 4;
      cfg.collectibleOrder = sub >= 7 ? 'ordered' : 'free';
      cfg.collectibleCount = 4 + Math.floor(sub / 3);
    } else if (tier === 3) {
      // Pac-Man Ordered Star Tours
      cfg.collectibles = true;
      cfg.collectibleOrder = 'ordered';
      cfg.collectibleCount = Math.min(9, 5 + Math.floor(sub / 2));
      cfg.weave = sub % 3 !== 0;
      cfg.loops = true;
      cfg.shifting = sub >= 5;
      cfg.fog = sub >= 6;
      cfg.fogTrace = sub >= 8 ? 'none' : 'ghost';
    } else if (tier === 4) {
      // Clockwork Swirl & Turnstiles
      cfg.turnstiles = true;
      cfg.rotating = true;
      cfg.paintSwirl = sub >= 2;
      cfg.weave = sub % 2 === 0;
      cfg.collectibles = sub >= 4;
      cfg.collectibleOrder = sub >= 6 ? 'ordered' : 'free';
      cfg.collectibleCount = 5;
      cfg.fog = sub >= 7;
      cfg.fogTrace = sub === 9 ? 'none' : 'ghost';
    } else if (tier === 5) {
      // Multi-Axis Sliding Cryptex
      cfg.sliding = true;
      cfg.slideAxis = pickSlideAxis(cfg.shape, cfg.mesh, lv);
      cfg.shifting = sub >= 3;
      cfg.collectibles = sub >= 2;
      cfg.collectibleOrder = sub >= 6 ? 'ordered' : 'free';
      cfg.collectibleCount = 4 + Math.floor(sub / 3);
      cfg.catMouse = sub >= 5;
      cfg.loops = true;
      cfg.fog = sub >= 7;
      cfg.fogTrace = sub === 9 ? 'none' : 'ghost';
      cfg.rotating = sub >= 8;
    } else if (tier === 6) {
      // Cat & Mouse Predator Arenas
      cfg.catMouse = true;
      cfg.loops = true;
      cfg.weave = sub % 2 === 0;
      cfg.turnstiles = sub >= 3;
      cfg.shifting = sub >= 5;
      cfg.collectibles = sub >= 4;
      cfg.collectibleOrder = sub >= 7 ? 'ordered' : 'free';
      cfg.collectibleCount = 5;
      cfg.snake = sub >= 6;
      cfg.challenge = sub >= 6 ? Math.min(84, 72 + sub * 2) : cfg.challenge; // Solver Snake race!
      cfg.fog = sub >= 8;
      cfg.fogTrace = 'ghost';
    } else if (tier === 7) {
      // Living Slither Walls & Shifting Chaos
      cfg.slitherWalls = true;
      cfg.shifting = true;
      cfg.paintSwirl = sub >= 2;
      cfg.rotating = sub >= 3;
      cfg.turnstiles = sub >= 5;
      cfg.fog = sub >= 4;
      cfg.fogTrace = sub >= 7 ? 'none' : 'ghost';
      cfg.collectibles = sub >= 5;
      cfg.collectibleOrder = sub >= 8 ? 'ordered' : 'free';
      cfg.collectibleCount = 5 + Math.floor(sub / 4);
    } else if (tier === 8) {
      // Nightmare Wall-Carving Snake Trials (>86%)
      cfg.snake = true;
      cfg.loops = true;
      cfg.challenge = Math.min(98, 86 + sub + 2);
      cfg.catMouse = sub >= 4;
      cfg.turnstiles = sub % 2 === 1;
      cfg.slitherWalls = sub >= 6 && sub % 2 === 0;
      cfg.rotating = sub >= 5;
      cfg.collectibles = sub >= 3;
      cfg.collectibleOrder = sub >= 6 ? 'ordered' : 'free';
      cfg.collectibleCount = 5 + Math.floor(sub / 3);
      cfg.fog = sub >= 7;
      cfg.fogTrace = sub >= 9 ? 'none' : 'ghost';
    } else {
      // Tier 9 (L91-100): THE PANTHEON FINALE!
      cfg.challenge = Math.min(98, 90 + sub);
      cfg.size = Math.min(30, 20 + Math.floor(sub * 0.9));
      cfg.loops = true;
      cfg.snake = true;
      cfg.catMouse = sub >= 2;
      cfg.rotating = sub >= 1;
      cfg.paintSwirl = sub >= 3;
      cfg.shifting = sub >= 4;
      cfg.turnstiles = sub % 2 === 0 || sub === 9;
      cfg.slitherWalls = sub % 2 === 1 && sub < 9;
      cfg.collectibles = true;
      cfg.collectibleOrder = 'ordered';
      cfg.collectibleCount = Math.min(8, 5 + Math.floor(sub / 3));
      cfg.fog = sub >= 5;
      cfg.fogTrace = sub >= 7 ? 'none' : 'ghost';
      if (lv === 100) {
        // Level 100 Ultimate Apex Final Boss!
        cfg.shape = 'star';
        cfg.mesh = 'hexagon';
        cfg.size = 28;
        cfg.challenge = 98;
        cfg.snake = true;
        cfg.catMouse = true;
        cfg.loops = true;
        cfg.turnstiles = true;
        cfg.shifting = true;
        cfg.rotating = true;
        cfg.paintSwirl = true;
        cfg.collectibles = true;
        cfg.collectibleOrder = 'ordered';
        cfg.collectibleCount = 8;
        cfg.fog = true;
        cfg.fogTrace = 'none';
      }
    }
  }

  // Enforce strict mutual exclusions defensively
  if (cfg.sliding) {
    cfg.weave = false;
    cfg.slitherWalls = false;
    cfg.turnstiles = false;
  }

  return cfg;
}

/**
 * Returns human-readable modifier/shape badge pills for a Story level briefing & Start Overlay.
 */
export function getStoryLevelBadges(cfg) {
  if (!cfg) return [];
  const shapeNames = {
    square: '🟦 Square',
    rectangle: '▭ Rect',
    circle: '⭕ Circle',
    triangle: '🔺 Triangle',
    hexagon: '⬡ Hexagon',
    star: '⭐ Star'
  };
  const badges = [shapeNames[cfg.shape] || '🟦 Square'];
  if (cfg.mesh && cfg.mesh !== 'auto') {
    const meshNames = { square: 'Sq Mesh', hexagon: 'Hex Mesh', triangle: 'Tri Mesh' };
    badges.push(meshNames[cfg.mesh] || cfg.mesh);
  }
  badges.push(`${cfg.size}×${cfg.size}`);
  if (cfg.collectibles) {
    badges.push(cfg.collectibleOrder === 'ordered' ? `🔢 ${cfg.collectibleCount} Stars (1→2→3)` : `⭐ ${cfg.collectibleCount} Stars`);
  }
  if (cfg.weave) badges.push('🌉 Weave');
  if (cfg.loops) badges.push('🔁 Loops');
  if (cfg.fog) {
    badges.push(cfg.fogTrace === 'full' ? '🔦 Fog (Map)' : (cfg.fogTrace === 'ghost' ? '🔦 Fog (Ghost)' : '🔦 Pure Fog'));
  }
  if (cfg.paintSwirl) badges.push('🎨 Swirl');
  if (cfg.rotating) badges.push('🎡 Rotating');
  if (cfg.shifting) badges.push('🌀 Shifting');
  if (cfg.turnstiles) badges.push('🚪 Turnstiles');
  if (cfg.sliding) badges.push('🔀 Sliding');
  if (cfg.catMouse) badges.push('🐭 Cat & Mouse');
  if (cfg.snake) badges.push(cfg.challenge > 85 ? '🐍 Nightmare Snake' : '🐍 Snake');
  if (cfg.slitherWalls) badges.push('〰️ Slither Walls');
  return badges;
}

/**
 * Derives all Custom Mode unlocks from Story Mode mastery (clearing Level 10 of each debut World)
 * or full unlock when server-granted Developer Mode (`profile.dev_mode` via `-dev <username>`) is active.
 */
export function computeProfileUnlocks(profile) {
  const devMode = Boolean(profile && profile.dev_mode);
  const levelStars = (profile && profile.story_progress && profile.story_progress.level_stars)
    ? profile.story_progress.level_stars
    : {};

  const worldsMastered = new Set();
  for (let w = 1; w <= STORY_MAX_WORLDS; w++) {
    const bossLv = getWorldLevelCount(w);
    if ((levelStars[`ch${w}_lvl${bossLv}`] || 0) > 0) {
      worldsMastered.add(w);
    }
  }

  const shapes = new Set(['square']);
  const meshes = new Set(['auto']);
  const wallStyles = new Set(['crisp', 'round']);
  const styles = new Set(['balanced']);
  const modifiers = new Set();

  if (devMode) {
    ['square', 'rectangle', 'circle', 'triangle', 'hexagon', 'star'].forEach(s => shapes.add(s));
    ['auto', 'square', 'hexagon', 'triangle'].forEach(m => meshes.add(m));
    ['crisp', 'round', 'neon', 'double'].forEach(w => wallStyles.add(w));
    ['balanced', 'winding', 'branchy'].forEach(st => styles.add(st));
    ['loops', 'weave', 'fog', 'shifting', 'catMouse', 'snake', 'rotating', 'sliding', 'paintSwirl', 'slitherWalls', 'turnstiles', 'collectibles'].forEach(mod => modifiers.add(mod));
  } else {
    STORY_WORLDS.forEach(w => {
      if (!worldsMastered.has(w.id) || !w.unlocks) return;
      if (w.unlocks.shapes) w.unlocks.shapes.forEach(s => shapes.add(s));
      if (w.unlocks.meshes) w.unlocks.meshes.forEach(m => meshes.add(m));
      if (w.unlocks.wallStyles) w.unlocks.wallStyles.forEach(ws => wallStyles.add(ws));
      if (w.unlocks.styles) w.unlocks.styles.forEach(st => styles.add(st));
      if (w.unlocks.modifiers) w.unlocks.modifiers.forEach(mod => modifiers.add(mod));
    });
  }

  // Helpful lookup: which World unlocks a given feature?
  const requiredWorldFor = {
    shape: { square: 0, rectangle: 1, hexagon: 2, triangle: 2, circle: 3, star: 3 },
    mesh: { auto: 0, square: 8, hexagon: 8, triangle: 8 },
    wallStyle: { crisp: 0, round: 0, neon: 1, double: 1 },
    style: { balanced: 0, winding: 1, branchy: 1 },
    modifier: {
      collectibles: 4,
      loops: 5,
      weave: 5,
      fog: 6,
      paintSwirl: 7,
      rotating: 7,
      shifting: 8,
      turnstiles: 9,
      sliding: 10,
      catMouse: 11,
      snake: 12,
      slitherWalls: 13
    }
  };

  return {
    devMode,
    worldsMastered,
    shapes,
    meshes,
    wallStyles,
    styles,
    modifiers,
    requiredWorldFor
  };
}

// --- ACHIEVEMENTS CATALOG (46 Unlockable Medals: Milestones, Story Mode & Custom Mode Feats!) ---
export const STORY_ACHIEVEMENTS = [
  // General Milestones (Story OR Custom)
  { id: 'first_solve', category: 'milestone', tier: 'normal', icon: '🏁', name: 'First Footsteps', desc: 'Solve your very first maze', check: (p) => (p.total_solved || 0) >= 1 },
  { id: 'solved_10', category: 'milestone', tier: 'normal', icon: '🧭', name: 'Curious Explorer', desc: 'Solve 10 mazes total', check: (p) => (p.total_solved || 0) >= 10 },
  { id: 'solved_50', category: 'milestone', tier: 'normal', icon: '🗺️', name: 'Seasoned Pathfinder', desc: 'Solve 50 mazes total', check: (p) => (p.total_solved || 0) >= 50 },
  { id: 'solved_150', category: 'milestone', tier: 'hard', icon: '🏆', name: 'Labyrinth Legend', desc: 'Solve 150 mazes total', check: (p) => (p.total_solved || 0) >= 150 },

  // Story Mode Star & Perfection Medals
  { id: 'first_3star', category: 'story', tier: 'normal', icon: '⭐', name: 'Shining Star', desc: 'Earn a 3-Star rating on any Story level', check: (p, st) => st.threeStarStory >= 1 },
  { id: 'perfect_world', category: 'story', tier: 'hard', icon: '💎', name: 'Flawless World', desc: 'Earn 3 Stars on every level in any Story World', check: (p, st) => st.perfectWorlds >= 1 },
  { id: 'stars_50', category: 'story', tier: 'normal', icon: '🌟', name: 'Star Collector', desc: 'Gather 50 Story Mode stars', check: (p, st) => st.totalStoryStars >= 50 },
  { id: 'stars_150', category: 'story', tier: 'normal', icon: '✨', name: 'Constellation Keeper', desc: 'Gather 150 Story Mode stars', check: (p, st) => st.totalStoryStars >= 150 },
  { id: 'stars_300', category: 'story', tier: 'hard', icon: '🌌', name: 'Galaxy Voyager', desc: 'Gather 300 Story Mode stars', check: (p, st) => st.totalStoryStars >= 300 },
  { id: 'stars_500', category: 'story', tier: 'brutal', icon: '👑', name: 'Master of Stars', desc: 'Gather 500 Story Mode stars', check: (p, st) => st.totalStoryStars >= 500 },

  // Story World Mastery Achievements (W1..W13 unlock every Custom Mode tool + W14..W20 Mastery!)
  { id: 'w1_master', category: 'story', tier: 'normal', icon: '🌲', name: 'Forest Runner', desc: 'Master World 1: Magic Forest', check: (p, st) => st.worldsMastered.has(1) },
  { id: 'w2_master', category: 'story', tier: 'normal', icon: '🐝', name: 'Geometry Whiz', desc: 'Master World 2: Honeycomb Meadow', check: (p, st) => st.worldsMastered.has(2) },
  { id: 'w3_master', category: 'story', tier: 'normal', icon: '⭕', name: 'Orbital Pilot', desc: 'Master World 3: Starlight Ring', check: (p, st) => st.worldsMastered.has(3) },
  { id: 'w4_master', category: 'story', tier: 'normal', icon: '🍒', name: 'Pac-Man Champion', desc: 'Master World 4: Starlight Harvest', check: (p, st) => st.worldsMastered.has(4) },
  { id: 'w5_master', category: 'story', tier: 'normal', icon: '🌉', name: 'Bridge Architect', desc: 'Master World 5: Winding Bridges', check: (p, st) => st.worldsMastered.has(5) },
  { id: 'w6_master', category: 'story', tier: 'normal', icon: '🔦', name: 'Lantern in the Dark', desc: 'Master World 6: Lantern Mist', check: (p, st) => st.worldsMastered.has(6) },
  { id: 'w7_master', category: 'story', tier: 'normal', icon: '🎨', name: 'Vortex Artist', desc: 'Master World 7: Swirling Canvas', check: (p, st) => st.worldsMastered.has(7) },
  { id: 'w8_master', category: 'story', tier: 'normal', icon: '🌀', name: 'Wave Rider', desc: 'Master World 8: Shifting Tides', check: (p, st) => st.worldsMastered.has(8) },
  { id: 'w9_master', category: 'story', tier: 'normal', icon: '🚪', name: 'Clockwork Master', desc: 'Master World 9: Clockwork Vault', check: (p, st) => st.worldsMastered.has(9) },
  { id: 'w10_master', category: 'story', tier: 'normal', icon: '🔀', name: 'Cryptex Slider', desc: 'Master World 10: Conveyor Citadel', check: (p, st) => st.worldsMastered.has(10) },
  { id: 'w11_master', category: 'story', tier: 'hard', icon: '🐭', name: 'Master Chaser', desc: 'Master World 11: Cat & Mouse Chase', check: (p, st) => st.worldsMastered.has(11) },
  { id: 'w12_master', category: 'story', tier: 'hard', icon: '🐍', name: 'Serpent Tamer', desc: 'Master World 12: Serpent Sanctum', check: (p, st) => st.worldsMastered.has(12) },
  { id: 'w13_master', category: 'story', tier: 'hard', icon: '〰️', name: 'Slither Survivor', desc: 'Master World 13: Slither Spire (Full Sandbox!)', check: (p, st) => st.worldsMastered.has(13) },
  { id: 'act1_done', category: 'story', tier: 'normal', icon: '🌱', name: 'Act I Champion', desc: 'Master all 5 Worlds of Act I', check: (p, st) => [1, 2, 3, 4, 5].every(w => st.worldsMastered.has(w)) },
  { id: 'act2_done', category: 'story', tier: 'hard', icon: '🌊', name: 'Act II Champion', desc: 'Master all 5 Worlds of Act II', check: (p, st) => [6, 7, 8, 9, 10].every(w => st.worldsMastered.has(w)) },
  { id: 'act3_done', category: 'story', tier: 'hard', icon: '⚡', name: 'Act III Champion', desc: 'Master all 5 Worlds of Act III', check: (p, st) => [11, 12, 13, 14, 15].every(w => st.worldsMastered.has(w)) },
  { id: 'w19_master', category: 'story', tier: 'brutal', icon: '🔥', name: 'Nightmare Survivor', desc: 'Master World 19: Nightmare Labyrinth', check: (p, st) => st.worldsMastered.has(19) },
  { id: 'w20_master', category: 'story', tier: 'mythic', icon: '👑', name: 'Apex Grand Master', desc: 'Conquer World 20: Apex Pantheon!', check: (p, st) => st.worldsMastered.has(20) },

  // --- CUSTOM MODE FEAT ACHIEVEMENTS (18 Medals: Explorer -> Hard -> Brutal -> Mythic!) ---
  { id: 'custom_all_shapes', category: 'custom', tier: 'normal', icon: '🔷', name: 'Shape Shifter', desc: 'Solve a Custom maze on all 6 shapes (Sq, Rect, Circle, Tri, Hex, Star)', check: (p, st) => st.customShapes.size >= 6 || st.persistedFeats.has('custom_all_shapes') },
  { id: 'custom_3star_5', category: 'custom', tier: 'normal', icon: '🌠', name: 'Custom Ace', desc: 'Earn 3 Stars (90th+ pct) on 5 different Custom mazes', check: (p, st) => st.customThreeStars >= 5 || st.persistedFeats.has('custom_3star_5') },
  { id: 'custom_speed_demon', category: 'custom', tier: 'normal', icon: '⚡', name: 'Lightning Dash', desc: 'Solve a Custom maze (size 12+) in under 15s with 3 Stars', check: (p, st) => st.persistedFeats.has('custom_speed_demon') },
  { id: 'custom_perfectionist', category: 'custom', tier: 'hard', icon: '🎯', name: 'Zero Detours', desc: 'Solve a static Custom maze (size 14+) in the exact ideal moves with 0 resets', check: (p, st) => st.persistedFeats.has('custom_perfectionist') },
  { id: 'custom_custom_mesh', category: 'custom', tier: 'normal', icon: '🕸️', name: 'Mesh Alchemist', desc: 'Earn 3 Stars on a Custom Mesh (non-Auto) at Challenge 60%+', check: (p, st) => st.persistedFeats.has('custom_custom_mesh') },
  { id: 'custom_giant', category: 'custom', tier: 'hard', icon: '🏔️', name: 'Colossus Architect', desc: 'Conquer a 32×32+ Giant Custom maze with 0 resets', check: (p, st) => st.persistedFeats.has('custom_giant') },
  { id: 'custom_titan', category: 'custom', tier: 'brutal', icon: '🌋', name: 'Mega Titan', desc: 'Earn 3 Stars (90th+ pct) on a massive 40×40+ Custom maze', check: (p, st) => st.persistedFeats.has('custom_titan') },
  { id: 'custom_blind_pilot', category: 'custom', tier: 'hard', icon: '🕶️', name: 'Blindfolded', desc: 'Beat Pure Fog (Trace OFF) at size 18+ & Challenge 70%+ with 0 resets', check: (p, st) => st.persistedFeats.has('custom_blind_pilot') },
  { id: 'custom_pacman_god', category: 'custom', tier: 'hard', icon: '🔢', name: 'Grand Collector', desc: 'Earn 3 Stars collecting 7+ Ordered Stars (1→2→3) at size 18+ & Challenge 70%+', check: (p, st) => st.persistedFeats.has('custom_pacman_god') },
  { id: 'custom_weave_master', category: 'custom', tier: 'hard', icon: '🌉', name: '3D Overpass', desc: 'Earn 3 Stars on a non-Square Weave maze (size 18+, Challenge 75%+)', check: (p, st) => st.persistedFeats.has('custom_weave_master') },
  { id: 'custom_slide_ace', category: 'custom', tier: 'hard', icon: '🔀', name: 'Conveyor Surfer', desc: 'Beat a non-Square Sliding maze (Circle, Tri, Hex, Star) at Challenge 75%+ with 0 resets', check: (p, st) => st.persistedFeats.has('custom_slide_ace') },
  { id: 'custom_clockwork', category: 'custom', tier: 'hard', icon: '⚙️', name: 'Swiss Watch', desc: 'Beat Turnstiles + Rotating together (size 16+, Challenge 75%+, 0 resets)', check: (p, st) => st.persistedFeats.has('custom_clockwork') },
  { id: 'custom_nightmare_snake', category: 'custom', tier: 'brutal', icon: '🐍', name: 'Viper Slayer', desc: 'Beat the Wall-Carving Nightmare Snake (Challenge 88%+, size 14+, 0 resets)', check: (p, st) => st.persistedFeats.has('custom_nightmare_snake') },
  { id: 'custom_apex_predator', category: 'custom', tier: 'brutal', icon: '🐭', name: 'Apex Predator', desc: 'Beat Cat & Mouse + Nightmare Snake (Challenge 86%+, size 12+) before the snake wins', check: (p, st) => st.persistedFeats.has('custom_apex_predator') },
  { id: 'custom_living_chaos', category: 'custom', tier: 'brutal', icon: '〰️', name: 'Tamer of Chaos', desc: 'Beat Slither Walls + Shifting + Paint Swirl + Rotating all at once (size 16+, Chal 75%+)', check: (p, st) => st.persistedFeats.has('custom_living_chaos') },
  { id: 'custom_blind_hunt', category: 'custom', tier: 'brutal', icon: '👻', name: 'Phantom Hunter', desc: 'Beat Pure Fog + Cat & Mouse + 5+ Ordered Stars together (size 14+, Chal 70%+)', check: (p, st) => st.persistedFeats.has('custom_blind_hunt') },
  { id: 'custom_extreme_95', category: 'custom', tier: 'brutal', icon: '🔥', name: '95th Percentile Legend', desc: 'Score 95th+ percentile on an EXTREME (85%+ difficulty) Custom maze with 0 resets', check: (p, st) => st.persistedFeats.has('custom_extreme_95') },
  { id: 'custom_kitchen_sink', category: 'custom', tier: 'mythic', icon: '💀', name: 'Absolute Madness', desc: 'Conquer a Custom maze (size 18+, Chal 85%+) with 6+ modifiers active at once!', check: (p, st) => st.persistedFeats.has('custom_kitchen_sink') }
];

/**
 * Evaluates live Custom Mode feat achievements earned on a single victorious Custom solve.
 * Returned IDs are persisted to `profile.earned_achievements` on the server.
 */
export function evaluateCustomSolveAchievements(cfg, runStats) {
  if (!cfg || !runStats) return [];
  const earned = [];
  const size = typeof cfg.size === 'number' ? cfg.size : 8;
  const chal = typeof cfg.challenge === 'number' ? cfg.challenge : 50;
  const moves = runStats.moves || 0;
  const timeSec = runStats.timeSec || 0;
  const resets = runStats.resets || 0;
  const stars = runStats.stars || 0;
  const percentile = runStats.percentile || 0;
  const idealSteps = runStats.idealSteps || 0;
  const diffScore = runStats.difficultyScore || 0;
  const starCount = cfg.collectibles ? (cfg.collectibleCount || runStats.itemsTotal || 0) : 0;

  const isDynamicWalls = Boolean(cfg.sliding || cfg.shifting || cfg.slitherWalls || cfg.catMouse || cfg.snake);
  const pureFog = Boolean(cfg.fog && cfg.fogTrace === 'none');
  const orderedStars = Boolean(cfg.collectibles && cfg.collectibleOrder === 'ordered');

  // Count active gameplay modifiers (12 toggles)
  const modFlags = [
    cfg.loops, cfg.weave, cfg.fog, cfg.shifting, cfg.catMouse, cfg.snake,
    cfg.rotating, cfg.sliding, cfg.paintSwirl, cfg.slitherWalls, cfg.turnstiles, cfg.collectibles
  ];
  let activeModCount = 0;
  for (let i = 0; i < modFlags.length; i++) {
    if (modFlags[i]) activeModCount++;
  }

  if (size >= 12 && timeSec > 0 && timeSec < 15 && stars >= 3) {
    earned.push('custom_speed_demon');
  }
  if (!isDynamicWalls && size >= 14 && resets === 0 && idealSteps > 0 && moves <= idealSteps) {
    earned.push('custom_perfectionist');
  }
  if (cfg.mesh && cfg.mesh !== 'auto' && chal >= 60 && stars >= 3) {
    earned.push('custom_custom_mesh');
  }
  if (size >= 32 && resets === 0) {
    earned.push('custom_giant');
  }
  if (size >= 40 && stars >= 3) {
    earned.push('custom_titan');
  }
  if (pureFog && size >= 18 && chal >= 70 && resets === 0) {
    earned.push('custom_blind_pilot');
  }
  if (orderedStars && starCount >= 7 && size >= 18 && chal >= 70 && stars >= 3) {
    earned.push('custom_pacman_god');
  }
  if (cfg.weave && cfg.shape !== 'square' && size >= 18 && chal >= 75 && stars >= 3) {
    earned.push('custom_weave_master');
  }
  if (cfg.sliding && (cfg.shape === 'circle' || cfg.shape === 'triangle' || cfg.shape === 'hexagon' || cfg.shape === 'star') && chal >= 75 && resets === 0) {
    earned.push('custom_slide_ace');
  }
  if (cfg.turnstiles && cfg.rotating && size >= 16 && chal >= 75 && resets === 0) {
    earned.push('custom_clockwork');
  }
  if (cfg.snake && chal >= 88 && size >= 14 && resets === 0) {
    earned.push('custom_nightmare_snake');
  }
  if (cfg.catMouse && cfg.snake && chal >= 86 && size >= 12) {
    earned.push('custom_apex_predator');
  }
  if (cfg.slitherWalls && cfg.shifting && cfg.paintSwirl && cfg.rotating && size >= 16 && chal >= 75) {
    earned.push('custom_living_chaos');
  }
  if (pureFog && cfg.catMouse && orderedStars && starCount >= 5 && size >= 14 && chal >= 70) {
    earned.push('custom_blind_hunt');
  }
  if (diffScore >= 85 && percentile >= 95 && resets === 0) {
    earned.push('custom_extreme_95');
  }
  if (activeModCount >= 6 && size >= 18 && chal >= 85) {
    earned.push('custom_kitchen_sink');
  }

  return earned;
}

export function computeProfileAchievements(profile) {
  const p = profile || {};
  const sp = p.story_progress || {};
  const levelStars = sp.level_stars || {};
  const worldsMastered = new Set();
  let threeStarStory = 0;
  let perfectWorlds = 0;

  for (let w = 1; w <= STORY_MAX_WORLDS; w++) {
    const maxLv = getWorldLevelCount(w);
    let wSum = 0;
    for (let l = 1; l <= maxLv; l++) {
      const s = levelStars[`ch${w}_lvl${l}`] || 0;
      wSum += s;
      if (s >= 3) threeStarStory++;
    }
    if ((levelStars[`ch${w}_lvl${maxLv}`] || 0) > 0) worldsMastered.add(w);
    if (wSum >= maxLv * 3) perfectWorlds++;
  }

  // Derived Custom Mode stats from saved maze_records
  const rawRecs = p.maze_records || {};
  const validShapes = { square: true, rectangle: true, circle: true, triangle: true, hexagon: true, star: true };
  const customShapes = new Set();
  let customThreeStars = 0;
  Object.keys(rawRecs).forEach(k => {
    const shape = k.split('_')[0];
    if (validShapes[shape]) customShapes.add(shape);
    const rec = rawRecs[k];
    if (rec && (rec.best_stars || 0) >= 3) customThreeStars++;
  });

  const persistedFeats = new Set(Array.isArray(p.earned_achievements) ? p.earned_achievements : []);

  const st = {
    worldsMastered,
    threeStarStory,
    perfectWorlds,
    totalStoryStars: sp.total_stars || 0,
    customShapes,
    customThreeStars,
    persistedFeats
  };

  const earned = [];
  const locked = [];
  const byCategory = {
    milestone: { earned: 0, total: 0 },
    story: { earned: 0, total: 0 },
    custom: { earned: 0, total: 0 }
  };

  STORY_ACHIEVEMENTS.forEach(a => {
    const cat = byCategory[a.category] || byCategory.story;
    cat.total++;
    if (a.check(p, st)) {
      earned.push(a);
      cat.earned++;
    } else {
      locked.push(a);
    }
  });

  return {
    earned,
    locked,
    all: STORY_ACHIEVEMENTS,
    total: STORY_ACHIEVEMENTS.length,
    earnedCount: earned.length,
    earnedIds: new Set(earned.map(a => a.id)),
    byCategory
  };
}
