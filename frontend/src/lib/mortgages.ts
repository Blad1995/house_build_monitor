import { apiDelete, apiGet, apiSend } from "@/lib/api";
import { formatIsoDate } from "@/lib/locale";
import {
  addAmounts,
  formatCzk,
  formatMoneyForInput,
  formatRateForInput,
  parseMoneyInput,
  parseRateInput,
  toCents,
} from "@/lib/money";

export type MortgageSummary = {
  drawn_amount: string;
  drawn_percent: string;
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

export type RatePeriod = {
  id: number;
  mortgage_id: number;
  effective_from: string;
  effective_until: string;
  annual_interest_percent: string;
  fixed_monthly_payment: string;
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

export type MonthlyPayment = {
  amount: string;
  period_date: string;
  phase: string;
};

export type MortgageListItem = MortgageScalars & {
  summary: MortgageSummary;
  next_unpaid_period_date: string | null;
  next_unpaid_payment: string | null;
  monthly_payment: MonthlyPayment | null;
  scheduled_end_date: string;
  payoff_date: string | null;
  months_versus_schedule: number | null;
};

export type UnmatchedPaidDate = {
  payment_id: number;
  period_date: string;
};

export type MortgageDetail = MortgageListItem & {
  drawdowns: Drawdown[];
  rate_periods: RatePeriod[];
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

export type NewRatePeriodBody = {
  effective_from: string;
  effective_until: string;
  annual_interest_percent: string;
  fixed_monthly_payment: string;
};

export type RatePeriodPatch = Partial<NewRatePeriodBody>;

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

export type MortgagePatch = Partial<NewMortgageBody>;

export const MORTGAGE_FORM_FOCUS_ORDER: MortgageFormField[] = [
  "name",
  "lender",
  "contract_principal",
  "annual_interest_percent",
  "start_date",
  "repayment_start_date",
  "term_months",
  "note",
];

const MORTGAGE_FIELD_ELEMENT_ID: Record<MortgageFormField, string> = {
  name: "mortgage-name",
  lender: "mortgage-lender",
  contract_principal: "mortgage-principal",
  annual_interest_percent: "mortgage-rate",
  start_date: "mortgage-start",
  repayment_start_date: "mortgage-repayment",
  term_months: "mortgage-term",
  note: "mortgage-note",
};

export type DrawdownFormDraft = {
  drawn_on: string;
  amount: string;
  note: string;
};

export type DrawdownFormField = keyof DrawdownFormDraft;

export type RatePeriodFormDraft = {
  effective_from: string;
  effective_until: string;
  annual_interest_percent: string;
  fixed_monthly_payment: string;
};

export type RatePeriodFormField = keyof RatePeriodFormDraft;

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
    amount: formatMoneyForInput(item.amount),
    note: item.note ?? "",
  };
}

export function emptyRatePeriodDraft(): RatePeriodFormDraft {
  return {
    effective_from: "",
    effective_until: "",
    annual_interest_percent: "",
    fixed_monthly_payment: "",
  };
}

export function ratePeriodDraftFromItem(item: RatePeriod): RatePeriodFormDraft {
  return {
    effective_from: item.effective_from,
    effective_until: item.effective_until,
    annual_interest_percent: formatRateForInput(item.annual_interest_percent),
    fixed_monthly_payment: formatMoneyForInput(item.fixed_monthly_payment),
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
  } else if (parseMoneyInput(principal) === null) {
    errors.contract_principal = "Enter a valid amount.";
  }

  const rate = draft.annual_interest_percent.trim();
  if (rate === "") {
    errors.annual_interest_percent = "Annual interest is required.";
  } else if (parseRateInput(rate) === null) {
    errors.annual_interest_percent = "Enter a valid rate.";
  }

  if (draft.start_date === "") {
    errors.start_date = "Start date is required.";
  }
  if (draft.repayment_start_date === "") {
    errors.repayment_start_date = "Repayment start date is required.";
  }

  const termText = draft.term_months.trim();
  if (termText === "") {
    errors.term_months = "Annuity term (months) is required.";
  } else {
    const term = Number(termText);
    if (!Number.isInteger(term) || term < 1 || term > 600) {
      errors.term_months =
        "Annuity term (months) must be an integer from 1 to 600.";
    }
  }

  if (
    draft.start_date !== "" &&
    draft.repayment_start_date !== "" &&
    draft.repayment_start_date < draft.start_date
  ) {
    errors.repayment_start_date =
      "Repayment start must be on or after the start date.";
  }

  if (draft.note.trim().length > 2000) {
    errors.note = "Note must be at most 2000 characters.";
  }

  return errors;
}

export function focusFirstMortgageFieldError(
  errors: Partial<Record<MortgageFormField, string>>,
): void {
  for (const field of MORTGAGE_FORM_FOCUS_ORDER) {
    if (errors[field] !== undefined) {
      document.getElementById(MORTGAGE_FIELD_ELEMENT_ID[field])?.focus();
      return;
    }
  }
}

export function isMortgageDraftEmpty(draft: MortgageFormDraft): boolean {
  return (
    draft.name.trim() === "" &&
    draft.lender.trim() === "" &&
    draft.contract_principal.trim() === "" &&
    draft.annual_interest_percent.trim() === "" &&
    draft.start_date === "" &&
    draft.repayment_start_date === "" &&
    draft.term_months.trim() === "" &&
    draft.note.trim() === ""
  );
}

export function formatInterestPercent(value: string): string {
  return `${formatRateForInput(value)}%`;
}

export function interestPercentInputValue(value: string): string {
  return formatRateForInput(value);
}

export function mortgageDraftFromDetail(
  item: MortgageScalars,
): MortgageFormDraft {
  return {
    name: item.name,
    lender: item.lender,
    contract_principal: formatMoneyForInput(item.contract_principal),
    annual_interest_percent: formatRateForInput(item.annual_interest_percent),
    start_date: item.start_date,
    repayment_start_date: item.repayment_start_date,
    term_months: String(item.term_months),
    note: item.note ?? "",
  };
}

function interestRatesEqual(stored: string, edited: string): boolean {
  const editedRate = parseRateInput(edited.trim());
  const storedRate = parseRateInput(stored);
  return (
    editedRate !== null && storedRate !== null && editedRate === storedRate
  );
}

export function buildMortgagePatch(
  original: MortgageScalars,
  draft: MortgageFormDraft,
): MortgagePatch {
  const body = buildNewMortgageBody(draft);
  const patch: MortgagePatch = {};
  if (body.name !== original.name) {
    patch.name = body.name;
  }
  if (body.lender !== original.lender) {
    patch.lender = body.lender;
  }
  if (body.contract_principal !== original.contract_principal) {
    patch.contract_principal = body.contract_principal;
  }
  if (
    !interestRatesEqual(
      original.annual_interest_percent,
      body.annual_interest_percent,
    )
  ) {
    patch.annual_interest_percent = body.annual_interest_percent;
  }
  if (body.start_date !== original.start_date) {
    patch.start_date = body.start_date;
  }
  if (body.repayment_start_date !== original.repayment_start_date) {
    patch.repayment_start_date = body.repayment_start_date;
  }
  if (body.term_months !== original.term_months) {
    patch.term_months = body.term_months;
  }
  if (body.note !== original.note) {
    patch.note = body.note;
  }
  return patch;
}

export function buildNewMortgageBody(
  draft: MortgageFormDraft,
): NewMortgageBody {
  const principal = parseMoneyInput(draft.contract_principal.trim());
  const rate = parseRateInput(draft.annual_interest_percent.trim());
  return {
    name: draft.name.trim(),
    lender: draft.lender.trim(),
    contract_principal: principal ?? draft.contract_principal.trim(),
    annual_interest_percent: rate ?? draft.annual_interest_percent.trim(),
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
  } else if (parseMoneyInput(amount) === null) {
    errors.amount = "Enter a valid amount.";
  }
  if (draft.note.trim().length > 2000) {
    errors.note = "Note must be at most 2000 characters.";
  }
  return errors;
}

export function buildNewDrawdownBody(
  draft: DrawdownFormDraft,
): NewDrawdownBody {
  const amount = parseMoneyInput(draft.amount.trim());
  return {
    drawn_on: draft.drawn_on,
    amount: amount ?? draft.amount.trim(),
    note: optionalNote(draft.note),
  };
}

export function validateRatePeriodDraft(
  draft: RatePeriodFormDraft,
): Partial<Record<RatePeriodFormField, string>> {
  const errors: Partial<Record<RatePeriodFormField, string>> = {};
  if (draft.effective_from === "") {
    errors.effective_from = "Effective from date is required.";
  }
  if (draft.effective_until === "") {
    errors.effective_until = "Effective until date is required.";
  }
  if (
    draft.effective_from !== "" &&
    draft.effective_until !== "" &&
    draft.effective_until < draft.effective_from
  ) {
    errors.effective_until =
      "Effective until must be on or after effective from.";
  }
  const rate = draft.annual_interest_percent.trim();
  if (rate === "") {
    errors.annual_interest_percent = "Annual interest is required.";
  } else if (parseRateInput(rate) === null) {
    errors.annual_interest_percent = "Enter a valid rate.";
  }
  const payment = draft.fixed_monthly_payment.trim();
  if (payment === "") {
    errors.fixed_monthly_payment = "Monthly payment is required.";
  } else {
    const parsedPayment = parseMoneyInput(payment);
    if (parsedPayment === null) {
      errors.fixed_monthly_payment = "Enter a valid amount.";
    } else if (toCents(parsedPayment) === BigInt(0)) {
      errors.fixed_monthly_payment =
        "Monthly payment must be greater than zero.";
    }
  }
  return errors;
}

export function buildNewRatePeriodBody(
  draft: RatePeriodFormDraft,
): NewRatePeriodBody {
  const rate = parseRateInput(draft.annual_interest_percent.trim());
  const payment = parseMoneyInput(draft.fixed_monthly_payment.trim());
  return {
    effective_from: draft.effective_from,
    effective_until: draft.effective_until,
    annual_interest_percent: rate ?? draft.annual_interest_percent.trim(),
    fixed_monthly_payment: payment ?? draft.fixed_monthly_payment.trim(),
  };
}

export function buildRatePeriodPatch(
  item: RatePeriod,
  draft: RatePeriodFormDraft,
): RatePeriodPatch {
  const body = buildNewRatePeriodBody(draft);
  const patch: RatePeriodPatch = {};
  if (body.effective_from !== item.effective_from) {
    patch.effective_from = body.effective_from;
  }
  if (body.effective_until !== item.effective_until) {
    patch.effective_until = body.effective_until;
  }
  if (
    !interestRatesEqual(
      item.annual_interest_percent,
      body.annual_interest_percent,
    )
  ) {
    patch.annual_interest_percent = body.annual_interest_percent;
  }
  if (body.fixed_monthly_payment !== item.fixed_monthly_payment) {
    patch.fixed_monthly_payment = body.fixed_monthly_payment;
  }
  return patch;
}

export function monthsVersusScheduleLabel(
  monthsVersusSchedule: number | null,
): string {
  if (monthsVersusSchedule === null) {
    return "Not within 600 months";
  }
  if (monthsVersusSchedule === 0) {
    return "On schedule";
  }
  if (monthsVersusSchedule > 0) {
    const n = monthsVersusSchedule;
    return `${n} ${n === 1 ? "month" : "months"} early`;
  }
  const n = -monthsVersusSchedule;
  return `${n} ${n === 1 ? "month" : "months"} late`;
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
  return formatIsoDate(date);
}

const PAID_TOTAL_FIELDS = [
  "interest_paid",
  "principal_paid",
  "annuity_paid",
] as const;

const PAID_TOTAL_LABELS: Record<(typeof PAID_TOTAL_FIELDS)[number], string> = {
  interest_paid: "Interest paid",
  principal_paid: "Principal paid",
  annuity_paid: "Annuity paid",
};

export function paidTotalChangeSentences(
  before: MortgageSummary,
  after: MortgageSummary,
): string[] {
  const sentences: string[] = [];
  for (const field of PAID_TOTAL_FIELDS) {
    if (before[field] !== after[field]) {
      sentences.push(
        `${PAID_TOTAL_LABELS[field]} is now ${formatCzk(after[field])}`,
      );
    }
  }
  return sentences;
}

export function isMortgagePeriodOverdue(
  periodDate: string,
  today: string = todayIsoDate(),
): boolean {
  return periodDate < today;
}

export function sumMonthlyPayments(mortgages: MortgageListItem[]): string {
  return mortgages.reduce((total, mortgage) => {
    if (mortgage.next_unpaid_payment === null) {
      return total;
    }
    return addAmounts(total, mortgage.next_unpaid_payment);
  }, "0.00");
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

export function periodOnOrAfterToday(
  schedule: ScheduleRow[],
  today: string,
): string | null {
  const upcoming = schedule.find((row) => row.period_date >= today);
  if (upcoming !== undefined) {
    return upcoming.period_date;
  }
  return schedule[schedule.length - 1]?.period_date ?? null;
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

export async function updateMortgage(
  mortgageId: number,
  body: MortgagePatch,
): Promise<MortgageDetail> {
  return apiSend<MortgageDetail>("PATCH", `/mortgages/${mortgageId}`, body);
}

export async function deleteMortgage(mortgageId: number): Promise<void> {
  await apiDelete(`/mortgages/${mortgageId}`);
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

export async function addRatePeriod(
  mortgageId: number,
  body: NewRatePeriodBody,
): Promise<MortgageDetail> {
  return apiSend<MortgageDetail>(
    "POST",
    `/mortgages/${mortgageId}/rate-periods`,
    body,
  );
}

export async function updateRatePeriod(
  mortgageId: number,
  periodId: number,
  body: RatePeriodPatch,
): Promise<MortgageDetail> {
  return apiSend<MortgageDetail>(
    "PATCH",
    `/mortgages/${mortgageId}/rate-periods/${periodId}`,
    body,
  );
}

export async function deleteRatePeriod(
  mortgageId: number,
  periodId: number,
): Promise<MortgageDetail> {
  const detail = await apiDelete<MortgageDetail>(
    `/mortgages/${mortgageId}/rate-periods/${periodId}`,
  );
  if (detail === undefined) {
    throw new Error("Rate period delete did not return mortgage detail.");
  }
  return detail;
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
