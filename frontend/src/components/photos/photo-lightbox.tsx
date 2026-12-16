"use client";

import * as React from "react";
import { PencilIcon, Trash2Icon } from "lucide-react";
import Lightbox, {
  createIcon,
  IconButton,
  useLightboxState,
} from "yet-another-react-lightbox";
import Captions from "yet-another-react-lightbox/plugins/captions";
import Download from "yet-another-react-lightbox/plugins/download";
import "yet-another-react-lightbox/styles.css";
import "yet-another-react-lightbox/plugins/captions.css";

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
import { apiDelete, ApiError } from "@/lib/api";
import type { Photo } from "@/lib/photos";

declare module "yet-another-react-lightbox" {
  interface Labels {
    Edit?: string;
    Delete?: string;
  }
}

const EditIcon = createIcon(
  "Edit",
  <PencilIcon className="size-5 shrink-0" aria-hidden />,
);
const DeleteIcon = createIcon(
  "Delete",
  <Trash2Icon className="size-5 shrink-0" aria-hidden />,
);

function photoPlaceLabel(place: string | null): string {
  return place ?? "No place";
}

function photoPhaseLabel(photo: Photo): string {
  return photo.phase_name ?? "No phase";
}

function photoTradeLabel(photo: Photo): string {
  return photo.trade_name ?? "No trade";
}

function PhotoSlideDescription({ photo }: { photo: Photo }) {
  return (
    <div className="flex flex-col gap-1">
      {photo.description ? (
        <p className="whitespace-pre-wrap">{photo.description}</p>
      ) : null}
      <p>Place: {photoPlaceLabel(photo.place)}</p>
      <p>Phase: {photoPhaseLabel(photo)}</p>
      <p>Trade: {photoTradeLabel(photo)}</p>
    </div>
  );
}

function buildSlides(photos: Photo[]) {
  return photos.map((photo) => ({
    src: `/api/photos/${photo.id}/display`,
    alt: photo.name,
    title: photo.name,
    description: <PhotoSlideDescription photo={photo} />,
    download: {
      url: `/api/photos/${photo.id}/file`,
      filename: photo.name,
    },
  }));
}

function PhotoLightboxEditButton({
  photos,
  onEdit,
}: {
  photos: Photo[];
  onEdit: (photo: Photo) => void;
}) {
  const { currentIndex } = useLightboxState();
  return (
    <IconButton
      label="Edit"
      icon={EditIcon}
      onClick={() => {
        const photo = photos[currentIndex];
        if (photo !== undefined) {
          onEdit(photo);
        }
      }}
    />
  );
}

function PhotoLightboxDeleteButton({
  onDeleteAtIndex,
}: {
  onDeleteAtIndex: (index: number) => void;
}) {
  const { currentIndex } = useLightboxState();
  return (
    <IconButton
      label="Delete"
      icon={DeleteIcon}
      onClick={() => onDeleteAtIndex(currentIndex)}
    />
  );
}

type PhotoLightboxProps = {
  photos: Photo[];
  open: boolean;
  index: number;
  onClose: () => void;
  onEdit: (photo: Photo) => void;
  onDeleted: (photoId: number) => void;
  onDeleteError: (message: string) => void;
};

export function PhotoLightbox({
  photos,
  open,
  index,
  onClose,
  onEdit,
  onDeleted,
  onDeleteError,
}: PhotoLightboxProps) {
  const slides = React.useMemo(() => buildSlides(photos), [photos]);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deletePending, setDeletePending] = React.useState(false);
  const [deleteIndex, setDeleteIndex] = React.useState<number | null>(null);

  const editButton = React.useMemo(
    () => (
      <PhotoLightboxEditButton
        key="photo-edit"
        photos={photos}
        onEdit={onEdit}
      />
    ),
    [onEdit, photos],
  );

  const deleteButton = React.useMemo(
    () => (
      <PhotoLightboxDeleteButton
        key="photo-delete"
        onDeleteAtIndex={(slideIndex) => {
          setDeleteIndex(slideIndex);
          setDeleteOpen(true);
        }}
      />
    ),
    [],
  );

  if (slides.length === 0) {
    return null;
  }

  const safeIndex = Math.min(Math.max(index, 0), slides.length - 1);
  const deletePhoto = deleteIndex !== null ? photos[deleteIndex] ?? null : null;

  async function confirmDelete() {
    if (deletePhoto === null) {
      return;
    }
    setDeletePending(true);
    try {
      await apiDelete(`/photos/${deletePhoto.id}`);
      setDeleteOpen(false);
      setDeleteIndex(null);
      onDeleted(deletePhoto.id);
    } catch (error) {
      const message =
        error instanceof ApiError ? error.message : "Request failed.";
      onDeleteError(message);
      setDeleteOpen(false);
      setDeleteIndex(null);
    } finally {
      setDeletePending(false);
    }
  }

  return (
    <>
      <Lightbox
        open={open}
        close={onClose}
        index={safeIndex}
        slides={slides}
        plugins={[Captions, Download]}
        captions={{ showToggle: false }}
        labels={{ Download: "Download original" }}
        styles={{ root: { zIndex: 50 } }}
        toolbar={{
          buttons: [editButton, deleteButton, "download", "close"],
        }}
      />

      <AlertDialog
        open={deleteOpen}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !deletePending) {
            setDeleteOpen(false);
            setDeleteIndex(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete photo?</AlertDialogTitle>
            <AlertDialogDescription>
              {deletePhoto
                ? `Remove ${deletePhoto.name}. This cannot be undone.`
                : "Remove this photo. This cannot be undone."}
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
