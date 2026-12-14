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
# Frontend typecheck, unit tests, and production bundle
npm --prefix app run typecheck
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

## 4. Checksum Verification

Compute SHA-256 checksums for built installers using PowerShell before distributing:

```powershell
Get-FileHash src-tauri\target\release\bundle\nsis\*.exe -Algorithm SHA256
Get-FileHash src-tauri\target\release\bundle\msi\*.msi -Algorithm SHA256
```
