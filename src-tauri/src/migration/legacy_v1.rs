use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};

use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension, Transaction};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::database::connection::DatabaseManager;
use crate::database::migrations;
use crate::domain::ledger::{ensure_system_ledger_accounts, postings_balance, reconcile_ledger};
use crate::errors::{AppError, AppResult};

const LEGACY_FORMAT_V1: &str = "xakufinance-legacy-export-v1";

#[derive(Debug, Clone, Deserialize)]
struct LegacyExportEnvelope {
    format: String,
    schema_version: i64,
    source_app_version: String,
    exported_at: String,
    workspaces: Vec<LegacyWorkspaceBundle>,
}

#[derive(Debug, Clone, Deserialize)]
struct LegacyWorkspaceBundle {
    workspace: LegacyWorkspace,
    profile: LegacyProfile,
    dashboard_layout: Option<LegacyDashboardLayout>,
    #[serde(default)]
    currencies: Vec<LegacyCurrency>,
    #[serde(default)]
    exchange_rates: Vec<LegacyExchangeRate>,
    #[serde(default)]
    accounts: Vec<LegacyAccount>,
    #[serde(default)]
    categories: Vec<LegacyCategory>,
    #[serde(default)]
    tags: Vec<LegacyTag>,
    #[serde(default)]
    ledger_accounts: Vec<LegacyLedgerAccount>,
    #[serde(default)]
    journal_entries: Vec<LegacyJournalEntry>,
    #[serde(default)]
    postings: Vec<LegacyPosting>,
    #[serde(default)]
    transactions: Vec<LegacyTransaction>,
    #[serde(default)]
    transaction_splits: Vec<LegacyTransactionSplit>,
    #[serde(default)]
    transaction_tags: Vec<LegacyTransactionTag>,
    #[serde(default)]
    transaction_audits: Vec<LegacyTransactionAudit>,
    #[serde(default)]
    opening_balances: Vec<LegacyOpeningBalance>,
    #[serde(default)]
    transfers: Vec<LegacyTransfer>,
    #[serde(default)]
    financial_periods: Vec<LegacyFinancialPeriod>,
    #[serde(default)]
    budgets: Vec<LegacyBudget>,
    #[serde(default)]
    budget_periods: Vec<LegacyBudgetPeriod>,
    #[serde(default)]
    budget_rollovers: Vec<LegacyBudgetRollover>,
    #[serde(default)]
    savings_goals: Vec<LegacySavingsGoal>,
    #[serde(default)]
    savings_contributions: Vec<LegacySavingsContribution>,
    #[serde(default)]
    savings_allocations: Vec<LegacySavingsAllocation>,
    #[serde(default)]
    liabilities: Vec<LegacyLiability>,
    #[serde(default)]
    debt_repayments: Vec<LegacyDebtRepayment>,
    #[serde(default)]
    debt_interest_records: Vec<LegacyDebtInterestRecord>,
    emergency_fund_config: Option<LegacyEmergencyFundConfig>,
    #[serde(default)]
    net_worth_snapshots: Vec<LegacyNetWorthSnapshot>,
    #[serde(default)]
    recurring_obligations: Vec<LegacyRecurringObligation>,
    #[serde(default)]
    notifications: Vec<LegacyNotification>,
    #[serde(default)]
    notification_preferences: Vec<LegacyNotificationPreference>,
    summary_checksums: LegacySummaryChecksums,
}

