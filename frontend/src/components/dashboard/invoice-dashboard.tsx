"use client";

import * as React from "react";
import { format } from "date-fns";
import { cs } from "date-fns/locale";
import {
  Bar,
  BarChart,
  CartesianGrid,
  XAxis,
  YAxis,
} from "recharts";
import type { DateRange } from "react-day-picker";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CalendarIcon,
  ChevronDownIcon,
  ChevronsUpDownIcon,
  FileTextIcon,
  FilterXIcon,
} from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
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
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { apiGet, ApiError } from "@/lib/api";
import {
  summarizeInvoices,
  sortInvoices,
  type InvoiceSort,
  type InvoiceSortKey,
} from "@/lib/invoice-view";
import { cn } from "@/lib/utils";
import type { Invoice, PaidStatus } from "@/lib/invoices";
import {
  centsToAmount,
  formatCzk,
  subtractAmounts,
  toCents,
} from "@/lib/money";

type MortgageFilter = "all" | "yes" | "no";
type PaidStatusFilter = "all" | PaidStatus;

type InvoiceFilters = {
  name: string;
  selectedCategories: string[];
  mortgage: MortgageFilter;
  paidStatus: PaidStatusFilter;
  paymentDateFrom: string;
  paymentDateTo: string;
};

const EMPTY_FILTERS: InvoiceFilters = {
  name: "",
  selectedCategories: [],
  mortgage: "all",
  paidStatus: "all",
  paymentDateFrom: "",
  paymentDateTo: "",
};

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

const MONEY_FIELDS = [
  "price_without_vat",
  "price_with_vat",
  "vat_rate_percent",
  "paid_amount",
] as const;

function isInvoiceList(data: unknown): data is Invoice[] {
  if (!Array.isArray(data)) {
    return false;
  }
  for (const row of data) {
    if (typeof row !== "object" || row === null) {
      return false;
    }
    const record = row as Record<string, unknown>;
    for (const field of MONEY_FIELDS) {
      if (typeof record[field] !== "string") {
        return false;
      }
    }
  }
  return true;
}

function buildSearchParams(filters: InvoiceFilters): string {
  const params = new URLSearchParams();
  const name = filters.name.trim();
  if (name) {
    params.set("name", name);
  }
  for (const category of filters.selectedCategories) {
    params.append("category", category);
  }
  if (filters.mortgage === "yes") {
    params.set("mortgage_can_cover", "true");
  } else if (filters.mortgage === "no") {
    params.set("mortgage_can_cover", "false");
  }
  if (filters.paidStatus !== "all") {
    params.set("paid_status", filters.paidStatus);
  }
  if (filters.paymentDateFrom) {
    params.set("payment_date_from", filters.paymentDateFrom);
  }
  if (filters.paymentDateTo) {
    params.set("payment_date_to", filters.paymentDateTo);
  }
  return params.toString();
}

const NAME_FILTER_DEBOUNCE_MS = 300;

function hasActiveFilter(
  filters: InvoiceFilters,
  nameOverride?: string,
): boolean {
  const name = (nameOverride ?? filters.name).trim();
  return (
    name !== "" ||
    filters.selectedCategories.length > 0 ||
    filters.mortgage !== "all" ||
    filters.paidStatus !== "all" ||
    filters.paymentDateFrom !== "" ||
    filters.paymentDateTo !== ""
  );
}

function grossToChartValue(gross: string): number {
  return Number(toCents(gross)) / 100;
}

function chartValueToCzk(value: number): string {
  return formatCzk(centsToAmount(BigInt(Math.round(value * 100))));
}

function formatPaymentDate(date: string | null): string {
  if (date === null) {
    return "No date";
  }
  return new Date(`${date}T12:00:00`).toLocaleDateString("cs-CZ");
}

function formatMonthTick(month: string): string {
  const [year, monthNum] = month.split("-");
  return new Date(Number(year), Number(monthNum) - 1, 1).toLocaleDateString(
    "cs-CZ",
    { month: "short", year: "numeric" },
  );
}

