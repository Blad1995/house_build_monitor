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
import { Input } from "@/components/ui/input";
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
  markPaymentPaid,
  paidTotalChangeSentences,
  phaseLabel,
  todayIsoDate,
  type MortgageDetail,
  type MortgageSummary,
  type ScheduleRow,
  type UnmatchedPaidDate,
} from "@/lib/mortgages";
import { compareAmounts, formatCzk } from "@/lib/money";

export const MORTGAGE_SCHEDULE_EMPTY_MESSAGE =
  "Payments appear after a drawdown on or before the first due date.";

type MortgageScheduleTableProps = {
  mortgageId: number;
  summary: MortgageSummary;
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

function MarkNextUnpaidMonth({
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
  const today = todayIsoDate();
  const isFuture = row.period_date > today;
  const [earlyOpen, setEarlyOpen] = React.useState(false);
  const [paidOn, setPaidOn] = React.useState(row.period_date);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);
  const [markSuccess, setMarkSuccess] = React.useState<MarkPaidSuccess | null>(
    null,
  );

  React.useEffect(() => {
    setMarkSuccess(null);
  }, [mortgageId]);

  React.useEffect(() => {
    setPaidOn(row.period_date);
    setEarlyOpen(false);
    setError(null);
  }, [row.period_date]);

  async function handleMark() {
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

  const showForm = !isFuture || earlyOpen;

  return (
    <div className="flex flex-col gap-3 rounded-lg border p-4">
      <p className="text-sm">
        <span className="text-muted-foreground">Next unpaid month: </span>
        <span className="font-medium tabular-nums">
          {formatMortgageDate(row.period_date)}
        </span>
      </p>
      {isFuture && !earlyOpen ? (
        <Button
          type="button"
          variant="outline"
          className="w-full sm:w-auto"
          onClick={() => setEarlyOpen(true)}
        >
          Record this payment early
        </Button>
      ) : null}
      {showForm ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="mark-next-paid-on"
              className="text-sm text-muted-foreground"
            >
              Paid on
            </label>
            <Input
              id="mark-next-paid-on"
              type="date"
              value={paidOn}
              onChange={(event) => setPaidOn(event.target.value)}
              disabled={pending}
            />
          </div>
          <Button
            type="button"
            className="w-full sm:w-auto"
            disabled={pending || paidOn === ""}
            onClick={() => void handleMark()}
          >
            {pending ? "Saving…" : "Mark the next unpaid month"}
          </Button>
        </div>
      ) : null}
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
  summary,
  schedule,
  onDetailUpdated,
}: MortgageScheduleTableProps) {
  if (schedule.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        {MORTGAGE_SCHEDULE_EMPTY_MESSAGE}
      </p>
    );
  }

  const nextUnpaid = schedule.find((row) => row.paid_on === null);

  return (
    <div className="flex flex-col gap-4">
      {nextUnpaid ? (
        <MarkNextUnpaidMonth
          mortgageId={mortgageId}
          row={nextUnpaid}
          summary={summary}
          onDetailUpdated={onDetailUpdated}
        />
      ) : null}
      <details className="group">
        <summary className="cursor-pointer text-sm font-medium list-none [&::-webkit-details-marker]:hidden">
          Show all months ({schedule.length})
        </summary>
        <div className="mt-3 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Due date</TableHead>
                <TableHead>Phase</TableHead>
                <TableHead className="text-right">Drawn</TableHead>
                <TableHead className="text-right">Interest</TableHead>
                <TableHead className="text-right">Principal</TableHead>
                <TableHead className="text-right">Payment</TableHead>
                <TableHead className="text-right">Balance (actual)</TableHead>
                <TableHead>Paid</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {schedule.map((row, index) => {
                const showDrawn =
                  index === 0 ||
                  compareAmounts(
                    row.drawn_amount,
                    schedule[index - 1].drawn_amount,
                  ) !== 0;
                return (
                  <TableRow key={row.period_date}>
                    <TableCell className="whitespace-nowrap tabular-nums">
                      {formatMortgageDate(row.period_date)}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{phaseLabel(row.phase)}</Badge>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {showDrawn ? formatCzk(row.drawn_amount) : null}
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
      </details>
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
