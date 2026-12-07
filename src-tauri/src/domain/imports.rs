use std::collections::{HashMap, HashSet};
use std::fs::File;
use std::io::Read;
use std::path::Path;

use calamine::{open_workbook_auto, Data, Reader};
use chrono::{Duration, NaiveDate, Utc};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::domain::currency::get_currency_minor_unit;
use crate::domain::money::{format_money, parse_money};
use crate::domain::transactions::{create_transaction_in_tx, CreateTransactionInput};
use crate::errors::{AppError, AppResult};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ColumnMapping {
    pub date: String,
    pub amount: String,
    pub title: String,
    pub category: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ImportPreviewResponse {
    pub file_name: String,
    pub file_format: String,
    pub headers: Vec<String>,
    pub sample_rows: Vec<HashMap<String, String>>,
    pub total_rows: usize,
    pub suggested_mapping: ColumnMapping,
}

#[derive(Debug, Clone, Deserialize)]
pub struct StageImportInput {
    pub account_id: String,
    pub file_path: String,
    pub mapping: ColumnMapping,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DuplicateCandidateRecord {
    pub id: String,
    pub existing_transaction_id: String,
    pub score: String,
    pub reasons: serde_json::Value,
    pub decision: String,
    pub decided_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImportNormalizedRow {
    pub date: String,
    pub amount: String,
    pub amount_minor: i64,
    pub currency: String,
    pub kind: String,
    pub title: String,
    pub category_id: Option<String>,
    pub category_name: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImportRecordDto {
    pub id: String,
    pub row_number: i64,
    pub raw: serde_json::Value,
    pub normalized: Option<ImportNormalizedRow>,
    pub status: String,
    pub action: String,
    pub errors: Vec<String>,
    pub duplicate_candidates: Vec<DuplicateCandidateRecord>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImportJobDto {
    pub id: String,
    pub account_id: String,
    pub file_name: String,
    pub file_format: String,
    pub status: String,
    pub mapping: serde_json::Value,
    pub row_count: i64,
    pub valid_count: i64,
    pub invalid_count: i64,
    pub duplicate_count: i64,
    pub imported_count: i64,
    pub error_summary: serde_json::Value,
    pub created_at: String,
    pub finished_at: Option<String>,
}

fn detect_format(path: &Path) -> AppResult<&'static str> {
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_ascii_lowercase())
        .unwrap_or_default();
    match ext.as_str() {
        "csv" | "txt" => Ok("csv"),
        "xlsx" => Ok("xlsx"),
        "xls" => Ok("xls"),
        _ => Err(AppError::validation_field(
            "file_path",
            "Unsupported file format; expected .csv, .xlsx, or .xls",
        )),
    }
}

fn calamine_cell_to_string(cell: &Data) -> String {
    match cell {
        Data::Empty => String::new(),
        Data::String(s) => s.trim().to_string(),
        Data::Int(i) => i.to_string(),
        Data::Float(f) => {
            // Trim noisy `.0` on whole numbers stored as Excel floats.
            if (f - f.trunc()).abs() < 1e-9 && f.abs() < 1e15 {
                format!("{}", *f as i64)
            } else {
                let s = format!("{f:.4}");
                s.trim_end_matches('0').trim_end_matches('.').to_string()
            }
        }
        Data::Bool(b) => b.to_string(),
        Data::DateTime(dt) => {
            if dt.is_datetime() {
                let serial = dt.as_f64().trunc() as i64;
                if let Some(epoch) = NaiveDate::from_ymd_opt(1899, 12, 30) {
                    return (epoch + Duration::days(serial))
                        .format("%Y-%m-%d")
                        .to_string();
                }
            }
            dt.to_string()
        }
        Data::DateTimeIso(s) => s.chars().take(10).collect(),
        Data::DurationIso(s) => s.clone(),
        Data::Error(_) => String::new(),
    }
}

type TabularData = (Vec<String>, Vec<HashMap<String, String>>);

fn read_tabular_rows(path: &Path, format: &str) -> AppResult<TabularData> {
    if format == "csv" {
        let mut rdr = csv::ReaderBuilder::new()
            .flexible(true)
            .trim(csv::Trim::All)
            .from_path(path)
            .map_err(|e| AppError::validation(format!("Failed to read CSV file: {e}")))?;

        let headers: Vec<String> = rdr
            .headers()
            .map_err(|e| AppError::validation(format!("Missing or invalid CSV headers: {e}")))?
            .iter()
            .map(|h| h.trim().to_string())
            .collect();
        if headers.is_empty() {
            return Err(AppError::validation("CSV file has no column headers"));
        }

        let mut rows = Vec::new();
        for res in rdr.records() {
            let rec = res.map_err(|e| AppError::validation(format!("Malformed CSV row: {e}")))?;
            let mut map = HashMap::with_capacity(headers.len());
            for (idx, hdr) in headers.iter().enumerate() {
                let val = rec.get(idx).unwrap_or("").trim().to_string();
                map.insert(hdr.clone(), val);
            }
            if map.values().all(|v| v.is_empty()) {
                continue;
            }
            rows.push(map);
        }
        return Ok((headers, rows));
    }

    // Excel (.xlsx / .xls) via calamine
    let mut wb = open_workbook_auto(path)
        .map_err(|e| AppError::validation(format!("Failed to open Excel workbook: {e}")))?;
    let sheet_name = wb
        .sheet_names()
        .first()
        .cloned()
        .ok_or_else(|| AppError::validation("Workbook contains no sheets"))?;
    let range = wb.worksheet_range(&sheet_name).map_err(|e| {
        AppError::validation(format!("Failed to read worksheet '{sheet_name}': {e}"))
    })?;

    let mut row_iter = range.rows();
    let header_row = row_iter
        .next()
        .ok_or_else(|| AppError::validation("Worksheet is empty"))?;
    let headers: Vec<String> = header_row
        .iter()
        .enumerate()
        .map(|(i, c)| {
            let s = calamine_cell_to_string(c);
            if s.is_empty() {
                format!("Column_{}", i + 1)
            } else {
                s
            }
        })
        .collect();

    let mut rows = Vec::new();
    for r in row_iter {
        let mut map = HashMap::with_capacity(headers.len());
        for (idx, hdr) in headers.iter().enumerate() {
            let val = r.get(idx).map(calamine_cell_to_string).unwrap_or_default();
            map.insert(hdr.clone(), val);
        }
        if map.values().all(|v| v.is_empty()) {
            continue;
        }
        rows.push(map);
    }

    Ok((headers, rows))
}

fn suggest_column_mapping(headers: &[String]) -> ColumnMapping {
    let pick = |candidates: &[&str], fallback: &str| -> String {
        for h in headers {
            let lower = h.to_ascii_lowercase();
            if candidates.iter().any(|c| lower.contains(c)) {
                return h.clone();
            }
        }
        headers
            .first()
            .cloned()
            .unwrap_or_else(|| fallback.to_string())
    };
    let pick_opt = |candidates: &[&str]| -> Option<String> {
        headers
            .iter()
            .find(|h| {
                let lower = h.to_ascii_lowercase();
                candidates.iter().any(|c| lower.contains(c))
            })
            .cloned()
    };

    ColumnMapping {
        date: pick(&["date", "occurred", "posted", "time"], "date"),
        amount: pick(&["amount", "value", "total", "sum"], "amount"),
        title: pick(
            &["title", "description", "memo", "payee", "merchant", "name"],
            "title",
        ),
        category: pick_opt(&["category", "cat"]),
        notes: pick_opt(&["note", "comment", "detail"]),
    }
}

pub fn preview_import_file(file_path: &str) -> AppResult<ImportPreviewResponse> {
    let path = Path::new(file_path.trim());
    if !path.is_file() {
        return Err(AppError::NotFound(format!(
            "Import file not found: {}",
            path.display()
        )));
    }
    let file_format = detect_format(path)?.to_string();
    let file_name = path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("import")
        .to_string();
    let (headers, rows) = read_tabular_rows(path, &file_format)?;
    let total_rows = rows.len();
    let sample_rows = rows.into_iter().take(10).collect();
    let suggested_mapping = suggest_column_mapping(&headers);

    Ok(ImportPreviewResponse {
        file_name,
        file_format,
        headers,
        sample_rows,
        total_rows,
        suggested_mapping,
    })
}

fn parse_import_date(raw: &str) -> Option<NaiveDate> {
    let t = raw.trim();
    if t.is_empty() {
        return None;
    }
    for fmt in [
        "%Y-%m-%d", "%Y/%m/%d", "%m/%d/%Y", "%d/%m/%Y", "%d-%m-%Y", "%m-%d-%Y",
    ] {
        if let Ok(d) = NaiveDate::parse_from_str(t, fmt) {
            return Some(d);
        }
    }
    if t.len() >= 10 {
        if let Ok(d) = NaiveDate::parse_from_str(&t[..10], "%Y-%m-%d") {
            return Some(d);
        }
    }
    // Excel serial date integer fallback (epoch 1899-12-30).
    if let Ok(serial) = t.parse::<i64>() {
        if (20_000..=80_000).contains(&serial) {
            let epoch = NaiveDate::from_ymd_opt(1899, 12, 30)?;
            return Some(epoch + Duration::days(serial));
        }
    }
    None
}

/// Normalize `$`, `៛`, currency codes, commas, spaces, and `(12.34)` accounting negatives
/// before parsing exact minor units via `parse_money` (fixes Defect #17).
fn clean_import_amount(raw: &str) -> String {
    let trimmed = raw.trim();
    let (negative_parens, inner) = if trimmed.starts_with('(') && trimmed.ends_with(')') {
        (true, &trimmed[1..trimmed.len() - 1])
    } else {
        (false, trimmed)
    };
    let mut cleaned = inner
        .replace(['$', '៛', '€', '£', '¥', ',', ' '], "")
        .replace("USD", "")
        .replace("KHR", "")
        .trim()
        .to_string();
    if negative_parens && !cleaned.starts_with('-') {
        cleaned.insert(0, '-');
    }
    cleaned
}

fn compute_fingerprint(
    account_id: &str,
    occurred_on: &str,
    kind: &str,
    abs_amount_minor: i64,
    title: &str,
) -> String {
    let mut hasher = Sha256::new();
    let norm_title = title.trim().to_ascii_lowercase();
    hasher.update(
        format!("{account_id}|{occurred_on}|{kind}|{abs_amount_minor}|{norm_title}").as_bytes(),
    );
    hex::encode(hasher.finalize())
}

fn title_similarity(a: &str, b: &str) -> f64 {
    let wa: HashSet<String> = a
        .to_ascii_lowercase()
        .split(|c: char| !c.is_alphanumeric())
        .filter(|w| !w.is_empty())
        .map(|w| w.to_string())
        .collect();
    let wb: HashSet<String> = b
        .to_ascii_lowercase()
        .split(|c: char| !c.is_alphanumeric())
        .filter(|w| !w.is_empty())
        .map(|w| w.to_string())
        .collect();
    if wa.is_empty() && wb.is_empty() {
        return 1.0;
    }
    if wa.is_empty() || wb.is_empty() {
        return 0.0;
    }
    let inter = wa.intersection(&wb).count() as f64;
    let union = wa.union(&wb).count() as f64;
    inter / union
}

fn sha256_file(path: &Path) -> AppResult<String> {
    let mut f = File::open(path)?;
    let mut hasher = Sha256::new();
    let mut buf = [0u8; 8192];
    loop {
        let n = f.read(&mut buf)?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    Ok(hex::encode(hasher.finalize()))
}

fn load_import_job(conn: &Connection, job_id: &str) -> AppResult<ImportJobDto> {
    conn.query_row(
        "SELECT id, account_id, file_name, file_format, status, mapping,
                row_count, valid_count, invalid_count, duplicate_count,
                imported_count, error_summary, created_at, finished_at
         FROM import_job WHERE id = ?1;",
        params![job_id],
        |r| {
            let map_s: String = r.get(5)?;
            let err_s: Option<String> = r.get(11)?;
            Ok(ImportJobDto {
                id: r.get(0)?,
                account_id: r.get(1)?,
                file_name: r.get(2)?,
                file_format: r.get(3)?,
                status: r.get(4)?,
                mapping: serde_json::from_str(&map_s).unwrap_or_else(|_| serde_json::json!({})),
                row_count: r.get(6)?,
                valid_count: r.get(7)?,
                invalid_count: r.get(8)?,
                duplicate_count: r.get(9)?,
                imported_count: r.get(10)?,
                error_summary: err_s
                    .and_then(|s| serde_json::from_str(&s).ok())
                    .unwrap_or_else(|| serde_json::json!({})),
                created_at: r.get(12)?,
                finished_at: r.get(13)?,
            })
        },
    )
    .optional()?
    .ok_or_else(|| AppError::NotFound(format!("Import job '{job_id}' not found")))
}

pub fn stage_import(conn: &mut Connection, input: StageImportInput) -> AppResult<ImportJobDto> {
    let path = Path::new(input.file_path.trim());
    if !path.is_file() {
        return Err(AppError::NotFound(format!(
            "Import file not found: {}",
            path.display()
        )));
    }

    let file_format = detect_format(path)?;
    let file_name = path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("import")
        .to_string();

    let (acct_curr, acct_arch): (String, bool) = conn
        .query_row(
            "SELECT currency_code, is_archived FROM account WHERE id = ?1;",
            params![input.account_id],
            |r| Ok((r.get(0)?, r.get::<_, i64>(1)? != 0)),
        )
        .optional()?
        .ok_or_else(|| AppError::NotFound(format!("Account '{}' not found", input.account_id)))?;
    if acct_arch {
        return Err(AppError::Conflict(
            "Cannot import transactions into an archived account".into(),
        ));
    }
    let minor_unit = get_currency_minor_unit(conn, &acct_curr)?;
    let source_hash = sha256_file(path)?;
    let (_headers, raw_rows) = read_tabular_rows(path, file_format)?;

    // Preload active categories keyed by `(kind, lower(name))` (Fixes Defect #17).
    let mut cat_map: HashMap<(String, String), (String, String)> = HashMap::new();
    {
        let mut c_stmt =
            conn.prepare("SELECT id, kind, name FROM category WHERE is_archived = 0;")?;
        let c_rows = c_stmt
            .query_map([], |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, String>(2)?,
                ))
            })?
            .collect::<Result<Vec<_>, _>>()?;
        for (cid, kind, name) in c_rows {
            cat_map.insert((kind, name.to_ascii_lowercase()), (cid, name));
        }
    }

    // Preload existing active transactions on `account_id` for O(1) exact fingerprint & indexed fuzzy lookup.
    struct ExistingTx {
        id: String,
        occurred_on: NaiveDate,
        kind: String,
        amount_minor: i64,
        title: String,
        fingerprint: String,
    }
    let mut existing_txs = Vec::new();
    let mut fp_index: HashMap<String, String> = HashMap::new();
    {
        let mut t_stmt = conn.prepare(
            "SELECT id, occurred_on, transaction_type, amount_minor, title
             FROM txn_transaction
             WHERE account_id = ?1 AND is_archived = 0 AND transaction_type IN ('income', 'expense');",
        )?;
        let rows = t_stmt
            .query_map(params![input.account_id], |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, String>(2)?,
                    r.get::<_, i64>(3)?,
                    r.get::<_, String>(4)?,
                ))
            })?
            .collect::<Result<Vec<_>, _>>()?;
        for (id, occ_s, kind, amt, title) in rows {
            if let Ok(occ_d) = NaiveDate::parse_from_str(&occ_s, "%Y-%m-%d") {
                let fp = compute_fingerprint(&input.account_id, &occ_s, &kind, amt, &title);
                fp_index.entry(fp.clone()).or_insert_with(|| id.clone());
                existing_txs.push(ExistingTx {
                    id,
                    occurred_on: occ_d,
                    kind,
                    amount_minor: amt,
                    title,
                    fingerprint: fp,
                });
            }
        }
    }

    let job_id = uuid::Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    let mapping_json = serde_json::to_string(&input.mapping)
        .map_err(|e| AppError::Internal(format!("Serialize mapping: {e}")))?;

    let tx = conn.transaction()?;

    tx.execute(
        "INSERT INTO import_job (
            id, account_id, file_name, file_format, source_hash, status, mapping,
            row_count, valid_count, invalid_count, duplicate_count, imported_count,
            error_summary, finished_at, created_at, updated_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, 'validating', ?6, 0, 0, 0, 0, 0, '{}', NULL, ?7, ?7);",
        params![
            job_id,
            input.account_id,
            file_name,
            file_format,
            source_hash,
            mapping_json,
            now
        ],
    )?;

    let mut row_count: i64 = 0;
    let mut valid_count: i64 = 0;
    let mut invalid_count: i64 = 0;
    let mut duplicate_count: i64 = 0;
    let mut seen_batch_fps: HashSet<String> = HashSet::new();

    for (idx, raw_map) in raw_rows.into_iter().enumerate() {
        row_count += 1;
        let row_num = (idx + 1) as i64;
        let record_id = uuid::Uuid::new_v4().to_string();

        let date_raw = raw_map
            .get(&input.mapping.date)
            .map(String::as_str)
            .unwrap_or("");
        let amt_raw = raw_map
            .get(&input.mapping.amount)
            .map(String::as_str)
            .unwrap_or("");
        let title_raw = raw_map
            .get(&input.mapping.title)
            .map(String::as_str)
            .unwrap_or("");
        let cat_raw = input
            .mapping
            .category
            .as_ref()
            .and_then(|c| raw_map.get(c))
            .map(String::as_str)
            .unwrap_or("")
            .trim();
        let notes_raw = input
            .mapping
            .notes
            .as_ref()
            .and_then(|n| raw_map.get(n))
            .map(String::as_str)
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());

        let mut errors = Vec::new();
        let parsed_date = parse_import_date(date_raw);
        if parsed_date.is_none() {
            errors.push(format!("Invalid or missing date: '{date_raw}'"));
        }
        let cleaned_amt = clean_import_amount(amt_raw);
        let parsed_money = parse_money(&cleaned_amt, &acct_curr, minor_unit).ok();
        match &parsed_money {
            Some(m) if m.amount_minor == 0 => errors.push("Amount cannot be zero".to_string()),
            None => errors.push(format!("Invalid amount: '{amt_raw}'")),
            _ => {}
        }
        let title_trimmed = title_raw.trim();
        if title_trimmed.is_empty() {
            errors.push("Title/description is required".to_string());
        }

        let raw_json = serde_json::to_string(&raw_map).unwrap_or_else(|_| "{}".to_string());
        if !errors.is_empty() {
            invalid_count += 1;
            let err_json = serde_json::to_string(&errors).unwrap_or_else(|_| "[]".to_string());
            tx.execute(
                "INSERT INTO import_record (
                    id, import_job_id, row_number, raw, normalized, fingerprint,
                    status, action, errors, transaction_id, created_at, updated_at
                 ) VALUES (?1, ?2, ?3, ?4, '{}', ?5, 'invalid', 'skip', ?6, NULL, ?7, ?7);",
                params![
                    record_id,
                    job_id,
                    row_num,
                    raw_json,
                    format!("invalid:{row_num}"),
                    err_json,
                    now
                ],
            )?;
            continue;
        }

        let occ_date = parsed_date.expect("validated");
        let occ_str = occ_date.format("%Y-%m-%d").to_string();
        let m = parsed_money.expect("validated");
        let kind = if m.amount_minor < 0 {
            "expense"
        } else {
            "income"
        };
        let abs_minor = m.amount_minor.abs();

        let (cat_id, cat_name) = if !cat_raw.is_empty() {
            match cat_map.get(&(kind.to_string(), cat_raw.to_ascii_lowercase())) {
                Some((cid, cname)) => (Some(cid.clone()), Some(cname.clone())),
                None => (None, Some(cat_raw.to_string())),
            }
        } else {
            (None, None)
        };

        let fp = compute_fingerprint(&input.account_id, &occ_str, kind, abs_minor, title_trimmed);
        let normalized = ImportNormalizedRow {
            date: occ_str,
            amount: format_money(abs_minor, minor_unit),
            amount_minor: abs_minor,
            currency: acct_curr.clone(),
            kind: kind.to_string(),
            title: title_trimmed.to_string(),
            category_id: cat_id,
            category_name: cat_name,
            notes: notes_raw,
        };
        let norm_json = serde_json::to_string(&normalized).unwrap_or_else(|_| "{}".to_string());

        // Exact & Fuzzy duplicate detection keeping `max_score` (fixes Defect #17).
        let mut status = "valid".to_string();
        let mut action = "import".to_string();
        let mut candidates_to_insert: Vec<(String, String, serde_json::Value)> = Vec::new();

        if let Some(existing_id) = fp_index.get(&fp) {
            status = "duplicate_exact".to_string();
            action = "skip".to_string();
            candidates_to_insert.push((
                existing_id.clone(),
                "1.00".to_string(),
                serde_json::json!({ "reason": "Exact date, amount, and title match" }),
            ));
        } else if !seen_batch_fps.insert(fp.clone()) {
            status = "duplicate_exact".to_string();
            action = "skip".to_string();
        } else {
            let mut max_score: f64 = 0.0;
            for ex in &existing_txs {
                if ex.kind != kind || ex.amount_minor != abs_minor {
                    continue;
                }
                let day_diff = (ex.occurred_on - occ_date).num_days().abs();
                if day_diff <= 3 {
                    let t_sim = title_similarity(title_trimmed, &ex.title);
                    let date_bonus = if day_diff == 0 { 0.50 } else { 0.35 };
                    let score = (date_bonus + 0.50 * t_sim).min(0.99);
                    if score >= 0.70 {
                        if score > max_score {
                            max_score = score;
                        }
                        candidates_to_insert.push((
                            ex.id.clone(),
                            format!("{score:.2}"),
                            serde_json::json!({
                                "day_diff": day_diff,
                                "title_similarity": format!("{t_sim:.2}"),
                                "same_amount": true,
                                "fingerprint_match": ex.fingerprint == fp,
                            }),
                        ));
                    }
                }
            }
            if max_score >= 0.70 {
                status = "duplicate_potential".to_string();
                action = "skip".to_string();
            }
        }

        if status == "valid" {
            valid_count += 1;
        } else {
            duplicate_count += 1;
        }

        tx.execute(
            "INSERT INTO import_record (
                id, import_job_id, row_number, raw, normalized, fingerprint,
                status, action, errors, transaction_id, created_at, updated_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, '[]', NULL, ?9, ?9);",
            params![record_id, job_id, row_num, raw_json, norm_json, fp, status, action, now],
        )?;

        for (existing_tx_id, score_str, reasons) in candidates_to_insert {
            tx.execute(
                "INSERT OR IGNORE INTO duplicate_candidate (
                    id, import_record_id, existing_transaction_id, score, reasons,
                    decision, decided_at, created_at, updated_at
                 ) VALUES (?1, ?2, ?3, ?4, ?5, 'pending', NULL, ?6, ?6);",
                params![
                    uuid::Uuid::new_v4().to_string(),
                    record_id,
                    existing_tx_id,
                    score_str,
                    reasons.to_string(),
                    now
                ],
            )?;
        }
    }

    let final_status = if duplicate_count > 0 {
        "awaiting_review"
    } else {
        "validated"
    };
    tx.execute(
        "UPDATE import_job
         SET status = ?1, row_count = ?2, valid_count = ?3, invalid_count = ?4,
             duplicate_count = ?5, updated_at = ?6
         WHERE id = ?7;",
        params![
            final_status,
            row_count,
            valid_count,
            invalid_count,
            duplicate_count,
            now,
            job_id
        ],
    )?;

    tx.commit()?;
    load_import_job(conn, &job_id)
}

