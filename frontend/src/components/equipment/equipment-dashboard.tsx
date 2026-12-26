"use client";

import * as React from "react";
import { PlusIcon, SofaIcon } from "lucide-react";

import { EquipmentFilterBar } from "@/components/equipment/equipment-filter-bar";
import { EquipmentForm } from "@/components/equipment/equipment-form";
import { EquipmentRoomSection } from "@/components/equipment/equipment-room-section";
import { EquipmentSummary } from "@/components/equipment/equipment-summary";
import { useEquipmentFilters } from "@/components/equipment/use-equipment-filters";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { useRowExit } from "@/hooks/use-row-exit";
import { apiDelete, apiGet, ApiError, formatApiError } from "@/lib/api";
import { isEquipmentList, type EquipmentItem } from "@/lib/equipment";
import {
  distinctItemTypes,
  filterEquipment,
  groupEquipment,
  sumKnownPrices,
} from "@/lib/equipment-view";
import { formatCzk } from "@/lib/money";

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

  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [editingItem, setEditingItem] = React.useState<EquipmentItem | null>(
    null,
  );

  const [deleteTarget, setDeleteTarget] = React.useState<EquipmentItem | null>(
    null,
  );
  const [deletePending, setDeletePending] = React.useState(false);
  const [deleteError, setDeleteError] = React.useState<string | null>(null);
  const { exitThenRemove, isExiting } = useRowExit();

  const loadEquipment = React.useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    setDataError(null);

    try {
      const data = await apiGet<unknown>("/equipment");
      if (!isEquipmentList(data)) {
        setDataError(INVALID_LIST_MESSAGE);
        setItems([]);
        return;
      }
      setItems(data);
    } catch (error) {
      setFetchError(formatApiError(error));
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadEquipment();
  }, [loadEquipment]);

  function openCreate() {
    setEditingItem(null);
    setSheetOpen(true);
  }

  function openEdit(item: EquipmentItem) {
    setEditingItem(item);
    setSheetOpen(true);
  }

  function handleSuccess(saved: EquipmentItem) {
    setItems((current) => {
      const index = current.findIndex((row) => row.id === saved.id);
      if (index >= 0) {
        const next = [...current];
        next[index] = saved;
        return next;
      }
      return [...current, saved];
    });
  }

  async function confirmDelete() {
    if (deleteTarget === null) {
      return;
    }
    setDeletePending(true);
    setDeleteError(null);
    const deletedId = deleteTarget.id;
    try {
      await apiDelete(`/equipment/${deletedId}`);
      setDeleteTarget(null);
      await exitThenRemove(deletedId, () => {
        setItems((current) => current.filter((row) => row.id !== deletedId));
      });
      if (editingItem?.id === deletedId) {
        setSheetOpen(false);
        setEditingItem(null);
      }
    } catch (error) {
      if (error instanceof ApiError) {
        setDeleteError(error.message);
      } else {
        setDeleteError("Request failed.");
      }
      setDeleteTarget(null);
    } finally {
      setDeletePending(false);
    }
  }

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

  const itemTypeOptions = React.useMemo(
    () => distinctItemTypes(items),
    [items],
  );

  const showCatalog = !loading && !fetchError && !dataError;

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Equipment</h1>
          {loading ? (
            <Skeleton className="h-4 w-64 max-w-full" />
          ) : fetchError !== null || dataError !== null ? (
            <p className="text-sm text-muted-foreground">Equipment catalog.</p>
          ) : items.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No equipment items yet.
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              {visibleItems.length} visible item
              {visibleItems.length === 1 ? "" : "s"}
              {filterActive ? " with current filters" : ""}
              {priceSummary.total !== null ? (
                <>
                  {" "}
                  · known prices total{" "}
                  <span className="tabular-nums">
                    {formatCzk(priceSummary.total)}
                  </span>
                </>
              ) : null}
              .
            </p>
          )}
        </div>
        {showCatalog ? (
          <Button type="button" className="shrink-0" onClick={openCreate}>
            <PlusIcon />
            New item
          </Button>
        ) : null}
      </div>

      {showCatalog && items.length > 0 ? (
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
          <AlertDescription className="flex flex-col items-start gap-2">
            <span>{fetchError}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                void loadEquipment();
              }}
            >
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {dataError ? (
        <Alert variant="destructive">
          <AlertTitle>Invalid equipment data</AlertTitle>
          <AlertDescription>{dataError}</AlertDescription>
        </Alert>
      ) : null}

      {deleteError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not delete item</AlertTitle>
          <AlertDescription>{deleteError}</AlertDescription>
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
                Add equipment to track ideas, shortlists, and purchases.
              </EmptyDescription>
            </EmptyHeader>
            <Button type="button" onClick={openCreate}>
              <PlusIcon />
              New item
            </Button>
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
              <EquipmentRoomSection
                key={group.room}
                group={group}
                onEdit={openEdit}
                onDelete={setDeleteTarget}
                isExiting={isExiting}
              />
            ))}
          </div>
        )
      ) : null}

      <EquipmentForm
        item={editingItem}
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        itemTypeOptions={itemTypeOptions}
        onSuccess={handleSuccess}
      />

      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open && !deletePending) {
            setDeleteTarget(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete item?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget
                ? `Remove ${deleteTarget.name}. This cannot be undone.`
                : ""}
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
    </div>
  );
}
