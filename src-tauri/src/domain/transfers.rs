use chrono::{NaiveDate, Utc};
use rusqlite::{params, Connection, OptionalExtension};
use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};

use crate::domain::currency::get_currency_minor_unit;
use crate::domain::ledger::{
    get_or_create_account_ledger_account, get_or_create_category_ledger_account,
    get_system_ledger_account_id, post_entry, postings_balance, reverse_entry, EntrySpec,
    PostingSpec,
};
use crate::domain::money::{
    checked_add_minor, convert_money, format_money, parse_exchange_rate, parse_money,
};
use crate::errors::{AppError, AppResult};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TransferAccountBrief {
    pub id: String,
    pub name: String,
    pub currency: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TransferRecord {
    pub id: String,
    pub transaction_id: String,
    pub source_account: TransferAccountBrief,
    pub destination_account: TransferAccountBrief,
    pub source_amount_minor: i64,
    pub source_amount: String,
    pub destination_amount_minor: i64,
    pub destination_amount: String,
    pub rate: String,
    pub reference_rate: Option<String>,
    pub conversion_fee_minor: i64,
    pub conversion_fee: String,
    pub transfer_fee_minor: i64,
    pub transfer_fee: String,
    pub occurred_on: String,
    pub notes: Option<String>,
    pub is_archived: bool,
    pub archived_at: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateTransferInput {
    pub source_account_id: String,
    pub destination_account_id: String,
    pub source_amount: String,
    pub destination_amount: Option<String>,
    pub rate: Option<String>,
    pub reference_rate: Option<String>,
    pub transfer_fee: Option<String>,
    pub transfer_fee_category_id: Option<String>,
    pub conversion_fee_category_id: Option<String>,
    pub occurred_on: String,
    pub notes: Option<String>,
}

pub fn list_transfers(conn: &Connection, include_archived: bool) -> AppResult<Vec<TransferRecord>> {
    let mut stmt = conn.prepare(
        "SELECT
            tr.id, tr.transaction_id,
            sa.id, sa.name, sa.currency_code, sc.minor_unit,
            da.id, da.name, da.currency_code, dc.minor_unit,
            tr.source_amount_minor, tr.destination_amount_minor,
            tr.rate, tr.reference_rate,
            tr.conversion_fee_minor, tr.transfer_fee_minor,
            t.occurred_on, tr.notes, t.is_archived, t.archived_at, tr.created_at
         FROM transfer tr
         JOIN txn_transaction t ON t.id = tr.transaction_id
         JOIN account sa ON sa.id = tr.source_account_id
         JOIN ref_currency sc ON sc.code = sa.currency_code
         JOIN account da ON da.id = tr.destination_account_id
         JOIN ref_currency dc ON dc.code = da.currency_code
         WHERE (?1 = 1 OR t.is_archived = 0)
         ORDER BY t.occurred_on DESC, tr.created_at DESC;",
    )?;

    let rows = stmt
        .query_map(params![i64::from(include_archived)], |r| {
            let src_mu = u8::try_from(r.get::<_, i64>(5)?).unwrap_or(2);
            let dst_mu = u8::try_from(r.get::<_, i64>(9)?).unwrap_or(2);
            let src_amt: i64 = r.get(10)?;
            let dst_amt: i64 = r.get(11)?;
            let conv_fee: i64 = r.get(14)?;
            let xfer_fee: i64 = r.get(15)?;
            Ok(TransferRecord {
                id: r.get(0)?,
                transaction_id: r.get(1)?,
                source_account: TransferAccountBrief {
                    id: r.get(2)?,
                    name: r.get(3)?,
                    currency: r.get(4)?,
                },
                destination_account: TransferAccountBrief {
                    id: r.get(6)?,
                    name: r.get(7)?,
                    currency: r.get(8)?,
                },
                source_amount_minor: src_amt,
                source_amount: format_money(src_amt, src_mu),
                destination_amount_minor: dst_amt,
                destination_amount: format_money(dst_amt, dst_mu),
                rate: r.get(12)?,
                reference_rate: r.get(13)?,
                conversion_fee_minor: conv_fee,
                conversion_fee: format_money(conv_fee, dst_mu),
                transfer_fee_minor: xfer_fee,
                transfer_fee: format_money(xfer_fee, src_mu),
                occurred_on: r.get(16)?,
                notes: r.get(17)?,
                is_archived: r.get::<_, i64>(18)? != 0,
                archived_at: r.get(19)?,
                created_at: r.get(20)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    Ok(rows)
}

pub fn get_transfer(conn: &Connection, transfer_id: &str) -> AppResult<TransferRecord> {
    conn.query_row(
        "SELECT
            tr.id, tr.transaction_id,
            sa.id, sa.name, sa.currency_code, sc.minor_unit,
            da.id, da.name, da.currency_code, dc.minor_unit,
            tr.source_amount_minor, tr.destination_amount_minor,
            tr.rate, tr.reference_rate,
            tr.conversion_fee_minor, tr.transfer_fee_minor,
            t.occurred_on, tr.notes, t.is_archived, t.archived_at, tr.created_at
         FROM transfer tr
         JOIN txn_transaction t ON t.id = tr.transaction_id
         JOIN account sa ON sa.id = tr.source_account_id
         JOIN ref_currency sc ON sc.code = sa.currency_code
         JOIN account da ON da.id = tr.destination_account_id
         JOIN ref_currency dc ON dc.code = da.currency_code
         WHERE tr.id = ?1;",
        params![transfer_id],
        |r| {
            let src_mu = u8::try_from(r.get::<_, i64>(5)?).unwrap_or(2);
            let dst_mu = u8::try_from(r.get::<_, i64>(9)?).unwrap_or(2);
            let src_amt: i64 = r.get(10)?;
            let dst_amt: i64 = r.get(11)?;
            let conv_fee: i64 = r.get(14)?;
            let xfer_fee: i64 = r.get(15)?;
            Ok(TransferRecord {
                id: r.get(0)?,
                transaction_id: r.get(1)?,
                source_account: TransferAccountBrief {
                    id: r.get(2)?,
                    name: r.get(3)?,
                    currency: r.get(4)?,
                },
                destination_account: TransferAccountBrief {
                    id: r.get(6)?,
                    name: r.get(7)?,
                    currency: r.get(8)?,
                },
                source_amount_minor: src_amt,
                source_amount: format_money(src_amt, src_mu),
                destination_amount_minor: dst_amt,
                destination_amount: format_money(dst_amt, dst_mu),
                rate: r.get(12)?,
                reference_rate: r.get(13)?,
                conversion_fee_minor: conv_fee,
                conversion_fee: format_money(conv_fee, dst_mu),
                transfer_fee_minor: xfer_fee,
                transfer_fee: format_money(xfer_fee, src_mu),
                occurred_on: r.get(16)?,
                notes: r.get(17)?,
                is_archived: r.get::<_, i64>(18)? != 0,
                archived_at: r.get(19)?,
                created_at: r.get(20)?,
            })
        },
    )
    .optional()?
    .ok_or_else(|| AppError::NotFound(format!("Transfer {transfer_id} not found")))
}

fn resolve_expense_category(
    tx: &rusqlite::Transaction<'_>,
    provided_id: Option<&str>,
    fallback_name: &str,
) -> AppResult<(String, String)> {
    if let Some(id) = provided_id {
        let row: Option<(String, String, i64)> = tx
            .query_row(
                "SELECT name, kind, is_archived FROM category WHERE id = ?1;",
                params![id],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
            )
            .optional()?;
        let (name, kind, arch) =
            row.ok_or_else(|| AppError::NotFound(format!("Fee category {id} not found")))?;
        if arch != 0 || kind != "expense" {
            return Err(AppError::validation(
                "Transfer fee category must be an active expense category",
            ));
        }
        return Ok((id.to_string(), name));
    }

    if let Some((id, name)) = tx
        .query_row(
            "SELECT id, name FROM category WHERE kind = 'expense' AND lower(name) = lower(?1) LIMIT 1;",
            params![fallback_name],
            |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)),
        )
        .optional()?
    {
        return Ok((id, name));
    }

    let id = uuid::Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    tx.execute(
        "INSERT INTO category (id, name, kind, parent_id, icon, color, is_system, sort_order, is_archived, archived_at, created_at, updated_at)
         VALUES (?1, ?2, 'expense', NULL, 'coins', '#64748b', 1, 85, 0, NULL, ?3, ?3);",
        params![id, fallback_name, now],
    )?;
    Ok((id, fallback_name.to_string()))
}

/// Execute an atomic same-currency or cross-currency transfer between two accounts.
/// Fixes 0.1.0 Defect #13: enforces `allows_negative_balance`, handles currency-specific precision,
/// records explicit FX spread fees or FX gains, and links `source_id = transfer.id`.
pub fn create_transfer(
    conn: &mut Connection,
    input: CreateTransferInput,
) -> AppResult<TransferRecord> {
    if input.source_account_id == input.destination_account_id {
        return Err(AppError::validation(
            "Source and destination accounts must be different",
        ));
    }

    let occurred_on = NaiveDate::parse_from_str(input.occurred_on.trim(), "%Y-%m-%d")
        .map_err(|_| AppError::validation_field("occurred_on", "Expected YYYY-MM-DD date"))?;

    let tx = conn.transaction()?;

    let load_account = |id: &str| -> AppResult<(String, String, String, bool, bool)> {
        let row: Option<(String, String, String, i64, i64, i64)> = tx
            .query_row(
                "SELECT name, currency_code, nature, allows_negative_balance, is_archived, 0
                 FROM account WHERE id = ?1;",
                params![id],
                |r| {
                    Ok((
                        r.get(0)?,
                        r.get(1)?,
                        r.get(2)?,
                        r.get(3)?,
                        r.get(4)?,
                        r.get(5)?,
                    ))
                },
            )
            .optional()?;
        let (name, curr, nature, allows_neg, arch, _) =
            row.ok_or_else(|| AppError::NotFound(format!("Account {id} not found")))?;
        if arch != 0 {
            return Err(AppError::validation(format!(
                "Account '{name}' is archived and cannot participate in transfers"
            )));
        }
        Ok((name, curr, nature, allows_neg != 0, arch != 0))
    };

    let (src_name, src_curr, src_nature, src_allows_neg, _) =
        load_account(&input.source_account_id)?;
    let (dst_name, dst_curr, dst_nature, _, _) = load_account(&input.destination_account_id)?;

    let src_mu = get_currency_minor_unit(&tx, &src_curr)?;
    let dst_mu = get_currency_minor_unit(&tx, &dst_curr)?;

    let src_money = parse_money(&input.source_amount, &src_curr, src_mu)?;
    if src_money.amount_minor <= 0 {
        return Err(AppError::validation_field(
            "source_amount",
            "Transfer source amount must be positive",
        ));
    }
    let src_minor = src_money.amount_minor;

    let transfer_fee_minor = if let Some(ref fee_str) = input.transfer_fee {
        let t = fee_str.trim();
        if t.is_empty() {
            0
        } else {
            let f = parse_money(t, &src_curr, src_mu)?;
            if f.amount_minor < 0 {
                return Err(AppError::validation_field(
                    "transfer_fee",
                    "Transfer fee cannot be negative",
                ));
            }
            f.amount_minor
        }
    } else {
        0
    };

    let total_src_outflow = checked_add_minor(src_minor, transfer_fee_minor)?;

    let src_la = get_or_create_account_ledger_account(
        &tx,
        &input.source_account_id,
        &src_nature,
        &src_name,
        &src_curr,
    )?;
    let dst_la = get_or_create_account_ledger_account(
        &tx,
        &input.destination_account_id,
        &dst_nature,
        &dst_name,
        &dst_curr,
    )?;

    // Enforce sufficient funds when source account disallows negative balance.
    if !src_allows_neg {
        let current_bal = postings_balance(&tx, &src_la, None)?;
        if current_bal < total_src_outflow {
            return Err(AppError::validation(format!(
                "Insufficient funds in '{}': available {}, required {} {}",
                src_name,
                format_money(current_bal, src_mu),
                format_money(total_src_outflow, src_mu),
                src_curr
            )));
        }
    }

    let same_currency = src_curr == dst_curr;
    let rate_dec: Decimal;
    let dst_minor: i64;
    let mut ref_rate_dec: Option<Decimal> = None;
    let mut conversion_fee_minor: i64 = 0;
    let mut conversion_gain_minor: i64 = 0;

    if same_currency {
        rate_dec = Decimal::ONE;
        dst_minor = src_minor;
    } else {
        if let Some(ref dst_str) = input.destination_amount {
            let d = parse_money(dst_str, &dst_curr, dst_mu)?;
            if d.amount_minor <= 0 {
                return Err(AppError::validation_field(
                    "destination_amount",
                    "Destination amount must be positive",
                ));
            }
            dst_minor = d.amount_minor;
            if let Some(ref r_str) = input.rate {
                rate_dec = parse_exchange_rate(r_str)?;
            } else {
                let src_major =
                    Decimal::from(src_minor) / Decimal::from(10_i64.pow(u32::from(src_mu)));
                let dst_major =
                    Decimal::from(dst_minor) / Decimal::from(10_i64.pow(u32::from(dst_mu)));
                rate_dec = (dst_major / src_major).round_dp(10);
            }
        } else if let Some(ref r_str) = input.rate {
            rate_dec = parse_exchange_rate(r_str)?;
            dst_minor = convert_money(src_minor, src_mu, rate_dec, dst_mu)?;
            if dst_minor <= 0 {
                return Err(AppError::validation(
                    "Converted destination amount must be positive",
                ));
            }
        } else {
            return Err(AppError::validation(
                "Cross-currency transfers require either destination_amount or rate",
            ));
        }

        if let Some(ref rr_str) = input.reference_rate {
            if !rr_str.trim().is_empty() {
                let rr = parse_exchange_rate(rr_str)?;
                ref_rate_dec = Some(rr);
                let expected_dst_minor = convert_money(src_minor, src_mu, rr, dst_mu)?;
                if expected_dst_minor > dst_minor {
                    conversion_fee_minor = expected_dst_minor - dst_minor;
                } else if dst_minor > expected_dst_minor {
                    conversion_gain_minor = dst_minor - expected_dst_minor;
                }
            }
        }
    }

    let transfer_id = uuid::Uuid::new_v4().to_string();
    let tx_id = uuid::Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    let occurred_str = occurred_on.format("%Y-%m-%d").to_string();
    let title = format!("Transfer: {src_name} → {dst_name}");

    let mut postings = Vec::new();
    let mut fee_cat_id_opt: Option<String> = None;
    let mut conv_fee_cat_id_opt: Option<String> = None;

    if same_currency {
        postings.push(PostingSpec {
            ledger_account_id: src_la,
            currency_code: src_curr.clone(),
            amount_minor: -total_src_outflow,
            memo: Some(title.clone()),
        });
        postings.push(PostingSpec {
            ledger_account_id: dst_la,
            currency_code: dst_curr.clone(),
            amount_minor: dst_minor,
            memo: Some(title.clone()),
        });
        if transfer_fee_minor > 0 {
            let (cat_id, cat_name) = resolve_expense_category(
                &tx,
                input.transfer_fee_category_id.as_deref(),
                "Transfer Fees",
            )?;
            fee_cat_id_opt = Some(cat_id.clone());
            let fee_la = get_or_create_category_ledger_account(
                &tx, &cat_id, "expense", &cat_name, &src_curr,
            )?;
            postings.push(PostingSpec {
                ledger_account_id: fee_la,
                currency_code: src_curr.clone(),
                amount_minor: transfer_fee_minor,
                memo: Some("Transfer fee".to_string()),
            });
        }
    } else {
        let fx_clear_src = get_system_ledger_account_id(&tx, "fx_clearing", &src_curr)?;
        let fx_clear_dst = get_system_ledger_account_id(&tx, "fx_clearing", &dst_curr)?;

        // Source currency leg
        postings.push(PostingSpec {
            ledger_account_id: src_la,
            currency_code: src_curr.clone(),
            amount_minor: -total_src_outflow,
            memo: Some(title.clone()),
        });
        postings.push(PostingSpec {
            ledger_account_id: fx_clear_src,
            currency_code: src_curr.clone(),
            amount_minor: src_minor,
            memo: Some("FX clearing outflow".to_string()),
        });
        if transfer_fee_minor > 0 {
            let (cat_id, cat_name) = resolve_expense_category(
                &tx,
                input.transfer_fee_category_id.as_deref(),
                "Transfer Fees",
            )?;
            fee_cat_id_opt = Some(cat_id.clone());
            let fee_la = get_or_create_category_ledger_account(
                &tx, &cat_id, "expense", &cat_name, &src_curr,
            )?;
            postings.push(PostingSpec {
                ledger_account_id: fee_la,
                currency_code: src_curr.clone(),
                amount_minor: transfer_fee_minor,
                memo: Some("Transfer fee".to_string()),
            });
        }

        // Destination currency leg
        postings.push(PostingSpec {
            ledger_account_id: dst_la,
            currency_code: dst_curr.clone(),
            amount_minor: dst_minor,
            memo: Some(title.clone()),
        });
        if conversion_fee_minor > 0 {
            let (cat_id, cat_name) = resolve_expense_category(
                &tx,
                input.conversion_fee_category_id.as_deref(),
                "FX Conversion Fees",
            )?;
            conv_fee_cat_id_opt = Some(cat_id.clone());
            let conv_la = get_or_create_category_ledger_account(
                &tx, &cat_id, "expense", &cat_name, &dst_curr,
            )?;
            postings.push(PostingSpec {
                ledger_account_id: conv_la,
                currency_code: dst_curr.clone(),
                amount_minor: conversion_fee_minor,
                memo: Some("FX spread / conversion fee".to_string()),
            });
            postings.push(PostingSpec {
                ledger_account_id: fx_clear_dst,
                currency_code: dst_curr.clone(),
                amount_minor: -(dst_minor + conversion_fee_minor),
                memo: Some("FX clearing inflow".to_string()),
            });
        } else if conversion_gain_minor > 0 {
            let fx_gain_la = get_system_ledger_account_id(&tx, "fx_gain_loss", &dst_curr)?;
            postings.push(PostingSpec {
                ledger_account_id: fx_gain_la,
                currency_code: dst_curr.clone(),
                amount_minor: -conversion_gain_minor,
                memo: Some("FX conversion gain vs reference rate".to_string()),
            });
            postings.push(PostingSpec {
                ledger_account_id: fx_clear_dst,
                currency_code: dst_curr.clone(),
                amount_minor: -(dst_minor - conversion_gain_minor),
                memo: Some("FX clearing inflow".to_string()),
            });
        } else {
            postings.push(PostingSpec {
                ledger_account_id: fx_clear_dst,
                currency_code: dst_curr.clone(),
                amount_minor: -dst_minor,
                memo: Some("FX clearing inflow".to_string()),
            });
        }

        // Record transfer FX rate snapshot if not already present on that date.
        tx.execute(
            "INSERT OR IGNORE INTO exchange_rate (id, base_code, quote_code, rate, effective_date, source, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, 'transfer', ?6);",
            params![
                uuid::Uuid::new_v4().to_string(),
                src_curr,
                dst_curr,
                rate_dec.normalize().to_string(),
                occurred_str,
                now,
            ],
        )?;
    }

    let je = post_entry(
        &tx,
        EntrySpec {
            entry_type: "transfer".to_string(),
            status: "posted".to_string(),
            effective_date: occurred_on,
            source_type: "transfer".to_string(),
            source_id: Some(transfer_id.clone()),
            description: Some(title.clone()),
            fx_snapshot: serde_json::json!({
                "source_currency": src_curr,
                "destination_currency": dst_curr,
                "rate": rate_dec.normalize().to_string(),
                "reference_rate": ref_rate_dec.map(|r| r.normalize().to_string()),
                "conversion_fee_minor": conversion_fee_minor,
                "conversion_gain_minor": conversion_gain_minor,
            }),
            reverses_entry_id: None,
            postings,
        },
    )?;

    tx.execute(
        "INSERT INTO txn_transaction (
            id, account_id, currency_code, transaction_type, status, amount_minor,
            occurred_on, title, description, notes, merchant, category_id, necessity,
            is_split, version, current_journal_entry_id, counterparty_transaction_id,
            is_archived, archived_at, created_at, updated_at
         ) VALUES (?1, ?2, ?3, 'transfer', 'completed', ?4, ?5, ?6, NULL, ?7, NULL, NULL, NULL, 0, 1, ?8, NULL, 0, NULL, ?9, ?9);",
        params![
            tx_id,
            input.source_account_id,
            src_curr,
            src_minor,
            occurred_str,
            title,
            input.notes,
            je.id,
            now,
        ],
    )?;

    tx.execute(
        "INSERT INTO transfer (
            id, transaction_id, source_account_id, destination_account_id,
            source_amount_minor, destination_amount_minor, rate, reference_rate,
            conversion_fee_minor, conversion_fee_category_id,
            transfer_fee_minor, transfer_fee_category_id, notes, created_at, updated_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?14);",
        params![
            transfer_id,
            tx_id,
            input.source_account_id,
            input.destination_account_id,
            src_minor,
            dst_minor,
            rate_dec.normalize().to_string(),
            ref_rate_dec.map(|r| r.normalize().to_string()),
            conversion_fee_minor,
            conv_fee_cat_id_opt,
            transfer_fee_minor,
            fee_cat_id_opt,
            input.notes,
            now,
        ],
    )?;

    tx.execute(
        "INSERT INTO txn_transaction_audit (id, transaction_id, revision, reason, changed_fields, before_json, after_json, created_at)
         VALUES (?1, ?2, 1, 'Transfer executed', '[]', '{}', ?3, ?4);",
        params![
            uuid::Uuid::new_v4().to_string(),
            tx_id,
            serde_json::json!({
                "transfer_id": transfer_id,
                "source_account_id": input.source_account_id,
                "destination_account_id": input.destination_account_id,
                "source_amount_minor": src_minor,
                "destination_amount_minor": dst_minor,
            })
            .to_string(),
            now,
        ],
    )?;

    tx.commit()?;
    get_transfer(conn, &transfer_id)
}

/// Archive a transfer atomically by reversing its linked journal entry.
/// Fixes 0.1.0 Defect #13: resolves `transfer.id` -> `transaction_id` cleanly.
pub fn archive_transfer(
    conn: &mut Connection,
    transfer_id: &str,
    reason: &str,
) -> AppResult<TransferRecord> {
    let clean_reason = if reason.trim().is_empty() {
        "Transfer archived by user"
    } else {
        reason.trim()
    };

    let tx = conn.transaction()?;
    let row: Option<(String, Option<String>, i64)> = tx
        .query_row(
            "SELECT t.id, t.current_journal_entry_id, t.is_archived
             FROM transfer tr
             JOIN txn_transaction t ON t.id = tr.transaction_id
             WHERE tr.id = ?1;",
            params![transfer_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .optional()?;

    let (tx_id, je_id_opt, is_archived) =
        row.ok_or_else(|| AppError::NotFound(format!("Transfer {transfer_id} not found")))?;

    if is_archived == 0 {
        if let Some(ref je_id) = je_id_opt {
            reverse_entry(&tx, je_id, clean_reason)?;
        }
        let now = Utc::now().to_rfc3339();
        tx.execute(
            "UPDATE txn_transaction
             SET is_archived = 1, archived_at = ?1, current_journal_entry_id = NULL,
                 version = version + 1, updated_at = ?1
             WHERE id = ?2;",
            params![now, tx_id],
        )?;
        let next_rev: i64 = tx.query_row(
            "SELECT COALESCE(MAX(revision), 0) + 1 FROM txn_transaction_audit WHERE transaction_id = ?1;",
            params![tx_id],
            |r| r.get(0),
        )?;
        tx.execute(
            "INSERT INTO txn_transaction_audit (id, transaction_id, revision, reason, changed_fields, before_json, after_json, created_at)
             VALUES (?1, ?2, ?3, ?4, '[\"is_archived\"]', '{\"is_archived\":false}', '{\"is_archived\":true}', ?5);",
            params![
                uuid::Uuid::new_v4().to_string(),
                tx_id,
                next_rev,
                clean_reason,
                now,
            ],
        )?;
    }

    tx.commit()?;
    get_transfer(conn, transfer_id)
}
