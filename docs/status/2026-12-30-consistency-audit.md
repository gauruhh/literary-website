# Consistency audit: website, privacy and terms

2026-12-30, on the laptop, with fabricated data only. Nothing was pushed, merged, deployed or applied to a hosted
database, no real email was sent and nothing real was deleted. **This audit is not legal advice and claims no legal
certification. Phase 7 is not accepted; Phase 8 has not begun.**

In short: 87 requirements and all 77 paragraphs and list lines of both policies were compared with the code.
37 requirements are verified, 38 are built and tested but not switched on, 7 need a provider or a setting,
4 are partly done and 1 waits for legal advice. 23 mismatches were found and corrected;
no known mismatch is left without an entry in sections 12 to 15.

## The eight questions

1. **Does every existing website feature have accurate policy coverage where necessary?** Yes, in the drafts, as far as this check could show. Every kind of information the site keeps was traced to a sentence (section 9 of the audit). Two sentences describe something that is switched off (the mark of a suspended address), and the providers’ countries are left to a professional.
2. **Does every policy promise have an implementation or documented operational process?** Yes. Each promise has code, a setting or a written task for you. Most of them are **built but not switched on**: they need migrations 17 to 30, and the deletion of old records has to be started by you. Three tasks are done by hand: contact messages in your mailbox, your own encrypted copies, and proving who somebody is.
3. **Do both languages communicate equivalent policies?** Yes, as far as I can judge. Headings, paragraphs, lists and numbers are the same line by line, and a test keeps it so. I compared the meaning of every sentence. Whether the Nepali sounds natural is for you to say (E4).
4. **Which promises are still dependent on Phase 8?** Optional statistics, all emails to readers, the Contact form, deletion of old records after their periods, limits by network address, how long the hosting keeps its logs, and the dates of the policies. The list is in section 13 of the audit.
5. **Which remaining questions genuinely require me?** Five: E1 registrations that were never confirmed, E2 kept words and the time to appeal, E3 one Nepali word for manga, E4 your reading of the words I chose, E5 Turnstile. Only E4 and E5 have to be settled before the launch. Applying migrations and sending the work to GitHub need your permission; they are not questions about the design.
6. **Which questions require professional legal advice?** Fourteen subjects, among them: the age rules (Australia has asked certain social platforms for 16 years since December 2025), which countries’ laws apply, naming the providers’ countries, and the mark of a suspended address.
7. **What prevents final Phase 7 acceptance?** Your own review of the design, the wording and the pictures; the checks on GitHub, which only run after you allow a push; the signed-in Safari tests, which could not be finished on this laptop; and the open browser findings, which you may accept as known limits.
8. **What prevents public launch?** Phase 7 itself; then the hosting, email provider, scheduler and domain; migrations 17 to 30; a rehearsal of the recovery with hosted data; the professional answers; and the checks on real devices.

## 1. Everything the website does

| Part | Functions |
|---|---|
| Public site | Home, poetry, stories, writings, manga, collections and series, recently published, search with filters, reading pages, chapters, PDF and manga readers with full screen, sharing, reading time, translations, protected works (locked page), About (placeholder text), policies with previous versions, Help & Support, cookie choices, two languages, light and dark |
| Reader’s account | Registration with age, confirmation, sign-in, recovery, name and picture, preferences, notifications, protected works, support requests, privacy (download, accepted Terms, deletion), security (password, address, sign-out everywhere) |
| Taking part | One reaction, who reacted, comments, replies, edit, delete, report, Contact, social links |
| Moderation | Reports, signs of unusual activity, hiding, removal, five levels, appeals, records without names, addresses kept back |
| Help | Requests by readers and guests, numbers, states, pictures, conversations, closing and opening again |
| Author Studio | Works, editor, autosave and recovery, history, publishing, media, collections, favourites, access keys and grants, statistics, comments, moderation, support, policies, address marks, backups |
| Behind the site | Regular job (emails, ends, reminders, cleaning), statistics, limits, emails, nightly backups, list of deletions, recovery, audit log, security headers |

## 2. Approved decisions

Every decision with its present state is in `docs/plans/requirements-register.md`, also the 13 that were
replaced by later ones.

## 3. Traceability matrix

