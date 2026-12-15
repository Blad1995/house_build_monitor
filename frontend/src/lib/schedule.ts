import { apiDelete, apiGet, apiSend } from "@/lib/api";

export type ScheduleStatus = "not_started" | "in_progress" | "done";

export type ScheduleBudgetRef = {
  budget_item_id: number;
  name: string;
};

export type ScheduleTrade = {
  id: number;
  phase_id: number;
  name: string;
  sort_order: number;
  planned_start: string;
  planned_end: string;
  actual_start: string | null;
  actual_end: string | null;
  status: ScheduleStatus;
  budget_links: ScheduleBudgetRef[];
};

export type SchedulePhase = {
  id: number;
  name: string;
  sort_order: number;
  planned_start: string;
  planned_end: string;
  actual_start: string | null;
  actual_end: string | null;
  status: ScheduleStatus;
  budget_links: ScheduleBudgetRef[];
  trades: ScheduleTrade[];
};

export type Schedule = {
  phases: SchedulePhase[];
};

export type NewSchedulePhaseBody = {
  name: string;
  planned_start: string;
  planned_end: string;
  status?: ScheduleStatus;
  sort_order?: number;
  actual_start?: string | null;
  actual_end?: string | null;
};

export type NewScheduleTradeBody = {
  name: string;
  planned_start: string;
  planned_end: string;
  status?: ScheduleStatus;
  sort_order?: number;
  actual_start?: string | null;
  actual_end?: string | null;
};

export type ScheduleRowPatch = {
  name?: string;
  planned_start?: string;
  planned_end?: string;
  status?: ScheduleStatus;
  sort_order?: number;
  actual_start?: string | null;
  actual_end?: string | null;
};

export type ScheduleBudgetLinkBody = {
  budget_item_id: number;
};

export type ScheduleFormDraft = {
  name: string;
  planned_start: string;
  planned_end: string;
  actual_start: string;
  actual_end: string;
  status: ScheduleStatus;
  sort_order: string;
  budgetItemIds: Set<number>;
};