function paidStatusLabel(status: PaidStatus): string {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function parseDateRange(filters: InvoiceFilters): DateRange | undefined {
  const from = filters.paymentDateFrom
    ? new Date(`${filters.paymentDateFrom}T12:00:00`)
    : undefined;
  const to = filters.paymentDateTo
    ? new Date(`${filters.paymentDateTo}T12:00:00`)
    : undefined;
  if (!from && !to) {
    return undefined;
  }
  return { from, to };
}

function dateRangeToFilterStrings(range: DateRange | undefined): {
  paymentDateFrom: string;
  paymentDateTo: string;
} {
  return {
    paymentDateFrom: range?.from ? format(range.from, "yyyy-MM-dd") : "",
    paymentDateTo: range?.to ? format(range.to, "yyyy-MM-dd") : "",
  };
}

function formatDateRangeLabel(filters: InvoiceFilters): string {
  if (filters.paymentDateFrom && filters.paymentDateTo) {
    const from = new Date(`${filters.paymentDateFrom}T12:00:00`);
    const to = new Date(`${filters.paymentDateTo}T12:00:00`);
    return `${format(from, "d. M. yyyy", { locale: cs })} – ${format(to, "d. M. yyyy", { locale: cs })}`;
  }
  if (filters.paymentDateFrom) {
    const from = new Date(`${filters.paymentDateFrom}T12:00:00`);
    return format(from, "d. M. yyyy", { locale: cs });
  }
  return "Payment dates";
}

function distinctCategories(invoices: Invoice[]): string[] {
  return [...new Set(invoices.map((invoice) => invoice.category))].sort(
    (a, b) => a.localeCompare(b),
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
  if (key === "name" || key === "category" || key === "paid_status" || key === "mortgage") {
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

function sortDescription(sort: InvoiceSort): string {
  const label = SORT_LABEL[sort.key];
  if (sort.key === "payment_date") {
    return `Sorted by ${label}, ${sort.direction === "desc" ? "newest first" : "oldest first"}`;
  }
  if (sort.key === "gross" || sort.key === "paid" || sort.key === "remaining") {
    return `Sorted by ${label}, ${sort.direction === "desc" ? "highest first" : "lowest first"}`;
  }
  if (sort.key === "paid_status") {
    return `Sorted by ${label}, ${sort.direction === "asc" ? "unpaid first" : "paid first"}`;
  }
  if (sort.key === "mortgage") {
    return `Sorted by ${label}, ${sort.direction === "asc" ? "no then yes" : "yes then no"}`;
  }
  return `Sorted by ${label}, ${sort.direction === "asc" ? "A to Z" : "Z to A"}`;
}

function toggleGroupValue<T extends string>(current: T, values: T[]): T {
  if (values.length === 0) {
    return current;
  }
  return values[values.length - 1] ?? current;
}

export function InvoiceDashboard() {
  const [filters, setFilters] = React.useState<InvoiceFilters>(EMPTY_FILTERS);
  const [nameDraft, setNameDraft] = React.useState("");
  const [sort, setSort] = React.useState<InvoiceSort>(DEFAULT_SORT);
  const [categoryOptions, setCategoryOptions] = React.useState<string[]>([]);
  const [invoices, setInvoices] = React.useState<Invoice[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [fetchError, setFetchError] = React.useState<string | null>(null);
  const [dataError, setDataError] = React.useState<string | null>(null);

  const queryString = React.useMemo(() => buildSearchParams(filters), [filters]);

  React.useEffect(() => {
    const handle = window.setTimeout(() => {
      setFilters((prev) =>
        prev.name === nameDraft ? prev : { ...prev, name: nameDraft },
      );
    }, NAME_FILTER_DEBOUNCE_MS);
    return () => window.clearTimeout(handle);
  }, [nameDraft]);

  React.useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setFetchError(null);
      setDataError(null);

      const path = queryString ? `/invoices?${queryString}` : "/invoices";

      try {
        const data = await apiGet<unknown>(path);
        if (cancelled) {
          return;
        }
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
        }
      } catch (error) {
        if (cancelled) {
          return;
        }
        if (error instanceof ApiError) {
          setFetchError(`Request failed (${error.status}): ${error.message}`);
        } else {
          setFetchError("Request failed.");
        }
        setInvoices([]);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [queryString]);

  const summary = React.useMemo(
    () => summarizeInvoices(invoices),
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

  const dateRange = parseDateRange(filters);
  const filterActive = hasActiveFilter(filters, nameDraft);

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
        <p className="text-sm text-muted-foreground">
          Filter house-build invoices. Totals and charts use gross amounts from
          the API.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Input
          className="w-full min-w-40 sm:max-w-xs"
          placeholder="Search by name…"
          value={nameDraft}
          onChange={(event) => setNameDraft(event.target.value)}
          aria-label="Filter by invoice name"
        />

        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button variant="outline" className="min-w-32 justify-between">
                Categories
                {filters.selectedCategories.length > 0 ? (
                  <Badge variant="secondary" className="ml-1">
                    {filters.selectedCategories.length}
                  </Badge>
                ) : null}
                <ChevronDownIcon data-icon="inline-end" />
              </Button>
            }
          />
          <DropdownMenuContent className="w-56" align="start">
            <DropdownMenuGroup>
              {categoryOptions.length === 0 ? (
                <DropdownMenuCheckboxItem disabled checked={false}>
                  No categories
                </DropdownMenuCheckboxItem>
              ) : (
                categoryOptions.map((category) => (
                  <DropdownMenuCheckboxItem
                    key={category}
                    checked={filters.selectedCategories.includes(category)}
                    onCheckedChange={(checked) => {
                      setFilters((prev) => ({
                        ...prev,
                        selectedCategories: checked
                          ? [...prev.selectedCategories, category]
                          : prev.selectedCategories.filter(
                              (c) => c !== category,
                            ),
                      }));
                    }}
                  >
                    {category}
                  </DropdownMenuCheckboxItem>
                ))
              )}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>

        <Separator orientation="vertical" className="hidden h-6 sm:block" />

        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">Paid status</span>
          <ToggleGroup
            variant="outline"
            size="sm"
            value={[filters.paidStatus]}
            onValueChange={(values) =>
              setFilters((prev) => ({
                ...prev,
                paidStatus: toggleGroupValue(
                  prev.paidStatus,
                  values as PaidStatusFilter[],
                ),
              }))
            }
            aria-label="Paid status filter"
          >
            <ToggleGroupItem value="all">All</ToggleGroupItem>
            <ToggleGroupItem value="unpaid">Unpaid</ToggleGroupItem>
            <ToggleGroupItem value="partial">Partial</ToggleGroupItem>
            <ToggleGroupItem value="paid">Paid</ToggleGroupItem>
          </ToggleGroup>
        </div>

        <Separator orientation="vertical" className="hidden h-6 sm:block" />

        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">Mortgage</span>
          <ToggleGroup
            variant="outline"
            size="sm"
            value={[filters.mortgage]}
            onValueChange={(values) =>
              setFilters((prev) => ({
                ...prev,
                mortgage: toggleGroupValue(
                  prev.mortgage,
                  values as MortgageFilter[],
                ),
              }))
            }
            aria-label="Mortgage filter"
          >
            <ToggleGroupItem value="all">All</ToggleGroupItem>
            <ToggleGroupItem value="yes">Yes</ToggleGroupItem>
            <ToggleGroupItem value="no">No</ToggleGroupItem>
          </ToggleGroup>
        </div>

        <Separator orientation="vertical" className="hidden h-6 sm:block" />

        <Popover>
          <PopoverTrigger
            render={
              <Button variant="outline" className="min-w-40 justify-start">
                <CalendarIcon data-icon="inline-start" />
                {formatDateRangeLabel(filters)}
              </Button>
            }
          />
          <PopoverContent className="w-auto p-0" align="start">
            <div className="flex flex-col gap-2 p-2">
              <Calendar
                mode="range"
                locale={cs}
                selected={dateRange}
                onSelect={(range) => {
                  const dates = dateRangeToFilterStrings(range);
                  setFilters((prev) => ({ ...prev, ...dates }));
                }}
                numberOfMonths={2}
              />
              <Button
                variant="ghost"
                size="sm"
                className="w-full"
                onClick={() =>
                  setFilters((prev) => ({
                    ...prev,
                    paymentDateFrom: "",
                    paymentDateTo: "",
                  }))
                }
              >
                <FilterXIcon data-icon="inline-start" />
                Clear dates
              </Button>
            </div>
          </PopoverContent>
        </Popover>
      </div>

      {fetchError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not load invoices</AlertTitle>
          <AlertDescription>{fetchError}</AlertDescription>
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
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card>
              <CardHeader>
                <CardTitle>Total gross</CardTitle>
                <CardDescription>
                  {summary.count} invoice{summary.count === 1 ? "" : "s"} in view
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold tabular-nums">
                  {formatCzk(summary.gross)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Paid</CardTitle>
                <CardDescription>Sum of paid amounts</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold tabular-nums">
                  {formatCzk(summary.paid)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Remaining</CardTitle>
                <CardDescription>Gross minus paid per invoice</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold tabular-nums">
                  {formatCzk(summary.remaining)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Mortgage-eligible gross</CardTitle>
                <CardDescription>Invoices marked for mortgage</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold tabular-nums">
                  {formatCzk(summary.mortgageGross)}
                </p>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Gross by category</CardTitle>
                <CardDescription>Filtered invoice totals</CardDescription>
              </CardHeader>
              <CardContent>
                {categoryChartData.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No data to chart.</p>
                ) : (
                  <ChartContainer
                    config={categoryChartConfig}
                    className={categoryVertical ? "w-full" : "aspect-video w-full"}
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
                      <CartesianGrid vertical={!categoryVertical} horizontal />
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
                  <p className="text-sm text-muted-foreground">No dated invoices.</p>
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
                        tickFormatter={(value: number) => chartValueToCzk(value)}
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
                    {summary.undatedCount === 1 ? " has" : "s have"} no payment date.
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
                    : "Invoices you add through the API will appear here."}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>Invoices</CardTitle>
                <CardDescription>{sortDescription(sort)}</CardDescription>
              </CardHeader>
              <CardContent className="px-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <SortableHead
                        label="Name"
                        sortKey="name"
                        sort={sort}
                        onSort={(key) => setSort((current) => nextSort(current, key))}
                      />
                      <SortableHead
                        label="Category"
                        sortKey="category"
                        sort={sort}
                        onSort={(key) => setSort((current) => nextSort(current, key))}
                      />
                      <SortableHead
                        label="Payment date"
                        sortKey="payment_date"
                        sort={sort}
                        onSort={(key) => setSort((current) => nextSort(current, key))}
                      />
                      <SortableHead
                        label="Gross"
                        sortKey="gross"
                        align="right"
                        sort={sort}
                        onSort={(key) => setSort((current) => nextSort(current, key))}
                      />
                      <SortableHead
                        label="Paid"
                        sortKey="paid"
                        align="right"
                        sort={sort}
                        onSort={(key) => setSort((current) => nextSort(current, key))}
                      />
                      <SortableHead
                        label="Remaining"
                        sortKey="remaining"
                        align="right"
                        sort={sort}
                        onSort={(key) => setSort((current) => nextSort(current, key))}
                      />
                      <SortableHead
                        label="Paid status"
                        sortKey="paid_status"
                        sort={sort}
                        onSort={(key) => setSort((current) => nextSort(current, key))}
                      />
                      <SortableHead
                        label="Mortgage"
                        sortKey="mortgage"
                        sort={sort}
                        onSort={(key) => setSort((current) => nextSort(current, key))}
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
                          <TableCell className="font-medium">
                            {invoice.name}
                          </TableCell>
                          <TableCell>{invoice.category}</TableCell>
                          <TableCell>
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
                          <TableCell>
                            <Badge
                              variant={
                                invoice.mortgage_can_cover ? "default" : "secondary"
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
      ) : null}
    </div>
  );
}

function SortableHead({
  label,
  sortKey,
  sort,
  onSort,
  align = "left",
}: {
  label: string;
  sortKey: InvoiceSortKey;
  sort: InvoiceSort;
  onSort: (key: InvoiceSortKey) => void;
  align?: "left" | "right";
}) {
  const active = sort.key === sortKey;
  const Icon = !active
    ? ChevronsUpDownIcon
    : sort.direction === "asc"
      ? ArrowUpIcon
      : ArrowDownIcon;
  const directionLabel = active
    ? sort.direction === "asc"
      ? "ascending"
      : "descending"
    : "not sorted";

  return (
    <TableHead>
      <div className={cn("flex", align === "right" && "justify-end")}>
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Sort by ${label}, ${directionLabel}`}
          onClick={() => onSort(sortKey)}
        >
          {label}
          <Icon data-icon="inline-end" />
        </Button>
      </div>
    </TableHead>
  );
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Card key={index}>
            <CardHeader className="gap-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-3 w-32" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-8 w-28" />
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