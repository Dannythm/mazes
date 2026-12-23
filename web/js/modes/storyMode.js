import {
  STORY_ACTS,
  STORY_WORLDS,
  STORY_MAX_WORLDS,
  STORY_TOTAL_LEVELS,
  STORY_MAX_STARS,
  getWorldLevelCount,
  getRequiredStarsForWorld,
  getStoryWorld,
  getStoryLevelConfig,
  getStoryLevelBadges,
  computeProfileUnlocks
} from './storyCampaign.js?v=3.0.0';

const AVATAR_ICONS = {
  unicorn: '🦄',
  fairy: '🧚',
  magic_wand: '🪄',
  rocket: '🚀',
  dino: '🦖',
  car: '🏎️'
};

export class StoryMode {
  constructor(onLevelSelected, onResetRequest) {
    this.onLevelSelected = onLevelSelected;
    this.onResetRequest = onResetRequest;

    this.currentChapter = 1;
    this.currentLevel = 1;
    this.currentPage = 0; // Used for 10-level tier pages when a World has > 35 levels (World 20!)
    this.activeProfile = null;
    this.mapOpen = false;

    this.initUI();
  }

  setProfile(profile, preserveSelection = false) {
    this.activeProfile = profile;
    const prog = (profile && profile.story_progress) ? profile.story_progress : null;
    const unlockedCh = Math.max(1, Math.min(STORY_MAX_WORLDS, (prog && prog.unlocked_chapter) ? prog.unlocked_chapter : 1));
    const maxChLv = getWorldLevelCount(unlockedCh);
    const unlockedLv = Math.max(1, Math.min(maxChLv, (prog && prog.unlocked_level) ? prog.unlocked_level : 1));

    if (!preserveSelection) {
      this.currentChapter = unlockedCh;
      this.currentLevel = unlockedLv;
    } else if (!this.isDevMode()) {
      if (this.currentChapter > unlockedCh) {
        this.currentChapter = unlockedCh;
        this.currentLevel = unlockedLv;
      } else if (this.currentChapter === unlockedCh && this.currentLevel > unlockedLv) {
        this.currentLevel = unlockedLv;
      }
    }
    this.currentPage = Math.floor((this.currentLevel - 1) / 10);

    this.renderLevelGrid();
    if (this.mapOpen) this.renderWorldMap();
  }

