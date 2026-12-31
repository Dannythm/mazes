import { Grid } from './engine/grid.js?v=3.1.5';
import { MazeGenerator } from './engine/generator.js?v=3.1.3';
import { Renderer2D } from './engine/renderer2d.js?v=3.1.3';
import { analyzeMazeBaseline, evaluateCustomScore } from './engine/scoring.js?v=3.1.3';
import { InputHandler } from './input.js?v=3.1.3';
import { sound } from './audio.js?v=3.1.6';
import { music } from './music.js?v=3.1.6';
import { ProfileManager } from './profiles.js?v=3.1.0';
import { CustomMode } from './modes/customMode.js?v=3.1.6';
import { StoryMode } from './modes/storyMode.js?v=3.1.6';
import { getStoryLevelConfig, getStoryLevelBadges, getStoryWorld, computeProfileUnlocks, computeProfileAchievements, evaluateCustomSolveAchievements, evaluateMechanicSolveAchievements } from './modes/storyCampaign.js?v=3.1.6';
import { APIClient } from './api.js?v=3.1.0';

class App {
  constructor() {
    this.mode = 'custom';
    this.activeProfile = null;
    this.gameStarted = false;

    this.grid = null;
    this.playerCell = null;
    this.pathHistory = [];
    this.visitedSegments = [];
    this.visualPlayerPos = null;
    this.visualWaypoints = [];
    this.visualGoalPos = null;
    this.prevGoalCell = null;
    this.recentShifts = [];
    this.catMouseInterval = null;
    this.snakeInterval = null;
    this.snakeOriginCell = null;
    this.snakeTrail = [];
    this.snakeCaughtFlashTime = 0;
    this.snakeGraceUntil = 0;
    this.fluidPhase = 0;
    this.slideProgress = 0;
    this.slitherProgress = 0;
    this.slitherHeads = [];
    this.slitherTails = [];
    this.turnstileBeatsUntil = 4;
    this.lastRhythmBeat = null;
    this.turnstileAnimStart = 0;
    this.fluidWaveAccum = 0;
    this.fluidLaneTick = 0;
    this.rotationAngle = 0;
    this.catMouseTickCount = 0;
    this.animFrameId = null;
    this.lastAnimTime = 0;
    
    this.moves = 0;
    this.startTime = null;
    this.elapsedTime = 0;
    this.resets = 0;
    this.mouseEscapeSteps = 0;
    this.snakeRespawns = 0;
    this.mazeBaseline = null;
    this.lastCustomScore = null;
    this.timerInterval = null;

    this.itemsGot = 0;
    this.itemsTotal = 0;
    this.nextItemOrder = 1;
    this.goalUnlockAnimStart = 0;
    this.lastLockedSoundTime = 0;
    this.lastWallBumpSoundTime = 0;
    this.lastSnakeHissTime = 0;
    this.lastMouseSqueakTime = 0;
    this.prevDangerLevel = 0;
    this.invisibleRevealedCells = new Set();
    this.invisibleRevealedEdges = new Set();
    this.invisibleWallTimes = new Map();
    this.recentWallBumps = [];
    this.invisibleVictoryReveal = false;
    this._achToastTimer = null;
    this.shakeAmt = 0;
    this.sparks = [];
    this._activeBackdropChapter = 0;

    this.storyConfig = getStoryLevelConfig(1, 1);
    this.customConfig = { shape: 'square', mesh: 'auto', wallStyle: 'crisp', style: 'balanced', challenge: 50, loops: false, weave: false, fog: false, fogTrace: 'none', invisible: false, invisibleMode: 'reveal', invisibleTrace: 'full', shifting: false, catMouse: false, snake: false, sliding: false, slideAxis: 'horiz', slitherWalls: false, turnstiles: false, collectibles: false, collectibleOrder: 'free', collectibleCount: 0, paintSwirl: false, rotating: false, size: 8, seed: '1266974', musicTrack: 'custom' };

    this.initCanvas();
    this.initModes();
    this.initProfileManager();
    this.initNavigation();
    this.initVictoryModal();
    this.initGameOverModal();
    this.initUnlockModal();
    this.initStartOverlay();

    window.addEventListener('resize', () => {
      this.stopPlayerAnimation();
      this.renderer.resize();
      this.render();
    });
  }

  initCanvas() {
    this.canvas = document.getElementById('gameCanvas');
    this.renderer = new Renderer2D(this.canvas);
    this.renderer.resize();

    this.input = new InputHandler(
      this.canvas,
      (cardinalDir, hexDir) => this.handleDirection(cardinalDir, hexDir),
      (pointerX, pointerY) => this.handlePointerDrag(pointerX, pointerY)
    );
  }

  initProfileManager() {
    this.profileMgr = new ProfileManager(
      (p) => {
        this.activeProfile = p;
        if (p) {
          this.renderer.setTheme(p.theme || 'magic');
          this.renderer.setAvatar(p.avatar || 'unicorn');
          if (this.storyMode) this.storyMode.setProfile(p, false);
          if (this.customMode) this.customMode.applyProfileUnlocks(p, true);
        }
        this.render();
        this.syncMusic();
      },
      () => {
        document.getElementById('mainMenu').classList.remove('hidden');
        this.profileMgr.renderMainMenuProfiles();
        this.syncMusic();
      },
      (rec) => {
        if (!rec) return;
        // Switch to Custom Mode and load the exact recorded shape, size, and seed!
        if (this.mode !== 'custom') {
          const btnCustom = document.getElementById('btnCustomMode');
          if (btnCustom) btnCustom.click();
        }
        if (this.customMode) {
          this.customMode.shape = rec.shape || 'square';
          this.customMode.size = rec.size || 8;
          this.customMode.seed = rec.seed || '1266974';
          document.querySelectorAll('#shapePicker .picker-btn').forEach(b => {
            b.classList.toggle('active', b.dataset.shape === this.customMode.shape);
          });
          const slider = document.getElementById('complexitySlider');
          const valLabel = document.getElementById('complexityValue');
          const seedInput = document.getElementById('mazeSeedInput');
          if (slider) slider.value = String(this.customMode.size);
          if (valLabel) valLabel.textContent = `${this.customMode.size}x${this.customMode.size}`;
          if (seedInput) seedInput.value = this.customMode.seed;
          if (this.customMode.syncSlideAxisUI) this.customMode.syncSlideAxisUI();
          this.customMode.updateDifficulty();
          this.customMode.triggerChange();
        }
      }
    );
    this.profileMgr.init();
  }

  initModes() {
    this.customMode = new CustomMode(
      (cfg) => {
        const wasSliding = Boolean(this.customConfig && this.customConfig.sliding);
        const wasTurnstiles = Boolean(this.customConfig && this.customConfig.turnstiles);
        this.customConfig = cfg;
        this.renderer.setWallStyle(cfg.wallStyle || 'crisp');
        this.renderer.setFog(Boolean(cfg.fog));
        this.renderer.setFogTraceMode(cfg.fogTrace || 'none');
        this.renderer.setInvisibleWalls(Boolean(cfg.invisible), cfg.invisibleMode || 'reveal', cfg.invisibleTrace || 'full');
        if (cfg.invisible && cfg.invisibleMode !== 'pure' && this.playerCell && this.invisibleRevealedCells.size === 0) {
          this.revealInvisibleAround(this.playerCell, false);
        }
        this.renderer.setCatMouse(Boolean(cfg.catMouse));
        const cfgChal = typeof cfg.challenge === 'number' ? cfg.challenge : 50;
        this.renderer.setSnake(Boolean(cfg.snake), cfgChal >= 50);
        this.renderer.setShifting(Boolean(cfg.shifting));
        this.renderer.setSliding(Boolean(cfg.sliding));
        this.renderer.setSlitherWalls(Boolean(cfg.slitherWalls));
        this.renderer.setTurnstiles(Boolean(cfg.turnstiles));
        this.renderer.setPaintSwirl(Boolean(cfg.paintSwirl));
        this.renderer.setRotating(Boolean(cfg.rotating));
        if (!cfg.rotating) this.rotationAngle = 0;
        if (!cfg.snake) {
          this.snakeOriginCell = null;
          this.snakeTrail = [];
          this.snakeCaughtFlashTime = 0;
        }
        if (!cfg.slitherWalls) {
          this.slitherProgress = 0;
          this.slitherHeads = [];
          this.slitherTails = [];
        }
        if (!cfg.turnstiles) {
          this.turnstileBeatsUntil = this.getTurnstileBeatPeriod(cfgChal);
          this.turnstileAnimStart = 0;
          if (wasTurnstiles && this.grid && cfg.visualOnly) {
            this.grid.turnstiles = [];
            this.grid.turnstileEdgeKeys = new Set();
            this.grid.ensureMazeConnected(this.playerCell, this.activeMazeHasLoops, this.fluidPhase);
          }
        } else if (this.grid && cfg.visualOnly && (!this.grid.turnstiles || this.grid.turnstiles.length === 0)) {
          this.turnstileBeatsUntil = this.getTurnstileBeatPeriod(cfgChal);
          this.turnstileAnimStart = 0;
          this.grid.initTurnstiles(cfg.challenge);
        }
        if (!cfg.sliding) {
          this.slideProgress = 0;
          if (wasSliding && this.grid && cfg.visualOnly) {
            // Turning Sliding off mid-game freezes the maze cleanly as a 100% connected static maze
            this.grid.ensureMazeConnected(this.playerCell, this.activeMazeHasLoops, this.fluidPhase);
          }
        } else if (this.grid && !this.grid.hasWeave && cfg.visualOnly && !this.grid.slidingInitialized) {
          this.grid.initSlidingLanes(cfg.challenge, cfg.slideAxis);
        }
        if (this.mode === 'custom') {
          if (cfg.visualOnly) {
            if (this.gameStarted && !this.isPaused) {
              this.syncDynamicModes();
            }
            this.render();
            this.syncMusic();
          } else {
            this.startNewMaze();
          }
        }
      },
      () => this.startNewMaze(),
      () => this.resetMaze()
    );

    this.storyMode = new StoryMode(
      (storyCfg) => {
        this.storyConfig = storyCfg;
        if (this.mode === 'story') this.startNewMaze();
      },
      () => this.resetMaze()
    );
    this.storyMode.onMapVisibilityChanged = () => this.syncMusic();

    setTimeout(() => this.startNewMaze(), 100);
  }

  syncMusic() {
    const mainMenu = document.getElementById('mainMenu');
    const menuOpen = Boolean(mainMenu && !mainMenu.classList.contains('hidden'));
    let trackId = 'menu';
    if (!menuOpen) {
      if (this.storyMode && this.storyMode.mapOpen) {
        trackId = 'map';
      } else if (this.mode === 'story') {
        const ch = (this.storyConfig && this.storyConfig.chapter) || 1;
        trackId = `w${ch}`;
      } else {
        trackId = (this.customConfig && this.customConfig.musicTrack) || 'custom';
      }
    }
    music.playTrack(trackId, sound.ctx);
    if (menuOpen || (this.storyMode && this.storyMode.mapOpen)) {
      music.resetIntensity(true);
      music.setRhythmCues({ turnstileBeats: 0, shiftingBeats: 0 });
      this.prevDangerLevel = 0;
    }
  }

