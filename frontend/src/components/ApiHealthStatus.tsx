"use client";

import { useEffect, useState } from "react";

import {
  apiGet,
  isDatabaseSchemaNotReadyError,
  type HealthResponse,
} from "@/lib/api";

type Status = "loading" | "ok" | "error";

export function ApiHealthStatus() {
  const [status, setStatus] = useState<Status>("loading");
  const [schemaNotReady, setSchemaNotReady] = useState(false);
  const [detail, setDetail] = useState<string>("");

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const body = await apiGet<HealthResponse>("/health");
        if (!cancelled) {
          if (body.status === "ok") {
            setStatus("ok");
            setSchemaNotReady(false);
            setDetail("");
          } else {
            setStatus("error");
            setSchemaNotReady(false);
            setDetail(`Unexpected status: ${body.status}`);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setStatus("error");
          if (isDatabaseSchemaNotReadyError(err)) {
            setSchemaNotReady(true);
            setDetail("");
          } else {
            setSchemaNotReady(false);
            setDetail(err instanceof Error ? err.message : String(err));
          }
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

  if (schemaNotReady) {
    return (
      <p className="px-2 text-xs leading-snug font-medium break-words text-destructive">
        Database not ready
      </p>
    );
  }

  return (
    <p className="px-2 text-xs leading-snug font-medium break-words text-destructive">
      Not reachable — {detail}
    </p>
  );
}