| ID | Approved decision | Feature | Actual behaviour | Policy | English | Nepali | Code or database | Test | Needs | Kept | Result | Correction or note |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| D1 | 1 · Nepali wording, “म” for personal statements, neutral system messages | Interface, emails, policies | The approved words are used in every place found; Gauruh and Gaurab Subedi stay in English | All | Delete permanently · Remove · Hide · Restore · Notifications · Reject all | स्थायी रूपमा मेटाउनुहोस् · हटाउनुहोस् · लुकाउनुहोस् · पुनर्स्थापना गर्नुहोस् · सूचनाहरू · सबै अस्वीकार गर्नुहोस् | messages/ne.json; privacy-ne.ts, terms-ne.ts | tests/unit/messages.test.ts | — | — | VERIFIED | Words Claude chose wait for the owner’s reading (E4) |
| D2 | 2 · Who reacted: picture, name, emoji | Reaction list | Signed-in readers with access see picture, name and reaction; not a link; a letter when there is no picture; guests see totals only; earlier reactions stay unnamed | Privacy 3 | Reactions. The site links a reaction to your account to count it and let you change or remove it. On public works everyone can see the totals, and signed-in readers can also see who reacted: your display name, picture and reaction. On a protected work only readers with access to it can see any of this. Reactions given before names were shown are only counted. Your email address is never shown. | प्रतिक्रिया। प्रतिक्रिया गणना गर्न र तपाईंलाई त्यसलाई बदल्न वा हटाउन दिन वेबसाइटले प्रतिक्रिया तपाईंको खातासँग जोड्छ। सार्वजनिक रचनामा कुल सङ्ख्या सबैले देख्न सक्छन्। साइन इन गरेका पाठकले कसले प्रतिक्रिया दियो भन्ने पनि देख्न सक्छन्: तपाईंको नाम, तस्बिर र प्रतिक्रिया। सुरक्षित रचनामा भने यी कुरा त्यहाँ पहुँच भएका पाठकले मात्र देख्छन्। नाम देखाउन थाल्नुअघि दिइएका प्रतिक्रियाको सङ्ख्या मात्र गनिन्छ। | src/features/engagement; migration 20 | 200_reaction_names; engagement.spec.ts | Migration 19, 20 | While the reaction exists | IMPLEMENTED BUT NOT ACTIVATED | — |
| D3 | 3 · Honest deletion texts | Account → Delete | Says what goes at once, what stays and for how long | Privacy 6 | You can download a copy of the personal information kept with your account under Account → Privacy before you delete it. The file also says what it does not contain and why. Deletion is permanent. It removes your account, profile picture, preferences, comments, replies, reactions, notifications, record of accepted Terms and protected-work permissions. Replies that other readers wrote stay. Some records are kept for a limited time, as listed below. Deletion does not recall email already delivered or copies that others have made. | मेटाउनुअघि नै अरूले प्रतिलिपि राख्न सक्छन्। अरूले जवाफ दिइसकेको टिप्पणी मेटाउँदा तिनका जवाफ रहन्छन् र त्यस ठाउँमा टिप्पणी अब उपलब्ध नभएको जानकारी देखिन्छ। मैले कुनै टिप्पणी स्थायी रूपमा हटाएमा त्यसका जवाफ पनि हट्छन्। | src/app/(account)/[locale]/account/delete; messages Account.delete* | account-deletion.spec.ts; reader-account.spec.ts | — | — | VERIFIED | — |
| D4 | 4 · Kept words of removed comments | Moderation | 90 days; longer only while a restriction, investigation or appeal is open; administrator only; in the writer’s own download | Privacy 6 | - The words of a comment that I hid or removed — 90 days after that, longer only while a restriction, an investigation or an appeal about the account is open. Only I can see them. If I removed your comment, its words are in your own download as well. | - मैले लुकाएका वा हटाएका टिप्पणीका शब्द — त्यसपछि ९० दिन। सम्बन्धित खातामा रोक, जाँच वा पुनरवलोकन बाँकी रहुन्जेल मात्र त्योभन्दा लामो। ती शब्द म मात्र देख्न सक्छु। मैले तपाईंको टिप्पणी हटाएको भए त्यसका शब्द तपाईंको आफ्नै डाउनलोडमा पनि हुन्छन्। | private.kept_for('evidence'), retention_step | 300_periods; 240_moderation | Migration 24, 26, 30; deletion switched on | 90 days | IMPLEMENTED BUT NOT ACTIVATED | — |
| D5 | 5 · Backups 30 and 90 days, newest working copy stays, warnings | Backups; Studio dashboard | Automatic files end after 30 days (original media: 15); own copies are recorded by hand, the newest cannot be marked as deleted; a warning after two days without a backup | Privacy 6 | - Backup copies of deleted information — up to 30 days in automatic backups and up to 90 days in my own encrypted copies. I always keep the latest working copy, even if it is older, until a newer one has been checked. If a backup has to be restored, I use the list of deletions to delete those items again before the site opens. | - मेटाइएका विवरणका जगेडा प्रतिलिपि — स्वचालित प्रतिलिपिमा बढीमा ३० दिन र मेरा आफ्नै गोप्य सङ्केतमा राखिएका प्रतिलिपिमा बढीमा ९० दिन। काम गर्ने सबैभन्दा नयाँ प्रतिलिपि भने पुरानो भए पनि अर्को नयाँ प्रतिलिपि नजाँचिएसम्म राख्छु। जगेडा प्रतिलिपि फेरि प्रयोग गर्नुपरेमा वेबसाइट खोल्नुअघि मेटाइएका कुराको सूचीअनुसार ती कुरा फेरि मेटाउँछु। | .github/workflows/backup.yml; src/features/backup-status; migration 29 | 290_recovery; state.test.ts; barred-emails.spec.ts | Migration 29 | 30 / 90 days | IMPLEMENTED BUT NOT ACTIVATED | — |
| D6 | 6 · Daily totals 25 months | Analytics | Totals are deleted 25 months after the day | Privacy 1 | - Statistics that contain only daily totals — 25 months. | - दैनिक जम्मा सङ्ख्या मात्र भएको तथ्याङ्क — २५ महिना। | kept_for('analytics') | 230_analytics_audience; 300_periods | Migration 15, 23, 30; deletion switched on | 25 months | IMPLEMENTED BUT NOT ACTIVATED | — |
| D7 | 7 · One appeal, 90 days or while the decision applies | Appeals | One per decision; the administrator can open it again | Terms 6 | You can appeal each decision once, within 90 days of the decision or while it still applies, whichever is longer. Appeal from its notice in your account, or through Help & Support without signing in. I may open an appeal again when there is a good reason. | हरेक निर्णयमा एक पटक पुनरवलोकन माग्न सक्नुहुन्छ: निर्णय भएको ९० दिनभित्र वा निर्णय लागू रहुन्जेल, जुन अवधि लामो हुन्छ। खातामा आएको सूचनाबाट वा साइन इन नगरी सहायता केन्द्र मार्फत माग्नुहोस्। उचित कारण भए म पुनरवलोकन अनुरोध फेरि खोल्न सक्छु। | appeal_decision, reopen_appeal | 240_moderation; community.spec.ts | Migration 24 | While the account exists | IMPLEMENTED BUT NOT ACTIVATED | — |
| D8 | 8 · Signs of unusual activity 90 days, never a punishment | Flags | Five thresholds; only the administrator decides; longer only while a case is open | Privacy 3, 6 | - Signs of unusual activity — 90 days, longer only while an investigation or an appeal about the account is open. | - असामान्य गतिविधिका सङ्केत — ९० दिन। सम्बन्धित खाताको जाँच वा पुनरवलोकन बाँकी रहुन्जेल मात्र त्योभन्दा लामो। | moderation_flags; kept_for('flags') | 240_moderation; 300_periods | Migration 24, 30; deletion switched on | 90 days | IMPLEMENTED BUT NOT ACTIVATED | — |
| D9 | 9 · Temporary technical information disclosed | Limits, statistics | Network code 1 h; counters 2 days; word code 1 day; visitor code until the end of the next day; not called anonymous | Privacy 1 | Temporary technical information. Protecting the site and counting visits need a few short-lived technical records. | अस्थायी प्राविधिक विवरण। वेबसाइटको सुरक्षा र भ्रमणको गणनाका लागि केही प्राविधिक अभिलेख छोटो समय राखिन्छन्। | migrations 13, 15, 24, 25, 30 | 300_periods; 250_support | Migration 15, 24, 25, 30; regular job | 1 hour to 2 days | IMPLEMENTED BUT NOT ACTIVATED | — |
| D10 | 10 · Wider download | Account → Privacy | One ZIP: account, comments, removed comments’ words, reactions, reports made, notices, decisions, appeals, requests with pictures, Terms, age, access, sign-ins; README says what is left out and why | Privacy 6 | You can download a copy of the personal information kept with your account under Account → Privacy before you delete it. The file also says what it does not contain and why. Deletion is permanent. | खाता मेटाउनुअघि खाता → गोपनीयता बाट खातासँग राखिएका आफ्ना व्यक्तिगत विवरणको प्रतिलिपि डाउनलोड गर्न सक्नुहुन्छ। त्यसमा के समावेश छैन र किन भन्ने पनि लेखिएको हुन्छ। मेटाएको खाता फिर्ता ल्याउन सकिँदैन। | src/features/reader-auth/export.ts; my_records() | export.test.ts; reader-account.spec.ts; 300_periods | Migration 30 for all of it | — | IMPLEMENTED BUT NOT ACTIVATED | — |
| D11 | 11 · Groups of providers | Privacy policy | Five groups, no names; the real list is kept by the owner outside the repository | Privacy 5 | I use service providers to run Gauruh. They fall into these groups. | Gauruh सञ्चालन गर्न म विभिन्न सेवा प्रदायकको सहयोग लिन्छु। तिनका प्रकार यी हुन्। | texts; owner’s private list | policy-values.test.ts | — | — | PROFESSIONAL LEGAL REVIEW REQUIRED | Question 13: names or countries may have to be said (Australian Privacy Principle 1.4(f), (g)) |
| D12 | 12 · Age 13, confirmed with its time | Registration | A box, never ticked beforehand; the confirmation and its time are kept; earlier accounts have none; no birth date | Privacy 2; Terms 1 | You can read public works without signing in. A free reader account is required to react, comment, use Contact and follow social links through Gauruh. Some works also require an access key. You can review these terms and the Privacy Policy without an account. Help & Support is also open to guests. You must be at least 13 to register, or older if local rules require it. | सार्वजनिक रचना साइन इन नगरी पढ्न सक्नुहुन्छ। प्रतिक्रिया दिन, टिप्पणी लेख्न, सम्पर्क फाराम प्रयोग गर्न र Gauruh मार्फत सामाजिक सञ्जालका लिङ्क खोल्न निःशुल्क पाठक खाता चाहिन्छ। केही रचनाका लागि पहुँच कुञ्जी पनि चाहिन्छ। यी सर्त र गोपनीयता नीति खाता नखोली पढ्न सक्नुहुन्छ। खाता नभए पनि सहायता केन्द्र प्रयोग गर्न सक्नुहुन्छ। खाता खोल्न कम्तीमा १३ वर्ष पुगेको हुनुपर्छ। स्थानीय नियमले बढी उमेर तोकेमा सोही लागू हुन्छ। | handle_new_user; reader-auth/actions.ts | 270_age_and_left_threads; barred-emails.spec.ts; reader-account.spec.ts | Migration 27 | While the account exists | IMPLEMENTED BUT NOT ACTIVATED | Question 15 |
| D13 | 13 · Deleted things stay deleted after a restore | Backups | List of deletions in a sealed file of its own; a restored database is closed until the newest list was applied and checked; repeatable | Privacy 6 | - A list of deletions with the kind of item, its internal number and the date — at least 90 days, and as long as an older backup copy exists. It contains no name, address or text. | - मेटाइएका कुराको सूची, जसमा प्रकार, आन्तरिक नम्बर र मिति मात्र हुन्छ — कम्तीमा ९० दिन र त्योभन्दा पुरानो जगेडा प्रतिलिपि रहुन्जेल। यसमा नाम, ठेगाना वा लेखेका कुरा हुँदैनन्। | migration 29; deletion-list.sh; reconcile-deletions.sh; restore-db.sh | 290_recovery; backup-restore-test.yml (runs on GitHub); rehearsal on the laptop | Migration 29 | 90 days at least | IMPLEMENTED BUT NOT ACTIVATED | The logical restore test runs with the next approved push |
| D14 | 14 · No new account after a permanent suspension | Registration | Same neutral answer for everybody; the mailbox is told once a day at most; free again when the decision is reversed; no device recognition | Terms 6 | During a permanent suspension, and for 12 months after such an account is deleted, its email address cannot be used to register again. If the suspension is reversed, the address can be used again. | स्थायी निलम्बन रहुन्जेल र त्यस्तो खाता मेटाइएको १२ महिनासम्म त्यसको इमेल ठेगानाबाट फेरि खाता खोल्न मिल्दैन। निलम्बन फिर्ता लिइएमा त्यो ठेगाना फेरि प्रयोग गर्न सकिन्छ। | refuse_registration; barred_accounts | 280_barred_emails; barred-emails.spec.ts | Migration 28; secret key | 12 months after deletion | IMPLEMENTED BUT NOT ACTIVATED | Off until the professional answer to question 14 |
| D15 | 15 · Privacy requests after 7, 14, 21 days | Studio → Support | Counted from arrival; high from 14, urgent from 21 days; others 30, 60, 90 days without news; nothing is closed by time | Privacy 6 | - Help requests that are still open — until they are closed. I am reminded of open privacy requests after 7, 14 and 21 days, and of others without a new message after 30, 60 and 90 days. I do not close one only because time has passed. | - टुङ्गो नलागेका सहायताका अनुरोध — बन्द नभएसम्म। गोपनीयतासम्बन्धी खुला अनुरोधबारे मलाई ७, १४ र २१ दिनपछि र नयाँ सन्देश नआएका अन्य अनुरोधबारे ३०, ६० र ९० दिनपछि सम्झाइन्छ। समय बितेकै कारणले मात्र कुनै अनुरोध बन्द गर्दिनँ। | support_quiet_days; support/quiet.ts | 300_periods; support.test.ts; help-requests.spec.ts | Migration 30 | Until closed | IMPLEMENTED BUT NOT ACTIVATED | Question 16 |
| D16 | 16 · A removed comment takes its replies | Moderation | All replies go with it, also those of other readers; no sentence is left | Terms 5 | When I remove a comment. If a comment breaks these rules, I may remove it permanently. When a comment is permanently removed, all replies associated with it are also removed, including replies written by other readers. | मैले टिप्पणी हटाउँदा। यी नियम उल्लङ्घन गर्ने टिप्पणी म स्थायी रूपमा हटाउन सक्छु। कुनै टिप्पणी स्थायी रूपमा हटाइएमा त्यससँग सम्बन्धित सबै जवाफहरू पनि हटाइनेछन्, जसमा अन्य पाठकहरूले लेखेका जवाफहरू समेत समावेश छन्। | moderate_comment; comments_gone | 240_moderation; 270; left-threads.spec.ts | Migration 24, 27 | — | IMPLEMENTED BUT NOT ACTIVATED | — |
| D17 | 17 · Semi-bold headings on phones | Reader’s account | Weight 600 below 1024 px on account pages; 400 on computers, policies, help and public pages | — | — | — | src/styles/account.css | account-pages.spec.ts | — | — | VERIFIED | For the owner’s eyes |
| D18 | 18 · Own deletion keeps other readers’ replies | Comments | Neutral sentence where the comment was, only while a reply is there | Terms 5; Privacy 3 | When you delete your own. If you delete your comment or your account, replies written by other readers stay. A note in place of your comment says that it is no longer available. | तपाईंले आफ्नो टिप्पणी मेटाउँदा। तपाईंले आफ्नो टिप्पणी वा खाता मेटाउँदा अरू पाठकले लेखेका जवाफ रहन्छन्। तपाईंको टिप्पणीको ठाउँमा त्यो अब उपलब्ध नभएको जानकारी देखिन्छ। | comment_gaps; comment_placeholders | 270; left-threads.spec.ts | Migration 27 | While a reply is there | IMPLEMENTED BUT NOT ACTIVATED | — |
| D19 | 19 · Protected code of a suspended address | Registration | HMAC with a key kept outside backups; 12 months; removed when the suspension is reversed | Privacy 6 | - If a permanently suspended account is deleted, a protected code of its email address — 12 months, so that the same address cannot register again. I do not keep the address itself. The code is removed earlier if the suspension is reversed. | - स्थायी रूपमा निलम्बित खाता मेटाइएमा त्यसको इमेल ठेगानाबाट बनेको सुरक्षित कोड — १२ महिना, त्यही ठेगानाबाट फेरि खाता खोल्न नदिन। ठेगाना नै भने राखिँदैन। निलम्बन फिर्ता लिइएमा कोड त्यसअघि नै मेटाइन्छ। | private.email_mark; barred_emails | 280_barred_emails | Migration 28; secret key | 12 months | IMPLEMENTED BUT NOT ACTIVATED | Question 14 |
| D20 | 20 · Unused accounts stay | Accounts | No deletion and no reminder for inactivity | Privacy 6; Terms 7 | I keep account details for as long as the account exists and remove replaced profile pictures promptly. An account is not deleted because it has not been used, and no reminders about that are sent. The following periods apply to separate records. | खाता कायम रहँदासम्म म खाताका विवरण राख्छु र फेरिएका पुराना प्रोफाइल तस्बिर चाँडै मेटाउँछु। धेरै समय प्रयोग नगरेकै कारणले खाता मेटाइँदैन र त्यसबारे सम्झाउने इमेल पनि पठाइँदैन। अन्य अभिलेख राखिने अवधि यसप्रकार छन्। | nothing deletes them (searched: jobs, migrations) | 260_retention (“accounts are never touched”) | — | While the account exists | VERIFIED | Question 12 |
| B1.1 | Batch 1.1 | Header | Returns on scrolling up on every reader page; full screen untouched | — | — | — | ReturningHeader.tsx | returning-header.spec.ts (21 tests) | — | — | VERIFIED | Real iPhone check open (OI-S25) |
| B1.2 | Batch 1.2 | Footer | Unchanged; Help & Support for guests | — | — | — | src/components/layout/SiteFooter.tsx | branding.spec.ts; members.spec.ts | — | — | VERIFIED | — |
| B1.3 | Batch 1.3 | Bright scarlet | #FF0018 for interactive things; #E00016 for small text on cream (contrast) | — | — | — | src/styles/interaction.css | scarlet.spec.ts; interaction.spec.ts; contrast.test.ts | — | — | VERIFIED | — |
| B1.4 | Batch 1.4; 29 December | Typography | One pair of typefaces; headings normal weight except D17 | — | — | — | src/styles | typography.spec.ts | — | — | VERIFIED | — |
| B1.5 | Batch 1.5 | Cookie choice | Accept all, Reject all, Manage preferences, equally prominent; nothing optional before a yes; 12 months | Privacy 1 | Choose Reject all to decline optional analytics. Change your choice at any time under Cookie preferences in the footer. We remember your choice for 12 months on this browser unless you clear it sooner. Turning analytics off stops future optional collection. Visits already counted stay in the daily totals for 25 months. The totals contain no name, account or address. | वैकल्पिक विश्लेषण अस्वीकार गर्न सबै अस्वीकार गर्नुहोस् रोज्नुहोस्। पृष्ठको अन्त्यमा रहेको कुकी प्राथमिकता बाट जुनसुकै बेला निर्णय बदल्न सक्नुहुन्छ। पहिले नै नमेटाएसम्म तपाईंको छनोट यस ब्राउजरमा १२ महिनासम्म रहन्छ। | src/features/consent | consent.spec.ts; analytics.spec.ts | — | 12 months in the browser | VERIFIED | — |
| B2.2 | Batch 2.2 | Statistics | Country and kind of device as daily totals; no address stored; stops when consent is taken back | Privacy 1 | Optional analytics. If you agree, Gauruh can count visits and views, identify popular works, group visits by country and by phone, tablet or computer, see which website led readers here, and estimate how often readers finish a work. These estimates do not tell me whether you actually read every word. | वैकल्पिक विश्लेषण। तपाईं सहमत भएमा Gauruh ले भ्रमण र रचना हेरिएको सङ्ख्या गन्न, लोकप्रिय रचना पहिचान गर्न, देशअनुसार र फोन, ट्याब्लेट वा कम्प्युटरअनुसार भ्रमण छुट्याउन, पाठक कुन वेबसाइटबाट आए हेर्न र कति पटक रचना अन्त्यसम्म हेरियो भन्ने अनुमान गर्न सक्छ। यसबाट तपाईंले हरेक शब्द पढ्नुभयो कि भएन थाहा हुँदैन। | src/app/v; migrations 15, 23 | analytics.spec.ts; 230 | Migration 15, 23; hosting’s address and country headers | 25 months | EXTERNAL CONFIGURATION REQUIRED | Inactive until the hosting settings exist |
| B2.4 | Batch 2.4 | Security records | 90 days; no passwords, codes or links in them | Privacy 6 | - Security logs kept by the site — 90 days. | - वेबसाइटले राख्ने सुरक्षासम्बन्धी अभिलेख — ९० दिन। | audit_log; kept_for('security') | 260; 300 | Migration 26, 30; deletion switched on | 90 days | IMPLEMENTED BUT NOT ACTIVATED | The hosting’s and the login service’s own logs: section 13 |
| B2.5 | Batch 2.5; 29 December | Contact and help | Requests 12 months after the final closure; contact messages lie in the owner’s mailbox | Privacy 6 | - Contact messages, help requests and their pictures — 12 months after they are closed for good. You can reply to a resolved request for 14 days, and then it closes. If you reply in that time, the 12 months are counted from the next closure. | - सम्पर्क सन्देश, सहायताका अनुरोध र तिनका तस्बिर — अन्तिम पटक बन्द भएको मितिदेखि १२ महिना। समाधान भएको अनुरोधमा १४ दिनसम्म जवाफ लेख्न सक्नुहुन्छ, त्यसपछि त्यो बन्द हुन्छ। त्यस अवधिमा जवाफ लेख्नुभयो भने १२ महिना अर्को पटक बन्द भएको मितिदेखि गनिन्छ। | kept_for('support') | 250; 260 | Migration 25, 26; deletion switched on; mailbox by hand | 12 months | IMPLEMENTED BUT NOT ACTIVATED | Mailbox: monthly by hand (maintenance checklist) |
| B2.6 | Batch 2.6 to 2.8 | Policy versions | Drafts without a date; published versions never change; 14 days’ notice in the account, on the site and by email; previous versions in both languages | Privacy 8; Terms 8 | I will date each new version here and keep the earlier ones under Previous versions. I will announce significant changes at least 14 days before they take effect: on the site for everyone, and in your account and by email if you have one. An urgent security or legal reason can make this shorter. If the Terms change significantly, I ask you to accept them and record your account, the version and the time. If a new feature changes who can see your activity, I will explain that change when you use it. | म हरेक नयाँ संस्करणमा मिति राख्नेछु र पुराना संस्करण अघिल्ला संस्करण मा राख्नेछु। महत्त्वपूर्ण परिवर्तन लागू हुनुभन्दा कम्तीमा १४ दिनअघि वेबसाइटमा सबैलाई र खाता भए खाता तथा इमेलमा पनि जानकारी दिनेछु। सुरक्षा वा कानुनको अत्यावश्यक कारण भए यो समय छोटो हुन सक्छ। सर्तमा महत्त्वपूर्ण परिवर्तन भए म तपाईंलाई स्वीकार गर्न भन्छु र तपाईंको खाता, संस्करण र समयको अभिलेख राख्छु। नयाँ सुविधाका कारण तपाईंको गतिविधि कसले देख्न सक्छ भन्ने कुरा बदलिएमा त्यो सुविधा प्रयोग गर्दा जानकारी दिनेछु। | policy_versions; Studio → Policies | 220; zy-terms.spec.ts | Migration 22; publishing at launch; email | For good | IMPLEMENTED BUT NOT ACTIVATED | — |
| B2.9 | Batch 2.9, 2.10 | Updated Terms | Asked once they apply, also in open sessions; policies, help, download, deletion and sign-out stay; record of account, version, time | Terms 8; Privacy 8 | I will date revisions here, keep earlier versions and announce significant changes at least 14 days before they take effect, unless an urgent security or legal reason makes that impossible. A change takes effect on its stated date. From then on I ask signed-in readers to accept the new terms before they continue to use their account. If you do not want to, you can still read public works, download your data and delete your account. | संशोधन गर्दा यहाँ मिति राख्नेछु, पुराना संस्करण पनि राख्नेछु र सुरक्षा वा कानुनको अत्यावश्यक कारण नभएसम्म महत्त्वपूर्ण परिवर्तनबारे कम्तीमा १४ दिनअघि जानकारी दिनेछु। परिवर्तन तोकिएको मितिदेखि लागू हुनेछ। त्यसपछि साइन इन गरेका पाठकलाई खाता प्रयोग गरिरहनुअघि नयाँ सर्त स्वीकार गर्न भन्नेछु। स्वीकार गर्न नचाहे पनि सार्वजनिक रचना पढ्न, आफ्नो डाटा डाउनलोड गर्न र खाता मेटाउन सक्नुहुन्छ। | part_allowed; TermsDialog | 220; zy-terms.spec.ts | Migration 22 | While the account exists | IMPLEMENTED BUT NOT ACTIVATED | — |
| B2.11 | Batch 2.11 | Privacy enquiries | Through Help & Support, also without an account; no private address is shown | Privacy 7 | You can edit your name and picture in your profile, change preferences and download a copy of your information from Account → Privacy. To request access, a correction or deletion, or to make a complaint, use Help & Support, even if you cannot sign in. Include only the information needed to find your record and explain what you want changed. | प्रोफाइलमा नाम र तस्बिर बदल्न, प्राथमिकता छान्न र खाता → गोपनीयता बाट आफ्ना विवरणको प्रतिलिपि डाउनलोड गर्न सक्नुहुन्छ। साइन इन गर्न नसके पनि आफ्ना विवरण हेर्न, सच्याउन वा मेटाउन अनुरोध गर्न वा गुनासो राख्न सहायता केन्द्र प्रयोग गर्नुहोस्। सम्बन्धित अभिलेख पहिचान गर्न र तपाईंको अनुरोध बुझ्न चाहिने जानकारी मात्र दिनुहोस्। | /help | help.spec.ts; help-requests.spec.ts | Migration 25 | 12 months after closing | IMPLEMENTED BUT NOT ACTIVATED | — |
| B3.1 | Batch 3.1 to 3.4 | Reports and flags | Nine categories, a reason; the reporter is never named; five thresholds; nothing automatic but hiding | Privacy 3; Terms 6 | Reports. If you report a comment, I can review the report and the relevant conversation. Reports are used to investigate problems and decide what action to take. They are not published in the discussion, and the reader you report is not told who reported them. A comment reported for a serious reason may be hidden until I have looked at it. The site also points out unusual activity to me, such as many comments within a minute. It never restricts an account by itself. | उजुरी। कुनै टिप्पणीबारे उजुरी गर्दा म उजुरी र सम्बन्धित संवाद हेर्न सक्छु। समस्या बुझ्न र आवश्यक कदम तय गर्न उजुरी प्रयोग गरिन्छ। उजुरी छलफलमा सार्वजनिक हुँदैन र कसले उजुरी गर्‍यो भन्ने कुरा सम्बन्धित पाठकलाई बताइँदैन। गम्भीर कारणले उजुरी परेको टिप्पणी मैले नहेरेसम्म लुकाइन सक्छ। एक मिनेटमै धेरै टिप्पणी आउनेजस्ता असामान्य गतिविधि पनि वेबसाइटले मलाई देखाउँछ। वेबसाइटले आफैँ भने कुनै खातामा रोक लगाउँदैन। | comment_reports; moderation_flags | 240; community.spec.ts | Migration 24 | 90 days after deciding | IMPLEMENTED BUT NOT ACTIVATED | — |
| B3.2 | Batch 3.2 | Five levels | Warning; no comments for 24 hours or 7 days; suspended for 30 days or for good; end by themselves; enforced in the database | Terms 6 | A minor incident may lead to a warning and removal of the comment. Repeated violations may lead to a commenting pause of 24 hours or 7 days, a 30-day account suspension or permanent suspension. These are guidelines. I may take lighter or stronger action depending on the circumstances. | सानो गल्तीमा चेतावनी दिन र टिप्पणी हटाउन सकिन्छ। बारम्बार नियम उल्लङ्घन भएमा २४ घण्टा वा ७ दिनका लागि टिप्पणी गर्न रोक लगाउन, ३० दिनका लागि खाता निलम्बन गर्न वा खाता स्थायी रूपमा निलम्बन गर्न सकिन्छ। यी मार्गदर्शन हुन्। परिस्थिति हेरी म हल्का वा कडा कदम चाल्न सक्छु। | account_decisions; private.restriction | 240; community.spec.ts | Migration 24 | While the account exists; then 90 days without a name | IMPLEMENTED BUT NOT ACTIVATED | — |
| B3.5 | Batch 3.5 | Hiding after a serious report | Sentence in place of the words; replies stay; limits against misuse | Terms 6; Privacy 3 | This comment is temporarily hidden while under review. | यो टिप्पणी समीक्षाका क्रममा अस्थायी रूपमा लुकाइएको छ। | comment_reports_after | 240; community.spec.ts | Migration 24 | — | IMPLEMENTED BUT NOT ACTIVATED | — |
| B3.7 | Batch 3.7 | Records after deletion | Level, category and dates only; no account, name, address or text | Privacy 6 | - Decisions about an account — while the account exists. After it is deleted, only a record without a name, address or text, for up to 90 days. | - खातासम्बन्धी निर्णय — खाता रहुन्जेल। खाता मेटाएपछि नाम, ठेगाना र लेखेका कुरा नभएको अभिलेख मात्र बढीमा ९० दिन। | moderation_archive | 240 (“no account, name, text or day”) | Migration 24, 26 | 90 days | IMPLEMENTED BUT NOT ACTIVATED | — |
| B3.10 | Batch 3.10, 3.11 | Notifications | In the account; a dot on the picture; read one or all; 90 days; open cases stay | Privacy 6 | - Notifications in your account — 90 days. | - तपाईंको खाताका सूचना — ९० दिन। | public.notifications | 210; community.spec.ts | Migration 21 | 90 days | IMPLEMENTED BUT NOT ACTIVATED | — |
| B3.12 | Batch 3.12 to 3.15 | Emails about replies | Five-minute groups; no words of the reply; on by default, one press to stop; nothing for read, hidden, deleted or unreachable replies; old link: “no longer available” | Privacy 2 | The site also emails you about replies to your comments, unless you switch this off in your preferences. Emails about your account’s security, decisions, policy changes and your own requests are always sent. | तपाईंका टिप्पणीमा जवाफ आउँदा पनि इमेल पठाइन्छ। यसलाई प्राथमिकताबाट बन्द गर्न सक्नुहुन्छ। खाताको सुरक्षा, निर्णय, नीतिका परिवर्तन र तपाईंका आफ्नै अनुरोधसम्बन्धी इमेल भने सधैँ पठाइन्छन्। | private.outbox; claim_mail; letters.ts | 210; community.spec.ts; letters.test.ts | Migration 21; email provider; scheduler | 30 days, without the address | EXTERNAL CONFIGURATION REQUIRED | Question 3 |
| B4.1 | Batch 4.1 to 4.10 | Help & Support | Number, five states, private link for guests, 14 days to write back, three pictures of 5 MB drawn anew, limits per hour, priorities only for the administrator | Privacy 4 | Help & Support is open without sign-in for account problems, appeals, privacy concerns, copyright complaints and safety reports. I receive the category, reply address, details and any pictures you submit. They are stored on Gauruh as a private conversation under a reference number, which you can open from your account or with the link in our emails. Camera and location details are removed from pictures. I use these to investigate and respond. Share only what I need to understand the problem. | खाताको समस्या, पुनरवलोकन, गोपनीयतासम्बन्धी गुनासो, प्रतिलिपि अधिकारको उजुरी वा सुरक्षासम्बन्धी जानकारीका लागि साइन इन नगरी सहायता केन्द्र प्रयोग गर्न सक्नुहुन्छ। मैले तपाईंले छानेको विषय, जवाफ पठाउने इमेल, पठाएका विवरण र तस्बिर पाउँछु। यी कुरा सन्दर्भ नम्बरसहितको निजी संवादका रूपमा Gauruh मा राखिन्छन्। आफ्नो खाताबाट वा हामीले पठाएको इमेलको लिङ्कबाट त्यो संवाद खोल्न सक्नुहुन्छ। तस्बिरबाट क्यामेरा र स्थानका विवरण हटाइन्छन्। यी जाँच र जवाफका लागि प्रयोग गर्छु। समस्या बुझ्न चाहिने विवरण मात्र पठाउनुहोस्। | support_* functions; src/features/support | 250; help-requests.spec.ts; help.spec.ts | Migration 25; server key; email provider | 12 months after closing | IMPLEMENTED BUT NOT ACTIVATED | — |
| B4.9 | Batch 4.9 | Putting a finished request away | Only out of the reader’s list; nothing is deleted | — | — | — | support_hide | 250 (“the record stays”) | Migration 25 | — | IMPLEMENTED BUT NOT ACTIVATED | — |
| S1 | 29 December | Script exception | +1.2 KB on reading pages; limits unchanged | — | — | — | site-pages.spec.ts | size check of 30 December (report, section 9) | — | — | VERIFIED | — |
| S2 | 29 December | Open requests | Never closed by time; 30, 60, 90 days | Privacy 6 | - Help requests that are still open — until they are closed. I am reminded of open privacy requests after 7, 14 and 21 days, and of others without a new message after 30, 60 and 90 days. I do not close one only because time has passed. | - टुङ्गो नलागेका सहायताका अनुरोध — बन्द नभएसम्म। गोपनीयतासम्बन्धी खुला अनुरोधबारे मलाई ७, १४ र २१ दिनपछि र नयाँ सन्देश नआएका अन्य अनुरोधबारे ३०, ६० र ९० दिनपछि सम्झाइन्छ। समय बितेकै कारणले मात्र कुनै अनुरोध बन्द गर्दिनँ। | support_review | 250; help-requests.spec.ts | Migration 25 | Until closed | IMPLEMENTED BUT NOT ACTIVATED | — |
| FR-01 | Phase 4, 7 | Home page | Selected and recent works, real covers | — | — | — | src/app/[locale]/page.tsx | reading.spec.ts; site-browsing.spec.ts | — | — | VERIFIED | Cover proportions: 4:3 for the review |
| FR-02–05 | Phases 3 to 7 | Poetry, stories, writings, manga | Exact lines, chapters, readers with keyboard, swipe, full screen | Terms 2 | Read for personal enjoyment and use the sharing or download options provided. There is no fixed word limit for the quotation permission above. Keep a quote short relative to the original. | व्यक्तिगत पठनका लागि उपलब्ध डाउनलोड र साझेदारी सुविधा प्रयोग गर्न सक्नुहुन्छ। माथिको उद्धरण अनुमतिमा निश्चित शब्दसीमा छैन। मूल रचनाको लम्बाइ हेरी छोटो अंश मात्र लिनुहोस्। | features/works, manga | reading, manga*, reading-navigation .spec.ts | — | — | VERIFIED | — |
| FR-06–10 | Phase 3 | Author Studio | Drafts, autosave, history, publishing, uploads; one administrator with a second factor | — | — | — | src/app/admin | admin-auth, editor, autosave, publishing, media .spec.ts | — | Trash until deleted by hand | VERIFIED | Studio design still under review |
| FR-11 | Phase 3, 7 | PDF reader | Page by page; download only when allowed per work | — | — | — | features/manga/pdf | manga-reader.spec.ts; media.spec.ts | — | — | VERIFIED | PDF-07 (blocking time) open |
| FR-12 | Phase 5 | Registration, sign-in, recovery | Confirmed address; same answers for known and unknown addresses | Privacy 2 | When you register, you provide an email address, a display name and a password. A service provider handles sign-in, email verification and password recovery for me. It keeps the time, network address and browser of a sign-in for as long as that sign-in lasts, and security log entries for up to 90 days. | खाता खोल्दा तपाईंले इमेल ठेगाना, अरूलाई देखिने नाम र पासवर्ड दिनुहुन्छ। साइन इन, इमेल पुष्टि र पासवर्ड पुनः सेट गर्ने काम एउटा सेवा प्रदायकमार्फत हुन्छ। उसले साइन इन गरेको समय, नेटवर्क ठेगाना र ब्राउजरको विवरण साइन इन रहुन्जेल र सुरक्षासम्बन्धी अभिलेख बढीमा ९० दिन राख्छ। तपाईंका सेटिङ, टिप्पणी, प्रतिक्रिया र पहुँचसम्बन्धी अनुमति खातासँग जोड्न वेबसाइटले खाता पहिचान नम्बर प्रयोग गर्छ। इमेलमा आउने पुष्टि र पासवर्ड परिवर्तनका लिङ्क गोप्य राख्नुहोस्। तपाईंका टिप्पणीमा जवाफ आउँदा पनि इमेल पठाइन्छ। यसलाई प्राथमिकताबाट बन्द गर्न सक्नुहुन्छ। खाताको सुरक्षा, निर्णय, नीतिका परिवर्तन र तपाईंका आफ्नै अनुरोधसम्बन्धी इमेल भने सधैँ पठाइन्छन्। खाता खोल्न कम्तीमा १३ वर्ष पुगेको हुनुपर्छ। स्थानीय नियमले बढी उमेर तोकेमा सोही लागू हुन्छ। खाता खोल्दा तपाईं यो कुरा पुष्टि गर्नुहुन्छ र वेबसाइटले पुष्टि गरेको मिति र समय अभिलेखमा राख्छ। जन्ममिति सोधिँदैन र उमेर अरू कुनै तरिकाले जाँचिँदैन। यो अभिलेख सुरु हुनुअघि खोलिएका खातामा यस्तो पुष्टि हुँदैन। तोकिएको उमेर नपुगी कसैले खाता खोलेको शङ्का भएमा सहायता केन्द्रमा जानकारी दिनुहोस्। | src/features/reader-auth | reader-account.spec.ts | — (works on the development project) | While the account exists | EXTERNAL CONFIGURATION REQUIRED | Real emails and addresses of the site: Phase 8. Unconfirmed registrations: owner decision E1 |
| FR-13 | Phases 5, 7 | Profile, preferences, deletion | Picture resized, no place or camera data; replaced pictures deleted; self-service deletion | Privacy 2 | Your picture is optional. When you upload one, the site resizes it and removes embedded location and camera details before storage. Anything visible in the picture itself can still identify you or someone else. | प्रोफाइल तस्बिर राख्नैपर्ने छैन। तस्बिर राख्दा वेबसाइटले त्यसको आकार घटाउँछ र फाइलमा रहेका स्थान तथा क्यामेरासम्बन्धी विवरण हटाएर भण्डारण गर्छ। तस्बिरमा देखिने कुराबाट भने तपाईं वा अरू कसैको पहिचान हुन सक्छ। | profile-actions.ts; lib/media | account-pages.spec.ts; reader-account.spec.ts | — | While the account exists | VERIFIED | — |
| FR-14 | 27 December | One reaction | One per reader and work; replaceable, removable | Privacy 3 | — | — | migration 19 | 190; engagement.spec.ts | Migration 19 | While the account exists | IMPLEMENTED BUT NOT ACTIVATED | Until then the site itself keeps to one |
| FR-15 | Phase 5 | Comments | Plain text, public at once, edit and delete one’s own | Terms 5 | Comments and replies appear immediately. You can report inappropriate comments for review. Disagreement and thoughtful criticism are welcome. Discuss the writing and respect the person. | टिप्पणी र जवाफ तुरुन्तै देखिन्छन्। अनुचित टिप्पणीबारे जाँचका लागि उजुरी गर्न सक्नुहुन्छ। फरक मत र विचारपूर्ण आलोचनालाई स्वागत छ। रचनाबारे छलफल गर्नुहोस् र व्यक्तिको सम्मान गर्नुहोस्। | features/comments | reader-account.spec.ts; comments-order.spec.ts | — | Until deleted | VERIFIED | — |
| FR-29 | Phase 5, 7 | Protected works | Title, cover and description public; text, totals, names and comments only with access; revocable at once | Terms 4; Privacy 2 | A title, description or cover may be public even when the work is locked. Access lets you read the work within the permission granted. Keep keys private. | रचना बन्द भए पनि शीर्षक, परिचय वा आवरण सार्वजनिक हुन सक्छ। पहुँच पाएपछि दिइएको अनुमतिभित्र रही रचना पढ्न सक्नुहुन्छ। पहुँच कुञ्जी गोप्य राख्नुहोस्। | migration 14; private.can_read_work | protected-works, protected-journeys, engagement .spec.ts | — | Until the access ends | VERIFIED | Hosted check open (gate) |
| FR-16 | Phase 6 | Statistics in the Studio | Estimates, export | Privacy 1 | — | — | admin/analytics | analytics.spec.ts | Migration 23 | 25 months | EXTERNAL CONFIGURATION REQUIRED | — |
| FR-18 | Phase 4 | Light and dark | System choice first; kept in the browser and, when signed in, with the account | Privacy 1 | Cookies and browser storage help keep you signed in and remember choices such as language and theme. The place where you stopped reading and a comment you have not sent yet are kept in your browser only and are not sent to me. You can clear all of this in your browser. | कुकी र ब्राउजरमा राखिएका विवरणले तपाईंलाई साइन इन गरिराख्न र भाषा तथा रङको छनोट सम्झन मद्दत गर्छन्। पढ्दै गर्दा रोकिएको ठाउँ र नपठाइएको टिप्पणी तपाईंको ब्राउजरमा मात्र रहन्छन्, मकहाँ आउँदैनन्। ब्राउजरबाट यी सबै विवरण हटाउन सक्नुहुन्छ। | ThemeToggle; ThemeHandoff | foundation.spec.ts; account-pages.spec.ts | — | Browser; account | VERIFIED | — |
| FR-19 | Phases 4, 6 | Two languages, translations | Nepali first; translations of a work linked | — | — | — | next-intl; FR-19 | figures-translations.spec.ts | — | — | VERIFIED | Nepali wording review open |
| FR-21, 22 | Phases 4 to 7 | Collections, series, search | Titles and descriptions; protected works only through them; search words are not stored by the site | — | — | — | features/search | search.spec.ts; site-browsing.spec.ts | — | — | VERIFIED | The hosting’s log could keep search addresses (section 13) |
| MEMBER-01 | 28 December | Social links and Contact | For signed-in readers; addresses never in the page | Privacy 4; Terms 1 | The social icons are visible to everyone. After checking that you are signed in, Gauruh opens the selected Facebook, X, WhatsApp Channel or Instagram page. That service may receive your IP address, browser information and activity on its site under its own privacy policy. | सामाजिक सञ्जालका चिह्न सबैले देख्न सक्छन्। तपाईं साइन इन भएको पुष्टि गरेपछि Gauruh ले तपाईंले छानेको Facebook, X, WhatsApp Channel वा Instagram को पृष्ठ खोल्छ। सम्बन्धित सेवाले आफ्नै गोपनीयता नीतिअनुसार तपाईंको आईपी ठेगाना, ब्राउजरको विवरण र त्यहाँका गतिविधिबारे जानकारी पाउन सक्छ। | /go/[network]; features/contact | members.spec.ts | — (addresses set privately) | Mailbox | EXTERNAL CONFIGURATION REQUIRED | Email provider needed for Contact |
| NFR-01, 02 | All phases | Speed | Script limit 164,352 B on reading pages; largest picture or text within 2.5 s | — | — | — | performance budgets | site-pages.spec.ts; size check | — | — | PARTIALLY IMPLEMENTED | INP and real-reader measurements: Phase 8 |
| NFR-03 | All phases | Accessibility | No axe findings in Chromium and WebKit; keyboard | — | — | — | — | every spec’s scan | — | — | PARTIALLY IMPLEMENTED | Firefox scans crash (findings 7, 11–13); screen-reader listening open |
| NFR-08 | All phases | No trackers | No third-party scripts, no advertising; own fonts | Privacy 1 | — | — | CSP; next.config.ts | reader-account.spec.ts (CSP); consent.spec.ts | — | — | VERIFIED | — |
| OI-42 | Phase 8 | Caching of pages | Personal pages never cached; public ones may be | — | — | — | src/proxy.ts | public-cache.spec.ts; reader-account.spec.ts | Hosting | — | EXTERNAL CONFIGURATION REQUIRED | — |
| B3.8 | Batch 3.8 | Outcome of an appeal | Upheld, reduced or reversed, each with a reason; the reader is told; can be opened again | Terms 6 | — | — | answer_appeal, reopen_appeal | 240_moderation; community.spec.ts | Migration 24 | — | IMPLEMENTED BUT NOT ACTIVATED | — |
| B3.9 | Batch 3.9 | Studio → Moderation | Overview, reports, signs, restrictions, appeals, history; urgent ones marked; only the administrator with the second factor; every step is recorded | — | — | — | src/app/admin/moderation | community.spec.ts; 240 | Migration 24 | Record 90 days | IMPLEMENTED BUT NOT ACTIVATED | — |
| B3.6 | Batch 3.6 | Removing one reply | Only that reply goes; removing a comment takes all replies | Terms 5 | — | — | moderate_comment | 240; left-threads.spec.ts | Migration 24 | — | IMPLEMENTED BUT NOT ACTIVATED | — |
| B4.2 | Batch 4.2 | Account → Support requests | Own requests only, five states; guests by a private link | Privacy 4 | — | — | support_mine; /help/request | 250; help-requests.spec.ts | Migration 25 | — | IMPLEMENTED BUT NOT ACTIVATED | The list shows the newest 200 |
| B4.3 | Batch 4.3 | Writing again within 14 days | Opens the same request; then it closes by itself | Privacy 6 | — | — | support_reply; retention_step | 250; 260 | Migration 25, 26; scheduler | — | IMPLEMENTED BUT NOT ACTIVATED | — |
| B4.4 | Batch 4.4 | Pictures | JPEG, PNG, WebP; 3 of 5 MB; content checked, drawn anew, private; go with the request | Privacy 4 | — | — | src/features/support/files.ts | 250; help-requests.spec.ts | Migration 25 | As the request | IMPLEMENTED BUT NOT ACTIVATED | — |
| B4.5 | Batch 4.5 to 4.7 | Studio → Support | Search, filters, ten categories, priority seen by the administrator only, urgent first; appeals are not doubled | — | — | — | src/app/admin/support | 250; help-requests.spec.ts | Migration 25 | — | IMPLEMENTED BUT NOT ACTIVATED | — |
| B4.8 | Batch 4.8 | Limits for requests | 5 an hour with an account, 3 without; the same words are refused for 10 minutes | Privacy 1 | — | — | support_open | 250 | Migration 25; hosting’s address header | 1 hour | IMPLEMENTED BUT NOT ACTIVATED | — |
| B4.10 | Batch 4.10 | Conversations | Typed words stay after a failure, a sign-out or without a connection; other people’s requests answer like unknown ones | Privacy 4 | — | — | src/features/support | 250; help-requests.spec.ts | Migration 25 | — | IMPLEMENTED BUT NOT ACTIVATED | — |
| FR-17 | Phase 3 | Reading time | Worked out when saving; different for Nepali and English | — | — | — | lib/reading | reading-navigation.spec.ts | — | — | VERIFIED | — |
| FR-20 | Phase 7 | Phones, tablets, computers | Every page from 320 px | — | — | — | src/styles | site-pages.spec.ts; account-pages.spec.ts | — | — | VERIFIED | Real devices: Phase 8 |
| FR-23, 09b | 12 December | RSS and scheduled publishing | Not in the first version, by decision | — | — | — | — | — | — | — | VERIFIED | — |
| FR-24–28 | 3 December | Kinds of manga, layers, parts, originals, HTML import | Images, PDF and HTML; originals kept unchanged and never served | — | — | — | features/manga; migration 8 | manga*.spec.ts; 080_media_manga | — | Until deleted by hand | VERIFIED | — |
| NFR-04 | Phases 1, 7 | Nepali text | Own typeface; verse exactly as written | — | — | — | src/styles; renderer | typography.spec.ts; reading.spec.ts | — | — | VERIFIED | — |
| NFR-05 | Phase 4 | Search engines | Titles, languages, sitemap. Closed until launch | — | — | — | robots.ts; sitemap.ts | site-pages.spec.ts | Opened at launch | — | EXTERNAL CONFIGURATION REQUIRED | — |
| NFR-06 | Phase 3 | Autosave | Failed saves are shown and repeated; a crashed tab loses nothing | — | — | — | features/editor | autosave.spec.ts | — | — | VERIFIED | OI-28: one intermittent test, watched |
| NFR-07 | All phases | Order in the code | Strict types, database types made by a tool | — | — | — | tsconfig.json | type check; lint | — | — | VERIFIED | — |
| NFR-09 | All phases | Costs | No paid service was created | — | — | — | — | — | — | — | VERIFIED | Costs of hosting and emails: your decision in Phase 8 |
| NFR-10 | All phases | Browsers | Chromium, Firefox and WebKit are tested | — | — | — | — | all suites | — | — | PARTIALLY IMPLEMENTED | Firefox findings 7, 11 to 13; Safari on a real iPhone |
| NFR-11 | Phase 3 | No outside requests while reading | Own fonts and scripts | Privacy 1 | — | — | Content Security Policy | reader-account.spec.ts; site-pages.spec.ts | — | — | VERIFIED | — |
| SR-01–03 | Phase 2 | Access rules in the database | Only the administrator writes; drafts are invisible to everybody else | — | — | — | migrations; row level security | 000 to 060; admin-auth.spec.ts | — | — | VERIFIED | — |
| SR-04, 07, 14 | Phase 3 | Files | Private storage; content checked; imported HTML shut into a sandbox | — | — | — | lib/media; media route | 050; 080; 100; media.spec.ts; manga.spec.ts | — | — | VERIFIED | Hosted check open (OI-40) |
| SR-05, 10 | Phases 2, 3 | Sessions; second factor | Checked on the server; the administrator needs a second factor | Privacy 2 | — | — | lib/supabase; proxy.ts | admin-auth.spec.ts; totp.test.ts | — | — | VERIFIED | Cookies marked “secure” on the real address: check in Phase 8 |
| SR-06 | All phases | Checked input | Every form is checked on the server and in the database | — | — | — | zod schemas | unit tests; pgTAP | — | — | VERIFIED | — |
| SR-08 | Phase 5 | Protection against spam | Limits, copies, hidden field | Privacy 1; Terms 6 | — | — | migrations 13, 24, 25 | 110; 240; 250 | — | — | VERIFIED | Turnstile: owner decision E5 |
| SR-09, 11 | Phase 1 | Secrets; security headers | No secret in the browser or in the code | — | — | — | lib/env.ts; next.config.ts | foundation.spec.ts; check on every change | — | — | VERIFIED | HSTS works on the real address only |
| SR-12 | Phases 2, 6 | Backup and recovery | Rehearsed on 13 December; changed since (decision 13) | Privacy 6 | — | — | scripts/backup | backup-restore-test.yml; 290 | GitHub run; one rehearsal with hosted data | 30 / 90 days | PARTIALLY IMPLEMENTED | Repeat the hosted rehearsal before launch, as decided on 13 December |
| SR-13 | Phase 2 | Record of the administrator’s actions | Publishing, deleting, moderating | Privacy 6 | — | — | audit_log | 050; 240 | Deletion switched on | 90 days | VERIFIED | — |

