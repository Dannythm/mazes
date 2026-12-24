package storage

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"sync"
	"time"

	"labirynths/internal/models"
)

type Store struct {
	mu       sync.RWMutex
	filePath string
	profiles map[string]*models.Profile
}

func NewStore(dataDir string) (*Store, error) {
	if err := os.MkdirAll(dataDir, 0755); err != nil {
		return nil, fmt.Errorf("failed to create data directory: %w", err)
	}

	fp := filepath.Join(dataDir, "profiles.json")
	store := &Store{
		filePath: fp,
		profiles: make(map[string]*models.Profile),
	}

	if err := store.load(); err != nil {
		if os.IsNotExist(err) {
			store.createDefaults()
			_ = store.save()
		} else {
			return nil, fmt.Errorf("error loading profiles: %w", err)
		}
	}

	return store, nil
}

func (s *Store) createDefaults() {
	def1 := &models.Profile{
		ID:           "prof_magic",
		Name:         "Fairy Star",
		Avatar:       "unicorn",
		Theme:        "magic",
		TotalSolved:  0,
		StoryProgress: models.StoryProgress{
			TotalStars:      0,
			UnlockedChapter: 1,
			UnlockedLevel:   1,
			LevelStars:      make(map[string]int),
			LevelScores:     make(map[string]models.LevelRecord),
		},
		MazeRecords: make(map[string]models.Record),
		CreatedAt:   time.Now(),
		UpdatedAt:   time.Now(),
	}

	def2 := &models.Profile{
		ID:           "prof_space",
		Name:         "Space Explorer",
		Avatar:       "rocket",
		Theme:        "space",
		TotalSolved:  0,
		StoryProgress: models.StoryProgress{
			TotalStars:      0,
			UnlockedChapter: 1,
			UnlockedLevel:   1,
			LevelStars:      make(map[string]int),
			LevelScores:     make(map[string]models.LevelRecord),
		},
		MazeRecords: make(map[string]models.Record),
		CreatedAt:   time.Now(),
		UpdatedAt:   time.Now(),
	}

	s.profiles[def1.ID] = def1
	s.profiles[def2.ID] = def2
}

func (s *Store) load() error {
	data, err := os.ReadFile(s.filePath)
	if err != nil {
		return err
	}

	var list []*models.Profile
	if err := json.Unmarshal(data, &list); err != nil {
		return err
	}

	s.profiles = make(map[string]*models.Profile)
	for _, p := range list {
		if p.StoryProgress.LevelStars == nil {
			p.StoryProgress.LevelStars = make(map[string]int)
		}
		if p.StoryProgress.LevelScores == nil {
			p.StoryProgress.LevelScores = make(map[string]models.LevelRecord)
		}
		if p.MazeRecords == nil {
			p.MazeRecords = make(map[string]models.Record)
		}
		s.profiles[p.ID] = p
	}
	return nil
}

func (s *Store) save() error {
	list := make([]*models.Profile, 0, len(s.profiles))
	for _, p := range s.profiles {
		list = append(list, p)
	}

	data, err := json.MarshalIndent(list, "", "  ")
	if err != nil {
		return err
	}

	return os.WriteFile(s.filePath, data, 0644)
}

func sortProfilesStable(list []*models.Profile) {
	sort.Slice(list, func(i, j int) bool {
		if !list[i].CreatedAt.Equal(list[j].CreatedAt) {
			return list[i].CreatedAt.Before(list[j].CreatedAt)
		}
		return list[i].ID < list[j].ID
	})
}

func (s *Store) GetAllProfiles() []*models.Profile {
	s.mu.RLock()
	defer s.mu.RUnlock()

	list := make([]*models.Profile, 0, len(s.profiles))
	for _, p := range s.profiles {
		list = append(list, p)
	}
	sortProfilesStable(list)
	return list
}

func (s *Store) GetProfile(id string) (*models.Profile, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	p, ok := s.profiles[id]
	return p, ok
}

func (s *Store) CreateProfile(name, avatar, theme string) (*models.Profile, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	id := fmt.Sprintf("prof_%d", time.Now().UnixNano())
	if theme == "" {
		theme = "magic"
	}
	if avatar == "" {
		avatar = "unicorn"
	}

	p := &models.Profile{
		ID:           id,
		Name:         name,
		Avatar:       avatar,
		Theme:        theme,
		TotalSolved:  0,
		StoryProgress: models.StoryProgress{
			TotalStars:      0,
			UnlockedChapter: 1,
			UnlockedLevel:   1,
			LevelStars:      make(map[string]int),
			LevelScores:     make(map[string]models.LevelRecord),
		},
		MazeRecords: make(map[string]models.Record),
		CreatedAt:   time.Now(),
		UpdatedAt:   time.Now(),
	}

	s.profiles[id] = p
	if err := s.save(); err != nil {
		return nil, err
	}
	return p, nil
}