export type ScheduleFormField = keyof Omit<ScheduleFormDraft, "budgetItemIds">;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function todayIso(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function emptyScheduleDraft(): ScheduleFormDraft {
  const today = todayIso();
  return {
    name: "",
    planned_start: today,
    planned_end: today,
    actual_start: "",
    actual_end: "",
    status: "not_started",
    sort_order: "",
    budgetItemIds: new Set(),
  };
}

export function scheduleDraftFromPhase(
  phase: SchedulePhase,
): ScheduleFormDraft {
  return {
    name: phase.name,
    planned_start: phase.planned_start,
    planned_end: phase.planned_end,
    actual_start: phase.actual_start ?? "",
    actual_end: phase.actual_end ?? "",
    status: phase.status,
    sort_order: String(phase.sort_order),
    budgetItemIds: new Set(
      phase.budget_links.map((link) => link.budget_item_id),
    ),
  };
}

export function scheduleDraftFromTrade(
  trade: ScheduleTrade,
): ScheduleFormDraft {
  return {
    name: trade.name,
    planned_start: trade.planned_start,
    planned_end: trade.planned_end,
    actual_start: trade.actual_start ?? "",
    actual_end: trade.actual_end ?? "",
    status: trade.status,
    sort_order: String(trade.sort_order),
    budgetItemIds: new Set(
      trade.budget_links.map((link) => link.budget_item_id),
    ),
  };
}

function optionalIsoDate(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

function optionalSortOrder(value: string): number | undefined {
  const trimmed = value.trim();
  if (trimmed === "") {
    return undefined;
  }
  const parsed = Number(trimmed);
  if (!Number.isInteger(parsed) || parsed < 0) {
    return undefined;
  }
  return parsed;
}

export function validateScheduleDraft(
  draft: ScheduleFormDraft,
): Partial<Record<ScheduleFormField, string>> {
  const errors: Partial<Record<ScheduleFormField, string>> = {};
  const name = draft.name.trim();

  if (name === "") {
    errors.name = "Name is required.";
  } else if (name.length > 200) {
    errors.name = "Name must be at most 200 characters.";
  }

  if (!ISO_DATE.test(draft.planned_start)) {
    errors.planned_start = "Enter a valid planned start date.";
  }
  if (!ISO_DATE.test(draft.planned_end)) {
    errors.planned_end = "Enter a valid planned end date.";
  }

  const actualStart = draft.actual_start.trim();
  const actualEnd = draft.actual_end.trim();
  if (actualStart !== "" && !ISO_DATE.test(actualStart)) {
    errors.actual_start = "Enter a valid actual start date or leave empty.";
  }
  if (actualEnd !== "" && !ISO_DATE.test(actualEnd)) {
    errors.actual_end = "Enter a valid actual end date or leave empty.";
  }

  const sort = draft.sort_order.trim();
  if (sort !== "") {
    const parsed = Number(sort);
    if (!Number.isInteger(parsed) || parsed < 0) {
      errors.sort_order = "Sort order must be a whole number ≥ 0.";
    }
  }

  return errors;
}

export function buildNewPhaseBody(
  draft: ScheduleFormDraft,
): NewSchedulePhaseBody {
  const sortOrder = optionalSortOrder(draft.sort_order);
  const body: NewSchedulePhaseBody = {
    name: draft.name.trim(),
    planned_start: draft.planned_start,
    planned_end: draft.planned_end,
    status: draft.status,
    actual_start: optionalIsoDate(draft.actual_start),
    actual_end: optionalIsoDate(draft.actual_end),
  };
  if (sortOrder !== undefined) {
    body.sort_order = sortOrder;
  }
  return body;
}

export function buildNewTradeBody(
  draft: ScheduleFormDraft,
): NewScheduleTradeBody {
  const sortOrder = optionalSortOrder(draft.sort_order);
  const body: NewScheduleTradeBody = {
    name: draft.name.trim(),
    planned_start: draft.planned_start,
    planned_end: draft.planned_end,
    status: draft.status,
    actual_start: optionalIsoDate(draft.actual_start),
    actual_end: optionalIsoDate(draft.actual_end),
  };
  if (sortOrder !== undefined) {
    body.sort_order = sortOrder;
  }
  return body;
}

export function buildScheduleRowPatch(
  original: SchedulePhase | ScheduleTrade,
  draft: ScheduleFormDraft,
): ScheduleRowPatch {
  const patch: ScheduleRowPatch = {};
  const name = draft.name.trim();
  const actualStart = optionalIsoDate(draft.actual_start);
  const actualEnd = optionalIsoDate(draft.actual_end);
  const sortOrder = optionalSortOrder(draft.sort_order);

  if (name !== original.name) {
    patch.name = name;
  }
  if (draft.planned_start !== original.planned_start) {
    patch.planned_start = draft.planned_start;
  }
  if (draft.planned_end !== original.planned_end) {
    patch.planned_end = draft.planned_end;
  }
  if (draft.status !== original.status) {
    patch.status = draft.status;
  }
  if (actualStart !== original.actual_start) {
    patch.actual_start = actualStart;
  }
  if (actualEnd !== original.actual_end) {
    patch.actual_end = actualEnd;
  }
  if (sortOrder !== undefined && sortOrder !== original.sort_order) {
    patch.sort_order = sortOrder;
  }

  return patch;
}

export async function getSchedule(): Promise<Schedule> {
  return apiGet<Schedule>("/schedule");
}

export async function createSchedulePhase(
  body: NewSchedulePhaseBody,
): Promise<SchedulePhase> {
  return apiSend<SchedulePhase>("POST", "/schedule/phases", body);
}

export async function updateSchedulePhase(
  phaseId: number,
  body: ScheduleRowPatch,
): Promise<SchedulePhase> {
  return apiSend<SchedulePhase>("PATCH", `/schedule/phases/${phaseId}`, body);
}

export async function deleteSchedulePhase(phaseId: number): Promise<void> {
  await apiDelete(`/schedule/phases/${phaseId}`);
}

export async function createScheduleTrade(
  phaseId: number,
  body: NewScheduleTradeBody,
): Promise<ScheduleTrade> {
  return apiSend<ScheduleTrade>(
    "POST",
    `/schedule/phases/${phaseId}/trades`,
    body,
  );
}

export async function updateScheduleTrade(
  tradeId: number,
  body: ScheduleRowPatch,
): Promise<ScheduleTrade> {
  return apiSend<ScheduleTrade>("PATCH", `/schedule/trades/${tradeId}`, body);
}

export async function deleteScheduleTrade(tradeId: number): Promise<void> {
  await apiDelete(`/schedule/trades/${tradeId}`);
}

export async function linkPhaseBudget(
  phaseId: number,
  budgetItemId: number,
): Promise<SchedulePhase> {
  return apiSend<SchedulePhase>(
    "POST",
    `/schedule/phases/${phaseId}/budget-links`,
    {
      budget_item_id: budgetItemId,
    },
  );
}

export async function unlinkPhaseBudget(
  phaseId: number,
  budgetItemId: number,
): Promise<SchedulePhase> {
  const phase = await apiDelete<SchedulePhase>(
    `/schedule/phases/${phaseId}/budget-links/${budgetItemId}`,
  );
  if (phase === undefined) {
    throw new Error("Unlink did not return phase.");
  }
  return phase;
}

export async function linkTradeBudget(
  tradeId: number,
  budgetItemId: number,
): Promise<ScheduleTrade> {
  return apiSend<ScheduleTrade>(
    "POST",
    `/schedule/trades/${tradeId}/budget-links`,
    {
      budget_item_id: budgetItemId,
    },
  );
}

export async function unlinkTradeBudget(
  tradeId: number,
  budgetItemId: number,
): Promise<ScheduleTrade> {
  const trade = await apiDelete<ScheduleTrade>(
    `/schedule/trades/${tradeId}/budget-links/${budgetItemId}`,
  );
  if (trade === undefined) {
    throw new Error("Unlink did not return trade.");
  }
  return trade;
}

export async function syncPhaseBudgetLinks(
  phaseId: number,
  existing: ScheduleBudgetRef[],
  selected: Set<number>,
): Promise<void> {
  const existingIds = new Set(existing.map((link) => link.budget_item_id));
  for (const id of selected) {
    if (!existingIds.has(id)) {
      await linkPhaseBudget(phaseId, id);
    }
  }
  for (const link of existing) {
    if (!selected.has(link.budget_item_id)) {
      await unlinkPhaseBudget(phaseId, link.budget_item_id);
    }
  }
}

export async function syncTradeBudgetLinks(
  tradeId: number,
  existing: ScheduleBudgetRef[],
  selected: Set<number>,
): Promise<void> {
  const existingIds = new Set(existing.map((link) => link.budget_item_id));
  for (const id of selected) {
    if (!existingIds.has(id)) {
      await linkTradeBudget(tradeId, id);
    }
  }
  for (const link of existing) {
    if (!selected.has(link.budget_item_id)) {
      await unlinkTradeBudget(tradeId, link.budget_item_id);
    }
  }
}
