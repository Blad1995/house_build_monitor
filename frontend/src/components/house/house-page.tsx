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

      <p className="max-w-3xl text-sm text-muted-foreground">
        Floor plan PDFs use a temporary setup: uploads stay in this browser (or
        a local dev folder), not on the server. A proper solution—shared storage
        for all users and devices—would be more complex.
      </p>

      <div className="mx-auto grid w-full max-w-5xl gap-6">
        {HOUSE.floors.map((floor) => (
          <Card key={floor.id}>
            <CardHeader>
              <CardTitle>{floor.name}</CardTitle>
              <CardDescription>{floor.summary}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <FloorPlanSlot
                floorId={floor.id}
                localSrc={floor.planSrc}
                alt={`${floor.name} of ${HOUSE.name}`}
                suggestedFile={floor.planFile}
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
    </div>
  );
}
