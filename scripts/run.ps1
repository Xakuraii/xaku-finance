<#
.SYNOPSIS
Unified XakuFinance 1.0.0 runner for desktop, web landing page, dev, tests, and release builds.

.EXAMPLE
.\scripts\run.ps1            # Launch both Desktop app and Web landing page
.\scripts\run.ps1 desktop    # Launch Desktop app only
.\scripts\run.ps1 web        # Launch Web landing page only (http://localhost:5173)
.\scripts\run.ps1 dev        # Start hot-reload Tauri + Vite dev mode
.\scripts\run.ps1 test       # Run all frontend + Rust checks and tests
.\scripts\run.ps1 build      # Build release .exe + Windows NSIS/MSI installers
#>
[CmdletBinding()]
param(
    [Parameter(Position = 0)]
    [ValidateSet("all", "desktop", "web", "dev", "test", "build", "help")]
    [string]$Mode = "all",
    [switch]$Web,
    [switch]$Desktop,
    [switch]$Rebuild,
    [switch]$OpenWeb,
    [int]$Port = 5173
)

$ErrorActionPreference = "Stop"
$global:LASTEXITCODE = 0
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
Set-Location $RepoRoot

if ($Web -and $Desktop) {
    $Mode = "all"
} elseif ($Web) {
    $Mode = "web"
} elseif ($Desktop) {
    $Mode = "desktop"
}

function Show-Usage {
    Write-Host ""
    Write-Host "XakuFinance 1.0.0 — Unified Runner (scripts\run.ps1)" -ForegroundColor Yellow
    Write-Host "  .\scripts\run.ps1             Launch BOTH desktop app and web landing page (default)"
    Write-Host "  .\scripts\run.ps1 desktop     Launch desktop app directly (no build unless -Rebuild)"
    Write-Host "  .\scripts\run.ps1 web         Launch web landing page only (http://localhost:$Port)"
    Write-Host "  .\scripts\run.ps1 dev         Start hot-reload Tauri + Vite development mode"
    Write-Host "  .\scripts\run.ps1 test        Run all 6 TypeScript, Vitest, Vite, fmt, clippy & cargo tests"
    Write-Host "  .\scripts\run.ps1 build       Build Windows release binary, NSIS (.exe) & MSI installers"
    Write-Host "  .\scripts\run.ps1 help        Show this help message"
    Write-Host ""
    Write-Host "Flags:" -ForegroundColor DarkGray
    Write-Host "  -Rebuild   Force rebuilding xakufinance.exe before launching desktop (when closed)"
    Write-Host "  -OpenWeb   Also open http://localhost:$Port in your browser when running 'dev'"
    Write-Host "  -Port <n>  Override Vite web server port (default: 5173)"
    Write-Host ""
}

function Initialize-BuildEnv {
    $perlCandidates = @(
        "C:\xampp\perl\bin\perl.exe",
        "C:\Strawberry\perl\bin\perl.exe"
    )
    $existingPerl = Get-Command perl -ErrorAction SilentlyContinue
    if ($existingPerl) {
        $env:PERL = $existingPerl.Source
    } else {
        foreach ($candidate in $perlCandidates) {
            if (Test-Path $candidate) {
                $perlDir = Split-Path $candidate -Parent
                $env:PATH = "$perlDir;$env:PATH"
                $env:PERL = $candidate
                break
            }
        }
    }

    if (-not $env:PERL) {
        Write-Warning "Perl not found in PATH, C:\xampp\perl\bin, or C:\Strawberry\perl\bin. Bundled SQLCipher OpenSSL compilation may fail if not cached."
    }

    if (-not $env:OPENSSL_NO_ASM) {
        $env:OPENSSL_NO_ASM = "1"
    }
}

function Ensure-NodeDependencies {
    if (-not (Test-Path (Join-Path $RepoRoot "node_modules"))) {
        Write-Host "[XakuFinance] Installing root Tauri CLI dependencies..." -ForegroundColor Yellow
        npm install
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    }
    if (-not (Test-Path (Join-Path $RepoRoot "frontend\node_modules"))) {
        Write-Host "[XakuFinance] Installing frontend dependencies..." -ForegroundColor Yellow
        npm --prefix frontend install
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    }
}

function Test-PortOpen {
    param([int]$TargetPort)
    $client = New-Object System.Net.Sockets.TcpClient
    try {
        $async = $client.BeginConnect("127.0.0.1", $TargetPort, $null, $null)
        if ($async.AsyncWaitHandle.WaitOne(250, $false)) {
            $client.EndConnect($async)
            return $true
        }
        return $false
    } catch {
        return $false
    } finally {
        $client.Dispose()
    }
}

