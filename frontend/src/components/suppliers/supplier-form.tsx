"use client";

import * as React from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { apiSend, ApiError } from "@/lib/api";
import type {
  NewSupplierBody,
  Supplier,
  SupplierPatch,
} from "@/lib/invoices";

type SupplierFormProps = {
  supplier: Supplier | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: (supplier: Supplier) => void;
};

function emptyDraft() {
  return {
    name: "",
    email: "",
    telephone: "",
    website: "",
    bank_account_number: "",
  };
}

function draftFromSupplier(supplier: Supplier) {
  return {
    name: supplier.name,
    email: supplier.email,
    telephone: supplier.telephone ?? "",
    website: supplier.website ?? "",
    bank_account_number: supplier.bank_account_number,
  };
}

type FieldKey = keyof ReturnType<typeof emptyDraft>;

export function SupplierForm({
  supplier,
  open,
  onOpenChange,
  onSuccess,
}: SupplierFormProps) {
  const isEdit = supplier !== null;
  const [draft, setDraft] = React.useState(emptyDraft);
  const [fieldErrors, setFieldErrors] = React.useState<Partial<
    Record<FieldKey, string>
  >>({});
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);

  React.useEffect(() => {
    if (!open) {
      return;
    }
    setDraft(supplier ? draftFromSupplier(supplier) : emptyDraft());
    setFieldErrors({});
    setSubmitError(null);
  }, [open, supplier]);

  function setField(key: FieldKey, value: string) {
    setDraft((current) => ({ ...current, [key]: value }));
    setFieldErrors((current) => {
      if (current[key] === undefined) {
        return current;
      }
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  function validate(): boolean {
    const errors: Partial<Record<FieldKey, string>> = {};
    const name = draft.name.trim();
    const email = draft.email.trim();
    const bank = draft.bank_account_number.trim();
    const phone = draft.telephone.trim();

    if (name === "") {
      errors.name = "Name is required.";
    } else if (name.length > 200) {
      errors.name = "Name must be at most 200 characters.";
    }
    if (email === "") {
      errors.email = "Email is required.";
    }
    if (phone.length > 50) {
      errors.telephone = "Telephone must be at most 50 characters.";
    }
    if (bank === "") {
      errors.bank_account_number = "Bank account is required.";
    } else if (bank.length > 50) {
      errors.bank_account_number =
        "Bank account must be at most 50 characters.";
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!validate()) {
      return;
    }

    setPending(true);
    setSubmitError(null);

    const telephone =
      draft.telephone.trim() === "" ? null : draft.telephone.trim();
    const website = draft.website.trim() === "" ? null : draft.website.trim();

    try {
      if (isEdit) {
        const body: SupplierPatch = {
          name: draft.name.trim(),
          email: draft.email.trim(),
          telephone,
          website,
          bank_account_number: draft.bank_account_number.trim(),
        };
        const saved = await apiSend<Supplier>(
          "PATCH",
          `/suppliers/${supplier.id}`,
          body,
        );
        onSuccess(saved);
        onOpenChange(false);
      } else {
        const body: NewSupplierBody = {
          name: draft.name.trim(),
          email: draft.email.trim(),
          telephone,
          website,
          bank_account_number: draft.bank_account_number.trim(),
        };
        const saved = await apiSend<Supplier>("POST", "/suppliers", body);
        onSuccess(saved);
        onOpenChange(false);
      }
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
          <SheetTitle>{isEdit ? "Edit supplier" : "New supplier"}</SheetTitle>
          <SheetDescription>
            {isEdit
              ? "Update contact and bank details for this supplier."
              : "Add a supplier you can link to invoices."}
          </SheetDescription>
        </SheetHeader>

        <form
          id="supplier-form"
          className="flex flex-col gap-4 px-4"
          onSubmit={(event) => void handleSubmit(event)}
        >
          {submitError ? (
            <Alert variant="destructive">
              <AlertTitle>Could not save supplier</AlertTitle>
              <AlertDescription>{submitError}</AlertDescription>
            </Alert>
          ) : null}

          <FieldGroup>
            <Field data-invalid={fieldErrors.name !== undefined}>
              <FieldLabel htmlFor="supplier-name">Name</FieldLabel>
              <Input
                id="supplier-name"
                name="name"
                required
                maxLength={200}
                value={draft.name}
                disabled={pending}
                onChange={(event) => setField("name", event.target.value)}
              />
              {fieldErrors.name ? (
                <FieldError>{fieldErrors.name}</FieldError>
              ) : null}
            </Field>

            <Field data-invalid={fieldErrors.email !== undefined}>
              <FieldLabel htmlFor="supplier-email">Email</FieldLabel>
              <Input
                id="supplier-email"
                name="email"
                type="email"
                required
                value={draft.email}
                disabled={pending}
                onChange={(event) => setField("email", event.target.value)}
              />
              {fieldErrors.email ? (
                <FieldError>{fieldErrors.email}</FieldError>
              ) : null}
            </Field>

            <Field data-invalid={fieldErrors.telephone !== undefined}>
              <FieldLabel htmlFor="supplier-telephone">Telephone</FieldLabel>
              <Input
                id="supplier-telephone"
                name="telephone"
                maxLength={50}
                value={draft.telephone}
                disabled={pending}
                onChange={(event) =>
                  setField("telephone", event.target.value)
                }
              />
              {fieldErrors.telephone ? (
                <FieldError>{fieldErrors.telephone}</FieldError>
              ) : null}
            </Field>

            <Field>
              <FieldLabel htmlFor="supplier-website">Website</FieldLabel>
              <Input
                id="supplier-website"
                name="website"
                type="url"
                placeholder="https://example.com"
                value={draft.website}
                disabled={pending}
                onChange={(event) => setField("website", event.target.value)}
              />
              <FieldDescription>
                Optional. Include https:// or http://.
              </FieldDescription>
            </Field>

            <Field
              data-invalid={fieldErrors.bank_account_number !== undefined}
            >
              <FieldLabel htmlFor="supplier-bank">Bank account</FieldLabel>
              <Input
                id="supplier-bank"
                name="bank_account_number"
                required
                maxLength={50}
                value={draft.bank_account_number}
                disabled={pending}
                onChange={(event) =>
                  setField("bank_account_number", event.target.value)
                }
              />
              {fieldErrors.bank_account_number ? (
                <FieldError>{fieldErrors.bank_account_number}</FieldError>
              ) : null}
            </Field>
          </FieldGroup>
        </form>

        <SheetFooter className="flex-row justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="submit" form="supplier-form" disabled={pending}>
            {pending ? "Saving…" : isEdit ? "Save changes" : "Create supplier"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}