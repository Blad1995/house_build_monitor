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
import { ApiError } from "@/lib/api";
import {
  addRatePeriod,
  buildNewRatePeriodBody,
  buildRatePeriodPatch,
  deleteRatePeriod,
  emptyRatePeriodDraft,
  formatInterestPercent,
  formatMortgageDate,
  ratePeriodDraftFromItem,
  updateRatePeriod,
  validateRatePeriodDraft,
  type MortgageDetail,
  type RatePeriod,
  type RatePeriodFormDraft,
  type RatePeriodFormField,
} from "@/lib/mortgages";
import { formatCzk } from "@/lib/money";

type MortgageRatePeriodsSectionProps = {
  mortgageId: number;
  ratePeriods: RatePeriod[];
  onDetailUpdated: (detail: MortgageDetail) => void;
};

function sortRatePeriods(rows: RatePeriod[]): RatePeriod[] {
  return [...rows].sort((a, b) => {
    const byFrom = a.effective_from.localeCompare(b.effective_from);
    if (byFrom !== 0) {
      return byFrom;
    }
    return a.id - b.id;
  });
}

function RatePeriodFormSheet({
  mortgageId,
  period,
  open,
  onOpenChange,
  onDetailUpdated,
}: {
  mortgageId: number;
  period: RatePeriod | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDetailUpdated: (detail: MortgageDetail) => void;
}) {
  const isEdit = period !== null;
  const [draft, setDraft] = React.useState<RatePeriodFormDraft>(
    emptyRatePeriodDraft(),
  );
  const [fieldErrors, setFieldErrors] = React.useState<
    Partial<Record<RatePeriodFormField, string>>
  >({});
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);

  React.useEffect(() => {
    if (!open) {
      return;
    }
    setDraft(
      period === null
        ? emptyRatePeriodDraft()
        : ratePeriodDraftFromItem(period),
    );
    setFieldErrors({});
    setSubmitError(null);
  }, [open, period]);

  function updateField<K extends RatePeriodFormField>(
    field: K,
    value: RatePeriodFormDraft[K],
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

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errors = validateRatePeriodDraft(draft);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});
    setSubmitError(null);
    setPending(true);
    try {
      let detail: MortgageDetail;
      if (isEdit && period !== null) {
        const patch = buildRatePeriodPatch(period, draft);
        if (Object.keys(patch).length === 0) {
          onOpenChange(false);
          return;
        }
        detail = await updateRatePeriod(mortgageId, period.id, patch);
      } else {
        detail = await addRatePeriod(mortgageId, buildNewRatePeriodBody(draft));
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
          <SheetTitle>
            {isEdit ? "Edit fixed-rate period" : "Add fixed-rate period"}
          </SheetTitle>
          <SheetDescription>
            The rate and payment apply until the end date, then the schedule
            uses the contract rate.
          </SheetDescription>
        </SheetHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-6 px-4 pb-4">
          {submitError ? (
            <Alert variant="destructive">
              <AlertTitle>Could not save rate period</AlertTitle>
              <AlertDescription>{submitError}</AlertDescription>
            </Alert>
          ) : null}
          <FieldGroup>
            <Field data-invalid={fieldErrors.effective_from !== undefined}>
              <FieldLabel htmlFor="rate-period-from">Effective from</FieldLabel>
              <Input
                id="rate-period-from"
                type="date"
                value={draft.effective_from}
                onChange={(event) =>
                  updateField("effective_from", event.target.value)
                }
                disabled={pending}
              />
              <FieldError>{fieldErrors.effective_from}</FieldError>
            </Field>
            <Field data-invalid={fieldErrors.effective_until !== undefined}>
              <FieldLabel htmlFor="rate-period-until">
                Effective until
              </FieldLabel>
              <Input
                id="rate-period-until"
                type="date"
                value={draft.effective_until}
                onChange={(event) =>
                  updateField("effective_until", event.target.value)
                }
                disabled={pending}
              />
              <FieldError>{fieldErrors.effective_until}</FieldError>
            </Field>
            <Field
              data-invalid={fieldErrors.annual_interest_percent !== undefined}
            >
              <FieldLabel htmlFor="rate-period-rate">
                Annual interest
              </FieldLabel>
              <InputGroup>
                <InputGroupInput
                  id="rate-period-rate"
                  inputMode="decimal"
                  value={draft.annual_interest_percent}
                  onChange={(event) =>
                    updateField("annual_interest_percent", event.target.value)
                  }
                  disabled={pending}
                />
                <InputGroupAddon align="inline-end">
                  <InputGroupText>%</InputGroupText>
                </InputGroupAddon>
              </InputGroup>
              <FieldError>{fieldErrors.annual_interest_percent}</FieldError>
            </Field>
            <Field
              data-invalid={fieldErrors.fixed_monthly_payment !== undefined}
            >
              <FieldLabel htmlFor="rate-period-payment">
                Fixed monthly payment
              </FieldLabel>
              <InputGroup>
                <InputGroupInput
                  id="rate-period-payment"
                  inputMode="decimal"
                  value={draft.fixed_monthly_payment}
                  onChange={(event) =>
                    updateField("fixed_monthly_payment", event.target.value)
                  }
                  disabled={pending}
                />
                <InputGroupAddon align="inline-end">
                  <InputGroupText>CZK</InputGroupText>
                </InputGroupAddon>
              </InputGroup>
              <FieldError>{fieldErrors.fixed_monthly_payment}</FieldError>
            </Field>
          </FieldGroup>
          <SheetFooter className="px-0">
            <Button type="submit" disabled={pending}>
              {pending
                ? "Saving…"
                : isEdit
                  ? "Save changes"
                  : "Add rate period"}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

export function MortgageRatePeriodsSection({
  mortgageId,
  ratePeriods,
  onDetailUpdated,
}: MortgageRatePeriodsSectionProps) {
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<RatePeriod | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<RatePeriod | null>(
    null,
  );
  const [deletePending, setDeletePending] = React.useState(false);
  const [deleteError, setDeleteError] = React.useState<string | null>(null);

  const sorted = React.useMemo(
    () => sortRatePeriods(ratePeriods),
    [ratePeriods],
  );

  function openCreate() {
    setEditing(null);
    setSheetOpen(true);
  }

  function openEdit(row: RatePeriod) {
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
      const detail = await deleteRatePeriod(mortgageId, deleteTarget.id);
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
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
        <Button type="button" size="sm" onClick={openCreate}>
          <PlusIcon data-icon="inline-start" />
          Add fixed-rate period
        </Button>
      </div>

      {deleteError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not delete rate period</AlertTitle>
          <AlertDescription>{deleteError}</AlertDescription>
        </Alert>
      ) : null}

      {sorted.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No rate periods yet. The schedule uses the contract annual interest
          and a calculated annuity.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>From</TableHead>
                <TableHead>Until</TableHead>
                <TableHead className="text-right">Rate</TableHead>
                <TableHead className="text-right">Monthly payment</TableHead>
                <TableHead className="w-[7rem]">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="tabular-nums">
                    {formatMortgageDate(row.effective_from)}
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {formatMortgageDate(row.effective_until)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatInterestPercent(row.annual_interest_percent)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatCzk(row.fixed_monthly_payment)}
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-touch"
                        aria-label={`Edit rate period from ${formatMortgageDate(
                          row.effective_from,
                        )} to ${formatMortgageDate(row.effective_until)}`}
                        onClick={() => openEdit(row)}
                      >
                        <PencilIcon />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-touch"
                        aria-label={`Delete rate period from ${formatMortgageDate(
                          row.effective_from,
                        )} to ${formatMortgageDate(row.effective_until)}`}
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
      )}

      <RatePeriodFormSheet
        mortgageId={mortgageId}
        period={editing}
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
                ? `Delete fixed-rate period ${formatMortgageDate(
                    deleteTarget.effective_from,
                  )}–${formatMortgageDate(deleteTarget.effective_until)}?`
                : "Delete fixed-rate period?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget !== null ? (
                <>
                  This period will be removed and the schedule will recalculate.
                  This action cannot be undone.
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
