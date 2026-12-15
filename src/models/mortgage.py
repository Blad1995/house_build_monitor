import calendar
from datetime import date
from decimal import ROUND_HALF_UP, Decimal

from pydantic import BaseModel, Field, field_validator, model_validator

from models.price import quantize_price

_RATE_QUANT = Decimal("0.001")


def quantize_interest_rate(value: Decimal) -> Decimal:
    """Round an annual interest percent to three decimal places, half up."""
    return value.quantize(_RATE_QUANT, rounding=ROUND_HALF_UP)


def drawn_percent(*, drawn_amount: Decimal, contract_principal: Decimal) -> Decimal:
    """Return how much of the contract principal is drawn, as a percent."""
    if contract_principal == 0:
        return Decimal("0.000")
    raw = (drawn_amount / contract_principal) * Decimal(100)
    return quantize_interest_rate(raw)


def schedule_due_date(start_date: date, months_after_start: int) -> date:
    """Return the schedule due date a number of monthly steps from ``start_date``."""
    year = start_date.year
    month = start_date.month + months_after_start
    year += (month - 1) // 12
    month = (month - 1) % 12 + 1
    last_day = calendar.monthrange(year, month)[1]
    day = min(start_date.day, last_day)
    return date(year, month, day)


def month_index(start_date: date, candidate: date) -> int | None:
    """Return how many monthly steps ``candidate`` is after ``start_date``.

    ``0`` means ``candidate`` is ``start_date``. ``None`` means ``candidate`` is
    not on that monthly grid.
    """
    if candidate < start_date:
        return None
    months = 0
    while True:
        due = schedule_due_date(start_date=start_date, months_after_start=months)
        if due == candidate:
            return months
        if due > candidate:
            return None
        months += 1


