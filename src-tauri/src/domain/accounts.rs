use chrono::{NaiveDate, Utc};
use rusqlite::{params, Connection, OptionalExtension, Transaction};
use serde::{Deserialize, Serialize};

use crate::domain::currency::get_currency_minor_unit;
use crate::domain::ledger::{
    get_or_create_account_ledger_account, get_system_ledger_account_id, post_entry, EntrySpec,
    PostingSpec,
};
use crate::domain::money::{format_money, parse_money};
use crate::errors::{AppError, AppResult};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AccountRecord {
    pub id: String,
    pub name: String,
    pub account_type: String,
    pub storage_group: String,
    pub custom_group_label: Option<String>,
    pub currency: String,
    pub nature: String,
    pub description: Option<String>,
    pub is_spendable: bool,
    pub allows_negative_balance: bool,
    pub display_order: i64,
    pub opened_on: String,
    pub is_archived: bool,
    pub archived_at: Option<String>,
    pub archive_reason: Option<String>,
    pub balance_minor: i64,
    pub balance: String,
    pub minor_unit: u8,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateAccountInput {
    pub name: String,
    pub account_type: String,
    pub storage_group: Option<String>,
    pub custom_group_label: Option<String>,
    pub currency: String,
    pub nature: Option<String>,
    pub description: Option<String>,
    pub is_spendable: Option<bool>,
    pub allows_negative_balance: Option<bool>,
    pub display_order: Option<i64>,
    pub opened_on: Option<String>,
    pub opening_balance: Option<String>,
    pub opening_balance_date: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateAccountInput {
    pub name: Option<String>,
    pub storage_group: Option<String>,
    pub custom_group_label: Option<Option<String>>,
    pub description: Option<String>,
    pub is_spendable: Option<bool>,
    pub allows_negative_balance: Option<bool>,
    pub display_order: Option<i64>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ArchiveAccountInput {
    pub reason: Option<String>,
    pub acknowledge_balance: Option<bool>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct SetOpeningBalanceInput {
    pub amount: String,
    pub as_of: String,
}

fn validate_account_type(account_type: &str) -> AppResult<()> {
    match account_type {
        "checking" | "savings" | "cash" | "ewallet" | "credit_card" | "investment" | "other" => {
            Ok(())
        }
        _ => Err(AppError::validation_field(
            "account_type",
            format!("Unsupported account type '{account_type}'"),
        )),
    }
}

fn validate_storage_group(storage_group: &str) -> AppResult<()> {
    match storage_group {
        "bank_phone" | "bank_card" | "cash_manual" | "other" => Ok(()),
        _ => Err(AppError::validation_field(
            "storage_group",
            format!("Unsupported storage group '{storage_group}'"),
        )),
    }
}

pub fn infer_storage_group(account_type: &str) -> &'static str {
    match account_type {
        "checking" | "savings" | "ewallet" => "bank_phone",
        "credit_card" => "bank_card",
        "cash" => "cash_manual",
        _ => "other",
    }
}

fn default_nature_for_type(account_type: &str) -> &'static str {
    if account_type == "credit_card" {
        "liability"
    } else {
        "asset"
    }
}

/// Batched account query deriving every balance strictly from ledger postings (zero N+1 queries).
pub fn list_accounts(conn: &Connection, include_archived: bool) -> AppResult<Vec<AccountRecord>> {
    let has_non_posted: bool = conn.query_row(
        "SELECT EXISTS(SELECT 1 FROM journal_entry WHERE status IN ('pending', 'cancelled'));",
        [],
        |r| r.get(0),
    )?;
    let sql = if !has_non_posted {
        "
        SELECT
            a.id, a.name, a.account_type, a.currency_code, a.nature, a.description,
            a.is_spendable, a.allows_negative_balance, a.display_order, a.opened_on,
            a.is_archived, a.archived_at, a.archive_reason, a.created_at, a.updated_at,
            c.minor_unit,
            COALESCE((
                SELECT SUM(p.amount_minor)
                FROM posting p
                WHERE p.ledger_account_id = la.id
            ), 0) AS raw_balance_minor,
            a.storage_group,
            a.custom_group_label
        FROM account a
        JOIN ref_currency c ON c.code = a.currency_code
        LEFT JOIN ledger_account la ON la.owner_type = 'account' AND la.owner_id = a.id
        WHERE (?1 = 1 OR a.is_archived = 0)
        ORDER BY a.display_order ASC, a.name ASC;"
    } else {
        "
        SELECT
            a.id, a.name, a.account_type, a.currency_code, a.nature, a.description,
            a.is_spendable, a.allows_negative_balance, a.display_order, a.opened_on,
            a.is_archived, a.archived_at, a.archive_reason, a.created_at, a.updated_at,
            c.minor_unit,
            COALESCE((
                SELECT SUM(p.amount_minor)
                FROM posting p
                JOIN journal_entry je ON je.id = p.journal_entry_id
                WHERE p.ledger_account_id = la.id
                  AND je.status IN ('posted', 'reversed')
            ), 0) AS raw_balance_minor,
            a.storage_group,
            a.custom_group_label
        FROM account a
        JOIN ref_currency c ON c.code = a.currency_code
        LEFT JOIN ledger_account la ON la.owner_type = 'account' AND la.owner_id = a.id
        WHERE (?1 = 1 OR a.is_archived = 0)
        ORDER BY a.display_order ASC, a.name ASC;"
    };

    let mut stmt = conn.prepare(sql)?;
    let rows = stmt
        .query_map(params![i64::from(include_archived)], |r| {
            let minor_unit = u8::try_from(r.get::<_, i64>(15)?).unwrap_or(2);
            let balance_minor: i64 = r.get(16)?;
            let account_type: String = r.get(2)?;
            let raw_group: Option<String> = r.get(17)?;
            let storage_group = raw_group
                .filter(|s| !s.trim().is_empty())
                .unwrap_or_else(|| infer_storage_group(&account_type).to_string());
            let custom_group_label: Option<String> = r
                .get::<_, Option<String>>(18)?
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty());
            Ok(AccountRecord {
                id: r.get(0)?,
                name: r.get(1)?,
                account_type,
                storage_group,
                custom_group_label,
                currency: r.get(3)?,
                nature: r.get(4)?,
                description: r.get(5)?,
                is_spendable: r.get::<_, i64>(6)? != 0,
                allows_negative_balance: r.get::<_, i64>(7)? != 0,
                display_order: r.get(8)?,
                opened_on: r.get(9)?,
                is_archived: r.get::<_, i64>(10)? != 0,
                archived_at: r.get(11)?,
                archive_reason: r.get(12)?,
                created_at: r.get(13)?,
                updated_at: r.get(14)?,
                balance_minor,
                balance: format_money(balance_minor, minor_unit),
                minor_unit,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    Ok(rows)
}

pub fn get_account(conn: &Connection, account_id: &str) -> AppResult<AccountRecord> {
    let has_non_posted: bool = conn.query_row(
        "SELECT EXISTS(SELECT 1 FROM journal_entry WHERE status IN ('pending', 'cancelled'));",
        [],
        |r| r.get(0),
    )?;
    let sql = if !has_non_posted {
        "
        SELECT
            a.id, a.name, a.account_type, a.currency_code, a.nature, a.description,
            a.is_spendable, a.allows_negative_balance, a.display_order, a.opened_on,
            a.is_archived, a.archived_at, a.archive_reason, a.created_at, a.updated_at,
            c.minor_unit,
            COALESCE((
                SELECT SUM(p.amount_minor)
                FROM posting p
                WHERE p.ledger_account_id = la.id
            ), 0) AS raw_balance_minor,
            a.storage_group,
            a.custom_group_label
        FROM account a
        JOIN ref_currency c ON c.code = a.currency_code
        LEFT JOIN ledger_account la ON la.owner_type = 'account' AND la.owner_id = a.id
        WHERE a.id = ?1;"
    } else {
        "
        SELECT
            a.id, a.name, a.account_type, a.currency_code, a.nature, a.description,
            a.is_spendable, a.allows_negative_balance, a.display_order, a.opened_on,
            a.is_archived, a.archived_at, a.archive_reason, a.created_at, a.updated_at,
            c.minor_unit,
            COALESCE((
                SELECT SUM(p.amount_minor)
                FROM posting p
                JOIN journal_entry je ON je.id = p.journal_entry_id
                WHERE p.ledger_account_id = la.id
                  AND je.status IN ('posted', 'reversed')
            ), 0) AS raw_balance_minor,
            a.storage_group,
            a.custom_group_label
        FROM account a
        JOIN ref_currency c ON c.code = a.currency_code
        LEFT JOIN ledger_account la ON la.owner_type = 'account' AND la.owner_id = a.id
        WHERE a.id = ?1;"
    };

    conn.query_row(sql, params![account_id], |r| {
        let minor_unit = u8::try_from(r.get::<_, i64>(15)?).unwrap_or(2);
        let balance_minor: i64 = r.get(16)?;
        let account_type: String = r.get(2)?;
        let raw_group: Option<String> = r.get(17)?;
        let storage_group = raw_group
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| infer_storage_group(&account_type).to_string());
        let custom_group_label: Option<String> = r
            .get::<_, Option<String>>(18)?
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());
        Ok(AccountRecord {
            id: r.get(0)?,
            name: r.get(1)?,
            account_type,
            storage_group,
            custom_group_label,
            currency: r.get(3)?,
            nature: r.get(4)?,
            description: r.get(5)?,
            is_spendable: r.get::<_, i64>(6)? != 0,
            allows_negative_balance: r.get::<_, i64>(7)? != 0,
            display_order: r.get(8)?,
            opened_on: r.get(9)?,
            is_archived: r.get::<_, i64>(10)? != 0,
            archived_at: r.get(11)?,
            archive_reason: r.get(12)?,
            created_at: r.get(13)?,
            updated_at: r.get(14)?,
            balance_minor,
            balance: format_money(balance_minor, minor_unit),
            minor_unit,
        })
    })
    .optional()?
    .ok_or_else(|| AppError::NotFound(format!("Account {account_id} not found")))
}

pub fn create_account(
    conn: &mut Connection,
    input: CreateAccountInput,
) -> AppResult<AccountRecord> {
    let name = input.name.trim();
    if name.is_empty() {
        return Err(AppError::validation_field(
            "name",
            "Account name cannot be empty",
        ));
    }
    validate_account_type(&input.account_type)?;
    let storage_group = input
        .storage_group
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string())
        .unwrap_or_else(|| infer_storage_group(&input.account_type).to_string());
    validate_storage_group(&storage_group)?;
    let currency = input.currency.trim().to_ascii_uppercase();
    let minor_unit = get_currency_minor_unit(conn, &currency)?;

    let nature = input
        .nature
        .clone()
        .unwrap_or_else(|| default_nature_for_type(&input.account_type).to_string());
    if !matches!(nature.as_str(), "asset" | "liability") {
        return Err(AppError::validation_field(
            "nature",
            "Account nature must be 'asset' or 'liability'",
        ));
    }
    if input.account_type == "credit_card" && nature != "liability" {
        return Err(AppError::validation_field(
            "nature",
            "Credit card accounts must have nature 'liability'",
        ));
    }

    let is_spendable = if input.account_type == "savings" {
        if input.is_spendable == Some(true) {
            return Err(AppError::validation_field(
                "is_spendable",
                "Savings accounts cannot be marked spendable",
            ));
        }
        false
    } else {
        input.is_spendable.unwrap_or(matches!(
            input.account_type.as_str(),
            "checking" | "cash" | "ewallet"
        ))
    };

    let allows_negative = input
        .allows_negative_balance
        .unwrap_or(nature == "liability");

    let today = Utc::now().date_naive();
    let opened_on = if let Some(ref s) = input.opened_on {
        NaiveDate::parse_from_str(s.trim(), "%Y-%m-%d").map_err(|_| {
            AppError::validation_field("opened_on", "Invalid opened_on date; expected YYYY-MM-DD")
        })?
    } else {
        today
    };

    let opening_parsed = if let Some(ref ob_str) = input.opening_balance {
        let trimmed = ob_str.trim();
        if trimmed.is_empty() {
            None
        } else {
            let m = parse_money(trimmed, &currency, minor_unit)?;
            if m.amount_minor != 0 {
                let ob_date = if let Some(ref ds) = input.opening_balance_date {
                    NaiveDate::parse_from_str(ds.trim(), "%Y-%m-%d").map_err(|_| {
                        AppError::validation_field(
                            "opening_balance_date",
                            "Invalid opening_balance_date; expected YYYY-MM-DD",
                        )
                    })?
                } else {
                    opened_on
                };
                Some((m.amount_minor, ob_date))
            } else {
                None
            }
        }
    } else {
        None
    };

    let account_id = uuid::Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    let opened_on_str = opened_on.format("%Y-%m-%d").to_string();
    let display_order = input.display_order.unwrap_or(0);

    let tx = conn.transaction()?;

    let dup_name: bool = tx.query_row(
        "SELECT EXISTS(SELECT 1 FROM account WHERE lower(name) = lower(?1) AND is_archived = 0);",
        params![name],
        |r| r.get(0),
    )?;
    if dup_name {
        return Err(AppError::Conflict(format!(
            "An active account named '{name}' already exists"
        )));
    }

    let custom_group_label = input
        .custom_group_label
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string());

    tx.execute(
        "INSERT INTO account (
            id, name, account_type, storage_group, custom_group_label, currency_code, nature, description,
            is_spendable, allows_negative_balance, display_order, opened_on,
            is_archived, archived_at, archive_reason, created_at, updated_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, 0, NULL, NULL, ?13, ?13);",
        params![
            account_id,
            name,
            input.account_type,
            storage_group,
            custom_group_label,
            currency,
            nature,
            input.description,
            i64::from(is_spendable),
            i64::from(allows_negative),
            display_order,
            opened_on_str,
            now,
        ],
    )?;

    let ledger_acc_id =
        get_or_create_account_ledger_account(&tx, &account_id, &nature, name, &currency)?;

    if let Some((amount_minor, as_of)) = opening_parsed {
        apply_opening_balance_in_tx(
            &tx,
            &account_id,
            &ledger_acc_id,
            &nature,
            &currency,
            amount_minor,
            as_of,
        )?;
    }

    tx.commit()?;
    get_account(conn, &account_id)
}

