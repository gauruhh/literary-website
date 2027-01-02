import { createHash } from "node:crypto";

/**
 * The addresses of the sharing cards. A work's card carries a short mark of what is drawn on it,
 * so a changed title or cover is a new address and a sharing service fetches it again.
 */
export const homeCardPath = (locale: "ne" | "en") => `/share/${locale}.jpg`;

export const cardMark = (title: string, coverId: string | null) =>
  createHash("sha256")
    .update(`${title}\n${coverId ?? ""}`)
    .digest("hex")
    .slice(0, 10);

export const workCardPath = (slug: string, title: string, coverId: string | null) =>
  `/share/works/${encodeURIComponent(slug)}.jpg?v=${cardMark(title, coverId)}`;
