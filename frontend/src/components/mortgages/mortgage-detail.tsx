"use client";

import * as React from "react";
import Link from "next/link";

import { MortgageDrawdownsSection } from "@/components/mortgages/mortgage-drawdowns-section";
import { MortgageScheduleChart } from "@/components/mortgages/mortgage-schedule-chart";
import {
  MortgageScheduleTable,
  UnmatchedPaidDatesAlert,
} from "@/components/mortgages/mortgage-schedule-table";
import { MortgageSummaryCards } from "@/components/mortgages/mortgage-summary-cards";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/lib/api";
import {
  formatMortgageDate,
  getMortgageDetail,
  type MortgageDetail,
} from "@/lib/mortgages";
import { formatCzk } from "@/lib/money";

type MortgageDetailViewProps = {
  mortgageId: string;
};

function parseMortgageId(raw: string): number | null {
  const id = Number(raw);
  if (!Number.isInteger(id) || id < 1) {
    return null;
  }
  return id;
}

function DetailSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-8 w-64" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-28 w-full" />
        ))}
      </div>
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

export function MortgageDetailView({
  mortgageId: mortgageIdParam,
}: MortgageDetailViewProps) {
  const mortgageId = parseMortgageId(mortgageIdParam);
  const [detail, setDetail] = React.useState<MortgageDetail | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const loadDetail = React.useCallback(async () => {
    if (mortgageId === null) {
      setLoadError("Invalid mortgage id.");
      setDetail(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const data = await getMortgageDetail(mortgageId);
      setDetail(data);
    } catch (error) {
      if (error instanceof ApiError) {
        setLoadError(error.message || "Request failed.");
      } else {
        setLoadError("Request failed.");
      }
      setDetail(null);
    } finally {
      setLoading(false);
    }
  }, [mortgageId]);

  React.useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  function handleDetailUpdated(next: MortgageDetail) {
    setDetail(next);
  }

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-col gap-1">
        {detail ? (
          <>
            <h1 className="text-2xl font-semibold tracking-tight">
              {detail.name}
            </h1>
            <p className="text-sm text-muted-foreground">
              {detail.lender} · {formatCzk(detail.contract_principal)} contract
              · {detail.annual_interest_percent}% · start{" "}
              {formatMortgageDate(detail.start_date)} · repayment{" "}
              {formatMortgageDate(detail.repayment_start_date)} ·{" "}
              {detail.term_months} annuity months
            </p>
          </>
        ) : (
          <h1 className="text-2xl font-semibold tracking-tight">Mortgage</h1>
        )}
        <p className="text-sm">
          <Link
            href="/mortgages"
            className="text-primary underline underline-offset-4"
          >
            Back to mortgages
          </Link>
        </p>
      </div>

      {loadError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not load mortgage</AlertTitle>
          <AlertDescription>{loadError}</AlertDescription>
        </Alert>
      ) : null}

      {loading ? (
        <DetailSkeleton />
      ) : detail ? (
        <>
          <UnmatchedPaidDatesAlert
            mortgageId={detail.id}
            marks={detail.unmatched_paid_dates}
            onDetailUpdated={handleDetailUpdated}
          />

          <MortgageSummaryCards summary={detail.summary} />

          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Principal vs interest</CardTitle>
                <CardDescription>
                  Each bar is that month’s payment, split into principal and
                  interest.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <MortgageScheduleChart schedule={detail.schedule} />
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Drawdowns</CardTitle>
              <CardDescription>
                Drawn {formatCzk(detail.summary.drawn_amount)} · Undrawn{" "}
                {formatCzk(detail.summary.undrawn_amount)}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <MortgageDrawdownsSection
                mortgageId={detail.id}
                drawdowns={detail.drawdowns}
                onDetailUpdated={handleDetailUpdated}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Schedule</CardTitle>
              <CardDescription>
                Mark the next unpaid month above the schedule. Paid totals count
                marked months only.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <MortgageScheduleTable
                mortgageId={detail.id}
                schedule={detail.schedule}
                onDetailUpdated={handleDetailUpdated}
              />
            </CardContent>
          </Card>

          {detail.note ? (
            <Card>
              <CardHeader>
                <CardTitle>Note</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-wrap text-sm">{detail.note}</p>
              </CardContent>
            </Card>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
