"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Glyph } from "@/components/ui/Glyph";
import { down, heart } from "@/components/ui/icon-paths";
import { GUEST_PROMPT_ID } from "@/features/reading/guest";
import { REACTION_EMOJI, REACTION_KINDS, type ReactionKind } from "./kinds";

/*
 * "Like" with its floating choice of five (the owner's approved pictures, 2026-12-27). A press
 * gives Love, or takes the active reaction back. The choice opens by resting the mouse on Like,
 * by a long press, or with the arrow button, which also serves the keyboard.
 */

const OPEN_AFTER = 180;
const CLOSE_AFTER = 300;
const LONG_PRESS = 450;
/** A finger that moves this far is scrolling, not pressing (CSS px). */
const MOVED = 10;

export type ReactionControlLabels = {
  like: string;
  choose: string;
  kinds: Record<ReactionKind, string>;
};

export function ReactionControl({
  active,
  ready,
  guest,
  labels,
  noticeId,
  onChoose,
}: {
  active: ReactionKind | null;
  ready: boolean;
  /** Signed out after all: both buttons open the page's guest prompt. */
  guest: boolean;
  labels: ReactionControlLabels;
  /** The line that says who can see the reaction. */
  noticeId: string;
  onChoose: (kind: ReactionKind) => void;
}) {
  // "rest": opened by the resting mouse, so leaving closes it; "held": stays until dismissed.
  const [open, setOpen] = useState<false | "rest" | "held">(false);
  const [below, setBelow] = useState(false);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const like = useRef<HTMLButtonElement>(null);
  const arrow = useRef<HTMLButtonElement>(null);
  const picker = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const start = useRef<{ x: number; y: number } | null>(null);
  /** The press that opened the choice: the click that follows it must not react. */
  const longPress = useRef(false);
  const focusFirst = useRef(false);
  const usable = ready && !guest;

  const later = (action: () => void, after: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(action, after);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  // Above the toolbar; below it only when there is no room above in the window.
  useLayoutEffect(() => {
    if (!open || !root.current || !picker.current) return;
    setBelow(root.current.getBoundingClientRect().top < picker.current.offsetHeight + 16);
    if (focusFirst.current) {
      focusFirst.current = false;
      const first =
        picker.current.querySelector<HTMLElement>('[aria-pressed="true"]') ??
        picker.current.querySelector("button");
      first?.focus({ preventScroll: true });
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (picker.current?.contains(document.activeElement)) arrow.current?.focus();
      clearTimeout(timer.current);
      setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  function pick(kind: ReactionKind) {
    clearTimeout(timer.current);
    if (picker.current?.contains(document.activeElement)) {
      like.current?.focus({ preventScroll: true });
    }
    setOpen(false);
    onChoose(kind);
  }

  /** The arrow keys move along the five; Tab does too. */
  function move(event: React.KeyboardEvent) {
    const all = [...(picker.current?.querySelectorAll("button") ?? [])];
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    const to = {
      ArrowRight: (at + 1) % all.length,
      ArrowLeft: (at - 1 + all.length) % all.length,
      Home: 0,
      End: all.length - 1,
    }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    all[to]?.focus();
  }

  const prompt = guest
    ? ({ popoverTarget: GUEST_PROMPT_ID, "aria-haspopup": "dialog" } as const)
    : null;
  return (
    <div
      ref={root}
      className="engage-half"
      data-testid="reactions"
      data-ready={ready ? "" : undefined}
      onPointerEnter={(event) => {
        if (usable && event.pointerType === "mouse") {
          later(() => setOpen((now) => now || "rest"), OPEN_AFTER);
        }
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") {
          later(() => setOpen((now) => (now === "rest" ? false : now)), CLOSE_AFTER);
        }
      }}
      onMouseDown={(event) => {
        // Safari gives a pressed button no focus but takes it from the one that has it: the
        // choice would lose the focus and close before the press counts.
        if (open) event.preventDefault();
      }}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
          setOpen(false);
        }
      }}
    >
      <button
        ref={like}
        type="button"
        className="engage-button engage-like"
        aria-pressed={guest ? undefined : active !== null}
        aria-describedby={usable ? noticeId : undefined}
        data-kind={active ?? undefined}
        data-testid="like"
        disabled={!ready}
        {...prompt}
        onPointerDown={(event) => {
          longPress.current = false;
          if (!usable || event.pointerType === "mouse") return;
          start.current = { x: event.clientX, y: event.clientY };
          later(() => {
            longPress.current = true;
            setOpen("held");
          }, LONG_PRESS);
        }}
        onPointerMove={(event) => {
          const from = start.current;
          if (from && Math.hypot(event.clientX - from.x, event.clientY - from.y) > MOVED) {
            start.current = null;
            clearTimeout(timer.current);
          }
        }}
        onPointerUp={() => {
          if (start.current) clearTimeout(timer.current);
          start.current = null;
        }}
        onPointerCancel={() => {
          if (start.current) clearTimeout(timer.current);
          start.current = null;
        }}
        onContextMenu={(event) => {
          // The menu some phones open on a long press would cover the choice.
          if (start.current || longPress.current) event.preventDefault();
        }}
        onClick={(event) => {
          if (guest) return;
          if (longPress.current && event.detail !== 0) {
            longPress.current = false;
            return;
          }
          pick(active ?? "loved");
        }}
      >
        <span className="engage-face">
          {active ? (
            <span className="reaction-emoji" aria-hidden="true">
              {REACTION_EMOJI[active]}
            </span>
          ) : (
            <Glyph d={heart} className="engage-icon" />
          )}
          {/* Once chosen, the emoji alone (owner, 2026-12-27); its name is still read out. */}
          <span className={active ? "sr-only" : "engage-label"}>
            {active ? labels.kinds[active] : labels.like}
          </span>
        </span>
      </button>
      <button
        ref={arrow}
        type="button"
        className="engage-button engage-arrow"
        aria-label={labels.choose}
        aria-expanded={guest ? undefined : open !== false}
        aria-controls={open ? id : undefined}
        data-kind={active ?? undefined}
        data-testid="choose-reaction"
        disabled={!ready}
        {...prompt}
        onClick={() => {
          if (guest) return;
          clearTimeout(timer.current);
          if (open === "held") return setOpen(false);
          // Already open under the resting mouse: it stays open now, and takes the focus.
          focusFirst.current = true;
          setOpen("held");
        }}
      >
        <Glyph d={down} className="engage-chevron" />
      </button>
      {open ? (
        <div
          ref={picker}
          id={id}
          role="group"
          aria-label={labels.choose}
          aria-describedby={noticeId}
          className="reaction-picker"
          data-below={below ? "" : undefined}
          data-testid="reaction-picker"
          onKeyDown={move}
        >
          {REACTION_KINDS.map((kind) => (
            <button
              key={kind}
              type="button"
              className="reaction"
              aria-pressed={kind === active}
              aria-label={labels.kinds[kind]}
              title={labels.kinds[kind]}
              data-kind={kind}
              onClick={() => pick(kind)}
            >
              <span className="reaction-emoji" aria-hidden="true">
                {REACTION_EMOJI[kind]}
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
