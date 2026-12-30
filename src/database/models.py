from __future__ import annotations

from datetime import UTC, date, datetime
from decimal import Decimal

from sqlalchemy import (
    JSON,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


def _utc_now_naive() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None)


class Base(DeclarativeBase):
    """Declarative base for all mapped tables."""


class Supplier(Base):
    __tablename__ = "suppliers"
    __table_args__ = (
        CheckConstraint("length(trim(name)) > 0", name="ck_suppliers_name_not_blank"),
        CheckConstraint(
            "length(trim(bank_account_number)) > 0",
            name="ck_suppliers_bank_account_not_blank",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    email: Mapped[str] = mapped_column(String(254))
    telephone: Mapped[str | None] = mapped_column(String(50))
    website: Mapped[str | None] = mapped_column(String(2048))
    bank_account_number: Mapped[str] = mapped_column(String(50))
    invoices: Mapped[list[Invoice]] = relationship(back_populates="supplier")


class Invoice(Base):
    __tablename__ = "invoices"
    __table_args__ = (
        CheckConstraint("length(trim(name)) > 0", name="ck_invoices_name_not_blank"),
        CheckConstraint("length(trim(category)) > 0", name="ck_invoices_category_not_blank"),
        CheckConstraint("price_without_vat >= 0", name="ck_invoices_net_non_negative"),
        CheckConstraint("vat_rate_percent >= 0", name="ck_invoices_vat_non_negative"),
        CheckConstraint("paid_amount >= 0", name="ck_invoices_paid_non_negative"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    category: Mapped[str] = mapped_column(String(200))
    note: Mapped[str | None] = mapped_column(String(2000))
    price_without_vat: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    vat_rate_percent: Mapped[Decimal] = mapped_column(Numeric(5, 2))
    paid_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    mortgage_can_cover: Mapped[bool] = mapped_column(default=False)
    payment_date: Mapped[date | None]
    supplier_id: Mapped[int | None] = mapped_column(
        ForeignKey("suppliers.id", ondelete="RESTRICT"),
    )
    supplier: Mapped[Supplier | None] = relationship(back_populates="invoices")
    lines: Mapped[list[InvoiceLine]] = relationship(
        back_populates="invoice",
        cascade="all, delete-orphan",
    )
    budget_links: Mapped[list[BudgetItemLink]] = relationship(
        back_populates="invoice",
        cascade="all, delete-orphan",
    )


class InvoiceLine(Base):
    __tablename__ = "invoice_lines"
    __table_args__ = (
        CheckConstraint("length(trim(label)) > 0", name="ck_invoice_lines_label_not_blank"),
        CheckConstraint("price_without_vat >= 0", name="ck_invoice_lines_net_non_negative"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    invoice_id: Mapped[int] = mapped_column(ForeignKey("invoices.id", ondelete="CASCADE"))
    label: Mapped[str] = mapped_column(String(200))
    price_without_vat: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    invoice: Mapped[Invoice] = relationship(back_populates="lines")
    budget_links: Mapped[list[BudgetItemLink]] = relationship(
        back_populates="invoice_line",
        cascade="all, delete-orphan",
    )


class BudgetItem(Base):
    __tablename__ = "budget_items"
    __table_args__ = (
        CheckConstraint("length(trim(name)) > 0", name="ck_budget_items_name_not_blank"),
        CheckConstraint(
            "length(trim(category)) > 0",
            name="ck_budget_items_category_not_blank",
        ),
        CheckConstraint("planned_price >= 0", name="ck_budget_items_planned_non_negative"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    category: Mapped[str] = mapped_column(String(200))
    note: Mapped[str | None] = mapped_column(String(2000))
    planned_price: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    links: Mapped[list[BudgetItemLink]] = relationship(
        back_populates="budget_item",
        cascade="all, delete-orphan",
    )
    schedule_phase_links: Mapped[list[SchedulePhaseBudgetLink]] = relationship(
        back_populates="budget_item",
        cascade="all, delete-orphan",
    )
    schedule_trade_links: Mapped[list[ScheduleTradeBudgetLink]] = relationship(
        back_populates="budget_item",
        cascade="all, delete-orphan",
    )


class BudgetItemLink(Base):
    __tablename__ = "budget_item_links"
    __table_args__ = (
        Index(
            "uq_budget_links_line",
            "invoice_line_id",
            unique=True,
            sqlite_where=text("invoice_line_id IS NOT NULL"),
            postgresql_where=text("invoice_line_id IS NOT NULL"),
        ),
        Index(
            "uq_budget_links_header",
            "invoice_id",
            unique=True,
            sqlite_where=text("invoice_line_id IS NULL"),
            postgresql_where=text("invoice_line_id IS NULL"),
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    budget_item_id: Mapped[int] = mapped_column(
        ForeignKey("budget_items.id", ondelete="CASCADE"),
    )
    invoice_id: Mapped[int] = mapped_column(
        ForeignKey("invoices.id", ondelete="CASCADE"),
    )
    invoice_line_id: Mapped[int | None] = mapped_column(
        ForeignKey("invoice_lines.id", ondelete="CASCADE"),
    )
    budget_item: Mapped[BudgetItem] = relationship(back_populates="links")
    invoice: Mapped[Invoice] = relationship(back_populates="budget_links")
    invoice_line: Mapped[InvoiceLine | None] = relationship(back_populates="budget_links")


_SCHEDULE_TABLE_ARGS = (
    CheckConstraint("length(trim(name)) > 0", name="ck_schedule_name_not_blank"),
    CheckConstraint("sort_order >= 0", name="ck_schedule_sort_order_non_negative"),
    CheckConstraint(
        "planned_end >= planned_start",
        name="ck_schedule_planned_date_order",
    ),
    CheckConstraint(
        "actual_end IS NULL OR actual_start IS NULL OR actual_end >= actual_start",
        name="ck_schedule_actual_date_order",
    ),
    CheckConstraint(
        "status IN ('not_started', 'in_progress', 'done')",
        name="ck_schedule_status",
    ),
)


class SchedulePhase(Base):
    __tablename__ = "schedule_phases"
    __table_args__ = _SCHEDULE_TABLE_ARGS

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    sort_order: Mapped[int] = mapped_column(default=0)
    planned_start: Mapped[date]
    planned_end: Mapped[date]
    actual_start: Mapped[date | None]
    actual_end: Mapped[date | None]
    status: Mapped[str] = mapped_column(String(20))
    trades: Mapped[list[ScheduleTrade]] = relationship(
        back_populates="phase",
        cascade="all, delete-orphan",
        order_by="ScheduleTrade.sort_order, ScheduleTrade.id",
    )
    budget_links: Mapped[list[SchedulePhaseBudgetLink]] = relationship(
        back_populates="phase",
        cascade="all, delete-orphan",
    )


class ScheduleTrade(Base):
    __tablename__ = "schedule_trades"
    __table_args__ = _SCHEDULE_TABLE_ARGS

    id: Mapped[int] = mapped_column(primary_key=True)
    phase_id: Mapped[int] = mapped_column(
        ForeignKey("schedule_phases.id", ondelete="CASCADE"),
    )
    name: Mapped[str] = mapped_column(String(200))
    sort_order: Mapped[int] = mapped_column(default=0)
    planned_start: Mapped[date]
    planned_end: Mapped[date]
    actual_start: Mapped[date | None]
    actual_end: Mapped[date | None]
    status: Mapped[str] = mapped_column(String(20))
    phase: Mapped[SchedulePhase] = relationship(back_populates="trades")
    budget_links: Mapped[list[ScheduleTradeBudgetLink]] = relationship(
        back_populates="trade",
        cascade="all, delete-orphan",
    )


class SchedulePhaseBudgetLink(Base):
    __tablename__ = "schedule_phase_budget_links"
    __table_args__ = (
        UniqueConstraint(
            "phase_id",
            "budget_item_id",
            name="uq_schedule_phase_budget_links_phase_item",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    phase_id: Mapped[int] = mapped_column(
        ForeignKey("schedule_phases.id", ondelete="CASCADE"),
    )
    budget_item_id: Mapped[int] = mapped_column(
        ForeignKey("budget_items.id", ondelete="CASCADE"),
    )
    phase: Mapped[SchedulePhase] = relationship(back_populates="budget_links")
    budget_item: Mapped[BudgetItem] = relationship(back_populates="schedule_phase_links")


class ScheduleTradeBudgetLink(Base):
    __tablename__ = "schedule_trade_budget_links"
    __table_args__ = (
        UniqueConstraint(
            "trade_id",
            "budget_item_id",
            name="uq_schedule_trade_budget_links_trade_item",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    trade_id: Mapped[int] = mapped_column(
        ForeignKey("schedule_trades.id", ondelete="CASCADE"),
    )
    budget_item_id: Mapped[int] = mapped_column(
        ForeignKey("budget_items.id", ondelete="CASCADE"),
    )
    trade: Mapped[ScheduleTrade] = relationship(back_populates="budget_links")
    budget_item: Mapped[BudgetItem] = relationship(back_populates="schedule_trade_links")


class Photo(Base):
    __tablename__ = "photos"
    __table_args__ = (
        CheckConstraint("kind IN ('photo')", name="ck_photos_kind"),
        CheckConstraint("length(trim(name)) > 0", name="ck_photos_name_not_blank"),
        CheckConstraint(
            "description IS NULL OR length(trim(description)) > 0",
            name="ck_photos_description_not_blank",
        ),
        CheckConstraint(
            "place IS NULL OR length(trim(place)) > 0",
            name="ck_photos_place_not_blank",
        ),
        CheckConstraint(
            "length(trim(original_key)) > 0",
            name="ck_photos_original_key_not_blank",
        ),
        CheckConstraint(
            "length(trim(content_type)) > 0",
            name="ck_photos_content_type_not_blank",
        ),
        CheckConstraint("display_width > 0", name="ck_photos_display_width_positive"),
        CheckConstraint("display_height > 0", name="ck_photos_display_height_positive"),
        CheckConstraint(
            "trade_id IS NULL OR phase_id IS NOT NULL",
            name="ck_photos_trade_requires_phase",
        ),
        Index("ix_photos_phase_id", "phase_id"),
        Index("ix_photos_trade_id", "trade_id"),
        Index("ix_photos_place", "place"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(String(20))
    name: Mapped[str] = mapped_column(String(200))
    description: Mapped[str | None] = mapped_column(String(2000))
    place: Mapped[str | None] = mapped_column(String(100))
    phase_id: Mapped[int | None] = mapped_column(
        ForeignKey("schedule_phases.id", ondelete="RESTRICT"),
    )
    trade_id: Mapped[int | None] = mapped_column(
        ForeignKey("schedule_trades.id", ondelete="SET NULL"),
    )
    original_key: Mapped[str] = mapped_column(Text)
    content_type: Mapped[str] = mapped_column(String(100))
    display_width: Mapped[int]
    display_height: Mapped[int]
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=False),
        server_default=text("CURRENT_TIMESTAMP"),
    )
    phase: Mapped[SchedulePhase | None] = relationship()
    trade: Mapped[ScheduleTrade | None] = relationship()


class EquipmentItem(Base):
    __tablename__ = "equipment_items"
    __table_args__ = (
        CheckConstraint("length(trim(name)) > 0", name="ck_equipment_items_name_not_blank"),
        CheckConstraint(
            "price IS NULL OR price >= 0",
            name="ck_equipment_items_price_non_negative",
        ),
        CheckConstraint(
            "item_type IS NULL OR length(trim(item_type)) > 0",
            name="ck_equipment_items_item_type_not_blank",
        ),
        CheckConstraint(
            "status IN ('idea', 'shortlist', 'favorite', 'bought', 'rejected')",
            name="ck_equipment_items_status",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    room: Mapped[str] = mapped_column(String(50))
    name: Mapped[str] = mapped_column(String(200))
    website: Mapped[str | None] = mapped_column(String(2048))
    price: Mapped[Decimal | None] = mapped_column(Numeric(12, 2))
    status: Mapped[str] = mapped_column(String(20))
    note: Mapped[str | None] = mapped_column(String(2000))
    item_type: Mapped[str | None] = mapped_column(String(100))


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        UniqueConstraint("username", name="uq_users_username"),
        CheckConstraint("length(trim(username)) > 0", name="ck_users_username_not_blank"),
        CheckConstraint(
            "length(trim(password_hash)) > 0",
            name="ck_users_password_hash_not_blank",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    username: Mapped[str] = mapped_column(String(64))
    password_hash: Mapped[str] = mapped_column(String(255))


class Mortgage(Base):
    __tablename__ = "mortgages"
    __table_args__ = (
        CheckConstraint("length(trim(name)) > 0", name="ck_mortgages_name_not_blank"),
        CheckConstraint("length(trim(lender)) > 0", name="ck_mortgages_lender_not_blank"),
        CheckConstraint(
            "contract_principal > 0",
            name="ck_mortgages_contract_principal_positive",
        ),
        CheckConstraint(
            "annual_interest_percent >= 0 AND annual_interest_percent <= 100",
            name="ck_mortgages_annual_interest_range",
        ),
        CheckConstraint(
            "term_months >= 1 AND term_months <= 600",
            name="ck_mortgages_term_months_range",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    lender: Mapped[str] = mapped_column(String(200))
    contract_principal: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    annual_interest_percent: Mapped[Decimal] = mapped_column(Numeric(6, 3))
    start_date: Mapped[date]
    repayment_start_date: Mapped[date]
    term_months: Mapped[int]
    note: Mapped[str | None] = mapped_column(String(2000))
    drawdowns: Mapped[list[MortgageDrawdown]] = relationship(
        back_populates="mortgage",
        cascade="all, delete-orphan",
    )
    rate_periods: Mapped[list[MortgageRatePeriod]] = relationship(
        back_populates="mortgage",
        cascade="all, delete-orphan",
    )
    payments: Mapped[list[MortgagePayment]] = relationship(
        back_populates="mortgage",
        cascade="all, delete-orphan",
    )


class MortgageDrawdown(Base):
    __tablename__ = "mortgage_drawdowns"
    __table_args__ = (CheckConstraint("amount > 0", name="ck_mortgage_drawdowns_amount_positive"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    mortgage_id: Mapped[int] = mapped_column(
        ForeignKey("mortgages.id", ondelete="CASCADE"),
    )
    drawn_on: Mapped[date]
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    note: Mapped[str | None] = mapped_column(String(2000))
    mortgage: Mapped[Mortgage] = relationship(back_populates="drawdowns")


class MortgageRatePeriod(Base):
    __tablename__ = "mortgage_rate_periods"
    __table_args__ = (
        CheckConstraint(
            "effective_from <= effective_until",
            name="ck_mortgage_rate_periods_date_order",
        ),
        CheckConstraint(
            "annual_interest_percent >= 0 AND annual_interest_percent <= 100",
            name="ck_mortgage_rate_periods_annual_interest_range",
        ),
        CheckConstraint(
            "fixed_monthly_payment > 0",
            name="ck_mortgage_rate_periods_payment_positive",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    mortgage_id: Mapped[int] = mapped_column(
        ForeignKey("mortgages.id", ondelete="CASCADE"),
    )
    effective_from: Mapped[date]
    effective_until: Mapped[date]
    annual_interest_percent: Mapped[Decimal] = mapped_column(Numeric(6, 3))
    fixed_monthly_payment: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    mortgage: Mapped[Mortgage] = relationship(back_populates="rate_periods")


class FloorCovering(Base):
    __tablename__ = "floor_coverings"
    __table_args__ = (
        CheckConstraint(
            "length(trim(name)) > 0",
            name="ck_floor_coverings_name_not_blank",
        ),
        CheckConstraint(
            "length(trim(original_key)) > 0",
            name="ck_floor_coverings_original_key_not_blank",
        ),
        CheckConstraint(
            "length(trim(content_type)) > 0",
            name="ck_floor_coverings_content_type_not_blank",
        ),
        CheckConstraint(
            "display_width > 0",
            name="ck_floor_coverings_display_width_positive",
        ),
        CheckConstraint(
            "display_height > 0",
            name="ck_floor_coverings_display_height_positive",
        ),
        CheckConstraint(
            "tile_width_mm > 0",
            name="ck_floor_coverings_tile_width_positive",
        ),
        CheckConstraint(
            "tile_height_mm > 0",
            name="ck_floor_coverings_tile_height_positive",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    original_key: Mapped[str] = mapped_column(Text)
    content_type: Mapped[str] = mapped_column(String(100))
    display_width: Mapped[int]
    display_height: Mapped[int]
    tile_width_mm: Mapped[int]
    tile_height_mm: Mapped[int]
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=False),
        server_default=text("CURRENT_TIMESTAMP"),
    )


class FloorPlan(Base):
    __tablename__ = "floor_plans"
    __table_args__ = (
        CheckConstraint(
            "floor_id IN ('ground', 'upper')",
            name="ck_floor_plans_floor_id",
        ),
    )

    floor_id: Mapped[str] = mapped_column(String(32), primary_key=True)
    document: Mapped[dict] = mapped_column(JSON, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(),
        server_default=text("CURRENT_TIMESTAMP"),
        onupdate=_utc_now_naive,
        nullable=False,
    )


class MortgagePayment(Base):
    __tablename__ = "mortgage_payments"
    __table_args__ = (
        UniqueConstraint(
            "mortgage_id",
            "period_date",
            name="uq_mortgage_payments_mortgage_period",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    mortgage_id: Mapped[int] = mapped_column(
        ForeignKey("mortgages.id", ondelete="CASCADE"),
    )
    period_date: Mapped[date]
    paid_on: Mapped[date]
    mortgage: Mapped[Mortgage] = relationship(back_populates="payments")
