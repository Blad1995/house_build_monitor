from __future__ import annotations

import asyncio
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from datetime import date
from decimal import Decimal, InvalidOperation
from typing import Annotated

import typer
from sqlalchemy.ext.asyncio import AsyncSession

from database.connection import session_manager
from database.schema import upgrade_schema
from logging_setup import configure_logging
from models import InvoiceLineUpdate, InvoiceUpdate, NewInvoice, NewInvoiceLine
from services.invoices import (
    InvoiceLineNotFoundError,
    InvoiceNetDerivedError,
    InvoiceNotFoundError,
    add_line,
    create_invoice,
    delete_invoice,
    delete_line,
    get_invoice,
    list_invoices,
    price_with_vat,
    update_invoice,
    update_line,
)
from services.users import UsernameTakenError, create_user
from settings import get_settings

app = typer.Typer(
    no_args_is_help=True,
    help="Track house build progress and expenses.",
)
invoice_app = typer.Typer(no_args_is_help=True, help="Manage expense invoices.")
line_app = typer.Typer(no_args_is_help=True, help="Manage invoice line items.")
user_app = typer.Typer(no_args_is_help=True, help="Manage login accounts.")
app.add_typer(invoice_app, name="invoice")
app.add_typer(line_app, name="line")
app.add_typer(user_app, name="user")


@app.callback()
def main() -> None:
    """Track house build progress and expenses."""
    configure_logging(get_settings())
    upgrade_schema()


def parse_decimal(value: str, field_name: str) -> Decimal:
    """Parse a money or rate value from a CLI option string.

    Parameters
    ----------
    value
        Raw text from the user.
    field_name
        Name of the flag or argument, for error text.

    Returns
    -------
    Decimal
        Parsed amount or rate.

    Raises
    ------
    typer.BadParameter
        If the text is not a valid decimal.

    """
    try:
        return Decimal(value)
    except InvalidOperation as exc:
        raise typer.BadParameter(f"invalid {field_name}: {value!r}") from exc


def parse_line_spec(spec: str) -> NewInvoiceLine:
    """Build a new line item from a LABEL:PRICE option value.

    Parameters
    ----------
    spec
        Single --line value in the form LABEL:PRICE.

    Returns
    -------
    NewInvoiceLine
        Parsed label and net price.

    Raises
    ------
    typer.BadParameter
        If the format is wrong or the label is empty.

    """
    if ":" not in spec:
        raise typer.BadParameter(f"each --line must be LABEL:PRICE, got {spec!r}")
    label, _, price_part = spec.partition(":")
    label = label.strip()
    if not label:
        raise typer.BadParameter("line label must not be empty")
    price = parse_decimal(price_part.strip(), "line price")
    return NewInvoiceLine(label=label, price_without_vat=price)


@asynccontextmanager
async def session_scope() -> AsyncGenerator[AsyncSession]:
    """Open a database session, commit on success, and roll back on error.

    Yields
    ------
    AsyncSession
        Active async SQLAlchemy session for CLI commands.

    """
    if session_manager.session_factory is None:
        raise RuntimeError("Database session factory is not initialized.")
    async with session_manager.session_factory() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise


@invoice_app.command("add")
def invoice_add(
    name: Annotated[str, typer.Option("--name", help="Invoice name or title.")],
    category: Annotated[str, typer.Option("--category", help="Expense category.")],
    vat_rate: Annotated[str, typer.Option("--vat-rate", help="VAT rate percent, e.g. 21.")],
    price: Annotated[
        str | None,
        typer.Option("--price", help="Net amount when the invoice has no line items."),
    ] = None,
    note: Annotated[str | None, typer.Option("--note")] = None,
    paid: Annotated[str, typer.Option("--paid", help="Paid amount.")] = "0",
    mortgage: Annotated[bool, typer.Option("--mortgage", help="Mortgage can cover.")] = False,
    payment_date: Annotated[
        date | None,
        typer.Option("--payment-date", formats=["%Y-%m-%d"]),
    ] = None,
    line_specs: Annotated[
        list[str] | None,
        typer.Option("--line", help="Line as LABEL:PRICE. Repeat for multiple lines."),
    ] = None,
) -> None:
    """Persist a new expense invoice with a net price or with line items."""
    specs = line_specs or []
    lines = [parse_line_spec(spec) for spec in specs]
    if not lines and price is None:
        raise typer.BadParameter("--price is required when no --line options are given")
    if lines and price is not None:
        raise typer.BadParameter("omit --price when you pass --line options")

    payload: dict[str, object] = {
        "name": name,
        "category": category,
        "note": note,
        "vat_rate_percent": parse_decimal(vat_rate, "vat-rate"),
        "paid_amount": parse_decimal(paid, "paid"),
        "mortgage_can_cover": mortgage,
        "payment_date": payment_date,
        "lines": lines,
    }
    if not lines:
        assert price is not None
        payload["price_without_vat"] = parse_decimal(price, "price")

    try:
        data = NewInvoice.model_validate(payload)
    except ValueError as exc:
        raise typer.BadParameter(str(exc)) from exc

    async def run() -> None:
        async with session_scope() as session:
            try:
                saved = await create_invoice(session, data)
            except (InvoiceNotFoundError, InvoiceNetDerivedError) as exc:
                typer.echo(str(exc), err=True)
                raise typer.Exit(1) from None
            typer.echo(f"Saved invoice {saved.id}, net {saved.price_without_vat} CZK")

    asyncio.run(run())


