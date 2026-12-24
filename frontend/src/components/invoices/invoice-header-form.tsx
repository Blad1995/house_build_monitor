"use client";

import * as React from "react";
import { format } from "date-fns";
import {
  CalendarIcon,
  CircleCheckIcon,
  CircleDashedIcon,
  CircleIcon,
  FilterXIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatPaymentDate, paidStatusLabel } from "@/lib/invoice-display";
import type {
  Invoice,
  InvoicePatch,
  NewInvoiceBody,
  PaidStatus,
  Supplier,
} from "@/lib/invoices";
import { compareByLocale, dateFnsLocale, weekStartDay } from "@/lib/locale";
import { formatCzk } from "@/lib/money";

const MONEY_PATTERN = /^\d+(\.\d{1,2})?$/;

function paidStatusIcon(status: PaidStatus) {
  if (status === "paid") {
    return CircleCheckIcon;
  }
  if (status === "partial") {
    return CircleDashedIcon;
  }
  return CircleIcon;
}

function paidStatusText(status: PaidStatus): string {
  if (status === "partial") {
    return "Partially paid";
  }
  return paidStatusLabel(status);
}

function PaidStatusValue({ status }: { status: PaidStatus }) {
  const StatusIcon = paidStatusIcon(status);
  return (
    <p className="flex items-center gap-2 text-sm">
      <StatusIcon className="size-4 text-muted-foreground" />
      {paidStatusText(status)}
    </p>
  );
}

function MoneyInput({
  id,
  value,
  onChange,
  disabled,
  invalid,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  invalid: boolean;
}) {
  return (
    <InputGroup>
      <InputGroupInput
        id={id}
        inputMode="decimal"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        aria-invalid={invalid ? true : undefined}
      />
      <InputGroupAddon align="inline-end">
        <InputGroupText>Kč</InputGroupText>
      </InputGroupAddon>
    </InputGroup>
  );
}

type FieldErrors = Partial<
  Record<
    "name" | "category" | "note" | "net" | "vatRate" | "paidAmount" | "form",
    string
  >
>;

export type InvoiceHeaderFormProps = {
  mode: "create" | "edit";
  initial: Invoice | null;
  suppliers: Supplier[];
  categoryOptions: string[];
  netEditable: boolean;
  pending: boolean;
  onSubmit: (body: NewInvoiceBody | InvoicePatch) => Promise<void>;
};

function sortedSuppliers(suppliers: Supplier[]): Supplier[] {
  return [...suppliers].sort((a, b) => compareByLocale(a.name, b.name));
}

