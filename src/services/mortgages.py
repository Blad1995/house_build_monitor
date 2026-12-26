from __future__ import annotations

from datetime import date, timedelta
from decimal import Decimal

from loguru import logger
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from database import models as db
from database.converter import mortgage_to_domain
from models.mortgage import (
    DrawdownUpdate,
    MonthlyPayment,
    Mortgage,
    MortgageDetail,
    MortgageDrawdown,
    MortgagePaymentMark,
    MortgageRatePeriod,
    MortgageSchedule,
    MortgageSummary,
    MortgageUpdate,
    NewDrawdown,
    NewMortgage,
    NewMortgagePayment,
    NewRatePeriod,
    RatePeriodUpdate,
    ScheduleRow,
    UnmatchedPaidMark,
    drawn_percent,
    month_index,
    schedule_due_date,
)
from models.price import quantize_price

PHASE_INTEREST_ONLY = "interest_only"
PHASE_ANNUITY = "annuity"


class MortgageNotFoundError(Exception):
    """The requested mortgage id does not exist in the database."""


class DrawdownNotFoundError(Exception):
    """The requested mortgage drawdown id does not exist for the mortgage."""


class DrawdownExceedsContractError(Exception):
    """Drawdowns would sum to more than the mortgage contract principal."""


class InvalidMortgageDatesError(Exception):
    """Repayment start is off the schedule grid or a drawdown is after the last due date."""


class UnknownScheduleDateError(Exception):
    """A paid mark uses a due date that is not on the calculated schedule."""


class PaymentMarkNotFoundError(Exception):
    """The requested mortgage payment mark id does not exist for the mortgage."""


class RatePeriodNotFoundError(Exception):
    """The requested mortgage rate period id does not exist for the mortgage."""


class InvalidRatePeriodsError(Exception):
    """Stored rate periods overlap or have a gap before the last effective_until."""


def monthly_annuity(balance: Decimal, monthly_rate: Decimal, months_left: int) -> Decimal:
    if balance == 0 or months_left <= 0:
        return quantize_price(Decimal(0))
    if monthly_rate == 0:
        return quantize_price(balance / Decimal(months_left))
    growth = (Decimal(1) + monthly_rate) ** months_left
    raw = balance * monthly_rate * growth / (growth - Decimal(1))
    return quantize_price(raw)


def _require_month_index(start_date: date, candidate: date) -> int:
    index = month_index(start_date=start_date, candidate=candidate)
    if index is None:
        msg = "date is not on the monthly schedule grid"
        raise InvalidMortgageDatesError(msg)
    return index


def _last_schedule_due_date(
    start_date: date,
    repayment_start_date: date,
    term_months: int,
) -> date:
    repayment_index = _require_month_index(
        start_date=start_date,
        candidate=repayment_start_date,
    )
    last_index = repayment_index + term_months - 1
    return schedule_due_date(start_date=start_date, months_after_start=last_index)


def _sum_drawdowns_on_or_before(drawdowns: list[MortgageDrawdown], as_of: date) -> Decimal:
    total = sum(
        (drawdown.amount for drawdown in drawdowns if drawdown.drawn_on <= as_of),
        Decimal(0),
    )
    return quantize_price(total)


def _remaining_to_pay_full(
    *,
    contract_principal: Decimal,
    monthly_rate: Decimal,
    start_date: date,
    repayment_month_index: int,
    term_months: int,
    as_of: date,
) -> Decimal:
    """Estimate principal plus interest still due on the full contract.

    Drawdowns are ignored. Before annuity starts, each interest-only due still
    ahead is ``P × r``, plus one annuity payment for every term month. From the
    annuity start, the total is the annuity for the months still left. Past the
    last due date the total is zero. Cent-level drift is acceptable.
    """
    last_index = repayment_month_index + term_months - 1
    last_due = schedule_due_date(start_date=start_date, months_after_start=last_index)
    if as_of > last_due:
        return quantize_price(Decimal(0))

    first_index = 0
    while first_index <= last_index:
        due = schedule_due_date(start_date=start_date, months_after_start=first_index)
        if due >= as_of:
            break
        first_index += 1

    if first_index >= repayment_month_index:
        months_left = last_index - first_index + 1
        annuity = monthly_annuity(
            balance=contract_principal,
            monthly_rate=monthly_rate,
            months_left=months_left,
        )
        return quantize_price(annuity * Decimal(months_left))

    interest_only_months = repayment_month_index - first_index
    interest = quantize_price(contract_principal * monthly_rate)
    annuity = monthly_annuity(
        balance=contract_principal,
        monthly_rate=monthly_rate,
        months_left=term_months,
    )
    return quantize_price(interest * Decimal(interest_only_months) + annuity * Decimal(term_months))


_MAX_SCHEDULE_STEPS = 600


def _rate_period_for_due_date(
    rate_periods: list[MortgageRatePeriod],
    period_date: date,
) -> MortgageRatePeriod | None:
    for period in rate_periods:
        if period.effective_from <= period_date <= period.effective_until:
            return period
    return None


