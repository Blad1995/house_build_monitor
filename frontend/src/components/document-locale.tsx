"use client";

import * as React from "react";

import { browserLocale } from "@/lib/locale";

/** Keep the document language aligned with the browser locale. */
export function DocumentLocale() {
  React.useEffect(() => {
    document.documentElement.lang = browserLocale();
  }, []);
  return null;
}