export function InvoiceHeaderForm({
  mode,
  initial,
  suppliers,
  categoryOptions,
  netEditable,
  pending,
  onSubmit,
}: InvoiceHeaderFormProps) {
  const [name, setName] = React.useState(initial?.name ?? "");
  const [category, setCategory] = React.useState(initial?.category ?? "");
  const [note, setNote] = React.useState(initial?.note ?? "");
  const [net, setNet] = React.useState(initial?.price_without_vat ?? "");
  const [vatRate, setVatRate] = React.useState(initial?.vat_rate_percent ?? "");
  const [paidAmount, setPaidAmount] = React.useState(
    initial?.paid_amount ?? "0.00",
  );
  const [mortgage, setMortgage] = React.useState(
    initial?.mortgage_can_cover ?? false,
  );
  const [paymentDate, setPaymentDate] = React.useState(
    initial?.payment_date ?? "",
  );
  const [supplierId, setSupplierId] = React.useState(
    initial?.supplier ? String(initial.supplier.id) : "none",
  );
  const [errors, setErrors] = React.useState<FieldErrors>({});

  const paymentSelected =
    paymentDate === "" ? undefined : new Date(`${paymentDate}T12:00:00`);

  function validate(): FieldErrors {
    const next: FieldErrors = {};
    const trimmedName = name.trim();
    if (trimmedName === "") {
      next.name = "Name is required.";
    } else if (trimmedName.length > 200) {
      next.name = "Name must be at most 200 characters.";
    }

    const trimmedCategory = category.trim();
    if (trimmedCategory === "") {
      next.category = "Category is required.";
    }

    if (note.length > 2000) {
      next.note = "Note must be at most 2000 characters.";
    }

    if (netEditable) {
      const trimmedNet = net.trim();
      if (trimmedNet === "") {
        next.net = "Net amount is required.";
      } else if (!MONEY_PATTERN.test(trimmedNet)) {
        next.net = "Enter a valid amount (e.g. 100 or 100.50).";
      }
    }

    const trimmedVat = vatRate.trim();
    if (trimmedVat === "") {
      next.vatRate = "VAT rate is required.";
    } else if (!MONEY_PATTERN.test(trimmedVat)) {
      next.vatRate = "Enter a valid percent (e.g. 21 or 21.0).";
    }

    const trimmedPaid = paidAmount.trim();
    if (trimmedPaid === "") {
      next.paidAmount = "Paid amount is required.";
    } else if (!MONEY_PATTERN.test(trimmedPaid)) {
      next.paidAmount = "Enter a valid amount (e.g. 0 or 100.50).";
    }

    return next;
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const nextErrors = validate();
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }
    setErrors({});

    const trimmedName = name.trim();
    const trimmedCategory = category.trim();
    const trimmedNote = note.trim();

    if (mode === "create") {
      const body: NewInvoiceBody = {
        name: trimmedName,
        category: trimmedCategory,
        note: trimmedNote === "" ? null : trimmedNote,
        vat_rate_percent: vatRate.trim(),
        paid_amount: paidAmount.trim(),
        mortgage_can_cover: mortgage,
        payment_date: paymentDate === "" ? null : paymentDate,
        supplier_id: supplierId === "none" ? null : Number(supplierId),
        price_without_vat: net.trim(),
      };
      await onSubmit(body);
      return;
    }

    const patch: InvoicePatch = {
      name: trimmedName,
      category: trimmedCategory,
      note: trimmedNote === "" ? null : trimmedNote,
      vat_rate_percent: vatRate.trim(),
      paid_amount: paidAmount.trim(),
      mortgage_can_cover: mortgage,
      payment_date: paymentDate === "" ? null : paymentDate,
      supplier_id: supplierId === "none" ? null : Number(supplierId),
    };
    if (netEditable) {
      patch.price_without_vat = net.trim();
    }
    await onSubmit(patch);
  }

  const supplierRows = sortedSuppliers(suppliers);

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="contents">
      <FieldGroup>
        <Field data-invalid={errors.name ? true : undefined}>
          <FieldLabel htmlFor="invoice-name">Name</FieldLabel>
          <Input
            id="invoice-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={200}
            required
            disabled={pending}
            aria-invalid={errors.name ? true : undefined}
          />
          <FieldError>{errors.name}</FieldError>
        </Field>

        <Field data-invalid={errors.category ? true : undefined}>
          <FieldLabel htmlFor="invoice-category">Category</FieldLabel>
          <Input
            id="invoice-category"
            list="invoice-categories"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            required
            disabled={pending}
            aria-invalid={errors.category ? true : undefined}
          />
          <datalist id="invoice-categories">
            {categoryOptions.map((option) => (
              <option key={option} value={option} />
            ))}
          </datalist>
          <FieldError>{errors.category}</FieldError>
        </Field>

        <Field data-invalid={errors.note ? true : undefined}>
          <FieldLabel htmlFor="invoice-note">Note</FieldLabel>
          <Textarea
            id="invoice-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={2000}
            disabled={pending}
            aria-invalid={errors.note ? true : undefined}
          />
          <FieldError>{errors.note}</FieldError>
        </Field>

        <Field data-invalid={errors.net ? true : undefined}>
          <FieldLabel htmlFor="invoice-net">Net (without VAT)</FieldLabel>
          <MoneyInput
            id="invoice-net"
            value={net}
            onChange={setNet}
            disabled={pending || !netEditable}
            invalid={Boolean(errors.net)}
          />
          {!netEditable ? (
            <FieldDescription>
              Net is set from invoice lines and cannot be edited here.
            </FieldDescription>
          ) : null}
          <FieldError>{errors.net}</FieldError>
        </Field>

        <Field data-invalid={errors.vatRate ? true : undefined}>
          <FieldLabel htmlFor="invoice-vat">VAT rate (%)</FieldLabel>
          <Input
            id="invoice-vat"
            inputMode="decimal"
            value={vatRate}
            onChange={(event) => setVatRate(event.target.value)}
            disabled={pending}
            aria-invalid={errors.vatRate ? true : undefined}
          />
          <FieldError>{errors.vatRate}</FieldError>
        </Field>

        <Field data-invalid={errors.paidAmount ? true : undefined}>
          <FieldLabel htmlFor="invoice-paid">Paid amount</FieldLabel>
          <MoneyInput
            id="invoice-paid"
            value={paidAmount}
            onChange={setPaidAmount}
            disabled={pending}
            invalid={Boolean(errors.paidAmount)}
          />
          <FieldError>{errors.paidAmount}</FieldError>
        </Field>

        {mode === "edit" && initial !== null ? (
          <>
            <Field>
              <FieldLabel>Gross (with VAT)</FieldLabel>
              <p className="text-sm tabular-nums">
                {formatCzk(initial.price_with_vat)}
              </p>
            </Field>
            <Field>
              <FieldLabel>Paid status</FieldLabel>
              <PaidStatusValue status={initial.paid_status} />
            </Field>
          </>
        ) : null}

        <Field orientation="horizontal">
          <Checkbox
            id="invoice-mortgage"
            checked={mortgage}
            onCheckedChange={(checked) => setMortgage(checked === true)}
            disabled={pending}
          />
          <FieldLabel htmlFor="invoice-mortgage" className="font-normal">
            Mortgage can cover
          </FieldLabel>
        </Field>

        <Field>
          <FieldLabel>Payment date</FieldLabel>
          <Popover>
            <PopoverTrigger
              disabled={pending}
              render={
                <Button
                  type="button"
                  variant="outline"
                  className="w-full justify-start"
                  disabled={pending}
                >
                  <CalendarIcon data-icon="inline-start" />
                  {paymentDate === ""
                    ? "No date"
                    : formatPaymentDate(paymentDate)}
                </Button>
              }
            />
            <PopoverContent className="w-auto p-0" align="start">
              <div className="flex flex-col gap-2 p-2">
                <Calendar
                  mode="single"
                  locale={dateFnsLocale()}
                  weekStartsOn={weekStartDay()}
                  selected={paymentSelected}
                  onSelect={(date) => {
                    setPaymentDate(date ? format(date, "yyyy-MM-dd") : "");
                  }}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="w-full"
                  onClick={() => setPaymentDate("")}
                >
                  <FilterXIcon data-icon="inline-start" />
                  Clear date
                </Button>
              </div>
            </PopoverContent>
          </Popover>
        </Field>

        <Field>
          <FieldLabel htmlFor="invoice-supplier">Supplier</FieldLabel>
          <Select
            value={supplierId}
            items={{
              none: "No supplier",
              ...Object.fromEntries(
                supplierRows.map((supplier) => [
                  String(supplier.id),
                  supplier.name,
                ]),
              ),
            }}
            onValueChange={(value) => {
              if (value !== null) {
                setSupplierId(value);
              }
            }}
            disabled={pending}
          >
            <SelectTrigger id="invoice-supplier" className="w-full">
              <SelectValue placeholder="Select supplier" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No supplier</SelectItem>
              {supplierRows.map((supplier) => (
                <SelectItem key={supplier.id} value={String(supplier.id)}>
                  {supplier.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Button type="submit" disabled={pending}>
          {pending
            ? "Saving…"
            : mode === "create"
              ? "Create invoice"
              : "Save changes"}
        </Button>
      </FieldGroup>
    </form>
  );
}
