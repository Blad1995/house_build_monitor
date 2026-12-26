"use client";

import * as React from "react";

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
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
  clearPaymentPaid,
  formatMortgageDate,
  isMortgagePeriodOverdue,
  markPaymentPaid,
  paidTotalChangeSentences,
  periodOnOrAfterToday,
  phaseLabel,
  todayIsoDate,
  type MortgageDetail,
  type MortgageSummary,
  type ScheduleRow,
  type UnmatchedPaidDate,
} from "@/lib/mortgages";
import { formatCzk } from "@/lib/money";

export const MORTGAGE_SCHEDULE_EMPTY_MESSAGE =
  "Payments appear after a drawdown on or before the first due date.";

const UNPAID_PREVIEW = 6;
const REVEAL_STEP = 12;

type GapSide = "earlier" | "later";

type DisplayEntry =
  | { type: "row"; index: number }
  | { type: "gap"; side: GapSide; hiddenIndexes: number[] };

function recentPaymentIndexes(schedule: ScheduleRow[]): number[] {
  let lastPaid = -1;
  for (let index = 0; index < schedule.length; index += 1) {
    if (schedule[index].paid_on !== null) {
      lastPaid = index;
    }
  }
  if (lastPaid < 0) {
    const end = Math.min(schedule.length, UNPAID_PREVIEW);
    return Array.from({ length: end }, (_, index) => index);
  }
  const end = Math.min(schedule.length - 1, lastPaid + UNPAID_PREVIEW);
  const indexes: number[] = [];
  for (let index = lastPaid; index <= end; index += 1) {
    indexes.push(index);
  }
  return indexes;
}

function previewIndexes(
  schedule: ScheduleRow[],
  extra: ReadonlySet<number>,
): number[] {
  const indexes = new Set<number>([
    ...recentPaymentIndexes(schedule),
    ...extra,
  ]);
  return [...indexes]
    .filter((index) => index >= 0 && index < schedule.length)
    .sort((left, right) => left - right);
}

function recentBounds(
  schedule: ScheduleRow[],
): { start: number; end: number } | null {
  const recent = recentPaymentIndexes(schedule);
  if (recent.length === 0) {
    return null;
  }
  return { start: recent[0], end: recent[recent.length - 1] };
}

function gapSide(
  hiddenIndexes: number[],
  bounds: { start: number; end: number } | null,
): GapSide {
  if (bounds === null || hiddenIndexes.length === 0) {
    return "later";
  }
  const lastHidden = hiddenIndexes[hiddenIndexes.length - 1];
  if (lastHidden < bounds.start) {
    return "earlier";
  }
  return "later";
}

function displayEntries(
  schedule: ScheduleRow[],
  extra: ReadonlySet<number>,
): DisplayEntry[] {
  const shown = previewIndexes(schedule, extra);
  const bounds = recentBounds(schedule);
  const entries: DisplayEntry[] = [];
  let previous = -1;
  for (const index of shown) {
    if (index > previous + 1) {
      const hiddenIndexes: number[] = [];
      for (let hidden = previous + 1; hidden < index; hidden += 1) {
        hiddenIndexes.push(hidden);
      }
      entries.push({
        type: "gap",
        side: gapSide(hiddenIndexes, bounds),
        hiddenIndexes,
      });
    }
    entries.push({ type: "row", index });
    previous = index;
  }
  if (shown.length > 0 && shown[shown.length - 1] < schedule.length - 1) {
    const hiddenIndexes: number[] = [];
    for (
      let hidden = shown[shown.length - 1] + 1;
      hidden < schedule.length;
      hidden += 1
    ) {
      hiddenIndexes.push(hidden);
    }
    entries.push({
      type: "gap",
      side: "later",
      hiddenIndexes,
    });
  }
  return entries;
}

function indexesClosestToRecent(
  hiddenIndexes: number[],
  bounds: { start: number; end: number } | null,
): number[] {
  const ranked = [...hiddenIndexes].sort((left, right) => {
    const leftDistance =
      bounds === null
        ? left
        : left < bounds.start
          ? bounds.start - left
          : left - bounds.end;
    const rightDistance =
      bounds === null
        ? right
        : right < bounds.start
          ? bounds.start - right
          : right - bounds.end;
    return leftDistance - rightDistance || left - right;
  });
  return ranked.slice(0, REVEAL_STEP);
}

function gapButtonLabel(side: GapSide, hiddenCount: number): string {
  const count = Math.min(REVEAL_STEP, hiddenCount);
  const direction = side === "earlier" ? "earlier" : "later";
  const noun = count === 1 ? "month" : "months";
  return `Show ${count} ${direction} ${noun}`;
}

