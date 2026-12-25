import Link from "next/link";

export default function AdminNotFound() {
  return (
    <section className="system-screen">
      <h1>Page not found</h1>
      <p className="system-text">
        This page does not exist, or the item has been deleted permanently.
      </p>
      <p className="system-actions">
        <Link href="/admin" className="button">
          Back to the dashboard
        </Link>
      </p>
    </section>
  );
}
