// High-quality Seeded PRNG (FNV-1a 32-bit hash + Mulberry32) for Deterministic Maze Generation
class SeededRandom {
  constructor(seedStr = '1266974') {
    this.state = this.hashSeed(seedStr);
  }

  hashSeed(str) {
    const s = String(str);
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h || 1266974;
  }

  nextFloat() {
    let t = (this.state = (this.state + 0x6D2B79F5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  nextInt(min, max) {
    return Math.floor(this.nextFloat() * (max - min)) + min;
  }
}

// Per-shape Growing Tree parameters tuned for each maze personality
const GENERATION_PROFILES = {
  winding: {
    square:    { newestProb: 0.94, radialBoost: 1.0,  arcStreakLimit: 6, arcPenalty: 0.8,  straightLimit: 7, straightPenalty: 0.8 },
    rectangle: { newestProb: 0.94, radialBoost: 1.0,  arcStreakLimit: 6, arcPenalty: 0.8,  straightLimit: 7, straightPenalty: 0.8 },
    hexagon:   { newestProb: 0.92, radialBoost: 1.0,  arcStreakLimit: 6, arcPenalty: 0.8,  straightLimit: 6, straightPenalty: 0.8 },
    triangle:  { newestProb: 0.96, radialBoost: 1.0,  arcStreakLimit: 6, arcPenalty: 0.8,  straightLimit: 7, straightPenalty: 0.8 },
    circle:    { newestProb: 0.92, radialBoost: 1.1,  arcStreakLimit: 5, arcPenalty: 0.65, straightLimit: 6, straightPenalty: 0.8 },
    star:      { newestProb: 0.92, radialBoost: 1.1,  arcStreakLimit: 5, arcPenalty: 0.65, straightLimit: 6, straightPenalty: 0.8 }
  },
  balanced: {
    square:    { newestProb: 0.72, radialBoost: 1.0,  arcStreakLimit: 4, arcPenalty: 0.6,  straightLimit: 4, straightPenalty: 0.55 },
    rectangle: { newestProb: 0.72, radialBoost: 1.0,  arcStreakLimit: 4, arcPenalty: 0.6,  straightLimit: 4, straightPenalty: 0.55 },
    hexagon:   { newestProb: 0.62, radialBoost: 1.0,  arcStreakLimit: 4, arcPenalty: 0.6,  straightLimit: 4, straightPenalty: 0.65 },
    triangle:  { newestProb: 0.80, radialBoost: 1.0,  arcStreakLimit: 4, arcPenalty: 0.6,  straightLimit: 5, straightPenalty: 0.75 },
    circle:    { newestProb: 0.72, radialBoost: 1.35, arcStreakLimit: 3, arcPenalty: 0.45, straightLimit: 4, straightPenalty: 0.6 },
    star:      { newestProb: 0.72, radialBoost: 1.35, arcStreakLimit: 3, arcPenalty: 0.45, straightLimit: 4, straightPenalty: 0.6 }
  },
  branchy: {
    square:    { newestProb: 0.35, radialBoost: 1.0,  arcStreakLimit: 3, arcPenalty: 0.5,  straightLimit: 3, straightPenalty: 0.5 },
    rectangle: { newestProb: 0.35, radialBoost: 1.0,  arcStreakLimit: 3, arcPenalty: 0.5,  straightLimit: 3, straightPenalty: 0.5 },
    hexagon:   { newestProb: 0.28, radialBoost: 1.0,  arcStreakLimit: 3, arcPenalty: 0.5,  straightLimit: 3, straightPenalty: 0.55 },
    triangle:  { newestProb: 0.50, radialBoost: 1.0,  arcStreakLimit: 3, arcPenalty: 0.5,  straightLimit: 4, straightPenalty: 0.65 },
    circle:    { newestProb: 0.38, radialBoost: 1.45, arcStreakLimit: 2, arcPenalty: 0.4,  straightLimit: 3, straightPenalty: 0.5 },
    star:      { newestProb: 0.38, radialBoost: 1.45, arcStreakLimit: 2, arcPenalty: 0.4,  straightLimit: 3, straightPenalty: 0.5 }
  }
};

export class MazeGenerator {
  static generate(grid, itemCount = 0, seed = '1266974', style = 'balanced') {
    if (!grid || !grid.cells || grid.cells.length === 0) return;

    const rng = new SeededRandom(seed);
    const styleMap = GENERATION_PROFILES[style] || GENERATION_PROFILES.balanced;
    const profile = styleMap[grid.shape] || styleMap.square;
    const isPolar = (grid.shape === 'circle' || grid.shape === 'star');

    grid.cells.forEach(c => {
      c.visited = false;
      c.hasItem = false;
      for (let dir of c.neighbors.keys()) {
        c.walls.set(dir, true);
      }
      if (c.outWalls) {
        for (let k of c.outWalls.keys()) {
          c.outWalls.set(k, true);
        }
      }
    });

    // Hybrid Growing Tree Carving (mixes newest-cell DFS with random-active Prim branching)
    const active = [];
    const entryDir = new Map();
    const runStreak = new Map();

    const initialStart = grid.cells[Math.floor(rng.nextFloat() * grid.cells.length)];
    initialStart.visited = true;
    active.push(initialStart);
    entryDir.set(initialStart, null);
    runStreak.set(initialStart, 0);

    const pickWeightedNeighbor = (current, unvisited) => {
      if (unvisited.length === 1) return unvisited[0];

      const prevDir = entryDir.get(current);
      const streak = runStreak.get(current) || 0;
      let totalWeight = 0;
      const weights = new Array(unvisited.length);

      for (let i = 0; i < unvisited.length; i++) {
        const dir = unvisited[i].dir;
        let w = 1.0;

        if (isPolar) {
          const isRadial = (dir === 'in' || dir.startsWith('out'));
          const isArc = (dir === 'cw' || dir === 'ccw');
          if (isRadial) {
            w *= profile.radialBoost;
          } else if (isArc && prevDir === dir && streak >= profile.arcStreakLimit) {
            w *= profile.arcPenalty;
          }
        } else if (prevDir === dir && streak >= profile.straightLimit) {
          w *= profile.straightPenalty;
        }

        weights[i] = w;
        totalWeight += w;
      }

      let r = rng.nextFloat() * totalWeight;
      for (let i = 0; i < unvisited.length; i++) {
        r -= weights[i];
        if (r <= 0) return unvisited[i];
      }
      return unvisited[unvisited.length - 1];
    };

    while (active.length > 0) {
      // Choose newest cell (winding corridors) vs random active cell (branching junctions)
      const useNewest = rng.nextFloat() < profile.newestProb;
      const activeIdx = useNewest ? (active.length - 1) : Math.floor(rng.nextFloat() * active.length);
      const current = active[activeIdx];

      const unvisitedNeighbors = [];
      for (let [dir, neighbor] of current.neighbors.entries()) {
        if (neighbor && !neighbor.visited) {
          unvisitedNeighbors.push({ dir, cell: neighbor });
        }
      }

      if (unvisitedNeighbors.length > 0) {
        const { dir, cell: nextCell } = pickWeightedNeighbor(current, unvisitedNeighbors);

        current.removeWall(dir);

        nextCell.visited = true;
        const prevDir = entryDir.get(current);
        const prevStreak = runStreak.get(current) || 0;
        entryDir.set(nextCell, dir);
        runStreak.set(nextCell, prevDir === dir ? prevStreak + 1 : 1);
        active.push(nextCell);
      } else {
        if (activeIdx === active.length - 1) {
          active.pop();
        } else {
          active.splice(activeIdx, 1);
        }
      }
    }

    // Randomize Start and End across the entire maze with guaranteed path length & branch complexity
    grid.randomizeStartAndGoal(rng);

    // Place collectible items spread across distinct side branches / dead-end alcoves
    if (itemCount > 0) {
      MazeGenerator.placeCollectibleItems(grid, itemCount, rng);
    }
  }

  static placeCollectibleItems(grid, itemCount, rng) {
    const bfsFrom = (startNode) => {
      const distMap = new Map();
      const parentMap = new Map();
      const queue = [startNode];
      let head = 0;
      distMap.set(startNode, 0);
      parentMap.set(startNode, null);

      while (head < queue.length) {
        const curr = queue[head++];
        const d = distMap.get(curr);
        for (let [dir, neighbor] of curr.neighbors.entries()) {
          if (neighbor && curr.walls.get(dir) === false && !distMap.has(neighbor)) {
            distMap.set(neighbor, d + 1);
            parentMap.set(neighbor, curr);
            queue.push(neighbor);
          }
        }
      }
      return { distMap, parentMap };
    };

    const { distMap: startDist, parentMap } = bfsFrom(grid.startCell);

    // Trace exact solution path so we prefer placing stars in off-path exploration branches
    const solutionSet = new Set();
    let cur = grid.endCell;
    while (cur) {
      solutionSet.add(cur);
      cur = parentMap.get(cur);
    }

    const deadEndOffPath = [];
    const branchOffPath = [];
    const fallbackAll = [];

    for (let i = 0; i < grid.cells.length; i++) {
      const c = grid.cells[i];
      if (c === grid.startCell || c === grid.endCell) continue;
      const d = startDist.get(c);
      if (d === undefined) continue;

      fallbackAll.push(c);
      if (!solutionSet.has(c) && d >= 2) {
        let openDeg = 0;
        for (let [dir, n] of c.neighbors.entries()) {
          if (n && c.walls.get(dir) === false) openDeg++;
        }
        if (openDeg === 1) deadEndOffPath.push(c);
        else branchOffPath.push(c);
      }
    }

    // Build tiered candidate list: prefer dead-end alcoves, then off-path branches, then any cell
    const pool = deadEndOffPath.length >= itemCount
      ? deadEndOffPath
      : (deadEndOffPath.length + branchOffPath.length >= itemCount
        ? [...deadEndOffPath, ...branchOffPath]
        : fallbackAll);

    if (pool.length === 0) return;

    // Greedy farthest-point spread so collectible stars sit in distinct regions of the maze
    const chosen = [];
    const minDistToChosen = new Map();

    // Seed with a random candidate from the preferred pool
    const first = pool[Math.floor(rng.nextFloat() * pool.length)];
    chosen.push(first);

    const count = Math.min(itemCount, pool.length);
    while (chosen.length < count) {
      const latest = chosen[chosen.length - 1];
      const { distMap } = bfsFrom(latest);

      for (let i = 0; i < pool.length; i++) {
        const c = pool[i];
        const d = distMap.get(c) ?? 0;
        const prev = minDistToChosen.has(c) ? minDistToChosen.get(c) : Infinity;
        if (d < prev) minDistToChosen.set(c, d);
      }

      // Pick randomly among the top-spaced candidates for variety + spread
      const remaining = pool
        .filter(c => !chosen.includes(c))
        .map(c => ({ cell: c, d: minDistToChosen.get(c) || 0 }))
        .sort((a, b) => b.d - a.d);

      if (remaining.length === 0) break;
      const topK = Math.max(1, Math.min(3, Math.ceil(remaining.length * 0.25)));
      const pick = remaining[Math.floor(rng.nextFloat() * topK)].cell;
      chosen.push(pick);
    }

    chosen.forEach(c => {
      c.hasItem = true;
    });
  }
}
