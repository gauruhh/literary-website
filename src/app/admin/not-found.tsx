import Link from "next/link";

export default function AdminNotFound() {
  return (
    <section className="space-y-4">
      <h1 className="font-display text-3xl">Page not found</h1>
      <p>
        <Link href="/admin" className="text-sepia-text underline underline-offset-4">
          Back to the dashboard
        </Link>
      </p>
    </section>
  );
}
