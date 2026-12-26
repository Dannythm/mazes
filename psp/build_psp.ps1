# Builds Kid Maze Explorer for Sony PSP (CFW EBOOT.PBP) using the official pspdev Docker image.
# Output: psp/dist/MazeExplorer/EBOOT.PBP (copy folder to ms0:/PSP/GAME/MazeExplorer/ or open in PPSSPP!)
param(
    [switch]$Clean
)

$ErrorActionPreference = "Stop"
$RepoRoot = (Resolve-Path "$PSScriptRoot\..").Path
$DistDir = Join-Path $PSScriptRoot "dist\MazeExplorer"

if ($Clean -and (Test-Path (Join-Path $PSScriptRoot "build-psp"))) {
    Remove-Item -Recurse -Force (Join-Path $PSScriptRoot "build-psp")
}

Write-Host "Building Kid Maze Explorer for PSP via pspdev/pspdev:latest..." -ForegroundColor Cyan

$BuildCmd = "psp-cmake -DCMAKE_BUILD_TYPE=Release -DBUILD_PRX=1 -S /src/psp -B /src/psp/build-psp && cmake --build /src/psp/build-psp -j"
docker run --rm -v "${RepoRoot}:/src" -w /src/psp pspdev/pspdev:latest bash -c $BuildCmd
if ($LASTEXITCODE -ne 0) {
    throw "PSP Docker build failed (exit $LASTEXITCODE). Make sure Docker Desktop is running!"
}

New-Item -ItemType Directory -Force -Path $DistDir | Out-Null
Copy-Item -Force (Join-Path $PSScriptRoot "build-psp\EBOOT.PBP") (Join-Path $DistDir "EBOOT.PBP")

Write-Host ""
Write-Host "SUCCESS! Ready to play:" -ForegroundColor Green
Write-Host "  -> $DistDir\EBOOT.PBP" -ForegroundColor Yellow
Write-Host "  * Test in PPSSPP: File -> Load -> select EBOOT.PBP"
Write-Host "  * Run on PSP-2000: copy the MazeExplorer folder to ms0:/PSP/GAME/"
