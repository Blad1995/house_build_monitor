"use client";

import * as React from "react";
import {
  LinkIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
  WalletIcon,
} from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "cn";
import { ApiError, apiGet } from "@/lib/api";
import {
  anyBudgetItemHasLinks,
  budgetItemHasLinks,
  budgetSpendComparison,
  buildBudgetItemPatch,
  buildNewBudgetItemBody,
  budgetDraftFromItem,
  categorySuggestions,
  createBudgetItem,
  deleteBudgetItem,
  emptyBudgetDraft,
  focusFirstBudgetFieldError,
  linkBudgetItem,
  linkedInvoiceNames,
  listBudgetItems,
  unlinkBudgetItem,
  updateBudgetItem,
  validateBudgetDraft,
  type BudgetFormDraft,
  type BudgetFormField,
  type BudgetItem,
  type BudgetItemLink,
} from "@/lib/budget";
import { type Invoice, isInvoiceList } from "@/lib/invoices";
import { compareByLocale } from "@/lib/locale";
import { useRowExit } from "@/hooks/use-row-exit";
import { formatCzk, subtractAmounts } from "@/lib/money";

function BudgetTableSkeleton() {
  return (
    <Card>
      <CardHeader>
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-4 w-64" />
      </CardHeader>
      <CardContent className="space-y-3 px-4">
        {Array.from({ length: 5 }, (_, index) => (
          <Skeleton key={index} className="h-9 w-full" />
        ))}
      </CardContent>
    </Card>
  );
}

function linkLabel(link: BudgetItemLink): string {
  if (link.line_label !== null && link.line_label !== "") {
    return `${link.invoice_name} — ${link.line_label}`;
  }
  return link.invoice_name;
}

type BudgetCategoryComboboxProps = {
  value: string;
  onChange: (value: string) => void;
  options: string[];
  disabled: boolean;
  invalid: boolean;
};