  initUI() {
    const resetBtn = document.getElementById('btnResetStory');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        if (this.onResetRequest) this.onResetRequest();
      });
    }

    const openMapBtn = document.getElementById('btnOpenStoryMap');
    if (openMapBtn) {
      openMapBtn.addEventListener('click', () => this.openWorldMap());
    }

    const closeMapBtn = document.getElementById('btnCloseStoryMap');
    if (closeMapBtn) {
      closeMapBtn.addEventListener('click', () => this.closeWorldMap());
    }

    const prevBtn = document.getElementById('btnPrevWorld');
    if (prevBtn) {
      prevBtn.addEventListener('click', () => {
        if (this.currentChapter > 1) {
          this.selectWorld(this.currentChapter - 1, false);
        }
      });
    }

    const nextBtn = document.getElementById('btnNextWorld');
    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        const unlockedCh = this.getUnlockedChapter();
        if (this.currentChapter < unlockedCh) {
          this.selectWorld(this.currentChapter + 1, false);
        }
      });
    }
  }

  isDevMode() {
    return Boolean(this.activeProfile && this.activeProfile.dev_mode);
  }

  getUnlockedChapter() {
    if (this.isDevMode()) return STORY_MAX_WORLDS;
    const prog = (this.activeProfile && this.activeProfile.story_progress) ? this.activeProfile.story_progress : null;
    return Math.max(1, Math.min(STORY_MAX_WORLDS, (prog && prog.unlocked_chapter) ? prog.unlocked_chapter : 1));
  }

  getUnlockedLevelInChapter(ch) {
    const maxLv = getWorldLevelCount(ch);
    if (this.isDevMode()) return maxLv;
    const prog = (this.activeProfile && this.activeProfile.story_progress) ? this.activeProfile.story_progress : null;
    const unlockedCh = this.getUnlockedChapter();
    if (ch < unlockedCh) return maxLv;
    if (ch > unlockedCh) return 0;
    return Math.max(1, Math.min(maxLv, (prog && prog.unlocked_level) ? prog.unlocked_level : 1));
  }

  getWorldStars(ch) {
    const prog = (this.activeProfile && this.activeProfile.story_progress) ? this.activeProfile.story_progress : null;
    const map = (prog && prog.level_stars) ? prog.level_stars : {};
    const maxLv = getWorldLevelCount(ch);
    let sum = 0;
    for (let i = 1; i <= maxLv; i++) {
      sum += (map[`ch${ch}_lvl${i}`] || 0);
    }
    return sum;
  }

  openWorldMap() {
    const el = document.getElementById('storyMapOverlay');
    if (!el) return;
    this.mapOpen = true;
    this.renderWorldMap();
    el.classList.remove('hidden');
  }

  closeWorldMap() {
    const el = document.getElementById('storyMapOverlay');
    if (el) el.classList.add('hidden');
    this.mapOpen = false;
  }

  getCurrentLevelConfig() {
    return getStoryLevelConfig(this.currentChapter, this.currentLevel);
  }

  selectWorld(chapter, autoLaunch = true) {
    const unlockedCh = this.getUnlockedChapter();
    if (chapter < 1 || chapter > unlockedCh) return;
    this.currentChapter = chapter;
    // Pick the frontier unplayed level inside this world (or Level 1 if already mastered)
    const maxLv = this.getUnlockedLevelInChapter(chapter);
    const prog = (this.activeProfile && this.activeProfile.story_progress) ? this.activeProfile.story_progress : null;
    const starsMap = (prog && prog.level_stars) ? prog.level_stars : {};
    let targetLv = maxLv;
    for (let i = 1; i <= maxLv; i++) {
      if (!starsMap[`ch${chapter}_lvl${i}`]) {
        targetLv = i;
        break;
      }
    }
    this.currentLevel = targetLv;
    this.currentPage = Math.floor((targetLv - 1) / 10);
    this.closeWorldMap();
    this.renderLevelGrid();
    if (autoLaunch && this.onLevelSelected) {
      this.onLevelSelected(this.getCurrentLevelConfig());
    }
  }

  selectLevel(chapter, level) {
    const maxLv = this.getUnlockedLevelInChapter(chapter);
    if (level < 1 || level > maxLv) return;
    this.currentChapter = chapter;
    this.currentLevel = level;
    this.currentPage = Math.floor((level - 1) / 10);
    this.closeWorldMap();
    this.renderLevelGrid();
    if (this.onLevelSelected) {
      this.onLevelSelected(this.getCurrentLevelConfig());
    }
  }

  advanceToNextLevel() {
    const unlockedCh = this.getUnlockedChapter();
    const curWorldMax = getWorldLevelCount(this.currentChapter);
    if (this.currentLevel < curWorldMax) {
      const nextLv = Math.min(this.getUnlockedLevelInChapter(this.currentChapter), this.currentLevel + 1);
      this.currentLevel = nextLv;
    } else if (this.currentChapter < unlockedCh) {
      this.currentChapter++;
      this.currentLevel = 1;
    }
    this.currentPage = Math.floor((this.currentLevel - 1) / 10);
    this.renderLevelGrid();
    return this.getCurrentLevelConfig();
  }

  renderWorldMap() {
    const scrollEl = document.getElementById('storyMapScroll');
    const progEl = document.getElementById('storyMapProgress');
    const kitEl = document.getElementById('storyToolkitBar');
    if (!scrollEl) return;

    const prog = (this.activeProfile && this.activeProfile.story_progress) ? this.activeProfile.story_progress : null;
    const totalStars = (prog && prog.total_stars) ? prog.total_stars : 0;
    const unlockedCh = this.getUnlockedChapter();
    const unlocks = computeProfileUnlocks(this.activeProfile);
    const avatarIcon = AVATAR_ICONS[this.activeProfile ? this.activeProfile.avatar : 'unicorn'] || '🦄';

    if (progEl) {
      progEl.textContent = `⭐ ${totalStars} / ${STORY_MAX_STARS} Stars · 🗺️ ${STORY_TOTAL_LEVELS} Levels · 👑 ${unlocks.worldsMastered.size} / ${STORY_MAX_WORLDS} Worlds`;
    }

    if (kitEl) {
      const toolkitItems = [
        { label: '🟦 Sq', ok: unlocks.shapes.has('square') },
        { label: '▭ Rect', ok: unlocks.shapes.has('rectangle') },
        { label: '⬡ Hex', ok: unlocks.shapes.has('hexagon') },
        { label: '🔺 Tri', ok: unlocks.shapes.has('triangle') },
        { label: '⭕ Circle', ok: unlocks.shapes.has('circle') },
        { label: '⭐ Star', ok: unlocks.shapes.has('star') },
        { label: '⭐ Hunt', ok: unlocks.modifiers.has('collectibles') },
        { label: '🌉 Weave', ok: unlocks.modifiers.has('weave') },
        { label: '🔦 Fog', ok: unlocks.modifiers.has('fog') },
        { label: '🎨 Swirl', ok: unlocks.modifiers.has('paintSwirl') },
        { label: '🎡 Rotate', ok: unlocks.modifiers.has('rotating') },
        { label: '🌀 Shift', ok: unlocks.modifiers.has('shifting') },
        { label: '🚪 Doors', ok: unlocks.modifiers.has('turnstiles') },
        { label: '🔀 Slide', ok: unlocks.modifiers.has('sliding') },
        { label: '🐭 Mouse', ok: unlocks.modifiers.has('catMouse') },
        { label: '🐍 Snake', ok: unlocks.modifiers.has('snake') },
        { label: '〰️ Slither', ok: unlocks.modifiers.has('slitherWalls') }
      ];
      kitEl.innerHTML = '';
      toolkitItems.forEach(it => {
        const span = document.createElement('span');
        span.className = `toolkit-chip${it.ok ? '' : ' locked'}`;
        span.textContent = it.ok ? it.label : `🔒 ${it.label}`;
        kitEl.appendChild(span);
      });
    }

    scrollEl.innerHTML = '';
    STORY_ACTS.forEach(act => {
      const sec = document.createElement('div');
      sec.className = 'story-act-section';
      sec.innerHTML = `
        <div class="story-act-header">
          <div class="story-act-title">${act.badge} ${act.name}</div>
          <div class="story-act-sub">${act.subtitle}</div>
        </div>
      `;

      const row = document.createElement('div');
      row.className = 'story-trail-row';
      const line = document.createElement('div');
      line.className = 'story-trail-line';
      row.appendChild(line);

      // Alternating S-curve order (Mario World / Candy Crush winding path feel!)
      const worldIds = (act.id % 2 === 0) ? act.worlds.slice().reverse() : act.worlds.slice();
      worldIds.forEach(wId => {
        const w = getStoryWorld(wId);
        const isUnlocked = wId <= unlockedCh;
        const isMastered = unlocks.worldsMastered.has(wId);
        const isCurrent = this.isDevMode() ? (wId === this.currentChapter) : (wId === unlockedCh);
        const wStars = this.getWorldStars(wId);

        const node = document.createElement('button');
        node.type = 'button';
        node.className = `world-node${!isUnlocked ? ' is-locked' : ''}${isMastered ? ' is-mastered' : ''}${isCurrent ? ' is-current' : ''}`;
        node.style.setProperty('--node-accent', w.accent);
        node.dataset.world = String(wId);

        const badgeAvatar = isCurrent
          ? `<span class="world-node-avatar" title="Current World">${avatarIcon}</span>`
          : (isMastered ? `<span class="world-node-avatar" title="Mastered!">👑</span>` : '');

        const wMaxLv = w.levelCount || getWorldLevelCount(wId);
        const wMaxStars = wMaxLv * 3;
        const statusLine = !isUnlocked
          ? `🔒 ${getRequiredStarsForWorld(wId)} ⭐ · ${wMaxLv} Lv`
          : `⭐ ${wStars}/${wMaxStars} · ${wMaxLv} Lv`;

        node.innerHTML = `
          ${badgeAvatar}
          <div class="world-node-icon">${isUnlocked ? w.icon : '🔒'}</div>
          <div class="world-node-num">World ${wId}</div>
          <div class="world-node-name">${w.name}</div>
          <div class="world-node-stars">${statusLine}</div>
          <div class="world-node-tag">${w.debutTag}</div>
        `;

        if (isUnlocked) {
          node.addEventListener('click', () => this.selectWorld(wId, true));
        }
        row.appendChild(node);
      });

      sec.appendChild(row);
      scrollEl.appendChild(sec);
    });
  }

  renderBriefingCard() {
    const card = document.getElementById('storyBriefingCard');
    if (!card) return;
    const cfg = this.getCurrentLevelConfig();
    const badges = getStoryLevelBadges(cfg);
    const prog = (this.activeProfile && this.activeProfile.story_progress) ? this.activeProfile.story_progress : null;
    const rec = (prog && prog.level_scores) ? prog.level_scores[`ch${cfg.chapter}_lvl${cfg.level}`] : null;

    const ord = (n) => {
      const m100 = n % 100;
      if (m100 >= 11 && m100 <= 13) return `${n}th`;
      const m10 = n % 10;
      return m10 === 1 ? `${n}st` : (m10 === 2 ? `${n}nd` : (m10 === 3 ? `${n}rd` : `${n}th`));
    };
    const bestHtml = rec
      ? `<div class="briefing-best">Best: ${'⭐'.repeat(Math.min(3, rec.stars || 0))} · 👣 ${rec.moves} moves · ⏱️ ${(rec.time_sec || 0).toFixed(1)}s</div>`
      : `<div class="briefing-best">Not cleared yet · 3★ target: ${ord(cfg.threeStarPct)}+ pct</div>`;

    const tipHtml = cfg.debutTip
      ? `<div class="briefing-tip">💡 ${cfg.debutTip}</div>`
      : '';

    const pillsHtml = badges.map(b => `<span class="briefing-pill">${b}</span>`).join('');
    const bossTag = cfg.isBoss ? ' 👑 Finale' : (cfg.isIntro ? ' ✨ Intro' : '');

    card.innerHTML = `
      <div class="briefing-header-row">
        <span>Maze ${cfg.level}${bossTag}</span>
        <span>${cfg.challenge}% Chal</span>
      </div>
      <div class="briefing-badges">${pillsHtml}</div>
      ${tipHtml}
      ${bestHtml}
    `;
  }

  renderLevelGrid() {
    const gridEl = document.getElementById('levelGrid');
    const titleEl = document.getElementById('storyWorldTitle');
    const actEl = document.getElementById('storyActBadge');
    const gateEl = document.getElementById('storyGateInfo');
    const prevBtn = document.getElementById('btnPrevWorld');
    const nextBtn = document.getElementById('btnNextWorld');

    if (!gridEl) return;
    gridEl.innerHTML = '';

    const world = getStoryWorld(this.currentChapter);
    const act = STORY_ACTS.find(a => a.id === world.act) || STORY_ACTS[0];
    const unlockedCh = this.getUnlockedChapter();
    const unlockedLv = this.getUnlockedLevelInChapter(this.currentChapter);

    if (actEl) actEl.textContent = `${act.badge} ${act.name}`;
    if (titleEl) titleEl.textContent = `W${world.id}: ${world.name} ${world.icon}`;
    if (prevBtn) prevBtn.disabled = this.currentChapter <= 1;
    if (nextBtn) nextBtn.disabled = this.currentChapter >= unlockedCh;

    const prog = (this.activeProfile && this.activeProfile.story_progress) ? this.activeProfile.story_progress : null;
    const totalStars = (prog && prog.total_stars) ? prog.total_stars : 0;
    const levelStarsMap = (prog && prog.level_stars) ? prog.level_stars : {};

    const maxLv = world.levelCount || getWorldLevelCount(this.currentChapter);
    const maxWorldStars = maxLv * 3;
    if (gateEl) {
      const wStars = this.getWorldStars(this.currentChapter);
      if (this.isDevMode()) {
        gateEl.textContent = `🛠️ Dev Mode · All 20 Worlds Unlocked (${wStars}/${maxWorldStars} ⭐ here)`;
      } else if (this.currentChapter >= STORY_MAX_WORLDS) {
        gateEl.textContent = `👑 Final Pantheon (${maxLv} Levels · ${this.getWorldStars(STORY_MAX_WORLDS)}/${maxWorldStars} ⭐)`;
      } else if (this.currentChapter < unlockedCh) {
        gateEl.textContent = `✅ World ${this.currentChapter + 1} Unlocked! (${wStars}/${maxWorldStars} ⭐ here)`;
      } else {
        const reqStars = getRequiredStarsForWorld(this.currentChapter + 1);
        const bossCleared = (levelStarsMap[`ch${this.currentChapter}_lvl${maxLv}`] || 0) > 0;
        if (bossCleared && totalStars < reqStars) {
          gateEl.textContent = `Need ${reqStars - totalStars} more ⭐ (${totalStars}/${reqStars}) to open World ${this.currentChapter + 1}!`;
        } else {
          gateEl.textContent = `Clear Maze ${maxLv} & gather ${reqStars} ⭐ for World ${this.currentChapter + 1} (${totalStars}/${reqStars} ⭐)`;
        }
      }
    }

    // For mega worlds (>35 levels, e.g. World 20's 100-level Pantheon), show compact 10-level Tier Jump pills!
    let startIdx = 1;
    let endIdx = maxLv;
    if (maxLv > 35) {
      const totalPages = Math.ceil(maxLv / 10);
      if (this.currentPage >= totalPages) this.currentPage = totalPages - 1;
      if (this.currentPage < 0) this.currentPage = 0;

      const pager = document.createElement('div');
      pager.className = 'story-tier-pager';
      for (let p = 0; p < totalPages; p++) {
        const pStart = p * 10 + 1;
        const pEnd = Math.min(maxLv, (p + 1) * 10);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `story-tier-btn${p === this.currentPage ? ' active' : ''}${pStart > unlockedLv ? ' locked' : ''}`;
        btn.textContent = `${pStart}-${pEnd}`;
        btn.addEventListener('click', () => {
          this.currentPage = p;
          this.renderLevelGrid();
        });
        pager.appendChild(btn);
      }
      gridEl.appendChild(pager);

      startIdx = this.currentPage * 10 + 1;
      endIdx = Math.min(maxLv, startIdx + 9);
    }

    for (let i = startIdx; i <= endIdx; i++) {
      const card = document.createElement('div');
      const levelKey = `ch${this.currentChapter}_lvl${i}`;
      const starsEarned = levelStarsMap[levelKey] || 0;
      const isUnlocked = i <= unlockedLv;
      const lvCfg = getStoryLevelConfig(this.currentChapter, i);
      const isFinalBoss = i === maxLv;

      card.className = `level-card ${!isUnlocked ? 'locked' : ''} ${i === this.currentLevel ? 'active' : ''} ${isFinalBoss ? 'is-boss' : ''}`;

      let starStr = '☆☆☆';
      if (starsEarned === 3) starStr = '⭐⭐⭐';
      else if (starsEarned === 2) starStr = '⭐⭐☆';
      else if (starsEarned === 1) starStr = '⭐☆☆';

      const miniIcons = [];
      if (lvCfg.collectibles) miniIcons.push(lvCfg.collectibleOrder === 'ordered' ? '🔢' : '⭐');
      if (lvCfg.weave) miniIcons.push('🌉');
      if (lvCfg.fog) miniIcons.push('🔦');
      if (lvCfg.paintSwirl) miniIcons.push('🎨');
      if (lvCfg.rotating) miniIcons.push('🎡');
      if (lvCfg.shifting) miniIcons.push('🌀');
      if (lvCfg.turnstiles) miniIcons.push('🚪');
      if (lvCfg.sliding) miniIcons.push('🔀');
      if (lvCfg.catMouse) miniIcons.push('🐭');
      if (lvCfg.snake) miniIcons.push('🐍');
      if (lvCfg.slitherWalls) miniIcons.push('〰️');
      const miniTag = miniIcons.length > 0 ? miniIcons.slice(0, 3).join('') : `${lvCfg.size}×${lvCfg.size}`;

      card.innerHTML = `
        <div class="level-num">${isFinalBoss ? `👑 Maze ${i}` : `Maze ${i}`}</div>
        <div class="level-mini-tag">${miniTag}</div>
        <div class="level-stars-mini">${isUnlocked ? starStr : '🔒 Locked'}</div>
      `;

      if (isUnlocked) {
        card.addEventListener('click', () => this.selectLevel(this.currentChapter, i));
      }

      gridEl.appendChild(card);
    }

    this.renderBriefingCard();
  }
}
