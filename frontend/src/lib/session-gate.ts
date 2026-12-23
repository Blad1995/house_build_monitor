import { headers } from "next/headers";
import { redirect } from "next/navigation";

import type { SessionResponse } from "@/lib/api";

const API_INTERNAL_URL =
  process.env.API_INTERNAL_URL ?? "http://127.0.0.1:8000";

export type SessionGateDecision = "allow" | "login";

/** When false (Vercel deploy with platform auth), the app shell does not redirect to `/login`. */
export function isAppLoginEnabled(): boolean {
  const raw = process.env.HOUSE_BUILD_MONITOR_DISABLE_APP_LOGIN;
  return raw !== "true" && raw !== "1";
}

/** Pure session gate used by the app shell (same rules as local Edge middleware had). */
export function sessionGateDecision(
  session: SessionResponse | null,
  fetchOk: boolean,
): SessionGateDecision {
  if (!fetchOk || session === null) {
    return "login";
  }
  if (session.required === false) {
    return "allow";
  }
  if (session.required === true && session.username !== null) {
    return "allow";
  }
  return "login";
}

export async function ensureAppSession(): Promise<void> {
  if (!isAppLoginEnabled()) {
    return;
  }
  const cookie = (await headers()).get("cookie") ?? "";

  let session: SessionResponse | null = null;
  let fetchOk = false;
  try {
    const res = await fetch(`${API_INTERNAL_URL}/auth/session`, {
      headers: { cookie },
      cache: "no-store",
    });
    fetchOk = res.ok;
    if (res.ok) {
      session = (await res.json()) as SessionResponse;
    }
  } catch {
    fetchOk = false;
  }

  if (sessionGateDecision(session, fetchOk) === "login") {
    redirect("/login");
  }
}