pub fn list_import_jobs(conn: &Connection) -> AppResult<Vec<ImportJobDto>> {
    let mut stmt = conn.prepare(
        "SELECT id, account_id, file_name, file_format, status, mapping,
                row_count, valid_count, invalid_count, duplicate_count,
                imported_count, error_summary, created_at, finished_at
         FROM import_job
         ORDER BY created_at DESC;",
    )?;
    let rows = stmt
        .query_map([], |r| {
            let map_s: String = r.get(5)?;
            let err_s: Option<String> = r.get(11)?;
            Ok(ImportJobDto {
                id: r.get(0)?,
                account_id: r.get(1)?,
                file_name: r.get(2)?,
                file_format: r.get(3)?,
                status: r.get(4)?,
                mapping: serde_json::from_str(&map_s).unwrap_or_else(|_| serde_json::json!({})),
                row_count: r.get(6)?,
                valid_count: r.get(7)?,
                invalid_count: r.get(8)?,
                duplicate_count: r.get(9)?,
                imported_count: r.get(10)?,
                error_summary: err_s
                    .and_then(|s| serde_json::from_str(&s).ok())
                    .unwrap_or_else(|| serde_json::json!({})),
                created_at: r.get(12)?,
                finished_at: r.get(13)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

pub fn list_import_records(conn: &Connection, job_id: &str) -> AppResult<Vec<ImportRecordDto>> {
    let _ = load_import_job(conn, job_id)?;

    let mut rec_stmt = conn.prepare(
        "SELECT id, row_number, raw, normalized, status, action, errors
         FROM import_record
         WHERE import_job_id = ?1
         ORDER BY row_number ASC;",
    )?;
    let raw_recs = rec_stmt
        .query_map(params![job_id], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, i64>(1)?,
                r.get::<_, String>(2)?,
                r.get::<_, String>(3)?,
                r.get::<_, String>(4)?,
                r.get::<_, String>(5)?,
                r.get::<_, String>(6)?,
            ))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    drop(rec_stmt);

    let mut cand_stmt = conn.prepare(
        "SELECT dc.id, dc.import_record_id, dc.existing_transaction_id,
                dc.score, dc.reasons, dc.decision, dc.decided_at
         FROM duplicate_candidate dc
         JOIN import_record ir ON ir.id = dc.import_record_id
         WHERE ir.import_job_id = ?1;",
    )?;
    let cand_rows = cand_stmt
        .query_map(params![job_id], |r| {
            let reason_s: String = r.get(4)?;
            Ok((
                r.get::<_, String>(1)?,
                DuplicateCandidateRecord {
                    id: r.get(0)?,
                    existing_transaction_id: r.get(2)?,
                    score: r.get(3)?,
                    reasons: serde_json::from_str(&reason_s)
                        .unwrap_or_else(|_| serde_json::json!({})),
                    decision: r.get(5)?,
                    decided_at: r.get(6)?,
                },
            ))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    drop(cand_stmt);

    let mut cand_map: HashMap<String, Vec<DuplicateCandidateRecord>> = HashMap::new();
    for (rec_id, cand) in cand_rows {
        cand_map.entry(rec_id).or_default().push(cand);
    }

    let mut out = Vec::with_capacity(raw_recs.len());
    for (id, row_number, raw_s, norm_s, status, action, err_s) in raw_recs {
        let raw = serde_json::from_str(&raw_s).unwrap_or_else(|_| serde_json::json!({}));
        let normalized: Option<ImportNormalizedRow> = serde_json::from_str(&norm_s).ok();
        let errors: Vec<String> = serde_json::from_str(&err_s).unwrap_or_default();
        let duplicate_candidates = cand_map.remove(&id).unwrap_or_default();
        out.push(ImportRecordDto {
            id,
            row_number,
            raw,
            normalized,
            status,
            action,
            errors,
            duplicate_candidates,
        });
    }
    Ok(out)
}

/// Resolve a duplicate candidate strictly scoped to `job_id` (fixes cross-job IDOR Defect #17).
pub fn resolve_import_duplicate(
    conn: &mut Connection,
    job_id: &str,
    candidate_id: &str,
    decision: &str,
) -> AppResult<ImportRecordDto> {
    if !matches!(decision, "import" | "skip") {
        return Err(AppError::validation_field(
            "decision",
            "Decision must be 'import' or 'skip'",
        ));
    }

    let record_id: String = conn
        .query_row(
            "SELECT dc.import_record_id
             FROM duplicate_candidate dc
             JOIN import_record ir ON ir.id = dc.import_record_id
             WHERE dc.id = ?1 AND ir.import_job_id = ?2;",
            params![candidate_id, job_id],
            |r| r.get(0),
        )
        .optional()?
        .ok_or_else(|| {
            AppError::NotFound(format!(
                "Duplicate candidate '{candidate_id}' not found in import job '{job_id}'"
            ))
        })?;

    let now = Utc::now().to_rfc3339();
    let tx = conn.transaction()?;
    tx.execute(
        "UPDATE duplicate_candidate
         SET decision = ?1, decided_at = ?2, updated_at = ?2
         WHERE id = ?3;",
        params![decision, now, candidate_id],
    )?;
    tx.execute(
        "UPDATE import_record SET action = ?1, updated_at = ?2 WHERE id = ?3;",
        params![decision, now, record_id],
    )?;
    tx.commit()?;

    list_import_records(conn, job_id)?
        .into_iter()
        .find(|r| r.id == record_id)
        .ok_or_else(|| AppError::Internal("Import record disappeared".into()))
}

pub fn commit_import_job(conn: &mut Connection, job_id: &str) -> AppResult<ImportJobDto> {
    let job = load_import_job(conn, job_id)?;
    if matches!(job.status.as_str(), "completed" | "cancelled") {
        return Err(AppError::Conflict(format!(
            "Import job is already '{}'",
            job.status
        )));
    }

    let records = list_import_records(conn, job_id)?;
    let acct_currency: String = conn.query_row(
        "SELECT currency_code FROM account WHERE id = ?1;",
        params![job.account_id],
        |r| r.get(0),
    )?;

    // Resolve default fallback categories for each kind.
    let fallback_expense: String = conn
        .query_row(
            "SELECT id FROM category WHERE kind = 'expense' AND is_archived = 0
             ORDER BY CASE WHEN name = 'Other Expense' THEN 0 ELSE 1 END, sort_order ASC LIMIT 1;",
            [],
            |r| r.get(0),
        )
        .optional()?
        .ok_or_else(|| AppError::Conflict("No active expense category found".into()))?;
    let fallback_income: String = conn
        .query_row(
            "SELECT id FROM category WHERE kind = 'income' AND is_archived = 0
             ORDER BY CASE WHEN name = 'Other Income' THEN 0 ELSE 1 END, sort_order ASC LIMIT 1;",
            [],
            |r| r.get(0),
        )
        .optional()?
        .ok_or_else(|| AppError::Conflict("No active income category found".into()))?;

    let tx = conn.transaction()?;
    let now = Utc::now().to_rfc3339();
    let mut imported_count: i64 = 0;

    for rec in records {
        if rec.status == "invalid" || rec.action == "skip" {
            tx.execute(
                "UPDATE import_record SET status = CASE WHEN status = 'invalid' THEN 'invalid' ELSE 'skipped' END, updated_at = ?1 WHERE id = ?2;",
                params![now, rec.id],
            )?;
            continue;
        }
        let Some(norm) = rec.normalized else {
            continue;
        };
        let cat_id = match norm.category_id {
            Some(cid) => cid,
            None => {
                if norm.kind == "income" {
                    fallback_income.clone()
                } else {
                    fallback_expense.clone()
                }
            }
        };

        let tx_id = create_transaction_in_tx(
            &tx,
            CreateTransactionInput {
                transaction_type: norm.kind,
                account_id: job.account_id.clone(),
                amount: norm.amount,
                currency: Some(acct_currency.clone()),
                occurred_on: norm.date,
                title: norm.title,
                category_id: Some(cat_id),
                splits: None,
                tags: None,
                necessity: None,
                status: Some("completed".to_string()),
                description: None,
                notes: norm.notes,
                merchant: None,
            },
        )?;

        tx.execute(
            "UPDATE import_record SET status = 'imported', transaction_id = ?1, updated_at = ?2 WHERE id = ?3;",
            params![tx_id, now, rec.id],
        )?;
        imported_count += 1;
    }

    tx.execute(
        "UPDATE import_job SET status = 'completed', imported_count = ?1, finished_at = ?2, updated_at = ?2 WHERE id = ?3;",
        params![imported_count, now, job_id],
    )?;

    tx.commit()?;
    load_import_job(conn, job_id)
}

pub fn cancel_import_job(conn: &mut Connection, job_id: &str) -> AppResult<ImportJobDto> {
    let job = load_import_job(conn, job_id)?;
    if job.status == "completed" {
        return Err(AppError::Conflict(
            "Cannot cancel an already completed import job".into(),
        ));
    }
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE import_job SET status = 'cancelled', finished_at = ?1, updated_at = ?1 WHERE id = ?2;",
        params![now, job_id],
    )?;
    load_import_job(conn, job_id)
}