function Start-DesktopApp {
    $exePath = Join-Path $RepoRoot "src-tauri\target\release\xakufinance.exe"
    $running = Get-Process -Name "xakufinance" -ErrorAction SilentlyContinue

    if ($running) {
        Write-Host "[XakuFinance] Desktop app is already running (skipping duplicate launch)." -ForegroundColor Cyan
        return
    }

    $iconPath = Join-Path $RepoRoot "src-tauri\icons\icon.ico"
    $logoPath = Join-Path $RepoRoot "frontend\public\XakuFinance.png"
    $needsIconUpdate = (Test-Path $exePath) -and (
        ((Get-Item $iconPath).LastWriteTimeUtc -gt (Get-Item $exePath).LastWriteTimeUtc) -or
        ((Get-Item $logoPath).LastWriteTimeUtc -gt (Get-Item $exePath).LastWriteTimeUtc)
    )
    if ($Rebuild -or $needsIconUpdate) {
        Write-Host "[XakuFinance] Rebuilding XakuFinance 1.0.0 desktop binary..." -ForegroundColor Yellow
        Initialize-BuildEnv
        Ensure-NodeDependencies
        npx tauri build --no-bundle
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    } elseif (-not (Test-Path $exePath)) {
        Write-Warning "Desktop binary not found at $exePath. Run '.\scripts\run.ps1 build' or '.\scripts\run.ps1 -Rebuild' first."
        return
    }

    Write-Host "[XakuFinance] Launching Desktop App: $exePath" -ForegroundColor Green
    Start-Process -FilePath $exePath
}

function Start-WebLandingPage {
    $url = "http://localhost:$Port"
    if (Test-PortOpen -TargetPort $Port) {
        Write-Host "[XakuFinance] Web server is already listening on $url — opening browser..." -ForegroundColor Cyan
        Start-Process $url
        return
    }

    Ensure-NodeDependencies
    Write-Host "[XakuFinance] Starting Web Landing Page at $url (Ctrl+C to stop web server)..." -ForegroundColor Green
    Start-Job -ScriptBlock {
        param($TargetPort, $TargetUrl)
        for ($i = 0; $i -lt 100; $i++) {
            Start-Sleep -Milliseconds 300
            $client = New-Object System.Net.Sockets.TcpClient
            try {
                $pending = $client.BeginConnect("127.0.0.1", $TargetPort, $null, $null)
                if ($pending.AsyncWaitHandle.WaitOne(200, $false)) {
                    $client.EndConnect($pending)
                    Start-Process $TargetUrl
                    return
                }
            } catch {} finally { $client.Dispose() }
        }
    } -ArgumentList $Port, $url | Out-Null
    npm --prefix frontend run dev -- --port $Port --strictPort
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

function Invoke-VerificationSuite {
    Initialize-BuildEnv
    Ensure-NodeDependencies

    Write-Host "[1/6] Frontend TypeScript check..." -ForegroundColor Yellow
    npm --prefix frontend run typecheck
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    Write-Host "[2/6] Frontend Vitest unit & component tests..." -ForegroundColor Yellow
    npm --prefix frontend test
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    Write-Host "[3/6] Frontend Vite production build..." -ForegroundColor Yellow
    npm --prefix frontend run build
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    Write-Host "[4/6] Rustfmt check..." -ForegroundColor Yellow
    cargo fmt --manifest-path src-tauri/Cargo.toml --check
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    Write-Host "[5/6] Cargo Clippy strict lint check..." -ForegroundColor Yellow
    cargo clippy -j 4 --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    Write-Host "[6/6] Rust unit, integration & property test suite..." -ForegroundColor Yellow
    cargo test -j 4 --manifest-path src-tauri/Cargo.toml
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    Write-Host "[XakuFinance] All 6 verification checks passed!" -ForegroundColor Green
}

function Invoke-ReleaseBuild {
    Initialize-BuildEnv
    Ensure-NodeDependencies

    Write-Host "[XakuFinance] Building 1.0.0 release binary & Windows installers (NSIS + MSI)..." -ForegroundColor Yellow
    npm run build
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    Write-Host "[XakuFinance] Build complete! Outputs:" -ForegroundColor Green
    Write-Host "  Binary : src-tauri\target\release\xakufinance.exe"
    Write-Host "  NSIS   : src-tauri\target\release\bundle\nsis\"
    Write-Host "  MSI    : src-tauri\target\release\bundle\msi\"
}

switch ($Mode) {
    "help" {
        Show-Usage
    }
    "desktop" {
        Start-DesktopApp
    }
    "web" {
        Start-WebLandingPage
    }
    "all" {
        Start-DesktopApp
        Start-WebLandingPage
    }
    "dev" {
        Initialize-BuildEnv
        Ensure-NodeDependencies
        $url = "http://localhost:$Port"
        if ($OpenWeb) {
            Start-Job -ScriptBlock {
                param($TargetPort, $TargetUrl)
                for ($i = 0; $i -lt 40; $i++) {
                    Start-Sleep -Milliseconds 400
                    $client = New-Object System.Net.Sockets.TcpClient
                    try {
                        $ar = $client.BeginConnect("127.0.0.1", $TargetPort, $null, $null)
                        if ($ar.AsyncWaitHandle.WaitOne(200, $false)) {
                            $client.EndConnect($ar)
                            Start-Process $TargetUrl
                            break
                        }
                    } catch {} finally {
                        $client.Dispose()
                    }
                }
            } -ArgumentList $Port, $url | Out-Null
        }
        Write-Host "[XakuFinance] Starting Tauri Desktop + Vite Web dev mode ($url)..." -ForegroundColor Yellow
        npm run dev
        exit $LASTEXITCODE
    }
    "test" {
        Invoke-VerificationSuite
    }
    "build" {
        Invoke-ReleaseBuild
    }
}
