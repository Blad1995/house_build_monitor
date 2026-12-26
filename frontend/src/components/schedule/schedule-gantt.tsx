"use client";

import * as React from "react";
import {
  Timeline,
  type GanttRow,
  type GanttTask,
  type GanttZoom,
} from "frappe-gantt/timeline";
import "frappe-gantt/timeline.css";

import { Button } from "@/components/ui/button";
import { weekStartDay } from "@/lib/locale";
import { todayIsoDate } from "@/lib/mortgages";
import type { ScheduleFormDraft, SchedulePhase } from "@/lib/schedule";
import type { ScheduleFormTarget } from "@/components/schedule/schedule-form";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const PREVIEW_PHASE_ID = -1;
const PREVIEW_TRADE_ID = -1;
const DEFAULT_ZOOM: GanttZoom = "Week";
const PHASE_COLOR_COUNT = 5;

const PHASE_BAR_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
] as const;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function draftHasPlannedRange(draft: ScheduleFormDraft): boolean {
  return ISO_DATE.test(draft.planned_start) && ISO_DATE.test(draft.planned_end);
}

function applyDraftOverlay(
  phases: SchedulePhase[],
  target: ScheduleFormTarget,
  draft: ScheduleFormDraft,
): SchedulePhase[] {
  if (target.kind === "none" || !draftHasPlannedRange(draft)) {
    return phases;
  }

  const name = draft.name.trim() || "Untitled";

  if (target.kind === "new-phase") {
    return [
      ...phases,
      {
        id: PREVIEW_PHASE_ID,
        name,
        sort_order: 0,
        planned_start: draft.planned_start,
        planned_end: draft.planned_end,
        actual_start: null,
        actual_end: null,
        status: draft.status,
        budget_links: [],
        trades: [],
      },
    ];
  }

  if (target.kind === "phase") {
    return phases.map((phase) =>
      phase.id === target.phase.id
        ? {
            ...phase,
            name,
            planned_start: draft.planned_start,
            planned_end: draft.planned_end,
            status: draft.status,
          }
        : phase,
    );
  }

  if (target.kind === "new-trade") {
    return phases.map((phase) => {
      if (phase.id !== target.phaseId) {
        return phase;
      }
      return {
        ...phase,
        trades: [
          ...phase.trades,
          {
            id: PREVIEW_TRADE_ID,
            phase_id: phase.id,
            name,
            sort_order: 0,
            planned_start: draft.planned_start,
            planned_end: draft.planned_end,
            actual_start: null,
            actual_end: null,
            status: draft.status,
            budget_links: [],
          },
        ],
      };
    });
  }

  if (target.kind === "trade") {
    return phases.map((phase) => ({
      ...phase,
      trades: phase.trades.map((trade) =>
        trade.id === target.trade.id
          ? {
              ...trade,
              name,
              planned_start: draft.planned_start,
              planned_end: draft.planned_end,
              status: draft.status,
            }
          : trade,
      ),
    }));
  }

  return phases;
}

function collectScheduleDates(phases: SchedulePhase[]): string[] {
  const dates: string[] = [];
  for (const phase of phases) {
    dates.push(phase.planned_start, phase.planned_end);
    for (const trade of phase.trades) {
      dates.push(trade.planned_start, trade.planned_end);
    }
  }
  return dates;
}

