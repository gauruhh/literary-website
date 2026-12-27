import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("NotFound"))("title") };
}

/**
 * Any other address under the account. Without this route it would be answered by the public
 * catch-all's prerendered page, whose scripts carry no nonce: the account's strict policy blocks
 * them and the page stays blank. Here the not-found page is drawn per request, like the account.
 */
export default function UnknownAccountAddress(): never {
  notFound();
}
