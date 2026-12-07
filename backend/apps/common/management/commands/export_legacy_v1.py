"""Read-only management command to export XakuFinance 0.1.0 workspace data for v1.0.0 migration."""

from __future__ import annotations

import json
import uuid
from collections import defaultdict
from datetime import date, datetime, time
from decimal import Decimal
from pathlib import Path
from typing import Any

from django.core.management.base import BaseCommand, CommandError
from django.db.models import Sum
from django.utils import timezone

from apps.accounts.models import Account
from apps.accounts.selectors import account_balance
from apps.analytics.models import EmergencyFundConfig, NetWorthSnapshot, RecurringObligation
from apps.budgets.models import Budget, BudgetPeriod, BudgetRollover, FinancialPeriod
from apps.categories.models import Category
from apps.common.models import Currency
from apps.debts.models import DebtInterestRecord, DebtRepayment, Liability
from apps.identity.models import DashboardLayout, UserProfile
from apps.ledger.models import (
    ExchangeRate,
    JournalEntry,
    JournalEntryStatus,
    LedgerAccount,
    Posting,
)
from apps.ledger.selectors import postings_balance
from apps.notifications.models import Notification, NotificationPreference
from apps.savings.models import SavingsAllocation, SavingsContribution, SavingsGoal
from apps.tags.models import Tag
from apps.transactions.models import (
    OpeningBalance,
    Transaction,
    TransactionAudit,
    TransactionSplit,
    TransactionStatus,
    TransactionTag,
    TransactionType,
    Transfer,
)
from apps.workspaces.models import Workspace


def _serialize_value(value: Any) -> Any:
    """Convert Python/Django field values into JSON-safe primitives."""
    if value is None:
        return None
    if isinstance(value, uuid.UUID):
        return str(value)
    if isinstance(value, datetime):
        return value.isoformat()
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, time):
        return value.isoformat()
    if isinstance(value, Decimal):
        return str(value)
    return value


