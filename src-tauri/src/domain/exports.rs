use std::fs;
use std::path::Path;

use chrono::Utc;
use pdf_writer::{Content, Finish, Name, Pdf, Rect, Ref, Str};
use rusqlite::{params, Connection};
use rust_xlsxwriter::{Format, Workbook};
use serde::{Deserialize, Serialize};

use crate::domain::accounts::list_accounts;
use crate::domain::budgets::list_budgets;
use crate::domain::debts::list_liabilities;
use crate::domain::reports::{get_cash_flow_report, ReportParams};
use crate::domain::savings::list_savings_goals;
use crate::domain::settings::get_workspace_context;
use crate::domain::transactions::{list_transactions, TransactionFilters};
use crate::errors::{AppError, AppResult};

#[derive(Debug, Clone, Deserialize)]
pub struct ExportDataInput {
    pub scope: Option<String>,
    pub format: String,
    pub destination_path: String,
    pub start: Option<String>,
    pub end: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DataExportRecord {
    pub id: String,
    pub scope: String,
    pub format: String,
    pub status: String,
    pub file_path: Option<String>,
    pub file_size_bytes: u64,
    pub error_message: Option<String>,
    pub completed_at: Option<String>,
    pub created_at: String,
}

/// Neutralize CSV/Excel spreadsheet formula injection characters (`=`, `+`, `-`, `@`, `\t`, `\r`).
fn sanitize_spreadsheet_cell(value: &str) -> String {
    if value.starts_with(['=', '+', '-', '@', '\t', '\r']) {
        format!("'{value}")
    } else {
        value.to_string()
    }
}

/// Sanitize Unicode characters cleanly into ASCII/WinAnsi for PDF Type1 Helvetica fonts.
fn pdf_ascii(value: &str) -> String {
    value
        .replace('៛', "KHR ")
        .replace('€', "EUR ")
        .replace('£', "GBP ")
        .replace(['—', '–'], "-")
        .chars()
        .map(|c| {
            if c.is_ascii() && !c.is_control() {
                c
            } else {
                ' '
            }
        })
        .collect()
}

pub fn list_exports(conn: &Connection) -> AppResult<Vec<DataExportRecord>> {
    let mut stmt = conn.prepare(
        "SELECT id, scope, format, status, file_path, file_size_bytes,
                error_message, completed_at, created_at
         FROM export_job
         ORDER BY created_at DESC
         LIMIT 50;",
    )?;
    let rows = stmt
        .query_map([], |r| {
            Ok(DataExportRecord {
                id: r.get(0)?,
                scope: r.get(1)?,
                format: r.get(2)?,
                status: r.get(3)?,
                file_path: r.get(4)?,
                file_size_bytes: r.get::<_, i64>(5)?.max(0) as u64,
                error_message: r.get(6)?,
                completed_at: r.get(7)?,
                created_at: r.get(8)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

/// Export local financial records cleanly to CSV, XLSX, PDF, or JSON using atomic `.tmp` -> rename
/// replacement and spreadsheet formula-injection protection (fixes Defect #18).
pub fn export_data(conn: &mut Connection, input: ExportDataInput) -> AppResult<DataExportRecord> {
    let scope = input.scope.unwrap_or_else(|| "all".to_string());
    if !matches!(
        scope.as_str(),
        "all" | "transactions" | "accounts" | "budgets" | "reports"
    ) {
        return Err(AppError::validation_field(
            "scope",
            "Scope must be 'all', 'transactions', 'accounts', 'budgets', or 'reports'",
        ));
    }

    let format = input.format.trim().to_ascii_lowercase();
    if !matches!(format.as_str(), "csv" | "xlsx" | "pdf" | "json") {
        return Err(AppError::validation_field(
            "format",
            "Format must be 'csv', 'xlsx', 'pdf', or 'json'",
        ));
    }

    let dest = Path::new(input.destination_path.trim());
    if dest.as_os_str().is_empty() {
        return Err(AppError::validation_field(
            "destination_path",
            "Destination file path is required",
        ));
    }
    if let Some(parent) = dest.parent() {
        if !parent.as_os_str().is_empty() {
            fs::create_dir_all(parent)?;
        }
    }

    let ws = get_workspace_context(conn)?;
    let accounts = list_accounts(conn, true)?;
    let budgets = list_budgets(conn, false)?;
    let goals = list_savings_goals(conn, false)?;
    let liabilities = list_liabilities(conn, false)?;

    // Collect full transaction history in scope (page loop with keyset cursor).
    let mut transactions = Vec::new();
    let mut cursor: Option<String> = None;
    loop {
        let page = list_transactions(
            conn,
            &TransactionFilters {
                from: input.start.clone(),
                to: input.end.clone(),
                include_archived: Some(false),
                cursor: cursor.clone(),
                limit: Some(500),
                ..Default::default()
            },
        )?;
        transactions.extend(page.results);
        if !page.has_more || page.next_cursor.is_none() {
            break;
        }
        cursor = page.next_cursor;
    }

    let cashflow_report = get_cash_flow_report(
        conn,
        &ReportParams {
            start: input.start.clone(),
            end: input.end.clone(),
            currency: Some(ws.reporting_currency.clone()),
            ..Default::default()
        },
    )?;

    let tmp_path = dest.with_extension(format!("{}.tmp", uuid::Uuid::new_v4()));

    let write_res: AppResult<()> = match format.as_str() {
        "json" => {
            let bundle = serde_json::json!({
                "schema": "xakufinance-export-v1",
                "exported_at": Utc::now().to_rfc3339(),
                "scope": scope,
                "workspace": {
                    "display_name": ws.display_name,
                    "reporting_currency": ws.reporting_currency,
                    "timezone": ws.timezone,
                },
                "accounts": if matches!(scope.as_str(), "all" | "accounts") { serde_json::to_value(&accounts).unwrap_or_default() } else { serde_json::json!([]) },
                "transactions": if matches!(scope.as_str(), "all" | "transactions") { serde_json::to_value(&transactions).unwrap_or_default() } else { serde_json::json!([]) },
                "budgets": if matches!(scope.as_str(), "all" | "budgets") { serde_json::to_value(&budgets).unwrap_or_default() } else { serde_json::json!([]) },
                "savings_goals": if scope == "all" { serde_json::to_value(&goals).unwrap_or_default() } else { serde_json::json!([]) },
                "liabilities": if scope == "all" { serde_json::to_value(&liabilities).unwrap_or_default() } else { serde_json::json!([]) },
                "report": if matches!(scope.as_str(), "all" | "reports") { serde_json::to_value(&cashflow_report).unwrap_or_default() } else { serde_json::Value::Null },
            });
            let pretty = serde_json::to_string_pretty(&bundle)
                .map_err(|e| AppError::Internal(format!("Serialize JSON export: {e}")))?;
            fs::write(&tmp_path, pretty)?;
            Ok(())
        }
        "csv" => {
            let mut wtr = csv::WriterBuilder::new()
                .from_path(&tmp_path)
                .map_err(|e| AppError::Io(std::io::Error::other(e.to_string())))?;

            match scope.as_str() {
                "accounts" => {
                    wtr.write_record([
                        "ID",
                        "Name",
                        "Type",
                        "Nature",
                        "Currency",
                        "Balance",
                        "Archived",
                        "Opened On",
                    ])
                    .map_err(|e| AppError::Internal(e.to_string()))?;
                    for a in &accounts {
                        wtr.write_record([
                            &a.id,
                            &sanitize_spreadsheet_cell(&a.name),
                            &a.account_type,
                            &a.nature,
                            &a.currency,
                            &a.balance,
                            &a.is_archived.to_string(),
                            &a.opened_on,
                        ])
                        .map_err(|e| AppError::Internal(e.to_string()))?;
                    }
                }
                "budgets" => {
                    wtr.write_record([
                        "ID",
                        "Name",
                        "Category",
                        "Currency",
                        "Period Type",
                        "Base Amount",
                        "Spent",
                        "Remaining",
                        "Health",
                    ])
                    .map_err(|e| AppError::Internal(e.to_string()))?;
                    for b in &budgets {
                        let (spent, rem, health) = b
                            .current_period
                            .as_ref()
                            .map(|p| {
                                (
                                    p.spent.clone(),
                                    p.remaining.clone(),
                                    p.health_status.clone(),
                                )
                            })
                            .unwrap_or_else(|| {
                                ("0.00".into(), b.base_amount.clone(), "on_track".into())
                            });
                        wtr.write_record([
                            &b.id,
                            &sanitize_spreadsheet_cell(&b.name),
                            &sanitize_spreadsheet_cell(&b.category.name),
                            &b.currency,
                            &b.period_type,
                            &b.base_amount,
                            &spent,
                            &rem,
                            &health,
                        ])
                        .map_err(|e| AppError::Internal(e.to_string()))?;
                    }
                }
                "reports" => {
                    wtr.write_record(["Period", "Currency", "Inflow", "Outflow", "Net Cash Flow"])
                        .map_err(|e| AppError::Internal(e.to_string()))?;
                    for row in &cashflow_report.table {
                        let p = row.get("period").and_then(|v| v.as_str()).unwrap_or("");
                        let inf = row.get("inflow").and_then(|v| v.as_str()).unwrap_or("0.00");
                        let out = row
                            .get("outflow")
                            .and_then(|v| v.as_str())
                            .unwrap_or("0.00");
                        let net = row
                            .get("net_cash_flow")
                            .and_then(|v| v.as_str())
                            .unwrap_or("0.00");
                        wtr.write_record([p, &cashflow_report.currency, inf, out, net])
                            .map_err(|e| AppError::Internal(e.to_string()))?;
                    }
                }
                _ => {
                    wtr.write_record([
                        "Date",
                        "Title",
                        "Type",
                        "Status",
                        "Account",
                        "Category",
                        "Currency",
                        "Amount",
                        "Necessity",
                        "Tags",
                        "Notes",
                    ])
                    .map_err(|e| AppError::Internal(e.to_string()))?;
                    for t in &transactions {
                        let cat_str = if t.is_split {
                            format!("Split ({} items)", t.splits.len())
                        } else {
                            t.category_name.clone().unwrap_or_default()
                        };
                        let tags_str = t.tags.join("|");
                        wtr.write_record([
                            &t.occurred_on,
                            &sanitize_spreadsheet_cell(&t.title),
                            &t.transaction_type,
                            &t.status,
                            &sanitize_spreadsheet_cell(&t.account_name),
                            &sanitize_spreadsheet_cell(&cat_str),
                            &t.currency,
                            &t.amount,
                            &t.necessity.clone().unwrap_or_default(),
                            &sanitize_spreadsheet_cell(&tags_str),
                            &sanitize_spreadsheet_cell(&t.notes.clone().unwrap_or_default()),
                        ])
                        .map_err(|e| AppError::Internal(e.to_string()))?;
                    }
                }
            }
            wtr.flush()?;
            Ok(())
        }
        "xlsx" => {
            let mut wb = Workbook::new();
            let header_fmt = Format::new().set_bold();

            // Sheet 1: Summary
            let sum_ws = wb.add_worksheet();
            sum_ws
                .set_name("Summary")
                .map_err(|e| AppError::Internal(e.to_string()))?;
            sum_ws
                .write_string_with_format(0, 0, "Metric", &header_fmt)
                .map_err(|e| AppError::Internal(e.to_string()))?;
            sum_ws
                .write_string_with_format(0, 1, "Value", &header_fmt)
                .map_err(|e| AppError::Internal(e.to_string()))?;
            let summary_rows = [
                ("Workspace", sanitize_spreadsheet_cell(&ws.display_name)),
                ("Reporting Currency", ws.reporting_currency.clone()),
                ("Exported At", Utc::now().to_rfc3339()),
                ("Total Accounts", accounts.len().to_string()),
                ("Total Transactions", transactions.len().to_string()),
                (
                    "Period Inflows",
                    cashflow_report
                        .totals
                        .get("inflows")
                        .cloned()
                        .unwrap_or_default(),
                ),
                (
                    "Period Outflows",
                    cashflow_report
                        .totals
                        .get("outflows")
                        .cloned()
                        .unwrap_or_default(),
                ),
                (
                    "Period Net Cash Flow",
                    cashflow_report
                        .totals
                        .get("net_cash_flow")
                        .cloned()
                        .unwrap_or_default(),
                ),
            ];
            for (idx, (k, v)) in summary_rows.iter().enumerate() {
                let r = (idx + 1) as u32;
                sum_ws
                    .write_string(r, 0, *k)
                    .map_err(|e| AppError::Internal(e.to_string()))?;
                sum_ws
                    .write_string(r, 1, v)
                    .map_err(|e| AppError::Internal(e.to_string()))?;
            }

            // Sheet 2: Transactions
            if matches!(scope.as_str(), "all" | "transactions") {
                let tws = wb.add_worksheet();
                tws.set_name("Transactions")
                    .map_err(|e| AppError::Internal(e.to_string()))?;
                for (c, h) in [
                    "Date", "Title", "Type", "Status", "Account", "Category", "Currency", "Amount",
                ]
                .iter()
                .enumerate()
                {
                    tws.write_string_with_format(0, c as u16, *h, &header_fmt)
                        .map_err(|e| AppError::Internal(e.to_string()))?;
                }
                for (idx, t) in transactions.iter().enumerate() {
                    let r = (idx + 1) as u32;
                    let cat_str = t.category_name.clone().unwrap_or_default();
                    tws.write_string(r, 0, &t.occurred_on)
                        .map_err(|e| AppError::Internal(e.to_string()))?;
                    tws.write_string(r, 1, sanitize_spreadsheet_cell(&t.title))
                        .map_err(|e| AppError::Internal(e.to_string()))?;
                    tws.write_string(r, 2, &t.transaction_type)
                        .map_err(|e| AppError::Internal(e.to_string()))?;
                    tws.write_string(r, 3, &t.status)
                        .map_err(|e| AppError::Internal(e.to_string()))?;
                    tws.write_string(r, 4, sanitize_spreadsheet_cell(&t.account_name))
                        .map_err(|e| AppError::Internal(e.to_string()))?;
                    tws.write_string(r, 5, sanitize_spreadsheet_cell(&cat_str))
                        .map_err(|e| AppError::Internal(e.to_string()))?;
                    tws.write_string(r, 6, &t.currency)
                        .map_err(|e| AppError::Internal(e.to_string()))?;
                    tws.write_string(r, 7, &t.amount)
                        .map_err(|e| AppError::Internal(e.to_string()))?;
                }
            }

            // Sheet 3: Accounts
            if matches!(scope.as_str(), "all" | "accounts") {
                let aws = wb.add_worksheet();
                aws.set_name("Accounts")
                    .map_err(|e| AppError::Internal(e.to_string()))?;
                for (c, h) in [
                    "Name",
                    "Type",
                    "Nature",
                    "Currency",
                    "Balance",
                    "Spendable",
                    "Archived",
                ]
                .iter()
                .enumerate()
                {
                    aws.write_string_with_format(0, c as u16, *h, &header_fmt)
                        .map_err(|e| AppError::Internal(e.to_string()))?;
                }
                for (idx, a) in accounts.iter().enumerate() {
                    let r = (idx + 1) as u32;
                    aws.write_string(r, 0, sanitize_spreadsheet_cell(&a.name))
                        .map_err(|e| AppError::Internal(e.to_string()))?;
                    aws.write_string(r, 1, &a.account_type)
                        .map_err(|e| AppError::Internal(e.to_string()))?;
                    aws.write_string(r, 2, &a.nature)
                        .map_err(|e| AppError::Internal(e.to_string()))?;
                    aws.write_string(r, 3, &a.currency)
                        .map_err(|e| AppError::Internal(e.to_string()))?;
                    aws.write_string(r, 4, &a.balance)
                        .map_err(|e| AppError::Internal(e.to_string()))?;
                    aws.write_string(r, 5, a.is_spendable.to_string())
                        .map_err(|e| AppError::Internal(e.to_string()))?;
                    aws.write_string(r, 6, a.is_archived.to_string())
                        .map_err(|e| AppError::Internal(e.to_string()))?;
                }
            }

            // Sheet 4: Budgets
            if matches!(scope.as_str(), "all" | "budgets") {
                let bws = wb.add_worksheet();
                bws.set_name("Budgets")
                    .map_err(|e| AppError::Internal(e.to_string()))?;
                for (c, h) in [
                    "Name",
                    "Category",
                    "Currency",
                    "Base Amount",
                    "Spent",
                    "Remaining",
                    "Health",
                ]
                .iter()
                .enumerate()
                {
                    bws.write_string_with_format(0, c as u16, *h, &header_fmt)
                        .map_err(|e| AppError::Internal(e.to_string()))?;
                }
                for (idx, b) in budgets.iter().enumerate() {
                    let r = (idx + 1) as u32;
                    let (spent, rem, health) = b
                        .current_period
                        .as_ref()
                        .map(|p| {
                            (
                                p.spent.clone(),
                                p.remaining.clone(),
                                p.health_status.clone(),
                            )
                        })
                        .unwrap_or_else(|| {
                            ("0.00".into(), b.base_amount.clone(), "on_track".into())
                        });
                    bws.write_string(r, 0, sanitize_spreadsheet_cell(&b.name))
                        .map_err(|e| AppError::Internal(e.to_string()))?;
                    bws.write_string(r, 1, sanitize_spreadsheet_cell(&b.category.name))
                        .map_err(|e| AppError::Internal(e.to_string()))?;
                    bws.write_string(r, 2, &b.currency)
                        .map_err(|e| AppError::Internal(e.to_string()))?;
                    bws.write_string(r, 3, &b.base_amount)
                        .map_err(|e| AppError::Internal(e.to_string()))?;
                    bws.write_string(r, 4, &spent)
                        .map_err(|e| AppError::Internal(e.to_string()))?;
                    bws.write_string(r, 5, &rem)
                        .map_err(|e| AppError::Internal(e.to_string()))?;
                    bws.write_string(r, 6, &health)
                        .map_err(|e| AppError::Internal(e.to_string()))?;
                }
            }

            wb.save(&tmp_path)
                .map_err(|e| AppError::Internal(format!("Write XLSX workbook: {e}")))?;
            Ok(())
        }
        "pdf" => {
            let bytes = render_pdf_report(
                &ws.display_name,
                &ws.reporting_currency,
                &scope,
                &accounts,
                &transactions,
                &budgets,
                &cashflow_report.totals,
            );
            fs::write(&tmp_path, bytes)?;
            Ok(())
        }
        _ => unreachable!(),
    };

    if let Err(e) = write_res {
        let _ = fs::remove_file(&tmp_path);
        return Err(e);
    }

    // Atomic rename (replace if destination exists on Windows/POSIX).
    if dest.exists() {
        let _ = fs::remove_file(dest);
    }
    fs::rename(&tmp_path, dest)?;
    let size = fs::metadata(dest).map(|m| m.len()).unwrap_or(0);

    let id = uuid::Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    let dest_str = dest.display().to_string();
    conn.execute(
        "INSERT INTO export_job (
            id, scope, format, status, file_path, file_size_bytes,
            error_message, completed_at, created_at
         ) VALUES (?1, ?2, ?3, 'completed', ?4, ?5, NULL, ?6, ?6);",
        params![id, scope, format, dest_str, size as i64, now],
    )?;

    Ok(DataExportRecord {
        id,
        scope,
        format,
        status: "completed".to_string(),
        file_path: Some(dest_str),
        file_size_bytes: size,
        error_message: None,
        completed_at: Some(now.clone()),
        created_at: now,
    })
}

fn render_pdf_report(
    workspace_name: &str,
    currency: &str,
    scope: &str,
    accounts: &[crate::domain::accounts::AccountRecord],
    transactions: &[crate::domain::transactions::TransactionRecord],
    budgets: &[crate::domain::budgets::BudgetRecord],
    totals: &std::collections::HashMap<String, String>,
) -> Vec<u8> {
    let mut lines: Vec<(bool, String)> = Vec::new();
    lines.push((
        true,
        format!(
            "XakuFinance Financial Report - {}",
            pdf_ascii(workspace_name)
        ),
    ));
    lines.push((
        false,
        format!(
            "Scope: {scope}   |   Reporting Currency: {currency}   |   Generated: {}",
            Utc::now().format("%Y-%m-%d %H:%M UTC")
        ),
    ));
    lines.push((
        false,
        "--------------------------------------------------------------------------------"
            .to_string(),
    ));
    lines.push((true, "Cash Flow Summary".to_string()));
    lines.push((
        false,
        format!(
            "Inflows: {} {}   |   Outflows: {} {}   |   Net: {} {}",
            currency,
            totals.get("inflows").map(String::as_str).unwrap_or("0.00"),
            currency,
            totals.get("outflows").map(String::as_str).unwrap_or("0.00"),
            currency,
            totals
                .get("net_cash_flow")
                .map(String::as_str)
                .unwrap_or("0.00"),
        ),
    ));
    lines.push((false, String::new()));

    if matches!(scope, "all" | "accounts" | "reports") && !accounts.is_empty() {
        lines.push((true, format!("Accounts ({})", accounts.len())));
        for a in accounts.iter().take(40) {
            lines.push((
                false,
                pdf_ascii(&format!(
                    "  {:<28} {:<12} {:<10} {} {}",
                    a.name.chars().take(28).collect::<String>(),
                    a.account_type,
                    a.nature,
                    a.currency,
                    a.balance
                )),
            ));
        }
        lines.push((false, String::new()));
    }

    if matches!(scope, "all" | "budgets" | "reports") && !budgets.is_empty() {
        lines.push((true, format!("Budgets ({})", budgets.len())));
        for b in budgets.iter().take(40) {
            let (spent, rem) = b
                .current_period
                .as_ref()
                .map(|p| (p.spent.as_str(), p.remaining.as_str()))
                .unwrap_or(("0.00", b.base_amount.as_str()));
            lines.push((
                false,
                pdf_ascii(&format!(
                    "  {:<26} Base: {} {}   Spent: {}   Rem: {}",
                    b.name.chars().take(26).collect::<String>(),
                    b.currency,
                    b.base_amount,
                    spent,
                    rem
                )),
            ));
        }
        lines.push((false, String::new()));
    }

    if matches!(scope, "all" | "transactions" | "reports") && !transactions.is_empty() {
        lines.push((true, format!("Transactions ({})", transactions.len())));
        for t in transactions.iter().take(300) {
            lines.push((
                false,
                pdf_ascii(&format!(
                    "  {}  {:<28}  {:<10}  {} {}",
                    t.occurred_on,
                    t.title.chars().take(28).collect::<String>(),
                    t.transaction_type,
                    t.currency,
                    t.amount
                )),
            ));
        }
    }

    // Build clean multi-page PDF 1.4 using built-in Courier & Helvetica-Bold fonts.
    let mut pdf = Pdf::new();
    let catalog_id = Ref::new(1);
    let page_tree_id = Ref::new(2);
    let font_regular_id = Ref::new(3);
    let font_bold_id = Ref::new(4);

    pdf.catalog(catalog_id).pages(page_tree_id);
    pdf.type1_font(font_regular_id).base_font(Name(b"Courier"));
    pdf.type1_font(font_bold_id)
        .base_font(Name(b"Helvetica-Bold"));

    let lines_per_page = 48usize;
    let chunks: Vec<&[(bool, String)]> = if lines.is_empty() {
        vec![&[]]
    } else {
        lines.chunks(lines_per_page).collect()
    };

    let mut page_ids = Vec::with_capacity(chunks.len());
    let mut next_ref = 5i32;

    for (page_idx, chunk) in chunks.iter().enumerate() {
        let page_id = Ref::new(next_ref);
        let content_id = Ref::new(next_ref + 1);
        next_ref += 2;
        page_ids.push(page_id);

        let mut page = pdf.page(page_id);
        page.parent(page_tree_id);
        page.media_box(Rect::new(0.0, 0.0, 612.0, 792.0));
        page.contents(content_id);
        let mut resources = page.resources();
        let mut fonts = resources.fonts();
        fonts.pair(Name(b"F1"), font_regular_id);
        fonts.pair(Name(b"F2"), font_bold_id);
        fonts.finish();
        resources.finish();
        page.finish();

        let mut content = Content::new();
        let mut y = 748.0f32;
        for (is_bold, line) in *chunk {
            content.begin_text();
            if *is_bold {
                content.set_font(Name(b"F2"), 11.0);
            } else {
                content.set_font(Name(b"F1"), 9.0);
            }
            content.next_line(40.0, y);
            content.show(Str(line.as_bytes()));
            content.end_text();
            y -= 14.5;
        }
        // Page footer
        content.begin_text();
        content.set_font(Name(b"F1"), 8.0);
        content.next_line(40.0, 28.0);
        let footer = format!(
            "XakuFinance 1.0.0 - Page {} of {}",
            page_idx + 1,
            chunks.len()
        );
        content.show(Str(footer.as_bytes()));
        content.end_text();

        pdf.stream(content_id, &content.finish());
    }

    pdf.pages(page_tree_id)
        .kids(page_ids.iter().copied())
        .count(page_ids.len() as i32);

    pdf.finish()
}