  initNavigation() {
    const btnCustom = document.getElementById('btnCustomMode');
    const btnStory = document.getElementById('btnStoryMode');
    const panelCustom = document.getElementById('customControls');
    const panelStory = document.getElementById('storyControls');

    btnCustom.addEventListener('click', () => {
      this.mode = 'custom';
      btnCustom.classList.add('active');
      btnStory.classList.remove('active');
      panelCustom.classList.remove('hidden');
      panelStory.classList.add('hidden');
      if (this.storyMode) this.storyMode.closeWorldMap();
      if (this.customMode) this.customMode.applyProfileUnlocks(this.activeProfile, false);
      this.renderer.setWorldPalette(null);
      this.updateWorldBackdrop(0);
      this.startNewMaze();
    });

    btnStory.addEventListener('click', () => {
      this.mode = 'story';
      btnStory.classList.add('active');
      btnCustom.classList.remove('active');
      panelStory.classList.remove('hidden');
      panelCustom.classList.add('hidden');
      if (this.storyMode) {
        this.storyConfig = this.storyMode.getCurrentLevelConfig();
        this.storyMode.renderLevelGrid();
      }
      this.startNewMaze();
      if (this.storyMode) this.storyMode.openWorldMap();
    });

    const btnMusic = document.getElementById('btnMusicToggle');
    if (btnMusic) {
      const syncMusicBtn = () => {
        const on = music.isEnabled();
        btnMusic.textContent = on ? '🎵' : '🔇';
        btnMusic.classList.toggle('is-muted', !on);
        btnMusic.title = on ? 'Music ON (Click to Mute Music)' : 'Music OFF (Click to Enable Music)';
      };
      syncMusicBtn();
      btnMusic.addEventListener('click', () => {
        sound.init();
        music.toggle(sound.ctx);
        syncMusicBtn();
        if (music.isEnabled()) this.syncMusic();
      });
    }

    // Unlock Web Audio seamlessly on first user gesture (required by iPad Safari & modern browsers!)
    const unlockAudio = () => {
      sound.init();
      music.unlock(sound.ctx);
      this.syncMusic();
    };
    window.addEventListener('pointerdown', unlockAudio, { once: true, passive: true });
    window.addEventListener('touchstart', unlockAudio, { once: true, passive: true });
    window.addEventListener('keydown', unlockAudio, { once: true, passive: true });

    document.getElementById('btnSoundToggle').addEventListener('click', (e) => {
      const enabled = sound.toggle();
      e.target.textContent = enabled ? '🔊' : '🔇';
      e.target.classList.toggle('is-muted', !enabled);
    });

    document.getElementById('btnPauseTimer').addEventListener('click', () => {
      this.togglePauseTimer();
    });

    document.getElementById('btnResumeTimer').addEventListener('click', () => {
      if (this.isPaused) this.togglePauseTimer();
    });

    document.getElementById('btnThemeToggle').addEventListener('click', () => {
      if (!this.activeProfile) return;
      const newTheme = this.activeProfile.theme === 'magic' ? 'space' : 'magic';
      this.activeProfile.theme = newTheme;
      document.body.className = `theme-${newTheme}`;
      this.renderer.setTheme(newTheme);
      this.render();
      if (this.profileMgr && typeof this.profileMgr.saveActiveTheme === 'function') {
        this.profileMgr.saveActiveTheme(newTheme);
      }
    });
  }

  initStartOverlay() {
    const overlay = document.getElementById('startOverlay');
    const btnStart = document.getElementById('btnStartMaze');

    const handleStart = (e) => {
      if (e) e.stopPropagation();
      overlay.classList.add('hidden');
      this.gameStarted = true;
      this.isPaused = false;
      this.startTimer();
    };

    if (btnStart) btnStart.addEventListener('click', handleStart);
    if (overlay) overlay.addEventListener('click', (e) => {
      if (e.target === overlay || e.target.closest('.start-box')) {
        handleStart(e);
      }
    });
  }

  getActiveConfig() {
    return this.mode === 'story' ? this.storyConfig : this.customConfig;
  }

  getAutoCollectibleCount(size = 8, challenge = 50) {
    if (size <= 6) return 3;
    if (size <= 10) return challenge >= 70 ? 5 : 4;
    if (size <= 16) return challenge >= 70 ? 7 : 5;
    if (size <= 26) return challenge >= 70 ? 9 : 7;
    return challenge >= 70 ? 12 : 9;
  }

  isGoalUnlocked() {
    const cfg = this.getActiveConfig();
    if (!cfg || !cfg.collectibles) return true;
    if (this.itemsTotal <= 0) return true;
    return this.itemsGot >= this.itemsTotal;
  }

  updateStartOverlayUI() {
    const titleEl = document.getElementById('startTitle');
    const badgesEl = document.getElementById('startBadges');
    const subEl = document.getElementById('startSubtitle');
    if (this.mode === 'story' && this.storyConfig) {
      const cfg = this.storyConfig;
      if (titleEl) {
        const crown = cfg.isBoss ? '👑 ' : '';
        titleEl.textContent = `${crown}W${cfg.chapter} · Maze ${cfg.level}: ${cfg.worldName} ${cfg.worldIcon}`;
      }
      if (badgesEl) {
        const pills = getStoryLevelBadges(cfg);
        badgesEl.innerHTML = pills.map(p => `<span class="briefing-pill">${p}</span>`).join('');
        badgesEl.classList.remove('hidden');
      }
      if (subEl) {
        subEl.textContent = cfg.debutTip || 'Study the labyrinth, then tap Start when ready!';
      }
    } else {
      if (titleEl) titleEl.textContent = 'READY TO EXPLORE? 🚀';
      if (badgesEl) {
        badgesEl.innerHTML = '';
        badgesEl.classList.add('hidden');
      }
      if (subEl) subEl.textContent = 'Look at the maze, then click Start when ready!';
    }
  }

  startNewMaze() {
    const activeCfg = this.getActiveConfig() || this.customConfig;
    const shape = activeCfg.shape || 'square';
    const mesh = activeCfg.mesh || 'auto';
    const size = activeCfg.size || 8;
    const seed = activeCfg.seed || '1266974';
    const style = activeCfg.style || 'balanced';
    const challenge = typeof activeCfg.challenge === 'number' ? activeCfg.challenge : 50;
    const loops = Boolean(activeCfg.loops);
    const weave = Boolean(activeCfg.weave);

    let items = 0;
    if (activeCfg.collectibles) {
      items = activeCfg.collectibleCount > 0
        ? activeCfg.collectibleCount
        : this.getAutoCollectibleCount(size, challenge);
    }

    const modeOptions = {
      fog: Boolean(activeCfg.fog),
      invisible: Boolean(activeCfg.invisible),
      invisibleMode: activeCfg.invisibleMode || 'reveal',
      invisibleTrace: activeCfg.invisibleTrace || 'full',
      shifting: Boolean(activeCfg.shifting),
      catMouse: Boolean(activeCfg.catMouse),
      snake: Boolean(activeCfg.snake),
      sliding: Boolean(activeCfg.sliding) && !weave,
      slideAxis: activeCfg.slideAxis || null,
      slitherWalls: Boolean(activeCfg.slitherWalls),
      turnstiles: Boolean(activeCfg.turnstiles),
      rotating: Boolean(activeCfg.rotating),
      collectibles: Boolean(activeCfg.collectibles),
      collectibleOrder: activeCfg.collectibleOrder || 'free',
      collectibleCount: activeCfg.collectibleCount || 0
    };

    this.renderer.setWorldPalette(this.mode === 'story' ? (activeCfg.palette || null) : null);
    this.updateWorldBackdrop(this.mode === 'story' ? (activeCfg.chapter || 1) : 0);
    this.shakeAmt = 0;
    this.sparks = [];
    this.renderer.setWallStyle(activeCfg.wallStyle || 'crisp');
    this.renderer.setFog(modeOptions.fog);
    this.renderer.setFogTraceMode(activeCfg.fogTrace || 'none');
    this.renderer.setInvisibleWalls(modeOptions.invisible, modeOptions.invisibleMode, modeOptions.invisibleTrace);
    this.renderer.setCatMouse(modeOptions.catMouse);
    this.renderer.setSnake(modeOptions.snake, challenge >= 50);
    this.renderer.setShifting(modeOptions.shifting);
    this.renderer.setSliding(modeOptions.sliding);
    this.renderer.setSlitherWalls(modeOptions.slitherWalls);
    this.renderer.setTurnstiles(modeOptions.turnstiles);
    this.renderer.setPaintSwirl(Boolean(activeCfg.paintSwirl));
    this.renderer.setRotating(modeOptions.rotating);

    this.activeMazeHasLoops = loops;
    this.grid = new Grid(shape, size, mesh);
    MazeGenerator.generate(this.grid, items, seed, style, challenge, loops, weave, modeOptions);
    this.mazeBaseline = analyzeMazeBaseline(this.grid);
    this.mouseEscapeSteps = 0;
    this.snakeRespawns = 0;
    this.lastCustomScore = null;

    this.playerCell = this.grid.startCell;
    this.pathHistory = [this.playerCell];
    this.visitedSegments = [];
    this.invisibleRevealedCells = new Set();
    this.invisibleRevealedEdges = new Set();
    this.invisibleWallTimes = new Map();
    this.recentWallBumps = [];
    this.invisibleVictoryReveal = false;
    if (modeOptions.invisible && modeOptions.invisibleMode !== 'pure' && this.playerCell) {
      this.revealInvisibleAround(this.playerCell, false);
    }
    this.prevGoalCell = null;
    this.rotationAngle = 0;
    this.snakeOriginCell = null;
    this.snakeTrail = [];
    this.snakeCaughtFlashTime = 0;
    this.snakeGraceUntil = 0;
    this.fluidPhase = 0;
    this.slideProgress = 0;
    this.slitherProgress = 0;
    this.slitherHeads = [];
    this.slitherTails = [];
    this.turnstileBeatsUntil = this.getTurnstileBeatPeriod(challenge);
    this.lastRhythmBeat = null;
    this.turnstileAnimStart = 0;
    this.fluidWaveAccum = 0;
    this.fluidLaneTick = 0;
    if (modeOptions.sliding && this.grid && !this.grid.hasWeave) {
      this.grid.initSlidingLanes(challenge, activeCfg.slideAxis);
    } else if (modeOptions.turnstiles && this.grid && (!this.grid.turnstiles || this.grid.turnstiles.length === 0)) {
      this.grid.initTurnstiles(challenge);
    }
    this.stopDynamicModes();
    this.stopPlayerAnimation();
    const goModal = document.getElementById('gameOverModal');
    if (goModal) goModal.classList.add('hidden');
    this.moves = 0;
    this.resets = 0;
    this.itemsGot = 0;
    this.itemsTotal = (this.grid && typeof this.grid.totalCollectibles === 'number' && items > 0) ? this.grid.totalCollectibles : items;
    this.nextItemOrder = 1;
    this.goalUnlockAnimStart = 0;

    this.gameStarted = false;
    clearInterval(this.timerInterval);
    this.elapsedTime = 0;
    this.isPaused = false;
    document.getElementById('hudTime').textContent = '0.0s';
    const btnPause = document.getElementById('btnPauseTimer');
    if (btnPause) btnPause.textContent = '⏸️';
    this.updateStartOverlayUI();
    document.getElementById('startOverlay').classList.remove('hidden');
    const pauseOverlay = document.getElementById('pauseOverlay');
    if (pauseOverlay) pauseOverlay.classList.add('hidden');

    this.updateHUD();
    this.renderer.resize();
    this.render();
  }

