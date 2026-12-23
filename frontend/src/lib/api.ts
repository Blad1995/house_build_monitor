export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function readError(res: Response): Promise<ApiError> {
  const text = await res.text();
  try {
    const body = JSON.parse(text) as { detail?: unknown };
    if (typeof body.detail === "string") {
      return new ApiError(res.status, body.detail);
    }
    if (Array.isArray(body.detail)) {
      const message = body.detail
        .map((item) =>
          typeof item === "object" && item !== null && "msg" in item
            ? String((item as { msg: unknown }).msg)
            : "",
        )
        .filter((part) => part !== "")
        .join(" ");
      if (message !== "") {
        return new ApiError(res.status, message);
      }
    }
  } catch {
    // The body is not JSON.
  }
  return new ApiError(res.status, text || `Request failed (${res.status})`);
}

const DATABASE_SCHEMA_NOT_READY = "Database schema is not ready";

export function isDatabaseSchemaNotReadyError(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.status === 503 &&
    error.message === DATABASE_SCHEMA_NOT_READY
  );
}

export function formatApiError(error: unknown): string {
  if (error instanceof ApiError) {
    if (isDatabaseSchemaNotReadyError(error)) {
      return "Database is not ready. Restart the API so it can apply migrations.";
    }
    return `Request failed (${error.status}): ${error.message}`;
  }
  return "Request failed.";
}

export async function apiGet<T>(path: string): Promise<T> {
  const res = await fetch(`/api${path}`, { cache: "no-store" });
  if (!res.ok) {
    throw await readError(res);
  }
  return res.json() as Promise<T>;
}

export async function apiUpload<T>(
  path: string,
  formData: FormData,
): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: "POST",
    cache: "no-store",
    body: formData,
  });
  if (!res.ok) {
    throw await readError(res);
  }
  return res.json() as Promise<T>;
}

export async function apiPut<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: "PUT",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw await readError(res);
  }
  return res.json() as Promise<T>;
}

export async function apiSend<T>(
  method: "POST" | "PATCH",
  path: string,
  body: unknown,
): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw await readError(res);
  }
  return res.json() as Promise<T>;
}

export async function apiDelete<T = undefined>(
  path: string,
): Promise<T | undefined> {
  const res = await fetch(`/api${path}`, {
    method: "DELETE",
    cache: "no-store",
  });
  if (!res.ok) {
    throw await readError(res);
  }
  if (res.status === 204) {
    return undefined;
  }
  return res.json() as Promise<T>;
}

export type HealthResponse = { status: string };

export type SessionResponse = {
  required: boolean;
  username: string | null;
  has_users: boolean;
};

export async function logout(): Promise<void> {
  const res = await fetch("/api/auth/logout", {
    method: "POST",
    cache: "no-store",
  });
  if (!res.ok) {
    throw await readError(res);
  }
}