def serialize_workspace_v1(workspace: Workspace) -> dict[str, Any]:
    """Serialize a single Workspace and all its financial/preference records without auth data."""
    owner = workspace.owner
    profile = UserProfile.objects.filter(user=owner).first()
    layout = DashboardLayout.objects.filter(user=owner).first()

    currencies = list(
        Currency.objects.order_by("code").values(
            "code", "name", "symbol", "minor_unit", "is_active"
        )
    )

    exchange_rates = [
        {
            "id": str(r.id),
            "workspace_id": str(r.workspace_id) if r.workspace_id else None,
            "base_currency_code": r.base_currency_id,
            "quote_currency_code": r.quote_currency_id,
            "rate": str(r.rate),
            "effective_date": r.effective_date.isoformat(),
            "source": r.source,
            "created_at": r.created_at.isoformat(),
        }
        for r in ExchangeRate.objects.filter(workspace__in=[workspace, None]).order_by(
            "effective_date", "base_currency_id", "quote_currency_id"
        )
    ]

    accounts = [
        {
            "id": str(a.id),
            "name": a.name,
            "account_type": a.account_type,
            "currency_code": a.currency_id,
            "nature": a.nature,
            "description": a.description,
            "is_spendable": a.is_spendable,
            "allows_negative_balance": a.allows_negative_balance,
            "display_order": a.display_order,
            "opened_on": a.opened_on.isoformat(),
            "is_archived": a.is_archived,
            "archived_at": _serialize_value(a.archived_at),
            "archive_reason": a.archive_reason,
            "created_at": a.created_at.isoformat(),
            "updated_at": a.updated_at.isoformat(),
        }
        for a in Account.objects.for_workspace(workspace).order_by("display_order", "created_at")
    ]

    categories = [
        {
            "id": str(c.id),
            "name": c.name,
            "kind": c.kind,
            "parent_id": str(c.parent_id) if c.parent_id else None,
            "icon": c.icon,
            "color": c.color,
            "is_system": c.is_system,
            "sort_order": c.sort_order,
            "is_archived": c.is_archived,
            "archived_at": _serialize_value(c.archived_at),
            "created_at": c.created_at.isoformat(),
            "updated_at": c.updated_at.isoformat(),
        }
        for c in Category.objects.for_workspace(workspace).order_by("sort_order", "name")
    ]

    tags = [
        {
            "id": str(t.id),
            "name": t.name,
            "color": t.color,
            "is_system": t.is_system,
            "created_at": t.created_at.isoformat(),
            "updated_at": t.updated_at.isoformat(),
        }
        for t in Tag.objects.for_workspace(workspace).order_by("name")
    ]

    ledger_accounts = [
        {
            "id": str(la.id),
            "kind": la.kind,
            "code": la.code,
            "name": la.name,
            "currency_code": la.currency_id,
            "is_system": la.is_system,
            "owner_type": la.owner_type,
            "owner_id": str(la.owner_id) if la.owner_id else None,
            "is_active": la.is_active,
            "created_at": la.created_at.isoformat(),
            "updated_at": la.updated_at.isoformat(),
        }
        for la in LedgerAccount.objects.for_workspace(workspace).order_by("code")
    ]

    journal_entries = [
        {
            "id": str(je.id),
            "entry_type": je.entry_type,
            "status": je.status,
            "effective_date": je.effective_date.isoformat(),
            "posted_at": _serialize_value(je.posted_at),
            "source_type": je.source_type,
            "source_id": str(je.source_id) if je.source_id else None,
            "description": je.description,
            "fx_snapshot": je.fx_snapshot,
            "reverses_entry_id": str(je.reverses_entry_id) if je.reverses_entry_id else None,
            "reversed_by_entry_id": (
                str(je.reversed_by_entry_id) if je.reversed_by_entry_id else None
            ),
            "ledger_seq": je.ledger_seq,
            "created_at": je.created_at.isoformat(),
            "updated_at": je.updated_at.isoformat(),
        }
        for je in JournalEntry.objects.for_workspace(workspace).order_by("ledger_seq")
    ]

    postings = [
        {
            "id": p.id,
            "journal_entry_id": str(p.journal_entry_id),
            "ledger_account_id": str(p.ledger_account_id),
            "currency_code": p.currency_id,
            "amount_minor": p.amount_minor,
            "memo": p.memo,
            "created_at": p.created_at.isoformat(),
        }
        for p in Posting.objects.filter(workspace=workspace).order_by("id")
    ]

    transactions = [
        {
            "id": str(tx.id),
            "account_id": str(tx.account_id),
            "currency_code": tx.currency_id,
            "transaction_type": tx.transaction_type,
            "status": tx.status,
            "amount_minor": tx.amount_minor,
            "occurred_on": tx.occurred_on.isoformat(),
            "title": tx.title,
            "description": tx.description,
            "notes": tx.notes,
            "merchant": tx.merchant,
            "category_id": str(tx.category_id) if tx.category_id else None,
            "necessity": tx.necessity,
            "is_split": tx.is_split,
            "version": tx.version,
            "current_journal_entry_id": (
                str(tx.current_journal_entry_id) if tx.current_journal_entry_id else None
            ),
            "counterparty_transaction_id": (
                str(tx.counterparty_transaction_id) if tx.counterparty_transaction_id else None
            ),
            "is_archived": tx.is_archived,
            "archived_at": _serialize_value(tx.archived_at),
            "created_at": tx.created_at.isoformat(),
            "updated_at": tx.updated_at.isoformat(),
        }
        for tx in Transaction.objects.for_workspace(workspace).order_by("created_at", "id")
    ]

    transaction_splits = [
        {
            "id": str(s.id),
            "transaction_id": str(s.transaction_id),
            "category_id": str(s.category_id),
            "amount_minor": s.amount_minor,
            "memo": s.memo,
            "created_at": s.created_at.isoformat(),
            "updated_at": s.updated_at.isoformat(),
        }
        for s in TransactionSplit.objects.for_workspace(workspace).order_by("created_at", "id")
    ]

    transaction_tags = [
        {
            "transaction_id": str(tt.transaction_id),
            "tag_id": str(tt.tag_id),
        }
        for tt in TransactionTag.objects.filter(workspace=workspace).order_by(
            "transaction_id", "tag_id"
        )
    ]

    transaction_audits = [
        {
            "id": str(a.id),
            "transaction_id": str(a.transaction_id),
            "revision": a.revision,
            "reason": a.reason,
            "changed_fields": a.changed_fields,
            "before": a.before,
            "after": a.after,
            "created_at": a.created_at.isoformat(),
        }
        for a in TransactionAudit.objects.for_workspace(workspace).order_by(
            "transaction_id", "revision"
        )
    ]

    opening_balances = [
        {
            "id": str(ob.id),
            "transaction_id": str(ob.transaction_id),
            "account_id": str(ob.account_id),
            "as_of": ob.as_of.isoformat(),
            "created_at": ob.created_at.isoformat(),
        }
        for ob in OpeningBalance.objects.for_workspace(workspace).order_by("as_of", "id")
    ]

    transfers = [
        {
            "id": str(tr.id),
            "transaction_id": str(tr.transaction_id),
            "source_account_id": str(tr.source_account_id),
            "destination_account_id": str(tr.destination_account_id),
            "source_amount_minor": tr.source_amount_minor,
            "destination_amount_minor": tr.destination_amount_minor,
            "rate": str(tr.rate),
            "reference_rate": str(tr.reference_rate) if tr.reference_rate is not None else None,
            "conversion_fee_minor": tr.conversion_fee_minor,
            "conversion_fee_category_id": (
                str(tr.conversion_fee_category_id) if tr.conversion_fee_category_id else None
            ),
            "transfer_fee_minor": tr.transfer_fee_minor,
            "transfer_fee_category_id": (
                str(tr.transfer_fee_category_id) if tr.transfer_fee_category_id else None
            ),
            "notes": tr.notes,
            "created_at": tr.created_at.isoformat(),
            "updated_at": tr.updated_at.isoformat(),
        }
        for tr in Transfer.objects.for_workspace(workspace).order_by("created_at", "id")
    ]

    financial_periods = [
        {
            "id": str(fp.id),
            "name": fp.name,
            "kind": fp.kind,
            "start_date": fp.start_date.isoformat(),
            "end_date": fp.end_date.isoformat(),
            "is_active": fp.is_active,
            "created_at": fp.created_at.isoformat(),
            "updated_at": fp.updated_at.isoformat(),
        }
        for fp in FinancialPeriod.objects.for_workspace(workspace).order_by("start_date", "id")
    ]

    budgets = [
        {
            "id": str(b.id),
            "name": b.name,
            "category_id": str(b.category_id),
            "currency_code": b.currency_id,
            "period_type": b.period_type,
            "custom_period_id": str(b.custom_period_id) if b.custom_period_id else None,
            "base_amount_minor": b.base_amount_minor,
            "rollover_enabled": b.rollover_enabled,
            "rollover_cap_minor": b.rollover_cap_minor,
            "is_flexible": b.is_flexible,
            "warn_at_percent": str(b.warn_at_percent),
            "alert_at_percent": str(b.alert_at_percent),
            "is_archived": b.is_archived,
            "starts_on": b.starts_on.isoformat(),
            "ends_on": _serialize_value(b.ends_on),
            "created_at": b.created_at.isoformat(),
            "updated_at": b.updated_at.isoformat(),
        }
        for b in Budget.objects.for_workspace(workspace).order_by("name", "id")
    ]

    budget_periods = [
        {
            "id": str(bp.id),
            "budget_id": str(bp.budget_id),
            "period_start": bp.period_start.isoformat(),
            "period_end": bp.period_end.isoformat(),
            "base_amount_minor": bp.base_amount_minor,
            "rollover_in_minor": bp.rollover_in_minor,
            "spent_minor": bp.spent_minor,
            "rollover_out_minor": bp.rollover_out_minor,
            "status": bp.status,
            "ledger_seq": bp.ledger_seq,
            "computed_at": _serialize_value(bp.computed_at),
            "created_at": bp.created_at.isoformat(),
            "updated_at": bp.updated_at.isoformat(),
        }
        for bp in BudgetPeriod.objects.for_workspace(workspace).order_by("period_start", "id")
    ]

    budget_rollovers = [
        {
            "id": str(br.id),
            "budget_period_id": str(br.budget_period_id),
            "source_period_id": str(br.source_period_id),
            "amount_minor": br.amount_minor,
            "computed_at": br.computed_at.isoformat(),
        }
        for br in BudgetRollover.objects.for_workspace(workspace).order_by("computed_at", "id")
    ]

    savings_goals = [
        {
            "id": str(sg.id),
            "name": sg.name,
            "target_amount_minor": sg.target_amount_minor,
            "currency_code": sg.currency_code,
            "target_date": _serialize_value(sg.target_date),
            "linked_account_id": str(sg.linked_account_id) if sg.linked_account_id else None,
            "strategy": sg.strategy,
            "status": sg.status,
            "notes": sg.notes,
            "is_archived": sg.is_archived,
            "achieved_at": _serialize_value(sg.achieved_at),
            "created_at": sg.created_at.isoformat(),
            "updated_at": sg.updated_at.isoformat(),
        }
        for sg in SavingsGoal.objects.for_workspace(workspace).order_by("created_at", "id")
    ]

    savings_contributions = [
        {
            "id": str(sc.id),
            "goal_id": str(sc.goal_id),
            "account_id": str(sc.account_id),
            "transfer_transaction_id": (
                str(sc.transfer_transaction_id) if sc.transfer_transaction_id else None
            ),
            "kind": sc.kind,
            "amount_minor": sc.amount_minor,
            "currency_code": sc.currency_code,
            "occurred_on": sc.occurred_on.isoformat(),
            "note": sc.note,
            "created_at": sc.created_at.isoformat(),
        }
        for sc in SavingsContribution.objects.for_workspace(workspace).order_by(
            "occurred_on", "created_at", "id"
        )
    ]

    savings_allocations = [
        {
            "id": str(sa.id),
            "goal_id": str(sa.goal_id),
            "account_id": str(sa.account_id),
            "allocated_minor": sa.allocated_minor,
            "currency_code": sa.currency_code,
            "created_at": sa.created_at.isoformat(),
            "updated_at": sa.updated_at.isoformat(),
        }
        for sa in SavingsAllocation.objects.for_workspace(workspace).order_by("created_at", "id")
    ]

    liabilities = [
        {
            "id": str(liab.id),
            "name": liab.name,
            "liability_type": liab.liability_type,
            "currency_code": liab.currency_code,
            "original_principal_minor": liab.original_principal_minor,
            "interest_rate": _serialize_value(liab.interest_rate),
            "interest_type": liab.interest_type,
            "lender": liab.lender,
            "due_day": liab.due_day,
            "next_due_date": _serialize_value(liab.next_due_date),
            "linked_account_id": str(liab.linked_account_id) if liab.linked_account_id else None,
            "ledger_account_id": str(liab.ledger_account_id),
            "status": liab.status,
            "is_archived": liab.is_archived,
            "notes": liab.notes,
            "created_at": liab.created_at.isoformat(),
            "updated_at": liab.updated_at.isoformat(),
        }
        for liab in Liability.objects.for_workspace(workspace).order_by("created_at", "id")
    ]

    debt_repayments = [
        {
            "id": str(dr.id),
            "liability_id": str(dr.liability_id),
            "transaction_id": str(dr.transaction_id),
            "principal_minor": dr.principal_minor,
            "interest_minor": dr.interest_minor,
            "fee_minor": dr.fee_minor,
            "currency_code": dr.currency_code,
            "paid_on": dr.paid_on.isoformat(),
            "note": dr.note,
            "created_at": dr.created_at.isoformat(),
        }
        for dr in DebtRepayment.objects.for_workspace(workspace).order_by("paid_on", "id")
    ]

    debt_interest_records = [
        {
            "id": str(di.id),
            "liability_id": str(di.liability_id),
            "period_start": di.period_start.isoformat(),
            "period_end": di.period_end.isoformat(),
            "amount_minor": di.amount_minor,
            "rate_used": _serialize_value(di.rate_used),
            "interest_type": di.interest_type,
            "posted_transaction_id": (
                str(di.posted_transaction_id) if di.posted_transaction_id else None
            ),
            "note": di.note,
            "created_at": di.created_at.isoformat(),
        }
        for di in DebtInterestRecord.objects.for_workspace(workspace).order_by("period_end", "id")
    ]

    ef_cfg = EmergencyFundConfig.objects.for_workspace(workspace).first()
    emergency_fund_config = (
        {
            "id": str(ef_cfg.id),
            "target_months": ef_cfg.target_months,
            "designated_account_id": (
                str(ef_cfg.designated_account_id) if ef_cfg.designated_account_id else None
            ),
            "designated_goal_id": (
                str(ef_cfg.designated_goal_id) if ef_cfg.designated_goal_id else None
            ),
            "monthly_expense_override_minor": ef_cfg.monthly_expense_override_minor,
            "currency_code": ef_cfg.currency_code,
        }
        if ef_cfg
        else None
    )

    net_worth_snapshots = [
        {
            "id": str(nw.id),
            "as_of_date": nw.as_of_date.isoformat(),
            "reporting_currency_code": nw.reporting_currency_code,
            "assets_minor": nw.assets_minor,
            "liabilities_minor": nw.liabilities_minor,
            "net_worth_minor": nw.net_worth_minor,
            "fx_effect_minor": nw.fx_effect_minor,
            "breakdown": nw.breakdown,
            "rate_policy": nw.rate_policy,
            "rate_set_hash": nw.rate_set_hash,
            "ledger_seq": nw.ledger_seq,
            "computed_at": nw.computed_at.isoformat(),
        }
        for nw in NetWorthSnapshot.objects.for_workspace(workspace).order_by(
            "as_of_date", "reporting_currency_code"
        )
    ]

    recurring_obligations = [
        {
            "id": str(ro.id),
            "name": ro.name,
            "kind": ro.kind,
            "amount_minor": ro.amount_minor,
            "currency_code": ro.currency_code,
            "account_id": str(ro.account_id) if ro.account_id else None,
            "category_id": str(ro.category_id) if ro.category_id else None,
            "cadence": ro.cadence,
            "next_due_date": ro.next_due_date.isoformat(),
            "is_reserved": ro.is_reserved,
            "auto_post": ro.auto_post,
            "is_active": ro.is_active,
            "notes": ro.notes,
            "created_at": ro.created_at.isoformat(),
            "updated_at": ro.updated_at.isoformat(),
        }
        for ro in RecurringObligation.objects.for_workspace(workspace).order_by(
            "next_due_date", "name"
        )
    ]

    notifications = [
        {
            "id": str(n.id),
            "category": n.category,
            "severity": n.severity,
            "title": n.title,
            "body": n.body,
            "data": n.data,
            "dedupe_key": n.dedupe_key,
            "read_at": _serialize_value(n.read_at),
            "created_at": n.created_at.isoformat(),
        }
        for n in Notification.objects.filter(workspace=workspace).order_by("created_at", "id")
    ]

    notification_preferences = [
        {
            "id": str(np.id),
            "category": np.category,
            "in_app": np.in_app,
            "email": np.email,
            "threshold_percent": _serialize_value(np.threshold_percent),
            "quiet_hours_start": _serialize_value(np.quiet_hours_start),
            "quiet_hours_end": _serialize_value(np.quiet_hours_end),
            "digest": np.digest,
            "locked": np.locked,
            "updated_at": np.updated_at.isoformat(),
        }
        for np in NotificationPreference.objects.filter(user=owner).order_by("category")
    ]

    # Summary checksums for exact migration reconciliation
    account_balances_by_id: dict[str, dict[str, Any]] = {}
    balance_totals_by_currency: dict[str, int] = defaultdict(int)
    for acc in Account.objects.for_workspace(workspace).select_related("currency").order_by("id"):
        bal = account_balance(account=acc).amount_minor
        account_balances_by_id[str(acc.id)] = {
            "currency_code": acc.currency_id,
            "balance_minor": bal,
        }
        balance_totals_by_currency[acc.currency_id] += bal

    income_by_currency: dict[str, int] = defaultdict(int)
    expense_by_currency: dict[str, int] = defaultdict(int)
    for row in (
        Transaction.objects.for_workspace(workspace)
        .filter(
            status=TransactionStatus.COMPLETED,
            is_archived=False,
            transaction_type__in=[TransactionType.INCOME, TransactionType.EXPENSE],
        )
        .values("transaction_type", "currency_id")
        .annotate(total=Sum("amount_minor"))
    ):
        if row["transaction_type"] == TransactionType.INCOME:
            income_by_currency[row["currency_id"]] += int(row["total"] or 0)
        else:
            expense_by_currency[row["currency_id"]] += int(row["total"] or 0)

    outstanding_liabilities_by_currency: dict[str, int] = defaultdict(int)
    for liab in Liability.objects.for_workspace(workspace).filter(is_archived=False):
        outstanding = max(0, -postings_balance(ledger_account_id=liab.ledger_account_id))
        outstanding_liabilities_by_currency[liab.currency_code] += outstanding

    archived_tx_count = sum(1 for t in transactions if t["is_archived"])
    posted_je_count = sum(
        1
        for je in journal_entries
        if je["status"] in (JournalEntryStatus.POSTED, JournalEntryStatus.REVERSED)
    )

    summary_checksums = {
        "counts": {
            "accounts": len(accounts),
            "categories": len(categories),
            "tags": len(tags),
            "ledger_accounts": len(ledger_accounts),
            "journal_entries": len(journal_entries),
            "posted_or_reversed_journal_entries": posted_je_count,
            "postings": len(postings),
            "transactions": len(transactions),
            "archived_transactions": archived_tx_count,
            "transaction_splits": len(transaction_splits),
            "transaction_tags": len(transaction_tags),
            "transaction_audits": len(transaction_audits),
            "opening_balances": len(opening_balances),
            "transfers": len(transfers),
            "financial_periods": len(financial_periods),
            "budgets": len(budgets),
            "budget_periods": len(budget_periods),
            "budget_rollovers": len(budget_rollovers),
            "savings_goals": len(savings_goals),
            "savings_contributions": len(savings_contributions),
            "savings_allocations": len(savings_allocations),
            "liabilities": len(liabilities),
            "debt_repayments": len(debt_repayments),
            "debt_interest_records": len(debt_interest_records),
            "net_worth_snapshots": len(net_worth_snapshots),
            "recurring_obligations": len(recurring_obligations),
            "notifications": len(notifications),
        },
        "account_balances": account_balances_by_id,
        "account_balance_totals_by_currency": dict(balance_totals_by_currency),
        "completed_income_by_currency": dict(income_by_currency),
        "completed_expense_by_currency": dict(expense_by_currency),
        "outstanding_liabilities_by_currency": dict(outstanding_liabilities_by_currency),
    }

    return {
        "workspace": {
            "id": str(workspace.id),
            "name": workspace.name,
            "reporting_currency_code": workspace.reporting_currency_id,
            "timezone": workspace.timezone,
            "week_start": workspace.week_start,
            "ledger_seq": workspace.ledger_seq,
            "created_at": workspace.created_at.isoformat(),
            "updated_at": workspace.updated_at.isoformat(),
            "archived_at": _serialize_value(workspace.archived_at),
        },
        "profile": (
            {
                "display_name": profile.display_name,
                "timezone": profile.timezone,
                "locale": profile.locale,
                "reporting_currency_code": profile.reporting_currency_id,
                "week_start": profile.week_start,
                "theme": profile.theme,
                "onboarding_state": profile.onboarding_state,
            }
            if profile
            else {
                "display_name": workspace.name,
                "timezone": workspace.timezone,
                "locale": "en-US",
                "reporting_currency_code": workspace.reporting_currency_id,
                "week_start": workspace.week_start,
                "theme": "dark",
                "onboarding_state": {},
            }
        ),
        "dashboard_layout": (
            {
                "widgets": layout.widgets,
                "version": layout.version,
                "updated_at": layout.updated_at.isoformat(),
            }
            if layout
            else None
        ),
        "currencies": currencies,
        "exchange_rates": exchange_rates,
        "accounts": accounts,
        "categories": categories,
        "tags": tags,
        "ledger_accounts": ledger_accounts,
        "journal_entries": journal_entries,
        "postings": postings,
        "transactions": transactions,
        "transaction_splits": transaction_splits,
        "transaction_tags": transaction_tags,
        "transaction_audits": transaction_audits,
        "opening_balances": opening_balances,
        "transfers": transfers,
        "financial_periods": financial_periods,
        "budgets": budgets,
        "budget_periods": budget_periods,
        "budget_rollovers": budget_rollovers,
        "savings_goals": savings_goals,
        "savings_contributions": savings_contributions,
        "savings_allocations": savings_allocations,
        "liabilities": liabilities,
        "debt_repayments": debt_repayments,
        "debt_interest_records": debt_interest_records,
        "emergency_fund_config": emergency_fund_config,
        "net_worth_snapshots": net_worth_snapshots,
        "recurring_obligations": recurring_obligations,
        "notifications": notifications,
        "notification_preferences": notification_preferences,
        "summary_checksums": summary_checksums,
    }


