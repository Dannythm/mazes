import { APIClient } from './api.js?v=3.1.0';
import { computeProfileAchievements } from './modes/storyCampaign.js?v=3.1.0';

const AVATAR_ICONS = {
  unicorn: '🦄',
  fairy: '🧚',
  magic_wand: '🪄',
  rocket: '🚀',
  dino: '🦖',
  car: '🏎️'
};

const SHAPE_LABELS = {
  square: '🟦 Square',
  rectangle: '▭ Rect',
  circle: '⭕ Circle',
  triangle: '🔺 Triangle',
  hexagon: '⬡ Hexagon',
  star: '⭐ Star'
};

export class ProfileManager {
  constructor(onProfileChanged, onOpenMainMenu, onReplayRecord) {
    this.onProfileChanged = onProfileChanged;
    this.onOpenMainMenu = onOpenMainMenu;
    this.onReplayRecord = onReplayRecord || null;
    this.profiles = [];
    this.activeProfile = null;
    this._openedCreateFromMenu = false;
    this.activeStatsTab = 'records';
    this.activeAchFilter = 'all';

    this.initUI();
  }

  saveDeviceProfileId(id) {
    if (!id || id === 'default') return;
    try {
      window.localStorage.setItem('maze_active_profile_id', id);
    } catch (e) {
      // Ignore Safari private browsing storage errors
    }
  }

  loadDeviceProfileId() {
    try {
      return window.localStorage.getItem('maze_active_profile_id') || '';
    } catch (e) {
      return '';
    }
  }

  async init() {
    this.profiles = await APIClient.getProfiles();
    if (this.profiles.length > 0) {
      const savedId = this.loadDeviceProfileId();
      const savedMatch = savedId ? this.profiles.find(p => p.id === savedId) : null;
      this.activeProfile = savedMatch || this.profiles[0];
    } else {
      this.activeProfile = {
        id: 'default',
        name: 'Explorer',
        avatar: 'unicorn',
        theme: 'magic',
        story_progress: { total_stars: 0, unlocked_chapter: 1, unlocked_level: 1, level_stars: {} }
      };
      this.profiles = [this.activeProfile];
    }

    this.updateHeader();
    this.renderProfilesList();
    this.renderMainMenuProfiles();
    const menuEl = document.getElementById('mainMenu');
    const subEl = document.getElementById('menuSubtitle');
    const actEl = document.getElementById('menuActions');
    if (subEl) subEl.textContent = 'Pick your explorer to start playing!';
    if (actEl) actEl.classList.remove('hidden');
    if (menuEl) menuEl.classList.remove('is-loading');
    if (this.onProfileChanged) this.onProfileChanged(this.activeProfile);
  }

