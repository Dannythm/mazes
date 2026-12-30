import { Renderer2D } from './renderer2d.js?v=3.1.3';

// Abramowitz & Stegun 7.1.26 rational approximation for standard normal CDF Phi(z) (max error < 1.5e-7)
function normalCDF(z) {
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1.0 / (1.0 + 0.3275911 * x);
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const erf = 1.0 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);
  return 0.5 * (1.0 + sign * erf);
}

/**
 * Computes the exact optimal solution baseline for a newly generated maze
 * BEFORE any dynamic walls shift or the Cat & Mouse goal moves.
 */
export function analyzeMazeBaseline(grid) {
  if (!grid || !grid.startCell || !grid.endCell || !grid.cells || grid.cells.length === 0) {
    return {
      optimalSteps: 10,
      directSteps: 6,
      optimalTurns: 4,
      optimalForks: 2,
      optimalBridges: 0,
      selfCrossBridges: 0,
      totalCells: 16
    };
  }

  // Exact wall-ignoring grid distance (direct beeline) from startCell to endCell:
  // crucial for dynamic-wall modes (Sliding / Shifting / Slither) where players can walk
  // almost straight toward a visible goal as walls open in front of them!
  const directDist = new Map([[grid.startCell, 0]]);
  const dq = [grid.startCell];
  for (let i = 0; i < dq.length; i++) {
    const c = dq[i];
    if (c === grid.endCell) break;
    const d = directDist.get(c);
    for (const nb of c.neighbors.values()) {
      if (nb && !directDist.has(nb)) {
        directDist.set(nb, d + 1);
        dq.push(nb);
      }
    }
  }
  const endDirect = directDist.get(grid.endCell);
  const directSteps = Math.max(1, endDirect !== undefined ? endDirect : 1);

  const parent = new Map([[grid.startCell, null]]);
  const parentDir = new Map([[grid.startCell, null]]);
  const q = [grid.startCell];
  for (let i = 0; i < q.length; i++) {
    const c = q[i];
    if (c === grid.endCell) break;
    for (const [dir, nb] of c.neighbors.entries()) {
      if (nb && c.walls.get(dir) === false && !parent.has(nb)) {
        parent.set(nb, c);
        parentDir.set(nb, dir);
        q.push(nb);
      }
    }
  }

  const solPath = [];
  let cur = grid.endCell;
  if (parent.has(cur)) {
    while (cur) {
      solPath.push(cur);
      cur = parent.get(cur);
    }
    solPath.reverse();
  }

  const optimalSteps = Math.max(1, solPath.length - 1);
  let optimalTurns = 0;
  let optimalForks = 0;
  const solOver = new Set();
  const solUnder = new Set();

  for (let i = 0; i < solPath.length; i++) {
    const c = solPath[i];
    if (i >= 2 && parentDir.get(c) !== parentDir.get(solPath[i - 1])) {
      optimalTurns++;
    }
    let openDeg = 0;
    for (const [d, nb] of c.neighbors.entries()) {
      if (nb && c.walls.get(d) === false) openDeg++;
    }
    if ((i === 0 && openDeg >= 2) || (i > 0 && i < solPath.length - 1 && openDeg >= 3)) {
      optimalForks++;
    }
    if (c.isUnder && c.bridgeOver) {
      solUnder.add(c.bridgeOver);
    } else if (c.isOver) {
      const key = (c.bridgePartner && !c.isTriBridgePrimary) ? c.bridgePartner : c;
      solOver.add(key);
    }
  }

  let selfCrossBridges = 0;
  for (const ov of solUnder) {
    if (solOver.has(ov)) selfCrossBridges++;
  }

  let finalOptimalSteps = optimalSteps;
  let finalDirectSteps = directSteps;
  let finalTurns = optimalTurns;
  let finalForks = optimalForks;

  // Star Hunt (Pac-Man collectibles): compute exact multi-waypoint optimal tour
  // (exact sequence sum for 1->2->3 ordered mode, exact Held-Karp TSP DP for free Pac-Man mode!)
  const itemCells = grid.cells.filter(c => c.hasItem).sort((a, b) => (a.itemOrder || 0) - (b.itemOrder || 0));
  if (itemCells.length > 0) {
    const bfsDistFrom = (src, ignoreWalls = false) => {
      const dist = new Map([[src, 0]]);
      const bq = [src];
      for (let i = 0; i < bq.length; i++) {
        const u = bq[i];
        const d = dist.get(u);
        for (const [dir, nb] of u.neighbors.entries()) {
          if (nb && (ignoreWalls || u.walls.get(dir) === false) && !dist.has(nb)) {
            dist.set(nb, d + 1);
            bq.push(nb);
          }
        }
      }
      return dist;
    };

    const m = itemCells.length;
    const nodes = [grid.startCell, ...itemCells, grid.endCell];
    const openMat = [];
    const dirMat = [];
    for (let i = 0; i < nodes.length; i++) {
      const dm = bfsDistFrom(nodes[i], false);
      const gm = bfsDistFrom(nodes[i], true);
      openMat.push(nodes.map(dst => (dm.has(dst) ? dm.get(dst) : optimalSteps)));
      dirMat.push(nodes.map(dst => (gm.has(dst) ? gm.get(dst) : directSteps)));
    }

    const solveTour = (mat) => {
      if (grid.collectibleOrdered) {
        let sum = 0;
        for (let i = 0; i < nodes.length - 1; i++) sum += mat[i][i + 1];
        return Math.max(1, sum);
      }
      if (m <= 12) {
        const fullMask = (1 << m) - 1;
        const dp = new Int32Array((1 << m) * m);
        dp.fill(0x3fffffff);
        for (let i = 0; i < m; i++) {
          dp[(1 << i) * m + i] = mat[0][i + 1];
        }
        for (let mask = 1; mask <= fullMask; mask++) {
          for (let last = 0; last < m; last++) {
            const curCost = dp[mask * m + last];
            if (curCost >= 0x3fffffff) continue;
            for (let nxt = 0; nxt < m; nxt++) {
              if (mask & (1 << nxt)) continue;
              const nMask = mask | (1 << nxt);
              const nCost = curCost + mat[last + 1][nxt + 1];
              if (nCost < dp[nMask * m + nxt]) {
                dp[nMask * m + nxt] = nCost;
              }
            }
          }
        }
        let best = 0x3fffffff;
        for (let last = 0; last < m; last++) {
          const total = dp[fullMask * m + last] + mat[last + 1][m + 1];
          if (total < best) best = total;
        }
        return Math.max(1, best < 0x3fffffff ? best : optimalSteps);
      }
      // Greedy nearest-neighbor fallback for very large counts
      const used = new Set();
      let curIdx = 0;
      let sum = 0;
      while (used.size < m) {
        let bestIdx = -1;
        let bestD = Infinity;
        for (let i = 1; i <= m; i++) {
          if (!used.has(i) && mat[curIdx][i] < bestD) {
            bestD = mat[curIdx][i];
            bestIdx = i;
          }
        }
        if (bestIdx === -1) break;
        used.add(bestIdx);
        sum += bestD;
        curIdx = bestIdx;
      }
      sum += mat[curIdx][m + 1];
      return Math.max(1, sum);
    };

    const tourOpen = solveTour(openMat);
    const tourDirect = solveTour(dirMat);
    const ratio = tourOpen / Math.max(1, optimalSteps);
    finalOptimalSteps = tourOpen;
    finalDirectSteps = tourDirect;
    finalTurns = Math.round(optimalTurns * ratio);
    finalForks = Math.round(optimalForks * ratio);
  }

  return {
    optimalSteps: finalOptimalSteps,
    directSteps: finalDirectSteps,
    optimalTurns: finalTurns,
    optimalForks: finalForks,
    optimalBridges: solOver.size + solUnder.size,
    selfCrossBridges,
    collectibleCount: itemCells.length,
    totalCells: grid.cells.length
  };
}

