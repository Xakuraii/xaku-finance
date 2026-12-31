use std::fs;

use calamine::{open_workbook_auto, Reader};
use tempfile::TempDir;

use xakufinance_lib::config::paths::AppPaths;
use xakufinance_lib::database::connection::DatabaseManager;
use xakufinance_lib::domain::accounts::{create_account, get_account, CreateAccountInput};
use xakufinance_lib::domain::categories::list_categories;
use xakufinance_lib::domain::exports::{export_data, list_exports, ExportDataInput};
use xakufinance_lib::domain::imports::{
    commit_import_job, list_import_records, preview_import_file, resolve_import_duplicate,
    stage_import, ColumnMapping, StageImportInput,
};
use xakufinance_lib::domain::ledger::reconcile_ledger;
use xakufinance_lib::domain::transactions::{
    create_transaction, list_transactions, CreateTransactionInput, TransactionFilters,
};
use xakufinance_lib::security::keystore::KeyStore;

fn setup_db() -> (TempDir, DatabaseManager) {
    let temp = TempDir::new().expect("tempdir");
    let paths = AppPaths::from_root(temp.path().to_path_buf()).expect("paths");
    let ks = KeyStore::in_memory(Some(KeyStore::generate_hex_key()));
    let db = DatabaseManager::open(paths, &ks).expect("open db");
    db.initialize_workspace(
        "IO Vault".to_string(),
        "USD".to_string(),
        "en-US".to_string(),
        "UTC".to_string(),
        "dark".to_string(),
        1,
    )
    .expect("init ws");
    (temp, db)
}

#[test]
fn csv_import_currency_symbols_max_score_duplicate_job_ownership_and_commit() {
    let (tmp, db) = setup_db();

    db.with_writer(|conn| {
        let acct = create_account(
            conn,
            CreateAccountInput {
                name: "Everyday Bank".into(),
                account_type: "checking".into(),
                storage_group: None,
                custom_group_label: None,
                currency: "USD".into(),
                nature: None,
                description: None,
                is_spendable: Some(true),
                allows_negative_balance: Some(true),
                display_order: None,
                opened_on: Some("2026-01-01".into()),
                opening_balance: Some("1000.00".into()),
                opening_balance_date: Some("2026-01-01".into()),
            },
        )?;
        let cats = list_categories(conn, false, Some("expense"))?;
        let groceries = cats.iter().find(|c| c.name == "Groceries").unwrap();

        // Pre-existing transaction that fuzzy-matches one row in the CSV.
        create_transaction(
            conn,
            CreateTransactionInput {
                transaction_type: "expense".into(),
                account_id: acct.id.clone(),
                amount: "45.00".into(),
                currency: Some("USD".into()),
                occurred_on: "2026-12-01".into(),
                title: "Lucky Supermarket Phnom Penh".into(),
                category_id: Some(groceries.id.clone()),
                splits: None,
                tags: None,
                necessity: None,
                status: Some("completed".into()),
                description: None,
                notes: None,
                merchant: None,
            },
        )?;
        // Second unrelated same-amount transaction within +/-3 days with low title similarity -> ensures max_score isn't overwritten!
        create_transaction(
            conn,
            CreateTransactionInput {
                transaction_type: "expense".into(),
                account_id: acct.id.clone(),
                amount: "45.00".into(),
                currency: Some("USD".into()),
                occurred_on: "2026-12-02".into(),
                title: "Gym Locker Annual Fee".into(),
                category_id: Some(groceries.id.clone()),
                splits: None,
                tags: None,
                necessity: None,
                status: Some("completed".into()),
                description: None,
                notes: None,
                merchant: None,
            },
        )?;

        let csv_path = tmp.path().join("bank_statement.csv");
        fs::write(
            &csv_path,
            "Date,Title,Amount,Category,Notes\n\
             2026-12-01,Lucky Supermarket Phnom Penh,($45.00),Groceries,Dup check\n\
             2026-12-03,Monthly Freelance Retainer,$500.00,Freelance,Client payment\n\
             2026-12-04,Fresh Market Lunch,-$12.50,Groceries,Lunch\n",
        )?;

        let preview = preview_import_file(csv_path.to_str().unwrap())?;
        assert_eq!(preview.file_format, "csv");
        assert_eq!(preview.total_rows, 3);

        let staged = stage_import(
            conn,
            StageImportInput {
                account_id: acct.id.clone(),
                file_path: csv_path.to_string_lossy().to_string(),
                mapping: ColumnMapping {
                    date: "Date".into(),
                    amount: "Amount".into(),
                    title: "Title".into(),
                    category: Some("Category".into()),
                    notes: Some("Notes".into()),
                },
            },
        )?;
        assert_eq!(staged.row_count, 3);
        assert_eq!(staged.duplicate_count, 1);
        assert_eq!(staged.valid_count, 2);

        let recs = list_import_records(conn, &staged.id)?;
        let dup_row = &recs[0];
        assert_eq!(dup_row.status, "duplicate_exact");
        assert_eq!(dup_row.action, "skip");
        let cand = &dup_row.duplicate_candidates[0];
        assert_eq!(cand.score, "1.00");

        // Cross-job IDOR protection check (Defect #17): wrong job_id must fail!
        assert!(resolve_import_duplicate(conn, "wrong-job-id", &cand.id, "import").is_err());

        // Commit job skips duplicate row ($45) and imports +$500 and -$12.50 cleanly.
        let committed = commit_import_job(conn, &staged.id)?;
        assert_eq!(committed.status, "completed");
        assert_eq!(committed.imported_count, 2);

        let updated_acct = get_account(conn, &acct.id)?;
        // Start $1000 - $45 - $45 + $500 - $12.50 = $1397.50
        assert_eq!(updated_acct.balance, "1397.50");

        let recon = reconcile_ledger(conn)?;
        assert!(recon.balanced, "Ledger drift: {:?}", recon.drift_details);
        Ok(())
    })
    .unwrap();
}