@invoice_app.command("list")
def invoice_list() -> None:
    """Print all expense invoices as a tab-separated summary."""

    async def run() -> None:
        async with session_scope() as session:
            rows = await list_invoices(session)
        if not rows:
            typer.echo("No invoices.")
            return
        for invoice in rows:
            gross = price_with_vat(invoice.price_without_vat, invoice.vat_rate_percent)
            paid_on = invoice.payment_date.isoformat() if invoice.payment_date else ""
            typer.echo(
                f"{invoice.id}\t{invoice.name}\t{invoice.category}\t"
                f"{invoice.price_without_vat}\t{gross}\t{invoice.paid_amount}\t{paid_on}"
            )

    asyncio.run(run())


@invoice_app.command("show")
def invoice_show(
    invoice_id: Annotated[int, typer.Argument(help="Invoice id.")],
) -> None:
    """Print one expense invoice and its line items."""

    async def run() -> None:
        async with session_scope() as session:
            try:
                invoice = await get_invoice(session, invoice_id)
            except InvoiceNotFoundError as exc:
                typer.echo(str(exc), err=True)
                raise typer.Exit(1) from None

        gross = price_with_vat(invoice.price_without_vat, invoice.vat_rate_percent)
        typer.echo(f"Invoice {invoice.id}")
        typer.echo(f"  name: {invoice.name}")
        typer.echo(f"  category: {invoice.category}")
        if invoice.note:
            typer.echo(f"  note: {invoice.note}")
        typer.echo(f"  net: {invoice.price_without_vat} CZK")
        typer.echo(f"  VAT rate: {invoice.vat_rate_percent}%")
        typer.echo(f"  gross: {gross} CZK")
        typer.echo(f"  paid: {invoice.paid_amount} CZK")
        typer.echo(f"  mortgage can cover: {invoice.mortgage_can_cover}")
        if invoice.payment_date:
            typer.echo(f"  payment date: {invoice.payment_date.isoformat()}")
        if invoice.lines:
            typer.echo("  lines:")
            for item in invoice.lines:
                typer.echo(f"    {item.id}\t{item.label}\t{item.price_without_vat}")
        else:
            typer.echo("  lines: (none)")

    asyncio.run(run())


@invoice_app.command("update")
def invoice_update(
    invoice_id: Annotated[int, typer.Argument(help="Invoice id.")],
    name: Annotated[str | None, typer.Option("--name")] = None,
    category: Annotated[str | None, typer.Option("--category")] = None,
    note: Annotated[str | None, typer.Option("--note")] = None,
    price: Annotated[
        str | None,
        typer.Option("--price", help="Net amount when the invoice has no lines."),
    ] = None,
    vat_rate: Annotated[str | None, typer.Option("--vat-rate")] = None,
    paid: Annotated[str | None, typer.Option("--paid")] = None,
    mortgage: Annotated[
        bool | None,
        typer.Option("--mortgage/--no-mortgage", help="Mortgage can cover."),
    ] = None,
    payment_date: Annotated[
        date | None,
        typer.Option("--payment-date", formats=["%Y-%m-%d"]),
    ] = None,
) -> None:
    """Change header fields on an existing expense invoice."""
    fields: dict[str, object] = {}
    if name is not None:
        fields["name"] = name
    if category is not None:
        fields["category"] = category
    if note is not None:
        fields["note"] = note
    if price is not None:
        fields["price_without_vat"] = parse_decimal(price, "price")
    if vat_rate is not None:
        fields["vat_rate_percent"] = parse_decimal(vat_rate, "vat-rate")
    if paid is not None:
        fields["paid_amount"] = parse_decimal(paid, "paid")
    if mortgage is not None:
        fields["mortgage_can_cover"] = mortgage
    if payment_date is not None:
        fields["payment_date"] = payment_date

    if not fields:
        raise typer.BadParameter("pass at least one option to update")

    data = InvoiceUpdate.model_validate(fields)

    async def run() -> None:
        async with session_scope() as session:
            try:
                saved = await update_invoice(session, invoice_id, data)
            except (InvoiceNotFoundError, InvoiceNetDerivedError) as exc:
                typer.echo(str(exc), err=True)
                raise typer.Exit(1) from None
            typer.echo(f"Saved invoice {saved.id}, net {saved.price_without_vat} CZK")

    asyncio.run(run())