**Every paragraph of the policies.** The order is that of the published text; headings are left out.

### Privacy Policy

| Begins with | Fulfilled by | Result |
|---|---|---|
| Draft for review | The date is set when the first version is published in the Studio | IMPLEMENTED BUT NOT ACTIVATED |
| I’m Gaurab Subedi | True; the author’s name is on every page | VERIFIED |
| You can read public works | Reading needs no session; addresses are in no public answer (reader-account.spec.ts) | VERIFIED |
| When you open a page | The hosting’s ordinary logs; which fields and how long is set at the provider | EXTERNAL CONFIGURATION REQUIRED |
| Cookies and browser storage | Theme, language, place, draft: checked in the code; nothing of it is sent | VERIFIED |
| Optional analytics. | Totals only after Accept all; no advertising or recording scripts. Inactive until the hosting settings exist | EXTERNAL CONFIGURATION REQUIRED |
| Choose Reject all | Cookie for 12 months; footer link; stops at once; totals 25 months | VERIFIED |
| Temporary technical information. | Migrations 13, 15, 24, 25; cleaned by the regular job | IMPLEMENTED BUT NOT ACTIVATED |
| - When a guest sends a help request | support_events, 1 hour | IMPLEMENTED BUT NOT ACTIVATED |
| - For signed-in readers, counters | rate_events, report_events, work_key_failures, 2 days | IMPLEMENTED BUT NOT ACTIVATED |
| - A scrambled code of the words | comment_attempts, 1 day | IMPLEMENTED BUT NOT ACTIVATED |
| - Only if you agree to optional analytics | analytics_visitors, end of the next day; never in backups | EXTERNAL CONFIGURATION REQUIRED |
| The first three protect | True of the code | VERIFIED |
| When you register, you provide | Login service; age and time (migration 27); switch for reply emails (migration 21) | IMPLEMENTED BUT NOT ACTIVATED |
| Your picture is optional. | Drawn anew by the server; tested with place data | VERIFIED |
| For protected works | work_access_grants; revoking works at once | VERIFIED |
| Comments and replies. | Public answers hold words, name, picture; the place after a deletion (migration 27) | IMPLEMENTED BUT NOT ACTIVATED |
| Reactions. | Migration 20; protected works closed; earlier reactions only counted | IMPLEMENTED BUT NOT ACTIVATED |
| Reports. | Migration 24; the reporter is in no answer a reader can get | IMPLEMENTED BUT NOT ACTIVATED |
| The Contact form requires sign-in. | members.spec.ts; needs the email provider | EXTERNAL CONFIGURATION REQUIRED |
| Help & Support is open | Migration 25; pictures drawn anew | IMPLEMENTED BUT NOT ACTIVATED |
| The social icons are visible | A signed-in press only; addresses only on the server | VERIFIED |
| I use service providers | Groups; the owner’s private list names them | PROFESSIONAL LEGAL REVIEW REQUIRED |
| - Website hosting | Not chosen yet | EXTERNAL CONFIGURATION REQUIRED |
| - Database, sign-in and media storage | In use | VERIFIED |
| - Email delivery and the mailbox | Provider not chosen; the mailbox exists | EXTERNAL CONFIGURATION REQUIRED |
| - Storage of encrypted backup copies | In use | VERIFIED |
| - Other technical infrastructure | Scheduler, domain: Phase 8 | EXTERNAL CONFIGURATION REQUIRED |
| Each may process the information | Contracts and countries: professional review | PROFESSIONAL LEGAL REVIEW REQUIRED |
| I may disclose relevant information | A rule for the owner; nothing automatic | PROFESSIONAL LEGAL REVIEW REQUIRED |
| You can download a copy | ZIP and README (export.ts); deletion in one step | IMPLEMENTED BUT NOT ACTIVATED |
| I keep account details for as long | No job deletes accounts; replaced pictures are deleted at once. Registrations that were never confirmed: owner decision E1 | VERIFIED |
| - Contact messages, help requests | Requests: migration 30 and deletion switched on. Mailbox: by hand | IMPLEMENTED BUT NOT ACTIVATED |
| - Help requests that are still open | Studio → Support; migration 30 | IMPLEMENTED BUT NOT ACTIVATED |
| - Security logs | Migration 30 and deletion switched on | IMPLEMENTED BUT NOT ACTIVATED |
| - Notifications in your account | Migration 30 and deletion switched on | IMPLEMENTED BUT NOT ACTIVATED |
| - Reports about comments | Migration 30 and deletion switched on | IMPLEMENTED BUT NOT ACTIVATED |
| - The words of a comment | Migration 30 and deletion switched on | IMPLEMENTED BUT NOT ACTIVATED |
| - Signs of unusual activity | Migration 30 and deletion switched on | IMPLEMENTED BUT NOT ACTIVATED |
| - The record that an email was sent | Migration 30 and deletion switched on | IMPLEMENTED BUT NOT ACTIVATED |
| - Decisions about an account | Migration 24; the record without a name for 90 days | IMPLEMENTED BUT NOT ACTIVATED |
| - If a permanently suspended account | Migration 28 and its key; off until the professional answer | IMPLEMENTED BUT NOT ACTIVATED |
| - A list of deletions | Migration 29; nightly sealed file | IMPLEMENTED BUT NOT ACTIVATED |
| - Backup copies of deleted information | GitHub: 30 days. Own copies: by hand, the Studio reminds | IMPLEMENTED BUT NOT ACTIVATED |
| - Statistics that contain | Migration 30 and deletion switched on | IMPLEMENTED BUT NOT ACTIVATED |
| I may keep only the records | A rule for the owner; an open case keeps what it needs | VERIFIED |
| You can edit your name | Profile, preferences, download, /help | VERIFIED |
| I may need to verify your identity | A rule for the owner. The Australian authority’s name is right | VERIFIED |
| I will date each new version | Migration 22; at launch | IMPLEMENTED BUT NOT ACTIVATED |

