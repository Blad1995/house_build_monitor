"use client";

import * as React from "react";
import { SofaIcon } from "lucide-react";

import { EquipmentFilterBar } from "@/components/equipment/equipment-filter-bar";
import { EquipmentRoomSection } from "@/components/equipment/equipment-room-section";
import { EquipmentSummary } from "@/components/equipment/equipment-summary";
import { useEquipmentFilters } from "@/components/equipment/use-equipment-filters";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Card,
  CardContent,
  CardHeader,
} from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { apiGet, ApiError } from "@/lib/api";
import { isEquipmentList, type EquipmentItem } from "@/lib/equipment";
import {
  filterEquipment,
  groupEquipment,
  sumKnownPrices,
} from "@/lib/equipment-view";

const INVALID_LIST_MESSAGE =
  "Equipment catalog response was not a list of catalog rows.";

function EquipmentDashboardSkeleton() {
  return (
    <Card>
      <CardHeader>
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-4 w-64" />
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-24 w-full" />
        ))}
      </CardContent>
    </Card>
  );
}

export function EquipmentDashboard() {
  const {
    filters,
    setFilters,
    nameDraft,
    setNameDraft,
    filterActive,
    resetFilters,
  } = useEquipmentFilters();

  const [items, setItems] = React.useState<EquipmentItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [fetchError, setFetchError] = React.useState<string | null>(null);
  const [dataError, setDataError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setFetchError(null);
      setDataError(null);

      try {
        const data = await apiGet<unknown>("/equipment");
        if (cancelled) {
          return;
        }
        if (!isEquipmentList(data)) {
          setDataError(INVALID_LIST_MESSAGE);
          setItems([]);
          return;
        }
        setItems(data);
      } catch (error) {
        if (cancelled) {
          return;
        }
        if (error instanceof ApiError) {
          setFetchError(error.message);
        } else {
          setFetchError("Request failed.");
        }
        setItems([]);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, []);

  const visibleItems = React.useMemo(
    () => filterEquipment(items, filters),
    [items, filters],
  );

  const priceSummary = React.useMemo(
    () => sumKnownPrices(visibleItems),
    [visibleItems],
  );

  const roomGroups = React.useMemo(
    () => groupEquipment(visibleItems),
    [visibleItems],
  );

  const showCatalog = !loading && !fetchError && !dataError;

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Equipment</h1>
        <p className="text-sm text-muted-foreground">
          House equipment catalog grouped by room and item type. Filter by name,
          room, type, and status.
        </p>
      </div>

      {showCatalog ? (
        <EquipmentFilterBar
          items={items}
          filters={filters}
          nameDraft={nameDraft}
          filterActive={filterActive}
          onNameDraftChange={setNameDraft}
          onFiltersChange={setFilters}
          onReset={resetFilters}
        />
      ) : null}

      {fetchError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not load equipment</AlertTitle>
          <AlertDescription>{fetchError}</AlertDescription>
        </Alert>
      ) : null}

      {dataError ? (
        <Alert variant="destructive">
          <AlertTitle>Invalid equipment data</AlertTitle>
          <AlertDescription>{dataError}</AlertDescription>
        </Alert>
      ) : null}

      {loading ? (
        <EquipmentDashboardSkeleton />
      ) : showCatalog ? (
        items.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <SofaIcon />
              </EmptyMedia>
              <EmptyTitle>No equipment in the catalog</EmptyTitle>
              <EmptyDescription>
                The catalog has no rows yet.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : visibleItems.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <SofaIcon />
              </EmptyMedia>
              <EmptyTitle>No equipment matches these filters</EmptyTitle>
              <EmptyDescription>
                Try clearing or changing the filters above.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="flex flex-col gap-8">
            <EquipmentSummary
              visibleCount={visibleItems.length}
              total={priceSummary.total}
              missingPriceCount={priceSummary.missingPriceCount}
            />
            {roomGroups.map((group) => (
              <EquipmentRoomSection key={group.room} group={group} />
            ))}
          </div>
        )
      ) : null}
    </div>
  );
}