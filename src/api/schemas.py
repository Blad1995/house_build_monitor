from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, EmailStr, Field

from models import (
    BudgetItemLinkView,
    BudgetItemListView,
    BudgetItemView,
    EquipmentItem,
    EquipmentStatus,
    Invoice,
    PlanDrawing,
    PlanSlotView,
    Room,
    Schedule,
    ScheduleBudgetRef,
    SchedulePhase,
    ScheduleStatus,
    ScheduleTrade,
    Supplier,
)
from models.mortgage import (
    MonthlyPayment,
    MortgageDetail,
    MortgageDrawdown,
    MortgageRatePeriod,
    MortgageSummary,
    ScheduleRow,
    UnmatchedPaidMark,
)
from models.floor_covering import FloorCovering, FloorCoveringUpdate
from models.photo import MediaKind, Photo
from models.plan import PlanLine, PlanObject, PlanRoom, SavePlanDrawing
from services.invoices import invoice_paid_status, price_with_vat
from services.mortgages import (
    current_monthly_payment,
    first_unpaid_payment_amount,
    first_unpaid_period_date,
)


class DrawdownResponse(BaseModel):
    id: int
    mortgage_id: int
    drawn_on: date
    amount: Decimal
    note: str | None

    @classmethod
    def from_drawdown(cls, drawdown: MortgageDrawdown) -> DrawdownResponse:
        return cls(
            id=drawdown.id,
            mortgage_id=drawdown.mortgage_id,
            drawn_on=drawdown.drawn_on,
            amount=drawdown.amount,
            note=drawdown.note,
        )


class RatePeriodResponse(BaseModel):
    id: int
    mortgage_id: int
    effective_from: date
    effective_until: date
    annual_interest_percent: Decimal
    fixed_monthly_payment: Decimal

    @classmethod
    def from_period(cls, period: MortgageRatePeriod) -> RatePeriodResponse:
        return cls(
            id=period.id,
            mortgage_id=period.mortgage_id,
            effective_from=period.effective_from,
            effective_until=period.effective_until,
            annual_interest_percent=period.annual_interest_percent,
            fixed_monthly_payment=period.fixed_monthly_payment,
        )


class ScheduleRowResponse(BaseModel):
    period_date: date
    phase: str
    drawn_amount: Decimal
    interest: Decimal
    principal_part: Decimal
    payment: Decimal
    balance_actual_after: Decimal
    balance_full_after: Decimal
    paid_on: date | None
    payment_id: int | None

    @classmethod
    def from_row(cls, row: ScheduleRow) -> ScheduleRowResponse:
        return cls(
            period_date=row.period_date,
            phase=row.phase,
            drawn_amount=row.drawn_amount,
            interest=row.interest,
            principal_part=row.principal_part,
            payment=row.payment,
            balance_actual_after=row.balance_actual_after,
            balance_full_after=row.balance_full_after,
            paid_on=row.paid_on,
            payment_id=row.payment_id,
        )


class UnmatchedPaidDateResponse(BaseModel):
    payment_id: int
    period_date: date

    @classmethod
    def from_mark(cls, mark: UnmatchedPaidMark) -> UnmatchedPaidDateResponse:
        return cls(payment_id=mark.payment_id, period_date=mark.period_date)


class MonthlyPaymentResponse(BaseModel):
    amount: Decimal
    period_date: date
    phase: str

    @classmethod
    def from_payment(cls, payment: MonthlyPayment) -> MonthlyPaymentResponse:
        return cls(
            amount=payment.amount,
            period_date=payment.period_date,
            phase=payment.phase,
        )


def _monthly_payment_response(detail: MortgageDetail) -> MonthlyPaymentResponse | None:
    payment = current_monthly_payment(detail.schedule)
    return MonthlyPaymentResponse.from_payment(payment) if payment is not None else None


