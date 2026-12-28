"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "@/i18n/navigation";
import { TermsCard } from "./TermsCard";
import type { TermsOffer } from "./data";

/**
 * Pages that stay open without an answer: the policies, help, notices and appeals, the data and
 * the way out of the account. Everywhere else a signed-in reader is asked first; the database
 * refuses comments, reactions and protected works until then, whatever a page shows.
 */
const OPEN =
  /^\/(?:terms|privacy|help)(?:\/|$)|^\/account\/(?:terms|privacy|delete|sign-|notices|notifications|support|new-password|forgot-password)/;

/** The pop-up about updated Terms. Loaded only when the header learns that one is waiting. */
export default function TermsDialog({ locale }: { locale: string }) {
  const path = usePathname();
  const router = useRouter();
  const box = useRef<HTMLDialogElement>(null);
  const [offer, setOffer] = useState<TermsOffer | null>(null);
  const [done, setDone] = useState(false);
  const show = offer !== null && !done && !OPEN.test(path);

  useEffect(() => {
    let current = true;
    fetch(`/api/terms?locale=${locale}`, { cache: "no-store" })
      .then((response) => (response.status === 200 ? response.json() : null))
      .then((data: TermsOffer | null) => {
        if (current) setOffer(data);
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [locale]);
  useEffect(() => {
    const dialog = box.current;
    if (!show || !dialog || dialog.open) return;
    const back = document.activeElement;
    dialog.showModal();
    // The reader hears and sees the title first; nothing is one key press away from "accept".
    dialog.focus();
    return () => {
      dialog.close();
      if (back instanceof HTMLElement && back.isConnected) back.focus({ preventScroll: true });
    };
  }, [show]);
  const accepted = useCallback(() => {
    setDone(true);
    router.refresh();
  }, [router]);

  return show ? (
    <dialog
      ref={box}
      tabIndex={-1}
      className="terms-dialog"
      aria-labelledby="terms-title"
      aria-describedby="terms-lead"
      data-testid="terms-dialog"
      // The ways out are in it: accepting, reading, signing out, the data, deleting.
      onCancel={(event) => event.preventDefault()}
    >
      <TermsCard offer={offer} locale={locale} onAccepted={accepted} />
    </dialog>
  ) : null;
}
