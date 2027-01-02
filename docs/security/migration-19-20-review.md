# Migrations 19 and 20 security review: one reaction, and who reacted

**Date:** 2026-12-27 · **Phase:** 7, P7-8 A · **Status:** prepared and reviewed; **not applied** to any hosted
project. Each needs the owner's separate approval and a Backup before and after.

| | Migration 19 | Migration 20 |
|---|---|---|
| File | `20261227120000_one_reaction.sql` | `20261227130000_reaction_names.sql` |
| SHA-256 | `d986c2317c4f58642c6004587f5f195f37b2b8533e584128a36d369ab5db66a8` | `beac4cbb8b2fc3c9133ed8a5f9ae29ccf32ebb940790b04c7cb41ec50444534f` |
| Tests | `190_one_reaction`; parallel requests in `e2e-auth/engagement.spec.ts` | `200_reaction_names`; `engagement.spec.ts` |
| Purpose | The database keeps one reaction per reader and work | Signed-in readers with access can see who reacted |
| Depends on | Nothing (independent of 17 and 18) | 19 first |

## What was found in the database (2026-12-27, read-only totals only)

- The key of `reactions` is work, reader **and kind**: today one reader can store several reactions to one work. Four
  rows exist; one reader has several on one work. **That row set was not touched.**
- Who reacted is readable only by the reader concerned and the administrator. Totals are public for readable works.

## Migration 19

- A new reaction deletes the reader's other kinds on that work inside the same insert, for the website and for a direct
  request alike. A lock per reader and work makes requests that arrive together wait for each other; the last wins.
- The trigger runs with the reader's own rights: the existing policy lets it delete only their own rows. A refused
  insert (no access, limit, same kind again) is undone as a whole, so the earlier reaction stays.
- Existing rows are neither changed nor deleted. A reader who gave several keeps them until they next react there. A
  unique index would need those older rows removed first: the owner's decision, not prepared.
- **Before it is applied** the website already ends with one reaction (the server removes the older one after each new
  one, also with quick presses and two windows). A direct request to the database could still store several.

## Migration 20

| Check | Verdict |
|---|---|
| Visitors | No right to execute either function; the server action refuses them before asking the database |
| Protected works | `private.can_read_work` at every call, for names and for each picture; access that ends closes both at once (tested) |
| Earlier reactions | Never named. The new column `shown_as` is null on every existing row; only reactions given or changed after the migration get a number and appear. The list says that earlier reactions are counted without names |
| Notice first | The line "Signed-in readers can see your name and reaction." stands under the toolbar for every signed-in reader and is read out with Like and with the choice. Apply the migration only where this version of the site is running |
| What is given out | Display name, whether there is a picture, the reaction, and the reaction's own random number. No email address, no account number, no time |
| Pictures | Asked for by the reaction's number through `/api/avatar/reaction/…`; the page never holds the stored file's name |
| Table access | Unchanged: a reader still reads only their own rows and nobody's profile through a reaction (tested) |
| Input | zod in the server action (at most 20 numbers), then typed arguments in the database |
| Size | 20 names a page, 21 rows at most; index for the order; names are read in one query (no query per name) |
| Definer safety | `search_path = ''`, qualified names, wrappers are INVOKER; `anon` is not added to the guard's list |
| Service-role key | None in reader-reachable code |

**Findings:** none blocking.

- **N1 (low, as for comments since migration 5):** `reaction_picture` returns the stored file's name, which contains the
  account number, because the website may not use the service-role key here. The website never passes it on. A signed-in
  reader who calls the database directly could see that number; it opens nothing.
- **N2:** a display name is shown as the reader wrote it (the existing rules for names apply). Unlike a comment, a single
  reaction cannot be hidden by the author today. If names are ever misused, a small moderation tool would be needed.
- **N3:** a reader who does not want to be named can take the reaction back; there is no "react without a name".

## Before migration 20 is applied

The list opens, shows the filters and the numbers, and says "The names cannot be shown yet."

## Owner steps

1. Backup (with originals if new ones were uploaded), then 19, then 20, in the SQL Editor; then a Backup.
2. Claude verifies read-only: the functions, their rights, the unchanged number of rows, and no named earlier reaction.
