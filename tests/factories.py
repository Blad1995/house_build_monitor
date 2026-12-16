from __future__ import annotations

from decimal import Decimal

from polyfactory.factories.sqlalchemy_factory import (
    SQLAlchemyFactory,
    SQLAlchemyPersistenceMethod,
)

from database.models import Invoice, InvoiceLine, Supplier


class SupplierFactory(SQLAlchemyFactory[Supplier]):
    __set_relationships__ = False
    __persistence_method__ = SQLAlchemyPersistenceMethod.FLUSH

    name = "Acme Builders s.r.o."
    email = "pay@acme.example"
    telephone = None
    website = None
    bank_account_number = "123456789/0100"


class InvoiceFactory(SQLAlchemyFactory[Invoice]):
    __set_relationships__ = False
    __persistence_method__ = SQLAlchemyPersistenceMethod.FLUSH

    supplier_id = None
    name = "Roof tiles"
    category = "materials"
    note = None
    price_without_vat = Decimal("100.00")
    vat_rate_percent = Decimal("21.00")
    paid_amount = Decimal("0.00")
    mortgage_can_cover = False
    payment_date = None


class InvoiceLineFactory(SQLAlchemyFactory[InvoiceLine]):
    __set_relationships__ = False
    __persistence_method__ = SQLAlchemyPersistenceMethod.FLUSH

    label = "Tiles"
    price_without_vat = Decimal("40.00")
