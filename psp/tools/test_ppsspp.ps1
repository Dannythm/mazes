# Automated Visual QA Runner for Kid Maze Explorer PSP via PPSSPP!
# Launches EBOOT.PBP in PPSSPP with a temporary autotest.txt, captures exact 480x272
# frames rendered by PSP's GPU, converts them to PNG in psp/build-psp/shots/, and cleans up.
param(
    [string]$PpssppExe = "E:\Emulation\PPSSPP\PPSSPPWindows64.exe",
    [string[]]$Scenes = @("map:1", "map:7", "map:21", "story:2:4", "story:3:1", "story:3:6", "story:3:10", "story:20:50")
)

$ErrorActionPreference = "Stop"
$DistDir  = Join-Path $PSScriptRoot "..\dist\MazeExplorer"
$Eboot    = (Resolve-Path (Join-Path $DistDir "EBOOT.PBP")).Path
$ShotsOut = Join-Path $PSScriptRoot "..\build-psp\shots"

if (-not (Test-Path $PpssppExe)) {
    throw "PPSSPP not found at: $PpssppExe"
}

New-Item -ItemType Directory -Force -Path $ShotsOut | Out-Null
Get-ChildItem $ShotsOut -Filter "*.png" -ErrorAction SilentlyContinue | Remove-Item -Force
Get-ChildItem $DistDir -Filter "shot_*.bmp" -ErrorAction SilentlyContinue | Remove-Item -Force
Remove-Item -Force -ErrorAction SilentlyContinue (Join-Path $DistDir "autotest_done.txt")
Remove-Item -Force -ErrorAction SilentlyContinue (Join-Path $DistDir "autotest_err.txt")

$AutoFile = Join-Path $DistDir "autotest.txt"
$Scenes -join "`n" | Set-Content -Path $AutoFile -Encoding ASCII

Write-Host "Launching PPSSPP for automated visual capture ($($Scenes.Count) scenes)..." -ForegroundColor Cyan
$proc = Start-Process -FilePath $PpssppExe -ArgumentList "--graphics=software","`"$Eboot`"" -PassThru

$doneFile = Join-Path $DistDir "autotest_done.txt"
$deadline = (Get-Date).AddSeconds(18)
while ((Get-Date) -lt $deadline) {
    if ($proc.HasExited) { break }
    if (Test-Path $doneFile) {
        Start-Sleep -Milliseconds 400
        break
    }
    Start-Sleep -Milliseconds 250
}

if (-not $proc.HasExited) {
    try { $proc.CloseMainWindow() | Out-Null; Start-Sleep -Milliseconds 400 } catch {}
    if (-not $proc.HasExited) { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue }
}

# Clean temporary trigger files from dist folder
Remove-Item -Force -ErrorAction SilentlyContinue $AutoFile
Remove-Item -Force -ErrorAction SilentlyContinue $doneFile

if (Test-Path (Join-Path $DistDir "autotest_err.txt")) {
    Write-Host "Auto-test warnings:" -ForegroundColor Yellow
    Get-Content (Join-Path $DistDir "autotest_err.txt")
    Remove-Item -Force -ErrorAction SilentlyContinue (Join-Path $DistDir "autotest_err.txt")
}

# Convert captured BMPs to compact PNGs for inspection
$bmps = Get-ChildItem $DistDir -Filter "shot_*.bmp" | Sort-Object Name
if ($bmps.Count -eq 0) {
    Write-Host "No BMP frames captured from SDL_RenderReadPixels." -ForegroundColor Yellow
    exit 2
}

$pyCode = @"
import sys
from pathlib import Path
from PIL import Image
dist = Path(sys.argv[1])
out = Path(sys.argv[2])
for bmp in sorted(dist.glob('shot_*.bmp')):
    im = Image.open(bmp).convert('RGB')
    dst = out / (bmp.stem + '.png')
    im.save(dst, format='PNG')
    bmp.unlink()
    print(f'Saved: {dst} ({im.size[0]}x{im.size[1]})')
"@
python -c $pyCode $DistDir $ShotsOut