#[test]
fn xlsx_roundtrip_import_and_four_format_exports_with_formula_protection() {
    let (tmp, db) = setup_db();

    db.with_writer(|conn| {
        let acct = create_account(
            conn,
            CreateAccountInput {
                name: "Export Checking".into(),
                account_type: "checking".into(),
                storage_group: None,
                custom_group_label: None,
                currency: "USD".into(),
                nature: None,
                description: None,
                is_spendable: Some(true),
                allows_negative_balance: Some(true),
                display_order: None,
                opened_on: Some("2026-01-01".into()),
                opening_balance: Some("800.00".into()),
                opening_balance_date: Some("2026-01-01".into()),
            },
        )?;
        let cats = list_categories(conn, false, Some("expense"))?;
        let dining = cats.iter().find(|c| c.name == "Dining").unwrap();

        // Include spreadsheet formula injection payload in transaction title!
        create_transaction(
            conn,
            CreateTransactionInput {
                transaction_type: "expense".into(),
                account_id: acct.id.clone(),
                amount: "25.00".into(),
                currency: Some("USD".into()),
                occurred_on: "2026-12-05".into(),
                title: "=CMD|'/C calc'!A0".into(),
                category_id: Some(dining.id.clone()),
                splits: None,
                tags: None,
                necessity: None,
                status: Some("completed".into()),
                description: None,
                notes: None,
                merchant: None,
            },
        )?;

        // 1. CSV export with formula neutralization
        let csv_out = tmp.path().join("export.csv");
        let csv_job = export_data(
            conn,
            ExportDataInput {
                scope: Some("transactions".into()),
                format: "csv".into(),
                destination_path: csv_out.to_string_lossy().to_string(),
                start: None,
                end: None,
                transaction_filters: None,
            },
        )?;
        assert_eq!(csv_job.status, "completed");
        let csv_contents = fs::read_to_string(&csv_out)?;
        assert!(csv_contents.contains("'=CMD|'/C calc'!A0"));

        let filtered_out = tmp.path().join("filtered.csv");
        let filtered_input: ExportDataInput = serde_json::from_value(serde_json::json!({
            "scope": "transactions",
            "format": "csv",
            "destination_path": filtered_out,
            "transaction_filters": { "status": "pending", "q": "calc" }
        }))
        .expect("parse transaction export request");
        export_data(conn, filtered_input)?;
        assert_eq!(
            csv::Reader::from_path(filtered_out)
                .unwrap()
                .records()
                .count(),
            0,
            "completed transactions must be omitted from a pending-only export"
        );

        // 2. PDF export (pure Rust pdf-writer)
        let pdf_out = tmp.path().join("report.pdf");
        let pdf_job = export_data(
            conn,
            ExportDataInput {
                scope: Some("all".into()),
                format: "pdf".into(),
                destination_path: pdf_out.to_string_lossy().to_string(),
                start: None,
                end: None,
                transaction_filters: None,
            },
        )?;
        assert_eq!(pdf_job.status, "completed");
        let pdf_bytes = fs::read(&pdf_out)?;
        assert!(pdf_bytes.starts_with(b"%PDF-1."));
        assert!(String::from_utf8_lossy(&pdf_bytes).contains("%%EOF"));

        // 3. JSON export
        let json_out = tmp.path().join("data.json");
        export_data(
            conn,
            ExportDataInput {
                scope: Some("all".into()),
                format: "json".into(),
                destination_path: json_out.to_string_lossy().to_string(),
                start: None,
                end: None,
                transaction_filters: None,
            },
        )?;
        let json_val: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(&json_out)?).expect("parse json");
        assert_eq!(json_val["schema"], "xakufinance-export-v1");

        // 4. XLSX export + calamine inspection + XLSX roundtrip import!
        let xlsx_out = tmp.path().join("workbook.xlsx");
        export_data(
            conn,
            ExportDataInput {
                scope: Some("all".into()),
                format: "xlsx".into(),
                destination_path: xlsx_out.to_string_lossy().to_string(),
                start: None,
                end: None,
                transaction_filters: None,
            },
        )?;
        let mut wb = open_workbook_auto(&xlsx_out).expect("open xlsx with calamine");
        let sheets = wb.sheet_names();
        assert!(sheets.contains(&"Transactions".to_string()));
        assert!(sheets.contains(&"Accounts".to_string()));
        let _ = wb.worksheet_range("Transactions").expect("read sheet");

        // Build a dedicated small import XLSX workbook and import it into another account.
        let second_acct = create_account(
            conn,
            CreateAccountInput {
                name: "Second Account".into(),
                account_type: "checking".into(),
                storage_group: None,
                custom_group_label: None,
                currency: "USD".into(),
                nature: None,
                description: None,
                is_spendable: Some(true),
                allows_negative_balance: Some(true),
                display_order: None,
                opened_on: Some("2026-01-01".into()),
                opening_balance: Some("100.00".into()),
                opening_balance_date: Some("2026-01-01".into()),
            },
        )?;
        let import_xlsx = tmp.path().join("import_sample.xlsx");
        {
            let mut imp_wb = rust_xlsxwriter::Workbook::new();
            let ws = imp_wb.add_worksheet();
            ws.write_string(0, 0, "Date").unwrap();
            ws.write_string(0, 1, "Description").unwrap();
            ws.write_string(0, 2, "Amount").unwrap();
            ws.write_string(0, 3, "Category").unwrap();
            ws.write_string(1, 0, "2026-12-06").unwrap();
            ws.write_string(1, 1, "Coffee Beans").unwrap();
            ws.write_string(1, 2, "-15.75").unwrap();
            ws.write_string(1, 3, "Groceries").unwrap();
            imp_wb.save(&import_xlsx).unwrap();
        }
        let preview = preview_import_file(import_xlsx.to_str().unwrap())?;
        assert_eq!(preview.file_format, "xlsx");
        assert_eq!(preview.total_rows, 1);

        let staged = stage_import(
            conn,
            StageImportInput {
                account_id: second_acct.id.clone(),
                file_path: import_xlsx.to_string_lossy().to_string(),
                mapping: preview.suggested_mapping,
            },
        )?;
        let committed = commit_import_job(conn, &staged.id)?;
        assert_eq!(committed.imported_count, 1);

        let tx_list = list_transactions(
            conn,
            &TransactionFilters {
                account_id: Some(second_acct.id),
                ..Default::default()
            },
        )?;
        assert!(tx_list
            .results
            .iter()
            .any(|t| t.title == "Coffee Beans" && t.amount == "15.75"));

        let exports = list_exports(conn)?;
        assert_eq!(exports.len(), 5);
        Ok(())
    })
    .unwrap();
}
