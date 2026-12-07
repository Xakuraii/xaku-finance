use std::str::FromStr;

use chrono::{NaiveDate, Utc};
use rusqlite::{params, Connection, OptionalExtension};
use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};

use crate::domain::ledger::ensure_system_ledger_accounts;
use crate::domain::money::parse_exchange_rate;
use crate::errors::{AppError, AppResult};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CurrencyInfo {
    pub code: String,
    pub name: String,
    pub symbol: String,
    pub minor_unit: u8,
    pub is_active: bool,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpsertCurrencyInput {
    pub code: String,
    pub name: String,
    pub symbol: String,
    pub minor_unit: u8,
    pub is_active: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExchangeRateRecord {
    pub id: String,
    pub base_currency: String,
    pub quote_currency: String,
    pub rate: String,
    pub effective_date: String,
    pub source: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpsertExchangeRateInput {
    pub base_currency: String,
    pub quote_currency: String,
    pub rate: String,
    pub effective_date: String,
    pub source: Option<String>,
}

pub fn list_currencies(conn: &Connection, include_inactive: bool) -> AppResult<Vec<CurrencyInfo>> {
    let sql = if include_inactive {
        "SELECT code, name, symbol, minor_unit, is_active FROM ref_currency ORDER BY code ASC;"
    } else {
        "SELECT code, name, symbol, minor_unit, is_active FROM ref_currency WHERE is_active = 1 ORDER BY code ASC;"
    };
    let mut stmt = conn.prepare(sql)?;
    let rows = stmt
        .query_map([], |r| {
            Ok(CurrencyInfo {
                code: r.get(0)?,
                name: r.get(1)?,
                symbol: r.get(2)?,
                minor_unit: u8::try_from(r.get::<_, i64>(3)?).unwrap_or(2),
                is_active: r.get::<_, i64>(4)? != 0,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

pub fn get_currency_minor_unit(conn: &Connection, code: &str) -> AppResult<u8> {
    let minor: Option<i64> = conn
        .query_row(
            "SELECT minor_unit FROM ref_currency WHERE code = ?1;",
            params![code],
            |r| r.get(0),
        )
        .optional()?;
    let val = minor.ok_or_else(|| AppError::NotFound(format!("Currency '{code}' not found")))?;
    u8::try_from(val).map_err(|_| AppError::Database(format!("Invalid minor_unit for {code}")))
}

pub fn upsert_currency(
    conn: &mut Connection,
    input: UpsertCurrencyInput,
) -> AppResult<CurrencyInfo> {
    let code = input.code.trim().to_ascii_uppercase();
    if code.len() != 3 || !code.chars().all(|c| c.is_ascii_uppercase()) {
        return Err(AppError::validation_field(
            "code",
            "Currency code must be 3 uppercase ASCII letters (ISO-4217)",
        ));
    }
    let name = input.name.trim();
    if name.is_empty() {
        return Err(AppError::validation_field(
            "name",
            "Currency name cannot be empty",
        ));
    }
    let symbol = input.symbol.trim();
    if symbol.is_empty() {
        return Err(AppError::validation_field(
            "symbol",
            "Currency symbol cannot be empty",
        ));
    }
    if input.minor_unit > 4 {
        return Err(AppError::validation_field(
            "minor_unit",
            "minor_unit must be between 0 and 4",
        ));
    }
    let is_active = input.is_active.unwrap_or(true);

    let tx = conn.transaction()?;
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
            name,
            symbol,
            i64::from(input.minor_unit),
            i64::from(is_active)
        ],
    )?;

    if is_active {
        ensure_system_ledger_accounts(&tx, &code)?;
    }
    tx.commit()?;

    Ok(CurrencyInfo {
        code,
        name: name.to_string(),
        symbol: symbol.to_string(),
        minor_unit: input.minor_unit,
        is_active,
    })
}

pub fn list_exchange_rates(
    conn: &Connection,
    base_currency: Option<&str>,
    quote_currency: Option<&str>,
) -> AppResult<Vec<ExchangeRateRecord>> {
    let mut stmt = conn.prepare(
        "SELECT id, base_code, quote_code, rate, effective_date, source, created_at
         FROM exchange_rate
         WHERE (?1 IS NULL OR base_code = ?1)
           AND (?2 IS NULL OR quote_code = ?2)
         ORDER BY effective_date DESC, created_at DESC;",
    )?;
    let rows = stmt
        .query_map(params![base_currency, quote_currency], |r| {
            Ok(ExchangeRateRecord {
                id: r.get(0)?,
                base_currency: r.get(1)?,
                quote_currency: r.get(2)?,
                rate: r.get(3)?,
                effective_date: r.get(4)?,
                source: r.get(5)?,
                created_at: r.get(6)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

pub fn upsert_exchange_rate(
    conn: &mut Connection,
    input: UpsertExchangeRateInput,
) -> AppResult<ExchangeRateRecord> {
    let base = input.base_currency.trim().to_ascii_uppercase();
    let quote = input.quote_currency.trim().to_ascii_uppercase();
    if base == quote {
        return Err(AppError::validation(
            "Base currency and quote currency must be different",
        ));
    }
    let _ = get_currency_minor_unit(conn, &base)?;
    let _ = get_currency_minor_unit(conn, &quote)?;

    let rate = parse_exchange_rate(&input.rate)?;
    let effective_date = NaiveDate::parse_from_str(input.effective_date.trim(), "%Y-%m-%d")
        .map_err(|_| {
            AppError::validation_field("effective_date", "Invalid date; expected YYYY-MM-DD")
        })?;
    let source = input.source.unwrap_or_else(|| "manual".to_string());
    if !matches!(source.as_str(), "manual" | "provider" | "transfer") {
        return Err(AppError::validation_field(
            "source",
            "Source must be manual, provider, or transfer",
        ));
    }

    let rate_str = rate.normalize().to_string();
    let date_str = effective_date.format("%Y-%m-%d").to_string();
    let now = Utc::now().to_rfc3339();
    let new_id = uuid::Uuid::new_v4().to_string();

    let tx = conn.transaction()?;
    tx.execute(
        "INSERT INTO exchange_rate (id, base_code, quote_code, rate, effective_date, source, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
         ON CONFLICT(base_code, quote_code, effective_date, source) DO UPDATE SET
            rate = excluded.rate;",
        params![new_id, base, quote, rate_str, date_str, source, now],
    )?;
    let record = tx.query_row(
        "SELECT id, base_code, quote_code, rate, effective_date, source, created_at
         FROM exchange_rate
         WHERE base_code = ?1 AND quote_code = ?2 AND effective_date = ?3 AND source = ?4;",
        params![base, quote, date_str, source],
        |r| {
            Ok(ExchangeRateRecord {
                id: r.get(0)?,
                base_currency: r.get(1)?,
                quote_currency: r.get(2)?,
                rate: r.get(3)?,
                effective_date: r.get(4)?,
                source: r.get(5)?,
                created_at: r.get(6)?,
            })
        },
    )?;
    tx.commit()?;
    Ok(record)
}

/// Resolve the latest exchange rate for `from_currency -> to_currency` on or before `as_of`.
/// Returns `None` if no rate exists (never falls back silently to 1:1).
pub fn get_exchange_rate(
    conn: &Connection,
    from_currency: &str,
    to_currency: &str,
    as_of: NaiveDate,
) -> AppResult<Option<(Decimal, NaiveDate)>> {
    if from_currency == to_currency {
        return Ok(Some((Decimal::ONE, as_of)));
    }
    let as_of_str = as_of.format("%Y-%m-%d").to_string();

    // 1. Direct lookup
    let direct: Option<(String, String)> = conn
        .query_row(
            "SELECT rate, effective_date
             FROM exchange_rate
             WHERE base_code = ?1 AND quote_code = ?2 AND effective_date <= ?3
             ORDER BY effective_date DESC, created_at DESC
             LIMIT 1;",
            params![from_currency, to_currency, as_of_str],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .optional()?;
    if let Some((rate_str, date_str)) = direct {
        let rate = Decimal::from_str(&rate_str)
            .map_err(|e| AppError::Database(format!("Corrupt rate '{rate_str}': {e}")))?;
        let d = NaiveDate::parse_from_str(&date_str, "%Y-%m-%d")
            .map_err(|e| AppError::Database(format!("Corrupt rate date '{date_str}': {e}")))?;
        return Ok(Some((rate, d)));
    }

    // 2. Inverse lookup
    let inverse: Option<(String, String)> = conn
        .query_row(
            "SELECT rate, effective_date
             FROM exchange_rate
             WHERE base_code = ?1 AND quote_code = ?2 AND effective_date <= ?3
             ORDER BY effective_date DESC, created_at DESC
             LIMIT 1;",
            params![to_currency, from_currency, as_of_str],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .optional()?;
    if let Some((rate_str, date_str)) = inverse {
        let rate = Decimal::from_str(&rate_str)
            .map_err(|e| AppError::Database(format!("Corrupt rate '{rate_str}': {e}")))?;
        if rate <= Decimal::ZERO {
            return Err(AppError::Database(
                "Stored exchange rate is non-positive".into(),
            ));
        }
        let inv = (Decimal::ONE / rate).round_dp(10);
        let d = NaiveDate::parse_from_str(&date_str, "%Y-%m-%d")
            .map_err(|e| AppError::Database(format!("Corrupt rate date '{date_str}': {e}")))?;
        return Ok(Some((inv, d)));
    }

    Ok(None)
}