@invoice_app.command("delete")
def invoice_delete(
    invoice_id: Annotated[int, typer.Argument(help="Invoice id.")],
) -> None:
    """Remove an expense invoice and its line items from the database."""

    async def run() -> None:
        async with session_scope() as session:
            try:
                await delete_invoice(session, invoice_id)
            except InvoiceNotFoundError as exc:
                typer.echo(str(exc), err=True)
                raise typer.Exit(1) from None
        typer.echo(f"Deleted invoice {invoice_id}")

    asyncio.run(run())


@line_app.command("add")
def line_add(
    invoice_id: Annotated[int, typer.Argument(help="Invoice id.")],
    label: Annotated[str, typer.Option("--label")],
    price: Annotated[str, typer.Option("--price", help="Line net amount.")],
) -> None:
    """Add a line item and refresh the parent invoice net price."""
    data = NewInvoiceLine(label=label, price_without_vat=parse_decimal(price, "price"))

    async def run() -> None:
        async with session_scope() as session:
            try:
                saved = await add_line(session, invoice_id, data)
            except (InvoiceNotFoundError, InvoiceNetDerivedError) as exc:
                typer.echo(str(exc), err=True)
                raise typer.Exit(1) from None
            typer.echo(f"Saved invoice {saved.id}, net {saved.price_without_vat} CZK")

    asyncio.run(run())


@line_app.command("update")
def line_update(
    line_id: Annotated[int, typer.Argument(help="Line id.")],
    label: Annotated[str | None, typer.Option("--label")] = None,
    price: Annotated[str | None, typer.Option("--price")] = None,
) -> None:
    """Change a line item and refresh the parent invoice net price."""
    fields: dict[str, object] = {}
    if label is not None:
        fields["label"] = label
    if price is not None:
        fields["price_without_vat"] = parse_decimal(price, "price")
    if not fields:
        raise typer.BadParameter("pass --label and/or --price")

    data = InvoiceLineUpdate.model_validate(fields)

    async def run() -> None:
        async with session_scope() as session:
            try:
                saved = await update_line(session, line_id, data)
            except (InvoiceLineNotFoundError, InvoiceNetDerivedError) as exc:
                typer.echo(str(exc), err=True)
                raise typer.Exit(1) from None
            typer.echo(f"Saved invoice {saved.id}, net {saved.price_without_vat} CZK")

    asyncio.run(run())


@line_app.command("delete")
def line_delete(
    line_id: Annotated[int, typer.Argument(help="Line id.")],
) -> None:
    """Remove a line item and leave the invoice net unchanged when no lines remain."""

    async def run() -> None:
        async with session_scope() as session:
            try:
                saved = await delete_line(session, line_id)
            except InvoiceLineNotFoundError as exc:
                typer.echo(str(exc), err=True)
                raise typer.Exit(1) from None
            typer.echo(f"Saved invoice {saved.id}, net {saved.price_without_vat} CZK")

    asyncio.run(run())


@user_app.command("create")
def create_user_command(
    username: str,
    password: Annotated[
        str,
        typer.Option(prompt=True, hide_input=True, confirmation_prompt=True),
    ],
) -> None:
    """Create a login account."""

    async def run() -> None:
        async with session_scope() as session:
            try:
                saved = await create_user(session=session, username=username, password=password)
            except ValueError as exc:
                raise typer.BadParameter(str(exc)) from exc
            except UsernameTakenError as exc:
                typer.echo(str(exc), err=True)
                raise typer.Exit(1) from None
        typer.echo(f"Created user {saved.id} ({saved.username})")

    asyncio.run(run())


def run() -> None:
    """Run the house build monitor CLI."""
    app()
