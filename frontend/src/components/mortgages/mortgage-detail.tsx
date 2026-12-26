"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { MortgageContractForm } from "@/components/mortgages/mortgage-contract-form";
import { MortgageDrawdownsSection } from "@/components/mortgages/mortgage-drawdowns-section";
import { MortgageRatePeriodsSection } from "@/components/mortgages/mortgage-rate-periods-section";
import { MortgageScheduleChart } from "@/components/mortgages/mortgage-schedule-chart";
import {
  MortgageScheduleTable,
  NextPaymentShortcut,
  UnmatchedPaidDatesAlert,
} from "@/components/mortgages/mortgage-schedule-table";
import { MortgageSummaryCards } from "@/components/mortgages/mortgage-summary-cards";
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
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/lib/api";
import {
  buildMortgagePatch,
  deleteMortgage,
  formatInterestPercent,
  formatMortgageDate,
  getMortgageDetail,
  isMortgagePeriodOverdue,
  monthsVersusScheduleLabel,
  mortgageDraftFromDetail,
  phaseLabel,
  todayIsoDate,
  updateMortgage,
  type MonthlyPayment,
  type MortgageDetail,
  type MortgageFormDraft,
} from "@/lib/mortgages";
import { formatCzk } from "@/lib/money";

type MortgageDetailViewProps = {
  mortgageId: string;
};