function centerIsoDate(dates: string[]): string | undefined {
  if (dates.length === 0) {
    return undefined;
  }
  const sorted = [...dates].sort();
  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  if (min === undefined || max === undefined) {
    return undefined;
  }
  if (min === max) {
    return min;
  }
  const minMs = Date.parse(`${min}T00:00:00`);
  const maxMs = Date.parse(`${max}T00:00:00`);
  const mid = new Date((minMs + maxMs) / 2);
  const year = mid.getFullYear();
  const month = String(mid.getMonth() + 1).padStart(2, "0");
  const day = String(mid.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function inProgressPlannedRanges(
  phases: SchedulePhase[],
): { start: string; end: string }[] {
  const fromTrades: { start: string; end: string }[] = [];
  for (const phase of phases) {
    for (const trade of phase.trades) {
      if (trade.status === "in_progress") {
        fromTrades.push({
          start: trade.planned_start,
          end: trade.planned_end,
        });
      }
    }
  }
  if (fromTrades.length > 0) {
    return fromTrades;
  }
  const fromPhases: { start: string; end: string }[] = [];
  for (const phase of phases) {
    if (phase.status === "in_progress") {
      fromPhases.push({
        start: phase.planned_start,
        end: phase.planned_end,
      });
    }
  }
  return fromPhases;
}

/** Initial viewport center: today if in range, else in-progress work, else schedule midpoint. */
function initialTimelineCenterDate(
  phases: SchedulePhase[],
): string | undefined {
  const allDates = collectScheduleDates(phases);
  if (allDates.length === 0) {
    return undefined;
  }
  const sorted = [...allDates].sort();
  const rangeMin = sorted[0];
  const rangeMax = sorted[sorted.length - 1];
  if (rangeMin === undefined || rangeMax === undefined) {
    return undefined;
  }

  const today = todayIsoDate();
  if (today >= rangeMin && today <= rangeMax) {
    return today;
  }

  const inProgress = inProgressPlannedRanges(phases);
  if (inProgress.length > 0) {
    const starts = inProgress.map((row) => row.start).sort();
    const ends = inProgress.map((row) => row.end).sort();
    const ipMin = starts[0];
    const ipMax = ends[ends.length - 1];
    if (ipMin !== undefined && ipMax !== undefined) {
      return centerIsoDate([ipMin, ipMax]);
    }
  }

  return centerIsoDate(allDates);
}

function phaseColorClass(phaseIndex: number): string {
  return `color-phase phase-${phaseIndex % PHASE_COLOR_COUNT}`;
}

function paintPhaseLines(parent: HTMLElement) {
  const groups = parent.querySelectorAll(".gantt-group-row");
  groups.forEach((row, index) => {
    const color = PHASE_BAR_COLORS[index % PHASE_BAR_COLORS.length];
    row.querySelectorAll(".gantt-rollup").forEach((bar) => {
      if (bar instanceof HTMLElement) {
        bar.style.background = color;
      }
    });
  });
}

function buildTasks(phases: SchedulePhase[]): GanttTask[] {
  const tasks: GanttTask[] = [];
  for (const [phaseIndex, phase] of phases.entries()) {
    for (const trade of phase.trades) {
      const task: GanttTask & { custom_class?: string } = {
        id: `trade-${trade.id}`,
        name: trade.name,
        start: trade.planned_start,
        end: trade.planned_end,
        custom_class: phaseColorClass(phaseIndex),
      };
      if (trade.id === PREVIEW_TRADE_ID) {
        (task as GanttTask & { state: string }).state = "draft";
      }
      if (trade.status === "in_progress") {
        task.tone = "blue";
      }
      if (trade.status === "done") {
        task.done = true;
        task.tone = "green";
      }
      tasks.push(task);
    }
  }
  return tasks;
}

function buildRows(
  phases: SchedulePhase[],
  tasks: GanttTask[],
  collapsedPhaseIds: ReadonlySet<number>,
): GanttRow[] {
  const taskById = new Map(tasks.map((task) => [task.id, task]));
  const rows: GanttRow[] = [];
  for (const phase of phases) {
    const key = `phase-${phase.id}`;
    const open = !collapsedPhaseIds.has(phase.id);
    rows.push({
      type: "group",
      key,
      open,
      label_html: escapeHtml(phase.name),
      span: {
        start: phase.planned_start,
        end: phase.planned_end,
      },
    });
    if (!open) {
      continue;
    }
    for (const trade of phase.trades) {
      const task = taskById.get(`trade-${trade.id}`);
      if (task !== undefined) {
        rows.push({
          type: "task",
          task,
          group: `phase-${phase.id}`,
        });
      }
    }
  }
  return rows;
}

type TimelineRenderOptions = Parameters<Timeline["render"]>[0] & {
  keep_scroll?: boolean;
};

function phaseIdFromGroupKey(key: string): number | null {
  if (!key.startsWith("phase-")) {
    return null;
  }
  const phaseId = Number(key.slice("phase-".length));
  return Number.isFinite(phaseId) ? phaseId : null;
}

type ScheduleGanttProps = {
  phases: SchedulePhase[];
  formTarget: ScheduleFormTarget;
  draft: ScheduleFormDraft;
  onSelectTrade: (tradeId: number) => void;
};

export function ScheduleGantt({
  phases,
  formTarget,
  draft,
  onSelectTrade,
}: ScheduleGanttProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const timelineRef = React.useRef<Timeline | null>(null);
  const phasesRef = React.useRef(phases);
  const formTargetRef = React.useRef(formTarget);
  const draftRef = React.useRef(draft);
  const onSelectRef = React.useRef(onSelectTrade);
  const collapsedRef = React.useRef<Set<number>>(new Set());
  const [zoom, setZoom] = React.useState<GanttZoom>(DEFAULT_ZOOM);

  const displayPhases = React.useMemo(
    () => applyDraftOverlay(phases, formTarget, draft),
    [phases, formTarget, draft],
  );

  phasesRef.current = displayPhases;
  formTargetRef.current = formTarget;
  draftRef.current = draft;
  onSelectRef.current = onSelectTrade;

  const showDate = React.useMemo(
    () => initialTimelineCenterDate(displayPhases),
    [displayPhases],
  );

  React.useEffect(() => {
    const parent = containerRef.current;
    if (parent === null || displayPhases.length === 0) {
      return;
    }

    const tasks = buildTasks(displayPhases);
    const rows = () =>
      buildRows(
        phasesRef.current,
        buildTasks(phasesRef.current),
        collapsedRef.current,
      );

    const renderShow =
      showDate !== undefined
        ? { date: showDate, where: "center" as const }
        : undefined;

    if (timelineRef.current === null) {
      const timeline = new Timeline({
        parent,
        tasks,
        zoom: DEFAULT_ZOOM,
        column_label: "Work",
        week_start: weekStartDay(),
        show_links: false,
        get_rows: rows,
        get_empty: () => "No phases yet",
        on_toggle_group: (key: string) => {
          const phaseId = phaseIdFromGroupKey(key);
          if (phaseId === null) {
            return;
          }
          const collapsed = collapsedRef.current;
          if (collapsed.has(phaseId)) {
            collapsed.delete(phaseId);
          } else {
            collapsed.add(phaseId);
          }
          redrawCollapsed();
        },
        on_toggle_all: () => {
          const phaseIds = phasesRef.current.map((phase) => phase.id);
          const allOpen = phaseIds.every(
            (phaseId) => !collapsedRef.current.has(phaseId),
          );
          collapsedRef.current = new Set(allOpen ? phaseIds : []);
          redrawCollapsed();
        },
        on_select: (task) => {
          if (!task.id.startsWith("trade-")) {
            return;
          }
          const tradeId = Number(task.id.slice("trade-".length));
          if (!Number.isFinite(tradeId) || tradeId === PREVIEW_TRADE_ID) {
            return;
          }
          onSelectRef.current(tradeId);
        },
      } as ConstructorParameters<typeof Timeline>[0]);
      timeline.render(renderShow !== undefined ? { show: renderShow } : {});
      timelineRef.current = timeline;
    } else {
      timelineRef.current.set_tasks(tasks);
      timelineRef.current.render(
        renderShow !== undefined ? { show: renderShow } : {},
      );
    }
    paintPhaseLines(parent);
  }, [displayPhases, showDate]);

  function redrawCollapsed() {
    const timeline = timelineRef.current;
    const parent = containerRef.current;
    if (timeline === null || parent === null) {
      return;
    }
    timeline.render({ keep_scroll: true } as TimelineRenderOptions);
    paintPhaseLines(parent);
  }

  React.useEffect(() => {
    return () => {
      timelineRef.current?.destroy();
      timelineRef.current = null;
    };
  }, []);

  function changeZoom(next: GanttZoom) {
    setZoom(next);
    timelineRef.current?.set_zoom(next);
    const parent = containerRef.current;
    if (parent !== null) {
      requestAnimationFrame(() => paintPhaseLines(parent));
    }
  }

  if (displayPhases.length === 0) {
    return null;
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-medium">Timeline</p>
        <div className="flex gap-1">
          {(["Day", "Week", "Month"] as const).map((level) => (
            <Button
              key={level}
              type="button"
              size="sm"
              variant={zoom === level ? "default" : "outline"}
              onClick={() => changeZoom(level)}
            >
              {level}
            </Button>
          ))}
        </div>
      </div>
      <div
        ref={containerRef}
        className="schedule-gantt min-h-96 w-full flex-1 rounded-lg border bg-background"
        style={{ height: "24rem", width: "100%" }}
      />
    </div>
  );
}