  resetMaze() {
    if (!this.grid) return;
    sound.playReset();
    this.playerCell = this.grid.startCell;
    this.pathHistory = [this.playerCell];
    this.visitedSegments = [];
    this.invisibleRevealedCells = new Set();
    this.invisibleRevealedEdges = new Set();
    this.invisibleWallTimes = new Map();
    this.recentWallBumps = [];
    this.invisibleVictoryReveal = false;
    const resetCfg = this.getActiveConfig() || this.customConfig;
    if (resetCfg.invisible && resetCfg.invisibleMode !== 'pure' && this.playerCell) {
      this.revealInvisibleAround(this.playerCell, false);
    }
    this.prevGoalCell = null;
    this.rotationAngle = 0;
    this.snakeOriginCell = null;
    this.snakeTrail = [];
    this.snakeCaughtFlashTime = 0;
    this.snakeGraceUntil = 0;
    if (this.grid) {
      this.grid.originCell = null;
      this.grid.originTrail = [];
    }
    this.fluidPhase = 0;
    this.slideProgress = 0;
    this.slitherProgress = 0;
    this.slitherHeads = [];
    this.slitherTails = [];
    this.fluidWaveAccum = 0;
    this.fluidLaneTick = 0;
    const activeCfg = this.getActiveConfig() || this.customConfig;
    this.turnstileBeatsUntil = this.getTurnstileBeatPeriod(typeof activeCfg.challenge === 'number' ? activeCfg.challenge : 50);
    this.lastRhythmBeat = null;
    this.turnstileAnimStart = 0;
    if (activeCfg.sliding && this.grid && !this.grid.hasWeave) {
      this.grid.initSlidingLanes(activeCfg.challenge, activeCfg.slideAxis);
    } else if (activeCfg.turnstiles && this.grid) {
      if (this.grid.turnstiles && this.grid.turnstiles.length > 0) {
        this.grid.resetTurnstiles();
      } else {
        this.grid.initTurnstiles(activeCfg.challenge);
      }
    }
    this.stopDynamicModes();
    this.stopPlayerAnimation();
    const goModal = document.getElementById('gameOverModal');
    if (goModal) goModal.classList.add('hidden');
    this.moves = 0;
    this.mouseEscapeSteps = 0;
    this.snakeRespawns = 0;
    this.resets++;
    this.itemsGot = 0;
    this.nextItemOrder = 1;
    this.goalUnlockAnimStart = 0;
    if (this.grid && typeof this.grid.restoreCollectibles === 'function') {
      const restored = this.grid.restoreCollectibles();
      if (restored > 0) this.itemsTotal = restored;
    }

    this.gameStarted = false;
    clearInterval(this.timerInterval);
    this.elapsedTime = 0;
    this.isPaused = false;
    document.getElementById('hudTime').textContent = '0.0s';
    document.getElementById('btnPauseTimer').textContent = '⏸️';
    document.getElementById('startOverlay').classList.remove('hidden');
    document.getElementById('pauseOverlay').classList.add('hidden');

    this.updateHUD();
    this.render();
  }

  togglePauseTimer() {
    this.isPaused = !this.isPaused;
    const btnPause = document.getElementById('btnPauseTimer');
    const overlay = document.getElementById('pauseOverlay');

    if (this.isPaused) {
      clearInterval(this.timerInterval);
      this.stopDynamicModes();
      music.setDucked(true);
      if (btnPause) btnPause.textContent = '▶️';
      if (overlay) overlay.classList.remove('hidden');
    } else {
      music.setDucked(false);
      if (overlay) overlay.classList.add('hidden');
      if (btnPause) btnPause.textContent = '⏸️';
      if (this.gameStarted) {
        this.startTime = Date.now() - (this.elapsedTime * 1000);
        this.timerInterval = setInterval(() => {
          if (this.startTime && this.gameStarted && !this.isPaused) {
            this.elapsedTime = (Date.now() - this.startTime) / 1000;
            document.getElementById('hudTime').textContent = `${this.elapsedTime.toFixed(1)}s`;
          }
        }, 100);
        this.syncDynamicModes();
      }
    }
  }

  startTimer() {
    clearInterval(this.timerInterval);
    this.isPaused = false;
    this.startTime = Date.now();
    this.timerInterval = setInterval(() => {
      if (this.startTime && this.gameStarted && !this.isPaused) {
        this.elapsedTime = (Date.now() - this.startTime) / 1000;
        document.getElementById('hudTime').textContent = `${this.elapsedTime.toFixed(1)}s`;
      }
    }, 100);
    this.syncDynamicModes();
  }

  stopDynamicModes() {
    if (this.catMouseInterval) {
      clearInterval(this.catMouseInterval);
      this.catMouseInterval = null;
    }
    if (this.snakeInterval) {
      clearInterval(this.snakeInterval);
      this.snakeInterval = null;
    }
    this.catMouseTickCount = 0;
    this.prevDangerLevel = 0;
    this.lastRhythmBeat = null;
    music.resetIntensity(false);
    music.setRhythmCues({ turnstileBeats: 0, shiftingBeats: 0 });
  }

  // Dynamic proximity-driven sound design for Snake (dread/heartbeat/hiss) and Cat & Mouse (pursuit/sparkle/squeak)
  updateDynamicAudio({ mouseJustMoved = false, snakeJustMoved = false } = {}) {
    if (!this.gameStarted || this.isPaused || !this.grid || !this.playerCell) {
      music.resetIntensity(false);
      this.prevDangerLevel = 0;
      return;
    }

    const activeCfg = this.getActiveConfig() || this.customConfig;
    const chal = typeof activeCfg.challenge === 'number' ? activeCfg.challenge : 50;
    let danger = 0;
    let chase = 0;

    // 1. Snake Threat Proximity -> scales heartbeat, pulsing bass, urgent hi-hats & tempo
    if (activeCfg.snake && this.snakeOriginCell) {
      let distToSnake = this.grid.getShortestDistance(this.playerCell, this.snakeOriginCell, {
        allowClosedWalls: false,
        maxDist: 12
      });
      // Nightmare Snake (>85%) can carve straight through walls, so blend raw grid distance!
      if (chal > 85) {
        const rawDist = this.grid.getShortestDistance(this.playerCell, this.snakeOriginCell, {
          allowClosedWalls: true,
          maxDist: 10
        });
        if (rawDist < distToSnake) {
          distToSnake = Math.min(distToSnake, rawDist + 1);
        }
      }
      if (distToSnake < 10) {
        danger = distToSnake <= 1 ? 1.0 : Math.pow(1 - (distToSnake - 1) / 9, 1.45);
      }

      // If both Cat & Mouse + Hunting Snake (>50%) are active, also feel urgency as the Snake nears the Mouse!
      if (activeCfg.catMouse && chal > 50 && this.isGoalUnlocked() && this.grid.endCell) {
        const snakeToMouse = this.grid.getShortestDistance(this.snakeOriginCell, this.grid.endCell, {
          allowClosedWalls: chal > 85,
          maxDist: 8
        });
        if (snakeToMouse <= 6) {
          const raceDanger = snakeToMouse <= 1 ? 0.92 : Math.pow(1 - (snakeToMouse - 1) / 5.5, 1.4) * 0.85;
          danger = Math.max(danger, raceDanger);
        }
      }

      // Subtle chilling hiss cue when crossing into close range (with generous cooldown)
      const nowMs = performance.now();
      const crossedCritical = danger >= 0.70 && this.prevDangerLevel < 0.70;
      const sustainedClose = snakeJustMoved && danger >= 0.82 && (nowMs - this.lastSnakeHissTime > 2800);
      if ((crossedCritical && (nowMs - this.lastSnakeHissTime > 1600)) || sustainedClose) {
        this.lastSnakeHissTime = nowMs;
        sound.playSnakeHiss(danger);
      }
    }

    // 2. Cat & Mouse Pursuit Proximity -> scales sparkling octave counter-arp, chase percussion & tempo
    if (activeCfg.catMouse && this.isGoalUnlocked() && this.grid.endCell) {
      const distToMouse = this.grid.getShortestDistance(this.playerCell, this.grid.endCell, {
        allowClosedWalls: false,
        maxDist: 12
      });
      if (distToMouse < 10) {
        chase = distToMouse <= 1 ? 1.0 : Math.pow(1 - (distToMouse - 1) / 9, 1.35);
      }
      // Cute quick squeak when the mouse darts away right under your nose!
      if (mouseJustMoved && distToMouse <= 3) {
        const nowMs = performance.now();
        if (nowMs - this.lastMouseSqueakTime > 1800) {
          this.lastMouseSqueakTime = nowMs;
          sound.playMouseSqueak(Math.max(0.55, chase));
        }
      }
    }

    // 3. Subtle final-stretch lift on the very last Star Hunt collectible
    if (activeCfg.collectibles && this.itemsTotal > 1 && this.itemsGot === this.itemsTotal - 1) {
      chase = Math.max(chase, 0.24);
    }

    this.prevDangerLevel = danger;
    music.setIntensity({ danger, chase });
  }

  trimTrailForClosedEdges(closed) {
    if (!closed || closed.length === 0 || this.pathHistory.length < 2) return;
    const closedKeys = new Set(closed.map(e => (e.from.id < e.to.id ? `${e.from.id}|${e.to.id}` : `${e.to.id}|${e.from.id}`)));
    let cutIdx = -1;
    for (let i = 0; i < this.pathHistory.length - 1; i++) {
      const a = this.pathHistory[i], b = this.pathHistory[i + 1];
      const k = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
      if (closedKeys.has(k)) cutIdx = i;
    }
    if (cutIdx !== -1) {
      this.pathHistory = this.pathHistory.slice(cutIdx + 1);
    }
  }

