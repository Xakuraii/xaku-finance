# Release & Distribution Guide — XakuFinance 1.0.0

This guide describes how XakuFinance desktop releases are built, verified, packaged, and distributed for Windows x64 (and future macOS/Linux targets).

---

## 1. Prerequisites for Building From Source (Windows x64)

End users running the distributed installer need **no** development tools, Python, PostgreSQL, or Node.js.  
Developers building from source require:

- **Rust toolchain** (`rustup`, stable MSVC target `x86_64-pc-windows-msvc`, Rust `>= 1.77`)
- **Visual Studio Build Tools 2022** ("Desktop development with C++")
- **Node.js `>= 20` & npm**
- **Perl + OpenSSL build env** (required once when compiling bundled `sqlcipher` / `openssl-sys` without preinstalled system OpenSSL):
  ```powershell
  $env:PATH = "C:\xampp\perl\bin;" + $env:PATH
  $env:PERL = "C:\xampp\perl\bin\perl.exe"
  $env:OPENSSL_NO_ASM = "1"
  ```
- **WebView2 Runtime** (bundled cleanly via `webviewInstallMode: { "type": "embedBootstrapper" }` in `tauri.conf.json`)
- **NSIS / WiX** (cached/downloaded automatically by Tauri CLI on Windows CI or installed locally for `.exe` NSIS & `.msi` bundling)

---

## 2. Pre-Release Verification Checklist

Run every quality gate prior to tagging a release:

```powershell
# Frontend typecheck, lint, unit tests, and production bundle
npm --prefix app run typecheck
npm --prefix app run lint
npm --prefix app test
npm --prefix app run build

# Rust formatting, strict Clippy lints, and full unit + integration + property suite
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
cargo test --manifest-path src-tauri/Cargo.toml
```

---

## 3. Building the Desktop Application & Installers

```powershell
# Compile production frontend (app/dist) + Windows desktop binary & installers
npm run build
```

Tauri (`src-tauri/tauri.conf.json`) targets:

- **NSIS installer (`nsis`)** — `installMode: "currentUser"`, installs per-user without requiring admin elevation.
- **MSI installer (`msi`)** — standard Windows Installer package for enterprise/manual deployment.
- **Release binary** — `src-tauri/target/release/xakufinance.exe`.

---

## 4. Packaging `dist/v1.0.0/` & Checksum Verification

GitHub Release artifacts are assembled into `dist/v1.0.0/` (gitignored via `dist/` in `.gitignore`):

- `XakuFinance_1.0.0_x64-setup.exe` (NSIS installer)
- `XakuFinance_1.0.0_x64_en-US.msi` (MSI installer)
- `XakuFinance_1.0.0_x64_Portable.zip` (`XakuFinance.exe` + `README.txt`)
- `SHA256SUMS.txt` (lowercase SHA-256 digests)

Development runs (`tauri dev` / `scripts\seed-demo.ps1`) use the isolated `%LOCALAPPDATA%\com.xakuprojects.xakufinance.dev` database; installed/release binaries always start clean against `%LOCALAPPDATA%\com.xakuprojects.xakufinance`.

Compute SHA-256 checksums for built installers using PowerShell before distributing:

```powershell
Get-FileHash dist\v1.0.0\* -Algorithm SHA256
```
