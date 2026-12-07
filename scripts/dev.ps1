. (Join-Path $PSScriptRoot "env.ps1")

Initialize-XakuBuildEnv
Ensure-NodeDependencies

Write-Host "[XakuFinance] Starting desktop app in development mode..." -ForegroundColor Yellow
npm run dev
exit $LASTEXITCODE
