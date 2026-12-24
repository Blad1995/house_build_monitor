"use client";

import * as React from "react";
import { CameraIcon, PlusIcon, XIcon } from "lucide-react";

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
import { apiSend, apiUpload, ApiError } from "@/lib/api";
import type { Photo } from "@/lib/photos";
import type { SchedulePhase } from "@/lib/schedule";

const PHASE_NONE = "__none__";
const TRADE_NONE = "__none__";

type SharedMetadataDraft = {
  place: string;
  description: string;
  phaseId: number | null;
  tradeId: number | null;
};

type PendingUploadRow = {
  key: string;
  file: File;
  name: string;
  previewUrl: string;
};

type PhotoFormSheetProps = {
  photo: Photo | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  phases: SchedulePhase[];
  placeSuggestions: string[];
  onEditSuccess: (photo: Photo) => void;
  onReloadPhotos: () => Promise<void>;
  onSaveError: (message: string | null) => void;
};

function emptySharedMetadata(): SharedMetadataDraft {
  return {
    place: "",
    description: "",
    phaseId: null,
    tradeId: null,
  };
}

function sharedMetadataFromPhoto(photo: Photo): SharedMetadataDraft {
  return {
    place: photo.place ?? "",
    description: photo.description ?? "",
    phaseId: photo.phase_id,
    tradeId: photo.trade_id,
  };
}

function fileStem(filename: string): string {
  const base = filename.split(/[/\\]/).pop() ?? filename;
  const lastDot = base.lastIndexOf(".");
  const stem = lastDot > 0 ? base.slice(0, lastDot) : base;
  const trimmed = stem.trim();
  return trimmed.length > 0 ? trimmed : "upload";
}

function appendOptionalFormField(
  formData: FormData,
  key: string,
  value: string,
): void {
  const trimmed = value.trim();
  if (trimmed !== "") {
    formData.append(key, trimmed);
  }
}

function buildPhotoWriteBody(
  name: string,
  draft: SharedMetadataDraft,
): {
  name: string;
  description: string | null;
  place: string | null;
  phase_id: number | null;
  trade_id: number | null;
} {
  const trimmedName = name.trim();
  const trimmedDescription = draft.description.trim();
  const trimmedPlace = draft.place.trim();
  return {
    name: trimmedName,
    description: trimmedDescription === "" ? null : trimmedDescription,
    place: trimmedPlace === "" ? null : trimmedPlace,
    phase_id: draft.phaseId,
    trade_id: draft.phaseId === null ? null : draft.tradeId,
  };
}

