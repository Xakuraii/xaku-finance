use chrono::{Datelike, Duration, NaiveDate, Utc};
use chrono_tz::Tz;
use serde::{Deserialize, Serialize};

use crate::errors::{AppError, AppResult};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PeriodKind {
    CalendarMonth,
    CalendarWeek,
    CalendarYear,
    Custom,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DateRange {
    pub start: NaiveDate,
    pub end: NaiveDate,
}

/// Resolve inclusive `[start, end]` bounds for a period in the workspace's IANA timezone.
pub fn resolve_period(
    kind: PeriodKind,
    timezone_name: &str,
    anchor: Option<NaiveDate>,
    custom_start: Option<NaiveDate>,
    custom_end: Option<NaiveDate>,
    week_start: i64,
) -> AppResult<DateRange> {
    if !(1..=7).contains(&week_start) {
        return Err(AppError::validation("week_start must be between 1 and 7"));
    }

    let tz: Tz = timezone_name
        .parse()
        .map_err(|_| AppError::validation(format!("Invalid timezone: {timezone_name}")))?;

    let today = anchor.unwrap_or_else(|| Utc::now().with_timezone(&tz).date_naive());

    match kind {
        PeriodKind::Custom => {
            let start = custom_start
                .ok_or_else(|| AppError::validation("Custom period requires a start date"))?;
            let end = custom_end
                .ok_or_else(|| AppError::validation("Custom period requires an end date"))?;
            if end < start {
                return Err(AppError::validation(
                    "Period end date must be on or after start date",
                ));
            }
            Ok(DateRange { start, end })
        }
        PeriodKind::CalendarMonth => {
            let start = NaiveDate::from_ymd_opt(today.year(), today.month(), 1)
                .ok_or_else(|| AppError::Internal("Invalid month start date".to_string()))?;
            let end = month_end(today.year(), today.month())?;
            Ok(DateRange { start, end })
        }
        PeriodKind::CalendarYear => {
            let start = NaiveDate::from_ymd_opt(today.year(), 1, 1)
                .ok_or_else(|| AppError::Internal("Invalid year start".to_string()))?;
            let end = NaiveDate::from_ymd_opt(today.year(), 12, 31)
                .ok_or_else(|| AppError::Internal("Invalid year end".to_string()))?;
            Ok(DateRange { start, end })
        }
        PeriodKind::CalendarWeek => {
            let iso_day = i64::from(today.weekday().number_from_monday()); // 1..7
            let offset = (iso_day - week_start).rem_euclid(7);
            let start = today - Duration::days(offset);
            let end = start + Duration::days(6);
            Ok(DateRange { start, end })
        }
    }
}

pub fn month_end(year: i32, month: u32) -> AppResult<NaiveDate> {
    let (next_year, next_month) = if month == 12 {
        (year + 1, 1)
    } else {
        (year, month + 1)
    };
    let next_first = NaiveDate::from_ymd_opt(next_year, next_month, 1)
        .ok_or_else(|| AppError::Internal("Invalid next month date".to_string()))?;
    Ok(next_first - Duration::days(1))
}

/// Inclusive remaining days in `[range.start, range.end]` relative to `today`.
pub fn days_remaining(range: &DateRange, today: NaiveDate) -> i64 {
    if today > range.end {
        return 0;
    }
    let effective_start = if today < range.start {
        range.start
    } else {
        today
    };
    (range.end - effective_start).num_days() + 1
}

/// Compute the subsequent period bounds for `monthly` or `weekly` budget periods.
pub fn next_period_bounds(
    period_type: &str,
    _current_start: NaiveDate,
    current_end: NaiveDate,
) -> AppResult<DateRange> {
    match period_type {
        "monthly" => {
            let next_start = current_end + Duration::days(1);
            let next_end = month_end(next_start.year(), next_start.month())?;
            Ok(DateRange {
                start: next_start,
                end: next_end,
            })
        }
        "weekly" => {
            let next_start = current_end + Duration::days(1);
            let next_end = next_start + Duration::days(6);
            Ok(DateRange {
                start: next_start,
                end: next_end,
            })
        }
        other => Err(AppError::validation(format!(
            "Automatic next period is unsupported for period_type '{other}'"
        ))),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resolves_month_leap_year_and_weeks() {
        let feb_leap = resolve_period(
            PeriodKind::CalendarMonth,
            "UTC",
            NaiveDate::from_ymd_opt(2024, 2, 15),
            None,
            None,
            1,
        )
        .unwrap();
        assert_eq!(feb_leap.start, NaiveDate::from_ymd_opt(2024, 2, 1).unwrap());
        assert_eq!(feb_leap.end, NaiveDate::from_ymd_opt(2024, 2, 29).unwrap());

        // 2026-12-07 is Monday (weekday=1). With Sunday start (7), week starts 2026-12-06.
        let week_sun = resolve_period(
            PeriodKind::CalendarWeek,
            "Asia/Phnom_Penh",
            NaiveDate::from_ymd_opt(2026, 12, 7),
            None,
            None,
            7,
        )
        .unwrap();
        assert_eq!(
            week_sun.start,
            NaiveDate::from_ymd_opt(2026, 12, 6).unwrap()
        );
        assert_eq!(week_sun.end, NaiveDate::from_ymd_opt(2026, 12, 12).unwrap());
        assert_eq!(
            days_remaining(&week_sun, NaiveDate::from_ymd_opt(2026, 12, 12).unwrap()),
            1
        );
        assert_eq!(
            days_remaining(&week_sun, NaiveDate::from_ymd_opt(2026, 12, 13).unwrap()),
            0
        );
    }
}