def _last_rate_period(rate_periods: list[MortgageRatePeriod]) -> MortgageRatePeriod:
    return max(rate_periods, key=lambda period: (period.effective_until, period.id))


def _all_drawdowns_on_or_before(drawdowns: list[MortgageDrawdown], period_date: date) -> bool:
    return all(drawdown.drawn_on <= period_date for drawdown in drawdowns)


def _future_payments_from_rows(rows: list[ScheduleRow], as_of: date) -> Decimal:
    total = sum(
        (row.payment for row in rows if row.period_date >= as_of),
        Decimal(0),
    )
    return quantize_price(total)


def _remaining_to_pay_full_with_rate_periods(
    *,
    contract_principal: Decimal,
    annual_interest_percent: Decimal,
    start_date: date,
    repayment_start_date: date,
    term_months: int,
    rate_periods: list[MortgageRatePeriod],
    as_of: date,
) -> Decimal:
    synthetic_drawdown = MortgageDrawdown(
        id=0,
        mortgage_id=0,
        drawn_on=start_date,
        amount=contract_principal,
        note=None,
    )
    rows = _walk_rate_period_schedule(
        contract_principal=contract_principal,
        annual_interest_percent=annual_interest_percent,
        start_date=start_date,
        repayment_start_date=repayment_start_date,
        term_months=term_months,
        drawdowns=[synthetic_drawdown],
        rate_periods=rate_periods,
    )
    return _future_payments_from_rows(rows=rows, as_of=as_of)


def _payoff_versus_schedule(
    *,
    rows: list[ScheduleRow],
    start_date: date,
    scheduled_end_date: date,
) -> tuple[date | None, int | None]:
    if not rows:
        return None, None
    if rows[-1].balance_actual_after > 0:
        return None, None
    scheduled_end_index = _require_month_index(
        start_date=start_date,
        candidate=scheduled_end_date,
    )
    payoff_index: int | None = None
    payoff_date: date | None = None
    for row in rows:
        if row.drawn_amount <= 0:
            continue
        balance_before = quantize_price(row.balance_actual_after + row.principal_part)
        if balance_before > 0 and row.balance_actual_after <= 0:
            payoff_index = _require_month_index(
                start_date=start_date,
                candidate=row.period_date,
            )
            payoff_date = row.period_date
    if payoff_index is None or payoff_date is None:
        return None, None
    return payoff_date, scheduled_end_index - payoff_index


def _finalize_mortgage_schedule(
    *,
    rows: list[ScheduleRow],
    payment_marks: list[MortgagePaymentMark],
    as_of: date,
    contract_principal: Decimal,
    drawdowns: list[MortgageDrawdown],
    remaining_to_pay_full_amount: Decimal,
) -> MortgageSchedule:
    schedule_dates = {row.period_date for row in rows}
    unmatched_paid_dates = sorted(
        (
            UnmatchedPaidMark(payment_id=mark.id, period_date=mark.period_date)
            for mark in payment_marks
            if mark.period_date not in schedule_dates
        ),
        key=lambda mark: (mark.period_date, mark.payment_id),
    )

    interest_paid = Decimal(0)
    principal_paid = Decimal(0)
    annuity_paid = Decimal(0)
    for row in rows:
        if row.paid_on is None:
            continue
        interest_paid += row.interest
        principal_paid += row.principal_part
        if row.phase == PHASE_ANNUITY:
            annuity_paid += row.payment

    interest_paid = quantize_price(interest_paid)
    principal_paid = quantize_price(principal_paid)
    annuity_paid = quantize_price(annuity_paid)

    drawn_amount = _sum_drawdowns_on_or_before(drawdowns=drawdowns, as_of=as_of)
    principal_repaid_before = quantize_price(
        sum(
            (row.principal_part for row in rows if row.period_date < as_of),
            Decimal(0),
        )
    )
    remaining_principal_actual = quantize_price(drawn_amount - principal_repaid_before)
    remaining_principal_full = quantize_price(contract_principal - principal_repaid_before)

    remaining_to_pay_actual = quantize_price(
        sum((row.payment for row in rows if row.period_date >= as_of), Decimal(0))
    )

    summary = MortgageSummary(
        drawn_amount=drawn_amount,
        drawn_percent=drawn_percent(
            drawn_amount=drawn_amount,
            contract_principal=contract_principal,
        ),
        undrawn_amount=quantize_price(contract_principal - drawn_amount),
        interest_paid=interest_paid,
        principal_paid=principal_paid,
        annuity_paid=annuity_paid,
        remaining_principal_actual=remaining_principal_actual,
        remaining_principal_full=remaining_principal_full,
        remaining_to_pay_actual=remaining_to_pay_actual,
        remaining_to_pay_full=remaining_to_pay_full_amount,
    )

    return MortgageSchedule(rows=rows, summary=summary, unmatched_paid_dates=unmatched_paid_dates)


