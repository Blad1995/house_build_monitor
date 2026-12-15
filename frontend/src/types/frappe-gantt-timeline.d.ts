declare module "frappe-gantt/timeline" {
  export type GanttTask = {
    id: string;
    name: string;
    start: string;
    end: string;
    tone?: string;
    done?: boolean;
    editable?: boolean;
    progress?: number;
    depends_on?: string[];
  };

  export type GanttZoom = "Hour" | "Day" | "Week" | "Month";

  export class Timeline {
    constructor(opts: {
      parent: HTMLElement;
      tasks: GanttTask[];
      zoom?: GanttZoom;
      column_label?: string;
      week_start?: number;
      show_links?: boolean;
      get_rows?: () => unknown[];
      get_empty?: () => string;
      on_select?: (task: GanttTask) => void;
    });

    render(opts?: { show?: { date?: string } }): void;
    destroy(): void;
    set_tasks(tasks: GanttTask[], opts?: { keep_rows?: boolean }): void;
    set_zoom(zoom: GanttZoom): void;
  }
}

declare module "frappe-gantt/timeline.css";
