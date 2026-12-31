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
    this.itemOrder = 0;
    this.origHasItem = false;
    this.origItemOrder = 0;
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
  constructor(shape = 'square', size = 8, mesh = 'auto') {
    this.shape = shape;
    this.size = size;
    this.mesh = mesh || 'auto';
    this.meshType = 'square';
    this.isCustomMesh = false;
    this.hasWeave = false;
    this.rows = size;
    this.cols = size;
    this.cells = [];
    this.startCell = null;
    this.endCell = null;

    this.init();
  }

  static isPolarMesh(m) {
    return m === 'polar_circle' || m === 'polar_star' || m === 'polar_hex';
  }

  isPolarMesh() {
    return Grid.isPolarMesh(this.meshType);
  }

  init() {
    const m = this.mesh || 'auto';
    if (m === 'radial') {
      if (this.shape === 'circle') {
        this.isCustomMesh = false;
        this.meshType = 'polar_circle';
        this.buildCircularGrid();
        return;
      }
      if (this.shape === 'star') {
        this.isCustomMesh = false;
        this.meshType = 'polar_star';
        this.buildStarGrid();
        return;
      }
      this.isCustomMesh = true;
      this.meshType = 'polar_hex';
      if (this.shape === 'hexagon') {
        this.polarSides = 6;
        this.polarAspectX = 1.0;
        this.polarAngleOffset = -Math.PI / 2;
      } else if (this.shape === 'triangle') {
        this.polarSides = 3;
        this.polarAspectX = 1.0;
        this.polarAngleOffset = -Math.PI / 2;
      } else {
        this.polarSides = 4;
        this.polarAspectX = (this.shape === 'rectangle') ? 1.42 : 1.0;
        this.polarAngleOffset = -Math.PI / 4;
      }
      this.buildRadialPolyGrid(this.polarSides);
      return;
    }

    const useNative = (
      m === 'auto' ||
      ((this.shape === 'square' || this.shape === 'rectangle') && m === 'square') ||
      (this.shape === 'hexagon' && m === 'hexagon') ||
      (this.shape === 'triangle' && m === 'triangle')
    );

    if (!useNative && (m === 'square' || m === 'hexagon' || m === 'triangle')) {
      this.buildMaskedCustomMesh(this.shape, m);
      return;
    }

    this.isCustomMesh = false;
    switch (this.shape) {
      case 'square':
        this.meshType = 'square';
        this.buildSquareGrid();
        break;
      case 'rectangle':
        this.meshType = 'square';
        this.buildRectangleGrid();
        break;
      case 'hexagon':
        this.meshType = 'hexagon';
        this.buildTrueHexagonGrid();
        break;
      case 'triangle':
        this.meshType = 'triangle';
        this.buildTrueTriangleGrid();
        break;
      case 'circle':
        this.meshType = 'polar_circle';
        this.buildCircularGrid();
        break;
      case 'star':
        this.meshType = 'polar_star';
        this.buildStarGrid();
        break;
      default:
        this.meshType = 'square';
        this.buildSquareGrid();
    }
  }

  // Exact analytical silhouette test in normalized [-1, 1] x [-1, 1] space for custom Mesh tessellations
  isPointInOuterShape(nx, ny, shape) {
    if (shape === 'square' || shape === 'rectangle') {
      return Math.abs(nx) <= 1.0 && Math.abs(ny) <= 1.0;
    }
    if (shape === 'circle') {
      return (nx * nx + ny * ny) <= 0.99;
    }
    if (shape === 'hexagon') {
      // Flat-top hexagon matching renderTrueHexagon vertices at i * 60 deg
      const ay = Math.abs(ny);
      const ax = Math.abs(nx);
      return ay <= 0.87 && (ax * 0.866025 + ay * 0.5) <= 0.87;
    }
    if (shape === 'triangle') {
      // Apex at (0, -1), base at y = +1, x in [-1, 1]
      if (ny < -0.98 || ny > 0.98) return false;
      const halfSpan = (ny + 1.0) * 0.5;
      return Math.abs(nx) <= halfSpan;
    }
    if (shape === 'star') {
      const innerR = 0.58;
      const alpha = Math.PI / 5;
      const sectorAngle = (2 * Math.PI) / 5;
      const ang = Math.atan2(ny, nx);
      const normAngle = (ang % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
      const shiftedAngle = (normAngle + Math.PI / 2) % (2 * Math.PI);
      const localAngle = shiftedAngle % sectorAngle;
      const phi = localAngle <= alpha ? localAngle : sectorAngle - localAngle;
      const denom = innerR * Math.sin(alpha - phi) + 1.0 * Math.sin(phi);
      const starR = denom === 0 ? 1.0 : (1.0 * innerR * Math.sin(alpha)) / denom;
      return Math.hypot(nx, ny) <= starR * 0.99;
    }
    return true;
  }

  // Builds a real Square, Hex, or Triangle cell tessellation cleanly masked inside ANY outer shape!
  buildMaskedCustomMesh(shape, mesh) {
    this.isCustomMesh = true;
    this.meshType = mesh;
    this.cells = [];

    const keepLargestComponent = () => {
      if (this.cells.length <= 1) return;
      const visited = new Set();
      let bestComp = [];
      for (const c of this.cells) {
        if (visited.has(c)) continue;
        const comp = [c];
        visited.add(c);
        for (let i = 0; i < comp.length; i++) {
          for (const nb of comp[i].neighbors.values()) {
            if (nb && !visited.has(nb)) {
              visited.add(nb);
              comp.push(nb);
            }
          }
        }
        if (comp.length > bestComp.length) bestComp = comp;
      }
      const bestSet = new Set(bestComp);
      for (const c of bestComp) {
        for (const [d, nb] of [...c.neighbors.entries()]) {
          if (!bestSet.has(nb)) {
            c.neighbors.delete(d);
            c.walls.set(d, true);
          }
        }
      }
      this.cells = bestComp;
    };

    if (mesh === 'square') {
      const rows = Math.max(6, this.size);
      const cols = shape === 'rectangle' ? Math.floor(rows * 1.5) : rows;
      this.rows = rows;
      this.cols = cols;
      const grid2D = Array.from({ length: rows }, () => new Array(cols).fill(null));

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const nx = ((c + 0.5) / cols) * 2 - 1;
          const ny = ((r + 0.5) / rows) * 2 - 1;
          if (this.isPointInOuterShape(nx, ny, shape)) {
            const cell = new Cell(`msq_${r}_${c}`, r, c, 'square');
            grid2D[r][c] = cell;
            this.cells.push(cell);
          }
        }
      }
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cell = grid2D[r][c];
          if (!cell) continue;
          if (r > 0 && grid2D[r - 1][c]) cell.addNeighbor('up', grid2D[r - 1][c], 'down');
          if (c < cols - 1 && grid2D[r][c + 1]) cell.addNeighbor('right', grid2D[r][c + 1], 'left');
        }
      }
    } else if (mesh === 'hexagon') {
      const radius = Math.max(3, Math.round(this.size * 0.42));
      this.hexRadius = radius;
      const cellMap = new Map();
      const qLim = shape === 'rectangle' ? Math.ceil(radius * 1.7) : Math.ceil(radius * 1.35);
      const rLim = Math.ceil(radius * 1.35);
      const scaleX = shape === 'rectangle' ? (radius * 1.5) : radius;
      const scaleY = radius;

      for (let r = -rLim; r <= rLim; r++) {
        for (let q = -qLim; q <= qLim; q++) {
          const hx = 1.7320508 * (q + r * 0.5);
          const hy = 1.5 * r;
          const nx = hx / (scaleX * 1.7320508);
          const ny = hy / (scaleY * 1.5);
          if (this.isPointInOuterShape(nx, ny, shape)) {
            const cell = new Cell(`mhex_${q}_${r}`, q, r, 'hexagon');
            cell.q = q;
            cell.r = r;
            cellMap.set(`${q},${r}`, cell);
            this.cells.push(cell);
          }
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
          const nb = cellMap.get(`${cell.q + d.dq},${cell.r + d.dr}`);
          if (nb && !cell.neighbors.has(d.name)) {
            cell.addNeighbor(d.name, nb, d.op);
          }
        });
      });
    } else if (mesh === 'triangle') {
      const numRows = Math.max(5, Math.floor(this.size * 0.85));
      let colsSpan = shape === 'rectangle' ? Math.floor(numRows * 2.6) : Math.floor(numRows * 1.9);
      if ((shape === 'square' || shape === 'rectangle') && colsSpan % 2 === 1) {
        colsSpan += 1; // Equal upright & inverted counts per row for seamless cylindrical sliding
      }
      this.rows = numRows;
      this.cols = colsSpan;
      const grid2D = Array.from({ length: numRows }, () => new Array(colsSpan).fill(null));
      const midCol = (colsSpan - 1) / 2;

      for (let r = 0; r < numRows; r++) {
        for (let c = 0; c < colsSpan; c++) {
          const isUpright = ((r + c) % 2 === 0);
          const nx = (c - midCol) / Math.max(1, midCol);
          const ny = ((r + 0.5) / numRows) * 2 - 1;
          if (this.isPointInOuterShape(nx, ny, shape)) {
            const cell = new Cell(`mtri_${r}_${c}`, r, c, 'triangle');
            cell.isUpright = isUpright;
            cell.customTriCols = colsSpan;
            grid2D[r][c] = cell;
            this.cells.push(cell);
          }
        }
      }
      for (let r = 0; r < numRows; r++) {
        for (let c = 0; c < colsSpan; c++) {
          const cell = grid2D[r][c];
          if (!cell) continue;
          if (c < colsSpan - 1 && grid2D[r][c + 1]) {
            cell.addNeighbor('right', grid2D[r][c + 1], 'left');
          }
          if (cell.isUpright && r < numRows - 1 && grid2D[r + 1][c]) {
            cell.addNeighbor('down', grid2D[r + 1][c], 'up');
          }
        }
      }
    }

    keepLargestComponent();
    if (this.cells.length > 0) {
      this.startCell = this.cells[0];
      this.endCell = this.cells[this.cells.length - 1];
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

  // --- 100% SYMMETRIC CONCENTRIC RADIAL POLYGON GRID (Hexagon / Square / Rect / Triangle) ---
  buildRadialPolyGrid(sides = 6) {
    this.cells = [];
    const nSides = sides === 3 ? 3 : (sides === 4 ? 4 : 6);
    const rings = Math.max(3, Math.floor(this.size / 2));
    this.rings = rings;
    const ringCells = [];

    // Ring 0: Concentric Center Polygon Hub
    const centerCell = new Cell(`c_0_0`, 0, 0, this.shape);
    centerCell.numSectors = 1;
    ringCells[0] = [centerCell];
    this.cells.push(centerCell);

    // Sector counts strictly aligned to polygon vertices so every corner is a clean spoke
    // and every ratio (nSectors / innerNSectors) is an exact integer (1:1 or 2:1)!
    let sectorCounts;
    if (nSides === 6) {
      sectorCounts = [1, 6, 12, 12, 24, 24, 24, 24, 24, 24, 48, 48];
    } else if (nSides === 4) {
      sectorCounts = [1, 4, 8, 8, 16, 16, 16, 16, 32, 32, 32, 32];
    } else {
      sectorCounts = [1, 3, 6, 12, 12, 12, 24, 24, 24, 24, 24, 24];
    }

    for (let r = 1; r < rings; r++) {
      const numSectors = sectorCounts[Math.min(r, sectorCounts.length - 1)];
      ringCells[r] = [];

      for (let s = 0; s < numSectors; s++) {
        const cell = new Cell(`c_${r}_${s}`, r, s, this.shape);
        cell.numSectors = numSectors;
        ringCells[r].push(cell);
        this.cells.push(cell);
      }
    }

    // Connect neighbors symmetrically across concentric polygon rings
    for (let r = 1; r < rings; r++) {
      const currentRing = ringCells[r];
      const nSectors = currentRing.length;
      const innerRing = ringCells[r - 1];
      const innerNSectors = innerRing.length;
      const ratio = nSectors / innerNSectors;

      for (let s = 0; s < nSectors; s++) {
        const cell = currentRing[s];
        const nextSector = (s + 1) % nSectors;

        cell.addNeighbor('cw', currentRing[nextSector], 'ccw');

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

  // Saves the pristine planar cell graph before Weave injection so best-of-N Challenge
  // candidates can cleanly inject, evaluate, and reset bridges on every attempt!
  captureBaseTopology() {
    this._baseCells = this.cells.slice();
    this._baseNeighbors = this.cells.map(c => new Map(c.neighbors));
  }

  restoreBaseTopology() {
    if (!this._baseCells || !this._baseNeighbors) return;
    this.cells = this._baseCells.slice();
    for (let i = 0; i < this.cells.length; i++) {
      const c = this.cells[i];
      c.neighbors = new Map(this._baseNeighbors[i]);
      c.walls = new Map();
      for (const dir of c.neighbors.keys()) {
        c.walls.set(dir, true);
      }
      delete c.isOver;
      delete c.isUnder;
      delete c.overAxis;
      delete c.underAxis;
      delete c.overDirs;
      delete c.underDirs;
      delete c.bridgeOver;
      delete c.bridgeUnder;
      delete c.isTriBridgePrimary;
      delete c.bridgePartner;
      delete c.bridgeOverEnds;
      delete c.bridgeUnderEnds;
      delete c.bridgeHiddenDir;
      delete c.bridgeT1;
      delete c.bridgeT2;
    }
    this.hasWeave = false;
  }

  randomizeStartAndGoal(rng, challenge = 50, modeOptions = null) {
    if (!this.cells || this.cells.length < 2) return;

    const mods = modeOptions || {};
    const wantLaneSpread = Boolean(mods.sliding && !this.hasWeave);
    const wantAntiAdjacent = Boolean(mods.shifting || mods.slitherWalls || wantLaneSpread);
    const wantPhysicalSpread = Boolean(wantAntiAdjacent || mods.catMouse || mods.snake || mods.rotating);
    const wantFogSpread = Boolean(mods.fog);
    const wantTurnstiles = Boolean(mods.turnstiles && !mods.sliding);

    const getLaneCoord = (c) => {
      if (!c) return 0;
      const ax = mods.slideAxis || '';
      if (this.meshType === 'square') {
        return ax === 'vert' ? (c.col || 0) : (c.row || 0);
      }
      if (this.meshType === 'hexagon') {
        const spec = this.getHexSlideSpec(ax);
        return spec.laneOf(c);
      }
      if (this.meshType === 'triangle') {
        if (ax === 'tri_1') {
          return c.customTriCols ? Math.floor((c.col + c.row) / 2) : Math.floor((c.col || 0) / 2);
        }
        if (ax === 'tri_2') {
          return c.customTriCols ? Math.floor((c.row - c.col) / 2) : ((c.row || 0) - Math.floor(((c.col || 0) + 1) / 2));
        }
        return c.row || 0;
      }
      return c.row || 0;
    };
    let minLane = Infinity, maxLane = -Infinity;
    if (wantLaneSpread) {
      for (let i = 0; i < this.cells.length; i++) {
        const l = getLaneCoord(this.cells[i]);
        if (l < minLane) minLane = l;
        if (l > maxLane) maxLane = l;
      }
    }
    const laneSpanTotal = Math.max(1, maxLane - minLane);

    const normPosCache = new Map();
    const getNormPos = (c) => {
      let p = normPosCache.get(c);
      if (!p) {
        p = this.getNormalizedCellCoords(c);
        normPosCache.set(c, p);
      }
      return p;
    };
    const euclidDist = (a, b) => {
      const pa = getNormPos(a);
      const pb = getNormPos(b);
      return Math.hypot(pa.nx - pb.nx, pa.ny - pb.ny);
    };

    // Accept both numeric slider (0..100) and legacy string presets
    const normalizeChallenge = (val) => {
      if (typeof val === 'number' && !Number.isNaN(val)) {
        return Math.min(100, Math.max(0, val));
      }
      const map = { easy: 15, normal: 50, hard: 78, tricky: 95 };
      return map[val] !== undefined ? map[val] : 50;
    };

    const chal = normalizeChallenge(challenge);
    const x = chal / 100;
    const exp = Math.pow(x, 1.85); // Exponential difficulty curve: gentle for kids, fierce at top end

    const randFloat = () => (rng && typeof rng.nextFloat === 'function' ? rng.nextFloat() : Math.random());
    const pickRandom = (arr) => arr[Math.floor(randFloat() * arr.length)];

    // O(N) BFS returning distances, decision-fork counts, bridge-crossing counts, and farthest cell
    const bfsMetrics = (startNode) => {
      const distMap = new Map();
      const forkMap = new Map();
      const bridgeMap = new Map();
      const parentMap = new Map([[startNode, null]]);
      const queue = [startNode];
      let head = 0;

      distMap.set(startNode, 0);
      forkMap.set(startNode, 0);
      bridgeMap.set(startNode, 0);

      let maxDist = -1;
      let farthestCell = startNode;

      while (head < queue.length) {
        const curr = queue[head++];
        const d = distMap.get(curr);
        const f = forkMap.get(curr);
        const b = bridgeMap.get(curr);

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
            const addBridge = (neighbor.isUnder || (neighbor.isOver && (!neighbor.bridgePartner || neighbor.isTriBridgePrimary))) ? 1 : 0;
            distMap.set(neighbor, d + 1);
            forkMap.set(neighbor, f + isFork);
            bridgeMap.set(neighbor, b + addBridge);
            parentMap.set(neighbor, curr);
            queue.push(neighbor);
          }
        }
      }

      return { distMap, forkMap, bridgeMap, parentMap, farthestCell, maxDist };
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
    const maxDist = (maxRatio < 1.0 && !wantLaneSpread)
      ? Math.max(minDist + 2, Math.floor(diameter * maxRatio))
      : Infinity;

    const startCandidates = [];
    for (let i = 0; i < this.cells.length; i++) {
      const c = this.cells[i];
      if (c.isOver || c.isUnder) continue; // Keep Start flag off bridge decks & tunnels
      const dU = fromU.distMap.get(c);
      const dV = fromV.distMap.get(c);
      if (dU === undefined || dV === undefined) continue;
      if (Math.max(dU, dV) >= minDist) {
        startCandidates.push(c);
      }
    }

    if (startCandidates.length === 0) {
      this.startCell = (!u.isOver && !u.isUnder) ? u : (this.cells.find(c => !c.isOver && !c.isUnder) || u);
      this.endCell = (!v.isOver && !v.isUnder) ? v : (this.cells.find(c => c !== this.startCell && !c.isOver && !c.isUnder) || v);
      return;
    }

    // At high challenge (>=75), with Weave bridges, or active gameplay modes, test several starts!
    const hasActiveModes = wantLaneSpread || wantPhysicalSpread || wantFogSpread || wantTurnstiles;
    const baseTrials = chal >= 85 ? 6 : (chal >= 65 || (this.hasWeave && chal >= 40) ? 4 : (this.hasWeave ? 2 : 1));
    const startTrials = hasActiveModes ? Math.max(4, baseTrials) : baseTrials;
    const preferLowForks = chal < 32 && !wantFogSpread;
    const forkRatio = Math.min(0.92, 0.35 + 0.57 * exp);
    const useGoalTraps = chal >= 55 || (this.hasWeave && chal >= 35) || hasActiveModes;

    let bestPair = null;
    let bestPairScore = -Infinity;

    const outerLaneStarts = wantLaneSpread
      ? startCandidates.filter(c => {
          const l = getLaneCoord(c);
          const pos = (l - minLane) / laneSpanTotal;
          return pos <= 0.25 || pos >= 0.75;
        })
      : [];

    for (let trial = 0; trial < startTrials; trial++) {
      let candidateStart;
      if (wantLaneSpread && outerLaneStarts.length > 0 && trial < Math.ceil(startTrials * 0.75)) {
        candidateStart = pickRandom(outerLaneStarts);
      } else if (trial === 0 && chal >= 90 && !u.isOver && !u.isUnder && !v.isOver && !v.isUnder) {
        candidateStart = randFloat() < 0.5 ? u : v;
      } else {
        candidateStart = pickRandom(startCandidates);
      }

      const fromStart = bfsMetrics(candidateStart);
      let goalCandidates = [];
      let maxForks = 0;
      let minForksSeen = Infinity;

      for (let [cell, dist] of fromStart.distMap.entries()) {
        if (cell !== candidateStart && !cell.isOver && !cell.isUnder && dist >= minDist && dist <= maxDist) {
          const forks = fromStart.forkMap.get(cell) || 0;
          const bridges = fromStart.bridgeMap.get(cell) || 0;
          if (forks > maxForks) maxForks = forks;
          if (forks < minForksSeen) minForksSeen = forks;
          goalCandidates.push({ cell, dist, forks, bridges });
        }
      }

      if (goalCandidates.length === 0) {
        for (let [cell, dist] of fromStart.distMap.entries()) {
          if (cell !== candidateStart && !cell.isOver && !cell.isUnder && dist >= minDist) {
            const forks = fromStart.forkMap.get(cell) || 0;
            const bridges = fromStart.bridgeMap.get(cell) || 0;
            if (forks > maxForks) maxForks = forks;
            if (forks < minForksSeen) minForksSeen = forks;
            goalCandidates.push({ cell, dist, forks, bridges });
          }
        }
      }

      if (goalCandidates.length === 0) continue;

      let pool;
      if (wantLaneSpread) {
        pool = goalCandidates;
      } else if (preferLowForks) {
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
        const startLane = wantLaneSpread ? getLaneCoord(candidateStart) : 0;
        const scored = pool.map(g => {
          let trapBonus = 0;
          if (!wantAntiAdjacent) {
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
          }
          // Mode-aware spatial & lane separation bonuses
          let modeBonus = 0;
          if (wantLaneSpread) {
            const laneFrac = Math.abs(getLaneCoord(g.cell) - startLane) / laneSpanTotal;
            modeBonus += laneFrac * (85 + 95 * exp);
            if (laneFrac < 0.45) modeBonus -= 55;
          }
          if (wantPhysicalSpread) {
            const eDist = euclidDist(candidateStart, g.cell);
            modeBonus += eDist * (42 + 50 * exp);
            if (eDist < 0.32) modeBonus -= 45;
          }
          if (wantFogSpread) {
            modeBonus += g.forks * (1.8 + 1.5 * exp) + euclidDist(candidateStart, g.cell) * 18;
          }
          // Static high-challenge (>55%): reward visually close Start & Goal separated by a long detour!
          if (chal > 55 && !wantPhysicalSpread && !wantFogSpread && !wantLaneSpread) {
            const eDist = euclidDist(candidateStart, g.cell);
            if (eDist < 0.56 && g.dist >= diameter * 0.52) {
              modeBonus += (0.62 - eDist) * (42 + 64 * exp);
            }
          }
          // Reward Weave paths that force crossing multiple bridges (and especially self-crossing bridges!)
          let weaveBonus = 0;
          if (this.hasWeave && g.bridges > 0) {
            weaveBonus += g.bridges * (10 + 22 * exp);
            if (chal >= 50 && g.bridges >= 2) {
              // Fast check for self-crossing bridges (passing BOTH over and under the same bridge!)
              const seenOver = new Set();
              const seenUnder = new Set();
              let cur = g.cell;
              while (cur) {
                if (cur.isUnder && cur.bridgeOver) seenUnder.add(cur.bridgeOver);
                else if (cur.isOver) seenOver.add(cur.bridgePartner && !cur.isTriBridgePrimary ? cur.bridgePartner : cur);
                cur = fromStart.parentMap.get(cur);
              }
              let selfCross = 0;
              for (const ov of seenUnder) {
                if (seenOver.has(ov)) selfCross++;
              }
              weaveBonus += selfCross * (32 + 68 * exp);
            }
          }
          const sc = g.dist * (0.7 + 0.5 * exp) + g.forks * (2.5 + 2.0 * exp) + trapBonus * (12 + 16 * exp) + weaveBonus + modeBonus;
          return { ...g, sc };
        }).sort((a, b) => b.sc - a.sc);

        const topSlice = (chal >= 90 || wantLaneSpread)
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

  restoreWall(cell, dir) {
    cell.walls.set(dir, true);
    const neighbor = cell.neighbors.get(dir);
    if (!neighbor) return;
    for (let [opDir, opCell] of neighbor.neighbors.entries()) {
      if (opCell === cell) {
        neighbor.walls.set(opDir, true);
        break;
      }
    }
  }

  // Real-Time Shifting Maze: performs `count` cycle-preserving edge swaps (open one closed wall,
  // close one open wall on the resulting cycle). Mathematically guarantees 100% connectivity &
  // solvability on ALL 6 shapes after every single shift!
  shiftWalls(count = 1, playerCell = null, pathHistory = []) {
    if (!this.cells || this.cells.length < 4) return { opened: [], closed: [] };

    const trailEdgeKeys = new Set();
    for (let i = 0; i < pathHistory.length - 1; i++) {
      const a = pathHistory[i], b = pathHistory[i + 1];
      const key = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
      trailEdgeKeys.add(key);
    }

    const wouldCreate2x2 = (c, dir) => {
      if (this.shape !== 'square' && this.shape !== 'rectangle') return false;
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

    const findOpenPathEdges = (src, dst) => {
      const parent = new Map([[src, null]]);
      const parentDir = new Map();
      const q = [src];
      let head = 0;
      while (head < q.length) {
        const curr = q[head++];
        if (curr === dst) break;
        for (let [dir, nb] of curr.neighbors.entries()) {
          if (nb && curr.walls.get(dir) === false && !parent.has(nb)) {
            parent.set(nb, curr);
            parentDir.set(nb, dir);
            q.push(nb);
          }
        }
      }
      if (!parent.has(dst)) return null;
      const edges = [];
      let cur = dst;
      while (cur && cur !== src) {
        const p = parent.get(cur);
        edges.push({ from: p, dir: parentDir.get(cur), to: cur });
        cur = p;
      }
      return edges;
    };

    const opened = [];
    const closed = [];
    const maxAttempts = count * 12;
    let attempts = 0;

    while (opened.length < count && attempts++ < maxAttempts) {
      const u = this.cells[Math.floor(Math.random() * this.cells.length)];
      if (u.isOver || u.isUnder) continue;
      const closedDirs = [];
      for (let [dir, nb] of u.neighbors.entries()) {
        if (!nb || nb.isOver || nb.isUnder || u.walls.get(dir) === false) continue;
        // Never open a cheap direct doorway between playerCell and endCell
        if ((u === playerCell && nb === this.endCell) || (nb === playerCell && u === this.endCell)) continue;
        if (!wouldCreate2x2(u, dir)) {
          closedDirs.push({ dir, nb });
        }
      }
      if (closedDirs.length === 0) continue;

      const pick = closedDirs[Math.floor(Math.random() * closedDirs.length)];
      const v = pick.nb;

      // Find an existing open path between u and v; opening (u, v) and closing any edge
      // on that path is guaranteed to preserve 100% connectivity of the entire graph.
      const cycleEdges = findOpenPathEdges(u, v);
      if (!cycleEdges || cycleEdges.length < 2) continue;

      // Never close an edge directly touching playerCell or any Over/Under Weave bridge; prefer edges not on active pathHistory
      const safeEdges = cycleEdges.filter(e =>
        e.from !== playerCell && e.to !== playerCell &&
        !e.from.isOver && !e.from.isUnder && !e.to.isOver && !e.to.isUnder
      );
      if (safeEdges.length === 0) continue;

      const nonTrailEdges = safeEdges.filter(e => {
        const key = e.from.id < e.to.id ? `${e.from.id}|${e.to.id}` : `${e.to.id}|${e.from.id}`;
        return !trailEdgeKeys.has(key);
      });

      const closePool = nonTrailEdges.length > 0 ? nonTrailEdges : safeEdges;
      const toClose = closePool[Math.floor(Math.random() * closePool.length)];

      // Perform atomic cycle-preserving swap
      u.removeWall(pick.dir);
      this.restoreWall(toClose.from, toClose.dir);
      // Mark origin-shift tree dirty so Snake mode cleanly re-roots in place if combined
      this.originDirty = true;

      opened.push({ from: u, to: v, dir: pick.dir });
      closed.push({ from: toClose.from, to: toClose.to, dir: toClose.dir });
    }

    return { opened, closed };
  }

  // Maps any cell across all 6 shapes into normalized [-1, 1] x [-1, 1] space for organic wave fields
  getNormalizedCellCoords(cell) {
    if (!cell) return { nx: 0, ny: 0 };
    const isPolar = this.isPolarMesh();
    if (isPolar) {
      if (cell.row === 0) return { nx: 0, ny: 0 };
      const rNorm = (cell.row + 0.5) / (this.rings || 4);
      const ang = ((cell.col + 0.5) / (cell.numSectors || 1)) * Math.PI * 2 - Math.PI / 2;
      return { nx: rNorm * Math.cos(ang), ny: rNorm * Math.sin(ang) };
    }
    if (this.meshType === 'hexagon') {
      const R = this.hexRadius || 2;
      const denom = Math.max(1, R + 0.5);
      return {
        nx: (cell.q + cell.r * 0.5) / denom,
        ny: (cell.r * 0.866) / denom
      };
    }
    if (this.meshType === 'triangle') {
      const numRows = this.rows || 4;
      const nx = cell.customTriCols
        ? ((cell.col - (cell.customTriCols - 1) / 2) / Math.max(1, (cell.customTriCols - 1) / 2))
        : ((cell.col - cell.row) / Math.max(1, numRows));
      return {
        nx,
        ny: ((cell.row + 0.5) / numRows) * 2 - 1
      };
    }
    return {
      nx: ((cell.col + 0.5) / Math.max(1, this.cols)) * 2 - 1,
      ny: ((cell.row + 0.5) / Math.max(1, this.rows)) * 2 - 1
    };
  }

  // Smooth continuous 2D interference / cellular wave field in [0, 1]
  evalFluidWaveField(nx, ny, phase) {
    const w1 = Math.sin(nx * 4.4 - phase * 1.45 + Math.sin(ny * 3.0 + phase * 0.75) * 1.1);
    const w2 = Math.cos(ny * 4.6 + phase * 1.15 - nx * 2.1);
    const r = Math.hypot(nx, ny);
    const w3 = Math.sin(r * 6.8 - phase * 2.15 + Math.atan2(ny, nx) * 2.0);
    return 0.5 + 0.5 * (0.44 * w1 + 0.34 * w2 + 0.22 * w3);
  }

  // Sets a shared edge wall symmetrically between cell `u` and its neighbor in `dir`
  setWallSymmetric(u, dir, isWall) {
    if (isWall) {
      this.restoreWall(u, dir);
    } else {
      u.removeWall(dir);
    }
  }

  // Returns unique internal edges { u, dir, v, key }
  getUniqueInternalEdges() {
    const edges = [];
    const seen = new Set();
    for (let i = 0; i < this.cells.length; i++) {
      const u = this.cells[i];
      for (let [dir, v] of u.neighbors.entries()) {
        if (!v) continue;
        const key = u.id < v.id ? `${u.id}|${v.id}` : `${v.id}|${u.id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        edges.push({ u, dir, v, key });
      }
    }
    return edges;
  }

  // O(E) Union-Find connectivity + authentic labyrinth density guarantor.
  // Guarantees 100% single connected component (player always reaches goal), prevents empty plazas
  // or solid wall blocks, and avoids cheap direct playerCell <-> endCell shortcuts.
  ensureMazeConnected(playerCell = null, loops = false, phase = 0, protectedEdgeKeys = null, adv = null) {
    const n = this.cells.length;
    if (n < 2) return;

    const idxMap = new Map();
    for (let i = 0; i < n; i++) idxMap.set(this.cells[i], i);

    const parent = new Int32Array(n);
    const rank = new Int32Array(n);
    for (let i = 0; i < n; i++) parent[i] = i;

    const find = (a) => {
      while (parent[a] !== a) {
        parent[a] = parent[parent[a]];
        a = parent[a];
      }
      return a;
    };
    const unite = (a, b) => {
      const ra = find(a), rb = find(b);
      if (ra === rb) return false;
      if (rank[ra] < rank[rb]) parent[ra] = rb;
      else if (rank[ra] > rank[rb]) parent[rb] = ra;
      else { parent[rb] = ra; rank[ra]++; }
      return true;
    };

    const edges = this.getUniqueInternalEdges();
    const openEdges = [];
    const closedEdges = [];

    for (let i = 0; i < edges.length; i++) {
      const e = edges[i];
      const isOpen = (e.u.walls.get(e.dir) === false);
      // Enforce symmetry on every edge
      this.setWallSymmetric(e.u, e.dir, !isOpen);

      const cu = this.getNormalizedCellCoords(e.u);
      const cv = this.getNormalizedCellCoords(e.v);
      const wave = this.evalFluidWaveField((cu.nx + cv.nx) * 0.5, (cu.ny + cv.ny) * 0.5, phase);
      const touchesPlayer = (e.u === playerCell || e.v === playerCell);
      const isDirectWin = ((e.u === playerCell && e.v === this.endCell) || (e.v === playerCell && e.u === this.endCell));
      const isProtected = protectedEdgeKeys ? protectedEdgeKeys.has(e.key) : false;

      const item = { ...e, wave, touchesPlayer, isDirectWin, isProtected };
      if (isOpen) openEdges.push(item);
      else closedEdges.push(item);
    }

    // Prioritize keeping player exits, active trail, and wave-crest corridors open
    openEdges.sort((a, b) => {
      const pa = (a.touchesPlayer ? 4 : 0) + (a.isProtected ? 2 : 0) + a.wave;
      const pb = (b.touchesPlayer ? 4 : 0) + (b.isProtected ? 2 : 0) + b.wave;
      return pb - pa;
    });

    const maxCycles = loops
      ? Math.max(2, Math.round(n * 0.11))
      : Math.max(1, Math.round(n * 0.03));
    let cyclesKept = 0;
    let components = n;

    for (let i = 0; i < openEdges.length; i++) {
      const e = openEdges[i];
      const iu = idxMap.get(e.u);
      const iv = idxMap.get(e.v);
      if (unite(iu, iv)) {
        components--;
      } else {
        // Excess cycle: keep a small organic budget or close to maintain crisp maze walls
        if (e.touchesPlayer || cyclesKept < maxCycles) {
          if (!e.touchesPlayer) cyclesKept++;
        } else {
          this.setWallSymmetric(e.u, e.dir, true);
        }
      }
    }

    // Bridge any disconnected components along highest-wave walls (avoiding direct win & camping shortcuts!)
    if (components > 1) {
      const isCampEdge = (e) => {
        if (!adv) return false;
        if (!adv.nearPlayer.has(e.u) && !adv.nearPlayer.has(e.v)) return false;
        const du = adv.distToGoal.get(e.u);
        const dv = adv.distToGoal.get(e.v);
        if (du === undefined || dv === undefined) return false;
        return Math.abs(du - dv) >= 3;
      };
      closedEdges.sort((a, b) => {
        if (a.isDirectWin !== b.isDirectWin) return a.isDirectWin ? 1 : -1;
        const ca = isCampEdge(a) ? 1 : 0;
        const cb = isCampEdge(b) ? 1 : 0;
        if (ca !== cb) return ca - cb;
        return b.wave - a.wave;
      });
      for (let i = 0; i < closedEdges.length && components > 1; i++) {
        const e = closedEdges[i];
        const iu = idxMap.get(e.u);
        const iv = idxMap.get(e.v);
        if (unite(iu, iv)) {
          this.setWallSymmetric(e.u, e.dir, false);
          components--;
        }
      }
    }
  }

  // Fluid Style 1: Wave + Lanes (Living Game-of-Life/Interference Wave Field + Sliding River Lanes/Gears)
  // Computes live adversarial pathing context for Shifting & Slither Walls:
  // - distToGoal: current open-corridor BFS distance from endCell
  // - solEdgeKeys: edges on player's current shortest path to endCell (2..14 steps ahead)
  // - nearPlayer: cells within 3 wall-ignoring grid hops of playerCell (anti-camping shield zone)
  computeAdversarialContext(playerCell) {
    if (!playerCell || !this.endCell) return null;

    const distToGoal = new Map([[this.endCell, 0]]);
    const parentToGoal = new Map([[this.endCell, null]]);
    const q = [this.endCell];
    for (let i = 0; i < q.length; i++) {
      const c = q[i];
      const d = distToGoal.get(c);
      for (const [dir, nb] of c.neighbors.entries()) {
        if (nb && c.walls.get(dir) === false && !distToGoal.has(nb)) {
          distToGoal.set(nb, d + 1);
          parentToGoal.set(nb, c);
          q.push(nb);
        }
      }
    }

    const solAheadKeys = new Set();
    let cur = playerCell;
    let step = 0;
    while (cur && cur !== this.endCell && step < 16) {
      const nxt = parentToGoal.get(cur);
      if (!nxt) break;
      if (step >= 1 && step <= 13) {
        solAheadKeys.add(cur.id < nxt.id ? `${cur.id}|${nxt.id}` : `${nxt.id}|${cur.id}`);
      }
      cur = nxt;
      step++;
    }

    const nearPlayer = new Map([[playerCell, 0]]);
    const pq = [playerCell];
    for (let i = 0; i < pq.length; i++) {
      const c = pq[i];
      const d = nearPlayer.get(c);
      if (d >= 3) continue;
      for (const nb of c.neighbors.values()) {
        if (nb && !nearPlayer.has(nb)) {
          nearPlayer.set(nb, d + 1);
          pq.push(nb);
        }
      }
    }

    return { distToGoal, solAheadKeys, nearPlayer };
  }

  // Shifts alternating lanes/rings AND morphs walls across the ENTIRE board simultaneously
  // while mathematically preserving 100% connectivity and solvability on all 6 shapes.
  stepFluidWaveLanes(phase = 0, laneTick = 0, playerCell = null, pathHistory = [], challenge = 50, loops = false) {
    if (!this.cells || this.cells.length < 4) return { opened: [], closed: [], activeLanes: [] };

    const adv = challenge >= 35 ? this.computeAdversarialContext(playerCell) : null;
    const advNorm = Math.min(1, Math.max(0, (challenge - 35) / 65));
    const shieldProb = adv ? (0.55 + 0.42 * advNorm) : 0; // 55%..97% anti-camping resistance!
    const isCampingShortcut = (u, v) => {
      if (!adv || !u || !v) return false;
      const pu = adv.nearPlayer.get(u);
      const pv = adv.nearPlayer.get(v);
      if (pu === undefined && pv === undefined) return false;
      const du = adv.distToGoal.get(u);
      const dv = adv.distToGoal.get(v);
      if (du === undefined || dv === undefined) return false;
      return Math.abs(du - dv) >= 3;
    };

    const edgesBefore = this.getUniqueInternalEdges();
    const beforeOpen = new Map();
    for (let i = 0; i < edgesBefore.length; i++) {
      const e = edgesBefore[i];
      beforeOpen.set(e.key, e.u.walls.get(e.dir) === false);
    }

    const trailEdgeKeys = new Set();
    for (let i = 0; i < pathHistory.length - 1; i++) {
      const a = pathHistory[i], b = pathHistory[i + 1];
      trailEdgeKeys.add(a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`);
    }

    // Snapshot old walls for clean lane/ring shifts
    const oldWalls = new Map();
    for (let i = 0; i < this.cells.length; i++) {
      const c = this.cells[i];
      oldWalls.set(c, new Map(c.walls));
    }

    const activeLanes = [];
    const parity = laneTick % 2;
    const shiftAll = challenge >= 75;

    // --- PART A: Sliding River Lanes / Rotating Concentric Gears ---
    if (this.meshType === 'square' && !this.hasWeave) {
      const grid2D = Array.from({ length: this.rows }, () => new Array(this.cols).fill(null));
      for (let c of this.cells) {
        if (!c.isUnder && c.row >= 0 && c.row < this.rows && c.col >= 0 && c.col < this.cols) {
          grid2D[c.row][c.col] = c;
        }
      }

      for (let r = 0; r < this.rows; r++) {
        if (!shiftAll && (r % 2 !== parity)) continue;
        const dirSign = (r % 2 === 0) ? 1 : -1;
        activeLanes.push({ index: r, dir: dirSign });

        for (let c = 0; c < this.cols - 1; c++) {
          const cell = grid2D[r][c];
          const nb = grid2D[r][c + 1];
          if (!cell || !nb || cell.neighbors.get('right') !== nb) continue;
          if (cell === playerCell || nb === playerCell || cell.isOver || nb.isOver) continue;
          const srcC = c - dirSign;
          let isWall;
          if (srcC >= 0 && srcC < this.cols - 1 && grid2D[r][srcC]) {
            isWall = oldWalls.get(grid2D[r][srcC]).get('right') !== false;
          } else {
            const { nx, ny } = this.getNormalizedCellCoords(cell);
            isWall = this.evalFluidWaveField(nx, ny, phase) < 0.48;
          }
          if (!isWall && (oldWalls.get(cell).get('right') !== false) && isCampingShortcut(cell, nb) && Math.random() < shieldProb) {
            isWall = true; // Anti-camping: resist opening shortcut walls right in front of the player!
          }
          this.setWallSymmetric(cell, 'right', isWall);
        }
      }
    } else if (this.isPolarMesh()) {
      const ringsMap = new Map();
      for (let c of this.cells) {
        if (c.row === 0) continue;
        if (!ringsMap.has(c.row)) ringsMap.set(c.row, []);
        ringsMap.get(c.row)[c.col] = c;
      }

      for (let [r, ringArr] of ringsMap.entries()) {
        if (!shiftAll && (r % 2 !== parity)) continue;
        const nS = ringArr.length;
        const dirSign = (r % 2 === 1) ? 1 : -1; // Alternating CW / CCW planetary gear rings
        activeLanes.push({ index: r, dir: dirSign });

        for (let s = 0; s < nS; s++) {
          const cell = ringArr[s];
          const srcS = (s - dirSign + nS) % nS;
          const srcCell = ringArr[srcS];
          const cwNb = cell.neighbors.get('cw');
          if (cwNb && cell !== playerCell && cwNb !== playerCell) {
            const isWallCw = oldWalls.get(srcCell).get('cw') !== false;
            this.setWallSymmetric(cell, 'cw', isWallCw);
          }
          const inNb = cell.neighbors.get('in');
          if (inNb && cell !== playerCell && inNb !== playerCell) {
            const isWallIn = oldWalls.get(srcCell).get('in') !== false;
            this.setWallSymmetric(cell, 'in', isWallIn);
          }
        }
      }
    } else if (this.meshType === 'hexagon') {
      const rowsMap = new Map();
      for (let c of this.cells) {
        if (!rowsMap.has(c.r)) rowsMap.set(c.r, []);
        rowsMap.get(c.r).push(c);
      }
      for (let [r, rowCells] of rowsMap.entries()) {
        const normR = r + (this.hexRadius || 2);
        if (!shiftAll && (normR % 2 !== parity)) continue;
        rowCells.sort((a, b) => a.q - b.q);
        const dirSign = (normR % 2 === 0) ? 1 : -1;
        activeLanes.push({ index: r, dir: dirSign });

        for (let i = 0; i < rowCells.length - 1; i++) {
          const cell = rowCells[i];
          const nb = rowCells[i + 1];
          if (cell === playerCell || nb === playerCell) continue;
          const srcIdx = i - dirSign;
          let isWall;
          if (srcIdx >= 0 && srcIdx < rowCells.length - 1) {
            isWall = oldWalls.get(rowCells[srcIdx]).get('right') !== false;
          } else {
            const { nx, ny } = this.getNormalizedCellCoords(cell);
            isWall = this.evalFluidWaveField(nx, ny, phase) < 0.48;
          }
          if (!isWall && (oldWalls.get(cell).get('right') !== false) && isCampingShortcut(cell, nb) && Math.random() < shieldProb) {
            isWall = true; // Anti-camping: resist opening shortcut walls right in front of the player!
          }
          this.setWallSymmetric(cell, 'right', isWall);
        }
      }
    } else if (this.shape === 'triangle') {
      const rowsMap = new Map();
      for (let c of this.cells) {
        if (!rowsMap.has(c.row)) rowsMap.set(c.row, []);
        rowsMap.get(c.row)[c.col] = c;
      }
      for (let [r, rowArr] of rowsMap.entries()) {
        if (r === 0 || (!shiftAll && (r % 2 !== parity))) continue;
        const dirSign = (r % 2 === 0) ? 1 : -1;
        activeLanes.push({ index: r, dir: dirSign });
        const len = rowArr.length;
        for (let c = 0; c < len - 1; c++) {
          const cell = rowArr[c];
          const nb = rowArr[c + 1];
          if (cell === playerCell || nb === playerCell) continue;
          const srcC = c - dirSign * 2;
          let isWall;
          if (srcC >= 0 && srcC < len - 1) {
            isWall = oldWalls.get(rowArr[srcC]).get('right') !== false;
          } else {
            const { nx, ny } = this.getNormalizedCellCoords(cell);
            isWall = this.evalFluidWaveField(nx, ny, phase) < 0.48;
          }
          if (!isWall && (oldWalls.get(cell).get('right') !== false) && isCampingShortcut(cell, nb) && Math.random() < shieldProb) {
            isWall = true; // Anti-camping: resist opening shortcut walls right in front of the player!
          }
          this.setWallSymmetric(cell, 'right', isWall);
        }
      }
    }

    // --- PART B: Living Wave / Game-of-Life Field Wall Morphing across Whole Board ---
    const x = Math.min(1, Math.max(0, challenge / 100));
    const waveMutationProb = 0.16 + 0.24 * x;
    const openThreshold = 0.68 - 0.08 * x;
    const closeThreshold = 0.32 + 0.08 * x;

    const countOpenDeg = (cell) => {
      let deg = 0;
      for (let [d, nb] of cell.neighbors.entries()) {
        if (nb && cell.walls.get(d) === false) deg++;
      }
      return deg;
    };

    for (let i = 0; i < edgesBefore.length; i++) {
      const e = edgesBefore[i];
      if (e.u === playerCell || e.v === playerCell) continue;
      if (e.u.isOver || e.u.isUnder || e.v.isOver || e.v.isUnder) continue;
      if (this.turnstileEdgeKeys && this.turnstileEdgeKeys.has(e.key)) continue;
      if ((e.u === playerCell && e.v === this.endCell) || (e.v === playerCell && e.u === this.endCell)) continue;
      if (Math.random() > waveMutationProb) continue;

      const cu = this.getNormalizedCellCoords(e.u);
      const cv = this.getNormalizedCellCoords(e.v);
      const wVal = this.evalFluidWaveField((cu.nx + cv.nx) * 0.5, (cu.ny + cv.ny) * 0.5, phase);
      const currentlyOpen = (e.u.walls.get(e.dir) === false);
      const sumDeg = countOpenDeg(e.u) + countOpenDeg(e.v);

      // Cellular rule modulated by the traveling wave front + adversarial rerouting:
      // - Anti-camping: resist opening closed walls near the player that shortcut toward the goal
      // - Adversarial cut: preferentially seal upcoming open doorways along the player's current solution path!
      if (!currentlyOpen && wVal > openThreshold && sumDeg <= 4) {
        if (isCampingShortcut(e.u, e.v) && Math.random() < shieldProb) {
          continue;
        }
        this.setWallSymmetric(e.u, e.dir, false);
      } else if (currentlyOpen && adv && adv.solAheadKeys.has(e.key) && Math.random() < (0.35 + 0.45 * advNorm)) {
        this.setWallSymmetric(e.u, e.dir, true);
      } else if (currentlyOpen && wVal < closeThreshold && sumDeg >= 4) {
        this.setWallSymmetric(e.u, e.dir, true);
      }
    }

    // --- PART C: Guarantee 100% Connectivity & Authentic Maze Wall Density ---
    this.ensureMazeConnected(playerCell, loops, phase, trailEdgeKeys, adv);
    this.originDirty = true;
    this.wallSnakesDirty = true;

    const opened = [];
    const closed = [];
    for (let i = 0; i < edgesBefore.length; i++) {
      const e = edgesBefore[i];
      const wasOpen = beforeOpen.get(e.key);
      const nowOpen = (e.u.walls.get(e.dir) === false);
      if (!wasOpen && nowOpen) opened.push({ from: e.u, to: e.v, dir: e.dir });
      else if (wasOpen && !nowOpen) closed.push({ from: e.u, to: e.v, dir: e.dir });
    }

    return { opened, closed, activeLanes };
  }

  // Returns the downstream cell (direction the River Drift flows) for any cell on all 6 shapes
  getRiverDownstreamCell(cell) {
    if (!cell) return null;
    if (this.isPolarMesh()) {
      if (cell.row === 0) return null;
      return cell.neighbors.get('cw') || null;
    }
    if (this.shape === 'square' || this.shape === 'rectangle') {
      return cell.neighbors.get('right') || null;
    }
    if (this.shape === 'hexagon') {
      return cell.neighbors.get('right') || null;
    }
    if (this.shape === 'triangle') {
      const r1 = cell.neighbors.get('right');
      return r1 ? (r1.neighbors.get('right') || null) : null;
    }
    return null;
  }

  // Returns the upstream cell (where walls drift FROM) for any cell on all 6 shapes
  getRiverUpstreamCell(cell) {
    if (!cell) return null;
    if (this.isPolarMesh()) {
      if (cell.row === 0) return null;
      return cell.neighbors.get('ccw') || null;
    }
    if (this.shape === 'square' || this.shape === 'rectangle') {
      return cell.neighbors.get('left') || null;
    }
    if (this.shape === 'hexagon') {
      return cell.neighbors.get('left') || null;
    }
    if (this.shape === 'triangle') {
      const l1 = cell.neighbors.get('left');
      return l1 ? (l1.neighbors.get('left') || null) : null;
    }
    return null;
  }

  // Returns the far-upstream (leftmost) cell on the same row when a drifting marker wraps around
  getRiverWrapUpstreamCell(cell) {
    if (!cell) return null;
    if (this.isPolarMesh()) {
      return this.getRiverDownstreamCell(cell) || cell;
    }
    let cur = cell;
    let guard = 0;
    while (guard++ < 100) {
      const up = this.getRiverUpstreamCell(cur);
      if (!up || up === cur) break;
      cur = up;
    }
    return cur;
  }

  // True if `cell` is pinned against the downstream border and a solid upstream wall is sliding into it
  hasIncomingRiverCrushWall(cell) {
    if (!cell) return false;
    if (this.isPolarMesh()) return false; // Polar vortex wraps seamlessly
    if (this.getRiverDownstreamCell(cell)) return false; // Not pinned; cell drifts freely with the current
    const leftNb = cell.neighbors.get('left');
    if (!leftNb) return false;
    if (cell.walls.get('left') !== false) return true;
    if (this.shape === 'triangle') {
      const left2 = leftNb.neighbors.get('left');
      if (left2 && leftNb.walls.get('left') !== false) return true;
    }
    return false;
  }

  // Dissolves the incoming upstream wall when a player is pinned at the downstream edge in Kids Mode (<50%)
  dissolveIncomingRiverWall(cell) {
    if (!cell || this.isPolarMesh()) return false;
    if (this.getRiverDownstreamCell(cell)) return false;
    let dissolved = false;
    const leftNb = cell.neighbors.get('left');
    if (leftNb && cell.walls.get('left') !== false) {
      this.setWallSymmetric(cell, 'left', false);
      dissolved = true;
    }
    if (this.shape === 'triangle' && leftNb) {
      const left2 = leftNb.neighbors.get('left');
      if (left2 && leftNb.walls.get('left') !== false) {
        this.setWallSymmetric(leftNb, 'left', false);
        dissolved = true;
      }
    }
    return dissolved;
  }

  // Fluid Style 2: River Drift (Scrolling Current)
  // Shifts the ENTIRE maze wall structure 1 coherent step downstream (matching the 60fps
  // continuous visual glide), carries player, trail, Start, and Goal smoothly with the water,
  // feeds fresh wave-coherent corridors from upstream, and guarantees 100% connectivity!
  stepFluidRiverDrift(phase = 0, playerCell = null, pathHistory = [], loops = false, challenge = 50) {
    if (!this.cells || this.cells.length < 4) {
      return { opened: [], closed: [], nextPlayerCell: playerCell, shiftedPathHistory: pathHistory, playerDrifted: false };
    }

    const edges = this.getUniqueInternalEdges();
    const beforeOpen = new Map();
    for (let i = 0; i < edges.length; i++) {
      beforeOpen.set(edges[i].key, edges[i].u.walls.get(edges[i].dir) === false);
    }

    const oldWalls = new Map();
    for (let i = 0; i < this.cells.length; i++) {
      oldWalls.set(this.cells[i], new Map(this.cells[i].walls));
    }

    const isPolar = this.isPolarMesh();

    // Copy every wall from its upstream lattice counterpart
    for (let i = 0; i < edges.length; i++) {
      const { u, dir, v } = edges[i];

      if (isPolar) {
        // Polar rings rotate clockwise (+1 sector per wrap):
        // Each outer-ring cell owns its 'cw' spoke and 'in' arc seamlessly
        const outer = (u.row >= v.row) ? u : v;
        const inner = (outer === u) ? v : u;
        if (outer.row === 0) continue;

        const upOuter = this.getRiverUpstreamCell(outer);
        if (outer.row === inner.row) {
          // CW/CCW spoke on same ring
          const cwCell = (u.neighbors.get('cw') === v) ? u : v;
          const upCw = this.getRiverUpstreamCell(cwCell);
          const isWall = upCw ? (oldWalls.get(upCw).get('cw') !== false) : true;
          this.setWallSymmetric(cwCell, 'cw', isWall);
        } else {
          // Radial 'in' arc between outer ring and inner ring
          const isWall = upOuter ? (oldWalls.get(upOuter).get('in') !== false) : true;
          this.setWallSymmetric(outer, 'in', isWall);
        }
        continue;
      }

      const uUp = this.getRiverUpstreamCell(u);
      const vUp = this.getRiverUpstreamCell(v);
      let isWall;
      if (uUp && vUp && uUp.neighbors.get(dir) === vUp) {
        isWall = oldWalls.get(uUp).get(dir) !== false;
      } else {
        // Fresh upstream inflow corridors entering the board smoothly
        const cu = this.getNormalizedCellCoords(u);
        const cv = this.getNormalizedCellCoords(v);
        const w = this.evalFluidWaveField((cu.nx + cv.nx) * 0.5, (cu.ny + cv.ny) * 0.5, phase);
        isWall = (w + (Math.random() - 0.5) * 0.35) < 0.52;
      }
      this.setWallSymmetric(u, dir, isWall);
    }

    // Carry player & trail smoothly downstream with the moving corridor (unless pinned at edge)
    const downPlayer = this.getRiverDownstreamCell(playerCell);
    const nextPlayerCell = downPlayer || playerCell;
    const playerDrifted = Boolean(downPlayer && downPlayer !== playerCell);

    // Drift Start & Goal smoothly along with the river current so walls never slice through them!
    if (this.startCell) {
      const nextStart = this.getRiverDownstreamCell(this.startCell) || this.getRiverWrapUpstreamCell(this.startCell);
      if (nextStart) this.startCell = nextStart;
    }
    if (this.endCell) {
      const downGoal = this.getRiverDownstreamCell(this.endCell);
      if (downGoal) {
        this.endCell = downGoal;
      } else {
        let wrapGoal = this.getRiverWrapUpstreamCell(this.endCell);
        if (wrapGoal === nextPlayerCell && wrapGoal) {
          wrapGoal = wrapGoal.neighbors.get('down') || wrapGoal.neighbors.get('up') || wrapGoal;
        }
        if (wrapGoal) this.endCell = wrapGoal;
      }
    }

    const shiftedPathHistory = [];
    if (pathHistory && pathHistory.length > 0) {
      for (let i = 0; i < pathHistory.length; i++) {
        const dc = this.getRiverDownstreamCell(pathHistory[i]);
        if (dc) {
          if (shiftedPathHistory.length === 0 || shiftedPathHistory[shiftedPathHistory.length - 1] !== dc) {
            shiftedPathHistory.push(dc);
          }
        }
      }
    }
    if (nextPlayerCell) {
      if (shiftedPathHistory.length === 0) {
        shiftedPathHistory.push(nextPlayerCell);
      } else if (shiftedPathHistory[shiftedPathHistory.length - 1] !== nextPlayerCell) {
        shiftedPathHistory.push(nextPlayerCell);
      }
    }

    const trailEdgeKeys = new Set();
    for (let i = 0; i < shiftedPathHistory.length - 1; i++) {
      const a = shiftedPathHistory[i], b = shiftedPathHistory[i + 1];
      trailEdgeKeys.add(a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`);
    }

    // Keep 100% single connected component and authentic maze density after drift
    this.ensureMazeConnected(nextPlayerCell, loops, phase, trailEdgeKeys);

    // Kids Mode (< 50%): ensure any incoming wall at the downstream edge always dissolves so it never passes through the player
    if (challenge < 50 && nextPlayerCell) {
      this.dissolveIncomingRiverWall(nextPlayerCell);
    }

    this.originDirty = true;

    const opened = [];
    const closed = [];
    for (let i = 0; i < edges.length; i++) {
      const e = edges[i];
      const wasOpen = beforeOpen.get(e.key);
      const nowOpen = (e.u.walls.get(e.dir) === false);
      if (!wasOpen && nowOpen) opened.push({ from: e.u, to: e.v, dir: e.dir });
      else if (wasOpen && !nowOpen) closed.push({ from: e.u, to: e.v, dir: e.dir });
    }

    return { opened, closed, nextPlayerCell, shiftedPathHistory, playerDrifted };
  }

  // Fluid Style 3: Paint Swirl (Two Liquid Paints Mixing in Water)
  // Gently splits & coalesces paint tendrils in vortex shear zones while keeping 100% connectivity,
  // complementing the continuous 60fps incompressible multi-vortex liquid marbling in Renderer2D.
  stepFluidPaintSwirl(phase = 0, playerCell = null, pathHistory = [], challenge = 50) {
    const x = Math.min(1, Math.max(0, challenge / 100));
    const swaps = Math.max(1, Math.round(1 + 4 * Math.pow(x, 1.2)));
    const res = this.shiftWalls(swaps, playerCell, pathHistory);
    return res;
  }

  // --- PHYSICAL SLIDING WALLS (Universal Mesh-Based Multi-Axis Sliding Lanes / Cryptex Rings) ---
  // Works seamlessly across ALL 6 shapes AND ALL custom meshes (`square`, `hexagon`, `triangle`,
  // `polar_circle`, `polar_star`), aligned to any wall face of the active mesh!
  static getSlideAxesForMesh(meshType = 'square') {
    if (meshType === 'hexagon') {
      return [
        { id: 'hex_0', label: '→ 0°', title: 'Slide aligned to horizontal hex faces (0°)' },
        { id: 'hex_1', label: '↘ 60°', title: 'Slide aligned to 60° diagonal hex faces' },
        { id: 'hex_2', label: '↙ 120°', title: 'Slide aligned to 120° diagonal hex faces' },
        { id: 'hex_3', label: '← 180°', title: 'Slide aligned to horizontal hex faces (reversed)' },
        { id: 'hex_4', label: '↖ 240°', title: 'Slide aligned to 240° diagonal hex faces (reversed)' },
        { id: 'hex_5', label: '↗ 300°', title: 'Slide aligned to 300° diagonal hex faces (reversed)' }
      ];
    }
    if (meshType === 'triangle') {
      return [
        { id: 'tri_0', label: '━ Base', title: 'Slide horizontally aligned to the base wall' },
        { id: 'tri_1', label: '╱ Left', title: 'Slide diagonally aligned to the left slope' },
        { id: 'tri_2', label: '╲ Right', title: 'Slide diagonally aligned to the right slope' }
      ];
    }
    if (Grid.isPolarMesh(meshType)) {
      return [
        { id: 'ring_alt', label: '↻ Alt', title: 'Alternating clockwise & counter-clockwise rings' },
        { id: 'ring_rev', label: '⟲ Flip', title: 'Reversed alternating ring rotation' },
        { id: 'ring_step', label: '⚡ Skip', title: 'Every second ring spins while alternating rings hold steady' }
      ];
    }
    return [
      { id: 'horiz', label: '↔ Horiz', title: 'Rows slide horizontally (aligned to top & bottom walls)' },
      { id: 'vert', label: '↕ Vert', title: 'Columns slide vertically (aligned to left & right walls)' }
    ];
  }

  normalizeSlideAxis(slideAxis = null) {
    const opts = Grid.getSlideAxesForMesh(this.meshType);
    if (slideAxis && opts.some(o => o.id === slideAxis)) return slideAxis;
    return opts[0].id;
  }

  getHexSlideSpec(slideAxis = null) {
    const ax = this.normalizeSlideAxis(slideAxis || this.slideAxis);
    const idx = parseInt(ax.replace('hex_', ''), 10) || 0;
    const base = ((idx % 3) + 3) % 3;
    const flip = idx >= 3 ? -1 : 1;
    if (base === 1) {
      return {
        axis: ax, flip,
        fwdDir: 'down-right', bwdDir: 'up-left',
        seamA: 'down-left', seamB: 'left',
        sideFwd: 1, sideA: 2, sideB: 3,
        laneOf: (c) => c.q, posOf: (c) => c.r,
        nextLaneDelta: -1, ux: 0.5, uy: 0.8660254
      };
    }
    if (base === 2) {
      return {
        axis: ax, flip,
        fwdDir: 'down-left', bwdDir: 'up-right',
        seamA: 'left', seamB: 'up-left',
        sideFwd: 2, sideA: 3, sideB: 4,
        laneOf: (c) => (c.q + c.r), posOf: (c) => c.r,
        nextLaneDelta: -1, ux: -0.5, uy: 0.8660254
      };
    }
    return {
      axis: ax, flip,
      fwdDir: 'right', bwdDir: 'left',
      seamA: 'down-right', seamB: 'down-left',
      sideFwd: 0, sideA: 1, sideB: 2,
      laneOf: (c) => c.r, posOf: (c) => c.q,
      nextLaneDelta: 1, ux: 1, uy: 0
    };
  }

  getTriSlideSpec(slideAxis = null) {
    const ax = this.normalizeSlideAxis(slideAxis || this.slideAxis);
    if (ax === 'tri_1') {
      return {
        axis: ax,
        uFwd: 'down', iFwd: 'left',
        uBwd: 'right', iBwd: 'up',
        seamDir: 'left', seamInvDir: 'right',
        ux: -0.5, uy: 0.8660254,
        nx: -0.8660254, ny: -0.5
      };
    }
    if (ax === 'tri_2') {
      return {
        axis: ax,
        uFwd: 'down', iFwd: 'right',
        uBwd: 'left', iBwd: 'up',
        seamDir: 'right', seamInvDir: 'left',
        ux: 0.5, uy: 0.8660254,
        nx: 0.8660254, ny: -0.5
      };
    }
    return {
      axis: 'tri_0',
      uFwd: 'right', iFwd: 'right',
      uBwd: 'left', iBwd: 'left',
      seamDir: 'down', seamInvDir: 'up',
      ux: 1, uy: 0,
      nx: 0, ny: 1
    };
  }

  getSlidingLaneDir(cell) {
    if (!cell) return 0;
    if (this._cellSlideSeg && this._cellSlideSeg.has(cell)) {
      return this._cellSlideSeg.get(cell).dir;
    }
    const ax = this.normalizeSlideAxis(this.slideAxis);
    if (this.isPolarMesh()) {
      if (cell.row === 0) return 0;
      if (ax === 'ring_rev') return (cell.row % 2 === 1) ? -1 : 1;
      if (ax === 'ring_step') return (cell.row % 2 === 1) ? 1 : 0;
      return (cell.row % 2 === 1) ? 1 : -1;
    }
    if (this.meshType === 'hexagon') {
      const spec = this.getHexSlideSpec(ax);
      const lane = spec.laneOf(cell) + (this.hexRadius || 2) * 2;
      return ((lane % 2 === 0) ? 1 : -1) * spec.flip;
    }
    if (this.meshType === 'triangle') {
      if (cell.row === 0 && !this.isCustomMesh && ax === 'tri_0') return 0;
      return (cell.row % 2 === 0) ? 1 : -1;
    }
    const lane = ax === 'vert' ? cell.col : cell.row;
    return (lane % 2 === 0) ? 1 : -1;
  }

  // Builds universal mesh-aware contiguous sliding lane segments with SPARSE ALIGNMENT GATES!
  initSlidingLanes(challenge = 50, slideAxis = null) {
    if (!this.cells || this.cells.length < 4 || this.hasWeave) {
      this.slidingInitialized = false;
      return;
    }
    this.slideAxis = this.normalizeSlideAxis(slideAxis || this.slideAxis);
    this.slidingWrapWalls = new Map();
    this._cellSlideSeg = new Map();
    this._slidingSegments = [];
    this._slidingLaneMap = new Map();

    const chal = Math.min(100, Math.max(0, typeof challenge === 'number' ? challenge : 50));
    const chalNorm = chal / 100;

    if (this.meshType === 'square') {
      const isVert = (this.slideAxis === 'vert');
      const fwdDir = isVert ? 'down' : 'right';
      const bwdDir = isVert ? 'up' : 'left';
      const seamDir = isVert ? 'right' : 'down';
      const laneOf = (c) => (isVert ? c.col : c.row);
      const posOf = (c) => (isVert ? c.row : c.col);

      const byLane = new Map();
      for (const c of this.cells) {
        const l = laneOf(c);
        if (!byLane.has(l)) byLane.set(l, []);
        byLane.get(l).push(c);
      }

      const targetGateRatio = 0.36 - 0.27 * Math.pow(chalNorm, 1.15);

      for (const [laneIdx, laneCells] of byLane.entries()) {
        laneCells.sort((a, b) => posOf(a) - posOf(b));
        // Split into contiguous connected runs (handles native squares AND masked custom circles/stars!)
        let run = [];
        const flushRun = () => {
          if (run.length === 0) return;
          const len = run.length;
          const dir = len > 1 ? ((laneIdx % 2 === 0) ? 1 : -1) : 0;
          const seg = {
            id: this._slidingSegments.length,
            laneIdx,
            dir,
            cells: run.slice(),
            fwdDir,
            bwdDir,
            seamDir,
            minPos: posOf(run[0]),
            maxPos: posOf(run[len - 1]),
            wrapWall: len > 1 ? (Math.random() < (0.45 + 0.30 * chalNorm)) : true
          };
          this._slidingSegments.push(seg);
          this.slidingWrapWalls.set(seg.id, seg.wrapWall);
          if (!this._slidingLaneMap.has(laneIdx)) this._slidingLaneMap.set(laneIdx, []);
          this._slidingLaneMap.get(laneIdx).push(seg);
          for (let i = 0; i < len; i++) this._cellSlideSeg.set(run[i], seg);

          // Keep intra-lane corridors reasonably navigable (~50% open) so players ride along lanes
          let openFwd = 0;
          for (let i = 0; i < len - 1; i++) {
            if (run[i].walls.get(fwdDir) === false) openFwd++;
          }
          const minOpenH = Math.max(1, Math.floor(len * 0.50));
          for (let i = 0; i < len - 1 && openFwd < minOpenH; i++) {
            if (run[i].walls.get(fwdDir) !== false && Math.random() < 0.65) {
              this.setWallSymmetric(run[i], fwdDir, false);
              openFwd++;
            }
          }

          // Enforce sparse alignment gates on cross-lane seam (`down` for horiz, `right` for vert)!
          const seamEligible = [];
          const seamOpen = [];
          for (let i = 0; i < len; i++) {
            if (run[i].neighbors.has(seamDir)) {
              seamEligible.push(run[i]);
              if (run[i].walls.get(seamDir) === false) seamOpen.push(run[i]);
            }
          }
          if (seamEligible.length > 0) {
            const maxGates = Math.max(1, Math.min(
              Math.max(1, Math.floor(seamEligible.length * 0.42)),
              Math.round(seamEligible.length * targetGateRatio)
            ));
            const minGates = chal >= 75 ? 1 : Math.min(2, maxGates);
            if (seamOpen.length > maxGates) {
              for (let i = seamOpen.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                const tmp = seamOpen[i]; seamOpen[i] = seamOpen[j]; seamOpen[j] = tmp;
              }
              for (const cell of seamOpen.slice(maxGates)) {
                this.setWallSymmetric(cell, seamDir, true);
              }
            } else if (seamOpen.length < minGates) {
              let openCnt = seamOpen.length;
              for (let i = 0; i < seamEligible.length && openCnt < minGates; i++) {
                const cell = seamEligible[(i * 3 + Math.abs(laneIdx)) % seamEligible.length];
                if (cell.walls.get(seamDir) !== false) {
                  this.setWallSymmetric(cell, seamDir, false);
                  openCnt++;
                }
              }
            }
          }
          run = [];
        };

        for (let i = 0; i < laneCells.length; i++) {
          const c = laneCells[i];
          if (run.length > 0 && run[run.length - 1].neighbors.get(fwdDir) !== c) {
            flushRun();
          }
          run.push(c);
        }
        flushRun();
      }
    } else if (this.isPolarMesh()) {
      const ringsMap = new Map();
      for (const c of this.cells) {
        if (!ringsMap.has(c.row)) ringsMap.set(c.row, []);
        ringsMap.get(c.row)[c.col] = c;
      }
      // Compact any sparse holes defensively
      for (const [r, arr] of ringsMap.entries()) {
        ringsMap.set(r, arr.filter(Boolean));
      }
      this._slidingRings = ringsMap;

      const targetGateRatio = 0.34 - 0.24 * Math.pow(chalNorm, 1.15);
      for (let r = 1; r < (this.rings || 4); r++) {
        const ringArr = ringsMap.get(r);
        if (!ringArr || ringArr.length === 0) continue;
        const nS = ringArr.length;
        const maxGates = Math.max(1, Math.round(nS * targetGateRatio));
        const minGates = chal >= 75 ? 1 : Math.min(2, maxGates);
        const openSecs = [];
        for (let s = 0; s < nS; s++) {
          if (ringArr[s] && ringArr[s].walls.get('in') === false) openSecs.push(s);
        }
        if (openSecs.length > maxGates) {
          for (let i = openSecs.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            const tmp = openSecs[i]; openSecs[i] = openSecs[j]; openSecs[j] = tmp;
          }
          for (const sIdx of openSecs.slice(maxGates)) {
            this.setWallSymmetric(ringArr[sIdx], 'in', true);
          }
        } else if (openSecs.length < minGates) {
          let openIn = openSecs.length;
          for (let s = 0; s < nS && openIn < minGates; s++) {
            const idx = (s * 3 + r) % nS;
            if (ringArr[idx] && ringArr[idx].walls.get('in') !== false) {
              this.setWallSymmetric(ringArr[idx], 'in', false);
              openIn++;
            }
          }
        }
      }
    } else if (this.meshType === 'hexagon') {
      const spec = this.getHexSlideSpec(this.slideAxis);
      const byLane = new Map();
      let minLane = Infinity, maxLane = -Infinity;
      for (const c of this.cells) {
        const l = spec.laneOf(c);
        if (l < minLane) minLane = l;
        if (l > maxLane) maxLane = l;
        if (!byLane.has(l)) byLane.set(l, []);
        byLane.get(l).push(c);
      }
      this._slidingHexSpec = spec;
      this._slidingHexLaneBounds = { minLane, maxLane };

      const targetGateRatio = 0.34 - 0.24 * Math.pow(chalNorm, 1.15);
      for (const [laneIdx, laneCells] of byLane.entries()) {
        laneCells.sort((a, b) => spec.posOf(a) - spec.posOf(b));
        let run = [];
        const flushHexRun = () => {
          if (run.length === 0) return;
          const len = run.length;
          const normL = laneIdx - minLane;
          const dir = len > 1 ? (((normL % 2 === 0) ? 1 : -1) * spec.flip) : 0;
          const hasNextLane = byLane.has(laneIdx + spec.nextLaneDelta);
          const seg = {
            id: this._slidingSegments.length,
            laneIdx,
            dir,
            cells: run.slice(),
            spec,
            hasNextLane,
            wrapWall: len > 1 ? (Math.random() < (0.45 + 0.30 * chalNorm)) : true
          };
          this._slidingSegments.push(seg);
          this.slidingWrapWalls.set(seg.id, seg.wrapWall);
          if (!this._slidingLaneMap.has(laneIdx)) this._slidingLaneMap.set(laneIdx, []);
          this._slidingLaneMap.get(laneIdx).push(seg);
          for (let i = 0; i < len; i++) this._cellSlideSeg.set(run[i], seg);

          // Keep intra-lane corridors navigable (~50% open)
          let openFwd = 0;
          for (let i = 0; i < len - 1; i++) {
            if (run[i].walls.get(spec.fwdDir) === false) openFwd++;
          }
          const minOpenH = Math.max(1, Math.floor(len * 0.50));
          for (let i = 0; i < len - 1 && openFwd < minOpenH; i++) {
            if (run[i].walls.get(spec.fwdDir) !== false && Math.random() < 0.65) {
              this.setWallSymmetric(run[i], spec.fwdDir, false);
              openFwd++;
            }
          }

          // Sparse cross-lane chevron gates on single-owner (seamA, seamB)
          if (hasNextLane) {
            const openSeam = [];
            for (const c of run) {
              if (c.neighbors.has(spec.seamA) && c.walls.get(spec.seamA) === false) openSeam.push({ c, d: spec.seamA });
              if (c.neighbors.has(spec.seamB) && c.walls.get(spec.seamB) === false) openSeam.push({ c, d: spec.seamB });
            }
            const maxGates = Math.max(1, Math.round(len * targetGateRatio));
            const minGates = chal >= 75 ? 1 : Math.min(2, maxGates);
            if (openSeam.length > maxGates) {
              for (let i = openSeam.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                const tmp = openSeam[i]; openSeam[i] = openSeam[j]; openSeam[j] = tmp;
              }
              for (const item of openSeam.slice(maxGates)) {
                this.setWallSymmetric(item.c, item.d, true);
              }
            } else if (openSeam.length < minGates) {
              let curOpen = openSeam.length;
              for (let i = 0; i < len && curOpen < minGates; i++) {
                const c = run[(i * 2 + Math.abs(laneIdx)) % len];
                const d = (i % 2 === 0) ? spec.seamA : spec.seamB;
                if (c.neighbors.has(d) && c.walls.get(d) !== false) {
                  this.setWallSymmetric(c, d, false);
                  curOpen++;
                }
              }
            }
          }
          run = [];
        };

        for (let i = 0; i < laneCells.length; i++) {
          const c = laneCells[i];
          if (run.length > 0 && run[run.length - 1].neighbors.get(spec.fwdDir) !== c) {
            flushHexRun();
          }
          run.push(c);
        }
        flushHexRun();
      }
      // Keep backwards-compatible _slidingHexRows map for any callers inspecting row arrays
      this._slidingHexRows = byLane;
    } else if (this.meshType === 'triangle') {
      const spec = this.getTriSlideSpec(this.slideAxis);
      this._slidingTriSpec = spec;
      const visited = new Set();

      const getBackNb = (c) => c.neighbors.get(c.isUpright ? spec.uBwd : spec.iBwd) || null;
      const getFwdNb = (c) => c.neighbors.get(c.isUpright ? spec.uFwd : spec.iFwd) || null;

      // Collect all ribbon starts (cells with no backward ribbon neighbor)
      const starts = [];
      for (const c of this.cells) {
        if (!getBackNb(c)) starts.push(c);
      }

      const targetGateRatio = 0.34 - 0.24 * Math.pow(chalNorm, 1.15);
      // Sort starts consistently by geometric lane coordinate perpendicular to slide vector
      const perpOf = (c) => {
        const px = c.customTriCols ? (c.col - (c.customTriCols - 1) / 2) * 0.5 : (c.col - c.row) * 0.5;
        const py = (c.row + 0.5) * 0.8660254;
        return -spec.uy * px + spec.ux * py;
      };
      starts.sort((a, b) => perpOf(a) - perpOf(b));

      let laneCounter = 0;
      for (const st of starts) {
        if (visited.has(st)) continue;
        const ribbon = [];
        let cur = st;
        while (cur && !visited.has(cur)) {
          visited.add(cur);
          ribbon.push(cur);
          cur = getFwdNb(cur);
        }
        const uprights = ribbon.filter(c => c.isUpright);
        const inverteds = ribbon.filter(c => !c.isUpright);
        const laneIdx = laneCounter++;
        const canSlide = uprights.length >= 2 && inverteds.length >= 1;
        const dir = canSlide ? ((laneIdx % 2 === 0) ? 1 : -1) : 0;

        const canWrapEnds = ribbon.length >= 2 && (ribbon[0].isUpright !== ribbon[ribbon.length - 1].isUpright);
        const initWrapClosed = canSlide ? (Math.random() < (0.45 + 0.30 * chalNorm)) : true;
        if (canSlide) {
          if (canWrapEnds) {
            if (ribbon[0].isUpright) {
              ribbon[0].walls.set(spec.uBwd, initWrapClosed);
              ribbon[ribbon.length - 1].walls.set(spec.iFwd, initWrapClosed);
            } else {
              ribbon[ribbon.length - 1].walls.set(spec.uFwd, initWrapClosed);
              ribbon[0].walls.set(spec.iBwd, initWrapClosed);
            }
          } else {
            // Non-wrapping ribbons starting/ending with an upright (e.g. U I U I U):
            // Never let outer-border undefined walls rotate into the interior as solid walls!
            if (ribbon[0].isUpright && !ribbon[0].neighbors.has(spec.uBwd)) {
              ribbon[0].walls.set(spec.uBwd, false);
            }
            const lastCell = ribbon[ribbon.length - 1];
            if (lastCell.isUpright && !lastCell.neighbors.has(spec.uFwd)) {
              lastCell.walls.set(spec.uFwd, false);
            }
          }
        }
        const hasSeamNeighbors = uprights.some(u => u.neighbors.has(spec.seamDir));

        const seg = {
          id: this._slidingSegments.length,
          laneIdx,
          dir,
          cells: ribbon,
          uprights,
          inverteds,
          spec,
          canWrapEnds,
          hasSeamNeighbors,
          wrapWall: initWrapClosed
        };
        this._slidingSegments.push(seg);
        this.slidingWrapWalls.set(seg.id, seg.wrapWall);
        for (const c of ribbon) this._cellSlideSeg.set(c, seg);

        // Keep intra-ribbon corridors navigable (~55% open)
        let openIntra = 0;
        for (let i = 0; i < ribbon.length - 1; i++) {
          const c = ribbon[i];
          const d = c.isUpright ? spec.uFwd : spec.iFwd;
          if (c.walls.get(d) === false) openIntra++;
        }
        const minIntra = Math.max(1, Math.floor((ribbon.length - 1) * 0.55));
        for (let i = 0; i < ribbon.length - 1 && openIntra < minIntra; i++) {
          const c = ribbon[i];
          const d = c.isUpright ? spec.uFwd : spec.iFwd;
          if (c.walls.get(d) !== false && Math.random() < 0.7) {
            this.setWallSymmetric(c, d, false);
            openIntra++;
          }
        }

        // Enforce sparse cross-ribbon seam gates on upright cells' `seamDir`
        const seamOpen = uprights.filter(u => u.neighbors.has(spec.seamDir) && u.walls.get(spec.seamDir) === false);
        const seamElig = uprights.filter(u => u.neighbors.has(spec.seamDir));
        if (seamElig.length > 0) {
          const maxGates = Math.max(1, Math.round(seamElig.length * targetGateRatio));
          const minGates = chal >= 75 ? 1 : Math.min(2, maxGates);
          if (seamOpen.length > maxGates) {
            for (let i = seamOpen.length - 1; i > 0; i--) {
              const j = Math.floor(Math.random() * (i + 1));
              const tmp = seamOpen[i]; seamOpen[i] = seamOpen[j]; seamOpen[j] = tmp;
            }
            for (const u of seamOpen.slice(maxGates)) {
              this.setWallSymmetric(u, spec.seamDir, true);
            }
          } else if (seamOpen.length < minGates) {
            let curOpen = seamOpen.length;
            for (let i = 0; i < seamElig.length && curOpen < minGates; i++) {
              const u = seamElig[(i * 2 + laneIdx) % seamElig.length];
              if (u.walls.get(spec.seamDir) !== false) {
                this.setWallSymmetric(u, spec.seamDir, false);
                curOpen++;
              }
            }
          }
        }
      }
    }

    this.slidingInitialized = true;
    this.ensureSlidingConnectivity();
  }

  // Guarantees 100% mathematical solvability in Sliding mode across ALL shapes, custom meshes,
  // and slide axes! Eliminates "sealed coffin" intra-lane pockets (where vertical walls isolate
  // a player or goal from a lane's open seam gates) by minimally opening intra-lane bridges
  // first (preserving sparse cross-lane gate difficulty), then cross-lane bridges if needed.
  ensureSlidingConnectivity() {
    if (!this.cells || this.cells.length < 2 || this.hasWeave) return;

    const buildAdjacency = () => {
      const adj = new Map();
      for (const c of this.cells) adj.set(c, new Set());
      const link = (a, b) => {
        if (a && b && a !== b && adj.has(a) && adj.has(b)) {
          adj.get(a).add(b);
          adj.get(b).add(a);
        }
      };

      if (this.meshType === 'square') {
        const isVert = (this.slideAxis === 'vert');
        const posOf = (c) => (isVert ? c.row : c.col);
        for (const seg of this._slidingSegments) {
          const len = seg.cells.length;
          for (let i = 0; i < len - 1; i++) {
            if (seg.cells[i].walls.get(seg.fwdDir) === false) link(seg.cells[i], seg.cells[i + 1]);
          }
          if (len > 1 && !seg.wrapWall) link(seg.cells[0], seg.cells[len - 1]);

          const nextSegs = this._slidingLaneMap.get(seg.laneIdx + 1) || [];
          for (const c of seg.cells) {
            if (c.walls.get(seg.seamDir) !== false) continue;
            for (const nSeg of nextSegs) {
              if (seg.dir !== 0 && nSeg.dir !== 0) {
                if (seg.minPos <= nSeg.maxPos && nSeg.minPos <= seg.maxPos) {
                  for (const nc of nSeg.cells) link(c, nc);
                }
              } else if (seg.dir !== 0 && nSeg.dir === 0) {
                for (const nc of nSeg.cells) {
                  if (posOf(nc) >= seg.minPos && posOf(nc) <= seg.maxPos) link(c, nc);
                }
              } else if (seg.dir === 0 && nSeg.dir !== 0) {
                const cp = posOf(c);
                if (cp >= nSeg.minPos && cp <= nSeg.maxPos) {
                  for (const nc of nSeg.cells) link(c, nc);
                }
              } else {
                const nb = c.neighbors.get(seg.seamDir);
                if (nb && this._cellSlideSeg.get(nb) === nSeg) link(c, nb);
              }
            }
          }
        }
      } else if (this.meshType === 'hexagon') {
        const spec = this._slidingHexSpec;
        if (!spec) return adj;
        const projOf = (c) => (c.q + c.r * 0.5) * spec.ux + (c.r * 0.8660254) * spec.uy;
        for (const seg of this._slidingSegments) {
          const len = seg.cells.length;
          if (len === 0) continue;
          for (let i = 0; i < len - 1; i++) {
            if (seg.cells[i].walls.get(spec.fwdDir) === false) link(seg.cells[i], seg.cells[i + 1]);
          }
          if (len > 1 && !seg.wrapWall) link(seg.cells[0], seg.cells[len - 1]);

          const segMin = projOf(seg.cells[0]) - 0.55;
          const segMax = projOf(seg.cells[len - 1]) + 0.55;
          const nextSegs = this._slidingLaneMap.get(seg.laneIdx + spec.nextLaneDelta) || [];
          for (const c of seg.cells) {
            const hasA = (c.walls.get(spec.seamA) === false);
            const hasB = (c.walls.get(spec.seamB) === false);
            if (!hasA && !hasB) continue;
            for (const nSeg of nextSegs) {
              if (nSeg.cells.length === 0) continue;
              const nMin = projOf(nSeg.cells[0]) - 0.55;
              const nMax = projOf(nSeg.cells[nSeg.cells.length - 1]) + 0.55;
              if (seg.dir !== 0 && nSeg.dir !== 0) {
                if (segMin <= nMax && nMin <= segMax) {
                  for (const nc of nSeg.cells) link(c, nc);
                }
              } else if (seg.dir !== 0 && nSeg.dir === 0) {
                for (const nc of nSeg.cells) {
                  const np = projOf(nc);
                  if (np >= segMin && np <= segMax) link(c, nc);
                }
              } else if (seg.dir === 0 && nSeg.dir !== 0) {
                const cp = projOf(c);
                if (cp >= nMin && cp <= nMax) {
                  for (const nc of nSeg.cells) link(c, nc);
                }
              } else {
                if (hasA) {
                  const nbA = c.neighbors.get(spec.seamA);
                  if (nbA && this._cellSlideSeg.get(nbA) === nSeg) link(c, nbA);
                }
                if (hasB) {
                  const nbB = c.neighbors.get(spec.seamB);
                  if (nbB && this._cellSlideSeg.get(nbB) === nSeg) link(c, nbB);
                }
              }
            }
          }
        }
      } else if (this.meshType === 'triangle') {
        const spec = this._slidingTriSpec;
        if (!spec) return adj;
        const triBase = (c) => ({
          x: c.customTriCols ? (c.col - (c.customTriCols - 1) / 2) * 0.5 : (c.col - c.row) * 0.5,
          y: (c.row + (c.isUpright ? (2 / 3) : (1 / 3))) * 0.8660254
        });
        for (const seg of this._slidingSegments) {
          const len = seg.cells.length;
          for (let i = 0; i < len - 1; i++) {
            const c = seg.cells[i];
            const d = c.isUpright ? spec.uFwd : spec.iFwd;
            if (c.walls.get(d) === false) link(c, seg.cells[i + 1]);
          }
          if (seg.canWrapEnds && len >= 2) {
            const first = seg.cells[0];
            const dWrap = first.isUpright ? spec.uBwd : spec.iBwd;
            if (first.walls.get(dWrap) === false) link(first, seg.cells[len - 1]);
          }
          if (seg.uprights.length === 0) continue;
          const uPts = seg.uprights.map(triBase);
          let uMin = Infinity, uMax = -Infinity;
          for (const p of uPts) {
            const t = p.x * spec.ux + p.y * spec.uy;
            if (t < uMin) uMin = t;
            if (t > uMax) uMax = t;
          }
          uMin -= 0.55; uMax += 0.55;
          const uNorm = uPts[0].x * spec.nx + uPts[0].y * spec.ny;

          for (const u of seg.uprights) {
            if (u.walls.get(spec.seamDir) !== false) continue;
            const upBase = triBase(u);
            const upTang = upBase.x * spec.ux + upBase.y * spec.uy;
            for (const oSeg of this._slidingSegments) {
              if (oSeg === seg || oSeg.inverteds.length === 0) continue;
              const iPts = oSeg.inverteds.map(triBase);
              const iNorm = iPts[0].x * spec.nx + iPts[0].y * spec.ny;
              if (Math.abs((iNorm - uNorm) - 0.57735) > 0.14) continue;
              let iMin = Infinity, iMax = -Infinity;
              for (const p of iPts) {
                const t = p.x * spec.ux + p.y * spec.uy;
                if (t < iMin) iMin = t;
                if (t > iMax) iMax = t;
              }
              iMin -= 0.55; iMax += 0.55;
              if (seg.dir !== 0 && oSeg.dir !== 0) {
                if (uMin <= iMax && iMin <= uMax) {
                  for (const inv of oSeg.inverteds) link(u, inv);
                }
              } else if (seg.dir !== 0 && oSeg.dir === 0) {
                for (let k = 0; k < oSeg.inverteds.length; k++) {
                  const t = iPts[k].x * spec.ux + iPts[k].y * spec.uy;
                  if (t >= uMin && t <= uMax) link(u, oSeg.inverteds[k]);
                }
              } else if (seg.dir === 0 && oSeg.dir !== 0) {
                if (upTang >= iMin && upTang <= iMax) {
                  for (const inv of oSeg.inverteds) link(u, inv);
                }
              } else {
                const nb = u.neighbors.get(spec.seamDir);
                if (nb && this._cellSlideSeg.get(nb) === oSeg) link(u, nb);
              }
            }
          }
        }
      } else if (this.isPolarMesh()) {
        if (!this._slidingRings) return adj;
        for (const [r, ringArr] of this._slidingRings.entries()) {
          if (r === 0) continue;
          const nS = ringArr.length;
          for (let s = 0; s < nS; s++) {
            const c = ringArr[s];
            if (c.walls.get('cw') === false) link(c, ringArr[(s + 1) % nS]);
            if (c.walls.get('in') === false) {
              const innerRing = this._slidingRings.get(r - 1) || [];
              if (r === 1 || this.getSlidingLaneDir(c) !== 0 || (innerRing[0] && this.getSlidingLaneDir(innerRing[0]) !== 0)) {
                for (const ic of innerRing) link(c, ic);
              } else {
                link(c, c.neighbors.get('in'));
              }
            }
          }
        }
      }
      return adj;
    };

    const getComponent = (adj, seed) => {
      const seen = new Set([seed]);
      const q = [seed];
      let head = 0;
      while (head < q.length) {
        const cur = q[head++];
        const nbs = adj.get(cur);
        if (!nbs) continue;
        for (const nb of nbs) {
          if (!seen.has(nb)) {
            seen.add(nb);
            q.push(nb);
          }
        }
      }
      return seen;
    };

    const maxFixes = this.cells.length;
    for (let iter = 0; iter < maxFixes; iter++) {
      const adj = buildAdjacency();
      // Find largest component so we always merge isolated pockets into the main board
      const visitedAll = new Set();
      let mainSet = null;
      for (const c of this.cells) {
        if (visitedAll.has(c)) continue;
        const comp = getComponent(adj, c);
        for (const x of comp) visitedAll.add(x);
        if (!mainSet || comp.size > mainSet.size) mainSet = comp;
      }
      if (!mainSet || mainSet.size === this.cells.length) break;

      let repaired = false;

      // Priority 1: Open an intra-lane wall bridging a disconnected pocket into mainSet
      // (keeps sparse cross-lane gate difficulty intact!)
      if (this.meshType === 'square' || this.meshType === 'hexagon' || this.meshType === 'triangle') {
        for (const seg of this._slidingSegments) {
          const len = seg.cells.length;
          for (let i = 0; i < len - 1; i++) {
            const a = seg.cells[i];
            const b = seg.cells[i + 1];
            if (mainSet.has(a) !== mainSet.has(b)) {
              const d = this.meshType === 'square'
                ? seg.fwdDir
                : (this.meshType === 'hexagon' ? seg.spec.fwdDir : (a.isUpright ? seg.spec.uFwd : seg.spec.iFwd));
              this.setWallSymmetric(a, d, false);
              repaired = true;
              break;
            }
          }
          if (repaired) break;
        }
      } else if (this.isPolarMesh()) {
        for (const [r, ringArr] of this._slidingRings.entries()) {
          if (r === 0) continue;
          const nS = ringArr.length;
          for (let s = 0; s < nS; s++) {
            const a = ringArr[s];
            const b = ringArr[(s + 1) % nS];
            if (mainSet.has(a) !== mainSet.has(b)) {
              this.setWallSymmetric(a, 'cw', false);
              repaired = true;
              break;
            }
          }
          if (repaired) break;
        }
      }

      if (repaired) continue;

      // Priority 2: Entire lane/arm is disconnected -> open a single cross-lane seam wall!
      for (const c of this.cells) {
        const cIn = mainSet.has(c);
        for (const [dir, nb] of c.neighbors.entries()) {
          if (nb && mainSet.has(nb) !== cIn) {
            this.setWallSymmetric(c, dir, false);
            repaired = true;
            break;
          }
        }
        if (repaired) break;
      }

      if (!repaired) break;
    }

    // Extra invariant for sliding triangle ribbons: no upright cell may rotate around with
    // BOTH side walls closed when it has no open cross-ribbon seam (which would create a
    // permanent 1-triangle sealed coffin on boundary ribbons like Row 5 of Circle+Tri!).
    if (this.meshType === 'triangle' && this._slidingSegments) {
      for (const seg of this._slidingSegments) {
        if (seg.dir === 0) continue;
        const spec = seg.spec;
        for (const u of seg.uprights) {
          const bwdClosed = u.walls.get(spec.uBwd) !== false;
          const fwdClosed = u.walls.get(spec.uFwd) !== false;
          const seamOpen = seg.hasSeamNeighbors && u.walls.get(spec.seamDir) === false;
          if (bwdClosed && fwdClosed && !seamOpen) {
            if (u.neighbors.has(spec.uFwd)) {
              this.setWallSymmetric(u, spec.uFwd, false);
            } else if (u.neighbors.has(spec.uBwd)) {
              this.setWallSymmetric(u, spec.uBwd, false);
            } else {
              u.walls.set(spec.uFwd, false);
            }
          }
        }
      }
    }
  }

  // Returns live physically-aligned open neighbors for `cell` at fractional `slideProgress` [0, 1).
  getSlidingOpenNeighbors(cell, slideProgress = 0) {
    if (!cell) return [];
    if (this.hasWeave) {
      const list = [];
      for (const [dir, nb] of cell.neighbors.entries()) {
        if (nb && cell.walls.get(dir) === false) list.push({ dir, neighbor: nb });
      }
      return list;
    }
    if (!this.slidingInitialized) this.initSlidingLanes();
    const p = slideProgress || 0;
    const result = [];
    const seen = new Set();
    const pushUnique = (nb, dir) => {
      if (nb && nb !== cell && !seen.has(nb)) {
        seen.add(nb);
        result.push({ dir, neighbor: nb });
      }
    };

    if (this.meshType === 'square') {
      const seg = this._cellSlideSeg.get(cell);
      if (!seg) return result;
      const isVert = (this.slideAxis === 'vert');
      const { fwdDir, bwdDir, seamDir } = seg;
      const oppSeamDir = isVert ? 'left' : 'up';
      const posOf = (c) => (isVert ? c.row : c.col);
      const len = seg.cells.length;
      const idx = seg.cells.indexOf(cell);

      // Intra-segment movement (with seamless cylindrical wrap!)
      if (idx < len - 1) {
        if (cell.walls.get(fwdDir) === false) pushUnique(seg.cells[idx + 1], fwdDir);
      } else if (len > 1 && !seg.wrapWall) {
        pushUnique(seg.cells[0], fwdDir);
      }
      if (idx > 0) {
        if (seg.cells[idx - 1].walls.get(fwdDir) === false) pushUnique(seg.cells[idx - 1], bwdDir);
      } else if (len > 1 && !seg.wrapWall) {
        pushUnique(seg.cells[len - 1], bwdDir);
      }

      const wrappedPos = (c, s) => {
        const raw = posOf(c) + s.dir * p;
        const slen = s.cells.length;
        if (slen <= 1) return raw;
        const minP = s.minPos - 0.5;
        return minP + ((((raw - minP) % slen) + slen) % slen);
      };
      const myPos = wrappedPos(cell, seg);

      // Cross-lane forward (`down` for horiz, `right` for vert): owned by `cell`'s `seamDir`!
      const nextLaneSegs = this._slidingLaneMap.get(seg.laneIdx + 1) || [];
      if (cell.walls.get(seamDir) === false) {
        for (const nSeg of nextLaneSegs) {
          for (const nc of nSeg.cells) {
            if (Math.abs(wrappedPos(nc, nSeg) - myPos) <= 0.48) {
              pushUnique(nc, seamDir);
            }
          }
        }
      }

      // Cross-lane backward (`up` for horiz, `left` for vert): owned by prev lane's `seamDir`!
      const prevLaneSegs = this._slidingLaneMap.get(seg.laneIdx - 1) || [];
      for (const pSeg of prevLaneSegs) {
        for (const pc of pSeg.cells) {
          if (pc.walls.get(seamDir) === false && Math.abs(wrappedPos(pc, pSeg) - myPos) <= 0.48) {
            pushUnique(pc, oppSeamDir);
          }
        }
      }
      return result;
    }

    if (this.isPolarMesh()) {
      const ringsMap = this._slidingRings;
      if (!ringsMap) return result;
      const r = cell.row;
      if (r === 0) {
        const ring1 = ringsMap.get(1) || [];
        for (let s = 0; s < ring1.length; s++) {
          if (ring1[s] && ring1[s].walls.get('in') === false) {
            pushUnique(ring1[s], `out_${s}`);
          }
        }
        return result;
      }

      if (cell.walls.get('cw') === false) pushUnique(cell.neighbors.get('cw'), 'cw');
      if (cell.walls.get('ccw') === false) pushUnique(cell.neighbors.get('ccw'), 'ccw');

      const nS = cell.numSectors || 1;
      const myDir = this.getSlidingLaneDir(cell);
      const myTurn = (((cell.col + 0.5 + myDir * p) / nS) % 1 + 1) % 1;

      if (cell.walls.get('in') === false) {
        if (r === 1) {
          const ring0 = ringsMap.get(0);
          const hub = ring0 ? ring0[0] : null;
          if (hub) pushUnique(hub, 'in');
        } else {
          const innerRing = ringsMap.get(r - 1);
          if (innerRing && innerRing.length > 0) {
            const nIn = innerRing.length;
            const inDir = this.getSlidingLaneDir(innerRing[0]);
            const sIn = ((Math.floor(myTurn * nIn - inDir * p) % nIn) + nIn) % nIn;
            pushUnique(innerRing[sIn], 'in');
          }
        }
      }

      const outerRing = ringsMap.get(r + 1);
      if (outerRing && outerRing.length > 0) {
        const nOut = outerRing.length;
        const outDir = this.getSlidingLaneDir(outerRing[0]);
        const halfSpan = 0.52 / nS;
        for (let s = 0; s < nOut; s++) {
          const oc = outerRing[s];
          if (!oc || oc.walls.get('in') !== false) continue;
          const outTurn = (((s + 0.5 + outDir * p) / nOut) % 1 + 1) % 1;
          let diff = Math.abs(outTurn - myTurn);
          if (diff > 0.5) diff = 1 - diff;
          if (diff <= halfSpan + 0.5 / nOut) {
            pushUnique(oc, `out_${s}`);
          }
        }
      }
      return result;
    }

    if (this.meshType === 'hexagon') {
      const seg = this._cellSlideSeg.get(cell);
      if (!seg) return result;
      const spec = seg.spec;
      const len = seg.cells.length;
      const idx = seg.cells.indexOf(cell);

      if (idx < len - 1 && cell.walls.get(spec.fwdDir) === false) pushUnique(seg.cells[idx + 1], spec.fwdDir);
      else if (idx === len - 1 && len > 1 && !seg.wrapWall) pushUnique(seg.cells[0], spec.fwdDir);
      if (idx > 0 && seg.cells[idx - 1].walls.get(spec.fwdDir) === false) pushUnique(seg.cells[idx - 1], spec.bwdDir);
      else if (idx === 0 && len > 1 && !seg.wrapWall) pushUnique(seg.cells[len - 1], spec.bwdDir);

      // Compute exact 2D sliding hex position projected along the slide unit vector (ux, uy)
      const projAlong = (c, s) => {
        const bx = c.q + c.r * 0.5;
        const by = c.r * 0.8660254;
        const baseProj = bx * spec.ux + by * spec.uy;
        const slen = s.cells.length;
        if (slen <= 1) return baseProj;
        const b0 = (s.cells[0].q + s.cells[0].r * 0.5) * spec.ux + (s.cells[0].r * 0.8660254) * spec.uy;
        const minP = b0 - 0.5;
        const raw = baseProj + s.dir * p;
        return minP + ((((raw - minP) % slen) + slen) % slen);
      };

      const myP = projAlong(cell, seg);

      // Cross-lane forward (owned by `cell`'s `seamA` / `seamB`)
      const nextSegs = this._slidingLaneMap.get(seg.laneIdx + spec.nextLaneDelta) || [];
      if (cell.walls.get(spec.seamA) === false || cell.walls.get(spec.seamB) === false) {
        for (const nSeg of nextSegs) {
          for (const dc of nSeg.cells) {
            const dP = projAlong(dc, nSeg) - myP;
            if (Math.abs(dP) <= 0.72) {
              const wantA = dP >= 0;
              if ((wantA && cell.walls.get(spec.seamA) === false) || (!wantA && cell.walls.get(spec.seamB) === false)) {
                pushUnique(dc, wantA ? spec.seamA : spec.seamB);
              }
            }
          }
        }
      }

      // Cross-lane backward (owned by previous lane's `seamA` / `seamB`)
      const prevSegs = this._slidingLaneMap.get(seg.laneIdx - spec.nextLaneDelta) || [];
      for (const pSeg of prevSegs) {
        for (const uc of pSeg.cells) {
          if (uc.walls.get(spec.seamA) !== false && uc.walls.get(spec.seamB) !== false) continue;
          const dP = myP - projAlong(uc, pSeg);
          if (Math.abs(dP) <= 0.72) {
            const fromA = dP >= 0;
            if ((fromA && uc.walls.get(spec.seamA) === false) || (!fromA && uc.walls.get(spec.seamB) === false)) {
              pushUnique(uc, fromA ? spec.seamB : spec.seamA);
            }
          }
        }
      }
      return result;
    }

    if (this.meshType === 'triangle') {
      const seg = this._cellSlideSeg.get(cell);
      if (!seg) return result;
      const spec = seg.spec;
      const idx = seg.cells.indexOf(cell);
      const len = seg.cells.length;
      const fwdD = cell.isUpright ? spec.uFwd : spec.iFwd;
      const bwdD = cell.isUpright ? spec.uBwd : spec.iBwd;

      if (idx < len - 1 && cell.walls.get(fwdD) === false) {
        pushUnique(seg.cells[idx + 1], fwdD);
      } else if (idx === len - 1 && seg.canWrapEnds && cell.walls.get(fwdD) === false) {
        pushUnique(seg.cells[0], fwdD);
      }
      if (idx > 0 && cell.walls.get(bwdD) === false) {
        pushUnique(seg.cells[idx - 1], bwdD);
      } else if (idx === 0 && seg.canWrapEnds && cell.walls.get(bwdD) === false) {
        pushUnique(seg.cells[len - 1], bwdD);
      }

      // True equilateral triangle centroids: upright at (row + 2/3)*h, inverted at (row + 1/3)*h!
      // All 3 edge-adjacent neighbors sit at exact perpendicular distance 1/sqrt(3) = 0.57735.
      const triPos = (c, s) => {
        const bx = c.customTriCols ? (c.col - (c.customTriCols - 1) / 2) * 0.5 : (c.col - c.row) * 0.5;
        const by = (c.row + (c.isUpright ? (2 / 3) : (1 / 3))) * 0.8660254;
        const list = c.isUpright ? s.uprights : s.inverteds;
        const m = Math.max(1, list.length);
        const ox = s.dir * p * spec.ux;
        const oy = s.dir * p * spec.uy;
        let px = bx + ox, py = by + oy;
        if (s.dir !== 0 && m > 1) {
          const c0 = list[0];
          const b0x = c0.customTriCols ? (c0.col - (c0.customTriCols - 1) / 2) * 0.5 : (c0.col - c0.row) * 0.5;
          const b0y = (c0.row + (c0.isUpright ? (2 / 3) : (1 / 3))) * 0.8660254;
          const relProj = (px - b0x) * spec.ux + (py - b0y) * spec.uy;
          const wrapped = (((relProj + 0.5) % m) + m) % m - 0.5;
          const diff = wrapped - relProj;
          px += diff * spec.ux;
          py += diff * spec.uy;
        }
        return { x: px, y: py };
      };

      const myPt = triPos(cell, seg);

      if (cell.isUpright && cell.walls.get(spec.seamDir) === false) {
        for (const oSeg of this._slidingSegments) {
          if (oSeg === seg) continue;
          for (const inv of oSeg.inverteds) {
            const pt = triPos(inv, oSeg);
            const dx = pt.x - myPt.x;
            const dy = pt.y - myPt.y;
            const dNorm = dx * spec.nx + dy * spec.ny;
            const dTang = dx * spec.ux + dy * spec.uy;
            if (Math.abs(dNorm - 0.57735) <= 0.14 && Math.abs(dTang) <= 0.48) {
              pushUnique(inv, spec.seamDir);
            }
          }
        }
      } else if (!cell.isUpright) {
        for (const oSeg of this._slidingSegments) {
          if (oSeg === seg) continue;
          for (const up of oSeg.uprights) {
            if (up.walls.get(spec.seamDir) !== false) continue;
            const pt = triPos(up, oSeg);
            const dx = myPt.x - pt.x;
            const dy = myPt.y - pt.y;
            const dNorm = dx * spec.nx + dy * spec.ny;
            const dTang = dx * spec.ux + dy * spec.uy;
            if (Math.abs(dNorm - 0.57735) <= 0.14 && Math.abs(dTang) <= 0.48) {
              pushUnique(up, spec.seamInvDir);
            }
          }
        }
      }
      return result;
    }

    for (const [dir, nb] of cell.neighbors.entries()) {
      if (nb && cell.walls.get(dir) === false) pushUnique(nb, dir);
    }
    return result;
  }

  // Advances EVERY sliding lane/ring by 1 seamless cylindrical step when slideProgress wraps 1 -> 0.
  stepSlidingLanes(playerCell = null, pathHistory = []) {
    if (!this.cells || this.cells.length < 4 || this.hasWeave) {
      return { nextPlayerCell: playerCell, shiftedPathHistory: pathHistory };
    }
    if (!this.slidingInitialized) this.initSlidingLanes();

    const oldWalls = new Map();
    for (const c of this.cells) oldWalls.set(c, new Map(c.walls));

    const shiftCellAlongLane = (c) => {
      if (!c) return c;
      if (this.isPolarMesh()) {
        const dir = this.getSlidingLaneDir(c);
        if (dir === 0) return c;
        const ringArr = this._slidingRings ? this._slidingRings.get(c.row) : null;
        if (!ringArr || ringArr.length === 0) return c;
        const nS = ringArr.length;
        return ringArr[((c.col + dir) % nS + nS) % nS];
      }
      const seg = this._cellSlideSeg ? this._cellSlideSeg.get(c) : null;
      if (!seg || seg.dir === 0) return c;
      if (this.meshType === 'triangle') {
        const list = c.isUpright ? seg.uprights : seg.inverteds;
        if (!list || list.length <= 1) return c;
        const idx = list.indexOf(c);
        if (idx === -1) return c;
        return list[((idx + seg.dir) % list.length + list.length) % list.length];
      }
      const len = seg.cells.length;
      if (len <= 1) return c;
      const idx = seg.cells.indexOf(c);
      if (idx === -1) return c;
      return seg.cells[((idx + seg.dir) % len + len) % len];
    };

    if (this.meshType === 'square') {
      for (const seg of this._slidingSegments) {
        const len = seg.cells.length;
        if (len <= 1 || seg.dir === 0) continue;
        const { fwdDir, bwdDir, seamDir, dir } = seg;
        const oldFwd = seg.cells.map((c, i) => (i < len - 1 ? (oldWalls.get(c).get(fwdDir) !== false) : seg.wrapWall));
        const oldSeam = seg.cells.map(c => oldWalls.get(c).get(seamDir) !== false);

        for (let i = 0; i < len; i++) {
          const src = ((i - dir) % len + len) % len;
          if (i < len - 1) {
            seg.cells[i].walls.set(fwdDir, oldFwd[src]);
            seg.cells[i + 1].walls.set(bwdDir, oldFwd[src]);
          } else {
            seg.wrapWall = oldFwd[src];
            this.slidingWrapWalls.set(seg.id, seg.wrapWall);
          }
          seg.cells[i].walls.set(seamDir, oldSeam[src]);
        }
      }
    } else if (this.isPolarMesh()) {
      for (let r = 1; r < (this.rings || 4); r++) {
        const ringArr = this._slidingRings ? this._slidingRings.get(r) : null;
        if (!ringArr || ringArr.length === 0) continue;
        const dir = this.getSlidingLaneDir(ringArr[0]);
        if (dir === 0) continue;
        const nS = ringArr.length;
        for (let s = 0; s < nS; s++) {
          const src = ((s - dir) % nS + nS) % nS;
          const srcW = oldWalls.get(ringArr[src]);
          this.setWallSymmetric(ringArr[s], 'cw', srcW.get('cw') !== false);
          this.setWallSymmetric(ringArr[s], 'in', srcW.get('in') !== false);
        }
      }
    } else if (this.meshType === 'hexagon') {
      for (const seg of this._slidingSegments) {
        const len = seg.cells.length;
        if (len <= 1 || seg.dir === 0) continue;
        const { spec, dir } = seg;
        const oldFwd = seg.cells.map((c, i) => (i < len - 1 ? (oldWalls.get(c).get(spec.fwdDir) !== false) : seg.wrapWall));
        const oldA = seg.cells.map(c => oldWalls.get(c).get(spec.seamA) !== false);
        const oldB = seg.cells.map(c => oldWalls.get(c).get(spec.seamB) !== false);

        for (let i = 0; i < len; i++) {
          const src = ((i - dir) % len + len) % len;
          if (i < len - 1) {
            seg.cells[i].walls.set(spec.fwdDir, oldFwd[src]);
            seg.cells[i + 1].walls.set(spec.bwdDir, oldFwd[src]);
          } else {
            seg.wrapWall = oldFwd[src];
            this.slidingWrapWalls.set(seg.id, seg.wrapWall);
          }
          if (seg.hasNextLane) {
            seg.cells[i].walls.set(spec.seamA, oldA[src]);
            seg.cells[i].walls.set(spec.seamB, oldB[src]);
          }
        }
      }
    } else if (this.meshType === 'triangle') {
      for (const seg of this._slidingSegments) {
        if (seg.dir === 0 || seg.uprights.length <= 1) continue;
        const { spec, dir, uprights } = seg;
        const m = uprights.length;
        const oldUFwd = uprights.map(u => oldWalls.get(u).get(spec.uFwd) !== false);
        const oldUBwd = uprights.map(u => oldWalls.get(u).get(spec.uBwd) !== false);
        const oldSeam = uprights.map(u => oldWalls.get(u).get(spec.seamDir) !== false);

        for (let i = 0; i < m; i++) {
          const src = ((i - dir) % m + m) % m;
          const u = uprights[i];
          const fNb = u.neighbors.get(spec.uFwd);
          const bNb = u.neighbors.get(spec.uBwd);
          u.walls.set(spec.uFwd, oldUFwd[src]);
          if (fNb && this._cellSlideSeg.get(fNb) === seg) fNb.walls.set(spec.iBwd, oldUFwd[src]);
          u.walls.set(spec.uBwd, oldUBwd[src]);
          if (bNb && this._cellSlideSeg.get(bNb) === seg) bNb.walls.set(spec.iFwd, oldUBwd[src]);
          u.walls.set(spec.seamDir, oldSeam[src]);
        }
        if (seg.canWrapEnds) {
          const first = seg.cells[0];
          const last = seg.cells[seg.cells.length - 1];
          if (first.isUpright) {
            last.walls.set(spec.iFwd, first.walls.get(spec.uBwd) !== false);
          } else {
            first.walls.set(spec.iBwd, last.walls.get(spec.uFwd) !== false);
          }
        }
      }
    }

    // Shift Player, Start, Goal, Collectible Stars, and Trail smoothly along their own lanes!
    const nextPlayerCell = shiftCellAlongLane(playerCell);
    if (this.startCell) this.startCell = shiftCellAlongLane(this.startCell);
    if (this.endCell) this.endCell = shiftCellAlongLane(this.endCell);

    // Atomically shift all uncollected stars along their sliding lanes so they ride with corridors!
    const activeItems = [];
    for (let i = 0; i < this.cells.length; i++) {
      const c = this.cells[i];
      if (c.hasItem) {
        activeItems.push({ cell: c, order: c.itemOrder || 0, type: c.itemType || 'star' });
        c.hasItem = false;
        c.itemOrder = 0;
      }
    }
    for (let i = 0; i < activeItems.length; i++) {
      const it = activeItems[i];
      const dst = shiftCellAlongLane(it.cell) || it.cell;
      dst.hasItem = true;
      dst.itemOrder = it.order;
      dst.itemType = it.type;
    }

    const shiftedPathHistory = [];
    if (pathHistory && pathHistory.length > 0) {
      const shiftedAll = pathHistory.map(c => shiftCellAlongLane(c));
      shiftedPathHistory.unshift(nextPlayerCell);
      for (let i = shiftedAll.length - 2; i >= 0; i--) {
        const a = shiftedAll[i];
        const b = shiftedPathHistory[0];
        const segA = this._cellSlideSeg ? this._cellSlideSeg.get(a) : null;
        const segB = this._cellSlideSeg ? this._cellSlideSeg.get(b) : null;
        const sameSeg = Boolean(segA && segA === segB);
        const samePolarRing = this.isPolarMesh() && a && b && a.row === b.row;
        const isDirectNb = Boolean(a && b && a.neighbors && [...a.neighbors.values()].includes(b));
        const isWrapNb = Boolean(sameSeg && segA.cells && segA.cells.length > 1 && (
          (a === segA.cells[0] && b === segA.cells[segA.cells.length - 1]) ||
          (b === segA.cells[0] && a === segA.cells[segA.cells.length - 1])
        ));
        if (a && b && a !== b && (sameSeg || samePolarRing) && (isDirectNb || isWrapNb)) {
          shiftedPathHistory.unshift(a);
        } else {
          break;
        }
      }
    } else if (nextPlayerCell) {
      shiftedPathHistory.push(nextPlayerCell);
    }

    this.originDirty = true;
    this.wallSnakesDirty = true;
    return { nextPlayerCell, shiftedPathHistory };
  }

  restoreCollectibles() {
    let count = 0;
    for (let i = 0; i < this.cells.length; i++) {
      const c = this.cells[i];
      c.hasItem = Boolean(c.origHasItem);
      c.itemOrder = c.origHasItem ? (c.origItemOrder || 0) : 0;
      if (c.hasItem) count++;
    }
    return count;
  }

  // --- LIVING WALL-SNAKES ("ALL WALLS MOVE LIKE NOKIA SNAKES") ---
  // Partitions the maze's actual internal walls into a colony of connected wall-snakes on the
  // dual corner graph across ALL 6 shapes. On every beat, all snakes simultaneously pull their
  // tails in (opening corridors behind) and slither their heads forward around corners (blocking
  // corridors ahead) while strictly preserving 100% maze connectivity and wall density!
  buildWallDualGraph() {
    const wallEdges = [];
    const wallVertexAdj = new Map();
    const edgeByKey = new Map();
    const seen = new Set();

    const addAdj = (vId, eIdx) => {
      if (!wallVertexAdj.has(vId)) wallVertexAdj.set(vId, []);
      wallVertexAdj.get(vId).push(eIdx);
    };

    const registerEdge = (u, dir, v, vA, vB, meta) => {
      const key = u.id < v.id ? `${u.id}|${v.id}` : `${v.id}|${u.id}`;
      if (seen.has(key)) return;
      seen.add(key);
      const idx = wallEdges.length;
      const edge = { idx, u, dir, v, key, vA, vB, meta };
      wallEdges.push(edge);
      edgeByKey.set(key, edge);
      addAdj(vA, idx);
      addAdj(vB, idx);
    };

    if (this.meshType === 'square') {
      for (const c of this.cells) {
        if (c.isOver || c.isUnder) continue;
        const rNb = c.neighbors.get('right');
        if (rNb && !rNb.isOver && !rNb.isUnder) {
          const vA = `sq_${c.row}_${c.col + 1}`;
          const vB = `sq_${c.row + 1}_${c.col + 1}`;
          registerEdge(c, 'right', rNb, vA, vB, { kind: 'sq', r1: c.row, c1: c.col + 1, r2: c.row + 1, c2: c.col + 1 });
        }
        const dNb = c.neighbors.get('down');
        if (dNb && !dNb.isOver && !dNb.isUnder) {
          const vA = `sq_${c.row + 1}_${c.col}`;
          const vB = `sq_${c.row + 1}_${c.col + 1}`;
          registerEdge(c, 'down', dNb, vA, vB, { kind: 'sq', r1: c.row + 1, c1: c.col, r2: c.row + 1, c2: c.col + 1 });
        }
      }
    } else if (this.isPolarMesh()) {
      for (const c of this.cells) {
        if (c.row === 0 || c.isOver || c.isUnder) continue;
        const r = c.row;
        const s = c.col;
        const numS = c.numSectors || 1;
        const tStart = Math.round((s / numS) * 3600) % 3600;
        const tEnd = Math.round(((s + 1) / numS) * 3600) % 3600;

        const inNb = c.neighbors.get('in');
        if (inNb && !inNb.isOver && !inNb.isUnder) {
          const vA = `pol_${r}_${tStart}`;
          const vB = `pol_${r}_${tEnd}`;
          registerEdge(c, 'in', inNb, vA, vB, { kind: 'pol_in', r, s, numS });
        }
        const cwNb = c.neighbors.get('cw');
        if (cwNb && !cwNb.isOver && !cwNb.isUnder) {
          const vA = `pol_${r}_${tEnd}`;
          const vB = `pol_${r + 1}_${tEnd}`;
          registerEdge(c, 'cw', cwNb, vA, vB, { kind: 'pol_cw', r, s, numS });
        }
      }
    } else if (this.meshType === 'hexagon') {
      const dirs = ['right', 'down-right', 'down-left', 'left', 'up-left', 'up-right'];
      for (const c of this.cells) {
        if (c.isOver || c.isUnder) continue;
        const cx = 1.7320508 * (c.q + c.r * 0.5);
        const cy = 1.5 * c.r;
        for (let i = 0; i < 6; i++) {
          const dir = dirs[i];
          const nb = c.neighbors.get(dir);
          if (!nb || nb.isOver || nb.isUnder) continue;
          const a1 = (i * 60 - 30) * (Math.PI / 180);
          const a2 = ((i + 1) * 60 - 30) * (Math.PI / 180);
          const vx1 = cx + Math.cos(a1), vy1 = cy + Math.sin(a1);
          const vx2 = cx + Math.cos(a2), vy2 = cy + Math.sin(a2);
          const vA = `hex_${Math.round(vx1 * 100)}_${Math.round(vy1 * 100)}`;
          const vB = `hex_${Math.round(vx2 * 100)}_${Math.round(vy2 * 100)}`;
          registerEdge(c, dir, nb, vA, vB, { kind: 'hex', q: c.q, r: c.r, sideIdx: i });
        }
      }
    } else if (this.meshType === 'triangle') {
      for (const c of this.cells) {
        if (c.isOver || c.isUnder) continue;
        const r = c.row;
        const col = c.col;
        if (c.isUpright) {
          let xL, xR, xA;
          if (c.customTriCols) {
            const mid = (c.customTriCols - 1) / 2;
            xA = col - mid;
            xL = xA - 1;
            xR = xA + 1;
          } else {
            const k = col / 2;
            xL = 2 * k - r - 1;
            xR = 2 * k - r + 1;
            xA = 2 * k - r;
          }
          const yT = r, yB = r + 1;
          const vKey = (x, y) => `tri_${Math.round(x * 2)}_${y}`;
          const rNb = c.neighbors.get('right');
          if (rNb && !rNb.isOver && !rNb.isUnder) {
            registerEdge(c, 'right', rNb, vKey(xA, yT), vKey(xR, yB), { kind: 'tri', x1: xA * 0.5, y1: yT, x2: xR * 0.5, y2: yB });
          }
          const dNb = c.neighbors.get('down');
          if (dNb && !dNb.isOver && !dNb.isUnder) {
            registerEdge(c, 'down', dNb, vKey(xL, yB), vKey(xR, yB), { kind: 'tri', x1: xL * 0.5, y1: yB, x2: xR * 0.5, y2: yB });
          }
          const lNb = c.neighbors.get('left');
          if (lNb && !lNb.isOver && !lNb.isUnder) {
            registerEdge(c, 'left', lNb, vKey(xL, yB), vKey(xA, yT), { kind: 'tri', x1: xL * 0.5, y1: yB, x2: xA * 0.5, y2: yT });
          }
        }
      }
    }

    this.wallEdges = wallEdges;
    this.wallVertexAdj = wallVertexAdj;
    this.wallEdgeByKey = edgeByKey;
  }

  // Decomposes all closed internal maze walls into connected slithering wall-snakes (lengths 2..6)
  initLivingWallSnakes() {
    if (!this.cells || this.cells.length < 4) return;
    this.buildWallDualGraph();

    const closedIdxSet = new Set();
    for (const e of this.wallEdges) {
      if (this.turnstileEdgeKeys && this.turnstileEdgeKeys.has(e.key)) continue;
      if (e.u.walls.get(e.dir) !== false) {
        closedIdxSet.add(e.idx);
      }
    }

    const assigned = new Set();
    const snakes = [];
    const edgeOwner = new Map();

    // Sort closed edges to trace clean chains starting from degree-1 wall tips first
    const closedDeg = new Map();
    for (const eIdx of closedIdxSet) {
      const e = this.wallEdges[eIdx];
      closedDeg.set(e.vA, (closedDeg.get(e.vA) || 0) + 1);
      closedDeg.set(e.vB, (closedDeg.get(e.vB) || 0) + 1);
    }

    const ordered = [...closedIdxSet].sort((a, b) => {
      const ea = this.wallEdges[a], eb = this.wallEdges[b];
      const da = Math.min(closedDeg.get(ea.vA) || 0, closedDeg.get(ea.vB) || 0);
      const db = Math.min(closedDeg.get(eb.vA) || 0, closedDeg.get(eb.vB) || 0);
      return da - db;
    });

    for (const startIdx of ordered) {
      if (assigned.has(startIdx)) continue;
      const first = this.wallEdges[startIdx];
      const dA = closedDeg.get(first.vA) || 0;
      const dB = closedDeg.get(first.vB) || 0;
      // Start tail at the tip (lower degree end) so snake grows along the chain
      const v0 = (dA <= dB) ? first.vA : first.vB;
      const v1 = (v0 === first.vA) ? first.vB : first.vA;

      const edges = [startIdx];
      const vertices = [v0, v1];
      assigned.add(startIdx);
      const maxLen = 3 + Math.floor(Math.random() * 4); // 3..6 segments per wall-snake

      let curV = v1;
      while (edges.length < maxLen) {
        const adj = this.wallVertexAdj.get(curV) || [];
        let nextEIdx = -1;
        for (const cand of adj) {
          if (closedIdxSet.has(cand) && !assigned.has(cand)) {
            const ce = this.wallEdges[cand];
            const nxtV = (ce.vA === curV) ? ce.vB : ce.vA;
            if (!vertices.includes(nxtV)) {
              nextEIdx = cand;
              break;
            }
          }
        }
        if (nextEIdx === -1) break;
        const ce = this.wallEdges[nextEIdx];
        const nxtV = (ce.vA === curV) ? ce.vB : ce.vA;
        edges.push(nextEIdx);
        vertices.push(nxtV);
        assigned.add(nextEIdx);
        curV = nxtV;
      }

      // Randomly flip initial crawl direction so snakes slither in diverse directions
      if (Math.random() < 0.5) {
        edges.reverse();
        vertices.reverse();
      }

      const snake = {
        id: snakes.length,
        edges,
        vertices,
        lastVacated: -1,
        growingHead: null,
        retractingTail: null
      };
      for (const eIdx of edges) edgeOwner.set(eIdx, snake);
      snakes.push(snake);
    }

    this.wallSnakes = snakes;
    this.wallEdgeOwner = edgeOwner;
    this.targetWallCount = closedIdxSet.size;
    this.wallSnakesDirty = false;
  }

  // Advances ALL wall-snakes simultaneously using Two-Phase Batch Slither:
  // Phase 1: Every snake pulls in its tail edge (opening corridors behind).
  // Phase 2: In shuffled order, every snake extends its head 1 corner forward into an open edge
  //          ONLY IF `canReach(u, v)` confirms 100% connectivity is preserved!
  //          Blocked snakes gracefully reverse head <-> tail and slither the other way.
  stepLivingWallSnakes(playerCell = null, pathHistory = [], challenge = 50) {
    if (!this.cells || this.cells.length < 4) {
      return { heads: [], tails: [], closed: [], movedCount: 0, totalSnakes: 0 };
    }
    if (!this.wallSnakes || this.wallSnakesDirty) {
      this.initLivingWallSnakes();
    }

    const canReachWithout = (src, dst, blockedEdge) => {
      const seen = new Set([src]);
      const q = [src];
      let head = 0;
      while (head < q.length) {
        const cur = q[head++];
        if (cur === dst) return true;
        for (const [d, nb] of cur.neighbors.entries()) {
          if (!nb || seen.has(nb) || cur.walls.get(d) !== false) continue;
          if (blockedEdge && ((cur === blockedEdge.u && nb === blockedEdge.v) || (cur === blockedEdge.v && nb === blockedEdge.u))) {
            continue;
          }
          seen.add(nb);
          q.push(nb);
        }
      }
      return false;
    };

    const getEdgeVec = (e, fromV) => {
      const m = e.meta;
      let dx = 0, dy = 0;
      if (m.kind === 'sq') {
        dx = m.c2 - m.c1;
        dy = m.r2 - m.r1;
      } else if (m.kind === 'tri') {
        dx = m.x2 - m.x1;
        dy = m.y2 - m.y1;
      } else if (m.kind === 'pol_in') {
        dx = 1; dy = 0;
      } else if (m.kind === 'pol_cw') {
        dx = 0; dy = 1;
      } else if (m.kind === 'hex') {
        const a1 = (m.sideIdx * 60 - 30) * (Math.PI / 180);
        const a2 = ((m.sideIdx + 1) * 60 - 30) * (Math.PI / 180);
        dx = Math.cos(a2) - Math.cos(a1);
        dy = Math.sin(a2) - Math.sin(a1);
      }
      if (fromV !== e.vA) { dx = -dx; dy = -dy; }
      const len = Math.hypot(dx, dy) || 1;
      return { x: dx / len, y: dy / len };
    };

    const snakes = this.wallSnakes;
    const heads = [];
    const tails = [];
    const closed = [];
    let movedCount = 0;

    // Adversarial anti-camping context (active at Challenge >= 35%):
    // - Resists pulling open shortcut walls right in front of the player
    // - Guides crawling wall-snake heads to cut across the player's upcoming shortest path!
    const adv = challenge >= 35 ? this.computeAdversarialContext(playerCell) : null;
    const advNorm = Math.min(1, Math.max(0, (challenge - 35) / 65));
    const shieldProb = adv ? (0.58 + 0.39 * advNorm) : 0;
    const isCampingShortcut = (u, v) => {
      if (!adv || !u || !v) return false;
      if (!adv.nearPlayer.has(u) && !adv.nearPlayer.has(v)) return false;
      const du = adv.distToGoal.get(u);
      const dv = adv.distToGoal.get(v);
      if (du === undefined || dv === undefined) return false;
      return Math.abs(du - dv) >= 3;
    };

    // Clear previous beat's animation handles
    for (const s of snakes) {
      s.growingHead = null;
      s.retractingTail = null;
    }

    // Track occupied vertices so snakes prefer weaving into fresh space
    const occupiedVerts = new Map();
    for (const s of snakes) {
      for (const v of s.vertices) {
        occupiedVerts.set(v, (occupiedVerts.get(v) || 0) + 1);
      }
    }

    // Phase 1: Simultaneously pull every snake's tail edge open (creating a whole-board cycle web!)
    const pulledTails = new Map(); // snake.id -> { eIdx, vOldTail, vNewTail }
    for (const s of snakes) {
      if (s.edges.length === 0) continue;
      const tailEIdx = s.edges[0];
      const tailEdge = this.wallEdges[tailEIdx];
      // Avoid opening a direct cheap shortcut between playerCell and endCell
      if ((tailEdge.u === playerCell && tailEdge.v === this.endCell) || (tailEdge.v === playerCell && tailEdge.u === this.endCell)) {
        continue;
      }
      // Anti-camping shield: resist opening shortcut walls directly in front of the player!
      if (isCampingShortcut(tailEdge.u, tailEdge.v) && Math.random() < shieldProb) {
        continue;
      }
      this.setWallSymmetric(tailEdge.u, tailEdge.dir, false);
      this.wallEdgeOwner.delete(tailEIdx);
      pulledTails.set(s.id, {
        eIdx: tailEIdx,
        edge: tailEdge,
        vOldTail: s.vertices[0],
        vNewTail: s.vertices[1]
      });
    }

    // Phase 2: Shuffled simultaneous head extension (each snake advances 1 corner forward if connectivity holds!)
    const order = snakes.slice();
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = order[i]; order[i] = order[j]; order[j] = tmp;
    }

    const tryAdvanceFromHead = (s, pulled) => {
      const headV = s.vertices[s.vertices.length - 1];
      const prevE = this.wallEdges[s.edges[s.edges.length - 1]];
      const prevFromV = s.vertices[s.vertices.length - 2];
      const prevVec = getEdgeVec(prevE, prevFromV);
      const adj = this.wallVertexAdj.get(headV) || [];

      const cands = [];
      for (const candIdx of adj) {
        if (candIdx === s.lastVacated) continue;
        if (pulled && candIdx === pulled.eIdx) continue;
        if (this.wallEdgeOwner.has(candIdx)) continue;
        const ce = this.wallEdges[candIdx];
        if (this.turnstileEdgeKeys && this.turnstileEdgeKeys.has(ce.key)) continue;
        if (ce.u.walls.get(ce.dir) !== false) continue; // Already closed
        const nextV = (ce.vA === headV) ? ce.vB : ce.vA;
        if (s.vertices.includes(nextV)) continue; // Don't bite own tail/body!
        // Never slam a wall directly onto playerCell's side if we have other choices
        const touchesPlayer = (ce.u === playerCell || ce.v === playerCell);
        const vec = getEdgeVec(ce, headV);
        const dot = vec.x * prevVec.x + vec.y * prevVec.y;
        const crowd = occupiedVerts.get(nextV) || 0;
        // Strong Nokia-Snake momentum + adversarial rerouting (cut across upcoming solution corridors!)
        const onSolAhead = (adv && adv.solAheadKeys.has(ce.key)) ? (2.2 + 2.8 * advNorm) : 0;
        const score = (dot > 0.7 ? 2.4 : (dot > -0.2 ? 1.5 : 0.4)) + onSolAhead - crowd * 1.1 - (touchesPlayer ? 1.5 : 0) + Math.random() * 1.3;
        cands.push({ candIdx, ce, nextV, score });
      }

      cands.sort((a, b) => b.score - a.score);
      for (const item of cands) {
        if (canReachWithout(item.ce.u, item.ce.v, item.ce)) {
          return item;
        }
      }
      return null;
    };

    for (const s of order) {
      const pulled = pulledTails.get(s.id);
      if (!pulled) continue;

      let chosen = tryAdvanceFromHead(s, pulled);
      let reversed = false;

      // If blocked at head, gracefully reverse snake direction (head <-> tail) ONLY if restoring pulled tail preserves connectivity!
      if (!chosen && s.edges.length >= 2 && canReachWithout(pulled.edge.u, pulled.edge.v, pulled.edge)) {
        this.setWallSymmetric(pulled.edge.u, pulled.edge.dir, true);
        this.wallEdgeOwner.set(pulled.eIdx, s);

        s.edges.reverse();
        s.vertices.reverse();
        const revTailIdx = s.edges[0];
        const revTailEdge = this.wallEdges[revTailIdx];
        if (!((revTailEdge.u === playerCell && revTailEdge.v === this.endCell) || (revTailEdge.v === playerCell && revTailEdge.u === this.endCell))) {
          this.setWallSymmetric(revTailEdge.u, revTailEdge.dir, false);
          this.wallEdgeOwner.delete(revTailIdx);
          const revPulled = {
            eIdx: revTailIdx,
            edge: revTailEdge,
            vOldTail: s.vertices[0],
            vNewTail: s.vertices[1]
          };
          chosen = tryAdvanceFromHead(s, revPulled);
          if (chosen) {
            reversed = true;
            pulledTails.set(s.id, revPulled);
          } else {
            // Restore reversed tail ONLY if safe (always safe here since nothing else closed since opening it!)
            if (canReachWithout(revTailEdge.u, revTailEdge.v, revTailEdge)) {
              this.setWallSymmetric(revTailEdge.u, revTailEdge.dir, true);
              this.wallEdgeOwner.set(revTailIdx, s);
            } else {
              // Shed tail smoothly if needed
              s.edges.shift();
              s.vertices.shift();
              tails.push({ edge: revTailEdge, fromV: revPulled.vOldTail, toV: revPulled.vNewTail });
            }
          }
        }
      }

      if (chosen) {
        const activePulled = pulledTails.get(s.id);
        // Commit head extension (already verified by canReachWithout inside tryAdvanceFromHead!)
        this.setWallSymmetric(chosen.ce.u, chosen.ce.dir, true);
        this.wallEdgeOwner.set(chosen.candIdx, s);

        const headFromV = s.vertices[s.vertices.length - 1];
        s.edges.shift();
        s.edges.push(chosen.candIdx);
        s.vertices.shift();
        s.vertices.push(chosen.nextV);
        s.lastVacated = activePulled.eIdx;

        occupiedVerts.set(activePulled.vOldTail, Math.max(0, (occupiedVerts.get(activePulled.vOldTail) || 1) - 1));
        occupiedVerts.set(chosen.nextV, (occupiedVerts.get(chosen.nextV) || 0) + 1);

        const headAnim = { edge: chosen.ce, fromV: headFromV, toV: chosen.nextV };
        const tailAnim = { edge: activePulled.edge, fromV: activePulled.vOldTail, toV: activePulled.vNewTail };
        s.growingHead = headAnim;
        s.retractingTail = tailAnim;
        heads.push(headAnim);
        tails.push(tailAnim);
        closed.push({ from: chosen.ce.u, to: chosen.ce.v, dir: chosen.ce.dir });
        movedCount++;
      } else if (!reversed) {
        // Only restore tail if closing it preserves 100% connectivity!
        if (canReachWithout(pulled.edge.u, pulled.edge.v, pulled.edge)) {
          this.setWallSymmetric(pulled.edge.u, pulled.edge.dir, true);
          this.wallEdgeOwner.set(pulled.eIdx, s);
        } else {
          // Another snake relied on this open tail as a bridge: shed tail smoothly & let a short snake grow +1!
          s.edges.shift();
          s.vertices.shift();
          occupiedVerts.set(pulled.vOldTail, Math.max(0, (occupiedVerts.get(pulled.vOldTail) || 1) - 1));
          const tailAnim = { edge: pulled.edge, fromV: pulled.vOldTail, toV: pulled.vNewTail };
          s.retractingTail = tailAnim;
          tails.push(tailAnim);
          movedCount++;
        }
      }
    }

    // Maintain exact labyrinth wall density forever (never thins out after 1000+ beats!):
    // If any snake shed a bridge-tail, grow short snakes from their head or sprout a new crawling wall-worm
    // on a verified non-bridge edge (strictly preserving 100% connectivity!).
    const targetWalls = this.targetWallCount || 0;
    let currentClosed = this.wallEdgeOwner.size;
    let deficit = targetWalls - currentClosed;

    if (deficit > 0) {
      // Pass A: grow existing snakes (< 7 segments) cleanly from their leading corner
      const growPool = snakes.filter(s => s.edges.length > 0 && s.edges.length < 7);
      growPool.sort((a, b) => a.edges.length - b.edges.length);
      for (const gs of growPool) {
        if (deficit <= 0) break;
        const extra = tryAdvanceFromHead(gs, null);
        if (extra) {
          this.setWallSymmetric(extra.ce.u, extra.ce.dir, true);
          this.wallEdgeOwner.set(extra.candIdx, gs);
          const headFromV = gs.vertices[gs.vertices.length - 1];
          gs.edges.push(extra.candIdx);
          gs.vertices.push(extra.nextV);
          const headAnim = { edge: extra.ce, fromV: headFromV, toV: extra.nextV };
          gs.growingHead = headAnim;
          heads.push(headAnim);
          closed.push({ from: extra.ce.u, to: extra.ce.v, dir: extra.ce.dir });
          deficit--;
        }
      }

      // Pass B: if still short, sprout fresh crawling wall-snakes on non-bridge open edges
      if (deficit > 0) {
        const openPool = [];
        for (const e of this.wallEdges) {
          if (this.turnstileEdgeKeys && this.turnstileEdgeKeys.has(e.key)) continue;
          if (e.u.walls.get(e.dir) === false && !this.wallEdgeOwner.has(e.idx)) {
            if (e.u === playerCell || e.v === playerCell) continue;
            openPool.push(e);
          }
        }
        for (let i = openPool.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          const tmp = openPool[i]; openPool[i] = openPool[j]; openPool[j] = tmp;
        }
        for (const ce of openPool) {
          if (deficit <= 0) break;
          if (canReachWithout(ce.u, ce.v, ce)) {
            this.setWallSymmetric(ce.u, ce.dir, true);
            const newSnake = {
              id: snakes.length + Math.floor(Math.random() * 100000),
              edges: [ce.idx],
              vertices: [ce.vA, ce.vB],
              lastVacated: -1,
              growingHead: { edge: ce, fromV: ce.vA, toV: ce.vB },
              retractingTail: null
            };
            this.wallEdgeOwner.set(ce.idx, newSnake);
            snakes.push(newSnake);
            heads.push(newSnake.growingHead);
            closed.push({ from: ce.u, to: ce.v, dir: ce.dir });
            deficit--;
          }
        }
      }
    }

    // Prune any empty 0-length snake stubs
    if (snakes.some(s => s.edges.length === 0)) {
      this.wallSnakes = snakes.filter(s => s.edges.length > 0);
    }

    this.originDirty = true;
    return { heads, tails, closed, movedCount, totalSnakes: snakes.length };
  }

  // --- CLASSICAL ROTATING DOORS / TURNSTILES (Move-Driven Pivoting Walls) ---
  // Selects well-spaced symmetric interior wall-corner hubs across ALL 6 shapes & 5 topologies
  // (4-spoke 90° on Square/Rect/Circle/Star, 3-spoke 120° on Hexagon, 6-spoke 60° on Triangle).
  // Doors swing clockwise ONLY when the player moves (every K moves) — zero waiting cheese!
  initTurnstiles(challenge = 50) {
    this.turnstiles = [];
    this.turnstileEdgeKeys = new Set();
    if (!this.cells || this.cells.length < 4) return;

    this.buildWallDualGraph();
    const mType = this.meshType || (this.shape === 'circle' ? 'polar_circle' : (this.shape === 'star' ? 'polar_star' : (this.shape === 'hexagon' ? 'hexagon' : (this.shape === 'triangle' ? 'triangle' : 'square'))));
    const expectedDeg = mType === 'hexagon' ? 3 : (mType === 'triangle' ? 6 : 4);
    const chal = Math.min(100, Math.max(0, typeof challenge === 'number' ? challenge : 50));
    const chalNorm = chal / 100;

    // Identify cells on the initial optimal solution path so turnstiles guard meaningful routes
    const solCells = new Set();
    if (this.startCell && this.endCell) {
      const parent = new Map([[this.startCell, null]]);
      const q = [this.startCell];
      for (let i = 0; i < q.length; i++) {
        const c = q[i];
        if (c === this.endCell) break;
        for (const [d, nb] of c.neighbors.entries()) {
          if (nb && c.walls.get(d) === false && !parent.has(nb)) {
            parent.set(nb, c);
            q.push(nb);
          }
        }
      }
      if (parent.has(this.endCell)) {
        let cur = this.endCell;
        while (cur) {
          solCells.add(cur);
          cur = parent.get(cur);
        }
      }
    }

    const edgeLocalEndpoints = (e) => {
      const m = e.meta;
      if (m.kind === 'sq') {
        return { ax: m.c1, ay: m.r1, bx: m.c2, by: m.r2 };
      }
      if (m.kind === 'hex') {
        const cx = 1.7320508 * (m.q + m.r * 0.5);
        const cy = 1.5 * m.r;
        const a1 = (m.sideIdx * 60 - 30) * (Math.PI / 180);
        const a2 = ((m.sideIdx + 1) * 60 - 30) * (Math.PI / 180);
        return {
          ax: cx + Math.cos(a1), ay: cy + Math.sin(a1),
          bx: cx + Math.cos(a2), by: cy + Math.sin(a2)
        };
      }
      if (m.kind === 'tri') {
        const h = 0.8660254;
        return { ax: m.x1, ay: m.y1 * h, bx: m.x2, by: m.y2 * h };
      }
      if (m.kind === 'pol_in') {
        const aA = (m.s / m.numS) * 2 * Math.PI;
        const aB = ((m.s + 1) / m.numS) * 2 * Math.PI;
        return {
          ax: m.r * Math.cos(aA), ay: m.r * Math.sin(aA),
          bx: m.r * Math.cos(aB), by: m.r * Math.sin(aB)
        };
      }
      if (m.kind === 'pol_cw') {
        const a = ((m.s + 1) / m.numS) * 2 * Math.PI;
        return {
          ax: m.r * Math.cos(a), ay: m.r * Math.sin(a),
          bx: (m.r + 1) * Math.cos(a), by: (m.r + 1) * Math.sin(a)
        };
      }
      return { ax: 0, ay: 0, bx: 1, by: 0 };
    };

    const candidates = [];
    for (const [vId, adjIndices] of this.wallVertexAdj.entries()) {
      if (adjIndices.length !== expectedDeg) continue;

      const spokeItems = [];
      let closedCount = 0;
      let touchesSol = 0;
      let valid = true;

      for (const eIdx of adjIndices) {
        const e = this.wallEdges[eIdx];
        if (!e || !e.u || !e.v) { valid = false; break; }
        const pts = edgeLocalEndpoints(e);
        const isA = (e.vA === vId);
        const px = isA ? pts.ax : pts.bx;
        const py = isA ? pts.ay : pts.by;
        const fx = isA ? pts.bx : pts.ax;
        const fy = isA ? pts.by : pts.ay;
        const ang = Math.atan2(fy - py, fx - px);
        const isClosed = e.u.walls.get(e.dir) !== false;
        if (isClosed) closedCount++;
        if (solCells.has(e.u) || solCells.has(e.v)) touchesSol++;
        spokeItems.push({ edge: e, ang, isClosed });
      }
      if (!valid) continue;
      // Need at least 1 wall blade AND at least 1 open doorway so swinging actually transforms passages!
      if (closedCount === 0 || closedCount === expectedDeg) continue;

      spokeItems.sort((a, b) => a.ang - b.ang);
      const balanceScore = (expectedDeg === 4 && closedCount === 2) ||
        (expectedDeg === 3 && (closedCount === 1 || closedCount === 2)) ||
        (expectedDeg === 6 && closedCount >= 2 && closedCount <= 4) ? 2.0 : 1.0;

      // Deterministic hash tie-breaker from vId so the same maze seed spawns consistent hubs!
      let h = 2166136261 >>> 0;
      for (let i = 0; i < vId.length; i++) {
        h ^= vId.charCodeAt(i);
        h = Math.imul(h, 16777619) >>> 0;
      }
      const jitter = (h % 1000) / 1000;
      const priority = (touchesSol > 0 ? 3.5 : 0) + balanceScore + jitter * 1.4;
      candidates.push({ vId, spokeItems, priority });
    }

    candidates.sort((a, b) => b.priority - a.priority);

    const targetCount = Math.min(
      36,
      Math.max(2, Math.round(candidates.length * (0.16 + 0.22 * chalNorm)))
    );

    const usedVertices = new Set();
    const usedEdges = new Set();

    for (const cand of candidates) {
      if (this.turnstiles.length >= targetCount) break;
      if (usedVertices.has(cand.vId)) continue;

      let conflict = false;
      for (const s of cand.spokeItems) {
        if (usedEdges.has(s.edge.key) || usedVertices.has(s.edge.vA) || usedVertices.has(s.edge.vB)) {
          conflict = true;
          break;
        }
      }
      if (conflict) continue;

      const edges = cand.spokeItems.map(s => s.edge);
      const closedMask = cand.spokeItems.map(s => s.isClosed);

      usedVertices.add(cand.vId);
      for (const e of edges) {
        usedEdges.add(e.key);
        usedVertices.add(e.vA);
        usedVertices.add(e.vB);
        this.turnstileEdgeKeys.add(e.key);
      }

      this.turnstiles.push({
        id: this.turnstiles.length,
        vId: cand.vId,
        edges,
        k: expectedDeg,
        stepAngle: (2 * Math.PI) / expectedDeg,
        initialClosedMask: closedMask.slice(),
        closedMask: closedMask.slice(),
        prevClosedMask: closedMask.slice(),
        lastRotated: false,
        phase: 0
      });
    }
    this.wallSnakesDirty = true;
  }

  resetTurnstiles() {
    if (!this.turnstiles || this.turnstiles.length === 0) return;
    for (const ts of this.turnstiles) {
      for (let i = 0; i < ts.k; i++) {
        this.setWallSymmetric(ts.edges[i].u, ts.edges[i].dir, ts.initialClosedMask[i]);
      }
      ts.closedMask = ts.initialClosedMask.slice();
      ts.prevClosedMask = ts.initialClosedMask.slice();
      ts.lastRotated = false;
      ts.phase = 0;
    }
    this.originDirty = true;
  }

  // Rotates every turnstile hub 1 spoke clockwise while strictly ensuring playerCell keeps >= 1 open exit
  stepTurnstiles(playerCell = null) {
    if (!this.turnstiles || this.turnstiles.length === 0) {
      return { rotatedCount: 0, opened: [], closed: [] };
    }

    const hasOpenExit = (cell) => {
      if (!cell) return true;
      for (const [d, nb] of cell.neighbors.entries()) {
        if (nb && cell.walls.get(d) === false) return true;
      }
      return false;
    };

    const opened = [];
    const closed = [];
    let rotatedCount = 0;

    for (const ts of this.turnstiles) {
      const k = ts.k;
      const nextMask = new Array(k);
      for (let i = 0; i < k; i++) {
        nextMask[i] = ts.closedMask[(i - 1 + k) % k];
      }

      // Tentatively apply clockwise rotation
      for (let i = 0; i < k; i++) {
        this.setWallSymmetric(ts.edges[i].u, ts.edges[i].dir, nextMask[i]);
      }

      // Non-softlock invariant: playerCell must always retain >= 1 open passage so they can keep moving!
      if (playerCell && !hasOpenExit(playerCell)) {
        for (let i = 0; i < k; i++) {
          this.setWallSymmetric(ts.edges[i].u, ts.edges[i].dir, ts.closedMask[i]);
        }
        ts.prevClosedMask = ts.closedMask.slice();
        ts.lastRotated = false;
        continue;
      }

      for (let i = 0; i < k; i++) {
        const wasClosed = ts.closedMask[i];
        const nowClosed = nextMask[i];
        if (wasClosed && !nowClosed) {
          opened.push({ from: ts.edges[i].u, to: ts.edges[i].v, dir: ts.edges[i].dir });
        } else if (!wasClosed && nowClosed) {
          closed.push({ from: ts.edges[i].u, to: ts.edges[i].v, dir: ts.edges[i].dir });
        }
      }

      ts.prevClosedMask = ts.closedMask.slice();
      ts.closedMask = nextMask;
      ts.phase = (ts.phase + 1) % k;
      ts.lastRotated = true;
      rotatedCount++;
    }

    if (rotatedCount > 0) {
      this.originDirty = true;
    }
    return { rotatedCount, opened, closed };
  }

  // Maze Snake Mode (3-Tier Progression):
  // - Kids (< 50%): wanders playfully through open corridors only (no wall changes); catching player respawns at Start.
  // - Solver (50%..85%): actively solves the maze through open corridors only (cannot change/shift walls!).
  //   Targets Mouse (`endCell`) when Cat & Mouse is ON & Challenge > 50%, otherwise hunts player.
  // - Wall-Carver (> 85%): Origin-Shift wall-breaking hunter (opens walls ahead, seals behind while staying 100% connected!).
  initOriginShift(playerCell = null, preferredRoot = null, avoidEndCell = false) {
    if (!this.cells || this.cells.length < 4) return;

    const bfsGridDist = (src) => {
      const dist = new Map([[src, 0]]);
      const q = [src];
      for (let i = 0; i < q.length; i++) {
        const d = dist.get(q[i]);
        for (let nb of q[i].neighbors.values()) {
          if (nb && !dist.has(nb)) {
            dist.set(nb, d + 1);
            q.push(nb);
          }
        }
      }
      return dist;
    };

    let root = preferredRoot;
    if (!root || !this.cells.includes(root)) {
      if (playerCell) {
        const distP = bfsGridDist(playerCell);
        const distE = (avoidEndCell && this.endCell) ? bfsGridDist(this.endCell) : null;
        if (distE) {
          // When hunting the Mouse, spawn the snake far from the Mouse (ideally at least as far as the player!)
          // while staying away from the player too, so small boards never start with an instant-loss spawn.
          const playerToMouse = distE.get(playerCell) || 0;
          let maxE = 0;
          for (const c of this.cells) {
            const de = distE.get(c) || 0;
            if (de > maxE) maxE = de;
          }
          const minMouseDist = Math.max(3, Math.min(maxE, Math.max(Math.floor(maxE * 0.72), Math.ceil(playerToMouse * 0.85))));
          const fairCells = this.cells.filter(c => {
            if (c === playerCell || c === this.endCell) return false;
            const dp = distP.get(c) || 0;
            const de = distE.get(c) || 0;
            return de >= minMouseDist && dp >= 2;
          });
          if (fairCells.length > 0) {
            root = fairCells[Math.floor(Math.random() * fairCells.length)];
          } else {
            const scored = this.cells
              .filter(c => c !== playerCell && c !== this.endCell)
              .map(c => ({ c, sc: (distE.get(c) || 0) * 1.45 + Math.min(distP.get(c) || 0, 4) * 0.75 }))
              .sort((a, b) => b.sc - a.sc);
            if (scored.length > 0) {
              const topK = Math.max(1, Math.min(4, Math.ceil(scored.length * 0.12)));
              root = scored[Math.floor(Math.random() * topK)].c;
            }
          }
        } else {
          let maxScore = 0;
          for (const c of this.cells) {
            const dp = distP.get(c) || 0;
            if (dp > maxScore) maxScore = dp;
          }
          const minSafe = Math.max(2, Math.floor(maxScore * 0.65));
          const farCells = this.cells.filter(c => c !== playerCell && (distP.get(c) || 0) >= minSafe);
          if (farCells.length > 0) {
            root = farCells[Math.floor(Math.random() * farCells.length)];
          }
        }
      }
      if (!root) {
        root = this.cells[Math.floor(Math.random() * this.cells.length)];
        if ((root === playerCell || (avoidEndCell && root === this.endCell)) && this.cells.length > 2) {
          root = this.cells.find(c => c !== playerCell && (!avoidEndCell || c !== this.endCell)) || root;
        }
      }
    }

    const outEdge = new Map();
    const visited = new Set([root]);
    const q = [root];
    let head = 0;
    outEdge.set(root, null);

    while (head < q.length) {
      const curr = q[head++];
      for (let [dir, nb] of curr.neighbors.entries()) {
        if (nb && curr.walls.get(dir) === false && !visited.has(nb)) {
          visited.add(nb);
          for (let [opDir, opCell] of nb.neighbors.entries()) {
            if (opCell === curr) {
              outEdge.set(nb, { dir: opDir, to: curr });
              break;
            }
          }
          q.push(nb);
        }
      }
    }

    const preservedTrail = (preferredRoot && root === preferredRoot && this.originTrail && this.originTrail.length > 0);
    this.originCell = root;
    if (!preservedTrail) {
      this.prevOriginCell = null;
      this.originDir = null;
      this.originTrail = [root];
      this.snakeStepCount = 0;
    }
    this.originOutEdge = outEdge;
    this.originDirty = false;
  }

  stepOriginShift(steps = 1, playerCell = null, pathHistory = [], challenge = 50, catMouseEnabled = false, slidingActive = false, slideProgress = 0) {
    if (!this.cells || this.cells.length < 4) {
      return { opened: [], closed: [], origin: null, trail: [], caughtPlayer: false, caughtMouse: false };
    }

    const huntMouse = Boolean(catMouseEnabled && challenge > 50 && this.endCell);
    const targetCell = huntMouse ? this.endCell : playerCell;
    const canCarveWalls = (challenge > 85);

    if (!this.originCell || !this.cells.includes(this.originCell)) {
      this.initOriginShift(playerCell, null, huntMouse);
    } else if (canCarveWalls && (this.originDirty || !this.originOutEdge || !this.originOutEdge.has(this.originCell))) {
      this.initOriginShift(playerCell, this.originCell, huntMouse);
    }

    const opened = [];
    const closed = [];
    let caughtPlayer = false;
    let caughtMouse = false;

    // --- TIERS 1 & 2 (Challenge <= 85%): Corridor-Only Snake (NEVER changes/shifts walls!) ---
    if (!canCarveWalls) {
      const solving = Boolean(targetCell && challenge >= 50);
      const solveProb = solving ? (0.64 + 0.34 * Math.min(1, (challenge - 50) / 35)) : 0;

      // Exact open-corridor BFS distance from targetCell so the snake genuinely solves the maze!
      let corridorDist = null;
      if (solving && targetCell) {
        corridorDist = new Map([[targetCell, 0]]);
        const bq = [targetCell];
        for (let i = 0; i < bq.length; i++) {
          const cur = bq[i];
          const d = corridorDist.get(cur);
          const adj = slidingActive
            ? this.getSlidingOpenNeighbors(cur, slideProgress)
            : [...cur.neighbors.entries()].filter(([dir, nb]) => nb && cur.walls.get(dir) === false).map(([dir, nb]) => ({ dir, neighbor: nb }));
          for (const item of adj) {
            if (item.neighbor && !corridorDist.has(item.neighbor)) {
              corridorDist.set(item.neighbor, d + 1);
              bq.push(item.neighbor);
            }
          }
        }
      }

      for (let s = 0; s < steps; s++) {
        const origin = this.originCell;
        if (huntMouse && origin === this.endCell) {
          caughtMouse = true;
          break;
        }
        if (playerCell && origin === playerCell) {
          caughtPlayer = true;
          break;
        }

        const openOpts = slidingActive
          ? this.getSlidingOpenNeighbors(origin, slideProgress)
          : [...origin.neighbors.entries()].filter(([dir, nb]) => nb && origin.walls.get(dir) === false).map(([dir, nb]) => ({ dir, neighbor: nb }));

        if (openOpts.length === 0) break;

        let pick;
        const strikeTarget = solving ? openOpts.find(o => o.neighbor === targetCell) : null;
        if (strikeTarget) {
          pick = strikeTarget;
        } else if (solving && corridorDist && Math.random() < solveProb) {
          const sorted = openOpts.slice().sort((a, b) => {
            const daVal = corridorDist.get(a.neighbor);
            const dbVal = corridorDist.get(b.neighbor);
            const da = daVal !== undefined ? daVal : 9999;
            const db = dbVal !== undefined ? dbVal : 9999;
            if (da !== db) return da - db;
            const aback = a.neighbor === this.prevOriginCell ? 1 : 0;
            const bback = b.neighbor === this.prevOriginCell ? 1 : 0;
            return aback - bback;
          });
          pick = sorted[0];
        } else {
          // Playful momentum along open corridors (avoid backtracking unless dead end)
          const nonBack = openOpts.filter(o => o.neighbor !== this.prevOriginCell);
          const pool = nonBack.length > 0 ? nonBack : openOpts;
          const straight = pool.find(o => this.originDir && o.dir === this.originDir);
          if (straight && Math.random() < 0.65) {
            pick = straight;
          } else {
            pick = pool[Math.floor(Math.random() * pool.length)];
          }
        }

        this.prevOriginCell = origin;
        this.originDir = pick.dir;
        this.originCell = pick.neighbor;
        if (!this.originTrail) this.originTrail = [];
        this.originTrail.push(pick.neighbor);
        if (this.originTrail.length > 10) {
          this.originTrail.shift();
        }

        if (huntMouse && pick.neighbor === this.endCell) {
          caughtMouse = true;
          break;
        }
        if (playerCell && pick.neighbor === playerCell) {
          caughtPlayer = true;
          break;
        }
      }

      return {
        opened,
        closed,
        origin: this.originCell,
        trail: this.originTrail ? this.originTrail.slice() : [],
        caughtPlayer,
        caughtMouse
      };
    }

    // --- TIER 3 (Challenge > 85%): Nightmare Origin-Shift Wall-Carving Hunter! ---
    // Follows open corridors between wall-smashes and carves shortcuts through solid walls on a tuned cadence
    // so Nightmare feels ferocious & tactical rather than an unbeatable straight-line ghost on small grids.
    const trailEdgeKeys = new Set();
    for (let i = 0; i < pathHistory.length - 1; i++) {
      const a = pathHistory[i], b = pathHistory[i + 1];
      trailEdgeKeys.add(a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`);
    }

    const nightNorm = Math.min(1, (challenge - 85) / 15);
    const huntProb = 0.60 + 0.24 * nightNorm; // 60%..84% smart tracking
    const carveCadence = huntMouse ? (challenge >= 96 ? 3 : 4) : (challenge >= 96 ? 2 : 3);

    let distToTarget = null;
    let corridorDistToTarget = null;
    if (targetCell) {
      distToTarget = new Map([[targetCell, 0]]);
      const bq = [targetCell];
      for (let i = 0; i < bq.length; i++) {
        const cur = bq[i];
        const d = distToTarget.get(cur);
        for (let nb of cur.neighbors.values()) {
          if (nb && !distToTarget.has(nb)) {
            distToTarget.set(nb, d + 1);
            bq.push(nb);
          }
        }
      }

      corridorDistToTarget = new Map([[targetCell, 0]]);
      const cq = [targetCell];
      for (let i = 0; i < cq.length; i++) {
        const cur = cq[i];
        const d = corridorDistToTarget.get(cur);
        for (let [dir, nb] of cur.neighbors.entries()) {
          if (nb && cur.walls.get(dir) === false && !corridorDistToTarget.has(nb)) {
            corridorDistToTarget.set(nb, d + 1);
            cq.push(nb);
          }
        }
      }
    }

    for (let s = 0; s < steps; s++) {
      const origin = this.originCell;
      if (huntMouse && origin === this.endCell) {
        caughtMouse = true;
        break;
      }
      if (origin === playerCell) {
        caughtPlayer = true;
        break;
      }

      this.snakeStepCount = (this.snakeStepCount || 0) + 1;
      const canCarveThisStep = (this.snakeStepCount % carveCadence === 0);

      const candidates = [];
      for (let [dir, nb] of origin.neighbors.entries()) {
        if (!nb) continue;
        if ((origin === playerCell && nb === this.endCell) || (nb === playerCell && origin === this.endCell)) {
          continue;
        }
        const isOpen = (origin.walls.get(dir) === false);
        if (!isOpen && (origin.isOver || origin.isUnder || nb.isOver || nb.isUnder)) {
          continue; // Never smash through Weave bridge walls; snake may still travel open bridge corridors!
        }
        const oldOut = this.originOutEdge.get(nb);
        if (!isOpen && nb !== playerCell && oldOut && (nb === playerCell || oldOut.to === playerCell)) {
          continue;
        }
        const isPrev = (nb === this.prevOriginCell);
        const sameDir = (this.originDir && dir === this.originDir);
        const recentlyInSnake = this.originTrail && this.originTrail.includes(nb);
        const wouldCutTrail = (!isOpen && oldOut)
          ? trailEdgeKeys.has(nb.id < oldOut.to.id ? `${nb.id}|${oldOut.to.id}` : `${oldOut.to.id}|${nb.id}`)
          : false;
        const tDistVal = distToTarget ? distToTarget.get(nb) : undefined;
        const cDistVal = corridorDistToTarget ? corridorDistToTarget.get(nb) : undefined;
        const tDist = tDistVal !== undefined ? tDistVal : 999;
        const cDist = cDistVal !== undefined ? cDistVal : 999;
        candidates.push({ dir, nb, isOpen, oldOut, isPrev, sameDir, recentlyInSnake, wouldCutTrail, tDist, cDist });
      }

      if (candidates.length === 0) {
        this.initOriginShift(playerCell, null, huntMouse);
        break;
      }

      const openCands = candidates.filter(c => c.isOpen);
      const allowedCands = (canCarveThisStep || openCands.length === 0) ? candidates : openCands;

      const nonBack = allowedCands.filter(c => !c.isPrev);
      const pool = nonBack.length > 0 ? nonBack : allowedCands;
      const cleanPool = pool.filter(c => !c.wouldCutTrail && !c.recentlyInSnake);
      const activePool = cleanPool.length > 0 ? cleanPool : (pool.filter(c => !c.wouldCutTrail).length > 0 ? pool.filter(c => !c.wouldCutTrail) : pool);

      let pick;
      const openStrike = openCands.find(c => c.nb === targetCell);
      const carveStrike = canCarveThisStep ? allowedCands.find(c => c.nb === targetCell) : null;
      if (openStrike) {
        pick = openStrike;
      } else if (carveStrike) {
        pick = carveStrike;
      } else if (distToTarget && Math.random() < huntProb) {
        const curCorrVal = corridorDistToTarget ? corridorDistToTarget.get(origin) : undefined;
        const curCorrD = curCorrVal !== undefined ? curCorrVal : 999;
        const curTargetVal = distToTarget.get(origin);
        const curTargetD = curTargetVal !== undefined ? curTargetVal : 0;
        const bestOpen = openCands.length > 0
          ? openCands.slice().sort((a, b) => a.cDist - b.cDist)[0]
          : null;
        // On a carve step, only smash through a closed wall if open corridors are a real detour (or blocked)
        const preferCarve = canCarveThisStep && (!bestOpen || bestOpen.cDist >= curCorrD || (curCorrD - curTargetD) >= 3);
        const sorted = pool.slice().sort((a, b) => {
          if (preferCarve) {
            const sa = a.tDist + (a.isOpen ? 0 : 0.35);
            const sb = b.tDist + (b.isOpen ? 0 : 0.35);
            if (sa !== sb) return sa - sb;
          } else {
            if (a.cDist !== b.cDist) return a.cDist - b.cDist;
          }
          if (a.sameDir !== b.sameDir) return a.sameDir ? -1 : 1;
          return (a.recentlyInSnake ? 1 : 0) - (b.recentlyInSnake ? 1 : 0);
        });
        pick = sorted[0];
      } else {
        const straightOpt = activePool.find(c => c.sameDir);
        if (straightOpt && Math.random() < 0.68) {
          pick = straightOpt;
        } else {
          const turnOpts = activePool.filter(c => !c.sameDir);
          const turnPool = turnOpts.length > 0 ? turnOpts : activePool;
          pick = turnPool[Math.floor(Math.random() * turnPool.length)];
        }
      }

      const wasClosed = (origin.walls.get(pick.dir) !== false);
      if (wasClosed) {
        origin.removeWall(pick.dir);
        opened.push({ from: origin, to: pick.nb, dir: pick.dir });
        this.originOutEdge.set(origin, { dir: pick.dir, to: pick.nb });
        this.originOutEdge.set(pick.nb, null);

        if (pick.oldOut && pick.oldOut.to !== origin) {
          if (pick.nb.walls.get(pick.oldOut.dir) === false) {
            this.restoreWall(pick.nb, pick.oldOut.dir);
            closed.push({ from: pick.nb, to: pick.oldOut.to, dir: pick.oldOut.dir });
          }
        }
        this.wallSnakesDirty = true;
      } else {
        // Moved through an already-open corridor: keep Origin-Shift spanning tree root synchronized
        // without changing any maze walls!
        this.originOutEdge.set(origin, { dir: pick.dir, to: pick.nb });
        this.originOutEdge.set(pick.nb, null);
      }

      this.prevOriginCell = origin;
      this.originDir = pick.dir;
      this.originCell = pick.nb;
      if (!this.originTrail) this.originTrail = [];
      this.originTrail.push(pick.nb);
      if (this.originTrail.length > 10) {
        this.originTrail.shift();
      }

      if (huntMouse && pick.nb === this.endCell) {
        caughtMouse = true;
        break;
      }
      if (pick.nb === playerCell) {
        caughtPlayer = true;
        break;
      }
    }

    return {
      opened,
      closed,
      origin: this.originCell,
      trail: this.originTrail ? this.originTrail.slice() : [],
      caughtPlayer,
      caughtMouse
    };
  }

  // --- LIVE WEAVE CARVING HELPERS (Native Ground-Up Weave Maze Generation!) ---
  // Finds valid live under-tunnel moves from `current` underneath an already-visited straight
  // corridor `M` (or 2-triangle diamond `(T1, T2)`) into an UNVISITED `farCell` on the opposite side.
  // Because each tunnel adds 2 new nodes (M_under + farCell) and 2 edges, the maze grows as a
  // 100% organic, non-planar exact spanning tree from cell #1 — never patched on afterward!
  findLiveWeaveOptions(current) {
    if (!current || current.isOver || current.isUnder) return [];

    const touchBridge = (cell) => !cell || Boolean(cell.isOver || cell.isUnder);
    const findDir = (fromCell, toCell) => {
      if (!fromCell || !toCell) return null;
      for (const [d, nb] of fromCell.neighbors.entries()) {
        if (nb === toCell) return d;
      }
      return null;
    };

    const options = [];

    // 1. SQUARE MESH
    if (this.meshType === 'square') {
      const opp = { up: 'down', down: 'up', left: 'right', right: 'left' };
      for (const [dir, M] of current.neighbors.entries()) {
        if (!M || !M.visited || touchBridge(M)) continue;
        if (current.walls.get(dir) === false) continue;

        const farCell = M.neighbors.get(dir);
        if (!farCell || farCell.visited || touchBridge(farCell)) continue;

        const isVertTunnel = (dir === 'up' || dir === 'down');
        const overD1 = isVertTunnel ? 'left' : 'up';
        const overD2 = isVertTunnel ? 'right' : 'down';
        const underD1 = opp[dir]; // points from M back to current
        const underD2 = dir;      // points from M to farCell

        const overN1 = M.neighbors.get(overD1);
        const overN2 = M.neighbors.get(overD2);
        if (!overN1 || !overN2 || touchBridge(overN1) || touchBridge(overN2)) continue;

        if (M.walls.get(overD1) === false && M.walls.get(overD2) === false &&
            M.walls.get(underD1) !== false && M.walls.get(underD2) !== false) {
          options.push({
            dir,
            cell: farCell,
            isWeaveTunnel: true,
            weavePlan: { kind: 'square', M, current, farCell, dirFromA: dir, dirFromB: opp[dir], overAxis: isVertTunnel ? 'horiz' : 'vert' }
          });
        }
      }
    }

    // 2. HEXAGON MESH
    else if (this.meshType === 'hexagon') {
      const HEX_AXES = [
        ['left', 'right'],
        ['up-left', 'down-right'],
        ['up-right', 'down-left']
      ];
      const ALL_HEX_DIRS = ['right', 'down-right', 'down-left', 'left', 'up-left', 'up-right'];
      const oppHex = {
        'right': 'left', 'left': 'right',
        'down-right': 'up-left', 'up-left': 'down-right',
        'down-left': 'up-right', 'up-right': 'down-left'
      };

      for (const [dir, M] of current.neighbors.entries()) {
        if (!M || !M.visited || touchBridge(M)) continue;
        if (current.walls.get(dir) === false) continue;

        const farCell = M.neighbors.get(dir);
        if (!farCell || farCell.visited || touchBridge(farCell)) continue;

        // Require clean 1-cell breathing room around all 6 sides of M
        let neighborBridge = false;
        let wouldIsolateTip = false;
        for (const [nd, nb] of M.neighbors.entries()) {
          if (touchBridge(nb)) { neighborBridge = true; break; }
          if (nb !== current && nb !== farCell && !nb.visited && nb.neighbors.size < 2) {
            wouldIsolateTip = true; break;
          }
        }
        if (neighborBridge || wouldIsolateTip) continue;

        const underD1 = oppHex[dir]; // M -> current
        const underD2 = dir;         // M -> farCell

        // M must be a clean straight-through hex corridor on one of the OTHER 2 opposing axes
        let matchedOver = null;
        for (let a = 0; a < 3; a++) {
          const [d1, d2] = HEX_AXES[a];
          if (d1 === underD1 || d1 === underD2) continue;
          if (M.walls.get(d1) === false && M.walls.get(d2) === false) {
            const othersClosed = ALL_HEX_DIRS.every(d => d === d1 || d === d2 || M.walls.get(d) !== false);
            if (othersClosed) {
              matchedOver = [d1, d2];
              break;
            }
          }
        }
        if (!matchedOver) continue;

        options.push({
          dir,
          cell: farCell,
          isWeaveTunnel: true,
          weavePlan: {
            kind: 'hexagon',
            M,
            current,
            farCell,
            dirFromA: dir,
            dirFromB: oppHex[dir],
            overDirs: matchedOver,
            underDirs: [underD1, underD2]
          }
        });
      }
    }

    // 3. POLAR CIRCLE & POLAR STAR
    else if (this.isPolarMesh()) {
      for (const [dir, M] of current.neighbors.entries()) {
        if (!M || !M.visited || touchBridge(M)) continue;
        if (current.walls.get(dir) === false) continue;
        if (M.row < 2 || M.row >= (this.rings || 4) - 1) continue;
        if (!M.outerCells || M.outerCells.length !== 1) continue;

        const I = M.neighbors.get('in');
        const O = M.neighbors.get('out_0');
        const L = M.neighbors.get('ccw');
        const R = M.neighbors.get('cw');
        if (!I || !O || !L || !R || I === O || L === R) continue;
        if (I.numSectors !== M.numSectors || O.numSectors !== M.numSectors) continue;
        if (touchBridge(I) || touchBridge(O) || touchBridge(L) || touchBridge(R)) continue;

        const dirFromMToCurrent = findDir(M, current);
        if (!dirFromMToCurrent) continue;

        let farDir, overAxis, underD1, underD2;
        if (dirFromMToCurrent === 'in' || dirFromMToCurrent === 'out_0') {
          if (!(M.walls.get('ccw') === false && M.walls.get('cw') === false && M.walls.get('in') !== false && M.walls.get('out_0') !== false)) continue;
          farDir = (dirFromMToCurrent === 'in') ? 'out_0' : 'in';
          overAxis = 'ring';
          underD1 = dirFromMToCurrent;
          underD2 = farDir;
        } else if (dirFromMToCurrent === 'ccw' || dirFromMToCurrent === 'cw') {
          if (!(M.walls.get('in') === false && M.walls.get('out_0') === false && M.walls.get('ccw') !== false && M.walls.get('cw') !== false)) continue;
          farDir = (dirFromMToCurrent === 'ccw') ? 'cw' : 'ccw';
          overAxis = 'radial';
          underD1 = dirFromMToCurrent;
          underD2 = farDir;
        } else {
          continue;
        }

        const farCell = M.neighbors.get(farDir);
        if (!farCell || farCell.visited || touchBridge(farCell)) continue;
        const dirFromB = findDir(farCell, M);
        if (!dirFromB) continue;

        options.push({
          dir,
          cell: farCell,
          isWeaveTunnel: true,
          weavePlan: {
            kind: 'polar',
            M,
            current,
            farCell,
            dirFromA: dir,
            dirFromB,
            underD1,
            underD2,
            overAxis
          }
        });
      }
    }

    // 4. TRIANGLE MESH (2-Triangle Rhombus Diamond Crossing!)
    else if (this.meshType === 'triangle') {
      const SHARED_DIRS = ['down', 'right', 'left'];
      for (const [dir, entryTri] of current.neighbors.entries()) {
        if (!entryTri || !entryTri.visited || touchBridge(entryTri)) continue;
        if (current.walls.get(dir) === false) continue;

        // Normalize upright T1 & inverted T2 sharing an open edge
        const candidatesT1T2 = [];
        if (entryTri.isUpright) {
          for (const sd of SHARED_DIRS) {
            if (entryTri.walls.get(sd) === false) {
              const p = entryTri.neighbors.get(sd);
              if (p && !p.isUpright && p.visited && !touchBridge(p)) {
                candidatesT1T2.push({ T1: entryTri, T2: p, sharedDir: sd, enterViaT1: true });
              }
            }
          }
        } else {
          for (const [nd, p] of entryTri.neighbors.entries()) {
            if (p && p.isUpright && p.visited && !touchBridge(p) && entryTri.walls.get(nd) === false) {
              const sd = findDir(p, entryTri);
              if (sd && SHARED_DIRS.includes(sd)) {
                candidatesT1T2.push({ T1: p, T2: entryTri, sharedDir: sd, enterViaT1: false });
              }
            }
          }
        }

        for (const pair of candidatesT1T2) {
          const { T1, T2, sharedDir, enterViaT1 } = pair;
          let axes;
          if (sharedDir === 'down') {
            axes = [
              { d1: 'left', c1: T1.neighbors.get('left'), d2: 'right', c2: T2.neighbors.get('right') },
              { d1: 'right', c1: T1.neighbors.get('right'), d2: 'left', c2: T2.neighbors.get('left') }
            ];
          } else if (sharedDir === 'right') {
            axes = [
              { d1: 'left', c1: T1.neighbors.get('left'), d2: 'right', c2: T2.neighbors.get('right') },
              { d1: 'down', c1: T1.neighbors.get('down'), d2: 'up', c2: T2.neighbors.get('up') }
            ];
          } else {
            axes = [
              { d1: 'right', c1: T1.neighbors.get('right'), d2: 'left', c2: T2.neighbors.get('left') },
              { d1: 'down', c1: T1.neighbors.get('down'), d2: 'up', c2: T2.neighbors.get('up') }
            ];
          }

          const a0 = axes[0], a1 = axes[1];
          if (!a0.c1 || !a0.c2 || !a1.c1 || !a1.c2) continue;
          if (touchBridge(a0.c1) || touchBridge(a0.c2) || touchBridge(a1.c1) || touchBridge(a1.c2)) continue;

          // Keep clean 1-hop breathing room around the rhombus
          const outerAdjTouch = [a0.c1, a0.c2, a1.c1, a1.c2].some(oc => {
            for (const nb2 of oc.neighbors.values()) {
              if (nb2 && nb2 !== T1 && nb2 !== T2 && touchBridge(nb2)) return true;
            }
            return false;
          });
          if (outerAdjTouch) continue;

          let over = null, under = null;
          if (T1.walls.get(a0.d1) === false && T2.walls.get(a0.d2) === false &&
              T1.walls.get(a1.d1) !== false && T2.walls.get(a1.d2) !== false) {
            over = a0; under = a1;
          } else if (T1.walls.get(a1.d1) === false && T2.walls.get(a1.d2) === false &&
                     T1.walls.get(a0.d1) !== false && T2.walls.get(a0.d2) !== false) {
            over = a1; under = a0;
          }
          if (!over || !under) continue;

          // Verify current matches one side of `under` and the opposite side `farCell` is UNVISITED!
          let farCell = null;
          if (enterViaT1 && under.c1 === current && !under.c2.visited) {
            farCell = under.c2;
          } else if (!enterViaT1 && under.c2 === current && !under.c1.visited) {
            farCell = under.c1;
          }
          if (!farCell) continue;

          const dirFromUnder1 = findDir(under.c1, T1);
          const dirFromUnder2 = findDir(under.c2, T2);
          if (!dirFromUnder1 || !dirFromUnder2) continue;

          options.push({
            dir,
            cell: farCell,
            isWeaveTunnel: true,
            weavePlan: {
              kind: 'triangle',
              T1,
              T2,
              over,
              under,
              dirFromUnder1,
              dirFromUnder2,
              farCell
            }
          });
        }
      }
    }

    return options;
  }

  executeLiveWeaveTunnel(plan) {
    if (!plan) return null;

    if (plan.kind === 'square') {
      const { M, current, farCell, dirFromA, dirFromB, overAxis } = plan;
      const M_under = new Cell(`${M.id}_under`, M.row, M.col, M.type);
      M_under.visited = true;
      M.isOver = true;
      M.overAxis = overAxis;
      M.bridgeUnder = M_under;
      M_under.isUnder = true;
      M_under.underAxis = overAxis === 'horiz' ? 'vert' : 'horiz';
      M_under.bridgeOver = M;

      M.neighbors.delete(dirFromB);
      M.neighbors.delete(dirFromA);
      M.walls.set(dirFromB, true);
      M.walls.set(dirFromA, true);

      current.neighbors.set(dirFromA, M_under);
      current.walls.set(dirFromA, false);
      M_under.neighbors.set(dirFromB, current);
      M_under.walls.set(dirFromB, false);

      farCell.neighbors.set(dirFromB, M_under);
      farCell.walls.set(dirFromB, false);
      M_under.neighbors.set(dirFromA, farCell);
      M_under.walls.set(dirFromA, false);

      if (overAxis === 'horiz') {
        M_under.walls.set('left', true);
        M_under.walls.set('right', true);
      } else {
        M_under.walls.set('up', true);
        M_under.walls.set('down', true);
      }

      this.cells.push(M_under);
      this.hasWeave = true;
      return farCell;
    }

    if (plan.kind === 'hexagon') {
      const { M, current, farCell, dirFromA, dirFromB, overDirs, underDirs } = plan;
      const ALL_HEX_DIRS = ['right', 'down-right', 'down-left', 'left', 'up-left', 'up-right'];
      const M_under = new Cell(`${M.id}_under`, M.row, M.col, M.type);
      M_under.q = M.q;
      M_under.r = M.r;
      M_under.visited = true;
      M.isOver = true;
      M.overDirs = overDirs;
      M.underDirs = underDirs;
      M.bridgeUnder = M_under;
      M_under.isUnder = true;
      M_under.overDirs = overDirs;
      M_under.underDirs = underDirs;
      M_under.bridgeOver = M;

      M.neighbors.delete(underDirs[0]);
      M.neighbors.delete(underDirs[1]);
      M.walls.set(underDirs[0], true);
      M.walls.set(underDirs[1], true);

      current.neighbors.set(dirFromA, M_under);
      current.walls.set(dirFromA, false);
      M_under.neighbors.set(underDirs[0], current);
      M_under.walls.set(underDirs[0], false);

      farCell.neighbors.set(dirFromB, M_under);
      farCell.walls.set(dirFromB, false);
      M_under.neighbors.set(underDirs[1], farCell);
      M_under.walls.set(underDirs[1], false);

      for (const d of ALL_HEX_DIRS) {
        if (d !== underDirs[0] && d !== underDirs[1]) M_under.walls.set(d, true);
      }

      this.cells.push(M_under);
      this.hasWeave = true;
      return farCell;
    }

    if (plan.kind === 'polar') {
      const { M, current, farCell, dirFromA, dirFromB, underD1, underD2, overAxis } = plan;
      const M_under = new Cell(`${M.id}_under`, M.row, M.col, M.type);
      M_under.numSectors = M.numSectors;
      M_under.visited = true;
      M.isOver = true;
      M.overAxis = overAxis;
      M.bridgeUnder = M_under;
      M_under.isUnder = true;
      M_under.underAxis = overAxis === 'ring' ? 'radial' : 'ring';
      M_under.bridgeOver = M;

      M.neighbors.delete(underD1);
      M.neighbors.delete(underD2);
      M.walls.set(underD1, true);
      M.walls.set(underD2, true);

      current.neighbors.set(dirFromA, M_under);
      current.walls.set(dirFromA, false);
      M_under.neighbors.set(underD1, current);
      M_under.walls.set(underD1, false);

      farCell.neighbors.set(dirFromB, M_under);
      farCell.walls.set(dirFromB, false);
      M_under.neighbors.set(underD2, farCell);
      M_under.walls.set(underD2, false);

      if (overAxis === 'ring') {
        M_under.walls.set('ccw', true);
        M_under.walls.set('cw', true);
      } else {
        M_under.walls.set('in', true);
        M_under.walls.set('out_0', true);
      }

      this.cells.push(M_under);
      this.hasWeave = true;
      return farCell;
    }

    if (plan.kind === 'triangle') {
      const { T1, T2, over, under, dirFromUnder1, dirFromUnder2, farCell } = plan;
      const M_under = new Cell(`${T1.id}_${T2.id}_under`, T1.row, T1.col, T1.type);
      M_under.visited = true;
      M_under.isUnder = true;
      M_under.bridgeT1 = T1;
      M_under.bridgeT2 = T2;
      M_under.bridgeOver = T1;
      if (T1.customTriCols) M_under.customTriCols = T1.customTriCols;

      T1.isOver = true;
      T1.isTriBridgePrimary = true;
      T1.bridgePartner = T2;
      T1.bridgeUnder = M_under;
      T1.bridgeOverEnds = [over.c1, over.c2];
      T1.bridgeUnderEnds = [under.c1, under.c2];
      T1.bridgeHiddenDir = under.d1;

      T2.isOver = true;
      T2.bridgePartner = T1;
      T2.bridgeUnder = M_under;
      T2.bridgeHiddenDir = under.d2;

      T1.neighbors.delete(under.d1);
      T1.walls.set(under.d1, true);
      T2.neighbors.delete(under.d2);
      T2.walls.set(under.d2, true);

      under.c1.neighbors.set(dirFromUnder1, M_under);
      under.c1.walls.set(dirFromUnder1, false);
      M_under.neighbors.set('tunnelA', under.c1);
      M_under.walls.set('tunnelA', false);

      under.c2.neighbors.set(dirFromUnder2, M_under);
      under.c2.walls.set(dirFromUnder2, false);
      M_under.neighbors.set('tunnelB', under.c2);
      M_under.walls.set('tunnelB', false);

      this.cells.push(M_under);
      this.hasWeave = true;
      return farCell;
    }

    return null;
  }

  // --- UNIVERSAL WEAVE / OVER-UNDER BRIDGES (ALL 5 Mesh Topologies!) ---
  // Injects cycle-preserving over/under bridges natively on Square, Hexagon, Polar Circle,
  // Polar Star, AND Triangle (2-triangle diamond crossings) while keeping 100% single
  // spanning-tree connectivity (zero cheap shortcuts, zero mid-bridge turns).
  applyWeaveBridges(rng, challenge = 50) {
    if (!this.cells || this.cells.length < 16) return 0;

    const randFloat = () => (rng && typeof rng.nextFloat === 'function' ? rng.nextFloat() : Math.random());
    const x = Math.min(1, Math.max(0, challenge / 100));
    const baseDensity = this.meshType === 'triangle' ? (0.022 + 0.032 * x) : (0.045 + 0.065 * x);
    const targetBridges = Math.max(2, Math.min(48, Math.round(this.cells.length * baseDensity)));

    const findDir = (fromCell, toCell) => {
      if (!fromCell || !toCell) return null;
      for (const [d, nb] of fromCell.neighbors.entries()) {
        if (nb === toCell) return d;
      }
      return null;
    };

    const findOpenPathEdges = (src, dst) => {
      const parent = new Map([[src, null]]);
      const parentDir = new Map();
      const q = [src];
      for (let i = 0; i < q.length; i++) {
        const cur = q[i];
        if (cur === dst) break;
        for (const [d, nb] of cur.neighbors.entries()) {
          if (nb && cur.walls.get(d) === false && !parent.has(nb)) {
            parent.set(nb, cur);
            parentDir.set(nb, d);
            q.push(nb);
          }
        }
      }
      if (!parent.has(dst)) return null;
      const edges = [];
      let cur = dst;
      while (cur && cur !== src) {
        const p = parent.get(cur);
        edges.push({ from: p, dir: parentDir.get(cur), to: cur });
        cur = p;
      }
      return edges;
    };

    const touchBridge = (cell) => {
      if (!cell) return true;
      return Boolean(cell.isOver || cell.isUnder);
    };

    const shuffle = (arr) => {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(randFloat() * (i + 1));
        const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
      }
      return arr;
    };

    const candidates = shuffle(this.cells.filter(c => c !== this.startCell && c !== this.endCell));
    let created = 0;

    // --- 1. SQUARE MESH (Orthogonal Over/Under Bridges) ---
    if (this.meshType === 'square') {
      for (const M of candidates) {
        if (created >= targetBridges) break;
        if (M === this.startCell || M === this.endCell || touchBridge(M)) continue;

        const U = M.neighbors.get('up');
        const D = M.neighbors.get('down');
        const L = M.neighbors.get('left');
        const R = M.neighbors.get('right');
        if (!U || !D || !L || !R) continue;
        if (touchBridge(U) || touchBridge(D) || touchBridge(L) || touchBridge(R)) continue;

        const horizOpen = (M.walls.get('left') === false && M.walls.get('right') === false && M.walls.get('up') !== false && M.walls.get('down') !== false);
        const vertOpen = (M.walls.get('up') === false && M.walls.get('down') === false && M.walls.get('left') !== false && M.walls.get('right') !== false);
        if (!horizOpen && !vertOpen) continue;

        const endA = horizOpen ? U : L;
        const endB = horizOpen ? D : R;
        const dirFromA = horizOpen ? 'down' : 'right';
        const dirFromB = horizOpen ? 'up' : 'left';

        const pathEdges = findOpenPathEdges(endA, endB);
        if (!pathEdges || pathEdges.length < 4) continue;

        const safeClose = pathEdges.filter(e =>
          e.from !== M && e.to !== M &&
          !e.from.isOver && !e.from.isUnder && !e.to.isOver && !e.to.isUnder
        );
        if (safeClose.length === 0) continue;

        const toClose = safeClose[Math.floor(safeClose.length * (0.3 + 0.4 * randFloat()))];
        this.restoreWall(toClose.from, toClose.dir);

        const M_under = new Cell(`${M.id}_under`, M.row, M.col, M.type);
        M.isOver = true;
        M.overAxis = horizOpen ? 'horiz' : 'vert';
        M.bridgeUnder = M_under;
        M_under.isUnder = true;
        M_under.underAxis = horizOpen ? 'vert' : 'horiz';
        M_under.bridgeOver = M;

        M.neighbors.delete(dirFromB);
        M.neighbors.delete(dirFromA);
        M.walls.set(dirFromB, true);
        M.walls.set(dirFromA, true);

        endA.neighbors.set(dirFromA, M_under);
        endA.walls.set(dirFromA, false);
        M_under.neighbors.set(dirFromB, endA);
        M_under.walls.set(dirFromB, false);

        endB.neighbors.set(dirFromB, M_under);
        endB.walls.set(dirFromB, false);
        M_under.neighbors.set(dirFromA, endB);
        M_under.walls.set(dirFromA, false);

        if (horizOpen) {
          M_under.walls.set('left', true);
          M_under.walls.set('right', true);
        } else {
          M_under.walls.set('up', true);
          M_under.walls.set('down', true);
        }

        this.cells.push(M_under);
        created++;
      }
    }

    // --- 2. HEXAGON MESH (60-Degree Axial Over/Under Bridges!) ---
    else if (this.meshType === 'hexagon') {
      const HEX_AXES = [
        ['left', 'right'],
        ['up-left', 'down-right'],
        ['up-right', 'down-left']
      ];
      const ALL_HEX_DIRS = ['right', 'down-right', 'down-left', 'left', 'up-left', 'up-right'];

      for (const M of candidates) {
        if (created >= targetBridges) break;
        if (M === this.startCell || M === this.endCell || touchBridge(M)) continue;

        // Require M to be a clean straight-through hex corridor (exactly 1 opposing axis open, all 4 other walls closed)
        let overAxisIdx = -1;
        for (let a = 0; a < 3; a++) {
          const [d1, d2] = HEX_AXES[a];
          if (M.walls.get(d1) === false && M.walls.get(d2) === false) {
            const othersClosed = ALL_HEX_DIRS.every(d => d === d1 || d === d2 || M.walls.get(d) !== false);
            if (othersClosed) {
              overAxisIdx = a;
              break;
            }
          }
        }
        if (overAxisIdx === -1) continue;

        const [overD1, overD2] = HEX_AXES[overAxisIdx];
        // Keep clean 1-cell breathing room around all 6 sides of each Hex bridge so bridges never crowd side-by-side
        let anyNeighborBridge = false;
        for (const nb of M.neighbors.values()) {
          if (touchBridge(nb)) { anyNeighborBridge = true; break; }
        }
        if (anyNeighborBridge) continue;

        const underAxisChoices = shuffle([0, 1, 2].filter(i => i !== overAxisIdx));
        for (const uIdx of underAxisChoices) {
          const [underD1, underD2] = HEX_AXES[uIdx];
          const endA = M.neighbors.get(underD1);
          const endB = M.neighbors.get(underD2);
          if (!endA || !endB || touchBridge(endA) || touchBridge(endB)) continue;

          const dirFromA = findDir(endA, M);
          const dirFromB = findDir(endB, M);
          if (!dirFromA || !dirFromB) continue;

          const pathEdges = findOpenPathEdges(endA, endB);
          if (!pathEdges || pathEdges.length < 4) continue;

          const safeClose = pathEdges.filter(e =>
            e.from !== M && e.to !== M &&
            !e.from.isOver && !e.from.isUnder && !e.to.isOver && !e.to.isUnder
          );
          if (safeClose.length === 0) continue;

          const toClose = safeClose[Math.floor(safeClose.length * (0.3 + 0.4 * randFloat()))];
          this.restoreWall(toClose.from, toClose.dir);

          const M_under = new Cell(`${M.id}_under`, M.row, M.col, M.type);
          M_under.q = M.q;
          M_under.r = M.r;
          M.isOver = true;
          M.overDirs = [overD1, overD2];
          M.underDirs = [underD1, underD2];
          M.bridgeUnder = M_under;
          M_under.isUnder = true;
          M_under.overDirs = [overD1, overD2];
          M_under.underDirs = [underD1, underD2];
          M_under.bridgeOver = M;

          M.neighbors.delete(underD1);
          M.neighbors.delete(underD2);
          M.walls.set(underD1, true);
          M.walls.set(underD2, true);

          endA.neighbors.set(dirFromA, M_under);
          endA.walls.set(dirFromA, false);
          M_under.neighbors.set(underD1, endA);
          M_under.walls.set(underD1, false);

          endB.neighbors.set(dirFromB, M_under);
          endB.walls.set(dirFromB, false);
          M_under.neighbors.set(underD2, endB);
          M_under.walls.set(underD2, false);

          for (const d of ALL_HEX_DIRS) {
            if (d !== underD1 && d !== underD2) M_under.walls.set(d, true);
          }

          this.cells.push(M_under);
          created++;
          break;
        }
      }
    }

    // --- 3. POLAR CIRCLE & POLAR STAR (Curved Ring-Arc vs Radial Spoke Over/Under Bridges!) ---
    else if (this.isPolarMesh()) {
      for (const M of candidates) {
        if (created >= targetBridges) break;
        if (M === this.startCell || M === this.endCell || touchBridge(M)) continue;
        if (M.row < 2 || M.row >= (this.rings || 4) - 1) continue;
        // Require clean 1-to-1 inward & outward sector match so polar crossings are strictly symmetric 4-way
        if (!M.outerCells || M.outerCells.length !== 1) continue;

        const I = M.neighbors.get('in');
        const O = M.neighbors.get('out_0');
        const L = M.neighbors.get('ccw');
        const R = M.neighbors.get('cw');
        if (!I || !O || !L || !R) continue;
        if (I === O || L === R) continue;
        if (I.numSectors !== M.numSectors || O.numSectors !== M.numSectors) continue;
        if (touchBridge(I) || touchBridge(O) || touchBridge(L) || touchBridge(R)) continue;

        const ringOpen = (M.walls.get('ccw') === false && M.walls.get('cw') === false && M.walls.get('in') !== false && M.walls.get('out_0') !== false);
        const radialOpen = (M.walls.get('in') === false && M.walls.get('out_0') === false && M.walls.get('ccw') !== false && M.walls.get('cw') !== false);
        if (!ringOpen && !radialOpen) continue;

        const underD1 = ringOpen ? 'in' : 'ccw';
        const underD2 = ringOpen ? 'out_0' : 'cw';
        const endA = ringOpen ? I : L;
        const endB = ringOpen ? O : R;
        const dirFromA = findDir(endA, M);
        const dirFromB = findDir(endB, M);
        if (!dirFromA || !dirFromB) continue;

        const pathEdges = findOpenPathEdges(endA, endB);
        if (!pathEdges || pathEdges.length < 4) continue;

        const safeClose = pathEdges.filter(e =>
          e.from !== M && e.to !== M &&
          !e.from.isOver && !e.from.isUnder && !e.to.isOver && !e.to.isUnder
        );
        if (safeClose.length === 0) continue;

        const toClose = safeClose[Math.floor(safeClose.length * (0.3 + 0.4 * randFloat()))];
        this.restoreWall(toClose.from, toClose.dir);

        const M_under = new Cell(`${M.id}_under`, M.row, M.col, M.type);
        M_under.numSectors = M.numSectors;
        M.isOver = true;
        M.overAxis = ringOpen ? 'ring' : 'radial';
        M.bridgeUnder = M_under;
        M_under.isUnder = true;
        M_under.underAxis = ringOpen ? 'radial' : 'ring';
        M_under.bridgeOver = M;

        M.neighbors.delete(underD1);
        M.neighbors.delete(underD2);
        M.walls.set(underD1, true);
        M.walls.set(underD2, true);

        endA.neighbors.set(dirFromA, M_under);
        endA.walls.set(dirFromA, false);
        M_under.neighbors.set(underD1, endA);
        M_under.walls.set(underD1, false);

        endB.neighbors.set(dirFromB, M_under);
        endB.walls.set(dirFromB, false);
        M_under.neighbors.set(underD2, endB);
        M_under.walls.set(underD2, false);

        if (ringOpen) {
          M_under.walls.set('ccw', true);
          M_under.walls.set('cw', true);
        } else {
          M_under.walls.set('in', true);
          M_under.walls.set('out_0', true);
        }

        this.cells.push(M_under);
        created++;
      }
    }

    // --- 4. TRIANGLE MESH (2-Triangle Rhombus/Diamond Over/Under Crossings!) ---
    else if (this.meshType === 'triangle') {
      const SHARED_DIRS = ['down', 'right', 'left'];
      for (const T1 of candidates) {
        if (created >= targetBridges) break;
        if (!T1.isUpright || T1 === this.startCell || T1 === this.endCell || touchBridge(T1)) continue;

        const dirOrder = shuffle(SHARED_DIRS.slice());
        for (const sharedDir of dirOrder) {
          if (T1.walls.get(sharedDir) !== false) continue; // Overpass must traverse shared edge T1 <-> T2
          const T2 = T1.neighbors.get(sharedDir);
          if (!T2 || T2.isUpright || T2 === this.startCell || T2 === this.endCell || touchBridge(T2)) continue;

          let axes;
          if (sharedDir === 'down') {
            axes = [
              { d1: 'left', c1: T1.neighbors.get('left'), d2: 'right', c2: T2.neighbors.get('right') },
              { d1: 'right', c1: T1.neighbors.get('right'), d2: 'left', c2: T2.neighbors.get('left') }
            ];
          } else if (sharedDir === 'right') {
            axes = [
              { d1: 'left', c1: T1.neighbors.get('left'), d2: 'right', c2: T2.neighbors.get('right') },
              { d1: 'down', c1: T1.neighbors.get('down'), d2: 'up', c2: T2.neighbors.get('up') }
            ];
          } else {
            axes = [
              { d1: 'right', c1: T1.neighbors.get('right'), d2: 'left', c2: T2.neighbors.get('left') },
              { d1: 'down', c1: T1.neighbors.get('down'), d2: 'up', c2: T2.neighbors.get('up') }
            ];
          }

          const a0 = axes[0], a1 = axes[1];
          if (!a0.c1 || !a0.c2 || !a1.c1 || !a1.c2) continue;
          if (touchBridge(a0.c1) || touchBridge(a0.c2) || touchBridge(a1.c1) || touchBridge(a1.c2)) continue;
          // Also keep 1-hop breathing room around the 4 outer neighbors so Triangle rhombus bridges stay clean & legible
          const outerAdjTouch = [a0.c1, a0.c2, a1.c1, a1.c2].some(oc => {
            for (const nb2 of oc.neighbors.values()) {
              if (nb2 && nb2 !== T1 && nb2 !== T2 && touchBridge(nb2)) return true;
            }
            return false;
          });
          if (outerAdjTouch) continue;

          const a0Open = (T1.walls.get(a0.d1) === false && T2.walls.get(a0.d2) === false && T1.walls.get(a1.d1) !== false && T2.walls.get(a1.d2) !== false);
          const a1Open = (T1.walls.get(a1.d1) === false && T2.walls.get(a1.d2) === false && T1.walls.get(a0.d1) !== false && T2.walls.get(a0.d2) !== false);
          if (!a0Open && !a1Open) continue;

          const over = a0Open ? a0 : a1;
          const under = a0Open ? a1 : a0;
          const dirFromA = findDir(under.c1, T1);
          const dirFromB = findDir(under.c2, T2);
          if (!dirFromA || !dirFromB) continue;

          const pathEdges = findOpenPathEdges(under.c1, under.c2);
          if (!pathEdges || pathEdges.length < 4) continue;

          const safeClose = pathEdges.filter(e =>
            e.from !== T1 && e.to !== T1 && e.from !== T2 && e.to !== T2 &&
            !e.from.isOver && !e.from.isUnder && !e.to.isOver && !e.to.isUnder
          );
          if (safeClose.length === 0) continue;

          const toClose = safeClose[Math.floor(safeClose.length * (0.3 + 0.4 * randFloat()))];
          this.restoreWall(toClose.from, toClose.dir);

          const M_under = new Cell(`${T1.id}_${T2.id}_under`, T1.row, T1.col, T1.type);
          M_under.isUnder = true;
          M_under.bridgeT1 = T1;
          M_under.bridgeT2 = T2;
          M_under.bridgeOver = T1;
          if (T1.customTriCols) M_under.customTriCols = T1.customTriCols;

          T1.isOver = true;
          T1.isTriBridgePrimary = true;
          T1.bridgePartner = T2;
          T1.bridgeUnder = M_under;
          T1.bridgeOverEnds = [over.c1, over.c2];
          T1.bridgeUnderEnds = [under.c1, under.c2];
          T1.bridgeHiddenDir = under.d1;

          T2.isOver = true;
          T2.bridgePartner = T1;
          T2.bridgeUnder = M_under;
          T2.bridgeHiddenDir = under.d2;

          T1.neighbors.delete(under.d1);
          T1.walls.set(under.d1, true);
          T2.neighbors.delete(under.d2);
          T2.walls.set(under.d2, true);

          under.c1.neighbors.set(dirFromA, M_under);
          under.c1.walls.set(dirFromA, false);
          M_under.neighbors.set('tunnelA', under.c1);
          M_under.walls.set('tunnelA', false);

          under.c2.neighbors.set(dirFromB, M_under);
          under.c2.walls.set(dirFromB, false);
          M_under.neighbors.set('tunnelB', under.c2);
          M_under.walls.set('tunnelB', false);

          this.cells.push(M_under);
          created++;
          break;
        }
      }
    }

    this.hasWeave = created > 0;
    return created;
  }

  // Cat & Mouse Mode: moves `this.endCell` intelligently through open corridors away from `playerCell`
  // (and away from `snakeCell` when Snake is hunting the mouse at Challenge > 50%!).
  stepCatAndMouseGoal(playerCell, prevGoalCell = null, challenge = 50, snakeCell = null) {
    if (!this.endCell || !playerCell || this.endCell === playerCell) {
      return { moved: false };
    }

    const currGoal = this.endCell;
    const openNeighbors = [];
    for (let [dir, nb] of currGoal.neighbors.entries()) {
      if (nb && currGoal.walls.get(dir) === false && nb !== playerCell && nb !== snakeCell) {
        openNeighbors.push(nb);
      }
    }

    if (openNeighbors.length === 0) {
      return { moved: false };
    }

    const bfsOpenDist = (src) => {
      const dist = new Map([[src, 0]]);
      const q = [src];
      for (let i = 0; i < q.length; i++) {
        const c = q[i];
        const d = dist.get(c);
        for (let [dir, nb] of c.neighbors.entries()) {
          if (nb && c.walls.get(dir) === false && !dist.has(nb)) {
            dist.set(nb, d + 1);
            q.push(nb);
          }
        }
      }
      return dist;
    };

    const distFromPlayer = bfsOpenDist(playerCell);
    const distFromSnake = snakeCell ? bfsOpenDist(snakeCell) : null;
    // On Nightmare (>85%), the snake can smash through walls, so the mouse also senses raw grid proximity!
    let gridDistFromSnake = null;
    if (snakeCell && challenge > 85) {
      gridDistFromSnake = new Map([[snakeCell, 0]]);
      const sq = [snakeCell];
      for (let i = 0; i < sq.length; i++) {
        const c = sq[i];
        const d = gridDistFromSnake.get(c);
        for (let nb of c.neighbors.values()) {
          if (nb && !gridDistFromSnake.has(nb)) {
            gridDistFromSnake.set(nb, d + 1);
            sq.push(nb);
          }
        }
      }
    }

    const chal = Math.min(100, Math.max(0, typeof challenge === 'number' ? challenge : 50));
    const x = chal / 100;
    const smartProb = 0.30 + 0.68 * Math.pow(x, 0.78);
    // Lookahead depth for Voronoi safe-territory & loop-escape planning scales with Challenge
    const lookDepth = chal >= 75 ? 11 : (chal >= 40 ? 7 : 3);

    const getOr = (map, k, fb) => {
      if (!map) return fb;
      const v = map.get(k);
      return v !== undefined ? v : fb;
    };

    // Evaluates true Voronoi escape territory reachable from `startNode` BEFORE the player (or snake)
    // can intercept it! Refuses deep dead-end traps and actively navigates toward open loops & junctions!
    const evaluateSafeTerritory = (startNode) => {
      const mDist = new Map([[startNode, 1]]);
      const parent = new Map([[startNode, currGoal]]);
      const q = [startNode];
      let safeCount = 0;
      let safeJunctions = 0;
      let safeCycles = 0;
      let maxSafeThreatDist = 0;
      const maxNodes = 48;

      for (let i = 0; i < q.length && safeCount < maxNodes; i++) {
        const cur = q[i];
        const md = mDist.get(cur);
        const pd = getOr(distFromPlayer, cur, 99);
        const sd = distFromSnake ? getOr(distFromSnake, cur, 99) : 99;
        const minThreat = Math.min(pd, sd);

        // Only cells the mouse reaches BEFORE the hunter can cut them off count as safe territory
        if (md > minThreat) continue;
        safeCount++;
        if (minThreat > maxSafeThreatDist && minThreat < 99) maxSafeThreatDist = minThreat;

        let deg = 0;
        for (const [dir, n2] of cur.neighbors.entries()) {
          if (!n2 || cur.walls.get(dir) !== false) continue;
          if (n2 === playerCell || n2 === snakeCell) continue;
          deg++;
          if (n2 === currGoal) continue;
          if (mDist.has(n2)) {
            if (n2 !== parent.get(cur)) safeCycles++;
            continue;
          }
          if (md < lookDepth) {
            const nextPd = getOr(distFromPlayer, n2, 99);
            const nextSd = distFromSnake ? getOr(distFromSnake, n2, 99) : 99;
            if (md + 1 <= Math.min(nextPd, nextSd)) {
              mDist.set(n2, md + 1);
              parent.set(n2, cur);
              q.push(n2);
            }
          }
        }
        if (deg >= 3) safeJunctions++;
      }

      return { safeCount, safeJunctions, safeCycles, maxSafeThreatDist };
    };

    let chosen;
    if (Math.random() > smartProb) {
      const nonBack = openNeighbors.filter(n => n !== prevGoalCell);
      const pool = nonBack.length > 0 ? nonBack : openNeighbors;
      chosen = pool[Math.floor(Math.random() * pool.length)];
    } else {
      const currDist = getOr(distFromPlayer, currGoal, 0);
      const currSnakeDist = getOr(distFromSnake, currGoal, 99);
      const currSnakeGrid = getOr(gridDistFromSnake, currGoal, 99);

      const scored = openNeighbors.map(nb => {
        const d = getOr(distFromPlayer, nb, 0);
        const ds = getOr(distFromSnake, nb, 99);
        const dg = getOr(gridDistFromSnake, nb, 99);

        let openDeg = 0;
        for (let [dir, n2] of nb.neighbors.entries()) {
          if (n2 && nb.walls.get(dir) === false && n2 !== playerCell && n2 !== snakeCell) {
            openDeg++;
          }
        }

        const terr = evaluateSafeTerritory(nb);
        const isBack = (nb === prevGoalCell) ? 1 : 0;

        // Heavily penalize stepping into a dead-end pocket (even a long hallway with no loop/exit!)
        const isPocketTrap = (terr.safeCycles === 0 && terr.safeJunctions === 0 && terr.safeCount <= 5);
        const trapPenalty = (openDeg <= 1 ? (10 + 18 * x) : 0) + (isPocketTrap ? (6 + 14 * x) : 0);

        // Reward large Voronoi safe territory, escape cycles (loops!), and multi-way junctions!
        const territoryScore =
          Math.log2(1 + terr.safeCount) * (3.2 + 4.8 * x) +
          Math.min(terr.safeJunctions, 6) * (1.5 + 2.2 * x) +
          Math.min(terr.safeCycles, 4) * (2.6 + 3.6 * x) +
          Math.min(terr.maxSafeThreatDist, 14) * (0.45 + 0.55 * x);

        // Immediate distance gain matters, but won't override fleeing into a dead-end trap!
        // Also strongly avoid stepping right next to the player (d === 1) unless forced.
        const dangerPenalty = (d <= 1 ? (14 + 10 * x) : (d === 2 ? 3.5 : 0)) + (ds <= 1 ? 16 : 0);
        const distGain = (d - currDist) * (2.4 + 1.8 * x);
        const snakeAvoid = (distFromSnake ? ((ds - currSnakeDist) * 2.8 + Math.min(ds, 6) * 0.7) : 0)
          + (gridDistFromSnake ? ((dg - currSnakeGrid) * 3.4 + Math.min(dg, 5) * 0.8) : 0);
        const backtrackPenalty = isBack * (1.6 + 1.0 * x);
        const jitter = (Math.random() - 0.5) * (1.4 - 1.15 * x);

        const score = territoryScore + distGain + snakeAvoid - trapPenalty - dangerPenalty - backtrackPenalty + jitter;
        return { nb, score };
      }).sort((a, b) => b.score - a.score);

      chosen = scored[0].nb;
    }

    this.endCell = chosen;
    return { moved: true, from: currGoal, to: chosen };
  }

  // Fast early-exit BFS returning shortest step count between two cells (or Infinity if > maxDist).
  getShortestDistance(fromCell, toCell, { allowClosedWalls = false, maxDist = 14 } = {}) {
    if (!fromCell || !toCell) return Infinity;
    if (fromCell === toCell) return 0;

    const visited = new Set([fromCell]);
    const queue = [{ cell: fromCell, dist: 0 }];
    let head = 0;

    while (head < queue.length) {
      const { cell, dist } = queue[head++];
      if (dist >= maxDist) continue;
      const nextDist = dist + 1;
      for (const [dir, nb] of cell.neighbors.entries()) {
        if (!nb || visited.has(nb)) continue;
        if (!allowClosedWalls && cell.walls.get(dir) !== false) continue;
        if (nb === toCell) return nextDist;
        visited.add(nb);
        queue.push({ cell: nb, dist: nextDist });
      }
    }
    return Infinity;
  }
}
