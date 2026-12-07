. (Join-Path $PSScriptRoot "env.ps1")

$ExePath = Join-Path $RepoRoot "src-tauri\target\release\xakufinance.exe"

if (-not (Test-Path $ExePath)) {
    Write-Host "[XakuFinance] Release binary not found. Building XakuFinance 1.0.0 binary..." -ForegroundColor Yellow
    Initialize-XakuBuildEnv
    Ensure-NodeDependencies
    npx tauri build --no-bundle
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

Write-Host "[XakuFinance] Launching $ExePath" -ForegroundColor Green
Start-Process -FilePath $ExePath
