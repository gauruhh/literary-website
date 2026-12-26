"use client";

import { useActionState, useId, useState, type ReactNode } from "react";
import { useHydrated } from "@/lib/react/use-hydrated";
import { createWork, type CreateWorkState } from "./actions";
import { CREATABLE_KINDS, KIND_LABELS, LANGS, LANG_LABELS } from "./schema";
import { suggestSlug } from "./slug";

type Kind = (typeof CREATABLE_KINDS)[number];

/** The site's own Nepali names of the forms. */
const KIND_NE: Record<Kind, string> = {
  poem: "कविता",
  story: "कथा",
  essay: "लेखन",
  manga: "चित्रकथा",
  illustrated: "",
};

/**
 * Starting a work (P7-7 D). Every answer is kept in state, so a refused address or title never
 * empties the form. The web address is suggested from a Latin title until the author writes
 * their own.
 */
export function NewWorkForm({
  initialKind,
  icons,
}: {
  initialKind: Kind;
  icons: Record<Kind, ReactNode>;
}) {
  const [state, action, pending] = useActionState<CreateWorkState, FormData>(createWork, {});
  const hydrated = useHydrated();
  const [kind, setKind] = useState<Kind>(initialKind);
  const [lang, setLang] = useState<(typeof LANGS)[number]>("ne");
  const [title, setTitle] = useState("");
  const [ownSlug, setOwnSlug] = useState<string | null>(null);
  const slug = ownSlug ?? suggestSlug(title);
  const id = useId();
  const errors = state.fieldErrors ?? {};
  const error = (name: keyof typeof errors) =>
    errors[name] ? (
      <p id={`${id}-${name}-error`} role="alert" className="studio-error">
        {errors[name]}
      </p>
    ) : null;
  const described = (name: keyof typeof errors, hint = "") =>
    [hint, errors[name] ? `${id}-${name}-error` : ""].filter(Boolean).join(" ") || undefined;

  return (
    <form action={action} className="new-work" data-ready={hydrated ? "" : undefined}>
      <fieldset>
        <legend>What are you creating?</legend>
        <div className="kind-cards">
          {CREATABLE_KINDS.map((value) => (
            <label key={value}>
              <input
                type="radio"
                name="kind"
                value={value}
                checked={kind === value}
                onChange={() => setKind(value)}
              />
              {icons[value]}
              <span>{KIND_LABELS[value]}</span>
              {KIND_NE[value] ? <span lang="ne">{KIND_NE[value]}</span> : null}
            </label>
          ))}
        </div>
        {error("kind")}
      </fieldset>
      <fieldset>
        <legend>Language of the text</legend>
        <div className="studio-choices">
          {LANGS.map((value) => (
            <label key={value}>
              <input
                type="radio"
                name="lang"
                value={value}
                checked={lang === value}
                onChange={() => setLang(value)}
              />
              {LANG_LABELS[value]}
            </label>
          ))}
        </div>
        {error("lang")}
      </fieldset>
      <div className="studio-field">
        <label htmlFor={`${id}-title`}>Title</label>
        <input
          id={`${id}-title`}
          name="title"
          required
          maxLength={300}
          lang={lang === "mixed" ? undefined : lang}
          autoComplete="off"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          aria-invalid={errors.title ? true : undefined}
          aria-describedby={described("title")}
          className="new-work-title"
        />
        {error("title")}
      </div>
      <div className="studio-field">
        <label htmlFor={`${id}-slug`}>Web address</label>
        <input
          id={`${id}-slug`}
          name="slug"
          required
          maxLength={120}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          value={slug}
          onChange={(event) => setOwnSlug(event.target.value)}
          aria-invalid={errors.slug ? true : undefined}
          aria-describedby={described("slug", `${id}-slug-hint`)}
        />
        <p id={`${id}-slug-hint`} className="studio-note">
          The end of the public link once published, for example <code>first-rain</code>. Lowercase
          Latin letters, digits and hyphens.
        </p>
        {error("slug")}
      </div>
      <p className="studio-note">
        A new work is a private draft: only you can see it until you publish it. Its description,
        cover and access can be set later.
      </p>
      {state.error ? (
        <p role="alert" className="studio-error">
          {state.error}
        </p>
      ) : null}
      <button type="submit" disabled={pending} className="button">
        {pending ? "Creating…" : "Create and open the editor"}
      </button>
    </form>
  );
}