export function PhotoFormSheet({
  photo,
  open,
  onOpenChange,
  phases,
  placeSuggestions,
  onEditSuccess,
  onReloadPhotos,
  onSaveError,
}: PhotoFormSheetProps) {
  const isAdd = photo === null;

  const [shared, setShared] =
    React.useState<SharedMetadataDraft>(emptySharedMetadata);
  const [editName, setEditName] = React.useState("");
  const [pendingRows, setPendingRows] = React.useState<PendingUploadRow[]>([]);
  const [nameErrors, setNameErrors] = React.useState<Record<string, string>>(
    {},
  );
  const [editNameError, setEditNameError] = React.useState<string | null>(null);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);
  const [uploadProgress, setUploadProgress] = React.useState<{
    current: number;
    total: number;
  } | null>(null);

  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const cameraInputRef = React.useRef<HTMLInputElement>(null);

  const touchMinHeight = "min-h-11 sm:min-h-0";

  const phaseSelectItems = React.useMemo(() => {
    const items: Record<string, string> = { [PHASE_NONE]: "No phase" };
    for (const phase of phases) {
      items[String(phase.id)] = phase.name;
    }
    return items;
  }, [phases]);

  const selectedPhase = React.useMemo(() => {
    if (shared.phaseId === null) {
      return null;
    }
    return phases.find((phase) => phase.id === shared.phaseId) ?? null;
  }, [phases, shared.phaseId]);

  const tradeSelectItems = React.useMemo(() => {
    const items: Record<string, string> = { [TRADE_NONE]: "No trade" };
    if (selectedPhase !== null) {
      for (const trade of selectedPhase.trades) {
        items[String(trade.id)] = trade.name;
      }
    }
    return items;
  }, [selectedPhase]);

  React.useEffect(() => {
    if (!open) {
      return;
    }
    setShared(photo ? sharedMetadataFromPhoto(photo) : emptySharedMetadata());
    setEditName(photo?.name ?? "");
    setPendingRows([]);
    setNameErrors({});
    setEditNameError(null);
    setSubmitError(null);
    setUploadProgress(null);
  }, [open, photo]);

  React.useEffect(() => {
    if (open) {
      return;
    }
    setPendingRows((rows) => {
      for (const row of rows) {
        URL.revokeObjectURL(row.previewUrl);
      }
      return [];
    });
  }, [open]);

  function setSharedField<K extends keyof SharedMetadataDraft>(
    key: K,
    value: SharedMetadataDraft[K],
  ) {
    setShared((current) => {
      const next = { ...current, [key]: value };
      if (key === "phaseId") {
        if (value === null) {
          next.tradeId = null;
        } else if (next.tradeId !== null) {
          const phase = phases.find((item) => item.id === value);
          if (
            phase === undefined ||
            !phase.trades.some((trade) => trade.id === next.tradeId)
          ) {
            next.tradeId = null;
          }
        }
      }
      return next;
    });
  }

  function addFiles(fileList: FileList | null) {
    if (fileList === null || fileList.length === 0) {
      return;
    }
    const added: PendingUploadRow[] = [];
    for (const file of fileList) {
      const key = `${file.name}-${file.size}-${
        file.lastModified
      }-${crypto.randomUUID()}`;
      added.push({
        key,
        file,
        name: fileStem(file.name),
        previewUrl: URL.createObjectURL(file),
      });
    }
    setPendingRows((current) => [...current, ...added]);
    setNameErrors((current) => {
      const next = { ...current };
      for (const row of added) {
        delete next[row.key];
      }
      return next;
    });
  }

  function removePendingRow(key: string) {
    setPendingRows((current) => {
      const row = current.find((item) => item.key === key);
      if (row !== undefined) {
        URL.revokeObjectURL(row.previewUrl);
      }
      return current.filter((item) => item.key !== key);
    });
    setNameErrors((current) => {
      if (current[key] === undefined) {
        return current;
      }
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  function updatePendingName(key: string, name: string) {
    setPendingRows((current) =>
      current.map((row) => (row.key === key ? { ...row, name } : row)),
    );
    setNameErrors((current) => {
      if (current[key] === undefined) {
        return current;
      }
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  function validateAddRows(rows: PendingUploadRow[]): Record<string, string> {
    const errors: Record<string, string> = {};
    for (const row of rows) {
      if (row.name.trim() === "") {
        errors[row.key] = "Name is required.";
      }
    }
    return errors;
  }

  async function handleAddSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (pendingRows.length === 0) {
      setSubmitError("Add at least one photo file.");
      return;
    }
    const rowErrors = validateAddRows(pendingRows);
    if (Object.keys(rowErrors).length > 0) {
      setNameErrors(rowErrors);
      return;
    }

    setPending(true);
    setSubmitError(null);
    onSaveError(null);
    const total = pendingRows.length;
    setUploadProgress({ current: 1, total });

    let remaining = [...pendingRows];

    try {
      for (let index = 0; index < total; index += 1) {
        const row = remaining[0];
        if (row === undefined) {
          break;
        }
        setUploadProgress({ current: index + 1, total });

        const formData = new FormData();
        formData.append("file", row.file);
        formData.append("name", row.name.trim());
        appendOptionalFormField(formData, "description", shared.description);
        appendOptionalFormField(formData, "place", shared.place);
        if (shared.phaseId !== null) {
          formData.append("phase_id", String(shared.phaseId));
          if (shared.tradeId !== null) {
            formData.append("trade_id", String(shared.tradeId));
          }
        }

        try {
          await apiUpload<Photo>("/photos", formData);
          URL.revokeObjectURL(row.previewUrl);
          remaining = remaining.slice(1);
          setPendingRows(remaining);
          await onReloadPhotos();
        } catch (error) {
          const message =
            error instanceof ApiError ? error.message : "Request failed.";
          setSubmitError(message);
          onSaveError(message);
          await onReloadPhotos();
          return;
        }
      }

      setPendingRows([]);
      onOpenChange(false);
    } finally {
      setPending(false);
      setUploadProgress(null);
    }
  }

  async function handleEditSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (photo === null) {
      return;
    }
    const trimmedName = editName.trim();
    if (trimmedName === "") {
      setEditNameError("Name is required.");
      return;
    }
    setEditNameError(null);

    setPending(true);
    setSubmitError(null);
    onSaveError(null);

    try {
      const body = buildPhotoWriteBody(editName, shared);
      const saved = await apiSend<Photo>("PATCH", `/photos/${photo.id}`, body);
      onEditSuccess(saved);
      onOpenChange(false);
    } catch (error) {
      const message =
        error instanceof ApiError ? error.message : "Request failed.";
      setSubmitError(message);
      onSaveError(message);
    } finally {
      setPending(false);
    }
  }

  const phaseValue =
    shared.phaseId === null ? PHASE_NONE : String(shared.phaseId);
  const tradeValue =
    shared.tradeId === null ? TRADE_NONE : String(shared.tradeId);
  const tradeDisabled = pending || shared.phaseId === null;

  const saveLabel =
    pending && isAdd && uploadProgress !== null
      ? `Saving ${uploadProgress.current} of ${uploadProgress.total}`
      : pending
        ? "Saving…"
        : isAdd
          ? "Upload photos"
          : "Save changes";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex h-full max-sm:h-dvh max-sm:w-screen! max-sm:max-w-none! flex-col overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{isAdd ? "Add photos" : "Edit photo"}</SheetTitle>
          <SheetDescription>
            {isAdd
              ? "Upload site photos and file them by phase, trade, and place."
              : "Change the name, place, phase, or description. The photo file stays as it is."}
          </SheetDescription>
        </SheetHeader>

        <form
          id="photo-form"
          className="flex flex-col gap-4 px-4"
          onSubmit={(event) => {
            if (isAdd) {
              void handleAddSubmit(event);
            } else {
              void handleEditSubmit(event);
            }
          }}
        >
          {submitError ? (
            <Alert variant="destructive">
              <AlertTitle>Could not save photos</AlertTitle>
              <AlertDescription>{submitError}</AlertDescription>
            </Alert>
          ) : null}

          {isAdd ? (
            <div className="flex flex-col gap-3">
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                className="sr-only"
                disabled={pending}
                onChange={(event) => {
                  addFiles(event.target.files);
                  event.target.value = "";
                }}
              />
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="sr-only"
                disabled={pending}
                onChange={(event) => {
                  addFiles(event.target.files);
                  event.target.value = "";
                }}
              />
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button
                  type="button"
                  variant="outline"
                  className={touchMinHeight}
                  disabled={pending}
                  onClick={() => cameraInputRef.current?.click()}
                >
                  <CameraIcon />
                  Take photo
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className={touchMinHeight}
                  disabled={pending}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <PlusIcon />
                  Choose files
                </Button>
              </div>
              {pendingRows.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  JPEG, PNG, and WebP up to 25 MB each.
                </p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {pendingRows.map((row) => (
                    <li
                      key={row.key}
                      className="flex gap-3 rounded-lg border bg-muted/30 p-2"
                    >
                      <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-[calc(var(--radius-lg)-0.5rem)] bg-muted">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={row.previewUrl}
                          alt=""
                          className="max-h-full max-w-full object-contain"
                        />
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <Field data-invalid={nameErrors[row.key] !== undefined}>
                          <FieldLabel htmlFor={`photo-name-${row.key}`}>
                            Name
                          </FieldLabel>
                          <Input
                            id={`photo-name-${row.key}`}
                            value={row.name}
                            maxLength={200}
                            disabled={pending}
                            onChange={(event) =>
                              updatePendingName(row.key, event.target.value)
                            }
                          />
                          {nameErrors[row.key] ? (
                            <FieldError>{nameErrors[row.key]}</FieldError>
                          ) : null}
                        </Field>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="shrink-0"
                        disabled={pending}
                        aria-label="Remove file"
                        onClick={() => removePendingRow(row.key)}
                      >
                        <XIcon />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <Field data-invalid={editNameError !== null}>
              <FieldLabel htmlFor="photo-edit-name">Name</FieldLabel>
              <Input
                id="photo-edit-name"
                value={editName}
                maxLength={200}
                disabled={pending}
                onChange={(event) => {
                  setEditName(event.target.value);
                  if (editNameError !== null) {
                    setEditNameError(null);
                  }
                }}
              />
              {editNameError ? <FieldError>{editNameError}</FieldError> : null}
            </Field>
          )}

          <FieldGroup>
            {isAdd ? (
              <p className="text-sm font-medium text-foreground">
                Saved on every photo in this upload
              </p>
            ) : null}
            <Field>
              <FieldLabel htmlFor="photo-place">Place</FieldLabel>
              <Input
                id="photo-place"
                list="photo-place-suggestions"
                maxLength={100}
                value={shared.place}
                disabled={pending}
                onChange={(event) =>
                  setSharedField("place", event.target.value)
                }
              />
              <datalist id="photo-place-suggestions">
                {placeSuggestions.map((place) => (
                  <option key={place} value={place} />
                ))}
              </datalist>
              <FieldDescription>
                Optional house part. Pick a stored place or enter a new one.
              </FieldDescription>
            </Field>

            <Field>
              <FieldLabel htmlFor="photo-phase">Phase</FieldLabel>
              <Select
                value={phaseValue}
                items={phaseSelectItems}
                disabled={pending}
                onValueChange={(value) => {
                  if (value === null) {
                    return;
                  }
                  setSharedField(
                    "phaseId",
                    value === PHASE_NONE ? null : Number(value),
                  );
                }}
              >
                <SelectTrigger
                  id="photo-phase"
                  className={`w-full ${touchMinHeight}`}
                >
                  <SelectValue placeholder="Select phase" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={PHASE_NONE}>No phase</SelectItem>
                  {phases.map((phase) => (
                    <SelectItem key={phase.id} value={String(phase.id)}>
                      {phase.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field>
              <FieldLabel htmlFor="photo-trade">Trade</FieldLabel>
              <Select
                value={tradeValue}
                items={tradeSelectItems}
                disabled={tradeDisabled}
                onValueChange={(value) => {
                  if (value === null) {
                    return;
                  }
                  setSharedField(
                    "tradeId",
                    value === TRADE_NONE ? null : Number(value),
                  );
                }}
              >
                <SelectTrigger
                  id="photo-trade"
                  className={`w-full ${touchMinHeight}`}
                >
                  <SelectValue placeholder="Select trade" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={TRADE_NONE}>No trade</SelectItem>
                  {selectedPhase?.trades.map((trade) => (
                    <SelectItem key={trade.id} value={String(trade.id)}>
                      {trade.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {shared.phaseId === null ? (
                <FieldDescription>
                  Choose a phase to assign a trade.
                </FieldDescription>
              ) : null}
            </Field>

            <Field>
              <FieldLabel htmlFor="photo-description">Description</FieldLabel>
              <Textarea
                id="photo-description"
                maxLength={2000}
                value={shared.description}
                disabled={pending}
                onChange={(event) =>
                  setSharedField("description", event.target.value)
                }
              />
            </Field>
          </FieldGroup>
        </form>

        <SheetFooter className="flex-row justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            className={touchMinHeight}
            disabled={pending}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="photo-form"
            className={touchMinHeight}
            disabled={pending || (isAdd && pendingRows.length === 0)}
          >
            {saveLabel}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