def build_schedule(
    *,
    contract_principal: Decimal,
    annual_interest_percent: Decimal,
    start_date: date,
    repayment_start_date: date,
    term_months: int,
    drawdowns: list[MortgageDrawdown],
    payment_marks: list[MortgagePaymentMark],
    as_of: date | None = None,
    rate_periods: list[MortgageRatePeriod] | None = None,
) -> MortgageSchedule:
    """Calculate schedule rows and summary figures for a mortgage contract."""
    if as_of is None:
        as_of = date.today()
    periods = rate_periods if rate_periods is not None else []
    if periods:
        return _build_schedule_with_rate_periods(
            contract_principal=contract_principal,
            annual_interest_percent=annual_interest_percent,
            start_date=start_date,
            repayment_start_date=repayment_start_date,
            term_months=term_months,
            drawdowns=drawdowns,
            payment_marks=payment_marks,
            rate_periods=periods,
            as_of=as_of,
        )
    return _build_schedule_without_rate_periods(
        contract_principal=contract_principal,
        annual_interest_percent=annual_interest_percent,
        start_date=start_date,
        repayment_start_date=repayment_start_date,
        term_months=term_months,
        drawdowns=drawdowns,
        payment_marks=payment_marks,
        as_of=as_of,
    )


def _build_schedule_without_rate_periods(
    *,
    contract_principal: Decimal,
    annual_interest_percent: Decimal,
    start_date: date,
    repayment_start_date: date,
    term_months: int,
    drawdowns: list[MortgageDrawdown],
    payment_marks: list[MortgagePaymentMark],
    as_of: date,
) -> MortgageSchedule:
    monthly_rate = annual_interest_percent / Decimal(100) / Decimal(12)
    repayment_month_index = _require_month_index(
        start_date=start_date,
        candidate=repayment_start_date,
    )
    last_month_index = repayment_month_index + term_months - 1
    paid_on_by_period = {mark.period_date: mark.paid_on for mark in payment_marks}
    payment_id_by_period = {mark.period_date: mark.id for mark in payment_marks}

    principal_repaid = Decimal(0)
    previous_drawn = Decimal(0)
    current_annuity: Decimal | None = None
    rows: list[ScheduleRow] = []
    remaining_to_pay_actual = Decimal(0)

    step = 0
    while step <= last_month_index:
        period_date = schedule_due_date(start_date=start_date, months_after_start=step)
        drawn_amount = _sum_drawdowns_on_or_before(drawdowns=drawdowns, as_of=period_date)
        if drawn_amount <= 0:
            step += 1
            continue

        balance_actual = drawn_amount - principal_repaid
        balance_full = contract_principal - principal_repaid

        is_annuity = period_date >= repayment_start_date
        phase = PHASE_ANNUITY if is_annuity else PHASE_INTEREST_ONLY

        if balance_actual <= 0:
            interest = quantize_price(Decimal(0))
            principal_part = quantize_price(Decimal(0))
            payment = quantize_price(Decimal(0))
        elif phase == PHASE_INTEREST_ONLY:
            interest = quantize_price(balance_actual * monthly_rate)
            principal_part = quantize_price(Decimal(0))
            payment = interest
        else:
            months_left = term_months - (step - repayment_month_index)
            is_last_annuity = step == last_month_index
            if (
                current_annuity is None
                or step == repayment_month_index
                or drawn_amount > previous_drawn
            ):
                current_annuity = monthly_annuity(
                    balance=balance_actual,
                    monthly_rate=monthly_rate,
                    months_left=months_left,
                )

            interest = quantize_price(balance_actual * monthly_rate)

            if is_last_annuity:
                principal_part = balance_actual
                payment = quantize_price(principal_part + interest)
            else:
                principal_part = quantize_price(current_annuity - interest)
                if principal_part < 0:
                    principal_part = quantize_price(Decimal(0))
                elif principal_part > balance_actual:
                    principal_part = balance_actual
                payment = quantize_price(principal_part + interest)

        if period_date >= as_of:
            remaining_to_pay_actual += payment

        balance_actual_after = quantize_price(balance_actual - principal_part)
        balance_full_after = quantize_price(balance_full - principal_part)

        rows.append(
            ScheduleRow(
                period_date=period_date,
                phase=phase,
                drawn_amount=drawn_amount,
                interest=interest,
                principal_part=principal_part,
                payment=payment,
                balance_actual_after=balance_actual_after,
                balance_full_after=balance_full_after,
                paid_on=paid_on_by_period.get(period_date),
                payment_id=payment_id_by_period.get(period_date),
            )
        )

        principal_repaid += principal_part
        previous_drawn = drawn_amount
        step += 1

    remaining_to_pay_full_amount = _remaining_to_pay_full(
        contract_principal=contract_principal,
        monthly_rate=monthly_rate,
        start_date=start_date,
        repayment_month_index=repayment_month_index,
        term_months=term_months,
        as_of=as_of,
    )

    return _finalize_mortgage_schedule(
        rows=rows,
        payment_marks=payment_marks,
        as_of=as_of,
        contract_principal=contract_principal,
        drawdowns=drawdowns,
        remaining_to_pay_full_amount=remaining_to_pay_full_amount,
    )


