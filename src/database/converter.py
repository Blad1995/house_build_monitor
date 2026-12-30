from sqlalchemy import inspect as sa_inspect
from sqlalchemy.orm.exc import DetachedInstanceError

from database import models as db
from models import (
    BudgetItem,
    BudgetItemLink,
    EquipmentItem,
    EquipmentStatus,
    Invoice,
    InvoiceLine,
    Room,
    Supplier,
    User,
)
from models.mortgage import (
    Mortgage,
    MortgageDrawdown,
    MortgagePaymentMark,
    MortgageRatePeriod,
)
from models.floor_covering import FloorCovering
from models.photo import MediaKind, Photo
from models.plan import PlanFloorDocumentEnvelope, StoredFloorPlan
from models.schedule import ScheduleBudgetRef, SchedulePhase, ScheduleStatus, ScheduleTrade


def user_from_row(row: db.User) -> User:
    return User(
        id=row.id,
        username=row.username,
    )


def equipment_item_from_row(row: db.EquipmentItem) -> EquipmentItem:
    return EquipmentItem(
        id=row.id,
        room=Room(row.room),
        name=row.name,
        website=row.website,
        price=row.price,
        status=EquipmentStatus(row.status),
        note=row.note,
        item_type=row.item_type,
    )


def supplier_to_domain(row: db.Supplier) -> Supplier:
    return Supplier(
        id=row.id,
        name=row.name,
        email=row.email,
        telephone=row.telephone,
        website=row.website,
        bank_account_number=row.bank_account_number,
    )


def budget_item_link_to_domain(row: db.BudgetItemLink) -> BudgetItemLink:
    invoice = row.invoice
    if row.invoice_line_id is not None:
        line = row.invoice_line
        if line is None:
            raise ValueError(
                f"budget link {row.id} points at missing invoice line {row.invoice_line_id}"
            )
        return BudgetItemLink(
            id=row.id,
            budget_item_id=row.budget_item_id,
            invoice_id=row.invoice_id,
            invoice_line_id=row.invoice_line_id,
            invoice_name=invoice.name,
            line_label=line.label,
            net=line.price_without_vat,
            vat_rate_percent=invoice.vat_rate_percent,
        )
    return BudgetItemLink(
        id=row.id,
        budget_item_id=row.budget_item_id,
        invoice_id=row.invoice_id,
        invoice_line_id=None,
        invoice_name=invoice.name,
        line_label=None,
        net=invoice.price_without_vat,
        vat_rate_percent=invoice.vat_rate_percent,
    )


def budget_item_to_domain(row: db.BudgetItem) -> BudgetItem:
    return BudgetItem(
        id=row.id,
        name=row.name,
        category=row.category,
        note=row.note,
        planned_price=row.planned_price,
        links=[budget_item_link_to_domain(link) for link in row.links],
    )


def invoice_line_to_domain(row: db.InvoiceLine) -> InvoiceLine:
    return InvoiceLine(
        id=row.id,
        invoice_id=row.invoice_id,
        label=row.label,
        price_without_vat=row.price_without_vat,
    )


def _invoice_supplier_to_domain(row: db.Invoice) -> Supplier | None:
    if row.supplier_id is None:
        return None
    try:
        state = sa_inspect(row)
        if "supplier" not in state.unloaded:
            if row.supplier is not None:
                return supplier_to_domain(row.supplier)
    except DetachedInstanceError:
        pass
    return None


def invoice_to_domain(row: db.Invoice) -> Invoice:
    return Invoice(
        id=row.id,
        name=row.name,
        category=row.category,
        note=row.note,
        price_without_vat=row.price_without_vat,
        vat_rate_percent=row.vat_rate_percent,
        paid_amount=row.paid_amount,
        mortgage_can_cover=row.mortgage_can_cover,
        payment_date=row.payment_date,
        supplier=_invoice_supplier_to_domain(row),
        lines=[invoice_line_to_domain(line) for line in row.lines],
    )


def drawdown_to_domain(row: db.MortgageDrawdown) -> MortgageDrawdown:
    return MortgageDrawdown(
        id=row.id,
        mortgage_id=row.mortgage_id,
        drawn_on=row.drawn_on,
        amount=row.amount,
        note=row.note,
    )


