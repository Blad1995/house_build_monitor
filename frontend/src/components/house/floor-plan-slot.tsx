import fs from "node:fs";
import path from "node:path";
import { ImageIcon } from "lucide-react";

import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";

type FloorPlanSlotProps = {
  src: string;
  alt: string;
  file: string;
  title: string;
};

function publicFileExists(src: string): boolean {
  const relative = src.startsWith("/") ? src.slice(1) : src;
  return fs.existsSync(path.join(process.cwd(), "public", relative));
}

export function FloorPlanSlot({ src, alt, file, title }: FloorPlanSlotProps) {
  if (!publicFileExists(src)) {
    return (
      <Empty className="min-h-48 border bg-muted/30">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <ImageIcon />
          </EmptyMedia>
          <EmptyTitle>{title} drawing</EmptyTitle>
          <EmptyDescription>
            Export it from the catalog sheet and save it as {file}.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    // Optional catalog export under public/house. A plain img avoids the image optimizer
    // for a file that is added outside the module graph.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      className="w-full rounded-lg border bg-muted/20 object-contain"
    />
  );
}
