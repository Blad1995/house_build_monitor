"use client";

import * as React from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { SchedulePhase } from "@/lib/schedule";

const PHASE_NONE = "__none__";
const TRADE_NONE = "__none__";

export type BulkFileDraft = {
  place: string;
  phaseId: number | null;
  tradeId: number | null;
};

type PhotoBulkFileBarProps = {
  selectedCount: number;
  phases: SchedulePhase[];
  placeSuggestions: string[];
  draft: BulkFileDraft;
  applying: boolean;
  onDraftChange: (draft: BulkFileDraft) => void;
  onApply: () => void;
  onClearSelection: () => void;
};

export function emptyBulkFileDraft(): BulkFileDraft {
  return {
    place: "",
    phaseId: null,
    tradeId: null,
  };
}

export function PhotoBulkFileBar({
  selectedCount,
  phases,
  placeSuggestions,
  draft,
  applying,
  onDraftChange,
  onApply,
  onClearSelection,
}: PhotoBulkFileBarProps) {
  const phaseSelectItems = React.useMemo(() => {
    const items: Record<string, string> = { [PHASE_NONE]: "No phase" };
    for (const phase of phases) {
      items[String(phase.id)] = phase.name;
    }
    return items;
  }, [phases]);

  const selectedPhase = React.useMemo(() => {
    if (draft.phaseId === null) {
      return null;
    }
    return phases.find((phase) => phase.id === draft.phaseId) ?? null;
  }, [draft.phaseId, phases]);

  const tradeSelectItems = React.useMemo(() => {
    const items: Record<string, string> = { [TRADE_NONE]: "No trade" };
    if (selectedPhase !== null) {
      for (const trade of selectedPhase.trades) {
        items[String(trade.id)] = trade.name;
      }
    }
    return items;
  }, [selectedPhase]);

  const phaseValue =
    draft.phaseId === null ? PHASE_NONE : String(draft.phaseId);
  const tradeValue =
    draft.tradeId === null ? TRADE_NONE : String(draft.tradeId);
  const tradeDisabled = applying || draft.phaseId === null;

  function setPhaseId(phaseId: number | null) {
    let tradeId = draft.tradeId;
    if (phaseId === null) {
      tradeId = null;
    } else if (tradeId !== null) {
      const phase = phases.find((item) => item.id === phaseId);
      if (
        phase === undefined ||
        !phase.trades.some((trade) => trade.id === tradeId)
      ) {
        tradeId = null;
      }
    }
    onDraftChange({ ...draft, phaseId, tradeId });
  }

  function setTradeId(tradeId: number | null) {
    onDraftChange({ ...draft, tradeId });
  }

  return (
    <div
      className="flex flex-col gap-4 rounded-lg border bg-muted/30 p-4 sm:flex-row sm:flex-wrap sm:items-end"
      role="region"
      aria-label="Bulk file selected photos"
    >
      <p className="w-full text-sm font-medium sm:w-auto sm:flex-1">
        {selectedCount} photo{selectedCount === 1 ? "" : "s"} selected
      </p>

      <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:max-w-xs">
        <label
          htmlFor="photo-bulk-place"
          className="text-sm font-medium leading-none"
        >
          Place
        </label>
        <Input
          id="photo-bulk-place"
          list="photo-bulk-place-suggestions"
          maxLength={100}
          value={draft.place}
          disabled={applying}
          onChange={(event) =>
            onDraftChange({ ...draft, place: event.target.value })
          }
        />
        <datalist id="photo-bulk-place-suggestions">
          {placeSuggestions.map((place) => (
            <option key={place} value={place} />
          ))}
        </datalist>
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:max-w-xs">
        <label
          htmlFor="photo-bulk-phase"
          className="text-sm font-medium leading-none"
        >
          Phase
        </label>
        <Select
          value={phaseValue}
          items={phaseSelectItems}
          disabled={applying}
          onValueChange={(value) => {
            if (value === null) {
              return;
            }
            setPhaseId(value === PHASE_NONE ? null : Number(value));
          }}
        >
          <SelectTrigger id="photo-bulk-phase" className="w-full">
            <SelectValue placeholder="Select phase" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={PHASE_NONE}>No phase</SelectItem>
            {phases.map((phase) => (
              <SelectItem key={phase.id} value={String(phase.id)}>
                {phase.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:max-w-xs">
        <label
          htmlFor="photo-bulk-trade"
          className="text-sm font-medium leading-none"
        >
          Trade
        </label>
        <Select
          value={tradeValue}
          items={tradeSelectItems}
          disabled={tradeDisabled}
          onValueChange={(value) => {
            if (value === null) {
              return;
            }
            setTradeId(value === TRADE_NONE ? null : Number(value));
          }}
        >
          <SelectTrigger id="photo-bulk-trade" className="w-full">
            <SelectValue placeholder="Select trade" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TRADE_NONE}>No trade</SelectItem>
            {selectedPhase?.trades.map((trade) => (
              <SelectItem key={trade.id} value={String(trade.id)}>
                {trade.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {draft.phaseId === null ? (
          <p className="text-xs text-muted-foreground">Choose a phase first.</p>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-2 sm:pb-0.5">
        <Button
          type="button"
          disabled={applying || selectedCount === 0}
          onClick={() => void onApply()}
        >
          {applying ? "Applying…" : "Apply"}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={applying}
          onClick={onClearSelection}
        >
          Clear selection
        </Button>
      </div>
    </div>
  );
}
