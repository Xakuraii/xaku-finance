<#
.SYNOPSIS
Populate XakuFinance's isolated DEV database with fresh 13-month demo data.

.DESCRIPTION
Targets %LOCALAPPDATA%\com.xakuprojects.xakufinance.dev ONLY — never touches your installed
production executable database (%LOCALAPPDATA%\com.xakuprojects.xakufinance). Wipes the old
dev demo vault cleanly and seeds fresh USD & KHR accounts, Wing + ABA phone apps, physical
cards, cash wallets, split receipts with item notes, revision history (v2), weekly/monthly/
custom/closed budgets, Piggy Bank / Goal Promise / Bank Savings goals, and 0% friendly
borrow/lend records including a real returned payment.
#>
[CmdletBinding()]
param(
    [string]$DataDir
)

$ErrorActionPreference = "Stop"
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
Set-Location $RepoRoot

$running = Get-Process -Name xakufinance -ErrorAction SilentlyContinue
if ($running) {
    Write-Host "[Seed] Stopping running XakuFinance desktop instance..." -ForegroundColor Yellow
    $running | Stop-Process -Force
    Start-Sleep -Milliseconds 600
}

$env:OPENSSL_NO_ASM = "1"
$perlCandidates = @(
    "C:\Strawberry\perl\bin\perl.exe",
    "C:\xampp\perl\bin\perl.exe"
)
foreach ($candidate in $perlCandidates) {
    if (Test-Path $candidate) {
        $perlDir = Split-Path -Parent $candidate
        if (-not ($env:PATH -like "*$perlDir*")) {
            $env:PATH = "$perlDir;$env:PATH"
        }
        break
    }
}

$extraArgs = @()
if ($DataDir) {
    $extraArgs = @("--data-dir", $DataDir)
}

Write-Host "[Seed] Compiling and running demo seeder..." -ForegroundColor Cyan
cargo run --manifest-path src-tauri/Cargo.toml --example seed_demo -- @extraArgs
if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
}
