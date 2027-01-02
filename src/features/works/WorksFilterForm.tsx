"use client";

import Form from "next/form";
import Link from "next/link";
import { useRef, type ReactNode } from "react";
import { SORT_LABELS, type WorksFilter } from "./filter";
import { ALL_KINDS, KIND_LABELS, LANG_LABELS, LANGS } from "./schema";

/**
 * Title search and filters of the works list: a plain GET form, so the choice lives in the
 * page's address. A changed list applies at once; the search applies with Enter or its button.
 */
export function WorksFilterForm({
  filter,
  resetHref,
  icon,
}: {
  filter: WorksFilter;
  /** Where "Reset filters" leads, when any filter is set. */
  resetHref: string | null;
  icon: ReactNode;
}) {
  const form = useRef<HTMLFormElement>(null);
  const apply = () => form.current?.requestSubmit();
  return (
    <Form ref={form} action="/admin/works" role="search" className="works-filter">
      {filter.status !== "all" ? <input type="hidden" name="status" value={filter.status} /> : null}
      <div className="works-search">
        <label htmlFor="works-q">Find a work by title</label>
        {/* A new search in the address (Reset, Back) also shows in the field. */}
        <input
          key={filter.q}
          id="works-q"
          name="q"
          type="search"
          maxLength={200}
          defaultValue={filter.q}
          autoComplete="off"
        />
        <button type="submit" aria-label="Search the works">
          {icon}
        </button>
      </div>
      <label>
        <span>Form</span>
        <select key={filter.form} name="form" defaultValue={filter.form} onChange={apply}>
          <option value="all">All forms</option>
          {ALL_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {KIND_LABELS[kind]}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>Language</span>
        <select key={filter.lang} name="lang" defaultValue={filter.lang} onChange={apply}>
          <option value="all">All languages</option>
          {LANGS.map((lang) => (
            <option key={lang} value={lang}>
              {LANG_LABELS[lang]}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>Order</span>
        <select key={filter.sort} name="sort" defaultValue={filter.sort} onChange={apply}>
          {Object.entries(SORT_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {resetHref ? (
        <Link href={resetHref} className="studio-link">
          Reset filters
        </Link>
      ) : null}
    </Form>
  );
}
