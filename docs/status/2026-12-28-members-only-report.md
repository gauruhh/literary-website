# Social links and contact for signed-in readers (P7-8 B)

Date: 2026-12-28 · Built and tested on the laptop. Not pushed, merged or deployed. For the owner's review.

## 1. What happens now

| Who | Presses a social icon | Opens Contact |
|---|---|---|
| Guest | A new tab with the sign-in prompt (Create an account, Sign in, Not now). After signing in or registering, the page asked for opens | The page with the same prompt in the form's place. After signing in, the form is there |
| Signed-in reader | The author's page opens in a new tab | The form, with the account's name and email filled in and locked |

- The icons and the Contact link are where they were, for everyone, in the approved order and colours.
- Pages link to `/go/facebook`, `/go/x`, `/go/whatsapp` and `/go/instagram` only. The server asks Supabase who is asking,
  each time, and only then redirects. The four names are fixed; an address in the request is ignored.
- The real addresses are private server settings, not in the code, because the repository is public.
- The language is kept through sign-in, registration and the confirmation email.
- Contact is no longer in the sitemap or offered to search engines, because guests cannot use it.
- Reading pages gained no script.

## 2. Test results

| Test | Result |
|---|---|
| Can a guest get the real addresses? 127 answers of the server that holds them (pages in both languages, scripts, source maps, sitemap, `/go` asked directly, with a made-up session, in the background) | None contained an address |
| The files the production build gives to browsers | 0 of 90 files and 0 of 111 stored pages contain an address or setting; no source maps |
| New signed-in tests: icons, sign-in and registration return, ended session, form, lost answer, offline, empty message, hidden field, hourly limit, without JavaScript | Chromium 9 of 9; WebKit 7 and Firefox 7, with 2 in each that run in Chromium only (hourly limit, without JavaScript) |
| Existing signed-in tests: accounts, protected works, reactions, covers | 41 of 41 in each of the three browsers |
| Complete public tests, four browser setups | 636 passed, 108 skipped, 24 failed: see below |
| Unit tests, types, lint, formatting, build and build guards | 917 unit tests passed; all others clean |

**The 24 failures.** Eight were one footer test, in both languages and four setups: it also measured the icons that About
hides in its footer, because About shows them itself. The test now measures visible links, and checks a second page where
the icons do show; repeated, it passes everywhere. The other 16 are the known WebKit-on-Windows Tab-key failures (15 page
structure tests and returning header 11-12). They stay documented.

The signed-in tests ran against a stand-in for Supabase on the laptop, with fabricated readers and made-up addresses. No
message was sent to anyone. These changes have not run in GitHub's CI.

## 3. Faults found and corrected on the way

1. **A message could be lost when the sign-in ended while writing.** The page redrew itself without the form. The first
   tests missed it, because the stand-in did not sign its sessions as Supabase does; it does now.
2. Without JavaScript, a refused message was lost. It is given back now.
3. An empty message was marked, but the cursor did not go to it. It does now.
4. The new pages first had the weaker security header of the public pages. They have the strict one now.

## 4. Not tested

- The four real destinations as a signed-in reader of the real site: this needs the owner's own sign-in.
- Real delivery of a message: the sending service is not set up, so on the real site the form says so and is off.
- A real phone, and a screen reader.

## 5. For the owner

1. **X:** its page refuses automated browsers, so please open that one yourself. X does confirm that the account exists.
2. **At launch:** the four `SOCIAL_*_URL` settings and the four `CONTACT_*` settings go into the hosting platform
   (`docs/runbooks/gauruh-email-setup.md`).
3. **Nepali wording**, proposed by Claude:

| English | Nepali |
|---|---|
| {name} (opens in a new tab) | {name} (नयाँ ट्याबमा खुल्छ) |
| This link is not available yet. Please come back later. | यो लिङ्क अहिले उपलब्ध छैन। कृपया पछि फेरि आउनुहोस्। |
| Sign in to open {name} | {name} खोल्न साइन इन गर्नुहोस् |
| Sign in to write to the author | लेखकलाई लेख्न साइन इन गर्नुहोस् |
| Reading stays open to everyone. This needs a free reader account. | पढ्न सबैलाई खुला छ। यसका लागि निःशुल्क पाठक खाता चाहिन्छ। |
| From your account. Used only to answer you. | तपाईंको खाताबाट। तपाईंलाई जवाफ दिन मात्र प्रयोग हुन्छ। |
| Your sign-in has ended or could not be checked. Your message is still here. Sign in, then send it again. | तपाईंको साइन इन सकियो वा जाँच्न सकिएन। तपाईंको सन्देश यहीँ छ। साइन इन गरेर फेरि पठाउनुहोस्। |
| Sign in (opens in a new tab) | साइन इन गर्नुहोस् (नयाँ ट्याबमा खुल्छ) |
| You are now signed in with another account. Check the name and email address, then send again. | अहिले तपाईं अर्को खाताबाट साइन इन हुनुहुन्छ। नाम र इमेल ठेगाना जाँचेर फेरि पठाउनुहोस्। |
| Continue to the page you asked for | तपाईंले खोज्नुभएको पृष्ठमा जानुहोस् |

Pictures: the evidence folder of the branding work, "4 members only" (six sheets, fabricated data).

## 6. Later the same day: Facebook and the tooltips

- **Facebook:** the profile now opens for people who are not signed in to Facebook (it did not at the first check). The
  sharing link leads to the owner's profile, and Facebook names that profile's direct address as the official one. The
  setting now holds the direct address. Facebook covers the profile with its own sign-in window, which can be closed.
- **All four addresses:** a made-up signed-in reader is sent to exactly the stored address; a guest gets the prompt. The
  search for the addresses as a guest was repeated: 127 answers, none found.
- **Tooltips:** the icons show no text under the mouse any more. Their names for screen readers, with "opens in a new
  tab", are unchanged; a test guards both. Sizes, spacing, colours and sign-in rules are unchanged.
- **Tests:** icons, guests and colours in four browser setups: 178 passed, 22 skipped (not meant for that setup).
  Signed-in tests: Chromium 9, WebKit 7, Firefox 7, all passed.
