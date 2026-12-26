"use client";

import * as React from "react";
import {
  CalendarDaysIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react";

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
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ScheduleForm,
  draftForTarget,
  type ScheduleFormTarget,
  type ScheduleSavedResult,
} from "@/components/schedule/schedule-form";
import { ScheduleGantt } from "@/components/schedule/schedule-gantt";
import { ApiError } from "@/lib/api";
import { listBudgetItems, type BudgetItem } from "@/lib/budget";
import {
  deleteSchedulePhase,
  deleteScheduleTrade,
  emptyScheduleDraft,
  getSchedule,
  type ScheduleFormDraft,
  type SchedulePhase,
  type ScheduleTrade,
} from "@/lib/schedule";

function ScheduleListSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <Skeleton className="h-5 w-40" />
      {Array.from({ length: 4 }, (_, index) => (
        <Skeleton key={index} className="h-10 w-full" />
      ))}
    </div>
  );
}

function statusLabel(status: string): string {
  if (status === "in_progress") {
    return "In progress";
  }
  if (status === "done") {
    return "Done";
  }
  return "Not started";
}

type DeleteTarget =
  | { kind: "phase"; phase: SchedulePhase }
  | { kind: "trade"; trade: ScheduleTrade };

export function SchedulePage() {
  const [phases, setPhases] = React.useState<SchedulePhase[]>([]);
  const [budgetItems, setBudgetItems] = React.useState<BudgetItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [fetchError, setFetchError] = React.useState<string | null>(null);

  const [formTarget, setFormTarget] = React.useState<ScheduleFormTarget>({
    kind: "none",
  });
  const [draft, setDraft] =
    React.useState<ScheduleFormDraft>(emptyScheduleDraft);
  const [selectedPhaseId, setSelectedPhaseId] = React.useState<number | null>(
    null,
  );
  const [selectedTradeId, setSelectedTradeId] = React.useState<number | null>(
    null,
  );
  const [collapsedListPhaseIds, setCollapsedListPhaseIds] = React.useState<
    ReadonlySet<number>
  >(() => new Set());
  const [collapsedPhaseIds, setCollapsedPhaseIds] = React.useState<
    ReadonlySet<number>
  >(() => new Set());

  const [deleteTarget, setDeleteTarget] = React.useState<DeleteTarget | null>(
    null,
  );
  const [deletePending, setDeletePending] = React.useState(false);
  const [deleteError, setDeleteError] = React.useState<string | null>(null);
  const [saveMessage, setSaveMessage] = React.useState<string | null>(null);

  const reloadSchedule = React.useCallback(async () => {
    const schedule = await getSchedule();
    setPhases(schedule.phases);
    return schedule.phases;
  }, []);

  const reloadAll = React.useCallback(async () => {
    const [schedule, budget] = await Promise.all([
      getSchedule(),
      listBudgetItems(),
    ]);
    setPhases(schedule.phases);
    setBudgetItems(budget.items);
    return schedule.phases;
  }, []);

  const loadPage = React.useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const [schedule, budget] = await Promise.all([
        getSchedule(),
        listBudgetItems(),
      ]);
      setPhases(schedule.phases);
      setBudgetItems(budget.items);
    } catch (error) {
      if (error instanceof ApiError) {
        setFetchError(error.message);
      } else {
        setFetchError("Request failed.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadPage();
  }, [loadPage]);

  const showContent = !loading && fetchError === null;

  const phaseCount = phases.length;
  const inProgressPhaseCount = React.useMemo(
    () => phases.filter((phase) => phase.status === "in_progress").length,
    [phases],
  );

  function openNewPhase() {
    setSaveMessage(null);
    setFormTarget({ kind: "new-phase" });
    setDraft(emptyScheduleDraft());
    setSelectedPhaseId(null);
    setSelectedTradeId(null);
  }

  function openEditPhase(phase: SchedulePhase) {
    setSaveMessage(null);
    setFormTarget({ kind: "phase", phase });
    setDraft(draftForTarget({ kind: "phase", phase }));
    setSelectedPhaseId(phase.id);
    setSelectedTradeId(null);
  }

  function openNewTrade(phase: SchedulePhase) {
    setSaveMessage(null);
    setFormTarget({ kind: "new-trade", phaseId: phase.id });
    setDraft(emptyScheduleDraft());
    setSelectedPhaseId(phase.id);
    setSelectedTradeId(null);
  }

  function openEditTrade(trade: ScheduleTrade) {
    setSaveMessage(null);
    setFormTarget({ kind: "trade", trade });
    setDraft(draftForTarget({ kind: "trade", trade }));
    setSelectedPhaseId(trade.phase_id);
    setSelectedTradeId(trade.id);
  }

  function selectTradeFromGantt(tradeId: number) {
    for (const phase of phases) {
      const trade = phase.trades.find((row) => row.id === tradeId);
      if (trade !== undefined) {
        openEditTrade(trade);
        return;
      }
    }
  }

  async function handleSaved(result: ScheduleSavedResult) {
    const nextPhases = await reloadAll();
    setSaveMessage(result.kind === "phase" ? "Phase saved" : "Trade saved");

    const rowId = result.row.id;
    if (result.kind === "phase") {
      const refreshed = nextPhases.find((row) => row.id === rowId);
      if (refreshed !== undefined) {
        setFormTarget({ kind: "phase", phase: refreshed });
        setDraft(draftForTarget({ kind: "phase", phase: refreshed }));
        setSelectedPhaseId(refreshed.id);
        setSelectedTradeId(null);
      }
      return;
    }

    setFormTarget({ kind: "none" });
    setDraft(emptyScheduleDraft());
    setSelectedPhaseId(null);
    setSelectedTradeId(null);
  }

  async function confirmDelete() {
    if (deleteTarget === null) {
      return;
    }
    setDeletePending(true);
    setDeleteError(null);
    try {
      if (deleteTarget.kind === "phase") {
        await deleteSchedulePhase(deleteTarget.phase.id);
        if (
          formTarget.kind === "phase" &&
          formTarget.phase.id === deleteTarget.phase.id
        ) {
          setFormTarget({ kind: "none" });
          setDraft(emptyScheduleDraft());
        }
        if (selectedPhaseId === deleteTarget.phase.id) {
          setSelectedPhaseId(null);
          setSelectedTradeId(null);
        }
      } else {
        await deleteScheduleTrade(deleteTarget.trade.id);
        if (
          formTarget.kind === "trade" &&
          formTarget.trade.id === deleteTarget.trade.id
        ) {
          setFormTarget({ kind: "none" });
          setDraft(emptyScheduleDraft());
        }
        if (selectedTradeId === deleteTarget.trade.id) {
          setSelectedTradeId(null);
        }
      }
      setDeleteTarget(null);
      await reloadSchedule();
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

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Schedule</h1>
          {loading ? (
            <Skeleton className="h-4 w-56 max-w-full" />
          ) : fetchError !== null ? (
            <p className="text-sm text-muted-foreground">Build schedule.</p>
          ) : phaseCount === 0 ? (
            <p className="text-sm text-muted-foreground">No phases yet.</p>
          ) : (
            <p className="text-sm text-muted-foreground">
              {phaseCount} phase{phaseCount === 1 ? "" : "s"}
              {inProgressPhaseCount > 0
                ? ` · ${inProgressPhaseCount} in progress`
                : ""}
              .
            </p>
          )}
        </div>
        {showContent ? (
          <Button type="button" className="shrink-0" onClick={openNewPhase}>
            <PlusIcon />
            New phase
          </Button>
        ) : null}
      </div>

      {fetchError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not load schedule</AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-2">
            <span>{fetchError}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                void loadPage();
              }}
            >
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {saveMessage ? (
        <p className="text-sm text-muted-foreground" role="status">
          {saveMessage}
        </p>
      ) : null}

      {deleteError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not delete</AlertTitle>
          <AlertDescription>{deleteError}</AlertDescription>
        </Alert>
      ) : null}

      {loading ? <ScheduleListSkeleton /> : null}

      {showContent ? (
        <div className="flex flex-col gap-6">
          <div className="flex min-w-0 flex-col gap-6">
            <section className="flex flex-col gap-3">
              <p className="text-sm font-medium">Phases and trades</p>
              {phases.length === 0 ? (
                <Empty className="border border-dashed">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <CalendarDaysIcon />
                    </EmptyMedia>
                    <EmptyTitle>No phases yet</EmptyTitle>
                    <EmptyDescription>
                      Add a phase with planned dates, then add trades under it.
                    </EmptyDescription>
                  </EmptyHeader>
                  <Button type="button" onClick={openNewPhase}>
                    <PlusIcon />
                    New phase
                  </Button>
                </Empty>
              ) : (
                <ul className="flex flex-col gap-2">
                  {phases.map((phase) => {
                    const phaseSelected = selectedPhaseId === phase.id;
                    const phaseCollapsed = collapsedListPhaseIds.has(phase.id);
                    return (
                      <li key={phase.id} className="flex flex-col gap-1">
                        <div
                          className={`flex flex-wrap items-center gap-2 rounded-lg border p-3 ${
                            phaseSelected && selectedTradeId === null
                              ? "border-primary bg-accent/40"
                              : ""
                          }`}
                        >
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-expanded={!phaseCollapsed}
                            aria-label={
                              phaseCollapsed
                                ? `Show trades in ${phase.name}`
                                : `Hide trades in ${phase.name}`
                            }
                            onClick={() => {
                              setCollapsedListPhaseIds((current) => {
                                const next = new Set(current);
                                if (next.has(phase.id)) {
                                  next.delete(phase.id);
                                } else {
                                  next.add(phase.id);
                                }
                                return next;
                              });
                            }}
                          >
                            {phaseCollapsed ? (
                              <ChevronRightIcon />
                            ) : (
                              <ChevronDownIcon />
                            )}
                          </Button>
                          <button
                            type="button"
                            className="min-w-0 flex-1 text-left text-sm font-medium"
                            onClick={() => openEditPhase(phase)}
                          >
                            {phase.name}
                          </button>
                          <span className="text-xs text-muted-foreground">
                            {statusLabel(phase.status)}
                          </span>
                          <div className="flex gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Add trade to ${phase.name}`}
                              onClick={() => openNewTrade(phase)}
                            >
                              <PlusIcon />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Edit ${phase.name}`}
                              onClick={() => openEditPhase(phase)}
                            >
                              <PencilIcon />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Delete ${phase.name}`}
                              onClick={() =>
                                setDeleteTarget({ kind: "phase", phase })
                              }
                            >
                              <Trash2Icon />
                            </Button>
                          </div>
                        </div>
                        {!phaseCollapsed && phase.trades.length > 0 ? (
                          <ul className="ml-4 flex flex-col gap-1 border-l pl-3">
                            {phase.trades.map((trade) => {
                              const tradeSelected =
                                selectedTradeId === trade.id;
                              return (
                                <li key={trade.id}>
                                  <div
                                    className={`flex flex-wrap items-center gap-2 rounded-lg border p-2 ${
                                      tradeSelected
                                        ? "border-primary bg-accent/40"
                                        : ""
                                    }`}
                                  >
                                    <button
                                      type="button"
                                      className="min-w-0 flex-1 text-left text-sm"
                                      onClick={() => openEditTrade(trade)}
                                    >
                                      {trade.name}
                                    </button>
                                    <span className="text-xs text-muted-foreground">
                                      {statusLabel(trade.status)}
                                    </span>
                                    <div className="flex gap-1">
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon-sm"
                                        aria-label={`Edit ${trade.name}`}
                                        onClick={() => openEditTrade(trade)}
                                      >
                                        <PencilIcon />
                                      </Button>
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon-sm"
                                        aria-label={`Delete ${trade.name}`}
                                        onClick={() =>
                                          setDeleteTarget({
                                            kind: "trade",
                                            trade,
                                          })
                                        }
                                      >
                                        <Trash2Icon />
                                      </Button>
                                    </div>
                                  </div>
                                </li>
                              );
                            })}
                          </ul>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {formTarget.kind !== "none" || phases.length === 0 ? (
              <section className="rounded-lg border p-4">
                <ScheduleForm
                  target={formTarget}
                  draft={draft}
                  onDraftChange={setDraft}
                  budgetItems={budgetItems}
                  onSaved={handleSaved}
                  onCancel={() => {
                    setSaveMessage(null);
                    setFormTarget({ kind: "none" });
                    setDraft(emptyScheduleDraft());
                    setSelectedPhaseId(null);
                    setSelectedTradeId(null);
                  }}
                />
              </section>
            ) : null}
          </div>

          <div className="flex min-h-96 min-w-0 flex-col">
            <ScheduleGantt
              phases={phases}
              formTarget={formTarget}
              draft={draft}
              onSelectTrade={selectTradeFromGantt}
            />
          </div>
        </div>
      ) : null}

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
            <AlertDialogTitle>
              {deleteTarget?.kind === "trade"
                ? "Delete trade?"
                : "Delete phase?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget?.kind === "phase"
                ? `Remove ${deleteTarget.phase.name} and all trades under it. This cannot be undone.`
                : deleteTarget?.kind === "trade"
                  ? `Remove ${deleteTarget.trade.name}. This cannot be undone.`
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