### Terms of Use

| Begins with | Fulfilled by | Result |
|---|---|---|
| Draft for review | As the Privacy Policy | IMPLEMENTED BUT NOT ACTIVATED |
| Welcome to Gauruh | True | VERIFIED |
| Share public links freely. | Share button | VERIFIED |
| You can read public works without signing in. | True of the pages; the age box | VERIFIED |
| Please read these terms | Links beside the form; the agreement itself: professional review | PROFESSIONAL LEGAL REVIEW REQUIRED |
| Use an email address you control. | The address must be confirmed | VERIFIED |
| I retain the rights I own | Statement of the owner | PROFESSIONAL LEGAL REVIEW REQUIRED |
| Read for personal enjoyment | Sharing and, where allowed, download exist | VERIFIED |
| For other uses | Statement of the owner | PROFESSIONAL LEGAL REVIEW REQUIRED |
| Unless permitted by law | Statement of the owner. Nothing technical keeps AI services out; no decision asks for it | PROFESSIONAL LEGAL REVIEW REQUIRED |
| A title, description or cover may be public | Migration 14 | VERIFIED |
| Access may end if a key changes | Withdrawing access and changing the key work at once | VERIFIED |
| Comments and replies appear immediately. | True; report button | VERIFIED |
| - Do not bully | Nine report categories match | IMPLEMENTED BUT NOT ACTIVATED |
| - Do not post private information | Category; can hide at once | IMPLEMENTED BUT NOT ACTIVATED |
| - Do not post spam | Category; limits | IMPLEMENTED BUT NOT ACTIVATED |
| - Do not manipulate reactions | One reaction; a sign for many reports; limits on hiding | IMPLEMENTED BUT NOT ACTIVATED |
| When I remove a comment. | Migrations 24 and 27 | IMPLEMENTED BUT NOT ACTIVATED |
| When you delete your own. | Migration 27 | IMPLEMENTED BUT NOT ACTIVATED |
| You keep your rights in your comments | Statement; nothing on the site sells or trains | PROFESSIONAL LEGAL REVIEW REQUIRED |
| Permission to display a contribution ends | Gone from the pages at once; backups end | VERIFIED |
| Do not disrupt the service | Limits; access rules | VERIFIED |
| Use the report option | A reason is part of every decision; only the administrator decides | IMPLEMENTED BUT NOT ACTIVATED |
| A minor incident may lead | Migrations 24 and 28; levels and times as written | IMPLEMENTED BUT NOT ACTIVATED |
| Works may be revised or withdrawn. | True | VERIFIED |
| External sites set their own rules | True; the sentence on consumer rights: professional review | PROFESSIONAL LEGAL REVIEW REQUIRED |
| For permission to reuse my work | Contact needs the email provider | EXTERNAL CONFIGURATION REQUIRED |
| I will date revisions here | Migration 22; the dialog keeps reading, download and deletion open (zy-terms.spec.ts) | IMPLEMENTED BUT NOT ACTIVATED |

