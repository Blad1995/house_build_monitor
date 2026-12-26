from __future__ import annotations

from datetime import date
from decimal import Decimal

import pytest
from httpx import AsyncClient


def _next_year(month: int, day: int) -> str:
    return date(date.today().year + 1, month, day).isoformat()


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
    assert body["summary"]["drawn_percent"] == "100.000"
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

    unknown = await client.post(
        f"/mortgages/{mortgage_id}/payments",
        json={"period_date": "2026-06-15", "paid_on": "2026-06-15"},
    )
    assert unknown.status_code == 422

    annuity = await client.post(
        f"/mortgages/{mortgage_id}/payments",
        json={"period_date": "2026-04-15", "paid_on": "2026-04-20"},
    )
    assert annuity.status_code == 200
    annuity_summary = annuity.json()["summary"]
    assert annuity_summary["principal_paid"] == "498753.12"
    assert annuity_summary["annuity_paid"] == "503753.12"

    missing = await client.delete(f"/mortgages/{mortgage_id}/payments/999999")
    assert missing.status_code == 404


async def test_list_includes_next_unpaid_period_date(
    client: AsyncClient,
    full_drawdown_mortgage: dict,
) -> None:
    mortgage_id = full_drawdown_mortgage["id"]

    listed = await client.get("/mortgages")
    assert listed.status_code == 200
    item = next(row for row in listed.json() if row["id"] == mortgage_id)
    assert item["next_unpaid_period_date"] == "2026-01-15"
    first_unpaid = _schedule_row(full_drawdown_mortgage["schedule"], "2026-01-15")
    assert item["next_unpaid_payment"] == first_unpaid["payment"]
    upcoming = [
        row
        for row in full_drawdown_mortgage["schedule"]
        if row["period_date"] >= date.today().isoformat() and Decimal(row["payment"]) > 0
    ]
    if upcoming:
        assert item["monthly_payment"]["period_date"] == upcoming[0]["period_date"]
        assert item["monthly_payment"]["amount"] == upcoming[0]["payment"]
        if upcoming[0]["period_date"] != first_unpaid["period_date"]:
            assert item["monthly_payment"]["amount"] != item["next_unpaid_payment"]
    else:
        assert item["monthly_payment"] is None

    marked = await client.post(
        f"/mortgages/{mortgage_id}/payments",
        json={"period_date": "2026-01-15", "paid_on": "2026-01-20"},
    )
    assert marked.status_code == 200

    listed_after_mark = await client.get("/mortgages")
    assert listed_after_mark.status_code == 200
    item_after_mark = next(row for row in listed_after_mark.json() if row["id"] == mortgage_id)
    assert item_after_mark["next_unpaid_period_date"] == "2026-02-15"
    feb_unpaid = _schedule_row(full_drawdown_mortgage["schedule"], "2026-02-15")
    assert item_after_mark["next_unpaid_payment"] == feb_unpaid["payment"]

    created = await client.post(
        "/mortgages",
        json={
            "name": "Undrawn list",
            "lender": "Test Bank",
            "contract_principal": "1000000.00",
            "annual_interest_percent": "6.000",
            "start_date": _next_year(1, 15),
            "repayment_start_date": _next_year(4, 15),
            "term_months": 2,
        },
    )
    assert created.status_code == 201
    undrawn_id = created.json()["id"]

    listed_with_undrawn = await client.get("/mortgages")
    assert listed_with_undrawn.status_code == 200
    undrawn_item = next(row for row in listed_with_undrawn.json() if row["id"] == undrawn_id)
    assert undrawn_item["next_unpaid_period_date"] is None
    assert undrawn_item["next_unpaid_payment"] is None
    assert undrawn_item["monthly_payment"] is None


async def test_detail_includes_next_unpaid_payment(
    client: AsyncClient,
    full_drawdown_mortgage: dict,
) -> None:
    mortgage_id = full_drawdown_mortgage["id"]
    detail = await client.get(f"/mortgages/{mortgage_id}")
    assert detail.status_code == 200
    body = detail.json()
    first_unpaid = _schedule_row(body["schedule"], "2026-01-15")
    assert body["next_unpaid_period_date"] == "2026-01-15"
    assert body["next_unpaid_payment"] == first_unpaid["payment"]


