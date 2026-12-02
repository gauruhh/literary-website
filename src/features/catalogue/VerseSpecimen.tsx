import { useTranslations } from "next-intl";
import { PlaceholderBadge } from "@/components/literary/PlaceholderBadge";
import { SectionHeading } from "@/components/literary/SectionHeading";
import { VerseBlock } from "@/components/literary/VerseBlock";

/* Placeholder lines only (lorem ipsum / "नमुना पङ्क्ति"). They exist to prove the typesetting rules. */
const EN_SPECIMEN = [
  [
    "Lorem ipsum dolor sit amet,",
    "    consectetur adipiscing elit,",
    "        sed do eiusmod tempor.",
  ],
  [
    "Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat, duis aute irure dolor.",
    "In reprehenderit in voluptate.",
  ],
] as const;

const NE_SPECIMEN = [
  ["नमुना पङ्क्ति एक।", "    नमुना पङ्क्ति दुई, इन्डेन्टसहित।", "नमुना पङ्क्ति तीन॥"],
  [
    "नमुना पङ्क्ति चार — यो लामो पङ्क्ति साँघुरो पर्दामा अर्को हरफमा जान्छ र झुन्डिएको इन्डेन्टले यसलाई नयाँ पङ्क्तिभन्दा फरक देखाउँछ।",
    "नमुना पङ्क्ति पाँच।",
  ],
] as const;

export function VerseSpecimen() {
  const t = useTranslations("Specimen");
  return (
    <section aria-labelledby="specimen" className="mt-20" data-testid="verse-specimen">
      <SectionHeading id="specimen" aside={<PlaceholderBadge />}>
        {t("title")}
      </SectionHeading>
      <p className="max-w-2xl text-ink-muted">{t("note")}</p>
      <div className="mt-10 grid gap-12 border-y border-parchment py-10 md:grid-cols-2 md:gap-16">
        <VerseBlock lang="ne" stanzas={NE_SPECIMEN} className="text-body text-ink" />
        <VerseBlock lang="en" stanzas={EN_SPECIMEN} className="text-ink" />
      </div>
    </section>
  );
}
