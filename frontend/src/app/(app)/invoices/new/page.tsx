"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { InvoiceHeaderForm } from "@/components/invoices/invoice-header-form";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError, apiGet, apiSend, formatApiError } from "@/lib/api";
import { compareByLocale } from "@/lib/locale";
import type {
  Invoice,
  InvoicePatch,
  NewInvoiceBody,
  Supplier,
} from "@/lib/invoices";

function distinctCategories(invoices: Invoice[]): string[] {
  return [...new Set(invoices.map((invoice) => invoice.category))].sort(
    (a, b) => compareByLocale(a, b),
  );
}

export default function NewInvoicePage() {
  const router = useRouter();
  const [suppliers, setSuppliers] = React.useState<Supplier[]>([]);
  const [categoryOptions, setCategoryOptions] = React.useState<string[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);

  const loadFormData = React.useCallback(async () => {
    setLoading(true);
    setLoadError(null);

    try {
      const [supplierData, invoiceData] = await Promise.all([
        apiGet<Supplier[]>("/suppliers"),
        apiGet<Invoice[]>("/invoices"),
      ]);
      setSuppliers(supplierData);
      setCategoryOptions(distinctCategories(invoiceData));
    } catch (error) {
      setLoadError(formatApiError(error));
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadFormData();
  }, [loadFormData]);

  async function handleSubmit(body: NewInvoiceBody | InvoicePatch) {
    setSubmitError(null);
    setPending(true);
    try {
      const saved = await apiSend<Invoice>("POST", "/invoices", body);
      router.push(`/invoices/${saved.id}`);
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
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">New invoice</h1>
        <p className="text-sm text-muted-foreground">
          Save the invoice header first. You can add line items on the next
          screen.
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

      {loadError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not load form data</AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-2">
            <span>{loadError}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                void loadFormData();
              }}
            >
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {submitError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not create invoice</AlertTitle>
          <AlertDescription>{submitError}</AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Invoice header</CardTitle>
          <CardDescription>
            Required fields must be filled before you can save.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <MotionFreeSkeleton />
          ) : loadError ? null : (
            <InvoiceHeaderForm
              mode="create"
              initial={null}
              suppliers={suppliers}
              categoryOptions={categoryOptions}
              netEditable={true}
              pending={pending}
              onSubmit={handleSubmit}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function MotionFreeSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-8 w-full" />
      <Skeleton className="h-8 w-full" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-8 w-48" />
    </div>
  );
}