#[derive(Debug, Clone, Deserialize)]
struct LegacyWorkspace {
    id: String,
    name: String,
    reporting_currency_code: String,
    timezone: String,
    week_start: i64,
    ledger_seq: i64,
    created_at: String,
    updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
struct LegacyProfile {
    display_name: String,
    timezone: String,
    locale: String,
    reporting_currency_code: String,
    week_start: i64,
    theme: String,
}

#[derive(Debug, Clone, Deserialize)]
struct LegacyDashboardLayout {
    widgets: Value,
    version: i64,
    updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
struct LegacyCurrency {
    code: String,
    name: String,
    symbol: String,
    minor_unit: i64,
    is_active: bool,
}

#[derive(Debug, Clone, Deserialize)]
struct LegacyExchangeRate {
    id: String,
    base_currency_code: String,
    quote_currency_code: String,
    rate: String,
    effective_date: String,
    source: String,
    created_at: String,
}

#[derive(Debug, Clone, Deserialize)]
struct LegacyAccount {
    id: String,
    name: String,
    account_type: String,
    currency_code: String,
    nature: String,
    description: Option<String>,
    is_spendable: bool,
    allows_negative_balance: bool,
    display_order: i64,
    opened_on: String,
    is_archived: bool,
    archived_at: Option<String>,
    archive_reason: Option<String>,
    created_at: String,
    updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
struct LegacyCategory {
    id: String,
    name: String,
    kind: String,
    parent_id: Option<String>,
    icon: Option<String>,
    color: Option<String>,
    is_system: bool,
    sort_order: i64,
    is_archived: bool,
    archived_at: Option<String>,
    created_at: String,
    updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
struct LegacyTag {
    id: String,
    name: String,
    color: Option<String>,
    is_system: bool,
    created_at: String,
    updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
struct LegacyLedgerAccount {
    id: String,
    kind: String,
    code: String,
    name: String,
    currency_code: String,
    is_system: bool,
    owner_type: Option<String>,
    owner_id: Option<String>,
    is_active: bool,
    created_at: String,
    updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
struct LegacyJournalEntry {
    id: String,
    entry_type: String,
    status: String,
    effective_date: String,
    posted_at: Option<String>,
    source_type: String,
    source_id: Option<String>,
    description: Option<String>,
    fx_snapshot: Value,
    reverses_entry_id: Option<String>,
    reversed_by_entry_id: Option<String>,
    ledger_seq: i64,
    created_at: String,
    updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
struct LegacyPosting {
    id: i64,
    journal_entry_id: String,
    ledger_account_id: String,
    currency_code: String,
    amount_minor: i64,
    memo: Option<String>,
    created_at: String,
}

#[derive(Debug, Clone, Deserialize)]
struct LegacyTransaction {
    id: String,
    account_id: String,
    currency_code: String,
    transaction_type: String,
    status: String,
    amount_minor: i64,
    occurred_on: String,
    title: String,
    description: Option<String>,
    notes: Option<String>,
    merchant: Option<String>,
    category_id: Option<String>,
    necessity: Option<String>,
    is_split: bool,
    version: i64,
    current_journal_entry_id: Option<String>,
    counterparty_transaction_id: Option<String>,
    is_archived: bool,
    archived_at: Option<String>,
    created_at: String,
    updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
struct LegacyTransactionSplit {
    id: String,
    transaction_id: String,
    category_id: String,
    amount_minor: i64,
    memo: Option<String>,
    created_at: String,
    updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
struct LegacyTransactionTag {
    transaction_id: String,
    tag_id: String,
}

#[derive(Debug, Clone, Deserialize)]
struct LegacyTransactionAudit {
    id: String,
    transaction_id: String,
    revision: i64,
    reason: String,
    changed_fields: Value,
    before: Value,
    after: Value,
    created_at: String,
}

#[derive(Debug, Clone, Deserialize)]
struct LegacyOpeningBalance {
    id: String,
    transaction_id: String,
    account_id: String,
    as_of: String,
    created_at: String,
}

#[derive(Debug, Clone, Deserialize)]
struct LegacyTransfer {
    id: String,
    transaction_id: String,
    source_account_id: String,
    destination_account_id: String,
    source_amount_minor: i64,
    destination_amount_minor: i64,
    rate: String,
    reference_rate: Option<String>,
    conversion_fee_minor: i64,
    conversion_fee_category_id: Option<String>,
    transfer_fee_minor: i64,
    transfer_fee_category_id: Option<String>,
    notes: Option<String>,
    created_at: String,
    updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
struct LegacyFinancialPeriod {
    id: String,
    name: String,
    kind: String,
    start_date: String,
    end_date: String,
    is_active: bool,
    created_at: String,
    updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
struct LegacyBudget {
    id: String,
    name: String,
    category_id: String,
    currency_code: String,
    period_type: String,
    custom_period_id: Option<String>,
    base_amount_minor: i64,
    rollover_enabled: bool,
    rollover_cap_minor: Option<i64>,
    is_flexible: bool,
    warn_at_percent: String,
    alert_at_percent: String,
    is_archived: bool,
    starts_on: String,
    ends_on: Option<String>,
    created_at: String,
    updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
struct LegacyBudgetPeriod {
    id: String,
    budget_id: String,
    period_start: String,
    period_end: String,
    base_amount_minor: i64,
    rollover_in_minor: i64,
    spent_minor: i64,
    rollover_out_minor: i64,
    status: String,
    ledger_seq: i64,
    computed_at: Option<String>,
    created_at: String,
    updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
struct LegacyBudgetRollover {
    id: String,
    budget_period_id: String,
    source_period_id: String,
    amount_minor: i64,
    computed_at: String,
}

#[derive(Debug, Clone, Deserialize)]
struct LegacySavingsGoal {
    id: String,
    name: String,
    target_amount_minor: i64,
    currency_code: String,
    target_date: Option<String>,
    linked_account_id: Option<String>,
    strategy: String,
    status: String,
    notes: Option<String>,
    is_archived: bool,
    created_at: String,
    updated_at: String,
    achieved_at: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
struct LegacySavingsContribution {
    id: String,
    goal_id: String,
    account_id: String,
    transfer_transaction_id: Option<String>,
    kind: String,
    amount_minor: i64,
    currency_code: String,
    occurred_on: String,
    note: Option<String>,
    created_at: String,
}

#[derive(Debug, Clone, Deserialize)]
struct LegacySavingsAllocation {
    id: String,
    goal_id: String,
    account_id: String,
    allocated_minor: i64,
    currency_code: String,
    created_at: String,
    updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
struct LegacyLiability {
    id: String,
    name: String,
    liability_type: String,
    currency_code: String,
    original_principal_minor: i64,
    interest_rate: Option<String>,
    interest_type: String,
    lender: Option<String>,
    due_day: Option<i64>,
    next_due_date: Option<String>,
    linked_account_id: Option<String>,
    ledger_account_id: String,
    status: String,
    is_archived: bool,
    notes: Option<String>,
    created_at: String,
    updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
struct LegacyDebtRepayment {
    id: String,
    liability_id: String,
    transaction_id: String,
    principal_minor: i64,
    interest_minor: i64,
    fee_minor: i64,
    currency_code: String,
    paid_on: String,
    note: Option<String>,
    created_at: String,
}

#[derive(Debug, Clone, Deserialize)]
struct LegacyDebtInterestRecord {
    id: String,
    liability_id: String,
    period_start: String,
    period_end: String,
    amount_minor: i64,
    rate_used: Option<String>,
    interest_type: String,
    posted_transaction_id: Option<String>,
    note: Option<String>,
    created_at: String,
}

#[derive(Debug, Clone, Deserialize)]
struct LegacyEmergencyFundConfig {
    id: String,
    target_months: i64,
    designated_account_id: Option<String>,
    designated_goal_id: Option<String>,
    monthly_expense_override_minor: Option<i64>,
    currency_code: String,
}

#[derive(Debug, Clone, Deserialize)]
struct LegacyNetWorthSnapshot {
    id: String,
    as_of_date: String,
    reporting_currency_code: String,
    assets_minor: i64,
    liabilities_minor: i64,
    net_worth_minor: i64,
    fx_effect_minor: i64,
    breakdown: Value,
    rate_policy: String,
    rate_set_hash: String,
    ledger_seq: i64,
    computed_at: String,
}

#[derive(Debug, Clone, Deserialize)]
struct LegacyRecurringObligation {
    id: String,
    name: String,
    kind: String,
    amount_minor: i64,
    currency_code: String,
    account_id: Option<String>,
    category_id: Option<String>,
    cadence: String,
    next_due_date: String,
    is_reserved: bool,
    auto_post: bool,
    is_active: bool,
    notes: Option<String>,
    created_at: String,
    updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
struct LegacyNotification {
    id: String,
    category: String,
    severity: String,
    title: String,
    body: String,
    data: Value,
    dedupe_key: String,
    read_at: Option<String>,
    created_at: String,
}

#[derive(Debug, Clone, Deserialize)]
struct LegacyNotificationPreference {
    id: String,
    category: String,
    in_app: bool,
    #[serde(default)]
    email: bool,
    threshold_percent: Option<String>,
    quiet_hours_start: Option<String>,
    quiet_hours_end: Option<String>,
    digest: String,
    locked: bool,
    updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
struct LegacyAccountBalanceChecksum {
    currency_code: String,
    balance_minor: i64,
}

#[derive(Debug, Clone, Deserialize)]
struct LegacySummaryChecksums {
    #[serde(default)]
    counts: HashMap<String, usize>,
    #[serde(default)]
    account_balances: HashMap<String, LegacyAccountBalanceChecksum>,
    #[serde(default)]
    account_balance_totals_by_currency: HashMap<String, i64>,
    #[serde(default)]
    completed_income_by_currency: HashMap<String, i64>,
    #[serde(default)]
    completed_expense_by_currency: HashMap<String, i64>,
    #[serde(default)]
    outstanding_liabilities_by_currency: HashMap<String, i64>,
}

#[derive(Debug, Clone, Serialize)]
pub struct LegacyWorkspacePreview {
    pub workspace_id: String,
    pub name: String,
    pub reporting_currency: String,
    pub timezone: String,
    pub ledger_seq: i64,
    pub counts: HashMap<String, usize>,
    pub account_balance_totals_by_currency: HashMap<String, i64>,
}

#[derive(Debug, Clone, Serialize)]
pub struct LegacyMigrationPreview {
    pub format: String,
    pub schema_version: i64,
    pub source_app_version: String,
    pub exported_at: String,
    pub workspaces: Vec<LegacyWorkspacePreview>,
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct AccountBalanceCheck {
    pub account_id: String,
    pub account_name: String,
    pub currency_code: String,
    pub expected_minor: i64,
    pub actual_minor: i64,
    pub matched: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct LegacyMigrationReport {
    pub workspace_id: String,
    pub workspace_name: String,
    pub reporting_currency: String,
    pub migrated_counts: HashMap<String, usize>,
    pub account_checks: Vec<AccountBalanceCheck>,
    pub ledger_balanced: bool,
    pub checked_entries: usize,
    pub foreign_keys_ok: bool,
    pub recovery_backup_path: Option<String>,
    pub warnings: Vec<String>,
}

struct StagingCleanup {
    base_path: PathBuf,
}

impl Drop for StagingCleanup {
    fn drop(&mut self) {
        let _ = fs::remove_file(&self.base_path);
        for suffix in ["-wal", "-shm"] {
            let mut s = self.base_path.as_os_str().to_os_string();
            s.push(suffix);
            let _ = fs::remove_file(PathBuf::from(s));
        }
    }
}

fn non_empty_opt(val: Option<&str>) -> Option<&str> {
    val.map(str::trim).filter(|s| !s.is_empty())
}

fn json_string_or(val: &Value, default_json: &str) -> AppResult<String> {
    if val.is_null() {
        Ok(default_json.to_string())
    } else {
        serde_json::to_string(val).map_err(|e| AppError::Validation {
            message: format!("Invalid JSON payload in legacy export: {e}"),
            field: None,
            details: None,
        })
    }
}

fn parse_legacy_envelope(file_path: &Path) -> AppResult<LegacyExportEnvelope> {
    if !file_path.exists() {
        return Err(AppError::NotFound(format!(
            "Legacy export file not found: {}",
            file_path.display()
        )));
    }

    let raw = fs::read_to_string(file_path)?;
    let envelope: LegacyExportEnvelope = serde_json::from_str(&raw).map_err(|e| {
        AppError::validation_field(
            "file_path",
            format!("Failed to parse legacy export JSON: {e}"),
        )
    })?;

    if envelope.format != LEGACY_FORMAT_V1 {
        return Err(AppError::validation_field(
            "format",
            format!(
                "Unsupported legacy export format '{}'; expected '{}'",
                envelope.format, LEGACY_FORMAT_V1
            ),
        ));
    }

    if envelope.schema_version != 1 {
        return Err(AppError::validation_field(
            "schema_version",
            format!(
                "Unsupported legacy export schema version {}; expected 1",
                envelope.schema_version
            ),
        ));
    }

    if envelope.workspaces.is_empty() {
        return Err(AppError::validation_field(
            "workspaces",
            "Legacy export contains no workspaces to migrate",
        ));
    }

    Ok(envelope)
}

pub fn preview_legacy_export(file_path: &Path) -> AppResult<LegacyMigrationPreview> {
    let envelope = parse_legacy_envelope(file_path)?;
    let mut warnings = Vec::new();
    if envelope.workspaces.len() > 1 {
        warnings.push(format!(
            "Export contains {} workspaces; select the single workspace to restore into this desktop vault.",
            envelope.workspaces.len()
        ));
    }

    let workspaces = envelope
        .workspaces
        .iter()
        .map(|bundle| {
            let mut counts = bundle.summary_checksums.counts.clone();
            counts
                .entry("accounts".to_string())
                .or_insert(bundle.accounts.len());
            counts
                .entry("transactions".to_string())
                .or_insert(bundle.transactions.len());
            counts
                .entry("journal_entries".to_string())
                .or_insert(bundle.journal_entries.len());
            counts
                .entry("budgets".to_string())
                .or_insert(bundle.budgets.len());
            counts
                .entry("savings_goals".to_string())
                .or_insert(bundle.savings_goals.len());
            counts
                .entry("liabilities".to_string())
                .or_insert(bundle.liabilities.len());

            LegacyWorkspacePreview {
                workspace_id: bundle.workspace.id.clone(),
                name: bundle.workspace.name.clone(),
                reporting_currency: bundle.workspace.reporting_currency_code.clone(),
                timezone: bundle.workspace.timezone.clone(),
                ledger_seq: bundle.workspace.ledger_seq,
                counts,
                account_balance_totals_by_currency: bundle
                    .summary_checksums
                    .account_balance_totals_by_currency
                    .clone(),
            }
        })
        .collect();

    Ok(LegacyMigrationPreview {
        format: envelope.format,
        schema_version: envelope.schema_version,
        source_app_version: envelope.source_app_version,
        exported_at: envelope.exported_at,
        workspaces,
        warnings,
    })
}

pub fn execute_legacy_migration(
    db: &DatabaseManager,
    file_path: &Path,
    workspace_id: Option<&str>,
) -> AppResult<LegacyMigrationReport> {
    let envelope = parse_legacy_envelope(file_path)?;

    let bundle = match workspace_id {
        Some(target_id) => envelope
            .workspaces
            .iter()
            .find(|w| w.workspace.id == target_id)
            .ok_or_else(|| {
                AppError::NotFound(format!(
                    "Workspace '{target_id}' was not found in legacy export"
                ))
            })?,
        None => &envelope.workspaces[0],
    };

    let stage_path = db
        .paths()
        .temp_dir
        .join(format!("migration_stage_{}.db", uuid::Uuid::new_v4()));
    let _cleanup = StagingCleanup {
        base_path: stage_path.clone(),
    };

    let mut staged = DatabaseManager::open_configured_connection(&stage_path, db.key_hex(), false)?;
    migrations::run_migrations(&mut staged)?;

    // Foreign keys must be disabled outside a transaction so circular/forward references
    // (journal_entry reversals, counterparty transfers, category hierarchy) can load cleanly,
    // followed by a strict PRAGMA foreign_key_check verification before swap.
    staged.execute_batch("PRAGMA foreign_keys = OFF;")?;

    let (active_currencies, backfill_warnings) = {
        let tx = staged.transaction()?;
        let currencies = populate_staged_database(&tx, bundle)?;
        let linked = backfill_legacy_debt_journal_links(&tx)?;
        tx.commit()?;
        let mut bw = Vec::new();
        if linked > 0 {
            bw.push(format!(
                "Linked {linked} legacy 0.1.0 debt transaction(s) to their corresponding posted journal entries."
            ));
        }
        (currencies, bw)
    };

    // Re-enable FK enforcement and ensure system ledger accounts exist for all active currencies
    // (some legacy exports only materialized a subset of equity/fx system ledger accounts).
    staged.execute_batch("PRAGMA foreign_keys = ON;")?;
    {
        let tx = staged.transaction()?;
        for code in active_currencies {
            ensure_system_ledger_accounts(&tx, &code)?;
        }
        tx.commit()?;
    }

    let mut verification = verify_staged_database(&staged, bundle)?;
    verification.warnings.extend(backfill_warnings);

    staged.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);")?;
    drop(staged);

    let recovery_path = db.replace_database_atomically(&stage_path, "pre_migration")?;

    let display_name = non_empty_opt(Some(bundle.profile.display_name.as_str()))
        .unwrap_or(bundle.workspace.name.as_str())
        .to_string();
    let reporting_currency = non_empty_opt(Some(bundle.workspace.reporting_currency_code.as_str()))
        .unwrap_or(bundle.profile.reporting_currency_code.as_str())
        .to_ascii_uppercase();

    Ok(LegacyMigrationReport {
        workspace_id: bundle.workspace.id.clone(),
        workspace_name: display_name,
        reporting_currency,
        migrated_counts: verification.migrated_counts,
        account_checks: verification.account_checks,
        ledger_balanced: true,
        checked_entries: verification.checked_entries,
        foreign_keys_ok: true,
        recovery_backup_path: recovery_path.map(|p| p.display().to_string()),
        warnings: verification.warnings,
    })
}

fn populate_staged_database(
    tx: &Transaction<'_>,
    bundle: &LegacyWorkspaceBundle,
) -> AppResult<Vec<String>> {
    let mut active_currencies: HashSet<String> = HashSet::new();

    for c in &bundle.currencies {
        let code = c.code.trim().to_ascii_uppercase();
        tx.execute(
            "INSERT INTO ref_currency (code, name, symbol, minor_unit, is_active)
             VALUES (?1, ?2, ?3, ?4, ?5)
             ON CONFLICT(code) DO UPDATE SET
                name = excluded.name,
                symbol = excluded.symbol,
                minor_unit = excluded.minor_unit,
                is_active = excluded.is_active;",
            params![
                code,
                c.name.trim(),
                c.symbol.trim(),
                c.minor_unit,
                i64::from(c.is_active),
            ],
        )?;
        if c.is_active {
            active_currencies.insert(code);
        }
    }

    let reporting_currency = non_empty_opt(Some(bundle.workspace.reporting_currency_code.as_str()))
        .unwrap_or(bundle.profile.reporting_currency_code.as_str())
        .to_ascii_uppercase();
    active_currencies.insert(reporting_currency.clone());

    let display_name = non_empty_opt(Some(bundle.profile.display_name.as_str()))
        .unwrap_or(bundle.workspace.name.as_str());
    let locale = non_empty_opt(Some(bundle.profile.locale.as_str())).unwrap_or("en-US");
    let timezone = non_empty_opt(Some(bundle.workspace.timezone.as_str()))
        .or_else(|| non_empty_opt(Some(bundle.profile.timezone.as_str())))
        .unwrap_or("UTC");
    let theme = match bundle.profile.theme.as_str() {
        "light" | "dark" | "system" => bundle.profile.theme.as_str(),
        _ => "dark",
    };
    let week_start = if (1..=7).contains(&bundle.workspace.week_start) {
        bundle.workspace.week_start
    } else if (1..=7).contains(&bundle.profile.week_start) {
        bundle.profile.week_start
    } else {
        1
    };

    tx.execute(
        "INSERT INTO workspace
            (id, name, display_name, reporting_currency_code, locale, timezone, theme, week_start, ledger_seq, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11);",
        params![
            bundle.workspace.id,
            bundle.workspace.name.trim(),
            display_name,
            reporting_currency,
            locale,
            timezone,
            theme,
            week_start,
            bundle.workspace.ledger_seq,
            bundle.workspace.created_at,
            bundle.workspace.updated_at,
        ],
    )?;

    if let Some(ref dl) = bundle.dashboard_layout {
        let widgets_json = json_string_or(&dl.widgets, "[]")?;
        tx.execute(
            "INSERT INTO dashboard_layout (id, widgets, version, updated_at)
             VALUES (?1, ?2, ?3, ?4);",
            params![
                uuid::Uuid::new_v4().to_string(),
                widgets_json,
                dl.version.max(1),
                dl.updated_at,
            ],
        )?;
    } else {
        let default_widgets = serde_json::json!([
            {"key": "total_balance", "title": "Account Balances", "enabled": true},
            {"key": "net_worth", "title": "Net Worth", "enabled": true},
            {"key": "safe_to_spend", "title": "Safe-to-Spend", "enabled": true},
            {"key": "daily_allowance", "title": "Daily Allowance", "enabled": true},
            {"key": "cash_flow", "title": "Cash Flow", "enabled": true},
            {"key": "budget_overview", "title": "Budget Health", "enabled": true},
            {"key": "savings_progress", "title": "Savings Goals", "enabled": true},
            {"key": "recent_transactions", "title": "Recent Transactions", "enabled": true},
            {"key": "spending_by_category", "title": "Category Spending", "enabled": true}
        ]);
        tx.execute(
            "INSERT INTO dashboard_layout (id, widgets, version, updated_at)
             VALUES (?1, ?2, 1, ?3);",
            params![
                uuid::Uuid::new_v4().to_string(),
                default_widgets.to_string(),
                bundle.workspace.updated_at,
            ],
        )?;
    }

    for r in &bundle.exchange_rates {
        let source = match r.source.as_str() {
            "manual" | "provider" | "transfer" => r.source.as_str(),
            _ => "manual",
        };
        tx.execute(
            "INSERT OR REPLACE INTO exchange_rate
                (id, base_code, quote_code, rate, effective_date, source, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7);",
            params![
                r.id,
                r.base_currency_code.trim().to_ascii_uppercase(),
                r.quote_currency_code.trim().to_ascii_uppercase(),
                r.rate.trim(),
                r.effective_date,
                source,
                r.created_at,
            ],
        )?;
    }

    for a in &bundle.accounts {
        let is_spendable = if a.account_type == "savings" {
            false
        } else {
            a.is_spendable
        };
        tx.execute(
            "INSERT INTO account
                (id, name, account_type, currency_code, nature, description,
                 is_spendable, allows_negative_balance, display_order, opened_on,
                 is_archived, archived_at, archive_reason, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15);",
            params![
                a.id,
                a.name.trim(),
                a.account_type,
                a.currency_code.trim().to_ascii_uppercase(),
                a.nature,
                non_empty_opt(a.description.as_deref()),
                i64::from(is_spendable),
                i64::from(a.allows_negative_balance),
                a.display_order,
                a.opened_on,
                i64::from(a.is_archived),
                non_empty_opt(a.archived_at.as_deref()),
                non_empty_opt(a.archive_reason.as_deref()),
                a.created_at,
                a.updated_at,
            ],
        )?;
    }

    for c in &bundle.categories {
        tx.execute(
            "INSERT INTO category
                (id, name, kind, parent_id, icon, color, is_system, sort_order,
                 is_archived, archived_at, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12);",
            params![
                c.id,
                c.name.trim(),
                c.kind,
                non_empty_opt(c.parent_id.as_deref()),
                non_empty_opt(c.icon.as_deref()),
                non_empty_opt(c.color.as_deref()),
                i64::from(c.is_system),
                c.sort_order,
                i64::from(c.is_archived),
                non_empty_opt(c.archived_at.as_deref()),
                c.created_at,
                c.updated_at,
            ],
        )?;
    }

    for t in &bundle.tags {
        tx.execute(
            "INSERT INTO tag (id, name, color, is_system, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6);",
            params![
                t.id,
                t.name.trim(),
                non_empty_opt(t.color.as_deref()),
                i64::from(t.is_system),
                t.created_at,
                t.updated_at,
            ],
        )?;
    }

    for la in &bundle.ledger_accounts {
        tx.execute(
            "INSERT INTO ledger_account
                (id, kind, code, name, currency_code, is_system, owner_type, owner_id,
                 is_active, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11);",
            params![
                la.id,
                la.kind,
                la.code,
                la.name.trim(),
                la.currency_code.trim().to_ascii_uppercase(),
                i64::from(la.is_system),
                non_empty_opt(la.owner_type.as_deref()),
                non_empty_opt(la.owner_id.as_deref()),
                i64::from(la.is_active),
                la.created_at,
                la.updated_at,
            ],
        )?;
    }

    for je in &bundle.journal_entries {
        let posted_at = if je.status == "posted" {
            Some(
                non_empty_opt(je.posted_at.as_deref())
                    .unwrap_or(je.created_at.as_str())
                    .to_string(),
            )
        } else {
            non_empty_opt(je.posted_at.as_deref()).map(ToString::to_string)
        };
        let fx_snapshot = json_string_or(&je.fx_snapshot, "{}")?;
        tx.execute(
            "INSERT INTO journal_entry
                (id, entry_type, status, effective_date, posted_at, source_type, source_id,
                 description, fx_snapshot, reverses_entry_id, reversed_by_entry_id, ledger_seq,
                 created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14);",
            params![
                je.id,
                je.entry_type,
                je.status,
                je.effective_date,
                posted_at,
                je.source_type,
                non_empty_opt(je.source_id.as_deref()),
                non_empty_opt(je.description.as_deref()),
                fx_snapshot,
                non_empty_opt(je.reverses_entry_id.as_deref()),
                non_empty_opt(je.reversed_by_entry_id.as_deref()),
                je.ledger_seq,
                je.created_at,
                je.updated_at,
            ],
        )?;
    }

    for p in &bundle.postings {
        tx.execute(
            "INSERT INTO posting
                (id, journal_entry_id, ledger_account_id, currency_code, amount_minor, memo, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7);",
            params![
                p.id,
                p.journal_entry_id,
                p.ledger_account_id,
                p.currency_code.trim().to_ascii_uppercase(),
                p.amount_minor,
                non_empty_opt(p.memo.as_deref()),
                p.created_at,
            ],
        )?;
    }

    for t in &bundle.transactions {
        tx.execute(
            "INSERT INTO txn_transaction
                (id, account_id, currency_code, transaction_type, status, amount_minor, occurred_on,
                 title, description, notes, merchant, category_id, necessity, is_split, version,
                 current_journal_entry_id, counterparty_transaction_id, is_archived, archived_at,
                 created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21);",
            params![
                t.id,
                t.account_id,
                t.currency_code.trim().to_ascii_uppercase(),
                t.transaction_type,
                t.status,
                t.amount_minor,
                t.occurred_on,
                t.title.trim(),
                non_empty_opt(t.description.as_deref()),
                non_empty_opt(t.notes.as_deref()),
                non_empty_opt(t.merchant.as_deref()),
                non_empty_opt(t.category_id.as_deref()),
                non_empty_opt(t.necessity.as_deref()),
                i64::from(t.is_split),
                t.version,
                non_empty_opt(t.current_journal_entry_id.as_deref()),
                non_empty_opt(t.counterparty_transaction_id.as_deref()),
                i64::from(t.is_archived),
                non_empty_opt(t.archived_at.as_deref()),
                t.created_at,
                t.updated_at,
            ],
        )?;
    }

    for s in &bundle.transaction_splits {
        tx.execute(
            "INSERT INTO txn_transaction_split
                (id, transaction_id, category_id, amount_minor, memo, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7);",
            params![
                s.id,
                s.transaction_id,
                s.category_id,
                s.amount_minor,
                non_empty_opt(s.memo.as_deref()),
                s.created_at,
                s.updated_at,
            ],
        )?;
    }

    for tt in &bundle.transaction_tags {
        tx.execute(
            "INSERT OR IGNORE INTO txn_transaction_tag (transaction_id, tag_id) VALUES (?1, ?2);",
            params![tt.transaction_id, tt.tag_id],
        )?;
    }

    for a in &bundle.transaction_audits {
        let changed = json_string_or(&a.changed_fields, "[]")?;
        let before = json_string_or(&a.before, "{}")?;
        let after = json_string_or(&a.after, "{}")?;
        tx.execute(
            "INSERT INTO txn_transaction_audit
                (id, transaction_id, revision, reason, changed_fields, before_json, after_json, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8);",
            params![
                a.id,
                a.transaction_id,
                a.revision,
                a.reason,
                changed,
                before,
                after,
                a.created_at,
            ],
        )?;
    }

    for ob in &bundle.opening_balances {
        tx.execute(
            "INSERT INTO opening_balance (id, transaction_id, account_id, as_of, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5);",
            params![
                ob.id,
                ob.transaction_id,
                ob.account_id,
                ob.as_of,
                ob.created_at
            ],
        )?;
    }

    for tr in &bundle.transfers {
        tx.execute(
            "INSERT INTO transfer
                (id, transaction_id, source_account_id, destination_account_id,
                 source_amount_minor, destination_amount_minor, rate, reference_rate,
                 conversion_fee_minor, conversion_fee_category_id,
                 transfer_fee_minor, transfer_fee_category_id, notes, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15);",
            params![
                tr.id,
                tr.transaction_id,
                tr.source_account_id,
                tr.destination_account_id,
                tr.source_amount_minor,
                tr.destination_amount_minor,
                tr.rate,
                non_empty_opt(tr.reference_rate.as_deref()),
                tr.conversion_fee_minor,
                non_empty_opt(tr.conversion_fee_category_id.as_deref()),
                tr.transfer_fee_minor,
                non_empty_opt(tr.transfer_fee_category_id.as_deref()),
                non_empty_opt(tr.notes.as_deref()),
                tr.created_at,
                tr.updated_at,
            ],
        )?;
    }

    for fp in &bundle.financial_periods {
        tx.execute(
            "INSERT INTO financial_period
                (id, name, kind, start_date, end_date, is_active, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8);",
            params![
                fp.id,
                fp.name.trim(),
                fp.kind,
                fp.start_date,
                fp.end_date,
                i64::from(fp.is_active),
                fp.created_at,
                fp.updated_at,
            ],
        )?;
    }

    for b in &bundle.budgets {
        tx.execute(
            "INSERT INTO budget
                (id, name, category_id, currency_code, period_type, custom_period_id,
                 base_amount_minor, rollover_enabled, rollover_cap_minor, is_flexible,
                 warn_at_percent, alert_at_percent, is_archived, starts_on, ends_on,
                 created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17);",
            params![
                b.id,
                b.name.trim(),
                b.category_id,
                b.currency_code.trim().to_ascii_uppercase(),
                b.period_type,
                non_empty_opt(b.custom_period_id.as_deref()),
                b.base_amount_minor,
                i64::from(b.rollover_enabled),
                b.rollover_cap_minor,
                i64::from(b.is_flexible),
                b.warn_at_percent,
                b.alert_at_percent,
                i64::from(b.is_archived),
                b.starts_on,
                non_empty_opt(b.ends_on.as_deref()),
                b.created_at,
                b.updated_at,
            ],
        )?;
    }

    for bp in &bundle.budget_periods {
        let computed_at = if bp.status == "closed" {
            Some(
                non_empty_opt(bp.computed_at.as_deref())
                    .unwrap_or(bp.updated_at.as_str())
                    .to_string(),
            )
        } else {
            non_empty_opt(bp.computed_at.as_deref()).map(ToString::to_string)
        };
        tx.execute(
            "INSERT INTO budget_period
                (id, budget_id, period_start, period_end, base_amount_minor, rollover_in_minor,
                 spent_minor, rollover_out_minor, status, ledger_seq, computed_at, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13);",
            params![
                bp.id,
                bp.budget_id,
                bp.period_start,
                bp.period_end,
                bp.base_amount_minor,
                bp.rollover_in_minor,
                bp.spent_minor,
                bp.rollover_out_minor,
                bp.status,
                bp.ledger_seq,
                computed_at,
                bp.created_at,
                bp.updated_at,
            ],
        )?;
    }

    for br in &bundle.budget_rollovers {
        tx.execute(
            "INSERT INTO budget_rollover
                (id, budget_period_id, source_period_id, amount_minor, computed_at)
             VALUES (?1, ?2, ?3, ?4, ?5);",
            params![
                br.id,
                br.budget_period_id,
                br.source_period_id,
                br.amount_minor,
                br.computed_at,
            ],
        )?;
    }

    for sg in &bundle.savings_goals {
        tx.execute(
            "INSERT INTO savings_goal
                (id, name, target_amount_minor, currency_code, target_date, linked_account_id,
                 strategy, status, notes, is_archived, achieved_at, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13);",
            params![
                sg.id,
                sg.name.trim(),
                sg.target_amount_minor,
                sg.currency_code.trim().to_ascii_uppercase(),
                non_empty_opt(sg.target_date.as_deref()),
                non_empty_opt(sg.linked_account_id.as_deref()),
                sg.strategy,
                sg.status,
                non_empty_opt(sg.notes.as_deref()),
                i64::from(sg.is_archived),
                non_empty_opt(sg.achieved_at.as_deref()),
                sg.created_at,
                sg.updated_at,
            ],
        )?;
    }

    for sc in &bundle.savings_contributions {
        tx.execute(
            "INSERT INTO savings_contribution
                (id, goal_id, account_id, transfer_transaction_id, kind, amount_minor,
                 currency_code, occurred_on, note, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10);",
            params![
                sc.id,
                sc.goal_id,
                sc.account_id,
                non_empty_opt(sc.transfer_transaction_id.as_deref()),
                sc.kind,
                sc.amount_minor,
                sc.currency_code.trim().to_ascii_uppercase(),
                sc.occurred_on,
                non_empty_opt(sc.note.as_deref()),
                sc.created_at,
            ],
        )?;
    }

    for sa in &bundle.savings_allocations {
        tx.execute(
            "INSERT INTO savings_allocation
                (id, goal_id, account_id, allocated_minor, currency_code, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7);",
            params![
                sa.id,
                sa.goal_id,
                sa.account_id,
                sa.allocated_minor,
                sa.currency_code.trim().to_ascii_uppercase(),
                sa.created_at,
                sa.updated_at,
            ],
        )?;
    }

    for liab in &bundle.liabilities {
        tx.execute(
            "INSERT INTO liability
                (id, name, liability_type, currency_code, original_principal_minor, interest_rate,
                 interest_type, lender, due_day, next_due_date, linked_account_id, ledger_account_id,
                 status, is_archived, notes, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17);",
            params![
                liab.id,
                liab.name.trim(),
                liab.liability_type,
                liab.currency_code.trim().to_ascii_uppercase(),
                liab.original_principal_minor,
                non_empty_opt(liab.interest_rate.as_deref()),
                liab.interest_type,
                non_empty_opt(liab.lender.as_deref()),
                liab.due_day,
                non_empty_opt(liab.next_due_date.as_deref()),
                non_empty_opt(liab.linked_account_id.as_deref()),
                liab.ledger_account_id,
                liab.status,
                i64::from(liab.is_archived),
                non_empty_opt(liab.notes.as_deref()),
                liab.created_at,
                liab.updated_at,
            ],
        )?;
    }

    for dr in &bundle.debt_repayments {
        tx.execute(
            "INSERT INTO debt_repayment
                (id, liability_id, transaction_id, principal_minor, interest_minor, fee_minor,
                 currency_code, paid_on, note, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10);",
            params![
                dr.id,
                dr.liability_id,
                dr.transaction_id,
                dr.principal_minor,
                dr.interest_minor,
                dr.fee_minor,
                dr.currency_code.trim().to_ascii_uppercase(),
                dr.paid_on,
                non_empty_opt(dr.note.as_deref()),
                dr.created_at,
            ],
        )?;
    }

    for di in &bundle.debt_interest_records {
        tx.execute(
            "INSERT INTO debt_interest_record
                (id, liability_id, period_start, period_end, amount_minor, rate_used,
                 interest_type, posted_transaction_id, note, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10);",
            params![
                di.id,
                di.liability_id,
                di.period_start,
                di.period_end,
                di.amount_minor,
                non_empty_opt(di.rate_used.as_deref()),
                di.interest_type,
                non_empty_opt(di.posted_transaction_id.as_deref()),
                non_empty_opt(di.note.as_deref()),
                di.created_at,
            ],
        )?;
    }

    if let Some(ref ef) = bundle.emergency_fund_config {
        tx.execute(
            "INSERT INTO emergency_fund_config
                (id, target_months, designated_account_id, designated_goal_id,
                 monthly_expense_override_minor, currency_code, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7);",
            params![
                ef.id,
                ef.target_months,
                non_empty_opt(ef.designated_account_id.as_deref()),
                non_empty_opt(ef.designated_goal_id.as_deref()),
                ef.monthly_expense_override_minor,
                ef.currency_code.trim().to_ascii_uppercase(),
                bundle.workspace.updated_at,
            ],
        )?;
    }

    for nw in &bundle.net_worth_snapshots {
        let breakdown = json_string_or(&nw.breakdown, "{}")?;
        tx.execute(
            "INSERT INTO net_worth_snapshot
                (id, as_of_date, reporting_currency_code, assets_minor, liabilities_minor,
                 net_worth_minor, fx_effect_minor, breakdown, rate_policy, rate_set_hash,
                 ledger_seq, computed_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12);",
            params![
                nw.id,
                nw.as_of_date,
                nw.reporting_currency_code.trim().to_ascii_uppercase(),
                nw.assets_minor,
                nw.liabilities_minor,
                nw.net_worth_minor,
                nw.fx_effect_minor,
                breakdown,
                nw.rate_policy,
                nw.rate_set_hash,
                nw.ledger_seq,
                nw.computed_at,
            ],
        )?;
    }

    for ro in &bundle.recurring_obligations {
        tx.execute(
            "INSERT INTO recurring_obligation
                (id, name, kind, amount_minor, currency_code, account_id, category_id,
                 cadence, next_due_date, is_reserved, auto_post, is_active, notes,
                 created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15);",
            params![
                ro.id,
                ro.name.trim(),
                ro.kind,
                ro.amount_minor,
                ro.currency_code.trim().to_ascii_uppercase(),
                non_empty_opt(ro.account_id.as_deref()),
                non_empty_opt(ro.category_id.as_deref()),
                ro.cadence,
                ro.next_due_date,
                i64::from(ro.is_reserved),
                i64::from(ro.auto_post),
                i64::from(ro.is_active),
                non_empty_opt(ro.notes.as_deref()),
                ro.created_at,
                ro.updated_at,
            ],
        )?;
    }

    for n in &bundle.notifications {
        let data = json_string_or(&n.data, "{}")?;
        tx.execute(
            "INSERT INTO notification
                (id, category, severity, title, body, data, dedupe_key, read_at, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9);",
            params![
                n.id,
                n.category,
                n.severity,
                n.title,
                n.body,
                data,
                n.dedupe_key,
                non_empty_opt(n.read_at.as_deref()),
                n.created_at,
            ],
        )?;
    }

    for np in &bundle.notification_preferences {
        let (in_app, locked) = if np.category == "security" {
            (true, true)
        } else {
            (np.in_app, np.locked)
        };
        tx.execute(
            "INSERT INTO notification_preference
                (id, category, in_app, desktop_push, threshold_percent,
                 quiet_hours_start, quiet_hours_end, digest, locked, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10);",
            params![
                np.id,
                np.category,
                i64::from(in_app),
                i64::from(np.email),
                non_empty_opt(np.threshold_percent.as_deref()),
                non_empty_opt(np.quiet_hours_start.as_deref()),
                non_empty_opt(np.quiet_hours_end.as_deref()),
                np.digest,
                i64::from(locked),
                np.updated_at,
            ],
        )?;
    }

    // Ensure all 6 desktop notification preference categories are populated.
    let now = Utc::now().to_rfc3339();
    for (cat, in_app, desktop_push, locked) in [
        ("security", 1, 1, 1),
        ("budget", 1, 1, 0),
        ("bill", 1, 1, 0),
        ("savings", 1, 1, 0),
        ("report", 1, 0, 0),
        ("system", 1, 0, 0),
    ] {
        tx.execute(
            "INSERT OR IGNORE INTO notification_preference
                (id, category, in_app, desktop_push, threshold_percent,
                 quiet_hours_start, quiet_hours_end, digest, locked, updated_at)
             VALUES (?1, ?2, ?3, ?4, NULL, NULL, NULL, 'immediate', ?5, ?6);",
            params![
                uuid::Uuid::new_v4().to_string(),
                cat,
                in_app,
                desktop_push,
                locked,
                now
            ],
        )?;
    }

    let mut codes: Vec<String> = active_currencies.into_iter().collect();
    codes.sort();
    Ok(codes)
}

/// XakuFinance 0.1.0 created debt repayment/disbursement transactions without populating
/// `current_journal_entry_id`. Match each unlinked completed debt transaction to its posted
/// journal entry by account ledger posting amount, date, and liability source ID.
fn backfill_legacy_debt_journal_links(tx: &Transaction<'_>) -> AppResult<usize> {
    let mut unlinked_stmt = tx.prepare(
        "SELECT t.id, t.account_id, t.transaction_type, t.amount_minor, t.occurred_on, dr.liability_id
         FROM txn_transaction t
         LEFT JOIN debt_repayment dr ON dr.transaction_id = t.id
         WHERE t.status = 'completed'
           AND t.is_archived = 0
           AND t.current_journal_entry_id IS NULL
           AND t.transaction_type IN ('debt_repayment', 'debt_disbursement')
         ORDER BY t.occurred_on ASC, t.created_at ASC, t.id ASC;",
    )?;
    let candidates = unlinked_stmt
        .query_map([], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
                r.get::<_, i64>(3)?,
                r.get::<_, String>(4)?,
                r.get::<_, Option<String>>(5)?,
            ))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    drop(unlinked_stmt);

