"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import {
  Timeline,
  type GanttRow,
  type GanttTask,
  type GanttZoom,
} from "frappe-gantt/timeline";
import "frappe-gantt/timeline.css";

import { Button } from "@/components/ui/button";
import type { SchedulePhase } from "@/lib/schedule";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildTasks(phases: SchedulePhase[]): GanttTask[] {
  const tasks: GanttTask[] = [];
  for (const phase of phases) {
    for (const trade of phase.trades) {
      const task: GanttTask = {
        id: `trade-${trade.id}`,
        name: trade.name,
        start: trade.planned_start,
        end: trade.planned_end,
      };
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

function buildRows(phases: SchedulePhase[], tasks: GanttTask[]): GanttRow[] {
  const taskById = new Map(tasks.map((task) => [task.id, task]));
  const rows: GanttRow[] = [];
  for (const phase of phases) {
    rows.push({
      type: "group",
      key: `phase-${phase.id}`,
      open: true,
      label_html: escapeHtml(phase.name),
      span: {
        start: phase.planned_start,
        end: phase.planned_end,
      },
    });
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

const DARK_GANTT_VARS: Record<string, string> = {
  "--bg-color": "#1a1f1c",
  "--border-color": "#3d4540",
  "--ink-gray-3": "#a8b0ab",
  "--ink-gray-4": "#8f9792",
  "--ink-gray-5": "#7a827d",
  "--ink-gray-6": "#c4cbc6",
  "--ink-gray-7": "#d8deda",
  "--ink-gray-8": "#e8ece9",
  "--ink-gray-9": "#f4f6f5",
  "--surface-gray-1": "#222825",
  "--surface-gray-2": "#2a302c",
  "--surface-gray-3": "#333a36",
  "--surface-gray-4": "#3d4540",
  "--surface-gray-5": "#4a534e",
  "--outline-gray-3": "#4a534e",
  "--outline-gray-4": "#5c6660",
  "--ink-blue-6": "#8ec5f7",
  "--surface-blue-3": "#243e5c",
  "--surface-blue-4": "#1d4f86",
  "--surface-blue-5": "#2f6fad",
  "--surface-blue-7": "#7eb6ef",
  "--outline-blue-5": "#5aa7e8",
  "--ink-green-6": "#8ee0c0",
  "--surface-green-3": "#1e4634",
  "--surface-green-4": "#1f6b45",
  "--surface-green-5": "#2d8a5a",
  "--surface-green-7": "#7ddeb4",
  "--outline-green-5": "#4cba86",
  "--ink-amber-9": "#f0c56e",
  "--surface-amber-2": "#3a3018",
  "--surface-amber-4": "#6b4e12",
  "--surface-amber-5": "#8a6418",
  "--surface-amber-7": "#e0b15a",
  "--outline-amber-5": "#d39a32",
  "--outline-amber-6": "#e0b15a",
  "--ink-red-5": "#f0a0a0",
  "--ink-red-7": "#f0b4b4",
  "--surface-red-4": "#6e2a2a",
  "--surface-red-5": "#8f3838",
  "--surface-red-7": "#f09090",
  "--outline-red-5": "#e06060",
};

type ScheduleGanttProps = {
  phases: SchedulePhase[];
  onSelectTrade: (tradeId: number) => void;
};

export function ScheduleGantt({ phases, onSelectTrade }: ScheduleGanttProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const timelineRef = React.useRef<Timeline | null>(null);
  const phasesRef = React.useRef(phases);
  const onSelectRef = React.useRef(onSelectTrade);
  const [zoom, setZoom] = React.useState<GanttZoom>("Month");
  const { resolvedTheme } = useTheme();

  phasesRef.current = phases;
  onSelectRef.current = onSelectTrade;

  React.useEffect(() => {
    const parent = containerRef.current;
    if (parent === null) {
      return;
    }

    const dark = resolvedTheme === "dark";
    parent.style.background = dark ? DARK_GANTT_VARS["--bg-color"] : "";
    for (const [key, value] of Object.entries(DARK_GANTT_VARS)) {
      if (dark) {
        parent.style.setProperty(key, value);
      } else {
        parent.style.removeProperty(key);
      }
    }
  }, [resolvedTheme]);

  React.useEffect(() => {
    const parent = containerRef.current;
    if (parent === null) {
      return;
    }

    const tasks = buildTasks(phases);
    const rows = () =>
      buildRows(phasesRef.current, buildTasks(phasesRef.current));

    if (timelineRef.current === null) {
      const timeline = new Timeline({
        parent,
        tasks,
        zoom: "Month",
        column_label: "Work",
        week_start: 1,
        show_links: false,
        get_rows: rows,
        get_empty: () => "No phases yet",
        on_select: (task) => {
          if (!task.id.startsWith("trade-")) {
            return;
          }
          const tradeId = Number(task.id.slice("trade-".length));
          if (Number.isFinite(tradeId)) {
            onSelectRef.current(tradeId);
          }
        },
      });
      timeline.render({ show: { date: tasks[0]?.start } });
      timelineRef.current = timeline;
    } else {
      timelineRef.current.set_tasks(tasks);
      timelineRef.current.render({ show: { date: tasks[0]?.start } });
    }
  }, [phases]);

  React.useEffect(() => {
    return () => {
      timelineRef.current?.destroy();
      timelineRef.current = null;
    };
  }, []);

  function changeZoom(next: GanttZoom) {
    setZoom(next);
    timelineRef.current?.set_zoom(next);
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
        className="min-h-96 w-full flex-1 rounded-lg border bg-background"
        style={{ height: "24rem", width: "100%" }}
      />
    </div>
  );
}
