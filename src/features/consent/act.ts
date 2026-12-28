import { CHOICE_COOKIE, CHOICE_EVENT, CHOICE_SECONDS, readChoice, type Choice } from "./choice";
import { asksNotToBeCounted } from "./signal";

/** What a press on a `data-consent` element does. Loaded with the first press (ConsentIsland). */
export function act(pressed: HTMLElement) {
  const dialog = document.querySelector<HTMLDialogElement>("#cookie-preferences")!;
  const analytics = dialog.querySelector("input")!;
  const wish = pressed.dataset.consent;
  if (wish === "open") {
    // What is kept now. Before any choice the switch shows the proposal (owner, decision 9): the
    // button then says "Accept analytics and save", and only pressing it is an agreement.
    analytics.disabled = asksNotToBeCounted(
      navigator,
      (window as Window & { doNotTrack?: string | null }).doNotTrack,
    );
    analytics.checked = !analytics.disabled && readChoice(document.cookie) !== "essential";
    if (!dialog.open) dialog.showModal();
    // The browser's Back changes the page underneath.
    addEventListener("popstate", () => dialog.close(), { once: true });
    return;
  }
  // Closing returns the focus to where the preferences were opened, as Escape does.
  if (dialog.open) dialog.close();
  if (wish === "close") return;
  keep(wish === "save" ? (analytics.checked ? "all" : "essential") : (wish as Choice));
}

function keep(choice: Choice) {
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${CHOICE_COOKIE}=${choice}; Max-Age=${CHOICE_SECONDS}; Path=/; SameSite=Lax${secure}`;
  // The same cookie from the server: Safari keeps one written here for seven days only. Offline,
  // the choice holds all the same.
  void fetch("/api/cookie-choice", {
    method: "POST",
    body: new URLSearchParams({ choice }),
    keepalive: true,
  }).catch(() => {});

  if (document.querySelector("#cookie-banner")?.contains(document.activeElement)) {
    // The banner goes: the reader continues with the page, without a jump.
    document.querySelector<HTMLElement>("#content")?.focus({ preventScroll: true });
  }
  delete document.documentElement.dataset.ask;
  const said = document.querySelector<HTMLElement>("#cookie-saved");
  if (said) {
    said.textContent = "";
    requestAnimationFrame(() => (said.textContent = said.dataset.saved ?? ""));
  }
  dispatchEvent(new Event(CHOICE_EVENT));
}
