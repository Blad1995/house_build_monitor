"use client";

import { useEffect, useState } from "react";

import { apiGet, ApiError, type HealthResponse } from "@/lib/api";

type Status = "loading" | "ok" | "error";

export function ApiHealthStatus() {
  const [status, setStatus] = useState<Status>("loading");
  const [detail, setDetail] = useState<string>("");

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const body = await apiGet<HealthResponse>("/health");
        if (!cancelled) {
          if (body.status === "ok") {
            setStatus("ok");
            setDetail("FastAPI responded at /api/health");
          } else {
            setStatus("error");
            setDetail(`Unexpected status: ${body.status}`);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setStatus("error");
          setDetail(err instanceof ApiError ? `${err.status}: ${err.message}` : String(err));
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  if (status === "loading") {
    return <p className="text-sm text-[var(--muted)]">Checking API…</p>;
  }

  if (status === "ok") {
    return (
      <p className="text-sm font-medium" style={{ color: "var(--ok)" }}>
        Connected — {detail}
      </p>
    );
  }

  return (
    <p className="text-sm font-medium" style={{ color: "var(--error)" }}>
      Not reachable — {detail}
    </p>
  );
}