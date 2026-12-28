"use client";

import { useEffect, useRef, useState } from "react";
import { Glyph } from "@/components/ui/Glyph";
import { down } from "@/components/ui/icon-paths";

/**
 * "On this page": beside the text on wide screens, with the section being read marked; on phones
 * folded under the title. Ordinary links to the sections, so they work without script too; only
 * the mark needs it.
 */
export function PolicyContents({ title, sections }: { title: string; sections: string[] }) {
  const [current, setCurrent] = useState(0);
  const fold = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    let waiting = 0;
    const look = () => {
      waiting = 0;
      const all = [...document.querySelectorAll(".policy-section")];
      const end = innerHeight + scrollY >= document.documentElement.scrollHeight - 2;
      const passed = all.filter((s) => s.getBoundingClientRect().top < innerHeight * 0.3).length;
      setCurrent(end && scrollY > 0 ? all.length - 1 : Math.max(0, passed - 1));
    };
    const soon = () => (waiting ||= requestAnimationFrame(look));
    soon();
    addEventListener("scroll", soon, { passive: true });
    addEventListener("resize", soon);
    return () => {
      cancelAnimationFrame(waiting);
      removeEventListener("scroll", soon);
      removeEventListener("resize", soon);
    };
  }, []);

  const list = (
    <ol>
      {sections.map((name, index) => (
        <li key={name}>
          <a
            href={`#section-${index + 1}`}
            aria-current={index === current ? "location" : undefined}
            onClick={() => fold.current?.removeAttribute("open")}
          >
            {name}
          </a>
        </li>
      ))}
    </ol>
  );
  return (
    <>
      <nav aria-label={title} className="policy-contents">
        <p aria-hidden="true">{title}</p>
        {list}
      </nav>
      <details ref={fold} className="policy-fold">
        <summary>
          {title}
          <Glyph d={down} className="site-icon" />
        </summary>
        <nav aria-label={title}>{list}</nav>
      </details>
    </>
  );
}
