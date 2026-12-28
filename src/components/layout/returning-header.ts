// When the reader last went back or forward. The browser then puts the page back to its earlier
// place in one jump: that is not the reader scrolling, so the header stays.
let travelled = -Infinity;
// Back to top (a link to #top) makes the same event, though nobody went back; Firefox some
// frames later.
let toTop = -Infinity;
addEventListener("popstate", () => {
  const now = performance.now();
  if (now - toTop > 500) travelled = now;
});

/** Scrolling this far in one direction (CSS px) counts as deliberate (HDR-01: more than 10). */
export const RETURN_THRESHOLD = 12;

/**
 * Phase 7 P7-5 E2 (HDR-01): the returning header's behaviour, on every reader page (owner,
 * 2026-12-28; before that on the listing pages only). ReturningHeader loads this module with a
 * dynamic import once the page has started.
 *
 * It marks the shared header with `data-returning`; CSS (chrome.css) then makes it sticky and
 * slides it away or back. Without this script the attribute is absent and the header stays in its
 * place at the top of the page.
 *
 * - One passive scroll listener and at most one animation frame per frame; the attribute is
 *   written only when the state changes.
 * - Hides after a deliberate scroll down (more than RETURN_THRESHOLD px in one direction, below
 *   the header's own place), returns after a deliberate scroll up; small or alternating movements
 *   change nothing, so it never flickers.
 * - Never hides at the top, with keyboard focus on one of its controls (CSS also keeps it shown
 *   at once), or with the menu open. Overscroll (elastic bounce) is ignored: the position is clamped.
 * - Never moves on a page with little to scroll, and never returns over a field that is being
 *   typed in (a phone scrolls by itself when its keyboard opens).
 * - Anchor targets and focused elements are kept clear of it by scroll padding, which follows the
 *   header's measured height (`--returning-header`). Back to top still reaches the very top.
 */