pub fn update_account(
    conn: &mut Connection,
    account_id: &str,
    input: UpdateAccountInput,
) -> AppResult<AccountRecord> {
    let existing = get_account(conn, account_id)?;
    let new_name = input
        .name
        .as_deref()
        .map(str::trim)
        .unwrap_or(&existing.name)
        .to_string();
    if new_name.is_empty() {
        return Err(AppError::validation_field(
            "name",
            "Account name cannot be empty",
        ));
    }

    let new_spendable = input.is_spendable.unwrap_or(existing.is_spendable);
    if existing.account_type == "savings" && new_spendable {
        return Err(AppError::validation_field(
            "is_spendable",
            "Savings accounts cannot be marked spendable",
        ));
    }

    let new_neg = input
        .allows_negative_balance
        .unwrap_or(existing.allows_negative_balance);
    let new_order = input.display_order.unwrap_or(existing.display_order);
    let new_group = match input.storage_group {
        Some(ref g) => {
            let trimmed = g.trim();
            validate_storage_group(trimmed)?;
            trimmed.to_string()
        }
        None => existing.storage_group.clone(),
    };
    let new_custom_group_label = match input.custom_group_label {
        Some(Some(s)) => {
            let trimmed = s.trim();
            if trimmed.is_empty() {
                None
            } else {
                Some(trimmed.to_string())
            }
        }
        Some(None) => None,
        None => existing.custom_group_label.clone(),
    };
    let new_desc = match input.description {
        Some(d) => Some(d),
        None => existing.description,
    };
    let now = Utc::now().to_rfc3339();

    let tx = conn.transaction()?;
    if !existing.is_archived && !new_name.eq_ignore_ascii_case(&existing.name) {
        let dup: bool = tx.query_row(
            "SELECT EXISTS(SELECT 1 FROM account WHERE lower(name) = lower(?1) AND is_archived = 0 AND id <> ?2);",
            params![new_name, account_id],
            |r| r.get(0),
        )?;
        if dup {
            return Err(AppError::Conflict(format!(
                "An active account named '{new_name}' already exists"
            )));
        }
    }

    tx.execute(
        "UPDATE account
         SET name = ?1, storage_group = ?2, custom_group_label = ?3, description = ?4, is_spendable = ?5,
             allows_negative_balance = ?6, display_order = ?7, updated_at = ?8
         WHERE id = ?9;",
        params![
            new_name,
            new_group,
            new_custom_group_label,
            new_desc,
            i64::from(new_spendable),
            i64::from(new_neg),
            new_order,
            now,
            account_id
        ],
    )?;
    tx.execute(
        "UPDATE ledger_account SET name = ?1, updated_at = ?2 WHERE owner_type = 'account' AND owner_id = ?3;",
        params![new_name, now, account_id],
    )?;
    tx.commit()?;

    get_account(conn, account_id)
}

