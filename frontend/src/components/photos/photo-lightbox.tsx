"use client";

import * as React from "react";
import { DownloadIcon, PencilIcon, Trash2Icon } from "lucide-react";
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
import { photoFiledLabel } from "@/lib/photo-view";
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

function PhotoSlideDescription({ photo }: { photo: Photo }) {
  const place = photo.place;
  const phase = photo.phase_name;
  const trade = photo.trade_name;
  const hasPlace = place !== null && place !== "";
  const hasPhase = phase !== null && phase !== "";
  const hasTrade = trade !== null && trade !== "";

  return (
    <div className="flex flex-col gap-1">
      {photo.description ? (
        <p className="whitespace-pre-wrap">{photo.description}</p>
      ) : null}
      <p className="tabular-nums">{photoFiledLabel(photo.created_at)}</p>
      {hasPlace ? <p>Place: {place}</p> : null}
      {hasPhase ? <p>Phase: {phase}</p> : null}
      {hasTrade ? <p>Trade: {trade}</p> : null}
    </div>
  );
}

function extensionForContentType(contentType: string): string | null {
  switch (contentType) {
    case "image/jpeg":
      return ".jpg";
    case "image/png":
      return ".png";
    case "image/webp":
      return ".webp";
    default:
      return null;
  }
}

function photoDownloadFilename(name: string, contentType: string): string {
  const extension = extensionForContentType(contentType);
  if (extension === null) {
    return name;
  }
  if (name.toLowerCase().endsWith(extension)) {
    return name;
  }
  return `${name}${extension}`;
}

function buildSlides(photos: Photo[]) {
  return photos.map((photo) => ({
    src: `/api/photos/${photo.id}/display`,
    alt: photo.name,
    title: photo.name,
    description: <PhotoSlideDescription photo={photo} />,
    download: {
      url: `/api/photos/${photo.id}/file`,
      filename: photoDownloadFilename(photo.name, photo.content_type),
    },
  }));
}

function ToolbarActionIcon({
  label,
  glyph,
}: {
  label: string;
  glyph: React.ReactNode;
}) {
  return (
    <span className="inline-flex items-center gap-1.5">
      {glyph}
      <span className="text-sm font-medium sm:hidden">{label}</span>
    </span>
  );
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
      renderIcon={() => (
        <ToolbarActionIcon
          label="Edit"
          glyph={<PencilIcon className="size-5 shrink-0" aria-hidden />}
        />
      )}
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
      renderIcon={() => (
        <ToolbarActionIcon
          label="Delete"
          glyph={<Trash2Icon className="size-5 shrink-0" aria-hidden />}
        />
      )}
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
  onDeleteConfirmed: (photo: Photo) => void;
};

export function PhotoLightbox({
  photos,
  open,
  index,
  onClose,
  onEdit,
  onDeleteConfirmed,
}: PhotoLightboxProps) {
  const slides = React.useMemo(() => buildSlides(photos), [photos]);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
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

  function confirmDelete() {
    if (deletePhoto === null) {
      return;
    }
    setDeleteOpen(false);
    setDeleteIndex(null);
    onDeleteConfirmed(deletePhoto);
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
        labels={{ Download: "Download" }}
        render={{
          iconDownload: () => (
            <ToolbarActionIcon
              label="Download"
              glyph={<DownloadIcon className="size-5 shrink-0" aria-hidden />}
            />
          ),
        }}
        styles={{
          root: {
            zIndex: 50,
            "--yarl__slide_captions_container_background":
              "oklch(0.22 0.03 155)",
          },
          captionsTitle: {
            whiteSpace: "normal",
            overflow: "visible",
            textOverflow: "clip",
          },
        }}
        toolbar={{
          buttons: [editButton, deleteButton, "download", "close"],
        }}
      />

      <AlertDialog
        open={deleteOpen}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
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
                ? `Remove ${deletePhoto.name}. You can undo this for a few seconds.`
                : "Remove this photo. You can undo this for a few seconds."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={(event) => {
                event.preventDefault();
                confirmDelete();
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
