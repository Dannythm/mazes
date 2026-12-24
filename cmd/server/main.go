package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"log"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"strings"

	"labirynths/internal/models"
	"labirynths/internal/storage"
)

func getLocalIPs() []string {
	var ips []string
	ifaces, err := net.Interfaces()
	if err != nil {
		return ips
	}
	for _, i := range ifaces {
		if i.Flags&net.FlagUp == 0 || i.Flags&net.FlagLoopback != 0 {
			continue
		}
		addrs, err := i.Addrs()
		if err != nil {
			continue
		}
		for _, addr := range addrs {
			var ip net.IP
			switch v := addr.(type) {
			case *net.IPNet:
				ip = v.IP
			case *net.IPAddr:
				ip = v.IP
			}
			if ip == nil || ip.IsLoopback() {
				continue
			}
			ip = ip.To4()
			if ip == nil {
				continue
			}
			ips = append(ips, ip.String())
		}
	}
	return ips
}

func printQR(portStr string, devNames []string) {
	fmt.Printf("\n=======================================================\n")
	fmt.Printf("   🧩 KID MAZE EXPLORER - SERVER STARTED 🧩\n")
	fmt.Printf("=======================================================\n\n")

	fmt.Printf(" Open in Browser on Host PC:\n   -> http://localhost%s/maze\n\n", portStr)
	fmt.Printf(" Access on iPad / Local Network:\n")
	ips := getLocalIPs()
	if len(ips) > 0 {
		for _, ip := range ips {
			fmt.Printf("   -> http://%s%s/maze\n", ip, portStr)
		}
	} else {
		fmt.Printf("   -> http://<YOUR-PC-IP>%s/maze\n", portStr)
	}

	if len(devNames) > 0 {
		fmt.Printf("\n 🛠️  Developer Mode enabled for: %s\n", strings.Join(devNames, ", "))
	}

	fmt.Printf("\n=======================================================\n")
	fmt.Printf(" Tip: Scan or open the link above on your iPad!\n")
	fmt.Printf("=======================================================\n\n")
}

func hasWebDir(dir string) bool {
	info, err := os.Stat(filepath.Join(dir, "web", "index.html"))
	return err == nil && !info.IsDir()
}

func walkUpForRoot(start string) string {
	dir, err := filepath.Abs(start)
	if err != nil {
		return ""
	}
	for {
		if hasWebDir(dir) {
			return dir
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			return ""
		}
		dir = parent
	}
}

func findProjectRoot() string {
	if wd, err := os.Getwd(); err == nil {
		if root := walkUpForRoot(wd); root != "" {
			return root
		}
	}
	if exe, err := os.Executable(); err == nil {
		if root := walkUpForRoot(filepath.Dir(exe)); root != "" {
			return root
		}
	}
	if _, srcFile, _, ok := runtime.Caller(0); ok {
		if root := walkUpForRoot(filepath.Dir(srcFile)); root != "" {
			return root
		}
	}
	wd, err := os.Getwd()
	if err != nil {
		return "."
	}
	return wd
}