def _walk_rate_period_schedule(
    *,
    contract_principal: Decimal,
    annual_interest_percent: Decimal,
    start_date: date,
    repayment_start_date: date,
    term_months: int,
    drawdowns: list[MortgageDrawdown],
    rate_periods: list[MortgageRatePeriod],
    payment_marks: list[MortgagePaymentMark] | None = None,
) -> list[ScheduleRow]:
    default_monthly_rate = annual_interest_percent / Decimal(100) / Decimal(12)
    last_period = _last_rate_period(rate_periods=rate_periods)
    tail_monthly_rate = last_period.annual_interest_percent / Decimal(100) / Decimal(12)
    last_effective_until = last_period.effective_until

    repayment_month_index = _require_month_index(
        start_date=start_date,
        candidate=repayment_start_date,
    )
    last_month_index = repayment_month_index + term_months - 1
    marks = payment_marks or []
    paid_on_by_period = {mark.period_date: mark.paid_on for mark in marks}
    payment_id_by_period = {mark.period_date: mark.id for mark in marks}

    principal_repaid = Decimal(0)
    previous_drawn = Decimal(0)
    current_annuity: Decimal | None = None
    previous_in_tail = False
    rows: list[ScheduleRow] = []

    step = 0
    while step < _MAX_SCHEDULE_STEPS:
        period_date = schedule_due_date(start_date=start_date, months_after_start=step)
        drawn_amount = _sum_drawdowns_on_or_before(drawdowns=drawdowns, as_of=period_date)
        if drawn_amount <= 0:
            step += 1
            continue

        balance_actual = drawn_amount - principal_repaid
        balance_full = contract_principal - principal_repaid

        is_annuity = period_date >= repayment_start_date
        phase = PHASE_ANNUITY if is_annuity else PHASE_INTEREST_ONLY

        period = _rate_period_for_due_date(rate_periods=rate_periods, period_date=period_date)
        in_tail = period_date > last_effective_until
        if in_tail:
            period_monthly_rate = tail_monthly_rate
        elif period is not None:
            period_monthly_rate = period.annual_interest_percent / Decimal(100) / Decimal(12)
        else:
            period_monthly_rate = default_monthly_rate

        if balance_actual <= 0:
            interest = quantize_price(Decimal(0))
            principal_part = quantize_price(Decimal(0))
            payment = quantize_price(Decimal(0))
        elif phase == PHASE_INTEREST_ONLY:
            interest = quantize_price(balance_actual * period_monthly_rate)
            principal_part = quantize_price(Decimal(0))
            payment = interest
        elif period is not None and not in_tail:
            interest = quantize_price(balance_actual * period_monthly_rate)
            payoff_amount = quantize_price(balance_actual + interest)
            if period.fixed_monthly_payment >= payoff_amount:
                principal_part = balance_actual
                payment = payoff_amount
            else:
                payment = period.fixed_monthly_payment
                principal_part = quantize_price(payment - interest)
        elif step > last_month_index:
            interest = quantize_price(balance_actual * period_monthly_rate)
            principal_part = balance_actual
            payment = quantize_price(principal_part + interest)
        else:
            months_left = term_months - (step - repayment_month_index)
            is_last_annuity = step == last_month_index
            if (
                current_annuity is None
                or step == repayment_month_index
                or (in_tail and not previous_in_tail)
                or (drawn_amount > previous_drawn and (in_tail or period is None))
            ):
                current_annuity = monthly_annuity(
                    balance=balance_actual,
                    monthly_rate=period_monthly_rate,
                    months_left=months_left,
                )

            interest = quantize_price(balance_actual * period_monthly_rate)

            if is_last_annuity:
                principal_part = balance_actual
                payment = quantize_price(principal_part + interest)
            else:
                payoff_amount = quantize_price(balance_actual + interest)
                recalculated_annuity = (
                    current_annuity if current_annuity is not None else Decimal(0)
                )
                if payoff_amount <= recalculated_annuity:
                    principal_part = balance_actual
                    payment = payoff_amount
                else:
                    principal_part = quantize_price(recalculated_annuity - interest)
                    if principal_part < 0:
                        principal_part = quantize_price(Decimal(0))
                    elif principal_part > balance_actual:
                        principal_part = balance_actual
                    payment = quantize_price(principal_part + interest)

        balance_actual_after = quantize_price(balance_actual - principal_part)
        balance_full_after = quantize_price(balance_full - principal_part)

        rows.append(
            ScheduleRow(
                period_date=period_date,
                phase=phase,
                drawn_amount=drawn_amount,
                interest=interest,
                principal_part=principal_part,
                payment=payment,
                balance_actual_after=balance_actual_after,
                balance_full_after=balance_full_after,
                paid_on=paid_on_by_period.get(period_date),
                payment_id=payment_id_by_period.get(period_date),
            )
        )

        principal_repaid += principal_part
        previous_drawn = drawn_amount
        previous_in_tail = in_tail

        if balance_actual_after <= 0 and _all_drawdowns_on_or_before(
            drawdowns=drawdowns,
            period_date=period_date,
        ):
            break

        step += 1

    return rows