/**
 * Evaluates a completed Custom Maze run against an ideal + median human benchmark
 * calibrated for maze size, shape, Challenge slider, and all 10 gameplay modifiers.
 *
 * Star Thresholds (based on combined Steps + Time percentile):
 * - 3 Stars: percentile >= 90
 * - 2 Stars: 50 <= percentile < 90
 * - 1 Star:  20 <= percentile < 50
 * - 0 Stars: percentile < 20
 */
export function evaluateCustomScore({
  baseline,
  config,
  moves,
  timeSec,
  resets = 0,
  mouseEscapeSteps = 0,
  snakeRespawns = 0,
  minStars = 0,
  threeStarPct = 90
}) {
  const base = baseline || {
    optimalSteps: 12,
    optimalTurns: 4,
    optimalForks: 2,
    optimalBridges: 0,
    selfCrossBridges: 0,
    totalCells: 64
  };
  const cfg = config || {};
  const chal = typeof cfg.challenge === 'number' ? Math.min(100, Math.max(0, cfg.challenge)) : 50;
  const chalNorm = chal / 100;
  const chalExp = Math.pow(chalNorm, 1.5);

  const shape = cfg.shape || 'square';
  const mesh = cfg.mesh || 'auto';
  const effMesh = (mesh === 'radial')
    ? (shape === 'circle' ? 'polar_circle' : (shape === 'star' ? 'polar_star' : 'polar_hex'))
    : ((mesh && mesh !== 'auto')
      ? mesh
      : (shape === 'circle' ? 'polar_circle' : (shape === 'star' ? 'polar_star' : (shape === 'hexagon' ? 'hexagon' : (shape === 'triangle' ? 'triangle' : 'square')))));

  // --- 1. IDEAL & MEDIAN STEPS ---
  // Dynamic wall modes (Sliding, Shifting, Slither):
  // At Kids (<40%), walls shift freely and can open shortcuts; at High Challenge (>=50%),
  // anti-camping shielding, adversarial rerouting, and sparse Sliding gates keep paths deep!
  const directSteps = Math.max(1, base.directSteps || Math.round(Math.sqrt(base.totalCells) * 0.7));
  const dynCount = (cfg.sliding ? 1 : 0) + (cfg.shifting ? 1 : 0) + (cfg.slitherWalls ? 1 : 0);
  const advStrength = Math.min(1, Math.max(0, (chal - 35) / 65));

  let effectiveOptimalSteps = base.optimalSteps;
  let treeComplexityScale = 1.0;

  if (dynCount > 0) {
    // At low challenge (advStrength ~0), shortcuts dominate; at high challenge (advStrength ~1),
    // adversarial shielding + sparse gates preserve 65%..85% of the full labyrinth depth!
    const baseKeep = cfg.sliding ? (0.35 + 0.45 * advStrength) : (0.40 + 0.48 * advStrength);
    const comboDiscount = dynCount >= 2 ? 0.85 : 1.0;
    const keep = Math.min(0.95, baseKeep * comboDiscount + (cfg.fog ? 0.15 : 0));
    effectiveOptimalSteps = Math.round(directSteps * 1.25 + Math.max(0, base.optimalSteps - directSteps) * keep);
    treeComplexityScale = Math.min(1.0, keep + 0.12);
  }
  effectiveOptimalSteps = Math.max(1, Math.min(base.optimalSteps, effectiveOptimalSteps));

  // Modifiers that genuinely force extra exploration or evasion steps even for an ideal player
  let idealStepMult = 1.0;
  if (cfg.fog) {
    idealStepMult *= (cfg.fogTrace === 'none' ? 1.35 : (cfg.fogTrace === 'ghost' ? 1.22 : 1.14));
  }
  if (cfg.invisible) {
    const invM = cfg.invisibleMode || 'reveal';
    const invT = cfg.invisibleTrace || 'full';
    const traceMult = invT === 'none' ? 1.18 : (invT === 'ghost' ? 1.09 : 1.0);
    idealStepMult *= (invM === 'pure' ? 1.58 : (invM === 'pulse' ? 1.35 : 1.18)) * traceMult;
  }
  if (cfg.snake) idealStepMult *= (chal > 85 ? 1.12 : 1.06);
  if (cfg.weave && dynCount === 0) idealStepMult *= 1.03;
  if (cfg.turnstiles && !cfg.sliding) idealStepMult *= (1.06 + 0.05 * chalNorm);

  // Pure Fog search overhead on larger boards (finding the unseen goal takes scanning)
  const fogSearchBonus = cfg.fog
    ? Math.round(Math.sqrt(base.totalCells) * (cfg.fogTrace === 'none' ? 0.90 : (cfg.fogTrace === 'ghost' ? 0.45 : 0.20)))
    : 0;
  const invSearchBonus = cfg.invisible
    ? Math.round(Math.sqrt(base.totalCells) * (
        (cfg.invisibleMode === 'pure' ? 1.15 : (cfg.invisibleMode === 'pulse' ? 0.65 : 0.30)) +
        (cfg.invisibleTrace === 'none' ? 0.45 : (cfg.invisibleTrace === 'ghost' ? 0.22 : 0))
      ))
    : 0;

  // Cat & Mouse: bounded credit for steps the mouse genuinely fled during the chase
  const cappedMouseSteps = cfg.catMouse
    ? Math.min(mouseEscapeSteps, Math.round(effectiveOptimalSteps * 1.3 + 10))
    : 0;

  const idealSteps = Math.max(
    1,
    Math.round(effectiveOptimalSteps * idealStepMult + fogSearchBonus + invSearchBonus + cappedMouseSteps * 0.50)
  );

  // Realistic 50th-percentile (median) step ratio over ideal, with diminishing returns when stacked
  let extraStepSpread = 0.30 * chalNorm * Math.max(0.45, treeComplexityScale);
  if (cfg.loops && dynCount === 0) extraStepSpread += 0.20;
  if (cfg.weave && dynCount === 0) extraStepSpread += 0.14 + Math.min(0.16, base.selfCrossBridges * 0.035);
  if (cfg.fog) {
    extraStepSpread += (cfg.fogTrace === 'none' ? 0.48 : (cfg.fogTrace === 'ghost' ? 0.30 : 0.18));
  }
  if (cfg.invisible) {
    const invM = cfg.invisibleMode || 'reveal';
    const invT = cfg.invisibleTrace || 'full';
    extraStepSpread += (invM === 'pure' ? 0.55 : (invM === 'pulse' ? 0.36 : 0.20)) + (invT === 'none' ? 0.22 : (invT === 'ghost' ? 0.10 : 0));
  }
  if (dynCount >= 1) extraStepSpread += 0.18;
  if (cfg.catMouse) extraStepSpread += 0.16;
  if (cfg.snake) extraStepSpread += 0.12;
  if (cfg.rotating) extraStepSpread += 0.08;
  if (cfg.paintSwirl) extraStepSpread += 0.06;
  if (cfg.turnstiles && !cfg.sliding) extraStepSpread += 0.20;
  if (cfg.collectibles) extraStepSpread += (cfg.collectibleOrder === 'ordered' ? 0.14 : 0.10);

  const medianStepRatio = 1.30 + Math.min(1.10, extraStepSpread * 0.88);
  const medianSteps = Math.max(idealSteps + 2, idealSteps * medianStepRatio);

  // --- 2. IDEAL & MEDIAN TIME (seconds) ---
  // Calibrated to real drag/swipe/arrow speed; dynamic-wall modes scale turns/forks down
  // and add only a realistic wall-wait allowance rather than inflating time across the whole static tree!
  let secPerStep = 0.15;
  if (effMesh === 'hexagon' || effMesh === 'polar_circle' || effMesh === 'polar_hex') secPerStep = 0.175;
  else if (effMesh === 'triangle' || effMesh === 'polar_star') secPerStep = 0.19;

  const readBaseSec = 0.9 + 0.045 * Math.sqrt(base.totalCells) * (0.55 + 0.45 * chalNorm) * (dynCount >= 2 && !cfg.fog ? 0.65 : 1.0);
  const effectiveTurns = base.optimalTurns * treeComplexityScale;
  const effectiveForks = base.optimalForks * treeComplexityScale;
  const effectiveBridges = base.optimalBridges * treeComplexityScale;

  // Brief wall-opening wait budget for dynamic wall modes (smaller when 2 dynamic modes stack!)
  const wallWaitSec = dynCount >= 2
    ? (directSteps * 0.06)
    : (dynCount === 1 ? (directSteps * 0.11) : 0);

  const rawIdealSec =
    readBaseSec +
    idealSteps * secPerStep +
    wallWaitSec +
    effectiveTurns * 0.035 +
    effectiveForks * (0.12 + 0.14 * chalNorm) +
    effectiveBridges * 0.22 +
    base.selfCrossBridges * 0.16 * treeComplexityScale;

  // Extra per-step cognitive hesitation ONLY (additive, capped at +55%)
  let extraTimeLoad = 0;
  if (cfg.loops && dynCount === 0) extraTimeLoad += 0.06;
  if (cfg.weave && dynCount === 0) extraTimeLoad += 0.10;
  if (cfg.fog) {
    extraTimeLoad += (cfg.fogTrace === 'none' ? 0.22 : (cfg.fogTrace === 'ghost' ? 0.12 : 0.06));
  }
  if (cfg.invisible) {
    const invM = cfg.invisibleMode || 'reveal';
    const invT = cfg.invisibleTrace || 'full';
    extraTimeLoad += (invM === 'pure' ? 0.34 : (invM === 'pulse' ? 0.22 : 0.12)) + (invT === 'none' ? 0.12 : (invT === 'ghost' ? 0.06 : 0));
  }
  if (cfg.catMouse) extraTimeLoad += 0.10;
  if (cfg.snake) extraTimeLoad += (chal > 85 ? 0.12 : 0.08);
  if (cfg.rotating) extraTimeLoad += (0.12 + 0.10 * chalExp);
  if (cfg.paintSwirl) extraTimeLoad += (0.06 + 0.08 * chalExp);
  if (cfg.turnstiles && !cfg.sliding) extraTimeLoad += (0.12 + 0.08 * chalExp);
  if (cfg.collectibles) extraTimeLoad += (cfg.collectibleOrder === 'ordered' ? 0.08 : 0.05);

  const timeModMult = 1.0 + Math.min(0.55, extraTimeLoad * 0.85);
  const idealTimeSec = Math.max(1.5, rawIdealSec * timeModMult);

  let extraTimeSpread = 0.34 * chalNorm;
  if (cfg.fog) extraTimeSpread += (cfg.fogTrace === 'none' ? 0.30 : 0.14);
  if (cfg.invisible) extraTimeSpread += (cfg.invisibleMode === 'pure' ? 0.38 : (cfg.invisibleMode === 'pulse' ? 0.24 : 0.14));
  if (cfg.loops && dynCount === 0) extraTimeSpread += 0.14;
  if (cfg.weave && dynCount === 0) extraTimeSpread += 0.12;
  if (dynCount >= 1) extraTimeSpread += 0.16;
  if (cfg.turnstiles && !cfg.sliding) extraTimeSpread += 0.14;
  if (cfg.catMouse || cfg.snake) extraTimeSpread += 0.12;

  const medianTimeRatio = 1.68 + Math.min(0.95, extraTimeSpread * 0.85);
  const medianTimeSec = idealTimeSec * medianTimeRatio;

  // --- 3. LOG-NORMAL PERCENTILE CALCULATION ---
  // Calibrated so actual === ideal -> z = +1.55 (~94th pct, 3 stars) and actual === median -> z = 0 (50th pct, 2 stars)
  const safeMoves = Math.max(1, moves);
  const safeTime = Math.max(0.2, timeSec);

  const sigmaSteps = Math.max(0.18, Math.log(medianSteps / idealSteps) / 1.55);
  const sigmaTime = Math.max(0.24, Math.log(medianTimeSec / idealTimeSec) / 1.55);

  const zSteps = Math.log(medianSteps / safeMoves) / sigmaSteps;
  const zTime = Math.log(medianTimeSec / safeTime) / sigmaTime;

  // Small fairness penalty for mid-maze Reset Path or Kids-Snake respawns
  const penaltyZ = resets * 0.22 + snakeRespawns * 0.16;
  const zCombined = (0.50 * zSteps + 0.50 * zTime) - penaltyZ;

  const toPct = (z) => Math.max(1, Math.min(99, Math.round(normalCDF(z) * 100)));
  const stepsPercentile = toPct(zSteps);
  const timePercentile = toPct(zTime);
  const percentile = Math.max(0, Math.min(99, Math.round(normalCDF(zCombined) * 100)));

  // Calibrated star thresholds (Custom Mode: 90/50/20/0; Story Mode passes minStars=1 & forgiving threeStarPct in early worlds!)
  const star3Cutoff = Math.max(70, Math.min(95, threeStarPct || 90));
  let stars = Math.max(0, minStars || 0);
  let rankLabel = stars >= 1 ? 'Level Cleared!' : 'Keep Practicing!';
  let banner = stars >= 1 ? '✨ MAZE SOLVED! ✨' : '🧩 MAZE COMPLETED!';
  if (percentile >= star3Cutoff) {
    stars = 3;
    rankLabel = 'Master Explorer!';
    banner = '🏆 MASTER SOLVE! 🏆';
  } else if (percentile >= 50) {
    stars = Math.max(2, stars);
    rankLabel = 'Great Job!';
    banner = '🎉 MAZE SOLVED! 🎉';
  } else if (percentile >= 20) {
    stars = Math.max(1, stars);
    rankLabel = 'Good Effort!';
    banner = '✨ MAZE SOLVED! ✨';
  }

  const diffInfo = Renderer2D.calcDifficulty(
    cfg.size || 8,
    shape,
    4,
    50,
    chal,
    Boolean(cfg.loops),
    Boolean(cfg.fog),
    cfg.fogTrace || 'none',
    Boolean(cfg.shifting),
    Boolean(cfg.catMouse),
    Boolean(cfg.sliding),
    Boolean(cfg.rotating),
    Boolean(cfg.snake),
    Boolean(cfg.paintSwirl),
    Boolean(cfg.slitherWalls),
    Boolean(cfg.weave),
    Boolean(cfg.turnstiles),
    Boolean(cfg.collectibles),
    cfg.collectibleOrder || 'free',
    cfg.collectibleCount || (base.collectibleCount || 0),
    Boolean(cfg.invisible),
    cfg.invisibleMode || 'reveal',
    cfg.invisibleTrace || 'full'
  );

  return {
    stars,
    percentile,
    stepsPercentile,
    timePercentile,
    idealSteps,
    idealTimeSec: Number(idealTimeSec.toFixed(1)),
    medianSteps: Math.round(medianSteps),
    medianTimeSec: Number(medianTimeSec.toFixed(1)),
    optimalSteps: base.optimalSteps,
    rankLabel,
    banner,
    difficultyScore: diffInfo.score,
    difficultyLabel: diffInfo.label
  };
}
