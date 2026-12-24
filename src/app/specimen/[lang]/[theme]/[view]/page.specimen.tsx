import { notFound } from "next/navigation";
import {
  LANGS,
  THEMES,
  VIEWS,
  strings,
  type Lang,
  type Theme,
  type View,
} from "../../../_specimen/content";
import { Footer, Header } from "../../../_specimen/parts";
import { ACTIVE, SpecimenView } from "../../../_specimen/views";

export function generateStaticParams() {
  return LANGS.flatMap((lang) =>
    THEMES.flatMap((theme) => VIEWS.map((view) => ({ lang, theme, view }))),
  );
}

const isOne = <T extends string>(list: readonly T[], value: string): value is T =>
  (list as readonly string[]).includes(value);

export default async function SpecimenPage({
  params,
}: {
  params: Promise<{ lang: string; theme: string; view: string }>;
}) {
  const { lang, theme, view } = await params;
  if (!isOne(LANGS, lang) || !isOne(THEMES, theme) || !isOne(VIEWS, view)) notFound();
  const ctx = { lang: lang as Lang, theme: theme as Theme };
  const t = strings(ctx.lang);
  return (
    <div className="sp-root" data-theme={theme} lang={lang} data-view={view as View}>
      <a className="sp-skip" href="#main">
        {t.skip}
      </a>
      <Header ctx={ctx} view={view as View} active={ACTIVE[view as View]} />
      <main id="main" className="sp-main">
        <SpecimenView view={view as View} ctx={ctx} />
      </main>
      <Footer ctx={ctx} />
    </div>
  );
}
