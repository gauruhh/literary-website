import { notFound } from "next/navigation";
import { requireAdminPage } from "@/lib/auth/session";

/** Any other address under the Studio: its own not-found page, drawn per request (nonce policy). */
export default async function UnknownStudioAddress() {
  await requireAdminPage();
  notFound();
}
