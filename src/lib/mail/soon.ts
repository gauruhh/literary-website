import "server-only";
import { after } from "next/server";
import { readContactEnv } from "@/lib/env";
import { deliverMail } from "./deliver";

/**
 * Sends what has just become due once the answer is on its way, so nobody waits for the email
 * provider. Whatever fails here stays in the queue for the regular job (/api/jobs).
 */
export function mailSoon() {
  after(async () => {
    await deliverMail({ seconds: 15 }).catch(() => null);
  });
}

/** For the Studio's answers: an email is promised only where one can be sent. */
export const emailNote = () =>
  readContactEnv() ? "an email follows" : "no email goes out until email sending is set up";
