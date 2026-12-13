from __future__ import annotations

from decimal import Decimal

import pytest
from httpx import AsyncClient


def _schedule_row(schedule: list[dict], period_date: str) -> dict:
    for row in schedule:
        if row["period_date"] == period_date:
            return row
    dates = [row["period_date"] for row in schedule]
    raise AssertionError(f"no schedule row for {period_date}; have {dates}")


@pytest.fixture
async def full_drawdown_mortgage(client: AsyncClient) -> dict:
    """Mortgage from the plan: 1M contract, two drawdowns, five schedule months."""
    created = await client.post(
        "/mortgages",
        json={
            "name": "Construction loan",
            "lender": "Test Bank",
            "contract_principal": "1000000.00",
            "annual_interest_percent": "6.000",
            "start_date": "2026-01-15",
            "repayment_start_date": "2026-04-15",
            "term_months": 2,
        },
    )
    assert created.status_code == 201
    mortgage_id = created.json()["id"]

    first_dd = await client.post(
        f"/mortgages/{mortgage_id}/drawdowns",
        json={"drawn_on": "2026-01-10", "amount": "400000.00"},
    )
    assert first_dd.status_code == 201

    second_dd = await client.post(
        f"/mortgages/{mortgage_id}/drawdowns",
        json={"drawn_on": "2026-03-10", "amount": "600000.00"},
    )
    assert second_dd.status_code == 201
    return second_dd.json()


async def test_schedule_rows_match_drawdown_scenario(
    full_drawdown_mortgage: dict,
) -> None:
    schedule = full_drawdown_mortgage["schedule"]
    jan = _schedule_row(schedule, "2026-01-15")
    assert jan["interest"] == "2000.00"
    assert jan["principal_part"] == "0.00"
    assert jan["payment"] == "2000.00"

    feb = _schedule_row(schedule, "2026-02-15")
    assert feb["interest"] == "2000.00"
    assert feb["principal_part"] == "0.00"
    assert feb["payment"] == "2000.00"

    mar = _schedule_row(schedule, "2026-03-15")
    assert mar["interest"] == "5000.00"
    assert mar["principal_part"] == "0.00"
    assert mar["payment"] == "5000.00"

    apr = _schedule_row(schedule, "2026-04-15")
    assert apr["interest"] == "5000.00"
    assert apr["principal_part"] == "498753.12"
    assert apr["payment"] == "503753.12"
    assert apr["balance_actual_after"] == "501246.88"
    assert apr["balance_full_after"] == "501246.88"

    may = _schedule_row(schedule, "2026-05-15")
    assert may["interest"] == "2506.23"
    assert may["principal_part"] == "501246.88"
    assert may["payment"] == "503753.11"


async def test_drawdown_sum_over_contract_returns_409_and_sum_unchanged(
    client: AsyncClient,
    full_drawdown_mortgage: dict,
) -> None:
    mortgage_id = full_drawdown_mortgage["id"]
    over = await client.post(
        f"/mortgages/{mortgage_id}/drawdowns",
        json={"drawn_on": "2026-03-11", "amount": "1.00"},
    )
    assert over.status_code == 409

    detail = await client.get(f"/mortgages/{mortgage_id}")
    assert detail.status_code == 200
    body = detail.json()
    assert body["summary"]["drawn_amount"] == "1000000.00"
    drawn_sum = sum(Decimal(d["amount"]) for d in body["drawdowns"])
    assert drawn_sum == Decimal("1000000.00")


async def test_off_grid_repayment_start_returns_422(client: AsyncClient) -> None:
    response = await client.post(
        "/mortgages",
        json={
            "name": "Bad grid",
            "lender": "Test Bank",
            "contract_principal": "1000000.00",
            "annual_interest_percent": "6.000",
            "start_date": "2026-01-15",
            "repayment_start_date": "2026-04-16",
            "term_months": 2,
        },
    )
    assert response.status_code == 422


async def test_mark_payment_paid_updates_summary_and_clear_resets(
    client: AsyncClient,
    full_drawdown_mortgage: dict,
) -> None:
    mortgage_id = full_drawdown_mortgage["id"]

    marked = await client.post(
        f"/mortgages/{mortgage_id}/payments",
        json={"period_date": "2026-01-15", "paid_on": "2026-01-20"},
    )
    assert marked.status_code == 200
    body = marked.json()
    assert body["summary"]["interest_paid"] == "2000.00"
    assert body["summary"]["annuity_paid"] == "0.00"
    row = _schedule_row(body["schedule"], "2026-01-15")
    assert row["paid_on"] == "2026-01-20"
    payment_id = row["payment_id"]
    assert payment_id is not None

    cleared = await client.delete(
        f"/mortgages/{mortgage_id}/payments/{payment_id}",
    )
    assert cleared.status_code == 200
    assert cleared.json()["summary"]["interest_paid"] == "0.00"
    cleared_row = _schedule_row(cleared.json()["schedule"], "2026-01-15")
    assert cleared_row["payment_id"] is None
    assert cleared_row["paid_on"] is None


async def test_partial_drawdown_annuity_from_start(client: AsyncClient) -> None:
    created = await client.post(
        "/mortgages",
        json={
            "name": "Partial draw",
            "lender": "Test Bank",
            "contract_principal": "1000000.00",
            "annual_interest_percent": "6.000",
            "start_date": "2026-12-15",
            "repayment_start_date": "2026-12-15",
            "term_months": 2,
        },
    )
    assert created.status_code == 201
    mortgage_id = created.json()["id"]

    draw = await client.post(
        f"/mortgages/{mortgage_id}/drawdowns",
        json={"drawn_on": "2026-12-10", "amount": "400000.00"},
    )
    assert draw.status_code == 201
    body = draw.json()
    summary = body["summary"]
    assert summary["remaining_principal_full"] == "1000000.00"
    assert summary["remaining_principal_actual"] == "400000.00"

    first = _schedule_row(body["schedule"], "2026-12-15")
    assert first["payment"] == "201501.25"
