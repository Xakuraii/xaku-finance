"""Reproducible XakuFinance 0.1.0 performance baseline benchmark.

Runs against an isolated disposable Django test database (never touching production data).
Invoke with:
  backend\\.venv\\Scripts\\python.exe benchmarks\\baseline_v0_1_0.py
"""

from __future__ import annotations

import ctypes
import ctypes.wintypes
import json
import os
import statistics
import sys
import time
from datetime import date, timedelta
from decimal import Decimal
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
BACKEND_DIR = REPO_ROOT / "backend"
sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.test")


class PROCESS_MEMORY_COUNTERS(ctypes.Structure):
    _fields_ = [
        ("cb", ctypes.wintypes.DWORD),
        ("PageFaultCount", ctypes.wintypes.DWORD),
        ("PeakWorkingSetSize", ctypes.c_size_t),
        ("WorkingSetSize", ctypes.c_size_t),
        ("QuotaPeakPagedPoolUsage", ctypes.c_size_t),
        ("QuotaPagedPoolUsage", ctypes.c_size_t),
        ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t),
        ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
        ("PagefileUsage", ctypes.c_size_t),
        ("PeakPagefileUsage", ctypes.c_size_t),
    ]


def get_rss_mb() -> tuple[float, float]:
    """Return (current_rss_mb, peak_rss_mb) for the current Windows process."""
    counters = PROCESS_MEMORY_COUNTERS()
    counters.cb = ctypes.sizeof(PROCESS_MEMORY_COUNTERS)
    k32 = ctypes.windll.kernel32
    k32.GetCurrentProcess.restype = ctypes.wintypes.HANDLE
    k32.K32GetProcessMemoryInfo.argtypes = [
        ctypes.wintypes.HANDLE,
        ctypes.POINTER(PROCESS_MEMORY_COUNTERS),
        ctypes.wintypes.DWORD,
    ]
    k32.K32GetProcessMemoryInfo.restype = ctypes.wintypes.BOOL
    proc = k32.GetCurrentProcess()
    ok = k32.K32GetProcessMemoryInfo(proc, ctypes.byref(counters), counters.cb)
    if not ok:
        return (0.0, 0.0)
    return (
        round(counters.WorkingSetSize / (1024 * 1024), 2),
        round(counters.PeakWorkingSetSize / (1024 * 1024), 2),
    )


def summarize_ms(samples_ms: list[float]) -> dict[str, float]:
    sorted_s = sorted(samples_ms)
    n = len(sorted_s)
    p95_idx = min(n - 1, max(0, int(0.95 * n)))
    return {
        "n": n,
        "min_ms": round(sorted_s[0], 3),
        "p50_ms": round(statistics.median(sorted_s), 3),
        "p95_ms": round(sorted_s[p95_idx], 3),
        "mean_ms": round(statistics.mean(sorted_s), 3),
        "max_ms": round(sorted_s[-1], 3),
    }


def measure_op(fn: Any, iterations: int = 15, warmup: int = 2) -> dict[str, float]:
    for _ in range(warmup):
        fn()
    samples: list[float] = []
    for _ in range(iterations):
        t0 = time.perf_counter()
        fn()
        samples.append((time.perf_counter() - t0) * 1000.0)
    return summarize_ms(samples)


def seed_transactions(
    *,
    ws: Any,
    user: Any,
    accounts: list[Any],
    expense_cats: list[Any],
    income_cat: Any,
    count: int,
    start_index: int = 0,
) -> None:
    from apps.transactions.services.create import create_transaction

    base_day = date(2026, 6, 1)
    for i in range(start_index, start_index + count):
        is_income = i % 10 == 0
        acc = accounts[i % len(accounts)]
        occurred = base_day + timedelta(days=(i % 180))
        if is_income:
            amt = "1250.00" if acc.currency_id == "USD" else "5125000.00"
            create_transaction(
                workspace=ws,
                actor=user,
                kind="income",
                account_id=acc.id,
                amount=amt,
                currency=acc.currency_id,
                occurred_on=occurred,
                title=f"Payroll Deposit #{i}",
                category_id=income_cat.id,
                merchant="Client Studio",
            )
        else:
            amt = f"{10 + (i % 90)}.{(i % 99):02d}" if acc.currency_id == "USD" else f"{15000 + (i % 50) * 500}.00"
            cat = expense_cats[i % len(expense_cats)]
            create_transaction(
                workspace=ws,
                actor=user,
                kind="expense",
                account_id=acc.id,
                amount=amt,
                currency=acc.currency_id,
                occurred_on=occurred,
                title=f"Merchant Purchase #{i}",
                category_id=cat.id,
                merchant=f"Vendor-{i % 25}",
                necessity=["essential", "important", "lifestyle", "unplanned"][i % 4],
            )


