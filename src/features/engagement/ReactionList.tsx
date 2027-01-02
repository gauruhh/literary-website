"use client";

import { useEffect, useId, useRef, useState, type RefObject } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { Glyph } from "@/components/ui/Glyph";
import { close as cross, down } from "@/components/ui/icon-paths";
import { toLocaleDigits } from "@/lib/i18n/digits";
import {
  REACTION_EMOJI,
  REACTION_KINDS,
  totalOf,
  type ReactionCounts,
  type ReactionKind,
} from "./kinds";
import { listReactions, type PeopleError, type PeopleResult, type ReactionPerson } from "./people";

/*
 * Who reacted (the owner's approved pictures, 2026-12-27): a sheet from the bottom on phones, a
 * box in the middle on wider screens. Loaded, and its names asked for, only when a signed-in
 * reader opens it. A native modal <dialog>: the page behind is inert and keeps its place.
 */

const PER_PAGE = 20;
/** Pulled down this far (CSS px), the sheet closes. */
const PULLED = 90;

export type ReactionListLabels = {
  kinds: Record<ReactionKind, string>;
  people: string;
  all: string;
  more: string;
  close: string;
  loading: string;
  nobody: string;
  unnamed: string;
  retry: string;
  listFailed: string;
  listUnavailable: string;
};
type Filter = ReactionKind | "all";
type Listed = {
  people: ReactionPerson[];
  more: boolean;
  state: "loading" | "ready" | Exclude<PeopleError, "signIn">;
};
const START: Listed = { people: [], more: false, state: "loading" };