  syncDynamicModes() {
    this.stopDynamicModes();
    if (!this.gameStarted || this.isPaused || !this.grid) return;

    const activeCfg = this.getActiveConfig() || this.customConfig;
    const chal = typeof activeCfg.challenge === 'number' ? activeCfg.challenge : 50;
    const x = chal / 100;

    // 1. Cat & Mouse timer (mouse evades smoothly through open corridors; speed scales with Challenge)
    if (activeCfg.catMouse) {
      let mouseMs = Math.round(1400 - 1020 * Math.pow(x, 1.1)); // 1.4s (0%) -> 0.85s (50%) -> 0.38s (100%)
      if (this.activeMazeHasLoops) {
        mouseMs = Math.round(mouseMs * (chal >= 75 ? 1.08 : 1.15));
      }
      this.catMouseTickCount = 0;

      this.catMouseInterval = setInterval(() => {
        if (!this.gameStarted || this.isPaused || !this.grid || !this.playerCell) return;
        if (!this.isGoalUnlocked()) return; // Goal Mouse waits to spawn until all Star Hunt stars are collected!
        this.catMouseTickCount++;
        if (this.activeMazeHasLoops && chal < 75 && this.catMouseTickCount % 7 === 0) return;

        const oldPos = this.visualGoalPos || this.renderer.getCellScreenPos(this.grid.endCell, this.grid);
        const activeSnakeThreat = (activeCfg.snake && chal > 50) ? this.snakeOriginCell : null;
        const res = this.grid.stepCatAndMouseGoal(this.playerCell, this.prevGoalCell, chal, activeSnakeThreat);
        if (res.moved) {
          this.mouseEscapeSteps++;
          this.prevGoalCell = res.from;
          this.visualGoalPos = oldPos;
          this.updateDynamicAudio({ mouseJustMoved: true });
          this.startPlayerAnimation();
        }
      }, mouseMs);
    }

    // 2. Maze Snake (3-Tier Progression):
    if (activeCfg.snake) {
      const huntMouse = Boolean(activeCfg.catMouse && chal > 50);
      const isFreshSpawn = !this.grid.originCell;
      if (isFreshSpawn) {
        this.grid.initOriginShift(this.playerCell, null, huntMouse);
      }
      this.snakeOriginCell = this.grid.originCell;
      this.snakeTrail = this.grid.originTrail ? this.grid.originTrail.slice() : [];

      const cellCount = Math.max(16, this.grid.cells.length);
      const sizeFactor = 1 + 0.55 * Math.max(0, 1 - Math.sqrt(cellCount / 225));
      let baseSnakeMs;
      if (chal > 85) {
        const nightNorm = Math.min(1, (chal - 85) / 15);
        baseSnakeMs = 345 - 70 * nightNorm;
      } else {
        baseSnakeMs = 520 - 255 * Math.pow(x, 1.1);
      }
      let snakeMs = baseSnakeMs * sizeFactor;
      if (huntMouse) {
        snakeMs *= (chal > 85 ? 1.32 : 1.18);
      }
      snakeMs = Math.round(Math.max(195, snakeMs));

      if (isFreshSpawn || !this.snakeGraceUntil) {
        const graceMs = chal > 85 ? (huntMouse ? 1100 : 850) : 450;
        this.snakeGraceUntil = performance.now() + graceMs;
      }

      this.snakeInterval = setInterval(() => {
        if (!this.gameStarted || this.isPaused || !this.grid) return;
        if (this.snakeGraceUntil && performance.now() < this.snakeGraceUntil) return;
        const { opened, closed, origin, trail, caughtPlayer, caughtMouse } = this.grid.stepOriginShift(
          1,
          this.playerCell,
          this.pathHistory,
          chal,
          Boolean(activeCfg.catMouse && this.isGoalUnlocked()),
          Boolean(activeCfg.sliding),
          this.slideProgress
        );
        this.snakeOriginCell = origin;
        this.snakeTrail = trail || [];
        if (closed.length > 0) this.trimTrailForClosedEdges(closed);

        if (opened.length > 0 || closed.length > 0) {
          const now = performance.now();
          opened.forEach(e => this.recentShifts.push({ from: e.from, to: e.to, type: 'open', time: now }));
          closed.forEach(e => this.recentShifts.push({ from: e.from, to: e.to, type: 'close', time: now }));
          if (this.recentShifts.length > 48) {
            this.recentShifts = this.recentShifts.slice(-48);
          }
        }

        if (caughtMouse) {
          this.handleGameOver(
            '🐍 THE SNAKE ATE THE MOUSE!',
            'The maze snake reached the mouse before you did! Race faster next time!'
          );
          return;
        }
        if (caughtPlayer) {
          this.handleSnakeCatch();
          return;
        }
        this.updateDynamicAudio({ snakeJustMoved: true });
        this.startPlayerAnimation();
      }, snakeMs);
    }

    // 3. Initialize Sliding Lanes or Living Wall-Snakes if enabled
    if (activeCfg.sliding && !this.grid.hasWeave && !this.grid.slidingInitialized) {
      this.grid.initSlidingLanes(chal, activeCfg.slideAxis);
    }
    if (activeCfg.slitherWalls) {
      if (!this.grid.wallSnakes || this.grid.wallSnakesDirty) {
        this.grid.initLivingWallSnakes();
      }
      if (this.slitherHeads.length === 0 && this.slitherTails.length === 0) {
        const res = this.grid.stepLivingWallSnakes(this.playerCell, this.pathHistory, chal);
        this.slitherHeads = res.heads;
        this.slitherTails = res.tails;
        this.slitherProgress = 0;
        this.trimTrailForClosedEdges(res.closed);
      }
    }

    const tBeats = (activeCfg.turnstiles && !activeCfg.sliding) ? this.getTurnstileBeatPeriod(chal) : 0;
    const sBeats = activeCfg.shifting ? this.getShiftingBeatPeriod(chal) : 0;
    music.setRhythmCues({ turnstileBeats: tBeats, shiftingBeats: sBeats });
    this.lastRhythmBeat = music.getBeatCount();
    this.turnstileBeatsUntil = tBeats > 0 ? tBeats : 4;

    if (activeCfg.shifting || activeCfg.turnstiles || activeCfg.sliding || activeCfg.slitherWalls || activeCfg.paintSwirl || activeCfg.rotating) {
      this.startPlayerAnimation();
    }
    this.updateDynamicAudio();
  }

  // Returns live open neighbors (uses dynamic cross-lane doorway alignment when Sliding is active!)
  getLiveOpenNeighbors(cell) {
    if (!cell || !this.grid) return [];
    const activeCfg = this.getActiveConfig() || this.customConfig;
    if (activeCfg.sliding && !this.grid.hasWeave) {
      return this.grid.getSlidingOpenNeighbors(cell, this.slideProgress);
    }
    const list = [];
    for (let [dir, nb] of cell.neighbors.entries()) {
      if (nb && cell.walls.get(dir) === false) {
        list.push({ dir, neighbor: nb });
      }
    }
    return list;
  }

  updateWorldBackdrop(chapter) {
    const ch = (this.mode === 'story' && chapter >= 1 && chapter <= 21) ? chapter : 0;
    const imgEl = document.getElementById('worldBackdropImg');
    const desiredSrc = ch > 0 ? `assets/worlds/w${ch}.jpg` : 'assets/splash_bg.jpg?v=3.1.2';
    const key = ch > 0 ? `w${ch}` : 'custom_splash';
    if (imgEl && this._activeBackdropKey !== key) {
      this._activeBackdropKey = key;
      imgEl.src = desiredSrc;
    }
    document.body.classList.add('has-world-backdrop');
    if (this.renderer) this.renderer.setHasWorldBackdrop(true);
    music.setDucked(false);
    this.syncMusic();
  }

  triggerShake(amount = 6) {
    this.shakeAmt = Math.max(this.shakeAmt, amount);
    this.startPlayerAnimation();
  }

