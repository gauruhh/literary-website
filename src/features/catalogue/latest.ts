import { z } from "zod";
import type { PublicationSummary } from "@/lib/content/types";

/*
 * Recently published (owner, P7-4 final acceptance, 2026-12-17): every listed work, newest
 * first, with one filter row (All, Poetry, Stories, Writings, Manga). `?show=` takes the same
 * values as search's form filter, without Collections; a repeated parameter uses its first
 * value, and anything else reads as "all", never as an error. Pure, so it is unit-tested.
 */
export const LATEST_FILTERS = ["all", "poetry", "stories", "writings", "manga"] as const;
export type LatestFilter = (typeof LATEST_FILTERS)[number];

const schema = z
  .unknown()
  .transform((value) => (Array.isArray(value) ? value[0] : value))
  .pipe(z.enum(LATEST_FILTERS).catch("all"));

export function parseLatestFilter(value: unknown): LatestFilter {
  const parsed = schema.safeParse(value);
  return parsed.success ? parsed.data : "all";
}

/** The catalogue is already newest first; a filter keeps that order. */
export function latestWorks(
  works: readonly PublicationSummary[],
  filter: LatestFilter,
): PublicationSummary[] {
  return filter === "all" ? [...works] : works.filter((work) => work.form === filter);
}

/** The page's address with this filter; the default is left out. */
export const latestHref = (filter: LatestFilter) =>
  filter === "all" ? "/latest" : `/latest?show=${filter}`;
