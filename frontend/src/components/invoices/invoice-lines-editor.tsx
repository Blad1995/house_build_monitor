"use client";

import * as React from "react";
import { PencilIcon, Trash2Icon } from "lucide-react";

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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ApiError, apiDelete, apiSend } from "@/lib/api";
import type {
  Invoice,
  InvoiceLine,
  InvoiceLinePatch,
  NewInvoiceLineBody,
} from "@/lib/invoices";
import { formatCzk } from "@/lib/money";

const MONEY_PATTERN = /^\d+(\.\d{1,2})?$/;

type InvoiceLinesEditorProps = {
  invoice: Invoice;
  onInvoiceUpdated: (invoice: Invoice) => void;
};

type AddFieldErrors = Partial<Record<"label" | "net", string>>;

export function InvoiceLinesEditor({
  invoice,
  onInvoiceUpdated,
}: InvoiceLinesEditorProps) {
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [editingLineId, setEditingLineId] = React.useState<number | null>(null);
  const [editLabel, setEditLabel] = React.useState("");
  const [editNet, setEditNet] = React.useState("");
  const [editErrors, setEditErrors] = React.useState<AddFieldErrors>({});
  const [linePendingId, setLinePendingId] = React.useState<number | null>(null);

  const [addLabel, setAddLabel] = React.useState("");
  const [addNet, setAddNet] = React.useState("");
  const [addErrors, setAddErrors] = React.useState<AddFieldErrors>({});
  const [addPending, setAddPending] = React.useState(false);

  const [deleteTarget, setDeleteTarget] = React.useState<InvoiceLine | null>(
    null,
  );
  const [deletePending, setDeletePending] = React.useState(false);

  const linesBusy = linePendingId !== null || addPending || deletePending;

  function startEdit(line: InvoiceLine) {
    setActionError(null);
    setEditingLineId(line.id);
    setEditLabel(line.label);
    setEditNet(line.price_without_vat);
    setEditErrors({});
  }

  function cancelEdit() {
    setEditingLineId(null);
    setEditLabel("");
    setEditNet("");
    setEditErrors({});
  }

  function validateLineFields(label: string, net: string): AddFieldErrors {
    const errors: AddFieldErrors = {};
    if (label.trim() === "") {
      errors.label = "Label is required.";
    }
    const trimmedNet = net.trim();
    if (trimmedNet === "") {
      errors.net = "Net amount is required.";
    } else if (!MONEY_PATTERN.test(trimmedNet)) {
      errors.net = "Enter a valid amount (e.g. 100 or 100.50).";
    }
    return errors;
  }

  async function saveEdit(line: InvoiceLine) {
    const nextErrors = validateLineFields(editLabel, editNet);
    if (Object.keys(nextErrors).length > 0) {
      setEditErrors(nextErrors);
      return;
    }
    setEditErrors({});

    const trimmedLabel = editLabel.trim();
    const trimmedNet = editNet.trim();
    const patch: InvoiceLinePatch = {};
    if (trimmedLabel !== line.label) {
      patch.label = trimmedLabel;
    }
    if (trimmedNet !== line.price_without_vat) {
      patch.price_without_vat = trimmedNet;
    }
    if (Object.keys(patch).length === 0) {
      cancelEdit();
      return;
    }

    setActionError(null);
    setLinePendingId(line.id);
    try {
      const updated = await apiSend<Invoice>(
        "PATCH",
        `/lines/${line.id}`,
        patch,
      );
      onInvoiceUpdated(updated);
      cancelEdit();
    } catch (error) {
      if (error instanceof ApiError) {
        setActionError(error.message);
      } else {
        setActionError("Request failed.");
      }
    } finally {
      setLinePendingId(null);
    }
  }

  async function submitAdd(event: React.FormEvent) {
    event.preventDefault();
    const nextErrors = validateLineFields(addLabel, addNet);
    if (Object.keys(nextErrors).length > 0) {
      setAddErrors(nextErrors);
      return;
    }
    setAddErrors({});
    setActionError(null);
    setAddPending(true);

    const body: NewInvoiceLineBody = {
      label: addLabel.trim(),
      price_without_vat: addNet.trim(),
    };

    try {
      const updated = await apiSend<Invoice>(
        "POST",
        `/invoices/${invoice.id}/lines`,
        body,
      );
      onInvoiceUpdated(updated);
      setAddLabel("");
      setAddNet("");
    } catch (error) {
      if (error instanceof ApiError) {
        setActionError(error.message);
      } else {
        setActionError("Request failed.");
      }
    } finally {
      setAddPending(false);
    }
  }

  async function confirmDelete() {
    if (deleteTarget === null) {
      return;
    }
    setDeletePending(true);
    setActionError(null);
    try {
      const updated = await apiDelete<Invoice>(`/lines/${deleteTarget.id}`);
      if (updated !== undefined) {
        onInvoiceUpdated(updated);
      }
      setDeleteTarget(null);
      if (editingLineId === deleteTarget.id) {
        cancelEdit();
      }
    } catch (error) {
      if (error instanceof ApiError) {
        setActionError(error.message);
      } else {
        setActionError("Request failed.");
      }
      setDeleteTarget(null);
    } finally {
      setDeletePending(false);
    }
  }

  return (
    <>
      {actionError ? (
        <Alert variant="destructive">
          <AlertTitle>Line update failed</AlertTitle>
          <AlertDescription>{actionError}</AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Line items</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Label</TableHead>
                <TableHead>Net</TableHead>
                <TableHead className="w-[140px] text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invoice.lines.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={3}
                    className="text-center text-muted-foreground"
                  >
                    No lines yet. Add one below.
                  </TableCell>
                </TableRow>
              ) : (
                invoice.lines.map((line) => {
                  const isEditing = editingLineId === line.id;
                  const rowPending = linePendingId === line.id;

                  if (isEditing) {
                    return (
                      <TableRow key={line.id}>
                        <TableCell>
                          <Input
                            value={editLabel}
                            onChange={(event) =>
                              setEditLabel(event.target.value)
                            }
                            disabled={rowPending}
                            aria-invalid={editErrors.label ? true : undefined}
                          />
                          {editErrors.label ? (
                            <p className="mt-1 text-xs text-destructive">
                              {editErrors.label}
                            </p>
                          ) : null}
                        </TableCell>
                        <TableCell>
                          <Input
                            inputMode="decimal"
                            value={editNet}
                            onChange={(event) => setEditNet(event.target.value)}
                            disabled={rowPending}
                            aria-invalid={editErrors.net ? true : undefined}
                          />
                          {editErrors.net ? (
                            <p className="mt-1 text-xs text-destructive">
                              {editErrors.net}
                            </p>
                          ) : null}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button
                              type="button"
                              size="sm"
                              disabled={rowPending}
                              onClick={() => void saveEdit(line)}
                            >
                              {rowPending ? "Saving…" : "Save"}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={rowPending}
                              onClick={cancelEdit}
                            >
                              Cancel
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  }

                  return (
                    <TableRow key={line.id}>
                      <TableCell className="font-medium">
                        {line.label}
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {formatCzk(line.price_without_vat)}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Edit ${line.label}`}
                            disabled={linesBusy}
                            onClick={() => startEdit(line)}
                          >
                            <PencilIcon />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Delete ${line.label}`}
                            disabled={linesBusy}
                            onClick={() => setDeleteTarget(line)}
                          >
                            <Trash2Icon />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>

          <form
            onSubmit={(event) => void submitAdd(event)}
            className="border-t pt-4"
          >
            <p className="mb-3 text-sm font-medium">Add line</p>
            <FieldGroup className="max-w-xl">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field data-invalid={addErrors.label ? true : undefined}>
                  <FieldLabel htmlFor="new-line-label">Label</FieldLabel>
                  <Input
                    id="new-line-label"
                    value={addLabel}
                    onChange={(event) => setAddLabel(event.target.value)}
                    disabled={addPending}
                    aria-invalid={addErrors.label ? true : undefined}
                  />
                  <FieldError>{addErrors.label}</FieldError>
                </Field>
                <Field data-invalid={addErrors.net ? true : undefined}>
                  <FieldLabel htmlFor="new-line-net">
                    Net (without VAT)
                  </FieldLabel>
                  <Input
                    id="new-line-net"
                    inputMode="decimal"
                    value={addNet}
                    onChange={(event) => setAddNet(event.target.value)}
                    disabled={addPending}
                    aria-invalid={addErrors.net ? true : undefined}
                  />
                  <FieldError>{addErrors.net}</FieldError>
                </Field>
              </div>
              <Button type="submit" size="sm" disabled={addPending}>
                {addPending ? "Adding…" : "Add line"}
              </Button>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>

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
            <AlertDialogTitle>Delete line?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget
                ? `Remove “${deleteTarget.label}”. Invoice totals update from the API response.`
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
    </>
  );
}