def build_legacy_export_payload(workspaces: list[Workspace]) -> dict[str, Any]:
    """Assemble the top-level versioned legacy export envelope."""
    return {
        "format": "xakufinance-legacy-export-v1",
        "schema_version": 1,
        "source_app_version": "0.1.0",
        "exported_at": timezone.now().isoformat(),
        "workspaces": [serialize_workspace_v1(ws) for ws in workspaces],
    }


class Command(BaseCommand):
    help = "Export XakuFinance 0.1.0 workspace data to a versioned JSON package."

    def add_arguments(self, parser: Any) -> None:
        parser.add_argument(
            "--workspace-id", type=str, default=None, help="Workspace UUID to export"
        )
        parser.add_argument(
            "--email", type=str, default=None, help="Owner email to select workspace"
        )
        parser.add_argument(
            "--all-workspaces",
            action="store_true",
            help="Export all workspaces in the database",
        )
        parser.add_argument(
            "--output",
            type=str,
            default=None,
            help="Destination JSON file path (writes to stdout if omitted)",
        )

    def handle(self, *args: Any, **options: Any) -> None:
        workspace_id: str | None = options.get("workspace_id")
        email: str | None = options.get("email")
        all_workspaces: bool = bool(options.get("all_workspaces"))
        output_path: str | None = options.get("output")

        selected_count = sum(bool(x) for x in [workspace_id, email, all_workspaces])
        if selected_count == 0:
            raise CommandError("Specify one of --workspace-id, --email, or --all-workspaces.")
        if selected_count > 1:
            raise CommandError("Specify only one of --workspace-id, --email, or --all-workspaces.")

        if all_workspaces:
            workspaces = list(Workspace.objects.select_related("owner").order_by("created_at"))
        elif workspace_id:
            ws = Workspace.objects.select_related("owner").filter(id=workspace_id).first()
            if ws is None:
                raise CommandError(f"Workspace {workspace_id} not found.")
            workspaces = [ws]
        else:
            assert email is not None
            ws = (
                Workspace.objects.select_related("owner")
                .filter(owner__email__iexact=email.strip())
                .first()
            )
            if ws is None:
                raise CommandError(f"Workspace for email '{email}' not found.")
            workspaces = [ws]

        if not workspaces:
            raise CommandError("No workspaces found to export.")

        payload = build_legacy_export_payload(workspaces)
        rendered = json.dumps(payload, indent=2, ensure_ascii=False)

        if output_path:
            dest = Path(output_path)
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_text(rendered, encoding="utf-8")
            self.stdout.write(
                self.style.SUCCESS(
                    f"Exported {len(workspaces)} workspace(s) to {dest}"
                )
            )
        else:
            self.stdout.write(rendered)
