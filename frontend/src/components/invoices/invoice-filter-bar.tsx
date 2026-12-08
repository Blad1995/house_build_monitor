"use client";

import { cs } from "date-fns/locale";
import { CalendarIcon, ChevronDownIcon, FilterXIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  dateRangeToFilterStrings,
  formatDateRangeLabel,
  parseDateRange,
  type InvoiceFilters,
  type MortgageFilter,
  type PaidStatusFilter,
} from "@/lib/invoice-filters";

function toggleGroupValue<T extends string>(current: T, values: T[]): T {
  if (values.length === 0) {
    return current;
  }
  return values[values.length - 1] ?? current;
}

export type InvoiceFilterBarProps = {
  filters: InvoiceFilters;
  nameDraft: string;
  categoryOptions: string[];
  onNameDraftChange: (value: string) => void;
  onFiltersChange: (filters: InvoiceFilters) => void;
};

export function InvoiceFilterBar({
  filters,
  nameDraft,
  categoryOptions,
  onNameDraftChange,
  onFiltersChange,
}: InvoiceFilterBarProps) {
  const dateRange = parseDateRange(filters);

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <Input
        className="w-full min-w-40 sm:max-w-xs"
        placeholder="Search by name…"
        value={nameDraft}
        onChange={(event) => onNameDraftChange(event.target.value)}
        aria-label="Filter by invoice name"
      />

      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="outline" className="min-w-32 justify-between">
              Categories
              {filters.selectedCategories.length > 0 ? (
                <Badge variant="secondary" className="ml-1">
                  {filters.selectedCategories.length}
                </Badge>
              ) : null}
              <ChevronDownIcon data-icon="inline-end" />
            </Button>
          }
        />
        <DropdownMenuContent className="w-56" align="start">
          <DropdownMenuGroup>
            {categoryOptions.length === 0 ? (
              <DropdownMenuCheckboxItem disabled checked={false}>
                No categories
              </DropdownMenuCheckboxItem>
            ) : (
              categoryOptions.map((category) => (
                <DropdownMenuCheckboxItem
                  key={category}
                  checked={filters.selectedCategories.includes(category)}
                  onCheckedChange={(checked) => {
                    onFiltersChange({
                      ...filters,
                      selectedCategories: checked
                        ? [...filters.selectedCategories, category]
                        : filters.selectedCategories.filter(
                            (c) => c !== category,
                          ),
                    });
                  }}
                >
                  {category}
                </DropdownMenuCheckboxItem>
              ))
            )}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <Separator orientation="vertical" className="hidden h-6 sm:block" />

      <div className="flex items-center gap-2">
        <span className="text-sm text-muted-foreground">Paid status</span>
        <ToggleGroup
          variant="outline"
          size="sm"
          value={[filters.paidStatus]}
          onValueChange={(values) =>
            onFiltersChange({
              ...filters,
              paidStatus: toggleGroupValue(
                filters.paidStatus,
                values as PaidStatusFilter[],
              ),
            })
          }
          aria-label="Paid status filter"
        >
          <ToggleGroupItem value="all">All</ToggleGroupItem>
          <ToggleGroupItem value="unpaid">Unpaid</ToggleGroupItem>
          <ToggleGroupItem value="partial">Partial</ToggleGroupItem>
          <ToggleGroupItem value="paid">Paid</ToggleGroupItem>
        </ToggleGroup>
      </div>

      <Separator orientation="vertical" className="hidden h-6 sm:block" />

      <div className="flex items-center gap-2">
        <span className="text-sm text-muted-foreground">Mortgage</span>
        <ToggleGroup
          variant="outline"
          size="sm"
          value={[filters.mortgage]}
          onValueChange={(values) =>
            onFiltersChange({
              ...filters,
              mortgage: toggleGroupValue(
                filters.mortgage,
                values as MortgageFilter[],
              ),
            })
          }
          aria-label="Mortgage filter"
        >
          <ToggleGroupItem value="all">All</ToggleGroupItem>
          <ToggleGroupItem value="yes">Yes</ToggleGroupItem>
          <ToggleGroupItem value="no">No</ToggleGroupItem>
        </ToggleGroup>
      </div>

      <Separator orientation="vertical" className="hidden h-6 sm:block" />

      <Popover>
        <PopoverTrigger
          render={
            <Button variant="outline" className="min-w-40 justify-start">
              <CalendarIcon data-icon="inline-start" />
              {formatDateRangeLabel(filters)}
            </Button>
          }
        />
        <PopoverContent className="w-auto p-0" align="start">
          <div className="flex flex-col gap-2 p-2">
            <Calendar
              mode="range"
              locale={cs}
              selected={dateRange}
              onSelect={(range) => {
                const dates = dateRangeToFilterStrings(range);
                onFiltersChange({ ...filters, ...dates });
              }}
              numberOfMonths={2}
            />
            <Button
              variant="ghost"
              size="sm"
              className="w-full"
              onClick={() =>
                onFiltersChange({
                  ...filters,
                  paymentDateFrom: "",
                  paymentDateTo: "",
                })
              }
            >
              <FilterXIcon data-icon="inline-start" />
              Clear dates
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}