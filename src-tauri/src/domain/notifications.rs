use std::collections::HashMap;

use chrono::{Duration, NaiveDate, NaiveTime, Utc};
use chrono_tz::Tz;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};

use crate::domain::budgets::list_budgets;
use crate::domain::currency::get_currency_minor_unit;
use crate::domain::money::format_money;
use crate::domain::savings::list_savings_goals;
use crate::domain::settings::{get_currency_symbol, get_workspace_context, today_in_timezone};
use crate::errors::{AppError, AppResult};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NotificationItem {
    pub id: String,
    pub category: String,
    pub severity: String,
    pub title: String,
    pub body: String,
    pub data: serde_json::Value,
    pub dedupe_key: String,
    pub read_at: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct ListNotificationsParams {
    pub unread: Option<bool>,
    pub category: Option<String>,
    pub limit: Option<usize>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NotificationPreferenceItem {
    pub id: String,
    pub category: String,
    pub in_app: bool,
    pub desktop_push: bool,
    pub threshold_percent: Option<String>,
    pub quiet_hours_start: Option<String>,
    pub quiet_hours_end: Option<String>,
    pub digest: String,
    pub locked: bool,
    pub updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateNotificationPreferenceInput {
    pub category: String,
    pub in_app: Option<bool>,
    pub desktop_push: Option<bool>,
    pub email: Option<bool>, // Compatibility alias if UI passes `email`
    pub threshold_percent: Option<Option<String>>,
    pub quiet_hours_start: Option<Option<String>>,
    pub quiet_hours_end: Option<Option<String>>,
    pub digest: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct EvaluateNotificationsResult {
    pub evaluated_at: String,
    pub created_count: usize,
    pub desktop_push_candidates: Vec<NotificationItem>,
}

fn validate_hhmm(raw: Option<&str>, field: &str) -> AppResult<Option<String>> {
    let Some(s) = raw else { return Ok(None) };
    let trimmed = s.trim();
    if trimmed.is_empty() {
        return Ok(None);
    }
    let parsed = NaiveTime::parse_from_str(trimmed, "%H:%M").map_err(|_| {
        AppError::validation_field(field, "Quiet hour must be formatted HH:MM (24h)")
    })?;
    Ok(Some(parsed.format("%H:%M").to_string()))
}

fn is_within_quiet_hours(now_time: NaiveTime, start: Option<&str>, end: Option<&str>) -> bool {
    let (Some(s_str), Some(e_str)) = (start, end) else {
        return false;
    };
    let Ok(s) = NaiveTime::parse_from_str(s_str, "%H:%M") else {
        return false;
    };
    let Ok(e) = NaiveTime::parse_from_str(e_str, "%H:%M") else {
        return false;
    };
    if s == e {
        return false;
    }
    if s < e {
        now_time >= s && now_time < e
    } else {
        // Spans midnight (e.g. 22:00 -> 07:00)
        now_time >= s || now_time < e
    }
}

pub fn list_notifications(
    conn: &Connection,
    params: &ListNotificationsParams,
) -> AppResult<Vec<NotificationItem>> {
    let limit = params.limit.unwrap_or(100).clamp(1, 500) as i64;
    let unread_only = params.unread.unwrap_or(false);

    let mut stmt = conn.prepare(
        "SELECT id, category, severity, title, body, data, dedupe_key, read_at, created_at
         FROM notification
         WHERE (?1 = 0 OR read_at IS NULL)
           AND (?2 IS NULL OR category = ?2)
         ORDER BY created_at DESC
         LIMIT ?3;",
    )?;
    let rows = stmt
        .query_map(
            params![i64::from(unread_only), params.category, limit],
            |r| {
                let data_str: String = r.get(5)?;
                let data =
                    serde_json::from_str(&data_str).unwrap_or_else(|_| serde_json::json!({}));
                Ok(NotificationItem {
                    id: r.get(0)?,
                    category: r.get(1)?,
                    severity: r.get(2)?,
                    title: r.get(3)?,
                    body: r.get(4)?,
                    data,
                    dedupe_key: r.get(6)?,
                    read_at: r.get(7)?,
                    created_at: r.get(8)?,
                })
            },
        )?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

pub fn get_unread_count(conn: &Connection) -> AppResult<usize> {
    let count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM notification WHERE read_at IS NULL;",
        [],
        |r| r.get(0),
    )?;
    Ok(count.max(0) as usize)
}

pub fn mark_notification_read(conn: &mut Connection, id: &str) -> AppResult<bool> {
    let now = Utc::now().to_rfc3339();
    let updated = conn.execute(
        "UPDATE notification SET read_at = COALESCE(read_at, ?1) WHERE id = ?2;",
        params![now, id],
    )?;
    if updated == 0 {
        return Err(AppError::NotFound(format!("Notification '{id}' not found")));
    }
    Ok(true)
}

pub fn mark_all_notifications_read(conn: &mut Connection) -> AppResult<usize> {
    let now = Utc::now().to_rfc3339();
    let updated = conn.execute(
        "UPDATE notification SET read_at = ?1 WHERE read_at IS NULL;",
        params![now],
    )?;
    Ok(updated)
}

pub fn get_notification_preferences(
    conn: &Connection,
) -> AppResult<Vec<NotificationPreferenceItem>> {
    let mut stmt = conn.prepare(
        "SELECT id, category, in_app, desktop_push, threshold_percent,
                quiet_hours_start, quiet_hours_end, digest, locked, updated_at
         FROM notification_preference
         ORDER BY CASE category
             WHEN 'security' THEN 1
             WHEN 'budget' THEN 2
             WHEN 'bill' THEN 3
             WHEN 'savings' THEN 4
             WHEN 'report' THEN 5
             ELSE 6
         END;",
    )?;
    let rows = stmt
        .query_map([], |r| {
            Ok(NotificationPreferenceItem {
                id: r.get(0)?,
                category: r.get(1)?,
                in_app: r.get::<_, i64>(2)? != 0,
                desktop_push: r.get::<_, i64>(3)? != 0,
                threshold_percent: r.get(4)?,
                quiet_hours_start: r.get(5)?,
                quiet_hours_end: r.get(6)?,
                digest: r.get(7)?,
                locked: r.get::<_, i64>(8)? != 0,
                updated_at: r.get(9)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

pub fn update_notification_preferences(
    conn: &mut Connection,
    inputs: Vec<UpdateNotificationPreferenceInput>,
) -> AppResult<Vec<NotificationPreferenceItem>> {
    let existing: HashMap<String, NotificationPreferenceItem> = get_notification_preferences(conn)?
        .into_iter()
        .map(|p| (p.category.clone(), p))
        .collect();
    let now = Utc::now().to_rfc3339();

    let tx = conn.transaction()?;
    for item in inputs {
        let Some(curr) = existing.get(&item.category) else {
            return Err(AppError::validation(format!(
                "Unknown notification category '{}'",
                item.category
            )));
        };

        // Security notifications keep in_app locked = true.
        let in_app = if curr.locked {
            true
        } else {
            item.in_app.unwrap_or(curr.in_app)
        };
        let desktop_push = item
            .desktop_push
            .or(item.email)
            .unwrap_or(curr.desktop_push);
        let q_start = match item.quiet_hours_start {
            Some(opt) => validate_hhmm(opt.as_deref(), "quiet_hours_start")?,
            None => curr.quiet_hours_start.clone(),
        };
        let q_end = match item.quiet_hours_end {
            Some(opt) => validate_hhmm(opt.as_deref(), "quiet_hours_end")?,
            None => curr.quiet_hours_end.clone(),
        };
        let threshold = match item.threshold_percent {
            Some(opt) => opt,
            None => curr.threshold_percent.clone(),
        };
        let digest = item.digest.unwrap_or_else(|| curr.digest.clone());

        tx.execute(
            "UPDATE notification_preference
             SET in_app = ?1, desktop_push = ?2, threshold_percent = ?3,
                 quiet_hours_start = ?4, quiet_hours_end = ?5, digest = ?6, updated_at = ?7
             WHERE category = ?8;",
            params![
                i64::from(in_app),
                i64::from(desktop_push),
                threshold,
                q_start,
                q_end,
                digest,
                now,
                item.category
            ],
        )?;
    }
    tx.commit()?;
    get_notification_preferences(conn)
}

struct NewNotificationSpec<'a> {
    category: &'a str,
    severity: &'a str,
    title: String,
    body: String,
    data: serde_json::Value,
    dedupe_key: String,
}

fn insert_notification_with_delivery(
    conn: &mut Connection,
    prefs: &HashMap<String, NotificationPreferenceItem>,
    now_time: NaiveTime,
    spec: NewNotificationSpec<'_>,
    candidates: &mut Vec<NotificationItem>,
) -> AppResult<usize> {
    let NewNotificationSpec {
        category,
        severity,
        title,
        body,
        data,
        dedupe_key,
    } = spec;
    let pref = prefs.get(category);
    let in_app_enabled = pref.map(|p| p.in_app).unwrap_or(true);
    if !in_app_enabled {
        return Ok(0);
    }

    let id = uuid::Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    let inserted = conn.execute(
        "INSERT OR IGNORE INTO notification (id, category, severity, title, body, data, dedupe_key, read_at, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, NULL, ?8);",
        params![id, category, severity, title, body, data.to_string(), dedupe_key, now],
    )?;

    if inserted == 0 {
        return Ok(0);
    }

    conn.execute(
        "INSERT OR IGNORE INTO notification_delivery (id, notification_id, channel, status, attempts, last_error, sent_at, created_at, updated_at)
         VALUES (?1, ?2, 'in_app', 'sent', 1, NULL, ?3, ?3, ?3);",
        params![uuid::Uuid::new_v4().to_string(), id, now],
    )?;

    let item = NotificationItem {
        id: id.clone(),
        category: category.to_string(),
        severity: severity.to_string(),
        title,
        body,
        data,
        dedupe_key,
        read_at: None,
        created_at: now.clone(),
    };

    let push_enabled = pref.map(|p| p.desktop_push).unwrap_or(false);
    let in_quiet = pref
        .map(|p| {
            is_within_quiet_hours(
                now_time,
                p.quiet_hours_start.as_deref(),
                p.quiet_hours_end.as_deref(),
            )
        })
        .unwrap_or(false);

    if push_enabled {
        if in_quiet {
            conn.execute(
                "INSERT OR IGNORE INTO notification_delivery (id, notification_id, channel, status, attempts, last_error, sent_at, created_at, updated_at)
                 VALUES (?1, ?2, 'desktop', 'suppressed', 0, 'Quiet hours active', NULL, ?3, ?3);",
                params![uuid::Uuid::new_v4().to_string(), id, now],
            )?;
        } else {
            conn.execute(
                "INSERT OR IGNORE INTO notification_delivery (id, notification_id, channel, status, attempts, last_error, sent_at, created_at, updated_at)
                 VALUES (?1, ?2, 'desktop', 'sent', 1, NULL, ?3, ?3, ?3);",
                params![uuid::Uuid::new_v4().to_string(), id, now],
            )?;
            candidates.push(item);
        }
    }

    Ok(1)
}

/// Evaluate local rules (budgets, upcoming bills/debts catch-up on launch, savings milestones)
/// respecting dedupe keys and quiet hours.
pub fn evaluate_notifications(conn: &mut Connection) -> AppResult<EvaluateNotificationsResult> {
    let ws = get_workspace_context(conn)?;
    let today = today_in_timezone(&ws.timezone)?;
    let tz: Tz = ws.timezone.parse().unwrap_or(chrono_tz::UTC);
    let now_time = Utc::now().with_timezone(&tz).time();

    let prefs: HashMap<String, NotificationPreferenceItem> = get_notification_preferences(conn)?
        .into_iter()
        .map(|p| (p.category.clone(), p))
        .collect();

    let mut created_count = 0usize;
    let mut candidates = Vec::new();

    // 1. Budget Thresholds (warning / over_budget per period)
    for b in list_budgets(conn, false)? {
        if let Some(cp) = b.current_period {
            let sym = get_currency_symbol(conn, &b.currency).unwrap_or_else(|_| b.currency.clone());
            if cp.health_status == "over_budget" {
                let dedupe = format!("budget:over:{}:{}", b.id, cp.period_start);
                created_count += insert_notification_with_delivery(
                    conn,
                    &prefs,
                    now_time,
                    NewNotificationSpec {
                        category: "budget",
                        severity: "critical",
                        title: format!("Over Budget: {}", b.name),
                        body: format!(
                            "{} spent {sym}{} against a limit of {sym}{}.",
                            b.name, cp.spent, cp.total_available
                        ),
                        data: serde_json::json!({ "budget_id": b.id, "period_start": cp.period_start }),
                        dedupe_key: dedupe,
                    },
                    &mut candidates,
                )?;
            } else if matches!(cp.health_status.as_str(), "warning" | "alert") {
                let dedupe = format!(
                    "budget:warn:{}:{}:{}",
                    b.id, cp.period_start, cp.health_status
                );
                created_count += insert_notification_with_delivery(
                    conn,
                    &prefs,
                    now_time,
                    NewNotificationSpec {
                        category: "budget",
                        severity: "warning",
                        title: format!("Budget Alert: {}", b.name),
                        body: format!(
                            "{} has reached {:.0}% ({sym}{} remaining).",
                            b.name, cp.spent_percentage, cp.remaining
                        ),
                        data: serde_json::json!({ "budget_id": b.id, "period_start": cp.period_start }),
                        dedupe_key: dedupe,
                    },
                    &mut candidates,
                )?;
            }
        }
    }

    // 2. Upcoming Recurring Obligations (catch-up through today + 3 days)
    let lookahead = (today + Duration::days(3)).format("%Y-%m-%d").to_string();
    let mut ob_stmt = conn.prepare(
        "SELECT id, name, amount_minor, currency_code, next_due_date
         FROM recurring_obligation
         WHERE is_active = 1 AND next_due_date <= ?1;",
    )?;
    let obs = ob_stmt
        .query_map(params![lookahead], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, i64>(2)?,
                r.get::<_, String>(3)?,
                r.get::<_, String>(4)?,
            ))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    drop(ob_stmt);

    for (oid, name, amt, curr, due_str) in obs {
        let mu = get_currency_minor_unit(conn, &curr)?;
        let sym = get_currency_symbol(conn, &curr).unwrap_or_else(|_| curr.clone());
        let is_overdue = NaiveDate::parse_from_str(&due_str, "%Y-%m-%d")
            .map(|d| d < today)
            .unwrap_or(false);
        let dedupe = format!("bill:due:{oid}:{due_str}");
        created_count += insert_notification_with_delivery(
            conn,
            &prefs,
            now_time,
            NewNotificationSpec {
                category: "bill",
                severity: if is_overdue { "warning" } else { "info" },
                title: if is_overdue {
                    format!("Past Due Bill: {name}")
                } else {
                    format!("Upcoming Bill: {name}")
                },
                body: format!("{name} ({sym}{}) due on {due_str}.", format_money(amt, mu)),
                data: serde_json::json!({ "obligation_id": oid, "due_date": due_str }),
                dedupe_key: dedupe,
            },
            &mut candidates,
        )?;
    }

    // 3. Savings Milestones (50% and 100% reached)
    for g in list_savings_goals(conn, false)? {
        let sym = get_currency_symbol(conn, &g.currency).unwrap_or_else(|_| g.currency.clone());
        if g.progress_percent >= 100.0 {
            let dedupe = format!("savings:100:{}", g.id);
            created_count += insert_notification_with_delivery(
                conn,
                &prefs,
                now_time,
                NewNotificationSpec {
                    category: "savings",
                    severity: "info",
                    title: format!("Goal Reached: {}", g.name),
                    body: format!(
                        "Congratulations! You reached {sym}{} for '{}'.",
                        g.target_amount, g.name
                    ),
                    data: serde_json::json!({ "goal_id": g.id, "milestone": 100 }),
                    dedupe_key: dedupe,
                },
                &mut candidates,
            )?;
        } else if g.progress_percent >= 50.0 {
            let dedupe = format!("savings:50:{}", g.id);
            created_count += insert_notification_with_delivery(
                conn,
                &prefs,
                now_time,
                NewNotificationSpec {
                    category: "savings",
                    severity: "info",
                    title: format!("Halfway to '{}'", g.name),
                    body: format!(
                        "{:.0}% saved ({sym}{} / {sym}{}).",
                        g.progress_percent, g.current_amount, g.target_amount
                    ),
                    data: serde_json::json!({ "goal_id": g.id, "milestone": 50 }),
                    dedupe_key: dedupe,
                },
                &mut candidates,
            )?;
        }
    }

    Ok(EvaluateNotificationsResult {
        evaluated_at: Utc::now().to_rfc3339(),
        created_count,
        desktop_push_candidates: candidates,
    })
}