def _build_schedule_with_rate_periods(
    *,
    contract_principal: Decimal,
    annual_interest_percent: Decimal,
    start_date: date,
    repayment_start_date: date,
    term_months: int,
    drawdowns: list[MortgageDrawdown],
    payment_marks: list[MortgagePaymentMark],
    rate_periods: list[MortgageRatePeriod],
    as_of: date,
) -> MortgageSchedule:
    rows = _walk_rate_period_schedule(
        contract_principal=contract_principal,
        annual_interest_percent=annual_interest_percent,
        start_date=start_date,
        repayment_start_date=repayment_start_date,
        term_months=term_months,
        drawdowns=drawdowns,
        rate_periods=rate_periods,
        payment_marks=payment_marks,
    )

    remaining_to_pay_full_amount = _remaining_to_pay_full_with_rate_periods(
        contract_principal=contract_principal,
        annual_interest_percent=annual_interest_percent,
        start_date=start_date,
        repayment_start_date=repayment_start_date,
        term_months=term_months,
        rate_periods=rate_periods,
        as_of=as_of,
    )

    return _finalize_mortgage_schedule(
        rows=rows,
        payment_marks=payment_marks,
        as_of=as_of,
        contract_principal=contract_principal,
        drawdowns=drawdowns,
        remaining_to_pay_full_amount=remaining_to_pay_full_amount,
    )


def first_unpaid_period_date(schedule: MortgageSchedule) -> date | None:
    """Return the first schedule due date that has no paid mark."""
    for row in schedule.rows:
        if row.paid_on is None:
            return row.period_date
    return None


def first_unpaid_payment_amount(schedule: MortgageSchedule) -> Decimal | None:
    """Return the installment amount for the first schedule row with no paid mark."""
    for row in schedule.rows:
        if row.paid_on is None:
            return row.payment
    return None


def current_monthly_payment(
    schedule: MortgageSchedule,
    *,
    as_of: date | None = None,
) -> MonthlyPayment | None:
    """Return the next installment due on or after ``as_of``.

    Paid marks do not change this amount. A finished schedule, or a contract
    with no drawdown yet, has no monthly payment.
    """
    if as_of is None:
        as_of = date.today()
    for row in schedule.rows:
        if row.period_date >= as_of and row.payment > 0:
            return MonthlyPayment(
                amount=row.payment,
                period_date=row.period_date,
                phase=row.phase,
            )
    return None


def _schedule_for_mortgage(mortgage: Mortgage, *, as_of: date | None = None) -> MortgageSchedule:
    return build_schedule(
        contract_principal=mortgage.contract_principal,
        annual_interest_percent=mortgage.annual_interest_percent,
        start_date=mortgage.start_date,
        repayment_start_date=mortgage.repayment_start_date,
        term_months=mortgage.term_months,
        drawdowns=mortgage.drawdowns,
        payment_marks=mortgage.payment_marks,
        rate_periods=mortgage.rate_periods,
        as_of=as_of,
    )


def _scheduled_end_date(*, mortgage: Mortgage) -> date:
    return _last_schedule_due_date(
        start_date=mortgage.start_date,
        repayment_start_date=mortgage.repayment_start_date,
        term_months=mortgage.term_months,
    )


def _detail_from_mortgage(mortgage: Mortgage, *, as_of: date | None = None) -> MortgageDetail:
    scheduled_end_date = _scheduled_end_date(mortgage=mortgage)
    schedule = _schedule_for_mortgage(mortgage=mortgage, as_of=as_of)
    payoff_date, months_versus_schedule = _payoff_versus_schedule(
        rows=schedule.rows,
        start_date=mortgage.start_date,
        scheduled_end_date=scheduled_end_date,
    )
    return MortgageDetail(
        mortgage=mortgage,
        schedule=schedule,
        scheduled_end_date=scheduled_end_date,
        payoff_date=payoff_date,
        months_versus_schedule=months_versus_schedule,
    )


def _mortgage_query(mortgage_id: int):
    return (
        select(db.Mortgage)
        .where(db.Mortgage.id == mortgage_id)
        .options(
            selectinload(db.Mortgage.drawdowns),
            selectinload(db.Mortgage.rate_periods),
            selectinload(db.Mortgage.payments),
        )
    )


async def _get_mortgage_row(session: AsyncSession, mortgage_id: int) -> db.Mortgage:
    row = (await session.scalars(_mortgage_query(mortgage_id))).unique().first()
    if row is None:
        raise MortgageNotFoundError(f"mortgage {mortgage_id} not found")
    return row


def _validate_repayment_on_grid(start_date: date, repayment_start_date: date) -> None:
    if month_index(start_date=start_date, candidate=repayment_start_date) is None:
        msg = "repayment_start_date must be start_date or a later monthly step from it"
        raise InvalidMortgageDatesError(msg)


def _validate_drawdown_not_after_last_due(
    *,
    drawn_on: date,
    start_date: date,
    repayment_start_date: date,
    term_months: int,
) -> None:
    last_due = _last_schedule_due_date(
        start_date=start_date,
        repayment_start_date=repayment_start_date,
        term_months=term_months,
    )
    if drawn_on > last_due:
        msg = "drawdown date is after the last schedule due date"
        raise InvalidMortgageDatesError(msg)


