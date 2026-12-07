. (Join-Path $PSScriptRoot "env.ps1")

Initialize-XakuBuildEnv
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

Write-Host "[XakuFinance] All verification checks passed!" -ForegroundColor Green
