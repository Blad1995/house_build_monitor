import { ExternalLinkIcon } from "lucide-react";

import { FloorPlanSlot } from "@/components/house/floor-plan-slot";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { HOUSE } from "@/content/house";

export function HousePage() {
  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">
              {HOUSE.name}
            </h1>
            <Badge variant="secondary">{HOUSE.line}</Badge>
          </div>
          <p className="text-sm text-muted-foreground">{HOUSE.builder}</p>
          <p className="max-w-2xl text-sm text-muted-foreground">
            {HOUSE.summary}
          </p>
        </div>
        <a
          href={HOUSE.catalogUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex shrink-0 items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          Catalog sheet
          <ExternalLinkIcon className="size-3.5" />
        </a>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {HOUSE.metrics.map((metric) => (
          <Card key={metric.label} size="sm">
            <CardHeader>
              <CardDescription>{metric.label}</CardDescription>
              <CardTitle className="text-xl tabular-nums">
                {metric.value}
              </CardTitle>
            </CardHeader>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {HOUSE.floors.map((floor) => (
          <Card key={floor.id}>
            <CardHeader>
              <CardTitle>{floor.name}</CardTitle>
              <CardDescription>{floor.summary}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <FloorPlanSlot
                src={floor.planSrc}
                alt={`${floor.name} of ${HOUSE.name}`}
                file={floor.planFile}
                title={floor.name}
              />
              <ul className="flex flex-col gap-3">
                {floor.rooms.map((room) => (
                  <li key={room.name} className="flex flex-col gap-0.5">
                    <span className="font-medium">{room.name}</span>
                    <span className="text-muted-foreground">{room.detail}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{HOUSE.elevations.title}</CardTitle>
          <CardDescription>Gable-roof views from the catalog sheet.</CardDescription>
        </CardHeader>
        <CardContent>
          <FloorPlanSlot
            src={HOUSE.elevations.src}
            alt={HOUSE.elevations.alt}
            file={HOUSE.elevations.file}
            title={HOUSE.elevations.title}
          />
        </CardContent>
      </Card>
    </div>
  );
}
