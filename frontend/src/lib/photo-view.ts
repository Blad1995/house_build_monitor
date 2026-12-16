import { compareByLocale } from "@/lib/locale";
import type { Photo } from "@/lib/photos";
import type { SchedulePhase } from "@/lib/schedule";

export const PLACE_FILTER_ALL = "__all__";
export const PLACE_FILTER_NONE = "__none__";

export type PhotoPlaceFilter =
  | typeof PLACE_FILTER_ALL
  | typeof PLACE_FILTER_NONE
  | string;

export type PhotoFilters = {
  text: string;
  selectedPhaseIds: number[];
  includeNoPhase: boolean;
  selectedTradeIds: number[];
  includeNoTrade: boolean;
  place: PhotoPlaceFilter;
};

export const EMPTY_PHOTO_FILTERS: PhotoFilters = {
  text: "",
  selectedPhaseIds: [],
  includeNoPhase: false,
  selectedTradeIds: [],
  includeNoTrade: false,
  place: PLACE_FILTER_ALL,
};

export type ScheduleTradeOption = {
  id: number;
  name: string;
  phase_id: number;
};

export function hasActivePhotoFilter(
  filters: PhotoFilters,
  textDraft: string,
): boolean {
  return (
    textDraft.trim() !== "" ||
    filters.selectedPhaseIds.length > 0 ||
    filters.includeNoPhase ||
    filters.selectedTradeIds.length > 0 ||
    filters.includeNoTrade ||
    filters.place !== PLACE_FILTER_ALL
  );
}

export function phaseFilterActive(filters: PhotoFilters): boolean {
  return filters.selectedPhaseIds.length > 0 || filters.includeNoPhase;
}

export function distinctPlaces(photos: Photo[]): string[] {
  const places = new Set<string>();
  for (const photo of photos) {
    if (photo.place !== null) {
      places.add(photo.place);
    }
  }
  return [...places].sort(compareByLocale);
}

export function tradesForSelectedPhases(
  phases: SchedulePhase[],
  selectedPhaseIds: number[],
): ScheduleTradeOption[] {
  const idSet = new Set(selectedPhaseIds);
  const trades: ScheduleTradeOption[] = [];
  for (const phase of phases) {
    if (!idSet.has(phase.id)) {
      continue;
    }
    for (const trade of phase.trades) {
      trades.push({
        id: trade.id,
        name: trade.name,
        phase_id: phase.id,
      });
    }
  }
  return trades.sort((left, right) => compareByLocale(left.name, right.name));
}

function matchesText(photo: Photo, needle: string): boolean {
  if (needle === "") {
    return true;
  }
  const lower = needle.toLowerCase();
  if (photo.name.toLowerCase().includes(lower)) {
    return true;
  }
  if (
    photo.description !== null &&
    photo.description.toLowerCase().includes(lower)
  ) {
    return true;
  }
  if (photo.place !== null && photo.place.toLowerCase().includes(lower)) {
    return true;
  }
  return false;
}

function matchesPhase(photo: Photo, filters: PhotoFilters): boolean {
  if (!phaseFilterActive(filters)) {
    return true;
  }
  if (photo.phase_id === null) {
    return filters.includeNoPhase;
  }
  return filters.selectedPhaseIds.includes(photo.phase_id);
}

function matchesTrade(photo: Photo, filters: PhotoFilters): boolean {
  if (!phaseFilterActive(filters)) {
    return true;
  }
  const tradeFilterActive =
    filters.selectedTradeIds.length > 0 || filters.includeNoTrade;
  if (!tradeFilterActive) {
    return true;
  }
  if (photo.trade_id === null) {
    return filters.includeNoTrade;
  }
  return filters.selectedTradeIds.includes(photo.trade_id);
}

function matchesPlace(photo: Photo, place: PhotoPlaceFilter): boolean {
  if (place === PLACE_FILTER_ALL) {
    return true;
  }
  if (place === PLACE_FILTER_NONE) {
    return photo.place === null;
  }
  return photo.place === place;
}

export function filterPhotos(photos: Photo[], filters: PhotoFilters): Photo[] {
  const needle = filters.text.trim();
  return photos.filter(
    (photo) =>
      matchesText(photo, needle) &&
      matchesPhase(photo, filters) &&
      matchesTrade(photo, filters) &&
      matchesPlace(photo, filters.place),
  );
}

export function pruneTradeSelections(
  filters: PhotoFilters,
  phases: SchedulePhase[],
): PhotoFilters {
  if (!phaseFilterActive(filters)) {
    if (filters.selectedTradeIds.length === 0 && !filters.includeNoTrade) {
      return filters;
    }
    return {
      ...filters,
      selectedTradeIds: [],
      includeNoTrade: false,
    };
  }
  const available = new Set(
    tradesForSelectedPhases(phases, filters.selectedPhaseIds).map(
      (trade) => trade.id,
    ),
  );
  const selectedTradeIds = filters.selectedTradeIds.filter((id) =>
    available.has(id),
  );
  if (selectedTradeIds.length === filters.selectedTradeIds.length) {
    return filters;
  }
  return { ...filters, selectedTradeIds };
}
