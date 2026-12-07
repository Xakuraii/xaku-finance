use std::str::FromStr;

use rust_decimal::prelude::ToPrimitive;
use rust_decimal::{Decimal, RoundingStrategy};

use crate::errors::{AppError, AppResult};

/// Maximum absolute minor-unit value allowed (10^15).
pub const MAX_ABS_AMOUNT_MINOR: i64 = 1_000_000_000_000_000;

/// Exact monetary value backed by signed integer minor units and ISO-4217 metadata.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Money {
    pub amount_minor: i64,
    pub currency: String,
    pub minor_unit: u8,
}

impl Money {
    pub fn new(amount_minor: i64, currency: impl Into<String>, minor_unit: u8) -> AppResult<Self> {
        if minor_unit > 4 {
            return Err(AppError::validation(format!(
                "Unsupported minor_unit {minor_unit}; expected 0..=4"
            )));
        }
        if amount_minor.saturating_abs() > MAX_ABS_AMOUNT_MINOR {
            return Err(AppError::validation(
                "Monetary amount exceeds maximum supported precision range",
            ));
        }
        Ok(Self {
            amount_minor,
            currency: currency.into(),
            minor_unit,
        })
    }

    pub fn format(&self) -> String {
        format_money(self.amount_minor, self.minor_unit)
    }
}

/// Parse a decimal string (e.g. `"10.25"`, `"-0.50"`, `"10000"`) into exact minor units.
/// Rejects NaN/Inf, empty strings, overflow, and excess fractional digits without silent rounding.
pub fn parse_money(input: &str, currency: &str, minor_unit: u8) -> AppResult<Money> {
    if minor_unit > 4 {
        return Err(AppError::validation(format!(
            "Unsupported minor_unit {minor_unit}; expected 0..=4"
        )));
    }
    let trimmed = input.trim();
    if trimmed.is_empty() {
        return Err(AppError::validation("Amount cannot be empty"));
    }

    // Reject scientific notation or unexpected symbols explicitly.
    if trimmed.contains(['e', 'E', ',', '$', '៛', '_']) {
        return Err(AppError::validation(format!(
            "Invalid monetary format '{trimmed}'; provide a plain decimal string"
        )));
    }

    let dec = Decimal::from_str(trimmed)
        .map_err(|_| AppError::validation(format!("Invalid monetary amount '{trimmed}'")))?;

    if dec.scale() > u32::from(minor_unit) {
        // Check if trailing fractional digits are non-zero or reject all excess scale strictly.
        let normalized = dec.normalize();
        if normalized.scale() > u32::from(minor_unit) {
            return Err(AppError::validation(format!(
                "Amount '{trimmed}' exceeds {minor_unit} decimal places for {currency}"
            )));
        }
    }

    let scale_factor = 10_i128.pow(u32::from(minor_unit));
    let scaled_dec = dec
        .checked_mul(Decimal::from(scale_factor))
        .ok_or_else(|| AppError::validation("Amount overflow"))?;

    if !scaled_dec.fract().is_zero() {
        return Err(AppError::validation(format!(
            "Amount '{trimmed}' cannot be represented exactly in {minor_unit} decimal places"
        )));
    }

    let minor_i128 = scaled_dec
        .to_i128()
        .ok_or_else(|| AppError::validation("Amount exceeds integer range"))?;

    if minor_i128.abs() > i128::from(MAX_ABS_AMOUNT_MINOR) {
        return Err(AppError::validation(
            "Monetary amount exceeds maximum supported limit",
        ));
    }

    let amount_minor = i64::try_from(minor_i128)
        .map_err(|_| AppError::validation("Monetary amount exceeds 64-bit integer range"))?;

    Money::new(amount_minor, currency.to_string(), minor_unit)
}

/// Format integer minor units into an exact decimal string with `minor_unit` decimal places.
pub fn format_money(amount_minor: i64, minor_unit: u8) -> String {
    if minor_unit == 0 {
        return amount_minor.to_string();
    }
    let sign = if amount_minor < 0 { "-" } else { "" };
    let abs_val = amount_minor.unsigned_abs();
    let divisor = 10_u64.pow(u32::from(minor_unit));
    let whole = abs_val / divisor;
    let frac = abs_val % divisor;
    let width = usize::from(minor_unit);
    format!("{sign}{whole}.{frac:0width$}")
}