def _validate_drawdown_sum(
    *,
    drawdowns: list[MortgageDrawdown],
    contract_principal: Decimal,
    extra_amount: Decimal = Decimal(0),
) -> None:
    total = sum((drawdown.amount for drawdown in drawdowns), Decimal(0))
    total += extra_amount
    if total > contract_principal:
        msg = "total drawdowns would exceed contract principal"
        raise DrawdownExceedsContractError(msg)


def _require_drawdown(mortgage_row: db.Mortgage, drawdown_id: int) -> db.MortgageDrawdown:
    drawdown_row = next(
        (item for item in mortgage_row.drawdowns if item.id == drawdown_id),
        None,
    )
    if drawdown_row is None:
        msg = f"drawdown {drawdown_id} not found for mortgage {mortgage_row.id}"
        raise DrawdownNotFoundError(msg)
    return drawdown_row


def _rate_periods_overlap(left: MortgageRatePeriod, right: MortgageRatePeriod) -> bool:
    return (
        left.effective_from <= right.effective_until
        and right.effective_from <= left.effective_until
    )


def _validate_rate_period_set(periods: list[MortgageRatePeriod]) -> None:
    for index, left in enumerate(periods):
        for right in periods[index + 1 :]:
            if _rate_periods_overlap(left=left, right=right):
                msg = "rate periods must not overlap"
                raise InvalidRatePeriodsError(msg)
    sorted_periods = sorted(
        periods,
        key=lambda period: (period.effective_from, period.id),
    )
    for left, right in zip(sorted_periods, sorted_periods[1:], strict=False):
        if right.effective_from > left.effective_until + timedelta(days=1):
            msg = "rate periods must not have a gap before the last effective_until"
            raise InvalidRatePeriodsError(msg)


def _require_rate_period(
    mortgage_row: db.Mortgage,
    period_id: int,
) -> db.MortgageRatePeriod:
    period_row = next(
        (item for item in mortgage_row.rate_periods if item.id == period_id),
        None,
    )
    if period_row is None:
        msg = f"rate period {period_id} not found for mortgage {mortgage_row.id}"
        raise RatePeriodNotFoundError(msg)
    return period_row


async def list_mortgages(session: AsyncSession) -> list[MortgageDetail]:
    """Return all mortgages with calculated summary (full schedule rows included)."""
    stmt = (
        select(db.Mortgage)
        .options(
            selectinload(db.Mortgage.drawdowns),
            selectinload(db.Mortgage.rate_periods),
            selectinload(db.Mortgage.payments),
        )
        .order_by(db.Mortgage.id)
    )
    rows = (await session.scalars(stmt)).unique().all()
    return [_detail_from_mortgage(mortgage_to_domain(row)) for row in rows]


async def get_mortgage(session: AsyncSession, mortgage_id: int) -> MortgageDetail:
    """Return one mortgage with drawdowns, paid marks, and calculated schedule."""
    log = logger.bind(mortgage_id=mortgage_id)
    try:
        row = await _get_mortgage_row(session, mortgage_id)
    except MortgageNotFoundError:
        log.info("get_mortgage.not_found")
        raise
    return _detail_from_mortgage(mortgage_to_domain(row))


async def create_mortgage(session: AsyncSession, data: NewMortgage) -> MortgageDetail:
    """Insert a new mortgage contract."""
    log = logger.bind()
    row = db.Mortgage(
        name=data.name,
        lender=data.lender,
        contract_principal=data.contract_principal,
        annual_interest_percent=data.annual_interest_percent,
        start_date=data.start_date,
        repayment_start_date=data.repayment_start_date,
        term_months=data.term_months,
        note=data.note,
    )
    session.add(row)
    await session.flush()
    await session.refresh(row, attribute_names=["drawdowns", "rate_periods", "payments"])
    saved = mortgage_to_domain(row)
    log.bind(mortgage_id=saved.id).info("create_mortgage.created")
    return _detail_from_mortgage(saved)


async def update_mortgage(
    session: AsyncSession,
    mortgage_id: int,
    data: MortgageUpdate,
) -> MortgageDetail:
    """Apply partial changes to an existing mortgage."""
    log = logger.bind(mortgage_id=mortgage_id)
    row = await _get_mortgage_row(session, mortgage_id)
    fields_set = data.model_fields_set

    if "name" in fields_set and data.name is not None:
        row.name = data.name
    if "lender" in fields_set and data.lender is not None:
        row.lender = data.lender
    if "contract_principal" in fields_set and data.contract_principal is not None:
        row.contract_principal = data.contract_principal
    if "annual_interest_percent" in fields_set and data.annual_interest_percent is not None:
        row.annual_interest_percent = data.annual_interest_percent
    if "start_date" in fields_set and data.start_date is not None:
        row.start_date = data.start_date
    if "repayment_start_date" in fields_set and data.repayment_start_date is not None:
        row.repayment_start_date = data.repayment_start_date
    if "term_months" in fields_set and data.term_months is not None:
        row.term_months = data.term_months
    if "note" in fields_set:
        row.note = data.note

    _validate_repayment_on_grid(
        start_date=row.start_date,
        repayment_start_date=row.repayment_start_date,
    )

    mortgage = mortgage_to_domain(row)
    for drawdown in mortgage.drawdowns:
        _validate_drawdown_not_after_last_due(
            drawn_on=drawdown.drawn_on,
            start_date=row.start_date,
            repayment_start_date=row.repayment_start_date,
            term_months=row.term_months,
        )
    _validate_drawdown_sum(
        drawdowns=mortgage.drawdowns,
        contract_principal=row.contract_principal,
    )

    await session.flush()
    await session.refresh(row, attribute_names=["drawdowns", "rate_periods", "payments"])
    log.info("update_mortgage.updated")
    return _detail_from_mortgage(mortgage_to_domain(row))


