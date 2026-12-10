import { serializeJsonLd } from "./metadata";

/**
 * Structured data for search engines (Phase 4 R5). The only inline-HTML use on public pages:
 * the value is an object built by our own code (titles, dates, addresses), serialized with
 * every markup character escaped (serializeJsonLd, unit-tested). Browsers never execute it.
 */
export function JsonLd({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}
