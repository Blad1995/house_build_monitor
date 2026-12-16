"use client";

import * as React from "react";
import { ChevronDownIcon, FilterXIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import {
  distinctPlaces,
  phaseFilterActive,
  PLACE_FILTER_ALL,
  PLACE_FILTER_NONE,
  pruneTradeSelections,
  tradesForSelectedPhases,
  type PhotoFilters,
  type PhotoPlaceFilter,
} from "@/lib/photo-view";
import type { Photo } from "@/lib/photos";
import type { SchedulePhase } from "@/lib/schedule";

const PLACE_SELECT_ITEMS: Record<string, string> = {
  [PLACE_FILTER_ALL]: "All places",
  [PLACE_FILTER_NONE]: "No place",
};

function phaseSelectionCount(filters: PhotoFilters): number {
  return filters.selectedPhaseIds.length + (filters.includeNoPhase ? 1 : 0);
}

function tradeSelectionCount(filters: PhotoFilters): number {
  return filters.selectedTradeIds.length + (filters.includeNoTrade ? 1 : 0);
}

export type PhotoFilterBarProps = {
  photos: Photo[];
  phases: SchedulePhase[];
  filters: PhotoFilters;
  textDraft: string;
  filterActive: boolean;
  onTextDraftChange: (value: string) => void;
  onFiltersChange: (filters: PhotoFilters) => void;
  onReset: () => void;
};

export function PhotoFilterBar({
  photos,
  phases,
  filters,
  textDraft,
  filterActive,
  onTextDraftChange,
  onFiltersChange,
  onReset,
}: PhotoFilterBarProps) {
  const placeOptions = React.useMemo(() => distinctPlaces(photos), [photos]);
  const tradeOptions = React.useMemo(
    () => tradesForSelectedPhases(phases, filters.selectedPhaseIds),
    [phases, filters.selectedPhaseIds],
  );
  const phasesChosen = phaseFilterActive(filters);

  const placeSelectItems = React.useMemo(() => {
    const items: Record<string, string> = { ...PLACE_SELECT_ITEMS };
    for (const place of placeOptions) {
      items[place] = place;
    }
    return items;
  }, [placeOptions]);

  function updateFilters(next: PhotoFilters) {
    onFiltersChange(pruneTradeSelections(next, phases));
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <Input
        className="w-full min-w-40 sm:max-w-xs"
        placeholder="Search name, description, place…"
        value={textDraft}
        onChange={(event) => onTextDraftChange(event.target.value)}
        aria-label="Filter photos by text"
      />

      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="outline" className="min-w-32 justify-between">
              Phase
              {phaseSelectionCount(filters) > 0 ? (
                <Badge variant="secondary" className="ml-1">
                  {phaseSelectionCount(filters)}
                </Badge>
              ) : null}
              <ChevronDownIcon data-icon="inline-end" />
            </Button>
          }
        />
        <DropdownMenuContent className="w-56" align="start">
          <DropdownMenuGroup>
            <DropdownMenuCheckboxItem
              checked={filters.includeNoPhase}
              onCheckedChange={(checked) => {
                updateFilters({
                  ...filters,
                  includeNoPhase: checked === true,
                });
              }}
            >
              No phase
            </DropdownMenuCheckboxItem>
            {phases.length === 0 ? (
              <DropdownMenuCheckboxItem disabled checked={false}>
                No phases in schedule
              </DropdownMenuCheckboxItem>
            ) : (
              phases.map((phase) => (
                <DropdownMenuCheckboxItem
                  key={phase.id}
                  checked={filters.selectedPhaseIds.includes(phase.id)}
                  onCheckedChange={(checked) => {
                    updateFilters({
                      ...filters,
                      selectedPhaseIds: checked
                        ? [...filters.selectedPhaseIds, phase.id]
                        : filters.selectedPhaseIds.filter(
                            (id) => id !== phase.id,
                          ),
                    });
                  }}
                >
                  {phase.name}
                </DropdownMenuCheckboxItem>
              ))
            )}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="outline"
              className="min-w-32 justify-between"
              disabled={!phasesChosen}
            >
              Trade
              {tradeSelectionCount(filters) > 0 ? (
                <Badge variant="secondary" className="ml-1">
                  {tradeSelectionCount(filters)}
                </Badge>
              ) : null}
              <ChevronDownIcon data-icon="inline-end" />
            </Button>
          }
        />
        <DropdownMenuContent className="w-56" align="start">
          <DropdownMenuGroup>
            <DropdownMenuCheckboxItem
              checked={filters.includeNoTrade}
              disabled={!phasesChosen}
              onCheckedChange={(checked) => {
                updateFilters({
                  ...filters,
                  includeNoTrade: checked === true,
                });
              }}
            >
              No trade
            </DropdownMenuCheckboxItem>
            {tradeOptions.length === 0 ? (
              <DropdownMenuCheckboxItem disabled checked={false}>
                No trades for selected phases
              </DropdownMenuCheckboxItem>
            ) : (
              tradeOptions.map((trade) => (
                <DropdownMenuCheckboxItem
                  key={trade.id}
                  checked={filters.selectedTradeIds.includes(trade.id)}
                  disabled={!phasesChosen}
                  onCheckedChange={(checked) => {
                    updateFilters({
                      ...filters,
                      selectedTradeIds: checked
                        ? [...filters.selectedTradeIds, trade.id]
                        : filters.selectedTradeIds.filter(
                            (id) => id !== trade.id,
                          ),
                    });
                  }}
                >
                  {trade.name}
                </DropdownMenuCheckboxItem>
              ))
            )}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <Select
        value={filters.place}
        items={placeSelectItems}
        onValueChange={(value) => {
          if (value !== null) {
            onFiltersChange({
              ...filters,
              place: value as PhotoPlaceFilter,
            });
          }
        }}
      >
        <SelectTrigger className="min-w-36" aria-label="Filter by place">
          <SelectValue />
        </SelectTrigger>
        <SelectContent align="start">
          <SelectItem value={PLACE_FILTER_ALL}>All places</SelectItem>
          <SelectItem value={PLACE_FILTER_NONE}>No place</SelectItem>
          {placeOptions.map((place) => (
            <SelectItem key={place} value={place}>
              {place}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Separator orientation="vertical" className="hidden h-6 sm:block" />

      {filterActive ? (
        <Button variant="ghost" size="sm" onClick={onReset}>
          <FilterXIcon data-icon="inline-start" />
          Clear filters
        </Button>
      ) : null}
    </div>
  );
}
