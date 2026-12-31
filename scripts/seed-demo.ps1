<#
.SYNOPSIS
Populate XakuFinance's local encrypted database with 13 months of realistic multi-currency demo data.

.DESCRIPTION
Stops any running xakufinance process (so the SQLCipher file is unlocked), creates an automatic
pre_restore backup zip under %LOCALAPPDATA%\com.xakuprojects.xakufinance\backups\recovery\ if existing
data is present, resets the local workspace, seeds 13 months of USD & KHR transactions across
Phone App, Physical Card, and Manual Cash accounts, budgets, savings goals, 0% friendly borrow/lend
records, loan repayments, recurring obligations, and net worth snapshots, and verifies double-entry
ledger reconciliation.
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