func (s *Store) UpdateProfile(id string, name, avatar, theme string) (*models.Profile, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	p, ok := s.profiles[id]
	if !ok {
		return nil, fmt.Errorf("profile not found: %s", id)
	}

	if name != "" {
		p.Name = name
	}
	if avatar != "" {
		p.Avatar = avatar
	}
	if theme != "" {
		p.Theme = theme
	}
	p.UpdatedAt = time.Now()

	if err := s.save(); err != nil {
		return nil, err
	}
	return p, nil
}

func (s *Store) RecordSolve(payload models.MazeSolvePayload) (*models.Profile, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	p, ok := s.profiles[payload.ProfileID]
	if !ok {
		return nil, fmt.Errorf("profile not found: %s", payload.ProfileID)
	}

	p.TotalSolved++
	p.TotalMoves += payload.Moves
	p.TotalTimeSec += payload.TimeSec
	p.TotalResets += payload.Resets
	if payload.MouseCaught {
		p.TotalMiceCaught++
	}
	if payload.SnakeBeat {
		p.TotalSnakesBeat++
	}
	if len(payload.EarnedAchievements) > 0 {
		existingSet := make(map[string]bool, len(p.EarnedAchievements))
		for _, id := range p.EarnedAchievements {
			existingSet[id] = true
		}
		for _, id := range payload.EarnedAchievements {
			if id != "" && !existingSet[id] {
				p.EarnedAchievements = append(p.EarnedAchievements, id)
				existingSet[id] = true
			}
		}
	}
	p.UpdatedAt = time.Now()

	if payload.Mode == "story" {
		const mainStoryWorlds = 20
		const maxStoryWorlds = 21
		worldLevelCounts := [maxStoryWorlds]int{
			10, 12, 15, 15, 18, // Act I: 70 levels
			15, 16, 18, 20, 20, // Act II: 89 levels
			20, 22, 24, 24, 26, // Act III: 116 levels
			28, 30, 32, 35, 100, // Act IV: 225 levels (Main Total: 500)
			150, // Act V Bonus DLC — World 21: The Invisible Paths (150 levels -> Grand Total: 650!)
		}
		getWorldMaxLevel := func(ch int) int {
			if ch < 1 || ch > maxStoryWorlds {
				return 10
			}
			return worldLevelCounts[ch-1]
		}
		getRequiredStarsToPassWorld := func(ch int) int {
			cum := 0
			for i := 0; i < ch && i < mainStoryWorlds; i++ {
				cum += worldLevelCounts[i]
			}
			return (cum * 3) / 2
		}

		levelKey := fmt.Sprintf("ch%d_lvl%d", payload.Chapter, payload.Level)

		// Honor calibrated Story Mode stars (1..3) sent by scoring engine; fallback to item ratio if omitted
		stars := payload.Stars
		if stars < 1 || stars > 3 {
			if payload.ItemsTotal > 0 {
				ratio := float64(payload.ItemsGot) / float64(payload.ItemsTotal)
				if ratio >= 1.0 {
					stars = 3
				} else if ratio >= 0.5 {
					stars = 2
				} else {
					stars = 1
				}
			} else {
				stars = 1
			}
		}

		oldStars := p.StoryProgress.LevelStars[levelKey]
		if stars > oldStars {
			p.StoryProgress.LevelStars[levelKey] = stars
		}
		total := 0
		for _, st := range p.StoryProgress.LevelStars {
			total += st
		}
		p.StoryProgress.TotalStars = total

		// Keep best personal record per Story level (highest stars, then fewest moves / fastest time)
		prevRec, hasPrev := p.StoryProgress.LevelScores[levelKey]
		if !hasPrev || stars > prevRec.Stars || (stars == prevRec.Stars && (payload.TimeSec < prevRec.TimeSec || payload.Moves < prevRec.Moves)) {
			bestMoves := payload.Moves
			bestTime := payload.TimeSec
			if hasPrev && stars == prevRec.Stars {
				if prevRec.Moves > 0 && prevRec.Moves < bestMoves {
					bestMoves = prevRec.Moves
				}
				if prevRec.TimeSec > 0 && prevRec.TimeSec < bestTime {
					bestTime = prevRec.TimeSec
				}
			}
			p.StoryProgress.LevelScores[levelKey] = models.LevelRecord{
				Stars:          stars,
				Moves:          bestMoves,
				TimeSec:        bestTime,
				ItemsCollected: payload.ItemsGot,
				TotalItems:     payload.ItemsTotal,
				CompletedAt:    time.Now(),
			}
		}

		if p.StoryProgress.UnlockedChapter < 1 {
			p.StoryProgress.UnlockedChapter = 1
		}
		if p.StoryProgress.UnlockedLevel < 1 {
			p.StoryProgress.UnlockedLevel = 1
		}

		// Unlock next level within the current frontier main world (World 21 DLC tracks its own progression via level_stars!)
		if payload.Chapter <= mainStoryWorlds {
			curMaxLvl := getWorldMaxLevel(p.StoryProgress.UnlockedChapter)
			if payload.Chapter == p.StoryProgress.UnlockedChapter && payload.Level >= p.StoryProgress.UnlockedLevel && payload.Level < curMaxLvl {
				p.StoryProgress.UnlockedLevel = payload.Level + 1
			}
		}

		// Re-check main campaign world promotion (Worlds 1..20; World 21 DLC unlocks automatically upon reaching Act IV / World 16!)
		for p.StoryProgress.UnlockedChapter < mainStoryWorlds {
			curCh := p.StoryProgress.UnlockedChapter
			bossLvl := getWorldMaxLevel(curCh)
			bossKey := fmt.Sprintf("ch%d_lvl%d", curCh, bossLvl)
			reqStars := getRequiredStarsToPassWorld(curCh)
			if p.StoryProgress.LevelStars[bossKey] > 0 && p.StoryProgress.TotalStars >= reqStars {
				p.StoryProgress.UnlockedChapter = curCh + 1
				p.StoryProgress.UnlockedLevel = 1
			} else {
				break
			}
		}
	} else {
		recKey := payload.MazeID
		existing, ok := p.MazeRecords[recKey]
		if !ok {
			p.MazeRecords[recKey] = models.Record{
				BestMoves:      payload.Moves,
				BestTime:       payload.TimeSec,
				BestStars:      payload.Stars,
				BestPercentile: payload.Percentile,
				Resets:         payload.Resets,
				TimesPlayed:    1,
			}
		} else {
			existing.TimesPlayed++
			existing.Resets += payload.Resets
			if payload.Moves < existing.BestMoves || existing.BestMoves == 0 {
				existing.BestMoves = payload.Moves
			}
			if payload.TimeSec < existing.BestTime || existing.BestTime == 0 {
				existing.BestTime = payload.TimeSec
			}
			if payload.Stars > existing.BestStars {
				existing.BestStars = payload.Stars
			}
			if payload.Percentile > existing.BestPercentile {
				existing.BestPercentile = payload.Percentile
			}
			p.MazeRecords[recKey] = existing
		}
	}

	if err := s.save(); err != nil {
		return nil, err
	}

	return p, nil
}

