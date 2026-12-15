"use client";

import * as React from "react";

import { compareByLocale } from "@/lib/locale";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ApiError } from "@/lib/api";
import type { BudgetItem } from "@/lib/budget";
import {
  buildScheduleRowPatch,
  buildScheduleWriteBody,
  createSchedulePhase,
  createScheduleTrade,
  emptyScheduleDraft,
  linkPhaseBudget,
  linkTradeBudget,
  scheduleDraftFromRow,
  syncBudgetLinks,
  unlinkPhaseBudget,
  unlinkTradeBudget,
  updateSchedulePhase,
  updateScheduleTrade,
  focusFirstScheduleFieldError,
  validateScheduleDraft,
  type ScheduleFormDraft,
  type ScheduleFormField,
  type SchedulePhase,
  type ScheduleStatus,
  type ScheduleTrade,
} from "@/lib/schedule";

const STATUS_OPTIONS: { value: ScheduleStatus; label: string }[] = [
  { value: "not_started", label: "Not started" },
  { value: "in_progress", label: "In progress" },
  { value: "done", label: "Done" },
];

const statusSelectItems = Object.fromEntries(
  STATUS_OPTIONS.map((option) => [option.value, option.label]),
) as Record<ScheduleStatus, string>;

export type ScheduleSavedResult =
  | { kind: "phase"; created: boolean; row: SchedulePhase }
  | { kind: "trade"; created: boolean; row: ScheduleTrade };

export type ScheduleFormTarget =
  | { kind: "none" }
  | { kind: "new-phase" }
  | { kind: "phase"; phase: SchedulePhase }
  | { kind: "new-trade"; phaseId: number }
  | { kind: "trade"; trade: ScheduleTrade };

type ScheduleFormProps = {
  target: ScheduleFormTarget;
  draft: ScheduleFormDraft;
  onDraftChange: (draft: ScheduleFormDraft) => void;
  budgetItems: BudgetItem[];
  onSaved: (result: ScheduleSavedResult) => Promise<void>;
  onCancel: () => void;
};

