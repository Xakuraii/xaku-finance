# Shared Windows build environment helper for XakuFinance scripts
$ErrorActionPreference = "Stop"

$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
Set-Location $RepoRoot

function Initialize-XakuBuildEnv {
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
                $env:PATH = "$perlDir;" + $env:PATH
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
