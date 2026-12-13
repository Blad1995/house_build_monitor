import { apiDelete, apiGet, apiSend } from "@/lib/api";

export type MortgageSummary = {
  drawn_amount: string;
  undrawn_amount: string;
  interest_paid: string;
  principal_paid: string;
  annuity_paid: string;
  remaining_principal_actual: string;
  remaining_principal_full: string;
  remaining_to_pay_actual: string;
  remaining_to_pay_full: string;
};

export type ScheduleRow = {
  period_date: string;
  phase: string;
  drawn_amount: string;
  interest: string;
  principal_part: string;
  payment: string;
  balance_actual_after: string;
  balance_full_after: string;
  paid_on: string | null;
  payment_id: number | null;
};

export type Drawdown = {
  id: number;
  mortgage_id: number;
  drawn_on: string;
  amount: string;
  note: string | null;
};

export type MortgageScalars = {
  id: number;
  name: string;
  lender: string;
  contract_principal: string;
  annual_interest_percent: string;
  start_date: string;
  repayment_start_date: string;
  term_months: number;
  note: string | null;
};

export type MortgageListItem = MortgageScalars & {
  summary: MortgageSummary;
};

export type UnmatchedPaidDate = {
  payment_id: number;
  period_date: string;
};

export type MortgageDetail = MortgageListItem & {
  drawdowns: Drawdown[];
  schedule: ScheduleRow[];
  unmatched_paid_dates: UnmatchedPaidDate[];
};

export type NewMortgageBody = {
  name: string;
  lender: string;
  contract_principal: string;
  annual_interest_percent: string;
  start_date: string;
  repayment_start_date: string;
  term_months: number;
  note: string | null;
};

export type NewDrawdownBody = {
  drawn_on: string;
  amount: string;
  note: string | null;
};

export type DrawdownPatch = Partial<NewDrawdownBody>;

export type NewPaymentBody = {
  period_date: string;
  paid_on: string;
};

export type MortgageFormDraft = {
  name: string;
  lender: string;
  contract_principal: string;
  annual_interest_percent: string;
  start_date: string;
  repayment_start_date: string;
  term_months: string;
  note: string;
};

export type MortgageFormField = keyof MortgageFormDraft;

export type DrawdownFormDraft = {
  drawn_on: string;
  amount: string;
  note: string;
};

export type DrawdownFormField = keyof DrawdownFormDraft;

const MONEY = /^\d+(\.\d{1,2})?$/;
const RATE = /^\d+(\.\d{1,3})?$/;

export function emptyMortgageDraft(): MortgageFormDraft {
  return {
    name: "",
    lender: "",
    contract_principal: "",
    annual_interest_percent: "",
    start_date: "",
    repayment_start_date: "",
    term_months: "",
    note: "",
  };
}

export function emptyDrawdownDraft(): DrawdownFormDraft {
  return {
    drawn_on: "",
    amount: "",
    note: "",
  };
}

export function drawdownDraftFromItem(item: Drawdown): DrawdownFormDraft {
  return {
    drawn_on: item.drawn_on,
    amount: item.amount,
    note: item.note ?? "",
  };
}