async def test_monthly_payment_is_the_next_installment(
    client: AsyncClient,
) -> None:
    start = _next_year(1, 15)
    created = await client.post(
        "/mortgages",
        json={
            "name": "Upcoming loan",
            "lender": "Test Bank",
            "contract_principal": "1000000.00",
            "annual_interest_percent": "6.000",
            "start_date": start,
            "repayment_start_date": _next_year(4, 15),
            "term_months": 2,
        },
    )
    assert created.status_code == 201
    mortgage_id = created.json()["id"]
    assert created.json()["monthly_payment"] is None

    drawn = await client.post(
        f"/mortgages/{mortgage_id}/drawdowns",
        json={"drawn_on": _next_year(1, 10), "amount": "400000.00"},
    )
    assert drawn.status_code == 201
    body = drawn.json()
    first_row = _schedule_row(body["schedule"], start)
    assert body["next_unpaid_period_date"] == start
    assert body["next_unpaid_payment"] == first_row["payment"]
    assert body["monthly_payment"] == {
        "amount": "2000.00",
        "period_date": start,
        "phase": "interest_only",
    }
    assert body["monthly_payment"]["amount"] == first_row["payment"]

    marked = await client.post(
        f"/mortgages/{mortgage_id}/payments",
        json={"period_date": start, "paid_on": start},
    )
    assert marked.status_code == 200
    assert marked.json()["monthly_payment"]["period_date"] == start
    assert marked.json()["monthly_payment"]["amount"] == "2000.00"

    listed = await client.get("/mortgages")
    assert listed.status_code == 200
    item = next(row for row in listed.json() if row["id"] == mortgage_id)
    assert item["next_unpaid_payment"] == "2000.00"
    assert item["monthly_payment"]["amount"] == "2000.00"
    assert item["monthly_payment"]["period_date"] == start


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


async def test_long_annuity_schedule_does_not_go_negative(client: AsyncClient) -> None:
    created = await client.post(
        "/mortgages",
        json={
            "name": "Long annuity",
            "lender": "Test Bank",
            "contract_principal": "100.01",
            "annual_interest_percent": "4.890",
            "start_date": "2026-01-15",
            "repayment_start_date": "2026-01-15",
            "term_months": 600,
        },
    )
    assert created.status_code == 201
    mortgage_id = created.json()["id"]

    drawn = await client.post(
        f"/mortgages/{mortgage_id}/drawdowns",
        json={"drawn_on": "2026-01-01", "amount": "100.01"},
    )
    assert drawn.status_code == 201
    schedule = drawn.json()["schedule"]
    assert len(schedule) == 600
    for row in schedule:
        assert Decimal(row["payment"]) >= 0
        assert Decimal(row["principal_part"]) >= 0
        assert Decimal(row["balance_actual_after"]) >= 0
    assert Decimal(schedule[-1]["balance_actual_after"]) == 0


async def test_full_payoff_without_drawdowns_uses_contract(client: AsyncClient) -> None:
    created = await client.post(
        "/mortgages",
        json={
            "name": "Undrawn contract",
            "lender": "Test Bank",
            "contract_principal": "1000000.00",
            "annual_interest_percent": "6.000",
            "start_date": _next_year(1, 15),
            "repayment_start_date": _next_year(4, 15),
            "term_months": 2,
        },
    )
    assert created.status_code == 201
    summary = created.json()["summary"]
    assert summary["remaining_principal_full"] == "1000000.00"
    assert summary["remaining_principal_actual"] == "0.00"
    assert summary["remaining_to_pay_full"] == "1022506.24"
    assert summary["remaining_to_pay_actual"] == "0.00"


async def test_summary_uses_drawdowns_on_or_before_as_of(client: AsyncClient) -> None:
    created = await client.post(
        "/mortgages",
        json={
            "name": "Future draw",
            "lender": "Test Bank",
            "contract_principal": "1000000.00",
            "annual_interest_percent": "6.000",
            "start_date": _next_year(1, 15),
            "repayment_start_date": _next_year(1, 15),
            "term_months": 2,
        },
    )
    assert created.status_code == 201
    mortgage_id = created.json()["id"]
    drawn = await client.post(
        f"/mortgages/{mortgage_id}/drawdowns",
        json={"drawn_on": _next_year(1, 10), "amount": "400000.00"},
    )
    assert drawn.status_code == 201
    summary = drawn.json()["summary"]
    assert summary["drawn_amount"] == "0.00"
    assert summary["drawn_percent"] == "0.000"
    assert summary["undrawn_amount"] == "1000000.00"
    assert summary["remaining_principal_actual"] == "0.00"


async def test_patch_contract_below_drawdowns_returns_409(
    client: AsyncClient,
    full_drawdown_mortgage: dict,
) -> None:
    mortgage_id = full_drawdown_mortgage["id"]
    lowered = await client.patch(
        f"/mortgages/{mortgage_id}",
        json={"contract_principal": "100.00"},
    )
    assert lowered.status_code == 409

    detail = await client.get(f"/mortgages/{mortgage_id}")
    assert detail.status_code == 200
    assert detail.json()["contract_principal"] == "1000000.00"


