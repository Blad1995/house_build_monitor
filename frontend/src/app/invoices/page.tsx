import Link from "next/link";

export default function InvoicesPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Invoices</h1>
      <p className="text-[var(--muted)]">
        Invoice list and CRUD will go here. The FastAPI backend already exposes{" "}
        <code className="rounded bg-[var(--surface)] px-1">/invoices</code> and line routes; the
        UI will call them through <code className="rounded bg-[var(--surface)] px-1">/api</code>.
      </p>
      <p>
        <Link href="/" className="text-sm text-[var(--accent)] underline">
          Back to dashboard
        </Link>
      </p>
    </div>
  );
}