type MortgageScheduleTableProps = {
  mortgageId: number;
  schedule: ScheduleRow[];
  onDetailUpdated: (detail: MortgageDetail) => void;
};

type MarkPaidSuccess = {
  dueDate: string;
  paidOn: string;
  sentences: string[];
};

function ClearPaidRow({
  mortgageId,
  row,
  onDetailUpdated,
}: {
  mortgageId: number;
  row: ScheduleRow;
  onDetailUpdated: (detail: MortgageDetail) => void;
}) {
  const [error, setError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);
  const [confirmOpen, setConfirmOpen] = React.useState(false);

  async function handleClear() {
    if (row.payment_id === null) {
      return;
    }
    setError(null);
    setPending(true);
    try {
      const detail = await clearPaymentPaid(mortgageId, row.payment_id);
      setConfirmOpen(false);
      onDetailUpdated(detail);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Request failed.");
      }
    } finally {
      setPending(false);
    }
  }

  if (row.paid_on === null) {
    if (isMortgagePeriodOverdue(row.period_date)) {
      return (
        <Badge variant="destructive" className="text-sm font-normal">
          Overdue
        </Badge>
      );
    }
    return <span className="text-sm text-muted-foreground">Unpaid</span>;
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm tabular-nums">
        {formatMortgageDate(row.paid_on)}
      </span>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={pending}
        onClick={() => setConfirmOpen(true)}
      >
        Clear paid
      </Button>
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear this paid mark?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the paid mark for{" "}
              {formatMortgageDate(row.period_date)}.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={(event) => {
                event.preventDefault();
                void handleClear();
              }}
            >
              {pending ? "Clearing…" : "Clear paid"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export function NextPaymentShortcut({
  mortgageId,
  row,
  summary,
  onDetailUpdated,
}: {
  mortgageId: number;
  row: ScheduleRow;
  summary: MortgageSummary;
  onDetailUpdated: (detail: MortgageDetail) => void;
}) {
  const [error, setError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);
  const [markSuccess, setMarkSuccess] = React.useState<MarkPaidSuccess | null>(
    null,
  );

  React.useEffect(() => {
    setMarkSuccess(null);
    setError(null);
  }, [mortgageId]);

  async function handleMark() {
    const paidOn = row.period_date;
    setError(null);
    setMarkSuccess(null);
    setPending(true);
    try {
      const summaryBefore = summary;
      const detail = await markPaymentPaid(mortgageId, {
        period_date: row.period_date,
        paid_on: paidOn,
      });
      setMarkSuccess({
        dueDate: row.period_date,
        paidOn,
        sentences: paidTotalChangeSentences(summaryBefore, detail.summary),
      });
      onDetailUpdated(detail);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Request failed.");
      }
    } finally {
      setPending(false);
    }
  }

  const overdue = isMortgagePeriodOverdue(row.period_date);

  return (
    <div
      className={
        overdue
          ? "mt-4 flex flex-col gap-3 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-3"
          : "mt-4 flex flex-col gap-3 rounded-lg border px-3 py-3"
      }
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm">
          {overdue ? (
            <>
              <Badge variant="destructive" className="mr-2 align-middle">
                Overdue
              </Badge>
            </>
          ) : null}
          <span className="text-muted-foreground">Next payment </span>
          <span className="font-semibold tabular-nums">
            {formatCzk(row.payment)}
          </span>
          <span className="text-muted-foreground"> due </span>
          <span className="font-medium tabular-nums">
            {formatMortgageDate(row.period_date)}
          </span>
        </p>
        <Button
          type="button"
          size="sm"
          className="w-full sm:w-auto"
          disabled={pending}
          onClick={() => void handleMark()}
        >
          {pending ? "Saving…" : "Mark paid"}
        </Button>
      </div>
      {markSuccess ? (
        <Alert>
          <AlertTitle>Payment marked</AlertTitle>
          <AlertDescription>
            <p>
              Due date {formatMortgageDate(markSuccess.dueDate)}. Paid on{" "}
              {formatMortgageDate(markSuccess.paidOn)}.
            </p>
            {markSuccess.sentences.length > 0 ? (
              <ul className="mt-2 list-inside list-disc">
                {markSuccess.sentences.map((sentence) => (
                  <li key={sentence}>{sentence}</li>
                ))}
              </ul>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}

export function MortgageScheduleTable({
  mortgageId,
  schedule,
  onDetailUpdated,
}: MortgageScheduleTableProps) {
  const [extraIndexes, setExtraIndexes] = React.useState<number[]>([]);
  const lastPaidDate =
    [...schedule].reverse().find((row) => row.paid_on !== null)?.period_date ??
    "none";
  const extraKey = `${mortgageId}:${lastPaidDate}:${schedule.length}`;
  const [extraKeySeen, setExtraKeySeen] = React.useState(extraKey);
  if (extraKey !== extraKeySeen) {
    setExtraKeySeen(extraKey);
    setExtraIndexes([]);
  }

  if (schedule.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        {MORTGAGE_SCHEDULE_EMPTY_MESSAGE}
      </p>
    );
  }

  const extra = new Set(extraIndexes);
  const bounds = recentBounds(schedule);
  const entries = displayEntries(schedule, extra);
  const todayPeriod = periodOnOrAfterToday(schedule, todayIsoDate());

  function revealGap(hiddenIndexes: number[]) {
    const next = indexesClosestToRecent(hiddenIndexes, bounds);
    setExtraIndexes((current) => [...new Set([...current, ...next])]);
  }

  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Due date</TableHead>
            <TableHead>Phase</TableHead>
            <TableHead className="text-right">Interest</TableHead>
            <TableHead className="text-right">Principal</TableHead>
            <TableHead className="text-right">Payment</TableHead>
            <TableHead className="text-right">Balance (actual)</TableHead>
            <TableHead>Paid</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {entries.map((entry, entryIndex) => {
            if (entry.type === "gap") {
              return (
                <TableRow key={`gap-${entry.hiddenIndexes[0]}`}>
                  <TableCell colSpan={7}>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => revealGap(entry.hiddenIndexes)}
                    >
                      {gapButtonLabel(entry.side, entry.hiddenIndexes.length)}
                    </Button>
                  </TableCell>
                </TableRow>
              );
            }
            const row = schedule[entry.index];
            const previous =
              entryIndex > 0 ? entries[entryIndex - 1] : undefined;
            const showPhase =
              previous === undefined ||
              previous.type !== "row" ||
              schedule[previous.index].phase !== row.phase;
            const isToday = row.period_date === todayPeriod;
            return (
              <TableRow
                key={row.period_date}
                className={isToday ? "bg-muted/70" : undefined}
              >
                <TableCell className="whitespace-nowrap tabular-nums">
                  {formatMortgageDate(row.period_date)}
                  {isToday ? (
                    <Badge className="ml-2" variant="secondary">
                      Today
                    </Badge>
                  ) : null}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {showPhase ? phaseLabel(row.phase) : null}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatCzk(row.interest)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatCzk(row.principal_part)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatCzk(row.payment)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatCzk(row.balance_actual_after)}
                </TableCell>
                <TableCell>
                  <ClearPaidRow
                    mortgageId={mortgageId}
                    row={row}
                    onDetailUpdated={onDetailUpdated}
                  />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

export function UnmatchedPaidDatesAlert({
  mortgageId,
  marks,
  onDetailUpdated,
}: {
  mortgageId: number;
  marks: UnmatchedPaidDate[];
  onDetailUpdated: (detail: MortgageDetail) => void;
}) {
  const [pendingId, setPendingId] = React.useState<number | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [clearTarget, setClearTarget] =
    React.useState<UnmatchedPaidDate | null>(null);

  if (marks.length === 0) {
    return null;
  }

  async function handleClear(paymentId: number) {
    setError(null);
    setPendingId(paymentId);
    try {
      const detail = await clearPaymentPaid(mortgageId, paymentId);
      onDetailUpdated(detail);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Request failed.");
      }
    } finally {
      setPendingId(null);
      setClearTarget(null);
    }
  }

  return (
    <Alert>
      <AlertTitle>Unmatched paid dates</AlertTitle>
      <AlertDescription>
        <p>These paid marks no longer match a schedule due date.</p>
        <ul className="mt-2 flex flex-col gap-2">
          {marks.map((mark) => (
            <li
              key={mark.payment_id}
              className="flex flex-wrap items-center gap-2"
            >
              <span className="tabular-nums">
                {formatMortgageDate(mark.period_date)}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={pendingId === mark.payment_id}
                onClick={() => setClearTarget(mark)}
              >
                Clear paid
              </Button>
            </li>
          ))}
        </ul>
        {error ? (
          <p className="mt-2 text-xs text-destructive">{error}</p>
        ) : null}
      </AlertDescription>
      <AlertDialog
        open={clearTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setClearTarget(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear this paid mark?</AlertDialogTitle>
            <AlertDialogDescription>
              {clearTarget
                ? `This removes the paid mark for ${formatMortgageDate(
                    clearTarget.period_date,
                  )}.`
                : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pendingId !== null}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={pendingId !== null || clearTarget === null}
              onClick={(event) => {
                event.preventDefault();
                if (clearTarget !== null) {
                  void handleClear(clearTarget.payment_id);
                }
              }}
            >
              {pendingId !== null ? "Clearing…" : "Clear paid"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Alert>
  );
}