class MortgageSummaryResponse(BaseModel):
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

    @classmethod
    def from_summary(cls, summary: MortgageSummary) -> MortgageSummaryResponse:
        return cls(
            drawn_amount=summary.drawn_amount,
            drawn_percent=summary.drawn_percent,
            undrawn_amount=summary.undrawn_amount,
            interest_paid=summary.interest_paid,
            principal_paid=summary.principal_paid,
            annuity_paid=summary.annuity_paid,
            remaining_principal_actual=summary.remaining_principal_actual,
            remaining_principal_full=summary.remaining_principal_full,
            remaining_to_pay_actual=summary.remaining_to_pay_actual,
            remaining_to_pay_full=summary.remaining_to_pay_full,
        )


class MortgageResponse(BaseModel):
    id: int
    name: str
    lender: str
    contract_principal: Decimal
    annual_interest_percent: Decimal
    start_date: date
    repayment_start_date: date
    term_months: int
    note: str | None
    summary: MortgageSummaryResponse
    next_unpaid_period_date: date | None
    next_unpaid_payment: Decimal | None
    monthly_payment: MonthlyPaymentResponse | None
    scheduled_end_date: date
    payoff_date: date | None
    months_versus_schedule: int | None

    @classmethod
    def from_detail(cls, detail: MortgageDetail) -> MortgageResponse:
        mortgage = detail.mortgage
        return cls(
            id=mortgage.id,
            name=mortgage.name,
            lender=mortgage.lender,
            contract_principal=mortgage.contract_principal,
            annual_interest_percent=mortgage.annual_interest_percent,
            start_date=mortgage.start_date,
            repayment_start_date=mortgage.repayment_start_date,
            term_months=mortgage.term_months,
            note=mortgage.note,
            summary=MortgageSummaryResponse.from_summary(detail.schedule.summary),
            next_unpaid_period_date=first_unpaid_period_date(detail.schedule),
            next_unpaid_payment=first_unpaid_payment_amount(detail.schedule),
            monthly_payment=_monthly_payment_response(detail),
            scheduled_end_date=detail.scheduled_end_date,
            payoff_date=detail.payoff_date,
            months_versus_schedule=detail.months_versus_schedule,
        )


class MortgageDetailResponse(BaseModel):
    id: int
    name: str
    lender: str
    contract_principal: Decimal
    annual_interest_percent: Decimal
    start_date: date
    repayment_start_date: date
    term_months: int
    note: str | None
    drawdowns: list[DrawdownResponse]
    rate_periods: list[RatePeriodResponse]
    schedule: list[ScheduleRowResponse]
    summary: MortgageSummaryResponse
    unmatched_paid_dates: list[UnmatchedPaidDateResponse]
    next_unpaid_period_date: date | None
    next_unpaid_payment: Decimal | None
    monthly_payment: MonthlyPaymentResponse | None
    scheduled_end_date: date
    payoff_date: date | None
    months_versus_schedule: int | None

    @classmethod
    def from_detail(cls, detail: MortgageDetail) -> MortgageDetailResponse:
        mortgage = detail.mortgage
        schedule = detail.schedule
        return cls(
            id=mortgage.id,
            name=mortgage.name,
            lender=mortgage.lender,
            contract_principal=mortgage.contract_principal,
            annual_interest_percent=mortgage.annual_interest_percent,
            start_date=mortgage.start_date,
            repayment_start_date=mortgage.repayment_start_date,
            term_months=mortgage.term_months,
            note=mortgage.note,
            drawdowns=[DrawdownResponse.from_drawdown(item) for item in mortgage.drawdowns],
            rate_periods=[RatePeriodResponse.from_period(item) for item in mortgage.rate_periods],
            schedule=[ScheduleRowResponse.from_row(row) for row in schedule.rows],
            summary=MortgageSummaryResponse.from_summary(schedule.summary),
            unmatched_paid_dates=[
                UnmatchedPaidDateResponse.from_mark(mark) for mark in schedule.unmatched_paid_dates
            ],
            next_unpaid_period_date=first_unpaid_period_date(schedule),
            next_unpaid_payment=first_unpaid_payment_amount(schedule),
            monthly_payment=_monthly_payment_response(detail),
            scheduled_end_date=detail.scheduled_end_date,
            payoff_date=detail.payoff_date,
            months_versus_schedule=detail.months_versus_schedule,
        )


