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
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { apiSend, ApiError } from "@/lib/api";
import {
  buildEquipmentPatch,
  buildNewEquipmentBody,
  emptyEquipmentDraft,
  equipmentDraftFromItem,
  EQUIPMENT_STATUSES,
  ROOMS,
  STATUS_LABELS,
  validateEquipmentDraft,
  type EquipmentFormDraft,
  type EquipmentFormField,
  type EquipmentItem,
  type Room,
} from "@/lib/equipment";

type EquipmentFormProps = {
  item: EquipmentItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  itemTypeOptions: string[];
  onSuccess: (item: EquipmentItem) => void;
};

const statusSelectItems = Object.fromEntries(
  EQUIPMENT_STATUSES.map((status) => [status, STATUS_LABELS[status]]),
) as Record<(typeof EQUIPMENT_STATUSES)[number], string>;

const roomSelectItems = Object.fromEntries(
  ROOMS.map((room) => [room, room]),
) as Record<Room, string>;

export function EquipmentForm({
  item,
  open,
  onOpenChange,
  itemTypeOptions,
  onSuccess,
}: EquipmentFormProps) {
  const isEdit = item !== null;
  const [draft, setDraft] = React.useState<EquipmentFormDraft>(emptyEquipmentDraft);
  const [fieldErrors, setFieldErrors] = React.useState<
    Partial<Record<EquipmentFormField, string>>
  >({});
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);

  React.useEffect(() => {
    if (!open) {
      return;
    }
    setDraft(item ? equipmentDraftFromItem(item) : emptyEquipmentDraft());
    setFieldErrors({});
    setSubmitError(null);
  }, [open, item]);

  const patch = React.useMemo(() => {
    if (item === null) {
      return null;
    }
    return buildEquipmentPatch(item, draft);
  }, [item, draft]);

  const patchEmpty = isEdit && patch !== null && Object.keys(patch).length === 0;

  function setField(key: EquipmentFormField, value: string) {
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

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const errors = validateEquipmentDraft(draft);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    if (isEdit) {
      if (patch === null || Object.keys(patch).length === 0) {
        return;
      }
    }

    setPending(true);
    setSubmitError(null);

    try {
      if (isEdit && item !== null) {
        const saved = await apiSend<EquipmentItem>(
          "PATCH",
          `/equipment/${item.id}`,
          patch,
        );
        onSuccess(saved);
        onOpenChange(false);
      } else {
        const body = buildNewEquipmentBody(draft);
        const saved = await apiSend<EquipmentItem>("POST", "/equipment", body);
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
          <SheetTitle>{isEdit ? "Edit item" : "New item"}</SheetTitle>
          <SheetDescription>
            {isEdit
              ? `Update details for equipment in ${item.room}.`
              : "Add equipment to the house catalog."}
          </SheetDescription>
        </SheetHeader>

        <form
          id="equipment-form"
          className="flex flex-col gap-4 px-4"
          onSubmit={(event) => void handleSubmit(event)}
        >
          {submitError ? (
            <Alert variant="destructive">
              <AlertTitle>Could not save item</AlertTitle>
              <AlertDescription>{submitError}</AlertDescription>
            </Alert>
          ) : null}

          <FieldGroup>
            <Field data-invalid={fieldErrors.name !== undefined}>
              <FieldLabel htmlFor="equipment-name">Name</FieldLabel>
              <Input
                id="equipment-name"
                name="name"
                maxLength={200}
                value={draft.name}
                disabled={pending}
                onChange={(event) => setField("name", event.target.value)}
              />
              {fieldErrors.name ? (
                <FieldError>{fieldErrors.name}</FieldError>
              ) : null}
            </Field>

            <Field data-invalid={fieldErrors.room !== undefined}>
              <FieldLabel htmlFor="equipment-room">Room</FieldLabel>
              <Select
                value={draft.room === "" ? null : draft.room}
                items={roomSelectItems}
                onValueChange={(value) => {
                  if (value !== null) {
                    setField("room", value);
                  }
                }}
                disabled={pending}
              >
                <SelectTrigger id="equipment-room" className="w-full">
                  <SelectValue placeholder="Select room" />
                </SelectTrigger>
                <SelectContent>
                  {ROOMS.map((room) => (
                    <SelectItem key={room} value={room}>
                      {room}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {fieldErrors.room ? (
                <FieldError>{fieldErrors.room}</FieldError>
              ) : null}
            </Field>

            <Field data-invalid={fieldErrors.status !== undefined}>
              <FieldLabel htmlFor="equipment-status">Status</FieldLabel>
              <Select
                value={draft.status}
                items={statusSelectItems}
                onValueChange={(value) => {
                  if (value !== null) {
                    setField("status", value);
                  }
                }}
                disabled={pending}
              >
                <SelectTrigger id="equipment-status" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EQUIPMENT_STATUSES.map((status) => (
                    <SelectItem key={status} value={status}>
                      {STATUS_LABELS[status]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {fieldErrors.status ? (
                <FieldError>{fieldErrors.status}</FieldError>
              ) : null}
            </Field>

            <Field data-invalid={fieldErrors.item_type !== undefined}>
              <FieldLabel htmlFor="equipment-item-type">Item type</FieldLabel>
              <Input
                id="equipment-item-type"
                name="item_type"
                list="equipment-item-types"
                maxLength={100}
                value={draft.item_type}
                disabled={pending}
                onChange={(event) => setField("item_type", event.target.value)}
              />
              <datalist id="equipment-item-types">
                {itemTypeOptions.map((option) => (
                  <option key={option} value={option} />
                ))}
              </datalist>
              <FieldDescription>
                Optional. Pick an existing type or enter a new one.
              </FieldDescription>
              {fieldErrors.item_type ? (
                <FieldError>{fieldErrors.item_type}</FieldError>
              ) : null}
            </Field>

            <Field data-invalid={fieldErrors.price !== undefined}>
              <FieldLabel htmlFor="equipment-price">Price</FieldLabel>
              <InputGroup>
                <InputGroupInput
                  id="equipment-price"
                  name="price"
                  inputMode="decimal"
                  value={draft.price}
                  disabled={pending}
                  aria-invalid={fieldErrors.price ? true : undefined}
                  onChange={(event) => setField("price", event.target.value)}
                />
                <InputGroupAddon align="inline-end">
                  <InputGroupText>Kč</InputGroupText>
                </InputGroupAddon>
              </InputGroup>
              <FieldDescription>Optional shop price without VAT.</FieldDescription>
              {fieldErrors.price ? (
                <FieldError>{fieldErrors.price}</FieldError>
              ) : null}
            </Field>

            <Field data-invalid={fieldErrors.website !== undefined}>
              <FieldLabel htmlFor="equipment-website">Website</FieldLabel>
              <Input
                id="equipment-website"
                name="website"
                maxLength={2048}
                placeholder="https://example.com"
                value={draft.website}
                disabled={pending}
                onChange={(event) => setField("website", event.target.value)}
              />
              <FieldDescription>
                Optional. Include https:// or http:// for a clickable link.
              </FieldDescription>
              {fieldErrors.website ? (
                <FieldError>{fieldErrors.website}</FieldError>
              ) : null}
            </Field>

            <Field data-invalid={fieldErrors.note !== undefined}>
              <FieldLabel htmlFor="equipment-note">Note</FieldLabel>
              <Textarea
                id="equipment-note"
                name="note"
                maxLength={2000}
                value={draft.note}
                disabled={pending}
                onChange={(event) => setField("note", event.target.value)}
              />
              {fieldErrors.note ? (
                <FieldError>{fieldErrors.note}</FieldError>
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
          <Button
            type="submit"
            form="equipment-form"
            disabled={pending || patchEmpty}
          >
            {pending ? "Saving…" : isEdit ? "Save changes" : "Create item"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}