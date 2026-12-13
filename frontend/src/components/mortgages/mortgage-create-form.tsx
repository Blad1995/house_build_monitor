"use client";

import * as React from "react";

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
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group";
import { Textarea } from "@/components/ui/textarea";
import {
  buildNewMortgageBody,
  emptyMortgageDraft,
  validateMortgageDraft,
  type MortgageFormDraft,
  type MortgageFormField,
} from "@/lib/mortgages";

type MortgageCreateFormProps = {
  pending: boolean;
  onSubmit: (draft: MortgageFormDraft) => void;
};

export function MortgageCreateForm({
  pending,
  onSubmit,
}: MortgageCreateFormProps) {
  const [draft, setDraft] =
    React.useState<MortgageFormDraft>(emptyMortgageDraft);
  const [fieldErrors, setFieldErrors] = React.useState<
    Partial<Record<MortgageFormField, string>>
  >({});

  function updateField<K extends MortgageFormField>(
    field: K,
    value: MortgageFormDraft[K],
  ) {
    setDraft((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => {
      if (current[field] === undefined) {
        return current;
      }
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errors = validateMortgageDraft(draft);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});
    onSubmit(draft);
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      <FieldGroup>
        <Field data-invalid={fieldErrors.name !== undefined}>
          <FieldLabel htmlFor="mortgage-name">Name</FieldLabel>
          <Input
            id="mortgage-name"
            value={draft.name}
            onChange={(event) => updateField("name", event.target.value)}
            maxLength={200}
            disabled={pending}
            autoComplete="off"
          />
          <FieldError>{fieldErrors.name}</FieldError>
        </Field>

        <Field data-invalid={fieldErrors.lender !== undefined}>
          <FieldLabel htmlFor="mortgage-lender">Lender</FieldLabel>
          <Input
            id="mortgage-lender"
            value={draft.lender}
            onChange={(event) => updateField("lender", event.target.value)}
            maxLength={200}
            disabled={pending}
            autoComplete="off"
          />
          <FieldError>{fieldErrors.lender}</FieldError>
        </Field>

        <Field data-invalid={fieldErrors.contract_principal !== undefined}>
          <FieldLabel htmlFor="mortgage-principal">
            Contract principal
          </FieldLabel>
          <InputGroup>
            <InputGroupInput
              id="mortgage-principal"
              inputMode="decimal"
              value={draft.contract_principal}
              onChange={(event) =>
                updateField("contract_principal", event.target.value)
              }
              disabled={pending}
            />
            <InputGroupAddon align="inline-end">
              <InputGroupText>CZK</InputGroupText>
            </InputGroupAddon>
          </InputGroup>
          <FieldDescription>
            Full loan amount before drawdowns.
          </FieldDescription>
          <FieldError>{fieldErrors.contract_principal}</FieldError>
        </Field>

        <Field data-invalid={fieldErrors.annual_interest_percent !== undefined}>
          <FieldLabel htmlFor="mortgage-rate">Annual interest (%)</FieldLabel>
          <Input
            id="mortgage-rate"
            inputMode="decimal"
            value={draft.annual_interest_percent}
            onChange={(event) =>
              updateField("annual_interest_percent", event.target.value)
            }
            disabled={pending}
          />
          <FieldError>{fieldErrors.annual_interest_percent}</FieldError>
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field data-invalid={fieldErrors.start_date !== undefined}>
            <FieldLabel htmlFor="mortgage-start">Start date</FieldLabel>
            <Input
              id="mortgage-start"
              type="date"
              value={draft.start_date}
              onChange={(event) =>
                updateField("start_date", event.target.value)
              }
              disabled={pending}
            />
            <FieldDescription>First schedule due date.</FieldDescription>
            <FieldError>{fieldErrors.start_date}</FieldError>
          </Field>

          <Field data-invalid={fieldErrors.repayment_start_date !== undefined}>
            <FieldLabel htmlFor="mortgage-repayment">
              Repayment start
            </FieldLabel>
            <Input
              id="mortgage-repayment"
              type="date"
              value={draft.repayment_start_date}
              onChange={(event) =>
                updateField("repayment_start_date", event.target.value)
              }
              disabled={pending}
            />
            <FieldDescription>First annuity month.</FieldDescription>
            <FieldError>{fieldErrors.repayment_start_date}</FieldError>
          </Field>
        </div>

        <Field data-invalid={fieldErrors.term_months !== undefined}>
          <FieldLabel htmlFor="mortgage-term">Annuity term (months)</FieldLabel>
          <Input
            id="mortgage-term"
            inputMode="numeric"
            value={draft.term_months}
            onChange={(event) => updateField("term_months", event.target.value)}
            disabled={pending}
          />
          <FieldDescription>
            Count of annuity months after repayment start.
          </FieldDescription>
          <FieldError>{fieldErrors.term_months}</FieldError>
        </Field>

        <Field data-invalid={fieldErrors.note !== undefined}>
          <FieldLabel htmlFor="mortgage-note">Note</FieldLabel>
          <Textarea
            id="mortgage-note"
            value={draft.note}
            onChange={(event) => updateField("note", event.target.value)}
            rows={3}
            maxLength={2000}
            disabled={pending}
          />
          <FieldError>{fieldErrors.note}</FieldError>
        </Field>
      </FieldGroup>

      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Create mortgage"}
        </Button>
      </div>
    </form>
  );
}