class LoginRequest(BaseModel):
    username: str
    password: str


class SessionResponse(BaseModel):
    required: bool
    username: str | None
    has_users: bool


class EquipmentResponse(BaseModel):
    id: int
    room: Room
    name: str
    website: str | None
    price: Decimal | None
    status: EquipmentStatus
    note: str | None
    item_type: str | None

    @classmethod
    def from_item(cls, item: EquipmentItem) -> EquipmentResponse:
        return cls(
            id=item.id,
            room=item.room,
            name=item.name,
            website=item.website,
            price=item.price,
            status=item.status,
            note=item.note,
            item_type=item.item_type,
        )


class PlanLineResponse(BaseModel):
    id: str
    x1: float
    y1: float
    x2: float
    y2: float
    thickness_mm: float
    locked: bool | None = None

    @classmethod
    def from_line(cls, line: PlanLine) -> PlanLineResponse:
        return cls(
            id=line.id,
            x1=line.x1,
            y1=line.y1,
            x2=line.x2,
            y2=line.y2,
            thickness_mm=line.thickness_mm,
            locked=line.locked,
        )


class PlanObjectResponse(BaseModel):
    id: str
    kind: str
    x: float
    y: float
    width_mm: float
    depth_mm: float
    rotation_deg: float
    facing: Literal[1, -1]
    hand: Literal["left", "right"]
    locked: bool | None = None
    height_mm: float | None = None

    @classmethod
    def from_object(cls, obj: PlanObject) -> PlanObjectResponse:
        return cls(
            id=obj.id,
            kind=obj.kind,
            x=obj.x,
            y=obj.y,
            width_mm=obj.width_mm,
            depth_mm=obj.depth_mm,
            rotation_deg=obj.rotation_deg,
            facing=obj.facing,
            hand=obj.hand,
            locked=obj.locked,
            height_mm=obj.height_mm,
        )


class PlanRoomResponse(BaseModel):
    id: str
    name: str
    seed_x: float
    seed_y: float
    covering_id: int | None = None

    @classmethod
    def from_room(cls, room: PlanRoom) -> PlanRoomResponse:
        return cls(
            id=room.id,
            name=room.name,
            seed_x=room.seed_x,
            seed_y=room.seed_y,
            covering_id=room.covering_id,
        )


class PlanDrawingResponse(BaseModel):
    floor_id: str
    unit: Literal["mm"]
    grid_mm: int
    lines: list[PlanLineResponse]
    objects: list[PlanObjectResponse]
    rooms: list[PlanRoomResponse] = Field(default_factory=list)
    updated_at: datetime

    @classmethod
    def from_drawing(cls, drawing: PlanDrawing) -> PlanDrawingResponse:
        return cls(
            floor_id=drawing.floor_id,
            unit=drawing.unit,
            grid_mm=drawing.grid_mm,
            lines=[PlanLineResponse.from_line(line) for line in drawing.lines],
            objects=[PlanObjectResponse.from_object(obj) for obj in drawing.objects],
            rooms=[PlanRoomResponse.from_room(room) for room in drawing.rooms],
            updated_at=drawing.updated_at,
        )


class PlanFloorSlotResponse(BaseModel):
    floor_id: str
    drawing: PlanDrawingResponse | None
    updated_at: datetime | None

    @classmethod
    def from_slot(cls, slot: PlanSlotView) -> PlanFloorSlotResponse:
        drawing = (
            PlanDrawingResponse.from_drawing(slot.drawing) if slot.drawing is not None else None
        )
        return cls(
            floor_id=slot.floor_id,
            drawing=drawing,
            updated_at=slot.updated_at,
        )


class PlanListResponse(BaseModel):
    floors: list[PlanFloorSlotResponse]

    @classmethod
    def from_slots(cls, slots: list[PlanSlotView]) -> PlanListResponse:
        return cls(floors=[PlanFloorSlotResponse.from_slot(slot) for slot in slots])


