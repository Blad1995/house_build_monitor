"use client";

import * as React from "react";
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";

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
  Field,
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api";
import {
  addDrawdown,
  buildDrawdownPatch,
  buildNewDrawdownBody,
  deleteDrawdown,
  drawdownDraftFromItem,
  emptyDrawdownDraft,
  formatMortgageDate,
  updateDrawdown,
  validateDrawdownDraft,
  type Drawdown,
  type DrawdownFormDraft,
  type DrawdownFormField,
  type MortgageDetail,
} from "@/lib/mortgages";
import {
  addAmounts,
  compareAmounts,
  formatCzk,
  parseMoneyInput,
  subtractAmounts,
} from "@/lib/money";

type MortgageDrawdownsSectionProps = {
  mortgageId: number;
  drawdowns: Drawdown[];
  undrawnAmount: string;
  onDetailUpdated: (detail: MortgageDetail) => void;
};

function sortDrawdowns(rows: Drawdown[]): Drawdown[] {
  return [...rows].sort((a, b) => {
    const byDate = a.drawn_on.localeCompare(b.drawn_on);
    if (byDate !== 0) {
      return byDate;
    }
    return a.id - b.id;
  });
}

function DrawdownFormSheet({
  mortgageId,
  drawdown,
  undrawnAmount,
  open,
  onOpenChange,
  onDetailUpdated,
}: {
  mortgageId: number;
  drawdown: Drawdown | null;
  undrawnAmount: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDetailUpdated: (detail: MortgageDetail) => void;
}) {
  const isEdit = drawdown !== null;
  const [draft, setDraft] =
    React.useState<DrawdownFormDraft>(emptyDrawdownDraft());
  const [fieldErrors, setFieldErrors] = React.useState<
    Partial<Record<DrawdownFormField, string>>
  >({});
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);

  React.useEffect(() => {
    if (!open) {
      return;
    }
    setDraft(
      drawdown === null
        ? emptyDrawdownDraft()
        : drawdownDraftFromItem(drawdown),
    );
    setFieldErrors({});
    setSubmitError(null);
  }, [open, drawdown]);

  function updateField<K extends DrawdownFormField>(
    field: K,
    value: DrawdownFormDraft[K],
  ) {
    setDraft((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => {
      if (current[field] === undefined) {
        return current;
      }
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  const availableAmount =
    isEdit && drawdown !== null
      ? addAmounts(undrawnAmount, drawdown.amount)
      : undrawnAmount;
  const amountTrimmed = draft.amount.trim();
  const parsedAmount = parseMoneyInput(amountTrimmed);
  const undrawnHint =
    parsedAmount !== null
      ? `Undrawn after this amount: ${formatCzk(
          subtractAmounts(availableAmount, parsedAmount),
        )}`
      : `Undrawn now: ${formatCzk(availableAmount)}`;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errors = validateDrawdownDraft(draft);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});
    setSubmitError(null);
    setPending(true);
    try {
      let detail: MortgageDetail;
      if (isEdit && drawdown !== null) {
        const patch = buildDrawdownPatch(drawdown, draft);
        if (Object.keys(patch).length === 0) {
          onOpenChange(false);
          return;
        }
        detail = await updateDrawdown(mortgageId, drawdown.id, patch);
      } else {
        detail = await addDrawdown(mortgageId, buildNewDrawdownBody(draft));
      }
      onDetailUpdated(detail);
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
          <SheetTitle>{isEdit ? "Edit drawdown" : "Add drawdown"}</SheetTitle>
          <SheetDescription>
            Drawdowns increase the drawn balance used in the schedule.
          </SheetDescription>
        </SheetHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-6 px-4 pb-4">
          {submitError ? (
            <Alert variant="destructive">
              <AlertTitle>Could not save drawdown</AlertTitle>
              <AlertDescription>{submitError}</AlertDescription>
            </Alert>
          ) : null}
          <FieldGroup>
            <Field data-invalid={fieldErrors.drawn_on !== undefined}>
              <FieldLabel htmlFor="drawdown-date">Drawn on</FieldLabel>
              <Input
                id="drawdown-date"
                type="date"
                value={draft.drawn_on}
                onChange={(event) =>
                  updateField("drawn_on", event.target.value)
                }
                disabled={pending}
              />
              <FieldError>{fieldErrors.drawn_on}</FieldError>
            </Field>
            <Field data-invalid={fieldErrors.amount !== undefined}>
              <FieldLabel htmlFor="drawdown-amount">Amount</FieldLabel>
              <InputGroup>
                <InputGroupInput
                  id="drawdown-amount"
                  inputMode="decimal"
                  value={draft.amount}
                  onChange={(event) =>
                    updateField("amount", event.target.value)
                  }
                  disabled={pending}
                />
                <InputGroupAddon align="inline-end">
                  <InputGroupText>CZK</InputGroupText>
                </InputGroupAddon>
              </InputGroup>
              <FieldError>{fieldErrors.amount}</FieldError>
              <p className="text-sm text-muted-foreground">{undrawnHint}</p>
            </Field>
            <Field data-invalid={fieldErrors.note !== undefined}>
              <FieldLabel htmlFor="drawdown-note">Note</FieldLabel>
              <Textarea
                id="drawdown-note"
                value={draft.note}
                onChange={(event) => updateField("note", event.target.value)}
                rows={3}
                maxLength={2000}
                disabled={pending}
              />
              <FieldError>{fieldErrors.note}</FieldError>
            </Field>
          </FieldGroup>
          <SheetFooter className="px-0">
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : isEdit ? "Save changes" : "Add drawdown"}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

export function MortgageDrawdownsSection({
  mortgageId,
  drawdowns,
  undrawnAmount,
  onDetailUpdated,
}: MortgageDrawdownsSectionProps) {
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Drawdown | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<Drawdown | null>(null);
  const [deletePending, setDeletePending] = React.useState(false);
  const [deleteError, setDeleteError] = React.useState<string | null>(null);

  const sorted = React.useMemo(() => sortDrawdowns(drawdowns), [drawdowns]);
  const nothingLeftToDraw = compareAmounts(undrawnAmount, "0") === 0;

  function openCreate() {
    setEditing(null);
    setSheetOpen(true);
  }

  function openEdit(row: Drawdown) {
    setEditing(row);
    setSheetOpen(true);
  }

  async function confirmDelete() {
    if (deleteTarget === null) {
      return;
    }
    setDeletePending(true);
    setDeleteError(null);
    try {
      const detail = await deleteDrawdown(mortgageId, deleteTarget.id);
      onDetailUpdated(detail);
      setDeleteTarget(null);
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
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          {nothingLeftToDraw
            ? "Nothing left to draw."
            : "Each drawdown increases the balance the schedule uses."}
        </p>
        <Button
          type="button"
          size="sm"
          disabled={nothingLeftToDraw}
          onClick={openCreate}
        >
          <PlusIcon data-icon="inline-start" />
          Add drawdown
        </Button>
      </div>

      {deleteError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not delete drawdown</AlertTitle>
          <AlertDescription>{deleteError}</AlertDescription>
        </Alert>
      ) : null}

      {sorted.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No drawdowns recorded yet.
        </p>
      ) : (
        <details className="group rounded-lg border" open>
          <summary className="cursor-pointer list-none px-3 py-2 text-sm font-medium marker:content-none [&::-webkit-details-marker]:hidden">
            <span className="text-muted-foreground group-open:text-foreground">
              {sorted.length} {sorted.length === 1 ? "drawdown" : "drawdowns"}
            </span>
          </summary>
          <div className="overflow-x-auto border-t">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Note</TableHead>
                  <TableHead className="w-[7rem]">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sorted.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="tabular-nums">
                      {formatMortgageDate(row.drawn_on)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatCzk(row.amount)}
                    </TableCell>
                    <TableCell className="max-w-[16rem] truncate text-muted-foreground">
                      {row.note ?? "—"}
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-touch"
                          aria-label={`Edit drawdown ${formatMortgageDate(
                            row.drawn_on,
                          )}, ${formatCzk(row.amount)}`}
                          onClick={() => openEdit(row)}
                        >
                          <PencilIcon />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-touch"
                          aria-label={`Delete drawdown ${formatMortgageDate(
                            row.drawn_on,
                          )}, ${formatCzk(row.amount)}`}
                          onClick={() => setDeleteTarget(row)}
                        >
                          <Trash2Icon />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </details>
      )}

      <DrawdownFormSheet
        mortgageId={mortgageId}
        drawdown={editing}
        undrawnAmount={undrawnAmount}
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        onDetailUpdated={onDetailUpdated}
      />

      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {deleteTarget !== null
                ? `Delete drawdown of ${formatCzk(deleteTarget.amount)}?`
                : "Delete drawdown?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget !== null ? (
                <>
                  The drawdown on {formatMortgageDate(deleteTarget.drawn_on)}{" "}
                  will be removed and the schedule will recalculate. This action
                  cannot be undone.
                </>
              ) : null}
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