def rate_period_to_domain(row: db.MortgageRatePeriod) -> MortgageRatePeriod:
    return MortgageRatePeriod(
        id=row.id,
        mortgage_id=row.mortgage_id,
        effective_from=row.effective_from,
        effective_until=row.effective_until,
        annual_interest_percent=row.annual_interest_percent,
        fixed_monthly_payment=row.fixed_monthly_payment,
    )


def payment_mark_to_domain(row: db.MortgagePayment) -> MortgagePaymentMark:
    return MortgagePaymentMark(
        id=row.id,
        mortgage_id=row.mortgage_id,
        period_date=row.period_date,
        paid_on=row.paid_on,
    )


def _schedule_budget_ref_from_budget_row(row: db.BudgetItem) -> ScheduleBudgetRef:
    return ScheduleBudgetRef(
        budget_item_id=row.id,
        name=row.name,
    )


def photo_from_row(row: db.Photo) -> Photo:
    phase_name = row.phase.name if row.phase is not None else None
    trade_name = row.trade.name if row.trade is not None else None
    return Photo(
        id=row.id,
        kind=MediaKind(row.kind),
        name=row.name,
        description=row.description,
        place=row.place,
        phase_id=row.phase_id,
        trade_id=row.trade_id,
        phase_name=phase_name,
        trade_name=trade_name,
        original_key=row.original_key,
        content_type=row.content_type,
        display_width=row.display_width,
        display_height=row.display_height,
        created_at=row.created_at,
    )


def schedule_trade_from_row(row: db.ScheduleTrade) -> ScheduleTrade:
    budget_refs = [
        _schedule_budget_ref_from_budget_row(link.budget_item) for link in row.budget_links
    ]
    return ScheduleTrade(
        id=row.id,
        phase_id=row.phase_id,
        name=row.name,
        sort_order=row.sort_order,
        planned_start=row.planned_start,
        planned_end=row.planned_end,
        actual_start=row.actual_start,
        actual_end=row.actual_end,
        status=ScheduleStatus(row.status),
        budget_links=budget_refs,
    )


def schedule_phase_from_row(row: db.SchedulePhase) -> SchedulePhase:
    phase_budget_refs = [
        _schedule_budget_ref_from_budget_row(link.budget_item) for link in row.budget_links
    ]
    return SchedulePhase(
        id=row.id,
        name=row.name,
        sort_order=row.sort_order,
        planned_start=row.planned_start,
        planned_end=row.planned_end,
        actual_start=row.actual_start,
        actual_end=row.actual_end,
        status=ScheduleStatus(row.status),
        budget_links=phase_budget_refs,
        trades=[schedule_trade_from_row(trade) for trade in row.trades],
    )


def floor_covering_from_row(row: db.FloorCovering) -> FloorCovering:
    return FloorCovering(
        id=row.id,
        name=row.name,
        original_key=row.original_key,
        content_type=row.content_type,
        display_width=row.display_width,
        display_height=row.display_height,
        tile_width_mm=row.tile_width_mm,
        tile_height_mm=row.tile_height_mm,
        created_at=row.created_at,
    )


def floor_plan_from_row(row: db.FloorPlan) -> StoredFloorPlan:
    envelope = PlanFloorDocumentEnvelope.model_validate(row.document)
    return StoredFloorPlan(
        floor_id=row.floor_id,
        envelope=envelope,
        updated_at=row.updated_at,
    )


def mortgage_to_domain(row: db.Mortgage) -> Mortgage:
    sorted_rate_periods = sorted(
        row.rate_periods,
        key=lambda period: (period.effective_from, period.id),
    )
    return Mortgage(
        id=row.id,
        name=row.name,
        lender=row.lender,
        contract_principal=row.contract_principal,
        annual_interest_percent=row.annual_interest_percent,
        start_date=row.start_date,
        repayment_start_date=row.repayment_start_date,
        term_months=row.term_months,
        note=row.note,
        drawdowns=[drawdown_to_domain(drawdown) for drawdown in row.drawdowns],
        rate_periods=[rate_period_to_domain(period) for period in sorted_rate_periods],
        payment_marks=[payment_mark_to_domain(mark) for mark in row.payments],
    )