class SavePlanDrawingRequest(SavePlanDrawing):
    """Request body for replacing the active plan snapshot on one floor."""


class FloorCoveringResponse(BaseModel):
    id: int
    name: str
    content_type: str
    display_width: int
    display_height: int
    tile_width_mm: int
    tile_height_mm: int
    created_at: datetime

    @classmethod
    def from_covering(cls, covering: FloorCovering) -> FloorCoveringResponse:
        return cls(
            id=covering.id,
            name=covering.name,
            content_type=covering.content_type,
            display_width=covering.display_width,
            display_height=covering.display_height,
            tile_width_mm=covering.tile_width_mm,
            tile_height_mm=covering.tile_height_mm,
            created_at=covering.created_at,
        )


class FloorCoveringUpdateRequest(FloorCoveringUpdate):
    """Request body for renaming a covering or changing its tile size."""


class PhotoResponse(BaseModel):
    id: int
    kind: MediaKind
    name: str
    description: str | None
    place: str | None
    phase_id: int | None
    trade_id: int | None
    phase_name: str | None
    trade_name: str | None
    content_type: str
    display_width: int
    display_height: int
    created_at: datetime

    @classmethod
    def from_photo(cls, photo: Photo) -> PhotoResponse:
        return cls(
            id=photo.id,
            kind=photo.kind,
            name=photo.name,
            description=photo.description,
            place=photo.place,
            phase_id=photo.phase_id,
            trade_id=photo.trade_id,
            phase_name=photo.phase_name,
            trade_name=photo.trade_name,
            content_type=photo.content_type,
            display_width=photo.display_width,
            display_height=photo.display_height,
            created_at=photo.created_at,
        )


class BudgetItemLinkResponse(BaseModel):
    id: int
    budget_item_id: int
    invoice_id: int
    invoice_line_id: int | None = None
    invoice_name: str
    line_label: str | None = None
    net: Decimal
    vat_rate_percent: Decimal
    gross: Decimal

    @classmethod
    def from_link_view(cls, link: BudgetItemLinkView) -> BudgetItemLinkResponse:
        return cls(
            id=link.id,
            budget_item_id=link.budget_item_id,
            invoice_id=link.invoice_id,
            invoice_line_id=link.invoice_line_id,
            invoice_name=link.invoice_name,
            line_label=link.line_label,
            net=link.net,
            vat_rate_percent=link.vat_rate_percent,
            gross=link.gross,
        )


class BudgetItemResponse(BaseModel):
    id: int
    name: str
    category: str
    note: str | None = None
    planned_price: Decimal
    real_price: Decimal | None = None
    links: list[BudgetItemLinkResponse] = Field(default_factory=list)

    @classmethod
    def from_view(cls, item: BudgetItemView) -> BudgetItemResponse:
        return cls(
            id=item.id,
            name=item.name,
            category=item.category,
            note=item.note,
            planned_price=item.planned_price,
            real_price=item.real_price,
            links=[BudgetItemLinkResponse.from_link_view(link) for link in item.links],
        )


class BudgetItemListResponse(BaseModel):
    items: list[BudgetItemResponse] = Field(default_factory=list)
    total_planned: Decimal
    total_real: Decimal

    @classmethod
    def from_list_view(cls, data: BudgetItemListView) -> BudgetItemListResponse:
        return cls(
            items=[BudgetItemResponse.from_view(item) for item in data.items],
            total_planned=data.total_planned,
            total_real=data.total_real,
        )


class ScheduleBudgetRefResponse(BaseModel):
    budget_item_id: int
    name: str

    @classmethod
    def from_ref(cls, ref: ScheduleBudgetRef) -> ScheduleBudgetRefResponse:
        return cls(
            budget_item_id=ref.budget_item_id,
            name=ref.name,
        )