class NewMortgage(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    lender: str = Field(min_length=1, max_length=200)
    contract_principal: Decimal = Field(gt=0)
    annual_interest_percent: Decimal = Field(ge=0, le=100)
    start_date: date
    repayment_start_date: date
    term_months: int = Field(ge=1, le=600)
    note: str | None = Field(default=None, max_length=2000)

    @field_validator("name", "lender", mode="before")
    @classmethod
    def strip_required_text(cls, value: object) -> str:
        return str(value).strip()

    @field_validator("note", mode="before")
    @classmethod
    def blank_note_to_none(cls, value: object | None) -> str | None:
        if value is None:
            return None
        if isinstance(value, str):
            stripped = value.strip()
            return stripped if stripped else None
        return str(value)

    @field_validator("contract_principal", mode="before")
    @classmethod
    def quantize_contract_principal(cls, value: object) -> Decimal:
        return quantize_price(Decimal(str(value)))

    @field_validator("annual_interest_percent", mode="before")
    @classmethod
    def quantize_rate(cls, value: object) -> Decimal:
        return quantize_interest_rate(Decimal(str(value)))

    @model_validator(mode="after")
    def repayment_on_schedule_grid(self) -> NewMortgage:
        if (
            month_index(
                start_date=self.start_date,
                candidate=self.repayment_start_date,
            )
            is None
        ):
            msg = "repayment_start_date must be start_date or a later monthly step from it"
            raise ValueError(msg)
        return self


class MortgageUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    lender: str | None = Field(default=None, min_length=1, max_length=200)
    contract_principal: Decimal | None = Field(default=None, gt=0)
    annual_interest_percent: Decimal | None = Field(default=None, ge=0, le=100)
    start_date: date | None = None
    repayment_start_date: date | None = None
    term_months: int | None = Field(default=None, ge=1, le=600)
    note: str | None = Field(default=None, max_length=2000)

    @field_validator("name", "lender", mode="before")
    @classmethod
    def strip_optional_text(cls, value: object | None) -> str | None:
        if value is None:
            return None
        return str(value).strip()

    @field_validator("note", mode="before")
    @classmethod
    def blank_note_to_none(cls, value: object | None) -> str | None:
        if value is None:
            return None
        if isinstance(value, str):
            stripped = value.strip()
            return stripped if stripped else None
        return str(value)

    @field_validator("contract_principal", mode="before")
    @classmethod
    def quantize_optional_contract_principal(cls, value: object | None) -> Decimal | None:
        if value is None:
            return None
        return quantize_price(Decimal(str(value)))

    @field_validator("annual_interest_percent", mode="before")
    @classmethod
    def quantize_optional_rate(cls, value: object | None) -> Decimal | None:
        if value is None:
            return None
        return quantize_interest_rate(Decimal(str(value)))


class NewDrawdown(BaseModel):
    drawn_on: date
    amount: Decimal = Field(gt=0)
    note: str | None = Field(default=None, max_length=2000)

    @field_validator("note", mode="before")
    @classmethod
    def blank_note_to_none(cls, value: object | None) -> str | None:
        if value is None:
            return None
        if isinstance(value, str):
            stripped = value.strip()
            return stripped if stripped else None
        return str(value)

    @field_validator("amount", mode="before")
    @classmethod
    def quantize_amount(cls, value: object) -> Decimal:
        return quantize_price(Decimal(str(value)))


class NewRatePeriod(BaseModel):
    effective_from: date
    effective_until: date
    annual_interest_percent: Decimal = Field(ge=0, le=100)
    fixed_monthly_payment: Decimal = Field(gt=0)

    @field_validator("annual_interest_percent", mode="before")
    @classmethod
    def quantize_rate(cls, value: object) -> Decimal:
        return quantize_interest_rate(Decimal(str(value)))

    @field_validator("fixed_monthly_payment", mode="before")
    @classmethod
    def quantize_payment(cls, value: object) -> Decimal:
        return quantize_price(Decimal(str(value)))

    @model_validator(mode="after")
    def date_order(self) -> NewRatePeriod:
        if self.effective_from > self.effective_until:
            msg = "effective_from must be on or before effective_until"
            raise ValueError(msg)
        return self


class RatePeriodUpdate(BaseModel):
    effective_from: date | None = None
    effective_until: date | None = None
    annual_interest_percent: Decimal | None = Field(default=None, ge=0, le=100)
    fixed_monthly_payment: Decimal | None = Field(default=None, gt=0)

    @field_validator("annual_interest_percent", mode="before")
    @classmethod
    def quantize_optional_rate(cls, value: object | None) -> Decimal | None:
        if value is None:
            return None
        return quantize_interest_rate(Decimal(str(value)))

    @field_validator("fixed_monthly_payment", mode="before")
    @classmethod
    def quantize_optional_payment(cls, value: object | None) -> Decimal | None:
        if value is None:
            return None
        return quantize_price(Decimal(str(value)))

    @model_validator(mode="after")
    def date_order(self) -> RatePeriodUpdate:
        if (
            self.effective_from is not None
            and self.effective_until is not None
            and self.effective_from > self.effective_until
        ):
            msg = "effective_from must be on or before effective_until"
            raise ValueError(msg)
        return self


class DrawdownUpdate(BaseModel):
    drawn_on: date | None = None
    amount: Decimal | None = Field(default=None, gt=0)
    note: str | None = Field(default=None, max_length=2000)

    @field_validator("note", mode="before")
    @classmethod
    def blank_note_to_none(cls, value: object | None) -> str | None:
        if value is None:
            return None
        if isinstance(value, str):
            stripped = value.strip()
            return stripped if stripped else None
        return str(value)

    @field_validator("amount", mode="before")
    @classmethod
    def quantize_optional_amount(cls, value: object | None) -> Decimal | None:
        if value is None:
            return None
        return quantize_price(Decimal(str(value)))


class NewMortgagePayment(BaseModel):
    period_date: date
    paid_on: date


class MortgageDrawdown(BaseModel):
    id: int
    mortgage_id: int
    drawn_on: date
    amount: Decimal
    note: str | None = None


class MortgageRatePeriod(BaseModel):
    id: int
    mortgage_id: int
    effective_from: date
    effective_until: date
    annual_interest_percent: Decimal
    fixed_monthly_payment: Decimal


class MortgagePaymentMark(BaseModel):
    id: int
    mortgage_id: int
    period_date: date
    paid_on: date


class Mortgage(BaseModel):
    id: int
    name: str = Field(max_length=200)
    lender: str = Field(max_length=200)
    contract_principal: Decimal
    annual_interest_percent: Decimal
    start_date: date
    repayment_start_date: date
    term_months: int
    note: str | None = None
    drawdowns: list[MortgageDrawdown] = Field(default_factory=list)
    rate_periods: list[MortgageRatePeriod] = Field(default_factory=list)
    payment_marks: list[MortgagePaymentMark] = Field(default_factory=list)


class UnmatchedPaidMark(BaseModel):
    payment_id: int
    period_date: date


class MonthlyPayment(BaseModel):
    amount: Decimal
    period_date: date
    phase: str


class ScheduleRow(BaseModel):
    period_date: date
    phase: str
    drawn_amount: Decimal
    interest: Decimal
    principal_part: Decimal
    payment: Decimal
    balance_actual_after: Decimal
    balance_full_after: Decimal
    paid_on: date | None = None
    payment_id: int | None = None


class MortgageSummary(BaseModel):
    drawn_amount: Decimal
    drawn_percent: Decimal
    undrawn_amount: Decimal
    interest_paid: Decimal
    principal_paid: Decimal
    annuity_paid: Decimal
    remaining_principal_actual: Decimal
    remaining_principal_full: Decimal
    remaining_to_pay_actual: Decimal
    remaining_to_pay_full: Decimal


class MortgageSchedule(BaseModel):
    rows: list[ScheduleRow]
    summary: MortgageSummary
    unmatched_paid_dates: list[UnmatchedPaidMark] = Field(default_factory=list)


class MortgageDetail(BaseModel):
    mortgage: Mortgage
    schedule: MortgageSchedule
    scheduled_end_date: date
    payoff_date: date | None = None
    months_versus_schedule: int | None = None