def run_suite_for_scale(
    *,
    ws: Any,
    user: Any,
    accounts: list[Any],
    expense_cats: list[Any],
    label: str,
) -> dict[str, Any]:
    from django.db.models import Q

    from apps.accounts.selectors import account_balance
    from apps.analytics.net_worth import calculate_net_worth
    from apps.analytics.reports import (
        get_cash_flow_statement,
        get_category_report,
        get_income_expense_report,
    )
    from apps.transactions.models import Transaction
    from apps.transactions.services.create import create_transaction
    from apps.workspaces.services.dashboard import assemble_dashboard

    primary_acc = accounts[0]
    primary_cat = expense_cats[0]
    start_d = date(2026, 1, 1)
    end_d = date(2026, 12, 31)

    tx_counter = {"n": 0}

    def op_create_tx() -> None:
        tx_counter["n"] += 1
        create_transaction(
            workspace=ws,
            actor=user,
            kind="expense",
            account_id=primary_acc.id,
            amount="19.99",
            currency=primary_acc.currency_id,
            occurred_on=date(2026, 12, 1),
            title=f"Bench Tx {label} #{tx_counter['n']}",
            category_id=primary_cat.id,
            merchant="BenchMart",
        )

    def op_account_balance() -> None:
        account_balance(account=primary_acc)

    def op_dashboard() -> None:
        assemble_dashboard(
            user=user,
            workspace=ws,
            period_type="calendar_month",
            currency_code="USD",
            as_of=date(2026, 12, 7),
        )

    def op_tx_search() -> None:
        list(
            Transaction.objects.filter(workspace=ws, is_archived=False)
            .filter(
                Q(title__icontains="Purchase #42")
                | Q(merchant__icontains="Vendor-5")
                | Q(description__icontains="Purchase")
            )
            .select_related("account", "category", "currency")
            .prefetch_related("splits__category", "tagged_items__tag")
            .order_by("-occurred_on", "-created_at")[:50]
        )

    def op_income_expense_report() -> None:
        get_income_expense_report(ws, start_d, end_d, "USD")

    def op_category_report() -> None:
        get_category_report(ws, start_d, end_d, "USD")

    def op_cash_flow() -> None:
        get_cash_flow_statement(ws, start_d, end_d, "USD")

    def op_net_worth() -> None:
        calculate_net_worth(ws, as_of=date(2026, 12, 7), currency_code="USD")

    results = {
        "tx_count": Transaction.objects.filter(workspace=ws).count(),
        "create_transaction": measure_op(op_create_tx, iterations=20, warmup=3),
        "account_balance": measure_op(op_account_balance, iterations=20, warmup=3),
        "assemble_dashboard": measure_op(op_dashboard, iterations=15, warmup=2),
        "transaction_search_filter": measure_op(op_tx_search, iterations=20, warmup=3),
        "report_income_expense": measure_op(op_income_expense_report, iterations=15, warmup=2),
        "report_category": measure_op(op_category_report, iterations=15, warmup=2),
        "report_cash_flow": measure_op(op_cash_flow, iterations=15, warmup=2),
        "calculate_net_worth": measure_op(op_net_worth, iterations=15, warmup=2),
    }
    rss_cur, rss_peak = get_rss_mb()
    results["rss_current_mb"] = rss_cur
    results["rss_peak_mb"] = rss_peak
    return results


