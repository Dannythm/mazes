import { Renderer2D } from '../engine/renderer2d.js';

export class CustomMode {
  constructor(onConfigChanged, onNewMazeRequest, onResetRequest) {
    this.onConfigChanged = onConfigChanged;
    this.onNewMazeRequest = onNewMazeRequest;
    this.onResetRequest = onResetRequest;

    this.shape = 'square';
    this.angle = '90';
    this.style = 'balanced';
    this.challenge = 50;
    this.loops = false;
    this.fog = false;
    this.fogTrace = 'none';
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
        this.autoSelectAngleForShape(this.shape);
        this.updateDifficulty();
        this.triggerChange();
      });
    });

    // Angle picker
    const angleBtns = document.querySelectorAll('#anglePicker .picker-btn');
    angleBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        if (btn.style.opacity === '0.4') return;
        angleBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.angle = btn.dataset.angle;
        this.triggerChange();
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

    this.autoSelectAngleForShape(this.shape);
    this.updateDifficulty();
  }

  autoSelectAngleForShape(shape) {
    const angleBtns = document.querySelectorAll('#anglePicker .picker-btn');

    angleBtns.forEach(btn => {
      const a = btn.dataset.angle;
      let allowed = false;

      if (shape === 'square' || shape === 'rectangle') {
        allowed = (a === '90');
      } else if (shape === 'circle') {
        allowed = (a === '90' || a === 'rounded');
      } else if (shape === 'star' || shape === 'triangle') {
        allowed = (a === 'triangle');
      } else if (shape === 'hexagon') {
        allowed = (a === 'hexagonal');
      }

      if (allowed) {
        btn.style.opacity = '1';
        btn.style.cursor = 'pointer';
      } else {
        btn.style.opacity = '0.4';
        btn.style.cursor = 'not-allowed';
      }
    });

    let isCurrentAllowed = false;
    angleBtns.forEach(btn => {
      if (btn.dataset.angle === this.angle && btn.style.opacity === '1') {
        isCurrentAllowed = true;
      }
    });

    if (!isCurrentAllowed) {
      angleBtns.forEach(btn => {
        if (!isCurrentAllowed && btn.style.opacity === '1') {
          this.angle = btn.dataset.angle;
          isCurrentAllowed = true;
        }
      });
    }

    angleBtns.forEach(btn => {
      if (btn.dataset.angle === this.angle) btn.classList.add('active');
      else btn.classList.remove('active');
    });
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
      this.fogTrace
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
        angle: this.angle,
        style: this.style,
        challenge: this.challenge,
        loops: this.loops,
        fog: this.fog,
        fogTrace: this.fogTrace,
        size: this.size,
        seed: this.seed,
        visualOnly: Boolean(options.visualOnly)
      });
    }
  }
}