func main() {
	devFlag := flag.String("dev", "", "Optional username (or comma-separated usernames) to grant Developer Mode")
	flag.Parse()

	devUsers := make(map[string]bool)
	var devNames []string
	rawDev := strings.TrimSpace(*devFlag)
	if rawDev != "" {
		// Support unquoted multi-word usernames like `-dev Space Explorer` as well as quoted/comma-separated lists
		if len(flag.Args()) > 0 {
			rawDev = rawDev + " " + strings.Join(flag.Args(), " ")
		}
		for _, part := range strings.Split(rawDev, ",") {
			name := strings.TrimSpace(part)
			if name != "" {
				lower := strings.ToLower(name)
				if !devUsers[lower] {
					devUsers[lower] = true
					devNames = append(devNames, name)
				}
			}
		}
	}

	withDevMode := func(p *models.Profile) models.Profile {
		cp := *p
		cp.DevMode = devUsers[strings.ToLower(strings.TrimSpace(cp.Name))]
		return cp
	}

	rootDir := findProjectRoot()
	dataDir := filepath.Join(rootDir, "data")
	webDir := filepath.Join(rootDir, "web")
	if !hasWebDir(rootDir) {
		log.Fatalf("Could not locate web/index.html (resolved root: %s)", rootDir)
	}

	store, err := storage.NewStore(dataDir)
	if err != nil {
		log.Fatalf("Failed to initialize profile store: %v", err)
	}

	rawFS := http.FileServer(http.Dir(webDir))
	fs := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
		w.Header().Set("Pragma", "no-cache")
		w.Header().Set("Expires", "0")
		rawFS.ServeHTTP(w, r)
	})

	handleProfiles := func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type")

		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}

		if r.Method == http.MethodGet {
			profiles := store.GetAllProfiles()
			out := make([]models.Profile, 0, len(profiles))
			for _, p := range profiles {
				out = append(out, withDevMode(p))
			}
			_ = json.NewEncoder(w).Encode(out)
			return
		}

		if r.Method == http.MethodPost {
			var payload models.CreateProfilePayload
			if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
				http.Error(w, err.Error(), http.StatusBadRequest)
				return
			}
			p, err := store.CreateProfile(payload.Name, payload.Avatar, payload.Theme)
			if err != nil {
				http.Error(w, err.Error(), http.StatusInternalServerError)
				return
			}
			_ = json.NewEncoder(w).Encode(withDevMode(p))
			return
		}

		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
	}

	handleProfileID := func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, PUT, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type")

		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}

		id := strings.TrimPrefix(r.URL.Path, "/api/profiles/")
		id = strings.TrimPrefix(id, "maze/api/profiles/")
		if id == "" {
			http.Error(w, "Missing profile ID", http.StatusBadRequest)
			return
		}

		if r.Method == http.MethodGet {
			p, ok := store.GetProfile(id)
			if !ok {
				http.Error(w, "Profile not found", http.StatusNotFound)
				return
			}
			_ = json.NewEncoder(w).Encode(withDevMode(p))
			return
		}

		if r.Method == http.MethodPut {
			var payload models.UpdateProfilePayload
			if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
				http.Error(w, err.Error(), http.StatusBadRequest)
				return
			}
			updated, err := store.UpdateProfile(id, payload.Name, payload.Avatar, payload.Theme)
			if err != nil {
				http.Error(w, err.Error(), http.StatusInternalServerError)
				return
			}
			_ = json.NewEncoder(w).Encode(withDevMode(updated))
			return
		}

		if r.Method == http.MethodDelete {
			if err := store.DeleteProfile(id); err != nil {
				http.Error(w, err.Error(), http.StatusInternalServerError)
				return
			}
			_ = json.NewEncoder(w).Encode(map[string]bool{"success": true})
			return
		}

		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
	}

	handleSolve := func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type")

		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}

		if r.Method != http.MethodPost {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}

		var payload models.MazeSolvePayload
		if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}

		updatedProf, err := store.RecordSolve(payload)
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}

		_ = json.NewEncoder(w).Encode(withDevMode(updatedProf))
	}

	handleDevReset := func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type")

		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}
		if r.Method != http.MethodPost {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}

		var req struct {
			RequesterID string `json:"requester_id"`
			Scope       string `json:"scope"` // "self" or "all"
		}
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}

		requester, ok := store.GetProfile(req.RequesterID)
		if !ok || !devUsers[strings.ToLower(strings.TrimSpace(requester.Name))] {
			http.Error(w, "Forbidden: Developer Mode required", http.StatusForbidden)
			return
		}

		var updated []*models.Profile
		var err error
		if req.Scope == "all" {
			updated, err = store.ResetAllProfilesStats()
		} else if req.Scope == "self" {
			updated, err = store.ResetProfileStats(req.RequesterID)
		} else {
			http.Error(w, "Invalid reset scope (expected 'self' or 'all')", http.StatusBadRequest)
			return
		}
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}

		out := make([]models.Profile, 0, len(updated))
		for _, p := range updated {
			out = append(out, withDevMode(p))
		}
		_ = json.NewEncoder(w).Encode(out)
	}

	// API routes
	http.HandleFunc("/api/profiles", handleProfiles)
	http.HandleFunc("/maze/api/profiles", handleProfiles)

	http.HandleFunc("/api/profiles/", handleProfileID)
	http.HandleFunc("/maze/api/profiles/", handleProfileID)

	http.HandleFunc("/api/solve", handleSolve)
	http.HandleFunc("/maze/api/solve", handleSolve)

	http.HandleFunc("/api/dev/reset", handleDevReset)
	http.HandleFunc("/maze/api/dev/reset", handleDevReset)

	// Favicon route (avoids browser 404 on /favicon.ico)
	handleFavicon := func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "image/svg+xml")
		w.Header().Set("Cache-Control", "public, max-age=86400")
		http.ServeFile(w, r, filepath.Join(webDir, "favicon.svg"))
	}
	http.HandleFunc("/favicon.ico", handleFavicon)
	http.HandleFunc("/maze/favicon.ico", handleFavicon)

	// Web routes
	http.Handle("/maze/", http.StripPrefix("/maze", fs))
	http.HandleFunc("/maze", func(w http.ResponseWriter, r *http.Request) {
		http.Redirect(w, r, "/maze/", http.StatusFound)
	})

	http.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/" {
			http.Redirect(w, r, "/maze/", http.StatusFound)
			return
		}
		fs.ServeHTTP(w, r)
	})

	port := ":80"
	listener, err := net.Listen("tcp", "0.0.0.0:80")
	if err != nil {
		port = ":8080"
		listener, err = net.Listen("tcp", "0.0.0.0:8080")
		if err != nil {
			log.Fatalf("Server failed to bind listener: %v", err)
		}
	}

	portStr := port
	if port == ":80" {
		portStr = ""
	}

	printQR(portStr, devNames)
	if err := http.Serve(listener, nil); err != nil {
		log.Fatalf("Server failed: %v", err)
	}
}
