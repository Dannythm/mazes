// 2D Canvas Renderer with Low-Pass Triangle Path Spline Smoothing & Untouched Square/Rect/Hex Renderers
export class Renderer2D {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.theme = 'magic';
    this.avatar = 'unicorn';
    this.angleStyle = '90';
    this.wallStyle = 'crisp'; // 'crisp' | 'rounded' | 'neon' | 'double'

    this.playerCell = null;
    this.pathHistory = [];
    this.visitedSegments = [];
    this.visualPlayerPos = null;
    this.visualGoalPos = null;
    this.recentShifts = [];
    this.fogEnabled = false;
    this.fogTraceMode = 'none'; // 'none' | 'ghost' (last 15 steps) | 'full' (all explored history)
    this.invisibleWalls = false;
    this.invisibleMode = 'reveal'; // 'reveal' (glow & stay) | 'pulse' (glow & fade 2.6s) | 'pure' (blind, bump flash only!)
    this.invisibleTrace = 'full'; // 'full' (all explored history) | 'ghost' (last 15 steps) | 'none' (pure darkness: no trail!)
    this.invisibleRevealedCells = null;
    this.invisibleRevealedEdges = null;
    this.invisibleWallTimes = null;
    this.recentWallBumps = [];
    this.invisibleVictoryReveal = false;
    this.catMouseEnabled = false;
    this.snakeEnabled = false;
    this.snakeHunting = false;
    this.snakeTier = 'kids'; // 'kids' (<50%) | 'solver' (50..85%, no wall breaking) | 'carver' (>85%, wall-breaker!)
    this.snakeOriginCell = null;
    this.snakeTrail = [];
    this.snakeCaughtFlashTime = 0;
    this.shiftingEnabled = false;
    this.slidingEnabled = false;
    this.slitherWallsEnabled = false;
    this.turnstilesEnabled = false;
    this.turnstileAnimProgress = 1;
    this.turnstileMovesUntil = 3;
    this.turnstilePeriod = 3;
    this.paintSwirlEnabled = false;
    this.fluidPhase = 0;
    this.slideProgress = 0;
    this.slitherProgress = 0;
    this.slitherHeads = [];
    this.slitherTails = [];
    this.fluidIntensity = 0.5;
    this.fluidChallenge = 50;
    this.rotatingEnabled = false;
    this.rotationAngle = 0;
    this.goalUnlocked = true;
    this.collectibleOrdered = false;
    this.nextItemOrder = 1;
    this.goalUnlockAnimProgress = 1;
    this.worldPalette = null;
    this.hasWorldBackdrop = false;
    this.shakeAmt = 0;
    this.sparks = [];
  }

  setHasWorldBackdrop(enabled) {
    this.hasWorldBackdrop = Boolean(enabled);
  }

  setWorldPalette(palette) {
    this.worldPalette = palette || null;
  }

  getPaletteColors() {
    const isSpace = this.theme === 'space';
    if (this.worldPalette) {
      const sub = isSpace ? this.worldPalette.dark : this.worldPalette.light;
      if (sub) return sub;
    }
    return {
      bg: null,
      wall: isSpace ? '#81ecec' : '#6c5ce7',
      outer: isSpace ? '#00cec9' : '#9b59b6',
      trail: isSpace ? '#00cec9' : '#e84393',
      glow: isSpace ? 'rgba(0, 206, 201, 0.35)' : 'rgba(232, 67, 147, 0.35)'
    };
  }

  setFog(enabled) {
    this.fogEnabled = Boolean(enabled);
  }

  setFogTraceMode(mode) {
    this.fogTraceMode = (mode === 'ghost' || mode === 'full') ? mode : 'none';
  }

  setCatMouse(enabled) {
    this.catMouseEnabled = Boolean(enabled);
  }

  setSnake(enabled, hunting = false) {
    this.snakeEnabled = Boolean(enabled);
    this.snakeHunting = Boolean(hunting);
    if (!this.snakeEnabled) {
      this.snakeOriginCell = null;
      this.snakeTrail = [];
    }
  }

  setShifting(enabled) {
    this.shiftingEnabled = Boolean(enabled);
  }

  setSliding(enabled) {
    this.slidingEnabled = Boolean(enabled);
    if (!this.slidingEnabled) {
      this.slideProgress = 0;
    }
  }

  setSlitherWalls(enabled) {
    this.slitherWallsEnabled = Boolean(enabled);
    if (!this.slitherWallsEnabled) {
      this.slitherProgress = 0;
      this.slitherHeads = [];
      this.slitherTails = [];
    }
  }

  setTurnstiles(enabled) {
    this.turnstilesEnabled = Boolean(enabled);
    if (!this.turnstilesEnabled) {
      this.turnstileAnimProgress = 1;
    }
  }

  setPaintSwirl(enabled) {
    this.paintSwirlEnabled = Boolean(enabled);
  }

  setRotating(enabled) {
    this.rotatingEnabled = Boolean(enabled);
    if (!this.rotatingEnabled) {
      this.rotationAngle = 0;
    }
  }

  setInvisibleWalls(enabled, mode = 'reveal', trace = 'full') {
    this.invisibleWalls = Boolean(enabled);
    this.invisibleMode = (mode === 'pure' || mode === 'pulse' || mode === 'reveal') ? mode : 'reveal';
    this.invisibleTrace = (trace === 'none' || trace === 'ghost' || trace === 'full') ? trace : 'full';
  }

  // Computes the exact 2x2 affine transform matrix around canvas center for Rotation
  getDynamicMatrix(shape = 'square') {
    const hasRot = this.rotatingEnabled || Math.abs(this.rotationAngle) > 1e-4;
    if (!hasRot) {
      return { a: 1, b: 0, c: 0, d: 1, active: false };
    }

    let rotScale = 0.86;
    if (shape === 'circle') rotScale = 0.98;
    else if (shape === 'rectangle') rotScale = 0.72;
    else if (shape === 'square') rotScale = 0.76;

    const cos = Math.cos(this.rotationAngle);
    const sin = Math.sin(this.rotationAngle);
    return {
      a: rotScale * cos,
      b: rotScale * sin,
      c: -rotScale * sin,
      d: rotScale * cos,
      active: true
    };
  }

  // Exact analytical inverse: maps screen canvas coordinates into maze-local coordinates
  screenToLocal(px, py, grid) {
    if (!this.canvas || !grid) return { x: px, y: py };
    const m = this.getDynamicMatrix(grid.shape);
    if (!m.active) return { x: px, y: py };

    const cx = this.canvas.clientWidth / 2;
    const cy = this.canvas.clientHeight / 2;
    const dx = px - cx;
    const dy = py - cy;
    const det = m.a * m.d - m.b * m.c;
    if (Math.abs(det) < 1e-6) return { x: px, y: py };

    return {
      x: cx + (m.d * dx - m.c * dy) / det,
      y: cy + (-m.b * dx + m.a * dy) / det
    };
  }

  // Inverse-transforms a screen direction vector (e.g. keyboard arrows) into maze-local space
  screenDirToLocal(vx, vy, grid) {
    if (!grid) return { x: vx, y: vy };
    const m = this.getDynamicMatrix(grid.shape);
    if (!m.active) return { x: vx, y: vy };
    const det = m.a * m.d - m.b * m.c;
    if (Math.abs(det) < 1e-6) return { x: vx, y: vy };
    const lx = (m.d * vx - m.c * vy) / det;
    const ly = (-m.b * vx + m.a * vy) / det;
    const len = Math.hypot(lx, ly);
    return len > 1e-6 ? { x: lx / len, y: ly / len } : { x: vx, y: vy };
  }

  setTheme(theme) {
    this.theme = theme;
  }

  setAvatar(avatar) {
    this.avatar = avatar;
  }

  setAngleStyle(style) {
    this.angleStyle = style;
  }

  setWallStyle(style) {
    if (style === 'rounded' || style === 'neon' || style === 'double' || style === 'crisp') {
      this.wallStyle = style;
    } else {
      this.wallStyle = 'crisp';
    }
  }

  // Universal Wall Style stroker: works on ALL 6 shapes and ALL custom meshes!
  strokeStyledWalls(baseWidth, wallColor) {
    this._lastStyledWallW = baseWidth;
    const ctx = this.ctx;
    const isSpace = this.theme === 'space';
    const isSwirl = this.isPaintSwirlActive();
    const style = this.wallStyle || 'crisp';

    if (style === 'neon') {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // Pass 1: Wide ambient laser bloom
      ctx.lineWidth = Math.max(7, baseWidth * 2.8);
      ctx.strokeStyle = isSpace ? 'rgba(0, 206, 201, 0.24)' : 'rgba(155, 89, 182, 0.28)';
      ctx.stroke();
      // Pass 2: Bright colored core
      ctx.lineWidth = Math.max(3, baseWidth * 1.15);
      ctx.strokeStyle = wallColor;
      ctx.stroke();
      // Pass 3: White-hot inner neon filament
      ctx.lineWidth = Math.max(1.2, baseWidth * 0.36);
      ctx.strokeStyle = isSpace ? 'rgba(225, 255, 255, 0.92)' : 'rgba(255, 245, 255, 0.95)';
      ctx.stroke();
      ctx.restore();
    } else if (style === 'double') {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // Pass 1: Thick structural outer wall
      ctx.lineWidth = Math.max(5.5, baseWidth * 1.65);
      ctx.strokeStyle = wallColor;
      ctx.stroke();
      // Pass 2: Recessed dark/light interior channel (double-line architecture)
      ctx.lineWidth = Math.max(1.8, baseWidth * 0.56);
      ctx.strokeStyle = isSpace ? '#141c24' : '#ffffff';
      ctx.stroke();
      ctx.restore();
    } else if (style === 'rounded' || isSwirl) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (isSwirl) {
        ctx.lineWidth = Math.max(8, baseWidth * 2.1);
        ctx.strokeStyle = isSpace ? 'rgba(0, 206, 201, 0.28)' : 'rgba(155, 89, 182, 0.28)';
        ctx.stroke();
      }
      ctx.lineWidth = Math.max(3, baseWidth * 1.15);
      ctx.strokeStyle = wallColor;
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.save();
      ctx.lineCap = 'square';
      ctx.lineJoin = 'miter';
      ctx.lineWidth = baseWidth;
      ctx.strokeStyle = wallColor;
      ctx.stroke();
      ctx.restore();
    }
  }

  resize() {
    const parent = this.canvas.parentElement;
    if (!parent) return;

    const width = parent.clientWidth;
    const height = parent.clientHeight;

    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = width * dpr;
    this.canvas.height = height * dpr;
    this.canvas.style.width = width + 'px';
    this.canvas.style.height = height + 'px';

    this.ctx.scale(dpr, dpr);
  }

  render(grid, playerCell, pathHistory = [], visualPlayerPos = null, visitedSegments = [], dynamicState = null) {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    if (width === 0 || height === 0) return;

    this.ctx.clearRect(0, 0, width, height);
    if (!grid || !grid.cells || grid.cells.length === 0) return;

    const pal = this.getPaletteColors();
    if (pal.bg) {
      this.ctx.save();
      this.ctx.globalAlpha = this.hasWorldBackdrop ? 0.82 : 1.0;
      this.ctx.fillStyle = pal.bg;
      this.ctx.fillRect(0, 0, width, height);
      this.ctx.restore();
    }

    this.playerCell = playerCell;
    this.pathHistory = pathHistory;
    this.visualPlayerPos = visualPlayerPos;
    this.visitedSegments = visitedSegments || [];
    this.visualGoalPos = dynamicState && dynamicState.visualGoalPos ? dynamicState.visualGoalPos : null;
    this.recentShifts = dynamicState && dynamicState.recentShifts ? dynamicState.recentShifts : [];
    if (dynamicState) {
      if (typeof dynamicState.rotationAngle === 'number') this.rotationAngle = dynamicState.rotationAngle;
      if (typeof dynamicState.fluidPhase === 'number') this.fluidPhase = dynamicState.fluidPhase;
      if (typeof dynamicState.slideProgress === 'number') this.slideProgress = dynamicState.slideProgress;
      if (typeof dynamicState.slitherProgress === 'number') this.slitherProgress = dynamicState.slitherProgress;
      if (Array.isArray(dynamicState.slitherHeads)) this.slitherHeads = dynamicState.slitherHeads;
      if (Array.isArray(dynamicState.slitherTails)) this.slitherTails = dynamicState.slitherTails;
      if (typeof dynamicState.turnstileAnimProgress === 'number') this.turnstileAnimProgress = dynamicState.turnstileAnimProgress;
      if (typeof dynamicState.turnstileMovesUntil === 'number') this.turnstileMovesUntil = dynamicState.turnstileMovesUntil;
      if (typeof dynamicState.turnstilePeriod === 'number') this.turnstilePeriod = dynamicState.turnstilePeriod;
      if (typeof dynamicState.fluidIntensity === 'number') this.fluidIntensity = dynamicState.fluidIntensity;
      if (typeof dynamicState.fluidChallenge === 'number') this.fluidChallenge = dynamicState.fluidChallenge;
      if (typeof dynamicState.snakeHunting === 'boolean') this.snakeHunting = dynamicState.snakeHunting;
      if (typeof dynamicState.snakeTier === 'string') this.snakeTier = dynamicState.snakeTier;
      if (typeof dynamicState.snakeCaughtFlashTime === 'number') this.snakeCaughtFlashTime = dynamicState.snakeCaughtFlashTime;
      this.snakeOriginCell = dynamicState.snakeOriginCell || null;
      this.snakeTrail = dynamicState.snakeTrail || [];
      this.goalUnlocked = (typeof dynamicState.goalUnlocked === 'boolean') ? dynamicState.goalUnlocked : true;
      this.collectibleOrdered = Boolean(dynamicState.collectibleOrdered);
      this.nextItemOrder = (typeof dynamicState.nextItemOrder === 'number' && dynamicState.nextItemOrder > 0) ? dynamicState.nextItemOrder : 1;
      this.goalUnlockAnimProgress = (typeof dynamicState.goalUnlockAnimProgress === 'number') ? dynamicState.goalUnlockAnimProgress : 1;
      this.invisibleRevealedCells = dynamicState.invisibleRevealedCells || null;
      this.invisibleRevealedEdges = dynamicState.invisibleRevealedEdges || null;
      this.invisibleWallTimes = dynamicState.invisibleWallTimes || null;
      this.recentWallBumps = Array.isArray(dynamicState.recentWallBumps) ? dynamicState.recentWallBumps : [];
      this.invisibleVictoryReveal = Boolean(dynamicState.invisibleVictoryReveal);
      this.shakeAmt = (typeof dynamicState.shakeAmt === 'number') ? dynamicState.shakeAmt : 0;
      this.sparks = Array.isArray(dynamicState.sparks) ? dynamicState.sparks : [];
    } else {
      this.goalUnlocked = true;
      this.collectibleOrdered = false;
      this.nextItemOrder = 1;
      this.goalUnlockAnimProgress = 1;
      this.invisibleRevealedCells = null;
      this.invisibleRevealedEdges = null;
      this.invisibleWallTimes = null;
      this.recentWallBumps = [];
      this.invisibleVictoryReveal = false;
      this.shakeAmt = 0;
      this.sparks = [];
    }
    if (this.invisibleWalls && !this.invisibleVictoryReveal) {
      if (this.invisibleTrace === 'none') {
        this.pathHistory = playerCell ? [playerCell] : [];
      } else if (this.invisibleTrace === 'ghost' && this.pathHistory.length > 16) {
        this.pathHistory = this.pathHistory.slice(-16);
      }
    }
    this._cachedPaintEddies = this.isPaintSwirlActive() ? this.computePaintEddies(this.fluidPhase, this.fluidIntensity) : null;
    this._growingHeadKeys = (this.slitherWallsEnabled && !this.slidingEnabled && this.slitherHeads.length > 0)
      ? new Set(this.slitherHeads.map(h => h.edge.key))
      : null;
    this._turnstileEdgeKeys = (this.turnstilesEnabled && !this.slidingEnabled && grid.turnstiles && grid.turnstiles.length > 0 && grid.turnstileEdgeKeys)
      ? grid.turnstileEdgeKeys
      : null;
    this._slitherHeadTipPoints = [];
    this._lastStyledWallW = 3.2;

    const dynMat = this.getDynamicMatrix(grid.shape);
    this.ctx.save();
    if (this.shakeAmt > 0.2) {
      const tShake = performance.now() * 0.065;
      const sx = Math.sin(tShake * 2.3) * this.shakeAmt;
      const sy = Math.cos(tShake * 3.1) * this.shakeAmt * 0.75;
      this.ctx.translate(sx, sy);
    }
    if (dynMat.active) {
      const cx = width / 2;
      const cy = height / 2;
      this.ctx.translate(cx, cy);
      this.ctx.transform(dynMat.a, dynMat.b, dynMat.c, dynMat.d, 0, 0);
      this.ctx.translate(-cx, -cy);
    }

    if (this.paintSwirlEnabled || this.shiftingEnabled || this.slidingEnabled) {
      this.renderFluidBackdrop(grid, width, height);
    }

    const mType = grid.meshType || (grid.shape === 'circle' ? 'polar_circle' : (grid.shape === 'star' ? 'polar_star' : (grid.shape === 'hexagon' ? 'hexagon' : (grid.shape === 'triangle' ? 'triangle' : 'square'))));
    switch (mType) {
      case 'polar_circle':
        this.renderCircular(grid, width, height);
        break;
      case 'polar_star':
        this.renderStarTriangular(grid, width, height);
        break;
      case 'polar_hex':
        this.renderPolarPoly(grid, width, height);
        break;
      case 'hexagon':
        this.renderTrueHexagon(grid, width, height);
        break;
      case 'triangle':
        this.renderTrueTriangle(grid, width, height);
        break;
      case 'square':
      default:
        this.renderSquareOrRect(grid, width, height);
        break;
    }

    if (this.slitherWallsEnabled && !this.slidingEnabled && (this.slitherHeads.length > 0 || this.slitherTails.length > 0)) {
      this.renderSlitherWallTips(grid, width, height);
    }

    if (this._turnstileEdgeKeys && grid.turnstiles && grid.turnstiles.length > 0) {
      this.renderTurnstiles(grid, width, height);
    }

    if (this.snakeEnabled && this.snakeTrail.length >= 1) {
      this.renderSnake(grid);
    }

    if (this.recentShifts.length > 0) {
      this.renderRecentShifts(grid);
    }

    if (this.invisibleWalls && !this.invisibleVictoryReveal) {
      if ((this.invisibleTrace === 'full' || this.invisibleTrace === 'ghost') && this.visitedSegments.length > 0) {
        this.renderInvisibleHistoryTrace(grid, width, height);
      }
      this.renderInvisibleWallEffects(grid);
    }

    if (this.snakeCaughtFlashTime > 0) {
      this.renderSnakeCaughtFeedback(grid, width, height);
    }

    if (this.sparks && this.sparks.length > 0) {
      this.renderSparkles();
    }

    if (this.fogEnabled && this.playerCell) {
      this.renderFogOfWar(grid, width, height);
    }

    this.ctx.restore();
  }

  isPaintSwirlActive() {
    return Boolean(this.paintSwirlEnabled);
  }

  shouldHideInvisibleWall(u, v) {
    if (!this.invisibleWalls || this.invisibleVictoryReveal) return false;
    if (!u || !v) return false; // Outer arena border stays visible!
    if (this.invisibleMode === 'reveal') {
      if (this.invisibleRevealedCells && (this.invisibleRevealedCells.has(u) || this.invisibleRevealedCells.has(v))) {
        return false;
      }
      if (this.invisibleRevealedEdges) {
        const k = u.id < v.id ? `${u.id}|${v.id}` : `${v.id}|${u.id}`;
        if (this.invisibleRevealedEdges.has(k)) return false;
      }
      return true;
    }
    // 'pulse' and 'pure' hide all solid interior walls (drawn transiently in renderInvisibleWallEffects)
    return true;
  }

  isGrowingHeadEdge(u, v) {
    if (!u || !v) return false;
    if (this.shouldHideInvisibleWall(u, v)) return true;
    if (!this._growingHeadKeys && !this._turnstileEdgeKeys) return false;
    const key = u.id < v.id ? `${u.id}|${v.id}` : `${v.id}|${u.id}`;
    if (this._growingHeadKeys && this._growingHeadKeys.has(key)) return true;
    if (this._turnstileEdgeKeys && this._turnstileEdgeKeys.has(key)) return true;
    return false;
  }

  getWallEdgeEndpoints(edge, grid, width, height) {
    const m = edge.meta;
    if (m.kind === 'sq') {
      const padding = 36;
      const cellSize = Math.min((width - padding * 2) / grid.cols, (height - padding * 2) / grid.rows);
      const offX = (width - cellSize * grid.cols) / 2;
      const offY = (height - cellSize * grid.rows) / 2;
      return {
        a: { x: offX + m.c1 * cellSize, y: offY + m.r1 * cellSize },
        b: { x: offX + m.c2 * cellSize, y: offY + m.r2 * cellSize }
      };
    }
    if (m.kind === 'hex') {
      const { hexR, centerX, centerY } = this.getHexLayout(grid, width, height);
      const center = this.getAxialHexCenter(m.q, m.r, hexR, centerX, centerY);
      const a1 = (m.sideIdx * 60 - 30) * (Math.PI / 180);
      const a2 = ((m.sideIdx + 1) * 60 - 30) * (Math.PI / 180);
      return {
        a: { x: center.x + hexR * Math.cos(a1), y: center.y + hexR * Math.sin(a1) },
        b: { x: center.x + hexR * Math.cos(a2), y: center.y + hexR * Math.sin(a2) }
      };
    }
    if (m.kind === 'tri') {
      const { side, h, centerX, topY } = this.getTriLayout(grid, width, height);
      return {
        a: { x: centerX + m.x1 * side, y: topY + m.y1 * h },
        b: { x: centerX + m.x2 * side, y: topY + m.y2 * h }
      };
    }
    if (m.kind === 'pol_in') {
      const { cx, cy, outerR } = this.getPolarGeometry(grid, width, height);
      const totalRings = grid.rings || 4;
      const angOff = this.getPolarAngleOffset(grid);
      const aA = (m.s / m.numS) * 2 * Math.PI + angOff;
      const aB = ((m.s + 1) / m.numS) * 2 * Math.PI + angOff;
      const rFrac = m.r / totalRings;
      return {
        a: this.getPolarPoint(grid, rFrac, aA, cx, cy, outerR),
        b: this.getPolarPoint(grid, rFrac, aB, cx, cy, outerR)
      };
    }
    if (m.kind === 'pol_cw') {
      const { cx, cy, outerR } = this.getPolarGeometry(grid, width, height);
      const totalRings = grid.rings || 4;
      const angOff = this.getPolarAngleOffset(grid);
      const endA = ((m.s + 1) / m.numS) * 2 * Math.PI + angOff;
      return {
        a: this.getPolarPoint(grid, m.r / totalRings, endA, cx, cy, outerR),
        b: this.getPolarPoint(grid, (m.r + 1) / totalRings, endA, cx, cy, outerR)
      };
    }
    return { a: { x: 0, y: 0 }, b: { x: 0, y: 0 } };
  }

  // Renders classical rotating brass Turnstile door blades + mechanical move-countdown pivot hubs
  renderTurnstiles(grid, width, height) {
    const turnstiles = grid.turnstiles;
    if (!turnstiles || turnstiles.length === 0) return;

    const ctx = this.ctx;
    const isSpace = this.theme === 'space';
    const isSwirl = this.isPaintSwirlActive();
    const wallW = this._lastStyledWallW || 3.2;
    const rawP = Math.min(1, Math.max(0, typeof this.turnstileAnimProgress === 'number' ? this.turnstileAnimProgress : 1));
    const isAnimating = rawP < 0.995;
    // Crisp mechanical ease-out-back swing curve
    const u = rawP - 1;
    const easeP = isAnimating ? (1 + 1.35 * u * u * u + 0.35 * u * u) : 1;

    const movesUntil = Math.max(1, this.turnstileMovesUntil || 1);
    const period = Math.max(2, this.turnstilePeriod || 3);
    const imminent = movesUntil === 1;

    const bladeColor = isSpace ? '#fdcb6e' : '#e67e22';
    const bladeGlow = isSpace
      ? (imminent ? 'rgba(255, 118, 117, 0.35)' : 'rgba(253, 203, 110, 0.28)')
      : (imminent ? 'rgba(231, 76, 60, 0.30)' : 'rgba(230, 126, 34, 0.26)');

    const hubCenters = [];

    // Pass 1: Trace all brass door blades into a single crisp path
    ctx.save();
    ctx.beginPath();
    for (let tIdx = 0; tIdx < turnstiles.length; tIdx++) {
      const ts = turnstiles[tIdx];
      const k = ts.k;
      const spokes = new Array(k);
      let pivX = 0, pivY = 0;

      for (let i = 0; i < k; i++) {
        const e = ts.edges[i];
        const pts = this.getWallEdgeEndpoints(e, grid, width, height);
        const isA = (e.vA === ts.vId);
        const p = isA ? pts.a : pts.b;
        const f = isA ? pts.b : pts.a;
        if (i === 0) { pivX = p.x; pivY = p.y; }
        const dx = f.x - p.x;
        const dy = f.y - p.y;
        spokes[i] = { edge: e, p, f, len: Math.hypot(dx, dy), ang: Math.atan2(dy, dx) };
      }

      const avgLen = spokes.reduce((acc, s) => acc + s.len, 0) / k;
      const hubPt = isSwirl ? this.warpLiquidPoint(pivX, pivY, grid, width, height) : { x: pivX, y: pivY };
      hubCenters.push({ x: hubPt.x, y: hubPt.y, avgLen, k });

      const swingThis = isAnimating && ts.lastRotated;
      for (let i = 0; i < k; i++) {
        if (swingThis) {
          if (!ts.prevClosedMask[i]) continue;
          const j = (i + 1) % k;
          const sA = spokes[i];
          const sB = spokes[j];
          let dAng = sB.ang - sA.ang;
          while (dAng <= 0.001) dAng += Math.PI * 2;
          while (dAng > Math.PI * 2) dAng -= Math.PI * 2;
          const curAng = sA.ang + dAng * easeP;
          const curLen = sA.len + (sB.len - sA.len) * rawP;
          const ex = pivX + curLen * Math.cos(curAng);
          const ey = pivY + curLen * Math.sin(curAng);
          this.traceWallSegment(ctx, pivX, pivY, ex, ey, grid, width, height, 4);
        } else {
          if (!ts.closedMask[i]) continue;
          const s = spokes[i];
          const m = s.edge.meta;
          if (m.kind === 'pol_in') {
            const { cx, cy, outerR } = this.getPolarGeometry(grid, width, height);
            const totalRings = grid.rings || 4;
            const angOff = this.getPolarAngleOffset(grid);
            const aA = (m.s / m.numS) * 2 * Math.PI + angOff;
            const aB = ((m.s + 1) / m.numS) * 2 * Math.PI + angOff;
            const verts = this.getPolarContourAngles(grid, aA, aB);
            for (let vi = 0; vi < verts.length; vi++) {
              const raw = this.getPolarPoint(grid, m.r / totalRings, verts[vi], cx, cy, outerR);
              const pt = isSwirl ? this.warpLiquidPoint(raw.x, raw.y, grid, width, height) : raw;
              if (vi === 0) ctx.moveTo(pt.x, pt.y);
              else ctx.lineTo(pt.x, pt.y);
            }
          } else {
            this.traceWallSegment(ctx, s.p.x, s.p.y, s.f.x, s.f.y, grid, width, height, 4);
          }
        }
      }
    }

    // Subtle warm brass aura behind door blades
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(6.5, wallW * 2.25);
    ctx.strokeStyle = bladeGlow;
    ctx.stroke();

    // Main styled turnstile door blades matching active wall style
    this.strokeStyledWalls(Math.max(2.6, wallW * 1.12), bladeColor);
    ctx.restore();

    // Pass 2: Mechanical brass pivot hubs with move-countdown indicator arc
    ctx.save();
    const fillFrac = Math.max(0.1, (period - movesUntil + 1) / period);
    for (let i = 0; i < hubCenters.length; i++) {
      const h = hubCenters[i];
      const hubR = Math.max(3.2, Math.min(7.5, Math.min(wallW * 1.7, h.avgLen * 0.24)));

      // Outer brass housing
      ctx.beginPath();
      ctx.arc(h.x, h.y, hubR, 0, Math.PI * 2);
      ctx.fillStyle = isSpace ? '#2d3436' : '#fff8ec';
      ctx.fill();
      ctx.lineWidth = Math.max(1.4, hubR * 0.34);
      ctx.strokeStyle = imminent ? '#ff7675' : bladeColor;
      ctx.stroke();

      // Countdown progress arc around hub (fills up as moves approach next swing!)
      ctx.beginPath();
      ctx.arc(h.x, h.y, hubR + 1.4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * fillFrac);
      ctx.lineWidth = Math.max(1.2, hubR * 0.26);
      ctx.strokeStyle = imminent
        ? (isSpace ? '#ff7675' : '#e74c3c')
        : (isSpace ? 'rgba(253, 203, 110, 0.85)' : 'rgba(230, 126, 34, 0.85)');
      ctx.stroke();

      // Inner mechanical brass pin
      ctx.beginPath();
      ctx.arc(h.x, h.y, Math.max(1.4, hubR * 0.38), 0, Math.PI * 2);
      ctx.fillStyle = imminent ? '#ff7675' : bladeColor;
      ctx.fill();
    }
    ctx.restore();
  }

  // Traces smoothly extending wall-snake heads (0 -> p) and retracting tails (p -> 1) directly into
  // the ACTIVE wall path before strokeStyledWalls() runs, so Crisp, Round, Neon, AND Double walls
  // flow seamlessly across every junction with zero seams or mismatched stroke widths!
  traceSlitherWallSegments(grid, width, height) {
    if (!this.slitherWallsEnabled || this.slidingEnabled) return;
    if (this.invisibleWalls && !this.invisibleVictoryReveal && this.invisibleMode !== 'reveal') return;
    if (this.slitherHeads.length === 0 && this.slitherTails.length === 0) return;

    const p = Math.min(1, Math.max(0, this.slitherProgress || 0));
    const ctx = this.ctx;
    const isSwirl = this.isPaintSwirlActive();

    const tracePartialEdge = (edge, fromV, t0, t1) => {
      const m = edge.meta;
      const forward = (fromV === edge.vA);
      const u0 = forward ? t0 : (1 - t0);
      const u1 = forward ? t1 : (1 - t1);
      let tipPt = null;

      if (m.kind === 'sq') {
        const padding = 36;
        const cellSize = Math.min((width - padding * 2) / grid.cols, (height - padding * 2) / grid.rows);
        const offX = (width - cellSize * grid.cols) / 2;
        const offY = (height - cellSize * grid.rows) / 2;
        const xA = offX + m.c1 * cellSize, yA = offY + m.r1 * cellSize;
        const xB = offX + m.c2 * cellSize, yB = offY + m.r2 * cellSize;
        const sx = xA + (xB - xA) * u0, sy = yA + (yB - yA) * u0;
        const ex = xA + (xB - xA) * u1, ey = yA + (yB - yA) * u1;
        this.traceWallSegment(ctx, sx, sy, ex, ey, grid, width, height, 4);
        tipPt = isSwirl ? this.warpLiquidPoint(ex, ey, grid, width, height) : { x: ex, y: ey };
      } else if (m.kind === 'pol_in') {
        const { cx, cy, outerR } = this.getPolarGeometry(grid, width, height);
        const totalRings = grid.rings || 4;
        const angOff = this.getPolarAngleOffset(grid);
        const aA = (m.s / m.numS) * 2 * Math.PI + angOff;
        const aB = ((m.s + 1) / m.numS) * 2 * Math.PI + angOff;
        const a0 = aA + (aB - aA) * u0;
        const a1 = aA + (aB - aA) * u1;

        const verts = this.getPolarContourAngles(grid, a0, a1);
        for (let i = 0; i < verts.length; i++) {
          const raw = this.getPolarPoint(grid, m.r / totalRings, verts[i], cx, cy, outerR);
          const pt = isSwirl ? this.warpLiquidPoint(raw.x, raw.y, grid, width, height) : raw;
          if (i === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
          tipPt = pt;
        }
      } else if (m.kind === 'pol_cw') {
        const { cx, cy, outerR } = this.getPolarGeometry(grid, width, height);
        const totalRings = grid.rings || 4;
        const angOff = this.getPolarAngleOffset(grid);
        const endA = ((m.s + 1) / m.numS) * 2 * Math.PI + angOff;
        const pA = this.getPolarPoint(grid, m.r / totalRings, endA, cx, cy, outerR);
        const pB = this.getPolarPoint(grid, (m.r + 1) / totalRings, endA, cx, cy, outerR);
        const sx = pA.x + (pB.x - pA.x) * u0, sy = pA.y + (pB.y - pA.y) * u0;
        const ex = pA.x + (pB.x - pA.x) * u1, ey = pA.y + (pB.y - pA.y) * u1;
        this.traceWallSegment(ctx, sx, sy, ex, ey, grid, width, height, 4);
        tipPt = isSwirl ? this.warpLiquidPoint(ex, ey, grid, width, height) : { x: ex, y: ey };
      } else if (m.kind === 'hex') {
        const { hexR, centerX, centerY } = this.getHexLayout(grid, width, height);
        const center = this.getAxialHexCenter(m.q, m.r, hexR, centerX, centerY);
        const a1 = (m.sideIdx * 60 - 30) * (Math.PI / 180);
        const a2 = ((m.sideIdx + 1) * 60 - 30) * (Math.PI / 180);
        const xA = center.x + hexR * Math.cos(a1), yA = center.y + hexR * Math.sin(a1);
        const xB = center.x + hexR * Math.cos(a2), yB = center.y + hexR * Math.sin(a2);
        const sx = xA + (xB - xA) * u0, sy = yA + (yB - yA) * u0;
        const ex = xA + (xB - xA) * u1, ey = yA + (yB - yA) * u1;
        this.traceWallSegment(ctx, sx, sy, ex, ey, grid, width, height, 4);
        tipPt = isSwirl ? this.warpLiquidPoint(ex, ey, grid, width, height) : { x: ex, y: ey };
      } else if (m.kind === 'tri') {
        const { side, h, centerX, topY } = this.getTriLayout(grid, width, height);
        const xA = centerX + m.x1 * side, yA = topY + m.y1 * h;
        const xB = centerX + m.x2 * side, yB = topY + m.y2 * h;
        const sx = xA + (xB - xA) * u0, sy = yA + (yB - yA) * u0;
        const ex = xA + (xB - xA) * u1, ey = yA + (yB - yA) * u1;
        this.traceWallSegment(ctx, sx, sy, ex, ey, grid, width, height, 4);
        tipPt = isSwirl ? this.warpLiquidPoint(ex, ey, grid, width, height) : { x: ex, y: ey };
      }
      return tipPt;
    };

    // Retracting tails (shrinking smoothly from p -> 1)
    if (p < 0.99 && this.slitherTails.length > 0) {
      for (let i = 0; i < this.slitherTails.length; i++) {
        const t = this.slitherTails[i];
        tracePartialEdge(t.edge, t.fromV, p, 1.0);
      }
    }

    // Growing heads (extending smoothly from 0 -> p)
    const headTips = [];
    if (p > 0.01 && this.slitherHeads.length > 0) {
      for (let i = 0; i < this.slitherHeads.length; i++) {
        const h = this.slitherHeads[i];
        const tip = tracePartialEdge(h.edge, h.fromV, 0.0, p);
        if (tip) headTips.push(tip);
      }
    }
    this._slitherHeadTipPoints = headTips;
  }

  // Draws subtle glowing nose caps at each slithering wall-snake's leading tip (walls themselves are
  // already seamlessly styled inside the unified wall pass via traceSlitherWallSegments + strokeStyledWalls).
  renderSlitherWallTips() {
    const headTips = this._slitherHeadTipPoints;
    if (!headTips || headTips.length === 0) return;

    const ctx = this.ctx;
    const isSpace = this.theme === 'space';
    const wallW = this._lastStyledWallW || 3.2;
    const style = this.wallStyle || 'crisp';

    ctx.save();
    if (style === 'neon') {
      const tipR = Math.max(2.0, wallW * 0.56);
      ctx.fillStyle = isSpace ? 'rgba(85, 239, 196, 0.45)' : 'rgba(253, 121, 168, 0.45)';
      for (let i = 0; i < headTips.length; i++) {
        ctx.beginPath();
        ctx.arc(headTips[i].x, headTips[i].y, tipR * 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(240, 255, 255, 0.95)';
      for (let i = 0; i < headTips.length; i++) {
        ctx.beginPath();
        ctx.arc(headTips[i].x, headTips[i].y, tipR * 0.62, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (style === 'double') {
      const tipR = Math.max(1.8, wallW * 0.42);
      ctx.fillStyle = isSpace ? 'rgba(85, 239, 196, 0.9)' : 'rgba(232, 67, 147, 0.85)';
      for (let i = 0; i < headTips.length; i++) {
        ctx.beginPath();
        ctx.arc(headTips[i].x, headTips[i].y, tipR, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = isSpace ? 'rgba(85, 239, 196, 0.85)' : 'rgba(232, 67, 147, 0.72)';
      const tipR = Math.max(2.0, wallW * 0.54);
      for (let i = 0; i < headTips.length; i++) {
        ctx.beginPath();
        ctx.arc(headTips[i].x, headTips[i].y, tipR, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  computePaintEddies(phase, intensity = 0.5) {
    const t = phase;
    const amp = 0.56 + 0.44 * Math.min(1, Math.max(0, intensity));
    return [
      { x: 0.42 * Math.cos(t * 0.48), y: 0.38 * Math.sin(t * 0.37), r2: 0.34, s: amp * (0.76 + 0.24 * Math.sin(t * 0.62)) },
      { x: -0.44 * Math.cos(t * 0.41 + 1.4), y: 0.40 * Math.sin(t * 0.53 + 0.7), r2: 0.31, s: -amp * (0.78 + 0.22 * Math.cos(t * 0.51)) },
      { x: 0.36 * Math.sin(t * 0.33 + 2.5), y: -0.42 * Math.cos(t * 0.44 + 1.1), r2: 0.27, s: amp * 0.74 * Math.sin(t * 0.38 + 0.5) },
      { x: -0.34 * Math.sin(t * 0.57 + 0.9), y: -0.36 * Math.cos(t * 0.29 + 2.2), r2: 0.25, s: -amp * 0.72 * Math.cos(t * 0.43 + 1.3) }
    ];
  }

  getMazeWarpBounds(grid, width, height) {
    if (grid && grid.meshType === 'polar_hex') {
      const { cx, cy, outerR, aspectX } = this.getPolarGeometry(grid, width, height);
      return { cx, cy, halfW: outerR * aspectX, halfH: outerR, radial: true, outerR, aspectX, isPolarHex: true };
    }
    const cx = width / 2;
    const cy = height / 2;
    if (grid.shape === 'square' || grid.shape === 'rectangle') {
      const padding = 36;
      const cellSize = Math.min((width - padding * 2) / grid.cols, (height - padding * 2) / grid.rows);
      return { cx, cy, halfW: (cellSize * grid.cols) / 2, halfH: (cellSize * grid.rows) / 2, radial: false };
    }
    if (grid.shape === 'hexagon') {
      const R = grid.hexRadius || 2;
      const hexR = Math.min((width - 80) / ((2 * R + 1) * 1.732), (height - 80) / ((2 * R + 1) * 1.5));
      const outerR = (R + 0.5) * hexR * 1.732;
      return { cx, cy, halfW: outerR, halfH: outerR, radial: true, outerR };
    }
    if (grid.shape === 'triangle') {
      const numRows = grid.rows || 4;
      const side = Math.min((width - 80) / (numRows * 1.1), (height - 80) / (numRows * 0.866));
      const h = side * 0.866;
      const totalH = numRows * h;
      const topY = (height - totalH) / 2 + 10;
      return { cx, cy: topY + totalH * 0.62, halfW: numRows * side * 0.5, halfH: totalH * 0.55, radial: false, triTopY: topY, triTotalH: totalH, triHalfBase: numRows * side * 0.5 };
    }
    const outerR = Math.min(width, height) / 2 - 36;
    return { cx, cy, halfW: outerR, halfH: outerR, radial: true, outerR };
  }

  // Smooth incompressible multi-vortex fluid marbling homeomorphism:
  // swirls interior walls, corridors, paint ribbons, and trail like two liquid paints mixing in water,
  // while vanishing identically to 0 on the outer maze boundary so the frame stays rock-solid!
  warpLiquidPoint(x, y, grid, width, height, strengthMult = 1.0) {
    if (!this.isPaintSwirlActive() || !grid) return { x, y };
    const eddies = this._cachedPaintEddies || this.computePaintEddies(this.fluidPhase, this.fluidIntensity);
    const b = this.getMazeWarpBounds(grid, width, height);
    if (b.halfW < 1 || b.halfH < 1) return { x, y };

    const nx = (x - b.cx) / b.halfW;
    const ny = (y - b.cy) / b.halfH;

    let env = 0;
    if (b.isPolarHex) {
      const dx = (x - b.cx) / (b.aspectX || 1);
      const dy = y - b.cy;
      const ang = Math.atan2(dy, dx);
      const polyR = Math.max(1, this.getPolarRadius(grid, ang, b.outerR));
      const rNorm = Math.hypot(dx, dy) / polyR;
      env = Math.pow(Math.max(0, 1 - rNorm * rNorm), 0.9);
    } else if (grid.shape === 'star') {
      const dx = x - b.cx, dy = y - b.cy;
      const ang = Math.atan2(dy, dx);
      const starR = Math.max(1, this.getStarRadius(ang, b.outerR));
      const rNorm = Math.hypot(dx, dy) / starR;
      env = Math.pow(Math.max(0, 1 - rNorm * rNorm), 0.9);
    } else if (grid.shape === 'triangle') {
      const v = (y - b.triTopY) / Math.max(1, b.triTotalH); // 0 at apex -> 1 at base
      if (v <= 0.005 || v >= 0.995) return { x, y };
      const halfSpanAtY = Math.max(1, v * b.triHalfBase);
      const u = (x - b.cx) / halfSpanAtY; // -1..1 across triangle slice
      env = Math.pow(Math.max(0, (1 - u * u) * Math.sin(Math.PI * v)), 0.85);
    } else if (b.radial) {
      const r2 = nx * nx + ny * ny;
      env = Math.pow(Math.max(0, 1 - r2), 0.82);
    } else {
      const ex = Math.max(0, 1 - nx * nx);
      const ey = Math.max(0, 1 - ny * ny);
      env = Math.pow(ex * ey, 0.72);
    }

    if (env <= 1e-4) return { x, y };

    let wx = nx;
    let wy = ny;
    for (let k = 0; k < eddies.length; k++) {
      const e = eddies[k];
      const dx = wx - e.x;
      const dy = wy - e.y;
      const falloff = Math.exp(-(dx * dx + dy * dy) / e.r2);
      const ang = e.s * strengthMult * falloff * env;
      if (Math.abs(ang) > 1e-4) {
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        wx = e.x + dx * ca - dy * sa;
        wy = e.y + dx * sa + dy * ca;
      }
    }

    return {
      x: b.cx + wx * b.halfW,
      y: b.cy + wy * b.halfH
    };
  }

  // Traces a wall segment straight normally, or smoothly subdivided & liquid-warped in Paint Swirl mode
  traceWallSegment(ctx, x1, y1, x2, y2, grid, width, height, steps = 5) {
    if (!this.isPaintSwirlActive()) {
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      return;
    }
    const p0 = this.warpLiquidPoint(x1, y1, grid, width, height);
    ctx.moveTo(p0.x, p0.y);
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const pt = this.warpLiquidPoint(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, grid, width, height);
      ctx.lineTo(pt.x, pt.y);
    }
  }

  // Highlights an approaching crush wall in pulsing crimson during High-Challenge River Drift
  renderRiverCrushWarning(grid, width, height) {
    const leftNb = this.playerCell.neighbors.get('left');
    if (!leftNb) return;
    const p1 = this.getCellScreenPos(leftNb, grid);
    const p2 = this.getCellScreenPos(this.playerCell, grid);
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) return;

    const driftP = this.fluidDriftProgress || 0;
    const shiftX = driftP * dist;
    const mx = (p1.x + p2.x) / 2 + shiftX;
    const my = (p1.y + p2.y) / 2;
    const halfLen = dist * 0.48;
    const pulse = 0.55 + 0.45 * Math.sin(performance.now() * 0.025);

    const ctx = this.ctx;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(mx, my - halfLen);
    ctx.lineTo(mx, my + halfLen);
    ctx.lineWidth = Math.max(5, dist * 0.22);
    ctx.strokeStyle = `rgba(255, 82, 82, ${(0.45 + 0.50 * pulse).toFixed(3)})`;
    ctx.stroke();
    ctx.restore();
  }

  // Traces the exact outer boundary of any maze shape for clean Fluid clipping
  traceMazeClipPath(grid, width, height) {
    const ctx = this.ctx;
    ctx.beginPath();
    if (grid.meshType === 'polar_hex') {
      const { cx, cy, outerR, aspectX } = this.getPolarGeometry(grid, width, height);
      this.drawPolyBoundary(cx, cy, outerR, grid.polarSides || 6, this.getPolarAngleOffset(grid), aspectX);
    } else if (grid.shape === 'circle') {
      ctx.arc(width / 2, height / 2, Math.min(width, height) / 2 - 36, 0, Math.PI * 2);
    } else if (grid.shape === 'star') {
      this.drawStarBoundary(width / 2, height / 2, Math.min(width, height) / 2 - 36, 5);
    } else if (grid.shape === 'hexagon') {
      const R = grid.hexRadius || 2;
      const hexR = Math.min((width - 80) / ((2 * R + 1) * 1.732), (height - 80) / ((2 * R + 1) * 1.5));
      const outerRadius = (R + 0.5) * hexR * 1.732;
      const cx = width / 2, cy = height / 2;
      for (let i = 0; i < 6; i++) {
        const angle = (i * 60) * (Math.PI / 180);
        const x = cx + outerRadius * Math.cos(angle);
        const y = cy + outerRadius * Math.sin(angle);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
    } else if (grid.shape === 'triangle') {
      const numRows = grid.rows || 4;
      const side = Math.min((width - 80) / (numRows * 1.1), (height - 80) / (numRows * 0.866));
      const h = side * 0.866;
      const cx = width / 2;
      const topY = (height - numRows * h) / 2 + 10;
      ctx.moveTo(cx, topY);
      ctx.lineTo(cx + numRows * side * 0.5, topY + numRows * h);
      ctx.lineTo(cx - numRows * side * 0.5, topY + numRows * h);
      ctx.closePath();
    } else {
      const padding = 36;
      const cellSize = Math.min((width - padding * 2) / grid.cols, (height - padding * 2) / grid.rows);
      const offX = (width - cellSize * grid.cols) / 2;
      const offY = (height - cellSize * grid.rows) / 2;
      ctx.rect(offX, offY, cellSize * grid.cols, cellSize * grid.rows);
    }
  }

  // Renders the continuous 60fps living wave field (Wave+Lanes) or flowing current streamlines (River Drift)
  renderFluidBackdrop(grid, width, height) {
    const ctx = this.ctx;
    ctx.save();
    this.traceMazeClipPath(grid, width, height);
    ctx.clip();

    const isSpace = this.theme === 'space';
    const baseRgb = isSpace ? '0, 206, 201' : '116, 185, 255';
    const altRgb = isSpace ? '85, 239, 196' : '162, 155, 254';

    if (this.paintSwirlEnabled) {
      // Two Liquid Paints Mixing in Water (Ebru Marbling):
      // Alternating contrasting liquid paint bands warped by the exact same live vortices
      // (with deeper pigment trailing) so Paint A and Paint B visibly swirl & fold together!
      const b = this.getMazeWarpBounds(grid, width, height);
      const paintA = isSpace ? '0, 206, 201' : '232, 67, 147';
      const paintB = isSpace ? '108, 92, 231' : '116, 185, 255';
      const paintC = isSpace ? '85, 239, 196' : '253, 121, 168';
      const bandCount = 13;
      const samples = 26;
      const xStart = b.cx - b.halfW - 24;
      const xEnd = b.cx + b.halfW + 24;
      const yTop = b.cy - b.halfH - 20;
      const ySpan = (b.halfH + 20) * 2;
      const bandW = Math.max(14, (ySpan / bandCount) * 0.72);

      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      for (let i = 0; i < bandCount; i++) {
        const baseY = yTop + ((i + 0.5) / bandCount) * ySpan;
        const rgb = i % 3 === 0 ? paintA : (i % 3 === 1 ? paintB : paintC);
        const phaseOff = i * 0.65;

        ctx.beginPath();
        for (let s = 0; s <= samples; s++) {
          const u = s / samples;
          const rx = xStart + u * (xEnd - xStart);
          const ry = baseY + Math.sin(u * Math.PI * 3.2 - this.fluidPhase * 1.15 + phaseOff) * (bandW * 0.45);
          const wp = this.warpLiquidPoint(rx, ry, grid, width, height, 1.48);
          if (s === 0) ctx.moveTo(wp.x, wp.y);
          else ctx.lineTo(wp.x, wp.y);
        }
        // Soft wide watercolor diffuse bleed
        ctx.lineWidth = bandW * 1.45;
        ctx.strokeStyle = `rgba(${rgb}, ${isSpace ? 0.09 : 0.13})`;
        ctx.stroke();

        // Richer liquid pigment core ribbon
        ctx.lineWidth = bandW * 0.52;
        ctx.strokeStyle = `rgba(${rgb}, ${isSpace ? 0.16 : 0.21})`;
        ctx.stroke();
      }
    }

    if (this.shiftingEnabled) {
      // Living Wave / Game-of-Life Field backdrop for Shifting Mode
      const cols = 20;
      const rows = 20;
      const pad = 32;
      const bw = Math.max(10, width - pad * 2);
      const bh = Math.max(10, height - pad * 2);
      const tw = bw / cols;
      const th = bh / rows;

      for (let r = 0; r < rows; r++) {
        const ny = ((r + 0.5) / rows) * 2 - 1;
        for (let c = 0; c < cols; c++) {
          const nx = ((c + 0.5) / cols) * 2 - 1;
          const v = grid.evalFluidWaveField(nx, ny, this.fluidPhase);
          if (v > 0.52) {
            const a = ((v - 0.52) / 0.48) * (isSpace ? 0.20 : 0.22);
            ctx.fillStyle = `rgba(${v > 0.76 ? altRgb : baseRgb}, ${a.toFixed(3)})`;
            ctx.fillRect(pad + c * tw, pad + r * th, tw + 0.8, th + 0.8);
          }
        }
      }
    }

    if (this.slidingEnabled && !grid.hasWeave) {
      // Counter-flowing sliding lane / Cryptex ring directional tracks (aligned to active mesh & slideAxis!)
      ctx.lineWidth = 1.8;
      const mType = grid.meshType || 'square';
      if (this.isPolarMesh(mType)) {
        const { cx, cy, outerR, aspectX } = this.getPolarGeometry(grid, width, height);
        const totalRings = grid.rings || 4;
        for (let r = 1; r < totalRings; r++) {
          const ringArr = grid._slidingRings ? grid._slidingRings.get(r) : null;
          const dir = (ringArr && ringArr[0]) ? grid.getSlidingLaneDir(ringArr[0]) : ((r % 2 === 1) ? 1 : -1);
          if (dir === 0) continue;
          ctx.strokeStyle = `rgba(${dir > 0 ? baseRgb : altRgb}, 0.20)`;
          ctx.setLineDash([14, 18]);
          ctx.lineDashOffset = -this.fluidPhase * 42 * dir;
          ctx.beginPath();
          if (mType === 'polar_hex') {
            const rad = ((r + 0.5) / totalRings) * outerR;
            this.drawPolyBoundary(cx, cy, rad, grid.polarSides || 6, this.getPolarAngleOffset(grid), aspectX);
          } else {
            const rad = ((r + 0.5) / totalRings) * outerR * (mType === 'polar_star' ? 0.72 : 1.0);
            ctx.arc(cx, cy, rad, 0, Math.PI * 2);
          }
          ctx.stroke();
        }
        ctx.setLineDash([]);
      } else if (mType === 'square') {
        const padding = 36;
        const cellSize = Math.min((width - padding * 2) / grid.cols, (height - padding * 2) / grid.rows);
        const offX = (width - cellSize * grid.cols) / 2;
        const offY = (height - cellSize * grid.rows) / 2;
        const boardW = cellSize * grid.cols;
        const boardH = cellSize * grid.rows;
        const isVert = grid.slideAxis === 'vert';
        const count = isVert ? grid.cols : grid.rows;
        for (let i = 0; i < count; i++) {
          const dir = (i % 2 === 0) ? 1 : -1;
          ctx.fillStyle = dir > 0
            ? `rgba(${baseRgb}, ${isSpace ? 0.045 : 0.06})`
            : `rgba(${altRgb}, ${isSpace ? 0.045 : 0.06})`;
          if (isVert) {
            ctx.fillRect(offX + i * cellSize, offY, cellSize, boardH);
          } else {
            ctx.fillRect(offX, offY + i * cellSize, boardW, cellSize);
          }

          ctx.strokeStyle = `rgba(${dir > 0 ? baseRgb : altRgb}, 0.16)`;
          ctx.setLineDash([14, 22]);
          ctx.lineDashOffset = -this.fluidPhase * 44 * dir;
          ctx.beginPath();
          if (isVert) {
            const x = offX + (i + 0.5) * cellSize;
            ctx.moveTo(x, offY);
            ctx.lineTo(x, offY + boardH);
          } else {
            const y = offY + (i + 0.5) * cellSize;
            ctx.moveTo(offX, y);
            ctx.lineTo(offX + boardW, y);
          }
          ctx.stroke();
        }
        ctx.setLineDash([]);
      } else {
        let ang = 0;
        let flip = 1;
        if (mType === 'hexagon' && typeof grid.getHexSlideSpec === 'function') {
          const hs = grid.getHexSlideSpec(grid.slideAxis);
          ang = Math.atan2(hs.uy, hs.ux);
          flip = hs.flip;
        } else if (mType === 'triangle' && typeof grid.getTriSlideSpec === 'function') {
          const ts = grid.getTriSlideSpec(grid.slideAxis);
          ang = Math.atan2(ts.uy, ts.ux);
        }
        const diag = Math.hypot(width, height);
        const lanes = Math.min(20, Math.max(6, grid.rows || (grid.hexRadius ? grid.hexRadius * 2 + 1 : 8)));
        const laneH = (Math.min(width, height) - 64) / lanes;
        ctx.save();
        ctx.translate(width / 2, height / 2);
        ctx.rotate(ang);
        for (let i = -lanes; i <= lanes; i++) {
          const dir = ((Math.abs(i) % 2 === 0) ? 1 : -1) * flip;
          const y = i * laneH;
          ctx.strokeStyle = `rgba(${dir > 0 ? baseRgb : altRgb}, 0.15)`;
          ctx.setLineDash([14, 22]);
          ctx.lineDashOffset = -this.fluidPhase * 40 * dir;
          ctx.beginPath();
          ctx.moveTo(-diag * 0.6, y);
          ctx.lineTo(diag * 0.6, y);
          ctx.stroke();
        }
        ctx.setLineDash([]);
        ctx.restore();
      }
    }

    ctx.restore();
  }

  // Renders the Maze Snake (Origin-Shift corridor-carving snake) with distinct Kids vs Hunting visual cues
  renderSnake(grid) {
    const trail = this.snakeTrail;
    const ctx = this.ctx;
    const count = trail.length;
    if (count < 1) return;

    // Visual color distinguishes the 3 Snake difficulty tiers:
    // Kids (<50%): friendly emerald/aqua | Solver (50..85%): amber-orange | Wall-Carver (>85%): danger crimson
    let rgb = this.theme === 'space' ? '85, 239, 196' : '0, 184, 148';
    if (this.snakeTier === 'carver') rgb = '255, 82, 102';
    else if (this.snakeTier === 'solver' || this.snakeHunting) rgb = '253, 176, 75';

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    let lastSegLen = 24;
    for (let i = 0; i < count - 1; i++) {
      const p1 = this.getCellScreenPos(trail[i], grid);
      const p2 = this.getCellScreenPos(trail[i + 1], grid);
      const t = (i + 1) / Math.max(1, count - 1);
      const segLen = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      if (segLen > 1) lastSegLen = segLen;
      const w = Math.max(3.5, Math.min(11, lastSegLen * 0.26)) * (0.42 + 0.58 * t);

      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.lineWidth = w;
      ctx.strokeStyle = `rgba(${rgb}, ${(0.12 + 0.56 * t * t).toFixed(3)})`;
      ctx.stroke();
    }

    // Glowing snake head + upright 🐍 icon
    const headPt = this.getCellScreenPos(trail[count - 1], grid);
    const headR = Math.max(7, Math.min(16, lastSegLen * 0.36));
    const grad = ctx.createRadialGradient(headPt.x, headPt.y, 1, headPt.x, headPt.y, headR * 2.1);
    grad.addColorStop(0, `rgba(${rgb}, ${this.snakeHunting ? 0.85 : 0.65})`);
    grad.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(headPt.x, headPt.y, headR * 2.1, 0, Math.PI * 2);
    ctx.fill();

    this.drawIcon(headPt.x, headPt.y, headR * 0.92, '🐍');
    ctx.restore();
  }

  // Brief pulsing respawn indicator when caught by the Snake in Kids mode (<50% Challenge)
  renderSnakeCaughtFeedback(grid, width, height) {
    const age = performance.now() - this.snakeCaughtFlashTime;
    const ttl = 950;
    if (age < 0 || age > ttl || !grid.startCell) return;

    const p = age / ttl;
    const alpha = Math.max(0, 1 - p);
    const sPt = this.getCellScreenPos(grid.startCell, grid);
    const ctx = this.ctx;

    ctx.save();
    ctx.beginPath();
    ctx.arc(sPt.x, sPt.y, 14 + p * 46, 0, Math.PI * 2);
    ctx.lineWidth = 4 * (1 - p * 0.6);
    ctx.strokeStyle = `rgba(255, 118, 117, ${(alpha * 0.9).toFixed(3)})`;
    ctx.stroke();

    // Floating friendly toast near top of maze
    const toastW = 210, toastH = 34;
    const tx = width / 2 - toastW / 2;
    const ty = 14 - p * 8;
    ctx.fillStyle = `rgba(214, 48, 49, ${(alpha * 0.92).toFixed(3)})`;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(tx, ty, toastW, toastH, 17);
    else ctx.rect(tx, ty, toastW, toastH);
    ctx.fill();

    ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
    ctx.font = 'bold 14px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🐍 Oops! Back to Start!', width / 2, ty + toastH / 2);
    ctx.restore();
  }

  // Renders smoothly sliding/morphing wall bars as corridors open and seal in real time
  renderRecentShifts(grid) {
    const now = performance.now();
    const ttl = 360;
    const ctx = this.ctx;
    const wallRatio = grid.shape === 'hexagon' ? 0.30 : (grid.shape === 'square' || grid.shape === 'rectangle' ? 0.48 : 0.36);

    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < this.recentShifts.length; i++) {
      const sh = this.recentShifts[i];
      const age = now - sh.time;
      if (age < 0 || age > ttl) continue;
      const progress = age / ttl;
      const alpha = Math.pow(1 - progress, 1.2);

      const p1 = this.getCellScreenPos(sh.from, grid);
      const p2 = this.getCellScreenPos(sh.to, grid);
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 1) continue;

      // Wall sits perpendicular to (p1 -> p2) centered at midpoint
      const mx = (p1.x + p2.x) / 2;
      const my = (p1.y + p2.y) / 2;
      const perpX = -dy / dist;
      const perpY = dx / dist;

      // Opening wall retracts smoothly (1 -> 0); closing wall slides shut smoothly (0 -> 1)
      const scale = sh.type === 'open' ? (1 - progress) : progress;
      const halfLen = dist * wallRatio * scale;

      ctx.beginPath();
      ctx.moveTo(mx - perpX * halfLen, my - perpY * halfLen);
      ctx.lineTo(mx + perpX * halfLen, my + perpY * halfLen);
      ctx.lineWidth = Math.max(2.5, Math.min(5, dist * 0.14));
      ctx.strokeStyle = sh.type === 'open'
        ? `rgba(85, 239, 196, ${(alpha * 0.85).toFixed(3)})`
        : `rgba(253, 203, 110, ${(alpha * 0.85).toFixed(3)})`;
      ctx.stroke();
    }
    ctx.restore();
  }

  // Draws faint explored-branch ghost history in Invisible Walls mode ('full' or 'ghost' last 15 steps)
  renderInvisibleHistoryTrace(grid, width, height) {
    const ctx = this.ctx;
    const isSpace = this.theme === 'space';
    const segs = this.invisibleTrace === 'ghost'
      ? this.visitedSegments.slice(-15)
      : this.visitedSegments;
    if (segs.length === 0) return;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const baseW = Math.max(2.2, Math.min(5, (this._lastStyledWallW || 3.2) * 0.95));

    for (let i = 0; i < segs.length; i++) {
      const seg = segs[i];
      if (!seg || !seg.from || !seg.to) continue;
      const frac = this.invisibleTrace === 'ghost' ? ((i + 1) / segs.length) : 0.72;
      const alpha = this.invisibleTrace === 'ghost' ? (0.08 + 0.34 * frac) : 0.24;
      ctx.beginPath();
      this.traceGhostStep(ctx, grid, seg.from, seg.to, width, height);
      ctx.lineWidth = baseW;
      ctx.strokeStyle = isSpace
        ? `rgba(129, 236, 236, ${alpha.toFixed(3)})`
        : `rgba(155, 89, 182, ${alpha.toFixed(3)})`;
      ctx.stroke();
    }
    ctx.restore();
  }

  // Renders sonar-fading walls (Pulse mode), fresh discovery sparks (Reveal mode),
  // and tactile impact shimmers when bumping an invisible wall (Pure / Pulse / Reveal)!
  renderInvisibleWallEffects(grid) {
    const now = performance.now();
    const ctx = this.ctx;
    const isSpace = this.theme === 'space';
    const wallRatio = grid.meshType === 'hexagon'
      ? 0.31
      : (grid.meshType === 'square' ? 0.50 : (grid.meshType === 'triangle' ? 0.48 : 0.38));

    const drawGlowEdge = (a, b, alpha, isBump) => {
      if (!a || !b || alpha <= 0.01) return;
      const p1 = this.getCellScreenPos(a, grid);
      const p2 = this.getCellScreenPos(b, grid);
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 1 || dist > 260) return;

      const mx = (p1.x + p2.x) * 0.5;
      const my = (p1.y + p2.y) * 0.5;
      const perpX = -dy / dist;
      const perpY = dx / dist;
      const halfLen = dist * wallRatio;

      ctx.beginPath();
      ctx.moveTo(mx - perpX * halfLen, my - perpY * halfLen);
      ctx.lineTo(mx + perpX * halfLen, my + perpY * halfLen);

      if (isBump) {
        // Tactile warm coral/amber bump impact shimmer
        ctx.lineWidth = Math.max(4.5, Math.min(9, dist * 0.24));
        ctx.strokeStyle = `rgba(255, 118, 117, ${(alpha * 0.42).toFixed(3)})`;
        ctx.stroke();
        ctx.lineWidth = Math.max(2.4, Math.min(4.8, dist * 0.13));
        ctx.strokeStyle = `rgba(255, 234, 167, ${(alpha * 0.95).toFixed(3)})`;
        ctx.stroke();
      } else {
        // Ethereal sonar wall echo (Pulse fade or Reveal discovery spark)
        const outerCol = isSpace ? `rgba(0, 206, 201, ${(alpha * 0.35).toFixed(3)})` : `rgba(155, 89, 182, ${(alpha * 0.34).toFixed(3)})`;
        const coreCol = isSpace ? `rgba(129, 236, 236, ${(alpha * 0.92).toFixed(3)})` : `rgba(142, 68, 173, ${(alpha * 0.92).toFixed(3)})`;
        ctx.lineWidth = Math.max(4.5, Math.min(8.5, dist * 0.22));
        ctx.strokeStyle = outerCol;
        ctx.stroke();
        ctx.lineWidth = Math.max(2.2, Math.min(4.2, dist * 0.11));
        ctx.strokeStyle = coreCol;
        ctx.stroke();
      }
    };

    ctx.save();
    ctx.lineCap = 'round';

    // 1. Pulse mode fading echo walls (2.6s TTL) + Reveal mode fresh-discovery glow (0.65s TTL)
    if (this.invisibleWallTimes && (this.invisibleMode === 'pulse' || this.invisibleMode === 'reveal')) {
      const ttl = this.invisibleMode === 'pulse' ? 2600 : 650;
      for (const entry of this.invisibleWallTimes.values()) {
        const age = now - entry.time;
        if (age < 0 || age > ttl) continue;
        let stillClosed = true;
        if (entry.dir && entry.a.walls.get(entry.dir) === false) stillClosed = false;
        if (!stillClosed) continue;
        const alpha = Math.pow(1 - age / ttl, 1.35);
        drawGlowEdge(entry.a, entry.b, alpha, false);
      }
    }

    // 2. Tactile wall-bump impact flashes (420ms TTL — active in Pure, Pulse, AND Reveal!)
    if (this.recentWallBumps && this.recentWallBumps.length > 0) {
      const bumpTtl = 420;
      for (let i = 0; i < this.recentWallBumps.length; i++) {
        const b = this.recentWallBumps[i];
        const age = now - b.time;
        if (age < 0 || age > bumpTtl) continue;
        const alpha = Math.pow(1 - age / bumpTtl, 1.2);
        drawGlowEdge(b.a, b.b, alpha, true);
      }
    }

    ctx.restore();
  }

  renderSparkles() {
    const ctx = this.ctx;
    ctx.save();
    if (this.theme === 'space') {
      ctx.globalCompositeOperation = 'lighter';
    }
    for (let i = 0; i < this.sparks.length; i++) {
      const sp = this.sparks[i];
      const frac = Math.max(0, Math.min(1, sp.life / Math.max(0.01, sp.maxLife)));
      const r = sp.size * (0.45 + 0.55 * frac);
      ctx.save();
      ctx.globalAlpha = frac;
      ctx.translate(sp.x, sp.y);

      // Soft outer glow
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.9, 0, Math.PI * 2);
      ctx.fillStyle = sp.color;
      ctx.globalAlpha = frac * 0.28;
      ctx.fill();

      // Crisp 4-point PSP diamond sparkle core
      ctx.globalAlpha = frac * 0.95;
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.5);
      ctx.lineTo(r * 0.45, -r * 0.45);
      ctx.lineTo(r * 1.5, 0);
      ctx.lineTo(r * 0.45, r * 0.45);
      ctx.lineTo(0, r * 1.5);
      ctx.lineTo(-r * 0.45, r * 0.45);
      ctx.lineTo(-r * 1.5, 0);
      ctx.lineTo(-r * 0.45, -r * 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  drawGoalMarker(x, y, radius, defaultBg) {
    if (!this.goalUnlocked) return;
    const ctx = this.ctx;
    const icon = this.catMouseEnabled ? '🐭' : '🏆';
    const bg = this.catMouseEnabled ? 'rgba(253, 203, 110, 0.48)' : defaultBg;
    const p = this.goalUnlockAnimProgress;

    // Soft PSP-inspired golden radiance halo around the unlocked Trophy
    if (!this.catMouseEnabled) {
      const pulse = 0.88 + 0.12 * Math.sin(performance.now() * 0.0045);
      const haloR = radius * 1.48 * pulse;
      ctx.save();
      const grad = ctx.createRadialGradient(x, y, radius * 0.2, x, y, haloR);
      grad.addColorStop(0, 'rgba(255, 224, 92, 0.42)');
      grad.addColorStop(0.6, 'rgba(255, 204, 42, 0.16)');
      grad.addColorStop(1, 'rgba(255, 204, 42, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, haloR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (p < 1) {
      const easeOut = 1 - Math.pow(1 - p, 3);
      const ringR = radius * (1.1 + easeOut * 1.9);
      const ringAlpha = Math.max(0, (1 - p) * 0.85);
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, ringR, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 215, 0, ${ringAlpha.toFixed(3)})`;
      ctx.lineWidth = Math.max(2, radius * 0.22 * (1 - p * 0.5));
      ctx.stroke();
      ctx.restore();

      const popScale = p < 0.65 ? (0.45 + (p / 0.65) * 0.72) : (1.17 - ((p - 0.65) / 0.35) * 0.17);
      this.drawMarker(x, y, radius * popScale, icon, bg);
      return;
    }
    this.drawMarker(x, y, radius, icon, bg);
  }

  drawCollectibleItem(x, y, radius, cell) {
    const ctx = this.ctx;
    const isSpace = this.theme === 'space';
    const r = Math.max(6, radius);
    const isOrdered = Boolean(this.collectibleOrdered && cell && cell.itemOrder > 0);

    if (!isOrdered) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, r * 1.05, 0, Math.PI * 2);
      ctx.fillStyle = isSpace ? 'rgba(255, 215, 0, 0.24)' : 'rgba(255, 195, 18, 0.30)';
      ctx.fill();
      ctx.restore();
      this.drawIcon(x, y, r * 0.92, '⭐');
      return;
    }

    const num = cell.itemOrder;
    const isNext = (num === this.nextItemOrder);

    ctx.save();
    ctx.translate(x, y);
    if (Math.abs(this.rotationAngle) > 0.001) {
      ctx.rotate(-this.rotationAngle);
    }

    if (isNext) {
      // Active next target star: bright golden glow ring + crisp numbered gold badge
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.28, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 215, 0, 0.32)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
      ctx.fillStyle = '#f9ca24';
      ctx.fill();
      ctx.lineWidth = Math.max(1.8, r * 0.16);
      ctx.strokeStyle = isSpace ? '#fff9db' : '#d35400';
      ctx.stroke();

      ctx.font = `900 ${Math.max(9, Math.round(r * 1.15))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#1e272e';
      ctx.fillText(String(num), 0, 0.5);
    } else {
      // Upcoming locked star: calm numbered pill so you can plan your route
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.84, 0, Math.PI * 2);
      ctx.fillStyle = isSpace ? 'rgba(87, 101, 116, 0.52)' : 'rgba(108, 92, 231, 0.18)';
      ctx.fill();
      ctx.setLineDash([Math.max(2, r * 0.25), Math.max(2, r * 0.2)]);
      ctx.lineWidth = Math.max(1.4, r * 0.13);
      ctx.strokeStyle = isSpace ? 'rgba(200, 214, 229, 0.72)' : 'rgba(108, 92, 231, 0.65)';
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.font = `800 ${Math.max(8, Math.round(r * 1.0))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isSpace ? 'rgba(223, 230, 233, 0.88)' : 'rgba(45, 52, 54, 0.78)';
      ctx.fillText(String(num), 0, 0.5);
    }

    ctx.restore();
  }

  renderFogOfWar(grid, width, height) {
    const pos = this.visualPlayerPos || this.getCellScreenPos(this.playerCell, grid);

    // Estimate local cell spacing so flashlight always reveals ~3.2 clear cells around the player
    let cellSpan = 32;
    if (this.isPolarMesh(grid.meshType)) {
      const { outerR } = this.getPolarGeometry(grid, width, height);
      const mult = grid.meshType === 'polar_star'
        ? 0.65
        : (grid.meshType === 'polar_hex' ? Math.cos(Math.PI / (grid.polarSides || 6)) : 1.0);
      cellSpan = (outerR * mult) / (grid.rings || 4);
    } else if (grid.shape === 'square' || grid.shape === 'rectangle') {
      cellSpan = Math.min((width - 72) / grid.cols, (height - 72) / grid.rows);
    } else if (grid.shape === 'hexagon') {
      const R = grid.hexRadius || 2;
      cellSpan = Math.min((width - 80) / ((2 * R + 1) * 1.732), (height - 80) / ((2 * R + 1) * 1.5)) * 1.65;
    } else if (grid.shape === 'triangle') {
      const numRows = grid.rows || 4;
      cellSpan = Math.min((width - 80) / (numRows * 1.1), (height - 80) / (numRows * 0.866)) * 0.85;
    }

    const innerR = Math.max(36, Math.min(130, cellSpan * 2.2));
    const outerR = Math.max(84, Math.min(240, cellSpan * 4.8));

    const grad = this.ctx.createRadialGradient(pos.x, pos.y, innerR, pos.x, pos.y, outerR);
    if (this.theme === 'space') {
      grad.addColorStop(0, 'rgba(10, 15, 24, 0)');
      grad.addColorStop(0.55, 'rgba(10, 15, 24, 0.58)');
      grad.addColorStop(0.85, 'rgba(10, 15, 24, 0.96)');
      grad.addColorStop(1, 'rgba(10, 15, 24, 1)');
    } else {
      grad.addColorStop(0, 'rgba(34, 20, 62, 0)');
      grad.addColorStop(0.55, 'rgba(34, 20, 62, 0.58)');
      grad.addColorStop(0.85, 'rgba(34, 20, 62, 0.96)');
      grad.addColorStop(1, 'rgba(34, 20, 62, 1)');
    }

    this.ctx.save();
    this.ctx.fillStyle = grad;
    // Oversized rect ensures full viewport darkness even under rotation + fluid shear
    this.ctx.fillRect(-width, -height, width * 3, height * 3);
    this.ctx.restore();

    if (this.fogTraceMode !== 'none' && this.visitedSegments.length > 0) {
      this.renderFogGhostTrace(grid, width, height, cellSpan, pos, innerR);
    }
  }

  traceGhostStep(ctx, grid, cCurr, cNext, width, height) {
    if (this.isPolarMesh(grid.meshType) || grid.shape === 'circle' || grid.shape === 'star') {
      const { cx: centerX, cy: centerY, outerR } = this.getPolarGeometry(grid, width, height);
      const totalRings = grid.rings || 4;
      const angleOffset = this.getPolarAngleOffset(grid);

      const getAngle = (c) => (c.row === 0 ? -Math.PI / 2 : ((c.col + 0.5) / (c.numSectors || 1)) * 2 * Math.PI + angleOffset);
      const getRatio = (c) => (c.row === 0 ? 0 : (c.row + 0.5) / totalRings);
      const getPt = (ratio, ang) => this.getPolarPoint(grid, ratio, ang, centerX, centerY, outerR);

      const r1 = getRatio(cCurr), r2 = getRatio(cNext);
      const a1 = getAngle(cCurr), a2 = getAngle(cNext);
      const p1 = getPt(r1, a1);
      ctx.moveTo(p1.x, p1.y);

      const traceArc = (rRatio, aStart, aEnd) => {
        let dA = aEnd - aStart;
        while (dA > Math.PI) dA -= 2 * Math.PI;
        while (dA < -Math.PI) dA += 2 * Math.PI;
        if (Math.abs(dA) < 1e-4) return;
        const verts = this.getPolarContourAngles(grid, aStart, aStart + dA);
        for (let k = 1; k < verts.length; k++) {
          const pt = getPt(rRatio, verts[k]);
          ctx.lineTo(pt.x, pt.y);
        }
      };

      if (cCurr.row === cNext.row && cCurr.row > 0) {
        traceArc(r1, a1, a2);
      } else if (cCurr.row === 0 || cNext.row === 0) {
        const p2 = getPt(r2, a2);
        ctx.lineTo(p2.x, p2.y);
      } else {
        const doorAngle = (cNext.numSectors >= cCurr.numSectors) ? a2 : a1;
        const borderRatio = Math.max(cCurr.row, cNext.row) / totalRings;
        if (cNext.numSectors > cCurr.numSectors) traceArc(r1, a1, doorAngle);
        const doorPt = getPt(borderRatio, doorAngle);
        ctx.lineTo(doorPt.x, doorPt.y);
        if (cNext.numSectors < cCurr.numSectors) {
          const pEndRing = getPt(r2, doorAngle);
          ctx.lineTo(pEndRing.x, pEndRing.y);
          traceArc(r2, doorAngle, a2);
        } else {
          const p2 = getPt(r2, a2);
          ctx.lineTo(p2.x, p2.y);
        }
      }
      return;
    }

    const p1 = this.getCellScreenPos(cCurr, grid);
    const p2 = this.getCellScreenPos(cNext, grid);
    if (this.slidingEnabled && Math.hypot(p2.x - p1.x, p2.y - p1.y) > Math.min(width, height) * 0.22) {
      return;
    }
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
  }

  renderFogGhostTrace(grid, width, height, cellSpan, playerPos, innerR) {
    const ctx = this.ctx;
    const rgb = this.theme === 'space' ? '0, 226, 220' : '244, 130, 195';
    const baseW = Math.max(2.5, Math.min(8, cellSpan * 0.24));

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (this.fogTraceMode === 'ghost') {
      // Last 15 walked steps (including recently backtracked dead-ends) fading into darkness
      const recent = this.visitedSegments.slice(-15);
      const count = recent.length;
      for (let i = 0; i < count; i++) {
        const seg = recent[i];
        const ageRatio = (i + 1) / count; // 0 -> oldest, 1 -> newest
        const alpha = 0.08 + 0.48 * (ageRatio * ageRatio);
        ctx.beginPath();
        ctx.lineWidth = baseW * (0.75 + 0.25 * ageRatio);
        ctx.strokeStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
        this.traceGhostStep(ctx, grid, seg.from, seg.to, width, height);
        ctx.stroke();
      }
    } else if (this.fogTraceMode === 'full') {
      // Pass 1: Every explored corridor (including backtracked dead ends) as a soft ghost map
      const seenEdges = new Set();
      ctx.beginPath();
      for (let i = 0; i < this.visitedSegments.length; i++) {
        const { from, to } = this.visitedSegments[i];
        const key = from.id < to.id ? `${from.id}|${to.id}` : `${to.id}|${from.id}`;
        if (seenEdges.has(key)) continue;
        seenEdges.add(key);
        this.traceGhostStep(ctx, grid, from, to, width, height);
      }
      ctx.lineWidth = baseW * 0.85;
      ctx.strokeStyle = `rgba(${rgb}, 0.26)`;
      ctx.stroke();

      // Pass 2: Active current pathHistory slightly brighter so you distinguish active path vs ruled-out branches
      if (this.pathHistory.length >= 2) {
        ctx.beginPath();
        for (let i = 0; i < this.pathHistory.length - 1; i++) {
          this.traceGhostStep(ctx, grid, this.pathHistory[i], this.pathHistory[i + 1], width, height);
        }
        ctx.lineWidth = baseW;
        ctx.strokeStyle = `rgba(${rgb}, 0.52)`;
        ctx.stroke();
      }

      // Subtle beacon at start cell when outside flashlight
      if (grid.startCell) {
        const sPt = this.getCellScreenPos(grid.startCell, grid);
        if (Math.hypot(sPt.x - playerPos.x, sPt.y - playerPos.y) > innerR) {
          ctx.beginPath();
          ctx.arc(sPt.x, sPt.y, Math.max(4, baseW * 0.85), 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(0, 184, 148, 0.55)';
          ctx.fill();
        }
      }
    }

    ctx.restore();
  }

  // --- Safari-Safe Smooth Midpoint Spline Helper ---
  // Emits lineTo() for collinear/near-collinear segments to avoid the iOS/iPadOS
  // WebKit CoreGraphics bug where wide-stroked collinear quadraticCurveTo() drops
  // the stroke body and leaves blank gaps with 1px seams.
  traceSmoothSplinePath(ctx, pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);

    if (pts.length === 2) {
      ctx.lineTo(pts[1].x, pts[1].y);
      return;
    }

    let prev = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
    ctx.lineTo(prev.x, prev.y);

    for (let i = 1; i < pts.length - 1; i++) {
      const cp = pts[i];
      const next = { x: (pts[i].x + pts[i + 1].x) / 2, y: (pts[i].y + pts[i + 1].y) / 2 };

      const segDx = next.x - prev.x;
      const segDy = next.y - prev.y;
      const segLen = Math.hypot(segDx, segDy);

      if (segLen < 0.5) {
        if (Math.hypot(cp.x - prev.x, cp.y - prev.y) > 0.5) {
          ctx.lineTo(cp.x, cp.y);
        }
        ctx.lineTo(next.x, next.y);
      } else {
        const perpDist = Math.abs((cp.x - prev.x) * segDy - (cp.y - prev.y) * segDx) / segLen;
        if (perpDist < 0.5) {
          const dot = (cp.x - prev.x) * (next.x - cp.x) + (cp.y - prev.y) * (next.y - cp.y);
          if (dot < 0) {
            ctx.lineTo(cp.x, cp.y);
          }
          ctx.lineTo(next.x, next.y);
        } else {
          ctx.quadraticCurveTo(cp.x, cp.y, next.x, next.y);
        }
      }
      prev = next;
    }

    ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
  }

  // --- Smooth Corridor-Following Felt-Tip Brush Trail for Square/Rect/Hex ---
  drawSmoothBrushTrail(points, brushWidth) {
    if (!points || points.length < 2) return;

    const pts = [points[0]];
    for (let i = 1; i < points.length; i++) {
      if (Math.hypot(points[i].x - pts[pts.length - 1].x, points[i].y - pts[pts.length - 1].y) > 2) {
        pts.push(points[i]);
      }
    }
    if (pts.length < 2) return;

    const pal = this.getPaletteColors();
    // Pass 1: Soft Translucent Outer Glow
    this.ctx.lineWidth = brushWidth * 1.25;
    this.ctx.strokeStyle = pal.glow;
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
    this.traceSmoothSplinePath(this.ctx, pts);
    this.ctx.stroke();

    // Pass 2: Solid Felt-Tip Core
    this.ctx.lineWidth = brushWidth;
    this.ctx.strokeStyle = pal.trail;
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
    this.traceSmoothSplinePath(this.ctx, pts);
    this.ctx.stroke();
  }

  // --- Smooth Low-Pass Filtered Triangle Brush Trail Renderer for Triangle ---
  drawTriangleBrushTrail(historyCells, side, centerX, topY, brushWidth) {
    if (!historyCells || historyCells.length < 2) return;

    const rawPts = historyCells.map(c => this.getTrueTriCentroid(c.row, c.col, side, centerX, topY));
    if (rawPts.length < 2) return;

    const pts = [rawPts[0]];
    for (let i = 1; i < rawPts.length; i++) {
      if (Math.hypot(rawPts[i].x - pts[pts.length - 1].x, rawPts[i].y - pts[pts.length - 1].y) > 2) {
        pts.push(rawPts[i]);
      }
    }
    if (pts.length < 2) return;

    const smoothed = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) {
      const sx = 0.25 * pts[i - 1].x + 0.5 * pts[i].x + 0.25 * pts[i + 1].x;
      const sy = 0.25 * pts[i - 1].y + 0.5 * pts[i].y + 0.25 * pts[i + 1].y;
      smoothed.push({ x: sx, y: sy });
    }
    smoothed.push(pts[pts.length - 1]);

    const pal = this.getPaletteColors();
    // Pass 1: Soft Translucent Outer Glow
    this.ctx.lineWidth = brushWidth * 1.25;
    this.ctx.strokeStyle = pal.glow;
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
    this.traceSmoothSplinePath(this.ctx, smoothed);
    this.ctx.stroke();

    // Pass 2: Solid Felt-Tip Core
    this.ctx.lineWidth = brushWidth;
    this.ctx.strokeStyle = pal.trail;
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
    this.traceSmoothSplinePath(this.ctx, smoothed);
    this.ctx.stroke();
  }

  // --- SQUARE / RECTANGLE ---
  renderSquareOrRect(grid, width, height) {
    const padding = 36;
    const availWidth = width - padding * 2;
    const availHeight = height - padding * 2;

    const cellWidth = availWidth / grid.cols;
    const cellHeight = availHeight / grid.rows;
    const cellSize = Math.min(cellWidth, cellHeight);

    const offsetX = (width - cellSize * grid.cols) / 2;
    const offsetY = (height - cellSize * grid.rows) / 2;
    const boardW = cellSize * grid.cols;
    const boardH = cellSize * grid.rows;
    const isSliding = this.slidingEnabled && !grid.hasWeave && Boolean(grid.slidingInitialized && grid._slidingSegments && grid._slidingSegments.length > 0);
    const isVertSlide = isSliding && grid.slideAxis === 'vert';
    const slideP = isSliding ? this.slideProgress : 0;
    const isSwirl = this.isPaintSwirlActive();
    const isSpace = this.theme === 'space';

    const getCellSlidCenter = (c) => {
      let cx = offsetX + (c.col + 0.5) * cellSize;
      let cy = offsetY + (c.row + 0.5) * cellSize;
      if (isSliding) {
        const seg = grid._cellSlideSeg ? grid._cellSlideSeg.get(c) : null;
        if (seg && seg.dir !== 0 && seg.cells.length > 1) {
          const span = seg.cells.length * cellSize;
          if (isVertSlide) {
            const minY = offsetY + seg.minPos * cellSize;
            cy += seg.dir * slideP * cellSize;
            while (cy >= minY + span) cy -= span;
            while (cy < minY) cy += span;
          } else {
            const minX = offsetX + seg.minPos * cellSize;
            cx += seg.dir * slideP * cellSize;
            while (cx >= minX + span) cx -= span;
            while (cx < minX) cx += span;
          }
        }
      }
      return { x: cx, y: cy };
    };

    // Outer frame: solid for native Square/Rect, portal-dashed on Sliding, omitted for custom masked shapes (boundary cell walls form the shape!)
    const frameW = Math.max(6, Math.floor(cellSize * 0.22));
    const frameColor = this.getPaletteColors().outer;
    if (!grid.isCustomMesh) {
      this.ctx.lineWidth = frameW;
      this.ctx.strokeStyle = frameColor;
      if (isSliding) {
        this.ctx.beginPath();
        if (isVertSlide) {
          this.ctx.moveTo(offsetX, offsetY);
          this.ctx.lineTo(offsetX, offsetY + boardH);
          this.ctx.moveTo(offsetX + boardW, offsetY);
          this.ctx.lineTo(offsetX + boardW, offsetY + boardH);
        } else {
          this.ctx.moveTo(offsetX, offsetY);
          this.ctx.lineTo(offsetX + boardW, offsetY);
          this.ctx.moveTo(offsetX, offsetY + boardH);
          this.ctx.lineTo(offsetX + boardW, offsetY + boardH);
        }
        this.ctx.stroke();

        this.ctx.save();
        this.ctx.setLineDash([8, 8]);
        this.ctx.strokeStyle = isSpace ? 'rgba(85, 239, 196, 0.55)' : 'rgba(155, 89, 182, 0.55)';
        this.ctx.lineWidth = Math.max(3, frameW * 0.55);
        this.ctx.beginPath();
        if (isVertSlide) {
          this.ctx.moveTo(offsetX, offsetY);
          this.ctx.lineTo(offsetX + boardW, offsetY);
          this.ctx.moveTo(offsetX, offsetY + boardH);
          this.ctx.lineTo(offsetX + boardW, offsetY + boardH);
        } else {
          this.ctx.moveTo(offsetX, offsetY);
          this.ctx.lineTo(offsetX, offsetY + boardH);
          this.ctx.moveTo(offsetX + boardW, offsetY);
          this.ctx.lineTo(offsetX + boardW, offsetY + boardH);
        }
        this.ctx.stroke();
        this.ctx.restore();
      } else {
        this.ctx.beginPath();
        this.ctx.strokeRect(offsetX, offsetY, boardW, boardH);
      }
    }

    const toRenderPt = (c) => {
      const basePt = getCellSlidCenter(c);
      return isSwirl ? this.warpLiquidPoint(basePt.x, basePt.y, grid, width, height) : basePt;
    };

    const drawTrailSlice = (cellsSlice, dimmed = false) => {
      if (!cellsSlice || cellsSlice.length < 2) return;
      const chunks = [];
      let pts = [];
      for (let i = 0; i < cellsSlice.length; i++) {
        const c = cellsSlice[i];
        const basePt = getCellSlidCenter(c);
        if (isSliding && i > 0) {
          const prevPt = getCellSlidCenter(cellsSlice[i - 1]);
          if (Math.hypot(basePt.x - prevPt.x, basePt.y - prevPt.y) > cellSize * 2.0) {
            if (pts.length >= 2) chunks.push(pts);
            pts = [];
          }
        }
        if (isSwirl) {
          if (pts.length > 0 && i > 0) {
            const prev = getCellSlidCenter(cellsSlice[i - 1]);
            for (let s = 1; s <= 3; s++) {
              const t = s / 4;
              pts.push(this.warpLiquidPoint(prev.x + (basePt.x - prev.x) * t, prev.y + (basePt.y - prev.y) * t, grid, width, height));
            }
          }
          pts.push(this.warpLiquidPoint(basePt.x, basePt.y, grid, width, height));
        } else {
          pts.push(basePt);
        }
      }
      if (pts.length >= 2) chunks.push(pts);
      if (chunks.length === 0) return;

      if (dimmed) {
        this.ctx.save();
        this.ctx.globalAlpha = 0.55;
        for (const ch of chunks) this.drawSmoothBrushTrail(ch, cellSize * 0.35);
        this.ctx.restore();
      } else {
        for (const ch of chunks) this.drawSmoothBrushTrail(ch, cellSize * 0.35);
      }
    };

    // Layer 1: Under-tunnel trail segments (drawn BELOW overpass decks!) or full trail if no Weave
    if (grid.hasWeave && this.pathHistory.length >= 2) {
      for (let i = 0; i < this.pathHistory.length - 1; i++) {
        const a = this.pathHistory[i], b = this.pathHistory[i + 1];
        if (a.isUnder || b.isUnder) {
          drawTrailSlice([a, b], true);
        }
      }
      // Also draw non-bridge floor trail before regular walls
      let run = [];
      for (let i = 0; i < this.pathHistory.length; i++) {
        const c = this.pathHistory[i];
        if (c.isOver || c.isUnder) {
          if (run.length >= 2) drawTrailSlice(run, false);
          run = [];
        } else {
          run.push(c);
        }
      }
      if (run.length >= 2) drawTrailSlice(run, false);
    } else {
      drawTrailSlice(this.pathHistory, false);
    }

    if (grid.startCell) {
      const sPt = toRenderPt(grid.startCell);
      this.drawMarker(sPt.x, sPt.y, cellSize * 0.35, '🏁', 'rgba(0, 184, 148, 0.3)');
    }
    if (grid.endCell) {
      const ePt = this.visualGoalPos || toRenderPt(grid.endCell);
      this.drawGoalMarker(ePt.x, ePt.y, cellSize * 0.38, 'rgba(255, 118, 117, 0.3)');
    }

    grid.cells.forEach(c => {
      if (c.hasItem) {
        const iPt = toRenderPt(c);
        this.drawCollectibleItem(iPt.x, iPt.y, cellSize * 0.36, c);
      }
    });

    this.ctx.save();
    if (isSliding) {
      this.ctx.beginPath();
      if (grid.isCustomMesh) {
        for (let i = 0; i < grid.cells.length; i++) {
          const c = grid.cells[i];
          this.ctx.rect(offsetX + c.col * cellSize, offsetY + c.row * cellSize, cellSize, cellSize);
        }
      } else {
        this.ctx.rect(offsetX, offsetY, boardW, boardH);
      }
      this.ctx.clip();
    }

    this.ctx.beginPath();
    const baseWallW = Math.max(4, Math.floor(cellSize * 0.14));
    const wallColor = this.getPaletteColors().wall;

    if (isSliding) {
      for (const seg of grid._slidingSegments) {
        const len = seg.cells.length;
        const span = len * cellSize;
        const delta = seg.dir * slideP * cellSize;
        const shifts = (seg.dir !== 0 && len > 1) ? [delta, delta - seg.dir * span] : [0];

        for (let idx = 0; idx < len; idx++) {
          const c = seg.cells[idx];
          const baseX = offsetX + c.col * cellSize;
          const baseY = offsetY + c.row * cellSize;
          const hasFwdWall = (idx < len - 1)
            ? (c.walls.get(seg.fwdDir) !== false && !this.shouldHideInvisibleWall(c, c.neighbors.get(seg.fwdDir)))
            : Boolean(seg.wrapWall);
          const hasSeamWall = (c.walls.get(seg.seamDir) !== false) &&
            (grid.isCustomMesh || (isVertSlide ? c.col < grid.cols - 1 : c.row < grid.rows - 1)) &&
            !this.shouldHideInvisibleWall(c, c.neighbors.get(seg.seamDir));

          for (let k = 0; k < shifts.length; k++) {
            const sx = isVertSlide ? baseX : (baseX + shifts[k]);
            const sy = isVertSlide ? (baseY + shifts[k]) : baseY;
            if (isVertSlide) {
              if (hasFwdWall) {
                this.traceWallSegment(this.ctx, sx, sy + cellSize, sx + cellSize, sy + cellSize, grid, width, height);
              }
              if (hasSeamWall) {
                this.traceWallSegment(this.ctx, sx + cellSize, sy, sx + cellSize, sy + cellSize, grid, width, height);
              }
            } else {
              if (hasFwdWall) {
                this.traceWallSegment(this.ctx, sx + cellSize, sy, sx + cellSize, sy + cellSize, grid, width, height);
              }
              if (hasSeamWall) {
                this.traceWallSegment(this.ctx, sx, sy + cellSize, sx + cellSize, sy + cellSize, grid, width, height);
              }
            }
          }
        }
      }
    } else {
      grid.cells.forEach(c => {
        if (c.isUnder || c.isOver) return; // Bridge decks & guardrails drawn cleanly in Layer 3!
        const x = offsetX + c.col * cellSize;
        const y = offsetY + c.row * cellSize;

        const upNb = c.neighbors.get('up');
        const rtNb = c.neighbors.get('right');
        const dnNb = c.neighbors.get('down');
        const ltNb = c.neighbors.get('left');

        if (c.walls.get('up') !== false && !(isSwirl && !grid.isCustomMesh && c.row === 0) && !this.isGrowingHeadEdge(c, upNb)) {
          this.traceWallSegment(this.ctx, x, y, x + cellSize, y, grid, width, height);
        }
        if (c.walls.get('right') !== false && !(isSwirl && !grid.isCustomMesh && c.col === grid.cols - 1) && !this.isGrowingHeadEdge(c, rtNb)) {
          this.traceWallSegment(this.ctx, x + cellSize, y, x + cellSize, y + cellSize, grid, width, height);
        }
        if (c.walls.get('down') !== false && !(isSwirl && !grid.isCustomMesh && c.row === grid.rows - 1) && !this.isGrowingHeadEdge(c, dnNb)) {
          this.traceWallSegment(this.ctx, x, y + cellSize, x + cellSize, y + cellSize, grid, width, height);
        }
        if (c.walls.get('left') !== false && !(isSwirl && !grid.isCustomMesh && c.col === 0) && !this.isGrowingHeadEdge(c, ltNb)) {
          this.traceWallSegment(this.ctx, x, y, x, y + cellSize, grid, width, height);
        }
      });
    }

    this.traceSlitherWallSegments(grid, width, height);
    this.strokeStyledWalls(baseWallW, wallColor);
    this.ctx.restore();

    // For Custom Shape + Square mesh + Sliding, stroke the exact static outer silhouette boundary ON TOP!
    if (isSliding && grid.isCustomMesh) {
      this.ctx.beginPath();
      for (let i = 0; i < grid.cells.length; i++) {
        const c = grid.cells[i];
        const x = offsetX + c.col * cellSize;
        const y = offsetY + c.row * cellSize;
        if (!c.neighbors.has('up')) this.traceWallSegment(this.ctx, x, y, x + cellSize, y, grid, width, height);
        if (!c.neighbors.has('right')) this.traceWallSegment(this.ctx, x + cellSize, y, x + cellSize, y + cellSize, grid, width, height);
        if (!c.neighbors.has('down')) this.traceWallSegment(this.ctx, x, y + cellSize, x + cellSize, y + cellSize, grid, width, height);
        if (!c.neighbors.has('left')) this.traceWallSegment(this.ctx, x, y, x, y + cellSize, grid, width, height);
      }
      this.strokeStyledWalls(Math.max(baseWallW, 4.5), frameColor);
    }

    // If Player is currently diving UNDER a Weave bridge, draw their dimmed avatar below the overpass deck!
    if (this.playerCell && this.playerCell.isUnder) {
      const rawP = this.visualPlayerPos || getCellSlidCenter(this.playerCell);
      const pPt = (isSwirl && !this.visualPlayerPos) ? this.warpLiquidPoint(rawP.x, rawP.y, grid, width, height) : rawP;
      this.ctx.save();
      this.ctx.globalAlpha = 0.55;
      this.drawAvatar(pPt.x, pPt.y, cellSize * 0.40);
      this.ctx.restore();
    }

    // Layer 3: 3D-Feeling Weave Overpass Decks (Shadows + Roadbed Mask + Raised Guardrails + Over-Trail!)
    if (grid.hasWeave) {
      const ctx = this.ctx;
      const floorColor = isSpace ? '#1e272e' : '#ffffff';
      const shadowColor = isSpace ? 'rgba(0, 0, 0, 0.58)' : 'rgba(45, 25, 80, 0.24)';
      const deckTint = isSpace ? 'rgba(0, 206, 201, 0.11)' : 'rgba(155, 89, 182, 0.10)';
      const ext = cellSize * 0.10;

      const fillQuad = (x1, y1, x2, y2, fill) => {
        ctx.beginPath();
        const p1 = isSwirl ? this.warpLiquidPoint(x1, y1, grid, width, height) : { x: x1, y: y1 };
        const p2 = isSwirl ? this.warpLiquidPoint(x2, y1, grid, width, height) : { x: x2, y: y1 };
        const p3 = isSwirl ? this.warpLiquidPoint(x2, y2, grid, width, height) : { x: x2, y: y2 };
        const p4 = isSwirl ? this.warpLiquidPoint(x1, y2, grid, width, height) : { x: x1, y: y2 };
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.lineTo(p3.x, p3.y);
        ctx.lineTo(p4.x, p4.y);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
      };

      grid.cells.forEach(c => {
        if (!c.isOver) return;
        const x = offsetX + c.col * cellSize;
        const y = offsetY + c.row * cellSize;
        const shPad = cellSize * 0.18;

        if (c.overAxis === 'horiz') {
          // Drop shadows cast onto the vertical under-tunnel above & below the overpass
          fillQuad(x + baseWallW * 0.5, y - shPad, x + cellSize - baseWallW * 0.5, y + cellSize + shPad, shadowColor);
          // Solid bridge deck masking the under-tunnel + under-trail
          fillQuad(x - ext, y + 1, x + cellSize + ext, y + cellSize - 1, floorColor);
          fillQuad(x - ext, y + 1, x + cellSize + ext, y + cellSize - 1, deckTint);

          // Raised overpass guardrail walls (horizontal top & bottom)
          ctx.beginPath();
          this.traceWallSegment(ctx, x - ext, y, x + cellSize + ext, y, grid, width, height);
          this.traceWallSegment(ctx, x - ext, y + cellSize, x + cellSize + ext, y + cellSize, grid, width, height);
          this.strokeStyledWalls(Math.max(4.5, baseWallW * 1.15), isSpace ? '#55efc4' : '#8e44ad');
        } else {
          // Drop shadows cast onto the horizontal under-tunnel left & right of the overpass
          fillQuad(x - shPad, y + baseWallW * 0.5, x + cellSize + shPad, y + cellSize - baseWallW * 0.5, shadowColor);
          // Solid bridge deck masking the under-tunnel + under-trail
          fillQuad(x + 1, y - ext, x + cellSize - 1, y + cellSize + ext, floorColor);
          fillQuad(x + 1, y - ext, x + cellSize - 1, y + cellSize + ext, deckTint);

          // Raised overpass guardrail walls (vertical left & right)
          ctx.beginPath();
          this.traceWallSegment(ctx, x, y - ext, x, y + cellSize + ext, grid, width, height);
          this.traceWallSegment(ctx, x + cellSize, y - ext, x + cellSize, y + cellSize + ext, grid, width, height);
          this.strokeStyledWalls(Math.max(4.5, baseWallW * 1.15), isSpace ? '#55efc4' : '#8e44ad');
        }
      });

      // Layer 4: Draw Over-Bridge trail segments cleanly ON TOP of the overpass deck!
      for (let i = 0; i < this.pathHistory.length - 1; i++) {
        const a = this.pathHistory[i], b = this.pathHistory[i + 1];
        if ((a.isOver || b.isOver) && !a.isUnder && !b.isUnder) {
          drawTrailSlice([a, b], false);
        }
      }
    }

    if (this.playerCell && !this.playerCell.isUnder) {
      const rawP = this.visualPlayerPos || getCellSlidCenter(this.playerCell);
      const pPt = (isSwirl && !this.visualPlayerPos) ? this.warpLiquidPoint(rawP.x, rawP.y, grid, width, height) : rawP;
      this.drawAvatar(pPt.x, pPt.y, cellSize * 0.42);
    }
  }

  // True Hexagonal 3D Weave Overpass Deck:
  // Preserves 100% native 6-sided honeycomb geometry (NO rectangles cutting across hexagons!):
  // - Roadbed fills the exact hexagon (V[0..5]), masking the under-tunnel + under-trail beneath.
  // - Drop shadows cast strictly outward from the 2 open underDirs hex edges into the 2 tunnel neighbors.
  // - The 2 underDirs edges render as raised mint/purple bridge guardrails; the 2 closedDirs edges remain
  //   regular solid walls; the 2 overDirs edges stay completely open!
  drawHexBridgeDeck(c, ctr, hexR, baseWallW, grid, width, height) {
    const ctx = this.ctx;
    const isSpace = this.theme === 'space';
    const isSwirl = this.isPaintSwirlActive();
    const floorColor = isSpace ? '#1e272e' : '#ffffff';
    const shadowColor = isSpace ? 'rgba(0, 0, 0, 0.60)' : 'rgba(45, 25, 80, 0.28)';
    const deckTint = isSpace ? 'rgba(0, 206, 201, 0.14)' : 'rgba(155, 89, 182, 0.13)';
    const wallColor = isSpace ? '#81ecec' : '#6c5ce7';
    const railColor = isSpace ? '#55efc4' : '#8e44ad';

    const ALL_DIRS = ['right', 'down-right', 'down-left', 'left', 'up-left', 'up-right'];
    const underSet = new Set(c.underDirs || []);
    const overSet = new Set(c.overDirs || []);

    // Exact 6 vertices V[0..5] of hexagon M (matching traceAxialHexWalls!)
    const V = [];
    for (let k = 0; k < 6; k++) {
      const ang = (k * 60 - 30) * (Math.PI / 180);
      V.push({ x: ctr.x + hexR * Math.cos(ang), y: ctr.y + hexR * Math.sin(ang) });
    }
    const warp = (p) => (isSwirl ? this.warpLiquidPoint(p.x, p.y, grid, width, height) : p);

    const fillPoly = (pts, fill) => {
      ctx.beginPath();
      for (let k = 0; k < pts.length; k++) {
        const w = warp(pts[k]);
        if (k === 0) ctx.moveTo(w.x, w.y);
        else ctx.lineTo(w.x, w.y);
      }
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    };

    // Pass 1: Drop shadows cast outward from the 2 underDirs hex edges directly into the 2 tunnel neighbors
    for (let k = 0; k < 6; k++) {
      if (!underSet.has(ALL_DIRS[k])) continue;
      const a = V[k], b = V[(k + 1) % 6];
      const ex = b.x - a.x, ey = b.y - a.y;
      const len = Math.hypot(ex, ey);
      if (len < 2) continue;
      let nx = -ey / len, ny = ex / len;
      const mx = (a.x + b.x) * 0.5, my = (a.y + b.y) * 0.5;
      if ((mx - ctr.x) * nx + (my - ctr.y) * ny < 0) { nx = -nx; ny = -ny; }
      const shDepth = hexR * 0.30;
      const inset = 0.10;
      const aIn = { x: a.x + ex * inset, y: a.y + ey * inset };
      const bIn = { x: b.x - ex * inset, y: b.y - ey * inset };
      fillPoly([
        aIn,
        bIn,
        { x: bIn.x + nx * shDepth, y: bIn.y + ny * shDepth },
        { x: aIn.x + nx * shDepth, y: aIn.y + ny * shDepth }
      ], shadowColor);
    }

    // Pass 2: Full hexagonal overpass roadbed (V[0..5]) masking the under-tunnel + under-trail beneath
    fillPoly(V, floorColor);
    fillPoly(V, deckTint);

    // Pass 3: Re-stroke the 2 regular closed non-tunnel hex walls cleanly along the hexagon perimeter
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const dir = ALL_DIRS[k];
      if (!overSet.has(dir) && !underSet.has(dir)) {
        const p1 = V[k], p2 = V[(k + 1) % 6];
        this.traceWallSegment(ctx, p1.x, p1.y, p2.x, p2.y, grid, width, height, 4);
      }
    }
    this.strokeStyledWalls(baseWallW, wallColor);

    // Pass 4: Raised mint/purple bridge guardrails along the exact 2 underDirs hex edges!
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      if (!underSet.has(ALL_DIRS[k])) continue;
      const p1 = V[k], p2 = V[(k + 1) % 6];
      this.traceWallSegment(ctx, p1.x, p1.y, p2.x, p2.y, grid, width, height, 4);
    }
    this.strokeStyledWalls(Math.max(3.6, baseWallW * 1.25), railColor);
  }

  // Specialized 3D Triangle Rhombus Weave Overpass Deck:
  // Locks 100% vertex-to-vertex onto the exact 4 corners of the 2-triangle diamond (T1 U T2)!
  // The two raised guardrails lie directly on the 2 hidden tunnel-entrance triangle edges,
  // joining seamlessly with all surrounding triangle maze walls (zero floating detached bars!).
  drawTriRhombusBridgeDeck(edge1, edge2, baseWallW, grid, width, height) {
    const ctx = this.ctx;
    const isSpace = this.theme === 'space';
    const isSwirl = this.isPaintSwirlActive();
    const floorColor = isSpace ? '#1e272e' : '#ffffff';
    const shadowColor = isSpace ? 'rgba(0, 0, 0, 0.58)' : 'rgba(45, 25, 80, 0.26)';
    const deckTint = isSpace ? 'rgba(0, 206, 201, 0.13)' : 'rgba(155, 89, 182, 0.12)';

    let [p1, p2] = edge1;
    let [q1, q2] = edge2;
    // Align edge1 and edge2 in the same parallel direction so (p1, p2, q2, q1) is a non-self-intersecting rhombus
    const dot = (p2.x - p1.x) * (q2.x - q1.x) + (p2.y - p1.y) * (q2.y - q1.y);
    if (dot < 0) {
      const tmp = q1; q1 = q2; q2 = tmp;
    }

    const warp = (x, y) => (isSwirl ? this.warpLiquidPoint(x, y, grid, width, height) : { x, y });
    const fillQuadPts = (a, b, d, e, fill) => {
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(d.x, d.y);
      ctx.lineTo(e.x, e.y);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    };

    const cx = (p1.x + p2.x + q1.x + q2.x) * 0.25;
    const cy = (p1.y + p2.y + q1.y + q2.y) * 0.25;

    // Pass 1: Drop shadows cast outward from each guardrail edge directly into the 2 under-tunnel triangles
    const drawEdgeShadow = (a, b) => {
      const ex = b.x - a.x, ey = b.y - a.y;
      const len = Math.hypot(ex, ey);
      if (len < 2) return;
      let nx = -ey / len, ny = ex / len;
      const mx = (a.x + b.x) * 0.5, my = (a.y + b.y) * 0.5;
      if ((mx - cx) * nx + (my - cy) * ny < 0) { nx = -nx; ny = -ny; }
      const shDepth = len * 0.24;
      const inset = 0.14;
      const aIn = { x: a.x + ex * inset, y: a.y + ey * inset };
      const bIn = { x: b.x - ex * inset, y: b.y - ey * inset };
      fillQuadPts(
        warp(aIn.x, aIn.y),
        warp(bIn.x, bIn.y),
        warp(bIn.x + nx * shDepth, bIn.y + ny * shDepth),
        warp(aIn.x + nx * shDepth, aIn.y + ny * shDepth),
        shadowColor
      );
    };
    drawEdgeShadow(p1, p2);
    drawEdgeShadow(q1, q2);

    // Pass 2: Solid rhombus roadbed masking the under-tunnel + under-trail + dimmed under-avatar
    const w1 = warp(p1.x, p1.y);
    const w2 = warp(p2.x, p2.y);
    const w3 = warp(q2.x, q2.y);
    const w4 = warp(q1.x, q1.y);
    fillQuadPts(w1, w2, w3, w4, floorColor);
    fillQuadPts(w1, w2, w3, w4, deckTint);

    // Pass 3: Vertex-locked raised guardrails directly along the exact 2 triangle tunnel edges!
    ctx.beginPath();
    this.traceWallSegment(ctx, p1.x, p1.y, p2.x, p2.y, grid, width, height, 4);
    this.traceWallSegment(ctx, q1.x, q1.y, q2.x, q2.y, grid, width, height, 4);
    this.strokeStyledWalls(Math.max(3.2, baseWallW * 1.15), isSpace ? '#55efc4' : '#8e44ad');
  }

  // Shared 3D-feeling curved/polygonal Polar overpass deck (used natively by Circle, 5-Point Star, AND Radial Hexagon/Poly Weave bridges!)
  drawPolarBridgeDeck(c, grid, cx, cy, outerR, totalRings, isStar, baseWallW, width, height) {
    const ctx = this.ctx;
    const isSpace = this.theme === 'space';
    const isSwirl = this.isPaintSwirlActive();
    const floorColor = isSpace ? '#1e272e' : '#ffffff';
    const shadowColor = isSpace ? 'rgba(0, 0, 0, 0.58)' : 'rgba(45, 25, 80, 0.24)';
    const deckTint = isSpace ? 'rgba(0, 206, 201, 0.12)' : 'rgba(155, 89, 182, 0.11)';

    const r = c.row;
    const s = c.col;
    const numS = c.numSectors || 1;
    const angleOffset = this.getPolarAngleOffset(grid);
    const aStart = (s / numS) * 2 * Math.PI + angleOffset;
    const aEnd = ((s + 1) / numS) * 2 * Math.PI + angleOffset;
    const rInFrac = r / totalRings;
    const rOutFrac = (r + 1) / totalRings;

    const ptAt = (rFrac, ang) => {
      const raw = this.getPolarPoint(grid, rFrac, ang, cx, cy, outerR);
      return isSwirl ? this.warpLiquidPoint(raw.x, raw.y, grid, width, height) : raw;
    };

    const sampleAngles = (a0, a1) => this.getPolarContourAngles(grid, a0, a1);

    const fillPolarBand = (r0, r1, a0, a1, fill) => {
      const angs = sampleAngles(a0, a1);
      ctx.beginPath();
      for (let i = 0; i < angs.length; i++) {
        const p = ptAt(r0, angs[i]);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      for (let i = angs.length - 1; i >= 0; i--) {
        const p = ptAt(r1, angs[i]);
        ctx.lineTo(p.x, p.y);
      }
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    };

    if (c.overAxis === 'ring') {
      const dA = aEnd - aStart;
      const extA = dA * 0.06;
      const shR = 0.14 / totalRings;
      fillPolarBand(Math.max(0.05, rInFrac - shR), Math.min(0.99, rOutFrac + shR), aStart + dA * 0.08, aEnd - dA * 0.08, shadowColor);
      fillPolarBand(rInFrac, rOutFrac, aStart - extA, aEnd + extA, floorColor);
      fillPolarBand(rInFrac, rOutFrac, aStart - extA, aEnd + extA, deckTint);
      const angs = sampleAngles(aStart - extA, aEnd + extA);
      ctx.beginPath();
      for (let i = 0; i < angs.length; i++) {
        const p = ptAt(rInFrac, angs[i]);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      for (let i = 0; i < angs.length; i++) {
        const p = ptAt(rOutFrac, angs[i]);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      this.strokeStyledWalls(Math.max(2.8, baseWallW * 1.15), isSpace ? '#55efc4' : '#8e44ad');
    } else {
      const dA = aEnd - aStart;
      const extR = 0.05 / totalRings;
      const shA = dA * 0.16;
      const r0 = Math.max(0.05, rInFrac - extR);
      const r1 = Math.min(0.99, rOutFrac + extR);
      fillPolarBand(rInFrac + 0.06 / totalRings, rOutFrac - 0.06 / totalRings, aStart - shA, aEnd + shA, shadowColor);
      fillPolarBand(r0, r1, aStart, aEnd, floorColor);
      fillPolarBand(r0, r1, aStart, aEnd, deckTint);
      const pA0 = ptAt(r0, aStart), pA1 = ptAt(r1, aStart);
      const pB0 = ptAt(r0, aEnd), pB1 = ptAt(r1, aEnd);
      ctx.beginPath();
      ctx.moveTo(pA0.x, pA0.y);
      ctx.lineTo(pA1.x, pA1.y);
      ctx.moveTo(pB0.x, pB0.y);
      ctx.lineTo(pB1.x, pB1.y);
      this.strokeStyledWalls(Math.max(2.8, baseWallW * 1.15), isSpace ? '#55efc4' : '#8e44ad');
    }
  }

  // Computes exact hexR, centerX, centerY for both native Hexagon AND custom hex-masked shapes
  getHexLayout(grid, width, height) {
    const padding = 40;
    const R = grid.hexRadius || 2;
    if (!grid.isCustomMesh) {
      const maxW = (2 * R + 1) * 1.732;
      const maxH = (2 * R + 1) * 1.5;
      const hexR = Math.min((width - padding * 2) / maxW, (height - padding * 2) / maxH);
      return { hexR, centerX: width / 2, centerY: height / 2 };
    }
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const c of grid.cells) {
      const ux = 1.7320508 * (c.q + c.r * 0.5);
      const uy = 1.5 * c.r;
      if (ux - 1 < minX) minX = ux - 1;
      if (ux + 1 > maxX) maxX = ux + 1;
      if (uy - 1 < minY) minY = uy - 1;
      if (uy + 1 > maxY) maxY = uy + 1;
    }
    const spanX = Math.max(2, maxX - minX);
    const spanY = Math.max(2, maxY - minY);
    const hexR = Math.min((width - padding * 2) / spanX, (height - padding * 2) / spanY);
    const midX = (minX + maxX) * 0.5;
    const midY = (minY + maxY) * 0.5;
    return { hexR, centerX: width / 2 - midX * hexR, centerY: height / 2 - midY * hexR };
  }

  // --- TRUE HEXAGON POLYGON (Supports Native + Custom Hex Tessellation) ---
  renderTrueHexagon(grid, width, height) {
    const R = grid.hexRadius || 2;
    const { hexR, centerX, centerY } = this.getHexLayout(grid, width, height);

    if (!grid.isCustomMesh) {
      this.ctx.beginPath();
      this.ctx.lineWidth = 6;
      this.ctx.strokeStyle = this.getPaletteColors().outer;
      const outerRadius = (R + 0.5) * hexR * 1.732;
      for (let i = 0; i < 6; i++) {
        const angle = (i * 60) * (Math.PI / 180);
        const x = centerX + outerRadius * Math.cos(angle);
        const y = centerY + outerRadius * Math.sin(angle);
        if (i === 0) this.ctx.moveTo(x, y);
        else this.ctx.lineTo(x, y);
      }
      this.ctx.closePath();
      this.ctx.stroke();
    }

    const isSliding = this.slidingEnabled && !grid.hasWeave && Boolean(grid.slidingInitialized && grid._slidingSegments && grid._slidingSegments.length > 0);
    const slideP = isSliding ? this.slideProgress : 0;
    const hexStepX = hexR * 1.7320508;
    const isSwirl = this.isPaintSwirlActive();

    const getHexSlidCenter = (c) => {
      const pt = this.getAxialHexCenter(c.q, c.r, hexR, centerX, centerY);
      if (isSliding) {
        const seg = grid._cellSlideSeg ? grid._cellSlideSeg.get(c) : null;
        if (seg && seg.dir !== 0 && seg.cells.length > 1) {
          const spec = seg.spec;
          const p0 = this.getAxialHexCenter(seg.cells[0].q, seg.cells[0].r, hexR, centerX, centerY);
          const span = seg.cells.length * hexStepX;
          const rawX = pt.x + seg.dir * slideP * hexStepX * spec.ux;
          const rawY = pt.y + seg.dir * slideP * hexStepX * spec.uy;
          const rel = (rawX - p0.x) * spec.ux + (rawY - p0.y) * spec.uy;
          const minP = -hexStepX * 0.5;
          const wrapped = minP + ((((rel - minP) % span) + span) % span);
          const diff = wrapped - rel;
          pt.x = rawX + diff * spec.ux;
          pt.y = rawY + diff * spec.uy;
        }
      }
      return pt;
    };

    const drawHexTrailSlice = (cells, dimmed = false) => {
      if (!cells || cells.length < 2) return;
      const chunks = [];
      let pts = [];
      let prevRaw = null;
      for (let i = 0; i < cells.length; i++) {
        const raw = getHexSlidCenter(cells[i]);
        if (isSliding && prevRaw && Math.hypot(raw.x - prevRaw.x, raw.y - prevRaw.y) > hexStepX * 2.0) {
          if (pts.length >= 2) chunks.push(pts);
          pts = [];
        }
        prevRaw = raw;
        pts.push(isSwirl ? this.warpLiquidPoint(raw.x, raw.y, grid, width, height) : raw);
      }
      if (pts.length >= 2) chunks.push(pts);
      if (chunks.length === 0) return;

      if (dimmed) {
        this.ctx.save();
        this.ctx.globalAlpha = 0.55;
        for (const ch of chunks) this.drawSmoothBrushTrail(ch, hexR * 0.4);
        this.ctx.restore();
      } else {
        for (const ch of chunks) this.drawSmoothBrushTrail(ch, hexR * 0.4);
      }
    };

    if (grid.hasWeave && this.pathHistory.length >= 2) {
      for (let i = 0; i < this.pathHistory.length - 1; i++) {
        const a = this.pathHistory[i], b = this.pathHistory[i + 1];
        if (a.isUnder || b.isUnder) drawHexTrailSlice([a, b], true);
      }
      let run = [];
      for (let i = 0; i < this.pathHistory.length; i++) {
        const c = this.pathHistory[i];
        if (c.isOver || c.isUnder) {
          if (run.length >= 2) drawHexTrailSlice(run, false);
          run = [];
        } else {
          run.push(c);
        }
      }
      if (run.length >= 2) drawHexTrailSlice(run, false);
    } else {
      drawHexTrailSlice(this.pathHistory, false);
    }

    this.ctx.save();
    if (isSliding) {
      if (grid.isCustomMesh) {
        this.ctx.beginPath();
        for (let ci = 0; ci < grid.cells.length; ci++) {
          const cell = grid.cells[ci];
          const ctr = this.getAxialHexCenter(cell.q, cell.r, hexR, centerX, centerY);
          for (let k = 0; k < 6; k++) {
            const ang = (k * 60 - 30) * (Math.PI / 180);
            const vx = ctr.x + hexR * Math.cos(ang);
            const vy = ctr.y + hexR * Math.sin(ang);
            if (k === 0) this.ctx.moveTo(vx, vy);
            else this.ctx.lineTo(vx, vy);
          }
          this.ctx.closePath();
        }
        this.ctx.clip();
      } else {
        this.traceMazeClipPath(grid, width, height);
        this.ctx.clip();
      }
    }

    const baseWallW = Math.max(3, hexR * 0.14);
    const wallColor = this.getPaletteColors().wall;
    this.ctx.beginPath();

    if (isSliding) {
      // Single-owner multi-axis Hexagon Sliding walls (works for ALL 6 faces & custom hex meshes!):
      for (const seg of grid._slidingSegments) {
        const len = seg.cells.length;
        if (len === 0) continue;
        const spec = seg.spec;
        const delta = seg.dir * slideP * hexStepX;
        const wrapShift = -seg.dir * len * hexStepX;
        const shifts = (seg.dir !== 0 && len > 1) ? [delta, delta + wrapShift] : [0];
        const sideIndices = [spec.sideFwd, spec.sideA, spec.sideB];

        for (let idx = 0; idx < len; idx++) {
          const c = seg.cells[idx];
          if (c.isUnder) continue;
          const baseCenter = this.getAxialHexCenter(c.q, c.r, hexR, centerX, centerY);
          const fwdClosed = (idx < len - 1)
            ? (c.walls.get(spec.fwdDir) !== false && !this.shouldHideInvisibleWall(c, c.neighbors.get(spec.fwdDir)))
            : Boolean(seg.wrapWall);
          const aClosed = seg.hasNextLane && (c.walls.get(spec.seamA) !== false) && !this.shouldHideInvisibleWall(c, c.neighbors.get(spec.seamA));
          const bClosed = seg.hasNextLane && (c.walls.get(spec.seamB) !== false) && !this.shouldHideInvisibleWall(c, c.neighbors.get(spec.seamB));

          for (let sh = 0; sh < shifts.length; sh++) {
            const cx = baseCenter.x + shifts[sh] * spec.ux;
            const cy = baseCenter.y + shifts[sh] * spec.uy;
            this.traceSlidingHexCellWalls(cx, cy, hexR, sideIndices, [fwdClosed, aClosed, bClosed], isSwirl ? grid : null, width, height);
          }
        }
      }
    } else {
      grid.cells.forEach(c => {
        if (c.isUnder) return;
        const baseCenter = this.getAxialHexCenter(c.q, c.r, hexR, centerX, centerY);
        this.traceAxialHexWalls(baseCenter.x, baseCenter.y, hexR, c, false, isSwirl ? grid : null, width, height);
      });
    }
    this.traceSlitherWallSegments(grid, width, height);
    this.strokeStyledWalls(baseWallW, wallColor);
    this.ctx.restore();

    // Re-stroke crisp outer border ON TOP of clipped sliding walls (native hex OR custom masked hex silhouette!)
    if (isSliding) {
      const borderColor = this.getPaletteColors().outer;
      if (!grid.isCustomMesh) {
        this.ctx.beginPath();
        this.ctx.lineWidth = 6;
        this.ctx.strokeStyle = borderColor;
        const outerRadius = (R + 0.5) * hexR * 1.732;
        for (let i = 0; i < 6; i++) {
          const angle = (i * 60) * (Math.PI / 180);
          const x = centerX + outerRadius * Math.cos(angle);
          const y = centerY + outerRadius * Math.sin(angle);
          if (i === 0) this.ctx.moveTo(x, y);
          else this.ctx.lineTo(x, y);
        }
        this.ctx.closePath();
        this.ctx.stroke();
      } else {
        const hexDirs = ['right', 'down-right', 'down-left', 'left', 'up-left', 'up-right'];
        this.ctx.beginPath();
        for (let ci = 0; ci < grid.cells.length; ci++) {
          const c = grid.cells[ci];
          const ctr = this.getAxialHexCenter(c.q, c.r, hexR, centerX, centerY);
          for (let k = 0; k < 6; k++) {
            if (!c.neighbors.has(hexDirs[k])) {
              const a1 = (k * 60 - 30) * (Math.PI / 180);
              const a2 = ((k + 1) * 60 - 30) * (Math.PI / 180);
              this.traceWallSegment(this.ctx, ctr.x + hexR * Math.cos(a1), ctr.y + hexR * Math.sin(a1), ctr.x + hexR * Math.cos(a2), ctr.y + hexR * Math.sin(a2), grid, width, height, 4);
            }
          }
        }
        this.strokeStyledWalls(Math.max(baseWallW, 4), borderColor);
      }
    }

    if (grid.startCell) {
      const pt = getHexSlidCenter(grid.startCell);
      const sPt = isSwirl ? this.warpLiquidPoint(pt.x, pt.y, grid, width, height) : pt;
      this.drawMarker(sPt.x, sPt.y, hexR * 0.5, '🏁', 'rgba(0, 184, 148, 0.3)');
    }
    if (grid.endCell) {
      const baseE = this.visualGoalPos || getHexSlidCenter(grid.endCell);
      const ePt = (isSwirl && !this.visualGoalPos) ? this.warpLiquidPoint(baseE.x, baseE.y, grid, width, height) : baseE;
      this.drawGoalMarker(ePt.x, ePt.y, hexR * 0.5, 'rgba(255, 118, 117, 0.3)');
    }
    grid.cells.forEach(c => {
      if (c.hasItem) {
        const pt = getHexSlidCenter(c);
        const iPt = isSwirl ? this.warpLiquidPoint(pt.x, pt.y, grid, width, height) : pt;
        this.drawCollectibleItem(iPt.x, iPt.y, hexR * 0.46, c);
      }
    });

    if (this.playerCell && this.playerCell.isUnder) {
      const basePt = this.visualPlayerPos || getHexSlidCenter(this.playerCell);
      const pPt = (isSwirl && !this.visualPlayerPos) ? this.warpLiquidPoint(basePt.x, basePt.y, grid, width, height) : basePt;
      this.ctx.save();
      this.ctx.globalAlpha = 0.55;
      this.drawAvatar(pPt.x, pPt.y, hexR * 0.46);
      this.ctx.restore();
    }

    if (grid.hasWeave) {
      grid.cells.forEach(c => {
        if (!c.isOver || !c.overDirs) return;
        const ctr = getHexSlidCenter(c);
        this.drawHexBridgeDeck(c, ctr, hexR, baseWallW, grid, width, height);
      });

      for (let i = 0; i < this.pathHistory.length - 1; i++) {
        const a = this.pathHistory[i], b = this.pathHistory[i + 1];
        if ((a.isOver || b.isOver) && !a.isUnder && !b.isUnder) {
          drawHexTrailSlice([a, b], false);
        }
      }
    }

    if (this.playerCell && !this.playerCell.isUnder) {
      const basePt = this.visualPlayerPos || getHexSlidCenter(this.playerCell);
      const pPt = (isSwirl && !this.visualPlayerPos) ? this.warpLiquidPoint(basePt.x, basePt.y, grid, width, height) : basePt;
      this.drawAvatar(pPt.x, pPt.y, hexR * 0.5);
    }
  }

  getAxialHexCenter(q, r, hexR, cx, cy) {
    const x = cx + hexR * 1.732 * (q + r / 2);
    const y = cy + hexR * 1.5 * r;
    return { x, y };
  }

  traceSlidingHexCellWalls(cx, cy, radius, sideIndices, flags, swirlGrid = null, width = 0, height = 0) {
    for (let k = 0; k < sideIndices.length; k++) {
      if (!flags[k]) continue;
      const i = sideIndices[k];
      const angle = (i * 60 - 30) * (Math.PI / 180);
      const nextAngle = ((i + 1) * 60 - 30) * (Math.PI / 180);
      const x1 = cx + radius * Math.cos(angle);
      const y1 = cy + radius * Math.sin(angle);
      const x2 = cx + radius * Math.cos(nextAngle);
      const y2 = cy + radius * Math.sin(nextAngle);

      if (swirlGrid) {
        this.traceWallSegment(this.ctx, x1, y1, x2, y2, swirlGrid, width, height, 4);
      } else {
        this.ctx.moveTo(x1, y1);
        this.ctx.lineTo(x2, y2);
      }
    }
  }

  traceAxialHexWalls(cx, cy, radius, cell, skipOuterLeft = false, swirlGrid = null, width = 0, height = 0) {
    const dirs = ['right', 'down-right', 'down-left', 'left', 'up-left', 'up-right'];
    for (let i = 0; i < 6; i++) {
      const dir = dirs[i];
      if (skipOuterLeft && !cell.neighbors.has(dir) && (dir === 'left' || dir === 'up-left' || dir === 'down-left')) {
        continue;
      }
      if (cell.isOver && cell.underDirs && (dir === cell.underDirs[0] || dir === cell.underDirs[1])) {
        continue;
      }
      if (cell.walls.get(dir) !== false && !this.isGrowingHeadEdge(cell, cell.neighbors.get(dir))) {
        const angle = (i * 60 - 30) * (Math.PI / 180);
        const nextAngle = ((i + 1) * 60 - 30) * (Math.PI / 180);
        const x1 = cx + radius * Math.cos(angle);
        const y1 = cy + radius * Math.sin(angle);
        const x2 = cx + radius * Math.cos(nextAngle);
        const y2 = cy + radius * Math.sin(nextAngle);

        if (swirlGrid) {
          this.traceWallSegment(this.ctx, x1, y1, x2, y2, swirlGrid, width, height, 4);
        } else {
          this.ctx.moveTo(x1, y1);
          this.ctx.lineTo(x2, y2);
        }
      }
    }
  }

  getTriLayout(grid, width, height) {
    const padding = 40;
    const numRows = grid.rows || 4;
    const colsSpan = (grid.isCustomMesh && grid.cols) ? (grid.cols * 0.5 + 0.6) : (numRows * 1.1);
    const side = Math.min((width - padding * 2) / colsSpan, (height - padding * 2) / (numRows * 0.866));
    const h = side * 0.866;
    const centerX = width / 2;
    const topY = (height - numRows * h) / 2 + (grid.isCustomMesh ? 0 : 10);
    return { side, h, centerX, topY };
  }

  getTriCellCentroid(c, side, centerX, topY) {
    if (c.isUnder && c.bridgeT1 && c.bridgeT2) {
      const p1 = this.getTriCellCentroid(c.bridgeT1, side, centerX, topY);
      const p2 = this.getTriCellCentroid(c.bridgeT2, side, centerX, topY);
      return { x: (p1.x + p2.x) * 0.5, y: (p1.y + p2.y) * 0.5 };
    }
    const h = side * 0.866;
    const y = topY + (c.row + 0.5) * h;
    if (c.customTriCols) {
      const mid = (c.customTriCols - 1) / 2;
      return { x: centerX + (c.col - mid) * side * 0.5, y };
    }
    return this.getTrueTriCentroid(c.row, c.col, side, centerX, topY);
  }

  // --- TRUE TRIANGLE POLYGON (Supports Native + Custom Tri-Mesh Tessellation) ---
  renderTrueTriangle(grid, width, height) {
    const numRows = grid.rows || 4;
    const { side, h, centerX, topY } = this.getTriLayout(grid, width, height);

    if (!grid.isCustomMesh) {
      this.ctx.beginPath();
      this.ctx.lineWidth = 6;
      this.ctx.strokeStyle = this.getPaletteColors().outer;
      this.ctx.moveTo(centerX, topY);
      this.ctx.lineTo(centerX + numRows * side * 0.5, topY + numRows * h);
      this.ctx.lineTo(centerX - numRows * side * 0.5, topY + numRows * h);
      this.ctx.closePath();
      this.ctx.stroke();
    }

    const isSliding = this.slidingEnabled && !grid.hasWeave && Boolean(grid.slidingInitialized && grid._slidingSegments && grid._slidingSegments.length > 0);
    const slideP = isSliding ? this.slideProgress : 0;
    const isSwirl = this.isPaintSwirlActive();

    const getTriSlidCenter = (c) => {
      const pt = this.getTriCellCentroid(c, side, centerX, topY);
      if (isSliding) {
        const seg = grid._cellSlideSeg ? grid._cellSlideSeg.get(c) : null;
        const list = seg ? (c.isUpright ? seg.uprights : seg.inverteds) : null;
        if (seg && seg.dir !== 0 && list && list.length > 1) {
          const spec = seg.spec;
          const m = list.length;
          const span = m * side;
          const c0Pt = this.getTriCellCentroid(list[0], side, centerX, topY);
          const rawX = pt.x + seg.dir * slideP * side * spec.ux;
          const rawY = pt.y + seg.dir * slideP * side * spec.uy;
          const rel = (rawX - c0Pt.x) * spec.ux + (rawY - c0Pt.y) * spec.uy;
          const minP = -side * 0.5;
          const wrapped = minP + ((((rel - minP) % span) + span) % span);
          const diff = wrapped - rel;
          pt.x = rawX + diff * spec.ux;
          pt.y = rawY + diff * spec.uy;
        }
      }
      return pt;
    };

    const drawTriTrailSlice = (cells, dimmed = false) => {
      if (!cells || cells.length < 2) return;
      const chunks = [];
      let wPts = [];
      let prevRaw = null;
      for (let i = 0; i < cells.length; i++) {
        const raw = getTriSlidCenter(cells[i]);
        if (isSliding && prevRaw && Math.hypot(raw.x - prevRaw.x, raw.y - prevRaw.y) > side * 2.0) {
          if (wPts.length >= 2) chunks.push(wPts);
          wPts = [];
        }
        prevRaw = raw;
        wPts.push(isSwirl ? this.warpLiquidPoint(raw.x, raw.y, grid, width, height) : raw);
      }
      if (wPts.length >= 2) chunks.push(wPts);
      if (chunks.length === 0) return;

      if (dimmed) {
        this.ctx.save();
        this.ctx.globalAlpha = 0.55;
        for (const ch of chunks) this.drawSmoothBrushTrail(ch, side * 0.3);
        this.ctx.restore();
      } else if (isSwirl || isSliding || grid.isCustomMesh || grid.hasWeave) {
        for (const ch of chunks) this.drawSmoothBrushTrail(ch, side * 0.3);
      } else {
        this.drawTriangleBrushTrail(cells, side, centerX, topY, side * 0.3);
      }
    };

    if (grid.hasWeave && this.pathHistory.length >= 2) {
      for (let i = 0; i < this.pathHistory.length - 1; i++) {
        const a = this.pathHistory[i], b = this.pathHistory[i + 1];
        if (a.isUnder || b.isUnder) drawTriTrailSlice([a, b], true);
      }
      let run = [];
      for (let i = 0; i < this.pathHistory.length; i++) {
        const c = this.pathHistory[i];
        if (c.isOver || c.isUnder) {
          if (run.length >= 2) drawTriTrailSlice(run, false);
          run = [];
        } else {
          run.push(c);
        }
      }
      if (run.length >= 2) drawTriTrailSlice(run, false);
    } else {
      drawTriTrailSlice(this.pathHistory, false);
    }

    this.ctx.save();
    if (isSliding) {
      if (grid.isCustomMesh) {
        this.ctx.beginPath();
        for (let ci = 0; ci < grid.cells.length; ci++) {
          const c = grid.cells[ci];
          const yT = topY + c.row * h, yB = yT + h;
          const mid = (c.customTriCols - 1) / 2;
          const xM = centerX + (c.col - mid) * side * 0.5;
          if (c.isUpright) {
            this.ctx.moveTo(xM, yT);
            this.ctx.lineTo(xM + side * 0.5, yB);
            this.ctx.lineTo(xM - side * 0.5, yB);
          } else {
            this.ctx.moveTo(xM - side * 0.5, yT);
            this.ctx.lineTo(xM + side * 0.5, yT);
            this.ctx.lineTo(xM, yB);
          }
          this.ctx.closePath();
        }
        this.ctx.clip();
      } else {
        this.traceMazeClipPath(grid, width, height);
        this.ctx.clip();
      }
    }

    const baseWallW = Math.max(2.6, Math.min(4.2, side * 0.11));
    const wallColor = this.getPaletteColors().wall;
    this.ctx.beginPath();

    if (isSliding) {
      // Single-owner multi-axis Triangle Sliding: every wall belongs uniquely to an upright triangle!
      for (const seg of grid._slidingSegments) {
        const spec = seg.spec;
        const m = seg.uprights.length;
        const span = Math.max(1, m) * side;
        const delta = seg.dir * slideP * side;
        const shifts = (seg.dir !== 0 && m > 1) ? [delta, delta - seg.dir * span] : [0];

        for (let ui = 0; ui < m; ui++) {
          const c = seg.uprights[ui];
          if (c.isUnder) continue;
          const r = c.row, col = c.col;
          const yTop0 = topY + r * h;
          const yBot0 = yTop0 + h;
          let xL0, xR0, xA0;
          if (c.customTriCols) {
            const mid = (c.customTriCols - 1) / 2;
            xA0 = centerX + (col - mid) * side * 0.5;
            xL0 = xA0 - side * 0.5;
            xR0 = xA0 + side * 0.5;
          } else {
            const rowLeft = centerX - (r + 1) * side * 0.5;
            xL0 = rowLeft + (col / 2) * side;
            xR0 = xL0 + side;
            xA0 = xL0 + side * 0.5;
          }

          const drawR = c.walls.get('right') !== false && (spec.seamDir !== 'right' || seg.hasSeamNeighbors) && !this.shouldHideInvisibleWall(c, c.neighbors.get('right'));
          const drawD = c.walls.get('down') !== false && (spec.seamDir !== 'down' || seg.hasSeamNeighbors) && !this.shouldHideInvisibleWall(c, c.neighbors.get('down'));
          const drawL = c.walls.get('left') !== false && (spec.seamDir !== 'left' || seg.hasSeamNeighbors) && !this.shouldHideInvisibleWall(c, c.neighbors.get('left'));

          for (let shIdx = 0; shIdx < shifts.length; shIdx++) {
            const ox = shifts[shIdx] * spec.ux;
            const oy = shifts[shIdx] * spec.uy;
            const xL = xL0 + ox, xR = xR0 + ox, xA = xA0 + ox;
            const yTop = yTop0 + oy, yBot = yBot0 + oy;
            if (drawR) this.traceWallSegment(this.ctx, xA, yTop, xR, yBot, grid, width, height, 4);
            if (drawD) this.traceWallSegment(this.ctx, xL, yBot, xR, yBot, grid, width, height, 4);
            if (drawL) this.traceWallSegment(this.ctx, xL, yBot, xA, yTop, grid, width, height, 4);
          }
        }
      }
    } else {
      grid.cells.forEach(c => {
        if (c.isUnder) return;
        const r = c.row;
        const col = c.col;
        const isUpright = c.isUpright;
        const hideDir = c.isOver ? c.bridgeHiddenDir : null;

        const yTop = topY + r * h;
        const yBot = yTop + h;
        if (isUpright) {
          let xL, xR, xA;
          if (c.customTriCols) {
            const mid = (c.customTriCols - 1) / 2;
            xA = centerX + (col - mid) * side * 0.5;
            xL = xA - side * 0.5;
            xR = xA + side * 0.5;
          } else {
            const rowLeft = centerX - (r + 1) * side * 0.5;
            const k = col / 2;
            xL = rowLeft + k * side;
            xR = xL + side;
            xA = xL + side * 0.5;
          }

          if (hideDir !== 'right' && c.walls.get('right') !== false && !this.isGrowingHeadEdge(c, c.neighbors.get('right'))) {
            this.traceWallSegment(this.ctx, xA, yTop, xR, yBot, grid, width, height, 4);
          }
          if (hideDir !== 'down' && c.walls.get('down') !== false && !this.isGrowingHeadEdge(c, c.neighbors.get('down'))) {
            this.traceWallSegment(this.ctx, xL, yBot, xR, yBot, grid, width, height, 4);
          }
          if (hideDir !== 'left' && c.walls.get('left') !== false && !this.isGrowingHeadEdge(c, c.neighbors.get('left'))) {
            this.traceWallSegment(this.ctx, xL, yBot, xA, yTop, grid, width, height, 4);
          }
        } else {
          let xTL, xTR, xBA;
          if (c.customTriCols) {
            const mid = (c.customTriCols - 1) / 2;
            xBA = centerX + (col - mid) * side * 0.5;
            xTL = xBA - side * 0.5;
            xTR = xBA + side * 0.5;
          } else {
            const rowLeft = centerX - (r + 1) * side * 0.5;
            const k = (col - 1) / 2;
            xTL = rowLeft + (k + 0.5) * side;
            xTR = xTL + side;
            xBA = xTL + side * 0.5;
          }

          if (hideDir !== 'right' && c.walls.get('right') !== false && !this.isGrowingHeadEdge(c, c.neighbors.get('right'))) {
            this.traceWallSegment(this.ctx, xTR, yTop, xBA, yBot, grid, width, height, 4);
          }
          if (hideDir !== 'up' && c.walls.get('up') !== false && !this.isGrowingHeadEdge(c, c.neighbors.get('up'))) {
            this.traceWallSegment(this.ctx, xTL, yTop, xTR, yTop, grid, width, height, 4);
          }
          if (hideDir !== 'left' && c.walls.get('left') !== false && !this.isGrowingHeadEdge(c, c.neighbors.get('left'))) {
            this.traceWallSegment(this.ctx, xTL, yTop, xBA, yBot, grid, width, height, 4);
          }
        }
      });
    }
    this.traceSlitherWallSegments(grid, width, height);
    this.strokeStyledWalls(baseWallW, wallColor);
    this.ctx.restore();

    // Re-stroke crisp outer border ON TOP of clipped sliding triangle walls
    if (isSliding) {
      const borderColor = this.getPaletteColors().outer;
      if (!grid.isCustomMesh) {
        this.ctx.beginPath();
        this.ctx.lineWidth = 6;
        this.ctx.strokeStyle = borderColor;
        this.ctx.moveTo(centerX, topY);
        this.ctx.lineTo(centerX + numRows * side * 0.5, topY + numRows * h);
        this.ctx.lineTo(centerX - numRows * side * 0.5, topY + numRows * h);
        this.ctx.closePath();
        this.ctx.stroke();
      } else {
        this.ctx.beginPath();
        for (let ci = 0; ci < grid.cells.length; ci++) {
          const c = grid.cells[ci];
          const yT = topY + c.row * h, yB = yT + h;
          const mid = (c.customTriCols - 1) / 2;
          const xM = centerX + (c.col - mid) * side * 0.5;
          if (c.isUpright) {
            if (!c.neighbors.has('right')) this.traceWallSegment(this.ctx, xM, yT, xM + side * 0.5, yB, grid, width, height, 4);
            if (!c.neighbors.has('down')) this.traceWallSegment(this.ctx, xM - side * 0.5, yB, xM + side * 0.5, yB, grid, width, height, 4);
            if (!c.neighbors.has('left')) this.traceWallSegment(this.ctx, xM - side * 0.5, yB, xM, yT, grid, width, height, 4);
          } else {
            if (!c.neighbors.has('right')) this.traceWallSegment(this.ctx, xM + side * 0.5, yT, xM, yB, grid, width, height, 4);
            if (!c.neighbors.has('up')) this.traceWallSegment(this.ctx, xM - side * 0.5, yT, xM + side * 0.5, yT, grid, width, height, 4);
            if (!c.neighbors.has('left')) this.traceWallSegment(this.ctx, xM - side * 0.5, yT, xM, yB, grid, width, height, 4);
          }
        }
        this.strokeStyledWalls(Math.max(baseWallW, 3.8), borderColor);
      }
    }

    if (grid.startCell) {
      const rawS = getTriSlidCenter(grid.startCell);
      const sPt = isSwirl ? this.warpLiquidPoint(rawS.x, rawS.y, grid, width, height) : rawS;
      this.drawMarker(sPt.x, sPt.y, side * 0.35, '🏁', 'rgba(0, 184, 148, 0.3)');
    }
    if (grid.endCell) {
      const rawE = this.visualGoalPos || getTriSlidCenter(grid.endCell);
      const ePt = (isSwirl && !this.visualGoalPos) ? this.warpLiquidPoint(rawE.x, rawE.y, grid, width, height) : rawE;
      this.drawGoalMarker(ePt.x, ePt.y, side * 0.38, 'rgba(255, 118, 117, 0.3)');
    }
    grid.cells.forEach(c => {
      if (c.hasItem) {
        const rawI = getTriSlidCenter(c);
        const iPt = isSwirl ? this.warpLiquidPoint(rawI.x, rawI.y, grid, width, height) : rawI;
        this.drawCollectibleItem(iPt.x, iPt.y, side * 0.33, c);
      }
    });

    if (this.playerCell && this.playerCell.isUnder) {
      const basePt = this.visualPlayerPos || getTriSlidCenter(this.playerCell);
      const pPt = (isSwirl && !this.visualPlayerPos) ? this.warpLiquidPoint(basePt.x, basePt.y, grid, width, height) : basePt;
      this.ctx.save();
      this.ctx.globalAlpha = 0.55;
      this.drawAvatar(pPt.x, pPt.y, side * 0.32);
      this.ctx.restore();
    }

    if (grid.hasWeave) {
      const getTriEdgePts = (cell, dirName) => {
        const r = cell.row, col = cell.col;
        const yTop = topY + r * h;
        const yBot = yTop + h;
        if (cell.isUpright) {
          let xL, xR, xA;
          if (cell.customTriCols) {
            const mid = (cell.customTriCols - 1) / 2;
            xA = centerX + (col - mid) * side * 0.5;
            xL = xA - side * 0.5;
            xR = xA + side * 0.5;
          } else {
            const rowLeft = centerX - (r + 1) * side * 0.5;
            const k = col / 2;
            xL = rowLeft + k * side;
            xR = xL + side;
            xA = xL + side * 0.5;
          }
          if (dirName === 'right') return [{ x: xA, y: yTop }, { x: xR, y: yBot }];
          if (dirName === 'down') return [{ x: xL, y: yBot }, { x: xR, y: yBot }];
          return [{ x: xL, y: yBot }, { x: xA, y: yTop }];
        } else {
          let xTL, xTR, xBA;
          if (cell.customTriCols) {
            const mid = (cell.customTriCols - 1) / 2;
            xBA = centerX + (col - mid) * side * 0.5;
            xTL = xBA - side * 0.5;
            xTR = xBA + side * 0.5;
          } else {
            const rowLeft = centerX - (r + 1) * side * 0.5;
            const k = (col - 1) / 2;
            xTL = rowLeft + (k + 0.5) * side;
            xTR = xTL + side;
            xBA = xTL + side * 0.5;
          }
          if (dirName === 'right') return [{ x: xTR, y: yTop }, { x: xBA, y: yBot }];
          if (dirName === 'up') return [{ x: xTL, y: yTop }, { x: xTR, y: yTop }];
          return [{ x: xTL, y: yTop }, { x: xBA, y: yBot }];
        }
      };

      grid.cells.forEach(c => {
        if (!c.isTriBridgePrimary || !c.bridgePartner || !c.bridgeHiddenDir || !c.bridgePartner.bridgeHiddenDir) return;
        const edge1 = getTriEdgePts(c, c.bridgeHiddenDir);
        const edge2 = getTriEdgePts(c.bridgePartner, c.bridgePartner.bridgeHiddenDir);
        this.drawTriRhombusBridgeDeck(edge1, edge2, baseWallW, grid, width, height);
      });

      for (let i = 0; i < this.pathHistory.length - 1; i++) {
        const a = this.pathHistory[i], b = this.pathHistory[i + 1];
        if ((a.isOver || b.isOver) && !a.isUnder && !b.isUnder) {
          drawTriTrailSlice([a, b], false);
        }
      }
    }

    if (this.playerCell && !this.playerCell.isUnder) {
      const basePt = this.visualPlayerPos || getTriSlidCenter(this.playerCell);
      const pPt = (isSwirl && !this.visualPlayerPos) ? this.warpLiquidPoint(basePt.x, basePt.y, grid, width, height) : basePt;
      this.drawAvatar(pPt.x, pPt.y, side * 0.35);
    }
  }

  // Exact Triangle Cell Corridor Centroid
  getTrueTriCentroid(row, col, side, centerX, topY) {
    const h = side * 0.866;
    const y = topY + (row + 0.5) * h;
    const x = centerX + (col - row) * side * 0.5;
    return { x, y };
  }

  getStarRadius(angle, outerR) {
    const innerR = outerR * 0.58;
    const alpha = Math.PI / 5; // 36 degrees
    const sectorAngle = (2 * Math.PI) / 5; // 72 degrees

    const normAngle = (angle % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
    const shiftedAngle = (normAngle + Math.PI / 2) % (2 * Math.PI);
    const localAngle = shiftedAngle % sectorAngle;
    const phi = localAngle <= alpha ? localAngle : sectorAngle - localAngle;

    const numerator = outerR * innerR * Math.sin(alpha);
    const denominator = innerR * Math.sin(alpha - phi) + outerR * Math.sin(phi);
    if (denominator === 0) return outerR;
    return numerator / denominator;
  }

  getStarAngleOffset() {
    // Starts at Valley 4 (-126 deg) so Ring 1's 5 sectors and Ring 2-6's middle sectors
    // sit symmetrically centered on all 5 star tips with zero needle-splitting tip walls.
    return -Math.PI / 2 - Math.PI / 5;
  }

  getStarContourAngles(startAngle, endAngle) {
    // Include any exact star tip or valley vertex (-pi/2 + k*pi/5) strictly between start & end
    const step = Math.PI / 5;
    const base = -Math.PI / 2;
    const dir = endAngle >= startAngle ? 1 : -1;
    const lo = Math.min(startAngle, endAngle);
    const hi = Math.max(startAngle, endAngle);
    const eps = 1e-6;
    const kStart = Math.ceil((lo - base + eps) / step);
    const kEnd = Math.floor((hi - base - eps) / step);

    const midAngles = [];
    for (let k = kStart; k <= kEnd; k++) {
      midAngles.push(base + k * step);
    }
    if (dir < 0) midAngles.reverse();
    return [startAngle, ...midAngles, endAngle];
  }

  getStarCoords(c, cx, cy, totalRings, outerR, driftP = 0) {
    if (!c || c.row === 0) return { x: cx, y: cy };
    const numS = c.numSectors || 1;
    const angle = ((c.col + 0.5 + driftP) / numS) * 2 * Math.PI + this.getStarAngleOffset();
    const starR = this.getStarRadius(angle, outerR);
    const r = ((c.row + 0.5) / totalRings) * starR;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle)
    };
  }

  isPolarMesh(mType) {
    return mType === 'polar_circle' || mType === 'polar_star' || mType === 'polar_hex';
  }

  getPolarAspectX(grid) {
    return (grid && grid.meshType === 'polar_hex' && grid.polarAspectX) ? grid.polarAspectX : 1.0;
  }

  getPolarAngleOffset(grid) {
    if (!grid) return -Math.PI / 2;
    if (grid.meshType === 'polar_star') return this.getStarAngleOffset();
    if (grid.meshType === 'polar_hex') {
      return (typeof grid.polarAngleOffset === 'number') ? grid.polarAngleOffset : -Math.PI / 2;
    }
    return -Math.PI / 2;
  }

  getPolarGeometry(grid, width, height) {
    const aspectX = this.getPolarAspectX(grid);
    if (grid && grid.meshType === 'polar_hex' && grid.polarSides === 3) {
      // Pointy-top equilateral triangle: vertices at -90 deg (top), +30 deg, +150 deg (flat base)
      const outerR = Math.max(40, Math.min((width - 72) / 1.7320508, (height - 72) / 1.5));
      return { cx: width / 2, cy: height / 2 + outerR * 0.25, outerR, aspectX: 1.0 };
    }
    const maxW = (width / 2 - 36) / aspectX;
    const maxH = height / 2 - 36;
    const outerR = Math.max(40, Math.min(maxW, maxH));
    return { cx: width / 2, cy: height / 2, outerR, aspectX };
  }

  getPolyRadius(angle, outerR, sides = 6, angleOffset = -Math.PI / 2) {
    const sectorA = (2 * Math.PI) / sides;
    const halfA = sectorA * 0.5;
    const local = (((angle - angleOffset) % sectorA) + sectorA) % sectorA;
    const denom = Math.cos(local - halfA);
    if (Math.abs(denom) < 1e-6) return outerR;
    return (outerR * Math.cos(halfA)) / denom;
  }

  getPolarRadius(grid, angle, outerR) {
    if (!grid) return outerR;
    if (grid.meshType === 'polar_star') return this.getStarRadius(angle, outerR);
    if (grid.meshType === 'polar_hex') {
      return this.getPolyRadius(angle, outerR, grid.polarSides || 6, this.getPolarAngleOffset(grid));
    }
    return outerR;
  }

  getPolarPoint(grid, rFrac, angle, cx, cy, outerR) {
    const rad = rFrac * this.getPolarRadius(grid, angle, outerR);
    const aspectX = this.getPolarAspectX(grid);
    return {
      x: cx + rad * Math.cos(angle) * aspectX,
      y: cy + rad * Math.sin(angle)
    };
  }

  getPolarContourAngles(grid, startAngle, endAngle) {
    if (grid && grid.meshType === 'polar_star') {
      return this.getStarContourAngles(startAngle, endAngle);
    }
    if (grid && grid.meshType === 'polar_hex') {
      const sides = grid.polarSides || 6;
      const step = (2 * Math.PI) / sides;
      const base = this.getPolarAngleOffset(grid);
      const dir = endAngle >= startAngle ? 1 : -1;
      const lo = Math.min(startAngle, endAngle);
      const hi = Math.max(startAngle, endAngle);
      const eps = 1e-6;
      const kStart = Math.ceil((lo - base + eps) / step);
      const kEnd = Math.floor((hi - base - eps) / step);
      const midAngles = [];
      for (let k = kStart; k <= kEnd; k++) {
        midAngles.push(base + k * step);
      }
      if (dir < 0) midAngles.reverse();
      return [startAngle, ...midAngles, endAngle];
    }
    // Smooth circular arc sampling
    const steps = Math.max(4, Math.ceil(Math.abs(endAngle - startAngle) / (Math.PI / 18)));
    const arr = [];
    for (let i = 0; i <= steps; i++) {
      arr.push(startAngle + (i / steps) * (endAngle - startAngle));
    }
    return arr;
  }

  drawPolyBoundary(cx, cy, outerR, sides = 6, angleOffset = -Math.PI / 2, aspectX = 1.0) {
    for (let i = 0; i < sides; i++) {
      const angle = angleOffset + (i * 2 * Math.PI) / sides;
      const x = cx + outerR * Math.cos(angle) * aspectX;
      const y = cy + outerR * Math.sin(angle);
      if (i === 0) this.ctx.moveTo(x, y);
      else this.ctx.lineTo(x, y);
    }
    this.ctx.closePath();
  }

  getPolarPolyCoords(c, grid, cx, cy, totalRings, outerR, driftP = 0) {
    if (!c || c.row === 0) return { x: cx, y: cy };
    const numS = c.numSectors || 1;
    const angle = ((c.col + 0.5 + driftP) / numS) * 2 * Math.PI + this.getPolarAngleOffset(grid);
    return this.getPolarPoint(grid, (c.row + 0.5) / totalRings, angle, cx, cy, outerR);
  }

  drawPolarTrail(pathHistory, grid, centerX, centerY, outerR, slideP = 0, alternating = false) {
    if (!pathHistory || pathHistory.length < 2) return;

    const totalRings = grid.rings || 4;
    const isStar = grid.meshType === 'polar_star';
    const isPoly = grid.meshType === 'polar_hex';
    const angleOffset = this.getPolarAngleOffset(grid);

    const getCellAngle = (c) => {
      if (c.row === 0) return -Math.PI / 2;
      const numS = c.numSectors || 1;
      const dir = alternating ? grid.getSlidingLaneDir(c) : 1;
      return ((c.col + 0.5 + dir * slideP) / numS) * 2 * Math.PI + angleOffset;
    };

    const getCellRadiusRatio = (c) => {
      if (c.row === 0) return 0;
      return (c.row + 0.5) / totalRings;
    };

    const isSwirl = this.isPaintSwirlActive();
    const canvasW = this.canvas ? this.canvas.clientWidth : centerX * 2;
    const canvasH = this.canvas ? this.canvas.clientHeight : centerY * 2;

    const getPointAt = (rRatio, angle) => {
      const raw = this.getPolarPoint(grid, rRatio, angle, centerX, centerY, outerR);
      return isSwirl ? this.warpLiquidPoint(raw.x, raw.y, grid, canvasW, canvasH) : raw;
    };

    const traceArcSegment = (ctx, rRatio, aStart, aEnd) => {
      let dAngle = aEnd - aStart;
      while (dAngle > Math.PI) dAngle -= 2 * Math.PI;
      while (dAngle < -Math.PI) dAngle += 2 * Math.PI;
      if (Math.abs(dAngle) < 1e-4) return;

      const verts = this.getPolarContourAngles(grid, aStart, aStart + dAngle);
      for (let k = 1; k < verts.length; k++) {
        const pt = getPointAt(rRatio, verts[k]);
        ctx.lineTo(pt.x, pt.y);
      }
    };

    const tracePath = (ctx) => {
      ctx.beginPath();
      const startPt = getPointAt(getCellRadiusRatio(pathHistory[0]), getCellAngle(pathHistory[0]));
      ctx.moveTo(startPt.x, startPt.y);

      for (let i = 0; i < pathHistory.length - 1; i++) {
        const cCurr = pathHistory[i];
        const cNext = pathHistory[i + 1];

        const r1 = getCellRadiusRatio(cCurr);
        const r2 = getCellRadiusRatio(cNext);
        const a1 = getCellAngle(cCurr);
        const a2 = getCellAngle(cNext);

        if (cCurr.row === cNext.row && cCurr.row > 0) {
          traceArcSegment(ctx, r1, a1, a2);
        } else if (cCurr.row === 0 || cNext.row === 0) {
          const pt2 = getPointAt(r2, a2);
          ctx.lineTo(pt2.x, pt2.y);
        } else {
          // Route radially through the narrower sector's angle so transitions across
          // sector-doubling/tripling boundaries pass dead-center through the doorway.
          const doorAngle = (cNext.numSectors >= cCurr.numSectors) ? a2 : a1;
          const borderRatio = Math.max(cCurr.row, cNext.row) / totalRings;
          if (cNext.numSectors > cCurr.numSectors) {
            traceArcSegment(ctx, r1, a1, doorAngle);
          }
          const doorPt = getPointAt(borderRatio, doorAngle);
          ctx.lineTo(doorPt.x, doorPt.y);
          if (cNext.numSectors < cCurr.numSectors) {
            const pEndRing = getPointAt(r2, doorAngle);
            ctx.lineTo(pEndRing.x, pEndRing.y);
            traceArcSegment(ctx, r2, doorAngle, a2);
          } else {
            const pt2 = getPointAt(r2, a2);
            ctx.lineTo(pt2.x, pt2.y);
          }
        }
      }
    };

    const effectiveRingStep = isStar
      ? (outerR * 0.58) / totalRings
      : (isPoly ? (outerR * Math.cos(Math.PI / (grid.polarSides || 6))) / totalRings : outerR / totalRings);
    const brushWidth = Math.max(3.5, Math.min(14, effectiveRingStep * 0.42));

    const pal = this.getPaletteColors();
    // Pass 1: Soft Translucent Outer Glow
    this.ctx.lineWidth = brushWidth * 1.3;
    this.ctx.strokeStyle = pal.glow;
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
    tracePath(this.ctx);
    this.ctx.stroke();

    // Pass 2: Solid Core
    this.ctx.lineWidth = brushWidth;
    this.ctx.strokeStyle = pal.trail;
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
    tracePath(this.ctx);
    this.ctx.stroke();
  }

  // --- CONCENTRIC RADIAL POLYGON RENDERER (Logo-Style Radial Hexagon + Concentric Square/Rect/Triangle!) ---
  renderPolarPoly(grid, width, height) {
    const { cx: centerX, cy: centerY, outerR, aspectX } = this.getPolarGeometry(grid, width, height);
    const totalRings = grid.rings || 4;
    const sides = grid.polarSides || 6;
    const angleOffset = this.getPolarAngleOffset(grid);
    const inRadiusStep = (outerR * Math.cos(Math.PI / sides)) / totalRings;

    // Outer Concentric Polygon Frame
    this.ctx.beginPath();
    this.ctx.lineWidth = Math.max(3.5, Math.min(6, inRadiusStep * 0.28));
    this.ctx.strokeStyle = this.getPaletteColors().outer;
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
    this.drawPolyBoundary(centerX, centerY, outerR, sides, angleOffset, aspectX);
    this.ctx.stroke();

    const isSliding = this.slidingEnabled && !grid.hasWeave;
    const slideP = isSliding ? this.slideProgress : 0;
    const isSwirl = this.isPaintSwirlActive();
    const getRingSlide = (c) => (!isSliding || !c || c.row === 0) ? 0 : (grid.getSlidingLaneDir(c) * slideP);

    const drawPolyTrailSlice = (cells, dimmed = false) => {
      if (!cells || cells.length < 2) return;
      if (dimmed) {
        this.ctx.save();
        this.ctx.globalAlpha = 0.55;
        this.drawPolarTrail(cells, grid, centerX, centerY, outerR, slideP, true);
        this.ctx.restore();
      } else {
        this.drawPolarTrail(cells, grid, centerX, centerY, outerR, slideP, true);
      }
    };

    if (grid.hasWeave && this.pathHistory.length >= 2) {
      for (let i = 0; i < this.pathHistory.length - 1; i++) {
        const a = this.pathHistory[i], b = this.pathHistory[i + 1];
        if (a.isUnder || b.isUnder) drawPolyTrailSlice([a, b], true);
      }
      let run = [];
      for (let i = 0; i < this.pathHistory.length; i++) {
        const c = this.pathHistory[i];
        if (c.isOver || c.isUnder) {
          if (run.length >= 2) drawPolyTrailSlice(run, false);
          run = [];
        } else {
          run.push(c);
        }
      }
      if (run.length >= 2) drawPolyTrailSlice(run, false);
    } else {
      drawPolyTrailSlice(this.pathHistory, false);
    }

    const polyWallW = Math.max(1.8, Math.min(3.5, inRadiusStep * 0.16));
    this.ctx.beginPath();

    grid.cells.forEach(c => {
      if (c.row === 0 || c.isUnder) return;

      const r = c.row;
      const s = c.col;
      const numS = c.numSectors || 1;
      const rSlide = getRingSlide(c);
      const startAngle = ((s + rSlide) / numS) * 2 * Math.PI + angleOffset;
      const endAngle = ((s + 1 + rSlide) / numS) * 2 * Math.PI + angleOffset;

      if (!(c.isOver && c.overAxis === 'ring') && c.walls.get('in') !== false && !this.isGrowingHeadEdge(c, c.neighbors.get('in'))) {
        const verts = this.getPolarContourAngles(grid, startAngle, endAngle);
        for (let i = 0; i < verts.length - 1; i++) {
          const p0 = this.getPolarPoint(grid, r / totalRings, verts[i], centerX, centerY, outerR);
          const p1 = this.getPolarPoint(grid, r / totalRings, verts[i + 1], centerX, centerY, outerR);
          this.traceWallSegment(this.ctx, p0.x, p0.y, p1.x, p1.y, grid, width, height, 4);
        }
      }

      if (!(c.isOver && c.overAxis === 'radial') && c.walls.get('cw') !== false && !this.isGrowingHeadEdge(c, c.neighbors.get('cw'))) {
        const pIn = this.getPolarPoint(grid, r / totalRings, endAngle, centerX, centerY, outerR);
        const pOut = this.getPolarPoint(grid, (r + 1) / totalRings, endAngle, centerX, centerY, outerR);
        this.traceWallSegment(this.ctx, pIn.x, pIn.y, pOut.x, pOut.y, grid, width, height, 4);
      }
    });

    this.traceSlitherWallSegments(grid, width, height);
    this.strokeStyledWalls(polyWallW, this.getPaletteColors().wall);

    const markerR = Math.max(5.5, Math.min(18, inRadiusStep * 0.42));
    const avatarR = Math.max(6.5, Math.min(20, inRadiusStep * 0.46));

    if (grid.startCell) {
      const rawS = this.getPolarPolyCoords(grid.startCell, grid, centerX, centerY, totalRings, outerR, getRingSlide(grid.startCell));
      const sPt = isSwirl ? this.warpLiquidPoint(rawS.x, rawS.y, grid, width, height) : rawS;
      this.drawMarker(sPt.x, sPt.y, markerR, '🏁', 'rgba(0, 184, 148, 0.3)');
    }
    if (grid.endCell) {
      const rawE = this.visualGoalPos || this.getPolarPolyCoords(grid.endCell, grid, centerX, centerY, totalRings, outerR, getRingSlide(grid.endCell));
      const ePt = (isSwirl && !this.visualGoalPos) ? this.warpLiquidPoint(rawE.x, rawE.y, grid, width, height) : rawE;
      this.drawGoalMarker(ePt.x, ePt.y, markerR, 'rgba(255, 234, 167, 0.4)');
    }
    grid.cells.forEach(c => {
      if (c.hasItem) {
        const rawI = this.getPolarPolyCoords(c, grid, centerX, centerY, totalRings, outerR, getRingSlide(c));
        const iPt = isSwirl ? this.warpLiquidPoint(rawI.x, rawI.y, grid, width, height) : rawI;
        this.drawCollectibleItem(iPt.x, iPt.y, markerR * 0.92, c);
      }
    });

    if (this.playerCell && this.playerCell.isUnder) {
      const rawP = this.visualPlayerPos || this.getPolarPolyCoords(this.playerCell, grid, centerX, centerY, totalRings, outerR, getRingSlide(this.playerCell));
      const pPt = (isSwirl && !this.visualPlayerPos) ? this.warpLiquidPoint(rawP.x, rawP.y, grid, width, height) : rawP;
      this.ctx.save();
      this.ctx.globalAlpha = 0.55;
      this.drawAvatar(pPt.x, pPt.y, avatarR * 0.9);
      this.ctx.restore();
    }

    if (grid.hasWeave) {
      grid.cells.forEach(c => {
        if (!c.isOver) return;
        this.drawPolarBridgeDeck(c, grid, centerX, centerY, outerR, totalRings, false, polyWallW, width, height);
      });
      for (let i = 0; i < this.pathHistory.length - 1; i++) {
        const a = this.pathHistory[i], b = this.pathHistory[i + 1];
        if ((a.isOver || b.isOver) && !a.isUnder && !b.isUnder) {
          drawPolyTrailSlice([a, b], false);
        }
      }
    }

    if (this.playerCell && !this.playerCell.isUnder) {
      const rawP = this.visualPlayerPos || this.getPolarPolyCoords(this.playerCell, grid, centerX, centerY, totalRings, outerR, getRingSlide(this.playerCell));
      const pPt = (isSwirl && !this.visualPlayerPos) ? this.warpLiquidPoint(rawP.x, rawP.y, grid, width, height) : rawP;
      this.drawAvatar(pPt.x, pPt.y, avatarR);
    }
  }

  // --- 5-POINT STAR CONCENTRIC POLAR RENDERER ---
  renderStarTriangular(grid, width, height) {
    const centerX = width / 2;
    const centerY = height / 2;
    const outerR = Math.min(width, height) / 2 - 36;
    const totalRings = grid.rings || 4;
    const angleOffset = this.getStarAngleOffset();
    const valleyRingStep = (outerR * 0.58) / totalRings;

    this.ctx.beginPath();
    this.ctx.lineWidth = Math.max(3.5, Math.min(6, valleyRingStep * 0.28));
    this.ctx.strokeStyle = this.getPaletteColors().outer;
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
    this.drawStarBoundary(centerX, centerY, outerR, 5);
    this.ctx.stroke();

    const isSliding = this.slidingEnabled && !grid.hasWeave;
    const slideP = isSliding ? this.slideProgress : 0;
    const isSwirl = this.isPaintSwirlActive();
    const getRingSlide = (c) => (!isSliding || !c || c.row === 0) ? 0 : (grid.getSlidingLaneDir(c) * slideP);

    const drawStarTrailSlice = (cells, dimmed = false) => {
      if (!cells || cells.length < 2) return;
      if (dimmed) {
        this.ctx.save();
        this.ctx.globalAlpha = 0.55;
        this.drawPolarTrail(cells, grid, centerX, centerY, outerR, slideP, true);
        this.ctx.restore();
      } else {
        this.drawPolarTrail(cells, grid, centerX, centerY, outerR, slideP, true);
      }
    };

    if (grid.hasWeave && this.pathHistory.length >= 2) {
      for (let i = 0; i < this.pathHistory.length - 1; i++) {
        const a = this.pathHistory[i], b = this.pathHistory[i + 1];
        if (a.isUnder || b.isUnder) drawStarTrailSlice([a, b], true);
      }
      let run = [];
      for (let i = 0; i < this.pathHistory.length; i++) {
        const c = this.pathHistory[i];
        if (c.isOver || c.isUnder) {
          if (run.length >= 2) drawStarTrailSlice(run, false);
          run = [];
        } else {
          run.push(c);
        }
      }
      if (run.length >= 2) drawStarTrailSlice(run, false);
    } else {
      drawStarTrailSlice(this.pathHistory, false);
    }

    this.ctx.lineWidth = Math.max(1.5, Math.min(3.5, valleyRingStep * 0.16));
    this.ctx.strokeStyle = this.theme === 'space' ? '#81ecec' : '#6c5ce7';
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';

    this.ctx.beginPath();
    grid.cells.forEach(c => {
      if (c.row === 0 || c.isUnder) return;

      const r = c.row;
      const s = c.col;
      const numS = c.numSectors || 1;
      const rSlide = getRingSlide(c);
      const startAngle = ((s + rSlide) / numS) * 2 * Math.PI + angleOffset;
      const endAngle = ((s + 1 + rSlide) / numS) * 2 * Math.PI + angleOffset;

      const starREnd = this.getStarRadius(endAngle, outerR);
      const rInnerEnd = (r / totalRings) * starREnd;
      const rOuterEnd = ((r + 1) / totalRings) * starREnd;

      if (!(c.isOver && c.overAxis === 'ring') && c.walls.get('in') !== false && !this.isGrowingHeadEdge(c, c.neighbors.get('in'))) {
        const verts = this.getStarContourAngles(startAngle, endAngle);
        for (let i = 0; i < verts.length; i++) {
          const a = verts[i];
          const rad = (r / totalRings) * this.getStarRadius(a, outerR);
          const rawX = centerX + rad * Math.cos(a);
          const rawY = centerY + rad * Math.sin(a);
          const pt = isSwirl ? this.warpLiquidPoint(rawX, rawY, grid, width, height) : { x: rawX, y: rawY };
          if (i === 0) this.ctx.moveTo(pt.x, pt.y);
          else this.ctx.lineTo(pt.x, pt.y);
        }
      }

      if (!(c.isOver && c.overAxis === 'radial') && c.walls.get('cw') !== false && !this.isGrowingHeadEdge(c, c.neighbors.get('cw'))) {
        this.traceWallSegment(
          this.ctx,
          centerX + rInnerEnd * Math.cos(endAngle),
          centerY + rInnerEnd * Math.sin(endAngle),
          centerX + rOuterEnd * Math.cos(endAngle),
          centerY + rOuterEnd * Math.sin(endAngle),
          grid,
          width,
          height,
          4
        );
      }
    });
    const starWallW = Math.max(1.8, Math.min(3.5, valleyRingStep * 0.16));
    this.traceSlitherWallSegments(grid, width, height);
    this.strokeStyledWalls(starWallW, this.getPaletteColors().wall);

    const markerR = Math.max(5.5, Math.min(18, valleyRingStep * 0.44));
    const avatarR = Math.max(6.5, Math.min(20, valleyRingStep * 0.48));

    if (grid.startCell) {
      const rawS = this.getStarCoords(grid.startCell, centerX, centerY, totalRings, outerR, getRingSlide(grid.startCell));
      const sPt = isSwirl ? this.warpLiquidPoint(rawS.x, rawS.y, grid, width, height) : rawS;
      this.drawMarker(sPt.x, sPt.y, markerR, '🏁', 'rgba(0, 184, 148, 0.3)');
    }
    if (grid.endCell) {
      const rawE = this.visualGoalPos || this.getStarCoords(grid.endCell, centerX, centerY, totalRings, outerR, getRingSlide(grid.endCell));
      const ePt = (isSwirl && !this.visualGoalPos) ? this.warpLiquidPoint(rawE.x, rawE.y, grid, width, height) : rawE;
      this.drawGoalMarker(ePt.x, ePt.y, markerR, 'rgba(255, 234, 167, 0.4)');
    }
    grid.cells.forEach(c => {
      if (c.hasItem) {
        const rawI = this.getStarCoords(c, centerX, centerY, totalRings, outerR, getRingSlide(c));
        const iPt = isSwirl ? this.warpLiquidPoint(rawI.x, rawI.y, grid, width, height) : rawI;
        this.drawCollectibleItem(iPt.x, iPt.y, markerR * 0.92, c);
      }
    });

    if (this.playerCell && this.playerCell.isUnder) {
      const rawP = this.visualPlayerPos || this.getStarCoords(this.playerCell, centerX, centerY, totalRings, outerR, getRingSlide(this.playerCell));
      const pPt = (isSwirl && !this.visualPlayerPos) ? this.warpLiquidPoint(rawP.x, rawP.y, grid, width, height) : rawP;
      this.ctx.save();
      this.ctx.globalAlpha = 0.55;
      this.drawAvatar(pPt.x, pPt.y, avatarR * 0.9);
      this.ctx.restore();
    }

    if (grid.hasWeave) {
      grid.cells.forEach(c => {
        if (!c.isOver) return;
        this.drawPolarBridgeDeck(c, grid, centerX, centerY, outerR, totalRings, true, starWallW, width, height);
      });
      for (let i = 0; i < this.pathHistory.length - 1; i++) {
        const a = this.pathHistory[i], b = this.pathHistory[i + 1];
        if ((a.isOver || b.isOver) && !a.isUnder && !b.isUnder) {
          drawStarTrailSlice([a, b], false);
        }
      }
    }

    if (this.playerCell && !this.playerCell.isUnder) {
      const rawP = this.visualPlayerPos || this.getStarCoords(this.playerCell, centerX, centerY, totalRings, outerR, getRingSlide(this.playerCell));
      const pPt = (isSwirl && !this.visualPlayerPos) ? this.warpLiquidPoint(rawP.x, rawP.y, grid, width, height) : rawP;
      this.drawAvatar(pPt.x, pPt.y, avatarR);
    }
  }

  // --- CIRCULAR POLAR ---
  renderCircular(grid, width, height) {
    const centerX = width / 2;
    const centerY = height / 2;
    const maxRadius = Math.min(width, height) / 2 - 36;
    const totalRings = grid.rings || 4;
    const ringSpacing = maxRadius / totalRings;

    this.ctx.beginPath();
    this.ctx.lineWidth = 6;
    this.ctx.strokeStyle = this.getPaletteColors().outer;
    this.ctx.arc(centerX, centerY, maxRadius, 0, Math.PI * 2);
    this.ctx.stroke();

    const isSliding = this.slidingEnabled && !grid.hasWeave;
    const slideP = isSliding ? this.slideProgress : 0;
    const isSwirl = this.isPaintSwirlActive();
    const getRingSlide = (c) => (!isSliding || !c || c.row === 0) ? 0 : (grid.getSlidingLaneDir(c) * slideP);

    const drawCircTrailSlice = (cells, dimmed = false) => {
      if (!cells || cells.length < 2) return;
      if (dimmed) {
        this.ctx.save();
        this.ctx.globalAlpha = 0.55;
        this.drawPolarTrail(cells, grid, centerX, centerY, maxRadius, slideP, true);
        this.ctx.restore();
      } else {
        this.drawPolarTrail(cells, grid, centerX, centerY, maxRadius, slideP, true);
      }
    };

    if (grid.hasWeave && this.pathHistory.length >= 2) {
      for (let i = 0; i < this.pathHistory.length - 1; i++) {
        const a = this.pathHistory[i], b = this.pathHistory[i + 1];
        if (a.isUnder || b.isUnder) drawCircTrailSlice([a, b], true);
      }
      let run = [];
      for (let i = 0; i < this.pathHistory.length; i++) {
        const c = this.pathHistory[i];
        if (c.isOver || c.isUnder) {
          if (run.length >= 2) drawCircTrailSlice(run, false);
          run = [];
        } else {
          run.push(c);
        }
      }
      if (run.length >= 2) drawCircTrailSlice(run, false);
    } else {
      drawCircTrailSlice(this.pathHistory, false);
    }

    const circWallW = isSwirl ? 3.5 : 3;
    const circWallColor = this.getPaletteColors().wall;
    this.ctx.beginPath();

    grid.cells.forEach(c => {
      if (c.row === 0 || c.isUnder) return;

      const r = c.row;
      const s = c.col;
      const numS = c.numSectors || 1;
      const rInner = r * ringSpacing;
      const rOuter = (r + 1) * ringSpacing;
      const rSlide = getRingSlide(c);
      const startAngle = ((s + rSlide) / numS) * 2 * Math.PI - Math.PI / 2;
      const endAngle = ((s + 1 + rSlide) / numS) * 2 * Math.PI - Math.PI / 2;

      if (!(c.isOver && c.overAxis === 'ring') && c.walls.get('in') !== false && !this.isGrowingHeadEdge(c, c.neighbors.get('in'))) {
        const arcSteps = isSwirl ? 6 : 10;
        for (let k = 0; k <= arcSteps; k++) {
          const a = startAngle + (k / arcSteps) * (endAngle - startAngle);
          const rx = centerX + rInner * Math.cos(a);
          const ry = centerY + rInner * Math.sin(a);
          const pt = isSwirl ? this.warpLiquidPoint(rx, ry, grid, width, height) : { x: rx, y: ry };
          if (k === 0) this.ctx.moveTo(pt.x, pt.y);
          else this.ctx.lineTo(pt.x, pt.y);
        }
      }

      if (!(c.isOver && c.overAxis === 'radial') && c.walls.get('cw') !== false && !this.isGrowingHeadEdge(c, c.neighbors.get('cw'))) {
        this.traceWallSegment(
          this.ctx,
          centerX + rInner * Math.cos(endAngle),
          centerY + rInner * Math.sin(endAngle),
          centerX + rOuter * Math.cos(endAngle),
          centerY + rOuter * Math.sin(endAngle),
          grid,
          width,
          height,
          4
        );
      }
    });
    this.traceSlitherWallSegments(grid, width, height);
    this.strokeStyledWalls(circWallW, circWallColor);

    if (grid.startCell) {
      const rawS = this.getPolarCoords(grid.startCell, centerX, centerY, ringSpacing, getRingSlide(grid.startCell));
      const sPt = isSwirl ? this.warpLiquidPoint(rawS.x, rawS.y, grid, width, height) : rawS;
      this.drawMarker(sPt.x, sPt.y, ringSpacing * 0.4, '🏁', 'rgba(0, 184, 148, 0.3)');
    }
    if (grid.endCell) {
      const rawE = this.visualGoalPos || this.getPolarCoords(grid.endCell, centerX, centerY, ringSpacing, getRingSlide(grid.endCell));
      const ePt = (isSwirl && !this.visualGoalPos) ? this.warpLiquidPoint(rawE.x, rawE.y, grid, width, height) : rawE;
      this.drawGoalMarker(ePt.x, ePt.y, ringSpacing * 0.4, 'rgba(255, 234, 167, 0.4)');
    }
    grid.cells.forEach(c => {
      if (c.hasItem) {
        const rawI = this.getPolarCoords(c, centerX, centerY, ringSpacing, getRingSlide(c));
        const iPt = isSwirl ? this.warpLiquidPoint(rawI.x, rawI.y, grid, width, height) : rawI;
        this.drawCollectibleItem(iPt.x, iPt.y, ringSpacing * 0.36, c);
      }
    });

    if (this.playerCell && this.playerCell.isUnder) {
      const rawP = this.visualPlayerPos || this.getPolarCoords(this.playerCell, centerX, centerY, ringSpacing, getRingSlide(this.playerCell));
      const pPt = (isSwirl && !this.visualPlayerPos) ? this.warpLiquidPoint(rawP.x, rawP.y, grid, width, height) : rawP;
      this.ctx.save();
      this.ctx.globalAlpha = 0.55;
      this.drawAvatar(pPt.x, pPt.y, ringSpacing * 0.40);
      this.ctx.restore();
    }

    if (grid.hasWeave) {
      grid.cells.forEach(c => {
        if (!c.isOver) return;
        this.drawPolarBridgeDeck(c, grid, centerX, centerY, maxRadius, totalRings, false, circWallW, width, height);
      });
      for (let i = 0; i < this.pathHistory.length - 1; i++) {
        const a = this.pathHistory[i], b = this.pathHistory[i + 1];
        if ((a.isOver || b.isOver) && !a.isUnder && !b.isUnder) {
          drawCircTrailSlice([a, b], false);
        }
      }
    }

    if (this.playerCell && !this.playerCell.isUnder) {
      const rawP = this.visualPlayerPos || this.getPolarCoords(this.playerCell, centerX, centerY, ringSpacing, getRingSlide(this.playerCell));
      const pPt = (isSwirl && !this.visualPlayerPos) ? this.warpLiquidPoint(rawP.x, rawP.y, grid, width, height) : rawP;
      this.drawAvatar(pPt.x, pPt.y, ringSpacing * 0.45);
    }
  }

  drawStarBoundary(cx, cy, outerR, points = 5) {
    const innerR = outerR * 0.58;
    for (let i = 0; i < points * 2; i++) {
      const r = (i % 2 === 0) ? outerR : innerR;
      const angle = (i * Math.PI) / points - Math.PI / 2;
      const x = cx + r * Math.cos(angle);
      const y = cy + r * Math.sin(angle);
      if (i === 0) this.ctx.moveTo(x, y);
      else this.ctx.lineTo(x, y);
    }
    this.ctx.closePath();
  }

  getPolarCoords(c, cx, cy, ringSpacing, driftP = 0) {
    if (c.row === 0) return { x: cx, y: cy };
    const r = (c.row + 0.5) * ringSpacing;
    const numS = c.numSectors || 1;
    const angle = ((c.col + 0.5 + driftP) / numS) * 2 * Math.PI - Math.PI / 2;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle)
    };
  }

  getCellScreenPos(c, grid) {
    if (!c || !grid || !this.canvas) return { x: 0, y: 0 };
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    const mType = grid.meshType || (grid.shape === 'circle' ? 'polar_circle' : (grid.shape === 'star' ? 'polar_star' : (grid.shape === 'hexagon' ? 'hexagon' : (grid.shape === 'triangle' ? 'triangle' : 'square'))));
    const isSliding = this.slidingEnabled && !grid.hasWeave && Boolean(grid.slidingInitialized);
    const slideP = isSliding ? this.slideProgress : 0;
    const dir = isSliding ? grid.getSlidingLaneDir(c) : 0;
    let pt;

    if (mType === 'hexagon') {
      const { hexR, centerX, centerY } = this.getHexLayout(grid, width, height);
      pt = this.getAxialHexCenter(c.q, c.r, hexR, centerX, centerY);
      if (isSliding) {
        const hexStepX = hexR * 1.7320508;
        const seg = grid._cellSlideSeg ? grid._cellSlideSeg.get(c) : null;
        if (seg && seg.dir !== 0 && seg.cells.length > 1) {
          const spec = seg.spec;
          const p0 = this.getAxialHexCenter(seg.cells[0].q, seg.cells[0].r, hexR, centerX, centerY);
          const span = seg.cells.length * hexStepX;
          const rawX = pt.x + seg.dir * slideP * hexStepX * spec.ux;
          const rawY = pt.y + seg.dir * slideP * hexStepX * spec.uy;
          const rel = (rawX - p0.x) * spec.ux + (rawY - p0.y) * spec.uy;
          const minP = -hexStepX * 0.5;
          const wrapped = minP + ((((rel - minP) % span) + span) % span);
          const diff = wrapped - rel;
          pt.x = rawX + diff * spec.ux;
          pt.y = rawY + diff * spec.uy;
        }
      }
    } else if (mType === 'triangle') {
      const { side, centerX, topY } = this.getTriLayout(grid, width, height);
      pt = this.getTriCellCentroid(c, side, centerX, topY);
      if (isSliding) {
        const seg = grid._cellSlideSeg ? grid._cellSlideSeg.get(c) : null;
        const list = seg ? (c.isUpright ? seg.uprights : seg.inverteds) : null;
        if (seg && seg.dir !== 0 && list && list.length > 1) {
          const spec = seg.spec;
          const span = list.length * side;
          const c0Pt = this.getTriCellCentroid(list[0], side, centerX, topY);
          const rawX = pt.x + seg.dir * slideP * side * spec.ux;
          const rawY = pt.y + seg.dir * slideP * side * spec.uy;
          const rel = (rawX - c0Pt.x) * spec.ux + (rawY - c0Pt.y) * spec.uy;
          const minP = -side * 0.5;
          const wrapped = minP + ((((rel - minP) % span) + span) % span);
          const diff = wrapped - rel;
          pt.x = rawX + diff * spec.ux;
          pt.y = rawY + diff * spec.uy;
        }
      }
    } else if (mType === 'polar_hex') {
      const { cx, cy, outerR } = this.getPolarGeometry(grid, width, height);
      pt = this.getPolarPolyCoords(c, grid, cx, cy, grid.rings || 4, outerR, dir * slideP);
    } else if (mType === 'polar_star') {
      const maxR = Math.min(width, height) / 2 - 36;
      pt = this.getStarCoords(c, width / 2, height / 2, grid.rings || 4, maxR, dir * slideP);
    } else if (mType === 'polar_circle') {
      const maxR = Math.min(width, height) / 2 - 36;
      const ringSpacing = maxR / (grid.rings || 4);
      pt = this.getPolarCoords(c, width / 2, height / 2, ringSpacing, dir * slideP);
    } else {
      const padding = 36;
      const cellSize = Math.min((width - padding * 2) / grid.cols, (height - padding * 2) / grid.rows);
      const offX = (width - cellSize * grid.cols) / 2;
      const offY = (height - cellSize * grid.rows) / 2;
      let cx = offX + (c.col + 0.5) * cellSize;
      let cy = offY + (c.row + 0.5) * cellSize;
      if (isSliding) {
        const seg = grid._cellSlideSeg ? grid._cellSlideSeg.get(c) : null;
        if (seg && seg.dir !== 0 && seg.cells.length > 1) {
          const span = seg.cells.length * cellSize;
          if (grid.slideAxis === 'vert') {
            const minY = offY + seg.minPos * cellSize;
            cy += seg.dir * slideP * cellSize;
            while (cy >= minY + span) cy -= span;
            while (cy < minY) cy += span;
          } else {
            const minX = offX + seg.minPos * cellSize;
            cx += seg.dir * slideP * cellSize;
            while (cx >= minX + span) cx -= span;
            while (cx < minX) cx += span;
          }
        }
      }
      pt = { x: cx, y: cy };
    }

    return this.isPaintSwirlActive() ? this.warpLiquidPoint(pt.x, pt.y, grid, width, height) : pt;
  }

  findCellAtPointer(grid, pointerX, pointerY) {
    if (!grid || !grid.cells) return null;
    let closestCell = null;
    let minDistance = Infinity;

    grid.cells.forEach(c => {
      const pt = this.getCellScreenPos(c, grid);
      const dist = Math.hypot(pointerX - pt.x, pointerY - pt.y);
      if (dist < minDistance) {
        minDistance = dist;
        closestCell = c;
      }
    });

    return closestCell;
  }

  drawMarker(x, y, radius, icon, bgColor) {
    this.ctx.beginPath();
    this.ctx.arc(x, y, radius, 0, Math.PI * 2);
    this.ctx.fillStyle = bgColor;
    this.ctx.fill();

    this.drawIcon(x, y, radius * 0.8, icon);
  }

  drawAvatar(x, y, radius) {
    const avatarIcons = {
      unicorn: '🦄',
      fairy: '🧚',
      magic_wand: '🪄',
      rocket: '🚀',
      dino: '🦖',
      car: '🏎️'
    };

    const icon = avatarIcons[this.avatar] || '🦄';

    this.ctx.beginPath();
    this.ctx.arc(x, y, radius * 1.1, 0, Math.PI * 2);
    this.ctx.fillStyle = this.theme === 'space' ? 'rgba(0, 206, 201, 0.4)' : 'rgba(255, 118, 117, 0.4)';
    this.ctx.fill();

    this.drawIcon(x, y, radius, icon);
  }

  drawIcon(x, y, size, iconStr) {
    this.ctx.font = `${Math.floor(size * 1.4)}px sans-serif`;
    this.ctx.textAlign = 'center';
    this.ctx.textBaseline = 'middle';
    if (Math.abs(this.rotationAngle) > 0.001) {
      this.ctx.save();
      this.ctx.translate(x, y);
      this.ctx.rotate(-this.rotationAngle);
      this.ctx.fillText(iconStr, 0, 0);
      this.ctx.restore();
    } else {
      this.ctx.fillText(iconStr, x, y);
    }
  }

  static calcDifficulty(size, shape, minSize = 4, maxSize = 50, challenge = 50, loops = false, fog = false, fogTrace = 'none', shifting = false, catMouse = false, sliding = false, rotating = false, snake = false, paintSwirl = false, slitherWalls = false, weave = false, turnstiles = false, collectibles = false, collectibleOrder = 'free', collectibleCount = 0, invisible = false, invisibleMode = 'reveal', invisibleTrace = 'full') {
    const getLinearScale = (s) => {
      switch (shape) {
        case 'rectangle':
          return Math.sqrt(s * Math.floor(s * 1.5));
        case 'hexagon':
          return Math.max(2, Math.floor(s / 3));
        case 'triangle':
          return Math.max(4, Math.floor(s * 0.9));
        case 'circle':
          return Math.max(3, Math.floor(s / 2));
        case 'star':
          return Math.max(3, Math.round(s * 0.3) + 2);
        case 'square':
        default:
          return s;
      }
    };

    const currScale = getLinearScale(size);
    const minScale = getLinearScale(minSize);
    const maxScale = getLinearScale(maxSize);

    const sizeNorm = Math.min(1, Math.max(0, (currScale - minScale) / Math.max(1, maxScale - minScale)));

    let chalNum = 50;
    if (typeof challenge === 'number' && !Number.isNaN(challenge)) {
      chalNum = Math.min(100, Math.max(0, challenge));
    } else {
      const legacy = { easy: 15, normal: 50, hard: 78, tricky: 95 };
      chalNum = legacy[challenge] !== undefined ? legacy[challenge] : 50;
    }

    // Exponential difficulty curve: gentle in kid zone (0..35%), ramps sharply toward 70..100%
    const chalExp = Math.pow(chalNum / 100, 1.85);
    const loopBonus = loops ? 0.08 : 0;
    const weaveBonus = weave ? (0.09 + 0.06 * chalExp) : 0;
    const fogBonus = fog ? 0.16 : 0;
    const fogTraceAssist = !fog ? 0 : (fogTrace === 'ghost' ? -0.06 : (fogTrace === 'full' ? -0.11 : 0));
    const catMouseBonus = catMouse ? (0.08 + 0.08 * chalExp) : 0;
    const snakeBonus = snake ? (0.09 + 0.11 * chalExp) : 0;
    const rotatingBonus = rotating ? (0.07 + 0.08 * chalExp) : 0;
    const paintBonus = paintSwirl ? (0.04 + 0.05 * chalExp) : 0;
    const turnstilesBonus = (turnstiles && !sliding) ? (0.10 + 0.11 * chalExp) : 0;
    const starScale = collectibleCount > 0 ? Math.min(1.3, collectibleCount / 5) : (0.7 + 0.45 * sizeNorm);
    const collectiblesBonus = collectibles
      ? ((collectibleOrder === 'ordered' ? 0.095 : 0.065) * starScale)
      : 0;
    const invisibleBase = !invisible
      ? 0
      : (invisibleMode === 'pure' ? (0.24 + 0.06 * chalExp) : (invisibleMode === 'pulse' ? (0.16 + 0.04 * chalExp) : (0.10 + 0.03 * chalExp)));
    const invisibleTraceAdj = !invisible
      ? 0
      : (invisibleTrace === 'none' ? 0.09 : (invisibleTrace === 'ghost' ? 0.04 : 0));
    const invisibleBonus = invisibleBase + invisibleTraceAdj;

    // Dynamic wall modes now feature adversarial anti-camping (Shifting/Slither) and sparse alignment
    // gates (Sliding) scaling with Challenge: gently easier at Kids (<40%), genuinely harder at High Challenge!
    const dynCount = (shifting ? 1 : 0) + (sliding ? 1 : 0) + (slitherWalls ? 1 : 0);
    let dynWallAdj = 0;
    if (dynCount > 0) {
      const advRamp = Math.max(0, (chalNum - 35) / 65);
      const shiftContrib = shifting ? (-0.04 + 0.14 * advRamp) : 0;
      const slitherContrib = slitherWalls ? (-0.04 + 0.16 * advRamp) : 0;
      const slideContrib = sliding ? (-0.05 + 0.16 * advRamp) : 0;
      const fogBoost = fog ? 0.05 : 0;
      dynWallAdj = shiftContrib + slitherContrib + slideContrib + fogBoost;
    }

    // Combined score: size sets the base canvas complexity, challenge multiplies & accelerates it
    const combined = sizeNorm * 0.52 + chalExp * 0.34 + (sizeNorm * chalExp) * 0.14 +
      loopBonus + weaveBonus + fogBonus + fogTraceAssist + dynWallAdj + catMouseBonus + snakeBonus + rotatingBonus + paintBonus + turnstilesBonus + collectiblesBonus + invisibleBonus;
    const score = Math.min(100, Math.max(0, Math.round(combined * 100)));

    let label = 'VERY EASY';
    if (score > 80) label = 'EXTREME';
    else if (score > 60) label = 'HARD';
    else if (score > 35) label = 'MEDIUM';
    else if (score > 15) label = 'EASY';

    return { score, label };
  }
}