func (s *Store) DeleteProfile(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	delete(s.profiles, id)
	return s.save()
}

func resetProfileStats(p *models.Profile) {
	p.TotalSolved = 0
	p.TotalMoves = 0
	p.TotalTimeSec = 0
	p.TotalResets = 0
	p.TotalMiceCaught = 0
	p.TotalSnakesBeat = 0
	p.EarnedAchievements = nil
	p.StoryProgress = models.StoryProgress{
		TotalStars:      0,
		UnlockedChapter: 1,
		UnlockedLevel:   1,
		LevelStars:      make(map[string]int),
		LevelScores:     make(map[string]models.LevelRecord),
	}
	p.MazeRecords = make(map[string]models.Record)
	p.UpdatedAt = time.Now()
}

func (s *Store) ResetProfileStats(id string) ([]*models.Profile, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	p, ok := s.profiles[id]
	if !ok {
		return nil, fmt.Errorf("profile not found: %s", id)
	}
	resetProfileStats(p)
	if err := s.save(); err != nil {
		return nil, err
	}
	list := make([]*models.Profile, 0, len(s.profiles))
	for _, prof := range s.profiles {
		list = append(list, prof)
	}
	sortProfilesStable(list)
	return list, nil
}

func (s *Store) ResetAllProfilesStats() ([]*models.Profile, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	list := make([]*models.Profile, 0, len(s.profiles))
	for _, prof := range s.profiles {
		resetProfileStats(prof)
		list = append(list, prof)
	}
	sortProfilesStable(list)
	if err := s.save(); err != nil {
		return nil, err
	}
	return list, nil
}
