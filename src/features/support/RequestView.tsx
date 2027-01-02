import { getTranslations } from "next-intl/server";
import { WriteForm, type WriteState } from "@/features/reader-auth/WriteForm";
import { connectionLabels } from "@/lib/i18n/connection-labels";
import { momentIn } from "@/lib/i18n/moment";
import { keptAnswer } from "@/lib/same-request";
import { replyToRequest } from "./actions";
import { Conversation } from "./Conversation";
import { pictureLabels } from "./labels";
import { MESSAGE_MAX } from "./limits";
import { pictureRoom, type SupportRequest } from "./shape";

/** A request as its reader or guest sees it: where it stands, the conversation, and answering. */
export async function RequestView({
  request,
  locale,
  signInHref,
}: {
  request: SupportRequest;
  locale: "en" | "ne";
  /** For a reader; a guest has none. */
  signInHref?: string;
}) {
  const t = await getTranslations("Support");
  const { status, reopen_until: until } = request;
  const date = (iso: string) => momentIn(iso, "Asia/Kathmandu", locale).longDate;
  return (
    <>
      <dl className="request-facts" data-testid="request-facts">
        <div>
          <dt>{t("reference")}</dt>
          <dd>{request.ref}</dd>
        </div>
        <div>
          <dt>{t("state")}</dt>
          <dd data-status={status} data-testid="request-status">
            {t(`status.${status}`)}
          </dd>
        </div>
        <div>
          <dt>{t("subject")}</dt>
          <dd>{t(`category.${request.category}`)}</dd>
        </div>
      </dl>
      <p className="request-state">
        {status === "resolved" && until
          ? t("reopenUntil", { date: date(until) })
          : t(`means.${status}`)}
      </p>
      <h2>{t("conversation")}</h2>
      <Conversation
        request={request}
        names={{ author: "Gaurab Subedi", reader: t("you") }}
        picture={t("pictures.picture")}
        date={date}
      />
      {status === "closed" ? null : (
        <section aria-labelledby="write-back">
          <h2 id="write-back">{t(status === "resolved" ? "reopen" : "writeBack")}</h2>
          <WriteForm
            action={replyToRequest}
            hidden={signInHref ? { id: request.id } : {}}
            max={MESSAGE_MAX}
            {...(signInHref ? { signInHref } : {})}
            given={await keptAnswer<WriteState>()}
            room={pictureRoom(request)}
            testId="reply-form"
            labels={{
              body: t("message"),
              hint: t("messageHint"),
              submit: t(status === "resolved" ? "sendReopen" : "send"),
              submitting: t("sending"),
              signIn: t("signInAgain"),
              answers: {
                sent: t("replySent"),
                picturesLost: t("picturesLost"),
                invalid: t("empty"),
                pictures: t("pictures.refused"),
                tooMany: t("pictures.tooMany"),
                limited: t("replyLimited"),
                closed: t("nowClosed"),
                gone: t("linkOver"),
                failed: t("replyFailed"),
                signIn: t("sessionOver"),
              },
              connection: await connectionLabels(),
              pictures: await pictureLabels(),
            }}
          />
        </section>
      )}
    </>
  );
}
