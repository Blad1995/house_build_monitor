"use client";

import * as React from "react";
import Link from "next/link";
import {
  ExternalLinkIcon,
  FileTextIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react";

import { InvoiceFilterBar } from "@/components/invoices/invoice-filter-bar";
import { SortableHead } from "@/components/invoices/sortable-head";
import { useInvoiceListFilters } from "@/components/invoices/use-invoice-list-filters";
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
import { useRowExit } from "@/hooks/use-row-exit";
import { apiDelete, apiGet, ApiError, formatApiError } from "@/lib/api";
import { formatPaymentDate, paidStatusLabel } from "@/lib/invoice-display";
import {
  summarizeInvoices,
  sortInvoices,
  type InvoiceSort,
  type InvoiceSortKey,
} from "@/lib/invoice-view";
import { type Invoice, isInvoiceList } from "@/lib/invoices";
import { compareByLocale } from "@/lib/locale";
import { formatCzk, subtractAmounts } from "@/lib/money";
import { cn } from "@/lib/utils";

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

/** Category and mortgage stay off the 1280px table so Supplier and Actions remain visible. */
const COL_WIDE_ONLY = "hidden 2xl:table-cell";

const COL_STICKY_ACTIONS =
  "sticky right-0 z-10 bg-card text-right shadow-[-8px_0_12px_-10px_color-mix(in_oklab,var(--foreground)_18%,transparent)]";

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

function ListTableSkeleton() {
  return (
    <Card>
      <CardHeader>
        <Skeleton className="h-5 w-24" />
        <Skeleton className="h-4 w-48" />
      </CardHeader>
      <CardContent className="space-y-3 px-4">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-9 w-full" />
        ))}
      </CardContent>
    </Card>
  );
}

export function InvoiceList() {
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
  const [deleteError, setDeleteError] = React.useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<Invoice | null>(null);
  const [deletePending, setDeletePending] = React.useState(false);
  const { exitThenRemove, isExiting } = useRowExit();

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

  const sortedInvoices = React.useMemo(
    () => sortInvoices(invoices, sort),
    [invoices, sort],
  );
  const summary = React.useMemo(() => summarizeInvoices(invoices), [invoices]);
  const unpaidCount = React.useMemo(
    () => invoices.filter((invoice) => invoice.paid_status !== "paid").length,
    [invoices],
  );

  async function confirmDelete() {
    if (deleteTarget === null) {
      return;
    }
    const id = deleteTarget.id;
    setDeletePending(true);
    setDeleteError(null);
    try {
      await apiDelete(`/invoices/${id}`);
      setDeleteTarget(null);
      await exitThenRemove(id, () => {
        setInvoices((current) => {
          const next = current.filter((invoice) => invoice.id !== id);
          if (queryString === "") {
            setCategoryOptions(distinctCategories(next));
          }
          return next;
        });
      });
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
    <div className="flex min-w-0 flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Invoices</h1>
          {loading ? (
            <Skeleton className="h-4 w-64 max-w-full" />
          ) : fetchError !== null || dataError !== null ? (
            <p className="text-sm text-muted-foreground">Invoice list.</p>
          ) : invoices.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {filterActive
                ? "No invoices match the current filters."
                : "No invoices yet."}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              {filterActive
                ? `${summary.count} match filters`
                : `${summary.count} invoice${summary.count === 1 ? "" : "s"}`}
              {unpaidCount > 0
                ? ` · ${formatCzk(summary.remaining)} unpaid remaining`
                : " · all paid"}
              .
            </p>
          )}
        </div>
        <Button
          className="shrink-0"
          nativeButton={false}
          render={<Link href="/invoices/new" />}
        >
          <PlusIcon />
          New invoice
        </Button>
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

      {deleteError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not delete invoice</AlertTitle>
          <AlertDescription>{deleteError}</AlertDescription>
        </Alert>
      ) : null}

      {loading ? (
        <ListTableSkeleton />
      ) : !fetchError && !dataError ? (
        invoices.length === 0 ? (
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
              <CardTitle>All invoices</CardTitle>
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
                    <TableHead className="max-w-[9rem]">Supplier</TableHead>
                    <TableHead className={cn(COL_STICKY_ACTIONS, "w-[5.5rem]")}>
                      Actions
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sortedInvoices.map((invoice) => {
                    const remaining = subtractAmounts(
                      invoice.price_with_vat,
                      invoice.paid_amount,
                    );
                    return (
                      <TableRow
                        key={invoice.id}
                        className={
                          isExiting(invoice.id) ? "row-exit" : undefined
                        }
                      >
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
                        <TableCell className="max-w-[9rem] truncate">
                          {invoice.supplier?.name ?? (
                            <span className="text-muted-foreground">
                              No supplier
                            </span>
                          )}
                        </TableCell>
                        <TableCell
                          className={cn(COL_STICKY_ACTIONS, "text-right")}
                        >
                          <div className="flex justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Open ${invoice.name}`}
                              nativeButton={false}
                              render={<Link href={`/invoices/${invoice.id}`} />}
                            >
                              <ExternalLinkIcon />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Delete ${invoice.name}`}
                              onClick={() => setDeleteTarget(invoice)}
                            >
                              <Trash2Icon />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )
      ) : null}

      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open && !deletePending) {
            setDeleteTarget(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete invoice?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget
                ? `Remove “${deleteTarget.name}” and all of its lines. This cannot be undone.`
                : ""}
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
