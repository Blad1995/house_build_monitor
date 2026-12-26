"use client";

import * as React from "react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { FileTextIcon, PlusIcon } from "lucide-react";
import Link from "next/link";

import { InvoiceFilterBar } from "@/components/invoices/invoice-filter-bar";
import { SortableHead } from "@/components/invoices/sortable-head";
import { useInvoiceListFilters } from "@/components/invoices/use-invoice-list-filters";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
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
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { apiGet, formatApiError } from "@/lib/api";
import {
  summarizeInvoices,
  sortInvoices,
  type DashboardSummary,
  type InvoiceSort,
  type InvoiceSortKey,
} from "@/lib/invoice-view";
import { formatPaymentDate, paidStatusLabel } from "@/lib/invoice-display";
import { browserLocale, compareByLocale } from "@/lib/locale";
import { type Invoice, isInvoiceList } from "@/lib/invoices";
import {
  centsToAmount,
  formatCzk,
  subtractAmounts,
  toCents,
} from "@/lib/money";

/** Category and mortgage stay off the narrower table so money columns remain visible. */
const COL_WIDE_ONLY = "hidden 2xl:table-cell";

const categoryChartConfig = {
  gross: {
    label: "Gross",
    color: "var(--chart-1)",
  },
} satisfies ChartConfig;

const monthChartConfig = {
  gross: {
    label: "Gross",
    color: "var(--chart-2)",
  },
} satisfies ChartConfig;

function grossToChartValue(gross: string): number {
  return Number(toCents(gross)) / 100;
}

function chartValueToCzk(value: number): string {
  return formatCzk(centsToAmount(BigInt(Math.round(value * 100))));
}

function formatMonthTick(month: string): string {
  const [year, monthNum] = month.split("-");
  return new Date(Number(year), Number(monthNum) - 1, 1).toLocaleDateString(
    browserLocale(),
    { month: "short", year: "numeric" },
  );
}

function distinctCategories(invoices: Invoice[]): string[] {
  return [...new Set(invoices.map((invoice) => invoice.category))].sort(
    (a, b) => compareByLocale(a, b),
  );
}

const DEFAULT_SORT: InvoiceSort = { key: "payment_date", direction: "desc" };

const SORT_LABEL: Record<InvoiceSortKey, string> = {
  name: "name",
  category: "category",
  payment_date: "payment date",
  gross: "gross",
  paid: "paid amount",
  remaining: "remaining",
  paid_status: "paid status",
  mortgage: "mortgage",
};

function defaultSortDirection(key: InvoiceSortKey): InvoiceSort["direction"] {
  if (
    key === "name" ||
    key === "category" ||
    key === "paid_status" ||
    key === "mortgage"
  ) {
    return "asc";
  }
  return "desc";
}

function nextSort(current: InvoiceSort, key: InvoiceSortKey): InvoiceSort {
  if (current.key !== key) {
    return { key, direction: defaultSortDirection(key) };
  }
  return { key, direction: current.direction === "asc" ? "desc" : "asc" };
}

function unpaidInvoiceCount(invoices: Invoice[]): number {
  return invoices.filter((invoice) => invoice.paid_status !== "paid").length;
}

function dashboardPageSubtitle(
  summary: DashboardSummary,
  filterActive: boolean,
  unpaidCount: number,
): string {
  const scope = filterActive
    ? `${summary.count} invoice${summary.count === 1 ? "" : "s"} match filters`
    : `${summary.count} invoice${summary.count === 1 ? "" : "s"} in view`;
  const remaining = `${formatCzk(summary.remaining)} unpaid remaining`;
  if (unpaidCount === 0) {
    return `${scope} · all paid.`;
  }
  if (unpaidCount < summary.count) {
    return `${scope} · ${unpaidCount} not fully paid · ${remaining}.`;
  }
  return `${scope} · ${remaining}.`;
}

function sortDescription(sort: InvoiceSort): string {
  const label = SORT_LABEL[sort.key];
  if (sort.key === "payment_date") {
    return `Sorted by ${label}, ${
      sort.direction === "desc" ? "newest first" : "oldest first"
    }`;
  }
  if (sort.key === "gross" || sort.key === "paid" || sort.key === "remaining") {
    return `Sorted by ${label}, ${
      sort.direction === "desc" ? "highest first" : "lowest first"
    }`;
  }
  if (sort.key === "paid_status") {
    return `Sorted by ${label}, ${
      sort.direction === "asc" ? "unpaid first" : "paid first"
    }`;
  }
  if (sort.key === "mortgage") {
    return `Sorted by ${label}, ${
      sort.direction === "asc" ? "no then yes" : "yes then no"
    }`;
  }
  return `Sorted by ${label}, ${
    sort.direction === "asc" ? "A to Z" : "Z to A"
  }`;
}

