"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Trash2Icon } from "lucide-react";

import { InvoiceHeaderForm } from "@/components/invoices/invoice-header-form";
import { InvoiceLinesEditor } from "@/components/invoices/invoice-lines-editor";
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
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ApiError,
  apiDelete,
  apiGet,
  apiSend,
  formatApiError,
} from "@/lib/api";
import { compareByLocale } from "@/lib/locale";
import type {
  Invoice,
  InvoicePatch,
  NewInvoiceBody,
  Supplier,
} from "@/lib/invoices";

function distinctCategories(invoices: Invoice[]): string[] {
  return [...new Set(invoices.map((row) => row.category))].sort((a, b) =>
    compareByLocale(a, b),
  );
}

function parseInvoiceId(raw: string): number | null {
  if (!/^\d+$/.test(raw)) {
    return null;
  }
  const value = Number(raw);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

function headerFormKey(invoice: Invoice): string {
  return [
    invoice.id,
    invoice.name,
    invoice.category,
    invoice.note ?? "",
    invoice.price_without_vat,
    invoice.price_with_vat,
    invoice.vat_rate_percent,
    invoice.paid_amount,
    invoice.mortgage_can_cover,
    invoice.payment_date ?? "",
    invoice.supplier?.id ?? "none",
    invoice.paid_status,
    invoice.lines.length,
    invoice.lines.map((line) => line.id).join(","),
  ].join("|");
}

export type InvoiceDetailProps = {
  invoiceId: string;
};

export function InvoiceDetail({ invoiceId }: InvoiceDetailProps) {
  const router = useRouter();
  const numericId = parseInvoiceId(invoiceId);

  const [invoice, setInvoice] = React.useState<Invoice | null>(null);
  const [suppliers, setSuppliers] = React.useState<Supplier[]>([]);
  const [categoryOptions, setCategoryOptions] = React.useState<string[]>([]);
  const [loading, setLoading] = React.useState(numericId !== null);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [notFound, setNotFound] = React.useState(false);

  const [headerError, setHeaderError] = React.useState<string | null>(null);
  const [headerPending, setHeaderPending] = React.useState(false);

  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deletePending, setDeletePending] = React.useState(false);
  const [deleteError, setDeleteError] = React.useState<string | null>(null);

  const loadInvoice = React.useCallback(async () => {
    if (numericId === null) {
      return;
    }

    setLoading(true);
    setLoadError(null);
    setNotFound(false);

    try {
      const [invoiceData, supplierData, allInvoices] = await Promise.all([
        apiGet<Invoice>(`/invoices/${numericId}`),
        apiGet<Supplier[]>("/suppliers"),
        apiGet<Invoice[]>("/invoices"),
      ]);
      setInvoice(invoiceData);
      setSuppliers(supplierData);
      setCategoryOptions(distinctCategories(allInvoices));
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        setNotFound(true);
        setInvoice(null);
      } else {
        setLoadError(formatApiError(error));
      }
    } finally {
      setLoading(false);
    }
  }, [numericId]);

  React.useEffect(() => {
    void loadInvoice();
  }, [loadInvoice]);

  async function handleHeaderSubmit(body: NewInvoiceBody | InvoicePatch) {
    if (numericId === null) {
      return;
    }
    setHeaderError(null);
    setHeaderPending(true);
    try {
      const saved = await apiSend<Invoice>(
        "PATCH",
        `/invoices/${numericId}`,
        body,
      );
      setInvoice(saved);
      router.push("/invoices");
    } catch (error) {
      if (error instanceof ApiError) {
        setHeaderError(error.message);
      } else {
        setHeaderError("Request failed.");
      }
    } finally {
      setHeaderPending(false);
    }
  }

  async function confirmDeleteInvoice() {
    if (numericId === null) {
      return;
    }
    setDeletePending(true);
    setDeleteError(null);
    try {
      await apiDelete(`/invoices/${numericId}`);
      router.push("/invoices");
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

  if (numericId === null) {
    return (
      <div className="flex flex-col gap-6 p-4 md:p-6">
        <Alert variant="destructive">
          <AlertTitle>Invalid invoice link</AlertTitle>
          <AlertDescription>
            The URL does not contain a valid invoice id.
          </AlertDescription>
        </Alert>
        <p className="text-sm">
          <Link
            href="/invoices"
            className="text-primary underline underline-offset-4"
          >
            Back to invoices
          </Link>
        </p>
      </div>
    );
  }

  const supplierLabel =
    invoice?.supplier?.name ?? (loading ? null : "No supplier");

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">
            {loading ? (
              <Skeleton className="inline-block h-8 w-48" />
            ) : invoice ? (
              invoice.name
            ) : notFound ? (
              "Invoice not found"
            ) : (
              "Invoice"
            )}
          </h1>
          <p className="text-sm text-muted-foreground">
            {loading ? (
              <Skeleton className="h-4 w-64" />
            ) : invoice ? (
              <>
                {invoice.category}
                {" · "}
                {supplierLabel}
              </>
            ) : notFound ? (
              "This invoice may have been deleted."
            ) : null}
          </p>
          <p className="text-sm">
            <Link
              href="/invoices"
              className="text-primary underline underline-offset-4"
            >
              Back to invoices
            </Link>
          </p>
        </div>
        {invoice ? (
          <Button
            type="button"
            variant="destructive"
            className="shrink-0"
            onClick={() => {
              setDeleteError(null);
              setDeleteOpen(true);
            }}
          >
            <Trash2Icon />
            Delete invoice
          </Button>
        ) : null}
      </div>

      {loadError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not load invoice</AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-2">
            <span>{loadError}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                void loadInvoice();
              }}
            >
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {notFound ? (
        <Alert variant="destructive">
          <AlertTitle>Invoice not found</AlertTitle>
          <AlertDescription>
            No invoice exists with id {numericId}.
          </AlertDescription>
        </Alert>
      ) : null}

      {deleteError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not delete invoice</AlertTitle>
          <AlertDescription>{deleteError}</AlertDescription>
        </Alert>
      ) : null}

      {headerError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not save header</AlertTitle>
          <AlertDescription>{headerError}</AlertDescription>
        </Alert>
      ) : null}

      {loading ? (
        <div className="w-full max-w-3xl">
          <DetailSkeleton />
        </div>
      ) : invoice ? (
        <div className="flex w-full max-w-3xl flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Invoice header</CardTitle>
            </CardHeader>
            <CardContent>
              <InvoiceHeaderForm
                key={headerFormKey(invoice)}
                mode="edit"
                initial={invoice}
                suppliers={suppliers}
                categoryOptions={categoryOptions}
                netEditable={invoice.lines.length === 0}
                pending={headerPending}
                onSubmit={handleHeaderSubmit}
              />
            </CardContent>
          </Card>

          <InvoiceLinesEditor invoice={invoice} onInvoiceUpdated={setInvoice} />
        </div>
      ) : null}

      <AlertDialog
        open={deleteOpen}
        onOpenChange={(open) => {
          if (!open && !deletePending) {
            setDeleteOpen(false);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete invoice?</AlertDialogTitle>
            <AlertDialogDescription>
              {invoice
                ? `Remove “${invoice.name}” and all of its lines. This cannot be undone.`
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
                void confirmDeleteInvoice();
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

function DetailSkeleton() {
  return (
    <>
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-4 w-64" />
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-24 w-full" />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-28" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-32 w-full" />
        </CardContent>
      </Card>
    </>
  );
}