### Other texts that promise something

| Text | What it says | Test | Result |
|---|---|---|---|
| Cookie banner and choices | Accept all · Reject all · Manage preferences; necessary and statistics | consent.spec.ts | VERIFIED |
| Registration: box and links | “I am 13 or older”, never ticked beforehand; Terms and Privacy open beside the form | policies.spec.ts | VERIFIED |
| Registration: answer | “Check your email” for everybody, also for refused addresses | reader-account.spec.ts; barred-emails.spec.ts | VERIFIED |
| Account deletion page | What goes, what stays, 30 and 90 days, replies of others | account-deletion.spec.ts; policy-values.test.ts | VERIFIED |
| Download | README names what is left out and why | export.test.ts | IMPLEMENTED BUT NOT ACTIVATED |
| Preferences: emails | Reply emails can be switched off; the others always come | 210; community.spec.ts | IMPLEMENTED BUT NOT ACTIVATED |
| Help & Support | 3 to 5 working days as an aim; “sent” only when the provider took the email | help-requests.spec.ts | IMPLEMENTED BUT NOT ACTIVATED |
| Notices of decisions | Reason, end, one appeal, how | 240; community.spec.ts | IMPLEMENTED BUT NOT ACTIVATED |
| Appeals | 90 days or while it applies; the state in neutral words | 240 | IMPLEMENTED BUT NOT ACTIVATED |
| Dialog about updated Terms | Not a yes to statistics; ways out | zy-terms.spec.ts | IMPLEMENTED BUT NOT ACTIVATED |
| Emails: replies, decisions, policies, requests, refused registration | No words of comments or messages; the reader’s language | letters.test.ts (every letter, both languages) | IMPLEMENTED BUT NOT ACTIVATED |
| Emails: registration, password, new address | Gauruh’s look; wording unchanged | email-templates.test.ts | EXTERNAL CONFIGURATION REQUIRED |
| Report form | Reports do not restrict by themselves; the reporter is not named | 240; community.spec.ts | IMPLEMENTED BUT NOT ACTIVATED |

