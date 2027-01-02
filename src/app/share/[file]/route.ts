import { getTranslations } from "next-intl/server";
import { notFound } from "@/lib/media/route-helpers";
import { homeCard } from "@/lib/share/card";

/** GET /share/ne.jpg and /share/en.jpg: the site's own sharing card. Nothing from the database. */
const drawn = new Map<string, Promise<Buffer>>();

export async function GET(_request: Request, context: RouteContext<"/share/[file]">) {
  const locale = /^(ne|en)\.jpg$/.exec((await context.params).file)?.[1] as "ne" | "en" | undefined;
  if (!locale) return notFound();
  let card = drawn.get(locale);
  if (!card) {
    const t = await getTranslations({ locale, namespace: "Footer" });
    card = homeCard(t("tagline"), locale);
    drawn.set(locale, card);
    card.catch(() => drawn.delete(locale));
  }
  return new Response(new Uint8Array(await card), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "public, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