function NextPaymentCard({
  amount,
  monthlyPayment,
  overdue,
  hasSchedule,
}: {
  amount: string | null;
  monthlyPayment: MonthlyPayment | null;
  overdue: boolean;
  hasSchedule: boolean;
}) {
  const laterInstallment =
    amount !== null &&
    monthlyPayment !== null &&
    monthlyPayment.amount !== amount
      ? monthlyPayment
      : null;
  const description = amount
    ? overdue
      ? "First unpaid installment."
      : monthlyPayment?.phase === "interest_only"
        ? "Interest only. Later months can change after a drawdown."
        : monthlyPayment
          ? `${phaseLabel(monthlyPayment.phase)}.`
          : "First unpaid installment."
    : hasSchedule
      ? "This schedule has no installment left."
      : "No payment until the first drawdown.";

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle>Next payment</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <p className="text-3xl font-semibold tabular-nums tracking-tight">
          {amount ? formatCzk(amount) : "—"}
        </p>
        {laterInstallment ? (
          <p className="text-sm text-muted-foreground">
            Installment from today is{" "}
            <span className="tabular-nums">
              {formatCzk(laterInstallment.amount)}
            </span>
            .
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

function PayoffVersusScheduleCard({
  scheduledEndDate,
  payoffDate,
  monthsVersusSchedule,
}: {
  scheduledEndDate: string;
  payoffDate: string | null;
  monthsVersusSchedule: number | null;
}) {
  const status = monthsVersusScheduleLabel(monthsVersusSchedule);

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle>Payoff versus schedule</CardTitle>
        <CardDescription>
          Compared to the original annuity term end on{" "}
          {formatMortgageDate(scheduledEndDate)}.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
          <dt className="text-muted-foreground">Scheduled end</dt>
          <dd className="tabular-nums">
            {formatMortgageDate(scheduledEndDate)}
          </dd>
          <dt className="text-muted-foreground">Payoff date</dt>
          <dd className="tabular-nums">
            {payoffDate !== null ? formatMortgageDate(payoffDate) : "—"}
          </dd>
        </dl>
        <p className="text-lg font-semibold tracking-tight">{status}</p>
      </CardContent>
    </Card>
  );
}

function parseMortgageId(raw: string): number | null {
  const id = Number(raw);
  if (!Number.isInteger(id) || id < 1) {
    return null;
  }
  return id;
}

function ContractEditSheet({
  detail,
  open,
  onOpenChange,
  onDetailUpdated,
  onRequestDelete,
}: {
  detail: MortgageDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDetailUpdated: (detail: MortgageDetail) => void;
  onRequestDelete: () => void;
}) {
  const formDraft = React.useMemo(
    () => mortgageDraftFromDetail(detail),
    [detail],
  );
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);

  React.useEffect(() => {
    if (!open) {
      return;
    }
    setSubmitError(null);
  }, [open, detail]);

  async function handleSubmit(draft: MortgageFormDraft) {
    setSubmitError(null);
    const patch = buildMortgagePatch(detail, draft);
    if (Object.keys(patch).length === 0) {
      onOpenChange(false);
      return;
    }
    setPending(true);
    try {
      const next = await updateMortgage(detail.id, patch);
      onDetailUpdated(next);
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
          <SheetTitle>Edit contract</SheetTitle>
          <SheetDescription>
            Changes rebuild the schedule on the server.
          </SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-4 px-4 pb-4">
          {submitError ? (
            <Alert variant="destructive">
              <AlertTitle>Could not save contract</AlertTitle>
              <AlertDescription>{submitError}</AlertDescription>
            </Alert>
          ) : null}
          <MortgageContractForm
            draft={formDraft}
            pending={pending}
            submitLabel="Save changes"
            onSubmit={(draft) => {
              void handleSubmit(draft);
            }}
            onCancel={() => onOpenChange(false)}
          />
          <Button
            type="button"
            variant="destructive"
            className="w-full"
            disabled={pending}
            onClick={() => {
              onOpenChange(false);
              onRequestDelete();
            }}
          >
            Delete mortgage
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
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
  const router = useRouter();
  const mortgageId = parseMortgageId(mortgageIdParam);
  const [detail, setDetail] = React.useState<MortgageDetail | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [editOpen, setEditOpen] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deletePending, setDeletePending] = React.useState(false);
  const [deleteError, setDeleteError] = React.useState<string | null>(null);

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

  async function confirmDelete() {
    if (detail === null) {
      return;
    }
    setDeletePending(true);
    setDeleteError(null);
    try {
      await deleteMortgage(detail.id);
      router.push("/mortgages");
    } catch (error) {
      if (error instanceof ApiError) {
        setDeleteError(error.message);
      } else {
        setDeleteError("Request failed.");
      }
      setDeleteOpen(false);
    } finally {
      setDeletePending(false);
    }
  }

  const nextUnpaid =
    detail?.schedule.find((row) => row.paid_on === null) ?? null;
  const nextUnpaidOverdue =
    nextUnpaid !== null &&
    isMortgagePeriodOverdue(nextUnpaid.period_date, todayIsoDate());

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-col gap-1">
        <p className="text-sm">
          <Link
            href="/mortgages"
            className="text-primary underline underline-offset-4"
          >
            Back to mortgages
          </Link>
        </p>
        {detail ? (
          <>
            <h1 className="text-2xl font-semibold tracking-tight">
              {detail.name}
            </h1>
            <dl className="mt-2 grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
              <dt className="text-muted-foreground">Lender</dt>
              <dd>{detail.lender}</dd>
              <dt className="text-muted-foreground">Contract principal</dt>
              <dd className="tabular-nums">
                {formatCzk(detail.contract_principal)}
              </dd>
              <dt className="text-muted-foreground">Annual interest</dt>
              <dd className="tabular-nums">
                {formatInterestPercent(detail.annual_interest_percent)}
              </dd>
              <dt className="text-muted-foreground">Start date</dt>
              <dd className="tabular-nums">
                {formatMortgageDate(detail.start_date)}
              </dd>
              <dt className="text-muted-foreground">Repayment start</dt>
              <dd className="tabular-nums">
                {formatMortgageDate(detail.repayment_start_date)}
              </dd>
              <dt className="text-muted-foreground">Annuity term</dt>
              <dd>
                {detail.term_months}{" "}
                {detail.term_months === 1 ? "month" : "months"}
              </dd>
            </dl>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setEditOpen(true)}
              >
                Edit contract
              </Button>
            </div>
            {nextUnpaid ? (
              <NextPaymentShortcut
                mortgageId={detail.id}
                row={nextUnpaid}
                summary={detail.summary}
                onDetailUpdated={handleDetailUpdated}
              />
            ) : null}
          </>
        ) : (
          <h1 className="text-2xl font-semibold tracking-tight">Mortgage</h1>
        )}
      </div>

      {nextUnpaidOverdue ? (
        <Alert variant="destructive">
          <AlertTitle>Overdue payment</AlertTitle>
          <AlertDescription>
            The next installment of{" "}
            <span className="font-medium tabular-nums">
              {formatCzk(nextUnpaid.payment)}
            </span>{" "}
            was due on{" "}
            <span className="font-medium tabular-nums">
              {formatMortgageDate(nextUnpaid.period_date)}
            </span>
            . Payoff versus schedule below reflects term math only, not missed
            months.
          </AlertDescription>
        </Alert>
      ) : null}

      {loadError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not load mortgage</AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-2">
            <span>{loadError}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                void loadDetail();
              }}
            >
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {deleteError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not delete mortgage</AlertTitle>
          <AlertDescription>{deleteError}</AlertDescription>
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

          <div className="grid gap-4 sm:grid-cols-2">
            <NextPaymentCard
              amount={detail.next_unpaid_payment}
              monthlyPayment={detail.monthly_payment}
              overdue={nextUnpaidOverdue}
              hasSchedule={detail.schedule.length > 0}
            />
            <PayoffVersusScheduleCard
              scheduledEndDate={detail.scheduled_end_date}
              payoffDate={detail.payoff_date}
              monthsVersusSchedule={detail.months_versus_schedule}
            />
          </div>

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
              <CardTitle>Fixed-rate periods</CardTitle>
              <CardDescription>
                The rate and payment apply until the end date, then the schedule
                uses the contract rate.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <MortgageRatePeriodsSection
                mortgageId={detail.id}
                ratePeriods={detail.rate_periods}
                onDetailUpdated={handleDetailUpdated}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Drawdowns</CardTitle>
              <CardDescription className="tabular-nums">
                Drawn {formatCzk(detail.summary.drawn_amount)} · Undrawn{" "}
                {formatCzk(detail.summary.undrawn_amount)}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <MortgageDrawdownsSection
                mortgageId={detail.id}
                drawdowns={detail.drawdowns}
                undrawnAmount={detail.summary.undrawn_amount}
                onDetailUpdated={handleDetailUpdated}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Schedule</CardTitle>
              <CardDescription>
                The table shows the last paid month and the next six months.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <MortgageScheduleTable
                key={`${detail.id}:${
                  [...detail.schedule]
                    .reverse()
                    .find((row) => row.paid_on !== null)?.period_date ?? "none"
                }`}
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

          <ContractEditSheet
            detail={detail}
            open={editOpen}
            onOpenChange={setEditOpen}
            onDetailUpdated={handleDetailUpdated}
            onRequestDelete={() => setDeleteOpen(true)}
          />

          <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete {detail.name}?</AlertDialogTitle>
                <AlertDialogDescription>
                  This permanently removes the contract, its drawdowns, and its
                  paid marks. This action cannot be undone.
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
        </>
      ) : null}
    </div>
  );
}
