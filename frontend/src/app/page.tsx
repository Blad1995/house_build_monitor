import { ApiHealthStatus } from "@/components/ApiHealthStatus";

export default function HomePage() {
  return (
    <div className="space-y-6">
      <section>
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
        <p className="mt-2 text-[var(--muted)]">
          This app tracks house build expenses and invoices. Business rules live in the FastAPI
          backend; the UI loads data over HTTP and displays it.
        </p>
      </section>
      <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
        <h2 className="text-sm font-medium uppercase tracking-wide text-[var(--muted)]">
          API status
        </h2>
        <div className="mt-2">
          <ApiHealthStatus />
        </div>
        <p className="mt-3 text-sm text-[var(--muted)]">
          Open the app through Caddy at{" "}
          <code className="rounded bg-[var(--background)] px-1">http://localhost:8080</code> so
          requests to <code className="rounded bg-[var(--background)] px-1">/api</code> reach
          FastAPI. API docs:{" "}
          <a href="/docs" className="text-[var(--accent)] underline">
            /docs
          </a>
          .
        </p>
      </section>
    </div>
  );
}