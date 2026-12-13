"use client";

import * as React from "react";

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
  phaseLabel,
  todayIsoDate,
  type MortgageDetail,
  type ScheduleRow,
  type UnmatchedPaidDate,
} from "@/lib/mortgages";
import { formatCzk } from "@/lib/money";

type MortgageScheduleTableProps = {
  mortgageId: number;
  schedule: ScheduleRow[];
  onDetailUpdated: (detail: MortgageDetail) => void;
};

type RowActionState = {
  periodDate: string;
  mode: "mark" | "clear";
} | null;

function SchedulePaidControl({
  mortgageId,
  row,
  onDetailUpdated,
}: {
  mortgageId: number;
  row: ScheduleRow;
  onDetailUpdated: (detail: MortgageDetail) => void;
}) {
  const [paidOn, setPaidOn] = React.useState(todayIsoDate());
  const [error, setError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState<RowActionState>(null);

  async function handleMark() {
    setError(null);
    setPending({ periodDate: row.period_date, mode: "mark" });
    try {
      const detail = await markPaymentPaid(mortgageId, {
        period_date: row.period_date,
        paid_on: paidOn,
      });
      onDetailUpdated(detail);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Request failed.");
      }
    } finally {
      setPending(null);
    }
  }

  async function handleClear() {
    if (row.payment_id === null) {
      return;
    }
    setError(null);
    setPending({ periodDate: row.period_date, mode: "clear" });
    try {
      const detail = await clearPaymentPaid(mortgageId, row.payment_id);
      onDetailUpdated(detail);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Request failed.");
      }
    } finally {
      setPending(null);
    }
  }

  const rowPending = pending?.periodDate === row.period_date;

  if (row.paid_on !== null) {
    return (
      <div className="flex flex-col gap-2">
        <span className="text-sm tabular-nums">
          {formatMortgageDate(row.paid_on)}
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={rowPending}
          onClick={() => void handleClear()}
        >
          {rowPending && pending?.mode === "clear" ? "Clearing…" : "Clear paid"}
        </Button>
        {error ? <p className="text-xs text-destructive">{error}</p> : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2 min-w-[9rem]">
      <Input
        type="date"
        value={paidOn}
        onChange={(event) => setPaidOn(event.target.value)}
        disabled={rowPending}
        aria-label={`Paid on date for ${row.period_date}`}
      />
      <Button
        type="button"
        size="sm"
        disabled={rowPending || paidOn === ""}
        onClick={() => void handleMark()}
      >
        {rowPending && pending?.mode === "mark" ? "Saving…" : "Mark paid"}
      </Button>
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}

export function MortgageScheduleTable({
  mortgageId,
  schedule,
  onDetailUpdated,
}: MortgageScheduleTableProps) {
  if (schedule.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No schedule rows yet. Record a drawdown on or before the first due date.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto">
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
          {schedule.map((row) => (
            <TableRow key={row.period_date}>
              <TableCell className="whitespace-nowrap tabular-nums">
                {formatMortgageDate(row.period_date)}
              </TableCell>
              <TableCell>
                <Badge variant="outline">{phaseLabel(row.phase)}</Badge>
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {formatCzk(row.drawn_amount)}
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
                <SchedulePaidControl
                  mortgageId={mortgageId}
                  row={row}
                  onDetailUpdated={onDetailUpdated}
                />
              </TableCell>
            </TableRow>
          ))}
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
                onClick={() => void handleClear(mark.payment_id)}
              >
                {pendingId === mark.payment_id ? "Clearing…" : "Clear paid"}
              </Button>
            </li>
          ))}
        </ul>
        {error ? (
          <p className="mt-2 text-xs text-destructive">{error}</p>
        ) : null}
      </AlertDescription>
    </Alert>
  );
}
