"use client";

import * as React from "react";

import type { EquipmentStatus } from "@/lib/equipment";
import {
  DEFAULT_STATUSES,
  EMPTY_EQUIPMENT_FILTERS,
  type EquipmentFilters,
} from "@/lib/equipment-view";
import { NAME_FILTER_DEBOUNCE_MS } from "@/lib/invoice-filters";

function statusesMatchDefault(statuses: EquipmentStatus[]): boolean {
  if (statuses.length !== DEFAULT_STATUSES.length) {
    return false;
  }
  return DEFAULT_STATUSES.every((status) => statuses.includes(status));
}

export function hasActiveEquipmentFilter(
  filters: EquipmentFilters,
  nameDraft: string,
): boolean {
  return (
    nameDraft.trim() !== "" ||
    filters.rooms.length > 0 ||
    filters.itemTypes.length > 0 ||
    !statusesMatchDefault(filters.statuses)
  );
}

export function useEquipmentFilters() {
  const [filters, setFilters] = React.useState<EquipmentFilters>(
    EMPTY_EQUIPMENT_FILTERS,
  );
  const [nameDraft, setNameDraft] = React.useState("");

  React.useEffect(() => {
    const handle = window.setTimeout(() => {
      setFilters((prev) =>
        prev.name === nameDraft ? prev : { ...prev, name: nameDraft },
      );
    }, NAME_FILTER_DEBOUNCE_MS);
    return () => window.clearTimeout(handle);
  }, [nameDraft]);

  const filterActive = hasActiveEquipmentFilter(filters, nameDraft);

  const resetFilters = React.useCallback(() => {
    setNameDraft("");
    setFilters(EMPTY_EQUIPMENT_FILTERS);
  }, []);

  return {
    filters,
    setFilters,
    nameDraft,
    setNameDraft,
    filterActive,
    resetFilters,
  };
}