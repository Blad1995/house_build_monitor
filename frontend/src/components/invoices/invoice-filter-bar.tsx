"use client";

import * as React from "react";
import { format } from "date-fns";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { apiGet } from "@/lib/api";
import { dateFnsLocale, compareByLocale, weekStartDay } from "@/lib/locale";
import { formatPaymentDate } from "@/lib/invoice-display";
import {
  PAID_STATUS_OPTIONS,
  type InvoiceFilters,
  type MortgageFilter,
} from "@/lib/invoice-filters";
import type { Supplier } from "@/lib/invoices";

function toggleGroupValue<T extends string>(current: T, values: T[]): T {
  if (values.length === 0) {
    return current;
  }
  return values[values.length - 1] ?? current;
}

function sortedSuppliers(suppliers: Supplier[]): Supplier[] {
  return [...suppliers].sort((a, b) => compareByLocale(a.name, b.name));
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
  const [suppliers, setSuppliers] = React.useState<Supplier[]>([]);

  React.useEffect(() => {
    let cancelled = false;

    async function loadSuppliers() {
      try {
        const data = await apiGet<Supplier[]>("/suppliers");
        if (!cancelled) {
          setSuppliers(data);
        }
      } catch {
        if (!cancelled) {
          setSuppliers([]);
        }
      }
    }

    void loadSuppliers();
    return () => {
      cancelled = true;
    };
  }, []);

  const supplierRows = sortedSuppliers(suppliers);
  const supplierValue =
    filters.supplierId === null ? "all" : String(filters.supplierId);
  const supplierItems: Record<string, string> = { all: "All suppliers" };
  for (const supplier of supplierRows) {
    supplierItems[String(supplier.id)] = supplier.name;
  }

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

      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="outline" className="min-w-32 justify-between">
              Paid status
              {filters.selectedPaidStatuses.length > 0 ? (
                <Badge variant="secondary" className="ml-1">
                  {filters.selectedPaidStatuses.length}
                </Badge>
              ) : null}
              <ChevronDownIcon data-icon="inline-end" />
            </Button>
          }
        />
        <DropdownMenuContent className="w-48" align="start">
          <DropdownMenuGroup>
            {PAID_STATUS_OPTIONS.map((option) => (
              <DropdownMenuCheckboxItem
                key={option.value}
                checked={filters.selectedPaidStatuses.includes(option.value)}
                onCheckedChange={(checked) => {
                  onFiltersChange({
                    ...filters,
                    selectedPaidStatuses: checked
                      ? [...filters.selectedPaidStatuses, option.value]
                      : filters.selectedPaidStatuses.filter(
                          (status) => status !== option.value,
                        ),
                  });
                }}
              >
                {option.label}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>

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

      <PaymentDateBound
        label="From"
        value={filters.paymentDateFrom}
        ariaLabel="Payment date from"
        onChange={(paymentDateFrom) =>
          onFiltersChange({ ...filters, paymentDateFrom })
        }
      />
      <PaymentDateBound
        label="To"
        value={filters.paymentDateTo}
        ariaLabel="Payment date to"
        onChange={(paymentDateTo) =>
          onFiltersChange({ ...filters, paymentDateTo })
        }
      />

      <Separator orientation="vertical" className="hidden h-6 sm:block" />

      <div className="flex items-center gap-2">
        <span className="text-sm text-muted-foreground">Supplier</span>
        <Select
          value={supplierValue}
          items={supplierItems}
          onValueChange={(value) => {
            if (value === null) {
              return;
            }
            onFiltersChange({
              ...filters,
              supplierId: value === "all" ? null : Number(value),
            });
          }}
        >
          <SelectTrigger className="min-w-40" aria-label="Filter by supplier">
            <SelectValue placeholder="All suppliers" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All suppliers</SelectItem>
            {supplierRows.map((supplier) => (
              <SelectItem key={supplier.id} value={String(supplier.id)}>
                {supplier.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

function PaymentDateBound({
  label,
  value,
  ariaLabel,
  onChange,
}: {
  label: string;
  value: string;
  ariaLabel: string;
  onChange: (value: string) => void;
}) {
  const selected = value === "" ? undefined : new Date(`${value}T12:00:00`);

  return (
    <div className="flex items-center gap-2">
      <span className="text-sm text-muted-foreground">{label}</span>
      <Popover>
        <PopoverTrigger
          render={
            <Button
              variant="outline"
              className="min-w-36 justify-start"
              aria-label={ariaLabel}
            >
              <CalendarIcon data-icon="inline-start" />
              {value === "" ? "Any" : formatPaymentDate(value)}
            </Button>
          }
        />
        <PopoverContent className="w-auto p-0" align="start">
          <div className="flex flex-col gap-2 p-2">
            <Calendar
              mode="single"
              locale={dateFnsLocale()}
              weekStartsOn={weekStartDay()}
              selected={selected}
              onSelect={(date) => {
                onChange(date ? format(date, "yyyy-MM-dd") : "");
              }}
            />
            <Button
              variant="ghost"
              size="sm"
              className="w-full"
              onClick={() => onChange("")}
            >
              <FilterXIcon data-icon="inline-start" />
              Clear date
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
