import { browserLocale } from "@/lib/locale";

const API_AMOUNT = /^-?\d+(\.\d{1,2})?$/;
const API_AMOUNT_POSITIVE = /^\d+(\.\d{1,2})?$/;
const API_RATE = /^\d+(\.\d{1,3})?$/;

const czkFormatterCache = new Map<string, Intl.NumberFormat>();

function resolveLocale(locale?: string): string {
  if (locale !== undefined) {
    return locale;
  }
  return browserLocale();
}

function czkFormatter(locale: string): Intl.NumberFormat {
  let formatter = czkFormatterCache.get(locale);
  if (formatter === undefined) {
    formatter = new Intl.NumberFormat(locale, {
      style: "currency",
      currency: "CZK",
    });
    czkFormatterCache.set(locale, formatter);
  }
  return formatter;
}

type Separators = {
  decimal: string;
  group: string;
};

const separatorCache = new Map<string, Separators>();

function getSeparators(locale: string): Separators {
  let cached = separatorCache.get(locale);
  if (cached !== undefined) {
    return cached;
  }
  const parts = new Intl.NumberFormat(locale).formatToParts(1234567.89);
  let decimal = ".";
  let group = ",";
  for (const part of parts) {
    if (part.type === "decimal") {
      decimal = part.value;
    }
    if (part.type === "group") {
      group = part.value;
    }
  }
  cached = { decimal, group };
  separatorCache.set(locale, cached);
  return cached;
}

function stripMoneyInputNoise(raw: string): string {
  return raw
    .replace(/[\s\u00a0\u202f]/g, "")
    .replace(/Kč|CZK/gi, "")
    .trim();
}

function normalizeApiDecimal(
  whole: string,
  fraction: string,
  maxFractionDigits: number,
): string | null {
  if (fraction.length > maxFractionDigits) {
    return null;
  }
  if (fraction === "") {
    return whole;
  }
  return `${whole}.${fraction}`;
}

function parseLocalizedDecimal(
  raw: string,
  locale: string,
  maxFractionDigits: number,
  allowNegative: boolean,
): string | null {
  const trimmed = stripMoneyInputNoise(raw);
  if (trimmed === "") {
    return null;
  }

  const apiPattern = allowNegative ? API_AMOUNT : API_AMOUNT_POSITIVE;
  if (apiPattern.test(trimmed)) {
    const negative = trimmed.startsWith("-");
    const unsigned = negative ? trimmed.slice(1) : trimmed;
    const [whole, frac = ""] = unsigned.split(".");
    const normalized = normalizeApiDecimal(whole, frac, maxFractionDigits);
    if (normalized === null) {
      return null;
    }
    return negative ? `-${normalized}` : normalized;
  }

  const negative = allowNegative && trimmed.startsWith("-");
  const unsigned = negative ? trimmed.slice(1) : trimmed;
  if (unsigned === "") {
    return null;
  }

  const { decimal, group } = getSeparators(locale);
  const withoutGroups =
    group === "" ? unsigned : unsigned.split(group).join("");
  const decimalIndex = withoutGroups.lastIndexOf(decimal);
  let wholePart: string;
  let fracPart = "";
  if (decimalIndex === -1) {
    wholePart = withoutGroups;
  } else {
    wholePart = withoutGroups.slice(0, decimalIndex);
    fracPart = withoutGroups.slice(decimalIndex + decimal.length);
    if (withoutGroups.indexOf(decimal) !== decimalIndex) {
      return null;
    }
  }

  if (wholePart === "" && fracPart === "") {
    return null;
  }
  if (wholePart !== "" && !/^\d+$/.test(wholePart)) {
    return null;
  }
  if (fracPart !== "" && !/^\d+$/.test(fracPart)) {
    return null;
  }

  const normalized = normalizeApiDecimal(
    wholePart === "" ? "0" : wholePart,
    fracPart,
    maxFractionDigits,
  );
  if (normalized === null) {
    return null;
  }
  return negative ? `-${normalized}` : normalized;
}

export function parseMoneyInput(raw: string, locale?: string): string | null {
  return parseLocalizedDecimal(raw, resolveLocale(locale), 2, false);
}

function normalizeRateAmount(value: string): string {
  const [whole, frac = ""] = value.split(".");
  const stripped = frac.replace(/0+$/, "");
  if (stripped === "") {
    return whole;
  }
  return `${whole}.${stripped}`;
}

export function parseRateInput(raw: string, locale?: string): string | null {
  const parsed = parseLocalizedDecimal(raw, resolveLocale(locale), 3, false);
  if (parsed === null) {
    return null;
  }
  return normalizeRateAmount(parsed);
}

export function formatMoneyForInput(amount: string, locale?: string): string {
  const cents = toCents(amount);
  const negative = cents < BigInt(0);
  const abs = negative ? -cents : cents;
  if (abs > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error(`Amount cents exceed safe integer: ${amount}`);
  }
  const value = Number(abs) / 100;
  const formatted = new Intl.NumberFormat(resolveLocale(locale), {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
    useGrouping: true,
  }).format(value);
  return negative ? `-${formatted}` : formatted;
}

export function formatRateForInput(rate: string, locale?: string): string {
  const parsed = parseRateInput(rate, locale) ?? rate;
  if (!API_RATE.test(parsed)) {
    return rate;
  }
  const value = Number(parsed);
  return new Intl.NumberFormat(resolveLocale(locale), {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
    useGrouping: false,
  }).format(value);
}

export function toCents(amount: string): bigint {
  if (!API_AMOUNT.test(amount)) {
    throw new Error(`Invalid money amount: ${amount}`);
  }
  const negative = amount.startsWith("-");
  const [whole, frac = ""] = amount.replace("-", "").split(".");
  const cents = BigInt(whole) * BigInt(100) + BigInt((frac + "00").slice(0, 2));
  return negative ? -cents : cents;
}

export function centsToAmount(cents: bigint): string {
  const negative = cents < BigInt(0);
  const abs = negative ? -cents : cents;
  const whole = abs / BigInt(100);
  const frac = (abs % BigInt(100)).toString().padStart(2, "0");
  return `${negative ? "-" : ""}${whole}.${frac}`;
}

export function addAmounts(a: string, b: string): string {
  return centsToAmount(toCents(a) + toCents(b));
}

export function subtractAmounts(a: string, b: string): string {
  return centsToAmount(toCents(a) - toCents(b));
}

export function compareAmounts(a: string, b: string): number {
  const ac = toCents(a);
  const bc = toCents(b);
  if (ac < bc) return -1;
  if (ac > bc) return 1;
  return 0;
}

export function formatCzk(amount: string, locale?: string): string {
  const cents = toCents(amount);
  const abs = cents < BigInt(0) ? -cents : cents;
  if (abs > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error(`Amount cents exceed safe integer: ${amount}`);
  }
  return czkFormatter(resolveLocale(locale)).format(Number(cents) / 100);
}