/// Validate and parse a positive exchange rate (`0 < rate < 10^10`, up to 10 decimal places).
pub fn parse_exchange_rate(input: &str) -> AppResult<Decimal> {
    let trimmed = input.trim();
    if trimmed.is_empty() || trimmed.contains(['e', 'E', ',', '_']) {
        return Err(AppError::validation("Invalid exchange rate format"));
    }
    let rate = Decimal::from_str(trimmed)
        .map_err(|_| AppError::validation(format!("Invalid exchange rate '{trimmed}'")))?;
    if rate <= Decimal::ZERO {
        return Err(AppError::validation("Exchange rate must be positive"));
    }
    let max_rate = Decimal::from(10_000_000_000_i64);
    if rate >= max_rate {
        return Err(AppError::validation("Exchange rate exceeds maximum limit"));
    }
    if rate.normalize().scale() > 10 {
        return Err(AppError::validation(
            "Exchange rate supports at most 10 decimal places",
        ));
    }
    Ok(rate)
}

/// Convert `amount_minor` in `from_minor_unit` using `rate` into `target_minor_unit` with `ROUND_HALF_UP`.
pub fn convert_money(
    amount_minor: i64,
    from_minor_unit: u8,
    rate: Decimal,
    target_minor_unit: u8,
) -> AppResult<i64> {
    if rate <= Decimal::ZERO {
        return Err(AppError::validation("Conversion rate must be positive"));
    }
    if from_minor_unit > 4 || target_minor_unit > 4 {
        return Err(AppError::validation("Unsupported currency minor_unit"));
    }

    let from_scale = Decimal::from(10_i64.pow(u32::from(from_minor_unit)));
    let to_scale = Decimal::from(10_i64.pow(u32::from(target_minor_unit)));

    let major = Decimal::from(amount_minor) / from_scale;
    let converted_major = major
        .checked_mul(rate)
        .ok_or_else(|| AppError::validation("Currency conversion overflow"))?;
    let converted_minor_dec = converted_major
        .checked_mul(to_scale)
        .ok_or_else(|| AppError::validation("Currency conversion minor-unit overflow"))?
        .round_dp_with_strategy(0, RoundingStrategy::MidpointAwayFromZero);

    let result_i128 = converted_minor_dec
        .to_i128()
        .ok_or_else(|| AppError::validation("Converted amount exceeds integer range"))?;

    if result_i128.abs() > i128::from(MAX_ABS_AMOUNT_MINOR) {
        return Err(AppError::validation(
            "Converted amount exceeds maximum supported limit",
        ));
    }

    i64::try_from(result_i128)
        .map_err(|_| AppError::validation("Converted amount exceeds 64-bit integer range"))
}

pub fn checked_add_minor(a: i64, b: i64) -> AppResult<i64> {
    let sum = a
        .checked_add(b)
        .ok_or_else(|| AppError::validation("Monetary addition overflow"))?;
    if sum.saturating_abs() > MAX_ABS_AMOUNT_MINOR {
        return Err(AppError::validation("Monetary sum exceeds maximum limit"));
    }
    Ok(sum)
}

pub fn checked_sub_minor(a: i64, b: i64) -> AppResult<i64> {
    let diff = a
        .checked_sub(b)
        .ok_or_else(|| AppError::validation("Monetary subtraction overflow"))?;
    if diff.saturating_abs() > MAX_ABS_AMOUNT_MINOR {
        return Err(AppError::validation(
            "Monetary difference exceeds maximum limit",
        ));
    }
    Ok(diff)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_and_formats_exact_minor_units() {
        let usd = parse_money("10.25", "USD", 2).unwrap();
        assert_eq!(usd.amount_minor, 1025);
        assert_eq!(usd.format(), "10.25");

        let neg = parse_money("-0.05", "USD", 2).unwrap();
        assert_eq!(neg.amount_minor, -5);
        assert_eq!(neg.format(), "-0.05");

        let jpy = parse_money("1500", "JPY", 0).unwrap();
        assert_eq!(jpy.amount_minor, 1500);
        assert_eq!(jpy.format(), "1500");

        let bhd = parse_money("12.345", "BHD", 3).unwrap();
        assert_eq!(bhd.amount_minor, 12345);
        assert_eq!(bhd.format(), "12.345");
    }

    #[test]
    fn rejects_excess_precision_and_overflow() {
        assert!(parse_money("10.255", "USD", 2).is_err());
        assert!(parse_money("10.5", "JPY", 0).is_err());
        assert!(parse_money("", "USD", 2).is_err());
        assert!(parse_money("1e5", "USD", 2).is_err());
        assert!(parse_money("99999999999999.00", "USD", 2).is_err());
    }

    #[test]
    fn converts_with_round_half_up() {
        let rate = parse_exchange_rate("4100.0000000000").unwrap();
        let khr_minor = convert_money(1025, 2, rate, 2).unwrap();
        assert_eq!(khr_minor, 4_202_500); // $10.25 * 4100 = 42025.00 KHR

        // Half-up rounding check: 0.005 -> 0.01 (1 minor unit)
        let half = convert_money(1, 2, parse_exchange_rate("0.5").unwrap(), 2).unwrap();
        assert_eq!(half, 1);
    }
}