function optionalNote(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

export function validateMortgageDraft(
  draft: MortgageFormDraft,
): Partial<Record<MortgageFormField, string>> {
  const errors: Partial<Record<MortgageFormField, string>> = {};
  const name = draft.name.trim();
  const lender = draft.lender.trim();

  if (name === "") {
    errors.name = "Name is required.";
  } else if (name.length > 200) {
    errors.name = "Name must be at most 200 characters.";
  }

  if (lender === "") {
    errors.lender = "Lender is required.";
  } else if (lender.length > 200) {
    errors.lender = "Lender must be at most 200 characters.";
  }

  const principal = draft.contract_principal.trim();
  if (principal === "") {
    errors.contract_principal = "Contract principal is required.";
  } else if (!MONEY.test(principal)) {
    errors.contract_principal =
      "Enter a valid amount (e.g. 1000000 or 1000000.50).";
  }

  const rate = draft.annual_interest_percent.trim();
  if (rate === "") {
    errors.annual_interest_percent = "Annual interest is required.";
  } else if (!RATE.test(rate)) {
    errors.annual_interest_percent = "Enter a valid rate (e.g. 4.89 or 6).";
  }

  if (draft.start_date === "") {
    errors.start_date = "Start date is required.";
  }
  if (draft.repayment_start_date === "") {
    errors.repayment_start_date = "Repayment start date is required.";
  }

  const termText = draft.term_months.trim();
  if (termText === "") {
    errors.term_months = "Term in months is required.";
  } else {
    const term = Number(termText);
    if (!Number.isInteger(term) || term < 1 || term > 600) {
      errors.term_months = "Term must be an integer from 1 to 600.";
    }
  }

  if (draft.note.trim().length > 2000) {
    errors.note = "Note must be at most 2000 characters.";
  }

  return errors;
}

export function buildNewMortgageBody(
  draft: MortgageFormDraft,
): NewMortgageBody {
  return {
    name: draft.name.trim(),
    lender: draft.lender.trim(),
    contract_principal: draft.contract_principal.trim(),
    annual_interest_percent: draft.annual_interest_percent.trim(),
    start_date: draft.start_date,
    repayment_start_date: draft.repayment_start_date,
    term_months: Number(draft.term_months.trim()),
    note: optionalNote(draft.note),
  };
}

export function validateDrawdownDraft(
  draft: DrawdownFormDraft,
): Partial<Record<DrawdownFormField, string>> {
  const errors: Partial<Record<DrawdownFormField, string>> = {};
  if (draft.drawn_on === "") {
    errors.drawn_on = "Drawdown date is required.";
  }
  const amount = draft.amount.trim();
  if (amount === "") {
    errors.amount = "Amount is required.";
  } else if (!MONEY.test(amount)) {
    errors.amount = "Enter a valid amount (e.g. 100 or 100.50).";
  }
  if (draft.note.trim().length > 2000) {
    errors.note = "Note must be at most 2000 characters.";
  }
  return errors;
}

export function buildNewDrawdownBody(
  draft: DrawdownFormDraft,
): NewDrawdownBody {
  return {
    drawn_on: draft.drawn_on,
    amount: draft.amount.trim(),
    note: optionalNote(draft.note),
  };
}

export function buildDrawdownPatch(
  item: Drawdown,
  draft: DrawdownFormDraft,
): DrawdownPatch {
  const patch: DrawdownPatch = {};
  if (draft.drawn_on !== item.drawn_on) {
    patch.drawn_on = draft.drawn_on;
  }
  const amount = draft.amount.trim();
  if (amount !== item.amount) {
    patch.amount = amount;
  }
  const note = optionalNote(draft.note);
  if (note !== item.note) {
    patch.note = note;
  }
  return patch;
}

export function formatMortgageDate(date: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString("cs-CZ");
}

export function phaseLabel(phase: string): string {
  if (phase === "interest_only") {
    return "Interest only";
  }
  if (phase === "annuity") {
    return "Annuity";
  }
  return phase;
}

export function todayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export async function listMortgages(): Promise<MortgageListItem[]> {
  return apiGet<MortgageListItem[]>("/mortgages");
}

export async function getMortgageDetail(
  mortgageId: number,
): Promise<MortgageDetail> {
  return apiGet<MortgageDetail>(`/mortgages/${mortgageId}`);
}

export async function createMortgage(
  body: NewMortgageBody,
): Promise<MortgageDetail> {
  return apiSend<MortgageDetail>("POST", "/mortgages", body);
}

export async function addDrawdown(
  mortgageId: number,
  body: NewDrawdownBody,
): Promise<MortgageDetail> {
  return apiSend<MortgageDetail>(
    "POST",
    `/mortgages/${mortgageId}/drawdowns`,
    body,
  );
}

export async function updateDrawdown(
  mortgageId: number,
  drawdownId: number,
  body: DrawdownPatch,
): Promise<MortgageDetail> {
  return apiSend<MortgageDetail>(
    "PATCH",
    `/mortgages/${mortgageId}/drawdowns/${drawdownId}`,
    body,
  );
}

export async function deleteDrawdown(
  mortgageId: number,
  drawdownId: number,
): Promise<MortgageDetail> {
  const detail = await apiDelete<MortgageDetail>(
    `/mortgages/${mortgageId}/drawdowns/${drawdownId}`,
  );
  if (detail === undefined) {
    throw new Error("Drawdown delete did not return mortgage detail.");
  }
  return detail;
}

export async function markPaymentPaid(
  mortgageId: number,
  body: NewPaymentBody,
): Promise<MortgageDetail> {
  return apiSend<MortgageDetail>(
    "POST",
    `/mortgages/${mortgageId}/payments`,
    body,
  );
}

export async function clearPaymentPaid(
  mortgageId: number,
  paymentId: number,
): Promise<MortgageDetail> {
  const detail = await apiDelete<MortgageDetail>(
    `/mortgages/${mortgageId}/payments/${paymentId}`,
  );
  if (detail === undefined) {
    throw new Error("Clear payment did not return mortgage detail.");
  }
  return detail;
}
