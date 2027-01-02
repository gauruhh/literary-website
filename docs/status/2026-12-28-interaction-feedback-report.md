# One colour feedback for the whole site (P7-8 B)

**Owner's decision of 2026-12-28; checklist POL-09. Built for the owner's review; not accepted yet.**
A targeted refinement: no redesign, no new feature, no migration, no new dependency.

## 1. What changed

- Links, clickable titles and icons turn scarlet under the mouse and while pressed, in 150 ms, and go back. An icon
  and its words change together. It is the same on the reader site, the account and the Author Studio.
- The lines under standalone links are gone, at rest and on hover: work titles, chapter titles, series links, account
  links, "Show all comments", footer, Studio lists.
- Links and icons no longer shrink when pressed. Buttons still do (0.98).
- One shared mechanism in `src/styles/interaction.css`: an animated percentage, `--tint`, and one list of elements.
  Components take their colour from it. `color` itself has no transition, so theme changes stay instant (K1).
- On a laptop with a mouse and a touch screen, the red used to stay after a tap. A short addition to the existing theme
  script now marks the page while the last pointer was a finger, and hover colours do not apply then.

## 2. Kept as it was

Filled buttons, destructive actions, disabled and selected states, form controls, the emoji reactions, the marks of the
current page, focus rings, all literary text, and the small accepted movements of E1 (card cover 2 px, arrow 3 px,
footer mark).

## 3. For the owner to know

1. **Coloured collection bars** ("yatri" and the others): no approved red is readable on them (1.1 to 3.7:1), so the
   title keeps its colour and a scarlet line appears at the bar's edge.
2. **The author's links inside a text** had no visible sign at all. They now have a thin muted line, because a link in a
   sentence must be recognisable without colour. The words and their colour are unchanged; footnote numbers get no line.
3. `#FF0018` is used only for the large rows of the phone menu. Smaller text uses `#C8001A` and `#FF5A66`.
4. **Phones:** in the simulated phone the red shows within about 20 ms of a tap and fades after it. With a long hold it
   showed only when the finger lifted. Real phones may differ: a look on a real phone is still needed.

## 4. Verification

| Check | Result |
|---|---|
| Every kind of control (about 240): rest, hover, press, leave; Chromium, WebKit, Firefox; 1440 and 390 px | Red on hover and press, back afterwards, no line, no movement (only opened lists and pressed buttons change size). Four controls the Firefox audit misread were checked again one by one and pass |
| The owner's site, read-only: Yatree III, II and 1, the series page, recommendations, chapter titles, header icons, footer; both languages and themes, computer and phone size | Pass. No text was read, nothing was saved |
| Accessibility scans: 616 page states, half of them with every link in its red state; both languages and themes | 0 findings |
| `e2e/interaction.spec.ts`, rewritten for the new rule, with the hybrid laptop and the instant theme change | 100 passed, 4 skipped (phone-only or computer-only), in Chromium, Firefox and WebKit |
| Reactions, comments, account and cover tests (Chromium) | 33 passed |
| Header, menu, search and foundation tests (Chromium, two sizes) | 125 passed, 2 failed: test 8 of the returning header expects a site without works; the local test site has some. CI decides |
| Unit tests, types, lint | 888 passed; clean |

Two faults were found and corrected on the way: Firefox keeps a link "pressed" after it is dragged with the mouse, which
left it red; and the K1 test now follows the theme button frame by frame, because the button answers the pointer while
the theme changes (every frame must be a colour of the new theme).

Pictures before and after are kept on the owner's computer, in the evidence folder of Phase 7
(`P7-8 B interaction colour 2026-12-28`).

Firefox findings 7, 11, 12 and 13 are unchanged and open.
