// Multi-Geometric Grid Topology Engine with Symmetrical Wall Removal & 1:1 Polar Circle Grid
export class Cell {
  constructor(id, row, col, type = 'square') {
    this.id = id;
    this.row = row;
    this.col = col;
    this.type = type;
    this.neighbors = new Map(); // dir string -> Cell
    this.walls = new Map();     // dir string -> boolean (true = wall exists)
    this.visited = false;
    this.hasItem = false;
    this.itemType = 'star';
  }

  addNeighbor(dir, cell, oppositeDir) {
    if (!cell) return;
    this.neighbors.set(dir, cell);
    this.walls.set(dir, true);

    if (oppositeDir) {
      cell.neighbors.set(oppositeDir, this);
      cell.walls.set(oppositeDir, true);
    }
  }

  removeWall(dir) {
    this.walls.set(dir, false);
    const neighbor = this.neighbors.get(dir);
    if (!neighbor) return;

    for (let [opDir, opCell] of neighbor.neighbors.entries()) {
      if (opCell === this) {
        neighbor.walls.set(opDir, false);
        break;
      }
    }
  }
}

export class Grid {
  constructor(shape = 'square', size = 8) {
    this.shape = shape;
    this.size = size;
    this.rows = size;
    this.cols = size;
    this.cells = [];
    this.startCell = null;
    this.endCell = null;

    this.init();
  }

  init() {
    switch (this.shape) {
      case 'square':
        this.buildSquareGrid();
        break;
      case 'rectangle':
        this.buildRectangleGrid();
        break;
      case 'hexagon':
        this.buildTrueHexagonGrid();
        break;
      case 'triangle':
        this.buildTrueTriangleGrid();
        break;
      case 'circle':
        this.buildCircularGrid();
        break;
      case 'star':
        this.buildStarGrid();
        break;
      default:
        this.buildSquareGrid();
    }
  }

