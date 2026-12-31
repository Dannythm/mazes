import { Renderer2D } from '../engine/renderer2d.js?v=3.1.3';
import { Grid } from '../engine/grid.js?v=3.1.5';
import { computeProfileUnlocks, getStoryWorld } from './storyCampaign.js?v=3.1.6';
import { MUSIC_TRACK_LIST } from '../music.js?v=3.1.6';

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
    this.invisible = false;
    this.invisibleMode = 'reveal'; // 'reveal' | 'pulse' | 'pure'
    this.invisibleTrace = 'full';  // 'full' | 'ghost' | 'none'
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
    this.musicTrack = 'custom';
    this._challengeDebounce = null;
    this.unlocks = computeProfileUnlocks(null);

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
        if (btn.classList.contains('disabled') || btn.classList.contains('story-locked')) return;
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
        if (btn.classList.contains('story-locked')) return;
        const nextMesh = btn.dataset.mesh || 'auto';
        this.setMeshUI(nextMesh);
        if (this.syncSlideAxisUI) this.syncSlideAxisUI();
        this.updateDifficulty();
        this.triggerChange();
      });
    });

    // Music Track selector (switch BGM live without regenerating the maze!)
    const musicSelect = document.getElementById('musicTrackSelect');
    if (musicSelect) {
      musicSelect.addEventListener('change', (e) => {
        const val = e.target.value || 'custom';
        if (this.unlocks && this.unlocks.musicTracks && !this.unlocks.musicTracks.has(val)) {
          musicSelect.value = this.musicTrack || 'custom';
          return;
        }
        this.musicTrack = val;
        this.triggerChange({ visualOnly: true });
      });
    }

    // Wall Look / Visual Style picker (Crisp | Round | Neon | Double — live visualOnly!)
    const wallStyleBtns = document.querySelectorAll('#wallStylePicker .fog-trace-btn');
    wallStyleBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        if (btn.classList.contains('story-locked')) return;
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
        if (btn.classList.contains('story-locked')) return;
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

    // Invisible Walls (Miyazaki Mode!) toggle + Reveal / Pulse / Pure selector
    const invisibleToggle = document.getElementById('invisibleToggle');
    const invisibleModeRow = document.getElementById('invisibleModeRow');
    const syncInvisibleUI = () => {
      if (invisibleModeRow) {
        invisibleModeRow.classList.toggle('hidden', !this.invisible);
      }
    };
    if (invisibleToggle) {
      invisibleToggle.checked = this.invisible;
      syncInvisibleUI();
      invisibleToggle.addEventListener('change', (e) => {
        this.invisible = Boolean(e.target.checked);
        syncInvisibleUI();
        this.updateDifficulty();
        this.triggerChange();
      });
    }
    const invisibleModeBtns = document.querySelectorAll('#invisibleModePicker .fog-trace-btn');
    invisibleModeBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        invisibleModeBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.invisibleMode = btn.dataset.inv || 'reveal';
        this.updateDifficulty();
        this.triggerChange({ visualOnly: true });
      });
    });
    const invisibleTraceBtns = document.querySelectorAll('#invisibleTracePicker .fog-trace-btn');
    invisibleTraceBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        invisibleTraceBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.invisibleTrace = btn.dataset.invTrace || 'full';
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
      if (m === 'radial') {
        if (this.shape === 'circle') return 'polar_circle';
        if (this.shape === 'star') return 'polar_star';
        return 'polar_hex';
      }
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
      const uMods = this.unlocks ? this.unlocks.modifiers : null;
      const isModUnlocked = (key) => !uMods || uMods.has(key);
      const lockHint = (key, fallbackTitle) => {
        const wId = (this.unlocks && this.unlocks.requiredWorldFor && this.unlocks.requiredWorldFor.modifier[key]) || 1;
        const w = getStoryWorld(wId);
        return `🔒 Master World ${w.id} (${w.name}) in Story Mode to unlock!`;
      };

      if (this.sliding && (this.slitherWalls || this.turnstiles || this.weave)) {
        this.slitherWalls = false;
        this.turnstiles = false;
        this.weave = false;
      }
      const slidingLockedByStory = !isModUnlocked('sliding');
      const blockSliding = slidingLockedByStory || this.slitherWalls || this.turnstiles || this.weave;
      if (slidingToggle) {
        if (slidingLockedByStory) this.sliding = false;
        slidingToggle.checked = this.sliding;
        slidingToggle.disabled = blockSliding;
      }
      if (slidingLabel) {
        slidingLabel.classList.toggle('disabled', blockSliding);
        slidingLabel.title = slidingLockedByStory
          ? lockHint('sliding')
          : (blockSliding ? 'Unavailable while Weave, Slither Walls, or Turnstiles is active' : slidingOrigTitle);
      }

      const weaveLockedByStory = !isModUnlocked('weave');
      const blockWeave = weaveLockedByStory || this.sliding;
      if (weaveToggle) {
        if (weaveLockedByStory) this.weave = false;
        weaveToggle.checked = this.weave;
        weaveToggle.disabled = blockWeave;
      }
      if (weaveLabel) {
        weaveLabel.classList.toggle('disabled', blockWeave);
        weaveLabel.title = weaveLockedByStory
          ? lockHint('weave')
          : (this.sliding ? 'Unavailable while Sliding mode is active (turn off Sliding first)' : weaveOrigTitle);
      }

      const slitherLockedByStory = !isModUnlocked('slitherWalls');
      const blockSlither = slitherLockedByStory || this.sliding;
      if (slitherWallsToggle) {
        if (slitherLockedByStory) this.slitherWalls = false;
        slitherWallsToggle.checked = this.slitherWalls;
        slitherWallsToggle.disabled = blockSlither;
      }
      if (slitherLabel) {
        slitherLabel.classList.toggle('disabled', blockSlither);
        slitherLabel.title = slitherLockedByStory
          ? lockHint('slitherWalls')
          : (this.sliding ? 'Unavailable while Sliding mode is active (turn off Sliding first)' : slitherOrigTitle);
      }

      const turnLockedByStory = !isModUnlocked('turnstiles');
      const blockTurn = turnLockedByStory || this.sliding;
      if (turnstilesToggle) {
        if (turnLockedByStory) this.turnstiles = false;
        turnstilesToggle.checked = this.turnstiles;
        turnstilesToggle.disabled = blockTurn;
      }
      if (turnstilesLabel) {
        turnstilesLabel.classList.toggle('disabled', blockTurn);
        turnstilesLabel.title = turnLockedByStory
          ? lockHint('turnstiles')
          : (this.sliding ? 'Unavailable while Sliding mode is active (turn off Sliding first)' : turnstilesOrigTitle);
      }
      this.syncSlideAxisUI();
    };
    this._syncExclusiveModifiers = syncExclusiveModifiers;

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
    this.applyProfileUnlocks(null, false);
  }

  applyProfileUnlocks(profile, emitChange = true) {
    this.unlocks = computeProfileUnlocks(profile);
    const u = this.unlocks;
    let changed = false;

    const hintFor = (cat, key) => {
      const wId = (u.requiredWorldFor && u.requiredWorldFor[cat] && u.requiredWorldFor[cat][key]) || 1;
      const w = getStoryWorld(wId);
      return `🔒 Master World ${w.id} (${w.name}) in Story Mode to unlock!`;
    };

    // 1. Shapes
    const shapeBtns = document.querySelectorAll('#shapePicker .picker-btn');
    shapeBtns.forEach(btn => {
      const sh = btn.dataset.shape;
      const ok = u.shapes.has(sh);
      btn.classList.toggle('story-locked', !ok);
      if (!ok) btn.title = hintFor('shape', sh);
      else btn.removeAttribute('title');
    });
    if (!u.shapes.has(this.shape)) {
      this.shape = 'square';
      shapeBtns.forEach(b => b.classList.toggle('active', b.dataset.shape === 'square'));
      changed = true;
    }

    // 2. Meshes
    const meshBtns = document.querySelectorAll('#meshPicker .fog-trace-btn');
    meshBtns.forEach(btn => {
      const m = btn.dataset.mesh || 'auto';
      const ok = u.meshes.has(m);
      btn.classList.toggle('story-locked', !ok);
      if (!ok) btn.title = hintFor('mesh', m);
    });
    if (!u.meshes.has(this.mesh)) {
      this.mesh = 'auto';
      meshBtns.forEach(b => b.classList.toggle('active', b.dataset.mesh === 'auto'));
      changed = true;
    }

    // 3. Wall styles
    const wallBtns = document.querySelectorAll('#wallStylePicker .fog-trace-btn');
    wallBtns.forEach(btn => {
      const ws = btn.dataset.wallStyle || 'crisp';
      const ok = u.wallStyles.has(ws);
      btn.classList.toggle('story-locked', !ok);
      if (!ok) btn.title = hintFor('wallStyle', ws);
    });
    if (!u.wallStyles.has(this.wallStyle)) {
      this.wallStyle = 'crisp';
      wallBtns.forEach(b => b.classList.toggle('active', b.dataset.wallStyle === 'crisp'));
      changed = true;
    }

    // 4. Personalities
    const styleBtns = document.querySelectorAll('#stylePicker .picker-btn');
    styleBtns.forEach(btn => {
      const st = btn.dataset.style || 'balanced';
      const ok = u.styles.has(st);
      btn.classList.toggle('story-locked', !ok);
      if (!ok) btn.title = hintFor('style', st);
    });
    if (!u.styles.has(this.style)) {
      this.style = 'balanced';
      styleBtns.forEach(b => b.classList.toggle('active', b.dataset.style === 'balanced'));
      changed = true;
    }

    // 5. Simple non-exclusive modifiers
    const simpleMods = [
      { key: 'loops', id: 'loopsToggle' },
      { key: 'fog', id: 'fogToggle', rowId: 'fogTraceRow' },
      { key: 'shifting', id: 'shiftingToggle' },
      { key: 'catMouse', id: 'catMouseToggle' },
      { key: 'snake', id: 'snakeToggle' },
      { key: 'rotating', id: 'rotatingToggle' },
      { key: 'paintSwirl', id: 'paintSwirlToggle' },
      { key: 'collectibles', id: 'collectiblesToggle', rowId: 'collectiblesRow' },
      { key: 'invisible', id: 'invisibleToggle', rowId: 'invisibleModeRow' }
    ];
    simpleMods.forEach(m => {
      const ok = u.modifiers.has(m.key);
      const cb = document.getElementById(m.id);
      const lbl = cb ? cb.closest('label.loops-toggle') : null;
      if (cb) {
        if (!ok && this[m.key]) {
          this[m.key] = false;
          changed = true;
        }
        cb.checked = Boolean(this[m.key]);
        cb.disabled = !ok;
      }
      if (lbl) {
        if (!lbl.dataset.origTitle) lbl.dataset.origTitle = lbl.title || '';
        lbl.classList.toggle('disabled', !ok);
        lbl.title = ok ? lbl.dataset.origTitle : hintFor('modifier', m.key);
      }
      if (m.rowId) {
        const rEl = document.getElementById(m.rowId);
        if (rEl) rEl.classList.toggle('hidden', !this[m.key]);
      }
    });

    // 6. Mutually exclusive modifiers (Weave, Sliding, Slither Walls, Turnstiles)
    const prevExcl = `${this.weave}|${this.sliding}|${this.slitherWalls}|${this.turnstiles}`;
    if (this._syncExclusiveModifiers) this._syncExclusiveModifiers();
    const nextExcl = `${this.weave}|${this.sliding}|${this.slitherWalls}|${this.turnstiles}`;
    if (prevExcl !== nextExcl) changed = true;

    // 7. Music Tracks (Unlocked per mastered Story World!)
    const musicSelect = document.getElementById('musicTrackSelect');
    const musicBadge = document.getElementById('musicUnlockCount');
    const unlockedTracks = u.musicTracks || new Set(['custom', 'menu', 'map']);
    if (!unlockedTracks.has(this.musicTrack)) {
      this.musicTrack = 'custom';
      changed = true;
    }
    if (musicSelect) {
      musicSelect.innerHTML = '';
      let worldTracksUnlocked = 0;
      MUSIC_TRACK_LIST.forEach(tr => {
        const ok = unlockedTracks.has(tr.id);
        if (tr.worldId > 0 && ok) worldTracksUnlocked++;
        const opt = document.createElement('option');
        opt.value = tr.id;
        opt.disabled = !ok;
        opt.textContent = ok
          ? tr.label
          : `🔒 ${tr.label} (Master W${tr.worldId})`;
        musicSelect.appendChild(opt);
      });
      musicSelect.value = this.musicTrack;
      if (musicBadge) {
        musicBadge.textContent = `${worldTracksUnlocked}/21 Worlds`;
      }
    }

    this.updateDifficulty();
    if (changed && emitChange) {
      this.triggerChange();
    }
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
      this.collectibleCount,
      this.invisible,
      this.invisibleMode,
      this.invisibleTrace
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
        invisible: this.invisible,
        invisibleMode: this.invisibleMode,
        invisibleTrace: this.invisibleTrace,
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
        musicTrack: this.musicTrack,
        visualOnly: Boolean(options.visualOnly)
      });
    }
  }
}
