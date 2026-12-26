"use client";

import * as React from "react";
import { PencilIcon, PlusIcon, Trash2Icon, TruckIcon } from "lucide-react";

import { SupplierForm } from "@/components/suppliers/supplier-form";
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
import { compareByLocale } from "@/lib/locale";
import type { Supplier } from "@/lib/invoices";

function sortSuppliers(rows: Supplier[]): Supplier[] {
  return [...rows].sort((a, b) => compareByLocale(a.name, b.name));
}

function tryWebsiteHost(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

function SuppliersTableSkeleton() {
  return (
    <Card>
      <CardHeader>
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-4 w-48" />
      </CardHeader>
      <CardContent className="space-y-3">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-9 w-full" />
        ))}
      </CardContent>
    </Card>
  );
}

export function SuppliersPage() {
  const [suppliers, setSuppliers] = React.useState<Supplier[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [fetchError, setFetchError] = React.useState<string | null>(null);
  const [deleteError, setDeleteError] = React.useState<string | null>(null);

  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [editingSupplier, setEditingSupplier] = React.useState<Supplier | null>(
    null,
  );

  const [deleteTarget, setDeleteTarget] = React.useState<Supplier | null>(null);
  const [deletePending, setDeletePending] = React.useState(false);
  const { exitThenRemove, isExiting } = useRowExit();

  const loadSuppliers = React.useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const data = await apiGet<Supplier[]>("/suppliers");
      setSuppliers(sortSuppliers(data));
    } catch (error) {
      setFetchError(formatApiError(error));
      setSuppliers([]);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadSuppliers();
  }, [loadSuppliers]);

  function openCreate() {
    setEditingSupplier(null);
    setSheetOpen(true);
  }

  function openEdit(supplier: Supplier) {
    setEditingSupplier(supplier);
    setSheetOpen(true);
  }

  function handleSaved(saved: Supplier) {
    setSuppliers((current) => {
      const without = current.filter((row) => row.id !== saved.id);
      return sortSuppliers([...without, saved]);
    });
  }

  async function confirmDelete() {
    if (deleteTarget === null) {
      return;
    }
    setDeletePending(true);
    setDeleteError(null);
    try {
      const deletedId = deleteTarget.id;
      await apiDelete(`/suppliers/${deletedId}`);
      setDeleteTarget(null);
      await exitThenRemove(deletedId, () => {
        setSuppliers((current) =>
          current.filter((row) => row.id !== deletedId),
        );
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
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Suppliers</h1>
          {loading ? (
            <Skeleton className="h-4 w-40 max-w-full" />
          ) : fetchError !== null ? (
            <p className="text-sm text-muted-foreground">
              Suppliers directory.
            </p>
          ) : suppliers.length === 0 ? (
            <p className="text-sm text-muted-foreground">No suppliers yet.</p>
          ) : (
            <p className="text-sm text-muted-foreground">
              {suppliers.length} supplier{suppliers.length === 1 ? "" : "s"} in
              the directory.
            </p>
          )}
        </div>
        <Button type="button" className="shrink-0" onClick={openCreate}>
          <PlusIcon />
          New supplier
        </Button>
      </div>

      {fetchError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not load suppliers</AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-2">
            <span>{fetchError}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                void loadSuppliers();
              }}
            >
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {deleteError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not delete supplier</AlertTitle>
          <AlertDescription>
            {deleteError} Clear this supplier on linked invoices first, then try
            again.
          </AlertDescription>
        </Alert>
      ) : null}

      {loading ? (
        <SuppliersTableSkeleton />
      ) : !fetchError ? (
        suppliers.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <TruckIcon />
              </EmptyMedia>
              <EmptyTitle>No suppliers yet</EmptyTitle>
              <EmptyDescription>
                Add a supplier to link from invoice headers. Deletion is blocked
                while an invoice still references a supplier.
              </EmptyDescription>
            </EmptyHeader>
            <Button type="button" variant="outline" onClick={openCreate}>
              <PlusIcon />
              New supplier
            </Button>
          </Empty>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>All suppliers</CardTitle>
              <CardDescription>
                {suppliers.length} supplier
                {suppliers.length === 1 ? "" : "s"}, sorted by name
              </CardDescription>
            </CardHeader>
            <CardContent className="px-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Telephone</TableHead>
                    <TableHead>Website</TableHead>
                    <TableHead>Bank account</TableHead>
                    <TableHead className="w-[140px] text-right">
                      Actions
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {suppliers.map((supplier) => (
                    <TableRow
                      key={supplier.id}
                      className={
                        isExiting(supplier.id) ? "row-exit" : undefined
                      }
                    >
                      <TableCell className="font-medium">
                        {supplier.name}
                      </TableCell>
                      <TableCell>{supplier.email}</TableCell>
                      <TableCell>
                        {supplier.telephone ?? (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {supplier.website ? (
                          <a
                            href={supplier.website}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-primary underline-offset-4 hover:underline"
                          >
                            {tryWebsiteHost(supplier.website)}
                          </a>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="font-mono text-sm">
                        {supplier.bank_account_number}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Edit ${supplier.name}`}
                            onClick={() => openEdit(supplier)}
                          >
                            <PencilIcon />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Delete ${supplier.name}`}
                            onClick={() => setDeleteTarget(supplier)}
                          >
                            <Trash2Icon />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )
      ) : null}

      <SupplierForm
        supplier={editingSupplier}
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        onSuccess={handleSaved}
      />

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
            <AlertDialogTitle>Delete supplier?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget
                ? `Remove ${deleteTarget.name}. This cannot be undone.`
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
