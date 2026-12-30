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
  static normalizeChallenge(challenge) {
    if (typeof challenge === 'number' && !Number.isNaN(challenge)) {
      return Math.min(100, Math.max(0, Math.round(challenge)));
    }
    const map = { easy: 15, normal: 50, hard: 78, tricky: 95 };
    return map[challenge] !== undefined ? map[challenge] : 50;
  }

  static buildModeSignature(modeOptions) {
    if (!modeOptions) return '';
    const keys = [];
    if (modeOptions.fog) keys.push('fg');
    if (modeOptions.invisible) keys.push('inv_' + (modeOptions.invisibleMode || 'reveal'));
    if (modeOptions.shifting) keys.push('sh');
    if (modeOptions.catMouse) keys.push('cm');
    if (modeOptions.snake) keys.push('sn');
    if (modeOptions.sliding) keys.push('sl' + (modeOptions.slideAxis ? '_' + modeOptions.slideAxis : ''));
    if (modeOptions.slitherWalls) keys.push('sw');
    if (modeOptions.turnstiles) keys.push('ts');
    if (modeOptions.rotating) keys.push('rt');
    if (modeOptions.collectibles) {
      keys.push('st_' + (modeOptions.collectibleOrder || 'free') + '_' + (modeOptions.collectibleCount || 0));
    }
    return keys.join('_');
  }

  static generate(grid, itemCount = 0, seed = '1266974', style = 'balanced', challenge = 50, loops = false, weave = false, modeOptions = null) {
    if (!grid || !grid.cells || grid.cells.length === 0) return;

    const mods = modeOptions || {};
    const modeSig = MazeGenerator.buildModeSignature(mods);
    const effectiveSeed = modeSig ? `${seed}_m_${modeSig}` : seed;

    const chal = MazeGenerator.normalizeChallenge(challenge);
    const x = chal / 100;
    const exp = Math.pow(x, 2.2); // Exponential difficulty growth for adults at high challenge

    const largeGrid = grid.cells.length > 1500;
    const maxCandidates = largeGrid ? 6 : 18;
    // Exponential candidate count: 1 (0..38%), 2 (50%), 5 (70%), 10 (85%), 18 (100%)
    // When Weave or structural gameplay modes are active, test at least 3 candidates so the
    // generated maze genuinely exploits the selected mode's capabilities!
    const baseCandidates = chal < 40
      ? 1
      : Math.min(maxCandidates, Math.max(2, Math.round(1 + exp * (maxCandidates - 1))));
    const structuralModes = Boolean(weave || mods.turnstiles || mods.sliding || mods.fog || mods.invisible || mods.catMouse || mods.snake || mods.shifting || mods.slitherWalls || mods.rotating);
    const candidateCount = (structuralModes && (chal >= 25 || mods.turnstiles || mods.sliding))
      ? Math.min(maxCandidates, Math.max(3, baseCandidates))
      : baseCandidates;

    // Blend growing-tree long-corridor candidates with Wilson candidates (capped at 25% so
    // high-challenge mazes retain huge full-board diameters alongside Wilson's visual entropy).
    // Skip Wilson when Sliding lane structure is active so lanes keep clean flow!
    const wilsonShare = (chal >= 70 && style !== 'winding' && !mods.sliding)
      ? Math.min(0.25, Math.pow((chal - 65) / 35, 1.4) * 0.25)
      : 0;

    if (weave && typeof grid.captureBaseTopology === 'function') {
      grid.captureBaseTopology();
    }

    let bestSnapshot = null;
    let bestScore = -Infinity;

    for (let attempt = 0; attempt < candidateCount; attempt++) {
      if (weave && typeof grid.restoreBaseTopology === 'function') {
        grid.restoreBaseTopology();
      }
      const attemptSeed = attempt === 0 ? effectiveSeed : `${effectiveSeed}_ch_${chal}_${attempt}`;
      const rng = new SeededRandom(attemptSeed);

      // When Weave is enabled, carve tunnels LIVE during Growing Tree generation so the
      // entire maze grows organically as a braided 3D non-planar labyrinth at the selected size!
      if (weave) {
        grid.startCell = null;
        grid.endCell = null;
        const liveBridges = MazeGenerator.carveSpanningTree(grid, rng, style, chal, true, mods);
        if (liveBridges < 2) {
          const weaveRng = new SeededRandom(`${attemptSeed}_weave_topup_${chal}`);
          grid.applyWeaveBridges(weaveRng, chal);
        }
      } else {
        // Mix Wilson's Uniform Spanning Tree candidates with mode-aware Growing Tree candidates
        const useWilson = candidateCount > 1 && wilsonShare > 0 && ((attempt + 0.5) / candidateCount) <= wilsonShare;
        if (useWilson) {
          MazeGenerator.carveWilsonUniformTree(grid, rng);
        } else {
          MazeGenerator.carveSpanningTree(grid, rng, style, chal, false, mods);
        }
      }

      grid.randomizeStartAndGoal(rng, chal, mods);

      if (candidateCount === 1) break;

      const score = MazeGenerator.evaluateCognitiveDifficulty(grid, chal, mods);
      if (score > bestScore) {
        bestScore = score;
        bestSnapshot = MazeGenerator.snapshotGrid(grid);
      }
    }

    if (bestSnapshot) {
      MazeGenerator.restoreSnapshot(grid, bestSnapshot);
    }

    const postRng = new SeededRandom(`${effectiveSeed}_post_${style}_${chal}`);

    // Optional strategic long-cycle braiding (Loops toggle)
    // When Cat & Mouse or Snake is active with Loops, ALSO open cross-corridor chase circuits
    // so neither the player nor the mouse gets trivially trapped in long 1-way corridors!
    if (loops) {
      MazeGenerator.applyStrategicLoops(grid, postRng, chal);
      if ((mods.catMouse || mods.snake) && !mods.sliding) {
        MazeGenerator.applyChaseLoops(grid, postRng, chal, mods);
      }
    } else if ((mods.catMouse || mods.snake) && !mods.sliding) {
      MazeGenerator.applyChaseLoops(grid, postRng, chal, mods);
    }

    // Controlled deceptive multi-path routes & non-obvious inter-branch trap cycles
    // when Trap Loops or Weave is enabled at Challenge > 55% on 10x10+ mazes!
    if ((loops || weave) && chal > 55 && grid.size >= 10 && !mods.sliding) {
      MazeGenerator.applyDeceptiveMultiPaths(grid, postRng, chal, Boolean(loops), Boolean(weave));
    }

    // Initialize structural dynamic-wall state directly as part of maze generation
    if (mods.turnstiles && !mods.sliding && typeof grid.initTurnstiles === 'function') {
      grid.initTurnstiles(chal);
    }
    if (mods.slitherWalls && !mods.sliding && typeof grid.initLivingWallSnakes === 'function') {
      grid.initLivingWallSnakes();
    }

    // Final mathematical solvability & full-connectivity safeguard (defensive guarantee):
    // Ensures every single non-under/under cell is reachable from startCell on all shapes & modes!
    if (grid.startCell && grid.cells.length > 1) {
      const findComp = () => {
        const seen = new Set([grid.startCell]);
        const q = [grid.startCell];
        for (let i = 0; i < q.length; i++) {
          const c = q[i];
          for (const [d, nb] of c.neighbors.entries()) {
            if (nb && c.walls.get(d) === false && !seen.has(nb)) {
              seen.add(nb);
              q.push(nb);
            }
          }
        }
        return seen;
      };
      let guard = 0;
      let seen = findComp();
      while (seen.size < grid.cells.length && guard++ < 64) {
        let bridged = false;
        for (const c of seen) {
          if (c.isOver || c.isUnder) continue;
          for (const [d, nb] of c.neighbors.entries()) {
            if (nb && !seen.has(nb) && !nb.isOver && !nb.isUnder) {
              c.removeWall(d);
              bridged = true;
              break;
            }
          }
          if (bridged) break;
        }
        if (!bridged) break;
        seen = findComp();
      }
    }

    // Place collectible items spread across distinct side branches / dead-end alcoves
    if (itemCount > 0) {
      const isOrdered = Boolean(mods.collectibles && mods.collectibleOrder === 'ordered');
      MazeGenerator.placeCollectibleItems(grid, itemCount, postRng, isOrdered, chal);
    } else {
      grid.collectibleOrdered = false;
      grid.totalCollectibles = 0;
    }
  }

  static resetWalls(grid) {
    grid.cells.forEach(c => {
      c.visited = false;
      c.hasItem = false;
      c.itemOrder = 0;
      c.origHasItem = false;
      c.origItemOrder = 0;
      for (let dir of c.neighbors.keys()) {
        c.walls.set(dir, true);
      }
      if (c.outWalls) {
        for (let k of c.outWalls.keys()) {
          c.outWalls.set(k, true);
        }
      }
    });
  }

  // Wilson's Loop-Erased Random Walk: produces a 100% Uniform Spanning Tree on ANY topology.
  // Unbiased uniform trees have maximum visual entropy and are dramatically harder for adults
  // to visually "eyeball" than biased DFS/Prim mazes of the same size!
  static carveWilsonUniformTree(grid, rng) {
    MazeGenerator.resetWalls(grid);

    const n = grid.cells.length;
    const inTree = new Set();

    // Seed the tree with one random cell
    const root = grid.cells[Math.floor(rng.nextFloat() * n)];
    inTree.add(root);

    // Pre-cache neighbor lists for fast random walks
    const neighborLists = new Map();
    for (let i = 0; i < n; i++) {
      const c = grid.cells[i];
      const list = [];
      for (let [dir, nb] of c.neighbors.entries()) {
        if (nb) list.push({ dir, cell: nb });
      }
      neighborLists.set(c, list);
    }

    // Build shuffled order of remaining cells
    const order = grid.cells.slice();
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(rng.nextFloat() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }

    const nextStep = new Map();

    for (let i = 0; i < n; i++) {
      const start = order[i];
      if (inTree.has(start)) continue;

      // Loop-erased random walk until hitting the existing tree
      let curr = start;
      let guard = 0;
      const maxWalk = n * 40;
      while (!inTree.has(curr) && guard++ < maxWalk) {
        const nbs = neighborLists.get(curr);
        if (!nbs || nbs.length === 0) break;
        const pick = nbs[Math.floor(rng.nextFloat() * nbs.length)];
        nextStep.set(curr, pick);
        curr = pick.cell;
      }

      // Carve the loop-erased path into the tree
      curr = start;
      while (!inTree.has(curr)) {
        const step = nextStep.get(curr);
        if (!step) break;
        inTree.add(curr);
        curr.removeWall(step.dir);
        curr = step.cell;
      }
    }
  }

  static carveSpanningTree(grid, rng, style = 'balanced', chal = 50, weave = false, modeOptions = null) {
    const mods = modeOptions || {};
    const styleMap = GENERATION_PROFILES[style] || GENERATION_PROFILES.balanced;
    const isPolar = (grid.meshType === 'polar_circle' || grid.meshType === 'polar_star' || grid.meshType === 'polar_hex');
    const baseProfile = (grid.meshType === 'polar_hex' ? styleMap.circle : styleMap[grid.shape]) || styleMap.square;

    // At high challenge, boost newestProb slightly even in Branchy so the diameter stays huge,
    // while using mid-list picks to grow deep competing false subtrees rather than short stubs.
    const highFactor = chal > 50 ? Math.pow((chal - 50) / 50, 1.4) : 0;
    let newestProb = baseProfile.newestProb;
    let midPickProb = 0;
    if (highFactor > 0) {
      newestProb = Math.min(0.90, Math.max(0.68, baseProfile.newestProb + (0.86 - baseProfile.newestProb) * 0.65 * highFactor));
      midPickProb = (1 - newestProb) * (0.50 + 0.40 * highFactor);
    }

    // Mode-aware carving personality tuning:
    // - Fog: deeper competing false branches so every flashlight junction is deceptive
    // - Cat & Mouse / Snake: higher multi-way junction density for tactical herding & juking
    // - Slither Walls: longer continuous wall chains for richer 3..6 segment living wall-snakes
    if (mods.fog) {
      newestProb = Math.max(0.42, newestProb - 0.10);
      midPickProb = Math.min(0.45, midPickProb + 0.14);
    }
    if ((mods.catMouse || mods.snake) && style !== 'winding') {
      newestProb = Math.max(0.32, newestProb * 0.85);
      midPickProb = Math.min(0.42, midPickProb + 0.10);
    }
    if (mods.slitherWalls && !mods.sliding) {
      newestProb = Math.min(0.94, newestProb + 0.06);
    }

    // Live Weave budget & carving attraction scale smoothly with board size and Challenge!
    const x = chal / 100;
    const baseDensity = grid.meshType === 'triangle'
      ? (0.025 + 0.038 * x)
      : (grid.meshType === 'hexagon' ? (0.045 + 0.065 * x) : (0.055 + 0.085 * x));
    const maxLiveBridges = weave ? Math.max(3, Math.min(56, Math.round(grid.cells.length * baseDensity))) : 0;
    const weaveWeight = 0.65 + 2.6 * Math.pow(x, 1.25);
    let liveBridges = 0;

    MazeGenerator.resetWalls(grid);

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

      // At high challenge (or with Turnstiles/Fog), tighten straight runs to pack more corners & junctions!
      const cornerTighten = (mods.turnstiles || mods.fog) ? 1 : 0;
      const straightLim = Math.max(2, Math.round(baseProfile.straightLimit - highFactor * 2) - cornerTighten);
      const straightPen = Math.max(0.22, (baseProfile.straightPenalty - highFactor * 0.25) * (mods.turnstiles ? 0.72 : 1.0));
      const slideLaneBias = Boolean(mods.sliding && !weave);

      for (let i = 0; i < unvisited.length; i++) {
        const cand = unvisited[i];
        const dir = cand.dir;
        let w = cand.isWeaveTunnel ? weaveWeight : 1.0;

        if (!cand.isWeaveTunnel) {
          if (slideLaneBias) {
            // Sliding mode: carve strongly along the selected wall-aligned lane direction!
            let isIntraLane = false;
            if (isPolar) {
              isIntraLane = (dir === 'cw' || dir === 'ccw');
            } else if (grid.meshType === 'square') {
              isIntraLane = mods.slideAxis === 'vert'
                ? (dir === 'up' || dir === 'down')
                : (dir === 'left' || dir === 'right');
            } else if (grid.meshType === 'hexagon' && typeof grid.getHexSlideSpec === 'function') {
              const hs = grid.getHexSlideSpec(mods.slideAxis);
              isIntraLane = (dir === hs.fwdDir || dir === hs.bwdDir);
            } else if (grid.meshType === 'triangle' && typeof grid.getTriSlideSpec === 'function') {
              const ts = grid.getTriSlideSpec(mods.slideAxis);
              isIntraLane = (dir !== ts.seamDir && dir !== ts.seamInvDir);
            } else {
              isIntraLane = (dir === 'left' || dir === 'right');
            }
            w *= isIntraLane ? 2.4 : 0.52;
          } else if (isPolar) {
            const isRadial = (dir === 'in' || dir.startsWith('out'));
            const isArc = (dir === 'cw' || dir === 'ccw');
            if (isRadial) {
              w *= baseProfile.radialBoost + highFactor * 0.25;
            } else if (isArc && prevDir === dir && streak >= Math.max(2, baseProfile.arcStreakLimit - Math.round(highFactor))) {
              w *= Math.max(0.25, baseProfile.arcPenalty - highFactor * 0.15);
            }
          } else if (prevDir === dir && streak >= straightLim) {
            w *= straightPen;
          }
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
      const roll = rng.nextFloat();
      let activeIdx;
      if (roll < newestProb) {
        activeIdx = active.length - 1;
      } else if (roll < newestProb + midPickProb) {
        // Middle/older active cell grows long parallel decoy branches instead of 1-cell stubs
        const lo = Math.floor(active.length * 0.18);
        const hi = Math.max(lo + 1, Math.floor(active.length * 0.72));
        activeIdx = lo + Math.floor(rng.nextFloat() * (hi - lo));
      } else {
        activeIdx = Math.floor(rng.nextFloat() * active.length);
      }

      const current = active[activeIdx];

      // Never branch sideways off an existing overpass bridge cell (keeps strict degree-2 crossings!)
      if (current.isOver || current.isUnder) {
        if (activeIdx === active.length - 1) active.pop();
        else active.splice(activeIdx, 1);
        continue;
      }

      const unvisitedNeighbors = [];
      for (let [dir, neighbor] of current.neighbors.entries()) {
        if (neighbor && !neighbor.visited) {
          unvisitedNeighbors.push({ dir, cell: neighbor });
        }
      }

      // Live Weave: if current faces an already-carved straight corridor with an unvisited cell
      // on the far side, offer diving right underneath it as a live bridge tunnel!
      if (weave && liveBridges < maxLiveBridges && typeof grid.findLiveWeaveOptions === 'function') {
        const weaveOpts = grid.findLiveWeaveOptions(current);
        for (let k = 0; k < weaveOpts.length; k++) {
          unvisitedNeighbors.push(weaveOpts[k]);
        }
      }

      if (unvisitedNeighbors.length > 0) {
        const picked = pickWeightedNeighbor(current, unvisitedNeighbors);
        const dir = picked.dir;
        let nextCell = picked.cell;

        if (picked.isWeaveTunnel) {
          nextCell = grid.executeLiveWeaveTunnel(picked.weavePlan);
          liveBridges++;
        } else {
          current.removeWall(dir);
        }

        if (nextCell) {
          nextCell.visited = true;
          const prevDir = entryDir.get(current);
          const prevStreak = runStreak.get(current) || 0;
          entryDir.set(nextCell, dir);
          runStreak.set(nextCell, prevDir === dir ? prevStreak + 1 : 1);
          active.push(nextCell);
        }
      } else {
        if (activeIdx === active.length - 1) {
          active.pop();
        } else {
          active.splice(activeIdx, 1);
        }
      }
    }

    // Safety sweep: if a rare perimeter cell was left unvisited behind a closed hex bridge wall,
    // connect it cleanly to any visited non-bridge neighbor so 100% connectivity is guaranteed.
    if (weave) {
      let progress = true;
      while (progress) {
        progress = false;
        for (let i = 0; i < grid.cells.length; i++) {
          const c = grid.cells[i];
          if (c.visited) continue;
          for (const [dir, nb] of c.neighbors.entries()) {
            if (nb && nb.visited && !nb.isOver && !nb.isUnder) {
              c.removeWall(dir);
              c.visited = true;
              progress = true;
              break;
            }
          }
        }
      }
    }

    return liveBridges;
  }

  static snapshotGrid(grid) {
    const cells = grid.cells.slice();
    const walls = cells.map(c => new Map(c.walls));
    const neighbors = grid.hasWeave ? cells.map(c => new Map(c.neighbors)) : null;
    const bridgeMeta = grid.hasWeave
      ? cells.map(c => (c.isOver || c.isUnder) ? {
          isOver: c.isOver,
          isUnder: c.isUnder,
          overAxis: c.overAxis,
          underAxis: c.underAxis,
          overDirs: c.overDirs ? c.overDirs.slice() : undefined,
          underDirs: c.underDirs ? c.underDirs.slice() : undefined,
          bridgeOver: c.bridgeOver,
          bridgeUnder: c.bridgeUnder,
          isTriBridgePrimary: c.isTriBridgePrimary,
          bridgePartner: c.bridgePartner,
          bridgeOverEnds: c.bridgeOverEnds ? c.bridgeOverEnds.slice() : undefined,
          bridgeUnderEnds: c.bridgeUnderEnds ? c.bridgeUnderEnds.slice() : undefined,
          bridgeHiddenDir: c.bridgeHiddenDir,
          bridgeT1: c.bridgeT1,
          bridgeT2: c.bridgeT2
        } : null)
      : null;
    return {
      cells,
      walls,
      neighbors,
      bridgeMeta,
      hasWeave: Boolean(grid.hasWeave),
      startCell: grid.startCell,
      endCell: grid.endCell
    };
  }

  static restoreSnapshot(grid, snap) {
    if ((snap.hasWeave || grid.hasWeave) && typeof grid.restoreBaseTopology === 'function') {
      grid.restoreBaseTopology();
    }
    grid.cells = snap.cells.slice();
    for (let i = 0; i < grid.cells.length; i++) {
      const c = grid.cells[i];
      if (snap.neighbors) {
        c.neighbors = new Map(snap.neighbors[i]);
      }
      c.walls = new Map(snap.walls[i]);
      if (snap.bridgeMeta && snap.bridgeMeta[i]) {
        const bm = snap.bridgeMeta[i];
        Object.keys(bm).forEach(k => {
          if (bm[k] !== undefined) c[k] = bm[k];
        });
      }
    }
    grid.hasWeave = Boolean(snap.hasWeave);
    grid.startCell = snap.startCell;
    grid.endCell = snap.endCell;
  }

  // Scores a candidate maze by real human top-down solving difficulty,
  // dynamically incorporating active gameplay mode objectives!
  static evaluateCognitiveDifficulty(grid, chal = 50, modeOptions = null) {
    const mods = modeOptions || {};
    const parent = new Map([[grid.startCell, null]]);
    const parentDir = new Map([[grid.startCell, null]]);
    const distFromStart = new Map([[grid.startCell, 0]]);
    const q = [grid.startCell];
    let head = 0;
    while (head < q.length) {
      const c = q[head++];
      const d = distFromStart.get(c);
      for (let [dir, n] of c.neighbors.entries()) {
        if (n && c.walls.get(dir) === false && !parent.has(n)) {
          parent.set(n, c);
          parentDir.set(n, dir);
          distFromStart.set(n, d + 1);
          q.push(n);
        }
      }
    }

    const solPath = [];
    const solSet = new Set();
    let cur = grid.endCell;
    while (cur) {
      solPath.push(cur);
      solSet.add(cur);
      cur = parent.get(cur);
    }
    solPath.reverse();
    const solLen = solPath.length - 1;
    if (solLen <= 0) return -9999;

    // Count direction changes (turns/tortuosity) along the solution path
    let solTurns = 0;
    for (let i = 2; i < solPath.length; i++) {
      if (parentDir.get(solPath[i]) !== parentDir.get(solPath[i - 1])) {
        solTurns++;
      }
    }

    // Cells physically adjacent (1 or 2 grid hops across walls) to the goal
    const nearGoalZone = new Set([grid.endCell]);
    for (let nb of grid.endCell.neighbors.values()) {
      if (nb) {
        nearGoalZone.add(nb);
        for (let nb2 of nb.neighbors.values()) {
          if (nb2) nearGoalZone.add(nb2);
        }
      }
    }

    const deepThreshold = Math.max(4, Math.min(10, Math.floor(Math.sqrt(grid.cells.length) * 0.38)));
    let deepDecoys = 0;
    let megaDecoys = 0; // Huge competing false subtrees (depth >= 2x deepThreshold)
    let totalDecoyDepth = 0;
    let decoySubForks = 0;
    let shortStubs = 0;
    let goalTraps = 0;
    let earlyDecoyBonus = 0;

    for (let idx = 0; idx < solPath.length; idx++) {
      const sc = solPath[idx];
      for (let [dir, n] of sc.neighbors.entries()) {
        if (n && sc.walls.get(dir) === false && !solSet.has(n)) {
          const bq = [[n, 1]];
          const bvis = new Set([sc, n]);
          let bh = 0;
          let maxDepth = 1;
          let branchForks = 0;
          let hitsGoalZone = false;

          while (bh < bq.length) {
            const [node, d] = bq[bh++];
            if (d > maxDepth) maxDepth = d;
            if (nearGoalZone.has(node)) hitsGoalZone = true;

            let openDeg = 0;
            for (let [dd, nn] of node.neighbors.entries()) {
              if (nn && node.walls.get(dd) === false) {
                openDeg++;
                if (!bvis.has(nn)) {
                  bvis.add(nn);
                  bq.push([nn, d + 1]);
                }
              }
            }
            if (openDeg >= 3) branchForks++;
          }

          if (maxDepth >= deepThreshold) {
            deepDecoys++;
            if (maxDepth >= deepThreshold * 2 && branchForks >= 2) megaDecoys++;
            totalDecoyDepth += Math.min(maxDepth, solLen * 0.65);
            decoySubForks += branchForks;
            if (idx <= Math.max(3, Math.floor(solLen * 0.22))) {
              earlyDecoyBonus += 1;
            }
            if (hitsGoalZone && idx < solLen * 0.78) {
              goalTraps++;
            }
          } else if (maxDepth <= 2) {
            shortStubs++;
          }
        }
      }
    }

    // Board quadrant coverage: reward solutions that force traversing multiple regions of the maze
    const regionsVisited = new Set();
    const maxRow = Math.max(1, grid.rows || grid.rings || 1);
    const maxCol = Math.max(1, grid.cols || 1);
    for (let i = 0; i < solPath.length; i++) {
      const c = solPath[i];
      if (grid.meshType === 'polar_circle' || grid.meshType === 'polar_star' || grid.meshType === 'polar_hex') {
        const numS = c.numSectors || 1;
        const qSector = c.row === 0 ? 0 : Math.floor((c.col / numS) * 4) + 1;
        const ringBand = c.row >= Math.floor(maxRow * 0.5) ? 'out' : 'in';
        regionsVisited.add(`${ringBand}_${qSector}`);
      } else if (grid.shape === 'hexagon') {
        const rq = (c.q || 0) >= 0 ? 1 : 0;
        const rr = (c.r || 0) >= 0 ? 1 : 0;
        regionsVisited.add(`${rq}_${rr}`);
      } else {
        const qr = c.row >= maxRow / 2 ? 1 : 0;
        const qc = c.col >= maxCol / 2 ? 1 : 0;
        regionsVisited.add(`${qr}_${qc}`);
      }
    }

    // Weave non-planar difficulty metrics:
    // - Reward solutions that actively traverse BOTH overpasses and under-tunnels,
    // - Strongly reward SELF-CROSSING bridges (where the true solution goes OVER a bridge
    //   and later loops back to dive UNDER that exact same bridge!),
    // - Reward decoy bridge crossings (where a deep false branch crosses over/under the solution).
    let weaveBonus = 0;
    const exp = Math.pow(chal / 100, 1.8);
    if (grid.hasWeave) {
      const solOverBridges = new Set();
      const solUnderBridges = new Set();
      for (let i = 0; i < solPath.length; i++) {
        const c = solPath[i];
        if (c.isUnder && c.bridgeOver) {
          solUnderBridges.add(c.bridgeOver);
        } else if (c.isOver) {
          const keyBridge = (c.bridgePartner && !c.isTriBridgePrimary) ? c.bridgePartner : c;
          solOverBridges.add(keyBridge);
        }
      }
      let selfCrossCount = 0;
      for (const ov of solUnderBridges) {
        if (solOverBridges.has(ov)) selfCrossCount++;
      }
      let decoyBridgeCrossings = 0;
      for (const ov of solOverBridges) {
        if (!solUnderBridges.has(ov) && ov.bridgeUnder) decoyBridgeCrossings++;
      }
      for (const ov of solUnderBridges) {
        if (!solOverBridges.has(ov)) decoyBridgeCrossings++;
      }

      const solBridges = solOverBridges.size + solUnderBridges.size;
      const balancedLayers = Math.min(solOverBridges.size, solUnderBridges.size);
      weaveBonus =
        solBridges * (16 + 32 * exp) +
        balancedLayers * (20 + 36 * exp) +
        selfCrossCount * (55 + 110 * exp) +
        decoyBridgeCrossings * (14 + 22 * exp);
    }

    // Mode-specific structural quality bonuses so candidate selection actively picks
    // the richest maze for every enabled gameplay mode!
    let modeScore = 0;
    const antiAdjacent = Boolean(mods.shifting || mods.slitherWalls);

    if (mods.turnstiles && !mods.sliding && typeof grid.initTurnstiles === 'function') {
      grid.initTurnstiles(chal);
      let solTurnstiles = 0;
      for (const ts of (grid.turnstiles || [])) {
        if (ts.edges.some(e => solSet.has(e.u) || solSet.has(e.v))) {
          solTurnstiles++;
        }
      }
      modeScore += solTurnstiles * (24 + 36 * exp) + (grid.turnstiles ? grid.turnstiles.length : 0) * 4;
    }

    if (mods.sliding && !grid.hasWeave) {
      const ax = mods.slideAxis || '';
      const laneOf = (c) => {
        if (grid.meshType === 'square') return ax === 'vert' ? (c.col || 0) : (c.row || 0);
        if (grid.meshType === 'hexagon' && typeof grid.getHexSlideSpec === 'function') return grid.getHexSlideSpec(ax).laneOf(c);
        if (grid.meshType === 'triangle') {
          if (ax === 'tri_1') return c.customTriCols ? Math.floor((c.col + c.row) / 2) : Math.floor((c.col || 0) / 2);
          if (ax === 'tri_2') return c.customTriCols ? Math.floor((c.row - c.col) / 2) : ((c.row || 0) - Math.floor(((c.col || 0) + 1) / 2));
        }
        return c.row || 0;
      };
      let minL = Infinity, maxL = -Infinity;
      for (let i = 0; i < grid.cells.length; i++) {
        const l = laneOf(grid.cells[i]);
        if (l < minL) minL = l;
        if (l > maxL) maxL = l;
      }
      const laneFrac = Math.abs(laneOf(grid.startCell) - laneOf(grid.endCell)) / Math.max(1, maxL - minL);
      modeScore += laneFrac * (95 + 110 * exp);
    }

    if (antiAdjacent || mods.catMouse || mods.snake || mods.rotating) {
      const ps = grid.getNormalizedCellCoords(grid.startCell);
      const pe = grid.getNormalizedCellCoords(grid.endCell);
      const eDist = Math.hypot(ps.nx - pe.nx, ps.ny - pe.ny);
      modeScore += eDist * (55 + 75 * exp);
      if (eDist < 0.35) modeScore -= 60;
    }

    // High-challenge (>55%) "Anxiety / Near-Miss Detour" psychology:
    // Reward solution paths that approach visually close to the Goal early/mid-run and then
    // pull away for a full detour before finally looping back, plus visually close Start/Goal detours!
    let teaseDetourBonus = 0;
    if (chal > 55 && !antiAdjacent && !mods.sliding && solLen >= 10 && typeof grid.getNormalizedCellCoords === 'function') {
      const pe = grid.getNormalizedCellCoords(grid.endCell);
      const ps = grid.getNormalizedCellCoords(grid.startCell);
      const startGoalDist = Math.hypot(ps.nx - pe.nx, ps.ny - pe.ny);

      if (!mods.catMouse && !mods.snake && !mods.rotating && !mods.fog && startGoalDist < 0.50) {
        teaseDetourBonus += (0.54 - startGoalDist) * Math.min(solLen, 90) * (0.9 + 1.1 * exp);
      }

      const startIdx = Math.max(2, Math.floor(solLen * 0.14));
      const endTeaseIdx = Math.floor(solLen * 0.72);
      let minApp = Infinity;
      let minAppIdx = -1;
      for (let i = startIdx; i <= endTeaseIdx; i++) {
        const pi = grid.getNormalizedCellCoords(solPath[i]);
        const dGoalEuc = Math.hypot(pi.nx - pe.nx, pi.ny - pe.ny);
        if (dGoalEuc < minApp) {
          minApp = dGoalEuc;
          minAppIdx = i;
        }
      }
      if (minAppIdx >= 0 && minApp < 0.38 && (solLen - minAppIdx) >= Math.max(8, Math.floor(solLen * 0.26))) {
        let maxPullback = minApp;
        for (let i = minAppIdx + 1; i < solLen; i++) {
          const pi = grid.getNormalizedCellCoords(solPath[i]);
          const dGoalEuc = Math.hypot(pi.nx - pe.nx, pi.ny - pe.ny);
          if (dGoalEuc > maxPullback) maxPullback = dGoalEuc;
        }
        const pullback = maxPullback - minApp;
        if (pullback >= 0.22) {
          teaseDetourBonus += (0.44 - minApp) * 120 + pullback * (70 + 95 * exp);
        }
      }
    }

    if (mods.catMouse || mods.snake) {
      let totalJunctions = 0;
      for (let i = 0; i < grid.cells.length; i++) {
        const c = grid.cells[i];
        let deg = 0;
        for (const [d, nb] of c.neighbors.entries()) {
          if (nb && c.walls.get(d) === false) deg++;
        }
        if (deg >= 3) totalJunctions++;
      }
      modeScore += Math.min(totalJunctions, 60) * (2.5 + 3.0 * exp);
    }

    const fogMult = mods.fog ? 1.4 : 1.0;
    const rotMult = mods.rotating ? 1.5 : 1.0;
    const trapWeight = antiAdjacent ? 0 : (26 + 34 * exp);

    return (
      solLen * (1.8 + 1.4 * exp) +
      solTurns * (1.0 + 1.2 * exp) * Math.max(fogMult, rotMult) +
      regionsVisited.size * (18 + 30 * exp) * rotMult +
      deepDecoys * 20 * fogMult +
      megaDecoys * (28 + 30 * exp) * fogMult +
      totalDecoyDepth * 1.1 * fogMult +
      decoySubForks * (8 + 6 * exp) * fogMult +
      goalTraps * trapWeight +
      Math.min(earlyDecoyBonus, 4) * 16 +
      weaveBonus +
      modeScore +
      teaseDetourBonus -
      shortStubs * (3.0 + 2.0 * exp)
    );
  }

  // Tactical Chase Loops for Cat & Mouse and Maze Snake:
  // Opens a controlled number of long circuit bypasses (cycleLen >= 5) from dead-end alcoves
  // while strictly preserving >= 88% of Start->Goal path depth so chases reward herding,
  // cutting off the Mouse, and juking the Snake instead of trivial dead-end traps!
  static applyChaseLoops(grid, rng, chal = 50, modeOptions = null) {
    const mods = modeOptions || {};
    const exp = Math.pow(chal / 100, 1.2);
    const ratio = (mods.catMouse && mods.snake)
      ? (0.14 + 0.14 * exp)
      : (0.10 + 0.12 * exp);

    const shortestDist = (a, b, limit = Infinity) => {
      if (a === b) return 0;
      const dist = new Map([[a, 0]]);
      const q = [a];
      for (let i = 0; i < q.length; i++) {
        const cur = q[i];
        const d = dist.get(cur);
        if (d >= limit) continue;
        for (const [dir, n] of cur.neighbors.entries()) {
          if (n && cur.walls.get(dir) === false && !dist.has(n)) {
            if (n === b) return d + 1;
            dist.set(n, d + 1);
            q.push(n);
          }
        }
      }
      return Infinity;
    };

    const getOpenDeg = (c) => {
      let deg = 0;
      for (const [dir, n] of c.neighbors.entries()) {
        if (n && c.walls.get(dir) === false) deg++;
      }
      return deg;
    };

    const baseSolDist = shortestDist(grid.startCell, grid.endCell);
    if (!Number.isFinite(baseSolDist) || baseSolDist < 5) return;
    const minAllowedSolDist = Math.max(baseSolDist - 3, Math.floor(baseSolDist * 0.88));

    const deadEnds = [];
    for (let i = 0; i < grid.cells.length; i++) {
      const c = grid.cells[i];
      if (c !== grid.startCell && c !== grid.endCell && !c.isOver && !c.isUnder && getOpenDeg(c) === 1) {
        deadEnds.push(c);
      }
    }
    for (let i = deadEnds.length - 1; i > 0; i--) {
      const j = Math.floor(rng.nextFloat() * (i + 1));
      [deadEnds[i], deadEnds[j]] = [deadEnds[j], deadEnds[i]];
    }

    const target = Math.max(1, Math.min(28, Math.round(deadEnds.length * ratio)));
    let opened = 0;
    for (let i = 0; i < deadEnds.length && opened < target; i++) {
      const dead = deadEnds[i];
      if (getOpenDeg(dead) !== 1) continue;
      let bestDir = null;
      let bestCycle = 0;
      for (const [dir, nb] of dead.neighbors.entries()) {
        if (!nb || nb.isOver || nb.isUnder || dead.walls.get(dir) === false) continue;
        if (nb === grid.startCell || nb === grid.endCell) continue;
        const cl = shortestDist(dead, nb, 16);
        if (cl >= 5 && cl > bestCycle) {
          bestCycle = cl;
          bestDir = dir;
        }
      }
      if (!bestDir) continue;
      dead.removeWall(bestDir);
      if (shortestDist(grid.startCell, grid.endCell, baseSolDist) < minAllowedSolDist) {
        grid.restoreWall(dead, bestDir);
      } else {
        opened++;
      }
    }
  }

  // Trap-Only Strategic Loops:
  // Opens cycles EXCLUSIVELY inside false branches (cells sharing the same solution-path root)
  // so dead ends disappear into confusing trap cycles WITHOUT creating any alternate shortcut
  // toward the goal or shortening the optimal solution by even 1 single step!
  static applyStrategicLoops(grid, rng, chal = 50) {
    const exp = Math.pow(chal / 100, 1.4);
    const targetRatio = 0.20 + 0.55 * exp; // Up to 75% of eligible false-branch dead ends

    // 1. Find exact unique tree solution path and tag every cell with its false-branch root
    const parent = new Map([[grid.startCell, null]]);
    const distFromStart = new Map([[grid.startCell, 0]]);
    const q = [grid.startCell];
    let head = 0;
    while (head < q.length) {
      const c = q[head++];
      const d = distFromStart.get(c);
      for (let [dir, n] of c.neighbors.entries()) {
        if (n && c.walls.get(dir) === false && !parent.has(n)) {
          parent.set(n, c);
          distFromStart.set(n, d + 1);
          q.push(n);
        }
      }
    }

    const solIndex = new Map();
    const solPath = [];
    let cur = grid.endCell;
    while (cur) {
      solPath.push(cur);
      cur = parent.get(cur);
    }
    solPath.reverse();
    if (solPath.length < 5) return;
    solPath.forEach((c, idx) => solIndex.set(c, idx));

    // Tag every off-path cell with its exact false-branch ID (one unique ID per branch off the solution)
    const branchId = new Map();
    const branchRootIdx = new Map();
    let nextBranchId = 1;

    for (let idx = 0; idx < solPath.length; idx++) {
      const sc = solPath[idx];
      branchId.set(sc, 0); // On main solution path
      branchRootIdx.set(sc, idx);

      for (let [dir, n] of sc.neighbors.entries()) {
        if (n && sc.walls.get(dir) === false && !solIndex.has(n) && !branchId.has(n)) {
          const bId = nextBranchId++;
          const bq = [n];
          let bh = 0;
          branchId.set(n, bId);
          branchRootIdx.set(n, idx);
          while (bh < bq.length) {
            const node = bq[bh++];
            for (let [dd, nn] of node.neighbors.entries()) {
              if (nn && node.walls.get(dd) === false && !branchId.has(nn)) {
                branchId.set(nn, bId);
                branchRootIdx.set(nn, idx);
                bq.push(nn);
              }
            }
          }
        }
      }
    }

    const shortestDist = (a, b, limit = Infinity) => {
      if (a === b) return 0;
      const dist = new Map([[a, 0]]);
      const bfsQ = [a];
      let bfsH = 0;
      while (bfsH < bfsQ.length) {
        const curr = bfsQ[bfsH++];
        const d = dist.get(curr);
        if (d >= limit) continue;
        for (let [dir, n] of curr.neighbors.entries()) {
          if (n && curr.walls.get(dir) === false && !dist.has(n)) {
            if (n === b) return d + 1;
            dist.set(n, d + 1);
            bfsQ.push(n);
          }
        }
      }
      return Infinity;
    };

    const getOpenDeg = (c) => {
      let deg = 0;
      for (let [dir, n] of c.neighbors.entries()) {
        if (n && c.walls.get(dir) === false) deg++;
      }
      return deg;
    };

    const wouldCreate2x2 = (c, dir) => {
      if (grid.shape !== 'square' && grid.shape !== 'rectangle') return false;
      const nb = c.neighbors.get(dir);
      if (!nb) return false;
      const perpPairs = (dir === 'up' || dir === 'down') ? ['left', 'right'] : ['up', 'down'];
      for (let pDir of perpPairs) {
        const cSide = c.neighbors.get(pDir);
        const nbSide = nb.neighbors.get(pDir);
        if (
          cSide && nbSide &&
          c.walls.get(pDir) === false &&
          nb.walls.get(pDir) === false &&
          cSide.walls.get(dir) === false
        ) {
          return true;
        }
      }
      return false;
    };

    const restoreWall = (c, dir) => {
      c.walls.set(dir, true);
      const nb = c.neighbors.get(dir);
      if (!nb) return;
      for (let [opDir, opCell] of nb.neighbors.entries()) {
        if (opCell === c) {
          nb.walls.set(opDir, true);
          break;
        }
      }
    };

    const baseSolDist = solPath.length - 1;
    // Allow at most 2% slack (or 0 steps on smaller mazes) — NO shortcuts toward the goal!
    const minAllowedSolDist = Math.max(baseSolDist - 2, Math.floor(baseSolDist * 0.98));

    const deadEnds = [];
    for (let i = 0; i < grid.cells.length; i++) {
      const c = grid.cells[i];
      if (c !== grid.startCell && c !== grid.endCell && !c.isOver && !c.isUnder && getOpenDeg(c) === 1 && branchId.get(c) > 0) {
        deadEnds.push(c);
      }
    }

    for (let i = deadEnds.length - 1; i > 0; i--) {
      const j = Math.floor(rng.nextFloat() * (i + 1));
      [deadEnds[i], deadEnds[j]] = [deadEnds[j], deadEnds[i]];
    }

    const targetLoops = Math.max(1, Math.round(deadEnds.length * targetRatio));
    let opened = 0;

    for (let i = 0; i < deadEnds.length && opened < targetLoops; i++) {
      const dead = deadEnds[i];
      if (getOpenDeg(dead) !== 1) continue;

      const deadBId = branchId.get(dead);
      const deadRoot = branchRootIdx.get(dead);
      const wallOpts = [];

      for (let [dir, nb] of dead.neighbors.entries()) {
        if (!nb || nb.isOver || nb.isUnder || dead.walls.get(dir) === false) continue;
        if (nb === grid.startCell || nb === grid.endCell) continue;
        if (wouldCreate2x2(dead, dir)) continue;

        const nbBId = branchId.get(nb);
        const nbRoot = branchRootIdx.get(nb);

        // STRICT TRAP-ONLY RULE:
        // 1) Same false branch (nbBId === deadBId): pure decoy cycle, 0 impact on solution!
        // 2) Nearby false branch or same/earlier root (|nbRoot - deadRoot| <= 2 and nbBId > 0):
        //    connects two traps together without skipping forward along the solution path!
        const sameTrapBranch = (nbBId === deadBId);
        const nearbyTrapOnly = (nbBId > 0 && Math.abs(nbRoot - deadRoot) <= 2);
        if (!sameTrapBranch && !nearbyTrapOnly) continue;

        const cycleLen = shortestDist(dead, nb, 20);
        if (cycleLen >= 4) {
          wallOpts.push({ dir, nb, cycleLen, sameTrapBranch, nbDeg: getOpenDeg(nb) });
        }
      }

      if (wallOpts.length === 0) continue;
      wallOpts.sort((a, b) =>
        ((b.sameTrapBranch ? 10 : 0) - (a.sameTrapBranch ? 10 : 0)) +
        (b.cycleLen - a.cycleLen) +
        (a.nbDeg - b.nbDeg) * 2
      );

      for (let opt of wallOpts) {
        dead.removeWall(opt.dir);
        // If connecting two different false branches, verify optimal solution wasn't shortened
        if (!opt.sameTrapBranch) {
          const newSolDist = shortestDist(grid.startCell, grid.endCell, baseSolDist);
          if (newSolDist < minAllowedSolDist) {
            restoreWall(dead, opt.dir);
            continue;
          }
        }
        opened++;
        break;
      }
    }
  }

  // Controlled Deceptive Multi-Path Routes & Non-Obvious Inter-Branch Trap Cycles:
  // Activated when Trap Loops or Weave is enabled at Challenge > 55% on 10x10+ mazes.
  // 1) Adds 1..4 size-scaled alternate routes to the Goal whose length is strictly LONGER
  //    (1.12x..1.90x) than the true optimal path L — splitting early and rejoining late so
  //    they are never obvious, never create shortcuts, and reward careful step/Star-Hunt routing!
  // 2) On 14x14+ at Challenge >= 66%, also adds 1..3 non-obvious cross-branch figure-8 trap cycles
  //    that defeat wall-following without ever shortening the optimal solution.
  static applyDeceptiveMultiPaths(grid, rng, chal = 60, loops = false, weave = false) {
    if (!grid || !grid.startCell || !grid.endCell || grid.size < 10) return;

    const bfsFrom = (origin) => {
      const dist = new Map([[origin, 0]]);
      const parent = new Map([[origin, null]]);
      const q = [origin];
      let h = 0;
      while (h < q.length) {
        const c = q[h++];
        const d = dist.get(c);
        for (let [dir, n] of c.neighbors.entries()) {
          if (n && c.walls.get(dir) === false && !dist.has(n)) {
            dist.set(n, d + 1);
            parent.set(n, c);
            q.push(n);
          }
        }
      }
      return { dist, parent };
    };

    const fromStart = bfsFrom(grid.startCell);
    const fromGoal = bfsFrom(grid.endCell);
    const baseSolDist = fromStart.dist.get(grid.endCell);
    if (!baseSolDist || baseSolDist < 8) return;

    const solPath = [];
    const solIndex = new Map();
    let cur = grid.endCell;
    while (cur) {
      solPath.push(cur);
      cur = fromStart.parent.get(cur);
    }
    solPath.reverse();
    solPath.forEach((c, idx) => solIndex.set(c, idx));

    // Tag every cell with its branch ID & solution-path root index
    const branchId = new Map();
    const branchRootIdx = new Map();
    let nextBranchId = 1;
    for (let idx = 0; idx < solPath.length; idx++) {
      const sc = solPath[idx];
      branchId.set(sc, 0);
      branchRootIdx.set(sc, idx);
      for (let [dir, n] of sc.neighbors.entries()) {
        if (n && sc.walls.get(dir) === false && !solIndex.has(n) && !branchId.has(n)) {
          const bId = nextBranchId++;
          const bq = [n];
          let bh = 0;
          branchId.set(n, bId);
          branchRootIdx.set(n, idx);
          while (bh < bq.length) {
            const node = bq[bh++];
            for (let [dd, nn] of node.neighbors.entries()) {
              if (nn && node.walls.get(dd) === false && !branchId.has(nn)) {
                branchId.set(nn, bId);
                branchRootIdx.set(nn, idx);
                bq.push(nn);
              }
            }
          }
        }
      }
    }

    const restoreWall = (c, dir) => {
      c.walls.set(dir, true);
      const nb = c.neighbors.get(dir);
      if (!nb) return;
      for (let [opDir, opCell] of nb.neighbors.entries()) {
        if (opCell === c) {
          nb.walls.set(opDir, true);
          break;
        }
      }
    };

    const wouldCreate2x2 = (c, dir) => {
      if (grid.shape !== 'square' && grid.shape !== 'rectangle') return false;
      const nb = c.neighbors.get(dir);
      if (!nb) return false;
      const perpPairs = (dir === 'up' || dir === 'down') ? ['left', 'right'] : ['up', 'down'];
      for (let pDir of perpPairs) {
        const cSide = c.neighbors.get(pDir);
        const nbSide = nb.neighbors.get(pDir);
        if (!cSide || !nbSide) continue;
        if (c.walls.get(pDir) === false && nb.walls.get(pDir) === false) {
          for (let [d2, n2] of cSide.neighbors.entries()) {
            if (n2 === nbSide && cSide.walls.get(d2) === false) return true;
          }
        }
      }
      return false;
    };

    const shortestBetween = (a, b, limit = Infinity) => {
      if (a === b) return 0;
      const dist = new Map([[a, 0]]);
      const q = [a];
      let h = 0;
      while (h < q.length) {
        const curr = q[h++];
        const d = dist.get(curr);
        if (d >= limit) continue;
        for (let [dir, n] of curr.neighbors.entries()) {
          if (n && curr.walls.get(dir) === false && !dist.has(n)) {
            if (n === b) return d + 1;
            dist.set(n, d + 1);
            q.push(n);
          }
        }
      }
      return Infinity;
    };

    // Size-balanced extra goal-path budget:
    // 10-13: 1 | 14-21: 1-2 | 22-31: 2-3 | 32+: 3-4
    let maxExtraPaths = 1;
    if (grid.size >= 32) maxExtraPaths = chal >= 82 ? 4 : 3;
    else if (grid.size >= 22) maxExtraPaths = chal >= 78 ? 3 : 2;
    else if (grid.size >= 14) maxExtraPaths = chal >= 74 ? 2 : 1;

    const minRootSpan = Math.max(6, Math.round(baseSolDist * 0.28));
    const minAltLen = Math.ceil(baseSolDist * 1.12);
    const maxAltLen = Math.floor(baseSolDist * 1.90);
    const seenPairs = new Set();
    const candidates = [];

    for (let i = 0; i < grid.cells.length; i++) {
      const u = grid.cells[i];
      if (!u || u.isOver || u.isUnder || u === grid.startCell || u === grid.endCell) continue;
      const uS = fromStart.dist.get(u);
      const uG = fromGoal.dist.get(u);
      if (uS === undefined || uG === undefined || uS < 3 || uG < 3) continue;
      const uB = branchId.get(u);
      const uR = branchRootIdx.get(u);
      if (uB === undefined || uR === undefined) continue;

      for (let [dir, v] of u.neighbors.entries()) {
        if (!v || v.isOver || v.isUnder || u.walls.get(dir) === false) continue;
        if (v === grid.startCell || v === grid.endCell) continue;
        const pairKey = u.id < v.id ? `${u.id}|${v.id}` : `${v.id}|${u.id}`;
        if (seenPairs.has(pairKey)) continue;
        seenPairs.add(pairKey);

        const vS = fromStart.dist.get(v);
        const vG = fromGoal.dist.get(v);
        if (vS === undefined || vG === undefined || vS < 3 || vG < 3) continue;
        const vB = branchId.get(v);
        const vR = branchRootIdx.get(v);
        if (vB === undefined || vR === undefined || uB === vB) continue;
        if (wouldCreate2x2(u, dir)) continue;

        const rootSpan = Math.abs(uR - vR);
        const bestAlt = Math.min(uS + 1 + vG, vS + 1 + uG);
        if (rootSpan >= minRootSpan && bestAlt >= minAltLen && bestAlt <= maxAltLen) {
          // Prefer non-obvious links: both endpoints hidden inside false branches,
          // moderate overhead (~1.25x..1.55x ideal) so the decoy path feels genuinely plausible!
          const offSpineBonus = (uB > 0 ? 18 : 0) + (vB > 0 ? 18 : 0);
          const ratio = bestAlt / baseSolDist;
          const plausibility = 30 - Math.abs(ratio - 1.32) * 45;
          const spanBonus = Math.min(35, (rootSpan / baseSolDist) * 45);
          const weaveBonus = (weave && (u.bridgePartner || v.bridgePartner)) ? 12 : 0;
          const jitter = rng.nextFloat() * 8;
          candidates.push({
            u, v, dir,
            score: offSpineBonus + plausibility + spanBonus + weaveBonus + jitter
          });
        }
      }
    }

    candidates.sort((a, b) => b.score - a.score);

    const openedCells = [];
    let openedPaths = 0;
    const minSepHops = Math.max(5, Math.floor(grid.size * 0.45));

    for (let i = 0; i < candidates.length && openedPaths < maxExtraPaths; i++) {
      const cand = candidates[i];
      if (cand.u.walls.get(cand.dir) === false || wouldCreate2x2(cand.u, cand.dir)) continue;

      // Keep multiple decoy routes well-separated across different areas of the maze
      let tooClose = false;
      for (let k = 0; k < openedCells.length; k++) {
        if (shortestBetween(cand.u, openedCells[k], minSepHops) < minSepHops) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      cand.u.removeWall(cand.dir);
      // Bulletproof check: never shorten the true shortest path Start -> Goal!
      const verifiedDist = shortestBetween(grid.startCell, grid.endCell, baseSolDist);
      if (verifiedDist < baseSolDist) {
        restoreWall(cand.u, cand.dir);
        continue;
      }
      openedCells.push(cand.u);
      openedPaths++;
    }

    // Step B: Non-obvious inter-branch trap cycles ("non-Hamiltonian" figure-8 webs)
    // on larger high-challenge mazes (14x14+, Challenge >= 66%) to break wall-following!
    if (grid.size >= 14 && chal >= 66) {
      const maxTrapCross = grid.size >= 24 ? 3 : (grid.size >= 18 ? 2 : 1);
      const trapCandidates = [];
      const seenTrap = new Set();

      for (let i = 0; i < grid.cells.length; i++) {
        const u = grid.cells[i];
        if (!u || u.isOver || u.isUnder || u === grid.startCell || u === grid.endCell) continue;
        const uB = branchId.get(u);
        if (!uB || uB <= 0) continue; // Strictly inside false branches
        const uS = fromStart.dist.get(u);
        const uG = fromGoal.dist.get(u);
        if (uS === undefined || uG === undefined || uS < 3 || uG < 3) continue;

        for (let [dir, v] of u.neighbors.entries()) {
          if (!v || v.isOver || v.isUnder || u.walls.get(dir) === false) continue;
          const vB = branchId.get(v);
          if (!vB || vB <= 0 || vB === uB) continue;
          const pairKey = u.id < v.id ? `${u.id}|${v.id}` : `${v.id}|${u.id}`;
          if (seenTrap.has(pairKey)) continue;
          seenTrap.add(pairKey);
          if (wouldCreate2x2(u, dir)) continue;

          const vS = fromStart.dist.get(v);
          const vG = fromGoal.dist.get(v);
          if (vS === undefined || vG === undefined || vS < 3 || vG < 3) continue;
          const bestAlt = Math.min(uS + 1 + vG, vS + 1 + uG);
          if (bestAlt < Math.ceil(baseSolDist * 1.25)) continue;

          trapCandidates.push({ u, v, dir, r: rng.nextFloat() });
        }
      }

      trapCandidates.sort((a, b) => b.r - a.r);
      let trapOpened = 0;
      for (let i = 0; i < trapCandidates.length && trapOpened < maxTrapCross; i++) {
        const tc = trapCandidates[i];
        if (tc.u.walls.get(tc.dir) === false || wouldCreate2x2(tc.u, tc.dir)) continue;
        const cycleLen = shortestBetween(tc.u, tc.v, 10);
        if (cycleLen < 8) continue;

        tc.u.removeWall(tc.dir);
        const verifiedDist = shortestBetween(grid.startCell, grid.endCell, baseSolDist);
        if (verifiedDist < baseSolDist) {
          restoreWall(tc.u, tc.dir);
          continue;
        }
        trapOpened++;
      }
    }
  }

  static placeCollectibleItems(grid, itemCount, rng, ordered = false, challenge = 50) {
    if (!grid.startCell || !grid.endCell || itemCount <= 0) {
      grid.collectibleOrdered = Boolean(ordered);
      grid.totalCollectibles = 0;
      return;
    }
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
      if (c === grid.startCell || c === grid.endCell || c.isOver || c.isUnder) continue;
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
        const dVal = distMap.get(c);
        const d = dVal !== undefined ? dVal : 0;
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

    let finalOrder = chosen;
    if (ordered && chosen.length > 1) {
      // Order numbered stars: gentle nearest-next flow for Kids (<35%), strategic farthest-spread tour for Normal+ (>=35%)
      const remainingSet = new Set(chosen);
      const seq = [];
      const pickNearest = challenge < 35;
      let anchor = grid.startCell;
      while (remainingSet.size > 0) {
        const { distMap } = bfsFrom(anchor);
        let bestCell = null;
        let bestScore = pickNearest ? Infinity : -Infinity;
        for (const cand of remainingSet) {
          const d = distMap.has(cand) ? distMap.get(cand) : 0;
          if (pickNearest ? (d < bestScore) : (d > bestScore)) {
            bestScore = d;
            bestCell = cand;
          }
        }
        if (!bestCell) break;
        seq.push(bestCell);
        remainingSet.delete(bestCell);
        anchor = bestCell;
      }
      finalOrder = seq;
    }

    finalOrder.forEach((c, idx) => {
      c.hasItem = true;
      c.itemOrder = idx + 1;
      c.origHasItem = true;
      c.origItemOrder = idx + 1;
    });
    grid.collectibleOrdered = Boolean(ordered);
    grid.totalCollectibles = finalOrder.length;
  }
}
