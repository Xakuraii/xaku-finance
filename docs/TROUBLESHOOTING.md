# Troubleshooting Guide — XakuFinance 1.0.0

---

## 1. Windows Build & Development Issues

### `openssl-sys` fails looking for `perl` or `NASM`
SQLCipher bundles `libsqlite3` + static `openssl-sys`. On Windows without `nasm.exe` on `PATH` or Strawberry/XAMPP Perl in the default shell:

```powershell
$env:PATH = "C:\xampp\perl\bin;" + $env:PATH
$env:PERL = "C:\xampp\perl\bin\perl.exe"
$env:OPENSSL_NO_ASM = "1"
```

### `cargo test` fails to run quickly or spikes memory on Windows
Linking all 7 integration test executables simultaneously on MSVC debug builds uses substantial memory. Limit parallel linker jobs cleanly:

```powershell
cargo test -j 4 --manifest-path src-tauri/Cargo.toml
```

---

## 2. Runtime & Data Issues

### "Failed to access OS credential store" or decryption error
- **Cause:** The local OS keyring entry (`service: com.xakuprojects.xakufinance`, `account: db_master_key`) was removed or corrupted while `finance.db` exists.
- **Resolution:** Restore your most recent **portable passphrase-encrypted `.zip` backup** (`Settings → Backup & Restore` or `Welcome → Restore from Backup`). Portable backups derive their decryption key from your passphrase + `manifest.json` salt and do not depend on the previous OS keyring entry.

### Backup restore rejects archive ("Checksum mismatch" or "Wrong passphrase")
- **SHA-256 mismatch:** The `.zip` archive or `database.sqlite` inside it was modified or truncated on disk; select an intact copy. Your live `finance.db` is never touched when verification fails.
- **Decryption failure:** Verify the exact passphrase used when creating the portable backup.

### Legacy 0.1.0 Migration reports "Ledger drift detected" or "Checksum mismatch"
- Ensure the `.json` export file was created with `export_legacy_v1` from a healthy 0.1.0 workspace (`xakufinance-legacy-export-v1`) and was not manually edited.
- Any failure during staging validation aborts cleanly without altering your existing desktop database.

### Unconverted Currency Notice on Net Worth / Reports
- Unlike 0.1.0 (which silently assumed a 1:1 exchange rate when no rate existed), XakuFinance 1.0.0 never mixes currencies 1:1.
- Add an explicit FX rate under **Settings → Financial → Currencies & Exchange Rates** (`upsert_exchange_rate`) for any non-reporting currency balance so consolidated totals include those accounts accurately.
