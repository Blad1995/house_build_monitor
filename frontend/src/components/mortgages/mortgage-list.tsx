"use client";

import * as React from "react";
import Link from "next/link";
import { LandmarkIcon, PlusIcon } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { ApiError } from "@/lib/api";
import {
  formatMortgageDate,
  isMortgagePeriodOverdue,
  listMortgages,
  sumMonthlyPayments,
  todayIsoDate,
  type MortgageListItem,
} from "@/lib/mortgages";
import { compareByLocale } from "@/lib/locale";
import { compareAmounts, formatCzk } from "@/lib/money";

function sortMortgages(rows: MortgageListItem[]): MortgageListItem[] {
  return [...rows].sort((a, b) => compareByLocale(a.name, b.name));
}

function formatNextUnpaidPaymentLabel(payment: string | null): string {
  if (payment === null) {
    return "—";
  }
  return formatCzk(payment);
}

function mortgagePageSubtitle(mortgages: MortgageListItem[]): string {
  const count = mortgages.length;
  const countLabel = `${count} contract${count === 1 ? "" : "s"}`;
  const dueDates = mortgages
    .map((mortgage) => mortgage.next_unpaid_period_date)
    .filter((date): date is string => date !== null)
    .sort((a, b) => a.localeCompare(b));
  if (dueDates.length === 0) {
    return `${countLabel} · no unpaid months scheduled.`;
  }
  const earliest = dueDates[0];
  const today = todayIsoDate();
  const dueLabel = formatMortgageDate(earliest);
  if (earliest < today) {
    return `${countLabel} · next due ${dueLabel} (overdue).`;
  }
  return `${countLabel} · next due ${dueLabel}.`;
}

function NextDueDisplay({ periodDate }: { periodDate: string | null }) {
  if (periodDate === null) {
    return <span>No unpaid month</span>;
  }
  const overdue = isMortgagePeriodOverdue(periodDate, todayIsoDate());
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span className="tabular-nums">{formatMortgageDate(periodDate)}</span>
      {overdue ? (
        <Badge variant="destructive">Overdue</Badge>
      ) : null}
    </span>
  );
}

function ListTableSkeleton() {
  return (
    <Card>
      <CardHeader>
        <Skeleton className="h-5 w-28" />
        <Skeleton className="h-4 w-56" />
      </CardHeader>
      <CardContent className="space-y-3 px-4">
        {Array.from({ length: 5 }, (_, index) => (
          <Skeleton key={index} className="h-9 w-full" />
        ))}
      </CardContent>
    </Card>
  );
}

function MortgageMobileCard({ mortgage }: { mortgage: MortgageListItem }) {
  return (
    <Link
      href={`/mortgages/${mortgage.id}`}
      className="block rounded-xl ring-1 ring-foreground/10 transition-colors hover:bg-muted/50"
    >
      <div className="flex flex-col gap-3 p-4">
        <div className="flex flex-col gap-0.5">
          <p className="font-medium leading-snug">{mortgage.name}</p>
          <p className="text-sm text-muted-foreground">{mortgage.lender}</p>
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
          <div className="flex flex-col gap-0.5">
            <dt className="text-muted-foreground">Remaining (actual)</dt>
            <dd className="tabular-nums font-medium">
              {formatCzk(mortgage.summary.remaining_principal_actual)}
            </dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="text-muted-foreground">Undrawn</dt>
            <dd className="tabular-nums font-medium">
              {formatCzk(mortgage.summary.undrawn_amount)}
            </dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="text-muted-foreground">Next payment</dt>
            <dd className="tabular-nums font-medium">
              {formatNextUnpaidPaymentLabel(mortgage.next_unpaid_payment)}
            </dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="text-muted-foreground">Next due</dt>
            <dd>
              <NextDueDisplay periodDate={mortgage.next_unpaid_period_date} />
            </dd>
          </div>
        </dl>
      </div>
    </Link>
  );
}

