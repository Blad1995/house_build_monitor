from __future__ import annotations

from datetime import date
from decimal import Decimal

from loguru import logger
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from database import models as db
from database.converter import mortgage_to_domain
from models.mortgage import (
    DrawdownUpdate,
    Mortgage,
    MortgageDetail,
    MortgageDrawdown,
    MortgagePaymentMark,
    MortgageSchedule,
    MortgageSummary,
    MortgageUpdate,
    NewDrawdown,
    NewMortgage,
    NewMortgagePayment,
    ScheduleRow,
    is_on_monthly_schedule_grid,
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


def monthly_annuity(balance: Decimal, monthly_rate: Decimal, months_left: int) -> Decimal:
    if balance == 0 or months_left <= 0:
        return quantize_price(Decimal(0))
    if monthly_rate == 0:
        return quantize_price(balance / Decimal(months_left))
    growth = (Decimal(1) + monthly_rate) ** months_left
    raw = balance * monthly_rate * growth / (growth - Decimal(1))
    return quantize_price(raw)


def _repayment_month_index(start_date: date, repayment_start_date: date) -> int:
    months = 0
    while True:
        due = schedule_due_date(start_date=start_date, months_after_start=months)
        if due == repayment_start_date:
            return months
        if due > repayment_start_date:
            msg = "repayment_start_date is not on the monthly schedule grid"
            raise InvalidMortgageDatesError(msg)
        months += 1


def _last_schedule_due_date(
    start_date: date,
    repayment_start_date: date,
    term_months: int,
) -> date:
    repayment_index = _repayment_month_index(
        start_date=start_date,
        repayment_start_date=repayment_start_date,
    )
    last_index = repayment_index + term_months - 1
    return schedule_due_date(start_date=start_date, months_after_start=last_index)


def _month_index_for_due_date(start_date: date, period_date: date) -> int:
    months = 0
    while True:
        due = schedule_due_date(start_date=start_date, months_after_start=months)
        if due == period_date:
            return months
        if due > period_date:
            msg = "period_date is not on the monthly schedule grid"
            raise ValueError(msg)
        months += 1


def _drawn_at_due_date(drawdowns: list[MortgageDrawdown], period_date: date) -> Decimal:
    total = sum(
        (drawdown.amount for drawdown in drawdowns if drawdown.drawn_on <= period_date),
        Decimal(0),
    )
    return quantize_price(total)


def _sum_all_drawdowns(drawdowns: list[MortgageDrawdown]) -> Decimal:
    return quantize_price(sum((drawdown.amount for drawdown in drawdowns), Decimal(0)))


def _sum_drawdowns_on_or_before(drawdowns: list[MortgageDrawdown], as_of: date) -> Decimal:
    total = sum(
        (drawdown.amount for drawdown in drawdowns if drawdown.drawn_on <= as_of),
        Decimal(0),
    )
    return quantize_price(total)


def _paid_on_by_period(payment_marks: list[MortgagePaymentMark]) -> dict[date, date]:
    return {mark.period_date: mark.paid_on for mark in payment_marks}


def _payment_id_by_period(payment_marks: list[MortgagePaymentMark]) -> dict[date, int]:
    return {mark.period_date: mark.id for mark in payment_marks}


def _remaining_to_pay_full(
    rows: list[ScheduleRow],
    *,
    as_of: date,
    remaining_principal_full: Decimal,
    monthly_rate: Decimal,
    repayment_month_index: int,
    term_months: int,
    start_date: date,
) -> Decimal:
    future_rows = [row for row in rows if row.period_date >= as_of]
    if not future_rows:
        return Decimal(0)

    opening_balance = remaining_principal_full
    balance = opening_balance
    total = Decimal(0)
    last_annuity_index = repayment_month_index + term_months - 1
    projection_annuity: Decimal | None = None

    for row in future_rows:
        month_index = _month_index_for_due_date(
            start_date=start_date,
            period_date=row.period_date,
        )
        if row.phase == PHASE_INTEREST_ONLY:
            payment = quantize_price(opening_balance * monthly_rate)
            total += payment
            continue

        months_left = term_months - (month_index - repayment_month_index)
        if month_index == last_annuity_index:
            interest = quantize_price(balance * monthly_rate)
            payment = quantize_price(balance + interest)
            total += payment
            balance = Decimal(0)
            continue

        if projection_annuity is None:
            projection_annuity = monthly_annuity(
                balance=balance,
                monthly_rate=monthly_rate,
                months_left=months_left,
            )

        interest = quantize_price(balance * monthly_rate)
        principal_part = quantize_price(projection_annuity - interest)
        if principal_part < 0:
            total += interest
        else:
            total += projection_annuity
            balance -= principal_part

    return quantize_price(total)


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
) -> MortgageSchedule:
    """Calculate schedule rows and summary figures for a mortgage contract."""
    if as_of is None:
        as_of = date.today()

    monthly_rate = annual_interest_percent / Decimal(100) / Decimal(12)
    repayment_month_index = _repayment_month_index(
        start_date=start_date,
        repayment_start_date=repayment_start_date,
    )
    last_month_index = repayment_month_index + term_months - 1
    paid_on_by_period = _paid_on_by_period(payment_marks)
    payment_id_by_period = _payment_id_by_period(payment_marks)

    principal_repaid = Decimal(0)
    previous_drawn = Decimal(0)
    current_annuity: Decimal | None = None
    rows: list[ScheduleRow] = []
    remaining_principal_actual = Decimal(0)
    remaining_principal_full = Decimal(0)
    remaining_to_pay_actual = Decimal(0)
    found_future = False

    month_index = 0
    while month_index <= last_month_index:
        period_date = schedule_due_date(start_date=start_date, months_after_start=month_index)
        drawn_amount = _drawn_at_due_date(drawdowns=drawdowns, period_date=period_date)
        if drawn_amount <= 0:
            month_index += 1
            continue

        balance_actual = drawn_amount - principal_repaid
        balance_full = contract_principal - principal_repaid

        if period_date >= as_of:
            if not found_future:
                remaining_principal_actual = balance_actual
                remaining_principal_full = balance_full
                found_future = True

        is_annuity = period_date >= repayment_start_date
        phase = PHASE_ANNUITY if is_annuity else PHASE_INTEREST_ONLY

        if phase == PHASE_INTEREST_ONLY:
            interest = quantize_price(balance_actual * monthly_rate)
            principal_part = quantize_price(Decimal(0))
            payment = interest
        else:
            months_left = term_months - (month_index - repayment_month_index)
            is_last_annuity = month_index == last_month_index
            if (
                current_annuity is None
                or month_index == repayment_month_index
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
                    payment = interest
                else:
                    payment = current_annuity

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
        month_index += 1

    schedule_dates = {row.period_date for row in rows}
    unmatched_paid_dates = sorted(
        mark.period_date for mark in payment_marks if mark.period_date not in schedule_dates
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

    if rows and not found_future:
        remaining_principal_actual = rows[-1].balance_actual_after
        remaining_principal_full = rows[-1].balance_full_after
    elif not rows:
        remaining_principal_full = contract_principal
        remaining_principal_actual = _sum_drawdowns_on_or_before(drawdowns=drawdowns, as_of=as_of)

    remaining_to_pay_actual = quantize_price(remaining_to_pay_actual)
    remaining_to_pay_full_amount = _remaining_to_pay_full(
        rows=rows,
        as_of=as_of,
        remaining_principal_full=remaining_principal_full,
        monthly_rate=monthly_rate,
        repayment_month_index=repayment_month_index,
        term_months=term_months,
        start_date=start_date,
    )

    summary = MortgageSummary(
        drawn_amount=_sum_drawdowns_on_or_before(drawdowns=drawdowns, as_of=as_of),
        undrawn_amount=quantize_price(contract_principal - _sum_all_drawdowns(drawdowns=drawdowns)),
        interest_paid=interest_paid,
        principal_paid=principal_paid,
        annuity_paid=annuity_paid,
        remaining_principal_actual=remaining_principal_actual,
        remaining_principal_full=remaining_principal_full,
        remaining_to_pay_actual=remaining_to_pay_actual,
        remaining_to_pay_full=remaining_to_pay_full_amount,
    )

    return MortgageSchedule(rows=rows, summary=summary, unmatched_paid_dates=unmatched_paid_dates)


def _schedule_for_mortgage(mortgage: Mortgage, *, as_of: date | None = None) -> MortgageSchedule:
    return build_schedule(
        contract_principal=mortgage.contract_principal,
        annual_interest_percent=mortgage.annual_interest_percent,
        start_date=mortgage.start_date,
        repayment_start_date=mortgage.repayment_start_date,
        term_months=mortgage.term_months,
        drawdowns=mortgage.drawdowns,
        payment_marks=mortgage.payment_marks,
        as_of=as_of,
    )


def _detail_from_mortgage(mortgage: Mortgage, *, as_of: date | None = None) -> MortgageDetail:
    return MortgageDetail(
        mortgage=mortgage,
        schedule=_schedule_for_mortgage(mortgage=mortgage, as_of=as_of),
    )


def _mortgage_query(mortgage_id: int):
    return (
        select(db.Mortgage)
        .where(db.Mortgage.id == mortgage_id)
        .options(
            selectinload(db.Mortgage.drawdowns),
            selectinload(db.Mortgage.payments),
        )
    )


async def _get_mortgage_row(session: AsyncSession, mortgage_id: int) -> db.Mortgage:
    row = (await session.scalars(_mortgage_query(mortgage_id))).unique().first()
    if row is None:
        raise MortgageNotFoundError(f"mortgage {mortgage_id} not found")
    return row


def _validate_repayment_on_grid(start_date: date, repayment_start_date: date) -> None:
    if not is_on_monthly_schedule_grid(
        start_date=start_date,
        candidate=repayment_start_date,
    ):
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
    exclude_drawdown_id: int | None = None,
) -> None:
    total = Decimal(0)
    for drawdown in drawdowns:
        if exclude_drawdown_id is not None and drawdown.id == exclude_drawdown_id:
            continue
        total += drawdown.amount
    total += extra_amount
    if total > contract_principal:
        msg = "total drawdowns would exceed contract principal"
        raise DrawdownExceedsContractError(msg)


async def list_mortgages(session: AsyncSession) -> list[MortgageDetail]:
    """Return all mortgages with calculated summary (full schedule rows included)."""
    stmt = (
        select(db.Mortgage)
        .options(
            selectinload(db.Mortgage.drawdowns),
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
    await session.refresh(row, attribute_names=["drawdowns", "payments"])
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
    await session.refresh(row, attribute_names=["drawdowns", "payments"])
    log.info("update_mortgage.updated")
    return _detail_from_mortgage(mortgage_to_domain(row))


async def delete_mortgage(session: AsyncSession, mortgage_id: int) -> None:
    """Delete a mortgage and its drawdowns and paid marks."""
    log = logger.bind(mortgage_id=mortgage_id)
    row = await _get_mortgage_row(session, mortgage_id)
    await session.delete(row)
    await session.flush()
    log.info("delete_mortgage.deleted")


async def _get_drawdown_row(
    session: AsyncSession,
    mortgage_id: int,
    drawdown_id: int,
) -> db.MortgageDrawdown:
    row = await session.get(db.MortgageDrawdown, drawdown_id)
    if row is None or row.mortgage_id != mortgage_id:
        raise DrawdownNotFoundError(f"drawdown {drawdown_id} not found for mortgage {mortgage_id}")
    return row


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
    await session.refresh(row, attribute_names=["drawdowns", "payments"])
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
    drawdown_row = await _get_drawdown_row(
        session=session,
        mortgage_id=mortgage_id,
        drawdown_id=drawdown_id,
    )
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
    total = sum((item.amount for item in mortgage_row.drawdowns), Decimal(0))
    if total > mortgage_row.contract_principal:
        msg = "total drawdowns would exceed contract principal"
        raise DrawdownExceedsContractError(msg)

    await session.flush()
    await session.refresh(mortgage_row, attribute_names=["drawdowns", "payments"])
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
    drawdown_row = await _get_drawdown_row(
        session=session,
        mortgage_id=mortgage_id,
        drawdown_id=drawdown_id,
    )
    await session.delete(drawdown_row)
    await session.flush()
    await session.refresh(mortgage_row, attribute_names=["drawdowns", "payments"])
    log.info("delete_drawdown.deleted")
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
    await session.refresh(row, attribute_names=["drawdowns", "payments"])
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
    await session.refresh(mortgage_row, attribute_names=["drawdowns", "payments"])
    log.info("clear_payment_paid.cleared")
    return _detail_from_mortgage(mortgage_to_domain(mortgage_row))
