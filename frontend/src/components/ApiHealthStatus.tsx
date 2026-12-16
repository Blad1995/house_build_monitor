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
          setDetail(
            err instanceof ApiError
              ? `${err.status}: ${err.message}`
              : String(err),
          );
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  if (status === "loading") {
    return (
      <p className="px-2 text-xs leading-snug break-words text-muted-foreground">
        Checking API…
      </p>
    );
  }

  if (status === "ok") {
    return (
      <p className="px-2 text-xs leading-snug font-medium break-words text-foreground">
        Connected
      </p>
    );
  }

  return (
    <p className="px-2 text-xs leading-snug font-medium break-words text-destructive">
      Not reachable — {detail}
    </p>
  );
}