async def delete_mortgage(session: AsyncSession, mortgage_id: int) -> None:
    """Delete a mortgage and its drawdowns and paid marks."""
    log = logger.bind(mortgage_id=mortgage_id)
    row = await _get_mortgage_row(session, mortgage_id)
    await session.delete(row)
    await session.flush()
    log.info("delete_mortgage.deleted")


async def add_drawdown(
    session: AsyncSession,
    mortgage_id: int,
    data: NewDrawdown,
) -> MortgageDetail:
    """Append a drawdown and return the updated mortgage detail."""
    log = logger.bind(mortgage_id=mortgage_id)
    row = await _get_mortgage_row(session, mortgage_id)
    mortgage = mortgage_to_domain(row)

    _validate_drawdown_not_after_last_due(
        drawn_on=data.drawn_on,
        start_date=row.start_date,
        repayment_start_date=row.repayment_start_date,
        term_months=row.term_months,
    )
    _validate_drawdown_sum(
        drawdowns=mortgage.drawdowns,
        contract_principal=row.contract_principal,
        extra_amount=data.amount,
    )

    row.drawdowns.append(
        db.MortgageDrawdown(
            drawn_on=data.drawn_on,
            amount=data.amount,
            note=data.note,
        )
    )
    await session.flush()
    await session.refresh(row, attribute_names=["drawdowns", "rate_periods", "payments"])
    log.info("add_drawdown.added")
    return _detail_from_mortgage(mortgage_to_domain(row))


async def update_drawdown(
    session: AsyncSession,
    mortgage_id: int,
    drawdown_id: int,
    data: DrawdownUpdate,
) -> MortgageDetail:
    """Update one drawdown and return the updated mortgage detail."""
    log = logger.bind(mortgage_id=mortgage_id)
    mortgage_row = await _get_mortgage_row(session, mortgage_id)
    drawdown_row = _require_drawdown(mortgage_row=mortgage_row, drawdown_id=drawdown_id)
    fields_set = data.model_fields_set

    if "drawn_on" in fields_set and data.drawn_on is not None:
        drawdown_row.drawn_on = data.drawn_on
    if "amount" in fields_set and data.amount is not None:
        drawdown_row.amount = data.amount
    if "note" in fields_set:
        drawdown_row.note = data.note
    _validate_drawdown_not_after_last_due(
        drawn_on=drawdown_row.drawn_on,
        start_date=mortgage_row.start_date,
        repayment_start_date=mortgage_row.repayment_start_date,
        term_months=mortgage_row.term_months,
    )
    mortgage = mortgage_to_domain(mortgage_row)
    _validate_drawdown_sum(
        drawdowns=mortgage.drawdowns,
        contract_principal=mortgage_row.contract_principal,
    )

    await session.flush()
    await session.refresh(mortgage_row, attribute_names=["drawdowns", "rate_periods", "payments"])
    log.info("update_drawdown.updated")
    return _detail_from_mortgage(mortgage_to_domain(mortgage_row))


async def delete_drawdown(
    session: AsyncSession,
    mortgage_id: int,
    drawdown_id: int,
) -> MortgageDetail:
    """Remove one drawdown and return the updated mortgage detail."""
    log = logger.bind(mortgage_id=mortgage_id)
    mortgage_row = await _get_mortgage_row(session, mortgage_id)
    drawdown_row = _require_drawdown(mortgage_row=mortgage_row, drawdown_id=drawdown_id)
    await session.delete(drawdown_row)
    await session.flush()
    await session.refresh(mortgage_row, attribute_names=["drawdowns", "rate_periods", "payments"])
    log.info("delete_drawdown.deleted")
    return _detail_from_mortgage(mortgage_to_domain(mortgage_row))


