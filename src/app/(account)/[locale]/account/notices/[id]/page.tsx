import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Leave } from "@/components/system/Leave";
import { sendAppeal } from "@/features/decisions/actions";
import { myAppeals, myDecisions } from "@/features/decisions/data";
import { DecisionNotice } from "@/features/decisions/DecisionNotice";
import { APPEAL_MAX } from "@/features/decisions/limits";
import { markSeen } from "@/features/notifications/data";
import { accountReader, readerState } from "@/features/reader-auth/account-data";
import { PageNotice } from "@/features/reader-auth/page-parts";
import { WriteForm, type WriteState } from "@/features/reader-auth/WriteForm";
import { connectionLabels } from "@/lib/i18n/connection-labels";
import { keptAnswer } from "@/lib/same-request";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Decision"))("pageTitle") };
}

/** One decision on the reader's own account, with its appeal. Somebody else's is not there. */
export default async function DecisionPage({
  params,
  searchParams,
}: PageProps<"/[locale]/account/notices/[id]">) {
  const { locale: asked, id } = await params;
  const locale = asked === "en" ? "en" : "ne";
  const here = `/${locale}/account/notices/${id}`;
  const signIn = `/${locale}/account/sign-in?next=${encodeURIComponent(here)}`;
  const reader = await accountReader();
  if (!reader) return <Leave to={signIn} />;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const decision = (await myDecisions(reader.supabase, id))[0];
  if (!decision) notFound();
  const [appeals, state] = await Promise.all([
    myAppeals(reader.supabase, id),
    readerState(reader.supabase),
    markSeen(reader.supabase, id),
  ]);
  const t = await getTranslations("Decision");
  const given = await keptAnswer<WriteState>();
  return (
    <>
      {(await searchParams).sent === "1" ? (
        <div className="focused">
          <PageNotice testId="appeal-sent">{t("appealSent")}</PageNotice>
        </div>
      ) : null}
      <DecisionNotice
        decision={decision}
        appeal={appeals.get(id) ?? null}
        restricted={state.restriction > 0}
        now={new Date()}
        open={given !== undefined}
        form={
          <WriteForm
            action={sendAppeal}
            hidden={{ id, locale }}
            max={APPEAL_MAX}
            signInHref={signIn}
            given={given}
            testId="appeal-form"
            labels={{
              body: t("appealLabel"),
              hint: t("appealHint"),
              submit: t("appealSend"),
              submitting: t("appealSending"),
              signIn: t("signInAgain"),
              answers: {
                invalid: t("appealInvalid"),
                taken: t("appealTaken"),
                failed: t("appealFailed"),
                signIn: t("sessionOver"),
              },
              connection: await connectionLabels(),
            }}
          />
        }
      />
    </>
  );
}