## 4 to 7. The policy drafts

The four texts are `src/features/legal/texts/privacy-en.ts`, `privacy-ne.ts`, `terms-en.ts` and `terms-ne.ts`. They are
drafts without a date. Every changed sentence with its reason is in `docs/plans/policy-corrections.md`. Both languages
have the same headings, paragraphs, lists and numbers, line by line; a test compares them. The meaning was compared
sentence by sentence by Claude; a native reader's judgement of the style is the owner's.

## 8. Cookies and consent

Three equal choices: *Accept all · सबै स्वीकार गर्नुहोस्*, *Reject all · सबै अस्वीकार गर्नुहोस्*, *Manage preferences ·
प्राथमिकता मिलाउनुहोस्*. Before a yes nothing optional is loaded or counted. The answer lasts 12 months and can be changed from
the footer. Needed cookies: the sign-in, the answer itself, a guest's private request and, for a moment, the theme.

## 9. Information the site keeps

| Information | Why | From | Where | Who sees it | Shared with | Needed? | Kept | After the account is deleted | After a restore | The reader’s access | Told in |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Email address | Sign-in, account emails | Reader | Login service (auth.users) | The reader; the owner in the database project; not shown on the site | Login service; email provider | Needed for an account | While the account exists | Deleted | Deleted again | Security page; download | Privacy 2, 6 |
| Password | Sign-in | Reader | Login service, as a hash only | Nobody | Login service | Needed | While the account exists | Deleted | Deleted again | Can be changed | Privacy 2 |
| Display name | Beside comments, replies, reactions | Reader | profiles | Everybody who may see the discussion | — | Needed; a pen name is fine | While the account exists | Deleted | Deleted again | Profile; download | Privacy 2, 3 |
| Profile picture | Beside comments and reactions | Reader | Private storage, drawn anew without place or camera data | As the name; served by the site after an access check | — | Optional | Until replaced | Deleted | Files are in no backup | Profile; download | Privacy 2, 3 |
| Confirmation of 13 or older, with its time | Minimum age | Reader | profile_settings | The reader | — | Needed | While the account exists | Deleted | Deleted again | Download | Privacy 2; Terms 1 |
| Preferences: language, theme, emails about replies | Display; emails | Reader | profile_settings; browser | The reader | — | Optional | While the account exists | Deleted | Deleted again; changes after the backup are lost | Preferences; download | Privacy 1, 2 |
| Comments and replies | Public discussion | Reader | comments | Everybody who may read the work | — | Optional | Until deleted | Deleted; a place without a name stays while a reply is there | Deleted again | On the page; download | Privacy 3, 6; Terms 5 |
| Words of hidden or removed comments | Evidence, appeals | Reader | moderation_evidence | Administrator only | — | By the site’s operation | 90 days, longer while a case is open | Deleted | Ends by its own date | Own words in the download | Privacy 6 |
| Reactions | Totals; who reacted | Reader | reactions | Totals: everybody (public works); names: signed-in readers with access | — | Optional | Until taken back | Deleted | Deleted again | On the page; download | Privacy 3 |
| Reports | Checking misuse | Reader | comment_reports | Administrator; never the reported reader | — | Optional | 90 days after deciding | Deleted | Ends by its own date | Own reports in the download | Privacy 3, 6 |
| Signs of unusual activity | Protection | The site | moderation_flags | Administrator | — | Protection | 90 days, longer while a case is open | Deleted | Ends by its own date | Named as left out in the download | Privacy 3, 6 |
| Decisions and appeals | Rules | Administrator; reader | account_decisions, appeals | Administrator; the reader | Email provider (the notice) | Protection | While the account exists | Level, category and dates for 90 days | No second record | Notices; download | Privacy 6; Terms 6 |
| Access to protected works | Recognising a reader | Reader (key), administrator | work_access_grants | Administrator; the reader | — | Needed for these works | Until it ends | Deleted | Deleted again | Account → Protected works; download | Privacy 2 |
| Accepted Terms: version, time | Record | Reader | terms_acceptances | The reader | — | Needed | While the account exists | Deleted | Deleted again | Account → Privacy; download | Privacy 6, 8 |
| Notifications | Telling the reader | The site | notifications | The reader | — | Part of an account | 90 days | Deleted | Deleted again | Account; download | Privacy 6 |
| Emails due and sent | Sending each once | The site | outbox; no words of comments or messages | The server only | Email provider | Reply emails optional; the others always | 30 days, without the address once sent | Deleted | Unsent ones are cancelled | Kind and time in the download | Privacy 2, 6 |
| Help requests: category, address, words, pictures | Helping | Guest or reader | support_* tables; private storage | Administrator; the sender | Email provider (number and link only) | Optional | 12 months after the final closure | Closed that day, without a sender, then 12 months | Deleted again if they had been deleted | Account or private link; download with pictures | Privacy 4, 6 |
| Contact messages | Contact | Reader | The owner’s mailbox only | The owner | Email provider, mailbox | Optional | 12 months, deleted by hand | By hand on request | Not in backups | Named as left out in the download | Privacy 4, 6 |
| Sign-ins: time, address, browser | Session, protection | Browser | Login service | The owner in the database project | Login service | Needed | As long as the sign-in lasts; the log 90 days | Deleted; log 90 days | Everybody signs in anew | Current sign-ins in the download | Privacy 2 |
| Counters of comments, reactions, reports, wrong keys | Limits | The site | rate_events, report_events, work_key_failures | Nobody (the server counts) | — | Protection | 2 days | Deleted | Too old: deleted by the first job | Named in the download | Privacy 1 |
| Code of the words of a comment | Recognising copies | The site | comment_attempts | Nobody | — | Protection | 1 day | Deleted | As above | Named in the download | Privacy 1 |
| Code of a guest’s network address | Limits for requests | Browser | support_events | Nobody | — | Protection | 1 hour | — | As above | Cannot be found by name | Privacy 1 |
| Visitor code of the day, with the works opened | Counting once | Browser | analytics_visitors, analytics_visitor_works | Nobody | — | Only after Accept all | End of the next day | Not connected with an account | Never in a backup | Cannot be found by name | Privacy 1 |
| Daily totals: views, countries, devices, referring sites | Statistics | Added up | analytics_*_daily | Administrator | — | Only after Accept all | 25 months | No connection | They stay | No personal information | Privacy 1, 6 |
| Security records | Who did what in the Studio; deletions | The site | audit_log | Administrator | — | Protection | 90 days | The account’s number until then | Ends by its own date | Named in the download | Privacy 6 |
| Mark of a suspended address | No new account | Made from the address | barred_emails | Nobody; the Studio sees the count | — | Protection, switched off | 12 months | This is what stays | Exactly as on the list | On request | Privacy 6; Terms 6 |
| List of deletions | After a restore | The site | deletion_records; a sealed file | Nobody | GitHub (encrypted) | Protection | 90 days at least | Number, kind, time | It is what is applied | On request | Privacy 6 |
| Backups | Recovery | Everything in the database | GitHub (encrypted); own drive (encrypted) | The owner, with the key | GitHub | Protection | 30 / 90 days | Up to 30 or 90 days | — | On request | Privacy 5, 6 |
| Cookie: sign-in | Session | The site | Browser | — | — | Needed | Until sign-out | Gone | — | Browser | Privacy 1; cookie choices |
| Cookie: choice about statistics | Remembering it | Reader | Browser | — | — | Needed | 12 months | Stays in the browser | — | Browser; footer | Privacy 1; cookie choices |
| Cookies: theme for a moment; a guest’s request | Theme after signing in; private link | The site | Browser | — | — | Needed | Moments; as long as the link | — | — | Browser | Privacy 1 |
| Browser storage: theme, reader layout, place, finished chapters, unsent comment | Comfort | Reader | Browser only, never sent | — | — | Comfort | Until cleared; an unsent comment until the tab closes | Stays in the browser | — | Browser | Privacy 1 |
| Access logs of the hosting | Operation | Browser | Hosting provider | The owner | Hosting | Needed | Set at the provider (Phase 8) | The provider’s period | — | On request | Privacy 1, 5 |

