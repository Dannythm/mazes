import { Renderer2D } from '../engine/renderer2d.js?v=2.0.7';
import { Grid } from '../engine/grid.js?v=2.0.7';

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
    this._loopsAutoEnabled = false;
    this.weave = false;
    this.fog = false;
    this.fogTrace = 'none';
    this.shifting = false;
    this.catMouse = false;
    this.snake = false;
    this.sliding = false;
    this.slideAxis = 'horiz';
    this.slitherWalls = false;
    this.turnstiles = false;
    this.collectibles = false;
    this.collectibleOrder = 'free';
    this.collectibleCount = 0; // 0 = Auto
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
        if (this.syncSlideAxisUI) this.syncSlideAxisUI();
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
        if (this.syncSlideAxisUI) this.syncSlideAxisUI();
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

    // Independent Loops (trap braiding) toggle — also auto-enabled by default for Cat & Mouse / Snake!
    const loopsToggle = document.getElementById('loopsToggle');
    if (loopsToggle) {
      loopsToggle.checked = this.loops;
      loopsToggle.addEventListener('change', (e) => {
        this.loops = Boolean(e.target.checked);
        this._loopsAutoEnabled = false;
        this.updateDifficulty();
        this.triggerChange();
      });
    }

    const syncChaseLoopsDefault = (turnedOn) => {
      if (turnedOn) {
        if (!this.loops) {
          this.loops = true;
          this._loopsAutoEnabled = true;
          if (loopsToggle) loopsToggle.checked = true;
        }
      } else if (!this.catMouse && !this.snake && this._loopsAutoEnabled) {
        this.loops = false;
        this._loopsAutoEnabled = false;
        if (loopsToggle) loopsToggle.checked = false;
      }
    };

    // Weave (3D Over-Under Bridges & Tunnels — natively supports ALL 6 shapes & ALL meshes; mutually exclusive with Sliding!)
    const weaveToggle = document.getElementById('weaveToggle');
    const weaveLabel = weaveToggle ? weaveToggle.closest('label.loops-toggle') : null;
    const weaveOrigTitle = weaveLabel ? weaveLabel.title : '';
    let syncExclusiveModifiers = () => {};

    if (weaveToggle) {
      weaveToggle.checked = this.weave;
      weaveToggle.addEventListener('change', (e) => {
        if (weaveToggle.disabled) return;
        this.weave = Boolean(e.target.checked);
        if (this.weave) this.sliding = false;
        syncExclusiveModifiers();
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
        this.triggerChange();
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
        this.triggerChange();
      });
    }

    // Cat & Mouse (moving goal) toggle — enables Trap Loops by default for chase freedom of movement!
    const catMouseToggle = document.getElementById('catMouseToggle');
    if (catMouseToggle) {
      catMouseToggle.checked = this.catMouse;
      catMouseToggle.addEventListener('change', (e) => {
        this.catMouse = Boolean(e.target.checked);
        syncChaseLoopsDefault(this.catMouse);
        this.updateDifficulty();
        this.triggerChange();
      });
    }

    // Maze Snake (Origin-Shift corridor-carving snake) toggle — enables Trap Loops by default for escape routes!
    const snakeToggle = document.getElementById('snakeToggle');
    if (snakeToggle) {
      snakeToggle.checked = this.snake;
      snakeToggle.addEventListener('change', (e) => {
        this.snake = Boolean(e.target.checked);
        syncChaseLoopsDefault(this.snake);
        this.updateDifficulty();
        this.triggerChange();
      });
    }

    // Physical Sliding Walls is mutually exclusive with Weave, Slither Walls, and Turnstiles!
    const slidingToggle = document.getElementById('slidingToggle');
    const slitherWallsToggle = document.getElementById('slitherWallsToggle');
    const turnstilesToggle = document.getElementById('turnstilesToggle');
    const slidingLabel = slidingToggle ? slidingToggle.closest('label.loops-toggle') : null;
    const slitherLabel = slitherWallsToggle ? slitherWallsToggle.closest('label.loops-toggle') : null;
    const turnstilesLabel = turnstilesToggle ? turnstilesToggle.closest('label.loops-toggle') : null;
    const slidingOrigTitle = slidingLabel ? slidingLabel.title : '';
    const slitherOrigTitle = slitherLabel ? slitherLabel.title : '';
    const turnstilesOrigTitle = turnstilesLabel ? turnstilesLabel.title : '';

    // Contextual Slide Axis Picker (aligns sliding lanes to any wall face of the active Shape + Mesh!)
    const slideAxisRow = document.getElementById('slideAxisRow');
    const slideAxisPicker = document.getElementById('slideAxisPicker');
    const getEffectiveMeshType = () => {
      const m = this.mesh || 'auto';
      if (m === 'square' || m === 'hexagon' || m === 'triangle') return m;
      if (this.shape === 'circle') return 'polar_circle';
      if (this.shape === 'star') return 'polar_star';
      if (this.shape === 'hexagon') return 'hexagon';
      if (this.shape === 'triangle') return 'triangle';
      return 'square';
    };

    this.syncSlideAxisUI = () => {
      const effMesh = getEffectiveMeshType();
      const opts = Grid.getSlideAxesForMesh(effMesh);
      if (!opts.some(o => o.id === this.slideAxis)) {
        this.slideAxis = opts[0].id;
      }
      if (slideAxisRow) {
        slideAxisRow.classList.toggle('hidden', !this.sliding);
      }
      if (slideAxisPicker) {
        slideAxisPicker.innerHTML = '';
        opts.forEach(opt => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `fog-trace-btn${opt.id === this.slideAxis ? ' active' : ''}`;
          btn.dataset.slideAxis = opt.id;
          btn.title = opt.title;
          btn.textContent = opt.label;
          btn.addEventListener('click', () => {
            this.slideAxis = opt.id;
            slideAxisPicker.querySelectorAll('.fog-trace-btn').forEach(b => {
              b.classList.toggle('active', b.dataset.slideAxis === this.slideAxis);
            });
            this.triggerChange();
          });
          slideAxisPicker.appendChild(btn);
        });
      }
    };

    syncExclusiveModifiers = () => {
      if (this.sliding && (this.slitherWalls || this.turnstiles || this.weave)) {
        this.slitherWalls = false;
        this.turnstiles = false;
        this.weave = false;
      }
      const blockSliding = this.slitherWalls || this.turnstiles || this.weave;
      if (slidingToggle) {
        slidingToggle.checked = this.sliding;
        slidingToggle.disabled = blockSliding;
      }
      if (slidingLabel) {
        slidingLabel.classList.toggle('disabled', blockSliding);
        slidingLabel.title = blockSliding
          ? 'Unavailable while Weave, Slither Walls, or Turnstiles is active'
          : slidingOrigTitle;
      }
      if (weaveToggle) {
        weaveToggle.checked = this.weave;
        weaveToggle.disabled = this.sliding;
      }
      if (weaveLabel) {
        weaveLabel.classList.toggle('disabled', this.sliding);
        weaveLabel.title = this.sliding
          ? 'Unavailable while Sliding mode is active (turn off Sliding first)'
          : weaveOrigTitle;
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
      if (turnstilesToggle) {
        turnstilesToggle.checked = this.turnstiles;
        turnstilesToggle.disabled = this.sliding;
      }
      if (turnstilesLabel) {
        turnstilesLabel.classList.toggle('disabled', this.sliding);
        turnstilesLabel.title = this.sliding
          ? 'Unavailable while Sliding mode is active (turn off Sliding first)'
          : turnstilesOrigTitle;
      }
      this.syncSlideAxisUI();
    };

    if (slidingToggle) {
      slidingToggle.addEventListener('change', (e) => {
        if (slidingToggle.disabled) return;
        this.sliding = Boolean(e.target.checked);
        if (this.sliding) {
          this.slitherWalls = false;
          this.turnstiles = false;
          this.weave = false;
        }
        syncExclusiveModifiers();
        this.updateDifficulty();
        this.triggerChange();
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
        this.triggerChange();
      });
    }

    // Turnstiles (Classical move-driven rotating brass doors!) toggle
    if (turnstilesToggle) {
      turnstilesToggle.addEventListener('change', (e) => {
        if (turnstilesToggle.disabled) return;
        this.turnstiles = Boolean(e.target.checked);
        if (this.turnstiles) this.sliding = false;
        syncExclusiveModifiers();
        this.updateDifficulty();
        this.triggerChange();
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
        this.triggerChange();
      });
    }

    // Star Hunt (Pac-Man style collectibles; Goal stays hidden until all stars are collected!)
    const collectiblesToggle = document.getElementById('collectiblesToggle');
    const collectiblesRow = document.getElementById('collectiblesRow');
    const syncCollectiblesUI = () => {
      if (collectiblesRow) {
        collectiblesRow.classList.toggle('hidden', !this.collectibles);
      }
    };
    if (collectiblesToggle) {
      collectiblesToggle.checked = this.collectibles;
      syncCollectiblesUI();
      collectiblesToggle.addEventListener('change', (e) => {
        this.collectibles = Boolean(e.target.checked);
        syncCollectiblesUI();
        this.updateDifficulty();
        this.triggerChange();
      });
    }

    const orderBtns = document.querySelectorAll('#collectibleOrderPicker .fog-trace-btn');
    orderBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        orderBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.collectibleOrder = btn.dataset.order || 'free';
        this.updateDifficulty();
        this.triggerChange();
      });
    });

    const countBtns = document.querySelectorAll('#collectibleCountPicker .fog-trace-btn');
    countBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        countBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.collectibleCount = parseInt(btn.dataset.count, 10) || 0;
        this.updateDifficulty();
        this.triggerChange();
      });
    });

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
      this.weave,
      this.turnstiles,
      this.collectibles,
      this.collectibleOrder,
      this.collectibleCount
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
        slideAxis: this.slideAxis,
        slitherWalls: this.slitherWalls,
        turnstiles: this.turnstiles,
        collectibles: this.collectibles,
        collectibleOrder: this.collectibleOrder,
        collectibleCount: this.collectibleCount,
        paintSwirl: this.paintSwirl,
        rotating: this.rotating,
        size: this.size,
        seed: this.seed,
        visualOnly: Boolean(options.visualOnly)
      });
    }
  }
}