def main() -> None:
    t_setup_0 = time.perf_counter()
    import django

    django.setup()
    django_setup_ms = (time.perf_counter() - t_setup_0) * 1000.0
    idle_rss_mb, _ = get_rss_mb()

    from django.core.management import call_command
    from django.test.utils import setup_databases, teardown_databases

    old_cfg = setup_databases(verbosity=0, interactive=False)
    try:
        from apps.accounts.models import Account
        from apps.categories.models import Category, CategoryKind
        from apps.common.models import Currency
        from apps.imports.services.commit import commit_import_job
        from apps.imports.services.duplicate import detect_duplicates
        from apps.imports.services.parser import stage_csv_import
        from apps.workspaces.models import Workspace

        Currency.objects.get_or_create(
            code="USD", defaults={"name": "US Dollar", "symbol": "$", "minor_unit": 2}
        )
        Currency.objects.get_or_create(
            code="KHR", defaults={"name": "Cambodian Riel", "symbol": "៛", "minor_unit": 2}
        )

        call_command("seed_workspace", email="bench@example.test", password="BenchPassword123!")
        ws = Workspace.objects.select_related("owner").get(owner__email="bench@example.test")
        user = ws.owner
        accounts = list(Account.objects.filter(workspace=ws, is_archived=False).order_by("id"))
        expense_cats = list(
            Category.objects.filter(workspace=ws, kind=CategoryKind.EXPENSE, is_archived=False)
        )
        income_cat = Category.objects.filter(
            workspace=ws, kind=CategoryKind.INCOME, is_archived=False
        ).first()

        # Scale 1: ~1,000 transactions
        existing = ws.transactions_transactions.count()
        needed_1k = max(0, 1000 - existing)
        t_seed1 = time.perf_counter()
        seed_transactions(
            ws=ws,
            user=user,
            accounts=accounts,
            expense_cats=expense_cats,
            income_cat=income_cat,
            count=needed_1k,
            start_index=0,
        )
        seed_1k_ms = (time.perf_counter() - t_seed1) * 1000.0
        scale_1k = run_suite_for_scale(
            ws=ws, user=user, accounts=accounts, expense_cats=expense_cats, label="1k"
        )

        # Scale 2: 10,000 transactions
        current_count = ws.transactions_transactions.count()
        needed_10k = max(0, 10000 - current_count)
        t_seed10 = time.perf_counter()
        seed_transactions(
            ws=ws,
            user=user,
            accounts=accounts,
            expense_cats=expense_cats,
            income_cat=income_cat,
            count=needed_10k,
            start_index=1000,
        )
        seed_10k_ms = (time.perf_counter() - t_seed10) * 1000.0
        scale_10k = run_suite_for_scale(
            ws=ws, user=user, accounts=accounts, expense_cats=expense_cats, label="10k"
        )

        # Bulk CSV import benchmark (1,000 rows against 10k DB)
        csv_lines = ["date,amount,title,category,notes"]
        for i in range(1000):
            d = (date(2026, 10, 1) + timedelta(days=i % 60)).isoformat()
            amt = f"-{(12 + (i % 70))}.{(i % 99):02d}"
            csv_lines.append(f"{d},{amt},CSV Import Merchant #{i},Dining,batch import")
        csv_bytes = "\n".join(csv_lines).encode("utf-8")

        t_imp_stage = time.perf_counter()
        job = stage_csv_import(
            workspace=ws,
            account=accounts[0],
            actor=user,
            file_name="bench_1000.csv",
            file_bytes=csv_bytes,
        )
        stage_ms = (time.perf_counter() - t_imp_stage) * 1000.0

        t_imp_dup = time.perf_counter()
        dup_count = detect_duplicates(job)
        dup_ms = (time.perf_counter() - t_imp_dup) * 1000.0

        t_imp_commit = time.perf_counter()
        # Resolve any accidental duplicates as skip so commit proceeds
        from apps.imports.models import DuplicateCandidate, DuplicateCandidateDecision
        from apps.imports.services.commit import resolve_duplicate_candidate

        for cand in DuplicateCandidate.objects.filter(
            import_record__import_job=job, decision=DuplicateCandidateDecision.PENDING
        ):
            resolve_duplicate_candidate(
                workspace=ws, actor=user, candidate_id=cand.id, decision="skip"
            )
        committed_job = commit_import_job(workspace=ws, actor=user, import_job_id=job.id)
        commit_ms = (time.perf_counter() - t_imp_commit) * 1000.0

        peak_rss_mb, final_peak_rss_mb = get_rss_mb()

        report = {
            "django_setup_ms": round(django_setup_ms, 2),
            "idle_rss_mb": idle_rss_mb,
            "final_rss_mb": peak_rss_mb,
            "peak_rss_mb": final_peak_rss_mb,
            "seed_1k_ms": round(seed_1k_ms, 2),
            "seed_10k_ms": round(seed_10k_ms, 2),
            "scale_1k": scale_1k,
            "scale_10k": scale_10k,
            "csv_import_1000_rows": {
                "stage_ms": round(stage_ms, 2),
                "detect_duplicates_ms": round(dup_ms, 2),
                "duplicate_count": dup_count,
                "commit_ms": round(commit_ms, 2),
                "total_ms": round(stage_ms + dup_ms + commit_ms, 2),
                "imported_count": committed_job.imported_count,
            },
        }
        print(json.dumps(report, indent=2))
    finally:
        teardown_databases(old_cfg, verbosity=0)


if __name__ == "__main__":
    main()