pub fn archive_account(
    conn: &mut Connection,
    account_id: &str,
    input: ArchiveAccountInput,
) -> AppResult<AccountRecord> {
    let acc = get_account(conn, account_id)?;
    if acc.is_archived {
        return Ok(acc);
    }
    if acc.balance_minor != 0 && input.acknowledge_balance != Some(true) {
        return Err(AppError::validation(format!(
            "Account '{}' has a non-zero balance ({} {}); confirm acknowledge_balance to archive",
            acc.name, acc.balance, acc.currency
        )));
    }
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE account
         SET is_archived = 1, archived_at = ?1, archive_reason = ?2, updated_at = ?1
         WHERE id = ?3;",
        params![now, input.reason, account_id],
    )?;
    get_account(conn, account_id)
}

pub fn restore_account(conn: &mut Connection, account_id: &str) -> AppResult<AccountRecord> {
    let acc = get_account(conn, account_id)?;
    if !acc.is_archived {
        return Ok(acc);
    }
    let dup: bool = conn.query_row(
        "SELECT EXISTS(SELECT 1 FROM account WHERE lower(name) = lower(?1) AND is_archived = 0 AND id <> ?2);",
        params![acc.name, account_id],
        |r| r.get(0),
    )?;
    if dup {
        return Err(AppError::Conflict(format!(
            "Cannot restore '{}': another active account already uses this name",
            acc.name
        )));
    }
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE account
         SET is_archived = 0, archived_at = NULL, archive_reason = NULL, updated_at = ?1
         WHERE id = ?2;",
        params![now, account_id],
    )?;
    get_account(conn, account_id)
}