  initUI() {
    this.badgeEl = document.getElementById('profileBadge');
    this.modalEl = document.getElementById('profileModal');
    this.closeBtn = document.getElementById('btnCloseProfileModal');
    this.createBtn = document.getElementById('btnCreateProfile');
    this.nameInput = document.getElementById('newProfileName');
    this.avatarPicker = document.getElementById('avatarPicker');
    this.themePicker = document.getElementById('themePicker');

    // Edit Modal Elements
    this.editModal = document.getElementById('editProfileModal');
    this.closeEditBtn = document.getElementById('btnCloseEditModal');
    this.saveEditBtn = document.getElementById('btnSaveEditProfile');
    this.editNameInput = document.getElementById('editProfileName');
    this.editAvatarPicker = document.getElementById('editAvatarPicker');
    this.editThemePicker = document.getElementById('editThemePicker');
    this.editDevModeBadge = document.getElementById('editDevModeBadge');
    this.btnDevResetSelf = document.getElementById('btnDevResetSelf');
    this.btnDevResetAll = document.getElementById('btnDevResetAll');

    // Stats & Records Modal Elements
    this.statsModal = document.getElementById('statsModal');
    this.closeStatsBtn = document.getElementById('btnCloseStatsModal');
    this.statsBtn = document.getElementById('btnStats');
    this.starCounterEl = document.getElementById('headerStarCounter');

    this.selectedAvatar = 'unicorn';
    this.selectedTheme = 'magic';
    this.editSelectedAvatar = 'unicorn';
    this.editSelectedTheme = 'magic';

    this.badgeEl.addEventListener('click', () => this.openEditModal());
    this.closeBtn.addEventListener('click', () => this.closeModal());
    this.closeEditBtn.addEventListener('click', () => this.closeEditModal());

    if (this.btnDevResetSelf) {
      this.btnDevResetSelf.addEventListener('click', () => this.handleDevReset('self'));
    }
    if (this.btnDevResetAll) {
      this.btnDevResetAll.addEventListener('click', () => this.handleDevReset('all'));
    }

    if (this.statsBtn) {
      this.statsBtn.addEventListener('click', () => this.openStatsModal());
    }
    if (this.starCounterEl) {
      this.starCounterEl.addEventListener('click', () => this.openStatsModal());
    }
    if (this.closeStatsBtn) {
      this.closeStatsBtn.addEventListener('click', () => this.closeStatsModal());
    }
    if (this.statsModal) {
      this.statsModal.addEventListener('click', (e) => {
        if (e.target === this.statsModal) this.closeStatsModal();
      });
    }
    const statsTabs = document.querySelectorAll('#statsTabs .stats-tab');
    statsTabs.forEach(tabBtn => {
      tabBtn.addEventListener('click', () => {
        this.activeStatsTab = tabBtn.dataset.tab || 'records';
        statsTabs.forEach(b => b.classList.toggle('active', b === tabBtn));
        this.renderStatsTab(this.activeStatsTab);
      });
    });

    // Main Menu Trigger
    document.getElementById('btnHome').addEventListener('click', () => {
      if (this.onOpenMainMenu) this.onOpenMainMenu();
    });

    document.getElementById('btnMenuNewProfile').addEventListener('click', () => {
      this._openedCreateFromMenu = true;
      document.getElementById('mainMenu').classList.add('hidden');
      this.openModal(true);
    });

    // New Avatar selector (decoupled from Theme!)
    this.avatarPicker.querySelectorAll('.avatar-opt').forEach(btn => {
      btn.addEventListener('click', () => {
        this.avatarPicker.querySelectorAll('.avatar-opt').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.selectedAvatar = btn.dataset.avatar;
      });
    });

    // New Theme selector
    if (this.themePicker) {
      this.themePicker.querySelectorAll('.avatar-opt').forEach(btn => {
        btn.addEventListener('click', () => {
          this.themePicker.querySelectorAll('.avatar-opt').forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          this.selectedTheme = btn.dataset.theme || 'magic';
        });
      });
    }

    // Edit Avatar selector (decoupled from Theme so picking Car/Dino never overwrites Magic Pink!)
    this.editAvatarPicker.querySelectorAll('.avatar-opt').forEach(btn => {
      btn.addEventListener('click', () => {
        this.editAvatarPicker.querySelectorAll('.avatar-opt').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.editSelectedAvatar = btn.dataset.avatar;
      });
    });

    // Edit Theme selector
    if (this.editThemePicker) {
      this.editThemePicker.querySelectorAll('.avatar-opt').forEach(btn => {
        btn.addEventListener('click', () => {
          this.editThemePicker.querySelectorAll('.avatar-opt').forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          this.editSelectedTheme = btn.dataset.theme || 'magic';
        });
      });
    }

    this.createBtn.addEventListener('click', () => this.handleCreate());
    this.saveEditBtn.addEventListener('click', () => this.handleSaveEdit());
  }

  openModal(createOnly = false) {
    const listEl = document.getElementById('profilesList');
    const titleEl = document.getElementById('profileModalTitle');
    const createBox = document.getElementById('createProfileBox');
    if (createOnly) {
      if (listEl) listEl.classList.add('hidden');
      if (createBox) createBox.classList.add('solo');
      if (titleEl) titleEl.textContent = 'Create New Explorer ✨';
    } else {
      this._openedCreateFromMenu = false;
      this.renderProfilesList();
      if (listEl) listEl.classList.remove('hidden');
      if (createBox) createBox.classList.remove('solo');
      if (titleEl) titleEl.textContent = 'Player Profiles 👥';
    }
    this.modalEl.classList.remove('hidden');
    if (createOnly && this.nameInput) {
      setTimeout(() => this.nameInput.focus(), 50);
    }
  }

  closeModal(createdProfile = false) {
    this.modalEl.classList.add('hidden');
    if (this._openedCreateFromMenu && !createdProfile) {
      const menuEl = document.getElementById('mainMenu');
      if (menuEl) menuEl.classList.remove('hidden');
    }
    this._openedCreateFromMenu = false;
  }

