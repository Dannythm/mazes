import { Renderer2D } from '../engine/renderer2d.js';

export class CustomMode {
  constructor(onConfigChanged, onNewMazeRequest, onResetRequest) {
    this.onConfigChanged = onConfigChanged;
    this.onNewMazeRequest = onNewMazeRequest;
    this.onResetRequest = onResetRequest;

    this.shape = 'square';
    this.mesh = 'auto';
    this.wallStyle = 'crisp';
    this.style = 'balanced';
    this.challenge = 50;
    this.loops = false;
    this.weave = false;
    this.fog = false;
    this.fogTrace = 'none';
    this.shifting = false;
    this.catMouse = false;
    this.snake = false;
    this.sliding = false;
    this.slitherWalls = false;
    this.paintSwirl = false;
    this.rotating = false;
    this.size = 8;
    this.seed = '1266974';
    this._challengeDebounce = null;

    this.initUI();
  }

  generateRandomSeed() {
    return Math.floor(Math.random() * 899999 + 100000).toString();
  }

  initUI() {
    // Shape picker
    const shapeBtns = document.querySelectorAll('#shapePicker .picker-btn');
    shapeBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        if (btn.classList.contains('disabled')) return;
        shapeBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.shape = btn.dataset.shape;
        // If Weave is active on a non-square outer shape, keep Square mesh active so bridges stay orthogonal
        if (this.weave && this.shape !== 'square' && this.shape !== 'rectangle' && this.mesh !== 'square') {
          this.setMeshUI('square');
        }
        this.updateDifficulty();
        this.triggerChange();
      });
    });

    // Cell Mesh / Tessellation picker (Auto | Square | Hex | Triangle)
    const meshBtns = document.querySelectorAll('#meshPicker .fog-trace-btn');
    this.setMeshUI = (m) => {
      this.mesh = m;
      meshBtns.forEach(b => b.classList.toggle('active', b.dataset.mesh === m));
    };
    meshBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const nextMesh = btn.dataset.mesh || 'auto';
        this.setMeshUI(nextMesh);
        // Selecting a non-square mesh turns Weave off cleanly (Weave uses orthogonal crossings)
        const effSquare = (nextMesh === 'square') || (nextMesh === 'auto' && (this.shape === 'square' || this.shape === 'rectangle'));
        if (!effSquare && this.weave) {
          this.weave = false;
          const wt = document.getElementById('weaveToggle');
          if (wt) wt.checked = false;
        }
        this.updateDifficulty();
        this.triggerChange();
      });
    });

    // Wall Look / Visual Style picker (Crisp | Round | Neon | Double — live visualOnly!)
    const wallStyleBtns = document.querySelectorAll('#wallStylePicker .fog-trace-btn');
    wallStyleBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        wallStyleBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.wallStyle = btn.dataset.wallStyle || 'crisp';
        this.triggerChange({ visualOnly: true });
      });
    });

    // Maze personality / generation style picker
    const styleBtns = document.querySelectorAll('#stylePicker .picker-btn');
    styleBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        styleBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.style = btn.dataset.style;
        this.triggerChange();
      });
    });

    // Continuous Maze Challenge slider (0..100, exponential difficulty curve)
    const challengeSlider = document.getElementById('challengeSlider');
    const challengeVal = document.getElementById('challengeValue');
    const updateChallengeLabel = (val) => {
      if (!challengeVal) return;
      let tag = '🐣 Kids';
      if (val >= 90) tag = '💀 Nightmare';
      else if (val >= 75) tag = '🧠 Tricky';
      else if (val >= 55) tag = '🔥 Hard';
      else if (val >= 30) tag = '⚖️ Normal';
      challengeVal.textContent = `${tag} (${val}%)`;
    };

    if (challengeSlider) {
      challengeSlider.value = String(this.challenge);
      updateChallengeLabel(this.challenge);

      challengeSlider.addEventListener('input', (e) => {
        this.challenge = parseInt(e.target.value, 10);
        updateChallengeLabel(this.challenge);
        this.updateDifficulty();
        clearTimeout(this._challengeDebounce);
        this._challengeDebounce = setTimeout(() => this.triggerChange(), 55);
      });

      challengeSlider.addEventListener('change', (e) => {
        clearTimeout(this._challengeDebounce);
        this.challenge = parseInt(e.target.value, 10);
        updateChallengeLabel(this.challenge);
        this.updateDifficulty();
        this.triggerChange();
      });
    }

    // Independent Loops (trap braiding) toggle
    const loopsToggle = document.getElementById('loopsToggle');
    if (loopsToggle) {
      loopsToggle.checked = this.loops;
      loopsToggle.addEventListener('change', (e) => {
        this.loops = Boolean(e.target.checked);
        this.updateDifficulty();
        this.triggerChange();
      });
    }

    // Weave (3D Over-Under Bridges & Tunnels) toggle
    const weaveToggle = document.getElementById('weaveToggle');
    if (weaveToggle) {
      weaveToggle.checked = this.weave;
      weaveToggle.addEventListener('change', (e) => {
        this.weave = Boolean(e.target.checked);
        // If turning Weave ON while on Circle/Star/Hex/Tri with non-square mesh, switch to Square mesh inside that shape!
        const effSquare = (this.mesh === 'square') || (this.mesh === 'auto' && (this.shape === 'square' || this.shape === 'rectangle'));
        if (this.weave && !effSquare && this.setMeshUI) {
          this.setMeshUI('square');
        }
        this.updateDifficulty();
        this.triggerChange();
      });
    }

    // Independent Fog / Flashlight mode toggle + contextual Ghost Trace selector
    const fogToggle = document.getElementById('fogToggle');
    const fogTraceRow = document.getElementById('fogTraceRow');
    const syncFogTraceUI = () => {
      if (fogTraceRow) {
        fogTraceRow.classList.toggle('hidden', !this.fog);
      }
    };

    if (fogToggle) {
      fogToggle.checked = this.fog;
      syncFogTraceUI();
      fogToggle.addEventListener('change', (e) => {
        this.fog = Boolean(e.target.checked);
        syncFogTraceUI();
        this.updateDifficulty();
        this.triggerChange({ visualOnly: true });
      });
    }

    const fogTraceBtns = document.querySelectorAll('#fogTracePicker .fog-trace-btn');
    fogTraceBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        fogTraceBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.fogTrace = btn.dataset.trace;
        this.updateDifficulty();
        this.triggerChange({ visualOnly: true });
      });
    });

    // Real-Time Shifting Maze toggle
    const shiftingToggle = document.getElementById('shiftingToggle');
    if (shiftingToggle) {
      shiftingToggle.checked = this.shifting;
      shiftingToggle.addEventListener('change', (e) => {
        this.shifting = Boolean(e.target.checked);
        this.updateDifficulty();
        this.triggerChange({ visualOnly: true });
      });
    }

    // Cat & Mouse (moving goal) toggle
    const catMouseToggle = document.getElementById('catMouseToggle');
    if (catMouseToggle) {
      catMouseToggle.checked = this.catMouse;
      catMouseToggle.addEventListener('change', (e) => {
        this.catMouse = Boolean(e.target.checked);
        this.updateDifficulty();
        this.triggerChange({ visualOnly: true });
      });
    }

    // Maze Snake (Origin-Shift corridor-carving snake) toggle
    const snakeToggle = document.getElementById('snakeToggle');
    if (snakeToggle) {
      snakeToggle.checked = this.snake;
      snakeToggle.addEventListener('change', (e) => {
        this.snake = Boolean(e.target.checked);
        this.updateDifficulty();
        this.triggerChange({ visualOnly: true });
      });
    }

    // Physical Sliding Walls (Counter-flowing Lanes / Cryptex Rings) & Slither Walls are mutually exclusive!
    const slidingToggle = document.getElementById('slidingToggle');
    const slitherWallsToggle = document.getElementById('slitherWallsToggle');
    const slidingLabel = slidingToggle ? slidingToggle.closest('label.loops-toggle') : null;
    const slitherLabel = slitherWallsToggle ? slitherWallsToggle.closest('label.loops-toggle') : null;
    const slidingOrigTitle = slidingLabel ? slidingLabel.title : '';
    const slitherOrigTitle = slitherLabel ? slitherLabel.title : '';

    const syncExclusiveModifiers = () => {
      if (this.sliding && this.slitherWalls) {
        this.slitherWalls = false;
      }
      if (slidingToggle) {
        slidingToggle.checked = this.sliding;
        slidingToggle.disabled = this.slitherWalls;
      }
      if (slidingLabel) {
        slidingLabel.classList.toggle('disabled', this.slitherWalls);
        slidingLabel.title = this.slitherWalls
          ? 'Unavailable while Slither Walls is active (turn off Slither Walls first)'
          : slidingOrigTitle;
      }
      if (slitherWallsToggle) {
        slitherWallsToggle.checked = this.slitherWalls;
        slitherWallsToggle.disabled = this.sliding;
      }
      if (slitherLabel) {
        slitherLabel.classList.toggle('disabled', this.sliding);
        slitherLabel.title = this.sliding
          ? 'Unavailable while Sliding mode is active (turn off Sliding first)'
          : slitherOrigTitle;
      }
    };

    if (slidingToggle) {
      slidingToggle.addEventListener('change', (e) => {
        if (slidingToggle.disabled) return;
        this.sliding = Boolean(e.target.checked);
        if (this.sliding) this.slitherWalls = false;
        syncExclusiveModifiers();
        this.updateDifficulty();
        this.triggerChange({ visualOnly: true });
      });
    }

    // Paint Swirl (Two Liquid Paints Mixing in Water) toggle
    const paintSwirlToggle = document.getElementById('paintSwirlToggle');
    if (paintSwirlToggle) {
      paintSwirlToggle.checked = this.paintSwirl;
      paintSwirlToggle.addEventListener('change', (e) => {
        this.paintSwirl = Boolean(e.target.checked);
        this.updateDifficulty();
        this.triggerChange({ visualOnly: true });
      });
    }

    // Slither Walls (All walls crawl like Nokia snakes!) toggle
    if (slitherWallsToggle) {
      slitherWallsToggle.addEventListener('change', (e) => {
        if (slitherWallsToggle.disabled) return;
        this.slitherWalls = Boolean(e.target.checked);
        if (this.slitherWalls) this.sliding = false;
        syncExclusiveModifiers();
        this.updateDifficulty();
        this.triggerChange({ visualOnly: true });
      });
    }
    syncExclusiveModifiers();

    // Rotating Maze toggle
    const rotatingToggle = document.getElementById('rotatingToggle');
    if (rotatingToggle) {
      rotatingToggle.checked = this.rotating;
      rotatingToggle.addEventListener('change', (e) => {
        this.rotating = Boolean(e.target.checked);
        this.updateDifficulty();
        this.triggerChange({ visualOnly: true });
      });
    }

    // Complexity slider
    const slider = document.getElementById('complexitySlider');
    const valLabel = document.getElementById('complexityValue');

    slider.addEventListener('input', (e) => {
      this.size = parseInt(e.target.value);
      valLabel.textContent = `${this.size}x${this.size}`;
      this.updateDifficulty();
      this.triggerChange();
    });

    // Seed input
    const seedInput = document.getElementById('mazeSeedInput');
    const randSeedBtn = document.getElementById('btnRandomSeed');

    seedInput.value = this.seed;
    seedInput.addEventListener('change', (e) => {
      this.seed = e.target.value.trim() || '1266974';
      this.triggerChange();
    });

    randSeedBtn.addEventListener('click', () => {
      this.seed = this.generateRandomSeed();
      seedInput.value = this.seed;
      this.triggerChange();
    });

    // "✨ New Maze" button ALWAYS randomizes seed!
    document.getElementById('btnGenerate').addEventListener('click', () => {
      this.seed = this.generateRandomSeed();
      seedInput.value = this.seed;
      this.triggerChange();
      if (this.onNewMazeRequest) this.onNewMazeRequest();
    });

    document.getElementById('btnReset').addEventListener('click', () => {
      if (this.onResetRequest) this.onResetRequest();
    });

    this.updateDifficulty();
  }

  updateDifficulty() {
    const slider = document.getElementById('complexitySlider');
    const minSize = slider ? parseInt(slider.min) || 4 : 4;
    const maxSize = slider ? parseInt(slider.max) || 50 : 50;
    const { score, label } = Renderer2D.calcDifficulty(
      this.size,
      this.shape,
      minSize,
      maxSize,
      this.challenge,
      this.loops,
      this.fog,
      this.fogTrace,
      this.shifting,
      this.catMouse,
      this.sliding,
      this.rotating,
      this.snake,
      this.paintSwirl,
      this.slitherWalls,
      this.weave
    );
    const bar = document.getElementById('difficultyBar');
    const labelEl = document.getElementById('difficultyLabel');

    if (bar) {
      bar.style.setProperty('--diff-fill', `${score}%`);
    }
    if (labelEl) {
      labelEl.textContent = `${label} (${score}%)`;
    }
  }

  triggerChange(options = {}) {
    if (this.onConfigChanged) {
      this.onConfigChanged({
        shape: this.shape,
        mesh: this.mesh,
        wallStyle: this.wallStyle,
        style: this.style,
        challenge: this.challenge,
        loops: this.loops,
        weave: this.weave,
        fog: this.fog,
        fogTrace: this.fogTrace,
        shifting: this.shifting,
        catMouse: this.catMouse,
        snake: this.snake,
        sliding: this.sliding,
        slitherWalls: this.slitherWalls,
        paintSwirl: this.paintSwirl,
        rotating: this.rotating,
        size: this.size,
        seed: this.seed,
        visualOnly: Boolean(options.visualOnly)
      });
    }
  }
}