pub fn set_opening_balance(
    conn: &mut Connection,
    account_id: &str,
    input: SetOpeningBalanceInput,
) -> AppResult<AccountRecord> {
    let acc = get_account(conn, account_id)?;
    if acc.is_archived {
        return Err(AppError::validation(
            "Cannot set opening balance on an archived account",
        ));
    }
    let parsed = parse_money(&input.amount, &acc.currency, acc.minor_unit)?;
    if parsed.amount_minor == 0 {
        return Err(AppError::validation_field(
            "amount",
            "Opening balance amount must be non-zero",
        ));
    }
    let as_of = NaiveDate::parse_from_str(input.as_of.trim(), "%Y-%m-%d").map_err(|_| {
        AppError::validation_field("as_of", "Invalid opening balance date; expected YYYY-MM-DD")
    })?;

    let tx = conn.transaction()?;
    let ledger_acc_id =
        get_or_create_account_ledger_account(&tx, &acc.id, &acc.nature, &acc.name, &acc.currency)?;
    apply_opening_balance_in_tx(
        &tx,
        &acc.id,
        &ledger_acc_id,
        &acc.nature,
        &acc.currency,
        parsed.amount_minor,
        as_of,
    )?;
    tx.commit()?;

    get_account(conn, account_id)
}

/// Record a single opening balance entry for an account.
/// Fixes 0.1.0 Defect #9: liability accounts (e.g., credit cards) credit (`-`) the liability account
/// when given a positive opening balance owed, so outstanding liabilities reconcile accurately.
fn apply_opening_balance_in_tx(
    tx: &Transaction<'_>,
    account_id: &str,
    account_ledger_id: &str,
    nature: &str,
    currency: &str,
    amount_minor: i64,
    as_of: NaiveDate,
) -> AppResult<()> {
    let already_exists: bool = tx.query_row(
        "SELECT EXISTS(SELECT 1 FROM opening_balance WHERE account_id = ?1);",
        params![account_id],
        |r| r.get(0),
    )?;
    if already_exists {
        return Err(AppError::Conflict(
            "This account already has an opening balance recorded".to_string(),
        ));
    }

    if amount_minor == 0 {
        return Err(AppError::validation("Opening balance cannot be zero"));
    }

    let eq_id = get_system_ledger_account_id(tx, "equity:opening_balance", currency)?;

    // Debit-positive (+), Credit-negative (-):
    // - Asset positive opening balance -> Account +amt, Equity -amt
    // - Liability positive opening balance owed -> Account -amt, Equity +amt
    let account_delta = if nature == "liability" {
        amount_minor
            .checked_neg()
            .ok_or_else(|| AppError::validation("Opening balance integer overflow"))?
    } else {
        amount_minor
    };
    let equity_delta = account_delta
        .checked_neg()
        .ok_or_else(|| AppError::validation("Opening balance equity overflow"))?;

    let tx_id = uuid::Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    let as_of_str = as_of.format("%Y-%m-%d").to_string();
    let stored_tx_amount = amount_minor.abs();

    let je = post_entry(
        tx,
        EntrySpec {
            entry_type: "opening_balance".to_string(),
            status: "posted".to_string(),
            effective_date: as_of,
            source_type: "opening_balance".to_string(),
            source_id: Some(tx_id.clone()),
            description: Some("Opening Balance".to_string()),
            fx_snapshot: serde_json::json!({}),
            reverses_entry_id: None,
            postings: vec![
                PostingSpec {
                    ledger_account_id: account_ledger_id.to_string(),
                    currency_code: currency.to_string(),
                    amount_minor: account_delta,
                    memo: Some("Opening balance".to_string()),
                },
                PostingSpec {
                    ledger_account_id: eq_id,
                    currency_code: currency.to_string(),
                    amount_minor: equity_delta,
                    memo: Some("Opening balance equity".to_string()),
                },
            ],
        },
    )?;

    tx.execute(
        "INSERT INTO txn_transaction (
            id, account_id, currency_code, transaction_type, status, amount_minor,
            occurred_on, title, description, notes, merchant, category_id, necessity,
            is_split, version, current_journal_entry_id, counterparty_transaction_id,
            is_archived, archived_at, created_at, updated_at
         ) VALUES (?1, ?2, ?3, 'opening_balance', 'completed', ?4, ?5, 'Opening Balance', NULL, NULL, NULL, NULL, NULL, 0, 1, ?6, NULL, 0, NULL, ?7, ?7);",
        params![tx_id, account_id, currency, stored_tx_amount, as_of_str, je.id, now],
    )?;

    tx.execute(
        "INSERT INTO opening_balance (id, transaction_id, account_id, as_of, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5);",
        params![
            uuid::Uuid::new_v4().to_string(),
            tx_id,
            account_id,
            as_of_str,
            now
        ],
    )?;

    tx.execute(
        "INSERT INTO txn_transaction_audit (id, transaction_id, revision, reason, changed_fields, before_json, after_json, created_at)
         VALUES (?1, ?2, 1, 'Opening balance recorded', '[\"amount\",\"occurred_on\"]', '{}', ?3, ?4);",
        params![
            uuid::Uuid::new_v4().to_string(),
            tx_id,
            serde_json::json!({
                "amount_minor": stored_tx_amount,
                "account_delta_minor": account_delta,
                "as_of": as_of_str,
            })
            .to_string(),
            now
        ],
    )?;

    Ok(())
}
