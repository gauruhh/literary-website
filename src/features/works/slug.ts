/**
 * A web address suggested from a title in Latin letters ("First Rain" → "first-rain"). A title
 * with any other script gets none: turning Nepali into Latin letters is the author's choice,
 * never a guess.
 */
export function suggestSlug(title: string): string {
  if (/[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(title)) return "";
  return title
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120)
    .replace(/-+$/, "");
}