    let mut linked = 0usize;
    for (tx_id, account_id, tx_type, amount_minor, occurred_on, liability_id) in candidates {
        let acc_la_id: Option<String> = tx
            .query_row(
                "SELECT id FROM ledger_account WHERE owner_type = 'account' AND owner_id = ?1;",
                params![account_id],
                |r| r.get(0),
            )
            .optional()?;
        let Some(acc_la_id) = acc_la_id else {
            continue;
        };

        let expected_posting_minor = if tx_type == "debt_repayment" {
            -amount_minor
        } else {
            amount_minor
        };

        let je_id: Option<String> = tx
            .query_row(
                "SELECT je.id
                 FROM journal_entry je
                 WHERE je.entry_type = ?1
                   AND je.status = 'posted'
                   AND je.effective_date = ?2
                   AND (?3 IS NULL OR je.source_id = ?3)
                   AND NOT EXISTS (
                       SELECT 1 FROM txn_transaction other
                       WHERE other.current_journal_entry_id = je.id
                   )
                   AND EXISTS (
                       SELECT 1 FROM posting p
                       WHERE p.journal_entry_id = je.id
                         AND p.ledger_account_id = ?4
                         AND p.amount_minor = ?5
                   )
                 ORDER BY je.ledger_seq ASC
                 LIMIT 1;",
                params![
                    tx_type,
                    occurred_on,
                    liability_id,
                    acc_la_id,
                    expected_posting_minor
                ],
                |r| r.get(0),
            )
            .optional()?;

        if let Some(je_id) = je_id {
            tx.execute(
                "UPDATE txn_transaction SET current_journal_entry_id = ?1 WHERE id = ?2;",
                params![je_id, tx_id],
            )?;
            linked += 1;
        }
    }