function BudgetCategoryCombobox({
  value,
  onChange,
  options,
  disabled,
  invalid,
}: BudgetCategoryComboboxProps) {
  const [open, setOpen] = React.useState(false);
  const listId = React.useId();
  const trimmedQuery = value.trim().toLowerCase();
  const filtered =
    trimmedQuery === ""
      ? options
      : options.filter((option) => option.toLowerCase().includes(trimmedQuery));

  function selectOption(option: string) {
    onChange(option);
    setOpen(false);
  }

  return (
    <div className="relative">
      <Input
        id="budget-category"
        value={value}
        disabled={disabled}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-invalid={invalid ? true : undefined}
        autoComplete="off"
        onChange={(event) => {
          onChange(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          window.setTimeout(() => setOpen(false), 150);
        }}
      />
      {open && filtered.length > 0 ? (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-50 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10"
        >
          {filtered.map((option) => (
            <li key={option} role="presentation">
              <button
                type="button"
                role="option"
                className="flex w-full rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => selectOption(option)}
              >
                {option}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

type BudgetItemFormProps = {
  item: BudgetItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categoryOptions: string[];
  onSuccess: (detail: { created: boolean }) => void;
};

function BudgetItemForm({
  item,
  open,
  onOpenChange,
  categoryOptions,
  onSuccess,
}: BudgetItemFormProps) {
  const isEdit = item !== null;
  const [draft, setDraft] = React.useState<BudgetFormDraft>(emptyBudgetDraft);
  const [fieldErrors, setFieldErrors] = React.useState<
    Partial<Record<BudgetFormField, string>>
  >({});
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);

  React.useEffect(() => {
    if (!open) {
      return;
    }
    setDraft(item ? budgetDraftFromItem(item) : emptyBudgetDraft());
    setFieldErrors({});
    setSubmitError(null);
  }, [open, item]);

  const patch = React.useMemo(() => {
    if (item === null) {
      return null;
    }
    return buildBudgetItemPatch(item, draft);
  }, [item, draft]);

  const patchEmpty =
    isEdit && patch !== null && Object.keys(patch).length === 0;

  function setField(field: BudgetFormField, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const errors = validateBudgetDraft(draft);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      focusFirstBudgetFieldError(errors);
      return;
    }
    if (patchEmpty) {
      onOpenChange(false);
      return;
    }

    setPending(true);
    setSubmitError(null);
    try {
      if (item === null) {
        await createBudgetItem(buildNewBudgetItemBody(draft));
        onSuccess({ created: true });
      } else {
        await updateBudgetItem(item.id, patch ?? {});
        onSuccess({ created: false });
      }
      onOpenChange(false);
    } catch (error) {
      if (error instanceof ApiError) {
        setSubmitError(error.message);
      } else {
        setSubmitError("Request failed.");
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>
            {isEdit ? "Edit budget item" : "New budget item"}
          </SheetTitle>
          <SheetDescription>
            Planned amount is gross (with VAT). Real spend comes from invoices
            you link to this item.
          </SheetDescription>
        </SheetHeader>
        <form className="flex flex-col gap-6 px-4 pb-4" onSubmit={handleSubmit}>
          {submitError ? (
            <Alert variant="destructive">
              <AlertTitle>Could not save item</AlertTitle>
              <AlertDescription>{submitError}</AlertDescription>
            </Alert>
          ) : null}
          <FieldGroup>
            <Field data-invalid={fieldErrors.name !== undefined}>
              <FieldLabel htmlFor="budget-name">Name</FieldLabel>
              <Input
                id="budget-name"
                value={draft.name}
                maxLength={200}
                disabled={pending}
                aria-invalid={fieldErrors.name ? true : undefined}
                onChange={(event) => setField("name", event.target.value)}
              />
              <FieldError>{fieldErrors.name}</FieldError>
            </Field>

            <Field data-invalid={fieldErrors.category !== undefined}>
              <FieldLabel htmlFor="budget-category">Category</FieldLabel>
              <BudgetCategoryCombobox
                value={draft.category}
                options={categoryOptions}
                disabled={pending}
                invalid={fieldErrors.category !== undefined}
                onChange={(value) => setField("category", value)}
              />
              <FieldError>{fieldErrors.category}</FieldError>
            </Field>

            <Field data-invalid={fieldErrors.planned_price !== undefined}>
              <FieldLabel htmlFor="budget-planned">Planned (gross)</FieldLabel>
              <InputGroup>
                <InputGroupInput
                  id="budget-planned"
                  inputMode="decimal"
                  value={draft.planned_price}
                  disabled={pending}
                  aria-invalid={fieldErrors.planned_price ? true : undefined}
                  onChange={(event) =>
                    setField("planned_price", event.target.value)
                  }
                />
                <InputGroupAddon align="inline-end">
                  <InputGroupText>Kč</InputGroupText>
                </InputGroupAddon>
              </InputGroup>
              <FieldError>{fieldErrors.planned_price}</FieldError>
            </Field>

            <Field data-invalid={fieldErrors.note !== undefined}>
              <FieldLabel htmlFor="budget-note">Note</FieldLabel>
              <Textarea
                id="budget-note"
                value={draft.note}
                maxLength={2000}
                disabled={pending}
                aria-invalid={fieldErrors.note ? true : undefined}
                onChange={(event) => setField("note", event.target.value)}
              />
              <FieldError>{fieldErrors.note}</FieldError>
            </Field>
          </FieldGroup>
          <SheetFooter className="flex-row justify-end gap-2 px-0">
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending || patchEmpty}>
              {pending ? "Saving…" : isEdit ? "Save changes" : "Create item"}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

type BudgetLinkSheetProps = {
  item: BudgetItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  invoices: Invoice[];
  onSuccess: () => void;
};

function BudgetLinkSheet({
  item,
  open,
  onOpenChange,
  invoices,
  onSuccess,
}: BudgetLinkSheetProps) {
  const [invoiceId, setInvoiceId] = React.useState<string>("");
  const [selectedLineIds, setSelectedLineIds] = React.useState<Set<number>>(
    () => new Set(),
  );
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);
  const [unlinkPendingId, setUnlinkPendingId] = React.useState<number | null>(
    null,
  );

  React.useEffect(() => {
    if (!open) {
      return;
    }
    setInvoiceId("");
    setSelectedLineIds(new Set());
    setActionError(null);
  }, [open, item]);

  const selectedInvoice = React.useMemo(() => {
    if (invoiceId === "") {
      return null;
    }
    const numericId = Number(invoiceId);
    return invoices.find((row) => row.id === numericId) ?? null;
  }, [invoiceId, invoices]);

  const sortedInvoices = React.useMemo(
    () => [...invoices].sort((a, b) => compareByLocale(a.name, b.name)),
    [invoices],
  );

  function toggleLine(lineId: number, checked: boolean) {
    setSelectedLineIds((current) => {
      const next = new Set(current);
      if (checked) {
        next.add(lineId);
      } else {
        next.delete(lineId);
      }
      return next;
    });
  }

  async function handleAddLinks(event: React.FormEvent) {
    event.preventDefault();
    if (item === null || selectedInvoice === null) {
      return;
    }

    setPending(true);
    setActionError(null);
    try {
      if (selectedInvoice.lines.length === 0) {
        await linkBudgetItem(item.id, { invoice_id: selectedInvoice.id });
      } else {
        if (selectedLineIds.size === 0) {
          setActionError("Select at least one line to link.");
          setPending(false);
          return;
        }
        for (const lineId of selectedLineIds) {
          await linkBudgetItem(item.id, {
            invoice_id: selectedInvoice.id,
            invoice_line_id: lineId,
          });
        }
      }
      onSuccess();
      onOpenChange(false);
    } catch (error) {
      if (error instanceof ApiError) {
        setActionError(error.message);
      } else {
        setActionError("Request failed.");
      }
    } finally {
      setPending(false);
    }
  }

  async function handleUnlink(linkId: number) {
    if (item === null) {
      return;
    }
    setUnlinkPendingId(linkId);
    setActionError(null);
    try {
      await unlinkBudgetItem(item.id, linkId);
      onSuccess();
    } catch (error) {
      if (error instanceof ApiError) {
        setActionError(error.message);
      } else {
        setActionError("Request failed.");
      }
    } finally {
      setUnlinkPendingId(null);
    }
  }

  const links = item?.links ?? [];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Links</SheetTitle>
          <SheetDescription>
            {item
              ? `Invoice links for ${item.name}. Linked invoice lines set real spend for this item.`
              : ""}
          </SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-6 px-4 pb-4">
          {actionError ? (
            <Alert variant="destructive">
              <AlertTitle>Link action failed</AlertTitle>
              <AlertDescription>{actionError}</AlertDescription>
            </Alert>
          ) : null}

          {links.length > 0 ? (
            <div className="flex flex-col gap-2">
              <p className="text-sm font-medium">Current links</p>
              <ul className="flex flex-col gap-2">
                {links.map((link) => (
                  <li
                    key={link.id}
                    className="flex items-start justify-between gap-2 rounded-lg border p-3 text-sm"
                  >
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span className="font-medium leading-snug">
                        {linkLabel(link)}
                      </span>
                      <span className="tabular-nums text-muted-foreground">
                        {formatCzk(link.gross)}
                      </span>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={unlinkPendingId === link.id || pending}
                      onClick={() => void handleUnlink(link.id)}
                    >
                      {unlinkPendingId === link.id ? "…" : "Unlink"}
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No links yet.</p>
          )}

          <form className="flex flex-col gap-4" onSubmit={handleAddLinks}>
            <Field>
              <FieldLabel htmlFor="budget-link-invoice">Invoice</FieldLabel>
              <Select
                value={invoiceId}
                onValueChange={(value) => {
                  setInvoiceId(value ?? "");
                  setSelectedLineIds(new Set());
                }}
                disabled={pending}
              >
                <SelectTrigger id="budget-link-invoice" className="w-full">
                  <SelectValue placeholder="Choose invoice" />
                </SelectTrigger>
                <SelectContent>
                  {sortedInvoices.map((invoice) => (
                    <SelectItem key={invoice.id} value={String(invoice.id)}>
                      {invoice.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            {selectedInvoice !== null && selectedInvoice.lines.length > 0 ? (
              <Field>
                <FieldLabel>Lines</FieldLabel>
                <FieldDescription>
                  Select one or more lines. Each selected line is linked
                  separately.
                </FieldDescription>
                <ul className="flex flex-col gap-2 pt-1">
                  {selectedInvoice.lines.map((line) => {
                    const checked = selectedLineIds.has(line.id);
                    return (
                      <li
                        key={line.id}
                        className="flex items-start gap-2 rounded-lg border p-3"
                      >
                        <Checkbox
                          id={`budget-line-${line.id}`}
                          checked={checked}
                          disabled={pending}
                          onCheckedChange={(value) =>
                            toggleLine(line.id, value === true)
                          }
                        />
                        <label
                          htmlFor={`budget-line-${line.id}`}
                          className="flex min-w-0 flex-1 cursor-pointer flex-col gap-0.5 text-sm"
                        >
                          <span className="font-medium">{line.label}</span>
                          <span className="tabular-nums text-muted-foreground">
                            Net {formatCzk(line.price_without_vat)}
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </Field>
            ) : null}

            {selectedInvoice !== null && selectedInvoice.lines.length === 0 ? (
              <FieldDescription>
                This invoice has no lines. The whole invoice will be linked.
              </FieldDescription>
            ) : null}

            <Button
              type="submit"
              disabled={pending || selectedInvoice === null}
            >
              {pending ? "Linking…" : "Add link"}
            </Button>
          </form>
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function BudgetPage() {
  const [items, setItems] = React.useState<BudgetItem[]>([]);
  const [totalPlanned, setTotalPlanned] = React.useState("0.00");
  const [totalReal, setTotalReal] = React.useState("0.00");
  const [invoices, setInvoices] = React.useState<Invoice[]>([]);
  const [saveMessage, setSaveMessage] = React.useState<string | null>(null);

  const [loading, setLoading] = React.useState(true);
  const [fetchError, setFetchError] = React.useState<string | null>(null);

  const [formOpen, setFormOpen] = React.useState(false);
  const [editingItem, setEditingItem] = React.useState<BudgetItem | null>(null);

  const [linkTarget, setLinkTarget] = React.useState<BudgetItem | null>(null);
  const [linkOpen, setLinkOpen] = React.useState(false);

  const [deleteTarget, setDeleteTarget] = React.useState<BudgetItem | null>(
    null,
  );
  const [deletePending, setDeletePending] = React.useState(false);
  const [deleteError, setDeleteError] = React.useState<string | null>(null);
  const { exitThenRemove, isExiting } = useRowExit();

  const reload = React.useCallback(async () => {
    const [budget, invoiceData] = await Promise.all([
      listBudgetItems(),
      apiGet<unknown>("/invoices"),
    ]);
    setItems(budget.items);
    setTotalPlanned(budget.total_planned);
    setTotalReal(budget.total_real);
    if (isInvoiceList(invoiceData)) {
      setInvoices(invoiceData);
    } else {
      setInvoices([]);
    }
    if (linkTarget !== null) {
      const refreshed = budget.items.find((row) => row.id === linkTarget.id);
      if (refreshed !== undefined) {
        setLinkTarget(refreshed);
      }
    }
  }, [linkTarget]);

  React.useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setFetchError(null);
      try {
        const [budget, invoiceData] = await Promise.all([
          listBudgetItems(),
          apiGet<unknown>("/invoices"),
        ]);
        if (cancelled) {
          return;
        }
        setItems(budget.items);
        setTotalPlanned(budget.total_planned);
        setTotalReal(budget.total_real);
        if (isInvoiceList(invoiceData)) {
          setInvoices(invoiceData);
        }
      } catch (error) {
        if (cancelled) {
          return;
        }
        if (error instanceof ApiError) {
          setFetchError(error.message);
        } else {
          setFetchError("Request failed.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, []);

  const categoryOptions = React.useMemo(
    () => categorySuggestions(items),
    [items],
  );

  const showContent = !loading && fetchError === null;

  const showRealTotal = anyBudgetItemHasLinks(items);

  function openCreate() {
    setSaveMessage(null);
    setEditingItem(null);
    setFormOpen(true);
  }

  function openEdit(item: BudgetItem) {
    setEditingItem(item);
    setFormOpen(true);
  }

  function openLinks(item: BudgetItem) {
    setLinkTarget(item);
    setLinkOpen(true);
  }

  async function confirmDelete() {
    if (deleteTarget === null) {
      return;
    }
    setDeletePending(true);
    setDeleteError(null);
    const deletedId = deleteTarget.id;
    try {
      await deleteBudgetItem(deletedId);
      setDeleteTarget(null);
      if (editingItem?.id === deletedId) {
        setFormOpen(false);
        setEditingItem(null);
      }
      if (linkTarget?.id === deletedId) {
        setLinkOpen(false);
        setLinkTarget(null);
      }
      const deletedItem = items.find((row) => row.id === deletedId);
      await exitThenRemove(deletedId, () => {
        setItems((current) => current.filter((row) => row.id !== deletedId));
        if (deletedItem !== undefined) {
          setTotalPlanned((current) =>
            subtractAmounts(current, deletedItem.planned_price),
          );
          if (deletedItem.real_price !== null) {
            setTotalReal((current) =>
              subtractAmounts(current, deletedItem.real_price ?? "0.00"),
            );
          }
        }
      });
      void reload();
    } catch (error) {
      if (error instanceof ApiError) {
        setDeleteError(error.message);
      } else {
        setDeleteError("Request failed.");
      }
      setDeleteTarget(null);
    } finally {
      setDeletePending(false);
    }
  }

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Budget</h1>
          {loading ? (
            <Skeleton className="h-4 w-72 max-w-full" />
          ) : fetchError !== null ? (
            <p className="text-sm text-muted-foreground">Budget items.</p>
          ) : items.length === 0 ? (
            <p className="text-sm text-muted-foreground">No budget items yet.</p>
          ) : (
            <p className="text-sm text-muted-foreground">
              {items.length} item{items.length === 1 ? "" : "s"} · planned{" "}
              <span className="tabular-nums">{formatCzk(totalPlanned)}</span>
              {" · "}
              real{" "}
              <span className="tabular-nums">
                {showRealTotal ? formatCzk(totalReal) : "—"}
              </span>
              .
            </p>
          )}
        </div>
        {showContent ? (
          <Button type="button" className="shrink-0" onClick={openCreate}>
            <PlusIcon />
            New item
          </Button>
        ) : null}
      </div>

      {fetchError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not load budget</AlertTitle>
          <AlertDescription>{fetchError}</AlertDescription>
        </Alert>
      ) : null}

      {deleteError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not delete item</AlertTitle>
          <AlertDescription>{deleteError}</AlertDescription>
        </Alert>
      ) : null}

      {saveMessage ? (
        <p className="text-sm text-muted-foreground" role="status">
          {saveMessage}
        </p>
      ) : null}

      {loading ? <BudgetTableSkeleton /> : null}

      {showContent ? (
        <>
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-end justify-between gap-4">
              <div>
                <CardTitle>Items</CardTitle>
                <CardDescription>
                  Planned total adds each item&apos;s planned amount. Real total
                  adds spend from linked invoices once at least one item is
                  linked.
                </CardDescription>
              </div>
              <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
                <div className="flex gap-2">
                  <dt className="text-muted-foreground">Planned total</dt>
                  <dd className="tabular-nums font-medium">
                    {formatCzk(totalPlanned)}
                  </dd>
                </div>
                <div className="flex gap-2">
                  <dt className="text-muted-foreground">Real total</dt>
                  <dd className="tabular-nums font-medium">
                    {showRealTotal ? formatCzk(totalReal) : "—"}
                  </dd>
                </div>
              </dl>
            </CardHeader>
            <CardContent className="px-0 pb-0 sm:px-6 sm:pb-6">
              {items.length === 0 ? (
                <Empty className="border-0">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <WalletIcon />
                    </EmptyMedia>
                    <EmptyTitle>No budget items</EmptyTitle>
                    <EmptyDescription>
                      Add an item with a planned gross amount, then link
                      invoices or lines to track real spend.
                    </EmptyDescription>
                  </EmptyHeader>
                  <Button type="button" onClick={openCreate}>
                    <PlusIcon />
                    New item
                  </Button>
                </Empty>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead className="text-right">Planned</TableHead>
                      <TableHead className="text-right">Real</TableHead>
                      <TableHead>Invoices</TableHead>
                      <TableHead className="w-[8.5rem]">
                        <span className="sr-only">Actions</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((item) => {
                      const invoiceNames = linkedInvoiceNames(item);
                      const hasLinks = budgetItemHasLinks(item);
                      const spendComparison = budgetSpendComparison(item);
                      return (
                        <TableRow
                          key={item.id}
                          className={cn(
                            spendComparison === "over" &&
                              "bg-destructive/5 hover:bg-destructive/10",
                            isExiting(item.id) && "row-exit",
                          )}
                        >
                          <TableCell className="font-medium">
                            {item.name}
                          </TableCell>
                          <TableCell>{item.category}</TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatCzk(item.planned_price)}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex flex-col items-end gap-0.5 tabular-nums">
                              <span>
                                {hasLinks && item.real_price !== null
                                  ? formatCzk(item.real_price)
                                  : "—"}
                              </span>
                              {spendComparison === "over" ? (
                                <span className="text-xs font-medium text-destructive">
                                  Over planned
                                </span>
                              ) : null}
                              {spendComparison === "under" ? (
                                <span className="text-xs text-muted-foreground">
                                  Under planned
                                </span>
                              ) : null}
                            </div>
                          </TableCell>
                          <TableCell className="max-w-[14rem] truncate text-muted-foreground">
                            {hasLinks ? invoiceNames : "Not linked"}
                          </TableCell>
                          <TableCell>
                            <div className="flex justify-end gap-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                onClick={() => openLinks(item)}
                                aria-label={`Link invoices for ${item.name}`}
                              >
                                <LinkIcon />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                onClick={() => openEdit(item)}
                                aria-label={`Edit ${item.name}`}
                              >
                                <PencilIcon />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                onClick={() => setDeleteTarget(item)}
                                aria-label={`Delete ${item.name}`}
                              >
                                <Trash2Icon />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </>
      ) : null}

      <BudgetItemForm
        item={editingItem}
        open={formOpen}
        onOpenChange={setFormOpen}
        categoryOptions={categoryOptions}
        onSuccess={({ created }) => {
          void reload();
          if (created) {
            setSaveMessage("Item saved");
          }
        }}
      />

      <BudgetLinkSheet
        item={linkTarget}
        open={linkOpen}
        onOpenChange={(open) => {
          setLinkOpen(open);
          if (!open) {
            setLinkTarget(null);
          }
        }}
        invoices={invoices}
        onSuccess={() => void reload()}
      />

      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open && !deletePending) {
            setDeleteTarget(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete budget item?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget
                ? `Remove ${deleteTarget.name} and its links. This cannot be undone.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletePending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deletePending}
              onClick={(event) => {
                event.preventDefault();
                void confirmDelete();
              }}
            >
              {deletePending ? "Deleting…" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