class ScheduleTradeResponse(BaseModel):
    id: int
    phase_id: int
    name: str
    sort_order: int
    planned_start: date
    planned_end: date
    actual_start: date | None = None
    actual_end: date | None = None
    status: ScheduleStatus
    budget_links: list[ScheduleBudgetRefResponse] = Field(default_factory=list)

    @classmethod
    def from_trade(cls, trade: ScheduleTrade) -> ScheduleTradeResponse:
        return cls(
            id=trade.id,
            phase_id=trade.phase_id,
            name=trade.name,
            sort_order=trade.sort_order,
            planned_start=trade.planned_start,
            planned_end=trade.planned_end,
            actual_start=trade.actual_start,
            actual_end=trade.actual_end,
            status=trade.status,
            budget_links=[ScheduleBudgetRefResponse.from_ref(link) for link in trade.budget_links],
        )


class SchedulePhaseResponse(BaseModel):
    id: int
    name: str
    sort_order: int
    planned_start: date
    planned_end: date
    actual_start: date | None = None
    actual_end: date | None = None
    status: ScheduleStatus
    budget_links: list[ScheduleBudgetRefResponse] = Field(default_factory=list)
    trades: list[ScheduleTradeResponse] = Field(default_factory=list)

    @classmethod
    def from_phase(cls, phase: SchedulePhase) -> SchedulePhaseResponse:
        return cls(
            id=phase.id,
            name=phase.name,
            sort_order=phase.sort_order,
            planned_start=phase.planned_start,
            planned_end=phase.planned_end,
            actual_start=phase.actual_start,
            actual_end=phase.actual_end,
            status=phase.status,
            budget_links=[ScheduleBudgetRefResponse.from_ref(link) for link in phase.budget_links],
            trades=[ScheduleTradeResponse.from_trade(trade) for trade in phase.trades],
        )


class ScheduleResponse(BaseModel):
    phases: list[SchedulePhaseResponse] = Field(default_factory=list)

    @classmethod
    def from_schedule(cls, schedule: Schedule) -> ScheduleResponse:
        return cls(
            phases=[SchedulePhaseResponse.from_phase(phase) for phase in schedule.phases],
        )


class SupplierResponse(BaseModel):
    id: int
    name: str
    email: EmailStr
    telephone: str | None
    website: str | None
    bank_account_number: str

    @classmethod
    def from_supplier(cls, supplier: Supplier) -> SupplierResponse:
        return cls(
            id=supplier.id,
            name=supplier.name,
            email=supplier.email,
            telephone=supplier.telephone,
            website=str(supplier.website) if supplier.website is not None else None,
            bank_account_number=supplier.bank_account_number,
        )


class InvoiceLineResponse(BaseModel):
    id: int
    invoice_id: int
    label: str
    price_without_vat: Decimal


class InvoiceResponse(BaseModel):
    id: int
    name: str
    category: str
    note: str | None
    price_without_vat: Decimal
    price_with_vat: Decimal
    vat_rate_percent: Decimal
    paid_amount: Decimal
    mortgage_can_cover: bool
    payment_date: date | None
    paid_status: Literal["unpaid", "partial", "paid"]
    supplier: SupplierResponse | None = None
    lines: list[InvoiceLineResponse] = Field(default_factory=list)

    @classmethod
    def from_invoice(cls, invoice: Invoice) -> InvoiceResponse:
        """Copy a domain invoice and add computed gross and paid status."""
        supplier = (
            SupplierResponse.from_supplier(invoice.supplier)
            if invoice.supplier is not None
            else None
        )
        return cls(
            id=invoice.id,
            name=invoice.name,
            category=invoice.category,
            note=invoice.note,
            price_without_vat=invoice.price_without_vat,
            price_with_vat=price_with_vat(
                invoice.price_without_vat,
                invoice.vat_rate_percent,
            ),
            vat_rate_percent=invoice.vat_rate_percent,
            paid_amount=invoice.paid_amount,
            mortgage_can_cover=invoice.mortgage_can_cover,
            payment_date=invoice.payment_date,
            paid_status=invoice_paid_status(invoice),
            supplier=supplier,
            lines=[
                InvoiceLineResponse(
                    id=line.id,
                    invoice_id=line.invoice_id,
                    label=line.label,
                    price_without_vat=line.price_without_vat,
                )
                for line in invoice.lines
            ],
        )