async def add_rate_period(
    session: AsyncSession,
    mortgage_id: int,
    data: NewRatePeriod,
) -> MortgageDetail:
    """Append a rate period and return the updated mortgage detail."""
    log = logger.bind(mortgage_id=mortgage_id)
    row = await _get_mortgage_row(session, mortgage_id)
    mortgage = mortgage_to_domain(row)
    candidate_periods = [
        *mortgage.rate_periods,
        MortgageRatePeriod(
            id=-1,
            mortgage_id=mortgage_id,
            effective_from=data.effective_from,
            effective_until=data.effective_until,
            annual_interest_percent=data.annual_interest_percent,
            fixed_monthly_payment=data.fixed_monthly_payment,
        ),
    ]
    _validate_rate_period_set(candidate_periods)

    row.rate_periods.append(
        db.MortgageRatePeriod(
            effective_from=data.effective_from,
            effective_until=data.effective_until,
            annual_interest_percent=data.annual_interest_percent,
            fixed_monthly_payment=data.fixed_monthly_payment,
        )
    )
    await session.flush()
    await session.refresh(row, attribute_names=["drawdowns", "rate_periods", "payments"])
    log.info("add_rate_period.added")
    return _detail_from_mortgage(mortgage_to_domain(row))


async def update_rate_period(
    session: AsyncSession,
    mortgage_id: int,
    period_id: int,
    data: RatePeriodUpdate,
) -> MortgageDetail:
    """Update one rate period and return the updated mortgage detail."""
    log = logger.bind(mortgage_id=mortgage_id)
    mortgage_row = await _get_mortgage_row(session, mortgage_id)
    period_row = _require_rate_period(mortgage_row=mortgage_row, period_id=period_id)
    fields_set = data.model_fields_set

    if "effective_from" in fields_set and data.effective_from is not None:
        period_row.effective_from = data.effective_from
    if "effective_until" in fields_set and data.effective_until is not None:
        period_row.effective_until = data.effective_until
    if "annual_interest_percent" in fields_set and data.annual_interest_percent is not None:
        period_row.annual_interest_percent = data.annual_interest_percent
    if "fixed_monthly_payment" in fields_set and data.fixed_monthly_payment is not None:
        period_row.fixed_monthly_payment = data.fixed_monthly_payment

    if period_row.effective_from > period_row.effective_until:
        msg = "effective_from must be on or before effective_until"
        raise InvalidRatePeriodsError(msg)

    mortgage = mortgage_to_domain(mortgage_row)
    _validate_rate_period_set(mortgage.rate_periods)

    await session.flush()
    await session.refresh(mortgage_row, attribute_names=["drawdowns", "rate_periods", "payments"])
    log.info("update_rate_period.updated")
    return _detail_from_mortgage(mortgage_to_domain(mortgage_row))


async def delete_rate_period(
    session: AsyncSession,
    mortgage_id: int,
    period_id: int,
) -> MortgageDetail:
    """Remove one rate period and return the updated mortgage detail."""
    log = logger.bind(mortgage_id=mortgage_id)
    mortgage_row = await _get_mortgage_row(session, mortgage_id)
    period_row = _require_rate_period(mortgage_row=mortgage_row, period_id=period_id)
    await session.delete(period_row)
    await session.flush()
    await session.refresh(mortgage_row, attribute_names=["drawdowns", "rate_periods", "payments"])
    log.info("delete_rate_period.deleted")
    return _detail_from_mortgage(mortgage_to_domain(mortgage_row))


def _period_on_schedule(mortgage: Mortgage, period_date: date) -> bool:
    schedule = _schedule_for_mortgage(mortgage)
    return any(row.period_date == period_date for row in schedule.rows)


async def mark_payment_paid(
    session: AsyncSession,
    mortgage_id: int,
    data: NewMortgagePayment,
) -> MortgageDetail:
    """Record or replace a paid mark for a schedule due date."""
    log = logger.bind(mortgage_id=mortgage_id)
    row = await _get_mortgage_row(session, mortgage_id)
    mortgage = mortgage_to_domain(row)

    if not _period_on_schedule(mortgage=mortgage, period_date=data.period_date):
        msg = "period_date is not on the mortgage schedule"
        raise UnknownScheduleDateError(msg)

    existing = next(
        (mark for mark in row.payments if mark.period_date == data.period_date),
        None,
    )
    if existing is None:
        row.payments.append(
            db.MortgagePayment(
                period_date=data.period_date,
                paid_on=data.paid_on,
            )
        )
    else:
        existing.paid_on = data.paid_on

    await session.flush()
    await session.refresh(row, attribute_names=["drawdowns", "rate_periods", "payments"])
    log.info("mark_payment_paid.marked")
    return _detail_from_mortgage(mortgage_to_domain(row))


async def clear_payment_paid(
    session: AsyncSession,
    mortgage_id: int,
    payment_id: int,
) -> MortgageDetail:
    """Remove a paid mark by id."""
    log = logger.bind(mortgage_id=mortgage_id)
    mortgage_row = await _get_mortgage_row(session, mortgage_id)
    payment_row = next(
        (mark for mark in mortgage_row.payments if mark.id == payment_id),
        None,
    )
    if payment_row is None:
        msg = f"payment mark {payment_id} not found for mortgage {mortgage_id}"
        raise PaymentMarkNotFoundError(msg)

    await session.delete(payment_row)
    await session.flush()
    await session.refresh(mortgage_row, attribute_names=["drawdowns", "rate_periods", "payments"])
    log.info("clear_payment_paid.cleared")
    return _detail_from_mortgage(mortgage_to_domain(mortgage_row))