export function InvoiceDashboard() {
  const {
    filters,
    setFilters,
    nameDraft,
    setNameDraft,
    queryString,
    filterActive,
  } = useInvoiceListFilters();
  const [sort, setSort] = React.useState<InvoiceSort>(DEFAULT_SORT);
  const [categoryOptions, setCategoryOptions] = React.useState<string[]>([]);
  const [invoices, setInvoices] = React.useState<Invoice[]>([]);
  const [catalogEmpty, setCatalogEmpty] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [fetchError, setFetchError] = React.useState<string | null>(null);
  const [dataError, setDataError] = React.useState<string | null>(null);

  const loadInvoices = React.useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    setDataError(null);

    const path = queryString ? `/invoices?${queryString}` : "/invoices";

    try {
      const data = await apiGet<unknown>(path);
      if (!isInvoiceList(data)) {
        setDataError(
          "The API returned invoice data with invalid money fields.",
        );
        setInvoices([]);
        return;
      }
      setInvoices(data);
      if (queryString === "") {
        setCategoryOptions(distinctCategories(data));
        setCatalogEmpty(data.length === 0);
      }
    } catch (error) {
      setFetchError(formatApiError(error));
      setInvoices([]);
    } finally {
      setLoading(false);
    }
  }, [queryString]);

  React.useEffect(() => {
    void loadInvoices();
  }, [loadInvoices]);

  const summary = React.useMemo(() => summarizeInvoices(invoices), [invoices]);
  const unpaidCount = React.useMemo(
    () => unpaidInvoiceCount(invoices),
    [invoices],
  );
  const sortedInvoices = React.useMemo(
    () => sortInvoices(invoices, sort),
    [invoices, sort],
  );

  const categoryChartData = React.useMemo(
    () =>
      summary.byCategory.map((row) => ({
        category: row.category,
        gross: grossToChartValue(row.gross),
        grossLabel: row.gross,
      })),
    [summary.byCategory],
  );

  const monthChartData = React.useMemo(
    () =>
      summary.byMonth.map((row) => ({
        month: row.month,
        gross: grossToChartValue(row.gross),
        grossLabel: row.gross,
      })),
    [summary.byMonth],
  );

  const categoryVertical = categoryChartData.length > 6;
  const categoryChartHeight = Math.max(200, categoryChartData.length * 40);

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
        {loading ? (
          <Skeleton className="h-4 w-72 max-w-full" />
        ) : fetchError !== null || dataError !== null ? (
          <p className="text-sm text-muted-foreground">Invoice totals.</p>
        ) : (
          <p className="text-sm text-muted-foreground">
            {dashboardPageSubtitle(summary, filterActive, unpaidCount)}
          </p>
        )}
      </div>

      {!catalogEmpty ? (
        <InvoiceFilterBar
          filters={filters}
          nameDraft={nameDraft}
          categoryOptions={categoryOptions}
          onNameDraftChange={setNameDraft}
          onFiltersChange={setFilters}
        />
      ) : null}

      {fetchError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not load invoices</AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-2">
            <span>{fetchError}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                void loadInvoices();
              }}
            >
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {dataError ? (
        <Alert variant="destructive">
          <AlertTitle>Invalid invoice data</AlertTitle>
          <AlertDescription>{dataError}</AlertDescription>
        </Alert>
      ) : null}

      {loading ? (
        <DashboardSkeleton />
      ) : !fetchError && !dataError ? (
        catalogEmpty ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <FileTextIcon />
              </EmptyMedia>
              <EmptyTitle>No invoices yet</EmptyTitle>
              <EmptyDescription>
                Create an invoice header first, then add lines on the detail
                page.
              </EmptyDescription>
            </EmptyHeader>
            <Button
              variant="outline"
              nativeButton={false}
              render={<Link href="/invoices/new" />}
            >
              <PlusIcon />
              New invoice
            </Button>
          </Empty>
        ) : (
          <>
            <div className="flex flex-col gap-4">
              <Card>
                <CardHeader>
                  <CardTitle>Remaining</CardTitle>
                  <CardDescription>
                    Gross minus paid across filtered invoices
                    {unpaidCount > 0
                      ? ` · ${unpaidCount} not fully paid`
                      : " · all paid"}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="text-4xl font-semibold tracking-tight tabular-nums">
                    {formatCzk(summary.remaining)}
                  </p>
                </CardContent>
              </Card>
              <div className="grid gap-4 sm:grid-cols-3">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base">Paid</CardTitle>
                    <CardDescription>Sum of paid amounts</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <p className="text-xl font-semibold tabular-nums">
                      {formatCzk(summary.paid)}
                    </p>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base">Total gross</CardTitle>
                    <CardDescription>Filtered invoice total</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <p className="text-xl font-semibold tabular-nums">
                      {formatCzk(summary.gross)}
                    </p>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base">
                      Mortgage-eligible gross
                    </CardTitle>
                    <CardDescription>Marked for mortgage</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <p className="text-xl font-semibold tabular-nums">
                      {formatCzk(summary.mortgageGross)}
                    </p>
                  </CardContent>
                </Card>
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Gross by category</CardTitle>
                  <CardDescription>Filtered invoice totals</CardDescription>
                </CardHeader>
                <CardContent>
                  {categoryChartData.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      No data to chart.
                    </p>
                  ) : (
                    <ChartContainer
                      config={categoryChartConfig}
                      className={
                        categoryVertical ? "w-full" : "aspect-video w-full"
                      }
                      style={
                        categoryVertical
                          ? { height: categoryChartHeight }
                          : undefined
                      }
                    >
                      <BarChart
                        data={categoryChartData}
                        layout={categoryVertical ? "vertical" : "horizontal"}
                        margin={
                          categoryVertical
                            ? { left: 8, right: 16 }
                            : { bottom: 8 }
                        }
                      >
                        <CartesianGrid
                          vertical={!categoryVertical}
                          horizontal
                        />
                        {categoryVertical ? (
                          <>
                            <XAxis
                              type="number"
                              tickFormatter={(value: number) =>
                                chartValueToCzk(value)
                              }
                            />
                            <YAxis
                              type="category"
                              dataKey="category"
                              width={120}
                              tickLine={false}
                            />
                          </>
                        ) : (
                          <>
                            <XAxis
                              dataKey="category"
                              tickLine={false}
                              tickMargin={8}
                            />
                            <YAxis
                              width={112}
                              tickFormatter={(value: number) =>
                                chartValueToCzk(value)
                              }
                            />
                          </>
                        )}
                        <ChartTooltip
                          content={
                            <ChartTooltipContent
                              formatter={(value) =>
                                chartValueToCzk(Number(value))
                              }
                            />
                          }
                        />
                        <Bar
                          dataKey="gross"
                          fill="var(--color-gross)"
                          radius={4}
                        />
                      </BarChart>
                    </ChartContainer>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Gross by month</CardTitle>
                  <CardDescription>Payment date month</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-2">
                  {monthChartData.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      No dated invoices.
                    </p>
                  ) : (
                    <ChartContainer
                      config={monthChartConfig}
                      className="aspect-video w-full"
                    >
                      <BarChart data={monthChartData} margin={{ bottom: 8 }}>
                        <CartesianGrid vertical={false} />
                        <XAxis
                          dataKey="month"
                          tickLine={false}
                          tickMargin={8}
                          tickFormatter={formatMonthTick}
                        />
                        <YAxis
                          width={112}
                          tickFormatter={(value: number) =>
                            chartValueToCzk(value)
                          }
                        />
                        <ChartTooltip
                          content={
                            <ChartTooltipContent
                              labelFormatter={(label) =>
                                typeof label === "string"
                                  ? formatMonthTick(label)
                                  : String(label)
                              }
                              formatter={(value) =>
                                chartValueToCzk(Number(value))
                              }
                            />
                          }
                        />
                        <Bar
                          dataKey="gross"
                          fill="var(--color-gross)"
                          radius={4}
                        />
                      </BarChart>
                    </ChartContainer>
                  )}
                  {summary.undatedCount > 0 ? (
                    <p className="text-sm text-muted-foreground">
                      {summary.undatedCount} invoice
                      {summary.undatedCount === 1 ? " has" : "s have"} no
                      payment date.
                    </p>
                  ) : null}
                </CardContent>
              </Card>
            </div>

            {invoices.length === 0 ? (
              <Empty className="border">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <FileTextIcon />
                  </EmptyMedia>
                  <EmptyTitle>
                    {filterActive
                      ? "No invoices match these filters"
                      : "No invoices yet"}
                  </EmptyTitle>
                  <EmptyDescription>
                    {filterActive
                      ? "Try clearing or changing the filters above."
                      : "Create an invoice header first, then add lines on the detail page."}
                  </EmptyDescription>
                </EmptyHeader>
                {!filterActive ? (
                  <Button
                    variant="outline"
                    nativeButton={false}
                    render={<Link href="/invoices/new" />}
                  >
                    <PlusIcon />
                    New invoice
                  </Button>
                ) : null}
              </Empty>
            ) : (
              <Card className="min-w-0">
                <CardHeader>
                  <CardTitle>Invoices</CardTitle>
                  <CardDescription>{sortDescription(sort)}</CardDescription>
                </CardHeader>
                <CardContent className="px-0">
                  <p className="text-muted-foreground border-b px-4 py-2 text-xs max-2xl:block 2xl:hidden">
                    Scroll sideways for category and mortgage columns.
                  </p>
                  <Table className="max-2xl:[&_[data-slot=table-head]]:px-1.5 max-2xl:[&_[data-slot=table-cell]]:px-1.5">
                    <TableHeader>
                      <TableRow>
                        <SortableHead
                          label="Name"
                          sortKey="name"
                          sort={sort}
                          className="max-w-[11rem] 2xl:max-w-none"
                          onSort={(key) =>
                            setSort((current) => nextSort(current, key))
                          }
                        />
                        <SortableHead
                          label="Category"
                          sortKey="category"
                          sort={sort}
                          className={COL_WIDE_ONLY}
                          onSort={(key) =>
                            setSort((current) => nextSort(current, key))
                          }
                        />
                        <SortableHead
                          label="Payment date"
                          sortKey="payment_date"
                          sort={sort}
                          onSort={(key) =>
                            setSort((current) => nextSort(current, key))
                          }
                        />
                        <SortableHead
                          label="Gross"
                          sortKey="gross"
                          align="right"
                          sort={sort}
                          onSort={(key) =>
                            setSort((current) => nextSort(current, key))
                          }
                        />
                        <SortableHead
                          label="Paid"
                          sortKey="paid"
                          align="right"
                          sort={sort}
                          onSort={(key) =>
                            setSort((current) => nextSort(current, key))
                          }
                        />
                        <SortableHead
                          label="Remaining"
                          sortKey="remaining"
                          align="right"
                          sort={sort}
                          onSort={(key) =>
                            setSort((current) => nextSort(current, key))
                          }
                        />
                        <SortableHead
                          label="Paid status"
                          sortKey="paid_status"
                          sort={sort}
                          onSort={(key) =>
                            setSort((current) => nextSort(current, key))
                          }
                        />
                        <SortableHead
                          label="Mortgage"
                          sortKey="mortgage"
                          sort={sort}
                          className={COL_WIDE_ONLY}
                          onSort={(key) =>
                            setSort((current) => nextSort(current, key))
                          }
                        />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {sortedInvoices.map((invoice) => {
                        const remaining = subtractAmounts(
                          invoice.price_with_vat,
                          invoice.paid_amount,
                        );
                        return (
                          <TableRow key={invoice.id}>
                            <TableCell className="max-w-[11rem] truncate font-medium 2xl:max-w-none">
                              <Link
                                href={`/invoices/${invoice.id}`}
                                className="underline-offset-4 hover:underline"
                                title={invoice.name}
                              >
                                {invoice.name}
                              </Link>
                            </TableCell>
                            <TableCell className={COL_WIDE_ONLY}>
                              {invoice.category}
                            </TableCell>
                            <TableCell className="tabular-nums">
                              {formatPaymentDate(invoice.payment_date)}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                              {formatCzk(invoice.price_with_vat)}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                              {formatCzk(invoice.paid_amount)}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                              {formatCzk(remaining)}
                            </TableCell>
                            <TableCell>
                              {paidStatusLabel(invoice.paid_status)}
                            </TableCell>
                            <TableCell className={COL_WIDE_ONLY}>
                              <Badge
                                variant={
                                  invoice.mortgage_can_cover
                                    ? "default"
                                    : "secondary"
                                }
                              >
                                {invoice.mortgage_can_cover ? "Yes" : "No"}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            )}
          </>
        )
      ) : null}
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader className="gap-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-3 w-48" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-10 w-36" />
        </CardContent>
      </Card>
      <div className="grid gap-4 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, index) => (
          <Card key={index}>
            <CardHeader className="gap-2">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-3 w-28" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-7 w-24" />
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-64 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
      <Skeleton className="h-48 w-full rounded-xl" />
    </div>
  );
}