  spawnSparkles(cell, count = 14, colors = null) {
    if (!cell || !this.renderer || !this.grid) return;
    const pos = this.renderer.getCellScreenPos(cell, this.grid);
    if (!pos) return;
    const pal = colors || ['#ffd700', '#fff3a1', '#00cec9', '#ffffff'];
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = 45 + Math.random() * 115;
      const life = 0.34 + Math.random() * 0.28;
      this.sparks.push({
        x: pos.x,
        y: pos.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life,
        maxLife: life,
        size: 3.2 + Math.random() * 3.0,
        color: pal[i % pal.length]
      });
    }
    if (this.sparks.length > 72) {
      this.sparks = this.sparks.slice(-72);
    }
    this.startPlayerAnimation();
  }

  handleGameOver(bannerText, subtitleText) {
    if (!this.gameStarted) return;
    music.setDucked(true);
    sound.playCaught();
    this.gameStarted = false;
    clearInterval(this.timerInterval);
    this.stopDynamicModes();
    this.stopPlayerAnimation();
    this.triggerShake(9.0);
    this.render();

    const modal = document.getElementById('gameOverModal');
    const banner = document.getElementById('gameOverBanner');
    const sub = document.getElementById('gameOverSubtitle');
    const goMoves = document.getElementById('goMoves');
    const goTime = document.getElementById('goTime');
    if (banner) banner.textContent = bannerText;
    if (sub) sub.textContent = subtitleText;
    if (goMoves) goMoves.textContent = this.moves;
    if (goTime) goTime.textContent = `${this.elapsedTime.toFixed(1)}s`;
    if (modal) modal.classList.remove('hidden');
  }

  handleSnakeCatch() {
    if (!this.gameStarted || !this.grid) return;
    const activeCfg = this.getActiveConfig() || this.customConfig;
    const chal = typeof activeCfg.challenge === 'number' ? activeCfg.challenge : 50;

    if (chal >= 50) {
      // Higher Challenge (>= 50%): Game Over modal
      this.handleGameOver(
        '🐍 CAUGHT BY THE SNAKE!',
        'The corridor snake tracked you down! Can you outrun it next time?'
      );
    } else {
      // Kids Mode (< 50%): Respawn at Start, reset trail, teleport snake safely away, timer keeps running
      sound.playCaught();
      this.snakeRespawns++;
      this.playerCell = this.grid.startCell;
      this.pathHistory = [this.playerCell];
      this.visualPlayerPos = null;
      this.visualWaypoints = [];
      this.snakeCaughtFlashTime = performance.now();
      this.grid.initOriginShift(this.playerCell);
      this.snakeOriginCell = this.grid.originCell;
      this.snakeTrail = this.grid.originTrail ? this.grid.originTrail.slice() : [];
      this.updateDynamicAudio();
      this.triggerShake(7.5);
    }
  }

  handlePointerDrag(screenX, screenY) {
    if (!this.gameStarted || this.isPaused || !this.grid || !this.playerCell) return false;

    // Inverse-transform screen pointer through Rotation + Fluid wave into maze-local coordinates
    const localPt = this.renderer.screenToLocal(screenX, screenY, this.grid);
    const pointerX = localPt.x;
    const pointerY = localPt.y;

    let stepCount = 0;
    const maxStepsPerFrame = 4;
    const visitedThisTick = new Set([this.playerCell]);

    while (stepCount < maxStepsPerFrame) {
      const currentPos = this.renderer.getCellScreenPos(this.playerCell, this.grid);
      const currDist = Math.hypot(pointerX - currentPos.x, pointerY - currentPos.y);

      if (currDist < 8) break;

      const openNeighbors = [];
      let sumStep = 0;
      for (let { neighbor } of this.getLiveOpenNeighbors(this.playerCell)) {
        const pos = this.renderer.getCellScreenPos(neighbor, this.grid);
        const stepLen = Math.hypot(pos.x - currentPos.x, pos.y - currentPos.y);
        sumStep += stepLen;
        const segDx = pos.x - currentPos.x;
        const segDy = pos.y - currentPos.y;
        const projT = stepLen > 1
          ? ((pointerX - currentPos.x) * segDx + (pointerY - currentPos.y) * segDy) / (stepLen * stepLen)
          : 0;
        const dot = (stepLen > 1 && currDist > 0)
          ? ((pointerX - currentPos.x) * segDx + (pointerY - currentPos.y) * segDy) / (stepLen * currDist)
          : 0;
        openNeighbors.push({
          neighbor,
          pos,
          stepLen,
          projT,
          dot,
          distToPointer: Math.hypot(pointerX - pos.x, pointerY - pos.y),
          isPrev: (this.pathHistory.length >= 2 && neighbor === this.pathHistory[this.pathHistory.length - 2])
        });
      }
      if (openNeighbors.length === 0) break;

      const avgStep = Math.max(12, sumStep / openNeighbors.length);
      const fwdHysteresis = Math.max(4, avgStep * 0.14);
      const backHysteresis = Math.max(6, avgStep * 0.22);
      let nextStep = null;

      // Stage 1: Bounded local open-path pursuit (smoothly rounds corners & star tips
      // up to 4 open hops away whenever the finger is clearly closer to a reachable cell ahead)
      const maxLookahead = 4;
      const bfsQueue = [{ cell: this.playerCell, pos: currentPos, depth: 0, pathPx: 0, firstStep: null }];
      const bfsSeen = new Set([this.playerCell]);
      let bfsHead = 0;
      let bestLocal = null;

      while (bfsHead < bfsQueue.length) {
        const node = bfsQueue[bfsHead++];
        if (node.depth > 0) {
          const dPtr = Math.hypot(pointerX - node.pos.x, pointerY - node.pos.y);
          if (!bestLocal || dPtr < bestLocal.dPtr) {
            bestLocal = { ...node, dPtr };
          }
        }
        if (node.depth >= maxLookahead) continue;

        for (let { neighbor: nb } of this.getLiveOpenNeighbors(node.cell)) {
          if (nb && !bfsSeen.has(nb)) {
            bfsSeen.add(nb);
            const nbPos = this.renderer.getCellScreenPos(nb, this.grid);
            const segPx = Math.hypot(nbPos.x - node.pos.x, nbPos.y - node.pos.y);
            bfsQueue.push({
              cell: nb,
              pos: nbPos,
              depth: node.depth + 1,
              pathPx: node.pathPx + segPx,
              firstStep: node.firstStep || nb
            });
          }
        }
      }

      if (bestLocal && bestLocal.firstStep && !visitedThisTick.has(bestLocal.firstStep)) {
        const firstIsPrev = (this.pathHistory.length >= 2 && bestLocal.firstStep === this.pathHistory[this.pathHistory.length - 2]);
        const neededMargin = firstIsPrev ? backHysteresis : fwdHysteresis;
        const captureRadius = Math.max(20, avgStep * 0.95);
        const chordPx = Math.hypot(bestLocal.pos.x - currentPos.x, bestLocal.pos.y - currentPos.y);
        const efficientPath = bestLocal.pathPx <= Math.max(avgStep * 2.5, chordPx * 2.4 + avgStep);
        if (bestLocal.dPtr < currDist - neededMargin && bestLocal.dPtr <= captureRadius && efficientPath) {
          nextStep = bestLocal.firstStep;
        }
      }

      // Stage 2: Hysteresis-locked directional corridor glide
      // Only advances when projection t > 0.56 (0.62 for backtrack), guaranteeing the pointer
      // is strictly closer to the target cell than the current cell (zero jitter/bounce).
      if (!nextStep) {
        let bestDirCandidate = null;
        let bestScore = -Infinity;

        for (let item of openNeighbors) {
          if (visitedThisTick.has(item.neighbor) || item.stepLen < 1) continue;
          const minT = item.isPrev ? 0.62 : 0.56;
          if (item.projT <= minT) continue;
          // Prefer best directional alignment; tie-break slightly against immediate backtrack
          const score = item.dot - (item.isPrev ? 0.08 : 0);
          if (score > bestScore) {
            bestScore = score;
            bestDirCandidate = item;
          }
        }

        if (bestDirCandidate && bestDirCandidate.dot > 0.20) {
          nextStep = bestDirCandidate.neighbor;
        }
      }

      if (nextStep) {
        visitedThisTick.add(nextStep);
        this.moveToCell(nextStep);
        stepCount++;
        if (!this.gameStarted) break; // Victory reached
      } else {
        if (stepCount === 0 && currDist > 16) {
          const activeCfg = this.getActiveConfig() || this.customConfig;
          if (activeCfg && activeCfg.invisible) {
            this.registerWallBump(this.playerCell, {
              x: (pointerX - currentPos.x) / currDist,
              y: (pointerY - currentPos.y) / currDist
            });
          }
        }
        break;
      }
    }

    return stepCount > 0;
  }

  handleDirection(rawDir, hexDir) {
    if (!this.gameStarted || this.isPaused || !this.grid || !this.playerCell) return;

    let targetVec = { x: 0, y: 0 };
    switch (rawDir) {
      case 'up': targetVec = { x: 0, y: -1 }; break;
      case 'down': targetVec = { x: 0, y: 1 }; break;
      case 'left': targetVec = { x: -1, y: 0 }; break;
      case 'right': targetVec = { x: 1, y: 0 }; break;
      case 'up-left': targetVec = { x: -0.707, y: -0.707 }; break;
      case 'up-right': targetVec = { x: 0.707, y: -0.707 }; break;
      case 'down-left': targetVec = { x: -0.707, y: 0.707 }; break;
      case 'down-right': targetVec = { x: 0.707, y: 0.707 }; break;
    }

    const activeCfg = this.getActiveConfig() || this.customConfig;
    const isSlidingCustom = (Boolean(activeCfg.sliding) && !this.grid.hasWeave);
    if (!isSlidingCustom && this.grid.meshType === 'square' && Math.abs(this.rotationAngle) < 0.25) {
      if (this.playerCell.walls.get(rawDir) === false) {
        const neighbor = this.playerCell.neighbors.get(rawDir);
        if (neighbor) {
          this.moveToCell(neighbor);
          return;
        }
      }
    }

    // Keep keyboard/swipe directions screen-aligned when the maze is rotating
    targetVec = this.renderer.screenDirToLocal(targetVec.x, targetVec.y, this.grid);

    const currentPos = this.renderer.getCellScreenPos(this.playerCell, this.grid);
    const openNeighbors = [];

    for (let { dir, neighbor } of this.getLiveOpenNeighbors(this.playerCell)) {
      if (isSlidingCustom && this.grid.meshType === 'square' && Math.abs(this.rotationAngle) < 0.25 && dir === rawDir) {
        this.moveToCell(neighbor);
        return;
      }
      const neighborPos = this.renderer.getCellScreenPos(neighbor, this.grid);
      const vx = neighborPos.x - currentPos.x;
      const vy = neighborPos.y - currentPos.y;
      const len = Math.hypot(vx, vy);
      if (len > 0) {
        const nx = vx / len;
        const ny = vy / len;
        const dot = nx * targetVec.x + ny * targetVec.y;
        openNeighbors.push({ neighbor, dot, isPrev: (this.pathHistory.length >= 2 && neighbor === this.pathHistory[this.pathHistory.length - 2]) });
      }
    }

    let bestNeighbor = null;
    let maxScore = -Infinity;
    const isPolarOrAngled = this.grid.meshType !== 'square';

    for (let item of openNeighbors) {
      if (item.dot <= 0.10) continue;
      // On polar/hex/triangle junctions, gently deprioritize immediate backtracking when a
      // forward corridor aligns well so pressing an arrow key enters diagonal radial doors cleanly
      const backPenalty = (isPolarOrAngled && item.isPrev && item.dot < 0.94) ? 0.22 : 0;
      const score = item.dot - backPenalty;
      if (score > maxScore) {
        maxScore = score;
        bestNeighbor = item.neighbor;
      }
    }

    if (!bestNeighbor && this.grid.meshType === 'triangle') {
      // 2-hop lookahead for triangle meshes: e.g. pressing Up from an upright triangle
      // smoothly steps into an adjacent inverted triangle that actually has an open Up doorway!
      let bestTwoHop = null;
      let bestTwoDot = 0.35;
      for (let item of openNeighbors) {
        for (let { neighbor: nb2 } of this.getLiveOpenNeighbors(item.neighbor)) {
          if (!nb2 || nb2 === this.playerCell) continue;
          const pos2 = this.renderer.getCellScreenPos(nb2, this.grid);
          const vx2 = pos2.x - currentPos.x;
          const vy2 = pos2.y - currentPos.y;
          const len2 = Math.hypot(vx2, vy2);
          if (len2 > 1) {
            const dot2 = (vx2 / len2) * targetVec.x + (vy2 / len2) * targetVec.y;
            const score2 = dot2 - (item.isPrev ? 0.12 : 0);
            if (score2 > bestTwoDot) {
              bestTwoDot = score2;
              bestTwoHop = item.neighbor;
            }
          }
        }
      }
      if (bestTwoHop) bestNeighbor = bestTwoHop;
    }

    if (!bestNeighbor && !(activeCfg && activeCfg.invisible)) {
      const nonBackNeighbors = openNeighbors.filter(n => !n.isPrev);
      if (nonBackNeighbors.length === 1 && nonBackNeighbors[0].dot > -0.5) {
        bestNeighbor = nonBackNeighbors[0].neighbor;
      }
    }

    if (bestNeighbor) {
      this.moveToCell(bestNeighbor);
    } else if (activeCfg && activeCfg.invisible) {
      this.registerWallBump(this.playerCell, targetVec);
    }
  }

  revealInvisibleAround(cell, recordGlow = true) {
    if (!cell) return;
    this.invisibleRevealedCells.add(cell);
    if (!recordGlow) return;
    const now = performance.now();
    for (let [dir, nb] of cell.neighbors.entries()) {
      if (nb && cell.walls.get(dir) !== false) {
        const key = cell.id < nb.id ? `${cell.id}|${nb.id}` : `${nb.id}|${cell.id}`;
        this.invisibleWallTimes.set(key, { a: cell, b: nb, dir, time: now });
      }
    }
    if (this.invisibleWallTimes.size > 180) {
      for (let [k, v] of this.invisibleWallTimes.entries()) {
        if (now - v.time > 2700) this.invisibleWallTimes.delete(k);
      }
    }
  }

  registerWallBump(cell, targetVec) {
    if (!cell || !targetVec || !this.renderer || !this.grid) return;
    const curPos = this.renderer.getCellScreenPos(cell, this.grid);
    let bestBlocked = null;
    let bestDot = 0.48;
    for (let [dir, nb] of cell.neighbors.entries()) {
      if (!nb || cell.walls.get(dir) === false) continue;
      const nbPos = this.renderer.getCellScreenPos(nb, this.grid);
      const dx = nbPos.x - curPos.x;
      const dy = nbPos.y - curPos.y;
      const len = Math.hypot(dx, dy);
      if (len < 1) continue;
      const dot = (dx / len) * targetVec.x + (dy / len) * targetVec.y;
      if (dot > bestDot) {
        bestDot = dot;
        bestBlocked = { dir, nb };
      }
    }
    if (!bestBlocked) return;

    const now = performance.now();
    const key = cell.id < bestBlocked.nb.id ? `${cell.id}|${bestBlocked.nb.id}` : `${bestBlocked.nb.id}|${cell.id}`;
    this.invisibleRevealedEdges.add(key);
    this.invisibleWallTimes.set(key, { a: cell, b: bestBlocked.nb, dir: bestBlocked.dir, time: now });

    const lastSame = this.recentWallBumps.find(b =>
      ((b.a === cell && b.b === bestBlocked.nb) || (b.a === bestBlocked.nb && b.b === cell)) &&
      (now - b.time) < 120
    );
    if (!lastSame) {
      this.recentWallBumps.push({ a: cell, b: bestBlocked.nb, time: now });
      if (this.recentWallBumps.length > 24) {
        this.recentWallBumps = this.recentWallBumps.slice(-24);
      }
    }
    if (now - this.lastWallBumpSoundTime >= 165) {
      this.lastWallBumpSoundTime = now;
      sound.playWallBump();
    }
    this.triggerShake(5.5);
  }

  moveToCell(cell) {
    const prevCell = this.playerCell;
    if (prevCell && !this.visualPlayerPos && this.renderer && this.grid) {
      this.visualPlayerPos = this.renderer.getCellScreenPos(prevCell, this.grid);
    }

    if (prevCell && prevCell !== cell) {
      this.visitedSegments.push({ from: prevCell, to: cell });
    }

    const isBacktrack = (this.pathHistory.length >= 2 && cell === this.pathHistory[this.pathHistory.length - 2]);
    const loopIdx = (!isBacktrack && this.activeMazeHasLoops) ? this.pathHistory.indexOf(cell) : -1;
    this.playerCell = cell;

    // Immediate backtrack or closed loop cleanup
    if (isBacktrack) {
      this.pathHistory.pop();
      // Drop any pending forward waypoints so backtrack glides cleanly without detouring
      this.visualWaypoints = [cell];
    } else if (loopIdx !== -1) {
      // Player walked full circle around a loop back onto their own trail: trim the redundant loop
      this.pathHistory = this.pathHistory.slice(0, loopIdx + 1);
      this.visualWaypoints = [cell];
    } else if (this.pathHistory[this.pathHistory.length - 1] !== cell) {
      this.pathHistory.push(cell);
      this.visualWaypoints.push(cell);
      if (this.visualWaypoints.length > 6) {
        this.visualWaypoints = this.visualWaypoints.slice(-6);
      }
    }

    this.moves++;
    sound.playStep();

    const activeCfg = this.getActiveConfig() || this.customConfig;
    if (activeCfg.invisible) {
      if (activeCfg.invisibleMode !== 'pure') {
        this.revealInvisibleAround(cell, true);
      }
    }
    if (cell.hasItem) {
      const ordered = Boolean(activeCfg.collectibles && activeCfg.collectibleOrder === 'ordered');
      if (!ordered || cell.itemOrder === this.nextItemOrder) {
        cell.hasItem = false;
        this.itemsGot++;
        if (ordered) this.nextItemOrder++;
        const justUnlocked = Boolean(activeCfg.collectibles && this.itemsTotal > 0 && this.itemsGot === this.itemsTotal);
        if (justUnlocked) {
          this.goalUnlockAnimStart = performance.now();
          if (this.grid.endCell === cell && this.grid.cells.length > 1) {
            let bestFar = null;
            let bestD = -1;
            const pPos = this.renderer.getCellScreenPos(cell, this.grid);
            for (let i = 0; i < this.grid.cells.length; i++) {
              const cand = this.grid.cells[i];
              if (cand === cell || cand.isOver || cand.isUnder) continue;
              const cPos = this.renderer.getCellScreenPos(cand, this.grid);
              const d = Math.hypot(cPos.x - pPos.x, cPos.y - pPos.y);
              if (d > bestD) { bestD = d; bestFar = cand; }
            }
            if (bestFar) this.grid.endCell = bestFar;
          }
          sound.playGoalUnlock();
          this.spawnSparkles(this.grid.endCell || cell, 22, ['#ffd700', '#00cec9', '#81ecec', '#ffffff']);
        } else {
          sound.playPickup();
          this.spawnSparkles(cell, 14, ['#ffd700', '#fff3a1', '#ffffff', '#fdcb6e']);
        }
      } else {
        const nowMs = performance.now();
        if (nowMs - this.lastLockedSoundTime > 260) {
          this.lastLockedSoundTime = nowMs;
          sound.playLockedStep();
        }
      }
    }

    this.updateHUD();

    if (cell === this.grid.endCell && this.isGoalUnlocked()) {
      this.stopPlayerAnimation();
      this.render();
      this.handleVictory();
      return;
    }

    this.startPlayerAnimation();

    // Check if the player walked directly into the Maze Snake head
    if (activeCfg.snake && this.snakeOriginCell === cell) {
      this.handleSnakeCatch();
      return;
    }
    this.updateDynamicAudio();
  }

  getTurnstileBeatPeriod(chal = 50) {
    if (chal >= 80) return 2;
    if (chal >= 55) return 4;
    if (chal >= 25) return 6;
    return 8;
  }

  getShiftingBeatPeriod(chal = 50) {
    if (chal >= 80) return 2;
    if (chal >= 55) return 3;
    if (chal >= 25) return 4;
    return 6;
  }

  stopPlayerAnimation() {
    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
    this.visualPlayerPos = null;
    this.visualWaypoints = [];
    this.visualGoalPos = null;
    this.recentShifts = [];
  }

  startPlayerAnimation() {
    if (!this.renderer || !this.grid || !this.playerCell) {
      this.render();
      return;
    }
    const initCfg = this.getActiveConfig() || this.customConfig;
    const continuousMotion = (this.gameStarted && !this.isPaused && (initCfg.shifting || initCfg.turnstiles || initCfg.sliding || initCfg.slitherWalls || initCfg.paintSwirl || initCfg.rotating));
    const hasFlash = (this.snakeCaughtFlashTime > 0 && (performance.now() - this.snakeCaughtFlashTime) <= 980);
    const hasTurnstileAnim = (this.turnstileAnimStart > 0 && (performance.now() - this.turnstileAnimStart) <= 260);
    const hasGoalPop = (this.goalUnlockAnimStart > 0 && (performance.now() - this.goalUnlockAnimStart) <= 720);
    const hasInvFx = Boolean(initCfg.invisible && (this.recentWallBumps.length > 0 || (this.invisibleWallTimes && this.invisibleWallTimes.size > 0 && (initCfg.invisibleMode === 'pulse' || initCfg.invisibleMode === 'reveal'))));
    const hasWork = Boolean(this.visualPlayerPos || this.visualGoalPos || this.recentShifts.length > 0 || continuousMotion || hasFlash || hasTurnstileAnim || hasGoalPop || hasInvFx);
    if (!hasWork) {
      this.render();
      return;
    }
    if (this.animFrameId) return; // Unified animation loop already running

    this.lastAnimTime = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastAnimTime) / 1000));
      this.lastAnimTime = now;

      if (!this.grid || !this.playerCell) {
        this.animFrameId = null;
        return;
      }

      const activeCfg = this.getActiveConfig() || this.customConfig;
      const liveDynamic = (this.gameStarted && !this.isPaused);
      const chal = typeof activeCfg.challenge === 'number' ? activeCfg.challenge : 50;
      const chalNorm = chal / 100;

      // 0a. Advance continuous Rotation angle
      if (liveDynamic && activeCfg.rotating) {
        const baseRadPerSec = 0.10 + 0.44 * Math.pow(chalNorm, 1.3);
        const dirMod = chalNorm >= 0.75 ? Math.cos(this.elapsedTime * 0.22) : 1.0;
        this.rotationAngle += dt * baseRadPerSec * (chalNorm >= 0.75 ? (0.35 + 0.85 * dirMod) : 1.0);
      }

      // 0b. Advance shared organic fluid phase (for Shifting Waves, Sliding tracks, or Paint Swirl)
      if (liveDynamic && (activeCfg.shifting || activeCfg.sliding || activeCfg.paintSwirl)) {
        const phaseSpeed = 0.72 + 1.35 * Math.pow(chalNorm, 1.15);
        this.fluidPhase += dt * phaseSpeed;
      }

      // 0c. Beat-Synced Turnstiles & Shifting Waves (locked to the music's beat clock!)
      if (liveDynamic && (activeCfg.shifting || (activeCfg.turnstiles && !activeCfg.sliding))) {
        const beat = music.getBeatCount();
        if (this.lastRhythmBeat === null) {
          this.lastRhythmBeat = beat;
        }
        if (beat !== this.lastRhythmBeat) {
          this.lastRhythmBeat = beat;

          if (activeCfg.turnstiles && !activeCfg.sliding && this.grid.turnstiles && this.grid.turnstiles.length > 0) {
            const tPeriod = this.getTurnstileBeatPeriod(chal);
            const mod = beat % tPeriod;
            this.turnstileBeatsUntil = mod === 0 ? tPeriod : (tPeriod - mod);
            if (mod === 0) {
              const tRes = this.grid.stepTurnstiles(this.playerCell);
              if (tRes && tRes.rotatedCount > 0) {
                this.trimTrailForClosedEdges(tRes.closed);
                this.turnstileAnimStart = performance.now();
                sound.playTurnstile();
              }
            }
          }

          if (activeCfg.shifting) {
            const sPeriod = this.getShiftingBeatPeriod(chal);
            if ((beat % sPeriod) === 0) {
              this.fluidLaneTick++;
              const { opened, closed } = this.grid.stepFluidWaveLanes(
                this.fluidPhase,
                this.fluidLaneTick,
                this.playerCell,
                this.pathHistory,
                chal,
                this.activeMazeHasLoops
              );
              this.trimTrailForClosedEdges(closed);
              const tNow = performance.now();
              opened.forEach(e => this.recentShifts.push({ from: e.from, to: e.to, type: 'open', time: tNow }));
              closed.forEach(e => this.recentShifts.push({ from: e.from, to: e.to, type: 'close', time: tNow }));
              if (this.recentShifts.length > 80) {
                this.recentShifts = this.recentShifts.slice(-80);
              }
              sound.playShiftPulse();
            }
          }
        }
      }

      // 0d. Physical Sliding Walls
      if (liveDynamic && activeCfg.sliding && !this.grid.hasWeave) {
        if (!this.grid.slidingInitialized) this.grid.initSlidingLanes(chal, activeCfg.slideAxis);
        const slidePeriodSec = 2.15 - 1.40 * Math.pow(chalNorm, 1.1);
        this.slideProgress += dt / Math.max(0.45, slidePeriodSec);
        if (this.slideProgress >= 1.0) {
          this.slideProgress -= 1.0;
          const res = this.grid.stepSlidingLanes(this.playerCell, this.pathHistory);
          if (res.nextPlayerCell) {
            this.playerCell = res.nextPlayerCell;
            this.pathHistory = res.shiftedPathHistory || [this.playerCell];
            this.visualPlayerPos = null;
            this.visualWaypoints = [];
            this.visualGoalPos = null;
          }
          if (this.playerCell === this.grid.endCell && this.isGoalUnlocked()) {
            this.stopPlayerAnimation();
            this.render();
            this.handleVictory();
            return;
          }
          if (activeCfg.snake && this.snakeOriginCell === this.playerCell) {
            this.handleSnakeCatch();
            if (!this.gameStarted) return;
          }
        }
      }

      // 0e. Living Wall-Snakes
      if (liveDynamic && activeCfg.slitherWalls) {
        const slitherPeriodSec = 1.15 - 0.78 * Math.pow(chalNorm, 1.1);
        this.slitherProgress += dt / Math.max(0.24, slitherPeriodSec);
        if (this.slitherProgress >= 1.0) {
          this.slitherProgress -= 1.0;
          const res = this.grid.stepLivingWallSnakes(this.playerCell, this.pathHistory, chal);
          this.slitherHeads = res.heads;
          this.slitherTails = res.tails;
          this.trimTrailForClosedEdges(res.closed);
        }
      }

      // 1. Player avatar corridor-waypoint glide
      const canvasMin = this.renderer && this.renderer.canvas
        ? Math.min(this.renderer.canvas.clientWidth || 600, this.renderer.canvas.clientHeight || 600)
        : 600;
      const wrapSnapDist = Math.max(120, canvasMin * 0.24);
      if (this.visualPlayerPos) {
        const targetCell = this.visualWaypoints.length > 0 ? this.visualWaypoints[0] : this.playerCell;
        const target = this.renderer.getCellScreenPos(targetCell, this.grid);
        const dx = target.x - this.visualPlayerPos.x;
        const dy = target.y - this.visualPlayerPos.y;
        const dist = Math.hypot(dx, dy);

        const speed = 28 + Math.max(0, this.visualWaypoints.length - 1) * 18;
        const stepFactor = 1 - Math.exp(-dt * speed);

        if ((activeCfg.sliding && dist > wrapSnapDist) || dist < 1.2 || (this.visualWaypoints.length > 1 && dist < 4.0)) {
          this.visualPlayerPos = { x: target.x, y: target.y };
          if (this.visualWaypoints.length > 0) this.visualWaypoints.shift();
          if (this.visualWaypoints.length === 0 && targetCell === this.playerCell) {
            this.visualPlayerPos = null;
          }
        } else {
          this.visualPlayerPos = {
            x: this.visualPlayerPos.x + dx * stepFactor,
            y: this.visualPlayerPos.y + dy * stepFactor
          };
        }
      }

      // 2. Cat & Mouse goal glide
      if (this.visualGoalPos && this.grid.endCell) {
        const gTarget = this.renderer.getCellScreenPos(this.grid.endCell, this.grid);
        const gdx = gTarget.x - this.visualGoalPos.x;
        const gdy = gTarget.y - this.visualGoalPos.y;
        const gDist = Math.hypot(gdx, gdy);
        if ((activeCfg.sliding && gDist > wrapSnapDist) || gDist < 0.8) {
          this.visualGoalPos = null;
        } else {
          const gFactor = 1 - Math.exp(-dt * 20);
          this.visualGoalPos = {
            x: this.visualGoalPos.x + gdx * gFactor,
            y: this.visualGoalPos.y + gdy * gFactor
          };
        }
      }

      // 3. Expire completed shifting wall animations (> 380ms)
      if (this.recentShifts.length > 0) {
        this.recentShifts = this.recentShifts.filter(s => (now - s.time) <= 380);
      }
      if (this.snakeCaughtFlashTime > 0 && (now - this.snakeCaughtFlashTime) > 980) {
        this.snakeCaughtFlashTime = 0;
      }
      if (this.turnstileAnimStart > 0 && (now - this.turnstileAnimStart) > 260) {
        this.turnstileAnimStart = 0;
      }
      if (this.goalUnlockAnimStart > 0 && (now - this.goalUnlockAnimStart) > 720) {
        this.goalUnlockAnimStart = 0;
      }
      if (this.recentWallBumps.length > 0) {
        this.recentWallBumps = this.recentWallBumps.filter(b => (now - b.time) <= 420);
      }
      if (activeCfg.invisible && this.invisibleWallTimes && this.invisibleWallTimes.size > 0) {
        const invTtl = activeCfg.invisibleMode === 'pulse' ? 2600 : 650;
        for (let [k, v] of this.invisibleWallTimes.entries()) {
          if ((now - v.time) > invTtl) this.invisibleWallTimes.delete(k);
        }
      }

      if (this.shakeAmt > 0) {
        this.shakeAmt *= Math.exp(-dt * 20);
        if (this.shakeAmt < 0.2) this.shakeAmt = 0;
      }
      if (this.sparks.length > 0) {
        const drag = Math.exp(-dt * 4.2);
        for (let i = this.sparks.length - 1; i >= 0; i--) {
          const sp = this.sparks[i];
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
          sp.vx *= drag;
          sp.vy *= drag;
          sp.life -= dt;
          if (sp.life <= 0) this.sparks.splice(i, 1);
        }
      }

      this.render();

      const keepMotion = liveDynamic && (activeCfg.shifting || activeCfg.turnstiles || activeCfg.sliding || activeCfg.slitherWalls || activeCfg.paintSwirl || activeCfg.rotating);
      const keepInvFx = Boolean(activeCfg.invisible && !this.invisibleVictoryReveal && (this.recentWallBumps.length > 0 || (this.invisibleWallTimes && this.invisibleWallTimes.size > 0 && (activeCfg.invisibleMode === 'pulse' || activeCfg.invisibleMode === 'reveal'))));
      const stillActive = Boolean(this.visualPlayerPos || this.visualGoalPos || this.recentShifts.length > 0 || this.snakeCaughtFlashTime > 0 || this.turnstileAnimStart > 0 || this.goalUnlockAnimStart > 0 || this.shakeAmt > 0 || this.sparks.length > 0 || keepMotion || keepInvFx);
      if (stillActive) {
        this.animFrameId = requestAnimationFrame(tick);
      } else {
        this.animFrameId = null;
      }
    };

    this.render();
    this.animFrameId = requestAnimationFrame(tick);
  }

  updateHUD() {
    document.getElementById('hudMoves').textContent = this.moves;
    const itemsContainer = document.getElementById('hudItemsContainer');
    const itemsEl = document.getElementById('hudItems');
    const activeCfg = this.getActiveConfig() || this.customConfig;
    const showStars = Boolean(activeCfg.collectibles && this.itemsTotal > 0);
    if (itemsContainer) {
      itemsContainer.style.display = showStars ? 'block' : 'none';
    }
    if (itemsEl) {
      if (showStars) {
        if (this.itemsGot >= this.itemsTotal) {
          itemsEl.textContent = `${this.itemsGot}/${this.itemsTotal} 🏆 Goal Open!`;
          itemsEl.classList.add('hud-items-unlocked');
        } else {
          const ordered = activeCfg.collectibleOrder === 'ordered';
          itemsEl.textContent = ordered
            ? `${this.itemsGot}/${this.itemsTotal} (Next #${this.nextItemOrder})`
            : `${this.itemsGot}/${this.itemsTotal}`;
          itemsEl.classList.remove('hud-items-unlocked');
        }
      } else {
        itemsEl.textContent = `${this.itemsGot}/${this.itemsTotal}`;
        itemsEl.classList.remove('hud-items-unlocked');
      }
    }
  }

  async handleVictory() {
    this.gameStarted = false;
    clearInterval(this.timerInterval);
    this.stopDynamicModes();
    music.setDucked(true);
    this.invisibleVictoryReveal = true;
    this.spawnSparkles(this.grid ? (this.grid.endCell || this.playerCell) : null, 28, ['#ffd700', '#00cec9', '#ff7675', '#a29bfe', '#ffffff']);
    this.render();
    sound.playVictory();

    const modal = document.getElementById('victoryModal');
    const bannerEl = document.getElementById('victoryBanner');
    const scoreBadgeEl = document.getElementById('vicScoreBadge');
    const movesMetaEl = document.getElementById('vicMovesMeta');
    const timeMetaEl = document.getElementById('vicTimeMeta');
    const diffRowEl = document.getElementById('vicDiffRow');
    const diffValEl = document.getElementById('vicDifficulty');

    document.getElementById('vicMoves').textContent = this.moves;
    document.getElementById('vicTime').textContent = `${this.elapsedTime.toFixed(1)}s`;

    const activeCfg = this.getActiveConfig() || this.customConfig;
    const itemsRow = document.getElementById('vicItemsRow');
    if (activeCfg.collectibles && this.itemsTotal > 0) {
      itemsRow.style.display = 'block';
      document.getElementById('vicItems').textContent = `${this.itemsGot}/${this.itemsTotal}`;
    } else {
      itemsRow.style.display = 'none';
    }

    const evalRes = evaluateCustomScore({
      baseline: this.mazeBaseline,
      config: activeCfg,
      moves: this.moves,
      timeSec: this.elapsedTime,
      resets: this.resets,
      mouseEscapeSteps: this.mouseEscapeSteps,
      snakeRespawns: this.snakeRespawns,
      minStars: this.mode === 'story' ? 1 : 0,
      threeStarPct: (this.mode === 'story' && this.storyConfig && this.storyConfig.threeStarPct) ? this.storyConfig.threeStarPct : 90
    });
    this.lastCustomScore = evalRes;
    const stars = evalRes.stars;
    const percentile = evalRes.percentile;

    const ord = (n) => {
      const mod100 = n % 100;
      if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
      const mod10 = n % 10;
      if (mod10 === 1) return `${n}st`;
      if (mod10 === 2) return `${n}nd`;
      if (mod10 === 3) return `${n}rd`;
      return `${n}th`;
    };

    if (bannerEl) {
      bannerEl.textContent = this.mode === 'story' && this.storyConfig.isBoss
        ? `👑 WORLD ${this.storyConfig.chapter} CLEARED! 👑`
        : evalRes.banner;
    }
    if (scoreBadgeEl) {
      scoreBadgeEl.classList.remove('hidden', 'tier-0', 'tier-1', 'tier-2', 'tier-3');
      scoreBadgeEl.classList.add(`tier-${stars}`);
      scoreBadgeEl.textContent = `🏅 ${ord(percentile)} Percentile · ${evalRes.rankLabel}`;
    }
    if (movesMetaEl) {
      movesMetaEl.textContent = ` (Ideal: ${evalRes.idealSteps} · ${ord(evalRes.stepsPercentile)} pct)`;
    }
    if (timeMetaEl) {
      timeMetaEl.textContent = ` (Ideal: ${evalRes.idealTimeSec.toFixed(1)}s · ${ord(evalRes.timePercentile)} pct)`;
    }
    if (diffRowEl && diffValEl) {
      diffRowEl.style.display = 'block';
      diffValEl.textContent = `${evalRes.difficultyLabel} (${evalRes.difficultyScore}%)`;
    }

    const starContainer = document.getElementById('victoryStars');
    starContainer.innerHTML = '';
    for (let i = 1; i <= 3; i++) {
      const span = document.createElement('span');
      span.className = `star ${i <= stars ? 'lit' : ''}`;
      span.textContent = '⭐';
      starContainer.appendChild(span);
    }

    modal.classList.remove('hidden');

    if (this.activeProfile) {
      const prevUnlocks = computeProfileUnlocks(this.activeProfile);
      const prevAch = computeProfileAchievements(this.activeProfile);

      const customFeats = this.mode === 'custom'
        ? evaluateCustomSolveAchievements(activeCfg, {
            moves: this.moves,
            timeSec: this.elapsedTime,
            resets: this.resets,
            stars,
            percentile,
            idealSteps: evalRes.idealSteps,
            difficultyScore: evalRes.difficultyScore,
            itemsGot: this.itemsGot,
            itemsTotal: this.itemsTotal
          })
        : [];
      const mechFeats = evaluateMechanicSolveAchievements(activeCfg, stars);
      const earnedOnSolve = customFeats.concat(mechFeats);

      const payload = {
        profile_id: this.activeProfile.id,
        maze_id: `${this.grid.shape}_${this.grid.size}_${activeCfg.seed}`,
        mode: this.mode,
        chapter: this.storyConfig.chapter,
        level: this.storyConfig.level,
        moves: this.moves,
        time_sec: this.elapsedTime,
        resets: this.resets,
        items_got: this.itemsGot,
        items_total: this.itemsTotal,
        stars,
        percentile,
        mouse_caught: Boolean(activeCfg.catMouse),
        snake_beat: Boolean(activeCfg.snake),
        earned_achievements: earnedOnSolve
      };

      const updatedProf = await APIClient.recordSolve(payload);
      if (updatedProf) {
        this.activeProfile = updatedProf;
        if (this.profileMgr && typeof this.profileMgr.syncProfile === 'function') {
          this.profileMgr.syncProfile(updatedProf);
        } else {
          this.profileMgr.updateHeader();
        }
        this.storyMode.setProfile(updatedProf, true);
        if (this.customMode) this.customMode.applyProfileUnlocks(updatedProf, false);

        // Check for newly mastered Worlds -> show celebratory Sandbox Unlock pop-up!
        let unlockedWorldModalShown = false;
        const nextUnlocks = computeProfileUnlocks(updatedProf);
        for (const wId of nextUnlocks.worldsMastered) {
          if (!prevUnlocks.worldsMastered.has(wId)) {
            const worldObj = getStoryWorld(wId);
            if (worldObj) {
              this.showUnlockModal(worldObj);
              unlockedWorldModalShown = true;
            }
            break;
          }
        }

        // Check for newly earned Achievements -> show celebratory Pop-up Modal + Toast!
        const nextAch = computeProfileAchievements(updatedProf);
        const newlyEarned = nextAch.earned.filter(a => !prevAch.earnedIds.has(a.id));
        if (newlyEarned.length > 0) {
          this.showAchievementToasts(newlyEarned);
          this.showAchievementPopup(newlyEarned, unlockedWorldModalShown);
        }
      }
    }
  }

  initUnlockModal() {
    const modal = document.getElementById('unlockModal');
    const closeBtn = document.getElementById('btnCloseUnlockModal');
    if (closeBtn && modal) {
      closeBtn.addEventListener('click', () => {
        modal.classList.add('hidden');
        if (this._pendingAchPopup && this._pendingAchPopup.length > 0) {
          const queued = this._pendingAchPopup;
          this._pendingAchPopup = null;
          this.showAchievementPopup(queued, false);
        }
      });
    }
    const achModal = document.getElementById('achievementModal');
    const closeAchBtn = document.getElementById('btnCloseAchModal');
    if (closeAchBtn && achModal) {
      closeAchBtn.addEventListener('click', () => achModal.classList.add('hidden'));
    }
  }

  showAchievementPopup(list, queueBehindUnlock = false) {
    if (!list || list.length === 0) return;
    if (queueBehindUnlock) {
      this._pendingAchPopup = list.slice();
      return;
    }
    const modal = document.getElementById('achievementModal');
    const banner = document.getElementById('achPopupBanner');
    const listEl = document.getElementById('achPopupList');
    if (!modal || !listEl) return;

    if (banner) {
      banner.textContent = list.length === 1
        ? '🏅 ACHIEVEMENT UNLOCKED! 🏅'
        : `🏅 ${list.length} ACHIEVEMENTS UNLOCKED! 🏅`;
    }
    const tierBadges = {
      hard: '<span class="ach-tier-badge tier-hard">HARD</span>',
      brutal: '<span class="ach-tier-badge tier-brutal">BRUTAL</span>',
      mythic: '<span class="ach-tier-badge tier-mythic">MYTHIC</span>'
    };
    listEl.innerHTML = '';
    list.forEach(item => {
      const row = document.createElement('div');
      row.className = `ach-popup-item${item.tier && item.tier !== 'normal' ? ` tier-${item.tier}` : ''}`;
      const badge = tierBadges[item.tier] || '';
      row.innerHTML = `
        <span class="ach-popup-icon">${item.icon || '🏅'}</span>
        <div class="ach-popup-body">
          <div class="ach-card-head">
            <span class="ach-card-name">${item.name}</span>
            ${badge}
          </div>
          <div class="ach-card-desc">${item.desc}</div>
        </div>
      `;
      listEl.appendChild(row);
    });
    sound.playUnlockFanfare();
    modal.classList.remove('hidden');
  }

  showUnlockModal(worldObj) {
    const modal = document.getElementById('unlockModal');
    if (!modal || !worldObj) return;
    const iconEl = document.getElementById('unlockIconBig');
    const titleEl = document.getElementById('unlockWorldClear');
    const rewardEl = document.getElementById('unlockRewardText');
    const subEl = document.getElementById('unlockSubText');
    if (iconEl) iconEl.textContent = worldObj.icon || '🌟';
    if (titleEl) titleEl.textContent = `World ${worldObj.id}: ${worldObj.name} Mastered!`;
    if (rewardEl) {
      rewardEl.textContent = (worldObj.unlocks && worldObj.unlocks.label)
        ? `🔓 ${worldObj.unlocks.label}`
        : ((worldObj.unlocks && worldObj.unlocks.title) ? `🏅 Title Earned: ${worldObj.unlocks.title}` : '👑 World Mastered!');
    }
    if (subEl) {
      subEl.textContent = (worldObj.unlocks && worldObj.unlocks.label)
        ? `Now unlocked in Custom Mazes + 🎵 "${worldObj.name}" Soundtrack!`
        : `Amazing mastery! 🎵 "${worldObj.name}" Soundtrack unlocked for Custom Mazes!`;
    }
    sound.playUnlockFanfare();
    modal.classList.remove('hidden');
  }

  showAchievementToasts(list) {
    if (!list || list.length === 0) return;
    const toast = document.getElementById('achievementToast');
    const iconEl = document.getElementById('achToastIcon');
    const nameEl = document.getElementById('achToastName');
    if (!toast) return;
    let idx = 0;
    const showNext = () => {
      if (idx >= list.length) {
        toast.classList.add('hidden');
        return;
      }
      const item = list[idx++];
      if (iconEl) iconEl.textContent = item.icon || '🏅';
      if (nameEl) nameEl.textContent = `${item.name} — ${item.desc}`;
      toast.classList.remove('hidden');
      clearTimeout(this._achToastTimer);
      this._achToastTimer = setTimeout(showNext, 3200);
    };
    showNext();
  }

  initVictoryModal() {
    const modal = document.getElementById('victoryModal');

    // "Next Maze" -> advance Story World/Level cleanly OR randomize seed in Custom Mode
    document.getElementById('btnNextMaze').addEventListener('click', () => {
      modal.classList.add('hidden');
      if (this.mode === 'story') {
        this.storyConfig = this.storyMode.advanceToNextLevel();
      } else {
        this.customConfig.seed = this.customMode.generateRandomSeed();
        document.getElementById('mazeSeedInput').value = this.customConfig.seed;
      }
      this.startNewMaze();
    });

    // "Play Again" -> KEEP SAME SEED
    document.getElementById('btnPlayAgain').addEventListener('click', () => {
      modal.classList.add('hidden');
      this.startNewMaze();
    });
  }

  initGameOverModal() {
    const modal = document.getElementById('gameOverModal');
    const btnRetry = document.getElementById('btnGameOverRetry');
    const btnNew = document.getElementById('btnGameOverNew');

    if (btnRetry) {
      btnRetry.addEventListener('click', () => {
        if (modal) modal.classList.add('hidden');
        this.startNewMaze();
      });
    }
    if (btnNew) {
      btnNew.addEventListener('click', () => {
        if (modal) modal.classList.add('hidden');
        this.customConfig.seed = this.customMode.generateRandomSeed();
        const seedInput = document.getElementById('mazeSeedInput');
        if (seedInput) seedInput.value = this.customConfig.seed;
        this.startNewMaze();
      });
    }
  }

  render() {
    if (this.renderer && this.grid) {
      const activeCfg = this.getActiveConfig() || this.customConfig;
      const chal = typeof activeCfg.challenge === 'number' ? activeCfg.challenge : 50;
      this.renderer.render(
        this.grid,
        this.playerCell,
        this.pathHistory,
        this.visualPlayerPos,
        this.visitedSegments,
        {
          visualGoalPos: this.visualGoalPos,
          recentShifts: this.recentShifts,
          rotationAngle: this.rotationAngle,
          snakeOriginCell: this.snakeOriginCell,
          snakeTrail: this.snakeTrail,
          snakeHunting: chal >= 50,
          snakeTier: chal > 85 ? 'carver' : (chal >= 50 ? 'solver' : 'kids'),
          snakeCaughtFlashTime: this.snakeCaughtFlashTime,
          fluidPhase: this.fluidPhase,
          slideProgress: this.slideProgress,
          slitherProgress: this.slitherProgress,
          slitherHeads: this.slitherHeads,
          slitherTails: this.slitherTails,
          turnstileAnimProgress: this.turnstileAnimStart > 0 ? Math.min(1, (performance.now() - this.turnstileAnimStart) / 240) : 1,
          turnstilePeriod: this.getTurnstileBeatPeriod(chal),
          turnstileMovesUntil: Math.max(1, this.turnstileBeatsUntil || this.getTurnstileBeatPeriod(chal)),
          goalUnlocked: this.isGoalUnlocked(),
          collectibleOrdered: Boolean(activeCfg.collectibles && activeCfg.collectibleOrder === 'ordered'),
          nextItemOrder: this.nextItemOrder,
          goalUnlockAnimProgress: this.goalUnlockAnimStart > 0 ? Math.min(1, (performance.now() - this.goalUnlockAnimStart) / 700) : 1,
          fluidIntensity: chal / 100,
          fluidChallenge: chal,
          invisibleRevealedCells: this.invisibleRevealedCells,
          invisibleRevealedEdges: this.invisibleRevealedEdges,
          invisibleWallTimes: this.invisibleWallTimes,
          recentWallBumps: this.recentWallBumps,
          invisibleVictoryReveal: this.invisibleVictoryReveal,
          shakeAmt: this.shakeAmt,
          sparks: this.sparks
        }
      );
    }
  }
}

function startApp() {
  window.app = new App();
  window.gameApp = window.app;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', startApp);
} else {
  startApp();
}
