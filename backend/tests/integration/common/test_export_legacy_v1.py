"""Tests for the read-only XakuFinance 0.1.0 -> 1.0.0 legacy migration exporter."""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from django.core.management import call_command
from django.core.management.base import CommandError

from apps.accounts.models import Account
from apps.accounts.selectors import account_balance
from apps.workspaces.models import Workspace


@pytest.mark.django_db
def test_export_legacy_v1_produces_valid_package_without_auth_secrets(tmp_path: Path) -> None:
    test_email = "fixture-seed@example.test"
    call_command("seed_workspace", email=test_email, password="FixturePassword123!")

    out_file = tmp_path / "legacy_export.json"
    call_command("export_legacy_v1", email=test_email, output=str(out_file))

    assert out_file.exists()
    raw_text = out_file.read_text(encoding="utf-8")
    payload = json.loads(raw_text)

    assert payload["format"] == "xakufinance-legacy-export-v1"
    assert payload["schema_version"] == 1
    assert payload["source_app_version"] == "0.1.0"
    assert len(payload["workspaces"]) == 1

    ws_data = payload["workspaces"][0]
    ws = Workspace.objects.get(owner__email=test_email)
    assert ws_data["workspace"]["id"] == str(ws.id)
    assert ws_data["workspace"]["reporting_currency_code"] == ws.reporting_currency_id

    # Must contain zero auth secrets or credential tables
    forbidden_keys = {
        "password",
        "refresh_jti",
        "secret_ciphertext",
        "code_hash",
        "token_hash",
        "mfa_challenge",
        "two_factor_config",
        "user_session",
        "social_identity",
    }
    assert forbidden_keys.isdisjoint(set(ws_data.keys()))
    assert forbidden_keys.isdisjoint(set(ws_data["profile"].keys()))
    assert test_email not in raw_text

    # Checksums reconcile with live DB state
    checksums = ws_data["summary_checksums"]
    counts = checksums["counts"]
    assert counts["accounts"] == len(ws_data["accounts"]) > 0
    assert counts["transactions"] == len(ws_data["transactions"]) > 0
    assert counts["journal_entries"] == len(ws_data["journal_entries"]) > 0
    assert counts["postings"] == len(ws_data["postings"]) > 0
    assert counts["budgets"] == len(ws_data["budgets"]) > 0
    assert counts["savings_goals"] == len(ws_data["savings_goals"]) > 0
    assert counts["liabilities"] == len(ws_data["liabilities"]) > 0

    for acc in Account.objects.for_workspace(ws):
        expected_bal = account_balance(account=acc).amount_minor
        exported_bal = checksums["account_balances"][str(acc.id)]["balance_minor"]
        assert exported_bal == expected_bal


@pytest.mark.django_db
def test_export_legacy_v1_by_workspace_id_and_error_cases(tmp_path: Path) -> None:
    test_email = "fixture-ws-id@example.test"
    call_command("seed_workspace", email=test_email, password="FixturePassword123!")
    ws = Workspace.objects.get(owner__email=test_email)

    out_file = tmp_path / "by_id.json"
    call_command("export_legacy_v1", workspace_id=str(ws.id), output=str(out_file))
    payload = json.loads(out_file.read_text(encoding="utf-8"))
    assert len(payload["workspaces"]) == 1
    assert payload["workspaces"][0]["workspace"]["id"] == str(ws.id)

    with pytest.raises(CommandError):
        call_command("export_legacy_v1")

    with pytest.raises(CommandError):
        call_command("export_legacy_v1", email="missing@example.test")