## 10 and 11. Mismatches found, and how each was corrected

| Found | Corrected in |
|---|---|
| The policy said nothing about the place kept in the browser and about unsent comments | Policy, both languages |
| The referring website is counted, but was not mentioned | Policy, both languages |
| Which emails always come was not said | Policy, both languages |
| Nepali: “the author” in places where you speak yourself | “म” in the policies and personal statements |
| Short-lived codes and counters were not disclosed | Policy 1; every period checked in the code |
| The login service’s own records were not mentioned | Policy 2; 90 days in migration 30 |
| A provider was named | Groups only |
| Signs of unusual activity, daily totals and login records had no end in the database | Migration 30 |
| Deleting one’s own comment left replies without a place | Migration 27 |
| The download left out decisions, appeals, requests and more | Wider ZIP, migration 30 |
| A restored backup brought deleted readers back | Migration 29, scripts, runbook, test |
| Applying the list after a restore could have freed an account suspended through a mark | Migration 29 (found in the review, tested) |
| Reminders for privacy requests came too late | Migration 30 |
| Deletion page: periods and wording | Both languages |
| Nepali: मेटाउनु and हटाउनु were mixed | Interface, policies |
| “Everything” and “completely anonymous” were promised in places | Reworded; a test keeps them out |
| The backup job would have stopped at the new secret key | dump-db.sh leaves it out and still refuses any other secret |
| Readers’ pictures are in no backup: written down nowhere | Runbook |
| Nothing compared the policies with the database, or the two languages with each other | tests/unit/policy-values.test.ts |
| What to check before a later change was written down nowhere | docs/legal/keeping-policies-true.md |
| A signed-in reader’s opened list of older comments closed again when their controls arrived | The visitors’ version stays until then, and the list stays open (tested) |
| Git had silently ignored the new folder about backups (its name was on the list of private files): the next push would have failed | Folder renamed; nothing else in the code is ignored |
| The line under the reactions said that readers see name and reaction; since decision 2 they see the picture too | “Signed-in readers can see your name, picture and reaction.” in both languages |

### Difficult situations, tried with fabricated data

| Area | Situation | What happens | Evidence |
|---|---|---|---|
| Account deletion | with public comments | Gone at once from the page and the database | reader-account.spec.ts; 270 |
| Account deletion | with replies from others | Replies stay under the neutral sentence | left-threads.spec.ts; 270 |
| Account deletion | with open help requests | Closed that day, without a sender; 12 months | 250 |
| Account deletion | with an unresolved appeal | Appeal and decision go; level, category and dates stay 90 days | 240 |
| Account deletion | during a permanent suspension | Possible; the address gets its mark (when switched on) | 280; barred-emails.spec.ts |
| Account deletion | with kept words | The words go with the account | 240; 300 |
| Account deletion | then a restored backup | Deleted again before the site opens | 290; rehearsal on the laptop; GitHub test |
| Account deletion | then registering again | Free at once, unless suspended for good | account-deletion.spec.ts; 280 |
| Reactions | access withdrawn after reacting | Names and totals closed to that reader at once | 200; engagement.spec.ts |
| Reactions | picture changed or removed | The list asks for the present picture; a letter without one | account-pages.spec.ts; engagement.spec.ts |
| Reactions | from before names were shown | Counted only; never named, never on a list | 200; 290 |
| Comments | reply deleted before its email | Email and notice disappear | 210 |
| Comments | hidden, with replies | Replies stay, no new ones, words never shown | 240; community.spec.ts |
| Comments | removed for good, with replies | All go, with their notices; no sentence | 240; left-threads.spec.ts |
| Moderation | a restriction ends during an appeal | It ends on time; the appeal can still be answered | 240 |
| Moderation | a reversed suspension | Everything back at once; the mark is removed | 240; 280; community.spec.ts |
| Moderation | kept words expire | After 90 days, not while a case is open | 300 |
| Moderation | the same report twice; false urgent reports | One per reader and comment; after two wrong ones nothing is hidden | 240 |
| Moderation | the reported reader deletes the account | The case closes with it; the remaining record has no name | 240 |
| Moderation | time to appeal and kept words | The words can end some days before the time to appeal does, when the restriction is already over | Owner decision E2 |
| Policies | updated Terms in an open session | Asked at once; the database refuses until accepted | 220; zy-terms.spec.ts |
| Policies | not accepting | Reading, policies, help, download, deletion and sign-out stay | zy-terms.spec.ts (download and deletion really done) |
| Policies | statistics taken back | Stops at once; what was counted stays as totals | analytics.spec.ts; consent.spec.ts |
| Policies | earlier versions; 14 days | Unchangeable; earlier than 14 days only with an urgent reason | 220 |
| Help | a guest loses the link | Every email brings a new link; the number opens nothing; a new request is always possible | 250 |
| Help | opened again | Same number and conversation; the 12 months start anew | 250; 260 |
| Help | pictures | Private; go with the request; the file is deleted by the job | 250; 260 |
| Help | the owner’s mailbox | Notices hold the number only; contact messages are deleted by hand | letters.test.ts; checklist |
| Help | slow answers | Reminders; never closed by time | 300; help-requests.spec.ts |
| Backups | newest copy older than 90 days | Stays; the Studio refuses to mark it as deleted | 290; barred-emails.spec.ts |
| Backups | a job fails or the scheduler is missing | A warning on the dashboard; GitHub’s own email | state.test.ts; barred-emails.spec.ts |
| Backups | decisions, opt-outs, accepted Terms after the backup | Lost with a restore; said in the runbook | Known limit |
| Emails | two attempts at once | Each email is claimed once | 210 |
| Emails | switched off, read, deleted, no access | Not sent | 210 |
| Emails | link opened without a session | Sign-in first, then the reply; somebody else’s link says nothing | community.spec.ts; protected-journeys.spec.ts |
| Emails | language | The reader’s own; a guest’s from the page | 210; letters.test.ts |
| Emails | old links | “No longer available”, ended, or a new sign-in | community.spec.ts; 250 |

