# Phase 2 security review (2026-12-02)

A focused manual review of the Phase 2 database, authorisation and authentication code, done
module by module before any migration is applied. An automated multi-agent review
(`/code-review ultra`) could not run: a first review of the whole repository exceeds its size
limit, and the owner chose not to restructure the repository or rewrite history.

**Scope:** the 7 migrations and 6 pgTAP files in `supabase/`, `supabase/config.jsonc`,
`src/lib/{env,auth,supabase,security}`, `src/proxy.ts`, `next.config.ts` and the GitHub
workflows. **Method:** read every policy, grant, trigger and function; check each against what
an anonymous visitor, a reader, an `aal1` admin and an `aal2` admin can actually do; check
external behaviour against official docs (Supabase CLI v3, Dependabot) via Context7. The hosted
dev project was inspected read-only and is empty.

## Severity scale
| Level | Meaning |
|---|---|
| High | Breaks a security boundary: reading drafts, admin rights without MFA, reading another reader's private data, leaking a secret |
| Medium | Abuse that harms the service or its cost without breaking a boundary |
| Low | Information disclosure of little value, or a hardening gap with another control in front of it |
| Info | No vulnerability; a note for later phases |

## Findings
| ID | Module | Severity | Finding | Status |
|---|---|---|---|---|
| SR2-01 | 5 Storage | **Medium** | Avatar policies only checked the folder (`avatars/{own id}/…`), so any reader could upload unlimited 1 MiB files and exhaust the free plan's storage quota | **Fixed**: exactly one object per reader, `{id}/avatar.{jpg,png,webp}`; `profiles.avatar_path` must match. 6 regression tests |
| SR2-02 | 2 Admin / 8 Comments | Low | Display names accepted control, zero-width-space and bidi-override characters, which help a reader impersonate someone (e.g. the author) next to a comment | **Fixed**: rejected by a check constraint; sign-up metadata is sanitised instead of failing; ZWJ/ZWNJ stay allowed for Nepali. 6 regression tests |
| SR2-03 | 8 Comments | Low | Signed-in readers could read `comments.moderated_by`, i.e. the administrator's account id | **Fixed**: column not granted to `authenticated`; the audit log keeps who moderated. 2 regression tests |
| SR2-04 | 8 Comments | Low | Rate limits count existing rows, so a reader can delete and re-insert to churn writes, and parallel requests can exceed the limit briefly. Net growth of the moderation queue stays bounded (10 per minute per account) | Accepted for now → OI-21 (Phase 5: server-side limiter for comment and reaction actions; CAPTCHA on sign-up) |
| SR2-05 | 4 Content | Low | A public media row exposes `private_path` (where the original sits in the private bucket). The bucket itself stays admin-only | Accepted → OI-22 (Phase 3: store originals under content-hash names, never titles) |
| SR2-06 | 3 Auth | Info | `getClaims()` verifies JWTs locally, so a signed-out session stays valid until expiry (1 h); RLS has the same model | Accepted; Supabase design. Revisit admin session length in Phase 3 |
| SR2-07 | 3 Auth | Info | Policies assume every `authenticated` user has a confirmed email. Anonymous sign-ins are off in `config.jsonc` | Runbook now checks they're off on the hosted project |
| SR2-08 | 6 Credentials | Info | The backup workflow installed `age` without refreshing the package index (could fail, never leaks) | **Fixed** |
| SR2-09 | 8 Comments | Info | The administrator can edit a reader's comment text; only moderation status changes are audited (`edited_at` is set) | Accepted; revisit with the moderation UI (Phase 5) |

No High findings. Nothing found allows reading drafts, gaining admin rights, acting without
MFA, or reading another reader's private data.

## Module conclusions
1. **Migrations and RLS.** Every table has RLS and explicit grants (revoke-then-grant); one
   permissive policy per role and command; helpers live in the unexposed `private` schema, and
   every SECURITY DEFINER function pins `search_path` (enforced by `010_schema_guards`).
2. **Admin privileges.** `user_roles` can't be written through the Data API by anyone,
   including the admin. Admin checks read `user_roles` on every query, never the JWT
   `user_role` claim, so revoking admin takes effect immediately. The access token hook can
   only be executed by `supabase_auth_admin`. Role changes are audited.
3. **Authentication and MFA.** Every admin policy and the publish functions require
   `aal = aal2` **and** the admin role. The server trusts only `getClaims()`; `getSession()`
   isn't used. 12-character passwords, email confirmation, refresh-token rotation, secure
   password change and TOTP are configured.
4. **Draft confidentiality.** Drafts live in admin-only tables; published rows carry only the
   snapshot; unpublished, scheduled and soft-deleted works are hidden; comment and section
   checks run as the caller, so a reader can't attach to unpublished sections; search vectors
   are built from published text only.
5. **Storage.** The private bucket is admin-only (aal2); the public buckets are writable only by
   the admin (media) or the owner (one avatar); SVG and HTML are not accepted. *SR2-01 fixed.*
6. **Environment and credentials.** Only publishable values are read, through one module that
   rejects secret and service-role keys; `.env*` is ignored; the full git history contains no
   real credential; workflow secrets are passed through `env`, never inlined into scripts; the
   backup is encrypted before upload.
7. **API, proxy and headers.** No API routes or Server Actions exist yet. The proxy refreshes
   sessions only when an auth cookie is present (unit-tested). CSP, frame, content-type,
   referrer and permissions headers are set; HSTS only on HTTPS. Known: `'unsafe-inline'`
   scripts on public pages (OI-06). The only `dangerouslySetInnerHTML` is a fixed theme script.
8. **Comments and rate limits.** Comments are forced to `pending` with the caller as author;
   readers can edit only their own pending text; replies only to approved top-level comments;
   reports one per reader per comment; reaction identities are private. *SR2-02, SR2-03 fixed;
   SR2-04 accepted.*

## Verification
Each fix has positive and negative pgTAP tests and passed in the `Database` workflow; see
ROADMAP.md (Phase 2 status) for run numbers.

## Hosted verification (2026-12-03)
After the owner applied the migrations to the dev project, a read-only check found it identical
to what CI tested: all 7 migrations, RLS on 17/17 tables, 44 + 4 policies, the anon and reader
grants (including the SR2-03 column grant), pinned `search_path` on every definer function, the
hook executable only by `supabase_auth_admin`, the 3 buckets and their limits, and generated
types equal to the committed file. The admin role grant is audited.

Advisor results, **accepted by the owner**:
| ID | Advisor | Level | Decision |
|---|---|---|---|
| SR2-10 | `auth_leaked_password_protection` | WARN | Needs the paid Pro plan; the 12-character mixed-case-and-digits rule stays. Accepted → OI-23 (Phase 7) |
| SR2-11 | `unused_index` ×23 | INFO | Expected with no traffic; all indexes deliberate. Accepted → OI-24 (re-check in Phase 7) |

Not verifiable read-only, so carried into Phase 3 as acceptance criteria (OI-25): the real
access-token claims issued by the hook, and the aal1 → aal2 step-up blocking and then allowing
admin actions. The owner confirmed in the dashboard that the hook is enabled.