export function ReactionList({
  workId,
  locale,
  counts: known,
  labels,
  openerRef,
  onClose,
  onSignedOut,
}: {
  workId: string;
  locale: string;
  counts: ReactionCounts;
  labels: ReactionListLabels;
  /** What opened the list: the focus returns there. */
  openerRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  onSignedOut: () => void;
}) {
  const [counts, setCounts] = useState(known);
  const [filter, setFilter] = useState<Filter>("all");
  const [height, setHeight] = useState<number>();
  const [lists, setLists] = useState<Partial<Record<Filter, Listed>>>({});
  const box = useRef<HTMLDialogElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  const pull = useRef<number | null>(null);
  const id = useId();
  const list = lists[filter] ?? START;
  const countOf = (which: Filter) => (which === "all" ? totalOf(counts) : counts[which]);
  const filters: Filter[] = [
    "all",
    ...REACTION_KINDS.filter((kind) => counts[kind] > 0 || kind === filter),
  ];

  const ask = (which: Filter, shown: ReactionPerson[]) =>
    listReactions({
      workId,
      kind: which === "all" ? null : which,
      after: shown.slice(-PER_PAGE).map((person) => person.ref),
    }).catch((): PeopleResult => ({ ok: false, error: "failed" }));
  function take(which: Filter, result: PeopleResult) {
    if (!result.ok && result.error === "signIn") {
      onClose();
      onSignedOut();
      return;
    }
    if (result.ok && result.counts) setCounts(result.counts);
    setLists((now) => {
      const before = now[which]?.people ?? [];
      if (!result.ok) {
        const state = result.error === "unavailable" ? "unavailable" : "failed";
        return { ...now, [which]: { people: before, more: false, state } };
      }
      const seen = new Set(before.map((person) => person.ref));
      const people = [...before, ...result.people.filter((person) => !seen.has(person.ref))];
      return { ...now, [which]: { people, more: result.more, state: "ready" } };
    });
  }
  const start = (which: Filter, shown: ReactionPerson[]) => {
    setLists((now) => ({
      ...now,
      [which]: { people: shown, more: now[which]?.more ?? false, state: "loading" },
    }));
    void ask(which, shown).then((result) => take(which, result));
  };

  useEffect(() => {
    const dialog = box.current!;
    const opener = openerRef.current;
    const place = window.scrollY;
    if (!dialog.open) dialog.showModal();
    tabs.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
    void ask("all", []).then((result) => take("all", result));
    return () => {
      dialog.close();
      // Back where the reader was, also when the page behind was moved meanwhile.
      opener?.focus({ preventScroll: true });
      if (window.scrollY !== place) window.scrollTo({ top: place, behavior: "instant" });
    };
    // Once: later pages and filters are asked for by the reader.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function show(which: Filter) {
    // The box keeps the height it has: a shorter list does not make it jump.
    setHeight(inner.current?.getBoundingClientRect().height);
    setFilter(which);
    panel.current?.scrollTo({ top: 0 });
    if (!lists[which]) start(which, []);
  }
  /** Tabs: the arrow keys, Home and End move and choose. */
  function move(event: React.KeyboardEvent) {
    const at = filters.indexOf(filter);
    const to = {
      ArrowRight: (at + 1) % filters.length,
      ArrowLeft: (at - 1 + filters.length) % filters.length,
      Home: 0,
      End: filters.length - 1,
    }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    show(filters[to]!);
    const tab = tabs.current?.querySelectorAll<HTMLElement>('[role="tab"]')[to];
    tab?.focus({ preventScroll: true });
    tab?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  // The sheet follows the finger on its handle; far enough down, it closes.
  const drag = (distance: number | null) => {
    const sheet = box.current;
    if (sheet) sheet.style.translate = distance ? `0 ${distance}px` : "";
  };
  const release = (event: React.PointerEvent, closes: boolean) => {
    if (pull.current === null) return;
    const distance = event.clientY - pull.current;
    pull.current = null;
    if (closes && distance > PULLED) onClose();
    else drag(null);
  };

  const without = list.state === "ready" && !list.more && list.people.length < countOf(filter);
  const message =
    list.state === "loading"
      ? labels.loading
      : list.state === "failed"
        ? labels.listFailed
        : list.state === "unavailable"
          ? labels.listUnavailable
          : without
            ? labels.unnamed
            : list.people.length === 0
              ? labels.nobody
              : null;
  return (
    <dialog
      ref={box}
      className="people"
      aria-label={labels.people}
      data-testid="reaction-list"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        // The dialog itself is only what lies outside its content: the dimmed page.
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div ref={inner} className="people-box" style={{ minBlockSize: height }}>
        <div
          className="people-grip"
          onPointerDown={(event) => {
            if (event.pointerType === "mouse" || (event.target as Element).closest("button"))
              return;
            pull.current = event.clientY;
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            if (pull.current !== null) drag(Math.max(0, event.clientY - pull.current));
          }}
          onPointerUp={(event) => release(event, true)}
          onPointerCancel={(event) => release(event, false)}
        >
          <span className="people-handle" aria-hidden="true" />
          <button
            type="button"
            className="people-close"
            aria-label={labels.close}
            data-testid="reaction-list-close"
            onClick={onClose}
          >
            <Glyph d={cross} />
          </button>
        </div>
        <div
          ref={tabs}
          role="tablist"
          aria-label={labels.people}
          className="people-filters"
          onKeyDown={move}
        >
          {filters.map((which) => (
            <button
              key={which}
              type="button"
              role="tab"
              id={`${id}-${which}`}
              aria-selected={which === filter}
              aria-controls={`${id}-list`}
              tabIndex={which === filter ? 0 : -1}
              className="people-filter"
              data-filter={which}
              onClick={() => show(which)}
            >
              {which === "all" ? (
                labels.all
              ) : (
                <>
                  <span className="reaction-emoji" aria-hidden="true">
                    {REACTION_EMOJI[which]}
                  </span>
                  <span className="sr-only">{labels.kinds[which]}</span>
                </>
              )}{" "}
              <span>{toLocaleDigits(countOf(which), locale)}</span>
            </button>
          ))}
        </div>
        <div
          ref={panel}
          role="tabpanel"
          id={`${id}-list`}
          aria-labelledby={`${id}-${filter}`}
          aria-busy={list.state === "loading"}
          tabIndex={0}
          className="people-panel"
        >
          {list.people.length > 0 ? (
            <ul className="people-list">
              {list.people.map((person) => (
                <li key={person.ref} className="people-person" data-testid="reaction-person">
                  <Avatar
                    src={person.picture ? `/api/avatar/reaction/${person.ref}` : null}
                    initial={person.initial}
                    size="small"
                  />
                  <span className="people-name">{person.name}</span>
                  <span className="reaction-emoji" aria-hidden="true">
                    {REACTION_EMOJI[person.kind]}
                  </span>
                  <span className="sr-only">{labels.kinds[person.kind]}</span>
                </li>
              ))}
            </ul>
          ) : null}
          <p role="status" className="people-note" data-testid="reaction-list-status">
            {message}
          </p>
          {list.state === "failed" ? (
            <button
              type="button"
              className="people-more"
              onClick={() => start(filter, list.people)}
            >
              {labels.retry}
            </button>
          ) : list.more && list.state === "ready" ? (
            <button
              type="button"
              className="people-more"
              data-testid="reaction-list-more"
              onClick={() => {
                // The button gives way to the names: the focus stays in the list.
                panel.current?.focus({ preventScroll: true });
                start(filter, list.people);
              }}
            >
              {labels.more}
              <Glyph d={down} className="engage-chevron" />
            </button>
          ) : null}
        </div>
      </div>
    </dialog>
  );
}