## 12. What is still missing

- **Nothing of migrations 17 to 30 works on your real project yet.** Until they are applied the site there keeps its earlier behaviour.
- **The recovery test with a real database dump runs on GitHub only.** It was changed for decision 13 and has not run since, because nothing may be pushed. The parts were tested on the laptop (section 16).
- **After a recovery, decisions, opt-outs and accepted Terms made after the backup are lost.** The runbook says so. Deletions are not lost, except those of the last day if the old database is gone completely.
- **Pictures of readers and of help requests are in no backup.** After a complete loss readers see a letter and can upload again.
- **The mark of a suspended address** does not see that `name+1@…` and `name@…` can be the same mailbox. It stays off until the legal answer.
- **While a restored database is closed**, the sign-in service of the new project still answers by itself. The site must not point to it before it is opened.
- **Somebody who writes to the sign-in service directly**, without the website, can register without confirming the age. No confirmation is then recorded, and none is invented.
- **An account that was never confirmed is never removed** (owner decision E1).
- **The list of support requests in the account shows the newest 200.**
- **Not measured:** the reaction time of pages with real readers (INP), and everything that needs real devices, screen readers or the hosting.

## 13. What Phase 8 has to set up

| What | For | Before launch? |
|---|---|---|
| Hosting with its settings: keys, address and country headers, logs for 90 days at most and without the query part of three addresses | Statistics, limits, logs | Yes |
| Migrations 17 to 30, by you, between two Backups | Most of the new functions | Yes |
| Email provider and domain; the three account emails in the login service | Contact, notices, confirmation | Yes |
| A scheduler that calls the regular job every minute | Grouped emails, end of restrictions told, cleaning | Yes |
| Switching on the deletion of old records, after looking at the numbers | Every period of section 6 | Yes |
| The first nightly Backup after migration 29 | List of deletions, warnings | Yes |
| The key for the marks of addresses | Decisions 14 and 19 | Off until the advice. Before launch: switch it on, or take the two sentences out |
| Publishing the first version of both policies on the day of the launch | Dates, versions | Yes |
| Checks on real devices: iPhone, screen readers, an ordinary Firefox | Open findings | Yes |

## 14. Questions for a professional

The full questions are in `docs/plans/policy-corrections.md`. Claude read the official guidance below and changed no
legal commitment because of it.

| Question | Number there |
|---|---|
| Which laws apply. The Australian Privacy Act has an exemption for small businesses (turnover of 3 million dollars or less), with exceptions; readers in Europe, the United Kingdom or Nepal may bring other rules | 1, 4 |
| Countries of the providers in the policy (Australian Privacy Principle 1.4(f) and (g)), and contracts with the providers | 6, 13 |
| Age. Is 13 with a box enough? Is a site with comments and reactions an “age-restricted social media platform” in Australia (16 years, since 10 December 2025)? eSafety expects every service to assess itself, and to presume “yes” when it is unsure whether interaction is a significant purpose | 1, 15 |
| Time for answering privacy requests: about 30 days in Australia as a guide, one month in the EU. Are 7, 14 and 21 days early enough? | 9, 16 |
| The mark of a suspended address for 12 months after the deletion | 14 |
| A comment hidden automatically after a serious report: does the rule about automated decisions (Australian Privacy Principle 1.7) apply, and must the policy say more? | 19 (new) |
| Reply emails switched on by default | 3 |
| Acceptance of the Terms: enough notice and evidence; consumer rights; the Terms have no limit of liability | 2, 20 (new) |
| Kept words of comments, reports and requests: basis, exceptions, disputes | 4, 5, 10, 11, 18 |
| Is a form enough, or must a name and an address be shown? | 7 |
| Permission for comments, and the clause about AI | 8 |
| Accounts that are never used | 12 |
| Codes from network addresses without consent | 17 |
| How often to ask again about statistics: 12 months here; the British authority recommends six | 21 (new) |

Sources read on 2026-12-30: [OAIC, Australian Privacy Principle 1](https://www.oaic.gov.au/privacy/australian-privacy-principles/australian-privacy-principles-guidelines/chapter-1-app-1-open-and-transparent-management-of-personal-information); [OAIC, Principle 12, access](https://www.oaic.gov.au/privacy/australian-privacy-principles/australian-privacy-principles-guidelines/chapter-12-app-12-access-to-personal-information); [OAIC, small business](https://www.oaic.gov.au/privacy/privacy-guidance-for-organisations-and-government-agencies/organisations/small-business); [eSafety, age-restricted platforms](https://www.esafety.gov.au/about-us/industry-regulation/social-media-age-restrictions/which-platforms-are-age-restricted); [EDPB, guidelines 01/2022 on access](https://www.edpb.europa.eu/our-work-tools/our-documents/guidelines/guidelines-012022-data-subject-rights-right-access_en); [ICO, managing consent](https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-on-the-use-of-storage-and-access-technologies/how-do-we-manage-consent-in-practice/)

## 15. Decisions only the owner can take

|  | Matter | Why earlier decisions do not settle it | Recommended | Effect | Stops the launch? |
|---|---|---|---|---|---|
| E1 | Registrations that were never confirmed | Somebody types an address and never opens the email. That account stays for ever, although nobody can use it. Decision 20 is about accounts of readers, so it does not answer this. | Delete a registration that was not confirmed within 30 days. Registering again is always possible. | Less personal information; no cost; one small migration | No |
| E2 | Kept words of a removed comment and the time to appeal | Both are 90 days, but the words are counted from the removal and the appeal from the decision. If you decide some days later and the restriction is already over, the last days of the appeal are without the words. | Leave it. The reason of the decision stays, and a longer period would keep more. | Longer keeping would change a promise to readers | No |
| E3 | माङ्गा, मङ्गा or चित्रकथा | The menu says चित्रकथा, one description says मङ्गा, the Terms say माङ्गाका चित्र. No decision names one word. | चित्रकथा everywhere, because readers see it in the menu | Wording only | No |
| E4 | Words Claude chose | The exact sentences of the policies except those you wrote, the email about a refused registration, “उजुरी”, “स्वीकार गर्न बाँकी”, “प्राथमिकताहरू”. Before and after are in the HTML review; the whole list is in docs/i18n/ne-ui-review.md. | Read them once and mark what you want changed | Wording only | Yes, before the policies are published |
| E5 | Turnstile, the check “are you a person?” | Approved in principle and left open for a decision before launch. The site has its own limits today. | Do not use it at launch; decide again if there is real misuse. | It would send readers’ addresses to one more company and needs a sentence in the policy; no cost | A yes or no before launch |

## 16. Tests

| Check | Passed | Failed | Not run or skipped |
|---|---|---|---|
| Types, code rules, formatting | all | 0 | 0 |
| Unit tests (116 files) | 1,076 | 0 | 0 |
| Database rules, migrations 1 to 30 on an empty database | 1,601 | 0 | 0 |
| Signed-in, Chromium, all files | 300 | 0 | 5 skipped |
| Public, Chromium, computer | 217 | 1 (corrected) | 8 skipped |
| Public, Chromium, phone | 196 | 1 (corrected) and 1 open | 28 skipped |
| Public, Firefox | 185 | 4 open | 37 skipped |
| Public, WebKit | 142 | 47 open | 37 skipped |
| Signed-in, Firefox, 9 files | 50 | 1 (corrected) and 1 open | 6 not run |
| Signed-in, WebKit, 9 files | 6 | 8 open | the rest: **run stopped** |

- **Corrected:** three failures were faults of the tests, not of the site. One Chromium test, on both sizes, looked for the
  Nepali button's earlier words (decision 1). One new comments test did not wait for its own delayed scripts. Both pass now in
  Chromium; the second was not repeated in Firefox.
- **Skipped** tests are meant for another kind of device or browser, or make pictures only.
- After the full Chromium run one line under the reactions was reworded; the tests for reactions and comments ran again and pass.
- **Open, new: OI-S26.** The tab of a missing page once said only "Gauruh" instead of "Page not found | Gauruh". It did not happen
  again in 140 more loads. The cause is not known; that code has not changed in this round.
- **Not tested:** real phones, Safari on an iPhone, screen readers, real email, the hosting, and everything on GitHub.

## 17. Phase 7: what is missing for its acceptance

- **Your review** of the design, the wording and the pictures (P7-8 B). Only you can accept.
- **Your permission to push**, so that GitHub runs all checks on the final work.
- **The checks on GitHub**, among them the recovery test and Firefox and WebKit on other computers than this one.
- **Your answer to the open browser findings** (Firefox 7, 11, 12, 13; WebKit on Windows): repair, or accept as known limits.
- **The cover proportions** of the home page (4:3 for this review) and the text of the About page, which is still a placeholder. (**Corrected the same evening:** 4:3 is decided, and the About page has no placeholder; see the final corrections report.)
- E4, your reading of the Nepali and English words Claude chose.

## 18. Phase 8: ready to begin?

Not begun, and it may only begin after you have accepted Phase 7. Prepared for it: the migrations with their reviews, the list
of settings (hosting, email, scheduler, keys), the runbooks for backups, recovery and the regular job, and the maintenance
checklist. Before the launch it needs: the settings of the list above, migrations 17 to 30 between two Backups, a repeated
recovery rehearsal, the professional answers, checks on real devices, your explicit permission to deploy, and the first
published version of both policies.

## 19. Keeping the policies true

`docs/legal/keeping-policies-true.md` is the checklist for every later change to what is collected, shown, kept or
sent. The numbers are compared automatically (`tests/unit/policy-values.test.ts`): database, code, messages, both
policies, and the backup workflow.

### The five lists

- **A. Approved and implemented:** the 50 rows D1 to S2 of section 3.
- **B. Corrected without asking:** sections 10 and 11.
- **C. External configuration in Phase 8:** section 13.
- **D. Questions for a professional:** section 14.
- **E. Owner's decisions:** section 15.