  openEditModal() {
    if (!this.activeProfile) return;
    this.editNameInput.value = this.activeProfile.name;
    this.editSelectedAvatar = this.activeProfile.avatar;
    this.editSelectedTheme = this.activeProfile.theme;

    this.editAvatarPicker.querySelectorAll('.avatar-opt').forEach(btn => {
      if (btn.dataset.avatar === this.activeProfile.avatar) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });

    if (this.editThemePicker) {
      const curTheme = this.activeProfile.theme || 'magic';
      this.editThemePicker.querySelectorAll('.avatar-opt').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.theme === curTheme);
      });
    }
    if (this.editDevModeBadge) {
      this.editDevModeBadge.classList.toggle('hidden', !Boolean(this.activeProfile.dev_mode));
    }

    this.editModal.classList.remove('hidden');
  }

  closeEditModal() {
    this.editModal.classList.add('hidden');
  }

  async handleSaveEdit() {
    const newName = this.editNameInput.value.trim();
    if (!newName || !this.activeProfile) return;

    const updated = await APIClient.updateProfile(
      this.activeProfile.id,
      newName,
      this.editSelectedAvatar,
      this.editSelectedTheme
    );

    if (updated) {
      this.activeProfile = updated;
      const idx = this.profiles.findIndex(p => p.id === updated.id);
      if (idx !== -1) this.profiles[idx] = updated;
    } else {
      this.activeProfile.name = newName;
      this.activeProfile.avatar = this.editSelectedAvatar;
      this.activeProfile.theme = this.editSelectedTheme;
    }

    this.closeEditModal();
    this.updateHeader();
    this.renderProfilesList();
    this.renderMainMenuProfiles();
    if (this.onProfileChanged) this.onProfileChanged(this.activeProfile);
  }

  async handleDevReset(scope) {
    if (!this.activeProfile || !this.activeProfile.dev_mode) return;
    const msg = scope === 'all'
      ? 'Reset ALL statistics, Story progress, records, and medals for EVERY profile? (Profile names, avatars & themes will be kept.)'
      : `Reset all statistics, Story progress, records, and medals for "${this.activeProfile.name}"?`;
    if (!window.confirm(msg)) return;

    const updatedList = await APIClient.devResetStats(this.activeProfile.id, scope);
    if (!Array.isArray(updatedList)) return;

    this.profiles = updatedList;
    const match = updatedList.find(p => p.id === this.activeProfile.id);
    if (match) this.activeProfile = match;

    this.closeEditModal();
    this.updateHeader();
    this.renderProfilesList();
    this.renderMainMenuProfiles();
    if (this.onProfileChanged) this.onProfileChanged(this.activeProfile);
  }

  async handleCreate() {
    const name = this.nameInput.value.trim();
    if (!name) return;

    const newProf = await APIClient.createProfile(name, this.selectedAvatar, this.selectedTheme);
    if (newProf) {
      this.profiles.push(newProf);
      this.activeProfile = newProf;
      this.saveDeviceProfileId(newProf.id);
    } else {
      const localProf = {
        id: 'prof_' + Date.now(),
        name,
        avatar: this.selectedAvatar,
        theme: this.selectedTheme,
        story_progress: { total_stars: 0, unlocked_chapter: 1, unlocked_level: 1, level_stars: {} }
      };
      this.profiles.push(localProf);
      this.activeProfile = localProf;
    }

    this.nameInput.value = '';
    this.renderProfilesList();
    this.renderMainMenuProfiles();
    this.updateHeader();
    this.closeModal(true);
    if (this.onProfileChanged) this.onProfileChanged(this.activeProfile);
  }

  renderProfilesList() {
    const container = document.getElementById('profilesList');
    if (!container) return;
    container.innerHTML = '';

    const avatarIcons = {
      unicorn: '🦄', fairy: '🧚', magic_wand: '🪄',
      rocket: '🚀', dino: '🦖', car: '🏎️'
    };

    this.profiles.forEach(p => {
      const card = document.createElement('div');
      const isAct = Boolean(this.activeProfile && p.id === this.activeProfile.id);
      card.className = `profile-card ${isAct ? 'active' : ''}`;
      
      const totalStars = (p.story_progress && p.story_progress.total_stars) ? p.story_progress.total_stars : 0;
      const solved = p.total_solved || 0;

      card.innerHTML = `
        <div class="profile-card-left">
          <span class="avatar-icon">${avatarIcons[p.avatar] || '🦄'}</span>
          <div>
            <div class="profile-card-name">${p.name}</div>
            <div class="profile-card-stats">⭐ ${totalStars} Stars | 🧩 ${solved} Solved</div>
          </div>
        </div>
        <button type="button" class="btn btn-secondary btn-sm">Select</button>
      `;

      card.addEventListener('click', () => {
        this.activeProfile = p;
        this.saveDeviceProfileId(p.id);
        this.renderProfilesList();
        this.updateHeader();
        this.closeModal();
        if (this.onProfileChanged) this.onProfileChanged(this.activeProfile);
      });

      container.appendChild(card);
    });
  }

  renderMainMenuProfiles() {
    const container = document.getElementById('menuProfilesList');
    if (!container) return;
    container.innerHTML = '';

    const avatarIcons = {
      unicorn: '🦄', fairy: '🧚', magic_wand: '🪄',
      rocket: '🚀', dino: '🦖', car: '🏎️'
    };

    this.profiles.forEach(p => {
      const item = document.createElement('div');
      item.className = 'menu-profile-item';
      item.setAttribute('role', 'button');
      item.setAttribute('tabindex', '0');

      const totalStars = (p.story_progress && p.story_progress.total_stars) ? p.story_progress.total_stars : 0;
      const solved = p.total_solved || 0;

      item.innerHTML = `
        <div class="menu-profile-left">
          <span class="avatar-icon" style="font-size:2rem;">${avatarIcons[p.avatar] || '🦄'}</span>
          <div style="text-align:left;">
            <div class="menu-profile-name">${p.name}</div>
            <div class="menu-profile-stats">⭐ ${totalStars} Stars | 🧩 ${solved} Solved</div>
          </div>
        </div>
        <button type="button" class="btn btn-primary">Play ▶️</button>
      `;

      const selectProfile = (e) => {
        if (e) e.stopPropagation();
        this.activeProfile = p;
        this.saveDeviceProfileId(p.id);
        const menuEl = document.getElementById('mainMenu');
        if (menuEl) menuEl.classList.add('hidden');
        this.updateHeader();
        if (this.onProfileChanged) this.onProfileChanged(this.activeProfile);
      };

      item.addEventListener('click', selectProfile);
      const playBtn = item.querySelector('button');
      if (playBtn) playBtn.addEventListener('click', selectProfile);

      container.appendChild(item);
    });
  }

  updateHeader() {
    if (!this.activeProfile) return;

    const avatarIcons = {
      unicorn: '🦄', fairy: '🧚', magic_wand: '🪄',
      rocket: '🚀', dino: '🦖', car: '🏎️'
    };

    document.getElementById('headerAvatar').textContent = avatarIcons[this.activeProfile.avatar] || '🦄';
    document.getElementById('headerName').textContent = this.activeProfile.name;
    const starCount = (this.activeProfile.story_progress && this.activeProfile.story_progress.total_stars) ? this.activeProfile.story_progress.total_stars : 0;
    document.getElementById('headerStars').textContent = starCount;

    document.body.className = `theme-${this.activeProfile.theme || 'magic'}`;
  }

  syncProfile(updatedProf) {
    if (!updatedProf) return;
    const idx = this.profiles.findIndex(p => p.id === updatedProf.id);
    if (idx !== -1) {
      this.profiles[idx] = updatedProf;
    } else {
      this.profiles.push(updatedProf);
    }
    if (this.activeProfile && this.activeProfile.id === updatedProf.id) {
      this.activeProfile = updatedProf;
    }
    this.updateHeader();
    this.renderProfilesList();
    this.renderMainMenuProfiles();
  }

  async saveActiveTheme(newTheme) {
    if (!this.activeProfile) return;
    this.activeProfile.theme = newTheme;
    const idx = this.profiles.findIndex(p => p.id === this.activeProfile.id);
    if (idx !== -1) this.profiles[idx].theme = newTheme;
    document.body.className = `theme-${newTheme}`;

    if (this.activeProfile.id && this.activeProfile.id !== 'default') {
      const updated = await APIClient.updateProfile(
        this.activeProfile.id,
        this.activeProfile.name,
        this.activeProfile.avatar,
        newTheme
      );
      if (updated) {
        this.syncProfile(updated);
      }
    }
  }

  formatDuration(totalSec) {
    const sec = Math.max(0, Math.round(totalSec || 0));
    if (sec < 60) return `${sec}s`;
    const mins = Math.floor(sec / 60);
    const remSec = sec % 60;
    if (mins < 60) return `${mins}m ${remSec}s`;
    const hrs = Math.floor(mins / 60);
    const remMin = mins % 60;
    return `${hrs}h ${remMin}m`;
  }

  formatOrdinal(n) {
    const mod100 = n % 100;
    if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
    const mod10 = n % 10;
    if (mod10 === 1) return `${n}st`;
    if (mod10 === 2) return `${n}nd`;
    if (mod10 === 3) return `${n}rd`;
    return `${n}th`;
  }

  async openStatsModal() {
    if (!this.activeProfile || !this.statsModal) return;

    // Refresh latest profiles from server so family leaderboard & records stay fresh across devices
    const fresh = await APIClient.getProfiles();
    if (Array.isArray(fresh) && fresh.length > 0) {
      this.profiles = fresh;
      const match = fresh.find(p => p.id === this.activeProfile.id);
      if (match) this.activeProfile = match;
    }

    this.renderStatsHeaderAndKPIs();
    this.renderStatsTab(this.activeStatsTab);
    this.statsModal.classList.remove('hidden');
  }

  closeStatsModal() {
    if (this.statsModal) this.statsModal.classList.add('hidden');
  }

  renderStatsHeaderAndKPIs() {
    const p = this.activeProfile;
    if (!p) return;

    const avEl = document.getElementById('statsAvatar');
    const nameEl = document.getElementById('statsProfileName');
    const subEl = document.getElementById('statsProfileSub');
    const kpiEl = document.getElementById('statsKpiGrid');

    if (avEl) avEl.textContent = AVATAR_ICONS[p.avatar] || '🦄';
    if (nameEl) nameEl.textContent = `${p.name}'s Stats & Records`;
    if (subEl) {
      const themeLabel = p.theme === 'space' ? '🚀 Space Dark' : '🌸 Magic Pink';
      subEl.textContent = p.dev_mode ? `${themeLabel} Theme · 🛠️ Developer Mode` : `${themeLabel} Theme`;
    }

    const solved = p.total_solved || 0;
    const storyStars = (p.story_progress && p.story_progress.total_stars) ? p.story_progress.total_stars : 0;
    const totalMoves = p.total_moves || 0;
    const totalTime = this.formatDuration(p.total_time_sec || 0);
    const miceCaught = p.total_mice_caught || 0;
    const snakesBeat = p.total_snakes_beat || 0;

    if (kpiEl) {
      kpiEl.innerHTML = `
        <div class="stats-kpi-card">
          <div class="stats-kpi-val">🧩 ${solved.toLocaleString()}</div>
          <div class="stats-kpi-lbl">Mazes Solved</div>
        </div>
        <div class="stats-kpi-card">
          <div class="stats-kpi-val">⭐ ${storyStars}</div>
          <div class="stats-kpi-lbl">Story Stars</div>
        </div>
        <div class="stats-kpi-card">
          <div class="stats-kpi-val">🐭 ${miceCaught} · 🐍 ${snakesBeat}</div>
          <div class="stats-kpi-lbl">Mice · Snakes</div>
        </div>
        <div class="stats-kpi-card">
          <div class="stats-kpi-val">⏱️ ${totalTime}</div>
          <div class="stats-kpi-lbl">${totalMoves.toLocaleString()} Moves</div>
        </div>
      `;
    }
  }

  renderStatsTab(tabName) {
    const body = document.getElementById('statsTabBody');
    const p = this.activeProfile;
    if (!body || !p) return;
    body.innerHTML = '';

    if (tabName === 'story') {
      const sp = p.story_progress || {};
      const scores = sp.level_scores || {};
      const keys = Object.keys(scores).sort((a, b) => {
        const ma = a.match(/ch(\d+)_lvl(\d+)/);
        const mb = b.match(/ch(\d+)_lvl(\d+)/);
        const ca = ma ? parseInt(ma[1], 10) : 0;
        const cb = mb ? parseInt(mb[1], 10) : 0;
        if (ca !== cb) return ca - cb;
        const la = ma ? parseInt(ma[2], 10) : 0;
        const lb = mb ? parseInt(mb[2], 10) : 0;
        return la - lb;
      });

      const summary = document.createElement('div');
      summary.className = 'stats-bests-row';
      summary.innerHTML = `
        <div class="stats-best-pill">
          <div class="stats-best-val">World ${sp.unlocked_chapter || 1}</div>
          <div class="stats-best-lbl">Unlocked World</div>
        </div>
        <div class="stats-best-pill">
          <div class="stats-best-val">Level ${sp.unlocked_level || 1}</div>
          <div class="stats-best-lbl">Current Level</div>
        </div>
        <div class="stats-best-pill">
          <div class="stats-best-val">⭐ ${sp.total_stars || 0}</div>
          <div class="stats-best-lbl">Story Stars</div>
        </div>
      `;
      body.appendChild(summary);

      if (keys.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'stats-empty';
        empty.textContent = 'No Story Mode levels completed yet — try World 1!';
        body.appendChild(empty);
        return;
      }

      const list = document.createElement('div');
      list.className = 'stats-records-list';
      keys.forEach(k => {
        const rec = scores[k];
        const m = k.match(/ch(\d+)_lvl(\d+)/);
        const title = m ? `World ${m[1]} · Level ${m[2]}` : k;
        const starsStr = '⭐'.repeat(Math.max(0, Math.min(3, rec.stars || 0))) || '—';
        const row = document.createElement('div');
        row.className = 'stats-record-row';
        row.innerHTML = `
          <div class="stats-record-main">
            <div class="stats-record-title">${title}</div>
            <div class="stats-record-meta">👣 ${rec.moves || 0} moves · ⏱️ ${(rec.time_sec || 0).toFixed(1)}s · 💎 ${rec.items_collected || 0}/${rec.total_items || 0}</div>
          </div>
          <div class="stats-record-right">${starsStr}</div>
        `;
        list.appendChild(row);
      });
      body.appendChild(list);
      return;
    }

    if (tabName === 'achievements') {
      const ach = computeProfileAchievements(p);
      const summary = document.createElement('div');
      summary.className = 'stats-bests-row';
      summary.innerHTML = `
        <div class="stats-best-pill">
          <div class="stats-best-val">🏅 ${ach.earnedCount} / ${ach.total}</div>
          <div class="stats-best-lbl">Total Medals</div>
        </div>
        <div class="stats-best-pill">
          <div class="stats-best-val">📖 ${ach.byCategory.story.earned}/${ach.byCategory.story.total}</div>
          <div class="stats-best-lbl">Story Medals</div>
        </div>
        <div class="stats-best-pill">
          <div class="stats-best-val">🎨 ${ach.byCategory.custom.earned}/${ach.byCategory.custom.total}</div>
          <div class="stats-best-lbl">Custom Feats</div>
        </div>
      `;
      body.appendChild(summary);

      // Category filter pills (All / Story & Worlds / Mechanics / Custom Feats / Milestones)
      const filterRow = document.createElement('div');
      filterRow.className = 'ach-filter-row';
      const filters = [
        { key: 'all', label: `All (${ach.earnedCount}/${ach.total})` },
        { key: 'story', label: `📖 Story (${ach.byCategory.story.earned}/${ach.byCategory.story.total})` },
        { key: 'mechanic', label: `⚙️ Mechanics (${ach.byCategory.mechanic.earned}/${ach.byCategory.mechanic.total})` },
        { key: 'custom', label: `🎨 Custom Feats (${ach.byCategory.custom.earned}/${ach.byCategory.custom.total})` },
        { key: 'milestone', label: `🏆 Milestones (${ach.byCategory.milestone.earned}/${ach.byCategory.milestone.total})` }
      ];
      filters.forEach(f => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `ach-filter-btn${this.activeAchFilter === f.key ? ' active' : ''}`;
        btn.textContent = f.label;
        btn.addEventListener('click', () => {
          this.activeAchFilter = f.key;
          this.renderStatsTab('achievements');
        });
        filterRow.appendChild(btn);
      });
      body.appendChild(filterRow);

      const grid = document.createElement('div');
      grid.className = 'ach-grid';
      const ordered = ach.earned.concat(ach.locked).filter(item =>
        this.activeAchFilter === 'all' || item.category === this.activeAchFilter
      );
      const tierLabels = {
        hard: '<span class="ach-tier-badge tier-hard">HARD</span>',
        brutal: '<span class="ach-tier-badge tier-brutal">BRUTAL</span>',
        mythic: '<span class="ach-tier-badge tier-mythic">MYTHIC</span>'
      };
      ordered.forEach(item => {
        const isEarned = ach.earnedIds.has(item.id);
        const card = document.createElement('div');
        card.className = `ach-card${isEarned ? '' : ' locked'}${item.tier && item.tier !== 'normal' ? ` tier-${item.tier}` : ''}`;
        const badgeHtml = tierLabels[item.tier] || '';
        const catTag = item.category === 'custom' ? '🎨 ' : '';
        card.innerHTML = `
          <span class="ach-card-icon">${isEarned ? item.icon : '🔒'}</span>
          <div class="ach-card-body">
            <div class="ach-card-head">
              <span class="ach-card-name">${catTag}${item.name}</span>
              ${badgeHtml}
            </div>
            <div class="ach-card-desc">${item.desc}</div>
          </div>
        `;
        grid.appendChild(card);
      });
      body.appendChild(grid);
      return;
    }

    if (tabName === 'family') {
      const sorted = this.profiles.slice().sort((a, b) => {
        const ds = (b.total_solved || 0) - (a.total_solved || 0);
        if (ds !== 0) return ds;
        const sa = (a.story_progress && a.story_progress.total_stars) ? a.story_progress.total_stars : 0;
        const sb = (b.story_progress && b.story_progress.total_stars) ? b.story_progress.total_stars : 0;
        return sb - sa;
      });
      const medals = ['🥇', '🥈', '🥉'];
      const list = document.createElement('div');
      list.className = 'stats-records-list';
      sorted.forEach((prof, idx) => {
        const isMe = prof.id === p.id;
        const stars = (prof.story_progress && prof.story_progress.total_stars) ? prof.story_progress.total_stars : 0;
        const row = document.createElement('div');
        row.className = `stats-leader-row${isMe ? ' is-me' : ''}`;
        const rankText = idx < 3 ? medals[idx] : `#${idx + 1}`;
        row.innerHTML = `
          <div class="stats-leader-left">
            <span class="stats-rank-badge">${rankText}</span>
            <span class="avatar-icon" style="font-size:1.5rem;">${AVATAR_ICONS[prof.avatar] || '🦄'}</span>
            <div>
              <div class="stats-record-title">${prof.name}${isMe ? ' (You)' : ''}</div>
              <div class="stats-record-meta">👣 ${(prof.total_moves || 0).toLocaleString()} moves · ⏱️ ${this.formatDuration(prof.total_time_sec || 0)}</div>
            </div>
          </div>
          <div style="text-align:right; font-weight:800; font-size:0.86rem;">
            <div>🧩 ${prof.total_solved || 0}</div>
            <div>⭐ ${stars}</div>
          </div>
        `;
        list.appendChild(row);
      });
      body.appendChild(list);
      return;
    }

    // Default tab: 'records' (Custom Maze Personal Bests, Shape Breakdown, and Top Records with Replay!)
    const rawRecs = p.maze_records || {};
    const parsed = Object.keys(rawRecs).map(key => {
      const r = rawRecs[key] || {};
      const parts = key.split('_');
      const shape = parts[0] || 'square';
      const size = parseInt(parts[1], 10) || 8;
      const seed = parts.slice(2).join('_') || '';
      return {
        key,
        shape,
        size,
        seed,
        bestMoves: r.best_moves || 0,
        bestTime: r.best_time || 0,
        bestStars: r.best_stars || 0,
        bestPct: r.best_percentile || 0,
        timesPlayed: r.times_played || 1
      };
    });

    if (parsed.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'stats-empty';
      empty.textContent = 'No Custom Maze records yet — solve a maze to set your first record!';
      body.appendChild(empty);
      return;
    }

    let fastest = Infinity;
    let biggestSize = 0;
    let bestPct = 0;
    let threeStarCount = 0;
    const byShape = {};

    parsed.forEach(item => {
      if (item.bestTime > 0 && item.bestTime < fastest) fastest = item.bestTime;
      if (item.size > biggestSize) biggestSize = item.size;
      if (item.bestPct > bestPct) bestPct = item.bestPct;
      if (item.bestStars >= 3) threeStarCount++;
      if (!byShape[item.shape]) byShape[item.shape] = { count: 0, plays: 0 };
      byShape[item.shape].count++;
      byShape[item.shape].plays += item.timesPlayed;
    });

    const bestsRow = document.createElement('div');
    bestsRow.className = 'stats-bests-row';
    bestsRow.innerHTML = `
      <div class="stats-best-pill">
        <div class="stats-best-val">${fastest < Infinity ? fastest.toFixed(1) + 's' : '—'}</div>
        <div class="stats-best-lbl">⚡ Fastest Solve</div>
      </div>
      <div class="stats-best-pill">
        <div class="stats-best-val">${biggestSize}×${biggestSize}</div>
        <div class="stats-best-lbl">🗺️ Biggest Maze</div>
      </div>
      <div class="stats-best-pill">
        <div class="stats-best-val">${bestPct > 0 ? this.formatOrdinal(bestPct) : ('⭐×' + threeStarCount)}</div>
        <div class="stats-best-lbl">${bestPct > 0 ? '🏅 Top Percentile' : '🏆 3-Star Solves'}</div>
      </div>
    `;
    body.appendChild(bestsRow);

    const shapeTitle = document.createElement('div');
    shapeTitle.className = 'stats-section-title';
    shapeTitle.textContent = 'Mazes Solved by Shape';
    body.appendChild(shapeTitle);

    const shapeGrid = document.createElement('div');
    shapeGrid.className = 'stats-shape-grid';
    ['square', 'rectangle', 'circle', 'triangle', 'hexagon', 'star'].forEach(sh => {
      const st = byShape[sh] || { count: 0, plays: 0 };
      const chip = document.createElement('div');
      chip.className = 'stats-shape-chip';
      chip.innerHTML = `<span>${SHAPE_LABELS[sh] || sh}</span><strong>${st.plays}</strong>`;
      shapeGrid.appendChild(chip);
    });
    body.appendChild(shapeGrid);

    const recTitle = document.createElement('div');
    recTitle.className = 'stats-section-title';
    recTitle.textContent = `Top Custom Maze Records (${parsed.length} unique mazes)`;
    body.appendChild(recTitle);

    // Sort by biggest size -> best stars -> best percentile -> fastest time
    parsed.sort((a, b) => {
      if (b.bestStars !== a.bestStars) return b.bestStars - a.bestStars;
      if (b.size !== a.size) return b.size - a.size;
      if (b.bestPct !== a.bestPct) return b.bestPct - a.bestPct;
      return (a.bestTime || 9999) - (b.bestTime || 9999);
    });

    const list = document.createElement('div');
    list.className = 'stats-records-list';
    parsed.slice(0, 25).forEach(item => {
      const row = document.createElement('div');
      row.className = 'stats-record-row';
      const starsStr = item.bestStars > 0 ? '⭐'.repeat(Math.min(3, item.bestStars)) : '';
      const pctStr = item.bestPct > 0 ? ` · 🏅 ${this.formatOrdinal(item.bestPct)}` : '';
      const playsStr = item.timesPlayed > 1 ? ` · ${item.timesPlayed}×` : '';

      const mainDiv = document.createElement('div');
      mainDiv.className = 'stats-record-main';
      mainDiv.innerHTML = `
        <div class="stats-record-title">${SHAPE_LABELS[item.shape] || item.shape} · ${item.size}×${item.size} ${starsStr}</div>
        <div class="stats-record-meta">⏱️ ${item.bestTime.toFixed(1)}s · 👣 ${item.bestMoves} moves${pctStr}${playsStr} · Seed ${item.seed}</div>
      `;

      const rightDiv = document.createElement('div');
      rightDiv.className = 'stats-record-right';
      if (item.seed && this.onReplayRecord) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'stats-replay-btn';
        btn.textContent = '▶️ Replay';
        btn.addEventListener('click', () => {
          this.closeStatsModal();
          this.onReplayRecord({ shape: item.shape, size: item.size, seed: item.seed });
        });
        rightDiv.appendChild(btn);
      }

      row.appendChild(mainDiv);
      row.appendChild(rightDiv);
      list.appendChild(row);
    });
    body.appendChild(list);
  }
}
