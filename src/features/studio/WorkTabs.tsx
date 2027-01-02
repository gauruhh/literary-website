"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type ReactNode,
} from "react";

/*
 * The work's and the chapter's page (P7-7 E): one heading and a row of tabs. The open tab is
 * the address's hash, so a tab can be linked, reloaded and reached from the works list. Every
 * panel stays mounted: changing tabs never unmounts the editor, so nothing about saving, undo
 * or the cursor depends on it.
 */

type Tabs = {
  active: string;
  /** Opens a tab; `focus` moves the keyboard there (when the pressed control disappears). */
  open: (id: string, focus?: boolean) => void;
  /** Where the editor draws its saved versions: the History tab. */
  history: HTMLElement | null;
  /** The title as it is being written, for the heading. */
  setTitle: (title: string) => void;
};

const TabsContext = createContext<Tabs | null>(null);

/** Null outside a tabbed page. */
export const useWorkTabs = () => useContext(TabsContext);

export const HISTORY_TAB = "history";
const CHANGED = "studio-tab";

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  window.addEventListener(CHANGED, onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener(CHANGED, onChange);
  };
}

export function WorkTabs({
  title: savedTitle,
  lang,
  back,
  facts,
  actions,
  tabs,
}: {
  title: string;
  lang: string | undefined;
  back: ReactNode;
  facts: ReactNode;
  actions: ReactNode;
  /** The first one opens unless the address names another. History is filled by the editor. */
  tabs: { id: string; label: string; panel?: ReactNode }[];
}) {
  const hash = useSyncExternalStore(
    subscribe,
    () => window.location.hash.slice(1),
    () => "",
  );
  const first = tabs[0]!.id;
  const active = tabs.some((tab) => tab.id === hash) ? hash : first;
  const [title, setTitle] = useState(savedTitle);
  const [history, setHistory] = useState<HTMLElement | null>(null);
  const list = useRef<HTMLDivElement>(null);

  const open = useCallback(
    (id: string, focus = false) => {
      const { pathname, search } = window.location;
      // No state is passed: with its own state Next.js takes the call for its own and keeps the
      // old address, which the next refresh (after a cover is saved, say) would then bring back.
      window.history.replaceState(null, "", id === first ? pathname + search : `#${id}`);
      window.dispatchEvent(new Event(CHANGED));
      if (focus) list.current?.querySelector<HTMLElement>(`[data-tab="${id}"]`)?.focus();
    },
    [first],
  );

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const at = tabs.findIndex((tab) => tab.id === active);
    const next = {
      ArrowRight: (at + 1) % tabs.length,
      ArrowLeft: (at - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    open(tabs[next]!.id, true);
  }

  const value = useMemo(() => ({ active, open, history, setTitle }), [active, open, history]);

  return (
    <TabsContext value={value}>
      <header className="work-head">
        {back}
        <h1 lang={lang}>{title.trim() || "Untitled"}</h1>
        <div className="work-facts">{facts}</div>
        <div className="work-head-action">{actions}</div>
      </header>
      <div
        ref={list}
        role="tablist"
        aria-label="Parts of this page"
        className="work-tabs"
        onKeyDown={onKeyDown}
      >
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`tab-${tab.id}`}
            data-tab={tab.id}
            aria-selected={tab.id === active}
            aria-controls={`panel-${tab.id}`}
            tabIndex={tab.id === active ? 0 : -1}
            onClick={() => open(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          role="tabpanel"
          id={`panel-${tab.id}`}
          aria-labelledby={`tab-${tab.id}`}
          hidden={tab.id !== active}
          className="work-panel"
          ref={tab.id === HISTORY_TAB ? setHistory : undefined}
        >
          {tab.panel}
        </div>
      ))}
    </TabsContext>
  );
}
