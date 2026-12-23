import { enUS } from "date-fns/locale/en-US";
import { enGB } from "date-fns/locale/en-GB";
import { cs } from "date-fns/locale/cs";
import { sk } from "date-fns/locale/sk";
import { de } from "date-fns/locale/de";
import { pl } from "date-fns/locale/pl";
import { fr } from "date-fns/locale/fr";
import { es } from "date-fns/locale/es";
import { it } from "date-fns/locale/it";
import { nl } from "date-fns/locale/nl";
import { uk } from "date-fns/locale/uk";
import type { Locale } from "date-fns/locale";

const DATE_FNS_LOCALES: Record<string, Locale> = {
  cs,
  sk,
  de,
  pl,
  fr,
  es,
  it,
  nl,
  uk,
  en: enUS,
  "en-US": enUS,
  "en-GB": enGB,
};

type LocaleWithWeek = Intl.Locale & {
  getWeekInfo?: () => { firstDay: number };
  weekInfo?: { firstDay: number };
};

/**
 * Language the browser says the user prefers.
 *
 * Returns the runtime default when this runs outside a browser.
 */
export function browserLocale(): string {
  if (
    typeof navigator !== "undefined" &&
    typeof navigator.language === "string" &&
    navigator.language !== ""
  ) {
    return navigator.language;
  }
  const intlLocale = Intl.DateTimeFormat().resolvedOptions().locale;
  if (typeof intlLocale === "string" && intlLocale !== "") {
    return intlLocale;
  }
  return "en-US";
}

export function formatIsoDate(
  isoDate: string,
  options?: Intl.DateTimeFormatOptions,
): string {
  return new Date(`${isoDate}T12:00:00`).toLocaleDateString(
    browserLocale(),
    options,
  );
}

export function formatDateTime(value: Date | string | number): string {
  const date = value instanceof Date ? value : new Date(value);
  return date.toLocaleString(browserLocale());
}

export function compareByLocale(a: string, b: string): number {
  return a.localeCompare(b, browserLocale());
}

/** First day of the week for the browser locale. Sunday is 0. */
export function weekStartDay(): 0 | 1 | 2 | 3 | 4 | 5 | 6 {
  try {
    const locale = new Intl.Locale(browserLocale()) as LocaleWithWeek;
    const firstDay =
      locale.getWeekInfo?.().firstDay ?? locale.weekInfo?.firstDay;
    if (firstDay === 7) {
      return 0;
    }
    if (
      firstDay === 0 ||
      firstDay === 1 ||
      firstDay === 2 ||
      firstDay === 3 ||
      firstDay === 4 ||
      firstDay === 5 ||
      firstDay === 6
    ) {
      return firstDay;
    }
  } catch {
    return 1;
  }
  return 1;
}

/** date-fns locale for the calendar widget. Displayed dates still use Intl. */
export function dateFnsLocale(): Locale {
  const code = browserLocale();
  const language = code.split("-")[0] ?? code;
  return DATE_FNS_LOCALES[code] ?? DATE_FNS_LOCALES[language] ?? enUS;
}