    Ok(linked)
}

struct StagedVerificationSummary {
    migrated_counts: HashMap<String, usize>,
    account_checks: Vec<AccountBalanceCheck>,
    checked_entries: usize,
    warnings: Vec<String>,
}

fn verify_staged_database(
    conn: &Connection,
    bundle: &LegacyWorkspaceBundle,
) -> AppResult<StagedVerificationSummary> {
    let mut warnings = Vec::new();

    // 1. Strict foreign_key_check verification.
    {
        let mut fk_stmt = conn.prepare("PRAGMA foreign_key_check;")?;
        let mut rows = fk_stmt.query([])?;
        if let Some(row) = rows.next()? {
            let table: String = row.get(0)?;
            let rowid: i64 = row.get(1)?;
            let parent: String = row.get(2)?;
            return Err(AppError::validation(format!(
                "Migrated data failed foreign_key_check on table '{table}' (rowid {rowid}, parent '{parent}')"
            )));
        }
    }

    // 2. SQLite integrity check.
    let quick: String = conn.query_row("PRAGMA quick_check;", [], |r| r.get(0))?;
    if quick != "ok" {
        return Err(AppError::Database(format!(
            "Migrated staging DB failed quick_check: {quick}"
        )));
    }

    // 3. Double-entry ledger reconciliation.
    let recon = reconcile_ledger(conn)?;
    if !recon.balanced {
        return Err(AppError::validation(format!(
            "Migrated ledger failed double-entry reconciliation: {}",
            recon.drift_details.join("; ")
        )));
    }

    // 4. Record count reconciliation against summary_checksums.counts.
    let actual_counts = collect_table_counts(conn)?;
    for (key, expected) in &bundle.summary_checksums.counts {
        if key == "ledger_accounts" {
            // System equity/FX ledger accounts are additionally provisioned for active currencies;
            // verify at least the legacy count is present.
            let actual = actual_counts.get(key).copied().unwrap_or(0);
            if actual < *expected {
                return Err(AppError::validation(format!(
                    "Count mismatch for '{key}': expected at least {expected}, migrated {actual}"
                )));
            }
            if actual > *expected {
                warnings.push(format!(
                    "Provisioned {} additional desktop system ledger account(s) for active currencies.",
                    actual - *expected
                ));
            }
            continue;
        }
        let actual = actual_counts.get(key).copied().unwrap_or(0);
        if actual != *expected {
            return Err(AppError::validation(format!(
                "Count mismatch for '{key}': expected {expected}, migrated {actual}"
            )));
        }
    }

    // 5. Per-account balance reconciliation.
    let mut account_checks = Vec::with_capacity(bundle.accounts.len());
    let mut actual_totals_by_currency: HashMap<String, i64> = HashMap::new();

    for acc in &bundle.accounts {
        let la_id: Option<String> = conn
            .query_row(
                "SELECT id FROM ledger_account WHERE owner_type = 'account' AND owner_id = ?1;",
                params![acc.id],
                |r| r.get(0),
            )
            .optional()?;
        let actual_minor = match la_id {
            Some(ref id) => postings_balance(conn, id, None)?,
            None => 0,
        };
        *actual_totals_by_currency
            .entry(acc.currency_code.clone())
            .or_insert(0) += actual_minor;

        let expected = bundle.summary_checksums.account_balances.get(&acc.id);
        let expected_minor = expected.map(|e| e.balance_minor).unwrap_or(actual_minor);
        let matched = expected
            .map(|e| e.currency_code == acc.currency_code && e.balance_minor == actual_minor)
            .unwrap_or(true);

        if !matched {
            return Err(AppError::validation(format!(
                "Balance drift for account '{}' ({}): expected {}, actual {}",
                acc.name, acc.id, expected_minor, actual_minor
            )));
        }

        account_checks.push(AccountBalanceCheck {
            account_id: acc.id.clone(),
            account_name: acc.name.clone(),
            currency_code: acc.currency_code.clone(),
            expected_minor,
            actual_minor,
            matched,
        });
    }

    // Also ensure every checksum entry missing from bundle.accounts is flagged cleanly.
    for (acc_id, bal) in &bundle.summary_checksums.account_balances {
        if !bundle.accounts.iter().any(|a| &a.id == acc_id) {
            return Err(AppError::validation(format!(
                "Checksum references missing account '{acc_id}' ({} {})",
                bal.balance_minor, bal.currency_code
            )));
        }
    }

    for (curr, expected_total) in &bundle.summary_checksums.account_balance_totals_by_currency {
        let actual_total = actual_totals_by_currency.get(curr).copied().unwrap_or(0);
        if actual_total != *expected_total {
            return Err(AppError::validation(format!(
                "Account balance currency total mismatch for {curr}: expected {expected_total}, actual {actual_total}"
            )));
        }
    }

    // 6. Income & Expense totals by currency.
    let actual_income = query_completed_tx_totals(conn, "income")?;
    for (curr, expected) in &bundle.summary_checksums.completed_income_by_currency {
        let actual = actual_income.get(curr).copied().unwrap_or(0);
        if actual != *expected {
            return Err(AppError::validation(format!(
                "Completed income mismatch for {curr}: expected {expected}, actual {actual}"
            )));
        }
    }

    let actual_expense = query_completed_tx_totals(conn, "expense")?;
    for (curr, expected) in &bundle.summary_checksums.completed_expense_by_currency {
        let actual = actual_expense.get(curr).copied().unwrap_or(0);
        if actual != *expected {
            return Err(AppError::validation(format!(
                "Completed expense mismatch for {curr}: expected {expected}, actual {actual}"
            )));
        }
    }

    // 7. Outstanding liabilities by currency.
    let actual_liabilities = query_outstanding_liabilities_by_currency(conn)?;
    for (curr, expected) in &bundle.summary_checksums.outstanding_liabilities_by_currency {
        let actual = actual_liabilities.get(curr).copied().unwrap_or(0);
        if actual != *expected {
            return Err(AppError::validation(format!(
                "Outstanding liabilities mismatch for {curr}: expected {expected}, actual {actual}"
            )));
        }
    }

    Ok(StagedVerificationSummary {
        migrated_counts: actual_counts,
        account_checks,
        checked_entries: recon.checked_entries,
        warnings,
    })
}

fn count_query(conn: &Connection, sql: &str) -> AppResult<usize> {
    let n: i64 = conn.query_row(sql, [], |r| r.get(0))?;
    Ok(usize::try_from(n).unwrap_or(0))
}

fn collect_table_counts(conn: &Connection) -> AppResult<HashMap<String, usize>> {
    let mut map = HashMap::new();
    let queries = [
        ("accounts", "SELECT COUNT(*) FROM account;"),
        ("categories", "SELECT COUNT(*) FROM category;"),
        ("tags", "SELECT COUNT(*) FROM tag;"),
        ("ledger_accounts", "SELECT COUNT(*) FROM ledger_account;"),
        ("journal_entries", "SELECT COUNT(*) FROM journal_entry;"),
        (
            "posted_or_reversed_journal_entries",
            "SELECT COUNT(*) FROM journal_entry WHERE status IN ('posted', 'reversed');",
        ),
        ("postings", "SELECT COUNT(*) FROM posting;"),
        ("transactions", "SELECT COUNT(*) FROM txn_transaction;"),
        (
            "archived_transactions",
            "SELECT COUNT(*) FROM txn_transaction WHERE is_archived = 1;",
        ),
        (
            "transaction_splits",
            "SELECT COUNT(*) FROM txn_transaction_split;",
        ),
        (
            "transaction_tags",
            "SELECT COUNT(*) FROM txn_transaction_tag;",
        ),
        (
            "transaction_audits",
            "SELECT COUNT(*) FROM txn_transaction_audit;",
        ),
        ("opening_balances", "SELECT COUNT(*) FROM opening_balance;"),
        ("transfers", "SELECT COUNT(*) FROM transfer;"),
        (
            "financial_periods",
            "SELECT COUNT(*) FROM financial_period;",
        ),
        ("budgets", "SELECT COUNT(*) FROM budget;"),
        ("budget_periods", "SELECT COUNT(*) FROM budget_period;"),
        ("budget_rollovers", "SELECT COUNT(*) FROM budget_rollover;"),
        ("savings_goals", "SELECT COUNT(*) FROM savings_goal;"),
        (
            "savings_contributions",
            "SELECT COUNT(*) FROM savings_contribution;",
        ),
        (
            "savings_allocations",
            "SELECT COUNT(*) FROM savings_allocation;",
        ),
        ("liabilities", "SELECT COUNT(*) FROM liability;"),
        ("debt_repayments", "SELECT COUNT(*) FROM debt_repayment;"),
        (
            "debt_interest_records",
            "SELECT COUNT(*) FROM debt_interest_record;",
        ),
        (
            "net_worth_snapshots",
            "SELECT COUNT(*) FROM net_worth_snapshot;",
        ),
        (
            "recurring_obligations",
            "SELECT COUNT(*) FROM recurring_obligation;",
        ),
        ("notifications", "SELECT COUNT(*) FROM notification;"),
    ];

    for (key, sql) in queries {
        map.insert(key.to_string(), count_query(conn, sql)?);
    }

    Ok(map)
}

fn query_completed_tx_totals(conn: &Connection, tx_type: &str) -> AppResult<HashMap<String, i64>> {
    let mut stmt = conn.prepare(
        "SELECT currency_code, COALESCE(SUM(amount_minor), 0)
         FROM txn_transaction
         WHERE transaction_type = ?1 AND status = 'completed' AND is_archived = 0
         GROUP BY currency_code;",
    )?;
    let rows = stmt
        .query_map(params![tx_type], |r| {
            Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows.into_iter().collect())
}

fn query_outstanding_liabilities_by_currency(conn: &Connection) -> AppResult<HashMap<String, i64>> {
    let mut stmt = conn.prepare(
        "SELECT currency_code, ledger_account_id
         FROM liability
         WHERE is_archived = 0;",
    )?;
    let rows = stmt
        .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))?
        .collect::<Result<Vec<_>, _>>()?;

    let mut totals: HashMap<String, i64> = HashMap::new();
    for (curr, la_id) in rows {
        let bal = postings_balance(conn, &la_id, None)?;
        let outstanding = (-bal).max(0);
        *totals.entry(curr).or_insert(0) += outstanding;
    }
    Ok(totals)
}