async def test_rate_period_fixed_payment_until_period_end_then_calculated_tail(
    client: AsyncClient,
) -> None:
    created = await client.post(
        "/mortgages",
        json={
            "name": "Rate period tail",
            "lender": "Test Bank",
            "contract_principal": "100000.00",
            "annual_interest_percent": "6.000",
            "start_date": "2026-01-15",
            "repayment_start_date": "2026-01-15",
            "term_months": 4,
        },
    )
    assert created.status_code == 201
    mortgage_id = created.json()["id"]
    assert created.json()["scheduled_end_date"] == "2026-04-15"

    drawn = await client.post(
        f"/mortgages/{mortgage_id}/drawdowns",
        json={"drawn_on": "2026-01-10", "amount": "100000.00"},
    )
    assert drawn.status_code == 201

    with_period = await client.post(
        f"/mortgages/{mortgage_id}/rate-periods",
        json={
            "effective_from": "2026-01-15",
            "effective_until": "2026-02-20",
            "annual_interest_percent": "6.000",
            "fixed_monthly_payment": "8000.00",
        },
    )
    assert with_period.status_code == 201
    body = with_period.json()
    assert body["scheduled_end_date"] == "2026-04-15"
    assert len(body["rate_periods"]) == 1

    schedule = body["schedule"]
    jan = _schedule_row(schedule, "2026-01-15")
    feb = _schedule_row(schedule, "2026-02-15")
    mar = _schedule_row(schedule, "2026-03-15")

    assert jan["payment"] == "8000.00"
    assert feb["payment"] == "8000.00"
    assert mar["payment"] != "8000.00"
    assert Decimal(mar["payment"]) > Decimal("8000.00")


async def test_overlapping_rate_periods_return_422(client: AsyncClient) -> None:
    created = await client.post(
        "/mortgages",
        json={
            "name": "Overlap periods",
            "lender": "Test Bank",
            "contract_principal": "100000.00",
            "annual_interest_percent": "6.000",
            "start_date": "2026-01-15",
            "repayment_start_date": "2026-01-15",
            "term_months": 4,
        },
    )
    assert created.status_code == 201
    mortgage_id = created.json()["id"]

    first = await client.post(
        f"/mortgages/{mortgage_id}/rate-periods",
        json={
            "effective_from": "2026-01-15",
            "effective_until": "2026-06-15",
            "annual_interest_percent": "6.000",
            "fixed_monthly_payment": "5000.00",
        },
    )
    assert first.status_code == 201

    overlapping = await client.post(
        f"/mortgages/{mortgage_id}/rate-periods",
        json={
            "effective_from": "2026-03-01",
            "effective_until": "2026-12-31",
            "annual_interest_percent": "5.000",
            "fixed_monthly_payment": "4000.00",
        },
    )
    assert overlapping.status_code == 422


async def test_interest_only_month_inside_rate_period_has_zero_principal(
    client: AsyncClient,
) -> None:
    created = await client.post(
        "/mortgages",
        json={
            "name": "IO inside period",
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

    drawn = await client.post(
        f"/mortgages/{mortgage_id}/drawdowns",
        json={"drawn_on": "2026-01-10", "amount": "400000.00"},
    )
    assert drawn.status_code == 201

    with_period = await client.post(
        f"/mortgages/{mortgage_id}/rate-periods",
        json={
            "effective_from": "2026-01-01",
            "effective_until": "2026-12-31",
            "annual_interest_percent": "6.000",
            "fixed_monthly_payment": "50000.00",
        },
    )
    assert with_period.status_code == 201
    schedule = with_period.json()["schedule"]

    for period_date in ("2026-01-15", "2026-02-15", "2026-03-15"):
        row = _schedule_row(schedule, period_date)
        assert row["principal_part"] == "0.00"
        assert Decimal(row["payment"]) < Decimal("50000.00")


async def test_large_fixed_payment_pays_off_early_with_months_versus_schedule(
    client: AsyncClient,
) -> None:
    created = await client.post(
        "/mortgages",
        json={
            "name": "Early payoff",
            "lender": "Test Bank",
            "contract_principal": "50000.00",
            "annual_interest_percent": "6.000",
            "start_date": "2026-01-15",
            "repayment_start_date": "2026-01-15",
            "term_months": 12,
        },
    )
    assert created.status_code == 201
    mortgage_id = created.json()["id"]
    assert created.json()["scheduled_end_date"] == "2026-12-15"

    drawn = await client.post(
        f"/mortgages/{mortgage_id}/drawdowns",
        json={"drawn_on": "2026-01-10", "amount": "50000.00"},
    )
    assert drawn.status_code == 201

    with_period = await client.post(
        f"/mortgages/{mortgage_id}/rate-periods",
        json={
            "effective_from": "2026-01-15",
            "effective_until": "2026-12-31",
            "annual_interest_percent": "6.000",
            "fixed_monthly_payment": "10000.00",
        },
    )
    assert with_period.status_code == 201
    body = with_period.json()
    assert body["scheduled_end_date"] == "2026-12-15"
    assert body["months_versus_schedule"] is not None
    assert body["months_versus_schedule"] > 0
    assert body["payoff_date"] is not None
    assert body["payoff_date"] < body["scheduled_end_date"]

    payoff_row = _schedule_row(body["schedule"], body["payoff_date"])
    assert Decimal(payoff_row["payment"]) < Decimal("10000.00")
    assert payoff_row["balance_actual_after"] == "0.00"