export function MortgageList() {
  const [mortgages, setMortgages] = React.useState<MortgageListItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [fetchError, setFetchError] = React.useState<string | null>(null);

  const loadMortgages = React.useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const data = await listMortgages();
      setMortgages(sortMortgages(data));
    } catch (error) {
      if (error instanceof ApiError) {
        setFetchError(error.message || "Request failed.");
      } else {
        setFetchError("Request failed.");
      }
      setMortgages([]);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadMortgages();
  }, [loadMortgages]);

  const showHeaderNewButton = mortgages.length > 0 || fetchError !== null;
  const showFullRemaining =
    mortgages.length > 0 &&
    mortgages.some(
      (mortgage) => compareAmounts(mortgage.summary.undrawn_amount, "0") !== 0,
    );

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Mortgages</h1>
          {loading ? (
            <Skeleton className="h-4 w-56 max-w-full" />
          ) : fetchError !== null ? (
            <p className="text-sm text-muted-foreground">Mortgage contracts.</p>
          ) : mortgages.length === 0 ? (
            <p className="text-sm text-muted-foreground">No mortgages yet.</p>
          ) : (
            <p className="text-sm text-muted-foreground">
              {mortgagePageSubtitle(mortgages)}
            </p>
          )}
        </div>
        {showHeaderNewButton ? (
          <Button render={<Link href="/mortgages/new" />}>
            <PlusIcon data-icon="inline-start" />
            New mortgage
          </Button>
        ) : null}
      </div>

      {fetchError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not load mortgages</AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-2">
            <span>{fetchError}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                void loadMortgages();
              }}
            >
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {loading ? (
        <ListTableSkeleton />
      ) : mortgages.length === 0 && !fetchError ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <LandmarkIcon />
            </EmptyMedia>
            <EmptyTitle>No mortgages yet</EmptyTitle>
            <EmptyDescription>
              Create a mortgage contract to see the schedule and payment
              progress.
            </EmptyDescription>
          </EmptyHeader>
          <Button render={<Link href="/mortgages/new" />} className="mt-2">
            <PlusIcon data-icon="inline-start" />
            New mortgage
          </Button>
        </Empty>
      ) : fetchError ? null : (
        <>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle>Next payments</CardTitle>
              <CardDescription>
                Total of each contract’s first unpaid installment. A finished
                schedule, or a contract with no drawdown, is left out.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-semibold tabular-nums tracking-tight">
                {formatCzk(sumMonthlyPayments(mortgages))}
              </p>
            </CardContent>
          </Card>
          <div className="flex flex-col gap-3 md:hidden">
            {mortgages.map((mortgage) => (
              <MortgageMobileCard key={mortgage.id} mortgage={mortgage} />
            ))}
          </div>
          <Card className="hidden md:block">
            <CardHeader>
              <CardTitle>Contracts</CardTitle>
              <CardDescription>
                Amounts use today. Remaining to pay (full) is principal plus
                interest if the whole contract were drawn today, and is
                approximate until annuity payments have started.
              </CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto px-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Lender</TableHead>
                    <TableHead className="text-right">Contract</TableHead>
                    <TableHead className="text-right">Drawn</TableHead>
                    <TableHead className="text-right">
                      {showFullRemaining
                        ? "Remaining (actual)"
                        : "Remaining principal"}
                    </TableHead>
                    {showFullRemaining ? (
                      <TableHead className="text-right">
                        Remaining (full)
                      </TableHead>
                    ) : null}
                    <TableHead className="text-right">
                      Next payment
                    </TableHead>
                    <TableHead>Next due</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {mortgages.map((mortgage) => (
                    <TableRow key={mortgage.id} className="relative">
                      <TableCell className="font-medium">
                        {mortgage.name}
                      </TableCell>
                      <TableCell>{mortgage.lender}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatCzk(mortgage.contract_principal)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatCzk(mortgage.summary.drawn_amount)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatCzk(mortgage.summary.remaining_principal_actual)}
                      </TableCell>
                      {showFullRemaining ? (
                        <TableCell className="text-right tabular-nums">
                          {formatCzk(mortgage.summary.remaining_principal_full)}
                        </TableCell>
                      ) : null}
                      <TableCell className="text-right tabular-nums">
                        {formatNextUnpaidPaymentLabel(
                          mortgage.next_unpaid_payment,
                        )}
                      </TableCell>
                      <TableCell>
                        <NextDueDisplay
                          periodDate={mortgage.next_unpaid_period_date}
                        />
                      </TableCell>
                      <Link
                        href={`/mortgages/${mortgage.id}`}
                        className="absolute inset-0"
                        aria-label={`Open ${mortgage.name}`}
                      />
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