export function startReturningHeader(): () => void {
  const header = document.querySelector<HTMLElement>(".site-header");
  if (!header) return () => {};
  const root = document.documentElement;
  let hidden = false;
  let lastY = 0;
  let travel = 0;
  let frame = 0;

  const room = () => Math.max(root.scrollHeight - window.innerHeight, 0);
  const position = () => Math.min(Math.max(window.scrollY, 0), room());
  // A field being typed in that the header would cover.
  const coversField = () => {
    const field = document.activeElement;
    if (!field?.matches("input, textarea, select") || header.contains(field)) return false;
    const { top, bottom } = field.getBoundingClientRect();
    return bottom > 0 && top < header.offsetHeight;
  };
  const show = (visible: boolean) => {
    if (hidden === !visible) return;
    hidden = !visible;
    header.dataset.returning = visible ? "shown" : "hidden";
  };
  // The header's own place in the page (below the preview line), read from the element before
  // it: a sticky element's own offsets can include its stuck position.
  const naturalBottom = () => {
    const before = header.previousElementSibling as HTMLElement | null;
    return (before ? before.offsetTop + before.offsetHeight : 0) + header.offsetHeight;
  };
  // Kept in view by keyboard focus on one of its controls (:focus-visible, so a focused control
  // is never hidden), or by the open menu. Not by the header's own focus (the Back to top
  // target, focused by the fragment), nor by a control a mouse click or tap focused: with
  // either, the header stayed shown for good (owner's observation, 2026-12-24).
  const keepShown = () => header.querySelector(":focus-visible, details[open]") !== null;

  const update = () => {
    frame = 0;
    const y = position();
    const delta = y - lastY;
    lastY = y;
    const restored = Math.abs(delta) > 100 && performance.now() - travelled < 500;
    if (restored || y <= naturalBottom() || keepShown() || room() < window.innerHeight / 2) {
      travel = 0;
      show(true);
      return;
    }
    if (delta === 0) return;
    // Distance travelled in the current direction; a change of direction starts again.
    travel = Math.sign(delta) === Math.sign(travel) ? travel + delta : delta;
    if (travel > RETURN_THRESHOLD) show(false);
    else if (travel < -RETURN_THRESHOLD) show(!coversField());
  };
  const onScroll = () => {
    if (!frame) frame = requestAnimationFrame(update);
  };
  const reveal = () => {
    travel = 0;
    show(true);
  };
  // Tab or Shift+Tab into the hidden header: at that instant the control is still off screen,
  // so the browser would scroll the page (by hundreds of pixels; a sticky header cannot be
  // scrolled into view). The header shows at once (CSS :has(:focus-visible)) and the page is put back
  // where it was when the key was pressed, before the next frame is drawn.
  let tabFrom: number | null = null;
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Tab") return;
    tabFrom = hidden ? window.scrollY : null;
    requestAnimationFrame(() => (tabFrom = null));
  };
  const onFocusIn = () => {
    const from = tabFrom;
    tabFrom = null;
    reveal();
    if (from !== null)
      requestAnimationFrame(() => window.scrollTo({ top: from, behavior: "instant" }));
  };
  // Back to top targets the header (#top). A sticky header is always "in view", so the browser's
  // own jump would stop short (by one window, with its 100vh scroll margin), and browsers make
  // that jump at different moments (Firefox after the next frame). So the page goes to the very
  // top here, at once; the header is the accepted static one for that moment, the browser's jump
  // then has nowhere to go and only moves focus to the header.
  let restore = 0;
  const onClick = (event: MouseEvent) => {
    if (!(event.target as Element | null)?.closest?.('a[href="#top"]')) return;
    // A modified or non-primary click opens a new tab or window: this page stays where it is.
    const modified = event.ctrlKey || event.metaKey || event.shiftKey || event.altKey;
    if (event.defaultPrevented || event.button !== 0 || modified) return;
    delete header.dataset.returning;
    toTop = performance.now();
    window.scrollTo({ top: 0, behavior: "instant" });
    cancelAnimationFrame(restore);
    restore = requestAnimationFrame(() => {
      hidden = false;
      travel = 0;
      lastY = position();
      header.dataset.returning = "shown";
    });
  };

  // Any other way the page navigates to #top (for example a browser that follows a middle click
  // in this tab) ends with the header itself focused, as the fragment's target; nothing else
  // focuses it (Tab reaches only its links). The page then goes to the very top too.
  // Safari is the exception: a press on a link there focuses the header around it, not the link.
  // Moving the page then would take the link away from under the finger.
  let pressing = false;
  const onPress = () => {
    pressing = true;
    setTimeout(() => (pressing = false));
  };
  const onHeaderFocus = () => {
    if (window.scrollY > 0 && !pressing) window.scrollTo({ top: 0, behavior: "instant" });
  };

  lastY = position();
  header.dataset.returning = "shown";
  const measure = new ResizeObserver(() =>
    root.style.setProperty("--returning-header", `${header.offsetHeight}px`),
  );
  measure.observe(header);
  window.addEventListener("scroll", onScroll, { passive: true });
  header.addEventListener("focusin", onFocusIn);
  document.addEventListener("keydown", onKeyDown, true);
  // The menu's <details> toggle does not bubble; listen in the capture phase.
  header.addEventListener("toggle", reveal, true);
  document.addEventListener("click", onClick);
  header.addEventListener("mousedown", onPress, true);
  header.addEventListener("focus", onHeaderFocus);

  return () => {
    document.removeEventListener("click", onClick);
    header.removeEventListener("mousedown", onPress, true);
    header.removeEventListener("focus", onHeaderFocus);
    cancelAnimationFrame(restore);
    window.removeEventListener("scroll", onScroll);
    header.removeEventListener("focusin", onFocusIn);
    document.removeEventListener("keydown", onKeyDown, true);
    header.removeEventListener("toggle", reveal, true);
    measure.disconnect();
    if (frame) cancelAnimationFrame(frame);
    delete header.dataset.returning;
    root.style.removeProperty("--returning-header");
  };
}
