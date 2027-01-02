import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("NotFound"))("title") };
}

/** Unknown paths inside a valid locale render the localised not-found page. */
export default function CatchAllPage() {
  notFound();
}
