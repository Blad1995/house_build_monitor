"use client";

import * as React from "react";

import {
  buildSearchParams,
  EMPTY_FILTERS,
  hasActiveFilter,
  NAME_FILTER_DEBOUNCE_MS,
  type InvoiceFilters,
} from "@/lib/invoice-filters";

export function useInvoiceListFilters() {
  const [filters, setFilters] = React.useState<InvoiceFilters>(EMPTY_FILTERS);
  const [nameDraft, setNameDraft] = React.useState("");

  const queryString = React.useMemo(() => buildSearchParams(filters), [filters]);

  React.useEffect(() => {
    const handle = window.setTimeout(() => {
      setFilters((prev) =>
        prev.name === nameDraft ? prev : { ...prev, name: nameDraft },
      );
    }, NAME_FILTER_DEBOUNCE_MS);
    return () => window.clearTimeout(handle);
  }, [nameDraft]);

  const filterActive = hasActiveFilter(filters, nameDraft);

  return {
    filters,
    setFilters,
    nameDraft,
    setNameDraft,
    queryString,
    filterActive,
  };
}