export function ScheduleForm({
  target,
  draft,
  onDraftChange,
  budgetItems,
  onSaved,
  onCancel,
}: ScheduleFormProps) {
  const [fieldErrors, setFieldErrors] = React.useState<
    Partial<Record<ScheduleFormField, string>>
  >({});
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);

  React.useEffect(() => {
    setFieldErrors({});
    setSubmitError(null);
  }, [target]);

  if (target.kind === "none") {
    return (
      <p className="text-sm text-muted-foreground">
        Select a phase or trade from the list, or create a new phase.
      </p>
    );
  }

  const title =
    target.kind === "new-phase"
      ? "New phase"
      : target.kind === "new-trade"
        ? "New trade"
        : target.kind === "phase"
          ? "Edit phase"
          : "Edit trade";

  const showSortOrder = target.kind === "phase" || target.kind === "trade";

  function setField(field: ScheduleFormField, value: string) {
    onDraftChange({ ...draft, [field]: value });
  }

  function toggleBudget(itemId: number, checked: boolean) {
    const next = new Set(draft.budgetItemIds);
    if (checked) {
      next.add(itemId);
    } else {
      next.delete(itemId);
    }
    onDraftChange({ ...draft, budgetItemIds: next });
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const errors = validateScheduleDraft(draft);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      focusFirstScheduleFieldError(errors);
      return;
    }

    setPending(true);
    setSubmitError(null);
    try {
      let saved: ScheduleSavedResult | null = null;
      if (target.kind === "new-phase") {
        const created = await createSchedulePhase(
          buildScheduleWriteBody(draft),
        );
        await syncBudgetLinks(
          [],
          draft.budgetItemIds,
          (budgetItemId) => linkPhaseBudget(created.id, budgetItemId),
          (budgetItemId) => unlinkPhaseBudget(created.id, budgetItemId),
        );
        saved = { kind: "phase", created: true, row: created };
      } else if (target.kind === "phase") {
        const phase = target.phase;
        const patch = buildScheduleRowPatch(phase, draft);
        if (Object.keys(patch).length > 0) {
          await updateSchedulePhase(phase.id, patch);
        }
        await syncBudgetLinks(
          phase.budget_links,
          draft.budgetItemIds,
          (budgetItemId) => linkPhaseBudget(phase.id, budgetItemId),
          (budgetItemId) => unlinkPhaseBudget(phase.id, budgetItemId),
        );
        saved = { kind: "phase", created: false, row: phase };
      } else if (target.kind === "new-trade") {
        const created = await createScheduleTrade(
          target.phaseId,
          buildScheduleWriteBody(draft),
        );
        await syncBudgetLinks(
          [],
          draft.budgetItemIds,
          (budgetItemId) => linkTradeBudget(created.id, budgetItemId),
          (budgetItemId) => unlinkTradeBudget(created.id, budgetItemId),
        );
        saved = { kind: "trade", created: true, row: created };
      } else if (target.kind === "trade") {
        const trade = target.trade;
        const patch = buildScheduleRowPatch(trade, draft);
        if (Object.keys(patch).length > 0) {
          await updateScheduleTrade(trade.id, patch);
        }
        await syncBudgetLinks(
          trade.budget_links,
          draft.budgetItemIds,
          (budgetItemId) => linkTradeBudget(trade.id, budgetItemId),
          (budgetItemId) => unlinkTradeBudget(trade.id, budgetItemId),
        );
        saved = { kind: "trade", created: false, row: trade };
      }
      if (saved !== null) {
        await onSaved(saved);
      }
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

  const sortedBudget = [...budgetItems].sort((a, b) =>
    compareByLocale(a.name, b.name),
  );

  return (
    <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
      <h2 className="text-lg font-semibold">{title}</h2>
      {submitError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not save</AlertTitle>
          <AlertDescription>{submitError}</AlertDescription>
        </Alert>
      ) : null}
      <FieldGroup>
        <Field data-invalid={fieldErrors.name !== undefined}>
          <FieldLabel htmlFor="schedule-name">Name</FieldLabel>
          <Input
            id="schedule-name"
            value={draft.name}
            maxLength={200}
            disabled={pending}
            aria-invalid={fieldErrors.name ? true : undefined}
            onChange={(event) => setField("name", event.target.value)}
          />
          <FieldError>{fieldErrors.name}</FieldError>
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field data-invalid={fieldErrors.planned_start !== undefined}>
            <FieldLabel htmlFor="schedule-planned-start">
              Planned start
            </FieldLabel>
            <Input
              id="schedule-planned-start"
              type="date"
              value={draft.planned_start}
              disabled={pending}
              aria-invalid={fieldErrors.planned_start ? true : undefined}
              onChange={(event) =>
                setField("planned_start", event.target.value)
              }
            />
            <FieldError>{fieldErrors.planned_start}</FieldError>
          </Field>
          <Field data-invalid={fieldErrors.planned_end !== undefined}>
            <FieldLabel htmlFor="schedule-planned-end">Planned end</FieldLabel>
            <Input
              id="schedule-planned-end"
              type="date"
              value={draft.planned_end}
              disabled={pending}
              aria-invalid={fieldErrors.planned_end ? true : undefined}
              onChange={(event) => setField("planned_end", event.target.value)}
            />
            <FieldError>{fieldErrors.planned_end}</FieldError>
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field data-invalid={fieldErrors.actual_start !== undefined}>
            <FieldLabel htmlFor="schedule-actual-start">
              Actual start
            </FieldLabel>
            <Input
              id="schedule-actual-start"
              type="date"
              value={draft.actual_start}
              disabled={pending}
              aria-invalid={fieldErrors.actual_start ? true : undefined}
              onChange={(event) => setField("actual_start", event.target.value)}
            />
            <FieldDescription>Leave empty if not started yet.</FieldDescription>
            <FieldError>{fieldErrors.actual_start}</FieldError>
          </Field>
          <Field data-invalid={fieldErrors.actual_end !== undefined}>
            <FieldLabel htmlFor="schedule-actual-end">Actual end</FieldLabel>
            <Input
              id="schedule-actual-end"
              type="date"
              value={draft.actual_end}
              disabled={pending}
              aria-invalid={fieldErrors.actual_end ? true : undefined}
              onChange={(event) => setField("actual_end", event.target.value)}
            />
            <FieldDescription>
              Leave empty if not finished yet.
            </FieldDescription>
            <FieldError>{fieldErrors.actual_end}</FieldError>
          </Field>
        </div>

        <Field data-invalid={fieldErrors.status !== undefined}>
          <FieldLabel htmlFor="schedule-status">Status</FieldLabel>
          <Select
            value={draft.status}
            items={statusSelectItems}
            onValueChange={(value) => {
              if (value !== null) {
                setField("status", value);
              }
            }}
            disabled={pending}
          >
            <SelectTrigger id="schedule-status" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUS_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        {showSortOrder ? (
          <Field data-invalid={fieldErrors.sort_order !== undefined}>
            <FieldLabel htmlFor="schedule-sort">Sort order</FieldLabel>
            <Input
              id="schedule-sort"
              inputMode="numeric"
              value={draft.sort_order}
              disabled={pending}
              aria-invalid={fieldErrors.sort_order ? true : undefined}
              onChange={(event) => setField("sort_order", event.target.value)}
            />
            <FieldDescription>Lower numbers appear first.</FieldDescription>
            <FieldError>{fieldErrors.sort_order}</FieldError>
          </Field>
        ) : null}

        <Field>
          <FieldLabel>Budget items</FieldLabel>
          <FieldDescription>Tie this phase to budget items.</FieldDescription>
          {sortedBudget.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No budget items yet.
            </p>
          ) : (
            <ul className="flex max-h-48 flex-col gap-2 overflow-y-auto pt-1">
              {sortedBudget.map((item) => {
                const checked = draft.budgetItemIds.has(item.id);
                return (
                  <li
                    key={item.id}
                    className="flex items-start gap-2 rounded-lg border p-3"
                  >
                    <Checkbox
                      id={`schedule-budget-${item.id}`}
                      checked={checked}
                      disabled={pending}
                      onCheckedChange={(value) =>
                        toggleBudget(item.id, value === true)
                      }
                    />
                    <label
                      htmlFor={`schedule-budget-${item.id}`}
                      className="flex min-w-0 flex-1 cursor-pointer flex-col gap-0.5 text-sm"
                    >
                      <span className="font-medium">{item.name}</span>
                      <span className="text-muted-foreground">
                        {item.category}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </Field>
      </FieldGroup>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={onCancel}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}

export function draftForTarget(target: ScheduleFormTarget): ScheduleFormDraft {
  if (target.kind === "phase") {
    return scheduleDraftFromRow(target.phase);
  }
  if (target.kind === "trade") {
    return scheduleDraftFromRow(target.trade);
  }
  return emptyScheduleDraft();
}