  // --- 100% SYMMETRIC 1:1 SQUARE GRID ---
  buildSquareGrid() {
    this.cells = [];
    this.rows = this.size;
    this.cols = this.size;
    const grid2D = [];

    for (let r = 0; r < this.rows; r++) {
      grid2D[r] = [];
      for (let c = 0; c < this.cols; c++) {
        const cell = new Cell(`cell_${r}_${c}`, r, c, 'square');
        grid2D[r][c] = cell;
        this.cells.push(cell);
      }
    }

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const cell = grid2D[r][c];
        if (r > 0) cell.addNeighbor('up', grid2D[r - 1][c], 'down');
        if (c < this.cols - 1) cell.addNeighbor('right', grid2D[r][c + 1], 'left');
      }
    }

    this.startCell = grid2D[0][0];
    this.endCell = grid2D[this.rows - 1][this.cols - 1];
  }

  // --- 100% SYMMETRIC 1:1 RECTANGLE GRID ---
  buildRectangleGrid() {
    this.cells = [];
    let rCount = this.size;
    let cCount = Math.floor(this.size * 1.5);
    
    if (typeof window !== 'undefined' && window.innerWidth < window.innerHeight) {
      rCount = Math.floor(this.size * 1.5);
      cCount = this.size;
    }

    this.rows = rCount;
    this.cols = cCount;
    const grid2D = [];

    for (let r = 0; r < this.rows; r++) {
      grid2D[r] = [];
      for (let c = 0; c < this.cols; c++) {
        const cell = new Cell(`rect_${r}_${c}`, r, c, 'rectangle');
        grid2D[r][c] = cell;
        this.cells.push(cell);
      }
    }

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const cell = grid2D[r][c];
        if (r > 0) cell.addNeighbor('up', grid2D[r - 1][c], 'down');
        if (c < this.cols - 1) cell.addNeighbor('right', grid2D[r][c + 1], 'left');
      }
    }

    this.startCell = grid2D[0][0];
    this.endCell = grid2D[this.rows - 1][this.cols - 1];
  }

  // --- 100% SYMMETRIC 1:1 CIRCULAR POLAR GRID ---
  buildCircularGrid() {
    this.cells = [];
    const rings = Math.max(3, Math.floor(this.size / 2));
    this.rings = rings;
    const ringCells = [];

    // Ring 0: Center Cell
    const centerCell = new Cell(`c_0_0`, 0, 0, 'circle');
    centerCell.numSectors = 1;
    ringCells[0] = [centerCell];
    this.cells.push(centerCell);

    // Rings 1 to rings-1:
    for (let r = 1; r < rings; r++) {
      const sectorCounts = [1, 6, 12, 12, 24, 24, 24, 24, 24];
      const numSectors = sectorCounts[Math.min(r, sectorCounts.length - 1)];
      ringCells[r] = [];

      for (let s = 0; s < numSectors; s++) {
        const cell = new Cell(`c_${r}_${s}`, r, s, 'circle');
        cell.numSectors = numSectors;
        ringCells[r].push(cell);
        this.cells.push(cell);
      }
    }

    // Connect neighbors across polar concentric rings:
    for (let r = 1; r < rings; r++) {
      const currentRing = ringCells[r];
      const nSectors = currentRing.length;
      const innerRing = ringCells[r - 1];
      const innerNSectors = innerRing.length;
      const ratio = nSectors / innerNSectors;

      for (let s = 0; s < nSectors; s++) {
        const cell = currentRing[s];
        const nextSector = (s + 1) % nSectors;

        // Clockwise & Counter-Clockwise
        cell.addNeighbor('cw', currentRing[nextSector], 'ccw');

        // Inward neighbor (towards center)
        const innerIdx = (r === 1) ? 0 : Math.floor(s / ratio);
        const innerCell = innerRing[innerIdx];
        if (!innerCell.outerCells) innerCell.outerCells = [];
        const outIdx = innerCell.outerCells.length;
        innerCell.outerCells.push(cell);

        cell.addNeighbor('in', innerCell, `out_${outIdx}`);
      }
    }

    this.startCell = centerCell;
    const lastRing = ringCells[rings - 1];
    this.endCell = lastRing[Math.floor(lastRing.length / 2)];
  }

  // --- 100% SYMMETRIC 5-POINT STAR CONCENTRIC POLAR GRID (TIP-CENTERED) ---
  buildStarGrid() {
    this.cells = [];
    const rings = Math.max(3, Math.round(this.size * 0.3) + 2);
    this.rings = rings;
    const ringCells = [];

    // Ring 0: Center Star Hub
    const centerCell = new Cell(`c_0_0`, 0, 0, 'star');
    centerCell.numSectors = 1;
    ringCells[0] = [centerCell];
    this.cells.push(centerCell);

    // Tip-centered 5 -> 15 -> 30 sector progression:
    // Ring 1 (5) places one sector in each star arm; Rings 2-6 (15) give 3 sectors
    // per arm with the middle sector centered cleanly on every star tip (no tip-splitting walls).
    const sectorCounts = [1, 5, 15, 15, 15, 15, 15, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30];
    for (let r = 1; r < rings; r++) {
      const numSectors = sectorCounts[Math.min(r, sectorCounts.length - 1)];
      ringCells[r] = [];

      for (let s = 0; s < numSectors; s++) {
        const cell = new Cell(`c_${r}_${s}`, r, s, 'star');
        cell.numSectors = numSectors;
        ringCells[r].push(cell);
        this.cells.push(cell);
      }
    }

    // Connect neighbors across polar concentric rings:
    for (let r = 1; r < rings; r++) {
      const currentRing = ringCells[r];
      const nSectors = currentRing.length;
      const innerRing = ringCells[r - 1];
      const innerNSectors = innerRing.length;
      const ratio = nSectors / innerNSectors;

      for (let s = 0; s < nSectors; s++) {
        const cell = currentRing[s];
        const nextSector = (s + 1) % nSectors;

        // Clockwise & Counter-Clockwise
        cell.addNeighbor('cw', currentRing[nextSector], 'ccw');

        // Inward neighbor (towards center)
        const innerIdx = (r === 1) ? 0 : Math.floor(s / ratio);
        const innerCell = innerRing[innerIdx];
        if (!innerCell.outerCells) innerCell.outerCells = [];
        const outIdx = innerCell.outerCells.length;
        innerCell.outerCells.push(cell);

        cell.addNeighbor('in', innerCell, `out_${outIdx}`);
      }
    }

    this.startCell = centerCell;
    const lastRing = ringCells[rings - 1];
    this.endCell = lastRing[Math.floor(lastRing.length / 2)];
  }

  // --- 5-POINT STAR TRIANGULAR MESH GRID ---
  buildStarTriangularGrid() {
    this.cells = [];
    const numRows = Math.max(6, Math.floor(this.size * 0.9));
    this.rows = numRows;
    this.cols = Math.floor(numRows * 1.5);
    const grid2D = [];

    for (let r = 0; r < this.rows; r++) {
      grid2D[r] = [];
      for (let c = 0; c < this.cols; c++) {
        const isUpright = (r + c) % 2 === 0;
        const cell = new Cell(`star_tri_${r}_${c}`, r, c, 'star');
        cell.isUpright = isUpright;
        grid2D[r][c] = cell;
        this.cells.push(cell);
      }
    }

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const cell = grid2D[r][c];
        if (c < this.cols - 1) {
          cell.addNeighbor('right', grid2D[r][c + 1], 'left');
        }
        if (cell.isUpright && r < this.rows - 1) {
          cell.addNeighbor('down', grid2D[r + 1][c], 'up');
        }
      }
    }

    this.startCell = grid2D[0][0];
    this.endCell = grid2D[this.rows - 1][this.cols - 1];
  }

  buildTrueTriangleGrid() {
    this.cells = [];
    const numRows = Math.max(4, Math.floor(this.size * 0.9));
    this.rows = numRows;
    const grid2D = [];

    for (let r = 0; r < numRows; r++) {
      grid2D[r] = [];
      const numColsInRow = 2 * r + 1;
      for (let c = 0; c < numColsInRow; c++) {
        const isUpright = c % 2 === 0;
        const cell = new Cell(`tri_${r}_${c}`, r, c, 'triangle');
        cell.isUpright = isUpright;
        grid2D[r][c] = cell;
        this.cells.push(cell);
      }
    }

    for (let r = 0; r < numRows; r++) {
      const numCols = grid2D[r].length;
      for (let c = 0; c < numCols; c++) {
        const cell = grid2D[r][c];
        if (c < numCols - 1) {
          cell.addNeighbor('right', grid2D[r][c + 1], 'left');
        }
        if (cell.isUpright && r < numRows - 1) {
          cell.addNeighbor('down', grid2D[r + 1][c + 1], 'up');
        }
      }
    }

    this.startCell = grid2D[0][0];
    const lastRow = grid2D[numRows - 1];
    this.endCell = lastRow[lastRow.length - 1];
  }

  buildTrueHexagonGrid() {
    this.cells = [];
    const radius = Math.max(2, Math.floor(this.size / 3));
    this.hexRadius = radius;
    const cellMap = new Map();

    for (let q = -radius; q <= radius; q++) {
      const r1 = Math.max(-radius, -q - radius);
      const r2 = Math.min(radius, -q + radius);
      for (let r = r1; r <= r2; r++) {
        const cell = new Cell(`hex_${q}_${r}`, q, r, 'hexagon');
        cell.q = q;
        cell.r = r;
        cellMap.set(`${q},${r}`, cell);
        this.cells.push(cell);
      }
    }

    const dirs = [
      { name: 'right', op: 'left', dq: 1, dr: 0 },
      { name: 'down-right', op: 'up-left', dq: 0, dr: 1 },
      { name: 'down-left', op: 'up-right', dq: -1, dr: 1 },
      { name: 'left', op: 'right', dq: -1, dr: 0 },
      { name: 'up-left', op: 'down-right', dq: 0, dr: -1 },
      { name: 'up-right', op: 'down-left', dq: 1, dr: -1 }
    ];

    this.cells.forEach(cell => {
      dirs.forEach(d => {
        const nKey = `${cell.q + d.dq},${cell.r + d.dr}`;
        const neighbor = cellMap.get(nKey);
        if (neighbor && !cell.neighbors.has(d.name)) {
          cell.addNeighbor(d.name, neighbor, d.op);
        }
      });
    });

    this.startCell = cellMap.get(`0,${-radius}`) || this.cells[0];
    this.endCell = cellMap.get(`0,${radius}`) || this.cells[this.cells.length - 1];
  }

  randomizeStartAndGoal(rng, challenge = 50) {
    if (!this.cells || this.cells.length < 2) return;

    // Accept both numeric slider (0..100) and legacy string presets
    const normalizeChallenge = (val) => {
      if (typeof val === 'number' && !Number.isNaN(val)) {
        return Math.min(100, Math.max(0, val));
      }
      const map = { easy: 15, normal: 50, hard: 78, tricky: 95 };
      return map[val] ?? 50;
    };

    const chal = normalizeChallenge(challenge);
    const x = chal / 100;
    const exp = Math.pow(x, 1.85); // Exponential difficulty curve: gentle for kids, fierce at top end

    const randFloat = () => (rng && typeof rng.nextFloat === 'function' ? rng.nextFloat() : Math.random());
    const pickRandom = (arr) => arr[Math.floor(randFloat() * arr.length)];

    // O(N) BFS returning distances, decision-fork counts along each path, and farthest cell
    const bfsMetrics = (startNode) => {
      const distMap = new Map();
      const forkMap = new Map();
      const queue = [startNode];
      let head = 0;

      distMap.set(startNode, 0);
      forkMap.set(startNode, 0);

      let maxDist = -1;
      let farthestCell = startNode;

      while (head < queue.length) {
        const curr = queue[head++];
        const d = distMap.get(curr);
        const f = forkMap.get(curr);

        if (d > maxDist) {
          maxDist = d;
          farthestCell = curr;
        }

        let openCount = 0;
        for (let [dir, neighbor] of curr.neighbors.entries()) {
          if (neighbor && curr.walls.get(dir) === false) {
            openCount++;
          }
        }
        const isFork = (curr === startNode ? openCount >= 2 : openCount >= 3) ? 1 : 0;

        for (let [dir, neighbor] of curr.neighbors.entries()) {
          if (neighbor && curr.walls.get(dir) === false && !distMap.has(neighbor)) {
            distMap.set(neighbor, d + 1);
            forkMap.set(neighbor, f + isFork);
            queue.push(neighbor);
          }
        }
      }

      return { distMap, forkMap, farthestCell, maxDist };
    };

    // 1. Find the maze's true diameter (u <-> v, length D) in 2 BFS passes
    const pass1 = bfsMetrics(this.cells[0]);
    const u = pass1.farthestCell;
    const fromU = bfsMetrics(u);
    const v = fromU.farthestCell;
    const diameter = fromU.maxDist;

    if (diameter <= 0) return;

    // 2. Compute exact eccentricity of every cell: ecc(c) = max(dist(c, u), dist(c, v))
    const fromV = bfsMetrics(v);

    // True exponential distance curve:
    // 0..30% (Kids): 22%..31% of diameter (short, clear paths)
    // 50% (Normal): 43%..67% of diameter
    // 75% (Hard): 66%..90% of diameter
    // 90..100% (Nightmare): 82%..100% of diameter (long, winding full-board span)
    const minRatio = 0.22 + 0.72 * Math.pow(x, 1.75);
    const maxRatio = chal < 75 ? Math.min(1.0, minRatio + 0.22) : 1.0;

    const minDist = Math.max(Math.min(diameter, 3), Math.floor(diameter * minRatio));
    const maxDist = maxRatio < 1.0
      ? Math.max(minDist + 2, Math.floor(diameter * maxRatio))
      : Infinity;

    const startCandidates = [];
    for (let i = 0; i < this.cells.length; i++) {
      const c = this.cells[i];
      const dU = fromU.distMap.get(c);
      const dV = fromV.distMap.get(c);
      if (dU === undefined || dV === undefined) continue;
      if (Math.max(dU, dV) >= minDist) {
        startCandidates.push(c);
      }
    }

    if (startCandidates.length === 0) {
      this.startCell = u;
      this.endCell = v;
      return;
    }

    // At high challenge (>=75), test several high-eccentricity starts and pick the most deceptive pair
    const startTrials = chal >= 85 ? 5 : (chal >= 70 ? 3 : 1);
    const preferLowForks = chal < 32;
    const forkRatio = Math.min(0.92, 0.35 + 0.57 * exp);
    const useGoalTraps = chal >= 60;

    let bestPair = null;
    let bestPairScore = -Infinity;

    for (let trial = 0; trial < startTrials; trial++) {
      const candidateStart = (trial === 0 && chal >= 90)
        ? (randFloat() < 0.5 ? u : v)
        : pickRandom(startCandidates);

      const fromStart = bfsMetrics(candidateStart);
      let goalCandidates = [];
      let maxForks = 0;
      let minForksSeen = Infinity;

      for (let [cell, dist] of fromStart.distMap.entries()) {
        if (cell !== candidateStart && dist >= minDist && dist <= maxDist) {
          const forks = fromStart.forkMap.get(cell) || 0;
          if (forks > maxForks) maxForks = forks;
          if (forks < minForksSeen) minForksSeen = forks;
          goalCandidates.push({ cell, dist, forks });
        }
      }

      if (goalCandidates.length === 0) {
        for (let [cell, dist] of fromStart.distMap.entries()) {
          if (cell !== candidateStart && dist >= minDist) {
            const forks = fromStart.forkMap.get(cell) || 0;
            if (forks > maxForks) maxForks = forks;
            if (forks < minForksSeen) minForksSeen = forks;
            goalCandidates.push({ cell, dist, forks });
          }
        }
      }

      if (goalCandidates.length === 0) continue;

      let pool;
      if (preferLowForks) {
        const ceiling = minForksSeen + Math.ceil((maxForks - minForksSeen) * (0.25 + x));
        pool = goalCandidates.filter(g => g.forks <= ceiling);
      } else {
        const minForks = Math.floor(maxForks * forkRatio);
        pool = goalCandidates.filter(g => g.forks >= minForks);
      }
      if (pool.length === 0) pool = goalCandidates;

      let pickedGoal;
      let pairScore = 0;

      if (useGoalTraps) {
        const scored = pool.map(g => {
          let trapBonus = 0;
          for (let [dir, nb] of g.cell.neighbors.entries()) {
            if (nb && g.cell.walls.get(dir) !== false) {
              const nbDist = fromStart.distMap.get(nb);
              if (nbDist !== undefined) {
                const diff = Math.abs(g.dist - nbDist);
                if (diff >= Math.max(6, Math.floor(diameter * 0.28))) {
                  trapBonus += 1 + diff / Math.max(1, diameter);
                }
              }
            }
          }
          const sc = g.dist * (0.7 + 0.5 * exp) + g.forks * (2.5 + 2.0 * exp) + trapBonus * (12 + 16 * exp);
          return { ...g, sc };
        }).sort((a, b) => b.sc - a.sc);

        const topSlice = chal >= 90
          ? Math.max(1, Math.min(3, Math.ceil(scored.length * 0.1)))
          : Math.max(2, Math.min(8, Math.ceil(scored.length * 0.25)));
        const chosen = pickRandom(scored.slice(0, topSlice));
        pickedGoal = chosen.cell;
        pairScore = chosen.sc;
      } else {
        const chosen = pickRandom(pool);
        pickedGoal = chosen.cell;
        pairScore = chosen.dist + chosen.forks;
      }

      if (pairScore > bestPairScore) {
        bestPairScore = pairScore;
        bestPair = { start: candidateStart, end: pickedGoal };
      }
    }

    if (!bestPair) {
      this.startCell = u;
      this.endCell = v;
      return;
    }

    let chosenStart = bestPair.start;
    let chosenEnd = bestPair.end;

    // Randomly flip Start <-> Goal so neither endpoint has directional bias
    if (randFloat() < 0.5) {
      const tmp = chosenStart;
      chosenStart = chosenEnd;
      chosenEnd = tmp;
    }

    this.startCell = chosenStart;
    this.endCell = chosenEnd;
  }
}
