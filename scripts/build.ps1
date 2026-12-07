. (Join-Path $PSScriptRoot "env.ps1")

Initialize-XakuBuildEnv
Ensure-NodeDependencies

Write-Host "[XakuFinance] Building 1.0.0 release binary & Windows installers (NSIS + MSI)..." -ForegroundColor Yellow
npm run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "[XakuFinance] Build complete! Outputs:" -ForegroundColor Green
Write-Host "  Binary : src-tauri\target\release\xakufinance.exe"
Write-Host "  NSIS   : src-tauri\target\release\bundle\nsis\"
Write-Host "  MSI    : src-tauri\target\release\bundle\msi\"
