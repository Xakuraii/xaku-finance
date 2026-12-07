param(
    [ValidateSet("desktop", "web", "both")]
    [string]$Target = "desktop",
    [switch]$Web,
    [switch]$Rebuild
)

. (Join-Path $PSScriptRoot "env.ps1")

if ($Web) {
    $Target = "web"
}

function Test-DesktopBinaryStale {
    param([string]$BinaryPath)

    if (-not (Test-Path $BinaryPath)) {
        return $true
    }

    $binaryTime = (Get-Item $BinaryPath).LastWriteTimeUtc
    $watchPaths = @(
        (Join-Path $RepoRoot "frontend\src"),
        (Join-Path $RepoRoot "frontend\public"),
        (Join-Path $RepoRoot "frontend\index.html"),
        (Join-Path $RepoRoot "frontend\package.json"),
        (Join-Path $RepoRoot "src-tauri\src"),
        (Join-Path $RepoRoot "src-tauri\icons"),
        (Join-Path $RepoRoot "src-tauri\Cargo.toml"),
        (Join-Path $RepoRoot "src-tauri\tauri.conf.json")
    )

    foreach ($watchPath in $watchPaths) {
        if (-not (Test-Path $watchPath)) { continue }
        $item = Get-Item $watchPath
        if ($item.PSIsContainer) {
            $newer = Get-ChildItem -Path $watchPath -Recurse -File |
                Where-Object { $_.LastWriteTimeUtc -gt $binaryTime } |
                Select-Object -First 1
            if ($newer) { return $true }
        } elseif ($item.LastWriteTimeUtc -gt $binaryTime) {
            return $true
        }
    }

    return $false
}

$ExePath = Join-Path $RepoRoot "src-tauri\target\release\xakufinance.exe"
$RunningApp = Get-Process -Name "xakufinance" -ErrorAction SilentlyContinue

if ($Target -in @("desktop", "both")) {
    if ($RunningApp) {
        Write-Host "[XakuFinance] xakufinance.exe is already running (close it first if you want a fresh rebuild)." -ForegroundColor Yellow
    } elseif ($Rebuild -or (Test-DesktopBinaryStale -BinaryPath $ExePath)) {
        Write-Host "[XakuFinance] Building updated XakuFinance 1.0.0 desktop binary..." -ForegroundColor Yellow
        Initialize-XakuBuildEnv
        Ensure-NodeDependencies
        npx tauri build --no-bundle
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    }

    if (-not $RunningApp) {
        Write-Host "[XakuFinance] Launching desktop app: $ExePath" -ForegroundColor Green
        Start-Process -FilePath $ExePath
    }
}

if ($Target -in @("web", "both")) {
    Ensure-NodeDependencies
    Write-Host "[XakuFinance] Starting web landing page at http://localhost:5173 ..." -ForegroundColor Green
    npm --prefix frontend run dev -- --open
    exit $LASTEXITCODE
}
